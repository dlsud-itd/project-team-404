import { z } from 'zod';
import {
  DARK_THEME_PRESETS,
  DASHBOARD_PROJECT_SORTS,
  LIGHT_THEME_PRESETS,
} from '../types';

const themeColors = z
  .object({
    primary: z.string().regex(/^#[\da-f]{6}$/i),
    secondary: z.string().regex(/^#[\da-f]{6}$/i),
    background: z.string().regex(/^#[\da-f]{6}$/i),
    surface: z.string().regex(/^#[\da-f]{6}$/i),
    text: z.string().regex(/^#[\da-f]{6}$/i),
    muted: z.string().regex(/^#[\da-f]{6}$/i),
    border: z.string().regex(/^#[\da-f]{6}$/i),
    success: z.string().regex(/^#[\da-f]{6}$/i),
    warning: z.string().regex(/^#[\da-f]{6}$/i),
    error: z.string().regex(/^#[\da-f]{6}$/i),
    info: z.string().regex(/^#[\da-f]{6}$/i),
  })
  .strict();

const theme = z
  .object({
    mode: z.enum(['light', 'dark']),
    preset: z.enum([...LIGHT_THEME_PRESETS, ...DARK_THEME_PRESETS]),
    colors: themeColors,
  })
  .strict()
  .refine(
    (value) =>
      value.mode ===
      ((LIGHT_THEME_PRESETS as readonly string[]).includes(value.preset)
        ? 'light'
        : 'dark'),
    { message: 'Theme preset must match its color mode' }
  );

/** A task limit: at least 1, with no cap beyond what the column can hold. */
const taskLimit = z.coerce.number().int().min(1).max(2_147_483_647).optional();

export const updateSettingsValidator = z
  .object({
    /** Legacy single dashboard limit; kept so older clients can still save. */
    dashboardTaskLimit: taskLimit,
    dashboardProjectLimit: z.coerce.number().int().min(1).max(50).optional(),
    /** Tasks shown in each Dashboard widget before "View all". */
    todayTaskLimit: taskLimit,
    upcomingTaskLimit: taskLimit,
    overdueTaskLimit: taskLimit,
    /** Tasks shown before "Show more" in the List, Table, Board (per column) and Timeline views. */
    listTaskLimit: taskLimit,
    tableTaskLimit: taskLimit,
    boardTaskLimit: taskLimit,
    timelineTaskLimit: taskLimit,
    fontSize: z.enum(['small', 'medium', 'large', 'x-large']).optional(),
    fontFamily: z
      .enum([
        'system',
        'sans-serif',
        'serif',
        'monospace',
        'atkinson-hyperlegible',
      ])
      .optional(),
    theme: theme.optional(),
    /** Null goes back to the Inbox. */
    defaultProjectId: z.number().int().positive().nullable().optional(),
    dashboardProjectSort: z.enum(DASHBOARD_PROJECT_SORTS).optional(),
    vacationMode: z.boolean().optional(),
    daysOff: z
      .array(z.number().int().min(1).max(7))
      .max(7)
      .refine((days) => new Set(days).size === days.length)
      .optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one setting must be provided',
  });
