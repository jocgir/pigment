// The games being copied, one per language of words and length: the rows played, the word being typed and the filter. The state is
// the game shown, with the options, common to all games.
// Kept in this browser (localStorage): 'pigment' has the language and length shown last and the options, and
// 'pigment:<lang>-<length>' each game; 'pigment:own:<lang>-<length>' has the player's own words. One key per game, so that a damaged one, or another tab, leaves the others alone.
import { langOf, type LangChoice } from 'descaps-common/i18n';
import { noFilter, readFilter, type Filter } from '../../shared/filter.ts';
import { LAYOUTS, type Flag, type Layout, type Row } from '../../shared/words.ts';
import { WORD_LANGS } from './dictionaries.ts';

/** What is kept for each language and length. */
export interface Game {
  rows: Row[];
  /** The word being typed. */
  cur: string;
  /** The player's filter on the possible words. */
  filter: Filter;
}

export interface State extends Game {
  /** The language of the words (a key of WORD_LANGS), apart from the page's language. */
  words: string;
  len: number;
  /** Suggest only words that may still be the answer. */
  hard: boolean;
  /** Show the rare words in the list. */
  rare: boolean;
  /** The keyboard picked for each language of words; a language without one is automatic: its own keyboard. */
  layouts: Record<string, Layout>;
  /** The kinds of words left out (proper nouns by default). */
  exclude: Partial<Record<Flag, boolean>>;
}

const KEY = 'pigment';
const gameKey = (words: string, len: number): string => `${KEY}:${words}-${len}`;
const FIRST_LENGTH = 5;

/** The games of this visit, as saved: what is left when the browser keeps nothing (storage full or refused). */
const visit = new Map<string, string>();

/** What is saved under a key, or null when there is nothing, or nothing readable. */
function read(key: string): Record<string, unknown> | null {
  let text: string | null = null;
  try {
    text = localStorage.getItem(key);
  } catch {}
  try {
    const v: unknown = JSON.parse(text ?? visit.get(key) ?? 'null');
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
function write(key: string, value: unknown): void {
  const text = JSON.stringify(value);
  visit.set(key, text);
  try {
    localStorage.setItem(key, text);
  } catch {}
}

/** The game in some saved data: an empty one unless every row is a word of that length with its colours. */
function gameIn(data: Record<string, unknown> | null, words: string, len: number): Game {
  const { letters } = WORD_LANGS[words];
  const is = (v: unknown, chars: string, length: string): v is string =>
    typeof v === 'string' && new RegExp(`^[${chars}]{${length}}$`).test(v);
  const isRow = (r: Partial<Row> | null): boolean =>
    !!r &&
    is(r.w, letters, `${len}`) &&
    is(r.p, '012', `${len}`) &&
    (r.u === undefined || is(r.u, '0-9', `${len}`)) &&
    (r.doubt === undefined || r.doubt === true);
  return {
    rows: Array.isArray(data?.rows) && data.rows.every(isRow) ? data.rows : [],
    cur: is(data?.cur, letters, `0,${len}`) ? data.cur : '',
    filter: readFilter(data?.filter, letters),
  };
}

/** The keyboards that have all the letters of a language, and no other (the Spanish one, with Ñ, is for Spanish only). */
export const layoutsFor = (words: string): Layout[] => {
  const letters = [...WORD_LANGS[words].letters].sort().join('');
  return (Object.keys(LAYOUTS) as Layout[]).filter(l => [...LAYOUTS[l].join('').replace(/[<>]/g, '')].sort().join('') === letters);
};
/** The keyboard shown: the one picked for the language of the words, else that language's own. */
export const layoutOf = (s: State): Layout => s.layouts[s.words] ?? WORD_LANGS[s.words].layout;
/** Picks a keyboard for the language of the words, and for it only; null goes back to automatic. */
export function pickLayout(s: State, layout: Layout | null): void {
  if (layout) s.layouts[s.words] = layout;
  else delete s.layouts[s.words];
}
/** The keyboards in some saved data, without those that do not suit their language. */
const layoutsIn = (data: unknown): Record<string, Layout> =>
  Object.fromEntries(
    Object.entries(data ?? {}).filter(([words, l]) => Object.hasOwn(WORD_LANGS, words) && layoutsFor(words).includes(l as Layout)),
  );

/** The state of the last visit; on a first one, an empty board, in the page's language when it has words, else English. */
export function load(pageLang: LangChoice): State {
  const saved = read(KEY),
    known = typeof saved?.words === 'string' && Object.hasOwn(WORD_LANGS, saved.words);
  const words = known ? (saved.words as string) : WORD_LANGS[langOf(pageLang)] ? langOf(pageLang) : 'en';
  const len = known && WORD_LANGS[words].lengths[String(saved.len)] ? Number(saved.len) : FIRST_LENGTH;
  const s: State = {
    words,
    len,
    rows: [],
    cur: '',
    filter: noFilter(),
    hard: saved?.hard === true,
    rare: saved?.rare !== false,
    // Before there was a keyboard per language, one was for all: it is kept for the language shown last.
    layouts: layoutsIn(saved?.layouts ?? (known ? { [words]: saved.layout } : null)),
    exclude: saved?.exclude && typeof saved.exclude === 'object' ? saved.exclude : { proper: true },
  };
  // Before there was a game per length, the only one was with the options: it becomes the game of its language and length.
  const own = read(gameKey(words, len));
  const old = !own && Array.isArray(saved?.rows) && Number(saved.len) === len;
  Object.assign(s, gameIn(old ? saved : own, words, len));
  if (old) save(s);
  return s;
}

/** Saves the game shown, and what is common to all. */
export function save({ rows, cur, filter, ...common }: State): void {
  write(gameKey(common.words, common.len), { rows, cur, filter });
  write(KEY, common);
}

const ownKey = (words: string, len: number): string => `${KEY}:own:${words}-${len}`;

/** The player's own words of a language and length, missing from its dictionary. */
export function ownWords(words: string, len: number): string[] {
  const list = read(ownKey(words, len))?.words,
    ok = new RegExp(`^[${WORD_LANGS[words].letters}]{${len}}$`);
  return Array.isArray(list) ? list.filter((w): w is string => typeof w === 'string' && ok.test(w)) : [];
}

/** Keeps a word among the player's own, or forgets it. */
export function keepWord(words: string, len: number, word: string, keep: boolean): void {
  const others = ownWords(words, len).filter(w => w !== word);
  write(ownKey(words, len), { words: keep ? [...others, word] : others });
}

/**
 * A step to undo: the language and length shown, with their game as it was; without a game, only another one was shown.
 * The filter is in it only when the step cleared it: undoing another one leaves the filter as it is.
 */
interface Step {
  words: string;
  len: number;
  game?: Omit<Game, 'filter'> & Partial<Pick<Game, 'filter'>>;
}
const history: Step[] = [];
const push = (step: Step): void => {
  history.push(step);
  if (history.length > 100) history.shift();
};

/** Puts the game of a language and length in the state, as it was left. */
const open = (s: State, words: string, len: number): void => {
  Object.assign(s, { words, len }, gameIn(read(gameKey(words, len)), words, len));
};

/** Keeps the game shown as it is, for « Undo »; its filter too, before a step that clears it. */
export const remember = (s: State, withFilter = false): void =>
  push({ words: s.words, len: s.len, game: structuredClone({ rows: s.rows, cur: s.cur, ...(withFilter && { filter: s.filter }) }) });

/** Shows the game of another language or length, as it was left (empty at first). « Undo » comes back. */
export function show(s: State, words: string, len: number): void {
  save(s);
  push({ words: s.words, len: s.len });
  open(s, words, len);
}

/** Undoes the last step; false when there is none. Only the game it changed is touched, never another one or the options. */
export function undo(s: State): boolean {
  const step = history.pop();
  if (!step) return false;
  if (step.words !== s.words || step.len !== s.len) {
    save(s);
    open(s, step.words, step.len);
  }
  if (step.game) Object.assign(s, step.game);
  return true;
}
