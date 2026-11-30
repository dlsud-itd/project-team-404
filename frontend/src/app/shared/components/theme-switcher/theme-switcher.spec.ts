import { ComponentFixture, TestBed } from '@angular/core/testing';
import { THEME_COLOR_OPTIONS } from '../../../features/settings/types/user-settings.types';
import { PUBLIC_THEME_STORAGE_KEY, ThemeSwitcher } from './theme-switcher';

describe('ThemeSwitcher', () => {
  let fixture: ComponentFixture<ThemeSwitcher>;
  let page: HTMLElement;

  beforeEach(async () => {
    localStorage.removeItem(PUBLIC_THEME_STORAGE_KEY);
    document.documentElement.removeAttribute('data-theme');
    for (const { key } of THEME_COLOR_OPTIONS) {
      document.documentElement.style.removeProperty(`--theme-${key}`);
    }

    await TestBed.configureTestingModule({ imports: [ThemeSwitcher] }).compileComponents();
  });

  afterEach(() => {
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
});
