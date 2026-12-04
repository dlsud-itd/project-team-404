import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NavigationSidebar } from '../navigation-sidebar/navigation-sidebar';
import { NavigationSidebarState } from '../navigation-sidebar/navigation-sidebar-state';
import { TopBar } from '../top-bar/top-bar';

/**
 * Keeps navigation and the top bar around signed-in pages outside the home page, settings
 * included: the settings pages' own section tabs sit inside the page, beside the sidebar.
 */
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, TopBar, NavigationSidebar],
  template: `
    <div
      class="layout"
      [class.collapsed]="sidebarState.collapsed()"
      [class.peek]="sidebarState.peeking()"
    >
      <app-navigation-sidebar />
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
    .layout.collapsed.peek {
      grid-template-columns: var(--sidebar-width) minmax(0, 1fr);
    }
    .content {
      min-width: 0;
    }
    @media (max-width: 760px) {
      .layout,
      .layout.collapsed,
      .layout.collapsed.peek {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppShell {
  protected readonly sidebarState = inject(NavigationSidebarState);
}
