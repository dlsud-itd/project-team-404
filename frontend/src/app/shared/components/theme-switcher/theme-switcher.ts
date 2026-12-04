import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { SessionService } from '../../../features/auth/session/session.service';
import { SettingsStore } from '../../../features/settings/state/settings.store';
import {
  THEME_PRESETS,
  pairedThemePreset,
  type ThemeMode,
} from '../../../features/settings/types/user-settings.types';
import { ToastService } from '../../services/toast.service';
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
      [disabled]="saving()"
      [attr.aria-label]="mode() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'"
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

    .theme-switcher:disabled {
      cursor: wait;
      opacity: 0.7;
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
  private readonly session = inject(SessionService);
  private readonly settings = inject(SettingsStore);
  private readonly toast = inject(ToastService);
  private readonly media =
    typeof window === 'undefined' || typeof window.matchMedia !== 'function'
      ? null
      : window.matchMedia('(prefers-color-scheme: dark)');
  protected readonly mode = signal<ThemeMode>(this.initialMode());
  protected readonly saving = signal(false);

  constructor() {
    effect(() => {
      if (!this.session.currentUser()) {
        this.applyPublicMode(this.mode());
      } else if (!this.saving()) {
        this.mode.set(this.settings.settings().theme.mode);
      }
    });
    this.media?.addEventListener('change', (event) => {
      if (this.session.currentUser() || savedPublicThemeMode() !== null) return;
      this.mode.set(event.matches ? 'dark' : 'light');
      this.applyPublicMode(this.mode());
    });
  }

  protected toggle(): void {
    if (this.saving()) return;
    const next: ThemeMode = this.mode() === 'dark' ? 'light' : 'dark';
    if (!this.session.currentUser()) {
      this.mode.set(next);
      this.applyPublicMode(next);
      savePublicThemeMode(next);
      return;
    }

    // Keeps the chosen theme: the same preset family, in its light or dark version.
    const presetId = pairedThemePreset(this.settings.appearance().theme.preset, next);
    const preset = THEME_PRESETS.find((item) => item.id === presetId);
    if (!preset) throw new Error(`Missing theme preset ${presetId}`);
    this.mode.set(next);
    this.saving.set(true);
    this.settings.previewAppearance({
      ...this.settings.appearance(),
      theme: { mode: next, preset: preset.id, colors: preset.colors },
    });
    this.settings
      .save({ theme: { mode: next, preset: preset.id, colors: preset.colors } })
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        error: () => {
          this.settings.cancelPreview();
          this.mode.set(this.settings.settings().theme.mode);
          this.toast.error("Couldn't save the theme. Please try again.");
        },
      });
  }

  private initialMode(): ThemeMode {
    if (this.session.currentUser()) return this.settings.settings().theme.mode;
    const savedMode = publicThemeMode(this.document);
    if (savedMode) return savedMode;
    return this.media?.matches ? 'dark' : 'light';
  }

  private applyPublicMode(mode: ThemeMode): void {
    applyThemeSettings(this.document, publicThemeForMode(mode));
  }
}
