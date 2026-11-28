import { beforeEach, describe, expect, it, vi } from 'vitest';

const upsert = vi.hoisted(() => vi.fn());

vi.mock('../../../../shared/db/prisma.client', () => ({
  prisma: { userSetting: { upsert } },
}));

import { updateSettings } from './update-settings.query';
import { DEFAULT_THEME_SETTINGS } from '../../types';
import { getOrCreateSettings } from './get-or-create-settings.query';

describe('updateSettings', () => {
  beforeEach(() => vi.clearAllMocks());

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
});
