# Mini Job Processing Platform

A robust, production-ready NestJS backend for managing and processing background jobs asynchronously using BullMQ and Redis, with guaranteed idempotency, role-based access control, rate-limiting, and retries.

## 🚀 Features
- **Authentication & Authorization**: JWT-based login, password hashing (bcrypt), and Role-Based Access Control (Admin/User).
- **Idempotency**: Prevents duplicate task creation via a strict `idempotencyKey` checked at both the service layer and database unique constraint. Returns `HTTP 200 OK` for existing tasks and `HTTP 201 Created` for new ones.
- **Asynchronous Processing**: Background workers powered by BullMQ & Redis.
- **Resilience**: 
  - **Retries**: Configured with Exponential Backoff (1s, 2s, 4s).
  - **Dead Letter Queue (DLQ)**: Tasks failing over 3 times are permanently logged as `FAILED` in the database via a globally registered `QueueEventsListener`.
- **Throttling/Rate Limiting**: Redis Fixed Window rate limiting based on task type (e.g. `email` -> 5/min, `report` -> 2/min). Uses BullMQ `DelayedError` to avoid consuming retry attempts.
- **Admin Dashboard APIs**: Reprocess permanently failed tasks and view system-wide metrics.
- **Database Migrations**: TypeORM migration infrastructure for production-ready schema management.
- **API Documentation**: Auto-generated Swagger UI accessible at `/api/docs` (non-production only).

## 🏗 Architecture Stack
- **Framework**: NestJS (TypeScript)
- **Database**: PostgreSQL (via TypeORM + Migrations)
- **Queue/Broker**: Redis (via BullMQ)
- **Validation**: class-validator & class-transformer
- **Documentation**: @nestjs/swagger

## ⚙️ Setup & Installation

**Prerequisites:** Node.js (v18+), PostgreSQL, and Redis instance running locally or via Docker.

### 1. Environment Variables
Copy `.env` and configure your local credentials:
```bash
cp .env .env.local
```
Ensure `DB_HOST`, `DB_PORT`, `REDIS_HOST`, and `REDIS_PORT` point to valid instances.

### 2. Install Dependencies
```bash
npm install
```

### 3. Database Setup
```bash
# Run migrations to create tables
npm run migration:run

# Seed an admin user (email: admin@example.com, password: Admin123!)
npm run seed:admin
```

### 4. Run the Application
```bash
# Development (with hot reload)
npm run start:dev

# Production build
npm run build && npm run start:prod
```

## 📚 API Endpoints (Swagger)
Once the server is running on `http://localhost:3000`, open your browser and navigate to:
**[http://localhost:3000/api/docs](http://localhost:3000/api/docs)**

### Key Flows
1. **User Registration/Login**: Create a user via `POST /api/auth/register` and grab the token from `POST /api/auth/login`. Inject this token into Swagger's "Authorize" lock icon.
2. **Add a Task**: Call `POST /api/tasks` with an `idempotencyKey`. The backend immediately queues the task to BullMQ and returns `PENDING`.
3. **Check Status**: Call `GET /api/tasks` to view your paginated task list. Watch the status transition automatically to `PROCESSING` and eventually `COMPLETED` (or `FAILED` after 3 retries).
4. **Admin Features**: Login with an Admin user role to call `POST /api/tasks/:id/reprocess` or `GET /api/metrics`.

## 🔧 Available Scripts

| Command | Description |
|---|---|
| `npm run start:dev` | Start in development mode with hot reload |
| `npm run build` | Build the production bundle |
| `npm run start:prod` | Start the production server |
| `npm run seed:admin` | Create a default admin user |
| `npm run migration:generate` | Generate a new migration from entity changes |
| `npm run migration:run` | Run pending migrations |
| `npm run migration:revert` | Revert the last migration |
| `npm run test:retry` | Integration test: Worker retry & DLQ |
| `npm run test:rate-limit` | Integration test: Per-task-type rate limiting |

## 📦 Project Structure
```
src/
├── auth/           # JWT strategies, guards, registration & login
├── common/         # Shared guards, decorators, filters, base entity
├── config/         # TypeORM, BullMQ, env validation, migration CLI config
├── migrations/     # TypeORM database migrations
├── mock/           # MockModule — simulates background task processing
├── seeds/          # Database seeders & integration test scripts
├── tasks/          # Task CRUD, queuing, metrics controller & DTOs
├── users/          # User entity, enums (roles)
├── worker/         # TasksProcessor, TasksEventsListener (DLQ)
├── app.module.ts   # Root module
└── main.ts         # Application entry point
```

## 🛡 System Design Highlights
- **Event-Driven Resilience**: Task execution errors do not bring down the master Node event loop. BullMQ `DelayedError` is heavily utilized to preserve retry exhaustion counters during intentional throttling.
- **Fail-Fast**: Global Exception Filter catches all HTTP exceptions and standardizes error responses.
- **Dependency Inversion**: Clean code patterns separate the Controller route, Service logic, and Worker processing into deeply isolated layers.
- **MockModule Separation**: Task processing simulation lives in a dedicated `MockModule`, injected into the worker via NestJS DI — following the Single Responsibility Principle.

## 🧠 Design Decisions & Tradeoffs

### Idempotency — Dual-Layer Protection
**Decision:** Idempotency is enforced at both the service layer (pre-check via `findOne`) and the database layer (UNIQUE constraint on `idempotency_key`).  
**Why:** The service-level check prevents unnecessary write operations in the common case. The DB constraint acts as a safety net for race conditions where two concurrent requests pass the service check simultaneously. The `23505` error code (unique_violation) is caught gracefully and the existing task is returned.  
**Tradeoff:** Two queries instead of one in the happy path, but this guarantees correctness under concurrency.

### Rate Limiting — Redis Fixed Window + BullMQ DelayedError
**Decision:** Per-task-type rate limiting is implemented using Redis `INCR`/`EXPIRE` (fixed window counter) combined with BullMQ's `DelayedError`.  
**Why:** `DelayedError` is a special BullMQ exception that moves the job back to the delayed queue **without consuming a retry attempt**. This means rate-limited jobs are not penalized — they simply wait and try again.  
**Alternatives considered:** Token bucket algorithm (more complex, smoother distribution) and BullMQ's built-in rate limiter (per-queue, not per-task-type). The fixed window approach was chosen for simplicity and per-type granularity.  
**Tradeoff:** Fixed window can allow burst traffic at window boundaries, but this is acceptable for the MVP scope.

### Dead Letter Queue — BullMQ QueueEvents Listener
**Decision:** Permanently failed tasks are detected via a `QueueEventsListener` that listens to the `failed` event and checks `job.attemptsMade >= 3`.  
**Why:** This is event-driven (no polling) and uses BullMQ's authoritative `attemptsMade` counter rather than relying on the Postgres counter, which could drift under edge cases.  
**Alternative considered:** A cron job that periodically scans for stuck tasks. The event-driven approach is more responsive and resource-efficient.

### Priority Mapping — String to Number
**Decision:** Task priorities are stored as human-readable strings (`high`, `normal`, `low`) in PostgreSQL but mapped to numeric values (`1`, `5`, `10`) when pushed to BullMQ.  
**Why:** BullMQ uses numeric priorities where lower numbers = higher priority. String enums in the DB improve readability and API ergonomics, while the numeric mapping ensures correct queue ordering.

### Database Migrations — TypeORM CLI
**Decision:** TypeORM migrations are used for schema management alongside `synchronize: true` in development.  
**Why:** `synchronize` accelerates development iteration, while migrations provide a safe, version-controlled path for production deployments. A separate `typeorm-cli.config.ts` DataSource is used because the TypeORM CLI runs outside the NestJS DI container.  
**Production behavior:** `migrationsRun: true` ensures migrations auto-execute on app startup.

### Swagger — Non-Production Only
**Decision:** Swagger UI is only mounted when `NODE_ENV !== 'production'`.  
**Why:** API documentation endpoints should not be exposed in production for security reasons. This prevents potential information leakage about internal API structure.

### Separate Metrics Endpoint
**Decision:** Metrics are served from a dedicated `MetricsController` at `GET /api/metrics` rather than being nested under `/tasks`.  
**Why:** Metrics are a cross-cutting concern, not specific to task CRUD operations. A separate controller follows the Single Responsibility Principle and makes the API more intuitive.

### Background Worker Isolation
**Decision:** The worker (`TasksProcessor`) lives in a separate `WorkerModule` that imports `TasksModule` and `MockModule`.  
**Why:** This separation allows the worker to be deployed independently in a microservices architecture. The worker only depends on `TasksService` for status updates and `MockService` for task execution simulation, not on any HTTP-layer concerns.
