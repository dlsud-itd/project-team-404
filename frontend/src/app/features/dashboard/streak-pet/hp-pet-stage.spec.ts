import { hpPetProgress } from './hp-pet-stage';

describe('hpPetProgress', () => {
  it.each([
    [0, 'egg'],
    [9, 'egg'],
    [10, 'baby'],
    [24, 'baby'],
    [25, 'teen'],
    [49, 'teen'],
    [50, 'adult'],
    [500, 'adult'],
  ])('is at %i HP a %s', (hp, stage) => {
    expect(hpPetProgress(hp).stage.id).toBe(stage);
  });

  it('counts the HP left to the next stage and how far through this one', () => {
    expect(hpPetProgress(4)).toMatchObject({ hpToNext: 6, progress: 0.4 });
    expect(hpPetProgress(10)).toMatchObject({ hpToNext: 15, progress: 0 });
    expect(hpPetProgress(40).next?.id).toBe('adult');
  });

  it('has nothing left to grow into as an adult', () => {
    expect(hpPetProgress(60)).toMatchObject({ next: null, hpToNext: 0, progress: 1 });
  });
});
