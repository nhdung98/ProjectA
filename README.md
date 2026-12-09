# TCGA-SARC reproducible SVM experiments

COS40005 Computing Technology Project A investigates classification of six sarcoma subtypes using 254 patients and 20,531 source gene records. Protocol 2.0 compares 24 SVM configurations: MinMax or Standard scaling, ANOVA gene selection or PCA, 50/100/150 genes or components, and Linear or RBF kernels.

## Results and project status

Official training is complete on Windows for batch `windows-official-01`: 24 configurations and 360 outer-fold fits, with passed automated validation. Evaluation uses repeated nested cross-validation: five outer folds, three repeats and four inner folds. These are research results, not a clinically validated diagnostic system.

| Reference | Role |
| --- | --- |
| `87f3e6ce1bb3e7fa53e513a22b480abb63998882` | Frozen training release |
| `67ad3e764dadf13827421ab2d6f78f85809b42b3` on `Vy/protocol2-results` | Official aggregate results and evidence ZIP |
| `39c4eff7fe7bba9c4f1607013e87998a35661d59` | Initial dashboard source commit |
| `Vy/protocol2-dashboard` | Original reporting source and reviewed Notebook 02 outputs |
| `Vy/protocol2-complete` / `protocol2-v1.0` | Integrated Protocol 2.0 baseline: source, official aggregates and reporting |

Start with [Notebook 02](notebooks/02_protocol2_results_dashboard.ipynb) for saved aggregate tables and figures viewable on GitHub. The standalone HTML is the preferred interactive presentation: it provides a configuration explorer and PNG downloads without Jupyter. Obtain the reviewed `report.html` and `report_provenance.json` from the team's approved distribution location, or generate them using the [dashboard guide](docs/protocol2_dashboard.md). No hosted report or release download is assumed to exist yet.

Reporting tests pass on macOS; Windows reporting reproduction and independent scientific peer review remain pending. The [Model Selection Report](reports/protocol2_model_selection.md) proposes a provisional baseline and comparators; that recommendation is distinct from Protocol 3.0's frozen implementation.

## Protocol 3.0 results

Protocol 3.0 benchmarks 13 pipelines under one nested cross-validation design, with pipeline selection inside inner CV (META-SELECT). Read the [proposal](docs/protocol_3.0_proposal.md), [nested-CV diagram](docs/nested_cv_diagram.md), and [run guide](docs/protocol3_runbook.md). The example results are simulated; actual Round A reports are linked from [the experiment index](docs/README.md).

P2 and P3 use distinct methods and result sets. Treat the P2 official aggregates and P3 Round A screening/expansion reports as separate evidence in presentations; do not combine their scores.

## Workflow and repository map

Protocol 2.0 training produces validated aggregate evidence for read-only reporting; Notebook 02 uses the included official ZIP and aggregate tables in [results/protocol2/windows-official-01/](results/protocol2/windows-official-01/). The reporting layer does not retrain models. Notebook Run All displays analysis; HTML export is opt-in. Clone normally (not shallow or single-branch) to retain provenance history.

| Location | Purpose |
| --- | --- |
| `src/data/` | Source auditing and canonical data preparation |
| `src/experiments/` | Shared scientific pipeline, nested search and workflow orchestration |
| `configs/svm.json`, `results/splits/` | Protocol 2.0 settings and frozen outer/inner assignments |
| `src/reporting/` | Aggregate validation, figures and standalone HTML |
| `notebooks/01_data_exploration.ipynb` | Initial exploration; local execution outputs require separate privacy review |
| `notebooks/02_protocol2_results_dashboard.ipynb` | Official aggregate analysis with reviewed saved outputs |
| `results/protocol2/windows-official-01/` | Included official aggregate CSVs, original ZIP and unchanged validation metadata |
| `results/dashboards/` | Local generated HTML, provenance and PNGs; excluded from source commits |
| `src/p3/` | Protocol 3.0 execution, analysis, and final-model commands |
| `results/p3/` and `reports/protocol3/` | Protocol 3.0 member submissions, logs, and Round A reports |
| `src/experiments/pca_order.py` | Separate PCA-order experiment runner |
| `archive/week02/` | PCA-order experiment instructions and historical submission material |
| `tests/` | Workflow and reporting tests; authentic reporting checks require the official ZIP |
| `archive/week01/`, `reports/` | Historical submissions, validation records and scientific reports |

For Protocol 3.0, members use the leader-assigned reviewed revision; `python -m src.p3 run` creates a result ZIP and terminal log. Follow the [Protocol 3.0 run guide](docs/protocol3_runbook.md) for setup and submissions. Shared inputs and frozen patient folds are under `data/` and `results/splits/`.

The training CLI is `python -m src.experiments.workflow`. It preserves nine required run artifacts, validates predictions independently and builds consolidated evidence. Read the [workflow guide](docs/protocol2_workflow.md) for run/resume, validation and private exports, or the [Windows operator guide](docs/protocol2_windows.md). Do not rerun the completed official batch merely to view results.

## Earlier rounds

The original SVM implementation remains runnable through `python -m src.experiments.svm`; its submission history is in [archive/week01](archive/week01/README.md). PCA-order is a separate experiment, with its runner retained as `python -m src.experiments.pca_order` and its instructions in [archive/week02](archive/week02/docs/pca_order_experiment.md). Keep these results separate from Protocol 2.0 and Protocol 3.0 evidence.

## Development setup

Use Python 3.12 in an isolated environment. Installation is explicit; the runner never installs or upgrades packages. For training-workflow development on macOS, follow these commands in an appropriate development checkout, not the reporting environment:

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements-protocol2-lock.txt
.venv/bin/python -m src.experiments.workflow prepare-data
.venv/bin/python -m src.experiments.workflow preflight
.venv/bin/python -m src.experiments.workflow smoke
```

Preparation refuses overwrites and publishes CRLF TSVs only after verifying the frozen dataset hash. Preparation/preflight do not change split assignments; run/resume do not prepare data. Official execution requires a reviewed, committed, clean training checkout. Do not transfer a macOS virtual environment to Windows.

For reporting, use the separate environment and exact commands in the [dashboard guide](docs/protocol2_dashboard.md). Training-workflow tests use `.venv/bin/python -m unittest discover -s tests -v`; reporting-only tests should use the dedicated reporting environment and official-ZIP variable documented there. The EDA notebook has separate optional notebook dependencies.

PCA-order is a distinct experiment round, not an input to Protocol 2.0 or Protocol 3.0 validation. Keep its CSV results and historical submissions separately identified.

Read [data provenance](DATA_SOURCES.md) and the [supplied data notice](DATA_LICENSE.txt). Clinical columns and identifiers are excluded from predictors; repeated gene records remain separate features. Training locks pin versions rather than platform-specific wheel hashes; each batch records its environment and code provenance. Keep patient-level data and private run evidence out of externally shared reporting artifacts.

New to the biology, data, or statistics terms? The [glossary](docs/glossary.md) explains every term used in this repository in plain language.

[Data sources](DATA_SOURCES.md) and [the supplied dataset notice](DATA_LICENSE.txt) document the inputs. Repeated gene records remain separate features; clinical columns are not model inputs. `configs/data.yaml` uses JSON syntax, which is valid YAML. The requirements files pin direct dependencies, not a complete environment lock.
# cos40005
Run `.venv/bin/python -m unittest discover -s tests -v` for automated checks. Tests use artificial datasets and temporary folders; they do not launch the complete TCGA batch. [The EDA notebook](notebooks/01_data_exploration.ipynb) requires optional notebook dependencies.
