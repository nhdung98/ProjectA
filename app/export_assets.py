"""Collect the read-only files the API needs into app/assets/ and record their SHA-256.

Run from the repository root, after `python -m app.run_analysis` and
`python -m src.p3 final --pipeline PXX`:

    python -m app.export_assets --pipeline PXX

Scores and comparisons come from the team's analysis output. Confusion matrices and intervals are
tabulated from the submitted predictions with the team's own metric functions. Per decision D-13 the
output holds no patient-level predictions: reliability is a per-subtype aggregate, confusion matrices
are counts.
"""
import argparse
import csv
import json

import joblib
import numpy as np
import pandas as pd

from src.p3.results import load_runs
from src.p3.stats import pooled_metrics, wilson

from .run_analysis import ANALYSIS
from .service.loader import MANIFEST, ROOT, sha256_file
from .service.predict import fingerprint, reliability


def require(condition, message):
    if not condition:
        raise SystemExit(message)


def check_predictions(name, table, cohort):
    require(set(table["pipeline"]) == {name}, f"{name}: predictions belong to another pipeline")
    for repeat, group in table.groupby("repeat"):
        require(sorted(group["Sample ID"]) == sorted(cohort), f"{name} repeat {repeat} does not cover each patient once")
        require((group["true_subtype"] == group["Sample ID"].map(cohort)).all(),
                f"{name} repeat {repeat} has different true labels")


def confusion(table, labels, interval):
    metrics = pooled_metrics(table["true_subtype"], table["predicted_subtype"], labels)
    per_class = {}
    for label, row in metrics["per_class"].items():
        per_class[label] = dict(precision=row["precision"], recall=row["recall"], support=row["support"])
        if interval:
            low, high = wilson(round(row["recall"] * row["support"]), row["support"])
            per_class[label].update(low=low, high=high)
    return dict(matrix=metrics["confusion_matrix"], perClass=per_class)


def results_document(config, summary, runs, labels, loaded):
    """Everything the Results, Overview and Model card pages show about Round B."""
    pipelines, tables = [], {}
    for spec in config["pipelines"]:
        name, table = spec["id"], runs[spec["id"]]["predictions"]
        repeats = {str(r): confusion(g, labels, interval=True) for r, g in table.groupby("repeat")}
        scores = [pooled_metrics(g["true_subtype"], g["predicted_subtype"], labels)["macro_f1"]
                  for _, g in table.groupby("repeat")]
        mean = summary["table_a"][name]["mean"]
        require(np.isclose(np.mean(scores), mean, rtol=0, atol=1e-12), f"{name}: predictions disagree with summary.json")
        pipelines.append(dict(id=name, name=spec["name"], role=spec["role"], macroF1=mean, perRepeat=scores,
                              sd=float(np.std(scores, ddof=1))))
        tables[name] = dict(repeats, all=confusion(table, labels, interval=False))

    # Recall per subtype, averaged over repeats, across the pipelines that are not dummy baselines.
    real = [p["id"] for p in pipelines if p["role"] != "floor"]
    recall = pd.DataFrame({name: {label: np.mean([tables[name][r]["perClass"][label]["recall"] for r in ("1", "2", "3")])
                                  for label in labels} for name in real}).T
    lowest = recall.idxmin(axis=1)

    ablations = pd.read_csv(ANALYSIS / "ablations.csv")
    comparisons = [dict(zip(["from", "to", "change", "rope", "meanDifference", "worse", "equivalent", "better", "region", "decided"], row))
                   for row in ablations[["from", "to", "change", "rope", "mean", "worse", "equivalent", "better", "region", "decided"]]
                   .itertuples(index=False, name=None)]
    rules, meta = config["analysis"], summary["meta_select"]
    return dict(
        labels=labels, reviewed=False, loadedPipeline=loaded,
        metaSelect=dict(mean=meta["mean"], sd=meta["sd"], frequency=meta["frequency"], outerFolds=sum(meta["frequency"].values())),
        pipelines=sorted(pipelines, key=lambda p: -p["macroF1"]),
        rope=rules["rope"], ropeSensitivity=rules["rope_sensitivity"], decisionProbability=rules["decision_probability"],
        selection=[dict(rope=float(rope), top=group["top"], chosen=group["chosen"], group=group["group"])
                   for rope, group in summary["equivalence"].items()],
        comparisons=comparisons,
        recall={label: dict(min=float(recall[label].min()), max=float(recall[label].max()),
                            lowestIn=int((lowest == label).sum()), pipelines=len(real),
                            support=tables[real[0]]["1"]["perClass"][label]["support"]) for label in labels},
        confusion=tables,
    )


def genes_read_by(model, symbols):
    """The input rows a pipeline's selection step keeps, for the presentation page. None if it has no such step."""
    steps = model.named_steps
    if "select" not in steps or not hasattr(steps["select"], "get_support"):
        return None
    rows = np.arange(len(symbols))
    for name in ("filter", "select"):
        if name in steps:
            rows = rows[steps[name].get_support(indices=True)]
    weights = getattr(steps["model"], "coef_", None)
    order = np.argsort(-np.abs(weights).sum(axis=0)) if weights is not None else np.arange(len(rows))
    return dict(rows=rows.tolist(), examples=[symbols[i] for i in rows[order] if symbols[i]][:12])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pipeline", required=True)
    args = parser.parse_args()

    bundle = ROOT / "experiments/p3.0/final" / args.pipeline
    require((bundle / "model.joblib").is_file(), f"No bundle in {bundle}. Run: python -m src.p3 final --pipeline {args.pipeline}")
    require((ANALYSIS / "sources.json").is_file(), "No analysis output. Run: python -m app.run_analysis")
    card = json.loads((bundle / "model_card.json").read_text(encoding="utf-8"))
    summary = json.loads((ANALYSIS / "summary.json").read_text(encoding="utf-8"))
    config = json.loads((ROOT / "configs/protocol3.json").read_text(encoding="utf-8"))
    require(summary["config_sha256"] == card["config_sha256"], "The analysis used a different config from the model bundle")
    reported = card["reported_performance"]
    require(reported is None or np.isclose(reported["meta_select_macro_f1"], summary["meta_select"]["mean"]),
            "The model card reports a different META-SELECT. Rerun final with --replace")

    settings = json.loads((ROOT / config["split_settings"]).read_text(encoding="utf-8"))
    data = pd.read_csv(ROOT / settings["dataset"], sep="\t", usecols=["Sample ID", "subtype"])
    cohort = dict(zip(data["Sample ID"], data["subtype"]))
    sources = json.loads((ANALYSIS / "sources.json").read_text(encoding="utf-8"))
    runs = load_runs([ROOT / source["folder"] for source in sources], "B")  # checks each output's SHA-256
    require(set(runs) == {spec["id"] for spec in config["pipelines"]}, "Round B results are missing for some pipelines")
    for name, run in runs.items():
        check_predictions(name, run["predictions"], cohort)

    sources_file = json.loads((ROOT / "configs/data.yaml").read_text(encoding="utf-8"))
    with (ROOT / sources_file["expression_file"]).open(encoding="utf-8", newline="") as handle:
        rows = list(csv.reader(handle, delimiter="\t"))
    header, body = rows[0], rows[1:]
    features = (bundle / "input_features.txt").read_text(encoding="utf-8").splitlines()
    expected = [f"gene__{s if s not in ('', 'NA') else 'UNNAMED'}__{e if e not in ('', 'NA') else 'NO_ENTREZ'}__row{i}"
                for i, (s, e) in enumerate((row[:2] for row in body), start=1)]
    require(features == expected, "The raw gene rows do not match the model's input_features.txt")

    fingerprints = {}
    for column, sample in enumerate(header):
        if sample in cohort:
            fingerprints[sample] = fingerprint([float(row[column]) for row in body])
    require(len(fingerprints) == len(cohort) == card["trained_on"], "Training cohort size differs from the model card")

    # One training patient per subtype, in file order, as the demo file.
    chosen = {}
    for column, sample in enumerate(header):
        if sample in cohort:
            chosen.setdefault(cohort[sample], column)
    columns = [0, 1, *sorted(chosen.values())]

    results = results_document(config, summary, runs, card["labels"], args.pipeline)
    # The model was written by this repository's own `final` command a moment ago.
    results["genesRead"] = genes_read_by(joblib.load(bundle / "model.joblib"), [row[0] for row in body])

    assets = ROOT / "app/assets"
    assets.mkdir(parents=True, exist_ok=True)
    compact = dict(separators=(",", ":"), allow_nan=False)
    # D-13: no patient-level predictions in the distributed assets. The reliability table is the
    # per-subtype aggregate of the loaded pipeline's held-out predictions; the raw predictions
    # stay in the team results, never in the app.
    outputs = {
        "genes": ("genes.tsv", "".join(f"{row[0]}\t{row[1]}\n" for row in [header, *body]).encode()),
        "reliability": ("reliability.json", json.dumps(reliability(runs[args.pipeline]["predictions"], card["labels"]), **compact).encode()),
        "results": ("results.json", json.dumps(results, **compact).encode()),
        "fingerprints": ("training_fingerprints.json", json.dumps(fingerprints, indent=0).encode()),
        "example": ("example_rsem.tsv", "".join("\t".join(row[c] for c in columns) + "\n" for row in rows).encode()),
    }
    roles = {}
    for role, (name, content) in outputs.items():
        (assets / name).write_bytes(content)
        roles[role] = f"app/assets/{name}"
    for role, name in [("model", "model.joblib"), ("card", "model_card.json"), ("features", "input_features.txt")]:
        roles[role] = (bundle / name).relative_to(ROOT).as_posix()
    chosen_source = next(s for s in sources if runs[args.pipeline]["folder"].is_relative_to(ROOT / s["folder"]))
    manifest = dict(pipeline=args.pipeline, code_commit=card["git_commit"],
                    predictions_source=dict(ref=chosen_source["ref"], commit=chosen_source["commit"], path=chosen_source["zip"]),
                    analysis={name: sha256_file(ANALYSIS / name) for name in ("summary.json", "ablations.csv", "sources.json")},
                    roles=roles, files={relative: sha256_file(ROOT / relative) for relative in sorted(roles.values())})
    (ROOT / MANIFEST).write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {MANIFEST}: model {args.pipeline}, results for {len(runs)} pipelines, {len(fingerprints)} training fingerprints")


if __name__ == "__main__":
    main()
