/**
 * Test helpers for filter, sort and view dialogs (OptionsDialog). The dialog renders in the CDK
 * overlay, outside the component under test, so these look in the whole document.
 */

const clean = (value: string | null | undefined) => value?.trim().replace(/\s+/g, ' ') ?? '';

/** The open dialog (the most recently opened one), or null. */
export function optionsDialog(): HTMLElement | null {
  return [...document.querySelectorAll<HTMLElement>('app-options-dialog')].at(-1) ?? null;
}

/** The dialog's title, e.g. "Filter tasks". */
export function optionsDialogTitle(): string {
  return clean(optionsDialog()?.querySelector('.title')?.textContent);
}

/** The choices (radio or checkbox labels) in the dialog, optionally inside one section. */
export function optionsChoices(within = ''): HTMLLabelElement[] {
  const root = optionsDialog();
  if (!root) return [];
  return [
    ...root.querySelectorAll<HTMLLabelElement>(
      `${within} .options-choice, ${within} label.view`.trim(),
    ),
  ].filter((choice) => !within || choice.closest(within));
}

/** The input of the choice labelled `text`. */
export function optionsInput(text: string, within = ''): HTMLInputElement | undefined {
  return (
    optionsChoices(within)
      .find((choice) => clean(choice.textContent) === text)
      ?.querySelector('input') ?? undefined
  );
}

/** The labels of the ticked choices, optionally inside one section. */
export function checkedChoices(within = ''): string[] {
  return optionsChoices(within)
    .filter((choice) => choice.querySelector('input')?.checked)
    .map((choice) => clean(choice.textContent));
}

/** Ticks or picks the choice labelled `text`. */
export function chooseOption(text: string, within = ''): void {
  const input = optionsInput(text, within);
  if (!input) throw new Error(`No choice "${text}" in the dialog${within ? ` (${within})` : ''}`);
  input.click();
}

function footerButton(label: string): HTMLButtonElement | undefined {
  return [...(optionsDialog()?.querySelectorAll<HTMLButtonElement>('.foot button') ?? [])].find(
    (button) => clean(button.textContent) === label,
  );
}

export function saveButton(): HTMLButtonElement | undefined {
  return footerButton('Save');
}

export function saveOptionsDialog(): void {
  saveButton()!.click();
}

export function cancelOptionsDialog(): void {
  footerButton('Cancel')!.click();
}

/** The view the page's view switcher shows, e.g. "Table". */
export function currentView(root: ParentNode = document): string {
  const label = root.querySelector('app-view-switcher .icon-trigger')?.getAttribute('aria-label');
  return label?.replace(/^View: /, '') ?? '';
}

/** The views the page offers, read from the view dialog, which is then cancelled. */
export function offeredViews(root: ParentNode, detectChanges: () => void): string[] {
  root.querySelector<HTMLButtonElement>('app-view-switcher .icon-trigger')!.click();
  detectChanges();
  const views = optionsChoices().map((choice) => clean(choice.textContent));
  cancelOptionsDialog();
  detectChanges();
  return views;
}

/** Picks a view in the view dialog and saves; the caller waits for the navigation. */
export function switchView(label: string, root: ParentNode, detectChanges: () => void): void {
  root.querySelector<HTMLButtonElement>('app-view-switcher .icon-trigger')!.click();
  detectChanges();
  chooseOption(label);
  detectChanges();
  saveOptionsDialog();
}
