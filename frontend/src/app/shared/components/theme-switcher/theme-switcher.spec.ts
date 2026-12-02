import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { SessionService } from '../../../features/auth/session/session.service';
import {
  DEFAULT_SETTINGS,
  THEME_COLOR_OPTIONS,
  THEME_PRESETS,
} from '../../../features/settings/types/user-settings.types';
import { PUBLIC_THEME_STORAGE_KEY, ThemeSwitcher } from './theme-switcher';

const SETTINGS_URL = `${environment.apiBaseUrl}/api/settings`;

describe('ThemeSwitcher', () => {
  let fixture: ComponentFixture<ThemeSwitcher>;
  let http: HttpTestingController;
  let page: HTMLElement;

  beforeEach(async () => {
    localStorage.removeItem(PUBLIC_THEME_STORAGE_KEY);
    document.documentElement.removeAttribute('data-theme');
    for (const { key } of THEME_COLOR_OPTIONS) {
      document.documentElement.style.removeProperty(`--theme-${key}`);
    }

    await TestBed.configureTestingModule({
      imports: [ThemeSwitcher],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem(PUBLIC_THEME_STORAGE_KEY);
    document.documentElement.removeAttribute('data-theme');
    for (const { key } of THEME_COLOR_OPTIONS) {
      document.documentElement.style.removeProperty(`--theme-${key}`);
    }
  });

  it('restores and persists the public color mode on the document root', () => {
    localStorage.setItem(PUBLIC_THEME_STORAGE_KEY, 'dark');
    fixture = TestBed.createComponent(ThemeSwitcher);
    page = fixture.nativeElement;
    fixture.detectChanges();

    const button = page.querySelector<HTMLButtonElement>('.theme-switcher')!;
    expect(button.getAttribute('aria-label')).toBe('Switch to light theme');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    button.click();
    fixture.detectChanges();
    expect(localStorage.getItem(PUBLIC_THEME_STORAGE_KEY)).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('switches signed-in users to the terracotta and midnight presets', () => {
    vi.spyOn(TestBed.inject(SessionService), 'currentUser').mockReturnValue({
      id: 'user-1',
      username: 'james',
      email: 'james@example.com',
      timezone: 'UTC',
      inboxProjectId: 1,
    });
    fixture = TestBed.createComponent(ThemeSwitcher);
    page = fixture.nativeElement;
    fixture.detectChanges();

    page.querySelector<HTMLButtonElement>('.theme-switcher')!.click();
    fixture.detectChanges();

    const request = http.expectOne(SETTINGS_URL);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body.theme).toMatchObject({
      mode: 'dark',
      preset: 'midnight',
    });
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    request.flush({
      ...DEFAULT_SETTINGS,
      theme: request.request.body.theme,
      hasSavedTheme: true,
    });
    fixture.detectChanges();

    expect(
      page.querySelector<HTMLButtonElement>('.theme-switcher')!.getAttribute('aria-label'),
    ).toBe('Switch to light theme');
    expect(document.documentElement.style.getPropertyValue('--theme-primary')).toBe(
      THEME_PRESETS.find((preset) => preset.id === 'midnight')!.colors.primary,
    );
  });
});
