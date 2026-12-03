"""Load the exported model and its supporting files, refusing anything that does not match (AC-01, AC-02)."""
import hashlib
import json
from dataclasses import dataclass
from importlib.metadata import version
from pathlib import Path

import joblib
import pandas as pd

from .predict import reliability

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = "app/assets/app_manifest.json"


class BundleError(RuntimeError):
    pass


@dataclass
class Bundle:
    model: object
    card: dict
    manifest: dict
    genes: list
    fingerprints: dict
    reliability: dict
    results: dict
    patients: dict
    example: bytes


def sha256_file(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def load_bundle(root=ROOT):
    """Check every hash before reading anything, then the package versions, then unpickle the model."""
    manifest_path = root / MANIFEST
    if not manifest_path.is_file():
        raise BundleError(f"{MANIFEST} is missing. Run: python -m app.export_assets --pipeline PXX")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    for relative, expected in manifest["files"].items():
        path = root / relative
        if not path.is_file():
            raise BundleError(f"{relative} is missing")
        if sha256_file(path) != expected:
            raise BundleError(f"{relative} does not match the SHA-256 in {MANIFEST}")

    def file(role):
        relative = manifest["roles"][role]
        if relative not in manifest["files"]:
            raise BundleError(f"{relative} has no SHA-256 in {MANIFEST}")
        return root / relative

    card = json.loads(file("card").read_text(encoding="utf-8"))
    for name, expected in card["packages"].items():
        if version(name) != expected:
            raise BundleError(f"{name} {version(name)} is installed, but the model was built with {expected}")

    # joblib files can run code when loaded, so this stays after the hash check. src.p3 must be importable.
    model = joblib.load(file("model"))
    features = file("features").read_text(encoding="utf-8").splitlines()
    genes = [tuple(line.split("\t")) for line in file("genes").read_text(encoding="utf-8").split("\n")[1:] if line]
    if not (model.n_features_in_ == len(features) == len(genes)):
        raise BundleError("The model, input_features.txt and genes.tsv disagree about the number of genes")
    predictions = pd.read_csv(file("predictions"))

    def read_json(role):
        return json.loads(file(role).read_text(encoding="utf-8"))

    return Bundle(model=model, card=card, manifest=manifest, genes=genes, fingerprints=read_json("fingerprints"),
                  reliability=reliability(predictions, card["labels"]), results=read_json("results"),
                  patients=read_json("patients"), example=file("example").read_bytes())
