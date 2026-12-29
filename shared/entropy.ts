// Which next word tells the most: for each possible guess, the colours it would get against every candidate split the
// candidates into groups; the expected information (entropy, in bits) of that split, weighted by how common each
// candidate is, says how well the guess cuts the list. Run in a worker (src/ui/worker.ts): it is the slow part.

export interface EntropyInput {
  /** The word length. */
  length: number;
  /** The game's letters, in order (index = code): A–Z, plus Ñ in Spanish. */
  letters: string;
  /** The candidates, concatenated. */
  candidates: string;
  /** Each candidate's weight (how likely it is to be the answer). */
  weights: ArrayLike<number>;
  /** The guesses to score, concatenated. */
  guesses: string;
}

/** A guess's score: its index in `guesses`, its entropy in bits, and the expected number of candidates left. */
export type Scored = [index: number, bits: number, left: number];

/** Scores every guess; `progress(share)` is called now and then. */
export function scoreGuesses(
  { length: L, letters, candidates, weights, guesses }: EntropyInput,
  progress?: (share: number) => void,
): Scored[] {
  const N = weights.length,
    P = guesses.length / L,
    code = new Map([...letters].map((c, i) => [c, i]));
  const pw: number[] = [];
  for (let i = 0; i < L; i++) pw.push(3 ** i);
  const C = new Uint8Array(N * L),
    G = new Uint8Array(P * L);
  for (let i = 0; i < N * L; i++) C[i] = code.get(candidates[i]) ?? 0;
  for (let i = 0; i < P * L; i++) G[i] = code.get(guesses[i]) ?? 0;
  let W = 0;
  for (let i = 0; i < N; i++) W += weights[i];
  const n3 = 3 ** L,
    ws = new Float64Array(n3),
    nc = new Int32Array(n3),
    touched = new Int32Array(N),
    lc = new Int8Array(letters.length),
    out: Scored[] = [];
  for (let g = 0; g < P; g++) {
    const go = g * L;
    let t = 0;
    for (let c = 0; c < N; c++) {
      const co = c * L;
      let pattern = 0;
      for (let i = 0; i < L; i++) {
        const a = G[go + i],
          b = C[co + i];
        if (a === b) pattern += 2 * pw[i];
        else lc[b]++;
      }
      for (let i = 0; i < L; i++) {
        const a = G[go + i];
        if (a !== C[co + i] && lc[a] > 0) {
          pattern += pw[i];
          lc[a]--;
        }
      }
      for (let i = 0; i < L; i++) lc[C[co + i]] = 0;
      if (nc[pattern] === 0) touched[t++] = pattern;
      nc[pattern]++;
      ws[pattern] += weights[c];
    }
    let H = 0,
      R = 0;
    for (let k = 0; k < t; k++) {
      const x = touched[k],
        p = ws[x] / W;
      H -= p * Math.log2(p);
      R += p * nc[x];
      ws[x] = 0;
      nc[x] = 0;
    }
    out.push([g, H, R]);
    if (progress && g % 60 === 0) progress(g / P);
  }
  return out;
}

/** A guess's place among the next words: its index in `guesses`, what is shown of it, and the score that orders it. */
export interface Ranked {
  index: number;
  /** How many of the possible words it leaves on average. */
  left: number;
  /** Its chance of being the answer; 0 when it cannot be. */
  chance: number;
  score: number;
}

/**
 * The guesses, best first: how much each cuts the list, in bits, plus its chance of being the answer times the bits
 * that finding it would give. `total` is the number of possible words and `sampled` how many of them the guesses were
 * scored against: the words left are counted in that sample, so they are brought back to the whole list.
 */
export function rankGuesses(scored: readonly Scored[], total: number, sampled: number, chanceOf: (index: number) => number): Ranked[] {
  return scored
    .map(([index, bits, left]) => {
      const chance = chanceOf(index);
      return { index, left: (left * total) / sampled, chance, score: bits + chance * Math.log2(total) };
    })
    .sort((a, b) => b.score - a.score);
}

/**
 * The length of each score's bar, from 0 to 1. A full bar is a guess that would settle the whole list (log2 of the
 * number of possible words), or the best score when it is higher: a lower score never gets a longer bar.
 */
export function barShares(scores: readonly number[], total: number): number[] {
  const full = Math.max(Math.log2(total), ...scores) || 1;
  return scores.map(score => score / full);
}
