import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';

export interface ErrorResponseBody {
  statusCode: number;
  error: string;
  message: string;
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly error: string;

  constructor(statusCode: number, error: string, message: string) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.error = error;
  }
}

export function badRequest(message: string): AppError {
  return new AppError(400, 'Bad Request', message);
}

export function unauthorized(message = 'Authentication required'): AppError {
  return new AppError(401, 'Unauthorized', message);
}

export function forbidden(message = 'Insufficient permissions'): AppError {
  return new AppError(403, 'Forbidden', message);
}

export function notFound(message = 'Resource not found'): AppError {
  return new AppError(404, 'Not Found', message);
}

export function conflict(message: string): AppError {
  return new AppError(409, 'Conflict', message);
}

export function internalError(message = 'Internal server error'): AppError {
  return new AppError(500, 'Internal Server Error', message);
}

function httpErrorName(statusCode: number): string {
  switch (statusCode) {
    case 400:
      return 'Bad Request';
    case 401:
      return 'Unauthorized';
    case 403:
      return 'Forbidden';
    case 404:
      return 'Not Found';
    case 409:
      return 'Conflict';
    case 413:
      return 'Payload Too Large';
    case 422:
      return 'Unprocessable Entity';
    case 429:
      return 'Too Many Requests';
    default:
      return statusCode >= 500 ? 'Internal Server Error' : 'Error';
  }
}

export function formatZodError(err: ZodError): string {
  return err.issues
    .map((issue) => {
      const path = issue.path.join('.');
      return path ? `${path}: ${issue.message}` : issue.message;
    })
    .join('; ');
}

export function formatErrorResponse(err: unknown): ErrorResponseBody {
  if (err instanceof AppError) {
    return {
      statusCode: err.statusCode,
      error: err.error,
      message: err.message,
    };
  }

  if (err instanceof ZodError) {
    return {
      statusCode: 400,
      error: 'Bad Request',
      message: formatZodError(err),
    };
  }

  const fastifyErr = err as Partial<FastifyError>;
  if (typeof fastifyErr?.statusCode === 'number' && fastifyErr.statusCode >= 400) {
    const statusCode = fastifyErr.statusCode;
    return {
      statusCode,
      error: httpErrorName(statusCode),
      message: fastifyErr.message || httpErrorName(statusCode),
    };
  }

  const message =
    err instanceof Error && err.message
      ? err.message
      : 'An unexpected error occurred';

  return {
    statusCode: 500,
    error: 'Internal Server Error',
    message,
  };
}

export function globalErrorHandler(
  err: FastifyError | Error,
  request: FastifyRequest,
  reply: FastifyReply
): void {
  const formatted = formatErrorResponse(err);
  if (formatted.statusCode >= 500) {
    request.log.error({ err }, formatted.message);
  }
  void reply.status(formatted.statusCode).send(formatted);
}
