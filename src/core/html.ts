/**
 * Sicheres HTML-Templating (XSS-Schutz): Jeder eingesetzte Wert wird escaped, ausser er ist
 * ausdrücklich als vertrauenswürdiges Markup markiert (`raw()` bzw. Rückgabe von `html```).
 * Benutzerinhalte (Namen, Antworten, Karten, Deck-Namen) dürfen NIE an raw() übergeben werden.
 */
export class Html {
  constructor(readonly s: string) {}
  toString(): string {
    return this.s;
  }
}

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v: unknown): string => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

/** Nur für statisches, im Code definiertes Markup (Icons, SVG). */
export const raw = (s: string): Html => new Html(s);

export type Part = Html | string | number | boolean | null | undefined | readonly Part[];

function part(v: Part): string {
  if (v === null || v === undefined || v === false || v === true) return '';
  if (v instanceof Html) return v.s;
  if (Array.isArray(v)) return v.map(part).join('');
  return esc(v);
}

export function html(strings: TemplateStringsArray, ...vals: Part[]): Html {
  let out = strings[0];
  for (let i = 0; i < vals.length; i++) out += part(vals[i]) + strings[i + 1];
  return new Html(out);
}

export const join = (parts: readonly Part[]): Html => new Html(parts.map(part).join(''));
