"""Run the team's Round B analysis (`python -m src.p3 analyze`) on the submitted results.

Run from the repository root, after `python -m src.data.prepare` and `git fetch origin`:

    python -m app.run_analysis

The members ran Round B on Windows. Three files that .gitattributes does not cover were checked out
there with CRLF line endings. The analysis compares file hashes, so on macOS or Linux it refuses the
results with "release/config/splits/packages mismatch". This script runs the unchanged analysis in a
temporary clone of the frozen tag in which those three files have CRLF endings. No check is edited or
skipped: any other difference in code, config or splits still fails.

The output is a local run for the demo. It is not the team's reviewed analysis (A-36).
"""
import io
import json
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

from .service.loader import ROOT

MEMBERS = (1, 2, 3, 4)
CRLF_FILES = ["configs/data.yaml", "requirements.txt", "src/experiments/README.md"]
SUBMITTED = ROOT / "experiments/p3.0/roundB/submitted"
ANALYSIS = ROOT / "experiments/p3.0/roundB/analysis"


def git(*args, cwd=ROOT):
    return subprocess.run(["git", *args], cwd=cwd, capture_output=True, check=True).stdout


def unpack():
    """Unpack every Round B submission zip from the four results branches, each into its own folder."""
    sources = []
    for member in MEMBERS:
        ref = f"origin/results/member{member}-roundB"
        commit = git("rev-parse", "--verify", f"{ref}^{{commit}}").decode().strip()
        listing = git("ls-tree", "-r", "--name-only", commit, f"results/p3/submissions/member{member}").decode()
        for path in listing.splitlines():
            if not (Path(path).name.startswith("roundB-") and path.endswith(".zip")):
                continue
            folder = SUBMITTED / Path(path).stem
            with zipfile.ZipFile(io.BytesIO(git("show", f"{commit}:{path}"))) as archive:
                archive.extractall(folder)  # extractall drops absolute paths and ".." parts
            sources.append(dict(ref=ref, commit=commit, zip=path, folder=folder.relative_to(ROOT).as_posix()))
    return sources


def main():
    config = json.loads((ROOT / "configs/protocol3.json").read_text(encoding="utf-8"))
    sources = unpack()
    with tempfile.TemporaryDirectory() as temporary:
        clone = Path(temporary) / "clone"
        git("clone", "--quiet", str(ROOT), str(clone))
        git("checkout", "--quiet", "--detach", config["frozen_tag"], cwd=clone)
        shutil.copytree(ROOT / "data/processed", clone / "data/processed", dirs_exist_ok=True)
        for relative in CRLF_FILES:
            path = clone / relative
            path.write_bytes(path.read_bytes().replace(b"\r\n", b"\n").replace(b"\n", b"\r\n"))
        folders = [str(ROOT / source["folder"]) for source in sources]
        subprocess.run([sys.executable, "-m", "src.p3", "analyze", *folders, "--out", str(ANALYSIS)], cwd=clone, check=True)
    (ANALYSIS / "sources.json").write_text(json.dumps(sources, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
