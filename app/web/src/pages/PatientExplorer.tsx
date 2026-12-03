import { lazy, Suspense, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { SERVICE_DOWN, usePredictions, useResults } from "../lib/api";
import { useCohort } from "../lib/cohort";
import { usePrefersReducedMotion } from "../lib/motion";
import { CAUTION, SUBTYPES, SUBTYPE_COLORS, SUBTYPE_NAMES } from "../lib/subtypes";
import type { Subtype } from "../lib/subtypes";

const CohortMap = lazy(() => import("../components/CohortMap").then((m) => ({ default: m.CohortMap })));

export function PatientExplorer() {
  const state = useCohort();
  const reducedMotion = usePrefersReducedMotion();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [subtype, setSubtype] = useState<Subtype | "all">("all");
  const [chosen, setPipeline] = useState<string | null>(null);
  const resultsState = useResults();
  const predictionsState = usePredictions();
  const results = resultsState.status === "ready" ? resultsState.data : null;
  const choices = results?.pipelines.filter((p) => p.role !== "floor") ?? [];
  const pipeline = chosen ?? results?.loadedPipeline ?? "";
  const [wrongOnly, setWrongOnly] = useState(false);
  const selectedId = params.get("p");

  const points = state.status === "ready" ? state.cohort.points : [];
  const table = predictionsState.status === "ready" ? predictionsState.data[pipeline] : undefined;
  // Each patient's three held-out predictions, with the outer fold that held them out.
  const predictions = useMemo(
    () => new Map(points.map((p) => [p.id, (table?.[p.id] ?? []).map((predicted, repeat) => ({ repeat, predicted, fold: p.folds[repeat], correct: predicted === p.subtype }))])),
    [points, table],
  );
  const list = useMemo(
    () =>
      points.filter(
        (p) =>
          (subtype === "all" || p.subtype === subtype) &&
          p.id.toLowerCase().includes(query.trim().toLowerCase()) &&
          (!wrongOnly || predictions.get(p.id)!.some((x) => !x.correct)),
      ),
    [points, subtype, query, wrongOnly, predictions],
  );
  const selected = selectedId ? (points.find((p) => p.id === selectedId) ?? points.find((p) => p.id.startsWith(selectedId.slice(0, 15)))) : undefined;
  const preds = selected ? predictions.get(selected.id)! : [];
  const involved = useMemo(() => (selected ? new Set<Subtype>([selected.subtype, ...preds.map((p) => p.predicted)]) : null), [selected, preds]);
  const rightCount = preds.filter((p) => p.correct).length;
  const pipelineInfo = choices.find((p) => p.id === pipeline);

  return (
    <div className="page wide">
      <header>
        <h1>Patient explorer</h1>
        <p className="lead">Pick a patient to see how a model predicted them when they were held out of training. The final model is never run on these 254 patients, because it learned from all of them.</p>
      </header>

      {state.status === "error" && <p className="empty-state" role="alert">{state.message}</p>}
      {(predictionsState.status === "down" || resultsState.status === "down") && (
        <p className="empty-state" role="alert">
          {SERVICE_DOWN}
        </p>
      )}
      {(state.status === "loading" || predictionsState.status === "loading") && <p>Loading patients…</p>}

      {state.status === "ready" && results && table && (
        <>
          <div className="toolbar">
            <div className="field">
              <label htmlFor="q">Sample ID</label>
              <input id="q" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="TCGA-3B-A9HI-01" />
            </div>
            <div className="field">
              <label htmlFor="st">True subtype</label>
              <select id="st" value={subtype} onChange={(e) => setSubtype(e.target.value as Subtype | "all")}>
                <option value="all">All six</option>
                {SUBTYPES.map((s) => (
                  <option key={s} value={s}>
                    {s}, {SUBTYPE_NAMES[s]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="pl">Pipeline</label>
              <select id="pl" value={pipeline} onChange={(e) => setPipeline(e.target.value)}>
                {choices.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id} {p.name}
                  </option>
                ))}
              </select>
            </div>
            <label className="check">
              <input type="checkbox" checked={wrongOnly} onChange={(e) => setWrongOnly(e.target.checked)} /> Only patients the model got wrong at least once
            </label>
            <p style={{ color: "var(--ink-2)", fontSize: "0.9rem" }} aria-live="polite">
              {list.length} of {points.length} patients
            </p>
          </div>

          <div className="split explorer">
            <ul className="patient-list" aria-label="Patients">
              {list.map((p) => (
                <li key={p.id}>
                  <button type="button" aria-current={p.id === selected?.id} onClick={() => setParams({ p: p.id })}>
                    <i className="dot" style={{ background: SUBTYPE_COLORS[p.subtype] }} />
                    <span className="pid">{p.id}</span>
                    <span className="trio" aria-hidden="true">
                      {predictions.get(p.id)!.map((x, i) => (
                        <b key={i} className={x.correct ? "right" : "wrong"} />
                      ))}
                    </span>
                    <span className="st">{p.subtype}</span>
                  </button>
                </li>
              ))}
              {list.length === 0 && <li style={{ padding: "0.75rem 0.85rem", color: "var(--ink-2)" }}>No patient matches. Clear a filter to see more.</li>}
            </ul>

            <section aria-live="polite">
              {selected ? (
                <>
                  <h2 style={{ marginTop: 0 }}>{selected.id}</h2>
                  <dl className="facts">
                    <dt>True subtype</dt>
                    <dd>
                      <i className="dot" style={{ background: SUBTYPE_COLORS[selected.subtype] }} /> {selected.subtype}, {SUBTYPE_NAMES[selected.subtype]}
                    </dd>
                    <dt>Cohort</dt>
                    <dd>TCGA-SARC, one of 254 patients</dd>
                  </dl>
                  {CAUTION[selected.subtype] && <p className="callout" style={{ marginTop: "1rem" }}>{CAUTION[selected.subtype]}</p>}

                  <h3>Held-out predictions, {pipeline} {pipelineInfo?.name}</h3>
                  <div>
                    <p className="verdict">
                      Right in <strong>{rightCount} of 3</strong> repeats.
                    </p>
                    <div className="repeats">
                      {preds.map((x) => (
                        <article key={x.repeat} className={`repeat ${x.correct ? "right" : "wrong"}`}>
                          <div className="rep-head">
                            Repeat {x.repeat + 1}, fold {x.fold}
                          </div>
                          <svg viewBox="0 0 100 10" className="strip" aria-hidden="true">
                            {[1, 2, 3, 4, 5].map((f) => (
                              <rect key={f} x={(f - 1) * 20 + 1} y={1} width={18} height={8} rx={2} fill={f === x.fold ? "#1d1a3b" : "#dcd8ea"} />
                            ))}
                          </svg>
                          <div className="rep-label">
                            <i className="dot" style={{ background: SUBTYPE_COLORS[x.predicted] }} />
                            <strong>{x.predicted}</strong>
                          </div>
                          <div className="rep-state">{x.correct ? "Correct" : `Wrong, true ${selected.subtype}`}</div>
                        </article>
                      ))}
                    </div>
                    <p className="how-note" style={{ maxWidth: "none", marginTop: "0.75rem" }}>
                      From the team's Round B predictions. Each one was made by a model that never saw this patient.
                    </p>
                  </div>

                  <div className="viewport small" style={{ marginTop: "1.25rem" }} aria-label="Where this patient sits on the cohort map">
                    <div className="stage-canvas">
                      <Suspense fallback={null}>
                        <CohortMap key={selected.id} points={points} layout="pca" reducedMotion={reducedMotion} active={involved} selectedId={selected.id} />
                      </Suspense>
                    </div>
                  </div>
                  <p className="how-note" style={{ maxWidth: "none", marginTop: "0.6rem" }}>
                    The ringed point is this patient. Bright points are the true and predicted subtypes.
                  </p>

                  <p className="how-note" style={{ maxWidth: "none", marginTop: "0.75rem" }}>
                    Why not run the final model here? It was refit on all 254 patients, including this one, so its answer would say nothing about accuracy.
                  </p>
                </>
              ) : (
                <div className="empty-state">
                  <p>
                    <strong>Select a patient</strong> from the list, or click a point on the Overview map.
                  </p>
                  <p style={{ marginTop: "0.5rem", color: "var(--ink-2)" }}>The three squares beside each ID show whether each repeat got the patient right. Green is right, red is wrong.</p>
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
