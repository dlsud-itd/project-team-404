import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const upsert = vi.hoisted(() => vi.fn());
const transactionRunner = vi.hoisted(() => vi.fn());
const transaction = vi.hoisted(() => ({
  userSetting: { findUnique: vi.fn(), upsert: vi.fn() },
  user: { findUnique: vi.fn() },
  userVacationPeriod: {
    create: vi.fn(),
    findFirst: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock('../../../../shared/db/prisma.client', () => ({
  prisma: { userSetting: { upsert }, $transaction: transactionRunner },
}));

import { updateSettings } from './update-settings.query';
import { DEFAULT_THEME_SETTINGS } from '../../types';
import { getOrCreateSettings } from './get-or-create-settings.query';

describe('updateSettings', () => {
  afterEach(() => vi.useRealTimers());

  beforeEach(() => {
    vi.clearAllMocks();
    transactionRunner.mockImplementation(
      (callback: (client: typeof transaction) => Promise<unknown>) =>
        callback(transaction)
    );
    transaction.userSetting.upsert.mockResolvedValue({ userId: 'user-1' });
    transaction.user.findUnique.mockResolvedValue({ timezone: 'UTC' });
  });

  it('creates defaults without marking the default theme as explicitly saved', async () => {
    await getOrCreateSettings('user-1');

    expect(upsert.mock.calls[0]?.[0]).toMatchObject({
      create: { theme: DEFAULT_THEME_SETTINGS, themeSaved: false },
    });
  });

  it('marks a theme saved only when a theme is included in the update', async () => {
    await updateSettings('user-1', { fontSize: 'large' });
    expect(upsert.mock.calls[0]?.[0]).toMatchObject({
      create: { themeSaved: false },
      update: { fontSize: 'large' },
    });
    expect(upsert.mock.calls[0]?.[0].update).not.toHaveProperty('themeSaved');

    await updateSettings('user-1', { theme: DEFAULT_THEME_SETTINGS });
    expect(upsert.mock.calls[1]?.[0]).toMatchObject({
      create: { themeSaved: true },
      update: { themeSaved: true },
    });
  });

  it('starts a persisted vacation period when Vacation Mode is enabled', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-02T12:00:00.000Z'));
    transaction.userSetting.findUnique.mockResolvedValue({
      vacationMode: false,
    });

    await updateSettings('user-1', { vacationMode: true });

    expect(transaction.userSetting.upsert).toHaveBeenCalled();
    expect(transaction.userVacationPeriod.create).toHaveBeenCalledWith({
      data: {
        userId: 'user-1',
        startedOn: new Date('2026-12-02T00:00:00.000Z'),
      },
    });
  });

  it('closes the active vacation period when Vacation Mode is disabled', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-02T12:00:00.000Z'));
    transaction.userSetting.findUnique.mockResolvedValue({
      vacationMode: true,
    });
    transaction.userVacationPeriod.findFirst.mockResolvedValue({
      id: 12,
      startedOn: new Date('2026-12-02T00:00:00.000Z'),
    });

    await updateSettings('user-1', { vacationMode: false });

    expect(transaction.userVacationPeriod.update).toHaveBeenCalledWith({
      where: { id: 12 },
      data: { endedOn: new Date('2026-12-03T00:00:00.000Z') },
    });
  });
});
