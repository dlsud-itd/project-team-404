/**
 * Opens a task's edit popup the way a user does: its "..." button, then Edit in the task
 * actions menu. The caller answers the popup's GET /api/tasks/:id.
 */
export async function clickTaskEdit(title: string, settle: () => Promise<void>): Promise<void> {
  const more = document.querySelector<HTMLButtonElement>(
    `button[aria-label="Actions for ${title}"]`,
  );
  if (!more) throw new Error(`No actions button for "${title}"`);
  more.click();
  await settle();
  const edit = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
    (item) => item.textContent?.trim() === 'Edit',
  );
  if (!edit) throw new Error(`No Edit item in the actions menu for "${title}"`);
  edit.click();
  await settle();
}

/** Closes an open task or project popup with its Cancel button. */
export function cancelDialog(): void {
  const cancel = [
    ...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button[type="button"]'),
  ].find((button) => ['Cancel', 'Close'].includes(button.textContent?.trim() ?? ''));
  if (!cancel) throw new Error('No open popup with a Cancel button');
  cancel.click();
}
