/**
 * Regions where Extended does not allow access (Schedule: Restricted Regions in Extended's
 * Terms of Use, read on 29 Nov 2026). Extended can change this list: re-check the Terms
 * regularly. Visitors in these places are blocked from the Extended trading features.
 */
const RESTRICTED_COUNTRIES = new Set([
  'AF', // Afghanistan
  'CA', // Canada
  'HK', // China (Hong Kong)
  'CU', // Cuba
  'IR', // Iran
  'IQ', // Iraq
  'MM', // Myanmar
  'YE', // Yemen
  'KP', // North Korea
  'RU', // Russia
  'SY', // Syria
  'SC', // Seychelles
  'PA', // Panama
  'GB', // United Kingdom
  'US', // United States
]);

/** Ukraine is restricted only for these regions (ISO 3166-2:UA codes without the "UA-" prefix). */
const RESTRICTED_UKRAINE_REGIONS = new Set([
  '43', // Crimea
  '14', // Donetsk
  '09', // Luhansk
  '65', // Kherson
  '23', // Zaporizhzhia
]);

export const REGION_BLOCKED_MESSAGE =
  'Trading through Extended is not available in your region. Extended does not allow access from your location.';

/** `country` and `region` come from Vercel's x-vercel-ip-country and x-vercel-ip-country-region headers. */
export function isRestrictedRegion(country: string | null | undefined, region?: string | null): boolean {
  const c = (country ?? '').trim().toUpperCase();
  if (!c) return false; // unknown location (for example local development): do not block
  if (RESTRICTED_COUNTRIES.has(c)) return true;
  if (c === 'UA') return RESTRICTED_UKRAINE_REGIONS.has((region ?? '').trim());
  return false;
}
