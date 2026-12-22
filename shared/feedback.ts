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
 * The tiles of `guess` that every candidate colours the same way: those are certain, and are filled in when a word is
 * added. Returns the pattern (uncertain tiles grey) and the mask of uncertain tiles (« 1 » to check, « 0 » certain).
 */
export function certainTiles(guess: string, candidates: readonly string[]): { pattern: string; unsure: string } {
  const n = guess.length;
  if (!candidates.length) return { pattern: '0'.repeat(n), unsure: '1'.repeat(n) };
  const first = feedback(guess, candidates[0]),
    same = new Array<boolean>(n).fill(true);
  for (let k = 1; k < candidates.length; k++) {
    const f = feedback(guess, candidates[k]);
    let any = false;
    for (let i = 0; i < n; i++)
      if (same[i]) {
        if (f[i] !== first[i]) same[i] = false;
        else any = true;
      }
    if (!any) break;
  }
  return {
    pattern: [...first].map((c, i) => (same[i] ? c : '0')).join(''),
    unsure: same.map(s => (s ? '0' : '1')).join(''),
  };
}
