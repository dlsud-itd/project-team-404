import { prisma } from '../../../../shared/db/prisma.client';
import { DEFAULT_THEME_SETTINGS, type UpdateSettingsInput } from '../../types';
import {
  addDays,
  localDateString,
} from '../../../tasks/task-streaks/streak.util';

export async function updateSettings(
  userId: string,
  input: UpdateSettingsInput
) {
  const upsertInput = {
    where: { userId },
    create: {
      userId,
      dashboardTaskLimit: input.dashboardTaskLimit ?? 5,
      dashboardProjectLimit: input.dashboardProjectLimit ?? 5,
      todayTaskLimit: input.todayTaskLimit ?? 20,
      upcomingTaskLimit: input.upcomingTaskLimit ?? 20,
      overdueTaskLimit: input.overdueTaskLimit ?? 20,
      listTaskLimit: input.listTaskLimit ?? 50,
      tableTaskLimit: input.tableTaskLimit ?? 50,
      boardTaskLimit: input.boardTaskLimit ?? 20,
      timelineTaskLimit: input.timelineTaskLimit ?? 10,
      fontSize: input.fontSize ?? 'medium',
      fontFamily: input.fontFamily ?? 'system',
      theme: input.theme ?? DEFAULT_THEME_SETTINGS,
      themeSaved: input.theme !== undefined,
      defaultProjectId: input.defaultProjectId ?? null,
      dashboardProjectSort: input.dashboardProjectSort ?? 'custom',
      vacationMode: input.vacationMode ?? false,
      daysOff: input.daysOff ?? [],
    },
    update: {
      ...(input.dashboardTaskLimit !== undefined
        ? { dashboardTaskLimit: input.dashboardTaskLimit }
        : {}),
      ...(input.dashboardProjectLimit !== undefined
        ? { dashboardProjectLimit: input.dashboardProjectLimit }
        : {}),
      ...(input.todayTaskLimit !== undefined
        ? { todayTaskLimit: input.todayTaskLimit }
        : {}),
      ...(input.upcomingTaskLimit !== undefined
        ? { upcomingTaskLimit: input.upcomingTaskLimit }
        : {}),
      ...(input.overdueTaskLimit !== undefined
        ? { overdueTaskLimit: input.overdueTaskLimit }
        : {}),
      ...(input.listTaskLimit !== undefined
        ? { listTaskLimit: input.listTaskLimit }
        : {}),
      ...(input.tableTaskLimit !== undefined
        ? { tableTaskLimit: input.tableTaskLimit }
        : {}),
      ...(input.boardTaskLimit !== undefined
        ? { boardTaskLimit: input.boardTaskLimit }
        : {}),
      ...(input.timelineTaskLimit !== undefined
        ? { timelineTaskLimit: input.timelineTaskLimit }
        : {}),
      ...(input.fontSize !== undefined ? { fontSize: input.fontSize } : {}),
      ...(input.fontFamily !== undefined
        ? { fontFamily: input.fontFamily }
        : {}),
      ...(input.theme !== undefined
        ? { theme: input.theme, themeSaved: true }
        : {}),
      ...(input.defaultProjectId !== undefined
        ? { defaultProjectId: input.defaultProjectId }
        : {}),
      ...(input.dashboardProjectSort !== undefined
        ? { dashboardProjectSort: input.dashboardProjectSort }
        : {}),
      ...(input.vacationMode !== undefined
        ? { vacationMode: input.vacationMode }
        : {}),
      ...(input.daysOff !== undefined ? { daysOff: input.daysOff } : {}),
    },
  };

  if (input.vacationMode === undefined) {
    return prisma.userSetting.upsert(upsertInput);
  }

  return prisma.$transaction(async (transaction) => {
    const previous = await transaction.userSetting.findUnique({
      where: { userId },
      select: { vacationMode: true },
    });
    const settings = await transaction.userSetting.upsert(upsertInput);
    if ((previous?.vacationMode ?? false) === input.vacationMode)
      return settings;

    const owner = await transaction.user.findUnique({
      where: { id: userId },
      select: { timezone: true },
    });
    const today = localDateString(owner?.timezone ?? 'UTC');
    if (input.vacationMode) {
      await transaction.userVacationPeriod.create({
        data: { userId, startedOn: dateValue(today) },
      });
    } else {
      const active = await transaction.userVacationPeriod.findFirst({
        where: { userId, endedOn: null },
        orderBy: { startedOn: 'desc' },
      });
      if (active) {
        const start = active.startedOn.toISOString().slice(0, 10);
        const endedOn = today <= start ? addDays(start, 1) : today;
        await transaction.userVacationPeriod.update({
          where: { id: active.id },
          data: { endedOn: dateValue(endedOn) },
        });
      }
    }
    return settings;
  });
}

function dateValue(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}
