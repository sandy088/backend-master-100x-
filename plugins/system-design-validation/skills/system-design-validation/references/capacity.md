# Workload and capacity models

## Define demand
- Convert DAU/MAU to operations per active user, active window, peak-to-average multiplier, traffic mix, payloads, fan-out, cache hit rate, retries, and read/write amplification. Do not confuse active accounts, open sockets, in-flight requests, RPS, messages/s or concurrent jobs.
- Model sessions, connection churn, TLS, skewed keys/tenants, bursts, regional distribution, and realistic data cardinality. Distinguish request arrival from worker completion.
- For each stage calculate traffic amplification (e.g. messages × recipients × write attempts), bytes/s, operations/s, storage/day and retention/replication. Include protocol overhead and storage indexes/compaction where material.
- Set SLOs and acceptance rules before testing; define acceptable sustained backlog slope, correctness failures, recovery RTO/RPO and measurement interval. A sample objective is p99 ≤ 200 ms and errors ≤ 0.1% with stable backlog, not a default guarantee.

## Models and formulas (state units and assumptions)
| Method | Application and caveat |
|---|---|
| Little's Law: L = λW | Stable system averages: in-flight work = throughput × mean residence time (seconds). Not a percentile formula; distinguish queue time from service time. |
| Utilization Law: U = X D | Per-resource utilization = throughput × service demand (resource-seconds/request); derive bottleneck ceiling from effective resource capacity / demand. Include background work and multiplicity. |
| Service demand analysis | Estimate CPU-seconds, DB operations, bytes, disk IOPS, VRAM and GPU service-seconds per unit of work; take the tightest feasible stage limit after fan-out, quotas and target utilization. |
| Queueing theory (M/M/1, M/G/1, G/G/c approximations) | Illustrate how delay rises near saturation; validate arrival/service distributions, independence and stationarity; real systems rarely match simple assumptions. |
| Amdahl's Law: S(n)=1/(s+(1-s)/n) | Illustrate speedup limited by serial fraction for a fixed workload; not a universal throughput model. |
| Universal Scalability Law: C(n)=n/[1+α(n-1)+βn(n-1)] | Fit observed multi-size measurements to contention/coherency model. Report fit residuals, uncertainty and tested range; never fit from a single point or imply guaranteed extrapolation. |
| Roofline / arithmetic intensity | For compute/GPU jobs, compare memory bandwidth and compute ceilings; verify actual utilization and workload shape. |
| Sensitivity analysis | Vary uncertain inputs including cache hit, fan-out, payloads, peak traffic, service demand and node failure; rank strongest drivers. |
| Monte Carlo simulation | Use only justified input distributions and fixed seed; distinguish modeled probability from observed failures. Report assumptions and sensitivity. |
| Capacity headroom / N+1 | Reserve capacity for failure, bursts, maintenance and growth. Account for non-linear scaling and shared dependencies, not just replica count. |

## Production extrapolation protocol
1. Record topology, CPU model/cores and throttling, RAM, disk, NIC, network RTT, container limits, versions, dataset size, cache state and traffic generator. Local multi-container experiments share CPU/disk/network; constrain resources and instrument them for relative comparisons, not production proof.
2. Calibrate component service demand in representative environments. Prefer separate generator and target machines; validate on the intended instance class, network and realistic dataset. Measure single-node/replica then multiple replica counts, scale-up and scale-out. Account for shared DB/broker, replica quorum, cross-AZ RTT, data skew and provider limits.
3. Use sustainable throughput only: highest *tested* steady plateau satisfying all SLOs and stable queues. Provide bracket between last passing and first failing plateau; if no failing level, label lower bound. If no passing level, do not infer one. Consider overload/recovery separately.
4. Estimate low/base/high production scenarios, with measured vs assumed input table and equations/units. Add explicit headroom and failure scenario capacity (e.g. one node unavailable); account for shared bottlenecks and replication. Report uncertainty, sensitivity and costs only from verified prices or explicitly supplied assumptions.
5. Design a next validation run at representative scale and specify which evidence would falsify the projection. Never present modeled user counts as tested users.

## GPU job scheduler
Measure arrival and completion rate, queue wait percentiles, time to provision, execution duration, image/data transfer, cold start, GPU/VRAM usage, fragmentation, allocation failures, fairness, preemption/checkpoint overhead, lost/duplicate jobs and cost per successful job. Separate scheduler throughput from actual GPU fleet work capacity. Model heterogeneous GPU types, resource requirements, job durations and quotas.
