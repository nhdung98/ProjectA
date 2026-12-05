# Protocol 3.0 Round B: statistical decision record (A-36)

> [!NOTE]
> Status: **verified (code-recomputed), Round B conclusions approved by Dung after an evidence review** (5 Dec 2026). The numbers
> are outputs of the unchanged frozen analysis code, and every number quoted below is recomputed without
> `src.p3` by `python -m scripts.verify_roundB` ([verification.md](verification.md)). Note:
> `scripts/verify_roundB.py` was written by Trương Nam Hùng, so that check is independent of `src.p3`
> code only, not independent of the author. Sign-off is in section 6.

## 1. Evidence and how it was produced

| Item | Value |
| --- | --- |
| Analysis code | `python -m src.p3 analyze`, unchanged, run from the frozen release `p3.0-frozen` (commit `02f4927`) |
| Reproduce | `python -m scripts.run_roundB_analysis` (exports the tag, unpacks the ZIPs, runs analyze, writes this folder) |
| Inputs | 6 Round B ZIPs, 14 pipeline runs; one row per pipeline in [sources.csv](sources.csv) with ZIP SHA-256. All 14 runs record training commit `02f4927` (the frozen release) and the same config SHA-256 |
| Validation passed | Config, code and package hashes match the release; cohort, labels and folds match the saved splits; inner scores, tie-breaking and selected parameters re-derived; every output matches its manifest checksum |
| Engine check | P02 reproduces Round 1 exactly: macro-F1 0.7717 both, 0/762 different predictions, max inner difference 2.2e-16 |
| Independent check | Every quoted number recomputed from the raw predictions and manifests without `src.p3` (metrics, correlated t-test, META-SELECT, equivalence rule, grid edges): [verification.md](verification.md) |
| Outputs | [report.md](report.md) (official tables, Vietnamese), [ablations.csv](ablations.csv), [meta_select.csv](meta_select.csv), [table_a.csv](table_a.csv), [table_b.csv](table_b.csv), [table_c.csv](table_c.csv), [summary.json](summary.json) |

Frozen rules applied, unchanged: Bayesian correlated t-test on the 15 paired outer-fold macro-F1
differences, ρ = 0.2, primary ROPE ±0.01, sensitivity ROPE ±0.02, decision threshold 0.95 on one
posterior probability. A comparison is **decided** only when one of P(worse), P(equivalent), P(better)
reaches 0.95. Otherwise it is **inconclusive**, whichever probability is largest.

## 2. Question 1: headline performance (META-SELECT)

**META-SELECT macro-F1 = 0.751 ± 0.007** (R1 0.748, R2 0.759, R3 0.746; mean ± SD over three repeats).

- In each of the 15 outer folds, the pipeline and parameters were chosen by **inner** CV only, from
  P02–P13. The score is therefore an estimate for the whole selection procedure, not for one pipeline.
- Inner-CV winners: P10 7 folds, P09 4, P04 2, P07 2. The procedure does not settle on one pipeline.
- The SD describes spread across three fold assignments; it is **not** a confidence interval.

This is the number to report as the project's performance. The higher single-pipeline means (P02 0.772,
P09 0.771) were picked after seeing outer results, so quoting them would be optimistic.

## 3. Question 2: the 11 registered comparisons

d = (second pipeline) − (first pipeline), mean over 15 outer folds. Probabilities refer to the second
pipeline.

### 3.1 What each comparison isolates

The frozen release states that comparisons replacing several stages are complete-strategy comparisons,
not isolated component effects. Checking the frozen pipeline specifications against each other gives
four kinds:

| Kind | Comparisons | What differs |
| --- | --- | --- |
| **A. One component** | P02→P03, P03→P04 | Only class weight (P03), or only tuning k (P04) |
| **B. One stage, different tuning grid** | P05→P06, P06→P07, P06→P08, P09→P10 | One stage changes, but its grid differs too: classifier-specific C grids; P08 swaps class weight for α; **P10's k grid is {250, …, 2000} against P09's {500, …, 4000}** after the one-time Round A grid extensions |
| **C. Two stages** | P04→P05, P06→P09 | Gene filter **and** supervised selection change together (P05: F0 + ANOVA → F2 MAD; P09: F2 → F1 + ANOVA) |
| **D. Complete strategy** | P06→P11, P06→P12, P09→P13 | Model family plus its scaler, imbalance handling or grid |

Kinds B–D estimate the effect of the whole change listed, never of one component alone.

### 3.2 Results

| Pair | Kind | Change | Mean d | ROPE ±0.01: P(worse) / P(eq.) / P(better) | Decision (±0.01) | ROPE ±0.02: P(worse) / P(eq.) / P(better) | Decision (±0.02) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| P02→P03 | A | + class weight | −0.015 | 0.567 / 0.220 / 0.213 | Inconclusive | 0.440 / 0.424 / 0.136 | Inconclusive |
| P03→P04 | A | tune k 100–2000 | +0.008 | 0.242 / 0.290 / 0.468 | Inconclusive | 0.141 / 0.540 / 0.319 | Inconclusive |
| P04→P05 | C | ANOVA → MAD 5000 (+ filter) | −0.033 | 0.731 / 0.139 / 0.130 | Inconclusive | 0.638 / 0.276 / 0.086 | Inconclusive |
| P05→P06 | B | SVM → LR L2 | +0.002 | 0.351 / 0.253 / 0.397 | Inconclusive | 0.242 / 0.478 / 0.280 | Inconclusive |
| P06→P07 | B | L2 → elastic-net | +0.012 | 0.258 / 0.217 / 0.525 | Inconclusive | 0.175 / 0.417 / 0.408 | Inconclusive |
| P06→P08 | B | class weight → threshold α | −0.009 | 0.492 / 0.231 / 0.277 | Inconclusive | 0.372 / 0.441 / 0.187 | Inconclusive |
| P06→P09 | C | + ANOVA (+ filter) | +0.044 | 0.039 / 0.087 / 0.874 | Inconclusive | 0.020 / 0.186 / 0.794 | Inconclusive |
| P09→P10 | B | class weight → SMOTE | −0.021 | 0.608 / 0.176 / 0.216 | Inconclusive | 0.505 / 0.344 / 0.151 | Inconclusive |
| P06→P11 | D | LR → PAM | −0.073 | **0.975** / 0.018 / 0.007 | **P11 worse** | **0.954** / 0.043 / 0.003 | **P11 worse** |
| P06→P12 | D | LR → RF | −0.037 | 0.675 / 0.108 / 0.217 | Inconclusive | 0.614 / 0.214 / 0.173 | Inconclusive |
| P09→P13 | D | LR → kNN | −0.047 | 0.805 / 0.098 / 0.097 | Inconclusive | 0.737 / 0.198 / 0.065 | Inconclusive |

### 3.3 Decisions

1. **One of 11 comparisons is decided:** the PAM strategy (P11) is worse than the LR-L2 strategy (P06)
   by more than the ROPE, at both ROPE sizes (P = 0.975 and 0.954). This is a complete-strategy result:
   it compares PAM with its own preprocessing against P06, not the classifier alone.
2. **The other 10 are inconclusive at both ROPE sizes.** None reaches 0.95 for any region.
3. **No comparison establishes practical equivalence.** The largest P(equivalent) is 0.540 (P03→P04,
   ROPE ±0.02). Inconclusive must not be reported as "no difference" or "equivalent".
4. **Leanings are reported as leanings only.** The strongest is P06→P09 (+ANOVA with F1 filter,
   P(better) = 0.874). It is still inconclusive, and it is a two-stage change (kind C).
5. The proposal anticipated this: with 15 correlated folds, differences below about 0.03–0.05 are
   unlikely to be resolved.

## 4. Question 3: pipeline carried to the app

Rule: T = highest mean macro-F1; a pipeline X leaves the equivalence group only if
P(T better than X by more than the ROPE) ≥ 0.95; choose the simplest member by the declared order
P11, P03, P02, P05, P04, P06, P08, P09, P07, P10, P13, P12.

| ROPE | T | Excluded | Group | Simplest (chosen) |
| --- | --- | --- | --- | --- |
| ±0.01 (primary) | P02 (0.772) | P11 (P = 0.956) | P02–P10, P12, P13 | **P03 SVM-BAL** |
| ±0.02 (sensitivity) | P02 | none (P11 0.939) | all 12 | P11 PAM |

**Decision under the primary rule: P03.**

- The group is "not shown to be worse than T", **not** "shown to be equivalent to T". Eleven of twelve
  pipelines stay in it because the data cannot separate them.
- P12 (RF) is close to exclusion (0.932); P11 is excluded by a narrow margin (0.956 vs 0.95).
- **The choice depends on the ROPE size.** At ±0.02, P11 re-enters the group and becomes the simplest
  member, even though comparison P06→P11 is decided as worse at ±0.02 (section 3.2). The equivalence
  rule compares against T and the comparison against P06, so both outcomes follow the frozen rules. The
  primary ROPE is ±0.01 and was fixed before outer results were opened, so P03 stands; report the
  sensitivity result as well.
- Performance of P03 must be cited with the **META-SELECT** figure (0.751 ± 0.007), not with P03's own
  score (0.753) or with T's (0.772).

## 5. Caveats

- **Engine check passed** (section 1). Without it, none of the following would be interpretable.
- **Grid boundaries in Round B** (reported only; the grids are frozen and must not change after outer
  results): P03 and P04 pick C = 0.01 in 4/5 folds of R3; P09 picks k = 500 in 3–4/5 folds of R2/R3;
  P10 picks k = 250 in 3/5 folds of R1. Some candidates may be limited by grid edges.
- **Kinds B–D are not isolated component effects** (section 3.1). P09→P10 in particular also differs
  in its k grid.
- **One cohort, internal validation only.** 254 TCGA-SARC patients; repeats reuse the same patients, so
  there is no external or independent validation.
- **Runtime is not comparable across members.** P07 took 101 s per fit on member 2's machine; each
  member used a different computer.
- **No warnings** were recorded in any Round B run.
- **Sensitivity analyses are not run.** S-5CLASS, S-TSS (needs its drop threshold) and S-206 (needs the
  reviewed sample list) are separate and not prerequisites for these decisions.

## 6. Sign-off

| Role | Name | Decision | Date |
| --- | --- | --- | --- |
| Jira owner (A-36) | Nguyễn Thành Kiên | Signed, 04/12/2026 23:02, Jira A-36 comment 10043 | 04/12/2026 |
| Analysis execution & drafting | Trương Nam Hùng | Ran frozen `src.p3 analyze` and recorded decisions in sections 2–4 | 04/12/2026 |
| Handover (A-36) | Trương Nam Hùng → Nguyễn Thành Kiên | Handed over by Hùng, received by Kiên; rerun verified on 05/12/2026 (Jira A-36 comment 10047) | 05/12/2026 |
| Automated verification | Trương Nam Hùng (`scripts/verify_roundB.py`) | 189/189 quoted numbers reproduced without `src.p3` (independent of `src.p3` code only, not of the author); see [verification.md](verification.md) | 04/12/2026 |
| Independent reviewer | Nguyen Hoang Dung | Approved the Round B conclusions based on a cross-check of the published outputs and frozen configuration. See the documentation note below. | 05/12/2026 |

**Review note.** The [approved Round A grid extension](https://github.com/nhdung98/ProjectA/commit/4b10b0a99faf9b623427a55491f216383e4eeb75) added `k=100` to P04. The frozen Round B grid was `{100, 150, 500, 1000, 2000}`, and P04 selected `k=100` in 6 of 15 outer folds. The `150–2000` label in `ablations.csv` and the generated report predates the extension. The finding concerns the label and requires no rerun.
