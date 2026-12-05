import type { UserSetting } from '@prisma/client';
import {
  DASHBOARD_PROJECT_SORTS,
  DEFAULT_THEME_SETTINGS,
  type DashboardProjectSort,
  type ThemeSettings,
} from '../types';

export type UserSettingsRecord = UserSetting;
export type UserSettings = {
  userId: string;
  dashboardTaskLimit: number;
  dashboardProjectLimit: number;
  todayTaskLimit: number;
  upcomingTaskLimit: number;
  overdueTaskLimit: number;
  listTaskLimit: number;
  tableTaskLimit: number;
  boardTaskLimit: number;
  timelineTaskLimit: number;
  fontSize: 'small' | 'medium' | 'large' | 'x-large';
  fontFamily:
    'system' | 'sans-serif' | 'serif' | 'monospace' | 'atkinson-hyperlegible';
  theme: ThemeSettings;
  hasSavedTheme: boolean;
  /** The project new tasks go to; null means the Inbox. */
  defaultProjectId: number | null;
  dashboardProjectSort: DashboardProjectSort;
  vacationMode: boolean;
  daysOff: number[];
  createdAt: Date;
  updatedAt: Date;
};

export function toUserSettingsModel(record: UserSettingsRecord): UserSettings {
  const savedTheme = record.theme;
  const theme =
    typeof savedTheme === 'object' &&
    savedTheme !== null &&
    !Array.isArray(savedTheme) &&
    'mode' in savedTheme
      ? (savedTheme as unknown as ThemeSettings)
      : DEFAULT_THEME_SETTINGS;
  return {
    userId: record.userId,
    dashboardTaskLimit: record.dashboardTaskLimit,
    dashboardProjectLimit: record.dashboardProjectLimit,
    todayTaskLimit: record.todayTaskLimit,
    upcomingTaskLimit: record.upcomingTaskLimit,
    overdueTaskLimit: record.overdueTaskLimit,
    listTaskLimit: record.listTaskLimit,
    tableTaskLimit: record.tableTaskLimit,
    boardTaskLimit: record.boardTaskLimit,
    timelineTaskLimit: record.timelineTaskLimit,
    fontSize: record.fontSize as UserSettings['fontSize'],
    fontFamily: record.fontFamily as UserSettings['fontFamily'],
    theme,
    hasSavedTheme: record.themeSaved,
    defaultProjectId: record.defaultProjectId ?? null,
    dashboardProjectSort: (
      DASHBOARD_PROJECT_SORTS as readonly string[]
    ).includes(record.dashboardProjectSort)
      ? (record.dashboardProjectSort as DashboardProjectSort)
      : 'custom',
    vacationMode: record.vacationMode,
    daysOff: record.daysOff,
    createdAt: new Date(record.createdAt),
    updatedAt: new Date(record.updatedAt),
  };
}
