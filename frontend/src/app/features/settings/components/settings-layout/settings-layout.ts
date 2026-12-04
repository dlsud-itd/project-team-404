import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';

export interface SettingsTab {
  path: string;
  label: string;
}

export const SETTINGS_TABS: readonly SettingsTab[] = [
  { path: 'profile', label: 'Profile' },
  { path: 'preferences', label: 'Preferences' },
];

/** The /settings frame: side tabs (a select on small screens) around the open settings page. */
@Component({
  selector: 'app-settings-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="settings">
      <header class="head">
        <h1>Settings</h1>
      </header>

      <label class="picker">
        <span class="visually-hidden">Settings section</span>
        <select #picker (change)="go(picker.value)">
          @for (tab of tabs; track tab.path) {
            <option [value]="tab.path" [selected]="activeTab() === tab.path">
              {{ tab.label }}
            </option>
          }
        </select>
        <svg class="picker-chevron" viewBox="0 0 16 16" aria-hidden="true">
          <path d="m4 6 4 4 4-4" />
        </svg>
      </label>

      <nav class="tabs" aria-label="Settings sections">
        @for (tab of tabs; track tab.path) {
          <a
            class="tab"
            [routerLink]="['/settings', tab.path]"
            routerLinkActive="active"
            ariaCurrentWhenActive="page"
            >{{ tab.label }}</a
          >
        }
      </nav>

      <section class="content">
        <router-outlet />
      </section>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .settings {
      display: grid;
      grid-template-columns: 12rem minmax(0, 1fr);
      grid-template-areas:
        'head head'
        'tabs content';
      gap: 1.5rem 2rem;
      max-width: 64rem;
      margin: 0 auto;
      padding: 2rem 1rem 4rem;
    }
    .head {
      grid-area: head;
    }
    h1 {
      margin: 0;
      font-size: var(--text-title);
      font-weight: 600;
    }
    .tabs {
      position: sticky;
      top: 1.5rem;
      grid-area: tabs;
      display: flex;
      flex-direction: column;
      align-self: start;
      max-height: calc(100dvh - 8rem);
      overflow-y: auto;
      gap: 0.25rem;
    }
    .tab {
      padding: 0.5rem 0.75rem;
      border-left: 3px solid transparent;
      border-radius: 0 0.375rem 0.375rem 0;
      color: var(--ink);
      font-weight: 600;
      text-decoration: none;
      &:hover {
        background: var(--cream);
      }
      &.active {
        border-left-color: var(--orange);
        background: var(--cream);
        color: var(--brown);
      }
      &:focus-visible {
        outline: 2px solid var(--theme-primary);
        outline-offset: 2px;
      }
    }
    .picker {
      position: relative;
      display: none;
    }
    .picker select {
      width: 100%;
      padding: 0.625rem 2.25rem 0.625rem 0.75rem;
      appearance: none;
      border: 1px solid var(--field-border);
      border-radius: 0.5rem;
      background-color: var(--theme-surface);
      color: var(--ink);
      font: inherit;
      font-weight: 600;
      cursor: pointer;

      option {
        background-color: var(--theme-surface);
        color: var(--ink);
      }
    }
    .picker-chevron {
      position: absolute;
      top: 50%;
      right: 0.75rem;
      width: 1rem;
      height: 1rem;
      transform: translateY(-50%);
      fill: none;
      stroke: var(--ink-muted);
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-width: 1.75;
      pointer-events: none;
    }
    .content {
      grid-area: content;
      min-width: 0;
    }
    /* The profile page brings its own centered column; inside the frame it fills the space. */
    .content ::ng-deep app-profile-settings .page {
      max-width: 36rem;
      margin: 0;
      padding: 0;
    }
    @media (max-width: 48rem) {
      .settings {
        grid-template-columns: minmax(0, 1fr);
        grid-template-areas:
          'head'
          'picker'
          'content';
        gap: 1rem;
        padding: 1.25rem 0.75rem 3rem;
      }
      .tabs {
        display: none;
      }
      .picker {
        grid-area: picker;
        display: block;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsLayout {
  private readonly router = inject(Router);
  protected readonly tabs = SETTINGS_TABS;

  /** The tab whose page is open, read from the URL. */
  protected readonly activeTab = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      startWith(null),
      map(() => tabFromUrl(this.router.url)),
    ),
    { initialValue: tabFromUrl(this.router.url) },
  );

  protected go(path: string): void {
    if (SETTINGS_TABS.some((tab) => tab.path === path)) {
      void this.router.navigate(['/settings', path]);
    }
  }
}

function tabFromUrl(url: string): string {
  const segment = url.split(/[?#]/)[0].split('/')[2] ?? '';
  return SETTINGS_TABS.some((tab) => tab.path === segment) ? segment : '';
}
