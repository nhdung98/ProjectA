"""Independent verification of the A-36 decision record and the A-55 section 8.2 claims.

    python -m scripts.verify_roundB

Recomputes every number quoted in reports/protocol3/roundB/decision_record.md and
reports/protocol3/roundB-subtype-errors/section_8_2.md directly from the Round B submission ZIPs,
the prepared dataset and the frozen config. It deliberately does NOT import src.p3: metrics, the
correlated t-test, META-SELECT, the equivalence rule, Wilson intervals and grid-edge counts are
re-implemented here, so an error in the project code would show up as a mismatch.

Writes reports/protocol3/roundB/verification.md and exits with status 1 if any check fails.
"""
import io
import json
import sys
import zipfile
from pathlib import Path

import numpy as np
import pandas as pd
from scipy import stats
from sklearn.metrics import f1_score

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "reports/protocol3/roundB/verification.md"
LABELS = ["LMS", "DDLPS", "UPS", "MFS", "SS", "MPNST"]
Z = stats.norm.ppf(0.975)
CHECKS = []


def check(group, claim, claimed, actual, digits=None):
    """Record one claim. With digits, compare after rounding the recomputed value to the quoted precision."""
    if digits is not None:
        actual_cmp = round(float(actual), digits)
        ok = abs(actual_cmp - float(claimed)) < 10 ** (-digits) / 2 + 1e-12
        shown = f"{float(actual):.{digits + 3}f}"
    else:
        ok = actual == claimed
        shown = str(actual)
    CHECKS.append(dict(group=group, claim=claim, claimed=str(claimed), actual=shown, ok=bool(ok)))


# ---------- load evidence (no project code) ----------
config = json.loads((ROOT / "configs/protocol3.json").read_text(encoding="utf-8"))
runs = {}
for path in sorted((ROOT / "results/p3/submissions").glob("member*/roundB-*.zip")):
    archive = zipfile.ZipFile(path)
    for name in sorted({n.split("/")[0] for n in archive.namelist() if "/" in n}):
        read = lambda f: archive.read(f"{name}/{f}")
        runs[name] = dict(manifest=json.loads(read("manifest.json")),
                          predictions=pd.read_csv(io.BytesIO(read("predictions.csv"))),
                          search=pd.read_csv(io.BytesIO(read("search_results.csv"))),
                          warnings=pd.read_csv(io.BytesIO(read("warnings.csv"))))
order = [s["id"] for s in config["pipelines"]]
eligible = config["selection"]["eligible"]
rank = {p: i for i, p in enumerate(config["selection"]["simplicity_order"])}
rules = config["analysis"]
FOLDS = [(r, f) for r in (1, 2, 3) for f in range(1, 6)]


def macro(t, p):
    return f1_score(t, p, labels=LABELS, average="macro", zero_division=0)


def repeat_scores(pred):
    return [macro(g.true_subtype, g.predicted_subtype) for _, g in pred.sort_values("repeat").groupby("repeat")]


def fold_scores(pred):
    s = {k: macro(g.true_subtype, g.predicted_subtype) for k, g in pred.groupby(["repeat", "fold"])}
    return np.array([s[k] for k in FOLDS])


def ttest(d, rope, rho=rules["rho"]):
    d = np.asarray(d, float)
    n = len(d)
    post = stats.t(n - 1, d.mean(), np.sqrt(1 / n + rho / (1 - rho)) * d.std(ddof=1))
    worse, below = post.cdf(-rope), post.cdf(rope)
    return dict(mean=d.mean(), worse=worse, eq=below - worse, better=1 - below)


def wilson(k, n):
    p = k / n
    c = (p + Z * Z / (2 * n)) / (1 + Z * Z / n)
    h = Z * np.sqrt(p * (1 - p) / n + Z * Z / (4 * n * n)) / (1 + Z * Z / n)
    return max(0.0, c - h), min(1.0, c + h)


# ---------- A-36: provenance ----------
G = "A-36 evidence"
check(G, "14 pipeline runs in the 6 Round B ZIPs", 14, len(runs))
check(G, "All runs record training commit 02f4927", True,
      all(r["manifest"].get("git_commit", "").startswith("02f4927") for r in runs.values()))
check(G, "All runs complete, 15 outer folds each", True,
      all(r["manifest"]["status"] == "complete" and len(r["manifest"]["folds"]) == 15 for r in runs.values()))
check(G, "No warnings recorded in any Round B run", True, all(r["warnings"].empty for r in runs.values()))
p07 = runs["P07"]["manifest"]["folds"]
check(G, "P07 runtime 101 s per fit", 101,
      sum(f["inner_fit_seconds"] + f["refit_seconds"] for f in p07) / sum(f["fits"] for f in p07), 0)

# engine check
ref = pd.read_csv(ROOT / config["reference"]["run"] / "predictions.csv")
mine = runs["P02"]["predictions"].merge(ref, on=["repeat", "Sample ID"], suffixes=("", "_r1"))
check(G, "Engine check: P02 predictions identical to Round 1 (0/762 differ)", "0/762",
      f"{int((mine.predicted_subtype != mine.predicted_subtype_r1).sum())}/{len(mine)}")

# ---------- A-36: Table A and META-SELECT ----------
G = "A-36 META-SELECT"
means = {p: float(np.mean(repeat_scores(runs[p]["predictions"]))) for p in order}
folds = {p: fold_scores(runs[p]["predictions"]) for p in order}
check(G, "P02 mean macro-F1 0.772", 0.772, means["P02"], 3)
check(G, "P09 mean macro-F1 0.771", 0.771, means["P09"], 3)
check(G, "P03 own mean macro-F1 0.753", 0.753, means["P03"], 3)

for p in order:  # each pipeline's own inner winner must equal its declared selection
    s = runs[p]["search"].copy()
    s["m"] = s[[c for c in s if c.startswith("inner_")]].mean(axis=1)
    best = s.sort_values(["repeat", "fold", "m", "candidate"], ascending=[True, True, False, True]).groupby(["repeat", "fold"]).head(1)
    runs[p]["best"] = {(r.repeat, r.fold): r.candidate for r in best.itertuples()}
check(G, "Every pipeline's selected candidate is its inner-CV winner", True,
      all(runs[p]["best"][(f["repeat"], f["fold"])] == f["best_candidate"] for p in order for f in runs[p]["manifest"]["folds"]))

pool = []
for p in eligible:
    s = runs[p]["search"].copy()
    s["m"] = s[[c for c in s if c.startswith("inner_")]].mean(axis=1)
    pool.append(s.assign(pipeline=p, rank=rank[p]))
pool = pd.concat(pool)
winners = (pool.sort_values(["repeat", "fold", "m", "rank", "candidate"], ascending=[True, True, False, True, True])
           .groupby(["repeat", "fold"]).head(1))
meta = pd.concat([runs[w.pipeline]["predictions"].query("repeat == @w.repeat and fold == @w.fold") for w in winners.itertuples()])
meta_rep = repeat_scores(meta)
check(G, "META-SELECT mean 0.751", 0.751, np.mean(meta_rep), 3)
check(G, "META-SELECT SD 0.007", 0.007, np.std(meta_rep, ddof=1), 3)
for r, v in zip((1, 2, 3), (0.748, 0.759, 0.746)):
    check(G, f"META-SELECT R{r} {v}", v, meta_rep[r - 1], 3)
freq = winners.pipeline.value_counts().to_dict()
check(G, "META-SELECT winners P10 7, P09 4, P04 2, P07 2", {"P10": 7, "P09": 4, "P04": 2, "P07": 2}, freq)
check(G, "Each META-SELECT winner is its own pipeline's selection (no refit needed)", True,
      all(runs[w.pipeline]["best"][(w.repeat, w.fold)] == w.candidate for w in winners.itertuples()))

# ---------- A-36: 11 comparisons ----------
G = "A-36 comparisons"
claimed = {  # pair: (mean d, (worse, eq, better) at 0.01, (worse, eq, better) at 0.02)
    ("P02", "P03"): (-0.015, (0.567, 0.220, 0.213), (0.440, 0.424, 0.136)),
    ("P03", "P04"): (0.008, (0.242, 0.290, 0.468), (0.141, 0.540, 0.319)),
    ("P04", "P05"): (-0.033, (0.731, 0.139, 0.130), (0.638, 0.276, 0.086)),
    ("P05", "P06"): (0.002, (0.351, 0.253, 0.397), (0.242, 0.478, 0.280)),
    ("P06", "P07"): (0.012, (0.258, 0.217, 0.525), (0.175, 0.417, 0.408)),
    ("P06", "P08"): (-0.009, (0.492, 0.231, 0.277), (0.372, 0.441, 0.187)),
    ("P06", "P09"): (0.044, (0.039, 0.087, 0.874), (0.020, 0.186, 0.794)),
    ("P09", "P10"): (-0.021, (0.608, 0.176, 0.216), (0.505, 0.344, 0.151)),
    ("P06", "P11"): (-0.073, (0.975, 0.018, 0.007), (0.954, 0.043, 0.003)),
    ("P06", "P12"): (-0.037, (0.675, 0.108, 0.217), (0.614, 0.214, 0.173)),
    ("P09", "P13"): (-0.047, (0.805, 0.098, 0.097), (0.737, 0.198, 0.065)),
}
check(G, "The 11 pairs match the registered comparisons", set(claimed),
      {(a["from"], a["to"]) for a in config["ablations"]})
decided, max_eq = [], 0
for (a, b), (d, p1, p2) in claimed.items():
    for rope, probs in ((rules["rope"], p1), (rules["rope_sensitivity"], p2)):
        res = ttest(folds[b] - folds[a], rope)
        check(G, f"{a}->{b} ROPE ±{rope}: mean d {d:+.3f}", d, res["mean"], 3)
        for key, v in zip(("worse", "eq", "better"), probs):
            check(G, f"{a}->{b} ROPE ±{rope}: P({key}) {v:.3f}", v, res[key], 3)
        if max(res["worse"], res["eq"], res["better"]) >= rules["decision_probability"]:
            decided.append((a, b, rope))
        max_eq = max(max_eq, res["eq"])
check(G, "Only P06->P11 is decided, at both ROPE sizes", [("P06", "P11", 0.01), ("P06", "P11", 0.02)], decided)
check(G, "Largest P(equivalent) 0.540 (no pair shows equivalence)", 0.540, max_eq, 3)

# ---------- A-36: equivalence group and choice ----------
G = "A-36 pipeline choice"
top = min(eligible, key=lambda p: (-means[p], rank[p]))
check(G, "T = P02", "P02", top)
for rope, excluded_claim, chosen_claim in ((0.01, ["P11"], "P03"), (0.02, [], "P11")):
    p_top = {x: ttest(folds[top] - folds[x], rope)["better"] for x in eligible if x != top}
    excluded = sorted(x for x, v in p_top.items() if v >= rules["decision_probability"])
    group = [top] + [x for x in eligible if x != top and x not in excluded]
    check(G, f"ROPE ±{rope}: excluded {excluded_claim}", excluded_claim, excluded)
    check(G, f"ROPE ±{rope}: simplest in group = {chosen_claim}", chosen_claim, min(group, key=rank.get))
    if rope == 0.01:
        check(G, "P11 exclusion probability 0.956 (ROPE ±0.01)", 0.956, p_top["P11"], 3)
        check(G, "P12 probability 0.932 (ROPE ±0.01)", 0.932, p_top["P12"], 3)
    else:
        check(G, "P11 probability 0.939 (ROPE ±0.02)", 0.939, p_top["P11"], 3)

# ---------- A-36: grid edges ----------
G = "A-36 caveats"
def edge_count(p, param, value, r):
    return sum(1 for f in runs[p]["manifest"]["folds"] if f["repeat"] == r and f["best_params"][param] == value)
check(G, "P03 picks C = 0.01 in 4/5 folds of R3", 4, edge_count("P03", "model__C", 0.01, 3))
check(G, "P04 picks C = 0.01 in 4/5 folds of R3", 4, edge_count("P04", "model__C", 0.01, 3))
check(G, "P09 picks k = 500 in 3/5 folds of R2", 3, edge_count("P09", "select__k", 500, 2))
check(G, "P09 picks k = 500 in 4/5 folds of R3", 4, edge_count("P09", "select__k", 500, 3))
check(G, "P10 picks k = 250 in 3/5 folds of R1", 3, edge_count("P10", "select__k", 250, 1))

# ---------- A-55: per-class ----------
def counts(pred, r, t, p=None):
    g = pred[pred.repeat == r]
    return int(((g.true_subtype == t) & (g.predicted_subtype == (p or t))).sum())

def recall(pred, r, t):
    return counts(pred, r, t) / int((pred[pred.repeat == r].true_subtype == t).sum())

def class_f1(pred, r, t):
    g = pred[pred.repeat == r]
    return f1_score(g.true_subtype == t, g.predicted_subtype == t, zero_division=0)

P = {p: runs[p]["predictions"] for p in order} | {"META-SELECT": meta}
G = "A-55 small classes"
for p, mp in (("P03", (7, 6, 6)), ("P02", (7, 6, 5)), ("META-SELECT", (7, 6, 8))):
    check(G, f"{p}: SS 10/10 in every repeat", (10, 10, 10), tuple(counts(P[p], r, "SS") for r in (1, 2, 3)))
    check(G, f"{p}: MPNST correct {mp}", mp, tuple(counts(P[p], r, "MPNST") for r in (1, 2, 3)))
low, high = wilson(6, 9)
check(G, "MPNST 6/9 Wilson CI lower 0.35", 0.35, low, 2)
check(G, "MPNST 6/9 Wilson CI upper 0.88", 0.88, high, 2)
low5, high5 = wilson(5, 9)
check(G, "MPNST 5/9 Wilson CI 0.27-0.81", (0.27, 0.81), (round(low5, 2), round(high5, 2)))
check(G, "MPNST 7/9 Wilson CI lower 0.45", 0.45, wilson(7, 9)[0], 2)

pooled = pd.concat([runs[p]["predictions"] for p in eligible])
def patient_table(cls):
    s = pooled[pooled.true_subtype == cls]
    return s.assign(ok=s.true_subtype == s.predicted_subtype).groupby("Sample ID").ok.agg(["sum", "size"])
ss, mpnst = patient_table("SS"), patient_table("MPNST")
check(G, "36 predictions per small-class patient", {36}, set(ss["size"]) | set(mpnst["size"]))
check(G, "SS: eight patients 36/36", 8, int((ss["sum"] == 36).sum()))
check(G, "SS: TCGA-FX-A8OO-01 35/36", 35, int(ss.loc["TCGA-FX-A8OO-01", "sum"]))
check(G, "SS: TCGA-Z4-AAPF-01 27/36", 27, int(ss.loc["TCGA-Z4-AAPF-01", "sum"]))
z4 = pooled[(pooled["Sample ID"] == "TCGA-Z4-AAPF-01") & (pooled.predicted_subtype != "SS")].predicted_subtype.value_counts().to_dict()
check(G, "SS: TCGA-Z4-AAPF-01 wrong as LMS 6, MPNST 3", {"LMS": 6, "MPNST": 3}, z4)
check(G, "MPNST: TCGA-SI-A71O-01 0/36", 0, int(mpnst.loc["TCGA-SI-A71O-01", "sum"]))
a71o = pooled[pooled["Sample ID"] == "TCGA-SI-A71O-01"].predicted_subtype.value_counts()
check(G, "MPNST: TCGA-SI-A71O-01 predicted UPS 29 times", 29, int(a71o.get("UPS", 0)))
check(G, "MPNST: five patients correct in >= 34/36", 5, int((mpnst["sum"] >= 34).sum()))
check(G, "MPNST: borderline patients 13, 18, 24 of 36", [13, 18, 24], sorted(int(v) for v in mpnst["sum"] if 0 < v < 34))

G = "A-55 MFS vs UPS"
mfs_means = {p: np.mean([recall(P[p], r, "MFS") for r in (1, 2, 3)]) for p in eligible}
check(G, "MFS mean recall lowest 0.267 (P12)", 0.267, mfs_means["P12"], 3)
check(G, "MFS mean recall highest 0.640 (P09)", ("P09", 0.640), (max(mfs_means, key=mfs_means.get), round(max(mfs_means.values()), 3)))
check(G, "MFS is the weakest class (lowest mean recall) for every eligible pipeline", True,
      all(min(LABELS, key=lambda c: np.mean([recall(P[p], r, c) for r in (1, 2, 3)])) == "MFS" for p in eligible))
for cls, m, s in (("MFS", 0.499, 0.073), ("UPS", 0.614, 0.043)):
    v = [class_f1(P["P03"], r, cls) for r in (1, 2, 3)]
    check(G, f"P03 {cls} F1 mean {m}", m, np.mean(v), 3)
    check(G, f"P03 {cls} F1 SD {s}", s, np.std(v, ddof=1), 3)
p03 = P["P03"]
check(G, "P03 UPS->MFS 9, 8, 14", (9, 8, 14), tuple(counts(p03, r, "UPS", "MFS") for r in (1, 2, 3)))
check(G, "P03 MFS->UPS 11, 6, 5", (11, 6, 5), tuple(counts(p03, r, "MFS", "UPS") for r in (1, 2, 3)))
check(G, "P03 LMS->UPS 16, 8, 15", (16, 8, 15), tuple(counts(p03, r, "LMS", "UPS") for r in (1, 2, 3)))
for r, v in zip((1, 2, 3), (0.878, 0.851, 0.878)):
    g = p03[(p03.repeat == r) & p03.true_subtype.isin(["MFS", "UPS"])]
    check(G, f"P03 R{r} MFS+UPS block recall {v}", v, g.predicted_subtype.isin(["MFS", "UPS"]).mean(), 3)
check(G, "P03 MFS recall 0.44, 0.64, 0.68", (0.44, 0.64, 0.68), tuple(round(recall(p03, r, "MFS"), 2) for r in (1, 2, 3)))
check(G, "P03 UPS recall 0.69, 0.67, 0.59", (0.69, 0.67, 0.59), tuple(round(recall(p03, r, "UPS"), 2) for r in (1, 2, 3)))
for r in (1, 3):
    g = p03[p03.repeat == r]
    cm = pd.crosstab(g.true_subtype, g.predicted_subtype)
    off = {(t, q): cm.loc[t, q] for t in cm.index for q in cm.columns if t != q}
    check(G, f"P03 R{r}: LMS->UPS is the largest off-diagonal cell", ("LMS", "UPS"), max(off, key=off.get))

wide = p03.pivot_table(index=["Sample ID", "true_subtype"], columns="repeat", values="predicted_subtype", aggfunc="first").reset_index()
wide["n_ok"] = sum((wide[r] == wide.true_subtype).astype(int) for r in (1, 2, 3))
def status(cls):
    w = wide[wide.true_subtype == cls]
    return (int((w.n_ok == 3).sum()), int(((w.n_ok > 0) & (w.n_ok < 3)).sum()), int((w.n_ok == 0).sum()))
check(G, "P03 MFS patients always/flip/never correct 10/9/6", (10, 9, 6), status("MFS"))
check(G, "P03 UPS patients always/flip/never correct 24/14/11", (24, 14, 11), status("UPS"))
mp = wide[wide.true_subtype == "MPNST"]
check(G, "P03 MPNST: only TCGA-SI-AA8C-01 flips between repeats", ["TCGA-SI-AA8C-01"],
      sorted(mp[(mp.n_ok > 0) & (mp.n_ok < 3)]["Sample ID"]))
check(G, "P03 MPNST: never correct = TCGA-QQ-A8VB-01, TCGA-SI-A71O-01", ["TCGA-QQ-A8VB-01", "TCGA-SI-A71O-01"],
      sorted(mp[mp.n_ok == 0]["Sample ID"]))
swaps, shares = [], []
for r in (1, 2, 3):
    g = p03[(p03.repeat == r) & p03.true_subtype.isin(["MFS", "UPS"])]
    wrong = g[g.true_subtype != g.predicted_subtype]
    swap = int(wrong.predicted_subtype.isin(["MFS", "UPS"]).sum())
    swaps.append(swap)
    shares.append(swap / len(wrong))
check(G, "P03 MFS<->UPS swaps per repeat 20, 14, 19", (20, 14, 19), tuple(swaps))
check(G, "P03 share of misclassified MFS/UPS patients that are swaps: min 0.56", 0.56, min(shares), 2)
check(G, "P03 share of misclassified MFS/UPS patients that are swaps: max 0.69", 0.69, max(shares), 2)
pipe_ups = {p: np.mean([recall(P[p], r, "UPS") for r in (1, 2, 3)]) for p in eligible}
check(G, "P09 UPS mean recall 0.728", 0.728, pipe_ups["P09"], 3)
check(G, "P12 has the highest UPS mean recall, 0.741", ("P12", 0.741), (max(pipe_ups, key=pipe_ups.get), round(max(pipe_ups.values()), 3)))

# markers
G = "A-55 marker audit"
fmap = pd.read_csv(ROOT / "data/processed/gene_feature_map.tsv", sep="\t")
check(G, "MDM2 is absent from the source gene records", False, bool((fmap.Hugo_Symbol == "MDM2").any()))
genes = ["CDK4", "FRS2", "HMGA2", "MYOCD", "ACTG2", "LMOD1", "CNN1", "DES"]
col = dict(zip(fmap[fmap.Hugo_Symbol.isin(genes)].Hugo_Symbol, fmap[fmap.Hugo_Symbol.isin(genes)].feature_column))
data = pd.read_csv(ROOT / "data/processed/sarc_merged_six_subtypes.tsv", sep="\t", usecols=["Sample ID", "subtype", *col.values()])
data = data.rename(columns={v: k for k, v in col.items()})
data[genes] = np.log2(data[genes] + 1)
wide["n_ups"] = sum((wide[r] == "UPS").astype(int) for r in (1, 2, 3))
wide["n_ddlps"] = sum((wide[r] == "DDLPS").astype(int) for r in (1, 2, 3))
lms_ups = wide[(wide.true_subtype == "LMS") & (wide.n_ups >= 2)].merge(data, on="Sample ID")
lms_all = data[data.subtype == "LMS"]
smc4 = ["MYOCD", "ACTG2", "LMOD1", "CNN1"]
check(G, "14 LMS patients predicted UPS in >= 2 repeats", 14, len(lms_ups))
check(G, "All 14 below the LMS median on MYOCD, ACTG2, LMOD1 and CNN1", 14,
      int((lms_ups[smc4] < lms_all[smc4].median()).all(axis=1).sum()))
check(G, "Their median MYOCD 1.30", 1.30, lms_ups.MYOCD.median(), 2)
check(G, "All-LMS median MYOCD 10.72", 10.72, lms_all.MYOCD.median(), 2)
ddl = wide[wide.true_subtype.isin(["UPS", "MFS"]) & (wide.n_ddlps >= 2)]
check(G, "4 UPS/MFS patients predicted DDLPS in >= 2 repeats", 4, len(ddl))
hb = data[data["Sample ID"] == "TCGA-HB-A3YV-01"].iloc[0]
ups = data[data.subtype == "UPS"]
check(G, "TCGA-HB-A3YV-01 CDK4 at 98th percentile among UPS", 0.98, (ups.CDK4 < hb.CDK4).mean(), 2)
check(G, "TCGA-HB-A3YV-01 FRS2 at 98th percentile among UPS", 0.98, (ups.FRS2 < hb.FRS2).mean(), 2)

# variation between repeats
G = "A-55 repeat variation"
rng = lambda v: max(v) - min(v)
for p, v in (("P02", 0.005), ("P03", 0.025), ("META-SELECT", 0.013)):
    check(G, f"{p} macro-F1 range {v}", v, rng(repeat_scores(P[p])), 3)
ranges = {p: rng(repeat_scores(P[p])) for p in eligible}
check(G, "Largest macro-F1 ranges P11 0.063, P10 0.057, P07 0.053",
      [("P11", 0.063), ("P10", 0.057), ("P07", 0.053)],
      [(p, round(ranges[p], 3)) for p in sorted(ranges, key=ranges.get, reverse=True)[:3]])
check(G, "Smallest macro-F1 range is P02 (0.005)", "P02", min(ranges, key=ranges.get))
for p, mfs, mpn in (("P02", 0.08, 0.22), ("P03", 0.24, 0.11), ("META-SELECT", 0.12, 0.22)):
    check(G, f"{p} MFS recall range {mfs}", mfs, rng([recall(P[p], r, "MFS") for r in (1, 2, 3)]), 2)
    check(G, f"{p} MPNST recall range {mpn}", mpn, rng([recall(P[p], r, "MPNST") for r in (1, 2, 3)]), 2)
for cls, v in (("DDLPS", 0.035), ("SS", 0.0), ("UPS", 0.10)):
    check(G, f"P03 {cls} recall range {v}", v, rng([recall(p03, r, cls) for r in (1, 2, 3)]), 3 if cls == "DDLPS" else 2)
check(G, "P03 MFS recall moves by 6 patients (11 -> 17)", 6, counts(p03, 3, "MFS") - counts(p03, 1, "MFS"))

# ---------- write ----------
failed = [c for c in CHECKS if not c["ok"]]
lines = ["# Independent verification of the Round B claims", "",
         "Generated by `python -m scripts.verify_roundB`. Every number quoted in the A-36 "
         "[decision record](decision_record.md) and the A-55 [section 8.2](../roundB-subtype-errors/section_8_2.md) "
         "is recomputed from the Round B ZIPs, the prepared dataset and the frozen config, without importing the "
         "project's analysis code (`src.p3`). Metrics, the correlated t-test, META-SELECT, the equivalence rule, "
         "Wilson intervals and grid-edge counts are re-implemented in the script.", "",
         f"**Result: {len(CHECKS) - len(failed)}/{len(CHECKS)} checks pass.**", ""]
for group in dict.fromkeys(c["group"] for c in CHECKS):
    rows = [c for c in CHECKS if c["group"] == group]
    lines += [f"## {group} ({sum(c['ok'] for c in rows)}/{len(rows)})", "", "| Claim | Quoted | Recomputed | Result |",
              "| --- | --- | --- | --- |"]
    lines += [f"| {c['claim']} | {c['claimed']} | {c['actual']} | {'PASS' if c['ok'] else '**FAIL**'} |" for c in rows]
    lines.append("")
OUT.write_text("\n".join(lines), encoding="utf-8")
print(f"{len(CHECKS) - len(failed)}/{len(CHECKS)} checks pass; saved {OUT}")
for c in failed:
    print(f"FAIL [{c['group']}] {c['claim']}: quoted {c['claimed']}, recomputed {c['actual']}")
sys.exit(1 if failed else 0)
