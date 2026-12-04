import { DestroyRef, Injectable, inject } from '@angular/core';

export const TOKEN_STORAGE_KEY = 'habittracker.token';
/** The channel open tabs use to share one sign-in. */
export const SESSION_CHANNEL = 'habittracker.session';
/** How long a new tab waits for another tab to hand over the sign-in. */
const HANDOVER_WAIT_MS = 300;

type SessionMessage =
  | { type: 'request' }
  | { type: 'token'; token: string }
  | { type: 'login'; token: string; remember: boolean }
  | { type: 'logout' };

/**
 * Keeps only the session token: in localStorage when the user asks to stay logged in on this
 * device, otherwise in sessionStorage (cleared when the last tab closes). Storage can be
 * unavailable (private mode, blocked site data, server rendering), so every access is guarded.
 *
 * Open tabs share one sign-in over a BroadcastChannel: a new tab asks the others for the token,
 * so a pasted link opens signed in as the same user; signing in or out in one tab does the same
 * in every other, so two tabs are never signed in as different users.
 */
@Injectable({ providedIn: 'root' })
export class TokenStorageService {
  private readonly channel = openChannel();

  constructor() {
    this.channel?.addEventListener('message', (event: MessageEvent<SessionMessage>) =>
      this.onMessage(event.data),
    );
    // Closed with the app, so a torn-down app (or test) never answers for a newer one.
    inject(DestroyRef).onDestroy(() => this.channel?.close());
  }

  get(): string | null {
    try {
      return sessionStorage.getItem(TOKEN_STORAGE_KEY) ?? localStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  save(token: string, remember: boolean): void {
    this.store(token, remember);
    this.post({ type: 'login', token, remember });
  }

  clear(): void {
    this.removeAll();
    this.post({ type: 'logout' });
  }

  /**
   * For a tab opened without a token of its own: asks the open tabs for theirs and keeps it for
   * this tab. Resolves with null when no tab answers in time, or tabs can't talk.
   */
  requestFromOtherTabs(): Promise<string | null> {
    const channel = this.channel;
    if (!channel) return Promise.resolve(null);
    return new Promise((resolve) => {
      const timer = setTimeout(() => finish(null), HANDOVER_WAIT_MS);
      const listener = (event: MessageEvent<SessionMessage>) => {
        if (event.data?.type === 'token') finish(event.data.token);
      };
      const finish = (token: string | null) => {
        clearTimeout(timer);
        channel.removeEventListener('message', listener);
        if (token) this.store(token, false);
        resolve(token);
      };
      channel.addEventListener('message', listener);
      this.post({ type: 'request' });
    });
  }

  private onMessage(message: SessionMessage | undefined): void {
    switch (message?.type) {
      case 'request': {
        // Only a tab-only token needs handing over; a remembered one is already shared.
        const token = this.sessionToken();
        if (token) this.post({ type: 'token', token });
        return;
      }
      case 'login':
        if (message.token === this.get()) return;
        this.store(message.token, message.remember);
        // Reload so this tab shows the user who just signed in, not the one it had.
        location.reload();
        return;
      case 'logout':
        if (!this.get()) return;
        this.removeAll();
        location.reload();
        return;
    }
  }

  private store(token: string, remember: boolean): void {
    this.removeAll();
    try {
      (remember ? localStorage : sessionStorage).setItem(TOKEN_STORAGE_KEY, token);
    } catch {
      // The login still succeeds; the session just won't survive a reload.
    }
  }

  private sessionToken(): string | null {
    try {
      return sessionStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  private removeAll(): void {
    try {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
      // Nothing could have been stored either.
    }
  }

  private post(message: SessionMessage): void {
    try {
      this.channel?.postMessage(message);
    } catch {
      // A closed channel: other tabs just won't hear about it.
    }
  }
}

/** Null where tabs can't talk: server rendering, old browsers, or a test environment. */
function openChannel(): BroadcastChannel | null {
  try {
    return typeof window !== 'undefined' && typeof window.BroadcastChannel === 'function'
      ? new window.BroadcastChannel(SESSION_CHANNEL)
      : null;
  } catch {
    return null;
  }
}
