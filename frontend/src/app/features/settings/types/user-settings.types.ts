/** Text size options for Preferences. */
export type FontSize = 'small' | 'medium' | 'large' | 'x-large';

/** Font options for Preferences. */
export type FontFamily = 'system' | 'sans-serif' | 'serif' | 'monospace' | 'atkinson-hyperlegible';

export type ThemeMode = 'light' | 'dark';
export type ThemePresetId =
  'paper' | 'graphite' | 'terracotta' | 'meadow' | 'coast' | 'midnight' | 'forest' | 'violet';

/** How the dashboard orders favorite projects. */
export type DashboardProjectSort =
  'custom' | 'name-asc' | 'name-desc' | 'recent' | 'recent-asc' | 'created-desc' | 'created-asc';

export const DASHBOARD_PROJECT_SORTS: readonly DashboardProjectSort[] = [
  'custom',
  'name-asc',
  'name-desc',
  'recent',
  'recent-asc',
  'created-desc',
  'created-asc',
];

export const DASHBOARD_PROJECT_SORT_FIELDS = [
  { value: 'custom', label: 'Custom order' },
  { value: 'name', label: 'Name' },
  { value: 'recent', label: 'Recently accessed' },
  { value: 'createdAt', label: 'Created' },
] as const;

export function isDashboardProjectSort(value: unknown): value is DashboardProjectSort {
  return typeof value === 'string' && DASHBOARD_PROJECT_SORTS.some((sort) => sort === value);
}

export interface ThemeColors {
  primary: string;
  secondary: string;
  background: string;
  surface: string;
  text: string;
  muted: string;
  border: string;
  success: string;
  warning: string;
  error: string;
  info: string;
}

export interface ThemeSettings {
  mode: ThemeMode;
  preset: ThemePresetId;
  colors: ThemeColors;
}

/** The user's settings, as GET/PATCH /api/settings send them. */
export interface UserSettings {
  /** Legacy single dashboard limit; the widgets use the three limits below. */
  dashboardTaskLimit: number;
  /** How many tasks the Today, Upcoming and Overdue dashboard widgets list before "View all". */
  todayTaskLimit: number;
  upcomingTaskLimit: number;
  overdueTaskLimit: number;
  /** How many projects the dashboard project list shows before "View all". */
  dashboardProjectLimit: number;
  /** How many tasks the List view shows before "Show more". */
  listTaskLimit: number;
  /** How many tasks the Table view shows before "Show more". */
  tableTaskLimit: number;
  /** How many tasks each Board column shows before "Show more". */
  boardTaskLimit: number;
  /** How many tasks the Timeline shows before "Show more". */
  timelineTaskLimit: number;
  fontSize: FontSize;
  fontFamily: FontFamily;
  theme: ThemeSettings;
  /** Whether the user has explicitly saved a theme in Preferences. */
  hasSavedTheme: boolean;
  /** Whether recurring-task streak calculations are paused for a vacation. */
  vacationMode: boolean;
  /** ISO weekdays (Monday = 1, Sunday = 7) that do not count toward streaks. */
  daysOff: number[];
  /**
   * The project new tasks go to. Null, or a project that is archived or gone, means the Inbox.
   */
  defaultProjectId: number | null;
  dashboardProjectSort: DashboardProjectSort;
  /** ISO instant of the last save, or null before the server has answered. */
  updatedAt: string | null;
}

/** The fields PATCH /api/settings accepts; at least one is required. */
export type SettingsChanges = Partial<Omit<UserSettings, 'updatedAt' | 'hasSavedTheme'>>;

/** How the app's text looks: the part of the settings applied to the page. */
export type Appearance = Pick<UserSettings, 'fontSize' | 'fontFamily' | 'theme'>;

/** The server's defaults, also used before the user's settings have loaded. */
export const DEFAULT_SETTINGS: UserSettings = {
  dashboardTaskLimit: 5,
  todayTaskLimit: 20,
  upcomingTaskLimit: 20,
  overdueTaskLimit: 20,
  dashboardProjectLimit: 5,
  listTaskLimit: 50,
  tableTaskLimit: 50,
  boardTaskLimit: 20,
  timelineTaskLimit: 10,
  fontSize: 'medium',
  fontFamily: 'system',
  theme: {
    mode: 'light',
    preset: 'paper',
    // A neutral base (Notion-like text and greys) with one violet accent.
    colors: {
      primary: '#6941c6',
      secondary: '#73726e',
      background: '#fbfbfa',
      surface: '#ffffff',
      text: '#37352f',
      muted: '#73726e',
      border: '#8f8e8a',
      success: '#2f7d4f',
      warning: '#8a5a00',
      error: '#c4332d',
      info: '#6941c6',
    },
  },
  hasSavedTheme: false,
  vacationMode: false,
  daysOff: [],
  defaultProjectId: null,
  dashboardProjectSort: 'custom',
  updatedAt: null,
};

export const THEME_PRESETS: readonly {
  id: ThemePresetId;
  mode: ThemeMode;
  label: string;
  colors: ThemeColors;
}[] = [
  {
    id: 'paper',
    mode: 'light',
    label: 'Paper',
    colors: DEFAULT_SETTINGS.theme.colors,
  },
  {
    id: 'terracotta',
    mode: 'light',
    label: 'Terracotta',
    colors: {
      primary: '#d9531e',
      secondary: '#d98cf0',
      background: '#fffaf7',
      surface: '#ffffff',
      text: '#1d1714',
      muted: '#6b5b54',
      border: '#3a2f2a',
      success: '#1f7a3d',
      warning: '#9a5b00',
      error: '#b42318',
      info: '#176b87',
    },
  },
  {
    id: 'meadow',
    mode: 'light',
    label: 'Meadow',
    colors: {
      primary: '#39724f',
      secondary: '#b4553d',
      background: '#f4f8f2',
      surface: '#ffffff',
      text: '#17251c',
      muted: '#52685a',
      border: '#879b8b',
      success: '#267447',
      warning: '#945b0b',
      error: '#b42332',
      info: '#246b9a',
    },
  },
  {
    id: 'coast',
    mode: 'light',
    label: 'Coast',
    colors: {
      primary: '#176b87',
      secondary: '#c45e44',
      background: '#f1f8fa',
      surface: '#ffffff',
      text: '#15242a',
      muted: '#536970',
      border: '#849ba2',
      success: '#267447',
      warning: '#945b0b',
      error: '#b42332',
      info: '#176b87',
    },
  },
  {
    id: 'graphite',
    mode: 'dark',
    label: 'Graphite',
    colors: {
      primary: '#7f5af0',
      secondary: '#a3a29e',
      background: '#191919',
      surface: '#202020',
      text: '#e6e5e3',
      muted: '#a3a29e',
      border: '#6b6a66',
      success: '#5fb97f',
      warning: '#e0a544',
      error: '#f07a72',
      info: '#a48afb',
    },
  },
  {
    id: 'midnight',
    mode: 'dark',
    label: 'Midnight',
    colors: {
      primary: '#ff9468',
      secondary: '#bca3ff',
      background: '#17191e',
      surface: '#22252c',
      text: '#f1f2f4',
      muted: '#b1b5bf',
      border: '#515761',
      success: '#6bc58a',
      warning: '#f2bd61',
      error: '#ff8178',
      info: '#75c6e2',
    },
  },
  {
    id: 'forest',
    mode: 'dark',
    label: 'Forest',
    colors: {
      primary: '#8ed0a4',
      secondary: '#e5aa79',
      background: '#17201b',
      surface: '#222e27',
      text: '#eef5ef',
      muted: '#b4c4b8',
      border: '#52675a',
      success: '#8ed0a4',
      warning: '#f2c56f',
      error: '#ff8b82',
      info: '#83c7df',
    },
  },
  {
    id: 'violet',
    mode: 'dark',
    label: 'Violet',
    colors: {
      primary: '#d3a6ff',
      secondary: '#80c9d2',
      background: '#201b27',
      surface: '#2c2535',
      text: '#f5eff9',
      muted: '#c2b5cb',
      border: '#665870',
      success: '#76cf9b',
      warning: '#f1be68',
      error: '#ff8984',
      info: '#80c9d2',
    },
  },
];

export const THEME_PRESET_PAIRS: readonly {
  light: ThemePresetId;
  dark: ThemePresetId;
}[] = [
  { light: 'paper', dark: 'graphite' },
  { light: 'terracotta', dark: 'midnight' },
  { light: 'meadow', dark: 'forest' },
  { light: 'coast', dark: 'violet' },
];

export function pairedThemePreset(preset: ThemePresetId, mode: ThemeMode): ThemePresetId {
  const pair = THEME_PRESET_PAIRS.find((item) => item.light === preset || item.dark === preset);
  if (!pair) throw new Error(`Missing theme preset pair for ${preset}`);
  return pair[mode];
}

export const THEME_COLOR_OPTIONS: readonly { key: keyof ThemeColors; label: string }[] = [
  { key: 'primary', label: 'Primary' },
  { key: 'secondary', label: 'Secondary' },
  { key: 'background', label: 'Background' },
  { key: 'surface', label: 'Surface' },
  { key: 'text', label: 'Text' },
  { key: 'muted', label: 'Muted text' },
  { key: 'border', label: 'Borders' },
  { key: 'success', label: 'Success' },
  { key: 'warning', label: 'Warning' },
  { key: 'error', label: 'Error' },
  { key: 'info', label: 'Info' },
];

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark';
}

export function isThemePresetId(value: unknown): value is ThemePresetId {
  return THEME_PRESETS.some((preset) => preset.id === value);
}

/** Bounds for the number of dashboard projects shown before "View all". */
export const DASHBOARD_PROJECT_LIMIT_MIN = 1;
export const DASHBOARD_PROJECT_LIMIT_MAX = 50;

/** Task limits (dashboard widgets and task views) need at least one task; there is no cap. */
export const TASK_LIMIT_MIN = 1;

/** Each size's label and the root font size it sets; every rem in the app scales with it. */
export const FONT_SIZES: readonly { value: FontSize; label: string; css: string }[] = [
  { value: 'small', label: 'Small', css: '0.875' },
  { value: 'medium', label: 'Medium', css: '1' },
  { value: 'large', label: 'Large', css: '1.125' },
  { value: 'x-large', label: 'Extra large', css: '1.25' },
];

/**
 * Each font's label and CSS stack. "System" keeps the app's standard look: Archivo, falling back
 * to the device's own interface font.
 */
export const FONT_FAMILIES: readonly { value: FontFamily; label: string; css: string }[] = [
  {
    value: 'system',
    label: 'System',
    css: "'Archivo', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  },
  {
    value: 'sans-serif',
    label: 'Sans-serif',
    css: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  },
  { value: 'serif', label: 'Serif', css: "Georgia, Cambria, 'Times New Roman', Times, serif" },
  {
    value: 'monospace',
    label: 'Monospace',
    css: "ui-monospace, 'Cascadia Mono', Consolas, 'SF Mono', Menlo, monospace",
  },
  {
    value: 'atkinson-hyperlegible',
    label: 'Atkinson Hyperlegible',
    css: "'Atkinson Hyperlegible', system-ui, sans-serif",
  },
];

export function isFontSize(value: unknown): value is FontSize {
  return FONT_SIZES.some((size) => size.value === value);
}

export function isFontFamily(value: unknown): value is FontFamily {
  return FONT_FAMILIES.some((family) => family.value === value);
}
