// The player's filter: letters the word has, letters it has not, letters at given places. It is a hypothesis, not what the
// game showed: it narrows the possible words that the page shows, never the colours, the word found or the help when no
// word fits, which all come from the possible words before it.
import { gameLetter, solved, type Dictionary, type Row } from './words.ts';

/** The three fields, as read(): the game's letters, and ? for any letter in the pattern. */
export interface Filter {
  /** Letters the word has, in any order, each as many times as written. */
  with: string;
  /** Letters the word has not. */
  without: string;
  /** Letters at given places; the places missing at its end may be any letter. */
  pattern: string;
}
export type FilterField = keyof Filter;
export const FILTER_FIELDS: readonly FilterField[] = ['with', 'without', 'pattern'];
export const noFilter = (): Filter => ({ with: '', without: '', pattern: '' });

/** A field as typed, in the game's letters (É → E, others ignored); in the pattern, ? . _ and * are any letter. */
export function readField(field: FilterField, typed: unknown, letters: string): string {
  if (typeof typed !== 'string') return '';
  // NFKC also gives « ? » and « A » for their full-width forms, and three dots for the « … » that phones make of them.
  return [...typed.normalize('NFKC')].map(c => (field === 'pattern' && '?._*'.includes(c) ? '?' : (gameLetter(c, letters) ?? ''))).join('');
}

/** A filter from saved data: a field that is missing or damaged is empty. */
export function readFilter(data: unknown, letters: string): Filter {
  const f = (data ?? {}) as Partial<Record<FilterField, unknown>>;
  return Object.fromEntries(FILTER_FIELDS.map(k => [k, readField(k, f[k], letters)])) as unknown as Filter;
}

/** Whether nothing is written in the filter. */
export const isBlank = (f: Filter): boolean => FILTER_FIELDS.every(k => !f[k]);

/** The test for a word that the filter keeps. */
export function filterTest(f: Filter): (word: string) => boolean {
  const least = new Map<string, number>();
  for (const c of f.with) least.set(c, (least.get(c) ?? 0) + 1);
  const places = [...f.pattern].flatMap((c, i) => (c === '?' ? [] : [[i, c] as const]));
  return w =>
    f.pattern.length <= w.length &&
    places.every(([i, c]) => w[i] === c) &&
    ![...f.without].some(c => w.includes(c)) &&
    [...least].every(([c, n]) => w.split(c).length > n);
}

/**
 * What the filter does: nothing (« off »), some words kept (« on »), every possible word left out by it alone (« none »),
 * because its pattern is longer than the words (« long »).
 */
export type FilterEffect = 'off' | 'on' | 'none' | 'long';

/** The possible words (indexes) that the filter keeps, and what it does. Once the word is found, there is nothing to suppose. */
export function sift(
  d: Dictionary,
  possible: readonly number[],
  rows: readonly Row[],
  f: Filter,
  length: number,
): { kept: readonly number[]; effect: FilterEffect } {
  const long = f.pattern.length > length;
  if (solved(rows) || !(f.with || f.without || long || /[^?]/.test(f.pattern))) return { kept: possible, effect: 'off' };
  const fits = filterTest(f),
    kept = possible.filter(i => fits(d.words[i]));
  return { kept, effect: kept.length || !possible.length ? 'on' : long ? 'long' : 'none' };
}
