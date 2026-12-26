# Test matrix

Select tests from explicit risks, not from checklist completion. Each test records hypothesis, setup, fault/workload, expected invariants/SLOs, observations, verdict, reproducible command and cleanup.

| Technique | Purpose |
|---|---|
| Unit / integration / contract / end-to-end | Verify core behavior and real dependency semantics, API compatibility, critical paths. Use disposable real DB/broker where mocks hide semantics. |
| Property-based / metamorphic testing | Generate edge cases and assert invariants across transformations; retain failing seeds and minimize cases. |
| Concurrency / race testing | Force overlapping writes, stale lease owners, replays, duplicate requests and cancellation; assert final state and external effects. |
| Model-based / state-machine testing | Compare generated operations to a reference transition model, including crash and retry transitions. |
| Deterministic simulation testing | Seed schedules, virtual clocks, faults and deterministic dependencies; replay failures, label simulation vs real runtime. |
| Linearizability / Jepsen-style history checking | Record invocation/completion times, results, ambiguous outcomes, operation identity and consistency model. Check appropriate object model; do not infer linearizability from absence of mismatches. |
| Formal verification (TLA+, Alloy) | Model-check critical state machine/safety/liveness properties when justified; specify bounds, assumptions and refinement gap. |
| Load / steady-state | Verify SLOs at representative offered load after warmup. |
| Ramp / breakpoint / saturation | Step through increasing arrival rates until SLO or stable backlog fails; refine the boundary, respect stopping conditions. |
| Stress / overload / recovery | Above expected load, check admission control, bounded memory, graceful degradation and recovery time. Stop before unsafe conditions. |
| Spike / burst | Sudden realistic traffic or connection surge; examine queue amplification, autoscale lag and tail latency. |
| Soak / endurance | Sustained representative load, enough time for GC/compaction/TTL/reconnect cycles; watch leaks, resource drift and latency degradation. |
| Scalability / elasticity | Compare replica counts and resource sizes; capture efficiency, shared bottlenecks, scale-out/in transient and costs. |
| Chaos / fault injection | Controlled failure of one dependency, process or network path, then combinations as needed; verify business invariants and recovery. |
| Performance regression | Compare same environment/config and workloads; repeat, quantify noise, gate statistically and practically significant changes. |
| Security / isolation | Authorization, tenant quotas, abuse rate limits and data boundaries; avoid disruptive external testing. |
| DR / backup restore | Test restored data and measured RPO/RTO, not merely presence of backups. |

## Fault matrix for distributed systems
- Process crash immediately before/after DB commit, message publish, ack or checkpoint; kill/restart worker; verify no lost acknowledged work and deduplicate effects where promised.
- Dependency latency, timeouts, unavailability, retries, token expiry, pool exhaustion; observe backpressure, bulkheads, circuit breakers and retry amplification.
- Network delay, packet loss, asymmetric partition, healing, reordering/duplicate delivery; distinguish actual network faults from mocked errors. Validate leader/fencing authority and stale writers.
- Disk full/slow, memory pressure, CPU throttling, broker lag, hot partitions, cache eviction/stampede, rolling deployments and graceful drain.
- Test time-to-detect, time-to-recover, backlog drain, data divergence/reconciliation, RPO/RTO and post-recovery steady state. Never equate HTTP availability with data correctness.
- Include failure after peak load and recovery after trigger removal to reveal metastable failures.

## Tools by task
Use existing project toolchain first; check installed versions and current docs before generating version-specific code. k6/Vegeta/wrk2 for HTTP as appropriate; Gatling/Locust for multi-step workloads (verify arrival semantics); ghz for gRPC; protocol-aware WebSocket/client harness for persistent sessions; Kafka perf tools or business-level producers/consumers for broker tests; pgbench for DB microbenchmarks; Testcontainers for isolated dependencies; fast-check/Hypothesis for generated cases; Toxiproxy or isolated netem for network faults; Jepsen/Porcupine for appropriate history checking. Prometheus/OpenTelemetry and Grafana for telemetry, py-spy/perf/pprof/Node CPU profiles for diagnosis. Pick tools based on protocol and assertions; do not install everything.
