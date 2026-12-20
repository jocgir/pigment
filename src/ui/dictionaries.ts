// The dictionaries: what each language has (public/dict/meta.json, in app.js), and the words, fetched once per
// language and length.
import meta from '../../public/dict/meta.json' with { type: 'json' };
import { parseDictionary, type Dictionary, type WordLangs } from '../../shared/words.ts';

export const WORD_LANGS = meta as unknown as WordLangs;

const cache: Record<string, Promise<Dictionary>> = {};

/** The dictionary of a language and length. A failed fetch is tried again next time. */
export function dictionary(lang: string, len: number): Promise<Dictionary> {
  const key = `${lang}-${len}`;
  return (cache[key] ??= (async () => {
    const info = WORD_LANGS[lang];
    const [words, flags] = await Promise.all([`/dict/${key}.txt`, `/dict/${key}.f.txt`].map(u => fetch(u).then(r => (r.ok ? r.text() : ''))));
    return parseDictionary(words, flags, len, info.lengths[len].common, info.letters);
  })().catch(e => { delete cache[key]; throw e; }));
}
