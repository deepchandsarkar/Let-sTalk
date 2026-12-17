import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

const Ctx = createContext(null);
export const useSettings = () => useContext(Ctx);

/* Theme / sound / alerts + toast, shared by every page (kept in localStorage 'ts-settings'). */
export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(() => {
    try { return JSON.parse(localStorage.getItem('ts-settings') || '{}'); } catch { return {}; }
  });
  const [toastText, setToastText] = useState('');
  const timer = useRef();
  const theme = settings.theme || 'dark';

  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);

  const update = useCallback((patch) => setSettings((prev) => {
    const next = { ...prev, ...patch };
    localStorage.setItem('ts-settings', JSON.stringify(next));
    return next;
  }), []);

  const toast = useCallback((text) => {
    setToastText(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToastText(''), 3200);
  }, []);

  const beep = useCallback(() => {
    if (!settings.sound) return;
    try {
      const a = new (window.AudioContext || window.webkitAudioContext)();
      const o = a.createOscillator(), g = a.createGain();
      o.frequency.value = 880; g.gain.value = 0.08;
      o.connect(g).connect(a.destination);
      o.start(); o.stop(a.currentTime + 0.15);
    } catch { /* sound is optional */ }
  }, [settings.sound]);

  const toggleTheme = () => update({ theme: theme === 'dark' ? 'light' : 'dark' });

  return (
    <Ctx.Provider value={{ settings, update, theme, toggleTheme, toast, beep }}>
      {children}
      {toastText && <div className="toast">{toastText}</div>}
    </Ctx.Provider>
  );
}
