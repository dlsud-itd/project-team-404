import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, map, of, shareReplay, tap, finalize } from 'rxjs';
import { StatusesService } from '../services/statuses.service';
import type { StatusCategory, StatusSetting } from '../types/settings.types';

/**
 * The user's active task statuses, cached for quick task actions (the checkbox, hold-to-start and
 * the task actions menu). Settings calls `invalidate()` after editing statuses, so the next use
 * fetches them again.
 */
@Injectable({ providedIn: 'root' })
export class StatusesStore {
  private readonly api = inject(StatusesService);
  private readonly list = signal<readonly StatusSetting[] | null>(null);
  private pending: Observable<readonly StatusSetting[]> | null = null;

  /** Active statuses in the user's order; empty until loaded. */
  readonly statuses = computed(() => this.list() ?? []);
  readonly loaded = computed(() => this.list() !== null);

  byCategory(category: StatusCategory): StatusSetting[] {
    return this.statuses().filter((status) => status.category === category);
  }

  /** The status a task gets when it moves into this category without a status being chosen. */
  defaultFor(category: StatusCategory): StatusSetting | undefined {
    const statuses = this.byCategory(category);
    return statuses.find((status) => status.isDefault) ?? statuses[0];
  }

  byId(statusId: number | null | undefined): StatusSetting | undefined {
    return statusId == null ? undefined : this.statuses().find((s) => s.id === statusId);
  }

  /** The statuses, fetched once and then served from the cache. */
  ensureLoaded(): Observable<readonly StatusSetting[]> {
    const current = this.list();
    if (current) return of(current);
    if (!this.pending) {
      this.pending = this.api.list(false).pipe(
        tap((statuses) => this.list.set(statuses)),
        finalize(() => (this.pending = null)),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    }
    return this.pending;
  }

  /** The default status of a category, loading the statuses first when needed. */
  loadDefault(category: StatusCategory): Observable<StatusSetting | undefined> {
    return this.ensureLoaded().pipe(map(() => this.defaultFor(category)));
  }

  /** Forgets the cache, e.g. after statuses were edited in Settings. */
  invalidate(): void {
    this.list.set(null);
  }
}
