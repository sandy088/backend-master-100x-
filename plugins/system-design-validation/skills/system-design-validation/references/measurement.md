# Benchmark procedure and bottleneck diagnosis

## Measurement discipline
- Prefer open-loop scheduled arrivals for incoming traffic independent of response time; track scheduled versus dispatched requests, dropped iterations and missed arrivals. Closed-loop fixed concurrency is appropriate for bounded clients but can mask overload. Avoid coordinated omission: measure from intended arrival where appropriate and disclose tool limitations. Avoid double correction.
- Pre-seed realistic data, define warm/cold cache cases, warm up separately, run steady plateaus and repeat (at least three if feasible). Record timestamps, load shape, durations, seed, target build, config, hardware, deployment, generator and monitoring overhead. Keep fixed variables and verify clocks.
- Measure latency at user boundary including queueing and deadline failures; distinguish success and failed distributions and label censored/timeouts. Merge compatible histograms/raw samples for aggregate percentiles; never average p99s, never report p99.9 without sufficient observations. Track counts and histogram precision. Report variability across runs; use bootstrap for independent run estimates (or block bootstrap for correlated time series), not spurious precision.
- Measure offered requests/s, admitted attempts/s, completed successful business operations/s (goodput), failures/timeouts/retries/drops, and backlog slope. Count unique operations separately from attempts; verify durable completion for asynchronous systems.
- RED method: rate, errors, duration per service and end-to-end. USE method: utilization, saturation, errors per resource. Four golden signals: latency, traffic, errors, saturation.

## Pinpoint root cause
| Layer | Signals and experiments |
|---|---|
| Generator | CPU, connection capacity, dropped arrivals, network bandwidth. Independently benchmark generator or add isolated generators. |
| Application | CPU per request, CPU throttling, event-loop lag, GC pauses, heap, allocation, threads, pools, locks. Flame graphs and heap profiles under representative load. |
| Database | Query plans, rows scanned, lock waits, transaction retries, buffer hit, connections, I/O waits, replication lag. Compare indexed queries and pool sizes in isolation. |
| Queue/broker | Produce/consume rates, partition skew, lag, processing age, rebalance, batch size, disk/network. Track backlog slope; adjust consumers/partition distribution experimentally. |
| Network | RTT, retransmissions, bandwidth, connection limits, DNS/TLS, cross-zone latency. Compare colocated vs realistic network; do not confuse average link utilization with burst saturation. |
| Storage | IOPS, throughput, latency, fsync, compaction, queue depths, volume limits. Run representative safe I/O tests only. |
| GPU | Utilization, VRAM, memory bandwidth, kernel time, data loading, startup and scheduling queue; isolate scheduler vs execution. |

Use off-CPU/lock profiling, flame graphs, distributed tracing, critical-path analysis, tail-latency amplification and head-of-line blocking diagnostics as indicated. A high CPU reading alone is not proof: demonstrate throughput plateau plus saturation and verify by changing the suspected constraint or isolating it. Track second-order bottlenecks after optimization. Separate experiment evidence from hypotheses; compare same workload and report effect sizes.
