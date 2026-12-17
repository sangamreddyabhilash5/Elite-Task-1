import { Router } from 'express';
import {
  createProject,
  deleteProject,
  getProjectById,
  listProjects,
  updateProject,
} from '../controllers/project.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import {
  createProjectSchema,
  objectIdParamSchema,
  projectQuerySchema,
  updateProjectSchema,
} from '../schemas/project.schema.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

// All project endpoints require a valid JWT
router.use(authenticate);

router.get(
  '/',
  validate({ query: projectQuerySchema }),
  asyncHandler(listProjects),
);

router.get(
  '/:id',
  validate({ params: objectIdParamSchema }),
  asyncHandler(getProjectById),
);

router.post(
  '/',
  authorize('admin', 'manager'),
  validate({ body: createProjectSchema }),
  asyncHandler(createProject),
);

router.patch(
  '/:id',
  authorize('admin', 'manager'),
  validate({ params: objectIdParamSchema, body: updateProjectSchema }),
  asyncHandler(updateProject),
);

router.delete(
  '/:id',
  authorize('admin'),
  validate({ params: objectIdParamSchema }),
  asyncHandler(deleteProject),
);

export { router as projectRouter };
