import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME_SETTINGS } from '../types';
import { updateSettingsValidator } from './update-settings.validator';

describe('updateSettingsValidator theme', () => {
  it('accepts a complete theme palette', () => {
    expect(
      updateSettingsValidator.safeParse({ theme: DEFAULT_THEME_SETTINGS })
        .success
    ).toBe(true);
  });

  it('rejects invalid colors and presets from another color mode', () => {
    expect(
      updateSettingsValidator.safeParse({
        theme: {
          ...DEFAULT_THEME_SETTINGS,
          colors: { ...DEFAULT_THEME_SETTINGS.colors, primary: 'orange' },
        },
      }).success
    ).toBe(false);

    expect(
      updateSettingsValidator.safeParse({
        theme: { ...DEFAULT_THEME_SETTINGS, preset: 'midnight' },
      }).success
    ).toBe(false);
  });
});

describe('updateSettingsValidator default project and dashboard sort', () => {
  it('accepts a project id, or null to go back to the Inbox', () => {
    expect(
      updateSettingsValidator.safeParse({ defaultProjectId: 12 }).success
    ).toBe(true);
    expect(
      updateSettingsValidator.safeParse({ defaultProjectId: null }).success
    ).toBe(true);
    expect(
      updateSettingsValidator.safeParse({ defaultProjectId: 0 }).success
    ).toBe(false);
  });

  describe('updateSettingsValidator streak pauses', () => {
    it('accepts Vacation Mode and unique ISO weekdays for days off', () => {
      expect(
        updateSettingsValidator.safeParse({
          vacationMode: true,
          daysOff: [6, 7],
        }).success
      ).toBe(true);
    });

    it('rejects invalid and duplicate days off', () => {
      expect(updateSettingsValidator.safeParse({ daysOff: [0] }).success).toBe(
        false
      );
      expect(
        updateSettingsValidator.safeParse({ daysOff: [1, 1] }).success
      ).toBe(false);
    });

    it('accepts an empty days-off list to clear the preference', () => {
      expect(updateSettingsValidator.safeParse({ daysOff: [] }).success).toBe(
        true
      );
    });
  });

  it('accepts only the known dashboard sorts', () => {
    for (const sort of [
      'custom',
      'name-asc',
      'recent',
      'recent-asc',
      'created-asc',
    ]) {
      expect(
        updateSettingsValidator.safeParse({ dashboardProjectSort: sort })
          .success
      ).toBe(true);
    }
    expect(
      updateSettingsValidator.safeParse({ dashboardProjectSort: 'random' })
        .success
    ).toBe(false);
  });

  it('pairs the new Paper and Graphite presets with their modes', () => {
    expect(DEFAULT_THEME_SETTINGS.preset).toBe('paper');
    expect(
      updateSettingsValidator.safeParse({
        theme: { ...DEFAULT_THEME_SETTINGS, preset: 'graphite' },
      }).success
    ).toBe(false);
    expect(
      updateSettingsValidator.safeParse({
        theme: { ...DEFAULT_THEME_SETTINGS, mode: 'dark', preset: 'graphite' },
      }).success
    ).toBe(true);
  });
});

describe('updateSettingsValidator task limits', () => {
  it('accepts each dashboard widget limit and the Table view limit', () => {
    expect(
      updateSettingsValidator.safeParse({
        todayTaskLimit: 20,
        upcomingTaskLimit: 20,
        overdueTaskLimit: 20,
        tableTaskLimit: 50,
      }).success
    ).toBe(true);
  });

  it('has no upper cap on task limits', () => {
    expect(
      updateSettingsValidator.safeParse({
        todayTaskLimit: 500,
        upcomingTaskLimit: 500,
        overdueTaskLimit: 500,
        listTaskLimit: 1000,
        tableTaskLimit: 1000,
        boardTaskLimit: 250,
        timelineTaskLimit: 400,
      }).success
    ).toBe(true);
  });

  it('still needs at least one task, as a whole number', () => {
    expect(
      updateSettingsValidator.safeParse({ todayTaskLimit: 0 }).success
    ).toBe(false);
    expect(
      updateSettingsValidator.safeParse({ tableTaskLimit: 2.5 }).success
    ).toBe(false);
  });
});
