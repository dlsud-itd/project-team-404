import { Injectable, computed, inject, signal } from '@angular/core';
import { SessionService } from '../../auth/session/session.service';
import { DailyStreakStore } from '../shared/state/daily-streak.store';
import { hpPetProgress } from './hp-pet-stage';

/** The longest name the pet can have. */
export const HP_PET_NAME_MAX = 20;

const STORAGE_PREFIX = 'hp-pet-name:';

/**
 * The HP Pet's name, given when the user adopts it and editable after. Kept in this browser
 * per user, like the floating pet's position, so it isn't shared between accounts on one device.
 */
@Injectable({ providedIn: 'root' })
export class HpPetNameStore {
  private readonly session = inject(SessionService);
  private readonly hp = inject(DailyStreakStore);
  /** Bumped on every save so `name` reads storage again. */
  private readonly version = signal(0);

  /** The pet's name, or null while it has none. */
  readonly name = computed<string | null>(() => {
    this.version();
    const key = this.key();
    if (!key) return null;
    try {
      return localStorage.getItem(key) || null;
    } catch {
      return null;
    }
  });

  /** Enough HP earned to adopt the pet: it's past the mystery stage. */
  readonly hatched = computed(
    () => hpPetProgress(this.hp.streak()?.totalPoints ?? 0).stage.id !== 'egg',
  );
  /** The user named it, so it's theirs: it floats on every page from then on. */
  readonly adopted = computed(() => this.hatched() && !!this.name());
  /** Ready to adopt but not named yet: the top bar points the user to it. */
  readonly canAdopt = computed(() => this.hatched() && !this.name());

  /** Saves the name, trimmed and cut to the maximum length. An empty name is not saved. */
  setName(name: string): boolean {
    const clean = name.trim().replace(/\s+/g, ' ').slice(0, HP_PET_NAME_MAX);
    const key = this.key();
    if (!clean || !key) return false;
    try {
      localStorage.setItem(key, clean);
    } catch {
      // Storage full or blocked: the name just won't be remembered.
      return false;
    }
    this.version.update((v) => v + 1);
    return true;
  }

  private key(): string | null {
    const id = this.session.currentUser()?.id;
    return id ? STORAGE_PREFIX + id : null;
  }
}
