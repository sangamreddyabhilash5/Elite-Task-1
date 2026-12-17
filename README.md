# PulseBoard API — Secure Express + MongoDB REST Service

A role-protected Node.js, Express, and TypeScript REST API backed by Mongoose (MongoDB Atlas or local MongoDB), featuring bcrypt password hashing, JWT authentication, role-based authorization middleware, Zod request validation, and centralized error handling.

## Key Capabilities

- **Mongoose Models & Indexes**
  - `User` (`timestamps: true`): unique `email` index, compound `{ role: 1, isActive: 1 }` index, pre-save `bcryptjs` password hashing hook, `comparePassword()` method, and password-stripped JSON serialization.
  - `Project` (`timestamps: true`): unique `projectCode` index, compound unique `{ client: 1, name: 1 }` index, and compound query indexes `{ owner: 1, status: 1 }` and `{ status: 1, priority: 1, dueDate: 1 }`.
- **Authentication & Role-Based Authorization**
  - Stateless `Bearer` JWT authentication (`authenticate` middleware) verifying active accounts on protected routes.
  - Granular RBAC middleware (`authorize('admin', 'manager')`) across `admin`, `manager`, and `member` roles.
- **Zod Validation & Centralized Error Handling**
  - Every request body, query string, and ObjectId route parameter is validated with Zod before reaching controllers.
  - Centralized `errorHandler` maps `AppError`, `ZodError` (`400`), Mongoose `ValidationError`/`CastError` (`400`), MongoDB duplicate key `11000` (`409`), and JWT failures (`401`) into a uniform JSON error envelope.

## Role Permission Matrix

| Endpoint | `member` | `manager` | `admin` |
| --- | :---: | :---: | :---: |
| `GET /api/v1/health` | Public | Public | Public |
| `POST /api/v1/auth/register` | Public | Public | Public |
| `POST /api/v1/auth/login` | Public | Public | Public |
| `GET /api/v1/auth/me` | Yes | Yes | Yes |
| `GET /api/v1/auth/users` | No (`403`) | No (`403`) | Yes |
| `PATCH /api/v1/auth/users/:id/role` | No (`403`) | No (`403`) | Yes |
| `GET /api/v1/projects` | Yes | Yes | Yes |
| `GET /api/v1/projects/:id` | Yes | Yes | Yes |
| `POST /api/v1/projects` | No (`403`) | Yes | Yes |
| `PATCH /api/v1/projects/:id` | No (`403`) | Own projects only | Any project |
| `DELETE /api/v1/projects/:id` | No (`403`) | No (`403`) | Yes |

## API Routes & Sample Payloads

Base URL: `/api/v1`

### 1. Health Check

- **Route:** `GET /api/v1/health` (Public)
- **Response (`200 OK`):**

```json
{
  "success": true,
  "status": "ok",
  "database": "connected",
  "timestamp": "2026-12-17T09:00:00.000Z"
}
```

### 2. Register User

- **Route:** `POST /api/v1/auth/register` (Public)
- **Request Body:**

```json
{
  "name": "Maya Lin",
  "email": "maya.lin@pulseboard.io",
  "password": "Password123",
  "department": "Engineering"
}
```

- **Response (`201 Created`):**

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "676140f0c2e4b90012a11001",
      "name": "Maya Lin",
      "email": "maya.lin@pulseboard.io",
      "role": "member",
      "department": "Engineering",
      "isActive": true,
      "createdAt": "2026-12-17T09:01:00.000Z",
      "updatedAt": "2026-12-17T09:01:00.000Z"
    },
    "token": "<jwt-token>"
  }
}
```

### 3. Login

- **Route:** `POST /api/v1/auth/login` (Public)
- **Request Body:**

```json
{
  "email": "maya.lin@pulseboard.io",
  "password": "Password123"
}
```

- **Response (`200 OK`):** Returns `{ success: true, data: { user, token } }`.

### 4. Current Authenticated User

- **Route:** `GET /api/v1/auth/me`
- **Headers:** `Authorization: Bearer <jwt-token>`
- **Response (`200 OK`):**

```json
{
  "success": true,
  "data": {
    "id": "676140f0c2e4b90012a11001",
    "name": "Maya Lin",
    "email": "maya.lin@pulseboard.io",
    "role": "member",
    "department": "Engineering",
    "isActive": true
  }
}
```

### 5. Admin User Management

- **List Users:** `GET /api/v1/auth/users` (`admin` only)
- **Update Role / Status:** `PATCH /api/v1/auth/users/:id/role` (`admin` only)
- **Request Body:**

```json
{
  "role": "manager",
  "isActive": true
}
```

### 6. List & Search Projects

- **Route:** `GET /api/v1/projects?search=Northstar&status=in_progress&priority=high&page=1&limit=20`
- **Headers:** `Authorization: Bearer <jwt-token>`
- **Response (`200 OK`):**

```json
{
  "success": true,
  "data": [
    {
      "id": "67614210c2e4b90012a11009",
      "projectCode": "PRJ-101",
      "name": "Customer Portal Redesign",
      "client": "Northstar FinTech",
      "status": "in_progress",
      "priority": "high",
      "budget": 84000,
      "progress": 65,
      "dueDate": "2026-12-28T00:00:00.000Z",
      "description": "Rebuild self-service billing and onboarding workflows.",
      "owner": {
        "id": "676140f0c2e4b90012a11001",
        "name": "Maya Lin",
        "email": "maya.lin@pulseboard.io",
        "role": "manager",
        "department": "Engineering"
      },
      "createdAt": "2026-12-17T09:05:00.000Z",
      "updatedAt": "2026-12-17T09:05:00.000Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 1,
    "totalPages": 1
  }
}
```

### 7. Get Single Project

- **Route:** `GET /api/v1/projects/:id`
- **Headers:** `Authorization: Bearer <jwt-token>`

### 8. Create Project

- **Route:** `POST /api/v1/projects` (`admin`, `manager`)
- **Headers:** `Authorization: Bearer <jwt-token>`
- **Request Body:**

```json
{
  "projectCode": "PRJ-101",
  "name": "Customer Portal Redesign",
  "client": "Northstar FinTech",
  "status": "in_progress",
  "priority": "high",
  "budget": 84000,
  "progress": 65,
  "dueDate": "2026-12-28",
  "description": "Rebuild self-service billing and onboarding workflows."
}
```

- **Response (`201 Created`):** Returns `{ success: true, data: <project> }`.

### 9. Update Project

- **Route:** `PATCH /api/v1/projects/:id` (`admin` on any project, `manager` on owned projects)
- **Headers:** `Authorization: Bearer <jwt-token>`
- **Request Body:**

```json
{
  "status": "in_review",
  "progress": 90
}
```

### 10. Delete Project

- **Route:** `DELETE /api/v1/projects/:id` (`admin` only)
- **Headers:** `Authorization: Bearer <jwt-token>`
- **Response (`200 OK`):**

```json
{
  "success": true,
  "message": "Project PRJ-101 deleted successfully."
}
```

### Centralized Error Format

All validation, authorization, conflict, and runtime errors return a consistent envelope:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "details": [
      {
        "field": "budget",
        "message": "Minimum budget is 500."
      }
    ]
  }
}
```

## Local Setup & Testing

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env
# Set MONGODB_URI (MongoDB Atlas or local) and a strong JWT_SECRET

# 3. Run automated integration tests (uses mongodb-memory-server)
npm test

# 4. Type-check and build
npm run build

# 5. Start development server
npm run dev
```
