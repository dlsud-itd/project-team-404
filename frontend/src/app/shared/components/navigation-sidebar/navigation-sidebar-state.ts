import { Injectable, signal } from '@angular/core';

export type SidebarSection = 'main' | 'filters' | 'favorites';
export type SidebarSort = 'custom' | 'alphabetical' | 'recently-accessed';

/** Below this width the open sidebar covers the page, so it starts closed as a rail. */
export const NARROW_SIDEBAR_QUERY = '(max-width: 760px)';

export function isNarrowScreen(): boolean {
  return typeof matchMedia === 'function' && matchMedia(NARROW_SIDEBAR_QUERY).matches;
}

@Injectable({ providedIn: 'root' })
export class NavigationSidebarState {
  readonly collapsed = signal(isNarrowScreen());
  readonly peeking = signal(false);
  /**
   * Set once the pointer goes over the favorites list: the user has found it, so the "more below"
   * arrows stop showing. Kept in memory only, so a reload brings them back.
   */
  readonly favoritesHintSeen = signal(false);
  readonly expandedSections = signal<Record<SidebarSection, boolean>>({
    main: true,
    filters: false,
    favorites: true,
  });
  readonly sortModes = signal<Record<SidebarSection, SidebarSort>>({
    main: 'custom',
    filters: 'custom',
    favorites: 'custom',
  });
  readonly customOrders = signal<Record<SidebarSection, readonly string[]>>({
    main: [],
    filters: [],
    favorites: [],
  });
  readonly recentNavigation = signal<ReadonlyMap<string, number>>(new Map());

  toggle(): void {
    this.collapsed.update((collapsed) => !collapsed);
  }

  toggleSection(section: SidebarSection): void {
    this.expandedSections.update((sections) => ({
      ...sections,
      [section]: !sections[section],
    }));
  }

  setSortMode(section: SidebarSection, mode: SidebarSort): void {
    this.sortModes.update((modes) => ({ ...modes, [section]: mode }));
  }

  setCustomOrder(section: SidebarSection, itemIds: readonly string[]): void {
    this.customOrders.update((orders) => ({ ...orders, [section]: [...itemIds] }));
  }

  markAccessed(id: string): void {
    this.recentNavigation.update((recent) => {
      const next = new Map(recent);
      const lastAccess = Math.max(0, ...recent.values());
      next.set(id, Math.max(Date.now(), lastAccess + 1));
      return next;
    });
  }
}
