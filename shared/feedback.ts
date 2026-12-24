// The colours a game gives a guess against the answer, as a string of digits, one per letter:
// 2 green (right letter, right place), 1 yellow (in the word, elsewhere), 0 grey (not there, or not that many times).
// Doubled letters follow the game: greens first, then yellows left to right while the answer has some of that letter left.

/** A tile's colour. */
export type Colour = 0 | 1 | 2;
export const GREY: Colour = 0;
export const YELLOW: Colour = 1;
export const GREEN: Colour = 2;

/** The pattern of `guess` against `answer` (same length): « 20100 ». */
export function feedback(guess: string, answer: string): string {
  const n = guess.length,
    out: number[] = new Array(n).fill(0),
    left: Record<string, number> = {};
  for (let i = 0; i < n; i++) {
    if (guess[i] === answer[i]) out[i] = GREEN;
    else left[answer[i]] = (left[answer[i]] || 0) + 1;
  }
  for (let i = 0; i < n; i++) {
    if (!out[i] && left[guess[i]] > 0) {
      out[i] = YELLOW;
      left[guess[i]]--;
    }
  }
  return out.join('');
}

/**
 * What the candidates say of each tile of a word being added: the ones they all colour the same way are certain, and are
 * filled in. Returns the pattern (uncertain tiles grey) and what is known of each tile, as in a row of the board: « 9 »
 * certain as far as the dictionary goes, « 4 » yellow or green (no candidate colours it grey), « 1 » to check.
 */
export function certainTiles(guess: string, candidates: readonly string[]): { pattern: string; unsure: string } {
  // The colours seen on each tile, one bit each.
  const seen = new Array<number>(guess.length).fill(0);
  const mayBeGrey = (m: number): boolean => m !== 1 << GREY && (m & (1 << GREY)) !== 0;
  for (const answer of candidates) {
    const f = feedback(guess, answer);
    for (let i = 0; i < seen.length; i++) seen[i] |= 1 << +f[i];
    if (seen.every(mayBeGrey)) break;
  }
  const only = [GREY, YELLOW, GREEN].map(c => 1 << c);
  return {
    pattern: seen.map(m => Math.max(GREY, only.indexOf(m))).join(''),
    unsure: seen.map(m => (only.includes(m) ? '9' : m && !mayBeGrey(m) ? '4' : '1')).join(''),
  };
}
