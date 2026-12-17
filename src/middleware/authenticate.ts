import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from '../errors/AppError.js';
import { User } from '../models/User.js';
import type { UserRole } from '../types/express.d.js';

interface JwtPayload {
  sub: string;
  role: UserRole;
  email: string;
}

/**
 * Verifies the Bearer JWT token and hydrates req.user from the database.
 */
export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw AppError.unauthorized('Missing or invalid Authorization header.');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw AppError.unauthorized('Authentication token is required.');
    }

    const decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    const user = await User.findById(decoded.sub);

    if (!user || !user.isActive) {
      throw AppError.unauthorized('User account is inactive or no longer exists.');
    }

    req.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    };

    next();
  } catch (error) {
    next(error);
  }
}
