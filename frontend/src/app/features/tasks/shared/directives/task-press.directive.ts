import { DOCUMENT } from '@angular/common';
import { DestroyRef, Directive, ElementRef, NgZone, inject, input, output } from '@angular/core';

/** How long a task has to be held to start it. */
export const HOLD_MS = 500;
/** A pointer that moves further than this is a drag or a scroll, not a hold or tap. */
const MOVE_TOLERANCE_PX = 8;
/**
 * Elements inside a task that keep their own click behavior. A control that fills the task (the
 * timeline bar's title button) opts back in with `data-task-press`.
 */
const INTERACTIVE = 'input, button, select, textarea, label, [data-no-press]';

export interface TaskPressPoint {
  x: number;
  y: number;
}

/**
 * Pointer gestures on a task row, card or bar:
 * - right-click (or a tap on a touch screen) asks for the task actions menu, `taskMenu`
 * - holding still for HOLD_MS asks to start the task, `taskHold`
 *
 * Moving the pointer cancels a hold, so drag and drop and scrolling work as before. The click
 * that ends a hold or a touch tap is swallowed, so it doesn't also open the task.
 */
@Directive({
  selector: '[appTaskPress]',
  host: { class: 'task-press' },
})
export class TaskPressDirective {
  readonly taskPressDisabled = input(false);
  readonly taskMenu = output<TaskPressPoint>();
  readonly taskHold = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly document = inject(DOCUMENT);
  private readonly zone = inject(NgZone);

  private start: { x: number; y: number; type: string; id: number } | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** Swallow the click that ends a hold or a tap. */
  private swallowClick = false;
  /** The last pointer type, so a touch long-press's contextmenu event is not taken for a right-click. */
  private lastPointerType = 'mouse';

  constructor() {
    const listeners: [string, EventListener, AddEventListenerOptions?][] = [
      ['pointerdown', (event) => this.down(event as PointerEvent)],
      ['pointermove', (event) => this.move(event as PointerEvent), { passive: true }],
      ['pointerup', (event) => this.up(event as PointerEvent)],
      ['pointercancel', () => this.cancel()],
      ['pointerleave', (event) => this.leave(event as PointerEvent)],
      ['contextmenu', (event) => this.contextMenu(event as MouseEvent)],
      // Capture, so the swallowed click never reaches links or row handlers inside the task.
      ['click', (event) => this.click(event as MouseEvent), { capture: true }],
    ];
    // Moves and timers don't change any view state until a gesture is recognized.
    this.zone.runOutsideAngular(() => {
      for (const [type, listener, options] of listeners) {
        this.host.addEventListener(type, listener, options);
      }
    });
    inject(DestroyRef).onDestroy(() => {
      this.clearTimer();
      for (const [type, listener, options] of listeners) {
        this.host.removeEventListener(type, listener, options);
      }
    });
  }

  private down(event: PointerEvent): void {
    this.lastPointerType = event.pointerType;
    this.swallowClick = false;
    if (this.taskPressDisabled() || !event.isPrimary) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (this.fromInteractive(event)) return;

    this.start = {
      x: event.clientX,
      y: event.clientY,
      type: event.pointerType,
      id: event.pointerId,
    };
    this.clearTimer();
    this.timer = setTimeout(() => this.held(), HOLD_MS);
    this.host.classList.add('task-press--pressing');
  }

  private move(event: PointerEvent): void {
    if (!this.start || event.pointerId !== this.start.id) return;
    if (
      Math.abs(event.clientX - this.start.x) > MOVE_TOLERANCE_PX ||
      Math.abs(event.clientY - this.start.y) > MOVE_TOLERANCE_PX
    ) {
      this.cancel();
    }
  }

  private up(event: PointerEvent): void {
    const start = this.start;
    if (!start || event.pointerId !== start.id) return;
    const wasTap = this.timer !== null;
    this.cancel();
    // A touch tap opens the menu instead of the task; a mouse click keeps working as before.
    if (wasTap && start.type !== 'mouse') {
      this.swallowClick = true;
      this.zone.run(() => this.taskMenu.emit({ x: event.clientX, y: event.clientY }));
    }
  }

  private leave(event: PointerEvent): void {
    if (this.start && event.pointerType === 'mouse') this.cancel();
  }

  private held(): void {
    this.timer = null;
    this.start = null;
    this.swallowClick = true;
    this.host.classList.remove('task-press--pressing');
    this.flash();
    this.document.defaultView?.navigator.vibrate?.(10);
    this.zone.run(() => this.taskHold.emit());
  }

  private contextMenu(event: MouseEvent): void {
    if (this.taskPressDisabled()) return;
    const target = event.target as Element | null;
    if (target?.closest('input, textarea')) return;
    event.preventDefault();
    // On touch screens a long press also fires contextmenu; the hold handles that instead.
    if (this.lastPointerType !== 'mouse') return;
    this.cancel();
    this.zone.run(() => this.taskMenu.emit({ x: event.clientX, y: event.clientY }));
  }

  private click(event: MouseEvent): void {
    if (!this.swallowClick) return;
    this.swallowClick = false;
    event.preventDefault();
    event.stopPropagation();
  }

  private cancel(): void {
    this.clearTimer();
    this.start = null;
    this.host.classList.remove('task-press--pressing');
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  /** A short highlight confirming the hold worked. */
  private flash(): void {
    this.host.classList.remove('task-press--held');
    void this.host.offsetWidth;
    this.host.classList.add('task-press--held');
    setTimeout(() => this.host.classList.remove('task-press--held'), 600);
  }

  private fromInteractive(event: PointerEvent): boolean {
    const target = event.target as Element | null;
    const hit = target?.closest(INTERACTIVE);
    return (
      !!hit && hit !== this.host && this.host.contains(hit) && !hit.hasAttribute('data-task-press')
    );
  }
}
