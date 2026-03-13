# GS Group Agents Platform - Technical Foundation (Step 1)

## 1) Scope Analysis

This first delivery creates a production-oriented foundation for a multi-agent internal platform focused on e-commerce/dropshipping operations.

Current concrete goal:

- Deliver a robust monorepo baseline.
- Enable one initial agent (`Caio`) with extensible architecture.
- Keep external integrations abstracted, without locking business rules to providers.

Out of scope for this step:

- Real Shopify execution.
- Real OpenAI orchestration.
- Full authentication flows.
- Full domain implementation for all entity behaviors.

## 2) Monorepo Architecture Proposal

### Runtime apps

- `apps/dashboard`: internal operations panel (Next.js, Tailwind, shadcn-ready).
- `apps/api`: synchronous control plane (Fastify) for commands, job intake, health.
- `apps/worker`: asynchronous execution plane (BullMQ workers) for orchestration runs.

### Shared packages

- `packages/db`: Prisma schema + database client isolation.
- `packages/schemas`: Zod contracts shared between app boundaries.
- `packages/core`: cross-cutting types, env parsing, domain-safe primitives.
- `packages/agents`: agent abstractions and concrete agents (`Caio`).
- `packages/workflows`: orchestration contracts, workflow runtime, queue contracts.
- `packages/shopify`: isolated Shopify Admin GraphQL abstraction layer.
- `packages/observability`: structured logger + Sentry bootstrap and capture wrappers.
- `packages/ui`: reusable UI primitives for dashboard and future frontends.

## 3) Folder Tree

```text
/
├── apps/
│   ├── api/
│   ├── dashboard/
│   └── worker/
├── packages/
│   ├── agents/
│   ├── core/
│   ├── db/
│   ├── observability/
│   ├── schemas/
│   ├── shopify/
│   ├── ui/
│   └── workflows/
├── docs/
│   └── architecture.md
├── docker-compose.yml
├── package.json
├── pnpm-workspace.yaml
├── turbo.json
└── tsconfig.base.json
```

## 4) Responsibilities by App and Package

- `dashboard`: render operational status, submit workflow requests, and prepare review UX.
- `api`: validate payloads, enforce boundary contracts, enqueue workflow jobs.
- `worker`: consume queue jobs, execute workflow steps, call agents and tools.
- `db`: own persistence contract and relational model evolution.
- `schemas`: own API-safe schemas and discriminated unions.
- `core`: stable contracts shared without infrastructure coupling.
- `agents`: implement "thinking/planning" phase and strategy per mode.
- `workflows`: execute deterministic, stateful orchestration with step tracking.
- `shopify`: tool adapters for provider calls, isolated from agent orchestration logic.
- `observability`: logging/tracing/error capture utilities with no domain coupling.
- `ui`: shared component layer, no domain rules.

## 5) Initial Database Entities

Modeled entities and relationships:

- `users`
- `projects`
- `stores`
- `store_templates`
- `jobs`
- `job_steps`
- `agent_runs`
- `integrations`
- `approvals`
- `audit_logs`
- `pages`
- `menus`
- `products`

Design principles:

- `jobs` and `job_steps` hold orchestration lifecycle and step-level status.
- `agent_runs` captures agent-level execution traces apart from queue internals.
- `stores` and `store_templates` separate reusable preset/source visual blueprints from operational state.
- `pages`, `menus`, `products` store generated/derived storefront artifacts.
- `audit_logs` records immutable operational history for governance.

## 6) Initial Caio Flow

1. API receives validated request with one mode:
   - `create_from_scratch`
   - `clone_internal_store`
   - `external_reference_blueprint`
   - `setup_and_clone`
2. API enqueues BullMQ job (`caio.store.setup`).
3. Worker picks job and starts workflow orchestration.
4. Workflow executes deterministic steps:
   - validate command
   - run agent planning/execution (`Caio`)
   - prepare output state for review and persistence hooks
5. Agent decides actions by mode ("agent thinks"), workflow controls execution order ("workflow orchestrates"), tools execute side effects ("tool executes").
6. Workflow returns structured result and readiness for human review.

## 7) Key Architectural Decisions (and Why)

- **Monorepo with `pnpm` + `turbo`**: shared contracts and accelerated incremental builds.
- **Shared `schemas` package**: no schema drift between dashboard, API, worker, and agents.
- **Fastify + BullMQ split**: low-latency command intake vs resilient async execution.
- **Agent/workflow/tool separation**: enables multiple agents and provider swaps without business logic coupling.
- **Shopify abstraction isolated**: prevents provider SDK leakage into domain workflows.
- **Prisma in dedicated package**: clear data boundary and migration governance.
- **Structured logs + Sentry wrappers**: standardized observability across all runtimes.
- **Strong TypeScript + Zod boundaries**: safe contracts at compile time and runtime.
