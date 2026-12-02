import { z } from 'zod';

export const reorderLabelsValidator = z
  .object({
    labelIds: z.array(z.coerce.number().int().positive()).min(1),
  })
  .strict();
