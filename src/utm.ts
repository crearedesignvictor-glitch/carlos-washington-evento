export interface UtmData {
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_content: string;
  utm_term: string;
  gclid: string;
  fbclid: string;
  gbraid: string;
  wbraid: string;
  referrer: string;
  landing_page: string;
}

const STORAGE_KEY = 'cw_mc_utm_v1';

const TRACKED_KEYS: Array<keyof Omit<UtmData, 'referrer' | 'landing_page'>> = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'gclid',
  'fbclid',
  'gbraid',
  'wbraid',
];

function createEmptyUtm(): UtmData {
  return {
    utm_source: '',
    utm_medium: '',
    utm_campaign: '',
    utm_content: '',
    utm_term: '',
    gclid: '',
    fbclid: '',
    gbraid: '',
    wbraid: '',
    referrer: '',
    landing_page: '',
  };
}

export function captureUtmParams(): UtmData {
  let stored = createEmptyUtm();

  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UtmData>;
      stored = { ...stored, ...parsed };
    }
  } catch {
    // sessionStorage unavailable
  }

  const params = new URLSearchParams(window.location.search);
  let hasNewParams = false;

  for (const key of TRACKED_KEYS) {
    const val = params.get(key)?.trim();
    if (val) {
      stored[key] = val.slice(0, 180);
      hasNewParams = true;
    }
  }

  if (!stored.landing_page || hasNewParams) {
    stored.landing_page = `${window.location.origin}${window.location.pathname}`.slice(0, 300);
  }

  if (!stored.referrer && document.referrer) {
    stored.referrer = document.referrer.slice(0, 300);
  }

  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // Ignore storage quota errors
  }

  return stored;
}
