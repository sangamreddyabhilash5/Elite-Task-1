import { z } from 'zod';

export const PROJECT_STATUSES = [
  'planning',
  'in_progress',
  'in_review',
  'completed',
  'blocked',
] as const;

export const PROJECT_PRIORITIES = [
  'low',
  'medium',
  'high',
  'critical',
] as const;

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const objectIdParamSchema = z.object({
  id: z.string().regex(objectIdRegex, 'Invalid MongoDB ObjectId format.'),
});

export const createProjectSchema = z.object({
  projectCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^[A-Z]{2,6}-\d{2,6}$/,
      'projectCode must match pattern like PRJ-101.',
    ),
  name: z
    .string()
    .trim()
    .min(3, 'Project name must be at least 3 characters.')
    .max(80, 'Project name cannot exceed 80 characters.'),
  client: z
    .string()
    .trim()
    .min(2, 'Client must be at least 2 characters.')
    .max(60, 'Client cannot exceed 60 characters.'),
  status: z.enum(PROJECT_STATUSES).default('planning'),
  priority: z.enum(PROJECT_PRIORITIES).default('medium'),
  budget: z.coerce
    .number({ invalid_type_error: 'Budget must be a number.' })
    .min(500, 'Minimum budget is 500.')
    .max(10_000_000, 'Maximum budget is 10,000,000.'),
  progress: z.coerce
    .number({ invalid_type_error: 'Progress must be a number.' })
    .min(0, 'Progress must be between 0 and 100.')
    .max(100, 'Progress must be between 0 and 100.')
    .default(0),
  dueDate: z.coerce.date({
    errorMap: () => ({ message: 'Provide a valid ISO dueDate.' }),
  }),
  description: z
    .string()
    .trim()
    .max(300, 'Description cannot exceed 300 characters.')
    .optional(),
  owner: z
    .string()
    .regex(objectIdRegex, 'owner must be a valid MongoDB ObjectId.')
    .optional(),
});

export const updateProjectSchema = createProjectSchema
  .partial()
  .refine(
    (payload) => Object.keys(payload).length > 0,
    'At least one updatable field is required.',
  );

export const projectQuerySchema = z.object({
  search: z.string().trim().optional(),
  status: z.enum(PROJECT_STATUSES).optional(),
  priority: z.enum(PROJECT_PRIORITIES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type ProjectQueryInput = z.infer<typeof projectQuerySchema>;
