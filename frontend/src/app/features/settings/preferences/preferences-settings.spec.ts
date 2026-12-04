import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { ToastService } from '../../../shared/services/toast.service';
import {
  FONT_FAMILY_PROPERTY,
  FONT_SIZE_PROPERTY,
  SettingsStore,
  THEME_MODE_ATTRIBUTE,
} from '../state/settings.store';
import { clearSettingsCache } from '../testing/settings-cache';
import {
  DEFAULT_SETTINGS,
  THEME_COLOR_OPTIONS,
  THEME_PRESET_PAIRS,
  THEME_PRESETS,
  type UserSettings,
} from '../types/user-settings.types';
import { PUBLIC_THEME_STORAGE_KEY } from '../../../shared/utils/theme.util';
import { PreferencesSettings } from './preferences-settings';

const URL = `${environment.apiBaseUrl}/api/settings`;
const SAVED: UserSettings = { ...DEFAULT_SETTINGS, fontSize: 'medium', fontFamily: 'system' };

describe('PreferencesSettings', () => {
  let fixture: ComponentFixture<PreferencesSettings>;
  let http: HttpTestingController;
  let page: HTMLElement;

  const el = <T extends HTMLElement>(selector: string) => page.querySelector<T>(selector);
  const text = (selector: string) => el(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const button = (label: string) =>
    [...page.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.textContent?.trim() === label,
    )!;
  const select = () => el<HTMLSelectElement>('#font-family')!;
  const selectedPreset = () => text('.preset-option.selected .preset-name');
  const rootStyle = (name: string) => document.documentElement.style.getPropertyValue(name);

  function render(): void {
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
  }

  function pickFamily(value: string): void {
    select().value = value;
    select().dispatchEvent(new Event('change'));
    render();
  }

  function open(settings: UserSettings = SAVED): void {
    fixture = TestBed.createComponent(PreferencesSettings);
    page = fixture.nativeElement;
    render();
    http.expectOne(URL).flush(settings);
    render();
  }

  beforeEach(async () => {
    clearSettingsCache();
    localStorage.removeItem(PUBLIC_THEME_STORAGE_KEY);
    await TestBed.configureTestingModule({
      imports: [PreferencesSettings],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    clearSettingsCache();
    localStorage.removeItem(PUBLIC_THEME_STORAGE_KEY);
    document.documentElement.style.removeProperty(FONT_SIZE_PROPERTY);
    document.documentElement.style.removeProperty(FONT_FAMILY_PROPERTY);
    for (const { key } of THEME_COLOR_OPTIONS) {
      document.documentElement.style.removeProperty(`--theme-${key}`);
    }
    document.documentElement.removeAttribute(THEME_MODE_ATTRIBUTE);
  });

  it('has no font size control and always uses Medium, even for a size saved earlier', () => {
    open({ ...SAVED, fontSize: 'large' });

    expect(page.querySelector('input[name="font-size"]')).toBeNull();
    expect(page.textContent).not.toContain('Font size');
    expect(rootStyle(FONT_SIZE_PROPERTY)).toBe('1');
  });

  it('offers the five fonts in a labelled select with the saved one picked', () => {
    open({ ...SAVED, fontFamily: 'serif' });

    expect(text('label[for="font-family"]')).toBe('Font');
    expect([...select().options].map((o) => o.textContent?.trim())).toEqual([
      'System',
      'Sans-serif',
      'Serif',
      'Monospace',
      'Atkinson Hyperlegible',
    ]);
    expect(select().value).toBe('serif');
  });

  it('switches modes, previews available presets and applies their colors', () => {
    open();
    const darkMode = page.querySelector<HTMLInputElement>(
      'input[name="theme-mode"][value="dark"]',
    )!;
    darkMode.click();
    render();

    const presets = [...page.querySelectorAll<HTMLButtonElement>('.preset-option')];
    expect(
      presets.map((preset) => preset.querySelector('.preset-name')?.textContent?.trim()),
    ).toEqual(['Graphite', 'Midnight', 'Forest', 'Violet']);
    expect(presets[0].querySelector('.preset-preview')?.getAttribute('style')).toContain(
      'background-color: rgb(25, 25, 25)',
    );
    expect(document.documentElement.getAttribute(THEME_MODE_ATTRIBUTE)).toBe('dark');

    presets[2].click();
    render();
    expect(presets[2].getAttribute('aria-pressed')).toBe('true');
    const forest = THEME_PRESETS.find((preset) => preset.id === 'forest')!;
    expect(rootStyle('--theme-primary')).toBe(forest.colors.primary);
    expect(rootStyle('--theme-success')).toBe(forest.colors.success);
    expect(rootStyle('--theme-error')).toBe(forest.colors.error);

    presets[3].click();
    render();
    const violet = THEME_PRESETS.find((preset) => preset.id === 'violet')!;
    expect(rootStyle('--theme-success')).toBe(violet.colors.success);
    expect(rootStyle('--theme-error')).toBe(violet.colors.error);

    expect(text('.unsaved')).toBe('Unsaved changes');
    // Colors come only from presets; there are no individual color pickers.
    expect(page.querySelector('input[type="color"]')).toBeNull();
  });

  it.each(THEME_PRESET_PAIRS)(
    'keeps the $light/$dark preset family when switching modes',
    ({ light, dark }) => {
      const lightPreset = THEME_PRESETS.find((preset) => preset.id === light)!;
      const darkPreset = THEME_PRESETS.find((preset) => preset.id === dark)!;
      open({
        ...SAVED,
        theme: { mode: 'light', preset: light, colors: lightPreset.colors },
        hasSavedTheme: true,
      });

      expect(selectedPreset()).toBe(lightPreset.label);
      page.querySelector<HTMLInputElement>('input[name="theme-mode"][value="dark"]')!.click();
      render();
      expect(selectedPreset()).toBe(darkPreset.label);
      expect(rootStyle('--theme-primary')).toBe(darkPreset.colors.primary);

      page.querySelector<HTMLInputElement>('input[name="theme-mode"][value="light"]')!.click();
      render();
      expect(selectedPreset()).toBe(lightPreset.label);
      expect(rootStyle('--theme-primary')).toBe(lightPreset.colors.primary);
    },
  );

  it('applies a change to the whole app at once and in the preview', () => {
    open();
    pickFamily('atkinson-hyperlegible');

    expect(rootStyle(FONT_FAMILY_PROPERTY)).toContain('Atkinson Hyperlegible');
    expect(el<HTMLElement>('.preview-text')!.style.fontFamily).toContain('Atkinson Hyperlegible');
    expect(text('figcaption')).toBe('Preview');
    expect(text('.unsaved')).toBe('Unsaved changes');
    // Nothing is saved yet.
    expect(TestBed.inject(SettingsStore).settings().fontFamily).toBe('system');
  });

  it('saves the choice', () => {
    open();
    expect(button('Save').disabled).toBe(true);
    pickFamily('monospace');
    button('Save').click();
    render();

    const req = http.expectOne(URL);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({
      fontSize: 'medium',
      fontFamily: 'monospace',
      theme: DEFAULT_SETTINGS.theme,
    });
    req.flush({ ...SAVED, fontFamily: 'monospace' });
    render();

    expect(text('[role="status"].form-notice')).toBe('Preferences saved.');
    expect(
      TestBed.inject(ToastService)
        .toasts()
        .map((t) => [t.kind, t.message]),
    ).toEqual([['neutral', 'Preferences saved']]);
    expect(el('.unsaved')).toBeNull();
    expect(rootStyle(FONT_FAMILY_PROPERTY)).toContain('monospace');

    // Leaving the page keeps the saved look.
    fixture.destroy();
    TestBed.tick();
    expect(rootStyle(FONT_FAMILY_PROPERTY)).toContain('monospace');
  });

  it('reverts the page and the controls on Cancel', () => {
    open();
    pickFamily('serif');
    expect(rootStyle(FONT_FAMILY_PROPERTY)).toContain('Georgia');

    button('Cancel').click();
    render();

    expect(rootStyle(FONT_FAMILY_PROPERTY)).toContain('Archivo');
    expect(select().value).toBe('system');
    expect(button('Cancel').disabled).toBe(true);
  });

  it('drops an unsaved preview when the user leaves the page', () => {
    open();
    pickFamily('monospace');
    expect(rootStyle(FONT_FAMILY_PROPERTY)).toContain('monospace');

    fixture.destroy();
    TestBed.tick();
    expect(rootStyle(FONT_FAMILY_PROPERTY)).toContain('Archivo');
  });

  it('keeps the preview and shows an error when saving fails', () => {
    open();
    pickFamily('monospace');
    button('Save').click();
    http.expectOne(URL).flush(null, { status: 500, statusText: 'Server Error' });
    render();

    expect(text('p.alert[role="alert"]')).toBe("Couldn't save your preferences. Please try again.");
    expect(rootStyle(FONT_FAMILY_PROPERTY)).toContain('monospace');
    expect(text('.unsaved')).toBe('Unsaved changes');
  });

  it('can’t save until the settings have loaded', () => {
    fixture = TestBed.createComponent(PreferencesSettings);
    page = fixture.nativeElement;
    render();
    http.expectOne(URL).flush(null, { status: 404, statusText: 'Not Found' });
    render();

    expect(text('div.alert')).toContain("Couldn't load your settings.");
    pickFamily('monospace');
    expect(button('Save').disabled).toBe(true);
    // The preview still works, and Cancel still reverts it.
    expect(rootStyle(FONT_FAMILY_PROPERTY)).toContain('monospace');
    button('Cancel').click();
    render();
    expect(rootStyle(FONT_FAMILY_PROPERTY)).toContain('Archivo');
  });
});
