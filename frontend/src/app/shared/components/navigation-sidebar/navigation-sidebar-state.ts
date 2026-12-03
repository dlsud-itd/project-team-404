import { Injectable, signal } from '@angular/core';

export type SidebarSection = 'main' | 'filters' | 'favorites';
export type SidebarSort = 'custom' | 'alphabetical' | 'recently-accessed';

@Injectable({ providedIn: 'root' })
export class NavigationSidebarState {
  readonly collapsed = signal(false);
  readonly expandedSections = signal<Record<SidebarSection, boolean>>({
    main: true,
    // "More" (Priorities, Labels, Statuses) starts closed.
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
