# Pattern selection catalog
Use only techniques justified by the workload. Each entry gives a trigger and a caution or proof obligation.

| Technique | Use when / validate |
|---|---|
| Transactional outbox + CDC | DB state and event publication must not diverge; atomically persist outbox, test crash after commit, deduplicate relay deliveries. |
| Idempotency keys / transactional inbox | Retried requests or duplicate events can repeat effects; scope keys, atomically record result, reject conflicting payloads, define retention. |
| Saga / compensation | Multi-service business operation cannot use one transaction; define compensations and irreversible steps; test partial failure. |
| Durable workflows | Long-lived jobs must resume after crashes; persist progress and make activities retry-safe. |
| Backoff with jitter / retry budgets | Transient errors and retry storms; cap attempts and total time; test overload. |
| Circuit breaker / bulkhead isolation | Failing dependency threatens healthy work; isolate pools and test half-open recovery. |
| Backpressure / bounded queues | Producers outrun consumers; define blocking, rejection or durable buffering; verify memory bounds. |
| DLQ | Poison messages cannot progress; preserve context safely, alert, define replay and ordering consequences. |
| Leases / fencing tokens | Distributed ownership may expire; enforce monotonically increasing tokens at protected resource; test paused stale owner. |
| Quorum replication / consensus | Replicated state needs explicit consistency; use mature systems, distinguish quorum overlap from linearizability; test partitions. |
| Anti-entropy / read repair | Eventual replicas diverge; define conflict resolution and convergence; account for tombstones. |
| Phi accrual failure detection | Variable heartbeat latency; tune suspicion and false positives; never equate suspicion with proof of failure. |
| Split-brain prevention | Competing leaders risk conflicting writes; use consensus-backed authority and fencing. |
| Zero-copy I/O | Profiling shows copying overhead; verify actual copy reduction and compatibility with TLS/runtime. |
| Lock-free structures | Measured contention in suitable shared-memory code; prefer proven libraries and verify memory semantics. |
| Adaptive batching | Per-operation overhead dominates; bound batch delay and size; measure tail latency. |
| Consistent / rendezvous hashing | Membership changes require limited key movement; measure skew and hot keys. |
| Connection pooling | Connection setup expensive; budget across replicas, monitor wait time. |
| Request coalescing / singleflight | Identical concurrent cache misses; scope by authorization and key; bound waiters. |
| Cache stampede protection | Expiration bursts; jitter TTL, singleflight or stale-while-revalidate when staleness is acceptable. |
| Bloom filters | Expensive negative lookups; account for false positives and update consistency. |
| Hedged requests | Tail latency dominated by stragglers; only safe requests, cancel losers, budget extra load. |
| Scatter-gather | Parallel shard queries; bound fan-out and deadlines; define partial results. |
| Adaptive concurrency limiting | Dependency saturation varies; use feedback, stability bounds and overload tests. |
| Work stealing | Uneven independent work across workers; preserve affinity and ordering constraints. |
| MVCC / snapshot isolation | Concurrent database transactions; understand write skew and version retention. |
| WAL / LSM trees | Storage durability or write-heavy storage selection; use mature engines, test recovery and compaction costs. |
| Optimistic concurrency control | Conflicts uncommon; use version checks and bounded retries. |
| Materialized views | Expensive repeated reads; define refresh lag and recovery. |
| Adaptive partitioning / hot partition mitigation | Skew or growth overloads shards; measure distribution, migration and ordering trade-offs. |
| Keyset pagination | Deep ordered scans; stable unique sort key and matching index. |
| Event sourcing / CQRS | History or independent read models genuinely required; version events, replay and projection lag; not a default. |
| Load shedding / admission control | Overload threatens availability; reject early, prioritize critical work, test recovery. |
| Graceful degradation | Optional dependencies fail; define safe fallback and stale-data policy. |
| Deadline propagation | Downstream work outlives requests; propagate remaining budget and cancel. |
| Cell-based architecture / shuffle sharding | Tenant failures need limited blast radius; measure isolation and operational cost. |
| Control plane / data plane | Orchestration differs from execution; define durable desired state and independent failure domains. |
| Reconciliation loops | Actual state can drift; idempotently converge, bound retries and handle concurrent controllers. |
| Weighted fair queuing / quotas | Multi-tenant starvation; test fairness and resource accounting. |
| GPU-aware bin packing | Schedule heterogeneous GPU jobs; respect VRAM, topology, capabilities and fragmentation; compare utilization and wait times. |
| Checkpoint recovery / graceful draining | Long jobs or rolling deploys; validate resume and avoid duplicate effects. |
| Head-of-line blocking mitigation | Slow work delays unrelated work; separate queues or multiplex safely. |
| Metastable failure mitigation | System remains overloaded after trigger ends; bound amplification and test recovery after load subsides. |

## Primary reading
- https://aws.amazon.com/builders-library/
- https://sre.google/sre-book/table-of-contents/
- https://jepsen.io/
- https://martin.kleppmann.com/
- https://www.brendangregg.com/
- https://tigerbeetle.com/blog/
