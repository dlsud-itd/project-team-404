import { Component, DestroyRef, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ToastOutlet } from './shared/components/toast-outlet/toast-outlet';
import { showScrollbarsWhileScrolling } from './shared/utils/scrollbars-while-scrolling';

@Component({
  imports: [RouterOutlet, ToastOutlet],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  protected readonly title = signal('frontend');

  constructor() {
    // Scrollbars stay hidden until their box is scrolled (see styles.scss).
    if (typeof document !== 'undefined') {
      inject(DestroyRef).onDestroy(showScrollbarsWhileScrolling(document));
    }
  }
}
