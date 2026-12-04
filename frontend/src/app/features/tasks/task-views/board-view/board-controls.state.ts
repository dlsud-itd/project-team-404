import { Injectable, signal } from '@angular/core';

export type BoardGroupBy = 'status' | 'priority' | 'project' | 'label';

export const BOARD_GROUP_BY_OPTIONS: readonly { value: BoardGroupBy; label: string }[] = [
  { value: 'status', label: 'Status' },
  { value: 'priority', label: 'Priority' },
  { value: 'project', label: 'Project' },
  { value: 'label', label: 'Labels' },
];

export function isBoardGroupBy(value: string): value is BoardGroupBy {
  return value === 'status' || value === 'priority' || value === 'project' || value === 'label';
}

/**
 * How the board groups its cards, shared by the board and its Group by menu, which sits in the
 * page's toolbar. Provided by the page, so each page starts grouped by status.
 */
@Injectable()
export class BoardControlsState {
  readonly groupBy = signal<BoardGroupBy>('status');
}
