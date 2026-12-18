import type { FastifyInstance, preHandlerHookHandler } from 'fastify';
import { requireAdmin } from '../middleware/auth.js';
import {
  adminEntriesQuerySchema,
  breakIdParamsSchema,
  correctTimeEntrySchema,
  entryIdParamsSchema,
  myEntriesQuerySchema,
} from '../schemas/time-entries.schema.js';
import type { TimeEntriesService } from '../services/time-entries.service.js';

export interface TimeEntriesRoutesOptions {
  authenticate: preHandlerHookHandler;
  timeEntriesService: TimeEntriesService;
}

export async function timeEntriesRoutes(
  fastify: FastifyInstance,
  options: TimeEntriesRoutesOptions
): Promise<void> {
  const { authenticate, timeEntriesService } = options;

  fastify.post(
    '/time-entries/clock-in',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const entry = await timeEntriesService.clockIn(request.supabase, request.user.id);
      return reply.status(201).send({ data: entry });
    }
  );

  fastify.post(
    '/time-entries/clock-out',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const result = await timeEntriesService.clockOut(request.supabase, request.user.id);
      return reply.status(200).send(result);
    }
  );

  fastify.post(
    '/time-entries/:id/breaks',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const params = entryIdParamsSchema.parse(request.params);
      const brk = await timeEntriesService.startBreak(
        request.supabase,
        request.user.id,
        params.id
      );
      return reply.status(201).send({ data: brk });
    }
  );

  fastify.patch(
    '/breaks/:id/end',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const params = breakIdParamsSchema.parse(request.params);
      const result = await timeEntriesService.endBreak(
        request.supabase,
        request.user.id,
        params.id
      );
      return reply.status(200).send({ data: result.break, durationMinutes: result.durationMinutes });
    }
  );

  fastify.get(
    '/time-entries/my',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const query = myEntriesQuerySchema.parse(request.query);
      const result = await timeEntriesService.getMyEntries(
        request.supabase,
        request.user.id,
        query
      );
      return reply.status(200).send(result);
    }
  );

  fastify.get(
    '/time-entries',
    { preHandler: [authenticate, requireAdmin] },
    async (request, reply) => {
      const query = adminEntriesQuerySchema.parse(request.query);
      const result = await timeEntriesService.listAllEntries(request.supabase, query);
      return reply.status(200).send(result);
    }
  );

  fastify.patch(
    '/time-entries/:id',
    { preHandler: [authenticate, requireAdmin] },
    async (request, reply) => {
      const params = entryIdParamsSchema.parse(request.params);
      const body = correctTimeEntrySchema.parse(request.body);
      const entry = await timeEntriesService.correctEntry(
        request.supabase,
        request.user.id,
        params.id,
        body
      );
      return reply.status(200).send({ data: entry });
    }
  );

  fastify.patch(
    '/time-entries/:id/approve',
    { preHandler: [authenticate, requireAdmin] },
    async (request, reply) => {
      const params = entryIdParamsSchema.parse(request.params);
      const entry = await timeEntriesService.approveEntry(request.supabase, params.id);
      return reply.status(200).send({ data: entry });
    }
  );
}
