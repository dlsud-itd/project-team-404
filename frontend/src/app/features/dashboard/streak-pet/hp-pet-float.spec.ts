import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { DailyStreakStore } from '../shared/state/daily-streak.store';
import { HpPetFloat } from './hp-pet-float';
import { HpPetNameStore } from './hp-pet-name.store';

describe('HpPetFloat', () => {
  function render(adopted = true) {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: DailyStreakStore,
          useValue: { streak: signal({ pointsToday: 3, dailyQuota: 5, totalPoints: 12 }) },
        },
        {
          provide: HpPetNameStore,
          useValue: { adopted: signal(adopted), name: signal(adopted ? 'Mochi' : null) },
        },
      ],
    });
    const fixture = TestBed.createComponent(HpPetFloat);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  beforeEach(() => localStorage.removeItem('hp-pet'));
  afterEach(() => localStorage.removeItem('hp-pet'));

  // First in the file: the badge shows only on the first pet since the page loaded.
  it("shows today's HP for a moment after the page loads, then only on hover", () => {
    vi.useFakeTimers();
    try {
      const first = render();
      expect(first.el.querySelector('.hp')!.classList).toContain('shown');

      vi.advanceTimersByTime(3000);
      first.fixture.detectChanges();
      expect(first.el.querySelector('.hp')!.classList).not.toContain('shown');

      // Another page's pet (the top bar is created again) doesn't flash it again.
      TestBed.resetTestingModule();
      const again = render();
      expect(again.el.querySelector('.hp')!.classList).not.toContain('shown');
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows the GIF of the pet's stage in the lower right with today's HP", () => {
    const { el } = render();
    const pet = el.querySelector<HTMLElement>('.pet')!;

    expect(el.querySelector('img')?.getAttribute('src')).toBe('/pet/baby.gif');
    expect(pet.style.right).toBe('20px');
    expect(pet.style.bottom).toBe('20px');
    expect(el.querySelector('.hp')?.textContent?.trim()).toBe('Mochi · 12/25 HP');
    expect(el.querySelector('.body')?.getAttribute('aria-label')).toBe(
      'Mochi, your HP Pet (baby, 13 HP to teen): 3 of 5 habit points today',
    );
  });

  it('shows the silhouette when the GIF fails to load', () => {
    const { fixture, el } = render();
    el.querySelector('img')!.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('app-hp-pet-silhouette.fallback')).toBeTruthy();
  });

  it('is a mystery silhouette that invites the user to adopt it until it has a name', () => {
    const { el } = render(false);

    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('app-hp-pet-silhouette.fallback')).toBeTruthy();
    expect(el.querySelector('.hp')?.textContent?.trim()).toBe('HP Pet is ready to adopt!');
    expect(el.querySelector('.body')?.getAttribute('aria-label')).toBe(
      'HP Pet is ready to adopt: open the Habit points page to name it',
    );
  });

  it('hides to a tab and comes back, remembering the choice', () => {
    const { fixture, el } = render();
    el.querySelector<HTMLButtonElement>('.hide')!.click();
    fixture.detectChanges();

    expect(el.querySelector('.pet')).toBeNull();
    expect(JSON.parse(localStorage.getItem('hp-pet')!).hidden).toBe(true);

    el.querySelector<HTMLButtonElement>('.show-tab')!.click();
    fixture.detectChanges();
    expect(el.querySelector('.pet')).toBeTruthy();
    expect(JSON.parse(localStorage.getItem('hp-pet')!).hidden).toBe(false);
  });

  it('moves with the arrow keys and remembers where it is', () => {
    const { fixture, el } = render();
    el.querySelector('.body')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    el.querySelector('.body')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    fixture.detectChanges();

    const pet = el.querySelector<HTMLElement>('.pet')!;
    expect(pet.style.bottom).toBe('44px');
    expect(pet.style.right).toBe('44px');
    expect(JSON.parse(localStorage.getItem('hp-pet')!)).toMatchObject({ right: 44, bottom: 44 });
  });

  it('drags with the pointer', () => {
    const { fixture, el } = render();
    const body = el.querySelector('.body')!;
    body.dispatchEvent(
      new PointerEvent('pointerdown', { button: 0, pointerId: 1, clientX: 500, clientY: 500 }),
    );
    window.dispatchEvent(
      new PointerEvent('pointermove', { pointerId: 1, clientX: 400, clientY: 300 }),
    );
    window.dispatchEvent(
      new PointerEvent('pointerup', { pointerId: 1, clientX: 400, clientY: 300 }),
    );
    fixture.detectChanges();

    const pet = el.querySelector<HTMLElement>('.pet')!;
    expect(pet.style.right).toBe('120px');
    expect(pet.style.bottom).toBe('220px');
    expect(JSON.parse(localStorage.getItem('hp-pet')!)).toMatchObject({ right: 120, bottom: 220 });
  });

  it('opens the Habit points page when clicked, but not after a drag', () => {
    const { el } = render();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const body = el.querySelector('.body')!;

    body.dispatchEvent(
      new PointerEvent('pointerdown', { button: 0, pointerId: 1, clientX: 500, clientY: 500 }),
    );
    window.dispatchEvent(
      new PointerEvent('pointerup', { pointerId: 1, clientX: 502, clientY: 501 }),
    );
    expect(navigate).toHaveBeenCalledWith('/streak');

    navigate.mockClear();
    body.dispatchEvent(
      new PointerEvent('pointerdown', { button: 0, pointerId: 2, clientX: 500, clientY: 500 }),
    );
    window.dispatchEvent(
      new PointerEvent('pointermove', { pointerId: 2, clientX: 450, clientY: 450 }),
    );
    window.dispatchEvent(
      new PointerEvent('pointerup', { pointerId: 2, clientX: 450, clientY: 450 }),
    );
    expect(navigate).not.toHaveBeenCalled();

    body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(navigate).toHaveBeenCalledWith('/streak');
  });
});

describe('HpPetFloat as an adult', () => {
  it('shows only its HP once fully grown', () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: DailyStreakStore,
          useValue: { streak: signal({ pointsToday: 5, dailyQuota: 5, totalPoints: 63 }) },
        },
        { provide: HpPetNameStore, useValue: { adopted: signal(true), name: signal('Mochi') } },
      ],
    });
    const fixture = TestBed.createComponent(HpPetFloat);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('.hp')?.textContent?.trim()).toBe(
      'Mochi · 63 HP',
    );
  });
});
