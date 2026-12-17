import type { Request, Response } from 'express';
import { AppError } from '../errors/AppError.js';
import { Project } from '../models/Project.js';
import { User } from '../models/User.js';
import type {
  CreateProjectInput,
  ProjectQueryInput,
  UpdateProjectInput,
} from '../schemas/project.schema.js';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Creates a new project record owned by the authenticated user (or assigned owner for admins).
 */
export async function createProject(
  req: Request,
  res: Response,
): Promise<void> {
  const input = req.body as CreateProjectInput;
  const actor = req.user!;

  let ownerId = actor.id;
  if (input.owner) {
    if (actor.role !== 'admin' && input.owner !== actor.id) {
      throw AppError.forbidden(
        'Only administrators can assign projects to another owner.',
      );
    }
    const ownerExists = await User.exists({ _id: input.owner, isActive: true });
    if (!ownerExists) {
      throw AppError.badRequest('Assigned project owner does not exist.');
    }
    ownerId = input.owner;
  }

  const project = await Project.create({
    ...input,
    owner: ownerId,
  });

  await project.populate('owner', 'name email role department');

  res.status(201).json({
    success: true,
    data: project,
  });
}

/**
 * Queries projects with search, status/priority filters, and pagination metadata.
 */
export async function listProjects(req: Request, res: Response): Promise<void> {
  const { search, status, priority, page, limit } =
    req.query as unknown as ProjectQueryInput;

  const filter: Record<string, unknown> = {};
  if (status) filter.status = status;
  if (priority) filter.priority = priority;
  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ projectCode: pattern }, { name: pattern }, { client: pattern }];
  }

  const skip = (page - 1) * limit;

  const [projects, total] = await Promise.all([
    Project.find(filter)
      .populate('owner', 'name email role department')
      .sort({ dueDate: 1, createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Project.countDocuments(filter),
  ]);

  res.status(200).json({
    success: true,
    data: projects,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

/**
 * Retrieves a single project by its MongoDB ObjectId.
 */
export async function getProjectById(
  req: Request,
  res: Response,
): Promise<void> {
  const project = await Project.findById(req.params.id).populate(
    'owner',
    'name email role department',
  );

  if (!project) {
    throw AppError.notFound('Project not found.');
  }

  res.status(200).json({
    success: true,
    data: project,
  });
}

/**
 * Updates an existing project (admins can update any; managers can update their own projects).
 */
export async function updateProject(
  req: Request,
  res: Response,
): Promise<void> {
  const input = req.body as UpdateProjectInput;
  const actor = req.user!;

  const existing = await Project.findById(req.params.id);
  if (!existing) {
    throw AppError.notFound('Project not found.');
  }

  if (actor.role !== 'admin' && String(existing.owner) !== actor.id) {
    throw AppError.forbidden(
      'Managers can only update projects they own.',
    );
  }

  if (input.owner && actor.role !== 'admin') {
    throw AppError.forbidden(
      'Only administrators can reassign project ownership.',
    );
  }

  Object.assign(existing, input);
  await existing.save();
  await existing.populate('owner', 'name email role department');

  res.status(200).json({
    success: true,
    data: existing,
  });
}

/**
 * Deletes a project by ID (admin-only).
 */
export async function deleteProject(
  req: Request,
  res: Response,
): Promise<void> {
  const deleted = await Project.findByIdAndDelete(req.params.id);
  if (!deleted) {
    throw AppError.notFound('Project not found.');
  }

  res.status(200).json({
    success: true,
    message: `Project ${deleted.projectCode} deleted successfully.`,
  });
}
