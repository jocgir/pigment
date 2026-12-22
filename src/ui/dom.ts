// DOM helpers.
import { formatNumber, formatPercent } from 'descaps-common/i18n';
import { lang } from './lang.ts';

/** An element by id. The callers expect it to exist. */
export const $ = <E extends HTMLElement = HTMLElement>(id: string): E => document.getElementById(id) as E;
/** Escapes text for HTML (element content and quoted attributes). */
export const esc = (s: unknown): string =>
  String(s ?? '').replace(
    /[&<>"']/g,
    c => (({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }) as Record<string, string>)[c],
  );
/** A number in the page's language: « 6 603 », « 6,603 ». */
export const num = (n: number, digits = 0): string =>
  formatNumber(lang(), n, { maximumFractionDigits: digits, minimumFractionDigits: digits });
/** A share (0.42) as a percentage in the page's language: « 42 % », « 42% ». */
export const pct = (share: number, digits = 0): string => formatPercent(lang(), share, digits);
/** The message under the board. */
export const say = (text: string): void => {
  $('msg').textContent = text;
};
