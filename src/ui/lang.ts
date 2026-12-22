// The page's language and its sentences, through descaps-common's i18n runtime. The language is the `lang` cookie,
// else the browser's languages, else English. Pigment has no accounts: the choice stays in this browser.
// The catalogs are JSON in locales/ui/ (ICU MessageFormat): French is in app.js (the source, and the last fallback);
// any other language is a separate file the build makes (a chunk), loaded only when the page uses it.
// This is the language of the page; the language of the words played is another choice (state.ts).
// tx(): plain text (textContent, titles). h(): HTML, for templates: the params are escaped, and the catalog's <b>
// markup is kept.
import {
  createI18n,
  pageChoice,
  langCookie,
  langOf,
  locale,
  type Catalogs,
  type Lang,
  type LangChoice,
  type Params,
} from 'descaps-common/i18n';
import fr from '../../locales/ui/fr.json' with { type: 'json' };

export type MessageKey = keyof typeof fr;
type Catalog = Partial<Record<MessageKey, string>>;
const LOADERS: Record<Exclude<Lang, 'fr'>, () => Promise<{ default: Catalog }>> = {
  en: () => import('../../locales/ui/en.json'),
  es: () => import('../../locales/ui/es.json'),
  pt: () => import('../../locales/ui/pt.json'),
  de: () => import('../../locales/ui/de.json'),
  it: () => import('../../locales/ui/it.json'),
  zh: () => import('../../locales/ui/zh.json'),
  ja: () => import('../../locales/ui/ja.json'),
  ru: () => import('../../locales/ui/ru.json'),
  ko: () => import('../../locales/ui/ko.json'),
  hi: () => import('../../locales/ui/hi.json'),
  ht: () => import('../../locales/ui/ht.json'),
};
const catalogs: Catalogs<MessageKey> = { fr };
const { t } = createI18n<MessageKey>(catalogs);

/** The page's language: the cookie, then the browser, then English. A regional choice (fr-FR) keeps its region. */
let current: LangChoice = pageChoice(document.cookie, navigator.languages || [navigator.language]);
export const lang = (): LangChoice => current;

/** Loads a language's catalog if needed, and makes it the page's. Without it (offline…), English (then French) fills in. */
export async function useLang(l: LangChoice): Promise<void> {
  // English too: the runtime's fallback for a key missing in the language (then French, always here).
  await Promise.all(
    [...new Set<Lang>([langOf(l), 'en'])].map(async c => {
      if (c !== 'fr' && !catalogs[c])
        catalogs[c] = await LOADERS[c]().then(
          m => m.default,
          () => undefined,
        );
    }),
  );
  current = l;
  document.documentElement.lang = locale(l);
  for (const fn of listeners) fn(l);
}
const listeners: ((l: LangChoice) => void)[] = [];
/** Called after each language change (the installable app's manifest follows it). */
export const onLang = (fn: (l: LangChoice) => void): void => {
  listeners.push(fn);
};
/** The domain the cookie is set for: the parent domain, so the choice holds on its other sites. Not on a shared suffix (pages.dev). */
function cookieDomain(): string | undefined {
  const host = location.hostname;
  if (/^[\d.]+$/.test(host) || !host.includes('.') || /\.(pages|workers)\.dev$/.test(host)) return undefined;
  return host.split('.').slice(-2).join('.');
}
/** Changes the language for this browser. */
export async function setLang(l: LangChoice): Promise<void> {
  await useLang(l);
  document.cookie = langCookie(l, cookieDomain());
}

/** Rich text: what the catalog's <b> tags give, in HTML or in plain text. */
const tags = (html: boolean) => ({ b: (chunks: string[]) => (html ? `<b>${chunks.join('')}</b>` : chunks.join('')) });
const withTags = (params: Params, html: boolean): Params => ({ ...params, ...tags(html) }) as unknown as Params;
/** Escapes text for HTML (the same as dom.ts's esc, here to keep this module free of imports from the UI). */
const esc = (s: unknown): string =>
  String(s ?? '').replace(
    /[&<>"']/g,
    c => (({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }) as Record<string, string>)[c],
  );
const escAll = (p: Params): Params => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, typeof v === 'string' ? esc(v) : v]));

export const tx = (key: MessageKey, params: Params = {}): string => t(current, key, withTags(params, false));
export const h = (key: MessageKey, params: Params = {}): string => t(current, key, withTags(escAll(params), true));
