// The worker that scores the next guesses (shared/entropy.ts), off the page's thread. scripts/build-ui.mjs bundles it
// into a string that app.js starts from a blob: no separate file to fetch, so it works offline too.
import { scoreGuesses, type EntropyInput } from '../../shared/entropy.ts';

const post = (m: unknown): void => (self as unknown as { postMessage(m: unknown): void }).postMessage(m);
self.onmessage = (e: MessageEvent<EntropyInput>) => {
  post({ done: scoreGuesses(e.data, p => post({ p })) });
};
