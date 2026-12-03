# Sarcoma Subtype Atlas — technical and product documentation

## 1. Tech stack

### 1.1 What each part is for, and why it was chosen

| Layer | Technology | Role | Why it was chosen | Trade-off accepted |
| --- | --- | --- | --- | --- |
| Model | **scikit-learn 1.7.2** (`imblearn.pipeline`: log2(x+1) → VarianceThreshold → StandardScaler → SelectKBest(150 genes) → linear **SVC**, `class_weight=balanced`, C=0.01) | Classifies one tumour's 20,531 gene-expression values into one of six sarcoma subtypes | Not chosen by preference but by the protocol: 14 pipelines were benchmarked under one nested cross-validation, and a **pre-registered selection rule** (ROPE ±0.01) picked P03 "SVM-BAL" as the simplest pipeline the data cannot show is worse than the best one. The decision came from the team's Round B evidence, not from the app developer | An SVM outputs **no calibrated probabilities** (`probability=False`). The product consequence is significant: the UI can never show a confidence score, so honesty is enforced by design — the app shows per-subtype reliability from held-out predictions instead |
| Backend | **FastAPI + Uvicorn** (Python 3.12) | HTTP API: validates uploaded RSEM files, runs `model.predict()` in memory, serves the model card, Round B results, predictions, and the built website | The model is scikit-learn, so inference must run in Python; FastAPI gives schema validation and automatic API docs with the least code. Decision driven by the team decision **"public research demo, private model backend"**: inference server-side means the model file never leaves the server | A Python backend cannot run on static hosting (Cloudflare Pages) or serverless JS platforms — real hosting requires a server or a tunnel, which is a genuine deployment cost |
| Inference integrity | **SHA-256 manifest + exact package version pinning** (`app/service/loader.py`, `app/assets/app_manifest.json`) | At startup, every asset and the model itself is hashed and compared to the manifest; installed numpy/pandas/scikit-learn versions must equal the ones the model was built with, or the server refuses to start | A research demo must not silently serve wrong answers because a file was corrupted, renamed or a library drifted. Failing loudly at startup is cheaper than wrong medical-adjacent output | Deployment is rigid: you cannot "just upgrade" a package. Updating anything means re-exporting the bundle — deliberate friction |
| Upload validation | `app/service/validate.py` (browser does a first pass with the same rules) | Rejects malformed files before inference: layout, gene rows, values, size cap | Real users upload broken files; validation errors must explain what is wrong, not crash | — |
| Frontend | **Vite + React 19 + TypeScript**, **Three.js** (`@react-three/fiber`, `drei`) for the 3D cohort map, **GSAP** for tour animation | The public face: Overview/tour, Predict, Results, Patient Explorer, Model Card | The product's core communication problem is making 20,531-dimensional data tangible to non-specialists; an interactive 3D map and a scripted animated tour do what static charts cannot. TypeScript because data shapes (predictions, reliability, comparisons) cross the API boundary and type errors are caught at build time | WebGL + animation is far heavier than plain charts — older laptops can stutter (documented in the demo script), and build complexity is higher. Accepted because the demo's purpose *is* the presentation |
| Data | **TCGA-SARC** via cBioPortal (254 patients, 20,531 RSEM genes), inputs hash-pinned in `DATA_SOURCES.md` | Training/evaluation data and the cohort shown in the map | Public, de-identified, citable — the only defensible choice for a public demo | Only 254 patients, very uneven subtypes (104 largest, 9 smallest) — a data limit no engineering can fix |
| Hosting (current) | **Cloudflare Tunnel** (cloudflared) → the author's Mac; moving to **Hetzner VM + Caddy** | Makes the demo publicly reachable at `cos40005.realestzan.com` with HTTPS | The tunnel was zero-cost and already existed for the sprint demo; Hetzner gives 24/7 uptime. Cloudflare keeps DNS and HTTPS at the edge either way | Tunnel dies when the laptop sleeps — acceptable for presentations, not for a permanent link; hence the move |

### 1.2 Architecture

```
                        ┌──────────────────────────────┐
  visitor's browser ──► │ Cloudflare edge              │
   (HTTPS, DNS)         │ cos40005.realestzan.com      │
                        └──────────────┬───────────────┘
                                       │
                        ┌──────────────▼───────────────┐
                        │ Uvicorn + FastAPI (port 8000)│
                        │  ┌─────────────────────────┐ │
        static site ──► │  │ serves built React app  │ │
        GET /api/model ─┼─►│ bundle: card + reliability         │ │
        GET /api/results┼─►│ Round B analysis output │ │
        POST /api/predict┼►│ validate → model.predict│ │
                        │  └──────────┬──────────────┘ │
                        └─────────────┼────────────────┘
                        ┌─────────────▼────────────────┐
                        │ Bundle (read-only, verified) │
                        │ experiments/p3.0/final/P03/  │
                        │  model.joblib (real sklearn  │
                        │  pipeline) + card + features │
                        │ app/assets/ results, Round B │
                        │  predictions, fingerprints   │
                        └──────────────────────────────┘
```

Key properties: the server **never trains or re-fits anything** — it only reads artifacts produced beforehand; uploaded files are processed in memory and never written to disk; the browser never receives the model, only labels.

### 1.3 Configuration

There is deliberately little runtime configuration — everything that matters is pinned and verified rather than configurable:

- `app/assets/app_manifest.json` — the single source of truth: which pipeline, which git commit of the code, which Round B submission zip (branch + commit) the reliability data comes from, and the SHA-256 of every file the server may read
- `requirements-app.txt` / `requirements-protocol3.txt` — exact pinned package versions; the model card pins them a second time and the loader enforces them at runtime
- Port `8000` is the only runtime setting; host binding is loopback behind the tunnel/reverse proxy
- No environment variables, no secrets in the repo or on the server beyond SSH keys

### 1.4 Logging

- **Runtime:** Uvicorn writes standard operational logs (startup, requests, errors) to stdout. The application **intentionally does not log uploads, filenames, sample contents or predictions** — a privacy decision, since gene expression data is health-adjacent. What is logged is enough to operate the service, nothing about who used it or what they uploaded
- **Training side:** every model-training run of the protocol automatically captures a full terminal log (`results/p3/logs/memberN/`), and every pipeline run records its warnings (`warnings.csv` next to the model) — reproducibility lives there, not in the demo server
- **Integrity failures** (hash mismatch, version mismatch, invalid upload) raise explicit errors — visible in the server log as startup refusal or in the API response as a validation explanation

## 2. Product

### 2.1 Who the demo user is

The demo is built for **non-specialist evaluators**: the course client (Dr. Nguyen Phong Son), lecturers, examiners, and teammates showing the project — technically literate people who are *not* bioinformaticians. It is explicitly **not** for clinicians or patients: every page carries the banner *"Research demonstration only. Not validated for clinical use. Trained on 254 TCGA-SARC patients."*

### 2.2 The problem the product helps them observe

The team's machine-learning results existed as numbers in a report — macro-F1 scores, nested CV tables — that mean little to someone who cannot see what the model actually does. The real questions a demo viewer brings are:

- What does it mean that gene activity separates six sarcoma types? *(they cannot imagine 20,531 numbers)*
- Does the thing actually work — can I try it? *(is it real or a mockup)*
- How much should I trust it — and where does it fail? *(is the team honest)*
- Was the evaluation fair? *(or did they overfit and cherry-pick)*

The product answers each of these observably, in a fixed narrative order.

### 2.3 What the team actually demonstrates — the demo flow

**Overview / Tour** (`/tour`, `/`) — *"what the question even is."*
A scripted 13-step animated story with a 3D map of all 254 real patients: one tumour is 20,531 numbers → most genes don't help, the model keeps 150 → five processing steps produce one label → the cohort is uneven (104 vs 9 patients per subtype) → MFS and UPS visibly overlap in the map, so errors there are expected → fair testing means every patient is predicted by a model that never saw them (nested cross-validation). The viewer now has the mental model needed to interpret everything after.

**Predict** (`/predict`) — *"it is real, try it."*
The viewer uploads an RSEM file (or loads the built-in example) and watches genuine inference: validation feedback first, then a subtype label — and crucially, what the product shows *around* the label: per-subtype reliability ("when the model says LMS it is right 92% of the time in held-out testing; when it says MFS, only 44%"), cautions for the known weak subtypes, and an automatic warning if the uploaded sample was in the training cohort — detected even by expression fingerprint if the file was renamed. Team decision: **labels only, no probabilities**, because the honest SVM has none; the product shows reliability instead of false precision.

**Results** (`/results`) — *"the evaluation was fair and pre-registered."*
All 14 pipelines under nested CV, dummy classifiers marking the floor, the Bayesian ROPE comparisons registered *before* Round B ran, and the selection rule that chose P03. The headline number is stated honestly: **0.75 macro-F1** — the tour explicitly says the higher 0.77 was picked after seeing results, "so we don't quote it." Confusion matrices per repeat show exactly where errors concentrate (the MFS↔UPS boundary, as the tour predicted).

**Limits** — *stated, not hidden:*
small cohort (254 patients, one subtype with only 9), no external validation on non-TCGA data, MFS recall is genuinely weak, the analysis run shown is real but not yet formally signed off by the team (the Results page says so), and the banner bars clinical use. The demo treats the limits as part of the product: a viewer who understands *where* the model fails has understood the project better than one who only hears the best number.

The flow in one line: **tour builds the mental model → Predict proves it is real → Results proves it was measured fairly → Limits prove the team is honest.**
