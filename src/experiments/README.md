# Experiment code map

Run all commands from the repository root. Use `python -m src.experiments.workflow` for new Protocol 2.0 work. Shared scientific code remains compatible with legacy commands.

| Role | Files |
| --- | --- |
| Standardized Protocol 2.0 interface | `workflow.py` |
| Preflight and new-run validation gates | `workflow_checks.py` |
| Atomic fold checkpoints, resume, progress | `workflow_run.py` |
| Descriptive reports and privacy-aware export | `workflow_report.py` |
| PCA-order command | `pca_order.py` (CLI entry point), `pca_order_csv.py` (runner and collector) |
| Shared data and environment checks | `common.py` |
| Shared preprocessing and models | `pipeline.py` |
| Shared outer validation and metrics | `validation.py`, `metrics.py` |
| Earlier SVM runner and shared nested search | `svm.py` |
| Earlier SVM evidence validation and collection | `validate_svm.py`, `compare_svm.py` |

Experiment settings live in `configs/`; scaler choice and pipeline order belong to each configuration. Learned preprocessing is fitted within training folds. `svm.py` also holds the shared inner-split checks; do not delete it when archiving earlier results. Protocol 3.0 code lives in `src/p3/` and imports these modules without changing them, so the hashed Protocol 2.0 files stay unchanged.

Read the [standardized Protocol 2.0 workflow guide](../../docs/protocol2_workflow.md). PCA-order, Protocol 2.0, and Protocol 3.0 remain separate workflows; new batches never import historical result folders.
