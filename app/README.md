# Sarcoma Subtype Atlas (demo app)

Research demonstration only. Not validated for clinical use.

A Vite + React + Three.js website and a small FastAPI service for the Project A demo (PB-12, PB-18). The app only reads artifacts produced beforehand. It never trains a model or reruns an experiment.

## Set up (once, from the repository root)

Needs Python 3.12 and Node.

```sh
python3.12 -m venv .venv
.venv/bin/pip install -r requirements-app.txt
git fetch origin --tags                                 # the Round B results live on results/member*-roundB

.venv/bin/python -m src.data.prepare                    # builds data/processed
.venv/bin/python -m app.run_analysis                    # the team's analysis on the submitted Round B results
.venv/bin/python -m src.p3 final --pipeline P03         # exports the model to experiments/p3.0/final/P03
.venv/bin/python -m app.export_assets --pipeline P03    # writes app/assets/ and its SHA-256 manifest
.venv/bin/python app/build_assets.py                    # writes the website's map data

cd app/web && npm install && npm run build
```

`final` stops if the model folder already exists; add `--replace` to export it again. It also writes a log under `results/p3/logs/`.

## Run

From the repository root:

```sh
.venv/bin/python -m uvicorn app.api:app --port 8000     # API and built website: http://127.0.0.1:8000
.venv/bin/python -m unittest tests.test_app_service     # service tests
```

Restart the server after exporting again. While changing the website, also run `npm run dev` in `app/web` (http://127.0.0.1:5173). It forwards `/api` to port 8000.

To switch pipeline, repeat the `final` and `export_assets` steps with another ID. No code depends on the ID.

## Layout

- `service/`: plain Python. `loader.py` checks hashes and package versions, `validate.py` checks uploads, `predict.py` returns labels, reliability and the training-cohort match.
- `api.py`: `GET /api/model`, `/api/results`, `/api/predictions`, `/api/example`, `POST /api/predict`, and the built website.
- `run_analysis.py`, `export_assets.py`: produce what the service reads.
- `web/`: the website. `/tour` is the animated presentation; see `DEMO.md` for the talking script.

`app/assets/`, `app/web/public/data/`, `experiments/p3.0/final/` and `experiments/p3.0/roundB/{submitted,analysis}/` are ignored by Git. They hold the model, patient-level data or an unreviewed local run (NFR-06).

## Where the numbers come from

| Shown | Source |
| --- | --- |
| Predictions on new files | The exported model |
| Reliability of a label, held-out patient predictions | The team's Round B predictions |
| Macro-F1, comparisons, META-SELECT, selection rule | `python -m src.p3 analyze` (the team's code) |
| Confusion matrices and recall intervals | The Round B predictions, tabulated with the team's metric functions |
| 3D cohort map | `data/raw/`, for visualisation only |

### The analysis is not reviewed

`app/run_analysis.py` runs the unchanged analysis locally. Its 14 macro-F1 scores and META-SELECT match the Sprint 1 Report (a test checks this). The team has not signed it off (A-36), and the Results page says so.

On macOS or Linux the analysis refuses the submitted results, because three files (`configs/data.yaml`, `requirements.txt`, `src/experiments/README.md`) had Windows line endings on the members' machines. The script runs it in a temporary clone with matching line endings. The lasting fix is to cover those files in `.gitattributes`, which is for the owner of the frozen protocol to decide.

## Not done yet

- Deployment: password or private access, a Dockerfile, and fetching the model and data from private storage. `/api/predictions` returns patient-level results, so the deployment must not be public (D12).
- AC-05 (reliability against the report's Table 4.3 for P02 and P09), AC-08 and AC-10.
- The relative score from FR-22 (waiting on D11).
