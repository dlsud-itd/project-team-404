import { z } from 'zod';

export const overdueQueryValidator = z
  .object({
    asOf: z.string().datetime().optional(),
  })
  .strict();
