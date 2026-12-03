import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { SessionService } from '../../../../auth/session/session.service';
import { instantToDate, userTimeZone } from '../../../task-scheduling/utils/date-format.util';
import { taskDateLabel } from '../../../task-scheduling/utils/task-date-label.util';

@Component({
  selector: 'app-task-date-label',
  template: `
    @if (icon()) {
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <rect x="2.5" y="3" width="11" height="10.5" rx="2" />
        <path d="M2.5 6.5h11M5.5 9.5h1" />
      </svg>
    }
    <span class="date" [attr.data-tone]="presentation().tone">{{ presentation().label }}</span>
  `,
  styles: `
    :host {
      display: inline;
    }

    /* With its icon: a small date line, as under a task's title, icon and date in one color. */
    :host(.with-icon) {
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
      color: var(--ink-muted);
      font-size: var(--text-xs);
    }

    svg {
      flex: none;
      width: 0.8rem;
      height: 0.8rem;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.4;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    /* The tone colors the whole label, so the icon takes the date's color. */
    :host([data-tone='today']) {
      color: var(--theme-success);
      font-weight: 600;
    }

    :host([data-tone='tomorrow']) {
      color: var(--theme-warning);
    }

    :host([data-tone='weekday']) {
      color: var(--task-date-weekday);
    }

    :host([data-tone='secondary']) {
      color: var(--theme-secondary);
    }

    :host(.overdue) {
      color: var(--theme-error);
      font-weight: 600;
    }
  `,
  host: { '[class.with-icon]': 'icon()', '[attr.data-tone]': 'presentation().tone' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaskDateLabel {
  readonly date = input.required<string>();
  readonly today = input<string | null>(null);
  /** Shows a calendar icon before the date, on a line of its own. */
  readonly icon = input(false);

  private readonly session = inject(SessionService);

  protected readonly presentation = computed(() => {
    const today =
      this.today() ??
      instantToDate(new Date().toISOString(), userTimeZone(this.session.currentUser()?.timezone));
    return taskDateLabel(this.date(), today);
  });
}
