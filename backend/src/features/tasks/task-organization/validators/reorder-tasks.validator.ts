import { z } from 'zod';

export const reorderTasksValidator = z
  .object({
    projectId: z.number().int().positive().nullable(),
    taskIds: z.array(z.number().int().positive()).min(1).max(500),
    scope: z.enum(['project', 'all']).optional(),
  })
  .strict()
  .refine((data) => data.scope !== 'all' || data.projectId === null, {
    path: ['projectId'],
    message: 'Global task order must not specify a project',
  })
  .refine((data) => new Set(data.taskIds).size === data.taskIds.length, {
    path: ['taskIds'],
    message: 'Task IDs must be unique',
  });
