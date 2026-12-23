import { useEffect, useState } from 'react';
import { Monitor, Moon, Sun } from './icons.tsx';

type ThemePref = 'dark' | 'light' | 'light dark';

const STORAGE_KEY = 'arcana-color-scheme';

function readInitialTheme(): ThemePref {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (value === 'dark' || value === 'light' || value === 'light dark') {
      return value;
    }
  } catch {
    // Entornos sin localStorage disponible
  }
  return 'dark';
}

function applyTheme(theme: ThemePref): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = theme;
  }
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Ignorar errores de cuota o bloqueo
  }
}

export function ThemeSelector() {
  const [theme, setTheme] = useState<ThemePref>(() => readInitialTheme());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY && event.newValue) {
        if (
          event.newValue === 'dark' ||
          event.newValue === 'light' ||
          event.newValue === 'light dark'
        ) {
          setTheme(event.newValue);
        }
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const options: Array<{ value: ThemePref; label: string; icon: typeof Moon }> = [
    { value: 'dark', label: 'Oscuro', icon: Moon },
    { value: 'light', label: 'Claro', icon: Sun },
    { value: 'light dark', label: 'Sistema', icon: Monitor },
  ];

  return (
    <fieldset className="inline-flex items-center gap-1 rounded-sm border border-subtle bg-elevated p-0.5">
      <legend className="visually-hidden">Preferencia de tema de color</legend>
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = theme === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            aria-label={`Tema ${opt.label}`}
            onClick={() => setTheme(opt.value)}
            className={`inline-flex min-h-8 min-w-8 items-center justify-center rounded-sm px-2 text-xs font-medium transition-colors ${
              active
                ? 'border border-gold/60 bg-surface text-gold'
                : 'border border-transparent text-text-muted hover:text-text-primary'
            }`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        );
      })}
    </fieldset>
  );
}
