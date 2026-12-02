import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { SessionService } from '../../../features/auth/session/session.service';
import {
  formatTimestamp,
  userTimeZone,
} from '../../../features/tasks/task-scheduling/utils/date-format.util';

@Component({
  selector: 'app-created-updated-timestamps',
  templateUrl: './created-updated-timestamps.html',
  styleUrl: './created-updated-timestamps.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CreatedUpdatedTimestamps {
  readonly createdAt = input<string | null>();
  readonly updatedAt = input<string | null>();

  private readonly session = inject(SessionService);
  private readonly timeZone = computed(() => userTimeZone(this.session.currentUser()?.timezone));

  protected format(instant: string): string {
    return formatTimestamp(instant, this.timeZone());
  }
}
