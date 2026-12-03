"""Decide whether an uploaded RSEM file can be predicted (spec FR-10 and FR-11).

The browser runs the same rules for quick feedback. This copy is the authoritative one.
"""
import csv
import io
from collections import Counter
from dataclasses import dataclass, field

import numpy as np

MAX_SAMPLES = 50
MAX_BYTES = 50 * 1024 * 1024
LIMIT = 20  # problems listed before the rest are only counted
EXTENSIONS = (".txt", ".tsv", ".csv")
HEADER = ["Hugo_Symbol", "Entrez_Gene_Id"]


@dataclass
class Validation:
    layout: list = field(default_factory=list)
    genes: list = field(default_factory=list)
    values: list = field(default_factory=list)
    warnings: list = field(default_factory=list)
    samples: list = field(default_factory=list)
    gene_rows: int = 0
    matrix: np.ndarray | None = None  # samples x genes; set only when the file passes

    @property
    def ok(self):
        return self.matrix is not None

    def report(self):
        return dict(ok=self.ok, layout=self.layout, genes=self.genes, values=self.values, warnings=self.warnings,
                    samples=self.samples, geneRows=self.gene_rows)


def label(gene):
    return f"{gene[0] or '(no symbol)'} (Entrez {gene[1] or 'none'})"


def listed(genes):
    more = f", and {len(genes) - LIMIT:,} more" if len(genes) > LIMIT else ""
    return ", ".join(label(g) for g in genes[:LIMIT]) + more


def gene_problems(found, reference):
    """The model needs the same (symbol, Entrez) pairs in the same order. Nothing is filled in."""
    if found == reference:
        return []
    problems = []
    missing = list((Counter(reference) - Counter(found)).elements())
    extra = list((Counter(found) - Counter(reference)).elements())
    if len(found) != len(reference):
        problems.append(f"Expected {len(reference):,} gene rows, found {len(found):,}.")
    if missing:
        problems.append(f"{len(missing):,} gene{'' if len(missing) == 1 else 's'} missing: {listed(missing)}.")
    if extra:
        problems.append(f"{len(extra):,} unexpected gene{'' if len(extra) == 1 else 's'}: {listed(extra)}.")
    if not missing and not extra:
        at = next(i for i, (a, b) in enumerate(zip(found, reference)) if a != b)
        problems.append(f"The genes are the right ones but in a different order. The first difference is at row {at + 1}: "
                        f"expected {label(reference[at])}, found {label(found[at])}.")
    problems.append("The model needs this exact gene list and order. Missing genes are not filled in.")
    return problems


def parse_value(raw):
    """Return (value, None) or (None, why it is not acceptable)."""
    if not raw.strip():
        return None, "is empty"
    try:
        value = float(raw)
    except ValueError:
        return None, f"is not a number ({raw[:12]})"
    if not np.isfinite(value):
        return None, f"is not a finite number ({raw[:12]})"
    if value < 0:
        return None, f"is negative ({raw[:12]})"
    return value, None


def validate_rsem(data, filename, reference):
    """data: the uploaded bytes. reference: [(symbol, entrez), ...] in the model's order."""
    result = Validation()
    if not filename.lower().endswith(EXTENSIONS):
        result.layout.append("Use a .txt, .tsv or .csv file.")
    if len(data) > MAX_BYTES:
        result.layout.append("The file is larger than the 50 MB limit.")
    if result.layout:
        return result
    try:
        text = data.decode("utf-8-sig")
        delimiter = "\t" if "\t" in text.split("\n", 1)[0] else ","
        rows = list(csv.reader(io.StringIO(text, newline=""), delimiter=delimiter))
    except (UnicodeDecodeError, csv.Error):
        result.layout.append("The file could not be read as UTF-8 text with tab or comma separated columns.")
        return result
    while rows and not any(rows[-1]):
        rows.pop()
    if not rows:
        result.layout.append("The file is empty.")
        return result

    header, body = rows[0], rows[1:]
    if header[:2] != HEADER:
        result.layout.append("The first two columns must be Hugo_Symbol and Entrez_Gene_Id, with one gene per row and one "
                             "sample per later column.")
        return result
    samples = result.samples = header[2:]
    if not samples:
        result.layout.append("No sample columns found after Entrez_Gene_Id.")
    if len(samples) > MAX_SAMPLES:
        result.layout.append(f"The file has {len(samples)} samples. At most {MAX_SAMPLES} are allowed per upload.")
        return result
    for name, count in Counter(samples).items():
        if not name:
            result.layout.append("A sample column has no name.")
        elif count > 1:
            result.layout.append(f'Sample name "{name}" appears more than once.')
    long_rows = [i for i, row in enumerate(body) if len(row) > len(header)]
    if long_rows:
        result.layout.append(f"Gene row {long_rows[0] + 1} has more cells than the header has columns.")
    if result.layout:
        return result

    result.gene_rows = len(body)
    found = [(row[0] if row else "", row[1] if len(row) > 1 else "") for row in body]
    result.genes = gene_problems(found, reference)

    matrix = np.zeros((len(samples), len(body)), dtype=np.float64)
    bad = 0
    for r, row in enumerate(body):
        for c, sample in enumerate(samples):
            value, why = parse_value(row[c + 2] if c + 2 < len(row) else "")
            if why is None:
                matrix[c, r] = value
                continue
            bad += 1
            if bad <= LIMIT:
                result.values.append(f"Sample {sample}, gene {label(found[r])}: value {why}.")
    if bad > LIMIT:
        result.values.append(f"{bad - LIMIT:,} more invalid values not shown.")
    if bad:
        result.values.append("RSEM values must be finite and not negative.")
    if result.genes or result.values:
        return result

    for c, sample in enumerate(samples):
        largest = matrix[c].max()
        if largest < 30:
            result.warnings.append(f"Sample {sample} has a largest value of {largest:.2f}. It may already be log-transformed. "
                                   "The model applies log2(x + 1) itself and expects raw RSEM.")
    result.matrix = matrix
    return result
