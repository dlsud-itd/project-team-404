import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock('../../../../../shared/db/prisma.client', () => ({
  prisma: { user: { create: mocks.create } },
}));

import { createUserProfile } from './create-user-profile.query';

describe('createUserProfile', () => {
  it('creates the three default task statuses for a new user', async () => {
    await createUserProfile({
      userId: 'user-123',
      username: 'test-user',
      email: 'test@example.com',
      timezone: 'UTC',
    });

    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          taskStatuses: {
            create: [
              {
                name: 'Not started',
                category: 'todo',
                isDefault: true,
                sortOrder: 0,
              },
              {
                name: 'In progress',
                category: 'in_progress',
                isDefault: true,
                sortOrder: 1,
              },
              {
                name: 'Done',
                category: 'complete',
                isDefault: true,
                sortOrder: 2,
              },
            ],
          },
        }),
      })
    );
  });
});
