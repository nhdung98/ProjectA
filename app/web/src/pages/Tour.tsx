/** The presentation: thirteen steps over one moving particle cloud, driven by the keyboard or a clicker. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import gsap from "gsap";
import { SplitText } from "gsap/SplitText";
import { fetchExample, SERVICE_DOWN, useResults } from "../lib/api";
import type { Results } from "../lib/api";
import { useCohort } from "../lib/cohort";
import type { Cohort } from "../lib/cohort";
import { usePrefersReducedMotion } from "../lib/motion";
import { SUBTYPES, SUBTYPE_COLORS, SUBTYPE_NAMES } from "../lib/subtypes";
import pipelines from "../data/pipelines.json";
import { ParticleStage } from "../tour/ParticleStage";
import type { StageLabel, Travel, View } from "../tour/ParticleStage";
import { isLight } from "../tour/atmosphere";
import * as scenes from "../tour/scenes";
import type { Field } from "../tour/scenes";
import "../tour/tour.css";

gsap.registerPlugin(SplitText);

const AUTO_SECONDS = 9;
const FOLD_SECONDS = 2.1;
const IDLE_MS = 3200;

interface Sample {
  id: string;
  /** Each gene's activity as log2(x + 1), scaled to 0..1. */
  values: Float32Array;
}

function useSample(): Sample | "down" | null {
  const [sample, setSample] = useState<Sample | "down" | null>(null);
  useEffect(() => {
    fetchExample()
      .then((blob) => blob.text())
      .then((text) => {
        const [header, ...rows] = text.trimEnd().split("\n");
        const logs = Float32Array.from(rows, (row) => Math.log2(Number(row.split("\t", 3)[2]) + 1));
        const top = logs.reduce((m, v) => Math.max(m, v), 1);
        setSample({ id: header.split("\t")[2], values: logs.map((v) => v / top) });
      })
      .catch(() => setSample("down"));
  }, []);
  return sample;
}

interface Step {
  id: string;
  name: string;
  title: string;
  body: ReactNode;
  field: () => Field;
  labels?: StageLabel[];
  view: View;
  travel: Travel;
  stray: number;
  duration?: number;
}

function buildSteps(cohort: Cohort, results: Results, sample: Sample, fold: number): Step[] {
  const points = cohort.points;
  const loaded = results.loadedPipeline;
  // D-13: everything below derives from aggregate confusion counts; no per-patient predictions exist here.
  const mfs = results.confusion[loaded]["1"];
  const repeatMatrix = mfs.matrix;
  const wrong = repeatMatrix.flat().reduce((sum, n) => sum + n, 0) - repeatMatrix.reduce((sum, row, i) => sum + row[i], 0);
  const mfsIndex = results.labels.indexOf("MFS");
  const best = results.pipelines[0];
  const meta = results.metaSelect.mean;
  const score = meta.toFixed(4);
  const held = points.filter((p) => p.folds[0] === fold).length;
  const genes = results.genesRead;
  const planned = results.comparisons.filter((c) => c.rope === results.rope);
  const concluded = planned.filter((c) => c.decided).length;
  const bySubtype = (code: string) => points.filter((p) => p.subtype === code).length;

  const atCentroids = (layout: "pca" | "tsne", only: string[]): StageLabel[] =>
    SUBTYPES.filter((code) => only.includes(code)).map((code) => ({ key: code, text: code, color: SUBTYPE_COLORS[code], position: scenes.centroid(points, layout, code) }));
  const atOrbs: StageLabel[] = SUBTYPES.map((code) => {
    const [x, y, z] = scenes.ORB_CENTRES[code];
    return { key: code, text: `${code} ${bySubtype(code)}`, color: SUBTYPE_COLORS[code], position: [x, y + scenes.orbRadius(bySubtype(code)) + 0.13, z] };
  });

  const stageList = pipelines.find((p) => p.id === loaded)?.stages ?? [];
  const tunnel = scenes.stagePositions(stageList);
  const share = SUBTYPES.map((code) => {
    const column = results.labels.indexOf(code);
    return repeatMatrix.reduce((sum, row) => sum + row[column], 0);
  });
  const tunnelLabels: StageLabel[] = [
    ...tunnel.stages.map((s, i): StageLabel => {
      const side = i % 2 ? -1 : 1;
      return { key: s.label, text: s.label, color: "#8e7ff0", position: [scenes.tunnelX(s.at), side * (scenes.tunnelRadius(s.at, tunnel.squeeze) + 0.24), 0] };
    }),
    ...SUBTYPES.map((code, k): StageLabel => {
      const [x, y, z] = scenes.outlet(k);
      return { key: code, text: code, color: SUBTYPE_COLORS[code], position: [x + 0.22, y, z] };
    }),
  ];

  const loadedIndex = results.pipelines.findIndex((p) => p.id === loaded);
  const above = (i: number): [number, number, number] => [scenes.barX(i, results.pipelines.length), scenes.BAR_BASE + results.pipelines[i].macroF1 * scenes.BAR_SCALE + 0.17, 0];
  const barLabels: StageLabel[] = [
    ...results.pipelines.map((p, i): StageLabel => ({
      key: p.id,
      text: p.role === "floor" ? "dummy" : p.id,
      color: p.id === loaded ? "#ff6fae" : "transparent",
      position: [scenes.barX(i, results.pipelines.length), scenes.BAR_BASE - 0.12 - (i % 2) * 0.13, 0],
      quiet: true,
    })),
    { key: "best", text: `${best.macroF1.toFixed(4)}`, color: "#ffe9c7", position: above(0) },
    ...(loadedIndex > 1 ? [{ key: "loaded", text: `${loaded} ${results.pipelines[loadedIndex].macroF1.toFixed(4)}`, color: "#ff6fae", position: above(loadedIndex) } satisfies StageLabel] : []),
    { key: "quoted", text: `Quoted ${score}`, color: "#ffd36b", position: [1.1, scenes.BAR_BASE + meta * scenes.BAR_SCALE + 0.15, 0] },
  ];

  const midway = (() => {
    const a = scenes.centroid(points, "tsne", "MFS");
    const b = scenes.centroid(points, "tsne", "UPS");
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2] as [number, number, number];
  })();
  const hiddenAt = scenes.groupCentre(fold, true);

  const steps: (Step | null)[] = [
    {
      id: "title",
      name: "Question",
      title: "Six sarcomas. Can gene activity tell them apart?",
      body: (
        <>
          <p>A research demonstration on {points.length} tumour samples from the public TCGA-SARC study.</p>
          <p className="tour-small">Move the mouse to look around. Drag to turn, scroll to come closer.</p>
        </>
      ),
      field: scenes.helix,
      view: { mood: "space", layout: "left", size: [2.25, 2.9], roll: 0.42, pitch: 0.08 },
      travel: "burst",
      stray: 0.5,
      duration: 3.2,
    },
    {
      id: "genes",
      name: "One tumour",
      title: `One tumour is ${scenes.N.toLocaleString("en")} numbers`,
      body: <p>Each dot is one gene in sample {sample.id}, ordered from the most active at the centre to the least active at the edge.</p>,
      field: () => scenes.genePlate(sample.values),
      view: { mood: "pearl", layout: "right", size: [2.7, 2.7], sway: 0.45, glow: 0.6 },
      travel: "vortex",
      stray: 1,
    },
    {
      id: "landscape",
      name: "Levels",
      title: "Every gene has its own level",
      body: <p>The same numbers, laid out gene by gene. The peaks are the busiest genes in this tumour.</p>,
      field: () => scenes.landscape(sample.values),
      view: { mood: "aurora", layout: "top", size: [3.0, 1.6], pitch: 0.44, sway: 0.4, target: [0, -0.1, 0], glow: 0.65 },
      travel: "wave",
      stray: 0.7,
    },
    genes && {
      id: "select",
      name: "Selection",
      title: `The model reads ${genes.rows.length} of them`,
      body: (
        <>
          <p>It keeps the genes whose activity differs most between the six types. During testing, they are chosen from the training patients only.</p>
          <p className="tour-small">Among them: {genes.examples.slice(0, 8).join(", ")}.</p>
        </>
      ),
      field: () => scenes.beams(sample.values, genes.rows),
      view: { mood: "abyss", layout: "bottom", size: [3.0, 1.75], pitch: 0.34, yaw: -0.32, sway: 0.3 },
      travel: "swirl",
      stray: 0.12,
    },
    {
      id: "pipeline",
      name: "Inside",
      title: "What happens inside",
      body: (
        <>
          <p>A sample passes through {tunnel.stages.length} stages, in order. Only a few genes get past the selection.</p>
          <p>Out comes one of six labels. The model gives no probability.</p>
        </>
      ),
      field: () => scenes.tunnel(tunnel.stages, tunnel.squeeze, share),
      labels: tunnelLabels,
      view: { mood: "ocean", layout: "top", size: [3.4, 1.65], yaw: -0.4, pitch: 0.1, sway: 0.16, target: [-0.05, 0, 0] },
      travel: "vortex",
      stray: 0.6,
    },
    {
      id: "patients",
      name: "Patients",
      title: `${points.length} patients, placed by similarity`,
      body: (
        <p>
          Patients with similar gene activity sit close together. This map uses the {cohort.meta.n_genes_used.toLocaleString("en")} most variable genes. It is a picture of the data, not the model.
        </p>
      ),
      field: () => scenes.patients(points, "pca", () => ({ color: "#a99dff", alpha: 0.34, size: 3 })),
      view: { mood: "space", layout: "right", size: [2.5, 2.5], sway: 0.8, pitch: 0.14, glow: 0.55 },
      travel: "burst",
      stray: 0.55,
    },
    {
      id: "subtypes",
      name: "Subtypes",
      title: "Six types, very uneven in number",
      body: (
        <ul className="tour-legend">
          {cohort.subtypes.map((s) => (
            <li key={s.code}>
              <i style={{ background: SUBTYPE_COLORS[s.code] }} />
              <strong>{s.code}</strong>
              <span>{SUBTYPE_NAMES[s.code]}</span>
              <b>{s.count}</b>
            </li>
          ))}
        </ul>
      ),
      field: () => scenes.orbs(points),
      labels: atOrbs,
      view: { mood: "pearl", layout: "left", size: [3.3, 2.35], sway: 0.4, pitch: 0.1, glow: 0.8 },
      travel: "vortex",
      stray: 0.55,
    },
    {
      id: "overlap",
      name: "Overlap",
      title: "Two of them look alike",
      body: <p>MFS and UPS stay mixed together, even in a view that groups similar patients. Expect a model to confuse them.</p>,
      field: () =>
        scenes.patients(points, "tsne", (p) => {
          const on = p.subtype === "MFS" || p.subtype === "UPS";
          return { color: SUBTYPE_COLORS[p.subtype], alpha: on ? 0.56 : 0.06, size: on ? 3.2 : 2.4 };
        }),
      labels: atCentroids("tsne", ["MFS", "UPS"]),
      view: { mood: "plum", layout: "bottom", size: [1.7, 1.5], target: midway, sway: 0.5, glow: 0.35 },
      travel: "swirl",
      stray: 0.5,
    },
    {
      id: "folds",
      name: "Testing",
      title: "Tested only on patients it never saw",
      body: (
        <>
          <p>The patients are split into five groups. The model learns from four of them and is tested on the one left out. Each group takes a turn, and the whole thing runs three times.</p>
          <p className="tour-stat">
            Group {fold} of 5: <strong>{held}</strong> patients hidden
          </p>
        </>
      ),
      field: () => scenes.folds(points, fold),
      labels: [
        { key: "model", text: "Model learns", color: "#ffd9ea", position: [0, -0.44, 0] },
        { key: `hidden-${fold}`, text: "Hidden", color: "#ff6fae", position: [hiddenAt[0], hiddenAt[1] + 0.47, 0], delay: 0.9 },
      ],
      view: { mood: "aurora", layout: "right", size: [3.55, 2.9], sway: 0.35, pitch: 0.16, glow: 0.7 },
      travel: "swirl",
      stray: 0.12,
      duration: 1.5,
    },
    {
      id: "mistakes",
      name: "Mistakes",
      title: "Where it gets it wrong",
      body: (
        <>
          <p>
            Each stream shows how often one type was mistaken for another, pooled — individual outcomes stay private. In the first of three test runs, pipeline {loaded} missed <strong>{wrong}</strong> of{" "}
            {points.length}.
          </p>
          <p className="tour-stat">
            MFS is the weak spot: found <strong>{mfs.matrix[mfsIndex][mfsIndex]}</strong> of {mfs.perClass.MFS.support}
          </p>
        </>
      ),
      field: () => scenes.confusion(points, repeatMatrix, results.labels),
      labels: atOrbs,
      view: { mood: "pearl", layout: "left", size: [3.3, 2.35], sway: 0.5, pitch: 0.12, glow: 0.8 },
      travel: "wave",
      stray: 0.5,
    },
    {
      id: "compare",
      name: "Compared",
      title: `${results.pipelines.length} setups, compared`,
      body: (
        <>
          <p>Each column is one setup's average score. The pink one is the model loaded here.</p>
          <p>
            Of {planned.length} comparisons planned in advance, <strong>{concluded}</strong> reached a conclusion. Small gaps between columns mean little.
          </p>
        </>
      ),
      field: () => scenes.bars(results.pipelines, loaded, meta),
      labels: barLabels,
      view: { mood: "ocean", layout: "top", size: [3.15, 2.25], sway: 0.35, pitch: 0.1, glow: 0.85 },
      travel: "wave",
      stray: 0.8,
    },
    {
      id: "score",
      name: "Score",
      title: "The score we quote",
      body: (
        <>
          <p>
            Macro-F1 runs from 0 to 1 and counts all six types equally. It is not percent correct. This figure, {score} ± {results.metaSelect.sd.toFixed(4)}, measures the whole procedure of choosing and
            training a model on unseen patients.
          </p>
          <p className="tour-small">
            The best single pipeline, {best.id}, scored {best.macroF1.toFixed(4)}. We do not quote it, because it was picked after seeing the results.
          </p>
        </>
      ),
      field: () => scenes.words(score),
      view: { mood: "dawn", layout: "bottom", size: [3.1, 1.35], sway: 0.22, glow: 0.65 },
      travel: "swirl",
      stray: 1.15,
      duration: 3,
    },
    {
      id: "try",
      name: "Try it",
      title: "Now try it on a file",
      body: (
        <>
          <p>Upload gene values and get a subtype label, with how often that label was right in testing. For research only, never for diagnosis.</p>
          <p className="tour-actions">
            <Link to="/predict" className="tour-button solid">
              Open Predict
            </Link>
            <Link to="/results" className="tour-button">
              See all results
            </Link>
          </p>
        </>
      ),
      field: scenes.galaxy,
      view: { mood: "space", layout: "top", size: [3.0, 1.75], pitch: 0.58 },
      travel: "vortex",
      stray: 0.9,
    },
  ];
  return steps.filter((s): s is Step => Boolean(s));
}

/** The title arrives letter by letter out of a blur; the rest follows. */
function Caption({ step, reducedMotion, late }: { step: Step; reducedMotion: boolean; late: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (reducedMotion || !title.current) return;
    let split: SplitText | undefined;
    const context = gsap.context(() => {
      split = new SplitText(title.current, { type: "words,chars" });
      // Wait longer when the screen turns from dark to light or back, so dark words never sit on dark.
      const wait = late ? 0.95 : 0.45;
      gsap.from(split.chars, { opacity: 0, y: 44, rotateX: -75, filter: "blur(5px)", transformOrigin: "50% 100%", duration: 1, stagger: 0.018, ease: "power3.out", delay: wait });
      const side = { left: { x: -32 }, right: { x: 32 }, top: { y: -24 }, bottom: { y: 24 } }[step.view.layout];
      gsap.from(".tour-body > *", { opacity: 0, ...side, filter: "blur(4px)", duration: 0.9, stagger: 0.14, ease: "power2.out", delay: wait + 0.55, clearProps: "filter" });
    }, root);
    return () => {
      context.revert();
      split?.revert();
    };
    // A caption is remounted for every step, so its layout and timing never change while shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion]);
  return (
    <div className={`tour-caption at-${step.view.layout}`} ref={root} aria-live="polite">
      <h1 ref={title}>{step.title}</h1>
      <div className="tour-body">{step.body}</div>
    </div>
  );
}

/** True after the mouse has rested, so the controls can fade out of the way. */
function useIdle() {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    let timer = window.setTimeout(() => setIdle(true), IDLE_MS);
    const wake = () => {
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), IDLE_MS);
    };
    window.addEventListener("pointermove", wake);
    window.addEventListener("pointerdown", wake);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("pointerdown", wake);
    };
  }, []);
  return idle;
}

function Show({ cohort, results, sample }: { cohort: Cohort; results: Results; sample: Sample }) {
  const reducedMotion = usePrefersReducedMotion();
  const navigate = useNavigate();
  const root = useRef<HTMLDivElement>(null);
  const idle = useIdle();
  const [index, setIndex] = useState(0);
  const [fold, setFold] = useState(1);
  const [auto, setAuto] = useState(false);
  const steps = useMemo(() => buildSteps(cohort, results, sample, fold), [cohort, results, sample, fold]);
  const count = steps.length;
  const step = steps[Math.min(index, count - 1)];
  const go = useCallback((to: number) => setIndex(Math.max(0, Math.min(count - 1, to))), [count]);

  // The particle targets only change with the step, or with the hidden group in the testing step.
  const foldKey = step.id === "folds" ? fold : 0;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const field = useMemo(() => step.field(), [step.id, foldKey]);

  // Did this step change between a dark and a light backdrop?
  const light = isLight(step.view.mood);
  const before = useRef(light);
  const flipped = useRef(false);
  const shown = useRef(step.id);
  if (shown.current !== step.id) {
    flipped.current = before.current !== light;
    before.current = light;
    shown.current = step.id;
  }

  // The presentation fades in.
  useLayoutEffect(() => {
    if (reducedMotion) return;
    const context = gsap.context(() => {
      gsap.from(root.current, { opacity: 0, duration: 1.4, ease: "power1.out", clearProps: "opacity" });
    });
    return () => context.revert();
  }, [reducedMotion]);

  useEffect(() => {
    if (step.id !== "folds") {
      setFold(1);
      return;
    }
    const timer = window.setInterval(() => setFold((f) => (f % 5) + 1), FOLD_SECONDS * 1000);
    return () => window.clearInterval(timer);
  }, [step.id]);

  useEffect(() => {
    if (!auto) return;
    if (index >= count - 1) {
      setAuto(false);
      return;
    }
    const seconds = step.id === "folds" ? FOLD_SECONDS * 5 + 1 : AUTO_SECONDS;
    const timer = window.setTimeout(() => go(index + 1), seconds * 1000);
    return () => window.clearTimeout(timer);
  }, [auto, index, count, step.id, go]);

  const fullScreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const onControl = e.target instanceof HTMLElement && e.target.closest("button, a");
      const key = e.key.toLowerCase();
      if (e.key === "ArrowRight" || e.key === "PageDown" || (!onControl && (e.key === " " || e.key === "Enter"))) go(index + 1);
      else if (e.key === "ArrowLeft" || e.key === "PageUp") go(index - 1);
      else if (e.key === "Home") go(0);
      else if (e.key === "End") go(count - 1);
      else if (key === "a") setAuto((v) => !v);
      else if (key === "f") fullScreen();
      else if (e.key === "Escape" && !document.fullscreenElement) navigate("/");
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, index, count, navigate, fullScreen]);

  return (
    <div className={`tour ${isLight(step.view.mood) ? "theme-light" : "theme-dark"}${idle ? " idle" : ""}`} ref={root}>
      <div className="tour-canvas">
        <ParticleStage
          stepKey={step.id}
          field={field}
          labels={step.labels ?? []}
          view={step.view}
          travel={step.travel}
          stray={step.stray}
          duration={step.duration ?? 2.5}
          reducedMotion={reducedMotion}
        />
      </div>

      <Caption key={step.id} step={step} reducedMotion={reducedMotion} late={flipped.current} />

      {/* Hidden until the pointer reaches the bottom edge. Everything else is on the keyboard. */}
      <nav className="tour-timeline" aria-label="Presentation">
        <ol>
          {steps.map((s, i) => (
            <li key={s.id}>
              <button
                type="button"
                aria-current={i === index ? "step" : undefined}
                className={i <= index ? "seen" : ""}
                onClick={(e) => {
                  go(i);
                  // After a mouse click, give up the focus so the timeline can hide again.
                  if (e.detail > 0) e.currentTarget.blur();
                }}
                title={s.name}
              >
                <span>{s.name}</span>
              </button>
            </li>
          ))}
        </ol>
      </nav>
    </div>
  );
}

export function Tour() {
  const cohort = useCohort();
  const results = useResults();
  const sample = useSample();
  const failed = cohort.status === "error" || results.status === "down" || sample === "down";
  if (cohort.status === "ready" && results.status === "ready" && sample && sample !== "down")
    return <Show cohort={cohort.cohort} results={results.data} sample={sample} />;
  return (
    <div className="tour tour-wait">
      {failed ? <p role="alert">{cohort.status === "error" ? cohort.message : SERVICE_DOWN}</p> : <p>Loading the presentation…</p>}
      {failed && (
        <Link to="/" className="tour-button">
          Back to the site
        </Link>
      )}
    </div>
  );
}
