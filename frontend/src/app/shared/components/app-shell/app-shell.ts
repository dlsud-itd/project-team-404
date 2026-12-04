import { ChangeDetectionStrategy, Component, ElementRef, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map, pairwise, startWith } from 'rxjs';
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
        <!-- Only the page scrolls; the sidebar and the top bar stay where they are. -->
        <div class="page-scroll" #pageScroll>
          <router-outlet />
        </div>
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      height: 100dvh;
      background: var(--theme-background);
    }
    .layout {
      display: grid;
      grid-template-columns: var(--sidebar-width) minmax(0, 1fr);
      height: 100%;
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
      display: flex;
      flex-direction: column;
      min-width: 0;
      min-height: 0;
    }
    .page-scroll {
      flex: 1;
      min-height: 0;
      /* Up and down only: wide content scrolls sideways in its own box. */
      overflow-x: hidden;
      overflow-y: auto;
    }
    /* Narrow screens keep the rail; the open sidebar slides over the page instead of squeezing it. */
    @media (max-width: 760px) {
      .layout,
      .layout.collapsed,
      .layout.collapsed.peek {
        grid-template-columns: var(--sidebar-collapsed-width) minmax(0, 1fr);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppShell {
  protected readonly sidebarState = inject(NavigationSidebarState);
  private readonly pageScroll = viewChild.required<ElementRef<HTMLElement>>('pageScroll');

  constructor() {
    // A new page opens at its top, as when the window scrolled; a change of only query or
    // fragment (a filter, a dialog) keeps the place.
    const router = inject(Router);
    router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        map(() => router.url.split(/[?#]/)[0]),
        startWith(router.url.split(/[?#]/)[0]),
        pairwise(),
        filter(([before, after]) => before !== after),
        takeUntilDestroyed(),
      )
      .subscribe(() => (this.pageScroll().nativeElement.scrollTop = 0));
  }
}
