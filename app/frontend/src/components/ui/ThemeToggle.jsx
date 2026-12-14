import { useEffect, useState } from 'react';
import { currentTheme, setTheme } from '../../lib/theme.js';

const Sun = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>;
const Moon = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>;

export default function ThemeToggle({ floating = false }) {
  const [theme, set] = useState(currentTheme);
  useEffect(() => { const h = e => set(e.detail); window.addEventListener('themechange', h); return () => window.removeEventListener('themechange', h); }, []);
  const dark = theme === 'dark', next = dark ? 'light' : 'dark';
  return <button type="button" className={`theme-toggle${floating ? ' theme-toggle--float' : ''}`} aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`} onClick={() => setTheme(next)}>
    {dark ? <Sun /> : <Moon />}
  </button>;
}
