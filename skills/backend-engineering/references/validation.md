# Validation playbook
Choose tests proportional to risk; never run disruptive experiments against production without explicit authorization.

1. Correctness: unit, integration and contract tests; property-based tests for invariants; concurrency tests for duplicate requests, races and stale owners. Use real dependencies in isolated test environments where semantics matter.
2. Distributed correctness: deterministic simulation testing with seeded schedules and virtual time where feasible; inject crashes, delays, partitions, duplicate/reordered messages and restarts. Record seeds and histories. Use linearizability checking or Jepsen-style histories only for claimed consistency models and suitable workloads.
3. Performance: baseline then change one variable; use open-loop arrival rates for externally driven traffic, record offered and achieved throughput, errors, dropped iterations, p50/p95/p99/p99.9 (only with sufficient samples), queue lag, CPU, RSS, GC, event-loop lag, disk/network and DB pool waits. Avoid coordinated omission; account for client-side saturation. Use closed-loop tests when modeling bounded concurrent clients.
4. Capacity: ramp to saturation, define maximum sustainable throughput by explicit latency/error SLO and stable backlog, then test overload and recovery. Include burst, skewed-key, realistic payload and cache cold/warm scenarios. Soak test for leaks and resource drift. Do not extrapolate laptop results to production as fact.
5. Isolation: use separate load generators and target hosts for credible capacity measurements; monitor both. Record hardware, limits, topology, versions, dataset, duration, warmup, arrival model and commands. Repeat runs and report variation. Local containers are useful for correctness and relative comparisons but share resources.
6. Profiling: flame graphs, heap profiles, allocation rates, lock contention, query plans and I/O wait; optimize measured bottlenecks. Evaluate tail latency amplification and fan-out.
7. Operations: test dependency outages, graceful shutdown, rolling migration compatibility, backup restore, replay, alerting, resource exhaustion and recovery time. Define rollback and verify telemetry. Security tests include tenant isolation, authorization, injection, rate limits and secret leakage.

## Evidence report template
- Hypothesis / invariant:
- Environment and reproducible command:
- Workload and acceptance threshold:
- Observed results (or NOT RUN):
- Bottleneck / failure mode:
- Change and comparison:
- Limitations, remaining risks and next experiment:
