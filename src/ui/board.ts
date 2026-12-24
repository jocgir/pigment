// The board (the rows played, then the word being typed) and the on-screen keyboard.
import { GREEN, YELLOW, GREY, type Colour } from '../../shared/feedback.ts';
import { cleared, LAYOUTS, notEntered, solved, toCheck, yellowOrGreen, type Layout, type Row } from '../../shared/words.ts';
import { WORD_LANGS } from './dictionaries.ts';
import { $, esc } from './dom.ts';
import { h, tx } from './lang.ts';
import type { State } from './state.ts';

/** The letter being corrected in the word typed, or null to type at its end. */
export let pos: number | null = null;
export const setPos = (p: number | null): void => {
  pos = p;
};

/** The keys that colour a focused tile, in the page's language: green, yellow, grey (« V J G » in French). */
export function tileKeys(): { green: string; yellow: string; grey: string } {
  const [green = 'G', yellow = 'Y', grey = 'B'] = [...tx('tile.keys').toUpperCase()];
  return { green, yellow, grey };
}
/** The colour a key gives a tile, or null. */
export function colourOfKey(key: string): Colour | null {
  const k = tileKeys(),
    up = key.toUpperCase();
  return up === k.green ? GREEN : up === k.yellow ? YELLOW : up === k.grey ? GREY : null;
}

const COLOUR_NAMES = ['grey', 'yellow', 'green'] as const;

/** The keyboards that have the game's letters, and no other (the Spanish one, with Ñ, is for Spanish only). */
export const layoutsFor = (words: string): Layout[] => {
  const letters = [...WORD_LANGS[words].letters].sort().join('');
  return (Object.keys(LAYOUTS) as Layout[]).filter(l => [...LAYOUTS[l].join('').replace(/[<>]/g, '')].sort().join('') === letters);
};
/** The keyboard shown: the one chosen when it has the game's letters, else the language's own. */
export function layoutOf(s: State): Layout {
  const ok = layoutsFor(s.words);
  return s.layout && ok.includes(s.layout) ? s.layout : WORD_LANGS[s.words].layout;
}
const LAYOUT_NAMES: Record<Layout, string> = { qwerty: 'QWERTY', azerty: 'AZERTY', qwertz: 'QWERTZ', qwertyEs: 'QWERTY' };

/**
 * Sizes the board: the tiles as large as fits, up to 62 pixels, beside the guess's buttons (« × », and « ✓ » while some
 * guess has its colours cleared), whose place is the same in every row. Where that leaves the tiles too small (long words
 * on a phone), they take the whole width and the buttons go under them.
 */
function fit(board: HTMLElement, len: number, rest: boolean): void {
  const buttons = rest ? 78 : 32,
    gap = 6,
    width = board.clientWidth;
  const size = (avail: number, between: number): number => Math.min(62, Math.floor((Math.min(avail, 516) - (len - 1) * between) / len));
  const beside = size(width - buttons - gap, gap),
    under = beside < (rest ? 36 : 30);
  board.classList.toggle('under', under);
  board.style.setProperty('--ts', `${under ? size(width, 4) : beside}px`);
  board.style.setProperty('--buttons', `${buttons}px`);
}

/** The class of a tile that is not simply its colour. */
const mark = (r: Row, i: number): string => (notEntered(r, i) ? ' n' : toCheck(r, i) ? ' u' : yellowOrGreen(r, i) ? ' e' : '');

export function renderBoard(s: State): void {
  const L = s.len,
    board = $('board');
  fit(board, L, s.rows.some(cleared));
  let html = s.rows
    .map(
      (r, ri) =>
        `<div class="row"><div class="tiles">${[...r.w]
          .map((c, i) => {
            const colour = +r.p[i] as Colour,
              name = notEntered(r, i) ? 'none' : yellowOrGreen(r, i) ? 'either' : COLOUR_NAMES[colour];
            return `<div class="tile s${colour}${mark(r, i)}" role="button" tabindex="0" data-r="${ri}" data-i="${i}" aria-label="${h('tile.label', { letter: c, colour: name })}">${esc(c)}</div>`;
          })
          .join('')}</div><div class="acts">${
          [...r.w].some((_, i) => notEntered(r, i))
            ? `<button class="rest" data-rest="${ri}" title="${h('tile.rest')}" aria-label="${h('tile.rest')}">✓<span> ${h('tile.rest')}</span></button>`
            : ''
        }<button class="rm" data-del="${ri}" aria-label="${h('tile.remove')}">×</button></div></div>`,
    )
    .join('');
  if (pos != null && pos >= s.cur.length) pos = null;
  // Once the word is found, there is nothing more to type: the word being typed is kept, not shown.
  const over = solved(s.rows) != null;
  const cur = s.cur.padEnd(L, ' '),
    at = pos ?? s.cur.length;
  if (!over)
    html += `<div class="row"><div class="tiles">${[...cur].map((c, i) => `<div class="tile${c !== ' ' ? ' on' : ''}${i === at ? ' cur' : ''}" data-c="${i}">${c === ' ' ? '' : esc(c)}</div>`).join('')}</div></div>`;
  board.innerHTML = html;

  // The keyboard: each letter takes the best colour it got; a tile not entered yet gives it none.
  const best: Record<string, number> = {};
  for (const r of s.rows)
    [...r.w].forEach((c, i) => {
      if (!notEntered(r, i)) best[c] = Math.max(best[c] ?? -1, +r.p[i]);
    });
  const layout = layoutOf(s),
    off = over ? ' aria-disabled="true"' : '';
  $('kb').innerHTML = LAYOUTS[layout]
    .map(
      row =>
        `<div>${[...row]
          .map(c =>
            c === '<'
              ? `<button class="w" data-k="Backspace"${off} aria-label="${h('play.backspace')}">⌫</button>`
              : c === '>'
                ? `<button class="w" data-k="Enter"${off}>${h('play.enter')}</button>`
                : `<button data-k="${c}"${off} class="${best[c] != null ? 'k' + best[c] : ''}">${c}</button>`,
          )
          .join('')}</div>`,
    )
    .join('');
  const choices = layoutsFor(s.words);
  $('lay').innerHTML =
    choices.length > 1
      ? `${h('play.layoutLabel')} ${choices.map(l => `<button data-layout="${l}" aria-pressed="${l === layout}">${LAYOUT_NAMES[l]}</button>`).join('')}`
      : '';
}
