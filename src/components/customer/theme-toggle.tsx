import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function ThemeToggle() {
  const [light, setLight] = useState(false);

  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem('mirleon-theme'); } catch { /* Storage may be unavailable. */ }
    const isLight = saved === 'light' || (saved !== 'dark' && document.documentElement.dataset['theme'] === 'light');
    setLight(isLight);
    document.documentElement.dataset['theme'] = isLight ? 'light' : 'dark';
    document.documentElement.classList.toggle('dark', !isLight);
  }, []);

  function toggleTheme() {
    const nextLight = !light;
    setLight(nextLight);
    document.documentElement.dataset['theme'] = nextLight ? 'light' : 'dark';
    document.documentElement.classList.toggle('dark', !nextLight);
    try { localStorage.setItem('mirleon-theme', nextLight ? 'light' : 'dark'); } catch { /* Keep the in-memory choice. */ }
  }

  const label = light ? 'Gece moduna geç' : 'Gündüz moduna geç';
  return <Button variant="ghost" size="icon" className="theme-toggle" title={label} aria-label={label} onClick={toggleTheme}>{light ? <Moon /> : <Sun />}</Button>;
}