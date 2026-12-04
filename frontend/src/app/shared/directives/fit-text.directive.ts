import {
  DestroyRef,
  Directive,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
} from '@angular/core';

/** Font sizes to try, as shares of the element's own size, largest first. */
const STEPS = [1, 0.88, 0.76, 0.66, 0.58, 0.5];

/**
 * Keeps one line of text at its full size while it fits, and steps the font down only when it
 * would not, e.g. a long project name on a small screen or beside an open sidebar. Text still too
 * long at the smallest step is cut by the element's own ellipsis.
 *
 * The element should be `white-space: nowrap; overflow: hidden; min-width: 0`. Its parent should
 * keep a fixed height, so a smaller font never moves what sits below.
 */
@Directive({ selector: '[appFitText]' })
export class FitText {
  /** The text shown; fitting runs again whenever it changes. */
  readonly appFitText = input<string>('');

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    effect(() => {
      this.appFitText();
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => this.fit());
    });

    // Re-fit when the space changes: window, zoom, sidebar opening or closing.
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const parent = this.el.parentElement;
      if (!parent || typeof ResizeObserver !== 'function') return;
      const observer = new ResizeObserver(() => this.fit());
      observer.observe(parent);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  private fit(): void {
    const el = this.el;
    el.style.fontSize = '';
    if (el.clientWidth === 0 || el.scrollWidth <= el.clientWidth) return;

    const base = parseFloat(getComputedStyle(el).fontSize);
    if (!base) return;
    for (const step of STEPS.slice(1)) {
      el.style.fontSize = `${base * step}px`;
      if (el.scrollWidth <= el.clientWidth) return;
    }
  }
}
