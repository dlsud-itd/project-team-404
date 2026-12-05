import { Injectable, signal } from '@angular/core';
import { Subject } from 'rxjs';

import type { TimelineStep } from './components/timeline-header/timeline-header';
import type { TimelineWindow, TimelineZoom } from './types/task-timeline.types';

/** What the timeline has on screen, for its controls in the page's toolbar. */
export interface TimelineShown {
  zoom: TimelineZoom;
  window: TimelineWindow;
  includeCompleted: boolean;
  showsToday: boolean;
}

export type TimelineRequest =
  | { kind: 'step'; step: TimelineStep }
  | { kind: 'zoom'; zoom: TimelineZoom }
  | { kind: 'completed'; on: boolean };

/**
 * Links the timeline to its controls (‹ Today ›, the dates, Show completed, Week | Month), which
 * sit in the page's toolbar beside filter. Provided by the page; without it the timeline shows
 * its controls above the chart.
 */
@Injectable()
export class TimelineControlsState {
  /** Set by the timeline while it is on screen; null hides the controls. */
  readonly shown = signal<TimelineShown | null>(null);
  /** The controls' clicks, for the timeline. */
  readonly requests = new Subject<TimelineRequest>();
}
