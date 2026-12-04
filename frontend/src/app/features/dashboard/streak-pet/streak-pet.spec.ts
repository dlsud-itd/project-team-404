import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { SessionService } from '../../auth/session/session.service';
import { DailyStreakStore } from '../shared/state/daily-streak.store';
import { StreakPet } from './streak-pet';

describe('StreakPet (HP Pet card)', () => {
  let fixture: ComponentFixture<StreakPet>;

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  function render(totalPoints: number, petName?: string): HTMLElement {
    if (petName) localStorage.setItem('hp-pet-name:u-1', petName);
    TestBed.configureTestingModule({
      providers: [
        { provide: DailyStreakStore, useValue: { streak: signal({ totalPoints }) } },
        { provide: SessionService, useValue: { currentUser: signal({ id: 'u-1' }) } },
      ],
    });
    fixture = TestBed.createComponent(StreakPet);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const text = (el: HTMLElement, selector: string) =>
    el.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();

  function click(el: HTMLElement, selector: string): void {
    el.querySelector<HTMLButtonElement>(selector)!.click();
    fixture.detectChanges();
  }

  function submitName(el: HTMLElement, value: string): void {
    const input = el.querySelector<HTMLInputElement>('#hp-pet-name')!;
    input.value = value;
    el.querySelector<HTMLFormElement>('[role="dialog"] form')!.dispatchEvent(
      new Event('submit', { cancelable: true }),
    );
    fixture.detectChanges();
  }

  it('is a mystery silhouette under 10 HP, and says how much HP adopts it', () => {
    const el = render(4);

    // A silhouette until it's adopted; there is no GIF yet.
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('.pet app-hp-pet-silhouette')).toBeTruthy();
    expect(text(el, '.title')).toBe('A mystery HP Pet is waiting for you');
    expect(el.querySelector('.adopt')).toBeNull();
    expect(text(el, '.note')).toBe('Earn 6 more HP to adopt it.');
    expect(text(el, '.growth-label')).toBe('4 / 10 HP');
    expect(el.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('4');
  });

  it('adopts the pet in a popup: name it, and the silhouette turns into the baby', () => {
    const el = render(10);

    expect(text(el, '.title')).toBe('Your HP Pet is ready!');
    expect(text(el, '.pet-button .adopt')).toBe('Adopt');
    expect(el.querySelector('.pet img')).toBeNull();
    click(el, '.pet-button');

    const dialog = () => el.querySelector('[role="dialog"]');
    expect(dialog()).toBeTruthy();
    expect(text(el, '#hp-pet-dialog-title')).toBe('Adopt your HP Pet');
    expect(dialog()!.querySelector('app-hp-pet-silhouette')).toBeTruthy();
    expect(dialog()!.querySelector('img')).toBeNull();

    // A blank name isn't saved.
    submitName(el, '   ');
    expect(dialog()!.querySelector('form')).toBeTruthy();

    submitName(el, '  Mochi  ');
    expect(localStorage.getItem('hp-pet-name:u-1')).toBe('Mochi');
    // The reveal: the baby appears in the popup, and the popup says hello.
    expect(dialog()!.querySelector('.stage.revealing img')?.getAttribute('src')).toBe(
      '/pet/baby.gif',
    );
    expect(text(el, '#hp-pet-dialog-title')).toBe('Say hi to Mochi!');

    click(el, '.done');
    expect(dialog()).toBeNull();
    expect(el.querySelector('.pet img')?.getAttribute('src')).toBe('/pet/baby.gif');
    expect(text(el, '.title')).toBe('You adopted Mochi, a baby HP Pet');
    expect(text(el, '.note')).toBe('Earn 15 more HP to grow it into a teen.');
  });

  it('renames the pet in the same popup, and Cancel keeps the old name', () => {
    const el = render(30, 'Mochi');
    expect(text(el, '.title')).toBe('Mochi is a teen');
    expect(text(el, '.note')).toBe('Earn 20 more HP to grow it into an adult.');

    click(el, '.edit-name');
    expect(text(el, '#hp-pet-dialog-title')).toBe('Rename your HP Pet');
    expect(el.querySelector<HTMLInputElement>('#hp-pet-name')!.value).toBe('Mochi');
    click(el, '[role="dialog"] .secondary');
    expect(el.querySelector('[role="dialog"]')).toBeNull();
    expect(text(el, '.title')).toBe('Mochi is a teen');

    click(el, '.edit-name');
    submitName(el, 'Biscuit');
    expect(el.querySelector('[role="dialog"]')).toBeNull();
    expect(text(el, '.title')).toBe('Biscuit is a teen');
  });

  it('reaches its final form at 50 HP', () => {
    const el = render(50, 'Mochi');

    expect(el.querySelector('img')?.getAttribute('src')).toBe('/pet/adult.gif');
    expect(text(el, '.title')).toBe('Mochi is fully grown');
    expect(el.querySelector('[role="progressbar"]')).toBeNull();
    expect(el.querySelectorAll('.stages .reached')).toHaveLength(4);
    expect(el.querySelector('.stages [aria-current="step"]')?.textContent).toContain('Adult');
  });
});
