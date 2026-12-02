import { prisma } from '../../../../../shared/db/prisma.client';

export async function createUserProfile(input: {
  userId: string;
  username: string;
  email: string;
  timezone: string;
}): Promise<void> {
  await prisma.user.create({
    data: {
      id: input.userId,
      username: input.username,
      email: input.email,
      timezone: input.timezone,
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
          { name: 'Done', category: 'complete', isDefault: true, sortOrder: 2 },
        ],
      },
    },
  });
}
