/**
 * The backdrop of each step. Dark ones are a three-colour gradient with drifting highlights and
 * sometimes northern lights; the light one is a flowing pastel gradient with soft shine.
 * The next backdrop spreads over the last like a stain, from where the new text appears.
 */
import gsap from "gsap";
import * as THREE from "three";

export type Mood = "space" | "pearl" | "aurora" | "abyss" | "ocean" | "plum" | "dawn";

type RGB = [number, number, number];

interface Look {
  /** The gradient. */
  top: RGB;
  middle: RGB;
  bottom: RGB;
  /** Three large highlights that drift across it. */
  highlights: [RGB, RGB, RGB];
  /** Colour of the bright edge while this backdrop spreads. */
  rim: RGB;
  /** Strength of the northern lights. */
  bands: number;
  /** On a light backdrop the points are drawn as ink instead of light. */
  light: 0 | 1;
}

const MOODS: Record<Mood, Look> = {
  space: {
    top: [0.018, 0.012, 0.07], middle: [0.07, 0.028, 0.17], bottom: [0.01, 0.008, 0.045],
    highlights: [[0.15, 0.05, 0.3], [0.25, 0.025, 0.17], [0.015, 0.11, 0.28]],
    rim: [0.7, 0.45, 1], bands: 0, light: 0,
  },
  // Light. Here `top` is the shine, `bottom` the lower left corner, and the highlights are the
  // top right, top left and lower right corners.
  pearl: {
    top: [1.0, 0.988, 1.0], middle: [0.93, 0.9, 0.985], bottom: [0.795, 0.845, 1.0],
    highlights: [[1.0, 0.785, 0.9], [0.85, 0.79, 0.995], [1.0, 0.855, 0.755]],
    rim: [0.9, 0.25, 0.55], bands: 0, light: 1,
  },
  aurora: {
    top: [0.003, 0.016, 0.045], middle: [0.008, 0.055, 0.08], bottom: [0.022, 0.008, 0.058],
    highlights: [[0.0, 0.15, 0.12], [0.13, 0.02, 0.24], [0.0, 0.09, 0.19]],
    rim: [0.3, 1, 0.8], bands: 1, light: 0,
  },
  abyss: {
    top: [0.003, 0.002, 0.012], middle: [0.028, 0.008, 0.052], bottom: [0.002, 0.001, 0.008],
    highlights: [[0.11, 0.018, 0.19], [0.18, 0.018, 0.09], [0.015, 0.025, 0.15]],
    rim: [1, 0.4, 0.75], bands: 0, light: 0,
  },
  // Deep water.
  ocean: {
    top: [0.008, 0.05, 0.14], middle: [0.003, 0.024, 0.09], bottom: [0.002, 0.008, 0.038],
    highlights: [[0.0, 0.13, 0.2], [0.06, 0.035, 0.26], [0.0, 0.12, 0.12]],
    rim: [0.35, 0.75, 1], bands: 0.25, light: 0,
  },
  plum: {
    top: [0.036, 0.007, 0.09], middle: [0.12, 0.018, 0.125], bottom: [0.058, 0.008, 0.045],
    highlights: [[0.25, 0.025, 0.2], [0.28, 0.075, 0.055], [0.08, 0.025, 0.27]],
    rim: [1, 0.5, 0.45], bands: 0, light: 0,
  },
  // Night above, a warm horizon below.
  dawn: {
    top: [0.012, 0.01, 0.07], middle: [0.1, 0.022, 0.125], bottom: [0.33, 0.08, 0.075],
    highlights: [[0.25, 0.07, 0.025], [0.18, 0.018, 0.12], [0.025, 0.025, 0.17]],
    rim: [1, 0.72, 0.4], bands: 0.2, light: 0,
  },
};

export const isLight = (mood: Mood) => MOODS[mood].light === 1;

/** From the middle of the screen towards the text of each layout. */
export const TOWARDS_TEXT = { left: [-1, 0], right: [1, 0], top: [0, 1], bottom: [0, -1] } as const;

const COLORS = 6;

export function createAtmosphere() {
  const colors = () => Array.from({ length: COLORS }, () => new THREE.Vector3());
  return {
    mood: null as Mood | null,
    /** Shared by every shader, so one change reaches all of them. */
    uniforms: {
      uWipe: { value: 1 },
      uAspect: { value: 1.7 },
      /** The side the running change starts from. */
      uFrom: { value: new THREE.Vector2(-1, 0) },
      uColorsA: { value: colors() },
      uColorsB: { value: colors() },
      /** (bands, light) of the old and the new backdrop. */
      uParamsA: { value: new THREE.Vector2() },
      uParamsB: { value: new THREE.Vector2() },
      uRim: { value: new THREE.Vector3() },
    },
  };
}

export type Atmosphere = ReturnType<typeof createAtmosphere>;

export function changeMood(atmosphere: Atmosphere, mood: Mood, layout: keyof typeof TOWARDS_TEXT, instant: boolean) {
  if (mood === atmosphere.mood) return;
  const u = atmosphere.uniforms;
  const look = MOODS[mood];
  const first = atmosphere.mood === null;
  atmosphere.mood = mood;
  // If the last change had not got far, keep the older backdrop: it still covers most of the screen.
  if (u.uWipe.value > 0.35) {
    u.uColorsA.value.forEach((c, i) => c.copy(u.uColorsB.value[i]));
    u.uParamsA.value.copy(u.uParamsB.value);
  }
  [look.top, look.middle, look.bottom, ...look.highlights].forEach((c, i) => u.uColorsB.value[i].fromArray(c));
  u.uParamsB.value.set(look.bands, look.light);
  u.uRim.value.fromArray(look.rim);
  const [x, y] = TOWARDS_TEXT[layout];
  u.uFrom.value.set(x, y);
  gsap.killTweensOf(u.uWipe);
  if (first) {
    u.uColorsA.value.forEach((c, i) => c.copy(u.uColorsB.value[i]));
    u.uParamsA.value.copy(u.uParamsB.value);
  }
  if (first || instant) {
    u.uWipe.value = 1;
    return;
  }
  u.uWipe.value = 0;
  gsap.to(u.uWipe, { value: 1, duration: 2.5, ease: "sine.inOut" });
}

/** How light the screen is, for effects that have to switch off on a light backdrop. */
export function lightness(atmosphere: Atmosphere) {
  const { uWipe, uParamsA, uParamsB } = atmosphere.uniforms;
  const step = (a: number, b: number) => {
    const t = Math.min(1, Math.max(0, (uWipe.value - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  return Math.max(uParamsA.value.y * (1 - step(0.55, 1)), uParamsB.value.y * step(0, 0.35));
}

/** GLSL: how far the new backdrop has reached this part of the screen, and how light it is there. */
export const WIPE_GLSL = /* glsl */ `
  uniform float uWipe, uAspect;
  uniform vec2 uFrom;
  uniform vec2 uParamsA, uParamsB;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  // A ragged circle that grows from the side the text is on.
  float wipeDistance(vec2 uv) {
    vec2 wide = vec2(uAspect, 1.0);
    vec2 origin = 0.5 + uFrom * vec2(0.38, 0.44);
    return length((uv - origin) * wide) + (noise(uv * wide * 5.0) - 0.5) * 0.4;
  }
  float wipeEdge() { return uWipe * 2.8 - 0.25; }
  float arrived(vec2 uv) {
    if (uWipe >= 1.0) return 1.0;
    return 1.0 - smoothstep(wipeEdge() - 0.16, wipeEdge(), wipeDistance(uv));
  }
  float lightAt(vec2 uv) { return mix(uParamsA.y, uParamsB.y, arrived(uv)); }
`;

export const BACKDROP_GLSL = /* glsl */ `
  uniform vec3 uColorsA[6], uColorsB[6];
  uniform float uTime, uKick;
  /** Where the camera has turned, and the side the text is on. */
  uniform vec2 uShift, uCalm;
  varying vec2 vUv;
  ${WIPE_GLSL}

  float cloud(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 4.0) * 0.3 + noise(p * 4.3 + 9.0) * 0.15; }

  struct Scene {
    float height; // place in the gradient, bent so it never runs in straight lines
    vec3 spots;   // strength of the three highlights
    float grain;
    float high;
    float low;
    vec2 blend; // place between the four corners of the light backdrop
    float shine; // patches of white on the light backdrop
  };

  // Wide pools of light with irregular outlines.
  float spot(vec2 p, vec2 at, float reach) {
    float d = max(0.0, 1.0 - length((p - at) * vec2(0.82, 1.0)) / reach);
    return d * d * (3.0 - 2.0 * d);
  }

  vec3 paint(vec3 c[6], vec2 k, Scene s) {
    if (k.y > 0.5) {
      // Light: colours flowing between four corners, with no spots or outlines.
      vec3 wash = mix(mix(c[2], c[5], s.blend.x), mix(c[4], c[3], s.blend.x), s.blend.y);
      return mix(wash, c[0], s.shine * 0.6);
    }
    vec3 color = mix(c[2], c[1], smoothstep(0.02, 0.52, s.height));
    color = mix(color, c[0], smoothstep(0.48, 0.98, s.height));
    color += (c[3] * s.spots.x + c[4] * s.spots.y + c[5] * s.spots.z) * (0.55 + 0.75 * s.grain) * (1.0 + uKick * 0.2);
    color += k.x * (c[3] * s.high * 1.2 + c[4] * s.low * 1.0);
    return color;
  }

  void main() {
    float t = uTime;
    vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0) + uShift * 0.5;
    // Bend the space, so highlights flow like liquid and never look like circles.
    vec2 w = q + 0.6 * vec2(cloud(q * 1.25 + vec2(t * 0.035, 0.0)) - 0.5, cloud(q * 1.25 + vec2(5.2, -t * 0.028)) - 0.5);

    Scene s;
    s.height = clamp(vUv.y + w.x * 0.14 + (noise(w * 1.6 + t * 0.03) - 0.5) * 0.45, 0.0, 1.0);
    s.spots = vec3(
      spot(w, vec2(-0.72 + 0.24 * sin(t * 0.09), 0.3 + 0.14 * cos(t * 0.11)), 1.05),
      spot(w, vec2(0.76 + 0.2 * cos(t * 0.075 + 1.0), -0.22 + 0.17 * sin(t * 0.1)), 1.05),
      spot(w, vec2(0.12 + 0.55 * sin(t * 0.058 + 3.0), -0.52 + 0.12 * cos(t * 0.13)), 0.85));
    s.grain = cloud(q * 2.2 + vec2(t * 0.025, -t * 0.012));

    float wave = noise(vec2(q.x * 7.0, t * 0.12)) - 0.5;
    float ripple = noise(q * 2.5 + t * 0.07) - 0.5;
    // Two soft ribbons of colour.
    float rise = vUv.y - 0.62 - 0.13 * sin(q.x * 2.4 + t * 0.35) - ripple * 0.22;
    float fall = vUv.y - 0.27 - 0.11 * sin(q.x * 3.3 - t * 0.27) + ripple * 0.2;
    // A firmer lower edge, a long tail upwards.
    s.high = exp(-pow(rise * (rise < 0.0 ? 9.0 : 4.0), 2.0)) * (0.7 + wave * 0.35);
    s.low = exp(-pow(fall * (fall < 0.0 ? 10.0 : 6.0), 2.0)) * (0.7 - wave * 0.35);

    vec2 flow = vUv + (w - q) * 0.75 + 0.11 * vec2(sin(t * 0.11 + vUv.y * 2.4), cos(t * 0.13 + vUv.x * 2.9));
    s.blend = smoothstep(vec2(0.08), vec2(0.92), flow);
    // Soft, irregular patches of shine.
    s.shine = smoothstep(0.32, 0.78, cloud(w * 1.3 + vec2(-t * 0.022, t * 0.017)));

    float m = arrived(vUv);
    vec3 color = m >= 1.0 ? paint(uColorsB, uParamsB, s) : mix(paint(uColorsA, uParamsA, s), paint(uColorsB, uParamsB, s), m);
    // Quieten the side with the words, in a straight, gradual fade.
    float calm = smoothstep(-0.05, 0.55, dot(vUv - 0.5, uCalm));
    float light = mix(uParamsA.y, uParamsB.y, m);
    color = mix(color * (1.0 - 0.34 * calm), mix(color, vec3(0.972, 0.955, 0.982), 0.42 * calm), light);
    gl_FragColor = vec4(color, 1.0);
  }
`;
