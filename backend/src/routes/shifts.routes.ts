import type { FastifyInstance, preHandlerHookHandler } from 'fastify';
import { requireAdmin } from '../middleware/auth.js';
import {
  adminShiftsQuerySchema,
  createShiftSchema,
  myShiftsQuerySchema,
  shiftIdParamsSchema,
  updateShiftSchema,
} from '../schemas/shifts.schema.js';
import type { ShiftsService } from '../services/shifts.service.js';

export interface ShiftsRoutesOptions {
  authenticate: preHandlerHookHandler;
  shiftsService: ShiftsService;
}

export async function shiftsRoutes(
  fastify: FastifyInstance,
  options: ShiftsRoutesOptions
): Promise<void> {
  const { authenticate, shiftsService } = options;

  fastify.get(
    '/shifts/my',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const query = myShiftsQuerySchema.parse(request.query);
      const shifts = await shiftsService.getMyShifts(request.supabase, request.user.id, query);
      return reply.status(200).send({ data: shifts });
    }
  );

  fastify.get(
    '/shifts',
    { preHandler: [authenticate, requireAdmin] },
    async (request, reply) => {
      const query = adminShiftsQuerySchema.parse(request.query);
      const shifts = await shiftsService.listAllShifts(request.supabase, query);
      return reply.status(200).send({ data: shifts });
    }
  );

  fastify.post(
    '/shifts',
    { preHandler: [authenticate, requireAdmin] },
    async (request, reply) => {
      const body = createShiftSchema.parse(request.body);
      const shift = await shiftsService.createShift(request.supabase, body);
      return reply.status(201).send({ data: shift });
    }
  );

  fastify.patch(
    '/shifts/:id',
    { preHandler: [authenticate, requireAdmin] },
    async (request, reply) => {
      const params = shiftIdParamsSchema.parse(request.params);
      const body = updateShiftSchema.parse(request.body);
      const shift = await shiftsService.updateShift(request.supabase, params.id, body);
      return reply.status(200).send({ data: shift });
    }
  );
}
