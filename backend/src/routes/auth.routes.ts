import type { FastifyInstance, preHandlerHookHandler } from 'fastify';
import { badRequest } from '../lib/errors.js';
import { requireAdmin } from '../middleware/auth.js';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
} from '../schemas/auth.schema.js';
import type { AuthService } from '../services/auth.service.js';

export interface AuthRoutesOptions {
  authenticate: preHandlerHookHandler;
  authService: AuthService;
}

export async function authRoutes(
  fastify: FastifyInstance,
  options: AuthRoutesOptions
): Promise<void> {
  const { authenticate, authService } = options;

  fastify.post('/auth/register', async (request, reply) => {
    const body = registerSchema.parse(request.body);
    const result = await authService.register(body);
    return reply.status(201).send(result);
  });

  fastify.post('/auth/login', async (request, reply) => {
    const body = loginSchema.parse(request.body);
    const result = await authService.login(body);
    return reply.status(200).send(result);
  });

  fastify.post('/auth/forgot-password', async (request, reply) => {
    const body = forgotPasswordSchema.parse(request.body);
    const result = await authService.forgotPassword(body);
    return reply.status(200).send(result);
  });

  fastify.get(
    '/auth/me',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const user = await authService.getMe(request.supabase, request.user.id);
      return reply.status(200).send({ user });
    }
  );

  fastify.post(
    '/auth/me/avatar',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const part = await request.file();
      if (!part) {
        throw badRequest('Avatar image file is required');
      }
      const buffer = await part.toBuffer();
      const result = await authService.uploadAvatar(request.supabase, request.user.id, {
        buffer,
        mimetype: part.mimetype,
        filename: part.filename,
      });
      return reply.status(200).send(result);
    }
  );

  fastify.get(
    '/break-rules',
    { preHandler: [authenticate] },
    async (request, reply) => {
      const rules = await authService.listBreakRules(request.supabase);
      return reply.status(200).send({ data: rules });
    }
  );

  fastify.get(
    '/employees',
    { preHandler: [authenticate, requireAdmin] },
    async (request, reply) => {
      const employees = await authService.listEmployees(request.supabase);
      return reply.status(200).send({ data: employees });
    }
  );
}
