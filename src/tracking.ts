import type { UtmData } from './utm.ts';

/**
 * Non-essential cookies and unused third-party tracking tools (Meta Pixel, GA4, Google Ads)
 * are intentionally disabled so visitors access the landing page directly with no tracking scripts
 * or non-essential cookies loaded.
 */
export function trackVerifiedConversion(_params: {
  eventId: string;
  modalidade: 'Presencial' | 'Online';
  utm: UtmData;
}): void {
  // No-op while non-essential tracking tools are disabled.
}
