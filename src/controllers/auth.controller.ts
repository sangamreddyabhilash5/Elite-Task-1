import type { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from '../errors/AppError.js';
import { User, type UserDocument } from '../models/User.js';
import type {
  LoginInput,
  RegisterInput,
  UpdateUserRoleInput,
} from '../schemas/auth.schema.js';

function signAccessToken(user: UserDocument): string {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
    },
    env.JWT_SECRET,
    {
      expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
    },
  );
}

/**
 * Registers a new member account with bcrypt-hashed password and issues a JWT.
 */
export async function register(req: Request, res: Response): Promise<void> {
  const input = req.body as RegisterInput;

  const existing = await User.exists({ email: input.email });
  if (existing) {
    throw AppError.conflict('An account with this email already exists.', [
      { field: 'email', message: 'Email is already registered.' },
    ]);
  }

  const user = await User.create({
    name: input.name,
    email: input.email,
    password: input.password,
    department: input.department,
    role: 'member',
  });

  const token = signAccessToken(user);

  res.status(201).json({
    success: true,
    data: {
      user,
      token,
    },
  });
}

/**
 * Authenticates an existing user via email and bcrypt password comparison.
 */
export async function login(req: Request, res: Response): Promise<void> {
  const input = req.body as LoginInput;

  const user = await User.findOne({ email: input.email }).select('+password');
  if (!user) {
    throw AppError.unauthorized('Invalid email or password.');
  }

  const isPasswordValid = await user.comparePassword(input.password);
  if (!isPasswordValid) {
    throw AppError.unauthorized('Invalid email or password.');
  }

  if (!user.isActive) {
    throw AppError.forbidden('Account is deactivated. Contact an administrator.');
  }

  const token = signAccessToken(user);

  res.status(200).json({
    success: true,
    data: {
      user,
      token,
    },
  });
}

/**
 * Returns the authenticated user's profile.
 */
export async function getMe(req: Request, res: Response): Promise<void> {
  const user = await User.findById(req.user?.id);
  if (!user) {
    throw AppError.notFound('Authenticated user not found.');
  }

  res.status(200).json({
    success: true,
    data: user,
  });
}

/**
 * Lists all workspace users (admin-only).
 */
export async function listUsers(_req: Request, res: Response): Promise<void> {
  const users = await User.find().sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    data: users,
    meta: { total: users.length },
  });
}

/**
 * Updates a user's role or active status (admin-only).
 */
export async function updateUserRole(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.params;
  const input = req.body as UpdateUserRoleInput;

  const user = await User.findByIdAndUpdate(
    id,
    {
      ...(input.role !== undefined ? { role: input.role } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
    { new: true, runValidators: true },
  );

  if (!user) {
    throw AppError.notFound('User not found.');
  }

  res.status(200).json({
    success: true,
    data: user,
  });
}
