// The dictionaries (descaps-words, shared with Ensemble; copied into public/dict/ by the build) and what is done with
// their words, apart from the page. A dictionary is two files per language and length: <lang>-<L>.txt, every word
// concatenated (no separator: each is L letters), most common first; and <lang>-<L>.f.txt, one character per word
// whose code minus 48 is its flags (feminine, plural, conjugated verb, proper noun). descaps-words' meta.json says
// what each language has; shared/langs.ts how Pigment plays it.
import { feedback, GREEN, GREY, YELLOW, type Colour } from './feedback.ts';

/** What a word may be, for the games that refuse it as an answer. */
export const FLAGS = { feminine: 1, plural: 2, conjugated: 4, proper: 8 } as const;
export type Flag = keyof typeof FLAGS;

/** A language's word lists (descaps-words' meta.json). */
export interface WordList {
  /** The game's letters: the words use only these (accents folded, Ñ kept in Spanish). */
  letters: string;
  /** The flags its dictionary has, in the order the options are shown. */
  flags: Flag[];
  /** Where its words and frequencies come from (shown in the footer). */
  sources: string;
  /** Per word length: how many words, and how many of them are common (the rest are rare). */
  lengths: Record<string, { words: number; common: number }>;
}
export type WordLists = Record<string, WordList>;
/** A language of words as Pigment offers it: its lists, and how it is played (shared/langs.ts). */
export interface WordLang extends WordList {
  /** The keyboard shown first for this language. */
  layout: Layout;
  /** Examples of each flag, in this language: « PORTS, MERES ». */
  examples: Partial<Record<Flag, string>>;
}
export type WordLangs = Record<string, WordLang>;

/** The keyboards. < is Backspace and > Enter. */
export const LAYOUTS = {
  qwerty: ['QWERTYUIOP', 'ASDFGHJKL', '<ZXCVBNM>'],
  azerty: ['AZERTYUIOP', 'QSDFGHJKLM', '<WXCVBN>'],
  qwertz: ['QWERTZUIOP', 'ASDFGHJKL', '<YXCVBNM>'],
  // Spanish: QWERTY with Ñ after L.
  qwertyEs: ['QWERTYUIOP', 'ASDFGHJKLÑ', '<ZXCVBNM>']
} as const;
export type Layout = keyof typeof LAYOUTS;

/** A dictionary loaded in memory. */
export interface Dictionary {
  words: string[];
  /** How likely each word is to be the answer: high for common words, fading through the rare ones. */
  weights: number[];
  flags: Uint8Array;
  set: Set<string>;
  /** The first `common` words are common; the others are rare. */
  common: number;
}

/** Reads a dictionary's two files. Throws when the words file is not what it should be. */
export function parseDictionary(text: string, flagsText: string, length: number, common: number, letters: string): Dictionary {
  const t = text.trim(), fl = flagsText.trim();
  const ok = new RegExp(`^[${letters}]+$`);
  if (!t || t.length % length || !ok.test(t)) throw new Error('dictionary');
  const n = t.length / length, words = new Array<string>(n);
  for (let i = 0; i < n; i++) words[i] = t.slice(i * length, i * length + length);
  const s = 0.12 * common + 20;
  const weights = words.map((_, r) => Math.max(0.02, 1 / (1 + Math.exp((r - common) / s))) * (0.4 + 0.6 * Math.exp(-r / (0.35 * common))));
  const flags = new Uint8Array(n);
  if (fl.length === n) for (let i = 0; i < n; i++) flags[i] = fl.charCodeAt(i) - 48;
  return { words, weights, flags, set: new Set(words), common };
}

/** The flags to leave out, from the options the language has. */
export function excludedFlags(lang: WordLang, excluded: Partial<Record<Flag, boolean>>): number {
  return lang.flags.reduce((m, f) => (excluded[f] ? m | FLAGS[f] : m), 0);
}

/**
 * A row of the board: the word played, its colours, and what is known of each tile, if not all are settled:
 * « 0 » settled (coloured by the player, or certain when the word was added), « 1 » still to check; or deduced from the
 * other guesses: « 2 » the colour a green tile tells (a yellow may still be green), « 3 » a yellow that is certain,
 * « 4 » yellow or green, not known which (its colour stays grey).
 */
export interface Row {
  w: string;
  p: string;
  u?: string;
}

/** The same words without their colours: every tile grey and still to check, for the next board of a multi-board game. */
export function clearColours(rows: readonly Row[]): Row[] {
  return rows.map(({ w }) => ({ w, p: '0'.repeat(w.length), u: '1'.repeat(w.length) }));
}

/** Whether a tile has the small dot: still to check, or a deduced yellow, which is green when the answer has the letter twice. */
export const toCheck = (r: Row, i: number): boolean => r.u?.[i] === '1' || (r.u?.[i] === '2' && +r.p[i] === YELLOW);
/** Whether a tile is « yellow or green »: its letter is in the answer, but nothing says where. */
export const yellowOrGreen = (r: Row, i: number): boolean => r.u?.[i] === '4';
/** Whether a tile is settled: only those tell something of the other guesses. */
const settled = (r: Row, i: number): boolean => !r.u || r.u[i] === '0';

/**
 * Works out again what the green and yellow tiles of a letter tell of that letter in every guess. A green: green in the
 * same place; and, for each green in a place where the guess has another letter, yellow on its leftmost tile that can be.
 * Without a green, a yellow tells of the guesses that have the letter once: yellow in the same place, « yellow or green »
 * elsewhere. Only the tiles still to check are filled in; those deduced before from a tile that is gone are to check again.
 */
function deduce(rows: readonly Row[], letter: string): Row[] {
  const greens = new Set<number>(), yellows = new Set<number>();
  for (const r of rows) [...r.w].forEach((c, i) => {
    if (c !== letter || !settled(r, i)) return;
    if (+r.p[i] === GREEN) greens.add(i);
    else if (+r.p[i] === YELLOW) yellows.add(i);
  });
  return rows.map(r => {
    // Without `u`, every tile is settled.
    if (!r.u || !r.w.includes(letter)) return r;
    const p = [...r.p], u = [...r.u];
    const fill = (i: number, colour: Colour, known: '2' | '3' | '4'): void => { p[i] = `${colour}`; u[i] = known; };
    // Where the letter is known to be yellow, it cannot be green.
    const fillYellow = (i: number): void => fill(i, YELLOW, yellows.has(i) ? '3' : '2');
    const places = [...r.w].flatMap((c, i) => (c === letter ? [i] : []));
    for (const i of places) {
      if (u[i] > '1') { p[i] = '0'; u[i] = '1'; }
      if (u[i] === '1' && greens.has(i)) fill(i, GREEN, '2');
    }
    // The answer has the letter in these other places: as many yellows, given left to right as the game does.
    let elsewhere = [...greens].filter(i => !places.includes(i)).length;
    for (const i of places) {
      if (!elsewhere) break;
      if (+p[i] === GREEN) continue;
      if (u[i] === '1') fillYellow(i);
      // Settled as grey: the game gives no yellow after it.
      else if (+p[i] !== YELLOW) break;
      elsewhere--;
    }
    // The answer has the letter, and this guess has it once: it cannot be grey.
    const [only] = places;
    if (!greens.size && yellows.size && places.length === 1 && u[only] === '1') {
      if (yellows.has(only)) fillYellow(only);
      else fill(only, GREY, '4');
    }
    return { ...r, p: p.join(''), u: u.join('') };
  });
}

/** The rows after the player gives a tile a colour, with what a green or a yellow set, or taken off, changes in the others. */
export function colourTile(rows: readonly Row[], row: number, i: number, colour: Colour): Row[] {
  const { w, p, u } = rows[row], put = (s: string, c: string): string => s.slice(0, i) + c + s.slice(i + 1);
  const next = rows.map((r, n) => (n === row ? { w, p: put(p, `${colour}`), ...(u && { u: put(u, '0') }) } : r));
  return colour !== GREY || +p[i] !== GREY ? deduce(next, w[i]) : next;
}

/** The rows without one of them, nor what was deduced from its green and yellow tiles alone. */
export function removeRow(rows: readonly Row[], row: number): Row[] {
  const gone = rows[row];
  const letters = new Set([...gone.w].filter((_, i) => +gone.p[i] !== GREY && settled(gone, i)));
  return [...letters].reduce<Row[]>(deduce, rows.filter((_, n) => n !== row));
}

/** Whether a row's colours, as the game gives them for some answer, are those entered: « yellow or green » takes both. */
const fits = (r: Row, colours: string): boolean => {
  for (let i = 0; i < colours.length; i++) if (yellowOrGreen(r, i) ? +colours[i] === GREY : colours[i] !== r.p[i]) return false;
  return true;
};

/** The indexes of the words that fit every row and none of the excluded flags. */
export function candidates(d: Dictionary, rows: readonly Row[], exclude: number): number[] {
  // The rows without a « yellow or green » tile, nearly all of them, take one comparison of strings.
  const open = rows.filter(r => r.u?.includes('4')), exact = rows.filter(r => !open.includes(r)), out: number[] = [];
  for (let i = 0; i < d.words.length; i++) {
    if (d.flags[i] & exclude) continue;
    const w = d.words[i];
    if (exact.every(r => feedback(r.w, w) === r.p) && open.every(r => fits(r, feedback(r.w, w)))) out.push(i);
  }
  return out;
}

/**
 * The list's filter, as typed: letters the word contains (« RE »), a pattern with ? . _ or * for any letter
 * (« ?A??E »), and -LETTERS for letters it must not have (« -RS »). Returns a test for a word.
 */
export function listFilter(query: string, letters: string): (word: string) => boolean {
  let q = query.trim().toUpperCase().normalize('NFC');
  let without = '';
  const m = q.match(new RegExp(`-([${letters}]+)`));
  if (m) { without = m[1]; q = q.replace(m[0], '').trim(); }
  const keep = new RegExp(`[^${letters}?._*]`, 'g');
  const pattern = /[?._*]/.test(q) ? new RegExp('^' + q.replace(keep, '').replace(/[?_*]/g, '.') + '$') : null;
  return w => {
    if (without && [...without].some(c => w.includes(c))) return false;
    if (pattern) return pattern.test(w);
    return !q || w.includes(q);
  };
}

/** A letter typed or read, in the game's letters: accents folded (É → E), Ñ kept where the game has it. */
export function gameLetter(key: string, letters: string): string | null {
  const up = key.toUpperCase();
  if (up.length !== 1) return null;
  if (letters.includes(up)) return up;
  const folded = up.normalize('NFD').replace(/[̀-ͯ]/g, '');
  return folded.length === 1 && letters.includes(folded) ? folded : null;
}
