import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useCohort } from "../lib/cohort";
import { usePrefersReducedMotion } from "../lib/motion";
import { SUBTYPES, SUBTYPE_COLORS } from "../lib/subtypes";

const CohortMap = lazy(() => import("../components/CohortMap").then((m) => ({ default: m.CohortMap })));

const STEPS = [
  {
    title: "Lock one fold away",
    text: "About a fifth of the patients are held out. They are the bright points on the map. Nothing about them is used to build or tune the model.",
  },
  {
    title: "Tune inside the rest",
    text: "The remaining patients are split again into 4 inner folds to pick settings and, for META-SELECT, the pipeline. Gene filtering, scaling and selection are refit inside every inner fold.",
  },
  {
    title: "Test once",
    text: "The tuned model predicts the locked-away patients. Five folds in three repeats give 15 scores. Their mean is the number in Results.",
  },
];

export function HowItWorks() {
  const state = useCohort();
  const reducedMotion = usePrefersReducedMotion();
  const [repeat, setRepeat] = useState(0);
  const [fold, setFold] = useState(1);
  const [playing, setPlaying] = useState(false);

  const points = state.status === "ready" ? state.cohort.points : [];
  const test = useMemo(() => new Set(points.filter((p) => p.folds[repeat] === fold).map((p) => p.id)), [points, repeat, fold]);
  const mix = useMemo(
    () => SUBTYPES.map((s) => ({ s, n: points.filter((p) => test.has(p.id) && p.subtype === s).length, all: points.filter((p) => p.subtype === s).length })),
    [points, test],
  );

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      const next = (repeat * 5 + (fold - 1) + 1) % 15;
      setRepeat(Math.floor(next / 5));
      setFold((next % 5) + 1);
    }, 2600);
    return () => window.clearInterval(id);
  }, [playing, repeat, fold]);

  const outerFolds = state.status === "ready" ? state.cohort.meta.cv.outer_folds : 5;

  return (
    <div className="page wide">
      <header>
        <h1>How the score is earned</h1>
        <p className="lead">Every result comes from patients the model never saw. Step through the 15 held-out evaluations and watch which patients are locked away each time.</p>
      </header>

      <div className="how">
        <section className="how-panel" aria-label="Controls">
          <div className="field">
            <span className="label" id="rep-label">Repeat</span>
            <div className="segmented light" role="group" aria-labelledby="rep-label">
              {[0, 1, 2].map((r) => (
                <button key={r} type="button" aria-pressed={repeat === r} onClick={() => { setRepeat(r); setPlaying(false); }}>
                  {r + 1}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span className="label" id="fold-label">Held-out fold</span>
            <div className="segmented light" role="group" aria-labelledby="fold-label">
              {Array.from({ length: outerFolds }, (_, i) => i + 1).map((f) => (
                <button key={f} type="button" aria-pressed={fold === f} onClick={() => { setFold(f); setPlaying(false); }}>
                  {f}
                </button>
              ))}
            </div>
          </div>

          <button type="button" className="ghost play" onClick={() => setPlaying((p) => !p)} aria-pressed={playing}>
            {playing ? "Pause" : "Play all 15"}
          </button>

          <svg className="strip" viewBox="0 0 300 26" role="img" aria-label={`Fold ${fold} of ${outerFolds} is held out`}>
            {Array.from({ length: outerFolds }, (_, i) => (
              <rect key={i} x={i * 60 + 1} y={2} width={58} height={22} rx={4} fill={i + 1 === fold ? "#1d1a3b" : "#dcd8ea"} />
            ))}
          </svg>

          <p className="how-count" aria-live="polite">
            <strong>{test.size} patients</strong> held out, {points.length - test.size} for training.
          </p>
          <ul className="mix" aria-label="Held-out patients by subtype">
            {mix.map(({ s, n, all }) => (
              <li key={s}>
                <i className="dot" style={{ background: SUBTYPE_COLORS[s] }} />
                <span>{s}</span>
                <strong>{n}</strong>
                <span className="of">of {all}</span>
              </li>
            ))}
          </ul>
          <p className="how-note">Folds are stratified, so every subtype is spread across all five. The assignments are frozen in <code>results/splits/outer.csv</code>.</p>
        </section>

        <section className="viewport" aria-label="Cohort map with held-out patients highlighted">
          {state.status === "ready" && (
            <div className="stage-canvas">
              <Suspense fallback={null}>
                <CohortMap points={points} layout="pca" highlightIds={test} reducedMotion={reducedMotion} />
              </Suspense>
            </div>
          )}
          {state.status === "error" && <p className="readout" role="alert" style={{ margin: "1.5rem" }}>{state.message}</p>}
          <div className="viewport-label">
            <div className="big">
              Repeat {repeat + 1}, fold {fold}
            </div>
            <div className="small">Bright points are held out. Dim points train the model.</div>
          </div>
        </section>
      </div>

      <ol className="steps">
        {STEPS.map((s) => (
          <li key={s.title}>
            <h2>{s.title}</h2>
            <p>{s.text}</p>
          </li>
        ))}
      </ol>
      <p className="prose" style={{ color: "var(--ink-2)", marginTop: "1.5rem" }}>
        Because the pipeline choice also happens inside step 2, the META-SELECT score covers the whole procedure, not just one pipeline. That is why it is the headline number.
      </p>
    </div>
  );
}
