// The game being copied: the language of the words, their length, the rows played, the word being typed, the options.
// Kept in this browser (localStorage 'pigment'), with an undo history for this visit.
import { langOf, type LangChoice } from 'descaps-common/i18n';
import { feedback } from '../../shared/feedback.ts';
import type { Flag, Layout, Row } from '../../shared/words.ts';
import { WORD_LANGS } from './dictionaries.ts';

export interface State {
  /** The language of the words (a key of WORD_LANGS), apart from the page's language. */
  words: string;
  len: number;
  rows: Row[];
  /** The word being typed. */
  cur: string;
  /** Suggest only words that may still be the answer. */
  hard: boolean;
  /** Show the rare words in the list. */
  rare: boolean;
  /** The keyboard chosen; the language's own when unset. */
  layout?: Layout;
  /** The kinds of words left out (proper nouns by default). */
  exclude: Partial<Record<Flag, boolean>>;
}

const KEY = 'pigment';

/** A first visit: one guess already played, in the page's language when it has words, else English. */
export function sample(pageLang: LangChoice): State {
  const words = WORD_LANGS[langOf(pageLang)] ? langOf(pageLang) : 'en';
  const [guess, answer] = WORD_LANGS[words].sample;
  return { words, len: guess.length, rows: [{ w: guess, p: feedback(guess, answer) }], cur: '', hard: false, rare: true, exclude: { proper: true } };
}

function valid(s: State | null): s is State {
  return !!s && Array.isArray(s.rows) && typeof s.cur === 'string' && !!WORD_LANGS[s.words]?.lengths[s.len] && typeof s.exclude === 'object';
}

export function load(pageLang: LangChoice): State {
  let s: State | null = null;
  try { s = JSON.parse(localStorage.getItem(KEY) as string); } catch {}
  return valid(s) ? s : sample(pageLang);
}
export const save = (s: State): void => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} };

const history: string[] = [];
/** Keeps the state as it is, for « Undo ». */
export const remember = (s: State): void => { history.push(JSON.stringify(s)); if (history.length > 100) history.shift(); };
/** The state before the last change, or null. */
export const undo = (): State | null => { const h = history.pop(); return h ? JSON.parse(h) : null; };
