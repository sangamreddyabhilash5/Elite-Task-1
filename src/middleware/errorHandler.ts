import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { AppError, type ErrorDetail } from '../errors/AppError.js';

interface MongoDuplicateError extends Error {
  code?: number;
  keyPattern?: Record<string, number>;
  keyValue?: Record<string, unknown>;
}

/**
 * Fallback handler for unmatched routes.
 */
export function notFoundHandler(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  next(AppError.notFound(`Route ${req.method} ${req.originalUrl} not found.`));
}

/**
 * Centralized Express error middleware formatting Zod, Mongoose, JWT, and AppError failures consistently.
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    const details: ErrorDetail[] = err.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
    }));

    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed.',
        details,
      },
    });
    return;
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const details: ErrorDetail[] = Object.values(err.errors).map((item) => ({
      field: item.path,
      message: item.message,
    }));

    res.status(400).json({
      success: false,
      error: {
        code: 'MONGOOSE_VALIDATION_ERROR',
        message: 'Database schema validation failed.',
        details,
      },
    });
    return;
  }

  if (err instanceof mongoose.Error.CastError) {
    res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_IDENTIFIER',
        message: `Invalid value for field '${err.path}'.`,
      },
    });
    return;
  }

  const maybeMongoError = err as MongoDuplicateError;
  if (maybeMongoError?.code === 11000) {
    const fields = Object.keys(
      maybeMongoError.keyPattern ?? maybeMongoError.keyValue ?? {},
    );
    const fieldLabel = fields.length > 0 ? fields.join(', ') : 'unique field';

    res.status(409).json({
      success: false,
      error: {
        code: 'DUPLICATE_KEY',
        message: `A record with this ${fieldLabel} already exists.`,
        details: fields.map((field) => ({
          field,
          message: `Duplicate value for '${field}'.`,
        })),
      },
    });
    return;
  }

  if (
    err instanceof jwt.JsonWebTokenError ||
    err instanceof jwt.TokenExpiredError
  ) {
    res.status(401).json({
      success: false,
      error: {
        code: 'INVALID_TOKEN',
        message:
          err instanceof jwt.TokenExpiredError
            ? 'Authentication token has expired.'
            : 'Invalid authentication token.',
      },
    });
    return;
  }

  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({
      success: false,
      error: {
        code: 'MALFORMED_JSON',
        message: 'Request body contains invalid JSON.',
      },
    });
    return;
  }

  if (env.NODE_ENV !== 'test') {
    console.error('Unhandled error:', err);
  }

  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message:
        env.NODE_ENV === 'production'
          ? 'An unexpected error occurred.'
          : err instanceof Error
            ? err.message
            : 'An unexpected error occurred.',
    },
  });
}
