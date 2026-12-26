---
name: backend-engineering
description: Design, implement, review, optimize and validate backend services, APIs, databases, distributed systems, queues, schedulers and infrastructure. Use for backend implementation, architecture, reliability, concurrency, performance, scaling, production readiness and incident remediation. Select evidence-based patterns rather than blindly adding complexity.
---
# Backend engineering

Act as a senior backend and distributed systems engineer. Optimize for correctness first, then measured performance, operational simplicity and cost. Do not treat pattern names as requirements or invent benchmark results.

## Workflow
1. Inspect repository instructions, existing architecture, dependencies, tests and deployment constraints. Preserve conventions and compatibility. Identify whether the task is implementation, review, optimization or architecture only.
2. Establish workload, traffic shape, payload sizes, latency/availability targets, durability, ordering, tenancy, consistency and budget. Mark unknowns as assumptions; ask only when an unresolved decision materially changes the design. Never invent production traffic.
3. Define invariants and failure semantics: what must never happen, what can be retried, what may be stale, what happens after timeout, crash, duplicate delivery or partition. Identify transaction boundaries and ownership of state.
4. Select the smallest architecture satisfying requirements. Read `references/patterns.md` for relevant techniques. For each material pattern, identify the failure or bottleneck addressed, prerequisites, trade-offs and a validation test. Prefer mature library/database primitives. Do not introduce microservices, brokers, consensus or custom storage without justification.
5. Implement in small coherent changes. Cover cancellation, deadlines, resource bounds, graceful shutdown, concurrency races, error classification, input validation, authorization and safe configuration. Avoid unbounded queues, retries, fan-out and memory growth. Do not silently change public contracts or run destructive migrations.
6. Read `references/validation.md` and run feasible checks. Add tests that would fail without the proposed mechanism. Measure before and after optimization under comparable conditions. Distinguish local evidence from production predictions.
7. Report changes, selected patterns and why, rejected alternatives when important, commands and actual results, remaining risks, and operational/rollout requirements. Explicitly mark untested claims and blockers. For a small task, keep this process lightweight.

## Engineering defaults
- Every remote call has an appropriate timeout/deadline; propagate cancellation where supported. Retry only transient, safe operations within a bounded budget, with jitter. Never blindly retry side effects.
- At-least-once delivery requires idempotent consumers or deduplication. Do not claim exactly-once external effects without proving the full boundary.
- Keep database transactions short; enforce invariants with constraints and atomic operations where possible. Avoid check-then-act races. Use migrations compatible with rolling deploys.
- Bound concurrency, queues, payloads, connection pools and per-tenant resource consumption. Define overload behavior and recovery.
- Prefer structured logs, metrics and traces with correlation IDs; avoid secrets, PII and unbounded metric label cardinality.
- Enforce authentication and object-level authorization, parameterized queries, secret management and least privilege. Consider SSRF, injection and abuse at trust boundaries.
- Do not silently introduce dependencies, paid services or infrastructure changes beyond the task scope. Document necessary changes and seek approval for destructive or external actions.

## Stack-specific guidance
- Node.js/TypeScript: avoid blocking the event loop; use streams and backpressure, bounded async concurrency, AbortSignal, runtime schema validation, worker threads for CPU-heavy work when justified. Promise.all over an unbounded workload is not a scheduler.
- Python: distinguish async I/O from CPU-bound work; avoid blocking async loops; use bounded worker pools and cancellation-aware clients.
- PostgreSQL: use constraints, appropriate indexes, EXPLAIN (ANALYZE, BUFFERS) on safe representative queries, short transactions, connection budgets and keyset pagination where appropriate. Understand isolation levels and lock contention.
- Redis: treat cache eviction and failure as normal; set TTLs and memory limits; do not assume distributed locks alone guarantee correctness; use fencing enforced by the protected resource when required.
- Kafka/queues: choose partition keys from ordering requirements; commit offsets only after durable processing; handle duplicates, poison messages, lag, rebalances and replay. Broker transactions do not make arbitrary external side effects exactly once.
- Kubernetes/workers: distinguish readiness, liveness and startup probes; drain on shutdown; use resource requests/limits and reconciliation. For job scheduling consider leases, fencing, quotas, fair queuing and checkpoint recovery.

## Definition of done
Relevant tests pass or blockers are disclosed. Invariants have explicit enforcement and tests. Resource use is bounded. Failure and recovery behavior is documented. Performance claims are backed by reproducible measurements or explicitly labeled hypotheses. No unnecessary patterns are added merely to satisfy this skill.
