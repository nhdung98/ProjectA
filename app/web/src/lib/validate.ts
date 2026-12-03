/**
 * Input validation for the Predict page: the FR-10 and FR-11 rules of the Sprint 2 spec, run in the
 * browser for quick feedback. app/service/validate.py repeats them on the server and is authoritative.
 */

export const MAX_SAMPLES = 50;
export const MAX_BYTES = 50 * 1024 * 1024;
export const EXPECTED_GENES = 20531;
const LIMIT = 20;

export interface GeneRef {
  symbol: string;
  entrez: string;
}

export interface Validation {
  /** Problems with the file layout: type, size, header, sample count. */
  layout: string[];
  /** The gene rows do not match the model's gene list. */
  genes: string[];
  /** A value is not a finite, non-negative number. */
  values: string[];
  warnings: string[];
  samples: string[];
  geneRows: number;
  ok: boolean;
}

export async function loadGeneReference(): Promise<GeneRef[]> {
  const text = await fetch(`${import.meta.env.BASE_URL}data/genes.tsv`).then((r) => {
    if (!r.ok) throw new Error("genes.tsv not found");
    return r.text();
  });
  return text
    .split("\n")
    .slice(1)
    .filter((l) => l.length > 0)
    .map((l) => {
      const [symbol, entrez] = l.split("\t");
      return { symbol, entrez };
    });
}

const label = (g: GeneRef) => `${g.symbol || "(no symbol)"} (Entrez ${g.entrez || "none"})`;
const plural = (n: number, word: string) => `${n.toLocaleString("en")} ${word}${n === 1 ? "" : "s"}`;

export function checkFileMeta(name: string, size: number): string[] {
  const problems: string[] = [];
  if (!/\.(txt|tsv|csv)$/i.test(name)) problems.push("Use a .txt, .tsv or .csv file.");
  if (size > MAX_BYTES) problems.push(`The file is ${(size / 1048576).toFixed(1)} MB. The limit is 50 MB.`);
  return problems;
}

export function validateRsem(text: string, reference: GeneRef[]): Validation {
  const result: Validation = { layout: [], genes: [], values: [], warnings: [], samples: [], geneRows: 0, ok: false };
  const lines = text.split(/\r?\n/);
  while (lines.length && lines[lines.length - 1] === "") lines.pop();
  if (lines.length === 0) {
    result.layout.push("The file is empty.");
    return result;
  }

  const delimiter = lines[0].includes("\t") ? "\t" : ",";
  const header = lines[0].split(delimiter);
  if (header[0] !== "Hugo_Symbol" || header[1] !== "Entrez_Gene_Id") {
    result.layout.push("The first two columns must be Hugo_Symbol and Entrez_Gene_Id, with one gene per row and one sample per later column.");
    return result;
  }
  result.samples = header.slice(2);
  if (result.samples.length === 0) result.layout.push("No sample columns found after Entrez_Gene_Id.");
  if (result.samples.length > MAX_SAMPLES) result.layout.push(`The file has ${result.samples.length} samples. At most ${MAX_SAMPLES} are allowed per upload.`);
  const seen = new Set<string>();
  for (const s of result.samples) {
    if (s === "") result.layout.push("A sample column has no name.");
    else if (seen.has(s)) result.layout.push(`Sample name "${s}" appears more than once.`);
    seen.add(s);
  }
  if (result.layout.length) return result;

  const rows = lines.slice(1);
  result.geneRows = rows.length;
  const found: GeneRef[] = rows.map((line) => {
    const cells = line.split(delimiter, 2);
    return { symbol: cells[0] ?? "", entrez: cells[1] ?? "" };
  });

  // Gene check: identical (Symbol, Entrez) pairs in identical order.
  let identical = found.length === reference.length;
  for (let i = 0; identical && i < reference.length; i++) {
    if (found[i].symbol !== reference[i].symbol || found[i].entrez !== reference[i].entrez) identical = false;
  }
  if (!identical) {
    const key = (g: GeneRef) => `${g.symbol}\t${g.entrez}`;
    const counts = new Map<string, number>();
    for (const g of reference) counts.set(key(g), (counts.get(key(g)) ?? 0) + 1);
    const extra: GeneRef[] = [];
    for (const g of found) {
      const n = counts.get(key(g)) ?? 0;
      if (n > 0) counts.set(key(g), n - 1);
      else extra.push(g);
    }
    const missing: GeneRef[] = [];
    const byKey = new Map(reference.map((g) => [key(g), g]));
    for (const [k, n] of counts) for (let i = 0; i < n; i++) missing.push(byKey.get(k)!);

    if (found.length !== reference.length) result.genes.push(`Expected ${EXPECTED_GENES.toLocaleString("en")} gene rows, found ${found.length.toLocaleString("en")}.`);
    if (missing.length) {
      result.genes.push(`${plural(missing.length, "gene")} missing: ${missing.slice(0, LIMIT).map(label).join(", ")}${missing.length > LIMIT ? `, and ${missing.length - LIMIT} more` : ""}.`);
    }
    if (extra.length) {
      result.genes.push(`${plural(extra.length, "unexpected gene")}: ${extra.slice(0, LIMIT).map(label).join(", ")}${extra.length > LIMIT ? `, and ${extra.length - LIMIT} more` : ""}.`);
    }
    if (!missing.length && !extra.length) {
      let at = 0;
      while (at < found.length && key(found[at]) === key(reference[at])) at++;
      result.genes.push(`The genes are the right ones but in a different order. The first difference is at row ${at + 1}: expected ${label(reference[at])}, found ${label(found[at])}.`);
    }
    result.genes.push("The model needs this exact gene list and order. Missing genes are not filled in.");
  }

  // Value check: finite, not negative. Reports sample and gene, as the spec asks.
  const max = result.samples.map(() => -Infinity);
  let bad = 0;
  for (let r = 0; r < rows.length; r++) {
    const cells = rows[r].split(delimiter);
    for (let c = 0; c < result.samples.length; c++) {
      const raw = cells[c + 2];
      const v = raw === undefined || raw.trim() === "" ? NaN : Number(raw);
      if (!Number.isFinite(v) || v < 0) {
        bad++;
        if (bad <= LIMIT) {
          const what = raw === undefined || raw.trim() === "" ? "is empty" : !Number.isFinite(v) ? `is not a number (${raw.slice(0, 12)})` : `is negative (${raw})`;
          result.values.push(`Sample ${result.samples[c]}, gene ${label(found[r])}: value ${what}.`);
        }
      } else if (v > max[c]) max[c] = v;
    }
  }
  if (bad > LIMIT) result.values.push(`${(bad - LIMIT).toLocaleString("en")} more invalid values not shown.`);
  if (bad) result.values.push("RSEM values must be finite and not negative.");
  if (result.genes.length || result.values.length) return result;

  max.forEach((m, c) => {
    if (m < 30) result.warnings.push(`Sample ${result.samples[c]} has a largest value of ${m.toFixed(2)}. It may already be log-transformed. The model applies log2(x + 1) itself and expects raw RSEM.`);
  });
  result.ok = true;
  return result;
}

/** A small invalid file built from the real gene list, so "Try a file with errors" runs the real checks. */
export function brokenExample(reference: GeneRef[]): string {
  const rows = reference.filter((_, i) => i !== 4410 && i !== 12000);
  const lines = ["Hugo_Symbol\tEntrez_Gene_Id\tdemo-sample-01\tdemo-sample-02"];
  rows.forEach((g, i) => {
    const a = (i % 997) + 1;
    const b = i === 7000 ? "-3.2" : String((i % 811) + 2);
    lines.push(`${g.symbol}\t${g.entrez}\t${a}\t${b}`);
  });
  return lines.join("\n");
}
