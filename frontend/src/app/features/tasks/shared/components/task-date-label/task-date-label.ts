import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { SessionService } from '../../../../auth/session/session.service';
import { instantToDate, userTimeZone } from '../../../task-scheduling/utils/date-format.util';
import { taskDateLabel } from '../../../task-scheduling/utils/task-date-label.util';

@Component({
  selector: 'app-task-date-label',
  template: `
    <span class="date" [attr.data-tone]="presentation().tone">{{ presentation().label }}</span>
  `,
  styles: `
    :host {
      display: inline;
    }

    .date[data-tone='today'] {
      color: var(--theme-success);
      font-weight: 600;
    }

    .date[data-tone='tomorrow'] {
      color: var(--theme-warning);
    }

    .date[data-tone='weekday'] {
      color: var(--task-date-weekday);
    }

    .date[data-tone='secondary'] {
      color: var(--theme-secondary);
    }

    :host(.overdue) .date {
      color: var(--theme-error);
      font-weight: 600;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaskDateLabel {
  readonly date = input.required<string>();
  readonly today = input<string | null>(null);

  private readonly session = inject(SessionService);

  protected readonly presentation = computed(() => {
    const today =
      this.today() ??
      instantToDate(new Date().toISOString(), userTimeZone(this.session.currentUser()?.timezone));
    return taskDateLabel(this.date(), today);
  });
}
