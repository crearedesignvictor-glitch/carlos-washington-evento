import crypto from 'node:crypto';

export interface SignupRequestBody {
  nome?: unknown;
  email?: unknown;
  whatsapp?: unknown;
  modalidade?: unknown;
  website?: unknown;
  utm?: unknown;
}

export interface SignupResult {
  status: number;
  body: {
    ok: boolean;
    sucesso: boolean;
    code?: string;
    message: string;
    eventId?: string;
    nome?: string;
    modalidade?: 'Presencial' | 'Online';
    registeredAt?: string;
  };
}

interface AppsScriptResponse {
  sucesso?: unknown;
  erro?: unknown;
  mensagem?: unknown;
}

// In-memory sliding-window rate limiter per IP (protects against automated spam bursts)
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 8;
const ipHits = new Map<string, number[]>();

const ALLOWED_APPS_SCRIPT_HOSTS = new Set([
  'script.google.com',
  'script.googleusercontent.com',
]);

function isRateLimited(clientIp: string): boolean {
  const now = Date.now();
  const key = clientIp || 'unknown';
  const prev = ipHits.get(key) ?? [];
  const recent = prev.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);

  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    ipHits.set(key, recent);
    return true;
  }

  recent.push(now);
  ipHits.set(key, recent);

  if (ipHits.size > 2000) {
    for (const [k, timestamps] of ipHits.entries()) {
      if (timestamps.every((ts) => now - ts >= RATE_LIMIT_WINDOW_MS)) {
        ipHits.delete(k);
      }
    }
  }

  return false;
}

function cleanString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

// Neutralize spreadsheet formula prefixes before sending to Google Sheets via Apps Script
function sanitizeCell(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (/^[=+\-@\t\r]/.test(trimmed)) {
    return `'${trimmed}`;
  }
  return trimmed;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 180;
}

function normalizeWhatsapp(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length < 10 || digits.length > 13) return '';
  return raw.slice(0, 24);
}

function formatBrazilTimestamp(date: Date): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      dateStyle: 'short',
      timeStyle: 'medium',
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

function getAppsScriptConfig(): { url: string; token: string } | null {
  const rawUrl = (process.env.GOOGLE_SCRIPT_URL ?? '').trim();
  const token = (process.env.GOOGLE_SCRIPT_TOKEN ?? '').trim();

  if (!rawUrl || !token) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  // Strictly allow only HTTPS Google Apps Script endpoints (SSRF protection)
  if (parsed.protocol !== 'https:' || !ALLOWED_APPS_SCRIPT_HOSTS.has(parsed.hostname.toLowerCase())) {
    return null;
  }

  return { url: parsed.toString(), token };
}

export async function processSignup(
  rawBody: SignupRequestBody,
  clientIp: string,
): Promise<SignupResult> {
  // Reject automated honeypot submissions without firing conversions
  const honeypot = cleanString(rawBody.website, 100);
  if (honeypot) {
    return {
      status: 400,
      body: {
        ok: false,
        sucesso: false,
        code: 'INVALID_REQUEST',
        message: 'Não foi possível validar sua solicitação.',
      },
    };
  }

  if (isRateLimited(clientIp)) {
    return {
      status: 429,
      body: {
        ok: false,
        sucesso: false,
        code: 'RATE_LIMITED',
        message: 'Muitas tentativas em sequência. Aguarde alguns minutos e tente novamente.',
      },
    };
  }

  const nome = cleanString(rawBody.nome, 120);
  const email = cleanString(rawBody.email, 180).toLowerCase();
  const rawWhatsapp = cleanString(rawBody.whatsapp, 30);
  const modalidadeRaw = cleanString(rawBody.modalidade, 30);

  if (nome.length < 2) {
    return {
      status: 400,
      body: {
        ok: false,
        sucesso: false,
        code: 'INVALID_NAME',
        message: 'Informe seu nome completo para concluir a inscrição.',
      },
    };
  }

  if (!isValidEmail(email)) {
    return {
      status: 400,
      body: {
        ok: false,
        sucesso: false,
        code: 'INVALID_EMAIL',
        message: 'Informe um endereço de e-mail válido.',
      },
    };
  }

  const whatsapp = rawWhatsapp ? normalizeWhatsapp(rawWhatsapp) : '';
  if (rawWhatsapp && !whatsapp) {
    return {
      status: 400,
      body: {
        ok: false,
        sucesso: false,
        code: 'INVALID_WHATSAPP',
        message: 'Informe um número de WhatsApp válido com DDD (ex.: 47 99999-9999).',
      },
    };
  }

  const modalidade: 'Presencial' | 'Online' =
    modalidadeRaw === 'Online' ? 'Online' : 'Presencial';

  const config = getAppsScriptConfig();
  if (!config) {
    return {
      status: 503,
      body: {
        ok: false,
        sucesso: false,
        code: 'INTEGRATION_NOT_CONFIGURED',
        message:
          'A integração com o Google Apps Script ainda não foi configurada neste ambiente. Defina GOOGLE_SCRIPT_URL e GOOGLE_SCRIPT_TOKEN na Vercel.',
      },
    };
  }

  const now = new Date();
  const eventId = `mc_${now.getTime()}_${crypto.randomBytes(6).toString('hex')}`;
  const registeredAt = formatBrazilTimestamp(now);

  try {
    const scriptResponse = await fetch(config.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        nome: sanitizeCell(nome),
        email: sanitizeCell(email),
        whatsapp: sanitizeCell(whatsapp),
        token: config.token,
      }),
    });

    if (!scriptResponse.ok) {
      return {
        status: 502,
        body: {
          ok: false,
          sucesso: false,
          code: 'APPS_SCRIPT_HTTP_ERROR',
          message:
            'Não foi possível registrar sua inscrição no momento. Tente novamente em instantes.',
        },
      };
    }

    const rawText = await scriptResponse.text();
    let parsedData: AppsScriptResponse | null = null;
    try {
      parsedData = JSON.parse(rawText) as AppsScriptResponse;
    } catch {
      parsedData = null;
    }

    if (!parsedData || parsedData.sucesso !== true) {
      return {
        status: 502,
        body: {
          ok: false,
          sucesso: false,
          code: 'APPS_SCRIPT_REJECTED',
          message:
            'Não foi possível confirmar sua inscrição no momento. Verifique seus dados e tente novamente.',
        },
      };
    }

    return {
      status: 200,
      body: {
        ok: true,
        sucesso: true,
        eventId,
        nome,
        modalidade,
        registeredAt,
        message: 'Inscrição confirmada com sucesso! Sua vaga na MasterClass está reservada.',
      },
    };
  } catch {
    return {
      status: 502,
      body: {
        ok: false,
        sucesso: false,
        code: 'APPS_SCRIPT_CONNECTION_ERROR',
        message:
          'Ocorreu uma falha de comunicação ao salvar sua inscrição. Tente novamente em instantes.',
      },
    };
  }
}
