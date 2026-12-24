// The dictionaries (descaps-words, shared with Ensemble; copied into public/dict/ by the build) and what is done with
// their words, apart from the page. A dictionary is two files per language and length: <lang>-<L>.txt, every word
// concatenated (no separator: each is L letters), most common first; and <lang>-<L>.f.txt, one character per word
// whose code minus 48 is its flags (feminine, plural, conjugated verb, proper noun). descaps-words' meta.json says
// what each language has; shared/langs.ts how Pigment plays it.
import { certainTiles, feedback, GREEN, GREY, YELLOW, type Colour } from './feedback.ts';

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
  qwertyEs: ['QWERTYUIOP', 'ASDFGHJKLÑ', '<ZXCVBNM>'],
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
  const t = text.trim(),
    fl = flagsText.trim();
  const ok = new RegExp(`^[${letters}]+$`);
  if (!t || t.length % length || !ok.test(t)) throw new Error('dictionary');
  const n = t.length / length,
    words = new Array<string>(n);
  for (let i = 0; i < n; i++) words[i] = t.slice(i * length, i * length + length);
  const s = 0.12 * common + 20;
  const weights = words.map((_, r) => Math.max(0.02, 1 / (1 + Math.exp((r - common) / s))) * (0.4 + 0.6 * Math.exp(-r / (0.35 * common))));
  const flags = new Uint8Array(n);
  if (fl.length === n) for (let i = 0; i < n; i++) flags[i] = fl.charCodeAt(i) - 48;
  return { words, weights, flags, set: new Set(words), common };
}

/** A dictionary with the player's own words: common ones, after its own. */
export function withWords(d: Dictionary, own: readonly string[]): Dictionary {
  const added = [...new Set(own)].filter(w => !d.set.has(w));
  if (!added.length) return d;
  const at = d.common,
    put = <T>(list: readonly T[], items: readonly T[]): T[] => [...list.slice(0, at), ...items, ...list.slice(at)];
  const words = put(d.words, added),
    weight = d.weights[Math.max(0, at - 1)];
  return {
    words,
    weights: put(
      d.weights,
      added.map(() => weight),
    ),
    flags: Uint8Array.from(
      put(
        [...d.flags],
        added.map(() => 0),
      ),
    ),
    set: new Set(words),
    common: at + added.length,
  };
}

/** The flags to leave out, from the options the language has. */
export function excludedFlags(lang: WordLang, excluded: Partial<Record<Flag, boolean>>): number {
  return lang.flags.reduce((m, f) => (excluded[f] ? m | FLAGS[f] : m), 0);
}

/**
 * A row of the board: the word played, its colours, and what is known of each tile, if not all are settled:
 * « 0 » settled by the player, « 9 » certain when the word was added, if the answer is in the dictionary, « 1 » still to check; or deduced from the
 * other guesses: « 2 » the colour a green tile tells (a yellow may still be green), « 3 » a yellow that is certain,
 * « 4 » yellow or green, not known which (its colour stays grey), which the possible words may tell too.
 * After « Clear colours », a tile without a colour is not a grey one: « 5 » not entered yet; « 6 », « 7 » and « 8 » are
 * such tiles deduced as « 2 », « 3 » and « 4 », to be « not entered » again when the deduction is taken back.
 */
export interface Row {
  w: string;
  p: string;
  u?: string;
  /** The dictionary was wrong about this guess: it tells nothing of its tiles any more. */
  doubt?: true;
}

/** The same words without their colours: every tile is not entered yet, for the next board of a multi-board game. */
export function clearColours(rows: readonly Row[]): Row[] {
  return rows.map(({ w }) => ({ w, p: '0'.repeat(w.length), u: '5'.repeat(w.length) }));
}

/** « The rest is grey »: the tiles of a guess not entered yet become settled greys; the others stay as they are. */
export function restIsGrey(rows: readonly Row[], row: number): Row[] {
  return rows.map((r, n) => (n === row && r.u ? { ...r, u: r.u.replaceAll('5', '0') } : r));
}

/** Whether a tile is not entered yet: it tells nothing. */
export const notEntered = (r: Row, i: number): boolean => r.u?.[i] === '5';
/** Whether a guess had its colours cleared, and not all of them entered since. */
export const cleared = (r: Row): boolean => /[5-8]/.test(r.u ?? '');
/** Whether a tile is a deduced yellow that is green when the answer has the letter twice. */
const maybeGreen = (r: Row, i: number): boolean => (r.u?.[i] === '2' || r.u?.[i] === '6') && +r.p[i] === YELLOW;
/** Whether a tile has the small dot: still to check, or a deduced yellow that may be green. */
export const toCheck = (r: Row, i: number): boolean => r.u?.[i] === '1' || maybeGreen(r, i);
/** Whether a tile is « yellow or green »: its letter is in the answer, but nothing says where. */
export const yellowOrGreen = (r: Row, i: number): boolean => r.u?.[i] === '4' || r.u?.[i] === '8';
/** Whether a tile is settled by the player: only those tell something of the other guesses. */
const settled = (r: Row, i: number): boolean => !r.u || r.u[i] === '0';

/**
 * Works out again what the green and yellow tiles of a letter tell of that letter in every guess. A green: green in the
 * same place; and, for each green in a place where the guess has another letter, yellow on its leftmost tile that can be.
 * Without a green, a yellow tells of the guesses that have the letter once: yellow in the same place, « yellow or green »
 * elsewhere. Only the tiles still to check or not entered are filled in; those deduced before from a tile that is gone are
 * again what they were.
 */
function deduce(rows: readonly Row[], letter: string): Row[] {
  const greens = new Set<number>(),
    yellows = new Set<number>();
  for (const r of rows)
    [...r.w].forEach((c, i) => {
      if (c !== letter || !settled(r, i)) return;
      if (+r.p[i] === GREEN) greens.add(i);
      else if (+r.p[i] === YELLOW) yellows.add(i);
    });
  return rows.map(r => {
    // Without `u`, every tile is settled.
    if (!r.u || !r.w.includes(letter)) return r;
    const p = [...r.p],
      u = [...r.u];
    const free = (i: number): boolean => u[i] === '1' || u[i] === '5';
    // From « 5 », the same deductions are four further: « 6 », « 7 », « 8 ».
    const fill = (i: number, colour: Colour, known: 2 | 3 | 4): void => {
      p[i] = `${colour}`;
      u[i] = `${u[i] === '5' ? known + 4 : known}`;
    };
    // Where the letter is known to be yellow, it cannot be green.
    const fillYellow = (i: number): void => fill(i, YELLOW, yellows.has(i) ? 3 : 2);
    const places = [...r.w].flatMap((c, i) => (c === letter ? [i] : []));
    for (const i of places) {
      if (u[i] !== '0' && u[i] !== '9' && !free(i)) {
        p[i] = '0';
        u[i] = u[i] > '5' ? '5' : '1';
      }
      if (free(i) && greens.has(i)) fill(i, GREEN, 2);
    }
    // The answer has the letter in these other places: as many yellows, given left to right as the game does.
    let elsewhere = [...greens].filter(i => !places.includes(i)).length;
    for (const i of places) {
      if (!elsewhere) break;
      if (+p[i] === GREEN) continue;
      if (free(i)) fillYellow(i);
      // Settled as grey: the game gives no yellow after it.
      else if (+p[i] !== YELLOW) break;
      elsewhere--;
    }
    // The answer has the letter, and this guess has it once: it cannot be grey.
    const [only] = places;
    if (!greens.size && yellows.size && places.length === 1 && free(only)) {
      if (yellows.has(only)) fillYellow(only);
      else fill(only, GREY, 4);
    }
    return { ...r, p: p.join(''), u: u.join('') };
  });
}

/** A guess with what the tiles settled in the others tell of its letters; the others stay as they are. */
const told = (rows: readonly Row[], row: number): Row => [...new Set(rows[row].w)].reduce<readonly Row[]>(deduce, rows)[row];

/** The rows once the dictionary was wrong about a guess: the tiles that it alone made certain are to check. */
export function doubtRow(rows: readonly Row[], row: number): Row[] {
  const r = rows[row],
    next = [...rows];
  next[row] = { ...r, p: [...r.p].map((c, i) => (r.u?.[i] === '9' ? '0' : c)).join(''), u: r.u?.replaceAll('9', '1'), doubt: true };
  next[row] = told(next, row);
  return next;
}

/** The rows once the player said that the game shows a guess as it is here: all its tiles are theirs. */
export function confirmRow(rows: readonly Row[], row: number): Row[] {
  const { w, p } = rows[row];
  return [...new Set(w)].reduce<Row[]>(
    deduce,
    rows.map((r, n) => (n === row ? { w, p, u: '0'.repeat(w.length) } : r)),
  );
}

/**
 * The rows after the player gives a tile a colour, with what a green or a yellow set, or taken off, changes in the others.
 * Another colour than the one the dictionary made certain: the dictionary was wrong about this guess.
 */
export function colourTile(rows: readonly Row[], row: number, i: number, colour: Colour): Row[] {
  const { w, p, u } = rows[row],
    wrong = u?.[i] === '9' && +p[i] !== colour,
    put = (s: string, c: string): string => s.slice(0, i) + c + s.slice(i + 1);
  const next = rows.map((r, n) => (n === row ? { ...r, p: put(p, `${colour}`), ...(u && { u: put(u, '0') }) } : r));
  const all = colour !== GREY || +p[i] !== GREY ? deduce(next, w[i]) : next;
  return wrong ? doubtRow(all, row) : all;
}

/** The rows without one of them, nor what was deduced from its green and yellow tiles alone. */
export function removeRow(rows: readonly Row[], row: number): Row[] {
  const gone = rows[row];
  const letters = new Set([...gone.w].filter((_, i) => +gone.p[i] !== GREY && settled(gone, i)));
  return [...letters].reduce<Row[]>(
    deduce,
    rows.filter((_, n) => n !== row),
  );
}

/**
 * The rows with a word added, coloured as far as the possible words tell. Without any (none fits, or the dictionary is
 * not there), what the green and yellow tiles of the other guesses tell of its letters.
 */
export function addWord(rows: readonly Row[], word: string, words: readonly string[]): Row[] {
  const { pattern, unsure } = certainTiles(word, words),
    all = [...rows, { w: word, p: pattern, u: unsure }];
  return words.length ? all : [...rows, told(all, rows.length)];
}

/**
 * Works out again the « yellow or green » tiles after another guess changed: a tile to check is one when no word that fits
 * the guesses before it colours it grey; one that neither those words nor a letter's tiles tell any more is to check
 * again. Guesses whose colours were cleared, or that the dictionary was wrong about, are left to what the letters tell.
 */
export function remark(d: Dictionary, rows: readonly Row[], exclude: number): Row[] {
  const out = [...rows],
    open = (r: Row): r is Required<Row> => !r.doubt && /[14]/.test(r.u ?? ''),
    last = rows.map(open).lastIndexOf(true);
  if (last < 0) return out;
  let words = d.words.filter((_, i) => !(d.flags[i] & exclude));
  rows.slice(0, last + 1).forEach((r, n) => {
    if (open(r)) {
      const { pattern, unsure } = certainTiles(r.w, words),
        p = [...r.p],
        u = [...r.u];
      const neverGrey = (i: number): boolean => unsure[i] === '4' || (unsure[i] === '9' && +pattern[i] !== GREY);
      [...r.w].forEach((c, i) => {
        if (u[i] === '1' && neverGrey(i)) u[i] = '4';
        else if (u[i] === '4' && !neverGrey(i)) {
          const alone = deduce(rows, c)[n];
          p[i] = alone.p[i];
          u[i] = alone.u![i];
        }
      });
      out[n] = { ...r, p: p.join(''), u: u.join('') };
    }
    if (n < last) words = words.filter(fitting([out[n]]));
  });
  return out;
}

const allGreen = (r: Row): boolean => /^2+$/.test(r.p);
/**
 * The letters green in each place whatever the dictionary holds, from the tiles settled by the player alone: their greens,
 * and the letters that have only as many places left as the answer has them at least. A place is closed to a letter by
 * its own yellow or grey there, or by another letter's green, those found here included.
 */
function provenGreens(rows: readonly Row[]): Set<string>[] {
  const greens = [...(rows[0]?.w ?? '')].map(() => new Set<string>()),
    closed = greens.map(() => new Set<string>()),
    // How many times the answer has each letter, at least: as many as one guess has it green or yellow.
    least = new Map<string, number>();
  for (const r of rows) {
    const times = new Map<string, number>();
    [...r.w].forEach((c, i) => {
      if (!settled(r, i)) return;
      (+r.p[i] === GREEN ? greens : closed)[i].add(c);
      if (+r.p[i] !== GREY) times.set(c, (times.get(c) ?? 0) + 1);
    });
    for (const [c, n] of times) least.set(c, Math.max(n, least.get(c) ?? 0));
  }
  for (let more = true; more; ) {
    more = false;
    for (const [c, n] of least) {
      // The greens of the letter count among its places: one of them may be the letter that a yellow tells.
      const places = greens.filter((g, i) => (g.size ? g.has(c) : !closed[i].has(c)));
      if (places.length !== n || places.every(g => g.has(c))) continue;
      for (const g of places) g.add(c);
      more = true;
    }
  }
  return greens;
}

/** Whether no tile of an all green guess is green because of the dictionary alone. */
function sure(rows: readonly Row[], r: Row): boolean {
  const greens = provenGreens(rows);
  return [...r.w].every((c, i) => r.u?.[i] !== '9' || greens[i].has(c));
}

/** The word found, when a guess (wherever it is on the board) is all green and what the player entered proves it, else null. */
export const solved = (rows: readonly Row[]): string | null => rows.find(r => allGreen(r) && sure(rows, r))?.w ?? null;

/**
 * The guess to ask the player about, or null: it is all green, but only if the answer is in the dictionary, so that the
 * game may show something else.
 */
export function toConfirm(rows: readonly Row[]): number | null {
  const n = solved(rows) ? -1 : rows.findIndex(allGreen);
  return n < 0 ? null : n;
}

/** What a tile's colour may be, when it is not exactly the one it shows: null for any, else the colours. */
function accepted(r: Row, i: number): string | null {
  if (notEntered(r, i)) return null;
  // On a guess whose colours were cleared, a deduced yellow must not drop an answer that has the letter twice.
  return yellowOrGreen(r, i) || (r.u?.[i] === '6' && maybeGreen(r, i)) ? '12' : r.p[i];
}

/** The test for a word that fits every row. */
function fitting(rows: readonly Row[]): (answer: string) => boolean {
  // The rows whose colours are all known, nearly all of them, take one comparison of strings; the others, one per tile
  // that tells something, and none at all when nothing is entered.
  const exact: Row[] = [],
    open: { w: string; tiles: (readonly [i: number, colours: string])[] }[] = [];
  for (const r of rows) {
    const may = [...r.p].map((_, i) => accepted(r, i));
    if (may.every((c, i) => c === r.p[i])) exact.push(r);
    else if (may.some(c => c)) open.push({ w: r.w, tiles: may.flatMap((c, i) => (c ? [[i, c] as const] : [])) });
  }
  const fits = (w: string, tiles: (readonly [number, string])[], answer: string): boolean => {
    const real = feedback(w, answer);
    return tiles.every(([i, colours]) => colours.includes(real[i]));
  };
  return answer => exact.every(r => feedback(r.w, answer) === r.p) && open.every(r => fits(r.w, r.tiles, answer));
}

/** The indexes of the words that fit every row and none of the excluded flags. */
export function candidates(d: Dictionary, rows: readonly Row[], exclude: number): number[] {
  const fits = fitting(rows),
    out: number[] = [];
  for (let i = 0; i < d.words.length; i++) if (!(d.flags[i] & exclude) && fits(d.words[i])) out.push(i);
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
  if (m) {
    without = m[1];
    q = q.replace(m[0], '').trim();
  }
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
