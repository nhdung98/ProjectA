import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { fetchExample, requestPrediction, SERVICE_DOWN, useModelInfo } from "../lib/api";
import type { PredictResponse, SampleResult } from "../lib/api";
import { useCohort } from "../lib/cohort";
import type { LayoutKey } from "../lib/cohort";
import { usePrefersReducedMotion } from "../lib/motion";
import { SUBTYPE_COLORS, SUBTYPE_NAMES } from "../lib/subtypes";
import { MAX_SAMPLES, brokenExample, checkFileMeta, loadGeneReference, validateRsem } from "../lib/validate";
import type { GeneRef, Validation } from "../lib/validate";

const CohortMap = lazy(() => import("../components/CohortMap").then((m) => ({ default: m.CohortMap })));

const STAGES = [
  { key: "read", label: "Read the file" },
  { key: "genes", label: "Match the 20,531 genes to the model's gene list" },
  { key: "values", label: "Check every value is finite and not negative" },
  { key: "cohort", label: "Compare IDs and values with the training cohort" },
  { key: "predict", label: "Predict a subtype for each sample" },
] as const;

type Status = "pending" | "running" | "ok" | "failed" | "skipped";

interface Run {
  id: number;
  source: string;
  validation: Validation;
  response: PredictResponse | null;
  error: string | null;
}

function stageOutcome(key: (typeof STAGES)[number]["key"], run: Run): { status: Status; lines: string[] } {
  const v = run.validation;
  const layoutFailed = v.layout.length > 0;
  switch (key) {
    case "read":
      return layoutFailed ? { status: "failed", lines: v.layout } : { status: "ok", lines: [`${run.source}: ${v.samples.length} sample${v.samples.length === 1 ? "" : "s"}, ${v.geneRows.toLocaleString("en")} gene rows`] };
    case "genes":
      if (layoutFailed) return { status: "skipped", lines: [] };
      return v.genes.length ? { status: "failed", lines: v.genes } : { status: "ok", lines: ["All 20,531 genes match, in the same order."] };
    case "values":
      if (layoutFailed) return { status: "skipped", lines: [] };
      return v.values.length ? { status: "failed", lines: v.values } : { status: "ok", lines: v.warnings };
    case "cohort": {
      if (!v.ok || !run.response) return { status: "skipped", lines: [] };
      const inside = run.response.samples.filter((s) => s.inTrainingCohort).length;
      return { status: "ok", lines: [`${inside} of ${run.response.samples.length} match training patients.`] };
    }
    case "predict":
      if (!v.ok) return { status: "skipped", lines: [] };
      return run.response ? { status: "ok", lines: [`Predicted by pipeline ${run.response.pipeline}.`] } : { status: "failed", lines: [run.error ?? SERVICE_DOWN] };
  }
}

function Meter({ label, value, caption }: { label: string; value: number | null; caption: string }) {
  const percent = value === null ? null : Math.round(value * 100);
  return (
    <div className="meter">
      <div className="meter-head">
        <span>{label}</span>
        <strong>{percent === null ? "none" : `${percent}%`}</strong>
      </div>
      <div className="meter-track" role="img" aria-label={`${label} ${percent === null ? "not available" : `${percent} percent`}`}>
        <div className="meter-fill" style={{ width: `${(value ?? 0) * 100}%` }} />
      </div>
      <p className="meter-caption">{caption}</p>
    </div>
  );
}

// Quote every cell, and stop a spreadsheet from reading a sample name as a formula.
const csvCell = (text: string) => `"${(/^[=+\-@\t]/.test(text) ? "'" : "") + text.replace(/"/g, '""')}"`;

function toCsv(response: PredictResponse): string {
  const share = (v: number | null) => (v === null ? "" : v.toFixed(3));
  const row = (s: SampleResult) =>
    [s.name, s.label, s.labelName, s.inTrainingCohort ? "yes" : "no", share(s.reliability.precision), share(s.reliability.recall), s.reliability.confusedWith ?? ""].map(csvCell).join(",");
  return [
    `# ${response.banner}`,
    `# Pipeline ${response.pipeline}, model code commit ${response.commit}. Labels only, no probabilities. Reliability figures come from held-out cross-validation predictions.`,
    "sample,predicted_subtype,predicted_subtype_name,in_training_cohort,precision_for_subtype,recall_for_subtype,often_confused_with",
    ...response.samples.map(row),
    "",
  ].join("\n");
}

export function Predict() {
  const cohort = useCohort();
  const reducedMotion = usePrefersReducedMotion();
  const points = cohort.status === "ready" ? cohort.cohort.points : [];
  const [reference, setReference] = useState<GeneRef[] | null>(null);
  const [referenceError, setReferenceError] = useState(false);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [run, setRun] = useState<Run | null>(null);
  const [shown, setShown] = useState(0);
  const [selected, setSelected] = useState(0);
  const [layout, setLayout] = useState<LayoutKey>("pca");
  const [fileProblem, setFileProblem] = useState<string[]>([]);

  useEffect(() => {
    loadGeneReference().then(setReference).catch(() => setReferenceError(true));
  }, []);

  const model = useModelInfo();
  const ready = reference !== null && points.length > 0;

  // Reveal the checks one by one. Reduced motion shows them all at once.
  useEffect(() => {
    if (!run) return;
    if (reducedMotion) {
      setShown(STAGES.length);
      return;
    }
    if (shown >= STAGES.length) return;
    const t = window.setTimeout(() => setShown((n) => n + 1), shown === 0 ? 250 : 420);
    return () => window.clearTimeout(t);
  }, [run, shown, reducedMotion]);

  async function start(file: Blob, source: string) {
    if (!reference) return;
    setBusy(true);
    setRun(null);
    setShown(0);
    setSelected(0);
    await new Promise((r) => setTimeout(r, 30)); // let the page paint before the parse
    // Check here first for quick feedback. The server repeats the checks and has the last word.
    let validation = validateRsem(await file.text(), reference);
    let response: PredictResponse | null = null;
    let error: string | null = null;
    if (validation.ok) {
      try {
        response = await requestPrediction(file, source);
        validation = response.validation;
      } catch (e) {
        error = e instanceof Error ? e.message : SERVICE_DOWN;
      }
    }
    setRun({ id: Date.now(), source, validation, response, error });
    setBusy(false);
  }

  async function takeFile(file: File | undefined) {
    if (!file) return;
    const problems = checkFileMeta(file.name, file.size);
    setFileProblem(problems);
    if (problems.length) {
      setRun(null);
      return;
    }
    await start(file, file.name);
  }

  async function loadExample() {
    setFileProblem([]);
    try {
      await start(await fetchExample(), "example_rsem.tsv");
    } catch (e) {
      setRun(null);
      setFileProblem([e instanceof Error ? e.message : SERVICE_DOWN]);
    }
  }

  const finished = run !== null && shown >= STAGES.length;
  const response = run?.response?.samples.length ? run.response : null;
  const selectedSample = response?.samples[selected];
  // Only training patients have a known place on the map.
  const queries = useMemo(
    () =>
      (run?.response?.samples ?? []).flatMap((s) => {
        const known = points.find((p) => p.id === s.trainingSample);
        return known ? [{ id: s.name, subtype: s.label, position: { pca: known.pca, tsne: known.tsne } }] : [];
      }),
    [run, points],
  );
  const selectedLabel = selectedSample?.label;
  const activeSet = useMemo(() => (selectedLabel ? new Set([selectedLabel]) : null), [selectedLabel]);
  const stat = selectedSample?.reliability;

  function downloadCsv() {
    if (!response) return;
    const url = URL.createObjectURL(new Blob([toCsv(response)], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "predictions.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="page wide">
      <header>
        <h1>Predict a subtype</h1>
        <p className="lead">Upload raw RSEM values in the cBioPortal layout. The app checks the file, then names the most likely subtype for each sample.</p>
      </header>

      <div className="callout" role="note">
        {model.status === "ready" && (
          <>
            <strong>Predictions come from the exported model, pipeline {model.data.card.pipeline}.</strong> This is the pipeline the team chose for the final app.
          </>
        )}
        {model.status === "loading" && "Connecting to the prediction service…"}
        {model.status === "down" && (
          <>
            <strong>No prediction service.</strong> {SERVICE_DOWN}
          </>
        )}
      </div>

      <h2>Upload</h2>
      <div
        className={`drop${over ? " over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void takeFile(e.dataTransfer.files[0]);
        }}
      >
        <p>
          Drop a <code>.txt</code>, <code>.tsv</code> or <code>.csv</code> file here. Rows are genes, the first two columns are <code>Hugo_Symbol</code> and <code>Entrez_Gene_Id</code>, and each later
          column is one sample. Up to {MAX_SAMPLES} samples and 50 MB. A file that passes the checks is sent to this app's server, which does not keep it.
        </p>
        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
          <label className="primary" aria-disabled={!ready}>
            Choose file
            <input type="file" accept=".txt,.tsv,.csv" disabled={!ready} onChange={(e) => void takeFile(e.target.files?.[0])} />
          </label>
          <button type="button" className="ghost" disabled={!ready || busy} onClick={() => void loadExample()}>
            Load example
          </button>
          <button type="button" className="ghost" disabled={!ready || busy} onClick={() => reference && void start(new Blob([brokenExample(reference)]), "broken_example.tsv")}>
            Try a file with errors
          </button>
        </div>
        {!ready && !referenceError && <p style={{ color: "var(--ink-2)" }}>Loading the gene list…</p>}
        {referenceError && (
          <p role="alert">The gene list is missing. Run <code>python app/build_assets.py</code> from the repository root.</p>
        )}
        {fileProblem.length > 0 && (
          <ul className="checks" role="alert">
            {fileProblem.map((p) => (
              <li key={p}>
                <span className="state bad">Failed</span>
                <span>{p}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {(run || busy) && (
        <>
          <h2>Input checks</h2>
          <ol className="run-steps" aria-live="polite">
            {STAGES.map((stage, i) => {
              const outcome = run ? stageOutcome(stage.key, run) : { status: "pending" as Status, lines: [] };
              const status: Status = !run || i > shown ? "pending" : i === shown ? "running" : outcome.status;
              return (
                <li key={stage.key} className={`run-step ${status}`}>
                  <span className="run-icon" aria-hidden="true">
                    {status === "ok" ? "✓" : status === "failed" ? "✕" : status === "skipped" ? "–" : status === "running" ? <i className="spinner" /> : ""}
                  </span>
                  <div>
                    <div className="run-label">
                      {stage.label}
                      <span className="visually-hidden">: {status}</span>
                    </div>
                    {(status === "ok" || status === "failed") && outcome.lines.map((line) => <p key={line} className={`run-line${status === "failed" ? " bad" : ""}`}>{line}</p>)}
                    {status === "skipped" && <p className="run-line">Not run, because an earlier step failed.</p>}
                  </div>
                </li>
              );
            })}
          </ol>
          {finished && !run!.validation.ok && (
            <p className="callout" role="alert" style={{ marginTop: "1rem" }}>
              <strong>No prediction was made.</strong> A file that fails these checks gives a meaningless answer, so the app stops here. Fix the file and upload it again.
            </p>
          )}
        </>
      )}

      {finished && run && response && (
        <>
          <h2>Results</h2>
          <div className="sample-tabs" role="group" aria-label="Samples">
            {response.samples.map((s, i) => (
              <button key={s.name} type="button" className="chip-light" aria-pressed={selected === i} onClick={() => setSelected(i)}>
                <i className="dot" style={{ background: SUBTYPE_COLORS[s.label] }} />
                <span className="name">{s.name}</span>
                <strong>{s.label}</strong>
              </button>
            ))}
          </div>

          <div className="predict-grid">
            {selectedSample && stat && (
              <div className="sample-detail">
                <div className="big-label">
                  <i className="dot big" style={{ background: SUBTYPE_COLORS[selectedSample.label] }} />
                  <div>
                    <div className="code">{selectedSample.label}</div>
                    <div className="full">{SUBTYPE_NAMES[selectedSample.label]}</div>
                  </div>
                </div>

                {selectedSample.inTrainingCohort ? (
                  <p className="badge warn">
                    In training cohort (matched by {selectedSample.matchedBy.join(" and ")}). This prediction is not evidence of accuracy.{" "}
                    <Link to={`/patients?p=${encodeURIComponent(selectedSample.trainingSample ?? "")}`}>Open this patient</Link>
                  </p>
                ) : (
                  <p className="badge">Not in training cohort (by sample ID and expression values).</p>
                )}

                <h3>How reliable is the {selectedSample.label} label?</h3>
                <Meter
                  label="Precision"
                  value={stat.precision}
                  caption={`${stat.correct} of ${stat.predicted} held-out predictions of ${selectedSample.label} were truly ${selectedSample.label}.`}
                />
                <Meter label="Recall" value={stat.recall} caption={`${stat.correct} of ${stat.actual} held-out predictions for true ${selectedSample.label} patients found them.`} />
                {stat.confusedWith && (
                  <p className="how-note" style={{ maxWidth: "none" }}>
                    When this label is wrong, the true subtype is most often <strong>{stat.confusedWith}</strong> ({stat.confusedCount} of {stat.predicted - stat.correct}).
                  </p>
                )}

                {selectedSample.cautions.length > 0 && (
                  <div className="callout" style={{ marginTop: "0.9rem" }}>
                    {selectedSample.cautions.join(" ")}
                  </div>
                )}
                <p className="how-note" style={{ maxWidth: "none", marginTop: "0.75rem" }}>
                  Figures come from pipeline {response.pipeline} in cross-validation, where each patient was predicted 3 times by models that never saw them. The model returns a label only, so
                  there is no probability.
                </p>
              </div>
            )}

            <div className="map-col">
              <div className="viewport small" aria-label="Where the samples sit on the cohort map">
                {cohort.status === "ready" && (
                  <div className="stage-canvas">
                    <Suspense fallback={null}>
                      <CohortMap key={run.id} points={points} layout={layout} reducedMotion={reducedMotion} active={activeSet} queries={queries} />
                    </Suspense>
                  </div>
                )}
                <div className="segmented viewport-tools" role="group" aria-label="Layout">
                  {(["pca", "tsne"] as LayoutKey[]).map((key) => (
                    <button key={key} type="button" aria-pressed={layout === key} onClick={() => setLayout(key)}>
                      {key === "pca" ? "PCA" : "t-SNE"}
                    </button>
                  ))}
                </div>
              </div>
              <p className="how-note" style={{ maxWidth: "none", marginTop: "0.6rem" }}>
                Glowing markers are your samples from the training cohort. New samples are not placed on the map.
              </p>
            </div>
          </div>

          <p style={{ marginTop: "1rem" }}>
            <button type="button" className="ghost" onClick={downloadCsv}>
              Download CSV
            </button>
            <span style={{ marginLeft: "0.75rem", color: "var(--ink-2)", fontSize: "0.85rem" }}>The file header repeats the research-only notice.</span>
          </p>
        </>
      )}

      <h2>What you will and will not get</h2>
      <div className="prose">
        <p>The model returns a label only. It has no calibration, so the app never shows a probability. It reports how often that label was right in cross-validation instead.</p>
        <p>Example samples come from the training cohort, so a correct label on them is not evidence of accuracy. The app flags that on every row.</p>
      </div>
    </div>
  );
}
