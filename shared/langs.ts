// How Pigment plays each language of words: the keyboard shown first, and examples of each kind of word that can be
// left out. The words themselves, their letters and flags come from descaps-words
// (shared with Ensemble); a language is offered only when both know it.
import type { Flag, Layout, WordLang, WordLists } from './words.ts';

export interface LangPlay {
  layout: Layout;
  /** Examples of each flag, in this language: « PORTS, MERES ». */
  examples: Partial<Record<Flag, string>>;
}

export const PLAY: Record<string, LangPlay> = {
  fr: {
    layout: 'azerty',
    examples: { feminine: 'VERTE, BELLE', plural: 'PORTS, MERES', conjugated: 'PARTEZ, AVAIT', proper: 'CANADA, PASCAL' },
  },
  en: { layout: 'qwerty', examples: { plural: 'CATS, BOXES', proper: 'TEXAS, HENRY' } },
  es: { layout: 'qwertyEs', examples: { plural: 'COSAS, NIÑOS', conjugated: 'TENGO, VIENE', proper: 'DAVID, TEXAS' } },
  pt: { layout: 'qwerty', examples: { plural: 'HORAS, FOTOS', proper: 'JAMES, TEXAS' } },
  de: { layout: 'qwertz', examples: { plural: 'JAHRE, TIERE', conjugated: 'KOMMT, SAGTE', proper: 'HENRY, TEXAS' } },
  it: { layout: 'qwerty', examples: { plural: 'DONNE, PIEDI', proper: 'MARIO, TOKYO' } },
};

/** The languages Pigment offers: descaps-words' lists with how Pigment plays them, in Pigment's order. */
export function wordLangs(lists: WordLists): Record<string, WordLang> {
  return Object.fromEntries(
    Object.keys(PLAY)
      .filter(l => lists[l])
      .map(l => [l, { ...lists[l], ...PLAY[l] }]),
  );
}
