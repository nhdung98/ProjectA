# 9.5a Progress Updates & Supervisor Meeting Preparation (COS40005A-64)

- **Jira ticket:** `COS40005A-64` (`9.5a Progress updates & supervisor meeting preparation`)
- **Owners:** Truong Nam Hung (Jira tracking owner), Bui Tien Hung
- **Sprint:** Sprint 2 (16 Nov – 6 Dec 2026, Weeks 10–12)
- **Last updated:** 4 December 2026
- **Status:** In Progress (technical progress and meeting prep drafted; awaiting confirmed meeting slot, Bui Tien Hung's confirmation, and final report-section authorship)

---

## 1. Sprint 2 Progress Summary (as of 4 Dec 2026)

### A. Completed / Verified Technical Milestones

| Item / Jira | Status | Verified Evidence & Key Outcome |
| --- | --- | --- |
| **A-65** Round B source register & line-ending validator fix | **Done** | `.gitattributes` fixed and pushed. Independent validator re-run on all 6 Round B ZIP archives (`02f4927`, `p3.0-frozen`) and passed; no retraining required. |
| **PR #4–#8** Member result PRs | **Done** | All 5 PRs reviewed and closed without merge; result branches remain preserved with commit links on each PR. |
| **A-36** META-SELECT & Bayesian paired tests (merged A-66) | **Verified (ready to close)** | Official `python -m src.p3 analyze` run from `p3.0-frozen` (`02f4927`) via `scripts/run_roundB_analysis.py`; independently recomputed (`scripts/verify_roundB.py`, **189/189 checks PASS**). Outputs in [reports/protocol3/roundB/decision_record.md](../protocol3/roundB/decision_record.md) and [verification.md](../protocol3/roundB/verification.md). |
| **A-55** Section 8.2 Error analysis per subtype | **Verified (ready to close)** | Reproducible tables (`scripts/subtype_error_analysis.py`) and final write-up in [reports/protocol3/roundB-subtype-errors/section_8_2.md](../protocol3/roundB-subtype-errors/section_8_2.md), verified by `scripts/verify_roundB.py` (189/189 PASS). |

### B. In Progress / Needs Confirmation Before Final Submission (6 Dec 2026)

| Sprint 2 Action (Sprint 1 Report Table 22) | Owner | Current Status | Action Needed |
| --- | --- | --- | --- |
| **Final model export & model card (PB-17 / P03)** | Vy / Giang | P03 is exported in the demo bundle (`giang/app-demo`); manifest has model & model-card checksums, but exporter/timestamp is unconfirmed. | Giang to confirm the active app bundle and whether a clean re-export is needed. |
| **Demo integration & testing (PB-18 / A-56 / A-58)** | Giang | Interactive demo app + 13-step tour (`app/DEMO.md`) built on `giang/app-demo`; 4/12 demo session with An. | Finalise test record, confirm research-only disclaimer banner, and resolve demo data privacy review below. |
| **Ethics & data-use checks (Table 22 #7)** | An, Dung | Under review: current demo/repo includes patient-level data/predictions. | Confirm redistribution rules before any public exposure; ensure TCGA Research Network & cBioPortal attribution appears in report and app docs. |
| **Process fixes (Table 22 #4)** | T. Hung | `[TBD — confirm with Bui Tien Hung: results register, handover checklist, timing check, 2nd merge reviewer, decision log]` | Bui Tien Hung to confirm status and evidence links. |
| **SRS for research demo (Table 22 #1)** | An, Dung | `Spec_App_Demo_Sprint2.docx` exists on `giang/app-demo`. | Confirm team review sign-off. |
| **Controlled test of feature-selection hypothesis (Table 22 #3)** | All | `[TBD — confirm go/no-go decision record]` | Record formal no-go / deferred decision if not run in Sprint 2. |
| **Sprint 2 Report, slides, video & demo (Table 22 #6)** | All | Due **6 Dec 2026**. | Confirm report-section authorship and final slide deck consolidation. |

---

## 2. Headline Technical Findings for the Supervisor Meeting

All numbers below are from the verified Round B analysis (`p3.0-frozen`, 254 TCGA-SARC patients, 5×3 outer CV, 4-fold inner CV, 0 warnings, 189/189 independent verification checks passed):

1. **Engine integrity:** `P02` reproduces Round 1 predictions identically (**0/762** predictions differ; macro-F1 `0.7717` vs `0.7717`).
2. **Headline score (META-SELECT):** **`0.751 ± 0.007`** macro-F1 (R1 `0.748`, R2 `0.759`, R3 `0.746`; SD across 3 repeats, not a confidence interval). Inner-CV winners vary across the 15 outer folds (`P10` 7, `P09` 4, `P04` 2, `P07` 2).
3. **11 pre-registered Bayesian comparisons** ($\rho = 0.2$, primary ROPE $\pm 0.01$, sensitivity $\pm 0.02$, decision threshold $0.95$):
   - **1/11 decided:** `P06 → P11` (PAM strategy worse than LR-L2 strategy: $P = 0.975$ at $\pm 0.01$, $0.954$ at $\pm 0.02$).
   - **10/11 inconclusive** at both ROPE widths. Strongest leaning is `P06 → P09` (+ANOVA with F1 filter, $P(\text{better}) = 0.874$, two-stage change).
   - **0/11 establish equivalence** (highest $P(\text{equivalent}) = 0.540$). Inconclusive $\neq$ equivalent.
   - Only 2/11 (`P02→P03`, `P03→P04`) isolate a single component; the remaining 9 change a tuning grid, two stages, or the full strategy.
4. **Deployment selection rule:**
   - At primary ROPE $\pm 0.01$: `T = P02` (`0.772`), only `P11` excluded ($P = 0.956$), simplest retained pipeline = **`P03` (SVM-BAL)**.
   - At sensitivity ROPE $\pm 0.02$: none excluded (`P11` $P = 0.939$), simplest = **`P11` (PAM)**.
   - Performance of `P03` is cited using **META-SELECT (`0.751 ± 0.007`)**, not its own outer score (`0.753`) or `P02` (`0.772`).
5. **Subtype error analysis (Section 8.2 / A-55):**
   - **SS ($n=10$):** `10/10` across all 3 repeats in `P03`/`P02`/`META-SELECT` (consistent with `SS18-SSX` fusion signature).
   - **MPNST ($n=9$):** `6–7/9` in `P03` (widest 95% Wilson CI `0.35–0.88`). One patient (`TCGA-SI-A71O-01`) is misclassified in **0/36** predictions across all 12 eligible pipelines × 3 repeats (29 predicted UPS)—a candidate for label-quality review once `S-206` is available.
   - **MFS vs UPS:** MFS is the weakest class across all eligible pipelines (mean recall `0.27–0.64`). In `P03`, **85–88%** of MFS+UPS patients are predicted inside the MFS/UPS block, and **56–69%** of MFS/UPS errors are swaps between the two labels (matching the biological continuum in R3).
   - **LMS → UPS:** All 14 LMS patients predicted as UPS in $\ge 2/3$ repeats fall below the LMS median on all 4 smooth-muscle markers (`MYOCD`, `ACTG2`, `LMOD1`, `CNN1`; median `MYOCD` `1.30` vs `10.72` for all LMS).
   - **Repeat variation:** Driven by borderline patients flipping across fold assignments (e.g., `P03` MFS recall swings `0.44 → 0.68` while UPS moves `0.69 → 0.59`).

---

## 3. Supervisor Meeting Preparation

### Meeting Details (to confirm)
- **Date & time:** `[TBD — confirm slot with Dr. Nguyen Phong Son / Mr. Ananta Kar]`
- **Attendees:** `[TBD — confirm team attendance]`
- **Facilitator / Note-taker:** `[TBD]`

### Agenda & Open Decisions for Supervisor Input
1. **Final model selection & ROPE sensitivity (5 min):** Confirm whether the team retains `P03` (from the frozen primary ROPE $\pm 0.01$ rule) for the alpha demo, while documenting the $\pm 0.02$ sensitivity (`P11`) and subtype trade-offs (`P02` vs `P09` vs `P03`) as caveats.
2. **Sensitivity analyses scope (3 min):** `S-5CLASS`, `S-TSS` (needs predefined drop threshold), and `S-206` (needs Cell 2017 reviewed sample list) are documented as separate/unrun—confirm whether documenting them as Sprint 2 limitations is sufficient before the 6 Dec submission.
3. **Demo app & patient-level data privacy (5 min):** Review the current demo app (`giang/app-demo`) and confirm acceptable handling of patient-level data/predictions and research-only disclaimer placement before public/demo sharing.
4. **Sprint 2 final deliverables sign-off (2 min):** Confirm alignment on the 6 Dec Sprint 2 report, slides, and demo video.

### Proposed Slide Deck Outline (for Supervisor / Sprint 2 Presentation)
1. **Title & Sprint 2 Goal:** From frozen Round B evidence to verified decisions and research prototype.
2. **Verification & Integrity (A-65 / A-36):** `p3.0-frozen` (`02f4927`), 0 warnings, `P02` exact Round 1 reproduction (`0/762` diffs), 189/189 independent checks passed.
3. **Overall Performance & META-SELECT:** Bar chart of 14 variants + `META-SELECT = 0.751 ± 0.007` (and why we report `0.751`, not `0.772`).
4. **Bayesian Paired Comparisons (11 Pairs):** Posterior bar chart; 1/11 decided (`P06 → P11`), 10/11 inconclusive, 0/11 equivalent; 1-component vs multi-component distinction.
5. **Model Selection Rule & Caveats:** `P03` at ROPE $\pm 0.01$ vs `P11` at $\pm 0.02$; runtime & grid-edge caveats.
6. **Subtype Error Analysis (A-55 / 8.2):** SS vs MPNST (`TCGA-SI-A71O-01`), MFS↔UPS continuum (85–88% block recall), LMS→UPS smooth-muscle marker audit, repeat variation.
7. **Alpha Demo & Privacy/Ethics:** Live/recorded walkthrough (`giang/app-demo`), research-only disclaimer, TCGA/cBioPortal attribution, patient-level data check.
8. **Sprint 2 Status & Next Steps:** Summary of completed vs remaining items for 6 Dec submission.

---

## 4. Supervisor Feedback & Action Alignment (Mr. Ananta Kar — Sprint 1 Report Feedback)

Feedback given by Mr. Ananta Kar on the **Sprint 1 Report** (separate from the 4 Dec Capstone Showcase, which had no Q&A session), mapped directly to Sprint 2 actions:

| # | Supervisor Feedback / Suggestion | Sprint 2 Team Action & Current Status |
| --- | --- | --- |
| 1 | **Show work to the client and record feedback + acceptance** *(largest part of Sprint Review marks)* | Client review with Dr. Nguyen Phong Son documented in the Meeting Minutes report; formal client feedback and acceptance decision to be recorded in the Sprint 2 Review section. |
| 2 | **Start the uncertainty prototype and demo early** | Demo application built on `giang/app-demo`; research-only disclaimer, uncertainty framing, and test record (`PB-18`) being finalised ahead of 6 Dec. |
| 3 | **Share merging and reviewing across the team, not only the leader** | Secondary review role adopted; [decision_record.md](../protocol3/roundB/decision_record.md) updated with an explicit **Independent reviewer** sign-off row alongside Jira owner (Kien) and analyst (Nam Hung). |
| 4 | **Keep Jira, the Decision Log, and meeting notes updated every week** | Weekly Jira reconciliation and separate formal meeting minutes (Dr. Nguyen Phong Son & Mr. Ananta Kar) prepared; Decision Log to be synced before submission. |
| 5 | **Check the report carefully before submitting, especially section and table references** | Dedicated pre-submission QA pass scheduled (fixing any broken section/table cross-references before 6 Dec). |
| 6 | **Contribution summary: describe only work done in the sprint, with clear evidence for each point** | Sprint 2 contribution summary will strictly list Sprint 2 deliverables with commit hashes, branch links, and Jira evidence only. |

---

## 5. Confirmation Checklist (before closing COS40005A-64)
- [ ] Confirm supervisor meeting date/time and attendees.
- [ ] Confirm Bui Tien Hung's Sprint 2 updates (process fixes, slide coordination).
- [ ] Confirm report-section authorship for the Sprint 2 Report (due 6 Dec 2026).
- [ ] Confirm Giang's verification of the exported `P03` bundle and demo data privacy adjustments.
- [ ] Move `COS40005A-64` to **Done** after the supervisor meeting is held and slides/materials are finalised.
