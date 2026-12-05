import type { UtmData } from './utm.ts';

export type ConsentChoice = 'granted' | 'essential';

interface TrackingConfig {
  metaPixelId: string;
  ga4Id: string;
  googleAdsId: string;
  googleAdsLabel: string;
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    fbq?: ((...args: unknown[]) => void) & {
      callMethod?: (...args: unknown[]) => void;
      queue?: unknown[];
      loaded?: boolean;
      version?: string;
      push?: (...args: unknown[]) => void;
    };
    _fbq?: Window['fbq'];
  }
}

const CONSENT_STORAGE_KEY = 'cw_mc_lgpd_consent_v1';

const config: TrackingConfig = {
  metaPixelId: (import.meta.env.VITE_META_PIXEL_ID ?? '').trim(),
  ga4Id: (import.meta.env.VITE_GA4_MEASUREMENT_ID ?? '').trim(),
  googleAdsId: (import.meta.env.VITE_GOOGLE_ADS_ID ?? '').trim(),
  googleAdsLabel: (import.meta.env.VITE_GOOGLE_ADS_CONVERSION_LABEL ?? '').trim(),
};

let gtagLoaded = false;
let metaPixelLoaded = false;
let currentConsent: ConsentChoice | null = null;

function isValidMetaId(id: string): boolean {
  return /^\d{6,20}$/.test(id);
}

function isValidGa4Id(id: string): boolean {
  return /^G-[A-Z0-9]{6,20}$/i.test(id);
}

function isValidGoogleAdsId(id: string): boolean {
  return /^AW-\d{6,20}$/i.test(id);
}

export function getSavedConsent(): ConsentChoice | null {
  try {
    const val = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (val === 'granted' || val === 'essential') {
      return val;
    }
  } catch {
    // localStorage unavailable
  }
  return null;
}

function saveConsent(choice: ConsentChoice): void {
  currentConsent = choice;
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, choice);
  } catch {
    // Ignore storage error
  }
}

function ensureGtagBase(): void {
  window.dataLayer = window.dataLayer || [];
  if (!window.gtag) {
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer?.push(args);
    };
  }
}

function loadGoogleTag(): void {
  if (gtagLoaded) return;

  const primaryId = isValidGa4Id(config.ga4Id)
    ? config.ga4Id
    : isValidGoogleAdsId(config.googleAdsId)
      ? config.googleAdsId
      : '';

  if (!primaryId) return;

  gtagLoaded = true;
  ensureGtagBase();

  window.gtag?.('js', new Date());

  if (isValidGa4Id(config.ga4Id)) {
    window.gtag?.('config', config.ga4Id, {
      send_page_view: true,
      anonymize_ip: true,
    });
  }

  if (isValidGoogleAdsId(config.googleAdsId)) {
    window.gtag?.('config', config.googleAdsId);
  }

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(primaryId)}`;
  document.head.appendChild(script);
}

function loadMetaPixel(): void {
  if (metaPixelLoaded || !isValidMetaId(config.metaPixelId)) return;

  metaPixelLoaded = true;

  if (!window.fbq) {
    const fbqFn: NonNullable<Window['fbq']> = function (...args: unknown[]) {
      if (fbqFn.callMethod) {
        fbqFn.callMethod(...args);
      } else {
        fbqFn.queue?.push(args);
      }
    };
    fbqFn.queue = [];
    fbqFn.loaded = true;
    fbqFn.version = '2.0';
    fbqFn.push = fbqFn;
    window.fbq = fbqFn;
    if (!window._fbq) window._fbq = fbqFn;

    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(script);
  }

  window.fbq('consent', 'grant');
  window.fbq('init', config.metaPixelId);
  window.fbq('track', 'PageView');
}

export function initConsentDefaults(): void {
  ensureGtagBase();

  // Google Consent Mode v2 default state (LGPD privacy-by-default)
  window.gtag?.('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: 'denied',
    wait_for_update: 500,
  });

  const saved = getSavedConsent();
  if (saved) {
    applyConsent(saved);
  }
}

export function applyConsent(choice: ConsentChoice): void {
  saveConsent(choice);
  ensureGtagBase();

  if (choice === 'granted') {
    window.gtag?.('consent', 'update', {
      ad_storage: 'granted',
      ad_user_data: 'granted',
      ad_personalization: 'granted',
      analytics_storage: 'granted',
    });
    loadGoogleTag();
    loadMetaPixel();
  } else {
    window.gtag?.('consent', 'update', {
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: 'denied',
    });
    if (window.fbq) {
      window.fbq('consent', 'revoke');
    }
  }
}

/**
 * Fires verified conversion events across Meta Pixel, GA4, and Google Ads.
 * MUST ONLY be called after /api/inscricao confirms HTTP 200 { ok: true }.
 */
export function trackVerifiedConversion(params: {
  eventId: string;
  modalidade: 'Presencial' | 'Online';
  utm: UtmData;
}): void {
  if (currentConsent !== 'granted') {
    return;
  }

  const { eventId, modalidade, utm } = params;

  // 1. Meta Pixel — Lead event with eventID for CAPI/browser deduplication
  if (window.fbq && isValidMetaId(config.metaPixelId)) {
    window.fbq(
      'track',
      'Lead',
      {
        content_name: 'MasterClass Quanto custa crescer no improviso?',
        content_category: 'MasterClass Empresarial',
        modalidade,
        utm_source: utm.utm_source || undefined,
        utm_campaign: utm.utm_campaign || undefined,
      },
      { eventID: eventId },
    );
  }

  // 2. Google Analytics 4 — generate_lead event
  if (window.gtag && isValidGa4Id(config.ga4Id)) {
    window.gtag('event', 'generate_lead', {
      event_category: 'MasterClass',
      event_label: modalidade,
      transaction_id: eventId,
      campaign_source: utm.utm_source || undefined,
      campaign_medium: utm.utm_medium || undefined,
      campaign_name: utm.utm_campaign || undefined,
    });
  }

  // 3. Google Ads — Conversion event (only if both AW-ID and Conversion Label are configured)
  if (
    window.gtag &&
    isValidGoogleAdsId(config.googleAdsId) &&
    config.googleAdsLabel.length >= 4
  ) {
    window.gtag('event', 'conversion', {
      send_to: `${config.googleAdsId}/${config.googleAdsLabel}`,
      transaction_id: eventId,
    });
  }
}
