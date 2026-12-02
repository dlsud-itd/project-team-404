import { taskDateLabel } from './task-date-label.util';

describe('taskDateLabel', () => {
  const today = '2026-11-18';

  it('uses Today and Tomorrow labels before applying the week rule', () => {
    expect(taskDateLabel(today, today)).toEqual({ label: 'Today', tone: 'today' });
    expect(taskDateLabel('2026-11-19', today)).toEqual({
      label: 'Tomorrow',
      tone: 'tomorrow',
    });
    expect(taskDateLabel('2026-11-19', '2026-11-18')).toEqual({
      label: 'Tomorrow',
      tone: 'tomorrow',
    });
  });

  it('names other dates in the current Monday-to-Sunday week', () => {
    expect(taskDateLabel('2026-11-22', today)).toEqual({
      label: 'Sunday',
      tone: 'weekday',
    });
    expect(taskDateLabel('2026-11-16', today)).toEqual({
      label: 'Monday',
      tone: 'weekday',
    });
  });

  it('uses a theme-secondary date outside the current week', () => {
    expect(taskDateLabel('2026-11-23', today)).toEqual({
      label: 'Nov 23',
      tone: 'secondary',
    });
    expect(taskDateLabel('2026-11-09', today)).toEqual({
      label: 'Nov 9',
      tone: 'secondary',
    });
  });
});
