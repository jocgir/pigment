// The game's rules and the word tools: colours (doubled letters), certain tiles, dictionaries,
// letters typed, and the entropy of a guess.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feedback, certainTiles, type Colour } from '../shared/feedback.ts';
import {
  addWord,
  candidates,
  clearColours,
  colourTile,
  confirmRow,
  doubtRow,
  excludedFlags,
  gameLetter,
  notEntered,
  parseDictionary,
  remark,
  removeRow,
  restIsGrey,
  solved,
  toCheck,
  toConfirm,
  yellowOrGreen,
  FLAGS,
  type Row,
  type WordLang,
} from '../shared/words.ts';
import { barShares, rankGuesses, scoreGuesses, type Scored } from '../shared/entropy.ts';

test('colours: greens first, then yellows while the answer has letters left', () => {
  assert.equal(feedback('RAIES', 'PLUIE'), '00110');
  assert.equal(feedback('PLUIE', 'PLUIE'), '22222');
  assert.equal(feedback('SPEED', 'ABIDE'), '00101');
  assert.equal(feedback('EERIE', 'THEME'), '10002');
  assert.equal(feedback('LLAMA', 'HELLO'), '11000');
  assert.equal(feedback('NIÑOS', 'NIÑAS'), '22202');
});

test('certain tiles: the same colour against every candidate', () => {
  assert.deepEqual(certainTiles('CRANE', ['CRATE', 'CRAZE']), { pattern: '22202', unsure: '99999' });
  assert.deepEqual(certainTiles('CRANE', ['CRATE', 'TRACE']), { pattern: '02202', unsure: '49999' }, 'yellow or green, never grey');
  assert.deepEqual(certainTiles('CRANE', ['CRATE', 'TRACE', 'PLATE']), { pattern: '00202', unsure: '11999' }, 'grey for one of them');
  assert.deepEqual(certainTiles('CRANE', ['SOLID']), { pattern: '00000', unsure: '99999' }, 'grey for all: certain');
  assert.deepEqual(certainTiles('CRANE', []), { pattern: '00000', unsure: '11111' });
});

test('colours cleared: the words stay, no tile is entered, the rows given are untouched', () => {
  const rows = [
    { w: 'RAIES', p: '00110' },
    { w: 'NIÑO', p: '2212', u: '0010' },
  ];
  assert.deepEqual(clearColours(rows), [
    { w: 'RAIES', p: '00000', u: '55555' },
    { w: 'NIÑO', p: '0000', u: '5555' },
  ]);
  assert.deepEqual(rows, [
    { w: 'RAIES', p: '00110' },
    { w: 'NIÑO', p: '2212', u: '0010' },
  ]);
  assert.deepEqual(clearColours([]), []);
});

// The words with every tile to check, as when nothing is certain, or not entered, as after « Clear colours »; and a board
// as text: colours, then « . » for a dot, « ? » for « yellow or green » and « _ » for a tile not entered.
const blank = (...words: string[]): Row[] => words.map(w => ({ w, p: '0'.repeat(w.length), u: '1'.repeat(w.length) }));
const hollow = (...words: string[]): Row[] => clearColours(blank(...words));
const shown = (rows: Row[]): string[] =>
  rows.map(r => [...r.p].map((c, i) => (notEntered(r, i) ? '_' : yellowOrGreen(r, i) ? '?' : c + (toCheck(r, i) ? '.' : ''))).join(''));

test('a green tile: the same letter is green in the same place, without a dot, and yellow elsewhere, with one', () => {
  const rows = blank('PLUIE', 'CRANE', 'MERCI', 'SOLOS');
  assert.deepEqual(shown(colourTile(rows, 0, 4, 2)), ['0.0.0.0.2', '0.0.0.0.2', '0.1.0.0.0.', '0.0.0.0.0.']);
  assert.deepEqual(rows, blank('PLUIE', 'CRANE', 'MERCI', 'SOLOS'), 'the rows given are untouched');
});

test('a green tile and doubled letters: the leftmost is yellow; none when the guess has the letter in that place', () => {
  assert.deepEqual(shown(colourTile(blank('PLUIE', 'EVENT', 'ELEVE', 'MELEE'), 0, 4, 2)), [
    '0.0.0.0.2',
    '1.0.0.0.0.',
    '0.0.0.0.2',
    '0.0.0.0.2',
  ]);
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
  assert.deepEqual(shown(colourTile(blank('PLUIE', 'EVENT', 'ELEVE', 'MELEE'), 0, 4, 1)), [
    '0.0.0.0.1',
    '0.0.0.0.0.',
    '0.0.0.0.0.',
    '0.0.0.0.0.',
  ]);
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
  assert.deepEqual(
    shown(colourTile(both, 1, 1, 0)),
    ['0.0.0.0.1', '0.00.0.0.', '0.?0.0.0.', '0.0.?0.0.', '0.0.0.0.1'],
    'the green taken off: what the yellow says',
  );
  assert.deepEqual(
    shown(colourTile(both, 0, 4, 0)),
    ['0.0.0.0.0', '0.20.0.0.', '0.20.0.0.', '0.0.1.0.0.', '0.0.0.0.1.'],
    'the yellow taken off: a dot again',
  );
  // The same in a guess that has the letter twice, neither in the green's place.
  assert.deepEqual(shown(colourTile(colourTile(blank('EPAIS', 'MERCI', 'EVENT'), 0, 0, 1), 1, 1, 2)), [
    '10.0.0.0.',
    '0.20.0.0.',
    '10.0.0.0.',
  ]);
});

test('a yellow tile leaves the colours set by the player, and the certain ones; one it filled in and the player sets is theirs', () => {
  const rows: Row[] = [
    { w: 'PLUIE', p: '00000', u: '11111' },
    { w: 'CRANE', p: '00000', u: '11110' },
    { w: 'MERCI', p: '02000', u: '10111' },
    { w: 'TABLE', p: '00000' },
  ];
  assert.deepEqual(shown(colourTile([rows[0], rows[1], rows[3]], 0, 4, 1)), ['0.0.0.0.1', '0.0.0.0.0', '00000']);
  assert.deepEqual(shown(colourTile(rows, 0, 4, 1)), ['0.0.0.0.1', '0.0.0.0.0', '0.20.0.0.', '00000']);
  const set = colourTile(colourTile(blank('PLUIE', 'MERCI', 'TERRA'), 0, 4, 1), 1, 1, 0);
  assert.deepEqual(shown(colourTile(set, 0, 4, 0)), ['0.0.0.0.0', '0.00.0.0.', '0.0.0.0.0.']);
});

test('a green tile leaves the colours set by the player, and the certain ones', () => {
  const rows: Row[] = [
    { w: 'PLUIE', p: '00000', u: '11111' },
    { w: 'CRANE', p: '00000', u: '11110' },
    { w: 'MERCI', p: '00000', u: '10111' },
    { w: 'EVENT', p: '00100', u: '11011' },
    { w: 'EVENT', p: '00000', u: '01111' },
    { w: 'TABLE', p: '00001' },
  ];
  assert.deepEqual(shown(colourTile(rows, 0, 4, 2)), ['0.0.0.0.2', '0.0.0.0.0', '0.00.0.0.', '1.0.10.0.', '00.0.0.0.', '00001']);
  // One yellow is enough for one green, when the leftmost is already yellow.
  assert.deepEqual(shown(colourTile(colourTile(blank('EVENT', 'PLUIE'), 0, 0, 1), 1, 4, 2)), ['10.0.0.0.', '0.0.0.0.2']);
});

test('a green taken off or changed: what came from it alone is to check again', () => {
  const start = blank('PLUIE', 'CRANE', 'MERCI'),
    green = colourTile(start, 0, 4, 2);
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
    words.forEach((w, ri) =>
      [...w].forEach((c, i) => {
        if (c === answer[i]) rows = colourTile(rows, ri, i, 2);
      }),
    );
    for (const r of rows) {
      const real = feedback(r.w, answer);
      [...r.p].forEach((c, i) => {
        if (c === '2') assert.equal(real[i], '2', `${r.w} ${answer}`);
        if (c === '1') assert.notEqual(real[i], '0', `${r.w} ${answer}`);
      });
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
  const d = dict(),
    es = { flags: ['plural', 'conjugated', 'proper'] } as WordLang;
  assert.equal(excludedFlags(es, { proper: true, feminine: true }), FLAGS.proper);
  assert.deepEqual(candidates(d, [], 0), [0, 1, 2, 3]);
  assert.deepEqual(candidates(d, [], excludedFlags(es, { proper: true })), [0, 1]);
  assert.deepEqual(candidates(d, [{ w: 'CASAS', p: feedback('CASAS', 'TEXAS') }], 0), [2]);
});

test('candidates: a « yellow or green » tile accepts both, never grey', () => {
  const d = parseDictionary('MERCITERRAPLUIEOPERASOLOS', '', 5, 5, LETTERS),
    row = { w: 'MERCI', p: '00000' };
  const fit = (r: Row): string[] => candidates(d, [r], 0).map(i => d.words[i]);
  assert.deepEqual(fit({ ...row, u: '01000' }), ['SOLOS'], 'to check counts as grey');
  assert.deepEqual(fit({ w: 'XEXXX', p: '00000', u: '04000' }), ['MERCI', 'TERRA', 'PLUIE', 'OPERA']);
  assert.deepEqual(fit({ w: 'XEXXI', p: '00002', u: '04000' }), ['MERCI'], 'the other tiles count as before');
});

test('tiles not entered are filled in as those to check are, and are not entered again when it is taken back', () => {
  const start = hollow('PLUIE', 'CRANE', 'MERCI'),
    green = colourTile(start, 0, 4, 2),
    yellow = colourTile(start, 0, 4, 1);
  assert.deepEqual(shown(green), ['____2', '____2', '_1.___']);
  assert.deepEqual(shown(yellow), ['____1', '____1', '_?___']);
  for (const rows of [green, yellow]) {
    assert.deepEqual(shown(colourTile(rows, 0, 4, 0)), ['____0', '_____', '_____'], 'taken off');
    assert.deepEqual(removeRow(rows, 0), hollow('CRANE', 'MERCI'), 'its guess removed');
  }
  // Any play on the same words gives the same colours and marks as with tiles to check: those of the tests above.
  const words = ['PLUIE', 'EVENT', 'ELEVE', 'MELEE', 'CRANE', 'MERCI', 'TERRA'];
  const asToCheck = (rows: Row[]): Row[] => rows.map(r => ({ ...r, u: r.u!.replace(/[5-8]/g, c => `${+c - 4}`) }));
  let seed = 12,
    a = blank(...words),
    b = hollow(...words);
  const draw = (n: number): number => {
    seed = (seed * 48271) % 2147483647;
    return seed % n;
  };
  for (let k = 0; k < 500; k++) {
    const [row, i, colour] = [draw(words.length), draw(5), draw(3) as Colour];
    a = colourTile(a, row, i, colour);
    b = colourTile(b, row, i, colour);
    if (k % 25 === 24) {
      a = [...removeRow(a, row), ...blank(words[row])];
      b = [...removeRow(b, row), ...hollow(words[row])];
    }
    assert.deepEqual(asToCheck(b), a);
  }
});

test('both kinds on a board: each is filled in, and returns to what it was', () => {
  const start = [...hollow('PLUIE', 'CRANE', 'MERCI'), ...blank('TERRE', 'OPERA')],
    green = colourTile(start, 0, 4, 2);
  assert.deepEqual(shown(green), ['____2', '____2', '_1.___', '0.0.0.0.2', '0.0.1.0.0.']);
  assert.deepEqual(shown(colourTile(green, 0, 4, 0)), ['____0', '_____', '_____', '0.0.0.0.0.', '0.0.0.0.0.']);
  assert.deepEqual(shown(colourTile(start, 0, 4, 1)), ['____1', '____1', '_?___', '0.0.0.0.0.', '0.0.?0.0.']);
  // A tile to check of a word added after still tells the others, once the player colours it.
  assert.deepEqual(shown(colourTile(start, 4, 2, 2)), ['____1.', '____1.', '_1.___', '0.1.0.0.0.', '0.0.20.0.']);
});

test('« the rest is grey »: the tiles not entered of that guess, and nothing else', () => {
  const rows = colourTile(colourTile([...hollow('PLUIE', 'MERCI', 'CRANE'), ...blank('OPERA')], 0, 4, 1), 1, 0, 1);
  assert.deepEqual(shown(rows), ['____1', '1?___', '____1', '0.0.?0.0.']);
  const rest = restIsGrey(rows, 1);
  assert.deepEqual(shown(rest), ['____1', '1?000', '____1', '0.0.?0.0.'], '« yellow or green » stays');
  assert.deepEqual(shown(rows)[1], '1?___', 'the rows given are untouched');
  assert.deepEqual(shown(restIsGrey(rows, 3)), shown(rows), 'the tiles to check are not concerned');
  assert.deepEqual(restIsGrey([{ w: 'PLUIE', p: '00001' }], 0), [{ w: 'PLUIE', p: '00001' }]);
  // The yellow taken off: the greys confirmed stay, what came from it is not entered again.
  assert.deepEqual(shown(colourTile(rest, 0, 4, 0)), ['____0', '1_000', '_____', '0.0.0.0.0.']);
  // A settled grey is no longer filled in.
  assert.deepEqual(shown(colourTile(restIsGrey(hollow('CRANE', 'PLUIE'), 0), 1, 4, 2)), ['00000', '____2']);
});

test('candidates: a tile not entered rules nothing out; those entered, deduced or settled count', () => {
  const d = parseDictionary('MERCITERRAPLUIEOPERASOLOSCRANEELEVE', '', 5, 7, LETTERS);
  const fit = (rows: Row[]): string[] => candidates(d, rows, 0).map(i => d.words[i]);
  assert.deepEqual(fit(hollow('RAIES', 'MAIRE', 'PLAGE')), d.words, 'nothing entered: every word');
  const yellow = colourTile(hollow('RAIES', 'MAIRE', 'BANAL'), 0, 1, 1);
  assert.deepEqual(shown(yellow), ['_1___', '_1___', '_____']);
  assert.deepEqual(fit(yellow), ['TERRA', 'OPERA', 'CRANE']);
  assert.deepEqual(fit(restIsGrey(colourTile(yellow, 0, 0, 1), 0)), [], 'the greys settled count: no E');
  assert.deepEqual(fit(restIsGrey(hollow('CRANE'), 0)), ['SOLOS'], 'all grey');
  // A word added since behaves as usual: its tiles to check count as grey.
  assert.deepEqual(fit([...yellow, ...blank('TERRE')]), []);
  assert.deepEqual(fit([...hollow('RAIES'), ...blank('TERRE')]), ['SOLOS']);
  // A yellow deduced from a green may be green: an answer with the letter twice stays.
  const green = colourTile(hollow('PLUIE', 'CREEE', 'TERRA'), 0, 4, 2);
  assert.deepEqual(shown(green), ['____2', '____2', '_1.___']);
  assert.deepEqual(fit(green), ['PLUIE', 'CRANE', 'ELEVE']);
  const twice = parseDictionary('MELEECRANE', '', 5, 2, LETTERS);
  assert.deepEqual(candidates(twice, green, 0), [0, 1]);
  assert.deepEqual(candidates(twice, colourTile(green, 2, 1, 1), 0), [1], 'until the player says yellow');
});

// The guesses of a game, coloured by the player.
const played = (...rows: [w: string, p: string][]): Row[] => rows.map(([w, p]) => ({ w, p, u: '0'.repeat(w.length) }));

test('a word added: a tile that no possible word colours grey is « yellow or green », and the answer stays', () => {
  const d = parseDictionary('LIGUERLINGERLIGNERLIEGERPILIERSORTIE', '', 6, 6, LETTERS);
  const words = (rows: Row[]): string[] => candidates(d, rows, 0).map(i => d.words[i]);
  const rows = played(['SORTIE', '001011'], ['PILIER', '021022'], ['GICLER', '120122']);
  assert.deepEqual(words(rows), ['LIGUER', 'LINGER', 'LIGNER', 'LIEGER']);
  const added = addWord(rows, 'LIGUER', words(rows));
  assert.deepEqual(shown(added), ['001011', '021022', '120122', '22?0.22']);
  assert.deepEqual(added.slice(0, 3), rows, 'the other guesses stay as they are');
  assert.deepEqual(words(added), ['LINGER', 'LIGNER', 'LIEGER']);
  // One click settles it, green or yellow.
  assert.deepEqual(words(colourTile(added, 3, 2, 2)), ['LIGNER']);
  assert.deepEqual(words(colourTile(added, 3, 2, 1)), ['LINGER', 'LIEGER']);
});

test('a word added while no word is possible: what the letters of the other guesses tell', () => {
  const rows = played(['PLUIE', '00001'], ['TARDS', '02000']);
  assert.deepEqual(shown(addWord(rows, 'CRANE', [])).at(-1), '0.0.1.0.1', 'the E is certain, the A may be there twice');
  assert.deepEqual(shown(addWord(rows, 'MERCI', [])).at(-1), '0.?0.0.0.');
  assert.deepEqual(shown(addWord(rows, 'SALES', [])).at(-1), '0.20.?0.');
  assert.deepEqual(shown(addWord([], 'MERCI', [])), ['0.0.0.0.0.']);
  assert.deepEqual(addWord(rows, 'MERCI', []).slice(0, 2), rows, 'the other guesses stay as they are');
});

test('a « yellow or green » tile of a word added follows the other guesses', () => {
  // The mark comes from the words alone, not from a letter's tiles.
  const two = parseDictionary('ABCDEBACDFXYZWV', '', 5, 3, LETTERS);
  const fit = (rows: Row[]): string[] => candidates(two, rows, 0).map(i => two.words[i]);
  const c = played(['QQCQQ', '00200']);
  assert.deepEqual(fit(c), ['ABCDE', 'BACDF']);
  const marks = addWord(c, 'AQQQQ', fit(c));
  assert.deepEqual(shown(marks), ['00200', '?0000']);
  assert.deepEqual(remark(two, marks, 0), marks, 'nothing changed: it stays');
  const off = remark(two, colourTile(marks, 0, 2, 0), 0);
  assert.deepEqual(shown(off), ['00000', '0.0000'], 'its only reason taken back: to check');
  assert.deepEqual(shown(remark(two, colourTile(off, 0, 2, 2), 0)), ['00200', '?0000'], 'and back');
  assert.deepEqual(shown(remark(two, removeRow(marks, 0), 0)), ['0.0000'], 'the same when its guess is removed');
  // Settled by the player, it is theirs.
  const mine = colourTile(marks, 1, 0, 1);
  assert.deepEqual(shown(remark(two, colourTile(mine, 0, 2, 0), 0)), ['00000', '10000']);
  // Another reason, a yellow of the letter, holds it.
  const held = [...marks, ...played(['QAQQQ', '01000'])];
  assert.deepEqual(shown(remark(two, colourTile(held, 0, 2, 0), 0)), ['00000', '?0000', '01000']);
  // Not entered tiles are left to what the letters tell.
  const hollowed = [...c, ...hollow('AQQQQ')];
  assert.deepEqual(remark(two, hollowed, 0), hollowed);
});

test('the word is found once a guess is all green, wherever it is and whoever coloured it, until a tile is corrected', () => {
  assert.equal(solved([]), null);
  assert.equal(solved(played(['PLUIE', '00002'], ['CRANE', '22022'])), null);
  const rows = played(['PLUIE', '00002'], ['CRANE', '22222'], ['MERCI', '01100']);
  assert.equal(solved(rows), 'CRANE');
  assert.equal(solved([{ w: 'NIÑO', p: '2222' }]), 'NIÑO', 'a game saved without marks');
  assert.equal(solved(colourTile(rows, 1, 0, 1)), null, 'a tile corrected');
  assert.equal(solved(removeRow(rows, 1)), null, 'the guess removed');
  assert.equal(solved(clearColours(rows)), null, 'the colours cleared');
  // Deduced from the greens of another guess.
  const last = [0, 1, 2, 3, 4].reduce<Row[]>((r, i) => colourTile(r, 0, i, 2), hollow('CRANE', 'CRANE'));
  assert.equal(solved(last.slice(1)), 'CRANE');
  // « Yellow or green » is not green.
  assert.equal(solved(addWord([], 'CRANE', ['CRANE', 'NACRE'])), null);
});

test('all green because of the dictionary alone: the player is asked; yes settles the tiles, no puts them back to check', () => {
  const start = played(['CRIME', '22002']),
    rows = addWord(start, 'CRANE', ['CRANE']);
  assert.equal(rows[1].p, '22222');
  assert.deepEqual([solved(rows), toConfirm(rows)], [null, 1]);
  const yes = confirmRow(rows, 1);
  assert.deepEqual([solved(yes), toConfirm(yes)], ['CRANE', null]);
  const no = doubtRow(rows, 1);
  assert.deepEqual([solved(no), toConfirm(no)], [null, null]);
  assert.deepEqual(shown(no), ['22002', '220.0.2'], "the player's own greens hold");
  // The dictionary is not believed again about this guess, whatever changes.
  const d = parseDictionary('CRANE', '', 5, 1, LETTERS);
  assert.deepEqual(shown(remark(d, no, 0)), ['22002', '220.0.2']);
  assert.deepEqual(shown(remark(d, colourTile(no, 1, 2, 2), 0)), ['22002', '2220.2']);
  // Entered by the player after all: found, without a question.
  assert.equal(solved(colourTile(colourTile(no, 1, 2, 2), 1, 3, 2)), 'CRANE');
  assert.deepEqual(clearColours(no)[1], { w: 'CRANE', p: '00000', u: '55555' }, 'another board: believed again');
});

test('all green, each tile set by the player or known from their greens: found, without a question', () => {
  const rows = addWord(played(['CRIME', '22002'], ['PLANT', '00220']), 'CRANE', ['CRANE']);
  assert.deepEqual([solved(rows), toConfirm(rows)], ['CRANE', null]);
  // A green taken back: one tile is the dictionary's alone again.
  assert.deepEqual([solved(removeRow(rows, 1)), toConfirm(removeRow(rows, 1))], [null, 1]);
  // Each tile confirmed with its key.
  const typed = [0, 1, 2, 3, 4].reduce<Row[]>((r, i) => colourTile(r, 0, i, 2), addWord([], 'CRANE', ['CRANE']));
  assert.equal(solved(typed), 'CRANE');
  // What the dictionary says of one guess proves nothing in another.
  const twice = addWord(addWord([], 'CRANE', ['CRANE']), 'CRANE', ['CRANE']);
  assert.deepEqual([solved(twice), toConfirm(twice)], [null, 0]);
});

test('all green, a letter with only as many places left as the answer has it: found, without a question', () => {
  const state = (rows: Row[]) => [solved(rows), toConfirm(rows)];
  // L is yellow in places 3 and 4, and the others are green: only place 1 is left.
  const before = addWord(played(['SORTIE', '001011'], ['PILIER', '021022'], ['GICLER', '120122']), 'LIGUER', ['LIGUER', 'LINGER']);
  assert.deepEqual(state(before), [null, null], 'G and U are still to check');
  const one = colourTile(before, 3, 2, 2);
  assert.deepEqual(state(one), [null, null], 'U is still to check');
  const rows = colourTile(one, 3, 3, 2);
  assert.equal(rows[3].u?.[0], '9');
  assert.deepEqual(state(rows), ['LIGUER', null]);
  // A colour changed or a guess removed takes the conclusion back.
  assert.deepEqual(state(colourTile(colourTile(rows, 1, 2, 0), 2, 3, 0)), [null, 3], 'no yellow L any more');
  assert.deepEqual(state(colourTile(rows, 3, 3, 1)), [null, null], 'a tile corrected');
  assert.deepEqual(state(removeRow(removeRow(rows, 1), 1)), [null, 1], 'the guesses with the L removed');
  // Two places left for the N: the dictionary alone chooses.
  assert.deepEqual(state(addWord(played(['CRIME', '22002'], ['NOTCH', '10010']), 'CRANE', ['CRANE'])), [null, 2]);
  // One place found leaves only one to another letter: N in 4, then A in 3.
  assert.deepEqual(state(addWord(played(['CRIME', '22002'], ['TANGO', '01100'], ['MOUSA', '00001']), 'CRANE', ['CRANE'])), ['CRANE', null]);
});

test('all green, letters there twice: a green may already be the one that a yellow tells', () => {
  const state = (rows: Row[]) => [solved(rows), toConfirm(rows)];
  // The L in place 4 is enough for the yellow one of LUNDI: nothing says that there is one in place 3.
  const once = played(['LUNDI', '10000'], ['HERLO', '22022']);
  assert.deepEqual(state(addWord(once, 'HELLO', ['HELLO'])), [null, 2]);
  // Two in one guess: the answer has two, and only places 3 and 4 are left.
  const two = [...once, ...played(['LLAMA', '11000'])];
  assert.deepEqual(state(addWord(two, 'HELLO', ['HELLO'])), ['HELLO', null]);
  // A yellow in two guesses is not two letters.
  assert.deepEqual(state(addWord([...once, ...played(['ALTAR', '01000'])], 'HELLO', ['HELLO'])), [null, 3]);
});

test('a guess found without a question is the answer, even one missing from the dictionary', () => {
  let seed = 27;
  const draw = (n: number): number => {
    seed = (seed * 48271) % 2147483647;
    return seed % n;
  };
  // Few letters, so that they repeat.
  const word = (): string => Array.from({ length: 5 }, () => 'ABCDE'[draw(5)]).join('');
  let found = 0,
    proven = 0,
    doubtful = 0;
  for (let game = 0; game < 6000; game++) {
    const answer = word(),
      d = parseDictionary(Array.from({ length: 40 }, word).join(''), '', 5, 40, LETTERS);
    let rows: Row[] = [];
    const check = (): void => {
      const w = solved(rows),
        asked = toConfirm(rows);
      if (asked != null && rows[asked].w !== answer) doubtful++;
      if (w == null) return;
      assert.equal(w, answer, JSON.stringify(rows));
      found++;
      const r = rows.find(o => o.w === w && o.p === '22222')!;
      if ([...r.w].some((c, i) => r.u?.[i] === '9' && !rows.some(o => o.w[i] === c && o.p[i] === '2' && o.u?.[i] === '0'))) proven++;
    };
    for (let n = 0; n < 5 && !solved(rows); n++) {
      const fit = candidates(d, rows, 0).map(i => d.words[i]);
      rows = addWord(rows, fit.length ? fit[draw(fit.length)] : word(), fit);
      check();
      // The player gives some of the tiles their true colour, sometimes all of them.
      const real = feedback(rows[n].w, answer),
        all = draw(2);
      for (let i = 0; i < 5; i++)
        if (all || draw(2)) {
          rows = remark(d, colourTile(rows, n, i, +real[i] as Colour), 0);
          check();
        }
    }
  }
  // The test says something: words found thanks to the places left, and guesses all green that are not the answer.
  assert.ok(found > 100 && proven > 20 && doubtful > 20, `${found} ${proven} ${doubtful}`);
});

test('a tile that the dictionary made certain changed by the player: the others of that guess are to check, not those of the player', () => {
  const rows = addWord(played(['PLUIE', '00001']), 'CRANE', ['CRANE', 'CRAZE']);
  assert.deepEqual(shown(rows), ['00001', '2220.2']);
  const off = colourTile(rows, 1, 0, 0);
  assert.deepEqual(shown(off), ['00001', '00.0.0.1'], 'the E follows the yellow of PLUIE');
  assert.deepEqual(shown(colourTile(rows, 1, 3, 1)), ['00001', '22212'], 'a tile to check says nothing of the dictionary');
  assert.deepEqual(shown(colourTile(rows, 1, 0, 2)), ['00001', '2220.2'], 'the same colour confirms it');
  // « Yellow or green » from the dictionary goes too.
  const either = addWord([], 'CRANE', ['CRATE', 'TRACE']);
  assert.deepEqual(shown(either), ['?2202']);
  assert.deepEqual(shown(colourTile(either, 0, 4, 0)), ['0.0.0.0.0']);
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

test('next words: ordered by the cut plus the chance of being the answer, not by either alone', () => {
  // COULE, SEULE, CULEE and a word that cannot be the answer, as scored in a real game with 100 possible words.
  const scored: Scored[] = [
    [0, 4.72, 17],
    [1, 4.79, 18],
    [2, 4.69, 19],
    [3, 4.75, 16],
  ];
  const chances = [0.01, 0.03, 0.03, 0];
  const ranked = rankGuesses(scored, 100, 100, g => chances[g]);
  assert.deepEqual(
    ranked.map(r => r.index),
    [1, 2, 0, 3],
  );
  assert.ok(Math.abs(ranked[0].score - (4.79 + 0.03 * Math.log2(100))) < 1e-9);
  assert.deepEqual([ranked[0].left, ranked[0].chance], [18, 0.03]);
  assert.equal(ranked[3].score, 4.75, 'no chance: the cut alone');
});

test('next words: the words left are those of the whole list, not of the sample scored', () => {
  assert.equal(rankGuesses([[0, 3, 50]], 10000, 2500, () => 0)[0].left, 200);
});

test('bars: never longer for a word ranked lower, even when a score goes over log2 of the possible words', () => {
  assert.deepEqual(barShares([4, 2, 1], 256), [0.5, 0.25, 0.125], 'full: the whole list settled');
  assert.deepEqual(barShares([4, 3, 2], 4), [1, 0.75, 0.5], 'the best score is the full bar when it is over');
  assert.deepEqual(barShares([1], 1), [1], 'one word left, certain');
  assert.deepEqual(barShares([0], 1), [0]);
  assert.deepEqual(barShares([], 0), []);
  const cands = ['CASAS', 'CASOS', 'COSAS', 'NIÑOS'];
  const scored = scoreGuesses({ length: 5, letters: LETTERS, candidates: cands.join(''), weights: [8, 1, 1, 1], guesses: cands.join('') });
  const ranked = rankGuesses(scored, 4, 4, g => [8, 1, 1, 1][g] / 11);
  const bars = barShares(
    ranked.map(r => r.score),
    4,
  );
  for (let i = 1; i < bars.length; i++) assert.ok(bars[i] <= bars[i - 1]);
  assert.ok(bars.every(b => b >= 0 && b <= 1));
});
