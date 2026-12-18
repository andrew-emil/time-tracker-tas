import type { FastifyInstance, preHandlerHookHandler } from 'fastify';
import { requireAdmin } from '../middleware/auth.js';
import { reportQuerySchema } from '../schemas/reports.schema.js';
import type { ReportsService } from '../services/reports.service.js';

export interface ReportsRoutesOptions {
  authenticate: preHandlerHookHandler;
  reportsService: ReportsService;
}

export async function reportsRoutes(
  fastify: FastifyInstance,
  options: ReportsRoutesOptions
): Promise<void> {
  const { authenticate, reportsService } = options;

  fastify.get(
    '/reports/summary',
    { preHandler: [authenticate, requireAdmin] },
    async (request, reply) => {
      const query = reportQuerySchema.parse(request.query);
      const summary = await reportsService.getSummary(request.supabase, query);
      return reply.status(200).send(summary);
    }
  );

  fastify.get(
    '/reports/export',
    { preHandler: [authenticate, requireAdmin] },
    async (request, reply) => {
      const query = reportQuerySchema.parse(request.query);
      const result = await reportsService.exportCsv(request.supabase, query);

      reply
        .header('Content-Type', 'text/csv; charset=utf-8')
        .header('Content-Disposition', `attachment; filename="${result.filename}"`);

      if (result.storagePath) {
        reply.header('X-Export-Storage-Path', result.storagePath);
      }

      return reply.status(200).send(result.csv);
    }
  );
}
