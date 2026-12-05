import { readableOn } from './readable-on.util';
import {
  THEME_PRESETS,
  isThemeMode,
  type ThemeMode,
  type ThemeSettings,
} from '../../features/settings/types/user-settings.types';

export const PUBLIC_THEME_STORAGE_KEY = 'habitflow-public-theme';

export function savedPublicThemeMode(): ThemeMode | null {
  try {
    const saved = localStorage.getItem(PUBLIC_THEME_STORAGE_KEY);
    return isThemeMode(saved) ? saved : null;
  } catch {
    return null;
  }
}

export function publicThemeMode(document: Document): ThemeMode | null {
  const saved = savedPublicThemeMode();
  if (saved) return saved;

  const current = document.documentElement.getAttribute('data-theme');
  return isThemeMode(current) ? current : null;
}

export function savePublicThemeMode(mode: ThemeMode): void {
  try {
    localStorage.setItem(PUBLIC_THEME_STORAGE_KEY, mode);
  } catch {
    // The theme still applies for this page when storage is unavailable.
  }
}

export function systemThemeMode(): ThemeMode {
  return typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

export function publicThemeForMode(mode: ThemeMode): ThemeSettings {
  // Public pages use these neutral defaults until a signed-in user's theme is known.
  const preset = THEME_PRESETS.find(
    (item) => item.mode === mode && item.id === (mode === 'dark' ? 'graphite' : 'paper'),
  );
  if (!preset) throw new Error(`Missing public ${mode} theme preset`);
  return { mode, preset: preset.id, colors: preset.colors };
}

export function applyThemeSettings(document: Document, theme: ThemeSettings): void {
  const root = document.documentElement;
  root.setAttribute('data-theme', theme.mode);
  for (const [key, value] of Object.entries(theme.colors)) {
    root.style.setProperty(`--theme-${key}`, value);
  }
  root.style.setProperty('--on-primary', readableOn(theme.colors.primary));
}
