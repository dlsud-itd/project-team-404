import { Injectable, signal } from '@angular/core';

import type { TableColumnKey } from '../types/task-view.types';
import {
  FIXED_TABLE_COLUMNS,
  loadTableColumns,
  saveTableColumns,
} from '../utils/table-columns.util';

/**
 * The table's shown columns, shared by the table and the Columns menu in the page's toolbar, and
 * kept between visits.
 */
@Injectable({ providedIn: 'root' })
export class TableColumnsState {
  readonly visible = signal(loadTableColumns());

  shows(key: TableColumnKey): boolean {
    return this.visible().has(key);
  }

  isFixed(key: TableColumnKey): boolean {
    return FIXED_TABLE_COLUMNS.includes(key);
  }

  toggle(key: TableColumnKey): void {
    if (this.isFixed(key)) return;
    const next = new Set(this.visible());
    if (next.has(key)) next.delete(key);
    else next.add(key);
    this.visible.set(next);
    saveTableColumns(next);
  }
}
