import { addDays, rescheduleTarget, shortDayLabel } from './reschedule-date.util';

describe('reschedule dates', () => {
  it('adds days across month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
  });

  it('picks today, tomorrow, and the same weekday next week', () => {
    expect(rescheduleTarget('today', '2026-12-03')).toBe('2026-12-03');
    expect(rescheduleTarget('tomorrow', '2026-12-03')).toBe('2026-12-04');
    // 2026-12-03 is a Thursday; next week's Thursday is the 10th.
    expect(rescheduleTarget('next-week', '2026-12-03')).toBe('2026-12-10');
  });

  it('labels a day with its weekday', () => {
    expect(shortDayLabel('2026-12-10')).toMatch(/Thu/);
  });
});
