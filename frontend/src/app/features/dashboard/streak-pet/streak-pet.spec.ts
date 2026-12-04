import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DailyStreakStore } from '../shared/state/daily-streak.store';
import { StreakPet } from './streak-pet';

describe('StreakPet (HP Pet card)', () => {
  function render(totalPoints: number): HTMLElement {
    TestBed.configureTestingModule({
      providers: [{ provide: DailyStreakStore, useValue: { streak: signal({ totalPoints }) } }],
    });
    const fixture = TestBed.createComponent(StreakPet);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const text = (el: HTMLElement, selector: string) =>
    el.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();

  it('is an egg under 10 HP, and says how much HP adopts it', () => {
    const el = render(4);

    // The egg is the SVG drawing; there is no egg GIF.
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('.pet svg .egg')).toBeTruthy();
    expect(text(el, '.title')).toBe('Your HP Pet is still an egg');
    expect(text(el, '.note')).toBe('Earn 6 more HP to adopt it.');
    expect(text(el, '.growth-label')).toBe('4 / 10 HP');
    expect(el.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('4');
  });

  it('is a baby from 10 HP and a teen from 25', () => {
    const baby = render(10);
    expect(baby.querySelector('img')?.getAttribute('src')).toBe('/pet/baby.gif');
    expect(text(baby, '.title')).toBe('You adopted a baby HP Pet');
    expect(text(baby, '.note')).toBe('Earn 15 more HP to grow it into a teen.');

    TestBed.resetTestingModule();
    const teen = render(30);
    expect(text(teen, '.title')).toBe('Your HP Pet is a teen');
    expect(text(teen, '.note')).toBe('Earn 20 more HP to grow it into an adult.');
  });

  it('reaches its final form at 50 HP', () => {
    const el = render(50);

    expect(el.querySelector('img')?.getAttribute('src')).toBe('/pet/adult.gif');
    expect(text(el, '.title')).toBe('Your HP Pet is fully grown');
    expect(el.querySelector('[role="progressbar"]')).toBeNull();
    expect(el.querySelectorAll('.stages .reached')).toHaveLength(4);
    expect(el.querySelector('.stages [aria-current="step"]')?.textContent).toContain('Adult');
  });
});
