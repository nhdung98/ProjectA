# Experiment documentation and reports

The project has results from multiple distinct rounds. Keep their protocols, evidence, and metrics separate when preparing reports.

## Protocol 3.0

Start with the [Protocol 3.0 proposal](protocol_3.0_proposal.md). Supporting material:

- [Nested CV diagram](nested_cv_diagram.md): what runs at each level, what each level saves, and where each output goes.
- [Example results](mock_results_example.md): the shape of every result table and how to read it. All numbers are simulated.
- [Run guide](protocol3_runbook.md): commands for each member and for the analyst.
- [Round A reports](../reports/protocol3/roundA/screening.md): screening and comparison results.
- [Expansion review](../reports/protocol3/roundA-post-expansion/review.md): follow-up evaluation and validation.
- [Round B statistical decision record](../reports/protocol3/roundB/decision_record.md) (A-36, awaiting approval): META-SELECT, the 11 registered comparisons and the pipeline choice, from the unchanged `src.p3 analyze` run in [report.md](../reports/protocol3/roundB/report.md).
- [Round B subtype error analysis](../reports/protocol3/roundB-subtype-errors/section_8_2_draft.md) (A-55, draft for review): small classes, MFS vs UPS confusion and variation between repeats; tables in [report.md](../reports/protocol3/roundB-subtype-errors/report.md).
- [Additional member 1 snapshot](../experiments/p3.0/roundA/member1-prerelease-8f7c53c/README.md) and [member 3 runs](../experiments/p3.0/roundA/member3-additional-finalized/README.md): separate artifacts retained for provenance comparisons.

Background and presentations:

- [Architecture notes](architecture.md): current code layout, coupling to SVM, and the proposed target structure. Written before the week 1 archive move, so some paths refer to the earlier layout.
- [Research](research/): R1 (method catalogue), R2 (baselines), R3 (subtype biology). The proposal cites them as `[R1§4]` and similar.
- [Slides](slides/protocol-3-0-presentation.html): a presentation of the protocol.

## Protocol 2.0

For the SVM experiment and official aggregates, see the [standardized workflow](protocol2_workflow.md), the [Windows operator guide](protocol2_windows.md), the [dashboard guide](protocol2_dashboard.md), and the [model-selection report](../reports/protocol2_model_selection.md). The original experiment specification and submissions are in the [week-one archive](../archive/week01/README.md).

## PCA-order experiment

This is a separate round; do not mix its CSV results with either SVM protocol. See the [experiment guide](../archive/week02/docs/pca_order_experiment.md), [week-two archive](../archive/week02/README.md), and the active `src/experiments/pca_order.py` command.
