// The board (the rows played, then the word being typed) and the on-screen keyboard.
import { GREEN, YELLOW, GREY, type Colour } from '../../shared/feedback.ts';
import { LAYOUTS, toCheck, yellowOrGreen, type Layout } from '../../shared/words.ts';
import { WORD_LANGS } from './dictionaries.ts';
import { $, esc } from './dom.ts';
import { h, tx } from './lang.ts';
import type { State } from './state.ts';

/** The letter being corrected in the word typed, or null to type at its end. */
export let pos: number | null = null;
export const setPos = (p: number | null): void => { pos = p; };

/** The keys that colour a focused tile, in the page's language: green, yellow, grey (« V J G » in French). */
export function tileKeys(): { green: string; yellow: string; grey: string } {
  const [green = 'G', yellow = 'Y', grey = 'B'] = [...tx('tile.keys').toUpperCase()];
  return { green, yellow, grey };
}
/** The colour a key gives a tile, or null. */
export function colourOfKey(key: string): Colour | null {
  const k = tileKeys(), up = key.toUpperCase();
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

/** The tiles' size: as large as fits, from 30 to 62 pixels. */
function tileSize(len: number): number {
  const avail = Math.min(window.innerWidth - 40, 560) - 44;
  return Math.max(30, Math.min(62, Math.floor((avail - (len - 1) * 6) / len)));
}

export function renderBoard(s: State): void {
  const L = s.len, board = $('board');
  board.style.setProperty('--ts', tileSize(L) + 'px');
  let html = s.rows.map((r, ri) => `<div class="row"><span class="rm ph">×</span><div class="tiles">${[...r.w].map((c, i) => {
    const colour = +r.p[i] as Colour, either = yellowOrGreen(r, i);
    return `<div class="tile s${colour}${toCheck(r, i) ? ' u' : either ? ' e' : ''}" role="button" tabindex="0" data-r="${ri}" data-i="${i}" aria-label="${h('tile.label', { letter: c, colour: either ? 'either' : COLOUR_NAMES[colour] })}">${esc(c)}</div>`;
  }).join('')}</div><button class="rm" data-del="${ri}" aria-label="${h('tile.remove')}">×</button></div>`).join('');
  if (pos != null && pos >= s.cur.length) pos = null;
  const cur = s.cur.padEnd(L, ' '), at = pos ?? s.cur.length;
  html += `<div class="row"><span class="rm ph">×</span><div class="tiles">${[...cur].map((c, i) => `<div class="tile${c !== ' ' ? ' on' : ''}${i === at ? ' cur' : ''}" data-c="${i}">${c === ' ' ? '' : esc(c)}</div>`).join('')}</div><span class="rm ph">×</span></div>`;
  board.innerHTML = html;

  // The keyboard: each letter takes the best colour it got.
  const best: Record<string, number> = {};
  for (const r of s.rows) [...r.w].forEach((c, i) => { best[c] = Math.max(best[c] ?? -1, +r.p[i]); });
  const layout = layoutOf(s);
  $('kb').innerHTML = LAYOUTS[layout].map(row => `<div>${[...row].map(c =>
    c === '<' ? `<button class="w" data-k="Backspace" aria-label="${h('play.backspace')}">⌫</button>`
    : c === '>' ? `<button class="w" data-k="Enter">${h('play.enter')}</button>`
    : `<button data-k="${c}" class="${best[c] != null ? 'k' + best[c] : ''}">${c}</button>`).join('')}</div>`).join('');
  const choices = layoutsFor(s.words);
  $('lay').innerHTML = choices.length > 1
    ? `${h('play.layoutLabel')} ${choices.map(l => `<button data-layout="${l}" aria-pressed="${l === layout}">${LAYOUT_NAMES[l]}</button>`).join('')}`
    : '';
}
