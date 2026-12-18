import { z } from 'zod';

const isoDateOrDatetime = z
  .string()
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Must be a valid ISO date or datetime');

export const entryIdParamsSchema = z.object({
  id: z.string().uuid('Invalid time entry id UUID'),
});

export const breakIdParamsSchema = z.object({
  id: z.string().uuid('Invalid break id UUID'),
});

export const myEntriesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  from: isoDateOrDatetime.optional(),
  to: isoDateOrDatetime.optional(),
});

export const adminEntriesQuerySchema = z.object({
  userId: z.string().uuid('Invalid userId UUID').optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD')
    .optional(),
  from: isoDateOrDatetime.optional(),
  to: isoDateOrDatetime.optional(),
  status: z.enum(['pending', 'approved', 'corrected']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const correctTimeEntrySchema = z
  .object({
    clockIn: z
      .string()
      .datetime({ offset: true, message: 'clockIn must be ISO 8601 datetime' })
      .optional(),
    clockOut: z
      .string()
      .datetime({ offset: true, message: 'clockOut must be ISO 8601 datetime' })
      .optional(),
    correctionNote: z
      .string()
      .trim()
      .min(3, 'Correction note is mandatory (at least 3 characters)')
      .max(500),
  })
  .refine((data) => data.clockIn !== undefined || data.clockOut !== undefined, {
    message: 'Either clockIn or clockOut must be provided',
  })
  .refine(
    (data) => {
      if (data.clockIn && data.clockOut) {
        return Date.parse(data.clockOut) > Date.parse(data.clockIn);
      }
      return true;
    },
    {
      message: 'clockOut must be after clockIn',
      path: ['clockOut'],
    }
  );

export type MyEntriesQuery = z.infer<typeof myEntriesQuerySchema>;
export type AdminEntriesQuery = z.infer<typeof adminEntriesQuerySchema>;
export type CorrectTimeEntryInput = z.infer<typeof correctTimeEntrySchema>;
