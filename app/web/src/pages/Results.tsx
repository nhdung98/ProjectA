import { useState } from "react";
import { SERVICE_DOWN, useResults } from "../lib/api";
import type { PipelineScore, RepeatChoice, Results as Data } from "../lib/api";
import { SUBTYPE_COLORS, SUBTYPE_NAMES } from "../lib/subtypes";

const AXIS_MAX = 0.9;
const TICKS = [0, 0.2, 0.4, 0.6, 0.8];
const LEFT = 232;
const RIGHT = 64;
const WIDTH = 760;
const ROW = 32;
const BAR = 18;
const TOP = 34;

const isFloor = (p: PipelineScore) => p.role === "floor";
const AFTER_THE_FACT = "Highest score, but only known to be best after seeing the results.";

function MacroF1Chart({ data }: { data: Data }) {
  const [tip, setTip] = useState<{ p: PipelineScore; x: number; y: number } | null>(null);
  const rows = data.pipelines;
  const height = TOP + rows.length * ROW + 30;
  const x = (v: number) => LEFT + (v / AXIS_MAX) * (WIDTH - LEFT - RIGHT);
  const meta = data.metaSelect.mean;

  const describe = (p: PipelineScore) =>
    `${p.id} ${p.name}, ${p.role}, macro-F1 ${p.macroF1.toFixed(4)}, standard deviation ${p.sd.toFixed(4)}${p.id === rows[0].id ? `. ${AFTER_THE_FACT}` : ""}`;

  return (
    <figure style={{ margin: 0, position: "relative" }}>
      <svg
        className="chart"
        viewBox={`0 0 ${WIDTH} ${height}`}
        role="img"
        aria-label={`Bar chart of mean macro-F1 for ${rows.length} configurations. Highest is ${rows[0].id} at ${rows[0].macroF1.toFixed(4)}. META-SELECT is ${meta.toFixed(4)}.`}
      >
        {TICKS.map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={TOP - 8} y2={height - 28} stroke="#e4e0f0" strokeWidth={1} />
            <text className="muted" x={x(t)} y={height - 10} fontSize={12} textAnchor="middle">
              {t.toFixed(1)}
            </text>
          </g>
        ))}

        {rows.map((p, i) => {
          const y = TOP + i * ROW;
          const w = x(p.macroF1) - x(0);
          const color = isFloor(p) ? "#b9b5cf" : "#4a3fa6";
          return (
            <g
              key={p.id}
              tabIndex={0}
              role="listitem"
              aria-label={describe(p)}
              onMouseEnter={() => setTip({ p, x: x(p.macroF1), y })}
              onMouseLeave={() => setTip(null)}
              onFocus={() => setTip({ p, x: x(p.macroF1), y })}
              onBlur={() => setTip(null)}
              style={{ outline: "none" }}
            >
              <rect x={0} y={y - 3} width={WIDTH} height={ROW} fill="transparent" />
              <text x={LEFT - 12} y={y + BAR / 2 + 4} fontSize={13} textAnchor="end">
                <tspan fontWeight={600}>{p.id}</tspan>
                <tspan className="muted"> {p.name}</tspan>
              </text>
              {/* 4px rounded data end, square at the baseline */}
              <path
                d={`M ${x(0)} ${y} H ${x(0) + w - 4} a 4 4 0 0 1 4 4 V ${y + BAR - 4} a 4 4 0 0 1 -4 4 H ${x(0)} Z`}
                fill={color}
              />
              {/* SD across the three repeats */}
              <path
                d={`M ${x(p.macroF1 - p.sd)} ${y + BAR / 2} H ${x(p.macroF1 + p.sd)} M ${x(p.macroF1 - p.sd)} ${y + 5} v ${BAR - 10} M ${x(p.macroF1 + p.sd)} ${y + 5} v ${BAR - 10}`}
                stroke="#1d1a3b"
                strokeWidth={1.5}
                fill="none"
              />
            </g>
          );
        })}

        {/* META-SELECT reference line */}
        <line x1={x(meta)} x2={x(meta)} y1={TOP - 12} y2={height - 28} stroke="#b8305f" strokeWidth={2} strokeLinecap="round" />
        <text x={x(meta)} y={TOP - 18} fontSize={12} fontWeight={600} textAnchor="middle" style={{ fill: "#b8305f" }}>
          META-SELECT {meta.toFixed(4)}
        </text>

        {/* Value labels sit above the reference line; the halo keeps them readable where they cross it. */}
        {rows.map((p, i) => (
          <text
            key={p.id}
            x={x(p.macroF1 + p.sd) + 8}
            y={TOP + i * ROW + BAR / 2 + 4}
            fontSize={12.5}
            fontWeight={500}
            pointerEvents="none"
            stroke="#f4f2f8"
            strokeWidth={4}
            strokeLinejoin="round"
            paintOrder="stroke"
          >
            {p.macroF1.toFixed(4)}
          </text>
        ))}
      </svg>

      {tip && (
        <div
          role="status"
          style={{
            position: "absolute",
            left: `${(Math.min(tip.x + 18, WIDTH - 220) / WIDTH) * 100}%`,
            top: `${((tip.y + 26) / height) * 100}%`,
            maxWidth: "15rem",
            padding: "0.55rem 0.75rem",
            borderRadius: "0.55rem",
            background: "#1d1a3b",
            color: "#fff",
            fontSize: "0.82rem",
            lineHeight: 1.4,
            pointerEvents: "none",
            boxShadow: "0 6px 18px rgba(14,10,34,.25)",
          }}
        >
          <strong>
            {tip.p.id} {tip.p.name}
          </strong>
          <div>{tip.p.role}</div>
          <div>Macro-F1 {tip.p.macroF1.toFixed(4)}</div>
          <div>SD across repeats {tip.p.sd.toFixed(4)}</div>
          {tip.p.id === rows[0].id && <div style={{ marginTop: 4, color: "#e5e0ff" }}>{AFTER_THE_FACT}</div>}
        </div>
      )}
    </figure>
  );
}

function SelectionCounts({ data }: { data: Data }) {
  const counts = Object.entries(data.metaSelect.frequency).sort((a, b) => b[1] - a[1]);
  const max = Math.max(...counts.map(([, n]) => n));
  return (
    <ul style={{ listStyle: "none", margin: "0.75rem 0 0", padding: 0, display: "grid", gap: "0.5rem", maxWidth: "34rem" }}>
      {counts.map(([id, n]) => {
        const name = data.pipelines.find((p) => p.id === id)?.name ?? "";
        return (
          <li key={id} style={{ display: "grid", gridTemplateColumns: "13rem 1fr 3.5rem", alignItems: "center", gap: "0.75rem" }}>
            <span>
              <strong>{id}</strong> <span style={{ color: "var(--ink-2)" }}>{name}</span>
            </span>
            <span style={{ display: "block", height: 14, width: `${(n / max) * 100}%`, background: "#4a3fa6", borderRadius: "0 4px 4px 0", minWidth: 6 }} />
            <span style={{ fontVariantNumeric: "tabular-nums" }}>
              {n} of {data.metaSelect.outerFolds}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const REPEATS: { value: RepeatChoice; label: string }[] = [
  { value: "1", label: "Repeat 1" },
  { value: "2", label: "Repeat 2" },
  { value: "3", label: "Repeat 3" },
  { value: "all", label: "All three" },
];

function ConfusionSection({ data }: { data: Data }) {
  const [pipeline, setPipeline] = useState(data.loadedPipeline);
  const [repeat, setRepeat] = useState<RepeatChoice>("1");
  const labels = data.labels;
  const { matrix, perClass } = data.confusion[pipeline][repeat];
  const rowTotals = matrix.map((row) => row.reduce((a, b) => a + b, 0));
  const predicted = labels.map((_, j) => matrix.reduce((a, row) => a + row[j], 0));

  let worst = { from: 0, to: 0, n: 0 };
  matrix.forEach((row, i) => row.forEach((n, j) => i !== j && n > worst.n && (worst = { from: i, to: j, n })));
  const single = repeat !== "all";

  return (
    <>
      <div className="toolbar" style={{ margin: "1.25rem 0 0.75rem" }}>
        <div className="field">
          <label htmlFor="cm-pl">Pipeline</label>
          <select id="cm-pl" value={pipeline} onChange={(e) => setPipeline(e.target.value)}>
            {data.pipelines.map((p) => (
              <option key={p.id} value={p.id}>
                {p.id} {p.name}
                {p.id === data.loadedPipeline ? " (loaded model)" : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <span className="label" id="cm-rep">Predictions</span>
          <div className="segmented light" role="group" aria-labelledby="cm-rep">
            {REPEATS.map((r) => (
              <button key={r.value} type="button" aria-pressed={repeat === r.value} onClick={() => setRepeat(r.value)}>
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="table-wrap">
        <table className="confusion">
          <caption className="visually-hidden">Confusion matrix. Rows are the true subtype, columns the predicted subtype.</caption>
          <thead>
            <tr>
              <th scope="col" className="corner">True ↓ &nbsp; Predicted →</th>
              {labels.map((s) => (
                <th key={s} scope="col" className="num">
                  <i className="dot" style={{ background: SUBTYPE_COLORS[s] }} /> {s}
                </th>
              ))}
              <th scope="col" className="num">{single ? "Patients" : "Total"}</th>
            </tr>
          </thead>
          <tbody>
            {labels.map((s, i) => (
              <tr key={s}>
                <th scope="row">
                  <i className="dot" style={{ background: SUBTYPE_COLORS[s] }} /> {s}
                </th>
                {matrix[i].map((n, j) => {
                  const f = rowTotals[i] ? n / rowTotals[i] : 0;
                  return (
                    <td
                      key={j}
                      className={`cell${i === j ? " diag" : ""}`}
                      style={{ background: `rgba(74, 63, 166, ${n === 0 ? 0 : 0.1 + 0.82 * f})`, color: f > 0.45 ? "#fff" : "var(--ink)" }}
                      title={`${n} of ${rowTotals[i]} true ${s} predicted as ${labels[j]}`}
                    >
                      {n}
                    </td>
                  );
                })}
                <td className="num total">{rowTotals[i]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="prose" style={{ marginTop: "0.75rem" }}>
        {worst.n > 0 && (
          <>
            The largest confusion here: <strong>{labels[worst.from]}</strong> predicted as <strong>{labels[worst.to]}</strong> {worst.n} times.
          </>
        )}
        {!single && " Pooled counts include three predictions per patient."}
      </p>

      <div className="table-wrap" style={{ marginTop: "1.25rem" }}>
        <table>
          <caption className="visually-hidden">Precision and recall by subtype</caption>
          <thead>
            <tr>
              <th>Subtype</th>
              <th className="num">{single ? "Patients" : "Predictions"}</th>
              <th className="num">Precision</th>
              <th>Recall{single ? ", with 95% interval" : ""}</th>
            </tr>
          </thead>
          <tbody>
            {labels.map((label, j) => {
              const s = perClass[label];
              const interval = s.low !== undefined && s.high !== undefined ? { low: s.low, high: s.high } : null;
              return (
                <tr key={label}>
                  <td>
                    <i className="dot" style={{ background: SUBTYPE_COLORS[label] }} /> <strong>{label}</strong> <span style={{ color: "var(--ink-2)" }}>{SUBTYPE_NAMES[label]}</span>
                  </td>
                  <td className="num">{s.support}</td>
                  <td className="num">{predicted[j] ? s.precision.toFixed(2) : "never predicted"}</td>
                  <td>
                    <div className="recall">
                      <div className="recall-track" role="img" aria-label={`Recall ${s.recall.toFixed(2)}${interval ? `, interval ${interval.low.toFixed(2)} to ${interval.high.toFixed(2)}` : ""}`}>
                        <div className="recall-fill" style={{ width: `${s.recall * 100}%` }} />
                        {interval && <div className="recall-ci" style={{ left: `${interval.low * 100}%`, width: `${(interval.high - interval.low) * 100}%` }} />}
                      </div>
                      <span className="recall-value">
                        {s.recall.toFixed(2)}
                        {interval && <span className="ci"> ({interval.low.toFixed(2)} to {interval.high.toFixed(2)})</span>}
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {single ? (
        <p className="prose" style={{ marginTop: "0.6rem", color: "var(--ink-2)", fontSize: "0.88rem" }}>
          MPNST has {perClass.MPNST.support} patients, so its interval is wide. The data cannot say much more than that.
        </p>
      ) : (
        <p className="prose" style={{ marginTop: "0.6rem", color: "var(--ink-2)", fontSize: "0.88rem" }}>
          Intervals need one prediction per patient, so they are hidden when the repeats are pooled.
        </p>
      )}
    </>
  );
}

function ComparisonSection({ data }: { data: Data }) {
  const [rope, setRope] = useState(data.rope);
  const rows = data.comparisons.filter((c) => c.rope === rope);
  const conclusive = rows.filter((r) => r.decided).length;
  const signed = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(3)}`;
  return (
    <>
      <div className="toolbar" style={{ margin: "1.25rem 0 0.75rem" }}>
        <div className="field">
          <span className="label" id="rope-l">Region of practical equivalence</span>
          <div className="segmented light" role="group" aria-labelledby="rope-l">
            {[data.rope, data.ropeSensitivity].map((v) => (
              <button key={v} type="button" aria-pressed={rope === v} onClick={() => setRope(v)}>
                ±{v}
              </button>
            ))}
          </div>
        </div>
        <p style={{ color: "var(--ink-2)", fontSize: "0.9rem" }}>
          {conclusive} of {rows.length} conclusive at ±{rope}.
        </p>
      </div>
      <div className="table-wrap">
        <table>
          <caption className="visually-hidden">The registered comparisons</caption>
          <thead>
            <tr>
              <th>Comparison</th>
              <th>What changes</th>
              <th className="num">Mean fold difference</th>
              <th>Worse, equivalent, better</th>
              <th>Verdict</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.from + r.to} className={r.decided ? "decided" : ""}>
                <td style={{ whiteSpace: "nowrap" }}>
                  <strong>{r.from}</strong> to <strong>{r.to}</strong>
                </td>
                <td>{r.change}</td>
                <td className="num">{signed(r.meanDifference)}</td>
                <td>
                  <div className="prob" role="img" aria-label={`Worse ${r.worse.toFixed(2)}, equivalent ${r.equivalent.toFixed(2)}, better ${r.better.toFixed(2)}`}>
                    <i style={{ flex: r.worse, background: "#b8305f" }} />
                    <i style={{ flex: r.equivalent, background: "#b9b5cf" }} />
                    <i style={{ flex: r.better, background: "#4a3fa6" }} />
                  </div>
                  <div className="prob-n">
                    {r.worse.toFixed(2)} / {r.equivalent.toFixed(2)} / {r.better.toFixed(2)}
                  </div>
                </td>
                <td>{r.decided ? <strong>{`${r.to} is ${r.region}`}</strong> : `Inconclusive, leans ${r.region}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="prose" style={{ marginTop: "0.6rem", color: "var(--ink-2)", fontSize: "0.88rem" }}>
        Segments are the probability that the second pipeline is worse (rose), equivalent (grey) or better (indigo). A verdict needs one of them to reach {data.decisionProbability}.
      </p>
    </>
  );
}

function Report({ data }: { data: Data }) {
  const [table, setTable] = useState(false);
  const best = data.pipelines[0];
  const main = data.comparisons.filter((c) => c.rope === data.rope);
  const decided = main.filter((c) => c.decided);
  const [rule, loose] = data.selection;
  const { MFS, SS, MPNST } = data.recall;
  return (
    <>
      {!data.reviewed && (
        <div className="callout quiet" role="note">
          <strong>Not yet reviewed by the team.</strong> Computed by the team's analysis code from the submitted Round B results, in a local run.
        </div>
      )}

      <h2>Macro-F1 by configuration</h2>
      <div className="stats">
        <div>
          <div className="value">{data.metaSelect.mean.toFixed(4)}</div>
          <div className="label">META-SELECT, SD {data.metaSelect.sd.toFixed(4)}. The headline number.</div>
        </div>
        <div>
          <div className="value">{best.macroF1.toFixed(4)}</div>
          <div className="label">Best single pipeline, {best.id}. Not the headline, because it was chosen after the fact.</div>
        </div>
      </div>

      <p style={{ margin: "1rem 0 0.5rem" }}>
        <button type="button" className="ghost" aria-pressed={table} onClick={() => setTable((t) => !t)}>
          {table ? "Show chart" : "Show as table"}
        </button>
      </p>

      {table ? (
        <div className="table-wrap">
          <table>
            <caption className="visually-hidden">Mean macro-F1 by configuration</caption>
            <thead>
              <tr>
                <th>Pipeline</th>
                <th>Name</th>
                <th>Role</th>
                <th className="num">Macro-F1</th>
                <th className="num">SD</th>
              </tr>
            </thead>
            <tbody>
              {data.pipelines.map((p) => (
                <tr key={p.id}>
                  <td>{p.id}</td>
                  <td>{p.name}</td>
                  <td>{p.role}</td>
                  <td className="num">{p.macroF1.toFixed(4)}</td>
                  <td className="num">{p.sd.toFixed(4)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div role="list" aria-label="Macro-F1 by configuration">
          <MacroF1Chart data={data} />
        </div>
      )}
      <p className="prose" style={{ color: "var(--ink-2)", fontSize: "0.85rem", marginTop: "0.5rem" }}>
        Grey bars are dummy classifiers that set the floor. Whiskers show the standard deviation across the 3 repeats; they are not confidence intervals.
      </p>

      <h2>Which pipelines can we tell apart?</h2>
      <div className="prose">
        <p>
          {main.length} comparisons were registered before Round B, using a region of practical equivalence of ±{data.rope} and a {data.decisionProbability} decision threshold.{" "}
          <strong>
            {decided.length} of {main.length} reached a conclusion.
          </strong>{" "}
          {decided.map((c) => `${c.to} is ${c.region} than ${c.from}, probability ${(c[c.region] * 100).toFixed(1)}%.`).join(" ")}
        </p>
        <p style={{ marginTop: "0.75rem" }}>Most of the ranking above is therefore not proven.</p>
      </div>
      <ComparisonSection data={data} />

      <h2>Which pipeline goes into the app?</h2>
      <div className="prose">
        <p>
          The registered rule picks the simplest pipeline that the data cannot show to be worse than the top scorer, {rule.top}. At ±{rule.rope} that is <strong>{rule.chosen}</strong>
          {rule.chosen === data.loadedPipeline ? ", the loaded model" : ""}. At ±{loose.rope} it is {loose.chosen}. The team's decision: the app ships {data.loadedPipeline}.
        </p>
      </div>

      <h2>Which pipeline did META-SELECT choose?</h2>
      <div className="prose">
        <p>Inside each of the {data.metaSelect.outerFolds} outer folds, the procedure picked a pipeline using only that fold's training patients.</p>
      </div>
      <SelectionCounts data={data} />

      <h2>Where it falls short</h2>
      <ul className="prose" style={{ paddingLeft: "1.1rem", margin: 0 }}>
        <li style={{ marginBottom: "0.4rem" }}>
          MFS recall is between {MFS.min.toFixed(2)} and {MFS.max.toFixed(2)} across {MFS.pipelines} pipelines, and the lowest of the six subtypes in {MFS.lowestIn === MFS.pipelines ? "every one" : `${MFS.lowestIn} of them`}.
        </li>
        <li style={{ marginBottom: "0.4rem" }}>
          SS recall is between {SS.min.toFixed(2)} and {SS.max.toFixed(2)}.
        </li>
        <li style={{ marginBottom: "0.4rem" }}>
          MPNST has {MPNST.support} patients, so one prediction moves its recall by about {(1 / MPNST.support).toFixed(2)}.
        </li>
      </ul>

      <h2>Where the model errs</h2>
      <div className="prose">
        <p>Each patient is predicted once per repeat by a model that never saw them. Pick a pipeline to see which subtypes it mixes up.</p>
      </div>
      <ConfusionSection data={data} />
    </>
  );
}

export function Results() {
  const state = useResults();
  return (
    <div className="page">
      <header>
        <h1>How well does it work?</h1>
        <p className="lead">
          Mean macro-F1 over three repeats of nested cross-validation (5 outer folds, 254 patients). Every score comes from patients the model never saw during training or tuning.
        </p>
      </header>
      {state.status === "loading" && <p>Loading results…</p>}
      {state.status === "down" && (
        <p className="empty-state" role="alert">
          {SERVICE_DOWN}
        </p>
      )}
      {state.status === "ready" && <Report data={state.data} />}
    </div>
  );
}
