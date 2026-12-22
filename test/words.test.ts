// The game's rules and the word tools: colours (doubled letters), certain tiles, dictionaries, the list's filter,
// letters typed, and the entropy of a guess.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feedback, certainTiles } from '../shared/feedback.ts';
import { candidates, clearColours, colourTile, excludedFlags, gameLetter, listFilter, parseDictionary, removeRow, toCheck, yellowOrGreen, FLAGS, type Row, type WordLang } from '../shared/words.ts';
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

// The words with every tile to check, as after « Clear colours »; and a board as text: colours, then « . » for a dot,
// and « ? » for « yellow or green ».
const blank = (...words: string[]): Row[] => clearColours(words.map(w => ({ w, p: '' })));
const shown = (rows: Row[]): string[] => rows.map(r => [...r.p].map((c, i) => (yellowOrGreen(r, i) ? '?' : c + (toCheck(r, i) ? '.' : ''))).join(''));

test('a green tile: the same letter is green in the same place, without a dot, and yellow elsewhere, with one', () => {
  const rows = blank('PLUIE', 'CRANE', 'MERCI', 'SOLOS');
  assert.deepEqual(shown(colourTile(rows, 0, 4, 2)), ['0.0.0.0.2', '0.0.0.0.2', '0.1.0.0.0.', '0.0.0.0.0.']);
  assert.deepEqual(rows, blank('PLUIE', 'CRANE', 'MERCI', 'SOLOS'), 'the rows given are untouched');
});

test('a green tile and doubled letters: the leftmost is yellow; none when the guess has the letter in that place', () => {
  assert.deepEqual(shown(colourTile(blank('PLUIE', 'EVENT', 'ELEVE', 'MELEE'), 0, 4, 2)),
    ['0.0.0.0.2', '1.0.0.0.0.', '0.0.0.0.2', '0.0.0.0.2']);
  assert.deepEqual(shown(colourTile(blank('MELEE'), 0, 4, 2)), ['0.0.0.0.2'], 'nor in the guess being coloured');
});

test('a grey tile deduces nothing', () => {
  assert.deepEqual(shown(colourTile(blank('PLUIE', 'CRANE', 'MERCI'), 0, 4, 0)), ['0.0.0.0.0', '0.0.0.0.0.', '0.0.0.0.0.']);
});

test('a yellow tile: the same letter is yellow in the same place, without a dot, and « yellow or green » elsewhere', () => {
  const rows = blank('PLUIE', 'CRANE', 'MERCI', 'SOLOS');
  assert.deepEqual(shown(colourTile(rows, 0, 4, 1)), ['0.0.0.0.1', '0.0.0.0.1', '0.?0.0.0.', '0.0.0.0.0.']);
  assert.deepEqual(rows, blank('PLUIE', 'CRANE', 'MERCI', 'SOLOS'), 'the rows given are untouched');
});

test('a yellow tile leaves a guess that has the letter several times, in the same place or not', () => {
  assert.deepEqual(shown(colourTile(blank('PLUIE', 'EVENT', 'ELEVE', 'MELEE'), 0, 4, 1)), ['0.0.0.0.1', '0.0.0.0.0.', '0.0.0.0.0.', '0.0.0.0.0.']);
  assert.deepEqual(shown(colourTile(blank('MELEE'), 0, 4, 1)), ['0.0.0.0.1'], 'nor the guess being coloured');
});

test('two yellows combine: a guess with the letter in either place is yellow; taking one off leaves what the other says', () => {
  const one = colourTile(blank('PLUIE', 'MERCI', 'TERRA', 'OPERA'), 0, 4, 1);
  assert.deepEqual(shown(one), ['0.0.0.0.1', '0.?0.0.0.', '0.?0.0.0.', '0.0.?0.0.']);
  const two = colourTile(one, 1, 1, 1);
  assert.deepEqual(shown(two), ['0.0.0.0.1', '0.10.0.0.', '0.10.0.0.', '0.0.?0.0.']);
  assert.deepEqual(shown(colourTile(two, 0, 4, 0)), ['0.0.0.0.0', '0.10.0.0.', '0.10.0.0.', '0.0.?0.0.']);
  assert.deepEqual(shown(colourTile(two, 1, 1, 0)), ['0.0.0.0.1', '0.00.0.0.', '0.?0.0.0.', '0.0.?0.0.']);
});

test('a green wins over « yellow or green »; its yellow is certain where the letter is known to be yellow', () => {
  const yellow = colourTile(blank('PLUIE', 'MERCI', 'TERRA', 'OPERA', 'CRANE'), 0, 4, 1);
  // The « yellow or green » tile set green: same place green, elsewhere yellow, with its dot only where it may be green.
  const both = colourTile(yellow, 1, 1, 2);
  assert.deepEqual(shown(both), ['0.0.0.0.1', '0.20.0.0.', '0.20.0.0.', '0.0.1.0.0.', '0.0.0.0.1']);
  assert.deepEqual(shown(colourTile(both, 1, 1, 0)), ['0.0.0.0.1', '0.00.0.0.', '0.?0.0.0.', '0.0.?0.0.', '0.0.0.0.1'], 'the green taken off: what the yellow says');
  assert.deepEqual(shown(colourTile(both, 0, 4, 0)), ['0.0.0.0.0', '0.20.0.0.', '0.20.0.0.', '0.0.1.0.0.', '0.0.0.0.1.'], 'the yellow taken off: a dot again');
  // The same in a guess that has the letter twice, neither in the green's place.
  assert.deepEqual(shown(colourTile(colourTile(blank('EPAIS', 'MERCI', 'EVENT'), 0, 0, 1), 1, 1, 2)), ['10.0.0.0.', '0.20.0.0.', '10.0.0.0.']);
});

test('a yellow tile leaves the colours set by the player, and the certain ones; one it filled in and the player sets is theirs', () => {
  const rows: Row[] = [{ w: 'PLUIE', p: '00000', u: '11111' }, { w: 'CRANE', p: '00000', u: '11110' }, { w: 'MERCI', p: '02000', u: '10111' }, { w: 'TABLE', p: '00000' }];
  assert.deepEqual(shown(colourTile([rows[0], rows[1], rows[3]], 0, 4, 1)), ['0.0.0.0.1', '0.0.0.0.0', '00000']);
  assert.deepEqual(shown(colourTile(rows, 0, 4, 1)), ['0.0.0.0.1', '0.0.0.0.0', '0.20.0.0.', '00000']);
  const set = colourTile(colourTile(blank('PLUIE', 'MERCI', 'TERRA'), 0, 4, 1), 1, 1, 0);
  assert.deepEqual(shown(colourTile(set, 0, 4, 0)), ['0.0.0.0.0', '0.00.0.0.', '0.0.0.0.0.']);
});

test('a green tile leaves the colours set by the player, and the certain ones', () => {
  const rows: Row[] = [{ w: 'PLUIE', p: '00000', u: '11111' }, { w: 'CRANE', p: '00000', u: '11110' }, { w: 'MERCI', p: '00000', u: '10111' }, { w: 'EVENT', p: '00100', u: '11011' }, { w: 'EVENT', p: '00000', u: '01111' }, { w: 'TABLE', p: '00001' }];
  assert.deepEqual(shown(colourTile(rows, 0, 4, 2)), ['0.0.0.0.2', '0.0.0.0.0', '0.00.0.0.', '1.0.10.0.', '00.0.0.0.', '00001']);
  // One yellow is enough for one green, when the leftmost is already yellow.
  assert.deepEqual(shown(colourTile(colourTile(blank('EVENT', 'PLUIE'), 0, 0, 1), 1, 4, 2)), ['10.0.0.0.', '0.0.0.0.2']);
});

test('a green taken off or changed: what came from it alone is to check again', () => {
  const start = blank('PLUIE', 'CRANE', 'MERCI'), green = colourTile(start, 0, 4, 2);
  assert.deepEqual(shown(colourTile(green, 0, 4, 0)), ['0.0.0.0.0', '0.0.0.0.0.', '0.0.0.0.0.']);
  assert.deepEqual(shown(colourTile(green, 0, 4, 1)), ['0.0.0.0.1', '0.0.0.0.1', '0.?0.0.0.'], 'changed to yellow: what a yellow says');
  assert.deepEqual(colourTile(colourTile(start, 0, 4, 1), 0, 4, 2), green, 'and back');
  // A deduced tile the player sets is theirs: it stays, and a green among them holds the others.
  assert.deepEqual(shown(colourTile(colourTile(green, 2, 1, 0), 0, 4, 0)), ['0.0.0.0.0', '0.0.0.0.0.', '0.00.0.0.']);
  assert.deepEqual(shown(colourTile(colourTile(green, 1, 4, 2), 0, 4, 0)), ['0.0.0.0.0', '0.0.0.0.2', '0.1.0.0.0.']);
});

test('two greens combine: each tells of its place, and taking one off leaves what the other says', () => {
  const one = colourTile(blank('PLUIE', 'MERCI', 'EVENT', 'ELEVE'), 0, 4, 2);
  assert.deepEqual(shown(one), ['0.0.0.0.2', '0.1.0.0.0.', '1.0.0.0.0.', '0.0.0.0.2']);
  // The answer has E in places 2 and 5: EVENT has it in neither, so both of its E's are at least yellow.
  const two = colourTile(one, 1, 1, 2);
  assert.deepEqual(shown(two), ['0.0.0.0.2', '0.20.0.0.', '1.0.1.0.0.', '1.0.0.0.2']);
  assert.deepEqual(shown(colourTile(two, 1, 1, 1)), ['0.0.0.0.2', '0.10.0.0.', '1.0.0.0.0.', '0.0.0.0.2']);
  assert.deepEqual(shown(colourTile(two, 0, 4, 0)), ['0.0.0.0.0', '0.20.0.0.', '1.0.0.0.0.', '1.0.0.0.0.']);
  // Greens of different letters do not mix.
  assert.deepEqual(shown(colourTile(colourTile(one, 2, 4, 2), 0, 4, 0)), ['0.0.0.0.0', '0.0.0.0.0.', '0.0.0.0.2', '0.0.0.0.0.']);
});

test('a guess removed takes back what came from its green tiles alone', () => {
  const rows = colourTile(blank('PLUIE', 'CRANE', 'MERCI'), 0, 4, 2);
  assert.deepEqual(removeRow(rows, 0), blank('CRANE', 'MERCI'));
  assert.deepEqual(shown(removeRow(rows, 1)), ['0.0.0.0.2', '0.1.0.0.0.']);
});

test('a guess removed takes back what came from its yellow tiles alone', () => {
  const rows = colourTile(blank('PLUIE', 'CRANE', 'MERCI', 'TERRA'), 0, 4, 1);
  assert.deepEqual(removeRow(rows, 0), blank('CRANE', 'MERCI', 'TERRA'));
  assert.deepEqual(removeRow(rows, 1), [rows[0], rows[2], rows[3]], 'a deduced tile tells nothing itself');
  assert.deepEqual(shown(removeRow(colourTile(rows, 2, 1, 1), 0)), ['0.0.0.0.?', '0.10.0.0.', '0.10.0.0.']);
});

test('what a green tells is always true of the answer: a green is green, a yellow is yellow or green', () => {
  const words = ['PLUIE', 'EVENT', 'ELEVE', 'MELEE', 'CRANE', 'MERCI', 'LEVEE', 'SELLE'];
  for (const answer of words) {
    let rows = blank(...words);
    words.forEach((w, ri) => [...w].forEach((c, i) => { if (c === answer[i]) rows = colourTile(rows, ri, i, 2); }));
    for (const r of rows) {
      const real = feedback(r.w, answer);
      [...r.p].forEach((c, i) => { if (c === '2') assert.equal(real[i], '2', `${r.w} ${answer}`); if (c === '1') assert.notEqual(real[i], '0', `${r.w} ${answer}`); });
    }
  }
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

test('candidates: a « yellow or green » tile accepts both, never grey', () => {
  const d = parseDictionary('MERCITERRAPLUIEOPERASOLOS', '', 5, 5, LETTERS), row = { w: 'MERCI', p: '00000' };
  const fit = (r: Row): string[] => candidates(d, [r], 0).map(i => d.words[i]);
  assert.deepEqual(fit({ ...row, u: '01000' }), ['SOLOS'], 'to check counts as grey');
  assert.deepEqual(fit({ w: 'XEXXX', p: '00000', u: '04000' }), ['MERCI', 'TERRA', 'PLUIE', 'OPERA']);
  assert.deepEqual(fit({ w: 'XEXXI', p: '00002', u: '04000' }), ['MERCI'], 'the other tiles count as before');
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
