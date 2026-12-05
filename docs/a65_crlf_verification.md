# COS40005A-65: CRLF archive compatibility verification

Date: 5 December 2026 (Asia/Bangkok). PR: https://github.com/nhdung98/ProjectA/pull/11

## Change and conflict resolution

The three historical hash inputs `configs/data.yaml`, `requirements.txt`, and
`src/experiments/README.md` use `text eol=crlf`. Other source rules remain LF.
The `.gitignore` conflict with main was resolved by accepting both additions:
`.DS_Store` and `*app/web/node_modules`, preserving the existing submission rules.
No frozen archives or frozen tag were modified. No experiment was retrained.

## Exact tested revision and checkout

Tested commit: `6dff849277c26c90e7673ef40b35540f6626b133` (PR branch after resolving the main conflict).
Frozen commit: `02f49276987a63d9f26df0f83f41375d961861c8`.
The subsequent verification-record commit changes documentation only.

Checkout commands, from the PR worktree:

```powershell
git clone --no-hardlinks --no-checkout C:\PROJECTA\tcga-sarc-ml C:\PROJECTA\a65-fresh-checkout
git -C C:\PROJECTA\a65-fresh-checkout -c core.autocrlf=false checkout --detach 6dff849277c26c90e7673ef40b35540f6626b133
```

All following validation commands ran with working directory
`C:\PROJECTA\a65-fresh-checkout`. The existing Python virtual environment was reused;
the source checkout and prepared data were fresh. `verify_environment(load_config())`
confirmed all pinned packages. `git ls-files --eol` reported `i/lf w/crlf
attr/text eol=crlf` for each of the three files, without manual byte conversion.

```json
{
  "python": "3.12.12",
  "platform": "Windows-11-10.0.26200-SP0",
  "packages": {
    "numpy": "2.3.5",
    "pandas": "3.0.1",
    "scikit-learn": "1.7.2",
    "scipy": "1.16.2",
    "joblib": "1.5.2",
    "threadpoolctl": "3.6.0",
    "imbalanced-learn": "0.14.2"
  }
}
```

The six registered archives were recovered byte-for-byte with
`git show <source_commit>:<archive_path>` using binary subprocess output,
checked against the source register SHA-256 values below, and extracted into
`C:\PROJECTA\a65-validation-evidence\extracted`. They supplied exactly 14
nonduplicate pipeline folders.

## Commands and outcomes

```powershell
& 'C:\PROJECTA\tcga-sarc-ml\.venv\Scripts\python.exe' -m src.data.prepare
& 'C:\PROJECTA\tcga-sarc-ml\.venv\Scripts\python.exe' -m unittest discover -s tests -p test_protocol3_validation.py -v
& 'C:\PROJECTA\tcga-sarc-ml\.venv\Scripts\python.exe' '-m' 'src.p3' 'analyze' 'C:\PROJECTA\a65-validation-evidence\extracted\roundB-member1-20261106T052411Z-dd332f58\P01-MF' 'C:\PROJECTA\a65-validation-evidence\extracted\roundB-member1-20261106T052411Z-dd332f58\P01-ST' 'C:\PROJECTA\a65-validation-evidence\extracted\roundB-member1-20261106T052411Z-dd332f58\P02' 'C:\PROJECTA\a65-validation-evidence\extracted\roundB-member1-20261106T052411Z-dd332f58\P03' 'C:\PROJECTA\a65-validation-evidence\extracted\roundB-member1-20261106T052411Z-dd332f58\P04' 'C:\PROJECTA\a65-validation-evidence\extracted\roundB-member1-20261106T052411Z-dd332f58\P05' 'C:\PROJECTA\a65-validation-evidence\extracted\roundB-member2-20261106T030239Z-4b19e6a8\P06' 'C:\PROJECTA\a65-validation-evidence\extracted\roundB-member2-20261106T030239Z-4b19e6a8\P08' 'C:\PROJECTA\a65-validation-evidence\extracted\roundB-member2-20261106T165254Z-ffed3d09\P07' 'C:\PROJECTA\a65-validation-evidence\extracted\roundB-member3-20261106T165247Z-5aef9498\P09' 'C:\PROJECTA\a65-validation-evidence\extracted\roundB-member3-20261106T165249Z-1829555e\P10' 'C:\PROJECTA\a65-validation-evidence\extracted\roundB-member4-20261106T171546Z-c86ce961\P11' 'C:\PROJECTA\a65-validation-evidence\extracted\roundB-member4-20261106T171546Z-c86ce961\P12' 'C:\PROJECTA\a65-validation-evidence\extracted\roundB-member4-20261106T171546Z-c86ce961\P13' '--out' 'C:\PROJECTA\a65-validation-evidence\analysis'
git diff --name-only p3.0-frozen HEAD -- src/p3 src/experiments configs requirements.txt requirements-experiments.txt requirements-protocol3.txt results/splits
```

- Data preparation: exit 0.
- Validation unit test: 1 test passed, exit 0.
- `python -m src.p3 analyze`: exit 0; all six archives / 14 variants accepted,
  covering 210 outer-fold evaluations.
- Pipeline-selection mean macro-F1: `0.7510785002539103`;
  sample SD: `0.0071334987610709`; rounds to 0.751.
- Selected pipeline: `P03`.
- P02 reference prediction differences: 0 of 762; maximum inner-score
  difference: `2.220446049250313e-16`.
- Frozen experiment code/configuration/splits diff: empty.
- Local logs and structured records: `C:\PROJECTA\a65-validation-evidence`
  (`analyze.log`, `prepare.log`, `unit-test.log`, `command.json`,
  `verification.json`, `environment.json`, `archives.json`).

## Registered archives (all SHA-256 checks passed)

```json
[
  {
    "source_commit": "ddea98ee6c915fe072ebe9f6827748852a409e80",
    "archive": "results/p3/submissions/member1/roundB-member1-20261106T052411Z-dd332f58.zip",
    "sha256": "2805e3ef2304795b564951ed46b3b768adff58f54cfd4f24218fce895a01e89c",
    "pipelines": [
      "P01-MF",
      "P01-ST",
      "P02",
      "P03",
      "P04",
      "P05"
    ]
  },
  {
    "source_commit": "97043b4e79a0ad9bfe635519b92c64b3216e9821",
    "archive": "results/p3/submissions/member2/roundB-member2-20261106T030239Z-4b19e6a8.zip",
    "sha256": "948ee8dd35dd5f60b56ed801fb9f339ed9ee7260fd143df7a652c90293254d25",
    "pipelines": [
      "P06",
      "P08"
    ]
  },
  {
    "source_commit": "97043b4e79a0ad9bfe635519b92c64b3216e9821",
    "archive": "results/p3/submissions/member2/roundB-member2-20261106T165254Z-ffed3d09.zip",
    "sha256": "e63f73e097f5eee855f06258a5b5b37ce079b840bbba92160071722f9d8195fc",
    "pipelines": [
      "P07"
    ]
  },
  {
    "source_commit": "4ab6e1319618be1eeb35bf7eb95b874fc6e1de75",
    "archive": "results/p3/submissions/member3/roundB-member3-20261106T165247Z-5aef9498.zip",
    "sha256": "2f360e6068fc479de5ece3360987bd89d222422ca90b92fcf8fb188cbd038794",
    "pipelines": [
      "P09"
    ]
  },
  {
    "source_commit": "4ab6e1319618be1eeb35bf7eb95b874fc6e1de75",
    "archive": "results/p3/submissions/member3/roundB-member3-20261106T165249Z-1829555e.zip",
    "sha256": "90153fb0d20fd311a1e0a08859b5dd69d79dab99d71b64100a2aa491d36bdbdf",
    "pipelines": [
      "P10"
    ]
  },
  {
    "source_commit": "631e3118d54fe3f1a22a2a15a24d020af07977a4",
    "archive": "results/p3/submissions/member4/roundB-member4-20261106T171546Z-c86ce961.zip",
    "sha256": "8688f690bd817e1e36dbd7a5c57678795b5a4006a46c6d01b3c5fbbe229462e4",
    "pipelines": [
      "P11",
      "P12",
      "P13"
    ]
  }
]
```

## Verification limits

macOS was not tested here; Giang is assigned that verification. No independent
human peer review or GitHub CI result is claimed. App and data-ethics checks
were outside A-65 scope and were not run. The final merge is authorized by the
project leader's later instruction to merge PR #11, superseding the earlier
request to leave the PR unmerged.

## Publication identity correction

GitHub rejected the first push because the local author email was private.
Only the two unpublished commits were recreated using the authenticated
account's GitHub no-reply address. The equivalent published merge commit is
`99c52b40cb4ed39274b66c8ed956d474101d5414`; its Git tree is exactly the tested tree `9cc5282d8ce454dcb6b434d6177819c3827f6cde`.
The tested local commit above identifies the actual validation invocation;
the publication change affects commit identity and this record only.
