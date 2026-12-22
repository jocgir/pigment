// The game's rules and the word tools: colours (doubled letters), certain tiles, dictionaries, the list's filter,
// letters typed, and the entropy of a guess.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feedback, certainTiles } from '../shared/feedback.ts';
import { candidates, clearColours, excludedFlags, gameLetter, listFilter, parseDictionary, FLAGS, type WordLang } from '../shared/words.ts';
import { scoreGuesses } from '../shared/entropy.ts';

test('colours: greens first, then yellows while the answer has letters left', () => {
  assert.equal(feedback('RAIES', 'PLUIE'), '00110');
  assert.equal(feedback('PLUIE', 'PLUIE'), '22222');
  assert.equal(feedback('SPEED', 'ABIDE'), '00101');
  assert.equal(feedback('EERIE', 'THEME'), '10002');
  assert.equal(feedback('LLAMA', 'HELLO'), '11000');
  assert.equal(feedback('NIÑOS', 'NIÑAS'), '22202');
});

test('certain tiles: the same colour against every candidate', () => {
  assert.deepEqual(certainTiles('CRANE', ['CRATE', 'CRAZE']), { pattern: '22202', unsure: '00000' });
  assert.deepEqual(certainTiles('CRANE', ['CRATE', 'TRACE']), { pattern: '02202', unsure: '10000' });
  assert.deepEqual(certainTiles('CRANE', []), { pattern: '00000', unsure: '11111' });
});

test('colours cleared: the words stay, every tile is grey and to check, the rows given are untouched', () => {
  const rows = [{ w: 'RAIES', p: '00110' }, { w: 'NIÑO', p: '2212', u: '0010' }];
  assert.deepEqual(clearColours(rows), [{ w: 'RAIES', p: '00000', u: '11111' }, { w: 'NIÑO', p: '0000', u: '1111' }]);
  assert.deepEqual(rows, [{ w: 'RAIES', p: '00110' }, { w: 'NIÑO', p: '2212', u: '0010' }]);
  assert.deepEqual(clearColours([]), []);
});

const LETTERS = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';
const dict = () => parseDictionary('CASASPERROCASASNIÑOS'.replace('CASASPERROCASAS', 'CASASPERROTEXAS'), '2088', 5, 2, LETTERS);

test('a dictionary: words split by length, flags, weights falling with rank', () => {
  const d = dict();
  assert.deepEqual(d.words, ['CASAS', 'PERRO', 'TEXAS', 'NIÑOS']);
  assert.deepEqual([...d.flags], [2, 0, 8, 8]);
  assert.ok(d.weights[0] > d.weights[1] && d.weights[1] > d.weights[3]);
  assert.throws(() => parseDictionary('CASASPERR', '', 5, 1, LETTERS));
  assert.throws(() => parseDictionary('CAS4S', '', 5, 1, LETTERS));
  assert.deepEqual([...parseDictionary('CASAS', '', 5, 1, LETTERS).flags], [0], 'no flags file: nothing flagged');
});

test('candidates: the rows played and the kinds of words left out', () => {
  const d = dict(), es = { flags: ['plural', 'conjugated', 'proper'] } as WordLang;
  assert.equal(excludedFlags(es, { proper: true, feminine: true }), FLAGS.proper);
  assert.deepEqual(candidates(d, [], 0), [0, 1, 2, 3]);
  assert.deepEqual(candidates(d, [], excludedFlags(es, { proper: true })), [0, 1]);
  assert.deepEqual(candidates(d, [{ w: 'CASAS', p: feedback('CASAS', 'TEXAS') }], 0), [2]);
});

test("the list's filter: letters, patterns, letters left out", () => {
  const f = (q: string) => ['CASAS', 'PERRO', 'TEXAS', 'NIÑOS'].filter(listFilter(q, LETTERS));
  assert.deepEqual(f(''), ['CASAS', 'PERRO', 'TEXAS', 'NIÑOS']);
  assert.deepEqual(f('as'), ['CASAS', 'TEXAS']);
  assert.deepEqual(f('?E???'), ['PERRO', 'TEXAS']);
  assert.deepEqual(f('-S'), ['PERRO']);
  assert.deepEqual(f('ñ'), ['NIÑOS']);
  assert.deepEqual(f('?a??? -t'), ['CASAS']);
});

test('letters typed: accents folded, Ñ kept where the game has it', () => {
  assert.equal(gameLetter('é', LETTERS), 'E');
  assert.equal(gameLetter('ñ', LETTERS), 'Ñ');
  assert.equal(gameLetter('ñ', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), 'N');
  assert.equal(gameLetter('Ç', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), 'C');
  assert.equal(gameLetter('1', LETTERS), null);
  assert.equal(gameLetter('Enter', LETTERS), null);
});

test('entropy: a guess that splits the candidates evenly tells the most', () => {
  const cands = ['CASAS', 'CASOS', 'COSAS', 'NIÑOS'];
  const scored = scoreGuesses({ length: 5, letters: LETTERS, candidates: cands.join(''), weights: [1, 1, 1, 1], guesses: 'CASASXXXXX' });
  const [casas, xxxxx] = scored;
  assert.ok(Math.abs(casas[1] - 2) < 1e-9, 'four different colourings: 2 bits');
  assert.equal(casas[2], 1, 'one candidate left on average');
  assert.equal(xxxxx[1], 0);
  assert.equal(xxxxx[2], 4);
});
