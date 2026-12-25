// English, with Swedish as a choice. The game starts in English whatever language the browser is set to,
// and shares the choice made on the games site (localStorage 'games-lang').
let lang = 'en';
try { lang = localStorage.getItem('games-lang') || lang; } catch (e) { /* storage blocked */ }
if (lang !== 'sv') lang = 'en';

export const getLang = () => lang;
// tr('svensk text', 'English text') -> the one for the current language.
export const tr = (sv, en) => (lang === 'sv' ? sv : en);

const listeners = new Set();
export const onLang = (fn) => listeners.add(fn);   // for texts that are not in the markup

// Elements carry data-sv / data-en; this fills them in.
export function applyLang() {
  document.documentElement.lang = lang;
  for (const el of document.querySelectorAll('[data-sv]')) el.innerHTML = el.dataset[lang];
  for (const el of document.querySelectorAll('[data-sv-ph]')) el.placeholder = lang === 'sv' ? el.dataset.svPh : el.dataset.enPh;
  document.title = tr('Aetheris: tidsdriften', 'Aetheris: the Chrono-Drift');
  for (const fn of listeners) fn();
}
export function setLang(l) {
  lang = l === 'sv' ? 'sv' : 'en';
  try { localStorage.setItem('games-lang', lang); } catch (e) { /* storage blocked */ }
  applyLang();
}
