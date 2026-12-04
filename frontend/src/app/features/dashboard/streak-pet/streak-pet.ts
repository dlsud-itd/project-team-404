import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DailyStreakStore } from '../shared/state/daily-streak.store';
import { HP_PET_STAGES, hpPetProgress } from './hp-pet-stage';

/**
 * The HP Pet card on the Habit points page: the pet in its stage (egg, baby, teen, adult) from
 * all the HP earned, how much more HP it needs to grow, and the four stages. An egg drawing
 * stands in for a stage GIF not added yet.
 */
@Component({
  selector: 'app-streak-pet',
  templateUrl: './streak-pet.html',
  styleUrl: './streak-pet.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StreakPet {
  private readonly hp = inject(DailyStreakStore);

  protected readonly stages = HP_PET_STAGES;
  protected readonly totalHp = computed(() => this.hp.streak()?.totalPoints ?? 0);
  protected readonly pet = computed(() => hpPetProgress(this.totalHp()));
  /** The GIF that failed to load, if any. */
  protected readonly gifFailed = signal<string | null>(null);
}
