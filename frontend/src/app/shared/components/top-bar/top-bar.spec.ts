import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SessionService } from '../../../features/auth/session/session.service';
import { DailyStreakStore } from '../../../features/dashboard/shared/state/daily-streak.store';
import { TopBar } from './top-bar';

describe('TopBar account menu', () => {
  let fixture: ComponentFixture<TopBar>;
  let el: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: SessionService,
          useValue: { currentUser: signal({ id: 'u-1', username: 'james' }) },
        },
        {
          provide: DailyStreakStore,
          useValue: { streak: signal({ totalPoints: 0 }), refresh: () => undefined },
        },
      ],
    });
    fixture = TestBed.createComponent(TopBar);
    fixture.detectChanges();
    el = fixture.nativeElement as HTMLElement;
    document.body.appendChild(el);
  });

  afterEach(() => {
    el.remove();
    vi.useRealTimers();
  });

  const menu = () => el.querySelector('[role="menu"]');
  const account = () => el.querySelector<HTMLElement>('.account')!;

  function openMenu(): void {
    el.querySelector<HTMLButtonElement>('button.avatar')!.click();
    fixture.detectChanges();
    expect(menu()).toBeTruthy();
  }

  it('closes a moment after the pointer leaves, unless it comes back', () => {
    vi.useFakeTimers();
    openMenu();

    account().dispatchEvent(new MouseEvent('mouseleave'));
    vi.advanceTimersByTime(200);
    account().dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(500);
    fixture.detectChanges();
    expect(menu()).toBeTruthy();

    account().dispatchEvent(new MouseEvent('mouseleave'));
    vi.advanceTimersByTime(300);
    fixture.detectChanges();
    expect(menu()).toBeNull();
  });

  it('closes on a click outside, but not on a click inside', () => {
    openMenu();

    el.querySelector<HTMLElement>('.menu-user')!.click();
    fixture.detectChanges();
    expect(menu()).toBeTruthy();

    document.body.click();
    fixture.detectChanges();
    expect(menu()).toBeNull();
  });

  it('closes on Escape and puts focus back on the avatar', () => {
    openMenu();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(el.querySelector('button.avatar'));
  });
});
