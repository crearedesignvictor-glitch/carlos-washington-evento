import './styles.css';
import { captureUtmParams } from './utm.ts';
import {
  applyConsent,
  getSavedConsent,
  initConsentDefaults,
  trackVerifiedConversion,
} from './tracking.ts';

interface ApiSignupResponse {
  ok: boolean;
  sucesso?: boolean;
  code?: string;
  message?: string;
  eventId?: string;
  nome?: string;
  modalidade?: 'Presencial' | 'Online';
  registeredAt?: string;
}

function formatBrazilianPhone(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

function buildGoogleCalendarUrl(modalidade: 'Presencial' | 'Online'): string {
  const title = 'MasterClass: Quanto custa crescer no improviso? — Carlos Washington';
  const details =
    modalidade === 'Online'
      ? 'MasterClass Empresarial com Carlos Washington (Transmissão Online). O link de acesso será enviado para o seu e-mail cadastrado.'
      : 'MasterClass Empresarial com Carlos Washington (Presencial em Balneário Camboriú). HUB do William Wollf · Icon Residence · Sala 07.';
  const location =
    modalidade === 'Online'
      ? 'Transmissão Online'
      : 'HUB do William Wollf · Icon Residence · Sala 07, Av. do Estado Dalmo Vieira, 4295, Centro, Balneário Camboriú - SC';

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: '20261217T223000Z/20261218T003000Z',
    details,
    location,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function syncCanonicalAndSeo(): void {
  const configuredSiteUrl = (import.meta.env.VITE_SITE_URL ?? '').trim().replace(/\/+$/, '');
  const currentOrigin = window.location.origin;
  const baseUrl = configuredSiteUrl || currentOrigin;
  const pageUrl = `${baseUrl}${window.location.pathname}`;

  let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.rel = 'canonical';
    document.head.appendChild(canonical);
  }
  canonical.href = pageUrl;

  let ogUrl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
  if (!ogUrl) {
    ogUrl = document.createElement('meta');
    ogUrl.setAttribute('property', 'og:url');
    document.head.appendChild(ogUrl);
  }
  ogUrl.content = pageUrl;

  const ogImage = document.querySelector<HTMLMetaElement>('meta[property="og:image"]');
  if (ogImage && ogImage.content.startsWith('/')) {
    ogImage.content = `${baseUrl}/assets/aistudio/Open_Graph_9d88c3ea.jpeg`;
  }

  const twitterImage = document.querySelector<HTMLMetaElement>('meta[name="twitter:image"]');
  if (twitterImage && twitterImage.content.startsWith('/')) {
    twitterImage.content = `${baseUrl}/assets/aistudio/Open_Graph_9d88c3ea.jpeg`;
  }

  const privacyEmail = (import.meta.env.VITE_PRIVACY_CONTACT_EMAIL ?? '').trim();
  const privacyEmailEl = document.querySelector<HTMLElement>('#privacyContactEmail');
  if (privacyEmailEl && privacyEmail) {
    privacyEmailEl.textContent = privacyEmail;
  }
}

function initApp(): void {
  syncCanonicalAndSeo();
  const utmData = captureUtmParams();
  initConsentDefaults();

  const form = document.querySelector<HTMLFormElement>('#inscricao');
  const statusEl = document.querySelector<HTMLElement>('#status');
  const submitBtn = document.querySelector<HTMLButtonElement>('#submitBtn');
  const submitLabel = document.querySelector<HTMLElement>('#submitLabel');
  const phoneInput = document.querySelector<HTMLInputElement>('input[name="whatsapp"]');

  const confirmCard = document.querySelector<HTMLElement>('#confirmCard');
  const confirmMessage = document.querySelector<HTMLElement>('#confirmMessage');
  const confirmModalidade = document.querySelector<HTMLElement>('#confirmModalidade');
  const confirmCalendarLink = document.querySelector<HTMLAnchorElement>('#confirmCalendarLink');
  const newSignupBtn = document.querySelector<HTMLButtonElement>('#newSignupBtn');

  const heroSection = document.querySelector<HTMLElement>('.hero');
  const mobileCta = document.querySelector<HTMLElement>('#mobileCTA');

  const cookieBanner = document.querySelector<HTMLElement>('#cookieBanner');
  const acceptCookiesBtn = document.querySelector<HTMLButtonElement>('#acceptCookiesBtn');
  const essentialCookiesBtn = document.querySelector<HTMLButtonElement>('#essentialCookiesBtn');
  const openCookiePrefsBtn = document.querySelector<HTMLButtonElement>('#openCookiePrefsBtn');

  const lgpdModal = document.querySelector<HTMLElement>('#lgpdModal');
  const lgpdOpenTriggers = document.querySelectorAll<HTMLButtonElement>('[data-open-lgpd]');
  const lgpdCloseTriggers = document.querySelectorAll<HTMLButtonElement>('[data-close-lgpd]');

  let signupCompleted = false;

  function isCookieBannerVisible(): boolean {
    return Boolean(cookieBanner && !cookieBanner.classList.contains('hidden'));
  }

  function updateMobileCta(): void {
    if (!mobileCta || !heroSection) return;
    const heroInView = heroSection.getBoundingClientRect().bottom > 80;
    const shouldHide = heroInView || isCookieBannerVisible() || signupCompleted;
    mobileCta.classList.toggle('hide', shouldHide);
  }

  function showStatus(message: string, isError: boolean): void {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.classList.toggle('is-error', isError);
    statusEl.classList.add('show');
  }

  function clearStatus(): void {
    if (!statusEl) return;
    statusEl.textContent = '';
    statusEl.classList.remove('show', 'is-error');
  }

  function setLoading(loading: boolean): void {
    if (!submitBtn || !submitLabel) return;
    submitBtn.disabled = loading;
    submitBtn.classList.toggle('is-loading', loading);
    submitLabel.textContent = loading ? 'Confirmando inscrição...' : 'Garantir vaga gratuita';
  }

  // Phone mask
  phoneInput?.addEventListener('input', () => {
    phoneInput.value = formatBrazilianPhone(phoneInput.value);
  });

  // Cookie consent banner
  if (cookieBanner) {
    const saved = getSavedConsent();
    if (!saved) {
      cookieBanner.classList.remove('hidden');
    }
  }

  acceptCookiesBtn?.addEventListener('click', () => {
    applyConsent('granted');
    cookieBanner?.classList.add('hidden');
    updateMobileCta();
  });

  essentialCookiesBtn?.addEventListener('click', () => {
    applyConsent('essential');
    cookieBanner?.classList.add('hidden');
    updateMobileCta();
  });

  openCookiePrefsBtn?.addEventListener('click', () => {
    cookieBanner?.classList.remove('hidden');
    updateMobileCta();
  });

  // LGPD Privacy Policy Modal
  let lastFocusedEl: HTMLElement | null = null;

  function openModal(): void {
    if (!lgpdModal) return;
    lastFocusedEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    lgpdModal.classList.add('open');
    lgpdModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    const closeBtn = lgpdModal.querySelector<HTMLButtonElement>('.modal-close');
    closeBtn?.focus();
  }

  function closeModal(): void {
    if (!lgpdModal) return;
    lgpdModal.classList.remove('open');
    lgpdModal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    lastFocusedEl?.focus();
  }

  lgpdOpenTriggers.forEach((btn) => btn.addEventListener('click', openModal));
  lgpdCloseTriggers.forEach((btn) => btn.addEventListener('click', closeModal));

  lgpdModal?.addEventListener('click', (e) => {
    if (e.target === lgpdModal) closeModal();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && lgpdModal?.classList.contains('open')) {
      closeModal();
    }
  });

  // Form submission to real /api/inscricao (Google Sheets)
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearStatus();

    const fd = new FormData(form);
    const nome = String(fd.get('nome') ?? '').trim();
    const email = String(fd.get('email') ?? '').trim();
    const whatsapp = String(fd.get('whatsapp') ?? '').trim();
    const modalidade = String(fd.get('modalidade') ?? 'Presencial') === 'Online' ? 'Online' : 'Presencial';
    const website = String(fd.get('website') ?? '');

    if (nome.length < 2) {
      showStatus('Informe seu nome completo para concluir a inscrição.', true);
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      showStatus('Informe um endereço de e-mail válido.', true);
      return;
    }

    if (whatsapp) {
      const phoneDigits = whatsapp.replace(/\D/g, '');
      if (phoneDigits.length < 10 || phoneDigits.length > 13) {
        showStatus('Informe um número de WhatsApp válido com DDD (ex.: 47 99999-9999).', true);
        return;
      }
    }

    setLoading(true);

    try {
      const response = await fetch('/api/inscricao', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome,
          email,
          whatsapp,
          modalidade,
          website,
          utm: utmData,
        }),
      });

      const data = (await response.json().catch(() => ({ ok: false, sucesso: false }))) as ApiSignupResponse;

      if (!response.ok || !data.ok || data.sucesso !== true) {
        const errorMsg =
          data.message ||
          'Não foi possível concluir sua inscrição neste momento. Tente novamente em instantes.';
        showStatus(errorMsg, true);
        return;
      }

      // Verified successful registration -> fire conversions ONLY here
      const confirmedMode = data.modalidade ?? modalidade;
      const confirmedEventId = data.eventId ?? `mc_${Date.now()}`;

      trackVerifiedConversion({
        eventId: confirmedEventId,
        modalidade: confirmedMode,
        utm: utmData,
      });

      signupCompleted = true;
      form.style.display = 'none';

      if (confirmMessage) {
        confirmMessage.textContent = `${data.nome || nome}, sua vaga na MasterClass foi registrada com sucesso.`;
      }
      if (confirmModalidade) {
        confirmModalidade.textContent =
          confirmedMode === 'Online'
            ? 'Modalidade: Transmissão Online'
            : 'Modalidade: Presencial — HUB do William Wollf · Icon Residence · Sala 07';
      }
      if (confirmCalendarLink) {
        confirmCalendarLink.href = buildGoogleCalendarUrl(confirmedMode);
      }
      confirmCard?.classList.add('show');
      updateMobileCta();
    } catch {
      showStatus(
        'Falha de conexão ao enviar sua inscrição. Verifique sua internet e tente novamente.',
        true,
      );
    } finally {
      setLoading(false);
    }
  });

  newSignupBtn?.addEventListener('click', () => {
    if (!form) return;
    signupCompleted = false;
    form.reset();
    clearStatus();
    confirmCard?.classList.remove('show');
    form.style.display = '';
    updateMobileCta();
  });

  window.addEventListener('scroll', updateMobileCta, { passive: true });
  window.addEventListener('resize', updateMobileCta);
  updateMobileCta();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
