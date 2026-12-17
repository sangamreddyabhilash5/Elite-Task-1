import mongoose, { type HydratedDocument, Schema, type Types } from 'mongoose';

export type ProjectStatus =
  | 'planning'
  | 'in_progress'
  | 'in_review'
  | 'completed'
  | 'blocked';

export type ProjectPriority = 'low' | 'medium' | 'high' | 'critical';

export interface IProject {
  projectCode: string;
  name: string;
  client: string;
  status: ProjectStatus;
  priority: ProjectPriority;
  budget: number;
  progress: number;
  dueDate: Date;
  description?: string;
  owner: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type ProjectDocument = HydratedDocument<IProject>;

const projectSchema = new Schema<IProject>(
  {
    projectCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      match: /^[A-Z]{2,6}-\d{2,6}$/,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 80,
    },
    client: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 60,
    },
    status: {
      type: String,
      enum: ['planning', 'in_progress', 'in_review', 'completed', 'blocked'],
      default: 'planning',
      required: true,
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium',
      required: true,
    },
    budget: {
      type: Number,
      required: true,
      min: 500,
      max: 10_000_000,
    },
    progress: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      max: 100,
    },
    dueDate: {
      type: Date,
      required: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 300,
    },
    owner: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  },
);

// Compound unique index: prevent duplicate project names within the same client
projectSchema.index({ client: 1, name: 1 }, { unique: true });

// Compound indexes for owner-scoped listings and dashboard status/priority/dueDate queries
projectSchema.index({ owner: 1, status: 1 });
projectSchema.index({ status: 1, priority: 1, dueDate: 1 });

export const Project = mongoose.model<IProject>('Project', projectSchema);
