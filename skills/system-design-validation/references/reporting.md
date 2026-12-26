# Visual evidence and reporting

Save reproducible deliverables with actual collected data: test plan, benchmark scripts/config, environment manifest, raw results/histograms, time-series telemetry, analysis source, charts and final report. Redact secrets/PII. Keep observations separate from simulations and forecasts; label source, run count, sample count, units, and assumptions on every figure.

Required when relevant and supported by data:
- Offered vs achieved goodput by arrival rate; p50/p95/p99 latency vs load; mark SLO and last passing/first failing tested plateau.
- Error rate vs load, backlog slope/queue lag, saturation signals and resource use vs load/time.
- Time series for fault injection with fault start/end markers, recovery time and backlog drain.
- Scale-out throughput vs replicas, ideal linear reference, scaling efficiency and measured vs projected capacity (dashed separate forecast, range bands).
- Before/after distributions or per-run comparisons with uncertainty. Show per-run variability rather than unsupported error bars.
- Latency ECDF/histograms from raw samples or compatible histograms; never invent distributions from percentiles.
- For GPU scheduling: job waiting distribution, utilization, fairness and cost per successful job.

Use Matplotlib, Plotly or equivalent. Use readable axes/ticks/legends, actual data points, explicit units, honest scales and accessible colors. Do not smooth away failures or connect incomparable runs. Include exact observed values with charts. Don't fabricate charts when no data exists; provide a harness or clearly labeled model/simulation and list missing observations.

## Bundled chart script
`python scripts/plot_plateaus.py INPUT.csv OUTPUT_DIR --p99-ms 200 --error-pct 0.1 --max-backlog-slope 0`
Run with paths relative to the skill location or absolute paths. Requires Python and Matplotlib (use project/isolated environment). CSV contains one warmup-excluded plateau summary row per ascending unique load for one run/configuration. Use only when offered load and goodput refer to the same logical operation unit (one unique operation per offered request); otherwise adapt the chart and use separate units/axes:
`offered_rps,goodput_rps,p50_ms,p95_ms,p99_ms,error_pct,backlog_slope`
Backlog slope is jobs/s; error_pct is 0–100. These rows must come from measurement or be explicitly labeled simulated with `--source simulated`. Include WIP counts, run metadata, additional correctness/recovery checks in report. Script classifies only the three numeric thresholds; it cannot establish full SLO compliance. For repeats or multiple configs, use separate CSVs or extend analysis to show per-run points and uncertainty.

## Report structure
1. Executive verdict and capacity boundary (observed vs predicted).
2. System topology, SLOs, invariants, workload and environment.
3. Test matrix table with commands, observed evidence links, PASS/FAIL/NOT TESTED/INCONCLUSIVE.
4. Capacity curve and root-cause evidence; failure recovery chart and correctness findings.
5. Production estimate low/base/high, bottleneck formula, headroom, shared constraints, uncertainty.
6. Prioritized changes, estimated impact labeled hypothesis until measured, cost/complexity trade-offs and next experiment.
7. Reproduction instructions and raw evidence inventory.

## Engineering reading
Amazon Builders' Library; Google SRE Book; Brendan Gregg's USE Method; Jepsen analyses; Gil Tene on coordinated omission; Neil Gunther on USL; FoundationDB/TigerBeetle deterministic simulation testing. Consult primary documentation for tool-specific implementation details.
