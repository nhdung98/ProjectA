import { useState } from "react";
import { SERVICE_DOWN, useModelInfo, useResults } from "../lib/api";
import type { Results } from "../lib/api";
import pipelines from "../data/pipelines.json";

type Pipeline = (typeof pipelines)[number];

function limits(results: Results | null) {
  const mfs = results?.recall.MFS;
  const mpnst = results?.recall.MPNST;
  return [
    "One cohort only: 254 TCGA-SARC patients. There is no external validation.",
    mpnst && `MPNST has ${mpnst.support} patients. One prediction moves its recall by about ${(1 / mpnst.support).toFixed(2)}.`,
    mfs && `MFS has the lowest recall in ${mfs.lowestIn} of ${mfs.pipelines} pipelines. In Round B it is between ${mfs.min.toFixed(2)} and ${mfs.max.toFixed(2)}.`,
    "The model returns a label only. There is no calibration, so no probability is shown.",
    "Data comes from TCGA via cBioPortal. Not validated for clinical use.",
  ].filter((l): l is string => Boolean(l));
}

/** What the registered rule says about the loaded pipeline, taken from the analysis output. */
function Rationale({ results, loaded }: { results: Results; loaded: string }) {
  const [main, loose] = results.selection;
  return (
    <div className="prose">
      <p>
        The registered rule starts from the top scorer, {main.top}, keeps every pipeline the data cannot show to be worse by more than the margin, and picks the simplest one. At a margin of ±
        {main.rope} it picks <strong>{main.chosen}</strong>
        {main.chosen === loaded ? ", which is the loaded model" : `, but the loaded model is ${loaded}`}. At ±{loose.rope} it picks {loose.chosen}.
      </p>
      <p style={{ marginTop: "0.75rem", color: "var(--ink-2)" }}>
        This comes from a local run of the analysis that the team has not reviewed. The team's written decision (Action 5) is still pending.
      </p>
    </div>
  );
}

const PARAM_NAMES: Record<string, string> = {
  model__C: "C (regularisation)",
  select__k: "k (genes kept)",
  model__l1_ratio: "L1 ratio",
  model__alpha: "prior-shift alpha",
  model__shrink_threshold: "shrink threshold",
  model__max_features: "max features per split",
  model__min_samples_leaf: "min samples per leaf",
  model__n_neighbors: "neighbours",
};

const paramName = (key: string) => PARAM_NAMES[key] ?? key;
const show = (v: unknown) => (v === null ? "none" : String(v));

function Flow({ pipeline }: { pipeline: Pipeline }) {
  const grid = Object.entries(pipeline.grid as Record<string, unknown[]>);
  const candidates = grid.reduce((n, [, values]) => n * values.length, 1);
  const fixed = Object.entries(pipeline.fixed as Record<string, unknown>);
  return (
    <>
      <ol className="flow" aria-label={`Stages of ${pipeline.id}, in order`}>
        <li className="node end">
          <strong>Raw RSEM</strong>
          <span>20,531 genes per patient</span>
        </li>
        {pipeline.stages.map((s) => (
          <li key={s.label} className={`node ${s.kind === "model" ? "model" : ""}`}>
            <strong>{s.label}</strong>
            {s.detail && <span>{s.detail}</span>}
            <em>{s.fitted ? "Refit in every training fold" : "Fixed, nothing learned"}</em>
          </li>
        ))}
        <li className="node end">
          <strong>Subtype label</strong>
          <span>One of six. No probability.</span>
        </li>
      </ol>
      <div className="grid-info">
        {grid.length > 0 ? (
          <>
            <h3>Tuned in the inner loop</h3>
            <ul>
              {grid.map(([k, values]) => (
                <li key={k}>
                  {paramName(k)}: {values.map(show).join(", ")}
                </li>
              ))}
            </ul>
            <p>
              {candidates} candidate setting{candidates === 1 ? "" : "s"}, each scored by 4-fold inner CV. That is {5 * (4 * candidates + 1)} model fits per repeat of the outer loop.
            </p>
          </>
        ) : (
          <p>Nothing to tune. This pipeline is a fixed baseline.</p>
        )}
        {fixed.length > 0 && (
          <p>
            Fixed: {fixed.map(([k, v]) => `${paramName(k)} = ${show(v)}`).join(", ")}.
          </p>
        )}
      </div>
    </>
  );
}

export function ModelCard() {
  const model = useModelInfo();
  const resultsState = useResults();
  const results = resultsState.status === "ready" ? resultsState.data : null;
  const card = model.status === "ready" ? model.data.card : null;
  const [chosen, setId] = useState<string | null>(null);
  // Show the loaded model's pipeline until another one is picked.
  const id = chosen ?? card?.pipeline ?? pipelines[0].id;
  const pipeline = pipelines.find((p) => p.id === id) ?? pipelines[0];
  return (
    <div className="page wide">
      <header>
        <h1>Model card</h1>
        <p className="lead">What the loaded model is, how it was tuned, and what it cannot do.</p>
      </header>

      {card && (
        <div className="callout" role="note">
          <strong>Loaded model: {card.pipeline}.</strong> It is exported for the demo. The team's final pipeline choice is still pending.
        </div>
      )}

      <h2>The loaded bundle</h2>
      {model.status === "loading" && <p className="empty-state">Connecting to the prediction service…</p>}
      {model.status === "down" && (
        <p className="empty-state" role="alert">
          {SERVICE_DOWN}
        </p>
      )}
      {card && model.status === "ready" && (
        <dl className="facts">
          <dt>Pipeline</dt>
          <dd>
            {card.pipeline}, {card.name}
          </dd>
          <dt>Trained on</dt>
          <dd>{card.trained_on} patients</dd>
          <dt>Selected parameters</dt>
          <dd>
            {Object.entries(card.selected_params)
              .map(([k, v]) => `${paramName(k)} = ${show(v)}`)
              .join(", ")}
          </dd>
          <dt>Inner macro-F1 while tuning</dt>
          <dd>{card.tuning_inner_macro_f1.toFixed(4)}. An optimistic number, not performance.</dd>
          <dt>Reported performance</dt>
          <dd>
            {card.reported_performance
              ? `META-SELECT ${card.reported_performance.meta_select_macro_f1.toFixed(4)} ± ${card.reported_performance.sd.toFixed(4)}. ${card.reported_performance.note}.`
              : "Not recorded in this bundle, because the Round B analysis file was missing at export."}
          </dd>
          <dt>Reliability figures</dt>
          <dd>
            Held-out predictions from {model.data.predictionsSource.ref}, commit {model.data.predictionsSource.commit.slice(0, 7)}.
          </dd>
          <dt>Input</dt>
          <dd>{card.input}</dd>
          <dt>Calibration</dt>
          <dd>{card.calibration}</dd>
          <dt>Git commit</dt>
          <dd>{card.git_commit}</dd>
          <dt>Config SHA-256</dt>
          <dd>{card.config_sha256}</dd>
          <dt>Packages</dt>
          <dd>
            {Object.entries(card.packages)
              .map(([k, v]) => `${k} ${v}`)
              .join(", ")}
          </dd>
        </dl>
      )}

      <h2>What happens to a sample</h2>
      <div className="toolbar" style={{ marginBottom: "0.75rem" }}>
        <div className="field">
          <label htmlFor="mc-pl">Pipeline</label>
          <select id="mc-pl" value={id} onChange={(e) => setId(e.target.value)}>
            {pipelines.map((p) => (
              <option key={p.id} value={p.id}>
                {p.id} {p.name}
              </option>
            ))}
          </select>
        </div>
        <p style={{ color: "var(--ink-2)", fontSize: "0.9rem", maxWidth: "28rem" }}>
          Role in the study: {pipeline.role}. {pipeline.id === card?.pipeline ? "This is the loaded model." : "This is not the loaded model."}
        </p>
      </div>
      <Flow pipeline={pipeline} />

      <h2>Limitations</h2>
      <ul className="prose" style={{ paddingLeft: "1.1rem", margin: 0 }}>
        {limits(results).map((l) => (
          <li key={l} style={{ marginBottom: "0.4rem" }}>
            {l}
          </li>
        ))}
      </ul>

      <h2>Why this pipeline</h2>
      {results ? <Rationale results={results} loaded={results.loadedPipeline} /> : <p className="empty-state">Waiting for the Round B results.</p>}
    </div>
  );
}
