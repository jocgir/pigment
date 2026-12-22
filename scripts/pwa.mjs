// What makes Pigment installable (« Add to Home Screen »), read by scripts/build.mjs and by the icon script:
//   node node_modules/descaps-common/scripts/pwa-icons.mjs scripts/pwa.mjs public/icons
// The icon is the page's logo (index.html's favicon, src/ui/page.ts's LOGO): three tiles, grey, yellow and green.
import { textsFromCatalogs } from 'descaps-common/pwa/build';

export const icon = {
  background: '#2f6b2b',
  glyph:
    '<rect x="10" y="22" width="14" height="20" rx="3" fill="#9aa0a6"/><rect x="25" y="22" width="14" height="20" rx="3" fill="#e2b93b"/><rect x="40" y="22" width="14" height="20" rx="3" fill="#6aaa64"/>',
};

export const app = {
  id: 'pigment',
  // The top bar's green (style.css: --band), and the page's background.
  themeColor: '#2f6b2b',
  backgroundColor: '#ffffff',
  texts: textsFromCatalogs(new URL('../locales/ui/', import.meta.url), { name: 'Pigment', description: 'layout.description' }),
};
