// Swedish / English. Shares the language choice with the games site (localStorage 'spel-lang').
let lang = (navigator.language || 'sv').toLowerCase().startsWith('sv') ? 'sv' : 'en';
try { lang = localStorage.getItem('spel-lang') || lang; } catch (e) { /* storage blocked */ }
if (lang !== 'en') lang = 'sv';

export const getLang = () => lang;
// tr('svensk text', 'English text') -> the one for the current language.
export const tr = (sv, en) => (lang === 'sv' ? sv : en);

// Elements carry data-sv / data-en; this fills them in.
export function applyLang() {
  document.documentElement.lang = lang;
  for (const el of document.querySelectorAll('[data-sv]')) el.innerHTML = el.dataset[lang];
  for (const el of document.querySelectorAll('[data-sv-ph]')) el.placeholder = lang === 'sv' ? el.dataset.svPh : el.dataset.enPh;
  document.title = tr('Aetheris: tidsdriften', 'Aetheris: the Chrono-Drift');
}
export function setLang(l) {
  lang = l === 'en' ? 'en' : 'sv';
  try { localStorage.setItem('spel-lang', lang); } catch (e) { /* storage blocked */ }
  applyLang();
}
