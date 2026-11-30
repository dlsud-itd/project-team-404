export type TaskRecurrence = 'none' | 'daily' | 'weekly' | 'monthly';

export function getNextOccurrence(
  currentDate: Date | string,
  recurrence: TaskRecurrence,
  _timeZone = 'UTC',
  /** Weekdays for weekly repeats, or month-days 1, 15, and 32 (last day) for monthly repeats. */
  recurrenceDays: readonly number[] = [],
  recurrenceInterval = 1,
  recurrenceAnchorDate?: Date | string | null
): Date {
  // Keep the legacy parameter position; task dates are normalized as UTC calendar dates.
  void _timeZone;
  const date = new Date(currentDate);
  if (Number.isNaN(date.getTime())) {
    throw new Error('Invalid task date');
  }

  if (recurrence === 'none') {
    return new Date(date);
  }
  if (!Number.isInteger(recurrenceInterval) || recurrenceInterval < 1) {
    throw new Error('Invalid recurrence interval');
  }

  // Task dates are calendar dates stored at UTC midnight, not instants in the user's time zone.
  const normalized = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );

  if (recurrence === 'daily') {
    normalized.setUTCDate(normalized.getUTCDate() + 1);
    return normalized;
  }

  if (recurrence === 'weekly') {
    // The first chosen weekday after this one; with one day chosen, that is a week later.
    for (let step = 1; step < 7; step++) {
      normalized.setUTCDate(normalized.getUTCDate() + 1);
      if (recurrenceDays.includes(normalized.getUTCDay())) return normalized;
    }
    normalized.setUTCDate(normalized.getUTCDate() + 1);
    return normalized;
  }

  const anchor = recurrenceAnchorDate
    ? new Date(recurrenceAnchorDate)
    : normalized;
  const anchorMonth = anchor.getUTCFullYear() * 12 + anchor.getUTCMonth();
  const days = recurrenceDays.length
    ? recurrenceDays
    : [normalized.getUTCDate()];
  for (let monthOffset = 0; monthOffset <= recurrenceInterval; monthOffset++) {
    const year = normalized.getUTCFullYear();
    const month = normalized.getUTCMonth() + monthOffset;
    const monthIndex = year * 12 + month;
    const monthDistance = monthIndex - anchorMonth;
    if (monthDistance < 0 || monthDistance % recurrenceInterval !== 0) continue;
    const monthEnd = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    for (const day of [...days].sort((a, b) => a - b)) {
      const candidateDay = day === 32 ? monthEnd : Math.min(day, monthEnd);
      const candidate = new Date(Date.UTC(year, month, candidateDay));
      if (candidate > normalized) return candidate;
    }
  }
  throw new Error('Could not find a monthly recurrence date');
}
