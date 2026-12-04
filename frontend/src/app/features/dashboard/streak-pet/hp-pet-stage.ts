/** The HP Pet's life stages, from the habit points (HP) earned in all. */
export type HpPetStageId = 'egg' | 'baby' | 'teen' | 'adult';

export interface HpPetStage {
  id: HpPetStageId;
  name: string;
  /** The HP it takes to reach this stage. */
  minHp: number;
  /** The stage's GIF in frontend/public/pet/, or null for the mystery stage (a silhouette). */
  gif: string | null;
}

/**
 * The stages in order. A mystery until 10 HP, when the pet is adopted as a baby; it grows into a
 * teen at 25 HP and reaches its final, adult form at 50 HP.
 */
export const HP_PET_STAGES: readonly HpPetStage[] = [
  // Before adoption it's a mystery silhouette (no GIF); the other stages use GIFs from
  // frontend/public/pet/.
  { id: 'egg', name: 'Mystery', minHp: 0, gif: null },
  { id: 'baby', name: 'Baby', minHp: 10, gif: '/pet/baby.gif' },
  { id: 'teen', name: 'Teen', minHp: 25, gif: '/pet/teen.gif' },
  { id: 'adult', name: 'Adult', minHp: 50, gif: '/pet/adult.gif' },
];

export interface HpPetProgress {
  stage: HpPetStage;
  /** The stage it grows into next, or null once it's an adult. */
  next: HpPetStage | null;
  /** HP still needed to reach the next stage; 0 once it's an adult. */
  hpToNext: number;
  /** How far through this stage, 0 to 1; 1 once it's an adult. */
  progress: number;
}

/** Where the pet is for this many HP earned in all. */
export function hpPetProgress(totalHp: number): HpPetProgress {
  const hp = Math.max(0, Math.floor(totalHp));
  let index = 0;
  while (index + 1 < HP_PET_STAGES.length && hp >= HP_PET_STAGES[index + 1].minHp) index++;
  const stage = HP_PET_STAGES[index];
  const next = HP_PET_STAGES[index + 1] ?? null;
  if (!next) return { stage, next, hpToNext: 0, progress: 1 };
  return {
    stage,
    next,
    hpToNext: next.minHp - hp,
    progress: (hp - stage.minHp) / (next.minHp - stage.minHp),
  };
}
