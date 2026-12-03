import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { NavigationSidebar } from '../navigation-sidebar/navigation-sidebar';
import { NavigationSidebarState } from '../navigation-sidebar/navigation-sidebar-state';
import { TopBar } from '../top-bar/top-bar';

/** Keeps navigation and the top bar around signed-in pages outside the home page. */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, TopBar, NavigationSidebar],
  template: `
    <div
      class="layout"
      [class.collapsed]="sidebarState.collapsed()"
      [class.no-sidebar]="settingsPage()"
    >
      @if (!settingsPage()) {
        <app-navigation-sidebar />
      }
      <div class="content">
        <app-top-bar />
        <router-outlet />
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-height: 100dvh;
      background: var(--theme-background);
    }
    .layout {
      display: grid;
      grid-template-columns: var(--sidebar-width) minmax(0, 1fr);
      min-height: 100dvh;
      transition: grid-template-columns var(--duration-slow) var(--ease-out);
    }
    @media (prefers-reduced-motion: reduce) {
      .layout {
        transition: none;
      }
    }
    .layout.collapsed {
      grid-template-columns: var(--sidebar-collapsed-width) minmax(0, 1fr);
    }
    .layout.no-sidebar {
      grid-template-columns: minmax(0, 1fr);
    }
    .content {
      min-width: 0;
    }
    @media (max-width: 760px) {
      .layout {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppShell {
  private readonly router = inject(Router);
  protected readonly sidebarState = inject(NavigationSidebarState);
  protected readonly settingsPage = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects.split(/[?#]/)[0].startsWith('/settings')),
      startWith(this.router.url.split(/[?#]/)[0].startsWith('/settings')),
    ),
    { initialValue: this.router.url.split(/[?#]/)[0].startsWith('/settings') },
  );
}
