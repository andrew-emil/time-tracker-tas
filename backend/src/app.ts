import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import Fastify, { type FastifyInstance } from 'fastify';
import { globalErrorHandler } from './lib/errors.js';
import {
  createAuthMiddleware,
  defaultAuthVerifier,
  type AuthVerifier,
} from './middleware/auth.js';
import { authRoutes } from './routes/auth.routes.js';
import { reportsRoutes } from './routes/reports.routes.js';
import { shiftsRoutes } from './routes/shifts.routes.js';
import { timeEntriesRoutes } from './routes/time-entries.routes.js';
import { authService, type AuthService } from './services/auth.service.js';
import { reportsService, type ReportsService } from './services/reports.service.js';
import { shiftsService, type ShiftsService } from './services/shifts.service.js';
import {
  timeEntriesService,
  type TimeEntriesService,
} from './services/time-entries.service.js';

export interface BuildAppOptions {
  corsOrigin?: string;
  logger?: boolean;
  deps?: {
    authVerifier?: AuthVerifier;
    authService?: AuthService;
    shiftsService?: ShiftsService;
    timeEntriesService?: TimeEntriesService;
    reportsService?: ReportsService;
  };
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const fastify = Fastify({
    logger: options.logger ?? false,
  });

  const corsOriginRaw = options.corsOrigin ?? process.env.CORS_ORIGIN ?? '*';
  const corsOrigin =
    corsOriginRaw === '*'
      ? true
      : corsOriginRaw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

  await fastify.register(helmet, {
    contentSecurityPolicy: false,
  });

  await fastify.register(cors, {
    origin: corsOrigin,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
    exposedHeaders: ['Content-Disposition', 'X-Export-Storage-Path'],
  });

  await fastify.register(multipart, {
    limits: {
      fileSize: 5 * 1024 * 1024, // 5 MB
      files: 1,
    },
  });

  fastify.setErrorHandler(globalErrorHandler);

  fastify.setNotFoundHandler((request, reply) => {
    void reply.status(404).send({
      statusCode: 404,
      error: 'Not Found',
      message: `Route ${request.method} ${request.url} not found`,
    });
  });

  fastify.get('/health', async () => ({
    status: 'ok',
    timestamp: new Date().toISOString(),
  }));

  const authenticate = createAuthMiddleware(options.deps?.authVerifier ?? defaultAuthVerifier);

  await fastify.register(authRoutes, {
    authenticate,
    authService: options.deps?.authService ?? authService,
  });

  await fastify.register(shiftsRoutes, {
    authenticate,
    shiftsService: options.deps?.shiftsService ?? shiftsService,
  });

  await fastify.register(timeEntriesRoutes, {
    authenticate,
    timeEntriesService: options.deps?.timeEntriesService ?? timeEntriesService,
  });

  await fastify.register(reportsRoutes, {
    authenticate,
    reportsService: options.deps?.reportsService ?? reportsService,
  });

  return fastify;
}
