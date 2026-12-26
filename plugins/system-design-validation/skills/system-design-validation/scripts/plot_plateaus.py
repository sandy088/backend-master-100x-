"""Plot one ordered plateau experiment. Does not generate benchmark data."""
import argparse
import csv
import json
import math
from pathlib import Path

FIELDS = ("offered_rps", "goodput_rps", "p50_ms", "p95_ms", "p99_ms",
          "error_pct", "backlog_slope")

def load(path):
    rows = []
    with open(path, newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        if not set(FIELDS).issubset(reader.fieldnames or []):
            raise ValueError("CSV must contain: " + ",".join(FIELDS))
        for i, raw in enumerate(reader, 2):
            try:
                r = {k: float(raw[k]) for k in FIELDS}
            except (ValueError, TypeError) as exc:
                raise ValueError(f"Invalid numeric value on row {i}") from exc
            if not all(map(math.isfinite, r.values())):
                raise ValueError(f"Non-finite value on row {i}")
            if not (r["offered_rps"] > 0 and r["goodput_rps"] >= 0
                    and 0 <= r["p50_ms"] <= r["p95_ms"] <= r["p99_ms"]
                    and 0 <= r["error_pct"] <= 100):
                raise ValueError(f"Invalid metrics on row {i}")
            if rows and r["offered_rps"] <= rows[-1]["offered_rps"]:
                raise ValueError("Use ascending unique load plateaus for one run")
            rows.append(r)
    if not rows:
        raise ValueError("No measurements")
    return rows

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("csv")
    p.add_argument("output_dir")
    p.add_argument("--p99-ms", type=float, required=True)
    p.add_argument("--error-pct", type=float, required=True)
    p.add_argument("--max-backlog-slope", type=float, required=True)
    p.add_argument("--source", choices=("measured", "simulated"), default="measured")
    a = p.parse_args()
    if not all(math.isfinite(x) for x in (a.p99_ms, a.error_pct, a.max_backlog_slope)) or a.p99_ms < 0 or not 0 <= a.error_pct <= 100 or a.max_backlog_slope < 0:
        p.error("Invalid thresholds")
    rows = load(a.csv)
    good = [r["p99_ms"] <= a.p99_ms and r["error_pct"] <= a.error_pct
            and r["backlog_slope"] <= a.max_backlog_slope for r in rows]
    first_fail = next((i for i, ok in enumerate(good) if not ok), len(rows))
    summary = {"source": a.source, "input": str(a.csv),
               "thresholds": {"p99_ms": a.p99_ms, "error_pct": a.error_pct,
                              "max_backlog_slope": a.max_backlog_slope},
               "numeric_thresholds_only": True,
               "passing_prefix_max_offered_rps": rows[first_fail-1]["offered_rps"] if first_fail else None,
               "first_failed_offered_rps": rows[first_fail]["offered_rps"] if first_fail < len(rows) else None,
               "nonmonotonic": any(good[first_fail:]),
               "plateaus": [dict(r, meets_numeric_thresholds=ok) for r, ok in zip(rows, good)]}
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    out = Path(a.output_dir)
    out.mkdir(parents=True, exist_ok=True)
    x = [r["offered_rps"] for r in rows]
    fig, axes = plt.subplots(2, 2, figsize=(12, 8), layout="constrained")
    fig.suptitle(f"{a.source.capitalize()} plateau results — numeric thresholds only")
    ax = axes[0][0]
    ax.plot(x, x, "--", color="gray", label="Offered (reference)")
    ax.plot(x, [r["goodput_rps"] for r in rows], "o-", label="Successful goodput")
    ax.set_ylabel("Operations/s")
    ax.legend()
    ax = axes[0][1]
    for key in ("p50_ms", "p95_ms", "p99_ms"):
        ax.plot(x, [r[key] for r in rows], "o-", label=key.split("_")[0])
    ax.axhline(a.p99_ms, linestyle="--", color="#b45309", label="p99 threshold")
    ax.set_ylabel("Latency (ms)")
    ax.legend()
    for ax, key, limit, ylabel in (
        (axes[1][0], "error_pct", a.error_pct, "Error rate (%)"),
        (axes[1][1], "backlog_slope", a.max_backlog_slope, "Backlog growth (jobs/s)")):
        ax.plot(x, [r[key] for r in rows], "o-")
        ax.axhline(limit, linestyle="--", color="#b45309", label="Threshold")
        ax.set_ylabel(ylabel)
        ax.legend()
    for ax in axes.flat:
        ax.set_xlabel("Offered load (requests/s)")
        ax.grid(alpha=.2)
        if first_fail < len(rows):
            ax.axvline(x[first_fail], color="#b91c1c", linestyle=":", alpha=.8)
    fig.savefig(out / "plateau-results.png", dpi=170)
    plt.close(fig)
    (out / "plateau-summary.json").write_text(json.dumps(summary, indent=2) + "\n")
    print(json.dumps({k: v for k, v in summary.items() if k != "plateaus"}, indent=2))

if __name__ == "__main__":
    main()
