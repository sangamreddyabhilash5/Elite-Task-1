export interface ErrorDetail {
  field?: string;
  message: string;
}

/**
 * Operational HTTP error with a status code and optional structured validation details.
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: ErrorDetail[];

  constructor(
    statusCode: number,
    message: string,
    code = 'APP_ERROR',
    details?: ErrorDetail[],
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }

  static badRequest(message: string, details?: ErrorDetail[]): AppError {
    return new AppError(400, message, 'BAD_REQUEST', details);
  }

  static unauthorized(message = 'Authentication required.'): AppError {
    return new AppError(401, message, 'UNAUTHORIZED');
  }

  static forbidden(
    message = 'You do not have permission to perform this action.',
  ): AppError {
    return new AppError(403, message, 'FORBIDDEN');
  }

  static notFound(message = 'Resource not found.'): AppError {
    return new AppError(404, message, 'NOT_FOUND');
  }

  static conflict(message: string, details?: ErrorDetail[]): AppError {
    return new AppError(409, message, 'CONFLICT', details);
  }
}
