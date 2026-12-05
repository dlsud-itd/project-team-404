import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { SessionService, type SessionUser } from '../../auth/session/session.service';
import { TOKEN_STORAGE_KEY } from '../../auth/session/token-storage.service';
import { PUBLIC_THEME_STORAGE_KEY } from '../../../shared/utils/theme.util';
import { DEFAULT_SETTINGS, THEME_PRESETS, type UserSettings } from '../types/user-settings.types';
import {
  FONT_FAMILY_PROPERTY,
  FONT_SIZE_PROPERTY,
  SETTINGS_CACHE_KEY,
  THEME_MODE_ATTRIBUTE,
  SettingsStore,
  provideUserSettings,
} from './settings.store';
import { readableOn } from '../../../shared/utils/readable-on.util';

const URL = `${environment.apiBaseUrl}/api/settings`;

const SAVED: UserSettings = {
  ...DEFAULT_SETTINGS,
  dashboardTaskLimit: 8,
  dashboardProjectLimit: 3,
  fontSize: 'large',
  fontFamily: 'atkinson-hyperlegible',
  updatedAt: '2026-11-10T09:35:00.000Z',
};

const USER: SessionUser = {
  id: 'user-1',
  username: 'james',
  email: 'james@example.com',
  timezone: 'Asia/Manila',
  inboxProjectId: 1,
};

const rootStyle = (name: string) => document.documentElement.style.getPropertyValue(name);
const cached = () => JSON.parse(localStorage.getItem(SETTINGS_CACHE_KEY) ?? 'null') as unknown;

function resetPage(): void {
  localStorage.clear();
  sessionStorage.clear();
  document.documentElement.style.removeProperty(FONT_SIZE_PROPERTY);
  document.documentElement.style.removeProperty(FONT_FAMILY_PROPERTY);
  document.documentElement.removeAttribute(THEME_MODE_ATTRIBUTE);
  for (const property of [
    '--theme-primary',
    '--theme-secondary',
    '--theme-background',
    '--theme-surface',
    '--theme-text',
    '--theme-muted',
    '--theme-border',
    '--theme-success',
    '--theme-warning',
    '--theme-error',
    '--theme-info',
  ])
    document.documentElement.style.removeProperty(property);
}

describe('SettingsStore', () => {
  let http: HttpTestingController;

  function createStore(): SettingsStore {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    return TestBed.inject(SettingsStore);
  }

  beforeEach(resetPage);
  afterEach(() => {
    http.verify();
    resetPage();
  });

  it('starts from the defaults and applies them to <html> at once', () => {
    const store = createStore();

    expect(store.settings()).toEqual(DEFAULT_SETTINGS);
    expect(store.taskLimit()).toBe(10);
    expect(store.projectLimit()).toBe(5);
    expect(store.loaded()).toBe(false);
    // Applied in the constructor, before any effect has run.
    expect(rootStyle(FONT_SIZE_PROPERTY)).toBe('1');
    expect(rootStyle(FONT_FAMILY_PROPERTY)).toContain('Archivo');
  });

  it('starts from the cache so the saved font shows from the first paint', () => {
    localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(SAVED));
    const store = createStore();

    expect(store.settings()).toEqual(SAVED);
    expect(rootStyle(FONT_SIZE_PROPERTY)).toBe('1');
    expect(rootStyle(FONT_FAMILY_PROPERTY)).toContain('Atkinson Hyperlegible');
  });

  it('ignores a broken cache or values it doesn’t know', () => {
    localStorage.setItem(SETTINGS_CACHE_KEY, '{not json');
    expect(createStore().settings()).toEqual(DEFAULT_SETTINGS);

    TestBed.resetTestingModule();
    localStorage.setItem(
      SETTINGS_CACHE_KEY,
      JSON.stringify({ dashboardTaskLimit: 500, fontSize: 'huge', fontFamily: 'serif' }),
    );
    expect(createStore().settings()).toEqual({
      ...DEFAULT_SETTINGS,
      dashboardTaskLimit: 500,
      fontFamily: 'serif',
    });
  });

  it('sanitizes cached days off and vacation mode', () => {
    localStorage.setItem(
      SETTINGS_CACHE_KEY,
      JSON.stringify({ ...DEFAULT_SETTINGS, vacationMode: 'true', daysOff: [7, 7, 0, '1'] }),
    );

    expect(createStore().settings()).toMatchObject({
      vacationMode: false,
      daysOff: [7],
    });
  });

  it('loads the settings, applies them and caches them', () => {
    const store = createStore();
    store.load();
    expect(store.loading()).toBe(true);

    const req = http.expectOne(URL);
    expect(req.request.method).toBe('GET');
    req.flush(SAVED);
    TestBed.tick();

    expect(store.loading()).toBe(false);
    expect(store.loaded()).toBe(true);
    expect(store.settings()).toEqual(SAVED);
    // Task limits are fixed at 10; a saved limit changes nothing.
    expect(store.taskLimit()).toBe(10);
    expect(cached()).toEqual(SAVED);
    expect(rootStyle(FONT_SIZE_PROPERTY)).toBe('1');
  });

  it('keeps the current settings and reports an error when loading fails', () => {
    localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(SAVED));
    const store = createStore();
    store.load();
    http.expectOne(URL).flush(null, { status: 500, statusText: 'Server Error' });

    expect(store.loaded()).toBe(false);
    expect(store.error()).toBe("Couldn't load your settings.");
    expect(store.settings()).toEqual(SAVED);
  });

  it('saves changes and caches what the server returns', () => {
    const store = createStore();
    let result: UserSettings | undefined;
    store.save({ dashboardTaskLimit: 8 }).subscribe((settings) => (result = settings));

    const req = http.expectOne(URL);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ dashboardTaskLimit: 8 });
    req.flush({ ...DEFAULT_SETTINGS, dashboardTaskLimit: 8, updatedAt: SAVED.updatedAt });

    expect(result?.dashboardTaskLimit).toBe(8);
    expect(store.taskLimit()).toBe(10);
    expect(store.loaded()).toBe(true);
    expect(cached()).toMatchObject({ dashboardTaskLimit: 8 });
  });

  it('previews a font on the page without saving, and cancels back to the saved one', () => {
    const store = createStore();
    store.previewAppearance({ ...DEFAULT_SETTINGS, fontSize: 'x-large', fontFamily: 'monospace' });
    TestBed.tick();

    expect(rootStyle(FONT_SIZE_PROPERTY)).toBe('1');
    expect(rootStyle(FONT_FAMILY_PROPERTY)).toContain('monospace');
    expect(store.settings().fontSize).toBe('medium');
    expect(localStorage.getItem(SETTINGS_CACHE_KEY)).toBeNull();

    store.cancelPreview();
    TestBed.tick();
    expect(rootStyle(FONT_SIZE_PROPERTY)).toBe('1');
    expect(rootStyle(FONT_FAMILY_PROPERTY)).toContain('Archivo');
  });

  it('replaces the preview with what was saved', () => {
    const store = createStore();
    store.previewAppearance({ ...DEFAULT_SETTINGS, fontSize: 'small', fontFamily: 'serif' });
    store.save({ fontSize: 'small', fontFamily: 'serif' }).subscribe();
    http.expectOne(URL).flush({ ...DEFAULT_SETTINGS, fontSize: 'small', fontFamily: 'serif' });

    store.cancelPreview();
    TestBed.tick();
    expect(rootStyle(FONT_SIZE_PROPERTY)).toBe('1');
    expect(rootStyle(FONT_FAMILY_PROPERTY)).toContain('Georgia');
  });

  it('forgets everything on clear', () => {
    localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(SAVED));
    const store = createStore();
    store.clear();
    TestBed.tick();

    expect(store.settings()).toEqual(DEFAULT_SETTINGS);
    expect(localStorage.getItem(SETTINGS_CACHE_KEY)).toBeNull();
    expect(rootStyle(FONT_SIZE_PROPERTY)).toBe('1');
  });
});

describe('provideUserSettings', () => {
  let http: HttpTestingController;
  let currentUser: ReturnType<typeof signal<SessionUser | null>>;
  let restored: () => void;

  function start(): SettingsStore {
    currentUser = signal<SessionUser | null>(null);
    const restoring = new Promise<void>((resolve) => (restored = resolve));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SessionService, useValue: { currentUser, restore: () => restoring } },
        provideUserSettings(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const store = TestBed.inject(SettingsStore);
    TestBed.tick();
    return store;
  }

  beforeEach(resetPage);
  afterEach(() => {
    http.verify();
    resetPage();
  });

  it('keeps the cached settings while the session is restored, then loads fresh ones', async () => {
    localStorage.setItem(TOKEN_STORAGE_KEY, 'token');
    localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(SAVED));
    const store = start();

    expect(store.settings()).toEqual(SAVED);
    expect(rootStyle(FONT_SIZE_PROPERTY)).toBe('1');
    http.expectNone(URL);

    currentUser.set(USER);
    restored();
    TestBed.tick();
    await Promise.resolve();
    http.expectOne(URL).flush({ ...SAVED, dashboardTaskLimit: 12 });
    expect(store.settings().dashboardTaskLimit).toBe(12);
  });

  it('drops cached settings at start-up when nobody is signed in', () => {
    localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(SAVED));
    const store = start();

    expect(store.settings()).toEqual(DEFAULT_SETTINGS);
    expect(localStorage.getItem(SETTINGS_CACHE_KEY)).toBeNull();
    expect(rootStyle(FONT_SIZE_PROPERTY)).toBe('1');
  });

  it('drops cached settings when the stored token is rejected during restore', async () => {
    localStorage.setItem(TOKEN_STORAGE_KEY, 'expired');
    localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(SAVED));
    const store = start();
    expect(store.settings()).toEqual(SAVED);

    // SessionService clears the token when /me answers 401.
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    restored();
    await Promise.resolve();
    await Promise.resolve();

    expect(store.settings()).toEqual(DEFAULT_SETTINGS);
    expect(localStorage.getItem(SETTINGS_CACHE_KEY)).toBeNull();
  });

  it('loads on sign-in and clears the settings and cache on sign-out', () => {
    const store = start();
    restored();

    currentUser.set(USER);
    TestBed.tick();
    http.expectOne(URL).flush(SAVED);
    expect(store.settings()).toEqual(SAVED);
    expect(cached()).toEqual(SAVED);

    currentUser.set(null);
    TestBed.tick();
    expect(store.settings()).toEqual(DEFAULT_SETTINGS);
    expect(localStorage.getItem(SETTINGS_CACHE_KEY)).toBeNull();
    expect(rootStyle(FONT_SIZE_PROPERTY)).toBe('1');
  });

  it('keeps the pre-login theme while settings without a saved theme load', () => {
    localStorage.setItem(PUBLIC_THEME_STORAGE_KEY, 'dark');
    const store = start();
    expect(document.documentElement.getAttribute(THEME_MODE_ATTRIBUTE)).toBe('dark');

    restored();
    currentUser.set(USER);
    TestBed.tick();
    expect(document.documentElement.getAttribute(THEME_MODE_ATTRIBUTE)).toBe('dark');

    http.expectOne(URL).flush({ ...DEFAULT_SETTINGS, hasSavedTheme: false });
    TestBed.tick();

    expect(store.settings().theme.preset).toBe('graphite');
    expect(store.settings().hasSavedTheme).toBe(false);
    expect(document.documentElement.getAttribute(THEME_MODE_ATTRIBUTE)).toBe('dark');
    expect(localStorage.getItem(PUBLIC_THEME_STORAGE_KEY)).toBe('dark');
  });

  it('uses the saved user theme instead of the pre-login theme', () => {
    localStorage.setItem(PUBLIC_THEME_STORAGE_KEY, 'dark');
    const store = start();
    const coast = THEME_PRESETS.find((preset) => preset.id === 'coast')!;

    restored();
    currentUser.set(USER);
    TestBed.tick();
    http.expectOne(URL).flush({
      ...DEFAULT_SETTINGS,
      theme: { mode: coast.mode, preset: coast.id, colors: coast.colors },
      hasSavedTheme: true,
    });
    TestBed.tick();

    expect(store.settings().theme.preset).toBe('coast');
    expect(document.documentElement.getAttribute(THEME_MODE_ATTRIBUTE)).toBe('light');
    expect(rootStyle('--theme-primary')).toBe(coast.colors.primary);
    expect(localStorage.getItem(PUBLIC_THEME_STORAGE_KEY)).toBe('light');
  });
});

describe('readableOn', () => {
  it('puts white text on the dark accents of the light themes', () => {
    expect(['#6941c6', '#d9531e', '#39724f', '#176b87', '#7f5af0'].map(readableOn)).toEqual([
      '#fff',
      '#fff',
      '#fff',
      '#fff',
      '#fff',
    ]);
  });

  it('puts dark text on the light accents of the dark themes', () => {
    expect(['#ff9468', '#8ed0a4', '#d3a6ff'].map(readableOn)).toEqual([
      '#17171a',
      '#17171a',
      '#17171a',
    ]);
  });

  it('falls back to white for anything that is not a six-digit hex', () => {
    expect(readableOn('rebeccapurple')).toBe('#fff');
  });
});
