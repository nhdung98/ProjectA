"""Build the data files the demo app reads.

Produces:
  app/web/public/data/cohort.json   (git-ignored, patient level) a 3D layout of the 254 TCGA-SARC
      patients plus each patient's outer test fold in every repeat. The layout is for
      visualisation only: it is unsupervised (labels do not place points), it is not part of any
      evaluation, and it is not what the classifier sees. The folds are the frozen assignments
      from results/splits/outer.csv.
  app/web/public/data/genes.tsv     (git-ignored) the 20,531 (Hugo_Symbol, Entrez_Gene_Id) rows in
      source order. The Predict page validates uploads against it in the browser.
  app/web/src/data/pipelines.json   (tracked, no patient data) the 14 pipeline definitions,
      read from configs/protocol3.json so the app never re-types them.

Run from the repository root:  python app/build_assets.py
Needs numpy, pandas and scikit-learn (any recent version).
"""
import csv
import hashlib
import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.decomposition import PCA
from sklearn.manifold import TSNE
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[1]
CONFIG = json.loads((ROOT / "configs/data.yaml").read_text(encoding="utf-8"))
OUT = ROOT / "app/web/public/data"

FULL_NAMES = {
    "LMS": "Leiomyosarcoma",
    "DDLPS": "Dedifferentiated liposarcoma",
    "UPS": "Undifferentiated pleomorphic sarcoma",
    "MFS": "Myxofibrosarcoma",
    "SS": "Synovial sarcoma",
    "MPNST": "Malignant peripheral nerve sheath tumour",
}


def load_folds():
    """Outer test fold (1-5) of every sample in every repeat, from the frozen split file."""
    folds = {}
    with (ROOT / "results/splits/outer.csv").open(encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            folds.setdefault(row["Sample ID"], {})[int(row["repeat"])] = int(row["fold"])
    return {sid: [by_repeat[r] for r in sorted(by_repeat)] for sid, by_repeat in folds.items()}


def build_pipelines():
    """Describe each pipeline stage by stage, in the order build_pipeline() fits them."""
    config = json.loads((ROOT / "configs/protocol3.json").read_text(encoding="utf-8"))
    filters = config["filters"]
    models = {
        "dummy": "Dummy classifier", "svm": "Linear SVM", "lr_l2": "Logistic regression, L2",
        "lr_elasticnet": "Logistic regression, elastic net", "lr_l2_prior": "Logistic regression, L2, prior shift",
        "pam": "Nearest shrunken centroids (PAM)", "rf": "Random forest, 500 trees", "knn": "k-nearest neighbours",
    }
    out = []
    for spec in config["pipelines"]:
        stages = []
        if spec["filter"] != "none":
            stages.append({"kind": "log", "label": "log2(x + 1)", "detail": "Applied to raw RSEM values.", "fitted": False})
        expressed = (f"log2 at least {filters['low_expression_log2']:g} in at least "
                     f"{filters['low_expression_min_samples']} training samples")
        if spec["filter"] == "F0":
            stages.append({"kind": "filter", "label": "Drop constant genes", "detail": "Zero variance in the training fold.", "fitted": True})
        elif spec["filter"] == "F1":
            stages.append({"kind": "filter", "label": "Keep expressed genes", "detail": expressed.capitalize() + ".", "fitted": True})
        elif spec["filter"] == "F2":
            stages.append({"kind": "filter", "label": f"Top {filters['mad_top_n']:,} variable genes",
                           "detail": expressed.capitalize() + f", then the {filters['mad_top_n']:,} with the highest MAD.", "fitted": True})
        if spec["scaler"] == "standard":
            stages.append({"kind": "scale", "label": "Standardise", "detail": "Mean and variance from the training fold only.", "fitted": True})
        if spec["select"] == "anova":
            k = spec.get("fixed", {}).get("select__k")
            grid_k = spec["grid"].get("select__k")
            detail = f"Keeps the {k} genes with the strongest ANOVA F-score." if k else f"Keeps the top k genes by ANOVA F-score. k is tuned over {grid_k}."
            stages.append({"kind": "select", "label": "ANOVA gene selection", "detail": detail, "fitted": True})
        if spec.get("smote"):
            stages.append({"kind": "smote", "label": "SMOTE", "detail": "Synthetic minority samples, training folds only.", "fitted": True})
        model = spec["model"]
        weight = model.get("class_weight")
        if model["type"] == "dummy":
            detail = f"Strategy: {model['strategy'].replace('_', ' ')}."
        elif model["type"] in {"pam", "knn"}:
            detail = ""
        else:
            detail = f"Class weight: {weight}." if weight else "No class weighting."
        stages.append({"kind": "model", "label": models[model["type"]], "detail": detail, "fitted": True})
        out.append({
            "id": spec["id"], "name": spec["name"], "role": spec["role"], "stages": stages,
            "fixed": spec.get("fixed", {}), "grid": spec["grid"],
        })
    return out


def write_gene_file(expression_path):
    """Cut the gene reference straight from the raw text, values untouched."""
    with expression_path.open(encoding="utf-8", newline="") as f:
        header = f.readline().rstrip("\r\n").split("\t")
        genes = ["Hugo_Symbol\tEntrez_Gene_Id"]
        for line in f:
            parts = line.rstrip("\r\n").split("\t")
            if len(parts) == len(header):
                genes.append(parts[0] + "\t" + parts[1])
    assert len(genes) - 1 == 20531, f"expected 20,531 gene rows, found {len(genes) - 1}"
    (OUT / "genes.tsv").write_text("\n".join(genes) + "\n", encoding="utf-8")


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def unit_scale(coords):
    """Centre on the origin and scale so the farthest point sits at radius 1."""
    centred = coords - coords.mean(axis=0)
    return centred / np.linalg.norm(centred, axis=1).max()


def main():
    expression_path = ROOT / CONFIG["expression_file"]
    clinical_path = ROOT / CONFIG["clinical_file"]
    expression = pd.read_csv(expression_path, sep="\t", dtype={"Hugo_Symbol": "string", "Entrez_Gene_Id": "string"})
    clinical = pd.read_csv(clinical_path, sep="\t", dtype="string", keep_default_na=False)

    targets = CONFIG["target_subtypes"]
    labels = clinical.set_index("Sample ID")[CONFIG["label_column"]].map(targets).dropna()
    sample_ids = [s for s in expression.columns[2:] if s in labels.index]
    assert len(sample_ids) == sum(CONFIG["expected_class_counts"].values()), "cohort size differs from config"

    values = expression[sample_ids].apply(pd.to_numeric, errors="raise").to_numpy(dtype=float).T
    assert np.isfinite(values).all() and (values >= 0).all()
    logged = np.log2(values + 1)

    # Keep expressed genes, then the 5,000 most variable by MAD (same numbers as configs/protocol3.json).
    expressed = (logged >= 1.0).sum(axis=0) >= 5
    logged = logged[:, expressed]
    mad = np.median(np.abs(logged - np.median(logged, axis=0)), axis=0)
    logged = logged[:, np.argsort(mad)[::-1][:5000]]
    scaled = StandardScaler().fit_transform(logged)

    pca = PCA(n_components=3, svd_solver="full").fit(scaled)
    pca_xyz = unit_scale(pca.transform(scaled))
    reduced = PCA(n_components=50, svd_solver="full").fit_transform(scaled)
    tsne_xyz = unit_scale(TSNE(n_components=3, perplexity=20, init="pca", random_state=42).fit_transform(reduced))

    folds = load_folds()
    assert all(len(folds[s]) == 3 for s in sample_ids), "every patient needs a test fold in each of the 3 repeats"
    subtypes = [labels[s] for s in sample_ids]
    counts = pd.Series(subtypes).value_counts().to_dict()
    assert counts == CONFIG["expected_class_counts"], counts

    document = {
        "meta": {
            "n_patients": len(sample_ids),
            "n_genes_used": int(scaled.shape[1]),
            "source": "TCGA-SARC (cBioPortal, Firehose Legacy); data/raw/data_mrna_seq_v2_rsem.txt",
            "source_sha256": {p.name: sha256(p) for p in (expression_path, clinical_path)},
            "method": "log2(RSEM+1), genes with log2 >= 1 in at least 5 samples, top 5,000 by MAD, standardised",
            "layouts": {
                "pca": {"label": "PCA", "explained_variance": [round(float(v), 4) for v in pca.explained_variance_ratio_],
                        "note": "Linear projection. Distances are meaningful."},
                "tsne": {"label": "t-SNE", "note": "Neighbourhood layout. Distances between groups are not meaningful."},
            },
            "note": "Visualisation only. Labels were not used to place points; the classifier does not use this layout.",
            "cv": {"outer_folds": 5, "repeats": 3, "inner_folds": 4, "source": "results/splits/outer.csv"},
        },
        "subtypes": [{"code": c, "name": FULL_NAMES[c], "count": int(counts[c])} for c in CONFIG["expected_class_counts"]],
        "points": [
            {"id": sid, "subtype": sub, "pca": [round(float(v), 4) for v in p], "tsne": [round(float(v), 4) for v in t],
             "folds": folds[sid]}
            for sid, sub, p, t in zip(sample_ids, subtypes, pca_xyz, tsne_xyz)
        ],
    }
    OUT.mkdir(parents=True, exist_ok=True)
    write_gene_file(expression_path)
    pipelines_path = ROOT / "app/web/src/data/pipelines.json"
    pipelines_path.parent.mkdir(parents=True, exist_ok=True)
    pipelines_path.write_text(json.dumps(build_pipelines(), indent=1) + "\n", encoding="utf-8")
    (OUT / "cohort.json").write_text(json.dumps(document, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT / 'cohort.json'}: {len(sample_ids)} patients, {scaled.shape[1]} genes, "
          f"PCA variance {document['meta']['layouts']['pca']['explained_variance']}")


if __name__ == "__main__":
    main()
