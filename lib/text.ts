/** Turns an ALL-CAPS label ("FEED", "ARKADAŞLAR") into sentence case; leaves mixed-case text alone. */
export function softCase(s: string, locale?: string): string {
  if (!s || s !== s.toLocaleUpperCase(locale) || s === s.toLocaleLowerCase(locale)) return s;
  const lower = s.toLocaleLowerCase(locale);
  return lower.charAt(0).toLocaleUpperCase(locale) + lower.slice(1);
}
