// The help when no word fits: the tiles to check, what is known of the word; and the player's own words in a dictionary.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feedback } from '../shared/feedback.ts';
import { knownOf, tilesToCheck } from '../shared/help.ts';
import { addWord, candidates, clearColours, colourTile, parseDictionary, withWords, type Row } from '../shared/words.ts';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const dict = (words: string[], flags = '') => parseDictionary(words.join(''), flags, words[0].length, words.length, LETTERS);
const played = (...rows: [w: string, p: string][]): Row[] => rows.map(([w, p]) => ({ w, p, u: '0'.repeat(w.length) }));
const at = (rows: Row[], tiles: { row: number; i: number }[]): string[] => tiles.map(({ row, i }) => `${rows[row].w} ${i + 1}`);

test('a colour to check: the tiles that, changed alone, let a word fit', () => {
  const d = dict(['LIGNER', 'SOLEIL']);
  const rows = played(['SORTIE', feedback('SORTIE', 'LIGNER')], ['PILIER', '021022']);
  assert.deepEqual(candidates(d, rows, 0), [0]);
  // The T of SORTIE set yellow by mistake.
  const wrong = colourTile(rows, 0, 3, 1);
  assert.deepEqual(candidates(d, wrong, 0), []);
  assert.deepEqual(at(wrong, tilesToCheck(d, wrong, 0)), ['SORTIE 4']);
  // Two mistakes: no single tile is to blame.
  assert.deepEqual(tilesToCheck(d, colourTile(wrong, 1, 0, 1), 0), []);
  // The words of the kinds left out do not count.
  assert.deepEqual(tilesToCheck(dict(['LIGNER', 'SOLEIL'], '80'), wrong, 8), []);
});

test('a colour to check: a wrong tile takes what was deduced from it along', () => {
  const d = dict(['CRANE', 'SOLOS']);
  // The answer is CRANE; the E of MERCI is set green, which makes the one of TERRA green too.
  let rows: Row[] = [
    { w: 'MERCI', p: '00000', u: '11111' },
    { w: 'TERRA', p: '00000', u: '11111' },
  ];
  for (const [row, i, colour] of [
    [0, 2, 1],
    [0, 3, 1],
    [1, 4, 1],
    [1, 2, 1],
    [0, 1, 2],
  ] as const)
    rows = colourTile(rows, row, i, colour);
  assert.equal(rows[1].p[1], '2');
  assert.deepEqual(candidates(d, rows, 0), []);
  assert.deepEqual(at(rows, tilesToCheck(d, rows, 0)), ['MERCI 2']);
});

test('a colour to check: those of the dictionary first, then those never checked, then those of the player', () => {
  const d = dict(['CRANE']),
    row = (u: string): Row => ({ w: 'CRANE', p: '02222', u });
  assert.deepEqual(at([row('99999')], tilesToCheck(d, [row('99999')], 0)), ['CRANE 1']);
  const three = dict(['CRANE', 'BRANE', 'CRONE']);
  // No word has all of these: each tile alone is to blame for one of them.
  const rows: Row[] = [{ w: 'BROCE', p: '02002', u: '01901' }];
  assert.deepEqual(candidates(three, rows, 0), []);
  assert.deepEqual(at(rows, tilesToCheck(three, rows, 0)), ['BROCE 4', 'BROCE 1']);
  const mixed: Row[] = [{ w: 'BXOXX', p: '00000', u: '01911' }];
  const pair = dict(['BAAAA', 'AAOAA']);
  assert.deepEqual(at(mixed, tilesToCheck(pair, mixed, 0)), ['BXOXX 3', 'BXOXX 1']);
});

test('what is known of the word: letters in place, letters elsewhere, letters ruled out', () => {
  const rows = played(['SORTIE', '001011'], ['PILIER', '021022'], ['GICLER', '120122']);
  assert.deepEqual(knownOf(rows, 6), {
    places: [null, 'I', null, null, 'E', 'R'],
    has: [
      { letter: 'L', not: [2, 3] },
      { letter: 'G', not: [0] },
    ],
    without: ['S', 'O', 'T', 'P', 'C'],
  });
  // What only the dictionary told, and the tiles not entered, say nothing.
  assert.deepEqual(knownOf(addWord([], 'CRANE', ['CRANE']), 5), { places: [null, null, null, null, null], has: [], without: [] });
  assert.deepEqual(knownOf(clearColours(rows), 6).without, []);
  // A letter there twice, once in place.
  assert.deepEqual(knownOf(played(['EVENT', '20100']), 5).has, [{ letter: 'E', not: [2] }]);
  assert.deepEqual(knownOf(played(['EVENT', '20000']), 5), { places: ['E', null, null, null, null], has: [], without: ['V', 'N', 'T'] });
});

test("the player's own words: possible words like the others, common, once each", () => {
  const d = parseDictionary('CRANEPLUIEMERCI', '008', 5, 2, LETTERS);
  assert.equal(withWords(d, []), d);
  assert.equal(withWords(d, ['PLUIE']), d, 'already there');
  const mine = withWords(d, ['BLOBS', 'PLUIE', 'BLOBS']);
  assert.deepEqual(mine.words, ['CRANE', 'PLUIE', 'BLOBS', 'MERCI']);
  assert.deepEqual([mine.common, mine.weights.length, [...mine.flags]], [3, 4, [0, 0, 0, 8]]);
  assert.ok(mine.set.has('BLOBS') && !d.set.has('BLOBS'), 'the dictionary itself is untouched');
  assert.deepEqual(candidates(mine, [{ w: 'BLOBS', p: '22222' }], 0), [2]);
});
