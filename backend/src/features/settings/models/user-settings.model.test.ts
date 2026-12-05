import { describe, expect, it } from 'vitest';
import type { UserSettingsRecord } from './user-settings.model';
import { toUserSettingsModel } from './user-settings.model';
import { DEFAULT_THEME_SETTINGS } from '../types';

const record: UserSettingsRecord = {
  userId: 'user-1',
  dashboardTaskLimit: 5,
  dashboardProjectLimit: 5,
  todayTaskLimit: 20,
  upcomingTaskLimit: 20,
  overdueTaskLimit: 20,
  tableTaskLimit: 50,
  fontSize: 'medium',
  fontFamily: 'system',
  theme: DEFAULT_THEME_SETTINGS,
  themeSaved: false,
  defaultProjectId: null,
  dashboardProjectSort: 'custom',
  listTaskLimit: 50,
  boardTaskLimit: 20,
  timelineTaskLimit: 10,
  vacationMode: false,
  daysOff: [],
  createdAt: new Date('2026-11-29T00:00:00.000Z'),
  updatedAt: new Date('2026-11-29T00:00:00.000Z'),
};

describe('toUserSettingsModel', () => {
  it('exposes whether the user explicitly saved a theme', () => {
    expect(toUserSettingsModel(record).hasSavedTheme).toBe(false);
    expect(
      toUserSettingsModel({ ...record, themeSaved: true }).hasSavedTheme
    ).toBe(true);
  });

  it('passes the dashboard and task view limits through', () => {
    expect(toUserSettingsModel(record)).toMatchObject({
      todayTaskLimit: 20,
      upcomingTaskLimit: 20,
      overdueTaskLimit: 20,
      listTaskLimit: 50,
      tableTaskLimit: 50,
      boardTaskLimit: 20,
      timelineTaskLimit: 10,
    });
  });
});
