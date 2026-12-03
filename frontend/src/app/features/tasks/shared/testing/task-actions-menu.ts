/** The items of the open task actions menu (it renders in the CDK overlay, outside the view). */
export function taskMenuItems(): HTMLButtonElement[] {
  return [
    ...document.querySelectorAll<HTMLButtonElement>('app-task-actions-menu [role^="menuitem"]'),
  ];
}

/** The labels of the open task actions menu's items, e.g. ['Edit', 'Change status', …]. */
export function taskMenuLabels(): string[] {
  return taskMenuItems().map((item) => item.querySelector('.label')?.textContent?.trim() ?? '');
}

/** One item of the open task actions menu, by its label. */
export function taskMenuItem(label: string): HTMLButtonElement | undefined {
  return taskMenuItems().find(
    (item) => item.querySelector('.label')?.textContent?.trim() === label,
  );
}

export const TASK_MENU_LABELS = [
  'Edit',
  'Change status',
  'Priority',
  'Labels',
  'Move to',
  'Reschedule',
  'Archive',
];
