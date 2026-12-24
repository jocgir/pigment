// The languages Pigment offers: descaps-words' lists (which test their own files) with how Pigment plays them
// (shared/langs.ts). Every language of descaps-words is offered; its keyboard has every letter; its examples are
// words of it, flagged as they say.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import meta from 'descaps-words/meta.json' with { type: 'json' };
import { PLAY, wordLangs } from '../shared/langs.ts';
import { feedback, type Colour } from '../shared/feedback.ts';
import {
  addWord,
  candidates,
  clearColours,
  colourTile,
  FLAGS,
  LAYOUTS,
  notEntered,
  parseDictionary,
  remark,
  restIsGrey,
  toCheck,
  yellowOrGreen,
  type Row,
  type WordLists,
} from '../shared/words.ts';

const lists = meta as unknown as WordLists;
const langs = wordLangs(lists);
const dir = dirname(createRequire(import.meta.url).resolve('descaps-words/meta.json'));
const load = (code: string, len: number) =>
  parseDictionary(
    readFileSync(join(dir, `${code}-${len}.txt`), 'utf8'),
    readFileSync(join(dir, `${code}-${len}.f.txt`), 'utf8'),
    len,
    lists[code].lengths[len].common,
    lists[code].letters,
  );

test('every language of descaps-words is offered, and only those', () => {
  assert.deepEqual(Object.keys(langs).sort(), Object.keys(lists).sort());
  assert.deepEqual(Object.keys(PLAY).sort(), Object.keys(lists).sort());
});

test('every language: its keyboard has every letter, and examples for every flag it knows', () => {
  for (const [code, l] of Object.entries(langs)) {
    assert.ok(
      [...l.letters].every(c => LAYOUTS[l.layout].join('').includes(c)),
      `${code}: keyboard`,
    );
    for (const f of l.flags) assert.ok(l.examples[f], `${code}: an example of ${f}`);
  }
});

test('every language: its examples are words flagged as they say', () => {
  for (const [code, l] of Object.entries(langs)) {
    for (const f of l.flags)
      for (const w of l.examples[f]!.split(', ')) {
        const d = load(code, w.length),
          i = d.words.indexOf(w);
        assert.ok(i >= 0, `${code}: ${w} is a word`);
        assert.ok(d.flags[i] & FLAGS[f], `${code}: ${w} is flagged ${f}`);
      }
  }
});

test('colours entered one by one, in any order, on cleared guesses: what is deduced is always true of real answers, which stay among the possible words at each step', () => {
  // The same draws at every run.
  let seed = 10;
  const draw = (n: number): number => {
    seed = (seed * 48271) % 2147483647;
    return seed % n;
  };
  let either = 0,
    certain = 0,
    settled = 0,
    twice = 0;
  for (const [code, len] of [
    ['fr', 5],
    ['en', 5],
    ['es', 6],
    ['de', 8],
    ['it', 11],
  ] as const) {
    const d = load(code, len);
    for (let game = 0; game < 12; game++) {
      const a = draw(d.words.length),
        answer = d.words[a];
      let rows: Row[] = clearColours(Array.from({ length: 5 }, () => ({ w: d.words[draw(d.words.length)], p: '' })));
      const real = rows.map(r => feedback(r.w, answer));
      // The answer alone, as a dictionary: whether it is still possible is asked after each tile.
      const alone = { ...d, words: [answer], flags: new Uint8Array(1) };
      const stays = (): void => assert.deepEqual(candidates(alone, rows, 0), [0], `${code} ${answer}: ${JSON.stringify(rows)}`);
      stays();
      // The tiles are coloured as the game does, in any order, but the « yellow or green » ones, left as they are.
      const left = rows.flatMap((_, ri) => Array.from({ length: len }, (_, i) => [ri, i] as const));
      while (left.length) {
        const [[ri, i]] = left.splice(draw(left.length), 1);
        if (yellowOrGreen(rows[ri], i)) continue;
        // Now and then a wrong colour, taken back at once.
        if (!draw(4)) rows = colourTile(rows, ri, i, draw(3) as Colour);
        rows = colourTile(rows, ri, i, +real[ri][i] as Colour);
        stays();
        // As soon as only greys are left in a guess, they are settled at once.
        rows.forEach((r, n) => {
          const rest = [...r.w].flatMap((_, k) => (notEntered(r, k) ? [k] : []));
          if (rest.length && rest.every(k => real[n][k] === '0')) {
            rows = restIsGrey(rows, n);
            settled++;
            stays();
          }
        });
        rows.forEach((r, n) =>
          [...r.p].forEach((c, k) => {
            const it = `${code} ${answer}: ${r.w} ${r.p} ${r.u}, tile ${k + 1}`;
            if (yellowOrGreen(r, k)) {
              either++;
              assert.notEqual(real[n][k], '0', it);
            } else if (notEntered(r, k)) assert.equal(c, '0', it);
            else if (!toCheck(r, k)) {
              if (r.u![k] === '7') certain++;
              assert.equal(real[n][k], c, it);
            } else {
              if (real[n][k] === '2') twice++;
              assert.notEqual(real[n][k], '0', it);
            }
          }),
        );
      }
      assert.ok(candidates(d, rows, 0).includes(a), 'and in the whole dictionary');
      // A tile passed over while « yellow or green » may have changed since: it gets its colour now.
      rows.forEach((r, n) =>
        [...r.w].forEach((_, k) => {
          if (toCheck(rows[n], k) || notEntered(rows[n], k)) rows = colourTile(rows, n, k, +real[n][k] as Colour);
        }),
      );
      assert.ok(candidates(d, rows, 0).includes(a), `${code} ${answer}: ${JSON.stringify(rows)}`);
    }
  }
  assert.ok(either > 100 && certain > 100 && settled > 50 && twice > 10, `every kind was met: ${[either, certain, settled, twice]}`);
});

test('words added to a game: a tile that cannot be grey never drops the real answer, whatever is left to click', () => {
  // The same draws at every run.
  let seed = 20;
  const draw = (n: number): number => {
    seed = (seed * 48271) % 2147483647;
    return seed % n;
  };
  let either = 0;
  for (const [code, len] of [
    ['fr', 6],
    ['en', 5],
    ['es', 5],
    ['pt', 7],
  ] as const) {
    const d = load(code, len);
    for (let game = 0; game < 6; game++) {
      const a = draw(d.words.length),
        answer = d.words[a];
      // The answer alone, as a dictionary: whether it is still possible is asked after each guess.
      const alone = { ...d, words: [answer], flags: new Uint8Array(1) };
      let rows: Row[] = [];
      for (let k = 0; k < 5; k++) {
        const possible = candidates(d, rows, 0);
        // A possible word, as from the suggestions, or any other.
        const w = d.words[draw(2) ? possible[draw(possible.length)] : draw(d.words.length)],
          real = feedback(w, answer);
        rows = addWord(
          rows,
          w,
          possible.map(i => d.words[i]),
        );
        const it = (): string => `${code} ${answer}: ${JSON.stringify(rows)}`;
        // The player colours the tiles with a dot, and leaves the « yellow or green » ones.
        for (let i = 0; i < len; i++) {
          if (yellowOrGreen(rows[k], i)) {
            either++;
            assert.notEqual(real[i], '0', it());
          } else if (toCheck(rows[k], i)) rows = colourTile(rows, k, i, +real[i] as Colour);
          else assert.equal(rows[k].p[i], real[i], it());
        }
        rows = remark(d, rows, 0);
        assert.deepEqual(candidates(alone, rows, 0), [0], it());
      }
    }
  }
  assert.ok(either > 20, `the mark was met: ${either}`);
});
