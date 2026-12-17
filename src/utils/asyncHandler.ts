import type { NextFunction, Request, RequestHandler, Response } from 'express';

/**
 * Wraps an async Express handler and forwards rejected promises to centralized error handling.
 */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
