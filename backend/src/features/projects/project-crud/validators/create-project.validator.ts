import { z } from 'zod';

const projectName = z.string().trim().min(1).max(150);
const projectDescription = z.string().max(500).nullable();
const projectColor = z
  .string()
  .regex(/^#[\da-fA-F]{6}$/)
  .nullable();
// The id of a built-in project icon. The frontend owns the list, so only the format is checked.
const projectIcon = z
  .string()
  .regex(/^[a-z0-9-]{1,32}$/)
  .nullable();

export const createProjectValidator = z
  .object({
    name: projectName,
    description: projectDescription.optional(),
    color: projectColor.optional(),
    icon: projectIcon.optional(),
  })
  .strict();
