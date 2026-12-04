"""A-36: run the team's unchanged Round B analysis on the canonical submissions and record the sources.

    python -m scripts.run_roundB_analysis

Steps, none of which modify the analysis code or its checks:

1. Export the frozen release (`git archive p3.0-frozen`) into a work folder, so `src.p3 analyze` runs
   against exactly the code, config and splits whose hashes the submissions recorded.
2. Unpack every Round B submission ZIP under results/p3/submissions/member*/ into its own folder.
3. Run `python -m src.p3 analyze` from the exported release over those folders.
4. Copy the outputs to reports/protocol3/roundB/ and write sources.csv: one row per pipeline with the
   submission ZIP, its SHA-256, member and recorded training commit (the canonical source register).

The work folder is temporary unless --workdir is given. Requires the prepared dataset in
data/processed/ (`python -m src.data.prepare`).
"""
import argparse
import hashlib
import io
import json
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "reports/protocol3/roundB"
OUTPUTS = ["report.md", "summary.json", "table_a.csv", "table_b.csv", "table_c.csv", "meta_select.csv", "ablations.csv"]


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--workdir", type=Path, help="keep the exported release and unpacked ZIPs here")
    parser.add_argument("--out", type=Path, default=OUT)
    args = parser.parse_args()

    config = json.loads((ROOT / "configs/protocol3.json").read_text(encoding="utf-8"))
    tag = config["frozen_tag"]
    commit = subprocess.run(["git", "rev-parse", f"{tag}^{{commit}}"], cwd=ROOT, capture_output=True, text=True,
                            check=True).stdout.strip()
    zips = sorted((ROOT / "results/p3/submissions").glob("member*/roundB-*.zip"))
    if not zips:
        raise SystemExit("No Round B submissions under results/p3/submissions/")

    with tempfile.TemporaryDirectory() as temporary:
        work = args.workdir or Path(temporary)
        release, submitted, analysis = work / "frozen", work / "submitted", work / "analysis"
        for folder in (release, submitted, analysis):
            if folder.exists():
                shutil.rmtree(folder)
        archive = subprocess.run(["git", "archive", "--format=zip", tag], cwd=ROOT, capture_output=True, check=True).stdout
        zipfile.ZipFile(io.BytesIO(archive)).extractall(release)
        shutil.copytree(ROOT / "data/processed", release / "data/processed", dirs_exist_ok=True)  # checksums verified by analyze

        rows = []
        for path in zips:
            blob = path.read_bytes()
            folder = submitted / path.stem
            with zipfile.ZipFile(io.BytesIO(blob)) as archive_zip:
                archive_zip.extractall(folder)
            for manifest_path in sorted(folder.glob("*/manifest.json")):
                manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
                rows.append(dict(pipeline=manifest["pipeline"], member=manifest["member"],
                                 zip=path.relative_to(ROOT).as_posix(), zip_sha256=hashlib.sha256(blob).hexdigest(),
                                 training_commit=manifest.get("git_commit"), config_sha256=manifest["config_sha256"],
                                 status=manifest["status"]))

        subprocess.run([sys.executable, "-m", "src.p3", "analyze", *map(str, sorted(submitted.iterdir())),
                        "--out", str(analysis)], cwd=release, check=True)

        args.out.mkdir(parents=True, exist_ok=True)
        for name in OUTPUTS:
            shutil.copy2(analysis / name, args.out / name)

    order = [spec["id"] for spec in config["pipelines"]]
    rows.sort(key=lambda row: order.index(row["pipeline"]))
    header = list(rows[0])
    lines = [",".join(header)] + [",".join(str(row[key]) for key in header) for row in rows]
    (args.out / "sources.csv").write_text("\n".join(lines) + "\n", encoding="utf-8")
    (args.out / "provenance.json").write_text(json.dumps(dict(
        command="python -m scripts.run_roundB_analysis", analysis="python -m src.p3 analyze (unchanged)",
        frozen_tag=tag, frozen_commit=commit, python=sys.version.split()[0], submissions=len(zips),
        pipelines=len(rows)), indent=2) + "\n", encoding="utf-8")
    print(f"Saved {args.out}; analysis code from {tag} ({commit[:7]}), {len(rows)} pipelines from {len(zips)} ZIPs")


if __name__ == "__main__":
    main()
