import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { Project } from '../src/models/Project.js';
import { User } from '../src/models/User.js';

const app = createApp();
let mongoServer: MongoMemoryServer;

async function registerAndPromote(
  name: string,
  email: string,
  password: string,
  role: 'admin' | 'manager' | 'member',
): Promise<{ token: string; userId: string }> {
  await request(app).post('/api/v1/auth/register').send({
    name,
    email,
    password,
    department: 'Engineering',
  });

  if (role !== 'member') {
    await User.updateOne({ email: email.toLowerCase() }, { role });
  }

  const loginRes = await request(app).post('/api/v1/auth/login').send({
    email,
    password,
  });

  return {
    token: loginRes.body.data.token as string,
    userId: loginRes.body.data.user.id as string,
  };
}

describe('PulseBoard REST API integration tests', () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    await Promise.all([User.syncIndexes(), Project.syncIndexes()]);
  });

  beforeEach(async () => {
    await Project.deleteMany({});
    await User.deleteMany({});
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  it('returns health status with connected database', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      status: 'ok',
      database: 'connected',
    });
  });

  it('hashes passwords with bcrypt on registration and enforces unique email index', async () => {
    const registerRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Maya Lin',
      email: 'Maya.Lin@PulseBoard.io',
      password: 'Password123',
      department: 'Engineering',
    });

    expect(registerRes.status).toBe(201);
    expect(registerRes.body.data.user.password).toBeUndefined();
    expect(registerRes.body.data.user.role).toBe('member');
    expect(registerRes.body.data.user.createdAt).toBeDefined();
    expect(registerRes.body.data.token).toEqual(expect.any(String));

    const storedUser = await User.findOne({
      email: 'maya.lin@pulseboard.io',
    }).select('+password');
    expect(storedUser?.password).toMatch(/^\$2[aby]\$/);
    expect(storedUser?.password).not.toBe('Password123');

    const duplicateRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Maya Duplicate',
      email: 'maya.lin@pulseboard.io',
      password: 'Password123',
    });
    expect(duplicateRes.status).toBe(409);
    expect(duplicateRes.body.error.code).toBe('CONFLICT');
  });

  it('authenticates valid logins and rejects invalid credentials or missing JWT', async () => {
    await request(app).post('/api/v1/auth/register').send({
      name: 'Devon Brooks',
      email: 'devon@pulseboard.io',
      password: 'Password123',
    });

    const badLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'devon@pulseboard.io',
      password: 'WrongPassword1',
    });
    expect(badLogin.status).toBe(401);

    const noAuthMe = await request(app).get('/api/v1/auth/me');
    expect(noAuthMe.status).toBe(401);

    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'devon@pulseboard.io',
      password: 'Password123',
    });
    expect(loginRes.status).toBe(200);

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.data.token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.email).toBe('devon@pulseboard.io');
  });

  it('enforces role-based authorization across member, manager, and admin', async () => {
    const admin = await registerAndPromote(
      'Admin User',
      'admin@pulseboard.io',
      'Password123',
      'admin',
    );
    const manager = await registerAndPromote(
      'Manager User',
      'manager@pulseboard.io',
      'Password123',
      'manager',
    );
    const otherManager = await registerAndPromote(
      'Other Manager',
      'other.manager@pulseboard.io',
      'Password123',
      'manager',
    );
    const member = await registerAndPromote(
      'Member User',
      'member@pulseboard.io',
      'Password123',
      'member',
    );

    const projectPayload = {
      projectCode: 'PRJ-101',
      name: 'Customer Portal Redesign',
      client: 'Northstar FinTech',
      status: 'in_progress',
      priority: 'high',
      budget: 84000,
      progress: 65,
      dueDate: '2026-12-28',
      description: 'Self-service billing revamp.',
    };

    // Member cannot create a project or view user directory
    const memberCreate = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${member.token}`)
      .send(projectPayload);
    expect(memberCreate.status).toBe(403);

    const memberUsers = await request(app)
      .get('/api/v1/auth/users')
      .set('Authorization', `Bearer ${member.token}`);
    expect(memberUsers.status).toBe(403);

    // Manager can create and update their own project
    const managerCreate = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${manager.token}`)
      .send(projectPayload);
    expect(managerCreate.status).toBe(201);
    const projectId = managerCreate.body.data.id as string;

    const managerPatch = await request(app)
      .patch(`/api/v1/projects/${projectId}`)
      .set('Authorization', `Bearer ${manager.token}`)
      .send({ progress: 80 });
    expect(managerPatch.status).toBe(200);
    expect(managerPatch.body.data.progress).toBe(80);

    // Another manager cannot update someone else's project
    const otherManagerPatch = await request(app)
      .patch(`/api/v1/projects/${projectId}`)
      .set('Authorization', `Bearer ${otherManager.token}`)
      .send({ progress: 90 });
    expect(otherManagerPatch.status).toBe(403);

    // Manager cannot delete projects (admin-only)
    const managerDelete = await request(app)
      .delete(`/api/v1/projects/${projectId}`)
      .set('Authorization', `Bearer ${manager.token}`);
    expect(managerDelete.status).toBe(403);

    // Member can list and search projects
    const listRes = await request(app)
      .get('/api/v1/projects?search=Northstar&status=in_progress')
      .set('Authorization', `Bearer ${member.token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.meta.total).toBe(1);

    // Admin can list users, update roles, and delete any project
    const usersRes = await request(app)
      .get('/api/v1/auth/users')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(usersRes.status).toBe(200);
    expect(usersRes.body.data).toHaveLength(4);

    const rolePatch = await request(app)
      .patch(`/api/v1/auth/users/${member.userId}/role`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ role: 'manager' });
    expect(rolePatch.status).toBe(200);
    expect(rolePatch.body.data.role).toBe('manager');

    const adminDelete = await request(app)
      .delete(`/api/v1/projects/${projectId}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(adminDelete.status).toBe(200);
  });

  it('validates payloads with Zod, enforces compound unique indexes, and centralizes errors', async () => {
    const admin = await registerAndPromote(
      'Admin Two',
      'admin2@pulseboard.io',
      'Password123',
      'admin',
    );

    // Zod validation error on invalid project body
    const invalidBody = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        projectCode: 'bad',
        name: 'A',
        budget: 100,
      });
    expect(invalidBody.status).toBe(400);
    expect(invalidBody.body.error.code).toBe('VALIDATION_ERROR');
    expect(invalidBody.body.error.details.length).toBeGreaterThan(0);

    // Invalid ObjectId param handled cleanly
    const invalidId = await request(app)
      .get('/api/v1/projects/not-a-valid-id')
      .set('Authorization', `Bearer ${admin.token}`);
    expect(invalidId.status).toBe(400);
    expect(invalidId.body.error.code).toBe('VALIDATION_ERROR');

    // Create initial project
    const first = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        projectCode: 'PRJ-200',
        name: 'Zero-Trust Auth Migration',
        client: 'Internal Security',
        budget: 120000,
        dueDate: '2026-12-30',
      });
    expect(first.status).toBe(201);

    // Duplicate (client, name) compound index triggers centralized 409 DUPLICATE_KEY
    const duplicateCompound = await request(app)
      .post('/api/v1/projects')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        projectCode: 'PRJ-201',
        name: 'Zero-Trust Auth Migration',
        client: 'Internal Security',
        budget: 50000,
        dueDate: '2027-01-15',
      });
    expect(duplicateCompound.status).toBe(409);
    expect(duplicateCompound.body.error.code).toBe('DUPLICATE_KEY');

    // Unknown route triggers 404
    const notFound = await request(app).get('/api/v1/unknown-route');
    expect(notFound.status).toBe(404);
    expect(notFound.body.error.code).toBe('NOT_FOUND');
  });
});
