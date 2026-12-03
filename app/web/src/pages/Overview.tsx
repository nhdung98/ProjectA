import { lazy, Suspense, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useResults } from "../lib/api";
import { useCohort } from "../lib/cohort";
import type { LayoutKey } from "../lib/cohort";
import { usePrefersReducedMotion } from "../lib/motion";
import { CAUTION, SUBTYPES, SUBTYPE_COLORS, SUBTYPE_NAMES } from "../lib/subtypes";
import type { Subtype } from "../lib/subtypes";

// Three.js is large; keep it out of the other pages' bundle.
const CohortMap = lazy(() => import("../components/CohortMap").then((m) => ({ default: m.CohortMap })));

export function Overview() {
  const state = useCohort();
  const resultsState = useResults();
  const results = resultsState.status === "ready" ? resultsState.data : null;
  const mfs = results?.recall.MFS;
  const reducedMotion = usePrefersReducedMotion();
  const [layout, setLayout] = useState<LayoutKey>("pca");
  const [active, setActive] = useState<Set<Subtype> | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const points = state.status === "ready" ? state.cohort.points : [];
  const byId = useMemo(() => new Map(points.map((p) => [p.id, p])), [points]);
  const shown = byId.get(hoveredId ?? selectedId ?? "");

  const toggle = (code: Subtype) =>
    setActive((current) => {
      const next = new Set(current ?? []);
      next.has(code) ? next.delete(code) : next.add(code);
      return next.size === 0 || next.size === SUBTYPES.length ? null : next;
    });

  const pairOn = active?.size === 2 && active.has("MFS") && active.has("UPS");

  return (
    <>
      <section className="stage" aria-labelledby="stage-title">
        {state.status === "ready" && (
          <div className="stage-canvas">
            <Suspense fallback={null}>
            <CohortMap
              shift
              points={points}
              layout={layout}
              active={active}
              hoveredId={hoveredId}
              selectedId={selectedId}
              reducedMotion={reducedMotion}
              onHover={setHoveredId}
              onSelect={setSelectedId}
            />
            </Suspense>
          </div>
        )}

        <div className="stage-head">
          <h1 id="stage-title">254 sarcomas, six subtypes</h1>
          <p>Each point is one TCGA-SARC patient, placed by gene expression alone. Where subtypes overlap, a classifier has less to work with.</p>
          <Link to="/tour" className="start-tour">
            Start the presentation
          </Link>
        </div>

        {results && (
          <aside className="stage-stat" aria-label="Headline performance">
            <div className="value">
              {results.metaSelect.mean.toFixed(4)}
              <small>± {results.metaSelect.sd.toFixed(4)}</small>
            </div>
            <div className="label">META-SELECT macro-F1</div>
            <p className="note">
              Honest estimate for the whole pipeline-selection procedure. The best single pipeline scored {results.pipelines[0].macroF1.toFixed(4)}, but picking it after seeing the results would
              overstate performance.
            </p>
          </aside>
        )}

        {state.status === "loading" && <p className="readout empty" style={{ position: "absolute", left: "2rem", bottom: "2rem" }}>Loading cohort…</p>}
        {state.status === "error" && (
          <p className="readout" role="alert" style={{ position: "absolute", left: "2rem", bottom: "2rem", width: "26rem" }}>
            {state.message}
          </p>
        )}

        {state.status === "ready" && (
          <div className="stage-controls">
            <div className="stage-tools">
              <div className="legend" role="group" aria-label="Filter by subtype">
                {state.cohort.subtypes.map((s) => (
                  <button
                    key={s.code}
                    type="button"
                    className={`chip${active && !active.has(s.code) ? " dim" : ""}`}
                    aria-pressed={active?.has(s.code) ?? false}
                    title={SUBTYPE_NAMES[s.code]}
                    onClick={() => toggle(s.code)}
                  >
                    <i style={{ background: SUBTYPE_COLORS[s.code] }} />
                    {s.code} <span>{s.count}</span>
                  </button>
                ))}
                <button
                  type="button"
                  className="chip"
                  aria-pressed={pairOn}
                  onClick={() => setActive(pairOn ? null : new Set<Subtype>(["MFS", "UPS"]))}
                >
                  MFS vs UPS
                </button>
              </div>
              <div className="segmented" role="group" aria-label="Layout">
                {(["pca", "tsne"] as LayoutKey[]).map((key) => (
                  <button key={key} type="button" aria-pressed={layout === key} onClick={() => setLayout(key)}>
                    {state.cohort.meta.layouts[key].label}
                  </button>
                ))}
              </div>
              <p className="layout-note">
                {state.cohort.meta.layouts[layout].note}
                {layout === "pca" && ` The three axes keep ${Math.round((state.cohort.meta.layouts.pca.explained_variance ?? []).reduce((a, b) => a + b, 0) * 100)}% of the variance.`} Drag to
                rotate, scroll to zoom, click a point to select it.
              </p>
            </div>

            <div className={`readout${shown ? "" : " empty"}`} aria-live="polite">
              {shown ? (
                <>
                  <div className="id">{shown.id}</div>
                  <div className="sub">
                    <i style={{ background: SUBTYPE_COLORS[shown.subtype] }} />
                    {shown.subtype}, {SUBTYPE_NAMES[shown.subtype]}
                  </div>
                  {CAUTION[shown.subtype] && <p className="hint">{CAUTION[shown.subtype]}</p>}
                  {selectedId === shown.id && (
                    <p className="hint">
                      <Link to={`/patients?p=${encodeURIComponent(shown.id)}`}>Open in Patient explorer</Link>
                    </p>
                  )}
                </>
              ) : (
                "Hover a point to see the patient. Click to select."
              )}
            </div>
          </div>
        )}
      </section>

      <section className="notes" aria-label="How to read the map">
        <div>
          <h2>What the points are</h2>
          <p>
            Expression of the 5,000 most variable genes, log2-transformed and standardised, reduced to three dimensions. Subtype labels were not used to place any point.
          </p>
        </div>
        <div>
          <h2>Where it hints at errors</h2>
          <p>
            {mfs && `MFS recall in Round B is between ${mfs.min.toFixed(2)} and ${mfs.max.toFixed(2)}, the lowest in ${mfs.lowestIn} of ${mfs.pipelines} pipelines. `}Switch to “MFS vs UPS” to see how closely
            the two sit. The map shows where to look first. It does not prove why the model errs.
          </p>
        </div>
        <div>
          <h2>What the map is not</h2>
          <p>
            It is not the classifier and not evidence of accuracy. Accuracy comes only from nested cross-validation, where each patient is predicted by a model that never saw them.
          </p>
        </div>
      </section>
    </>
  );
}
