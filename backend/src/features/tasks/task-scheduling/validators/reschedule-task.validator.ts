import { z } from 'zod';

/** Either a new YYYY-MM-DD date, or { postpone: true } for a repeating task's next occurrence. */
export const rescheduleTaskValidator = z.union([
  z
    .object({
      date: z
        .string()
        .trim()
        .regex(/^\d{4}-\d{2}-\d{2}$/),
    })
    .strict(),
  z.object({ postpone: z.literal(true) }).strict(),
]);
