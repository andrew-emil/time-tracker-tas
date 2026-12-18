import { z } from 'zod';

const isoDateOrDatetime = z
  .string()
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Must be a valid ISO date or datetime');

export const myShiftsQuerySchema = z.object({
  from: isoDateOrDatetime.optional(),
  to: isoDateOrDatetime.optional(),
});

export const adminShiftsQuerySchema = z.object({
  userId: z.string().uuid('Invalid userId UUID').optional(),
  weekStart: isoDateOrDatetime.optional(),
  from: isoDateOrDatetime.optional(),
  to: isoDateOrDatetime.optional(),
  includeCancelled: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export const createShiftSchema = z
  .object({
    userId: z.string().uuid('Invalid userId UUID'),
    plannedStart: z.string().datetime({ offset: true, message: 'plannedStart must be ISO 8601 datetime' }),
    plannedEnd: z.string().datetime({ offset: true, message: 'plannedEnd must be ISO 8601 datetime' }),
    location: z.string().trim().min(2, 'Location is required').max(120),
  })
  .refine((data) => Date.parse(data.plannedEnd) > Date.parse(data.plannedStart), {
    message: 'plannedEnd must be after plannedStart',
    path: ['plannedEnd'],
  });

export const shiftIdParamsSchema = z.object({
  id: z.string().uuid('Invalid shift id UUID'),
});

export const updateShiftSchema = z
  .object({
    plannedStart: z
      .string()
      .datetime({ offset: true, message: 'plannedStart must be ISO 8601 datetime' })
      .optional(),
    plannedEnd: z
      .string()
      .datetime({ offset: true, message: 'plannedEnd must be ISO 8601 datetime' })
      .optional(),
    location: z.string().trim().min(2).max(120).optional(),
    status: z.enum(['scheduled', 'cancelled']).optional(),
  })
  .refine(
    (data) =>
      data.plannedStart !== undefined ||
      data.plannedEnd !== undefined ||
      data.location !== undefined ||
      data.status !== undefined,
    { message: 'At least one field must be provided for update' }
  )
  .refine(
    (data) => {
      if (data.plannedStart && data.plannedEnd) {
        return Date.parse(data.plannedEnd) > Date.parse(data.plannedStart);
      }
      return true;
    },
    {
      message: 'plannedEnd must be after plannedStart',
      path: ['plannedEnd'],
    }
  );

export type MyShiftsQuery = z.infer<typeof myShiftsQuerySchema>;
export type AdminShiftsQuery = z.infer<typeof adminShiftsQuerySchema>;
export type CreateShiftInput = z.infer<typeof createShiftSchema>;
export type UpdateShiftInput = z.infer<typeof updateShiftSchema>;
