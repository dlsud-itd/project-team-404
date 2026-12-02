import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BackToTop } from './back-to-top';

@Component({
  imports: [BackToTop],
  template: `<h2 id="top-heading" tabindex="-1">Top</h2>
    <app-back-to-top focusTarget="top-heading" />`,
})
class Host {}

describe('BackToTop', () => {
  const scrollTo = (y: number) => {
    Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
    window.dispatchEvent(new Event('scroll'));
  };

  function setup() {
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });
    scrollTo(0);
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const button = () =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.to-top');
    return { fixture, button };
  }

  afterEach(() => {
    vi.restoreAllMocks();
    scrollTo(0);
  });

  it('stays hidden near the top', () => {
    const { fixture, button } = setup();
    scrollTo(1000);
    fixture.detectChanges();
    expect(button()).toBeNull();
  });

  it('appears after scrolling two screens down', () => {
    const { fixture, button } = setup();
    scrollTo(1700);
    fixture.detectChanges();
    expect(button()?.getAttribute('aria-label')).toBe('Back to top');
  });

  it('scrolls to the top and focuses the target', () => {
    const { fixture, button } = setup();
    const spy = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    scrollTo(1700);
    fixture.detectChanges();
    button()!.click();
    expect(spy).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
    expect(document.activeElement?.id).toBe('top-heading');
  });
});
