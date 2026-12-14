const KEY = 'theme';
const saved = () => { try { const t = localStorage.getItem(KEY); return t === 'dark' || t === 'light' ? t : null; } catch { return null; } };
const system = () => (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

export const currentTheme = () => saved() || system();
export function applyTheme(t) { document.documentElement.dataset.theme = t; }
export function setTheme(t) { try { localStorage.setItem(KEY, t); } catch { } applyTheme(t); window.dispatchEvent(new CustomEvent('themechange', { detail: t })); }
export function watchSystemTheme() {
  const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
  mq?.addEventListener?.('change', () => { if (!saved()) { applyTheme(system()); window.dispatchEvent(new CustomEvent('themechange', { detail: system() })); } });
}
