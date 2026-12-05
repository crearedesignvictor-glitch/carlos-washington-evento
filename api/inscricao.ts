import type { IncomingMessage, ServerResponse } from 'node:http';
import { processSignup, type SignupRequestBody } from '../server/googleSheets.ts';

interface VercelRequest extends IncomingMessage {
  body?: unknown;
}

interface VercelResponse extends ServerResponse {
  status: (code: number) => VercelResponse;
  json: (payload: unknown) => void;
}

function getClientIp(req: IncomingMessage): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') {
    return forwarded.split(',')[0]?.trim() ?? '';
  }
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return forwarded[0].split(',')[0]?.trim() ?? '';
  }
  return req.socket?.remoteAddress ?? '';
}

async function parseJsonBody(req: VercelRequest): Promise<SignupRequestBody> {
  if (req.body && typeof req.body === 'object') {
    return req.body as SignupRequestBody;
  }
  if (typeof req.body === 'string') {
    return JSON.parse(req.body) as SignupRequestBody;
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;
  const MAX_BYTES = 16 * 1024;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > MAX_BYTES) {
      throw new Error('Payload too large');
    }
    chunks.push(buf);
  }

  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? (JSON.parse(raw) as SignupRequestBody) : {};
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({
      ok: false,
      sucesso: false,
      code: 'METHOD_NOT_ALLOWED',
      message: 'Método não permitido.',
    });
    return;
  }

  let body: SignupRequestBody;
  try {
    body = await parseJsonBody(req);
  } catch {
    res.status(400).json({
      ok: false,
      sucesso: false,
      code: 'INVALID_JSON',
      message: 'Dados de inscrição inválidos.',
    });
    return;
  }

  const result = await processSignup(body, getClientIp(req));
  res.status(result.status).json(result.body);
}
