import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { PrioritiesStore } from '../../../../../settings/state/priorities.store';
import { TaskPressDirective } from '../../../../shared/directives/task-press.directive';
import { TaskActionsService } from '../../../../task-actions/task-actions.service';
import type {
  TaskActionHooks,
  TaskActionTarget,
  TaskMenuOrigin,
} from '../../../../task-actions/task-actions.types';
import type { ApiTimelineBar, TimelineWindow } from '../../types/task-timeline.types';
import { barGeometry, spanLabel } from '../../utils/timeline-scale.util';

/**
 * One task on the timeline, from the start of its first day to the end of its last.
 *
 * - The round checkbox marks the task done or not done.
 * - Clicking anywhere else on the bar opens the task.
 * - Right-click, a tap on a touch screen, the "..." button, or the Menu key / Shift+F10 opens
 *   the task actions menu. Holding the bar starts the task (default In progress status).
 */
@Component({
  selector: 'app-timeline-bar',
  imports: [TaskPressDirective],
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
  private readonly actions = inject(TaskActionsService);

  protected readonly geometry = computed(() => barGeometry(this.bar(), this.window()));
  protected readonly dates = computed(() => spanLabel(this.bar().start, this.bar().end));
  protected readonly priorityAccent = computed(() => {
    const level = this.priorities
      .allLevels()
      .find((item) => item.name.toLowerCase() === this.bar().priority.toLowerCase());
    return level ? this.priorities.checkboxColorOf(level.id) : null;
  });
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
  /** The hover tooltip: the same facts, one per line. */
  protected readonly tooltip = computed(() =>
    [this.bar().title, this.dates(), this.state()].filter(Boolean).join('\n'),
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
