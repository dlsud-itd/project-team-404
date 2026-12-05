import {
  CdkConnectedOverlay,
  CdkOverlayOrigin,
  type ConnectedPosition,
} from '@angular/cdk/overlay';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { PrioritiesStore } from '../../../../../settings/state/priorities.store';
import { StatusesStore } from '../../../../../settings/state/statuses.store';
import { statusColor } from '../../../../../settings/types/settings.types';
import { TaskPressDirective } from '../../../../shared/directives/task-press.directive';
import { TaskActionsService } from '../../../../task-actions/task-actions.service';
import type {
  TaskActionHooks,
  TaskActionTarget,
  TaskMenuOrigin,
} from '../../../../task-actions/task-actions.types';
import type { ApiTimelineBar, TimelineWindow } from '../../types/task-timeline.types';
import { barGeometry, daysBetween, spanLabel } from '../../utils/timeline-scale.util';

/** How long the pointer rests on a bar before its details card shows, in ms. */
export const CARD_DELAY_MS = 350;

/** The details card sits above the bar, or below it when there is no room above. */
const CARD_POSITIONS: ConnectedPosition[] = [
  { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -8 },
  { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 8 },
];

/**
 * One task on the timeline, from the start of its first day to the end of its last.
 *
 * - Resting the pointer on the bar, or tabbing to it, shows a card with the task's details.
 * - The round checkbox marks the task done or not done.
 * - Clicking anywhere else on the bar opens the task.
 * - Right-click, a tap on a touch screen, the "..." button, or the Menu key / Shift+F10 opens
 *   the task actions menu. Holding the bar starts the task (default In progress status).
 */
@Component({
  selector: 'app-timeline-bar',
  imports: [TaskPressDirective, CdkOverlayOrigin, CdkConnectedOverlay],
  templateUrl: './timeline-bar.html',
  styleUrl: './timeline-bar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[style.left.%]': 'geometry()?.left',
    '[style.width.%]': 'geometry()?.width',
    '[style.display]': 'geometry() ? null : "none"',
  },
})
export class TimelineBar {
  readonly bar = input.required<ApiTimelineBar>();
  readonly window = input.required<TimelineWindow>();
  /** A change to the task is saving; the checkbox waits for it. */
  readonly busy = input(false);

  /** Open the task to edit it. */
  readonly open = output<void>();
  readonly toggleDone = output<void>();
  readonly archive = output<void>();
  /** A change made from the actions menu; the timeline reloads. */
  readonly changed = output<void>();

  private readonly priorities = inject(PrioritiesStore);
  private readonly statuses = inject(StatusesStore);
  private readonly actions = inject(TaskActionsService);

  protected readonly geometry = computed(() => barGeometry(this.bar(), this.window()));
  protected readonly dates = computed(() => spanLabel(this.bar().start, this.bar().end));
  private readonly priorityLevel = computed(() =>
    this.priorities
      .allLevels()
      .find((item) => item.name.toLowerCase() === this.bar().priority.toLowerCase()),
  );
  protected readonly priorityAccent = computed(() => {
    const level = this.priorityLevel();
    return level ? this.priorities.checkboxColorOf(level.id) : null;
  });

  /* ----- The details card ----- */

  protected readonly cardOpen = signal(false);
  protected readonly cardPositions = CARD_POSITIONS;
  /** "3 days" */
  protected readonly length = computed(() => {
    const days = daysBetween(this.bar().start, this.bar().end) + 1;
    return `${days} ${days === 1 ? 'day' : 'days'}`;
  });
  /** The priority as the user named it, e.g. "High". */
  protected readonly priorityName = computed(
    () => this.priorityLevel()?.name ?? this.bar().priority,
  );
  protected readonly status = computed(() => this.statuses.byId(this.bar().statusId));
  protected readonly statusColor = computed(() => statusColor(this.status()));
  /** "Repeats weekly", or null for a one-off task. */
  protected readonly repeats = computed(() => {
    const recurrence = this.bar().recurrence;
    return recurrence && recurrence !== 'none' ? `Repeats ${recurrence}` : null;
  });
  private cardTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.cardTimer));
  }

  /** Shows the card once the pointer has rested on the bar a moment, so passing over does not. */
  protected showCard(): void {
    clearTimeout(this.cardTimer);
    if (!this.statuses.loaded()) this.statuses.ensureLoaded().subscribe({ error: () => {} });
    this.cardTimer = setTimeout(() => this.cardOpen.set(true), CARD_DELAY_MS);
  }

  protected hideCard(): void {
    clearTimeout(this.cardTimer);
    this.cardOpen.set(false);
  }

  /** Keyboard focus shows the card too; a click's focus does not (the click opens the task). */
  protected focusCard(event: FocusEvent): void {
    const target = event.target as HTMLElement;
    let keyboard = false;
    try {
      keyboard = target.matches(':focus-visible');
    } catch {
      keyboard = false;
    }
    if (keyboard) this.showCard();
  }
  protected readonly state = computed(() => {
    const bar = this.bar();
    if (bar.isDone) return 'Completed';
    if (bar.isOverdue) return 'Overdue';
    return null;
  });
  /** "Draft recap, Nov 3 – Nov 7, 2026, Overdue" */
  protected readonly label = computed(() =>
    [this.bar().title, this.dates(), this.state()].filter(Boolean).join(', '),
  );
  protected readonly checkLabel = computed(
    () => `Mark ${this.bar().title} ${this.bar().isDone ? 'not done' : 'done'}`,
  );

  protected check(event: MouseEvent): void {
    // The checkbox sits on the bar; its click must not also open the task.
    event.stopPropagation();
    if (!this.busy()) this.toggleDone.emit();
  }

  protected openMenu(origin: TaskMenuOrigin): void {
    // The menu takes the card's place.
    this.hideCard();
    this.actions.openMenu(this.target(), origin, this.hooks());
  }

  protected openMenuFromKey(event: Event): void {
    event.preventDefault();
    this.openMenu(event.target as HTMLElement);
  }

  /** Holding the bar moves the task to the default In progress status. */
  protected start(): void {
    this.actions.setDefaultStatus(this.target(), 'in_progress', this.hooks());
  }

  private target(): TaskActionTarget {
    const bar = this.bar();
    return {
      taskId: bar.id,
      projectId: bar.projectId,
      title: bar.title,
      statusId: bar.statusId ?? null,
      isDone: bar.isDone,
      isRecurring: !!bar.recurrence && bar.recurrence !== 'none',
      recurrence: bar.recurrence ?? 'none',
      priorityId:
        this.priorities
          .allLevels()
          .find((level) => level.name.toLowerCase() === bar.priority.toLowerCase())?.id ?? null,
    };
  }

  private hooks(): TaskActionHooks {
    return { overrideArchive: () => this.archive.emit(), changed: () => this.changed.emit() };
  }
}
