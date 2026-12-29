// The page's frame, drawn in the page's language: the top bar, the board, the suggestions, the list, the letter map,
// the explanations, the footer and the settings. Drawn again when the language changes; the parts that follow the game are filled
// by board.ts and results.ts.
import { LANG_NAMES, formatList, type Lang } from 'descaps-common/i18n';
import { langPicker } from 'descaps-common/ui';
import { appSwitcher } from 'descaps-common/ui/apps';
import { FILTER_FIELDS, type FilterField } from '../../shared/filter.ts';
import type { Flag, Layout } from '../../shared/words.ts';
import { WORD_LANGS } from './dictionaries.ts';
import { esc } from './dom.ts';
import { h, lang, tx } from './lang.ts';
import { tileKeys } from './board.ts';
import { layoutsFor, type State } from './state.ts';

/** The logo: three tiles, grey, yellow and green. Also the favicon and the home-screen icon (scripts/pwa.mjs). */
export const LOGO =
  '<rect x="10" y="22" width="14" height="20" rx="3" fill="#9aa0a6"/><rect x="25" y="22" width="14" height="20" rx="3" fill="#e2b93b"/><rect x="40" y="22" width="14" height="20" rx="3" fill="#6aaa64"/>';

/** The menu's icon: three tiles, drawn like the other apps' icons (24×24, currentColor). */
const ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="7" width="6" height="10" rx="1.5"/><rect x="9" y="7" width="6" height="10" rx="1.5"/><rect x="16" y="7" width="6" height="10" rx="1.5"/></svg>';

/** A language of words, named in itself. */
export const wordLangName = (l: string): string => LANG_NAMES[l as Lang] ?? l.toUpperCase();

const OPTION_KEYS = {
  feminine: 'options.feminine',
  plural: 'options.plural',
  conjugated: 'options.conjugated',
  proper: 'options.proper',
} as const;

/** The options to leave out kinds of words: only those the language's dictionary knows. */
export function exclusions(s: State): string {
  const wl = WORD_LANGS[s.words];
  return wl.flags
    .map(
      (f: Flag) =>
        `<label class="opt"><input type="checkbox" data-exclude="${f}"${s.exclude[f] ? ' checked' : ''}> ${h(OPTION_KEYS[f], { examples: wl.examples[f] ?? '' })}</label>`,
    )
    .join('');
}

const FILTER_KEYS = { with: 'filter.with', without: 'filter.without', pattern: 'filter.pattern' } as const;
/** What each field may hold, for words of a length. */
export const filterExample = (field: FilterField, len: number): string =>
  tx('filter.example', { example: { with: 'RE', without: 'STN', pattern: '?A??E'.padEnd(len, '?').slice(0, len) }[field] });

/** The filter: its three fields, what it does and the button that clears it (results.ts). */
const filter = (s: State): string => `
<div id="filter" role="group" aria-labelledby="filter-title">
  <h3 id="filter-title">${h('filter.title')}</h3>
  <div class="fields">${FILTER_FIELDS.map(
    f =>
      `<label class="f-${f}">${h(FILTER_KEYS[f])}<input type="text" id="filter-${f}" data-filter="${f}" value="${esc(s.filter[f])}" placeholder="${esc(filterExample(f, s.len))}" aria-describedby="filter-hint" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="done"></label>`,
  ).join('')}</div>
  <p class="legend" id="filter-hint">${h('filter.hint')}</p>
  <div class="ctl"><p id="filter-state" role="status"></p><button class="btn" id="clear-filter" hidden>${h('filter.clear')}</button></div>
</div>`;

const GEAR =
  '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/></svg>';

const LAYOUT_NAMES: Record<Layout, string> = { qwerty: 'QWERTY', azerty: 'AZERTY', qwertz: 'QWERTZ', qwertyEs: 'QWERTY' };

/** The settings, in a modal dialog: the keyboard for the language of the words. With only one possible, it is just named. */
function settings(s: State): string {
  const layouts = layoutsFor(s.words),
    picked = s.layouts[s.words],
    own = LAYOUT_NAMES[WORD_LANGS[s.words].layout];
  const choice = (value: string, name: string, checked: boolean): string =>
    `<label class="opt"><input type="radio" name="layout" value="${value}"${checked ? ' checked' : ''}> ${name}</label>`;
  return `
<dialog id="settings" aria-labelledby="settings-title">
  <form method="dialog">
    <h2 id="settings-title">${h('settings.title')}</h2>
    <fieldset>
      <legend>${h('settings.keyboard', { language: wordLangName(s.words) })}</legend>
      ${
        layouts.length > 1
          ? choice('', h('settings.automatic', { keyboard: own }), !picked) +
            layouts.map(l => choice(l, LAYOUT_NAMES[l], l === picked)).join('')
          : `<p>${own}</p>`
      }
    </fieldset>
    <button class="btn">${h('settings.close')}</button>
  </form>
</dialog>`;
}

export function frame(s: State): string {
  const langs = Object.keys(WORD_LANGS);
  const lengths = Object.keys(WORD_LANGS[s.words].lengths).map(Number);
  const keys = tileKeys();
  const sources = langs.map(l => tx('footer.source', { language: wordLangName(l), sources: WORD_LANGS[l].sources })).join(' · ');
  return `
<header class="band">
  <div class="wrap">
    <div class="brand">${appSwitcher({ name: 'Pigment', icon: ICON }, { lang: lang(), home: '#', className: 'logo', logo: `<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="16" fill="#fff" opacity=".14"/>${LOGO}</svg><span class="name">Pigment</span>` })}<p>${h('layout.tagline')}</p></div>
    <div class="ctl">
      <select id="words" aria-label="${h('controls.words')}">${langs.map(l => `<option value="${l}"${l === s.words ? ' selected' : ''}>${esc(wordLangName(l))}</option>`).join('')}</select>
      <select id="len" aria-label="${h('controls.length')}">${lengths.map(n => `<option value="${n}"${n === s.len ? ' selected' : ''}>${h('controls.lengthOption', { n })}</option>`).join('')}</select>
      <button class="btn" id="undo">${h('controls.undo')}</button>
      <button class="btn" id="clear-colours">${h('controls.clearColours')}</button>
      <button class="btn" id="reset">${h('controls.reset')}</button>
      ${langPicker(lang(), { label: tx('layout.language'), className: 'lang' })}
      <button class="btn icon" id="open-settings" aria-haspopup="dialog" aria-label="${h('settings.title')}" title="${h('settings.title')}">${GEAR}</button>
    </div>
  </div>
</header>

<main class="band">
  <div class="wrap grid">
    <div class="play">
      <p class="hint">${h('play.hint')}</p>
      <div id="board" aria-live="polite"></div>
      <p class="msg" id="msg"></p>
      <div class="confirm" id="confirm">
        <p class="found" id="ask" role="status" tabindex="-1"></p>
        <div class="ctl" id="answers" hidden>
          <button class="btn" data-answer="yes">${h('confirm.yes')}</button>
          <button class="btn" data-answer="no">${h('confirm.no')}</button>
        </div>
      </div>
      <div id="kb" aria-label="${h('play.keyboard')}"></div>
    </div>

    <aside class="panel">
      <h2>${h('panel.title')}</h2>
      <div class="big"><b id="count">…</b><span id="countlbl"></span></div>
      ${filter(s)}
      <label class="opt"><input type="checkbox" id="hard"${s.hard ? ' checked' : ''}> ${h('options.hard')}</label>
      <div class="excl" id="excl">${exclusions(s)}</div>
      <p class="found" id="found" role="status" tabindex="-1"></p>
      <div id="next" hidden>
        <p class="hint left">${h('found.next')}</p>
        <div class="ctl">
          <button class="btn" data-do="clear-colours">${h('controls.clearColours')}</button>
          <button class="btn" data-do="reset">${h('controls.reset')}</button>
        </div>
      </div>
      <div id="remember" hidden>
        <p class="hint left" id="missing"></p>
        <div class="ctl">
          <button class="btn" id="keep">${h('own.remember')}</button>
          <a id="propose" target="_blank" rel="noopener">${h('own.propose')}</a>
        </div>
      </div>
      <p class="found" id="nofit" role="status"></p>
      <div id="help" hidden><div id="ways"></div></div>
      <div id="best">
        <div class="prog" id="prog"><i></i></div>
        <ol id="sug"></ol>
        <p class="legend">${h('panel.legend')}</p>
      </div>
    </aside>
  </div>
</main>

<section class="band">
  <div class="wrap">
    <div class="head">
      <div><h2>${h('list.title')}</h2><p id="listinfo"></p></div>
      <div class="ctl">
        <label class="opt flat"><input type="checkbox" id="rare"${s.rare ? ' checked' : ''}> ${h('list.rare')}</label>
      </div>
    </div>
    <div id="list"></div>
    <button class="btn" id="more" hidden></button>
    <div id="own" hidden>
      <h2>${h('own.title')}</h2>
      <p class="hint left">${h('own.hint')}</p>
      <ul id="ownlist"></ul>
    </div>
  </div>
</section>

<section class="band">
  <div class="wrap cols">
    <div>
      <h2>${h('heat.title')}</h2>
      <p class="hint left">${h('heat.hint')}</p>
      <div class="scroll"><table id="heat"></table></div>
    </div>
    <div class="how">
      <h2>${h('how.title')}</h2>
      <ol>
        <li>${h('how.copy', keys)}</li>
        <li>${h('how.green')}</li>
        <li>${h('how.yellow')}</li>
        <li>${h('how.clear')}</li>
        <li>${h('how.found')}</li>
        <li>${h('how.missing')}</li>
        <li>${h('how.filter')}</li>
        <li>${h('how.frequency')}</li>
        <li>${h('how.entropy')}</li>
        <li>${h('how.languages', { languages: formatList(lang(), langs.map(wordLangName)) })}</li>
        <li>${h('how.exclude')}</li>
        <li>${h('how.proper')}</li>
      </ol>
    </div>
  </div>
</section>

<footer class="band">
  <div class="wrap">${h('footer.sources', { sources })} ${h('footer.code')}</div>
</footer>
${settings(s)}`;
}
