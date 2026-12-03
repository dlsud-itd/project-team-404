import { Dialog, type DialogRef } from '@angular/cdk/dialog';
import { Injectable, type TemplateRef, inject } from '@angular/core';

/**
 * Opens a filter, sort or view dialog (a template holding an <app-options-dialog>). The CDK dialog
 * traps focus, closes on Escape or a click outside (both count as Cancel, so nothing is applied)
 * and gives focus back to the button that opened it.
 */
@Injectable({ providedIn: 'root' })
export class OptionsDialogService {
  private readonly dialog = inject(Dialog);

  open(template: TemplateRef<unknown>, label: string): DialogRef<unknown> {
    return this.dialog.open(template, {
      ariaLabel: label,
      backdropClass: 'options-dialog-backdrop',
      panelClass: 'options-dialog-panel',
      // The first control, not the Close button.
      autoFocus: '.body input, .body button',
      restoreFocus: true,
    });
  }
}
