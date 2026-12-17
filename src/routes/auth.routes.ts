import { Router } from 'express';
import {
  getMe,
  listUsers,
  login,
  register,
  updateUserRole,
} from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import {
  loginSchema,
  registerSchema,
  updateUserRoleSchema,
} from '../schemas/auth.schema.js';
import { objectIdParamSchema } from '../schemas/project.schema.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.post('/register', validate({ body: registerSchema }), asyncHandler(register));
router.post('/login', validate({ body: loginSchema }), asyncHandler(login));

router.get('/me', authenticate, asyncHandler(getMe));

router.get(
  '/users',
  authenticate,
  authorize('admin'),
  asyncHandler(listUsers),
);

router.patch(
  '/users/:id/role',
  authenticate,
  authorize('admin'),
  validate({ params: objectIdParamSchema, body: updateUserRoleSchema }),
  asyncHandler(updateUserRole),
);

export { router as authRouter };
