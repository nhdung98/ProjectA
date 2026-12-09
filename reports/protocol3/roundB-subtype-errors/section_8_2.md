# 8.2 Error analysis per subtype

> [!NOTE]
> A-55. Every number comes from [report.md](report.md), produced by
> `python -m scripts.subtype_error_analysis` from the official Round B ZIPs (each output checked against
> its manifest SHA-256), and is recomputed independently by `python -m scripts.verify_roundB`
> ([verification.md](../roundB/verification.md)). The focus pipeline (P03) is the one chosen by the
> official Round B analysis at ROPE ±0.01 ([A-36 decision record](../roundB/decision_record.md)). With
> ROPE ±0.02 the rule picks P11 instead, so P02 (top mean) and META-SELECT (headline estimate) are
> reported alongside P03.

## Setting

Each of the three repeats predicts all 254 patients once, from models that never saw them. Repeats
differ only in how patients are assigned to the five outer folds; data, pipeline and grid are unchanged.
Recall intervals are 95% Wilson intervals **per repeat**. Repeats are not pooled into 762 cases,
because each patient would then be counted three times and the intervals would be falsely narrow.

## 8.2.1 Small classes: SS (n = 10) and MPNST (n = 9)

With 9–10 patients, one patient moves recall by 0.10–0.11, so small-class recall is reported as counts
with intervals rather than as a single number.

| Pipeline | SS recall R1 / R2 / R3 | MPNST recall R1 / R2 / R3 | MPNST 95% Wilson CI (widest) |
| --- | --- | --- | --- |
| P03 | 10/10 · 10/10 · 10/10 | 7/9 · 6/9 · 6/9 | 0.35–0.88 |
| P02 | 10/10 · 10/10 · 10/10 | 7/9 · 6/9 · 5/9 | 0.27–0.81 |
| META-SELECT | 10/10 · 10/10 · 10/10 | 7/9 · 6/9 · 8/9 | 0.35–0.88 |

- **SS is reliably recognised.** P03 classifies all ten SS patients correctly in every repeat. Across all
  12 eligible pipelines × 3 repeats (36 predictions per patient), eight SS patients are always correct.
  TCGA-FX-A8OO-01 is missed once (35/36, as MPNST) and TCGA-Z4-AAPF-01 nine times (27/36; predicted
  LMS 6, MPNST 3). This fits SS being driven
  by a single SS18-SSX fusion with a distinct expression programme ([R3](../../../docs/research/R3.md)).
- **MPNST errors concentrate on a few patients.** Across all 36 predictions per patient, five of nine
  MPNST patients are correct in 34–36 runs. TCGA-SI-A71O-01 is **never** predicted as MPNST (0/36;
  predicted UPS in 29). Three more are borderline (13/36, 18/36, 24/36) and are predicted as LMS, DDLPS
  or MFS. In P03 the change from 7/9 to 6/9 between repeats comes from a single patient
  (TCGA-SI-AA8C-01); two others (TCGA-SI-A71O-01, TCGA-QQ-A8VB-01) are wrong in every repeat.
- **Interpretation.** The intervals are wide (lower bounds 0.27–0.45), so the data cannot separate
  pipelines on MPNST recall. R3 notes the project holds 9 MPNST cases against 5 in the TCGA
  pathology-reviewed set, and that MPNST diagnoses are frequently revised on review. A consistently
  misclassified MPNST case is therefore a label-quality candidate as well as a model error. This is a
  hypothesis: it needs the S-206 reviewed sample list, which is not yet in the repository.

## 8.2.2 MFS vs UPS confusion

MFS is the weakest class for every eligible pipeline, P02–P13 (mean recall 0.27–0.64; P03 F1
0.499 ± 0.073), followed by UPS (P03 F1 0.614 ± 0.043).

| P03 | UPS→MFS | MFS→UPS | LMS→UPS | MFS+UPS block recall |
| --- | --- | --- | --- | --- |
| R1 | 9 | 11 | 16 | 0.878 |
| R2 | 8 | 6 | 8 | 0.851 |
| R3 | 14 | 5 | 15 | 0.878 |

- **Many errors are swaps inside the MFS/UPS pair.** If MFS and UPS are treated as one block, 85–88%
  of the 74 MFS + UPS patients (P03) are predicted inside the block. Of the MFS/UPS patients that are
  misclassified, 56–69% are given the other label of the pair. These are two labels that the literature
  describes as one spectrum: TCGA (Cell 2017) concluded that the molecular data support a single entity,
  and the Koelsche methylation classifier merges them ([R3](../../../docs/research/R3.md)).
- **The direction of the swap changes between repeats.** In P03, MFS→UPS falls from 11 to 5 while
  UPS→MFS rises from 9 to 14. MFS recall rises (0.44 → 0.68) as UPS recall falls (0.69 → 0.59). The
  decision boundary between the two moves with the training folds, while the number of swaps stays
  similar (20, 14, 19).
- **Patient level (P03).** Of 25 MFS patients, 10 are always correct, 9 flip between repeats and 6 are
  always wrong. Of 49 UPS patients: 24 / 14 / 11.
- **LMS→UPS is the second error source.** It is the largest off-diagonal cell in P03 R1 and R3 (16 and
  15; 39 repeat-level predictions in total across R1–R3). Across the 104 LMS patients, 21 unique
  patients are predicted as UPS in at least 1 of 3 repeats (7 in 1/3, 10 in 2/3, 4 in 3/3). Defining
  persistent errors as ≥2 of 3 repeats gives 14 patients; all 14 are below the LMS median on all of
  MYOCD, ACTG2, LMOD1 and CNN1 (their median MYOCD log2 expression is 1.30, against 10.72 for all
  LMS). This is consistent with poorly differentiated LMS losing its smooth-muscle programme and
  resembling UPS (R3, Demicco 2015).
- **DDLPS mislabel candidates.** Four UPS/MFS patients are predicted DDLPS in at least two repeats.
  MDM2 is not among the source gene records, so CDK4, FRS2 and HMGA2 stand in for the 12q13-15 amplicon.
  Only TCGA-HB-A3YV-01 (UPS) is high on CDK4 and FRS2 (98th percentile among UPS, within the DDLPS
  range). It is the one
  candidate worth a pathology or copy-number check. The other three show no consistent amplicon signal.
  Because these marker genes can also be model features, agreement with the prediction is descriptive,
  not independent proof.
- **Pipeline differences.** P09 (LR + ANOVA) has the best MFS recall (mean 0.640) with high UPS recall
  (0.728). RF (P12) has the highest UPS recall (0.741) but almost never predicts MFS (0.267), i.e. it
  resolves the pair by calling most of it UPS. These are descriptive; the registered comparisons do not
  test per-class recall, and protocol rule L9 forbids choosing a pipeline on it.

## 8.2.3 Variation between repeats

| Pipeline | Macro-F1 R1 / R2 / R3 | Range | MFS recall range | MPNST recall range |
| --- | --- | --- | --- | --- |
| P02 | 0.772 / 0.774 / 0.769 | 0.005 | 0.08 | 0.22 |
| P03 | 0.743 / 0.769 / 0.746 | 0.025 | 0.24 | 0.11 |
| META-SELECT | 0.748 / 0.759 / 0.746 | 0.013 | 0.12 | 0.22 |

- Macro-F1 ranges from 0.005 (P02) to 0.063 (P11) across pipelines. The largest ranges are P11, P10
  and P07 (0.063, 0.057, 0.053).
- **The variation comes from the small and overlapping classes.** For P03, DDLPS and SS recall move by
  0.035 and 0.000 across repeats. MFS moves by 0.24 (6 patients) and UPS by 0.10. Because macro-F1
  weights each class equally, a few MFS, UPS or MPNST patients changing label is enough to move it by
  2–3 points.
- **It is fold-assignment sensitivity of borderline patients.** Patients that flip are correct under
  some training sets and wrong under others; "always correct" and "always wrong" patients do not
  contribute. This is why the protocol reports mean ± SD over three repeats and tests on 15 paired
  folds rather than one split. The SD describes split-to-split spread; it is not a confidence interval.

## Limitations

- Descriptive analysis of one cohort (254 TCGA-SARC patients); no external validation.
- Per-class differences between pipelines were not pre-registered as tests and are not evidence that one
  pipeline is better (rule L9).
- The MFS+UPS block recall is computed from the six-class predictions. It is not the S-5CLASS
  sensitivity analysis, which retrains with merged labels and has not been run.
- Label-noise statements remain hypotheses until the S-206 reviewed sample list is added.
- MDM2 is absent from the source data; the amplicon check uses CDK4, FRS2 and HMGA2.

## Verification

- Tables and patient lists: `python -m scripts.subtype_error_analysis` (byte-identical on rerun).
- Every number in this section: recomputed without the project's analysis code by
  `python -m scripts.verify_roundB`; results in [verification.md](../roundB/verification.md).
