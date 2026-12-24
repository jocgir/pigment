// What to tell the player when no word of the dictionary fits: the tiles whose colour alone keeps every word out, and what
// the colours entered say of the word, without the dictionary.
import { feedback, GREEN, GREY, YELLOW, type Colour } from './feedback.ts';
import { candidates, colourTile, notEntered, yellowOrGreen, type Dictionary, type Row } from './words.ts';

/** A tile of the board: its guess and its place. */
export interface Tile {
  row: number;
  i: number;
}

/** Whether a tile only follows from others, so that changing one of those changes it too. */
const deduced = (r: Row, i: number): boolean => /[2-8]/.test(r.u?.[i] ?? '');

/**
 * The tiles that, given another colour, would let words fit: those certain only because of the dictionary first, then
 * those never checked, then those the player set; within each, those that let the most words fit.
 */
export function tilesToCheck(d: Dictionary, rows: readonly Row[], exclude: number): Tile[] {
  // The words that all the tiles entered but one agree with, by that tile and the colour it should have.
  const fixes = new Map<string, { row: number; i: number; colour: Colour; words: string[] }>();
  d.words.forEach((word, k) => {
    if (d.flags[k] & exclude) return;
    let fix: { row: number; i: number; colour: Colour } | null = null;
    for (let row = 0; row < rows.length; row++) {
      const r = rows[row],
        real = feedback(r.w, word);
      for (let i = 0; i < real.length; i++) {
        if (real[i] === r.p[i] || notEntered(r, i)) continue;
        // A deduced yellow may be green, as its dot says; the other deduced tiles are worked out again below.
        const dot = r.u?.[i] === '2' && +r.p[i] === YELLOW && +real[i] === GREEN;
        if (deduced(r, i) && !dot) continue;
        if (fix) return;
        fix = { row, i, colour: +real[i] as Colour };
      }
    }
    if (!fix) return;
    const key = Object.values(fix).join();
    const known = fixes.get(key);
    if (known) known.words.push(word);
    else fixes.set(key, { ...fix, words: [word] });
  });
  const tiles = new Map<string, Tile & { order: number; fit: number }>();
  for (const { row, i, colour, words } of fixes.values()) {
    const { u } = rows[row];
    // Taken as set by the player: the other tiles of its guess stay, although the dictionary was wrong about one.
    const own = rows.map((r, n) => (n === row && u ? { ...r, u: u.slice(0, i) + '0' + u.slice(i + 1) } : r));
    const fit = candidates({ ...d, words, flags: new Uint8Array(words.length) }, colourTile(own, row, i, colour), 0).length;
    if (!fit) continue;
    const key = `${row},${i}`,
      order = u?.[i] === '9' ? 0 : u && u[i] !== '0' ? 1 : 2;
    tiles.set(key, { row, i, order, fit: fit + (tiles.get(key)?.fit ?? 0) });
  }
  return [...tiles.values()].sort((a, b) => a.order - b.order || b.fit - a.fit).map(({ row, i }) => ({ row, i }));
}

/** What is known of the word: its green letters in place, those it has elsewhere, with the places they are not in, and those it has not. */
export interface Known {
  places: (string | null)[];
  has: { letter: string; not: number[] }[];
  without: string[];
}

/** What the colours entered say of the word. What only the dictionary told does not count, since no word fits. */
export function knownOf(rows: readonly Row[], length: number): Known {
  const places = new Array<string | null>(length).fill(null),
    // How many times the word has each letter, at least, and the places it is not in.
    least = new Map<string, number>(),
    not = new Map<string, Set<number>>(),
    grey = new Set<string>(),
    maybe = new Set<string>();
  for (const r of rows) {
    const times = new Map<string, number>();
    [...r.w].forEach((c, i) => {
      if (notEntered(r, i) || r.u?.[i] === '9') return;
      if (yellowOrGreen(r, i)) {
        maybe.add(c);
        return;
      }
      if (+r.p[i] !== GREY) times.set(c, (times.get(c) ?? 0) + 1);
      else grey.add(c);
      if (+r.p[i] === GREEN) places[i] = c;
      // A deduced yellow with its dot may be green.
      else if (r.u?.[i] !== '2' && r.u?.[i] !== '6') not.set(c, (not.get(c) ?? new Set()).add(i));
    });
    for (const [c, n] of times) least.set(c, Math.max(n, least.get(c) ?? 0));
  }
  return {
    places,
    has: [...least]
      .filter(([c, n]) => n > places.filter(p => p === c).length)
      .map(([letter]) => ({ letter, not: [...(not.get(letter) ?? [])].filter(i => !places[i]).sort((a, b) => a - b) })),
    without: [...grey].filter(c => !least.has(c) && !maybe.has(c)),
  };
}
