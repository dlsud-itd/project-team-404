import { DOCUMENT } from '@angular/common';
import {
  Injectable,
  Injector,
  computed,
  effect,
  inject,
  provideEnvironmentInitializer,
  signal,
  untracked,
} from '@angular/core';
import { Observable, tap } from 'rxjs';
import { SessionService } from '../../auth/session/session.service';
import { TokenStorageService } from '../../auth/session/token-storage.service';
import {
  applyThemeSettings,
  publicThemeForMode,
  publicThemeMode,
  savePublicThemeMode,
  savedPublicThemeMode,
  systemThemeMode,
} from '../../../shared/utils/theme.util';
import { SettingsService } from '../services/settings.service';
import {
  DASHBOARD_PROJECT_LIMIT_MAX,
  DASHBOARD_PROJECT_LIMIT_MIN,
  TASK_LIMIT_MIN,
  DEFAULT_SETTINGS,
  FONT_FAMILIES,
  FONT_SIZES,
  isFontFamily,
  isFontSize,
  isThemeMode,
  isDashboardProjectSort,
  isThemePresetId,
  THEME_PRESETS,
  type Appearance,
  type SettingsChanges,
  type UserSettings,
} from '../types/user-settings.types';

/** Where the last known settings are kept, so a reload shows the right font from the start. */
export const SETTINGS_CACHE_KEY = 'habittracker.settings';

/** The CSS custom properties on <html> that styles.scss reads. */
export const FONT_SIZE_PROPERTY = '--font-scale';
export const FONT_FAMILY_PROPERTY = '--app-font-family';
export const THEME_MODE_ATTRIBUTE = 'data-theme';

/**
 * The signed-in user's settings: dashboard limits and the app's font. It applies the font to the
 * page as soon as it is created (from the cache), and again whenever the settings or a preview
 * change.
 */
@Injectable({ providedIn: 'root' })
export class SettingsStore {
  private readonly document = inject(DOCUMENT);
  // Fetched on first use, so views that only read limits don't need HttpClient.
  private readonly injector = inject(Injector);

  private readonly current = signal<UserSettings>(readCache() ?? DEFAULT_SETTINGS);
  /** Unsaved appearance changes shown while Preferences is open. */
  private readonly preview = signal<Appearance | null>(null);

  readonly settings = this.current.asReadonly();
  /** True once the server's settings have arrived in this session. */
  readonly loaded = signal(false);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  /** Legacy single dashboard limit, still read by the unused All Tasks widget. */
  readonly taskLimit = computed(() => this.current().dashboardTaskLimit);
  /** Tasks the Today, Upcoming and Overdue dashboard widgets show before "View all". */
  readonly todayLimit = computed(() => this.current().todayTaskLimit);
  readonly upcomingLimit = computed(() => this.current().upcomingTaskLimit);
  readonly overdueLimit = computed(() => this.current().overdueTaskLimit);
  readonly projectLimit = computed(() => this.current().dashboardProjectLimit);
  /** Tasks shown before "Show more" in the List view, each Board column, and the Timeline. */
  readonly listLimit = computed(() => this.current().listTaskLimit);
  readonly tableLimit = computed(() => this.current().tableTaskLimit);
  readonly boardLimit = computed(() => this.current().boardTaskLimit);
  readonly timelineLimit = computed(() => this.current().timelineTaskLimit);
  /** The chosen default project; ProjectsStore falls back to the Inbox when it can't be used. */
  readonly defaultProjectId = computed(() => this.current().defaultProjectId);
  readonly dashboardProjectSort = computed(() => this.current().dashboardProjectSort);
  /** What the page shows right now: the preview, else the saved settings. */
  readonly appearance = computed<Appearance>(() => {
    const { fontSize, fontFamily, theme } = this.current();
    return this.preview() ?? { fontSize, fontFamily, theme };
  });

  constructor() {
    // Apply at once rather than waiting for the first effect run, so there is no flash.
    applyAppearance(this.document, this.appearance());
    effect(() => applyAppearance(this.document, this.appearance()));
  }

  /** Fetches the settings. On failure the current ones stay and `error` says why. */
  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.injector
      .get(SettingsService)
      .get()
      .subscribe({
        next: (settings) => {
          this.set(settings);
          this.loaded.set(true);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.error.set("Couldn't load your settings.");
        },
      });
  }

  /** Saves changes; the saved values replace any preview. */
  save(changes: SettingsChanges): Observable<UserSettings> {
    return this.injector
      .get(SettingsService)
      .update(changes)
      .pipe(
        tap((settings) => {
          this.set(settings);
          this.loaded.set(true);
          this.preview.set(null);
        }),
      );
  }

  /** Shows a font choice on the page without saving it. */
  previewAppearance(appearance: Appearance): void {
    this.preview.set(appearance);
  }

  /** Drops an unsaved font choice, going back to the saved one. */
  cancelPreview(): void {
    this.preview.set(null);
  }

  /** Forgets the user's settings, for sign-out. */
  clear(): void {
    removeCache();
    const mode = savedPublicThemeMode() ?? systemThemeMode();
    this.current.set({
      ...DEFAULT_SETTINGS,
      theme: publicThemeForMode(mode),
    });
    this.preview.set(null);
    this.loaded.set(false);
    this.loading.set(false);
    this.error.set(null);
  }

  private set(settings: UserSettings): void {
    const clean = sanitize(settings);
    const resolved = clean.hasSavedTheme
      ? clean
      : {
          ...clean,
          theme: publicThemeForMode(publicThemeMode(this.document) ?? clean.theme.mode),
        };
    if (resolved.hasSavedTheme) savePublicThemeMode(resolved.theme.mode);
    this.current.set(resolved);
    writeCache(resolved);
  }
}

/**
 * Loads the settings right after the session is restored and on every sign-in, and clears them
 * (and the cache) on sign-out. With no stored token, cached settings are dropped at start-up.
 */
export function provideUserSettings() {
  return provideEnvironmentInitializer(() => {
    const store = inject(SettingsStore);
    const session = inject(SessionService);
    const tokens = inject(TokenStorageService);
    if (!tokens.get()) store.clear();

    let previousUserId: string | null = null;
    effect(() => {
      const userId = session.currentUser()?.id ?? null;
      untracked(() => {
        if (userId && userId !== previousUserId) store.load();
        else if (!userId && previousUserId) store.clear();
        previousUserId = userId;
      });
    });
    // A rejected token ends the session during restore without a sign-out to react to.
    void session.restore().then(() => {
      if (!tokens.get()) store.clear();
    });
  });
}

/**
 * Sets the font custom properties on <html>. The font size is always Medium: Preferences no longer
 * offers a size choice, so a size saved before that is ignored.
 */
export function applyAppearance(document: Document, { fontFamily, theme }: Appearance): void {
  const root = document.documentElement;
  const size = FONT_SIZES.find((option) => option.value === DEFAULT_SETTINGS.fontSize)!;
  const family = FONT_FAMILIES.find((option) => option.value === fontFamily) ?? FONT_FAMILIES[0];
  root.style.setProperty(FONT_SIZE_PROPERTY, size.css);
  root.style.setProperty(FONT_FAMILY_PROPERTY, family.css);
  applyThemeSettings(document, theme);
}

/** Keeps only known values, so a bad cache or reply can't break the page. */
function sanitize(value: Partial<UserSettings>): UserSettings {
  const limit = (raw: unknown, fallback: number) =>
    typeof raw === 'number' &&
    Number.isInteger(raw) &&
    raw >= DASHBOARD_PROJECT_LIMIT_MIN &&
    raw <= DASHBOARD_PROJECT_LIMIT_MAX
      ? raw
      : fallback;
  /** Task limits have no upper cap. */
  const taskLimit = (raw: unknown, fallback: number) =>
    typeof raw === 'number' && Number.isInteger(raw) && raw >= TASK_LIMIT_MIN ? raw : fallback;
  const rawTheme = value.theme as Partial<UserSettings['theme']> | undefined;
  const preset = THEME_PRESETS.find((item) => item.id === rawTheme?.preset);
  const mode = isThemeMode(rawTheme?.mode) ? rawTheme.mode : DEFAULT_SETTINGS.theme.mode;
  const validPreset =
    preset?.mode === mode ? preset : THEME_PRESETS.find((item) => item.mode === mode)!;
  const colors = rawTheme?.colors;
  const theme = {
    mode,
    preset:
      isThemePresetId(rawTheme?.preset) && preset?.mode === mode ? rawTheme.preset : validPreset.id,
    colors: Object.fromEntries(
      Object.entries(validPreset.colors).map(([key, fallback]) => {
        const color = colors?.[key as keyof typeof colors];
        return [key, typeof color === 'string' && /^#[\da-f]{6}$/i.test(color) ? color : fallback];
      }),
    ) as UserSettings['theme']['colors'],
  };
  return {
    dashboardTaskLimit: taskLimit(value.dashboardTaskLimit, DEFAULT_SETTINGS.dashboardTaskLimit),
    todayTaskLimit: taskLimit(value.todayTaskLimit, DEFAULT_SETTINGS.todayTaskLimit),
    upcomingTaskLimit: taskLimit(value.upcomingTaskLimit, DEFAULT_SETTINGS.upcomingTaskLimit),
    overdueTaskLimit: taskLimit(value.overdueTaskLimit, DEFAULT_SETTINGS.overdueTaskLimit),
    dashboardProjectLimit: limit(
      value.dashboardProjectLimit,
      DEFAULT_SETTINGS.dashboardProjectLimit,
    ),
    listTaskLimit: taskLimit(value.listTaskLimit, DEFAULT_SETTINGS.listTaskLimit),
    tableTaskLimit: taskLimit(value.tableTaskLimit, DEFAULT_SETTINGS.tableTaskLimit),
    boardTaskLimit: taskLimit(value.boardTaskLimit, DEFAULT_SETTINGS.boardTaskLimit),
    timelineTaskLimit: taskLimit(value.timelineTaskLimit, DEFAULT_SETTINGS.timelineTaskLimit),
    fontSize: isFontSize(value.fontSize) ? value.fontSize : DEFAULT_SETTINGS.fontSize,
    fontFamily: isFontFamily(value.fontFamily) ? value.fontFamily : DEFAULT_SETTINGS.fontFamily,
    theme,
    hasSavedTheme:
      value.hasSavedTheme === true || (value.hasSavedTheme !== false && isNonDefaultTheme(theme)),
    vacationMode: value.vacationMode === true,
    daysOff: Array.isArray(value.daysOff)
      ? [
          ...new Set(
            value.daysOff.filter(
              (day): day is number =>
                typeof day === 'number' && Number.isInteger(day) && day >= 1 && day <= 7,
            ),
          ),
        ].sort((a, b) => a - b)
      : [],
    defaultProjectId:
      typeof value.defaultProjectId === 'number' &&
      Number.isInteger(value.defaultProjectId) &&
      value.defaultProjectId > 0
        ? value.defaultProjectId
        : null,
    dashboardProjectSort: isDashboardProjectSort(value.dashboardProjectSort)
      ? value.dashboardProjectSort
      : DEFAULT_SETTINGS.dashboardProjectSort,
    updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : null,
  };
}

function isNonDefaultTheme(theme: UserSettings['theme']): boolean {
  const defaultTheme = DEFAULT_SETTINGS.theme;
  return (
    theme.mode !== defaultTheme.mode ||
    theme.preset !== defaultTheme.preset ||
    Object.keys(defaultTheme.colors).some(
      (key) =>
        theme.colors[key as keyof typeof theme.colors] !==
        defaultTheme.colors[key as keyof typeof defaultTheme.colors],
    )
  );
}

// Storage can be unavailable (private mode, blocked site data), so every access is guarded.
function readCache(): UserSettings | null {
  try {
    const raw = localStorage.getItem(SETTINGS_CACHE_KEY);
    return raw ? sanitize(JSON.parse(raw) as Partial<UserSettings>) : null;
  } catch {
    return null;
  }
}

function writeCache(settings: UserSettings): void {
  try {
    localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(settings));
  } catch {
    // The settings still apply; they just won't be ready before the next load.
  }
}

function removeCache(): void {
  try {
    localStorage.removeItem(SETTINGS_CACHE_KEY);
  } catch {
    // Nothing could have been stored either.
  }
}
