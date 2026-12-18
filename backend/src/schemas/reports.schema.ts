import { z } from 'zod';

const isoDateOrDatetime = z
  .string()
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Must be a valid ISO date or datetime');

export const reportQuerySchema = z.object({
  period: z.enum(['day', 'week', 'month']).default('week'),
  from: isoDateOrDatetime.optional(),
  to: isoDateOrDatetime.optional(),
  userId: z.string().uuid('Invalid userId UUID').optional(),
});

export type ReportQuery = z.infer<typeof reportQuerySchema>;
