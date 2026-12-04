import { CdkMenu, CdkMenuItemCheckbox, CdkMenuTrigger } from '@angular/cdk/menu';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { TABLE_COLUMNS } from '../../../utils/table-columns.util';
import { TableColumnsState } from '../../table-columns.state';

/** The table's Columns menu, at the right end of the page's toolbar, in line with view and filter. */
@Component({
  selector: 'app-table-columns-menu',
  imports: [CdkMenu, CdkMenuTrigger, CdkMenuItemCheckbox],
  template: `
    <button
      type="button"
      class="columns-trigger"
      aria-haspopup="menu"
      [cdkMenuTriggerFor]="columnsMenu"
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <rect x="2" y="2.5" width="12" height="11" rx="1.5" />
        <path d="M6.5 2.5v11M10 2.5v11" />
      </svg>
      Columns
    </button>

    <ng-template #columnsMenu>
      <div class="menu" cdkMenu aria-label="Columns to show">
        @for (column of columns; track column.key) {
          <button
            type="button"
            class="item"
            cdkMenuItemCheckbox
            [cdkMenuItemChecked]="state.shows(column.key)"
            [cdkMenuItemDisabled]="state.isFixed(column.key)"
            (cdkMenuItemTriggered)="state.toggle(column.key)"
          >
            <span class="tick" aria-hidden="true">{{ state.shows(column.key) ? '✓' : '' }}</span>
            {{ column.label }}
          </button>
        }
      </div>
    </ng-template>
  `,
  styleUrl: './table-columns-menu.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TableColumnsMenu {
  protected readonly state = inject(TableColumnsState);
  protected readonly columns = TABLE_COLUMNS;
}
