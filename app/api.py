"""HTTP layer over app/service. Serves the API and, once built, the website.

Run from the repository root:

    python -m uvicorn app.api:app --port 8000

It loads the exported bundle at start-up and stops if anything does not match. It never fits a model,
and it does not log or keep uploaded data.
"""
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse, Response

from .service.loader import ROOT, load_bundle
from .service.predict import predict
from .service.validate import MAX_BYTES, validate_rsem

BANNER = "Research demonstration only. Not validated for clinical use. Trained on 254 TCGA-SARC patients."
DIST = (ROOT / "app/web/dist").resolve()


@asynccontextmanager
async def lifespan(app):
    app.state.bundle = load_bundle()
    yield


app = FastAPI(title="Sarcoma subtype demo", lifespan=lifespan, docs_url="/api/docs", redoc_url=None,
              openapi_url="/api/openapi.json")


@app.get("/api/model")
def model(request: Request):
    bundle = request.app.state.bundle
    return dict(banner=BANNER, card=bundle.card, reliability=bundle.reliability,
                predictionsSource=bundle.manifest["predictions_source"])


@app.get("/api/results")
def results(request: Request):
    """Round B scores, comparisons and confusion matrices for all pipelines."""
    return request.app.state.bundle.results


@app.get("/api/predictions")
def predictions(request: Request):
    """Each pipeline's held-out predictions per patient, one per repeat."""
    return request.app.state.bundle.patients


@app.get("/api/example")
def example(request: Request):
    return Response(request.app.state.bundle.example, media_type="text/tab-separated-values",
                    headers={"Content-Disposition": 'attachment; filename="example_rsem.tsv"'})


@app.post("/api/predict")
def predict_upload(file: UploadFile, request: Request):
    bundle = request.app.state.bundle
    data = file.file.read(MAX_BYTES + 1)
    validation = validate_rsem(data, file.filename or "", bundle.genes)
    if not validation.ok:
        return JSONResponse(status_code=422, content=dict(banner=BANNER, validation=validation.report(), samples=[]))
    return dict(banner=BANNER, pipeline=bundle.card["pipeline"], commit=bundle.card["git_commit"],
                validation=validation.report(), samples=predict(bundle, validation))


@app.get("/{path:path}", include_in_schema=False)
def website(path: str):
    """The built website. Unknown paths get index.html so that page links work after a reload."""
    if path.startswith("api/") or not (DIST / "index.html").is_file():
        raise HTTPException(404)
    wanted = (DIST / path).resolve()
    page = wanted if wanted.is_file() and wanted.is_relative_to(DIST) else DIST / "index.html"
    # Without this a browser may reuse a stored page, and so show an old build after a rebuild.
    headers = {"Cache-Control": "no-cache"} if page.suffix == ".html" else None
    return FileResponse(page, headers=headers)
