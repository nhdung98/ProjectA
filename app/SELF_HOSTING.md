# Self-hosting the demo website

Run the Sarcoma Subtype Atlas on your own machine. Takes about 15 minutes.

**What you need first:** Python 3.12, Node.js 18 or newer, Git, and about 1 GB of free disk space.

## 1. Clone the repository and switch to the app branch

```sh
git clone https://github.com/nhdung98/ProjectA.git
cd ProjectA
git switch giang/app-demo
```

## 2. Get the model bundle

The trained model is deliberately not on GitHub (private model backend). The website cannot answer predictions without it. Get these three files from Giang or Dung (about 1.7 MB in total, any private channel is fine — Drive, Discord, email):

```
model.joblib        (1.1 MB, the trained P03 / SVM-BAL pipeline)
model_card.json     (which package versions it was built with)
input_features.txt  (the gene rows it reads)
```

Place them exactly here, creating the folders:

```
ProjectA/experiments/p3.0/final/P03/model.joblib
ProjectA/experiments/p3.0/final/P03/model_card.json
ProjectA/experiments/p3.0/final/P03/input_features.txt
```

Do not rename or edit them: the server checks every file against the SHA-256 hashes in `app/assets/app_manifest.json` and refuses to start if anything differs.

## 3. Set up Python

From the repository root:

**Windows (PowerShell):**

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-app.txt
```

**macOS / Linux:**

```sh
python3.12 -m venv .venv
.venv/bin/pip install -r requirements-app.txt
```

The pinned versions must stay exact: the server compares the installed `numpy`, `pandas`, `scikit-learn`, `scipy`, `joblib`, `threadpoolctl` and `imbalanced-learn` versions against the model card and stops with a clear error if one differs. If your machine cannot install a pinned version, tell Giang — do not work around it by editing the card.

## 4. Build the website's map data

From the repository root:

```sh
# Windows: python instead of .venv/bin/python
.venv/bin/python app/build_assets.py
```

This reads the raw data and frozen folds (both are in the repository) and writes the 3D cohort map files into `app/web/public/data/`.

## 5. Build the website

```sh
cd app/web
npm install
npm run build
cd ../..
```

## 6. Run it

From the repository root:

```sh
# Windows: python -m uvicorn ...
.venv/bin/python -m uvicorn app.api:app --port 8000
```

Open <http://127.0.0.1:8000>. You should see the home page; `/tour` is the animated presentation and `/predict` is the upload page. Try **Load example** on the Predict page — if a subtype label comes back, everything is working.

Optional check:

```sh
.venv/bin/python -m unittest tests.test_app_service
```

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `model.joblib is missing` / `does not match the SHA-256` | Step 2: file absent, renamed or corrupted in transit. Copy it again, byte for byte. |
| `scikit-learn X is installed, but the model was built with Y` | You installed different package versions. Recreate the venv and install `requirements-app.txt` again, exactly. |
| Port 8000 already in use | Stop the other program, or use `--port 8001` and open that address instead. |
| Website loads but the 3D map is empty | Step 4 was skipped or failed; run `build_assets.py` again and read its error. |
| Page is the old version after rebuilding | Hard reload the browser (Ctrl/Cmd+Shift+R). |
| `python3.12` not found | Install Python 3.12 from python.org; on Windows use `py -3.12`. |

## Notes

- **No password, no accounts.** Whoever can reach your machine on port 8000 can use the demo. On a laptop this means only you, unless you put it on a server.
- **Uploaded files are never stored or logged**; predictions happen in memory.
- The reliability figures, pipeline scores and patient predictions are already built into the branch (`app/assets/`), so you do **not** need to re-run the team analysis. If you ever need the full rebuild path (recomputing everything from the Round B submissions), follow `app/README.md` instead — it is much heavier and mainly for the leader.
- The banner is part of the deal: this is a research demonstration, not validated for clinical use. Keep it visible wherever you host it.

Questions: ask Giang (the app's author) or Dung (the repository owner).
