import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';

/**
 * Floating "Back to top" button. It appears once the page, or `scroller` when one is given, is
 * scrolled two screens down and sends keyboard focus to `focusTarget` after scrolling, so keyboard
 * users land at the top too.
 */
@Component({
  selector: 'app-back-to-top',
  template: `
    @if (visible()) {
      <button
        type="button"
        class="to-top"
        aria-label="Back to top"
        animate.enter="to-top-enter"
        animate.leave="to-top-leave"
        (click)="scrollToTop()"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 19V5M5 12l7-7 7 7" />
        </svg>
      </button>
    }
  `,
  styles: `
    .to-top {
      position: fixed;
      right: 1rem;
      bottom: 1rem;
      z-index: 30;
      display: grid;
      place-items: center;
      width: var(--btn-height);
      height: var(--btn-height);
      padding: 0;
      border: 1px solid var(--divider);
      border-radius: var(--btn-radius);
      background: var(--theme-surface);
      color: var(--ink);
      box-shadow: var(--elevation-1);
      cursor: pointer;
      transition: background-color var(--duration-fast) var(--ease-out);
      &:hover {
        background: color-mix(in srgb, var(--theme-surface), var(--theme-text) 6%);
      }
      &:focus-visible {
        outline: 2px solid var(--theme-primary);
        outline-offset: 2px;
      }
      svg {
        width: 1.125rem;
        height: 1.125rem;
        fill: none;
        stroke: currentColor;
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      @media (pointer: coarse) {
        width: 2.75rem;
        height: 2.75rem;
      }
    }
    @keyframes to-top-in {
      from {
        opacity: 0;
        translate: 0 6px;
      }
    }
    @keyframes to-top-out {
      to {
        opacity: 0;
        translate: 0 6px;
      }
    }
    .to-top-enter {
      animation: to-top-in var(--duration-fast) var(--ease-out);
    }
    .to-top-leave {
      animation: to-top-out var(--duration-fast) var(--ease-out) forwards;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BackToTop {
  /** Id of the element that receives focus after scrolling up (e.g. the page heading). */
  readonly focusTarget = input<string>();
  /** A box that scrolls on its own, for a page whose header stays put; the window otherwise. */
  readonly scroller = input<HTMLElement | null>(null);

  protected readonly visible = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    // A reload can land mid-page, so check once before the first scroll.
    this.update();
    // Whatever scrolls the page (the window, or a page area under a fixed top bar) counts.
    // Element scroll events don't bubble, so they are caught on the way down from the window.
    const onScroll = () => this.update();
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    inject(DestroyRef).onDestroy(() =>
      window.removeEventListener('scroll', onScroll, { capture: true }),
    );
    effect((onCleanup) => {
      const box = this.scroller();
      if (!box) return;
      const listener = () => this.update();
      box.addEventListener('scroll', listener, { passive: true });
      this.update();
      onCleanup(() => box.removeEventListener('scroll', listener));
    });
  }

  protected update(): void {
    this.visible.set(
      this.scrollingBoxes().some((box) => box.scrollTop > box.clientHeight * 2) ||
        window.scrollY > window.innerHeight * 2,
    );
  }

  /** The given box and every box around this button that can scroll. */
  private scrollingBoxes(): HTMLElement[] {
    const boxes: HTMLElement[] = [];
    const box = this.scroller();
    if (box) boxes.push(box);
    for (let el = this.host.parentElement; el; el = el.parentElement) {
      if (el.scrollHeight > el.clientHeight && el.scrollTop > 0) boxes.push(el);
    }
    return boxes;
  }

  protected scrollToTop(): void {
    // matchMedia is missing in some environments (e.g. jsdom); then just jump.
    const reduceMotion =
      typeof window.matchMedia !== 'function' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const behavior = reduceMotion ? 'auto' : 'smooth';
    for (const box of this.scrollingBoxes()) box.scrollTo({ top: 0, behavior });
    window.scrollTo({ top: 0, behavior });
    const id = this.focusTarget();
    if (id) document.getElementById(id)?.focus({ preventScroll: true });
  }
}
