"""A-55: subtype error analysis for Protocol 3.0 Round B (report section 8.2).

Reads the official Round B submission ZIPs directly (no unpacking, no retraining), verifies every
output against the SHA-256 recorded in its manifest, and writes descriptive tables on:

- small classes (SS, MPNST): per-repeat recall with 95% Wilson intervals;
- MFS vs UPS confusion (and LMS -> UPS), per pipeline and repeat;
- variation between the three repeats, per class, and which patients flip between repeats.

Run from the repository root:

    python scripts/subtype_error_analysis.py

The pipeline selection reuses the registered rules in src/p3/analyze.py (META-SELECT and the
simplest-in-equivalence-group rule). It is descriptive evidence for review; it does not replace the
team-reviewed `python -m src.p3 analyze` report (A-36).
"""
import argparse
import hashlib
import io
import json
import zipfile
from pathlib import Path

import numpy as np
import pandas as pd

from src.p3.analyze import FOLDS, check_runs, equivalence, meta_select, per_fold, per_repeat
from src.p3.inputs import split_settings
from src.p3.results import table
from src.p3.stats import wilson

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUT = ROOT / "reports/protocol3/roundB-subtype-errors"
PAIRS = [("UPS", "MFS"), ("MFS", "UPS"), ("LMS", "UPS"), ("UPS", "LMS"), ("MPNST", "MFS"), ("MPNST", "UPS"),
         ("MPNST", "LMS"), ("SS", "MPNST"), ("DDLPS", "UPS"), ("DDLPS", "MFS")]
# Marker genes from docs/research/R3.md. MDM2 is not among the 20,531 source records, so the
# 12q13-15 amplicon is represented by CDK4, FRS2 and HMGA2.
MARKERS = {"12q13-15 amplicon (DDLPS)": ["CDK4", "FRS2", "HMGA2"],
           "smooth muscle (LMS)": ["MYOCD", "ACTG2", "LMOD1", "CNN1", "DES"]}
DATASET = ROOT / "data/processed/sarc_merged_six_subtypes.tsv"
FEATURE_MAP = ROOT / "data/processed/gene_feature_map.tsv"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def load_zip_runs(paths):
    """Every pipeline once, from Round B ZIPs, with each output matching its manifest checksum."""
    runs, sources = {}, []
    for path in paths:
        blob = path.read_bytes()
        archive = zipfile.ZipFile(io.BytesIO(blob))
        summary = json.loads(archive.read("submission_summary.json"))
        if summary.get("round") != "B" or summary.get("status") != "complete":
            raise ValueError(f"{path} is not a complete Round B submission")
        for name in sorted({n.split("/")[0] for n in archive.namelist() if "/" in n}):
            manifest = json.loads(archive.read(f"{name}/manifest.json"))
            if manifest.get("round") != "B":
                raise ValueError(f"{path}:{name} is not Round B")
            if name in runs:
                raise ValueError(f"{name} appears in two submissions")
            for filename, expected in manifest["outputs"].items():
                if sha(archive.read(f"{name}/{filename}")) != expected:
                    raise ValueError(f"{path}:{name}/{filename} does not match its manifest checksum")
            read = lambda f: pd.read_csv(io.BytesIO(archive.read(f"{name}/{f}")))
            runs[name] = dict(folder=f"{path.name}:{name}", manifest=manifest, search=read("search_results.csv"),
                              predictions=read("predictions.csv"))
            sources.append(dict(pipeline=name, member=manifest["member"], zip=path.relative_to(ROOT).as_posix(),
                                zip_sha256=sha(blob), config_sha256=manifest["config_sha256"],
                                git_commit=manifest.get("git_commit")))
    return runs, pd.DataFrame(sources).sort_values("pipeline")


def class_rows(name, predictions, labels):
    rows = []
    for repeat, group in predictions.groupby("repeat", sort=True):
        true, pred = group["true_subtype"], group["predicted_subtype"]
        for label in labels:
            support = int((true == label).sum())
            correct = int(((true == label) & (pred == label)).sum())
            predicted = int((pred == label).sum())
            precision = correct / predicted if predicted else 0.0
            recall = correct / support if support else float("nan")
            f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
            low, high = wilson(correct, support)
            rows.append(dict(pipeline=name, repeat=int(repeat), subtype=label, support=support, correct=correct,
                             predicted=predicted, precision=precision, recall=recall, f1=f1,
                             recall_wilson_low=low, recall_wilson_high=high))
    return rows


def confusion_rows(name, predictions, labels):
    rows = []
    for repeat, group in predictions.groupby("repeat", sort=True):
        counts = pd.crosstab(group["true_subtype"], group["predicted_subtype"]).reindex(index=labels, columns=labels,
                                                                                        fill_value=0)
        rows += [dict(pipeline=name, repeat=int(repeat), true=t, predicted=p, count=int(counts.loc[t, p]))
                 for t in labels for p in labels]
    return rows


def pair_rows(name, predictions):
    rows = []
    for repeat, group in predictions.groupby("repeat", sort=True):
        true, pred = group["true_subtype"], group["predicted_subtype"]
        row = dict(pipeline=name, repeat=int(repeat))
        for a, b in PAIRS:
            row[f"{a}->{b}"] = int(((true == a) & (pred == b)).sum())
        block = true.isin(["MFS", "UPS"])
        row["MFS+UPS_block_recall"] = float(pred[block].isin(["MFS", "UPS"]).mean())
        row["MFS+UPS_within_block_swaps"] = row["UPS->MFS"] + row["MFS->UPS"]
        rows.append(row)
    return rows


def patient_rows(name, predictions):
    wide = predictions.pivot_table(index=["Sample ID", "true_subtype"], columns="repeat", values="predicted_subtype",
                                   aggfunc="first")
    wide.columns = [f"pred_R{c}" for c in wide.columns]
    wide = wide.reset_index()
    preds = wide[[c for c in wide.columns if c.startswith("pred_R")]]
    wide["correct_repeats"] = preds.eq(wide["true_subtype"], axis=0).sum(axis=1)
    wide["status"] = wide["correct_repeats"].map({3: "always correct", 0: "always wrong"}).fillna("flips")
    folds = predictions.pivot_table(index="Sample ID", columns="repeat", values="fold", aggfunc="first")
    folds.columns = [f"fold_R{c}" for c in folds.columns]
    return wide.merge(folds.reset_index(), on="Sample ID").assign(pipeline=name)


def marker_audit(patients, labels):
    """log2(x+1) marker expression of persistently misclassified patients, with within-class percentiles.

    Descriptive only. Markers may themselves be model features, so agreement with the predicted class is
    consistent with, not independent proof of, a biological explanation.
    """
    if not (DATASET.exists() and FEATURE_MAP.exists()):
        print("Skipping marker audit: run `python -m src.data.prepare` first")
        return None, None
    genes = [g for group in MARKERS.values() for g in group]
    features = pd.read_csv(FEATURE_MAP, sep="\t")
    features = features[features["Hugo_Symbol"].isin(genes)]
    if features["Hugo_Symbol"].duplicated().any():
        raise ValueError("A marker gene has several source records; choose one explicitly")
    column = dict(zip(features["Hugo_Symbol"], features["feature_column"]))
    data = pd.read_csv(DATASET, sep="\t", usecols=["Sample ID", "subtype", *column.values()])
    data = data.rename(columns={v: k for k, v in column.items()})
    present = [g for g in genes if g in data]
    data[present] = np.log2(data[present] + 1)
    medians = data.groupby("subtype")[present].median().reindex(labels).reset_index()

    preds = patients[[c for c in patients.columns if c.startswith("pred_R")]]
    wrong = patients[patients["correct_repeats"] <= 1].copy()
    def modal(row):
        counts = row[row != wrong.loc[row.name, "true_subtype"]].value_counts()
        return counts.index[0] if counts.iloc[0] >= 2 else "mixed"  # no wrong label repeated

    wrong["modal_prediction"] = preds.loc[wrong.index].apply(modal, axis=1)
    wrong = wrong.merge(data.drop(columns="subtype"), on="Sample ID")
    for gene in present:
        wrong[f"{gene}_pct_in_true"] = [float((data.loc[data["subtype"] == t, gene] < v).mean())
                                        for t, v in zip(wrong["true_subtype"], wrong[gene])]
        wrong[f"{gene}_pct_in_predicted"] = [float((data.loc[data["subtype"] == p, gene] < v).mean())
                                             for p, v in zip(wrong["modal_prediction"], wrong[gene])]
    return wrong, medians


def rows_for(frame, **match):
    """Rows where every named column equals the given value (avoids DataFrame.query scoping)."""
    mask = np.ones(len(frame), dtype=bool)
    for column, value in match.items():
        mask &= (frame[column] == value).to_numpy()
    return frame[mask]


def one(frame, **match):
    found = rows_for(frame, **match)
    if len(found) != 1:
        raise ValueError(f"Expected one row for {match}, found {len(found)}")
    return found.iloc[0]


def fmt(value, digits=3):
    return "—" if value is None or (isinstance(value, float) and np.isnan(value)) else f"{value:.{digits}f}"


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    args = parser.parse_args()

    config = json.loads((ROOT / "configs/protocol3.json").read_text(encoding="utf-8"))
    settings = split_settings(config)
    labels = settings["labels"]
    paths = sorted((ROOT / "results/p3/submissions").glob("member*/roundB-*.zip"))
    runs, sources = load_zip_runs(paths)
    check_runs(config, runs, labels, settings["expected_samples"])  # same completeness checks as analyze
    order = [spec["id"] for spec in config["pipelines"]]

    # Registered selection rules, reused unchanged from src/p3/analyze.py.
    repeats = {p: per_repeat(runs[p]["predictions"], labels) for p in order}
    folds = {p: per_fold(runs[p]["predictions"], labels) for p in order}
    means = {p: float(np.mean([m["macro_f1"] for m in repeats[p].values()])) for p in order}
    chosen, meta_predictions = meta_select(config, runs, labels)
    rope = config["analysis"]["rope"]
    group = equivalence(config, means, folds, rope)
    selected, top = group["chosen"], group["top"]
    focus = list(dict.fromkeys([selected, top, "META-SELECT"]))

    all_predictions = {p: runs[p]["predictions"] for p in order} | {"META-SELECT": meta_predictions}
    classes = pd.DataFrame([r for p, pr in all_predictions.items() for r in class_rows(p, pr, labels)])
    confusion = pd.DataFrame([r for p, pr in all_predictions.items() for r in confusion_rows(p, pr, labels)])
    pairs = pd.DataFrame([r for p, pr in all_predictions.items() for r in pair_rows(p, pr)])
    patients = pd.concat([patient_rows(p, all_predictions[p]) for p in focus], ignore_index=True)
    eligible = config["selection"]["eligible"]
    pooled = pd.concat([runs[p]["predictions"].assign(pipeline=p) for p in eligible], ignore_index=True)
    small = pooled[pooled["true_subtype"].isin(["SS", "MPNST"])]
    small = (small.assign(correct=small["true_subtype"] == small["predicted_subtype"])
             .groupby(["true_subtype", "Sample ID"])
             .agg(correct=("correct", "sum"), runs=("correct", "size"),
                  wrong_predictions=("predicted_subtype", lambda s: "; ".join(
                      f"{k} {v}" for k, v in s[s != small.loc[s.index[0], "true_subtype"]].value_counts().items())))
             .reset_index().sort_values(["true_subtype", "correct"]))
    macro = pd.DataFrame([dict(pipeline=p, repeat=r, macro_f1=m["macro_f1"]) for p in order for r, m in repeats[p].items()]
                         + [dict(pipeline="META-SELECT", repeat=r, macro_f1=m["macro_f1"])
                            for r, m in per_repeat(meta_predictions, labels).items()])

    summary = (classes.groupby(["pipeline", "subtype"], sort=False)
               .agg(support=("support", "first"), correct_R1=("correct", lambda s: int(s.iloc[0])),
                    correct_R2=("correct", lambda s: int(s.iloc[1])), correct_R3=("correct", lambda s: int(s.iloc[2])),
                    recall_mean=("recall", "mean"), recall_sd=("recall", lambda s: s.std(ddof=1)),
                    recall_min=("recall", "min"), recall_max=("recall", "max"),
                    f1_mean=("f1", "mean"), f1_sd=("f1", lambda s: s.std(ddof=1)))
               .reset_index())
    summary["recall_range"] = summary["recall_max"] - summary["recall_min"]
    summary["one_patient_step"] = 1 / summary["support"]

    out = args.out
    out.mkdir(parents=True, exist_ok=True)
    sources.to_csv(out / "sources.csv", index=False, lineterminator="\n")
    classes.to_csv(out / "per_class_by_repeat.csv", index=False, lineterminator="\n", float_format="%.6f")
    summary.to_csv(out / "per_class_summary.csv", index=False, lineterminator="\n", float_format="%.6f")
    confusion.to_csv(out / "confusion_by_repeat.csv", index=False, lineterminator="\n")
    pairs.to_csv(out / "confusion_pairs.csv", index=False, lineterminator="\n", float_format="%.6f")
    patients.to_csv(out / "patient_consistency.csv", index=False, lineterminator="\n")
    small.to_csv(out / "small_class_patients.csv", index=False, lineterminator="\n")
    macro.to_csv(out / "macro_f1_by_repeat.csv", index=False, lineterminator="\n", float_format="%.6f")
    chosen.to_csv(out / "meta_select_choices.csv", index=False, lineterminator="\n")
    audit, medians = marker_audit(rows_for(patients, pipeline=selected), labels)
    if audit is not None:
        audit.to_csv(out / "marker_audit.csv", index=False, lineterminator="\n", float_format="%.4f")
        medians.to_csv(out / "marker_medians_by_subtype.csv", index=False, lineterminator="\n", float_format="%.4f")

    # Markdown report: tables only. Interpretation lives in section_8_2_draft.md for team review.
    pick = lambda p, r, t, q: int(one(confusion, pipeline=p, repeat=r, true=t, predicted=q)["count"])
    lines = ["# Round B subtype error analysis (A-55)", "",
             "Generated by `python scripts/subtype_error_analysis.py` from the official Round B ZIPs listed in "
             "`sources.csv`; every output was checked against its manifest SHA-256. Descriptive only: "
             "not yet team-reviewed, and it does not replace the reviewed `src.p3 analyze` report (A-36).", "",
             f"Selection reproduced with the registered rules (ROPE ±{rope}): top by mean macro-F1 = **{top}**, "
             f"simplest in equivalence group = **{selected}**; equivalence group: {', '.join(group['group'])}. "
             f"META-SELECT winners per fold: " + ", ".join(f"{p} {n}" for p, n in chosen['pipeline'].value_counts().items()) + ".", "",
             "Wilson intervals are per repeat (254 patients each). Repeats are not pooled into 762 cases, because each "
             "patient would be counted three times.", ""]
    for p in focus:
        lines += [f"## {p}", "", "### Recall per subtype and repeat (correct/support, 95% Wilson CI)", ""]
        rows = []
        for label in labels:
            cells = []
            for r in (1, 2, 3):
                c = one(classes, pipeline=p, repeat=r, subtype=label)
                cells.append(f"{c.correct}/{c.support} = {fmt(c.recall)} ({fmt(c.recall_wilson_low, 2)}–{fmt(c.recall_wilson_high, 2)})")
            s = one(summary, pipeline=p, subtype=label)
            rows.append([label] + cells + [fmt(s.recall_range), fmt(s.f1_mean) + " ± " + fmt(s.f1_sd)])
        lines += [table(["Subtype", "R1", "R2", "R3", "Recall range", "F1 mean ± SD"], rows), ""]
        for r in (1, 2, 3):
            lines += [f"### Confusion matrix, repeat {r} (rows = true, columns = predicted)", "",
                      table(["True \\ Pred"] + labels + ["Total"],
                            [[f"**{t}**"] + [pick(p, r, t, q) for q in labels]
                             + [sum(pick(p, r, t, q) for q in labels)] for t in labels]), ""]
        pr = rows_for(pairs, pipeline=p)
        lines += ["### Main confusions per repeat", "",
                  table(["Repeat", "UPS→MFS", "MFS→UPS", "LMS→UPS", "UPS→LMS", "MPNST→other", "SS→MPNST", "MFS+UPS block recall"],
                        [[f"R{x['repeat']}", x["UPS->MFS"], x["MFS->UPS"], x["LMS->UPS"], x["UPS->LMS"],
                          x["MPNST->MFS"] + x["MPNST->UPS"] + x["MPNST->LMS"], x["SS->MPNST"], fmt(x["MFS+UPS_block_recall"])]
                         for _, x in pr.iterrows()]), ""]
        pt = rows_for(patients, pipeline=p)
        status = pt.groupby(["true_subtype", "status"]).size().unstack(fill_value=0).reindex(labels).fillna(0).astype(int)
        for col in ("always correct", "flips", "always wrong"):
            if col not in status:
                status[col] = 0
        lines += ["### Patient consistency across the three repeats", "",
                  table(["Subtype", "Always correct", "Flips", "Always wrong"],
                        [[t, status.loc[t, "always correct"], status.loc[t, "flips"], status.loc[t, "always wrong"]] for t in labels]), ""]
    runs_each = int(small["runs"].iloc[0])
    lines += [f"## Small classes: each SS and MPNST patient across all eligible pipelines ({len(eligible)} pipelines x 3 repeats = {runs_each} predictions)", "",
              table(["Subtype", "Sample ID", "Correct", "Wrong predictions"],
                    [[r["true_subtype"], r["Sample ID"], f"{r['correct']}/{r['runs']}", r["wrong_predictions"] or "-"]
                     for _, r in small.iterrows()]), ""]
    lines += ["## Recall per subtype, all pipelines (mean over 3 repeats; min–max)", "",
              table(["Pipeline"] + labels,
                    [[p] + [f"{fmt(s.recall_mean)} ({fmt(s.recall_min, 2)}–{fmt(s.recall_max, 2)})"
                            for s in (one(summary, pipeline=p, subtype=l) for l in labels)]
                     for p in [x for x in order if not x.startswith("P01")] + ["META-SELECT"]]), "",
              "## Macro-F1 by repeat", "",
              table(["Pipeline", "R1", "R2", "R3", "Range"],
                    [[p] + [fmt(v) for v in rows_for(macro, pipeline=p).sort_values("repeat")["macro_f1"]]
                     + [fmt(rows_for(macro, pipeline=p)["macro_f1"].max() - rows_for(macro, pipeline=p)["macro_f1"].min())]
                     for p in [x for x in order if not x.startswith("P01")] + ["META-SELECT"]]), ""]
    if audit is not None:
        smc = MARKERS["smooth muscle (LMS)"]
        amp = MARKERS["12q13-15 amplicon (DDLPS)"]
        lines += [f"## Marker audit of persistent errors ({selected}: correct in at most 1 of 3 repeats)", "",
                  "log2(RSEM+1). MDM2 is absent from the source data, so CDK4, FRS2 and HMGA2 stand in for the "
                  "12q13-15 amplicon. Markers can also be model features: treat agreement as descriptive.", "",
                  "### Median expression by subtype (all 254 patients)", "",
                  table(["Subtype"] + list(medians.columns[1:]),
                        [[r["subtype"]] + [fmt(r[g], 2) for g in medians.columns[1:]] for _, r in medians.iterrows()]), ""]
        lms = audit[(audit["true_subtype"] == "LMS") & (audit["modal_prediction"] == "UPS")]
        lines += [f"### LMS predicted as UPS ({len(lms)} patients)", "",
                  f"Below the LMS median on all of {', '.join(smc[:4])}: "
                  f"{int((lms[[f'{g}_pct_in_true' for g in smc[:4]]] < 0.5).all(axis=1).sum())}/{len(lms)}. "
                  "Median of these patients: " + ", ".join(f"{g} {fmt(lms[g].median(), 2)}" for g in smc) + ".", ""]
        ddl = audit[audit["true_subtype"].isin(["UPS", "MFS"]) & (audit["modal_prediction"] == "DDLPS")]
        lines += [f"### UPS/MFS predicted as DDLPS ({len(ddl)} patients)", "",
                  table(["Sample ID", "Label", "Predictions R1–R3"] + [f"{g} (pct in label / in DDLPS)" for g in amp],
                        [[r["Sample ID"], r["true_subtype"], " · ".join(r[c] for c in ["pred_R1", "pred_R2", "pred_R3"])]
                         + [f"{fmt(r[g], 2)} ({fmt(r[f'{g}_pct_in_true'], 2)} / {fmt(r[f'{g}_pct_in_predicted'], 2)})" for g in amp]
                         for _, r in ddl.iterrows()]), ""]
    (out / "report.md").write_text("\n".join(lines), encoding="utf-8")
    print(f"Saved {out / 'report.md'}; top {top}, selected {selected}, META-SELECT "
          f"{rows_for(macro, pipeline='META-SELECT')['macro_f1'].mean():.3f}")


if __name__ == "__main__":
    main()
