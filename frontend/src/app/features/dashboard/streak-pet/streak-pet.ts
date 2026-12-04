import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DailyStreakStore } from '../shared/state/daily-streak.store';
import { HpPetAdoptDialog } from './hp-pet-adopt-dialog';
import { HpPetNameStore } from './hp-pet-name.store';
import { HpPetSilhouette } from './hp-pet-silhouette';
import { HP_PET_STAGES, hpPetProgress } from './hp-pet-stage';

/**
 * The HP Pet card on the Habit points page: the pet in its stage (mystery, baby, teen, adult)
 * from all the HP earned, how much more HP it needs to grow, and the four stages. Until the
 * user adopts it it's a mystery silhouette; clicking it (its Adopt pill) opens a popup to
 * name it, and Edit name renames it in the same popup.
 */
@Component({
  selector: 'app-streak-pet',
  imports: [NgTemplateOutlet, HpPetSilhouette, HpPetAdoptDialog],
  templateUrl: './streak-pet.html',
  styleUrl: './streak-pet.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StreakPet {
  private readonly hp = inject(DailyStreakStore);
  private readonly names = inject(HpPetNameStore);

  protected readonly stages = HP_PET_STAGES;
  protected readonly totalHp = computed(() => this.hp.streak()?.totalPoints ?? 0);
  protected readonly pet = computed(() => hpPetProgress(this.totalHp()));
  protected readonly name = this.names.name;
  protected readonly adopted = this.names.adopted;
  protected readonly canAdopt = this.names.canAdopt;
  /** The GIF that failed to load, if any. */
  protected readonly gifFailed = signal<string | null>(null);
  /** The naming popup, while open: adopting the pet or renaming it. */
  protected readonly dialog = signal<'adopt' | 'rename' | null>(null);
}
