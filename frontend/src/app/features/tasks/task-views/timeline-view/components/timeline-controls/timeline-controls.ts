import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { TimelineControlsState } from '../../timeline-controls.state';
import { TimelineHeader } from '../timeline-header/timeline-header';

/** The timeline's controls in the page's toolbar, in line with view and filter. */
@Component({
  selector: 'app-timeline-controls',
  imports: [TimelineHeader],
  template: `
    @if (state.shown(); as shown) {
      <app-timeline-header
        [zoom]="shown.zoom"
        [window]="shown.window"
        [includeCompleted]="shown.includeCompleted"
        [showsToday]="shown.showsToday"
        (navigate)="state.requests.next({ kind: 'step', step: $event })"
        (zoomChange)="state.requests.next({ kind: 'zoom', zoom: $event })"
        (includeCompletedChange)="state.requests.next({ kind: 'completed', on: $event })"
      />
    }
  `,
  styles: `
    /* Takes the rest of the toolbar row: dates after filter, Week | Month at the right end. */
    :host {
      display: flex;
      flex: 1 1 auto;
      min-width: 0;
    }
    app-timeline-header {
      flex: 1;
      margin: 0;
    }
    /* On a phone the timeline controls take a full row of their own under view and filter. */
    @media (max-width: 640px) {
      :host {
        flex-basis: 100%;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TimelineControls {
  protected readonly state = inject(TimelineControlsState);
}
