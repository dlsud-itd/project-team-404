import { prisma } from '../../../../../shared/db/prisma.client';

export async function getDefaultProjectId(
  userId: string
): Promise<number | null> {
  const settings = await prisma.userSetting.findUnique({
    where: { userId },
    select: { defaultProjectId: true },
  });
  return settings?.defaultProjectId ?? null;
}
