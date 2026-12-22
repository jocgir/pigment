// The dictionaries: what each language has (descaps-words' meta.json, in app.js, with shared/langs.ts), and the
// words, fetched once per language and length from public/dict/ (copied from descaps-words by the build).
import meta from 'descaps-words/meta.json' with { type: 'json' };
import { wordLangs } from '../../shared/langs.ts';
import { parseDictionary, type Dictionary, type WordLists } from '../../shared/words.ts';

export const WORD_LANGS = wordLangs(meta as unknown as WordLists);

const cache: Record<string, Promise<Dictionary>> = {};

/** The dictionary of a language and length. A failed fetch is tried again next time. */
export function dictionary(lang: string, len: number): Promise<Dictionary> {
  const key = `${lang}-${len}`;
  return (cache[key] ??= (async () => {
    const info = WORD_LANGS[lang];
    const [words, flags] = await Promise.all(
      [`/dict/${key}.txt`, `/dict/${key}.f.txt`].map(u => fetch(u).then(r => (r.ok ? r.text() : ''))),
    );
    return parseDictionary(words, flags, len, info.lengths[len].common, info.letters);
  })().catch(e => {
    delete cache[key];
    throw e;
  }));
}
