import {
  Injectable,
  computed,
  effect,
  inject,
  untracked,
  type WritableSignal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, type Params } from '@angular/router';
import { filter, map, startWith } from 'rxjs';

export type ModalKind =
  | 'new-task'
  | 'edit-task'
  | 'new-project'
  | 'edit-project'
  | 'new-priority'
  | 'new-label'
  | 'new-status'
  | 'day'
  | 'filter'
  | 'sort'
  | 'view'
  | 'confirm';

export interface ModalRouteState {
  modal: ModalKind;
  id?: number | null;
  date?: string | null;
  startDate?: string | null;
}

const MODAL_KINDS = new Set<string>([
  'new-task',
  'edit-task',
  'new-project',
  'edit-project',
  'new-priority',
  'new-label',
  'new-status',
  'day',
  'filter',
  'sort',
  'view',
  'confirm',
]);

export const CLEAR_MODAL_PARAMS: Params = {
  modal: null,
  modalId: null,
  modalDate: null,
  modalStartDate: null,
};

function sameModalState(a: ModalRouteState | null, b: ModalRouteState | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.modal === b.modal &&
    (a.id ?? null) === (b.id ?? null) &&
    (a.date ?? null) === (b.date ?? null) &&
    (a.startDate ?? null) === (b.startDate ?? null)
  );
}

/**
 * Syncs open modals with URL query parameters (`modal`, `modalId`, `modalDate`, `modalStartDate`).
 *
 * - Opening a modal pushes a history entry with its query params, so pressing the browser's Back
 *   button closes the modal and keeps the user on the same page.
 * - Refreshing the page preserves the query params, so the modal reopens automatically.
 * - Closing the modal via Cancel/Escape/X strips the modal params in place (`replaceUrl: true`)
 *   without cancelling any other navigation triggered by Save.
 */
@Injectable({ providedIn: 'root' })
export class ModalUrlService {
  private readonly router = inject(Router);
  private pendingModal: ModalKind | null = null;

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(() => {
        this.pendingModal = null;
        return this.router.url;
      }),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  /** The modal currently encoded in the URL, or null when none is open. */
  readonly state = computed<ModalRouteState | null>(() => this.parseUrl(this.url()));

  parseCurrent(): ModalRouteState | null {
    return this.parseUrl(this.router.url);
  }

  /** Pushes the modal's query params into browser history unless the URL already matches. */
  open(next: ModalRouteState): void {
    const current = this.parseCurrent();
    if (sameModalState(current, next)) return;

    const queryParams: Params = {
      modal: next.modal,
      modalId: next.id ?? null,
      modalDate: next.date ?? null,
      modalStartDate: next.startDate ?? null,
    };
    this.pendingModal = next.modal;
    void this.router.navigate([], {
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: current !== null,
    });
  }

  /**
   * Clears the modal from the URL. If another navigation without a modal is already in flight
   * (e.g. saving filters/sort/view or navigating after creating an item), leaves that navigation
   * intact so it isn't cancelled.
   */
  close(expectedKind?: ModalKind): void {
    const current = this.parseCurrent();
    const activeKind = current?.modal ?? this.pendingModal;
    if (!activeKind) return;
    if (expectedKind && activeKind !== expectedKind) return;

    this.pendingModal = null;
    const nav = this.router.currentNavigation();
    if (nav && !this.parseUrl(this.router.serializeUrl(nav.extractedUrl))) {
      return;
    }

    void this.router.navigate([], {
      queryParams: CLEAR_MODAL_PARAMS,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /**
   * Two-way binds a simple boolean open signal (e.g. `createOpen`) to `?modal=<kind>`.
   * Must be called inside an injection context (e.g. a component constructor).
   */
  bindBoolean(kind: ModalKind, isOpen: WritableSignal<boolean>): void {
    let urlWasOpen = false;
    let signalWasOpen = false;
    effect(() => {
      const urlOpen = this.state()?.modal === kind;
      untracked(() => {
        if (urlOpen && !isOpen()) isOpen.set(true);
        else if (!urlOpen && urlWasOpen && isOpen()) isOpen.set(false);
        urlWasOpen = urlOpen;
      });
    });
    effect(() => {
      const open = isOpen();
      untracked(() => {
        if (open) {
          signalWasOpen = true;
          this.open({ modal: kind });
        } else if (signalWasOpen) {
          signalWasOpen = false;
          this.close(kind);
        }
      });
    });
  }

  private parseUrl(url: string): ModalRouteState | null {
    const params = this.router.parseUrl(url).queryParams;
    const rawModal: unknown = params['modal'];
    if (typeof rawModal !== 'string' || !MODAL_KINDS.has(rawModal)) return null;

    const rawId = Number(params['modalId']);
    const id = Number.isInteger(rawId) && rawId > 0 ? rawId : null;
    const date =
      typeof params['modalDate'] === 'string' && params['modalDate'] ? params['modalDate'] : null;
    const startDate =
      typeof params['modalStartDate'] === 'string' && params['modalStartDate']
        ? params['modalStartDate']
        : null;

    return { modal: rawModal as ModalKind, id, date, startDate };
  }
}
