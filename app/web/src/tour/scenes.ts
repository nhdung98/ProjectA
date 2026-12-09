/**
 * Where each of the 20,531 particles goes in each step of the presentation. One particle stands for
 * one gene row; in the patient steps the particles are shared out so every patient gets a cluster.
 * Values, folds, predictions, scores and pipeline stages all come from the project's data. The
 * shapes (helix, rings, orbs, tunnel) are only ways of laying those things out.
 */
import type { CohortPoint, LayoutKey } from "../lib/cohort";
import { SUBTYPES, SUBTYPE_COLORS } from "../lib/subtypes";
import type { Subtype } from "../lib/subtypes";

export const N = 20531;
const SPREAD = 1.35;
const TAU = Math.PI * 2;

/** How a particle keeps moving once it has arrived. */
export const MOTION = {
  still: 0,
  /** Travels along an arc from its position to `end`, again and again. */
  stream: 1,
  /** Flows through the model tunnel and leaves towards `end`. */
  funnel: 2,
  /** Climbs from its position to `end`. */
  rise: 3,
  /** Circles the vertical axis through `end`. */
  orbit: 4,
  /** Turns in the screen plane, faster near the centre. */
  wheel: 5,
  /** Ripples up and down. */
  ripple: 6,
} as const;

export interface Field {
  position: Float32Array;
  color: Float32Array;
  /** Pairs of (point size in px, opacity). */
  look: Float32Array;
  end: Float32Array;
  motion: Uint8Array;
  /** Where along the tunnel (0 to 1) most particles are filtered out. */
  squeeze: number | null;
}

type RGB = [number, number, number];
type Vec = [number, number, number];
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as RGB;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Four fixed random numbers per particle, so a step looks the same every time. */
export const RANDOM = (() => {
  const next = seeded(20531);
  return Float32Array.from({ length: N * 4 }, next);
})();

function empty(): Field {
  return {
    position: new Float32Array(N * 3),
    color: new Float32Array(N * 3),
    look: new Float32Array(N * 2),
    end: new Float32Array(N * 3),
    motion: new Uint8Array(N),
    squeeze: null,
  };
}

function put(f: Field, i: number, p: Vec, c: RGB, size: number, alpha: number, motion: number = MOTION.still, end?: Vec) {
  f.position.set(p, i * 3);
  f.color.set(c, i * 3);
  f.look[i * 2] = size;
  f.look[i * 2 + 1] = alpha;
  f.motion[i] = motion;
  if (end) f.end.set(end, i * 3);
}

/** A point inside a ball, from three random numbers. */
function ball(i: number, radius: number): Vec {
  const u = RANDOM[i * 4] * 2 - 1;
  const a = RANDOM[i * 4 + 1] * TAU;
  const r = radius * Math.cbrt(RANDOM[i * 4 + 2]);
  const s = Math.sqrt(1 - u * u);
  return [r * s * Math.cos(a), r * s * Math.sin(a), r * u];
}

const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

// ---------------------------------------------------------------- motion

export const TUNNEL_PLAIN: RGB = rgb("#8f86e8");
const TUNNEL_START = -1.45;
const TUNNEL_LENGTH = 2.2;
export const tunnelX = (s: number) => TUNNEL_START + (Math.min(s, 0.8) / 0.8) * TUNNEL_LENGTH;
export const tunnelRadius = (s: number, squeeze: number | null) => {
  if (squeeze === null) return 0.55;
  if (s < squeeze - 0.08) return 0.62;
  if (s < squeeze + 0.04) return 0.62 + (0.13 - 0.62) * smooth(squeeze - 0.08, squeeze + 0.04, s);
  return 0.13 + 0.22 * smooth(squeeze + 0.08, 0.76, s);
};

/**
 * The live position of particle `i` at `time`. Writes x, y, z, an opacity factor and a colour
 * factor (0 = plain lavender, 1 = the particle's own colour) into `out`.
 */
export function targetAt(f: Field, i: number, time: number, out: Float32Array) {
  const j = i * 3;
  let x = f.position[j];
  let y = f.position[j + 1];
  let z = f.position[j + 2];
  let alpha = 1;
  let tint = 1;
  switch (f.motion[i]) {
    case MOTION.stream: {
      const s = (time * 0.22 + RANDOM[i * 4]) % 1;
      const mx = (x + f.end[j]) / 2;
      const my = (y + f.end[j + 1]) / 2 + 0.35;
      const mz = (z + f.end[j + 2]) / 2 + 0.25;
      const a = (1 - s) * (1 - s);
      const b = 2 * (1 - s) * s;
      const c = s * s;
      x = a * x + b * mx + c * f.end[j];
      y = a * y + b * my + c * f.end[j + 1];
      z = a * z + b * mz + c * f.end[j + 2];
      alpha = smooth(0, 0.1, s) * (1 - smooth(0.85, 1, s));
      break;
    }
    case MOTION.funnel: {
      const s = (time * 0.07 + RANDOM[i * 4]) % 1;
      const along = Math.min(s, 0.8);
      const angle = RANDOM[i * 4 + 1] * TAU + along * 8 + time * 0.25;
      const r = tunnelRadius(along, f.squeeze) * Math.sqrt(RANDOM[i * 4 + 2]);
      x = tunnelX(along);
      y = Math.cos(angle) * r;
      z = Math.sin(angle) * r;
      if (s > 0.8) {
        const t = (s - 0.8) / 0.2;
        const a = (1 - t) * (1 - t);
        const b = 2 * (1 - t) * t;
        const c = t * t;
        x = a * x + b * (x + 0.35) + c * f.end[j];
        y = a * y + b * y * 0.4 + c * f.end[j + 1];
        z = a * z + b * z * 0.4 + c * f.end[j + 2];
      }
      alpha = smooth(0, 0.06, s) * (1 - smooth(0.95, 1, s));
      // Most particles stop at the selection stage: only a few genes are read.
      if (f.squeeze !== null && RANDOM[i * 4 + 3] > 0.16) alpha *= 1 - smooth(f.squeeze - 0.05, f.squeeze + 0.03, s);
      tint = smooth(0.7, 0.88, s);
      break;
    }
    case MOTION.rise: {
      const s = (time * 0.4 + RANDOM[i * 4]) % 1;
      x += (f.end[j] - x) * s;
      y += (f.end[j + 1] - y) * s;
      z += (f.end[j + 2] - z) * s;
      alpha = 0.25 + 0.75 * s;
      break;
    }
    case MOTION.orbit: {
      const a = time * 0.32;
      const dx = x - f.end[j];
      const dz = z - f.end[j + 2];
      x = f.end[j] + dx * Math.cos(a) - dz * Math.sin(a);
      z = f.end[j + 2] + dx * Math.sin(a) + dz * Math.cos(a);
      break;
    }
    case MOTION.wheel: {
      const a = time * (0.025 + 0.05 / (0.6 + Math.hypot(x, y)));
      const px = x;
      x = px * Math.cos(a) - y * Math.sin(a);
      y = px * Math.sin(a) + y * Math.cos(a);
      break;
    }
    case MOTION.ripple:
      y += 0.022 * Math.sin(time * 1.5 + x * 4.5 + z * 3.5);
      break;
  }
  out[0] = x;
  out[1] = y;
  out[2] = z;
  out[3] = alpha;
  out[4] = tint;
}

// ---------------------------------------------------------------- genes

export function helix(): Field {
  const f = empty();
  const pink = rgb("#ff6fae");
  const blue = rgb("#6f8bff");
  const pale = rgb("#e9e4ff");
  const turns = 2.6;
  for (let i = 0; i < N; i++) {
    const [a, b, c, d] = [RANDOM[i * 4], RANDOM[i * 4 + 1], RANDOM[i * 4 + 2], RANDOM[i * 4 + 3]];
    const rung = c > 0.78;
    const strand = c < 0.39 ? 0 : 1;
    const u = rung ? (Math.floor(a * 34) + 0.5) / 34 : a;
    const angle = u * TAU * turns;
    const y = (u - 0.5) * 2.7;
    const jitter = ball(i, rung ? 0.018 : 0.075);
    let p: Vec;
    let color: RGB;
    if (rung) {
      const v = b * 2 - 1;
      p = [Math.cos(angle) * 0.56 * v, y, Math.sin(angle) * 0.56 * v];
      color = mix(v > 0 ? pink : blue, pale, 1 - Math.abs(v));
    } else {
      const turn = angle + strand * Math.PI;
      p = [Math.cos(turn) * 0.58, y, Math.sin(turn) * 0.58];
      color = mix(strand ? blue : pink, pale, Math.pow(b, 4));
    }
    put(f, i, add(p, jitter), color, 2.4 + 6 * Math.pow(d, 6), rung ? 0.4 : 0.55, MOTION.orbit, [0, 0, 0]);
  }
  return f;
}

export function galaxy(): Field {
  const f = empty();
  const inner = rgb("#fff1e0");
  const middle = rgb("#e8508c");
  const outer = rgb("#5b6cff");
  for (let i = 0; i < N; i++) {
    const [a, b, c, d] = [RANDOM[i * 4], RANDOM[i * 4 + 1], RANDOM[i * 4 + 2], RANDOM[i * 4 + 3]];
    const r = 0.05 + Math.pow(a, 0.75) * 1.4;
    const angle = (Math.floor(b * 3) / 3) * TAU + r * 3.1 + Math.pow(c - 0.5, 3) * 7;
    const y = (d - 0.5) * 0.28 * Math.max(0.12, 1.5 - r);
    const t = r / 1.45;
    const color = t < 0.4 ? mix(inner, middle, t / 0.4) : mix(middle, outer, (t - 0.4) / 0.6);
    const bright = (b * 97.13) % 1;
    put(f, i, [r * Math.cos(angle), y, r * Math.sin(angle)], color, 2.2 + 6 * Math.pow(bright, 5), 0.55, MOTION.orbit, [0, 0, 0]);
  }
  return f;
}

function heat(v: number): RGB {
  const stops: [number, RGB][] = [[0, rgb("#4f49b8")], [0.3, rgb("#7d6bff")], [0.55, rgb("#ff5fa8")], [0.75, rgb("#ffa27a")], [1, rgb("#fff4d0")]];
  const k = Math.max(1, stops.findIndex(([s]) => s >= v));
  const [a, ca] = stops[k - 1];
  const [b, cb] = stops[k];
  return mix(ca, cb, Math.min(1, Math.max(0, (v - a) / (b - a))));
}

/** `values` is each gene's activity in one sample, scaled to 0..1. Most active genes sit in the centre. */
export function genePlate(values: Float32Array): Field {
  const f = empty();
  const order = Array.from({ length: N }, (_, i) => i).sort((a, b) => (values[b] ?? 0) - (values[a] ?? 0));
  order.forEach((i, place) => {
    const r = Math.sqrt((place + 0.5) / N) * 1.28;
    const a = place * 2.399963229728653;
    const v = values[i] ?? 0;
    const dome = Math.pow(Math.max(0, 1 - r / 1.28), 1.4) * 0.85;
    put(f, i, [r * Math.cos(a), r * Math.sin(a), dome + v * v * 0.2 - 0.2], heat(v), 3 + v * v * v * 8, 0.3 + v * 0.45, MOTION.wheel);
  });
  return f;
}

const COLUMNS = 151;
const ROWS = Math.ceil(N / COLUMNS);
const FLOOR = -0.5;
/** Gene i on a flat grid, in the order of the source file. */
const cell = (i: number): [number, number] => [((i % COLUMNS) / (COLUMNS - 1) - 0.5) * 2.6, (Math.floor(i / COLUMNS) / (ROWS - 1) - 0.5) * 1.9];

export function landscape(values: Float32Array): Field {
  const f = empty();
  for (let i = 0; i < N; i++) {
    const [x, z] = cell(i);
    const v = values[i] ?? 0;
    put(f, i, [x, FLOOR + Math.pow(v, 2.2) * 1.5, z], heat(Math.pow(v, 1.15)), 2.6 + v * v * 8, 0.28 + Math.pow(v, 1.5) * 0.65, MOTION.ripple);
  }
  return f;
}

/** The genes the model keeps rise out of the grid as columns of light. */
export function beams(values: Float32Array, rows: number[]): Field {
  const f = empty();
  const kept = new Set(rows);
  const spare: number[] = [];
  for (let i = 0; i < N; i++) {
    if (kept.has(i)) continue;
    spare.push(i);
    const [x, z] = cell(i);
    put(f, i, [x, FLOOR + (values[i] ?? 0) * 0.06, z], heat((values[i] ?? 0) * 0.5), 2.4, 0.16, MOTION.ripple);
  }
  const each = 44;
  rows.forEach((gene, k) => {
    const [x, z] = cell(gene);
    const v = values[gene] ?? 0;
    const top: Vec = [x, FLOOR + 0.35 + v * 0.85, z];
    const color = heat(0.4 + 0.6 * v);
    put(f, gene, top, color, 15, 1);
    for (let n = 0; n < each; n++) {
      const i = spare[(k * each + n) % spare.length];
      put(f, i, [x, FLOOR, z], color, 3.6, 0.75, MOTION.rise, top);
    }
  });
  return f;
}

// ---------------------------------------------------------------- the model

export interface Stage {
  label: string;
  at: number;
}

export function stagePositions(stages: { kind: string; label: string }[]): { stages: Stage[]; squeeze: number | null } {
  const placed = stages.map((s, i) => ({ label: s.label, kind: s.kind, at: 0.08 + (i / Math.max(1, stages.length - 1)) * 0.66 }));
  return { stages: placed, squeeze: placed.find((s) => s.kind === "select")?.at ?? null };
}

export const outlet = (k: number): Vec => [1.22, 0.74 - k * 0.29, 0];

/** `share` is how many predictions the model gave each subtype, in SUBTYPES order. */
export function tunnel(stages: Stage[], squeeze: number | null, share: number[]): Field {
  const f = empty();
  f.squeeze = squeeze;
  const total = share.reduce((a, b) => a + b, 0) || 1;
  const ringPoints = 520;
  const ring = rgb("#cfc8ff");
  for (let i = 0; i < N; i++) {
    const k = Math.floor(i / ringPoints);
    if (k < stages.length) {
      const angle = ((i % ringPoints) / ringPoints) * TAU;
      const r = tunnelRadius(stages[k].at, squeeze) + 0.09;
      put(f, i, [tunnelX(stages[k].at), Math.cos(angle) * r, Math.sin(angle) * r], ring, 2.8, 0.6);
      continue;
    }
    let pick = RANDOM[i * 4 + 2] * total;
    let out = 0;
    while (out < share.length - 1 && pick >= share[out]) pick -= share[out++];
    put(f, i, [0, 0, 0], rgb(SUBTYPE_COLORS[SUBTYPES[out]]), 3.2, 0.75, MOTION.funnel, add(outlet(out), ball(i, 0.07)));
  }
  return f;
}

// ---------------------------------------------------------------- patients

export interface PatientStyle {
  color: string;
  alpha: number;
  size: number;
}

/** Each patient is a cluster of particles with one bright core, placed on the cohort map. */
export function patients(points: CohortPoint[], layout: LayoutKey, style: (p: CohortPoint) => PatientStyle): Field {
  const f = empty();
  const styles = points.map(style);
  for (let i = 0; i < N; i++) {
    const k = i % points.length;
    const s = styles[k];
    const core = i < points.length;
    const at = points[k][layout];
    const centre: Vec = [at[0] * SPREAD, at[1] * SPREAD, at[2] * SPREAD];
    put(f, i, core ? centre : add(centre, ball(i, 0.065)), rgb(s.color), core ? s.size * 4.6 : s.size, core ? Math.min(1, s.alpha * 1.6) : s.alpha, core ? MOTION.still : MOTION.orbit, centre);
  }
  return f;
}

export function centroid(points: CohortPoint[], layout: LayoutKey, code: Subtype): Vec {
  const own = points.filter((p) => p.subtype === code);
  const sum = own.reduce<Vec>((t, p) => add(t, p[layout]), [0, 0, 0]);
  return sum.map((v) => (v / own.length) * SPREAD) as Vec;
}

/** One orb per subtype; its size follows the number of patients. */
export const ORB_CENTRES: Record<Subtype, Vec> = {
  LMS: [-0.9, 0.36, 0],
  DDLPS: [0.3, 0.52, -0.1],
  UPS: [1.2, -0.08, 0.1],
  MFS: [0.48, -0.74, 0.05],
  SS: [-0.32, -0.7, 0.2],
  MPNST: [-1.12, -0.66, 0],
};
export const orbRadius = (count: number) => 0.115 * Math.cbrt(count);

function orbSeats(points: CohortPoint[]): Vec[] {
  const seen = new Map<Subtype, number>();
  const counts = new Map(SUBTYPES.map((s) => [s, points.filter((p) => p.subtype === s).length]));
  return points.map((p) => {
    const k = seen.get(p.subtype) ?? 0;
    seen.set(p.subtype, k + 1);
    const n = counts.get(p.subtype)!;
    // Evenly spread over a sphere.
    const y = 1 - ((k + 0.5) / n) * 2;
    const around = Math.sqrt(1 - y * y);
    const a = k * 2.399963229728653;
    const r = orbRadius(n);
    return add(ORB_CENTRES[p.subtype], [Math.cos(a) * around * r, y * r, Math.sin(a) * around * r]);
  });
}

export function orbs(points: CohortPoint[]): Field {
  const f = empty();
  const seats = orbSeats(points);
  for (let i = 0; i < N; i++) {
    const k = i % points.length;
    const core = i < points.length;
    const p = points[k];
    put(f, i, core ? seats[k] : add(seats[k], ball(i, 0.075)), rgb(SUBTYPE_COLORS[p.subtype]), core ? 13 : 3, core ? 0.95 : 0.48, MOTION.orbit, ORB_CENTRES[p.subtype]);
  }
  return f;
}

/** Aggregate confusion only (decision D-13): patients sit uniformly in their true subtype's orb, so no
    per-patient outcome is ever shown. Streams run from the true subtype's orb to the mistaken one in
    numbers proportional to the pooled confusion counts — they are not tied to any patient. */
export function confusion(points: CohortPoint[], matrix: number[][], labels: Subtype[]): Field {
  const f = empty();
  const seats = orbSeats(points);
  const pairs: { tru: Subtype; pred: Subtype; count: number }[] = [];
  labels.forEach((tru, a) =>
    labels.forEach((pred, b) => {
      if (a !== b && matrix[a][b] > 0) pairs.push({ tru, pred, count: matrix[a][b] });
    }),
  );
  const total = pairs.reduce((sum, pair) => sum + pair.count, 0);
  const streamStart = points.length;
  const streamCount = N - streamStart;
  const pick = (i: number) => {
    // Evenly spaced draws over the pooled counts, so stream density matches the aggregate proportions.
    let x = (((i - streamStart + 0.5) / streamCount) * total + total) % total;
    for (const pair of pairs) {
      x -= pair.count;
      if (x < 0) return pair;
    }
    return pairs[pairs.length - 1];
  };
  for (let i = 0; i < N; i++) {
    const k = i % points.length;
    const core = i < streamStart;
    const p = points[k];
    if (core) {
      put(f, i, seats[k], rgb(SUBTYPE_COLORS[p.subtype]), 9, 0.5);
    } else if (total > 0 && pairs.length > 0) {
      const pair = pick(i);
      put(f, i, add(ORB_CENTRES[pair.tru], ball(i, 0.1)), rgb(SUBTYPE_COLORS[pair.pred]), 4, 0.95, MOTION.stream, add(ORB_CENTRES[pair.pred], ball(i, 0.16)));
    } else {
      put(f, i, add(seats[k], ball(i, 0.075)), rgb(SUBTYPE_COLORS[p.subtype]), 2.4, 0.11);
    }
  }
  return f;
}

export const groupCentre = (group: number, hidden: boolean): Vec => {
  const a = Math.PI / 2 - ((group - 1) / 5) * TAU;
  const r = hidden ? 1.3 : 1.08;
  return [Math.cos(a) * r * 1.15, Math.sin(a) * r * 0.9, 0];
};

/** Five groups around the model. Four feed it; the hidden one stays apart. */
export function folds(points: CohortPoint[], hidden: number): Field {
  const f = empty();
  const seen = [0, 0, 0, 0, 0];
  const sizes = [1, 2, 3, 4, 5].map((g) => points.filter((p) => p.folds[0] === g).length);
  const seats = points.map((p) => {
    const g = p.folds[0];
    const k = seen[g - 1]++;
    // Each group is a ball of patients.
    const n = sizes[g - 1];
    const y = 1 - ((k + 0.5) / n) * 2;
    const around = Math.sqrt(1 - y * y);
    const a = k * 2.399963229728653;
    return add(groupCentre(g, g === hidden), [Math.cos(a) * around * 0.36, y * 0.36, Math.sin(a) * around * 0.36]);
  });
  const coreColor = rgb("#ffd9ea");
  for (let i = 0; i < N; i++) {
    const k = i % points.length;
    const isCore = i < points.length;
    const p = points[k];
    if (!isCore && i < points.length + 2600) {
      // The model, drawn as a spinning ball in the middle.
      const u = RANDOM[i * 4] * 2 - 1;
      const a = RANDOM[i * 4 + 1] * TAU;
      const s = Math.sqrt(1 - u * u) * 0.27;
      put(f, i, [s * Math.cos(a), u * 0.27, s * Math.sin(a)], coreColor, 3, 0.4, MOTION.orbit, [0, 0, 0]);
    } else if (p.folds[0] === hidden) {
      put(f, i, isCore ? seats[k] : add(seats[k], ball(i, 0.07)), rgb(SUBTYPE_COLORS[p.subtype]), isCore ? 13 : 3.1, isCore ? 0.9 : 0.5);
    } else if (!isCore && RANDOM[i * 4 + 3] < 0.34) {
      put(f, i, seats[k], rgb(SUBTYPE_COLORS[p.subtype]), 3, 0.62, MOTION.stream, ball(i, 0.2));
    } else {
      put(f, i, isCore ? seats[k] : add(seats[k], ball(i, 0.05)), rgb("#7a70c4"), isCore ? 9 : 2.4, isCore ? 0.45 : 0.22);
    }
  }
  return f;
}

// ---------------------------------------------------------------- scores

export const BAR_BASE = -0.95;
export const BAR_SCALE = 2.05;
export const barX = (i: number, count: number) => -1.28 + (i / (count - 1)) * 2.56;

/** One column of particles per pipeline, as tall as its score, with a line at the quoted figure. */
export function bars(scores: { id: string; role: string; macroF1: number }[], loaded: string, quoted: number): Field {
  const f = empty();
  const colors = scores.map((s, i) => rgb(s.role === "floor" ? "#6c668f" : s.id === loaded ? "#ff6fae" : i === 0 ? "#ffe9c7" : "#6f63e0"));
  const line = rgb("#ffd36b");
  for (let i = 0; i < N; i++) {
    const [a, b, c] = [RANDOM[i * 4], RANDOM[i * 4 + 1], RANDOM[i * 4 + 2]];
    if (i % 19 === 0) {
      put(f, i, [-1.4 + a * 2.8, BAR_BASE + quoted * BAR_SCALE + (b - 0.5) * 0.008, 0.1], line, 3.4, 0.9);
      continue;
    }
    const k = i % scores.length;
    const height = scores[k].macroF1 * BAR_SCALE;
    const cap = c > 0.9;
    const y = BAR_BASE + (cap ? height : a * height);
    put(f, i, [barX(k, scores.length) + (b - 0.5) * 0.12, y, (RANDOM[i * 4 + 3] - 0.5) * 0.12], colors[k], cap ? 3.6 : 3, cap ? 0.85 : 0.42);
  }
  return f;
}

/** The particles spell a short text, with a few left over as dust. */
export function words(text: string): Field {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 360;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  g.font = "600 300px 'IBM Plex Sans', system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  const fit = Math.min(1, 1140 / g.measureText(text).width);
  g.font = `600 ${Math.floor(300 * fit)}px 'IBM Plex Sans', system-ui, sans-serif`;
  g.fillStyle = "#fff";
  g.fillText(text, 600, 190);
  const data = g.getImageData(0, 0, 1200, 360).data;
  const lit: [number, number][] = [];
  for (let y = 0; y < 360; y += 3) for (let x = 0; x < 1200; x += 3) if (data[(y * 1200 + x) * 4 + 3] > 128) lit.push([x, y]);

  const f = empty();
  const width = 2.75;
  for (let i = 0; i < N; i++) {
    const dust = i % 6 === 0 || lit.length === 0;
    if (dust) {
      const p = ball(i, 2.1);
      put(f, i, [p[0], p[1] * 0.7, p[2] - 0.5], rgb("#8c7ce8"), 2.2, 0.3, MOTION.orbit, [0, 0, 0]);
      continue;
    }
    const [x, y] = lit[Math.floor(RANDOM[i * 4 + 3] * lit.length)];
    const px = ((x - 600 + (RANDOM[i * 4] - 0.5) * 3) / 1200) * width;
    const py = (-(y - 180 + (RANDOM[i * 4 + 1] - 0.5) * 3) / 1200) * width;
    put(f, i, [px, py, (RANDOM[i * 4 + 2] - 0.5) * 0.34], mix(rgb("#ff7fb5"), rgb("#fff3d6"), x / 1200), 3, 0.42);
  }
  return f;
}
