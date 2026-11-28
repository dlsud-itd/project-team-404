import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import type { ThemeMode } from '../../../features/settings/types/user-settings.types';
import {
  applyThemeSettings,
  publicThemeForMode,
  publicThemeMode,
  savePublicThemeMode,
  savedPublicThemeMode,
} from '../../utils/theme.util';

export { PUBLIC_THEME_STORAGE_KEY } from '../../utils/theme.util';

@Component({
  selector: 'app-theme-switcher',
  template: `
    <button
      type="button"
      class="theme-switcher"
      (click)="toggle()"
      [attr.aria-label]="mode() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'"
      [attr.title]="mode() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'"
    >
      @if (mode() === 'dark') {
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="4"></circle>
          <path
            d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.65 17.65l1.42 1.42M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.65 6.35l1.42-1.42"
          ></path>
        </svg>
      } @else {
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z"></path>
        </svg>
      }
    </button>
  `,
  styles: `
    :host {
      display: inline-flex;
    }

    .theme-switcher {
      display: grid;
      width: 2.25rem;
      height: 2.25rem;
      flex: 0 0 auto;
      place-items: center;
      padding: 0;
      border: 1px solid var(--divider);
      border-radius: 50%;
      background: var(--theme-surface);
      color: var(--theme-text);
      cursor: pointer;
    }

    .theme-switcher:hover {
      background: var(--hover-bg);
    }

    .theme-switcher:focus-visible {
      outline: 2px solid var(--theme-primary);
      outline-offset: 2px;
    }

    svg {
      width: 1.125rem;
      height: 1.125rem;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.5;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThemeSwitcher {
  private readonly document = inject(DOCUMENT);
  private readonly media =
    typeof window === 'undefined' || typeof window.matchMedia !== 'function'
      ? null
      : window.matchMedia('(prefers-color-scheme: dark)');

  protected readonly mode = signal<ThemeMode>(this.initialMode());

  constructor() {
    this.apply(this.mode());

    this.media?.addEventListener('change', (event) => {
      if (this.hasManualChoice()) return;
      this.mode.set(event.matches ? 'dark' : 'light');
      this.apply(this.mode());
    });
  }

  protected toggle(): void {
    const next: ThemeMode = this.mode() === 'dark' ? 'light' : 'dark';
    this.mode.set(next);
    this.apply(next);
    savePublicThemeMode(next);
  }

  private initialMode(): ThemeMode {
    return publicThemeMode(this.document) ?? (this.media?.matches ? 'dark' : 'light');
  }

  private hasManualChoice(): boolean {
    return savedPublicThemeMode() !== null;
  }

  private apply(mode: ThemeMode): void {
    applyThemeSettings(this.document, publicThemeForMode(mode));
  }
}
