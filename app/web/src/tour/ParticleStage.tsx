/**
 * One cloud of 20,531 points that morphs from step to step, a camera that moves with it, a drifting
 * star field behind, and a glow pass on top. Positions are worked out on the CPU each frame; GSAP
 * drives the morph and the camera.
 */
import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import gsap from "gsap";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { BACKDROP_GLSL, TOWARDS_TEXT, WIPE_GLSL, changeMood, createAtmosphere, lightness } from "./atmosphere";
import type { Atmosphere, Mood } from "./atmosphere";
import { N, RANDOM, TUNNEL_PLAIN, targetAt } from "./scenes";
import type { Field } from "./scenes";

export interface StageLabel {
  key: string;
  text: string;
  color: string;
  position: [number, number, number];
  quiet?: boolean;
  /** Seconds before the label appears, so points can arrive first. */
  delay?: number;
}

/** Where the text sits. The picture takes the room that is left. */
export type Layout = "left" | "right" | "top" | "bottom";

export interface View {
  layout: Layout;
  mood: Mood;
  /** Width and height of the picture in scene units; the camera backs off until it fits. */
  size: [number, number];
  target?: [number, number, number];
  pitch?: number;
  yaw?: number;
  roll?: number;
  /** How far the scene swings from side to side, in radians. */
  sway?: number;
  /** Strength of the glow, 1 by default. Lower where colours must stay apart. */
  glow?: number;
}

/** For each text position: how far the picture's centre moves (ox, oy) and the share of the screen it may use. */
const AREAS = {
  left: { ox: -0.205, oy: 0.025, fw: 0.54, fh: 0.84 },
  right: { ox: 0.205, oy: 0.025, fw: 0.54, fh: 0.84 },
  top: { ox: 0, oy: -0.108, fw: 0.92, fh: 0.52 },
  bottom: { ox: 0, oy: 0.17, fw: 0.92, fh: 0.55 },
  narrow: { ox: 0, oy: 0.2, fw: 0.96, fh: 0.47 },
};
/** Visible height at distance 1 with the camera's 38 degree field of view. */
const SPREAD = 2 * Math.tan((19 * Math.PI) / 180);

/** How points travel between two steps. */
export type Travel = "swirl" | "vortex" | "burst" | "wave";

export interface StageProps {
  /** Changes when the presentation moves to another step; the camera moves then. */
  stepKey: string;
  field: Field;
  labels: StageLabel[];
  view: View;
  travel: Travel;
  /** Seconds for the morph into this field. */
  duration: number;
  /** How far points stray on the way. */
  stray: number;
  reducedMotion: boolean;
}

/** Camera state shared by the cloud, the stars and the glow pass. `kick` rises during a step change. */
interface Rig {
  w: number;
  h: number;
  ox: number;
  oy: number;
  fw: number;
  fh: number;
  /** Where the viewer has turned the camera, for the backdrop. */
  camYaw: number;
  camPitch: number;
  tx: number;
  ty: number;
  tz: number;
  pitch: number;
  yaw: number;
  roll: number;
  sway: number;
  glow: number;
  kick: number;
}

const pointVertex = /* glsl */ `
  attribute vec3 aColor;
  attribute vec2 aLook;
  uniform float uHeight, uFocus, uForce;
  uniform vec2 uPointer;
  varying vec3 vColor;
  varying float vAlpha, vLight;
  ${WIPE_GLSL}
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * view;
    // Points near the pointer move out of its way.
    vec2 away = gl_Position.xy / gl_Position.w - uPointer;
    away.x *= uAspect;
    float d = length(away);
    float push = smoothstep(0.3, 0.0, d) * uForce;
    gl_Position.xy += (away / max(d, 0.001)) * vec2(1.0 / uAspect, 1.0) * push * 0.14 * gl_Position.w;
    // Points away from the focus distance get softer and larger, like a shallow lens.
    float blur = max(0.0, abs(-view.z - uFocus) - 0.35) * 0.55;
    gl_PointSize = aLook.x * (1.0 + blur + push * 0.8) * (uHeight / 900.0) * (4.4 / -view.z);
    vColor = aColor;
    vAlpha = aLook.y / (1.0 + blur * 1.3);
    vLight = lightAt(gl_Position.xy / gl_Position.w * 0.5 + 0.5);
  }
`;

// One blend mode serves both: with no coverage the colour is added (light); with coverage it replaces
// what is behind (ink).
const pointFragment = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha, vLight;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float glow = smoothstep(0.5, 0.08, d);
    if (glow <= 0.0) discard;
    vec3 shine = (vColor + smoothstep(0.16, 0.0, d) * 0.3) * glow * vAlpha;
    // Ink is a deeper shade of the same colour; the palest points turn a strong rose.
    float pale = smoothstep(0.7, 0.95, dot(vColor, vec3(0.299, 0.587, 0.114)));
    vec3 ink = mix(vColor * vColor * 0.78, vec3(0.62, 0.05, 0.34), pale);
    float cover = min(1.0, smoothstep(0.5, 0.18, d) * vAlpha * 1.7);
    gl_FragColor = vec4(mix(shine, ink * cover, vLight), cover * vLight);
  }
`;

const inkOrLight = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;

const smoothstep = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

function Cloud({ field, labels, travel, duration, stray, reducedMotion, rig, atmosphere, stepKey, view }: StageProps & { rig: Rig; atmosphere: Atmosphere }) {
  const group = useRef<THREE.Group>(null);
  const live = useRef({ field, travel, stray, time: 0 });
  const morph = useRef({ v: 0 });
  // What the viewer is doing with the mouse. "Goal" values are eased towards.
  const mouse = useRef({ x: 0, y: 0, moved: -10, force: 0, down: false, lastX: 0, lastY: 0, hoverYaw: 0, hoverPitch: 0, yaw: 0, pitch: 0, yawGoal: 0, pitchGoal: 0, zoom: 1, zoomGoal: 1 });
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);

  const sim = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
    const attribute = (name: string, width: number) => {
      const a = new THREE.BufferAttribute(new Float32Array(N * width), width);
      a.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute(name, a);
      return a;
    };
    const position = attribute("position", 3);
    const color = attribute("aColor", 3);
    const look = attribute("aLook", 2);
    // Start as a wide cloud, so the first step assembles out of it.
    for (let i = 0; i < N * 3; i++) (position.array as Float32Array)[i] = (RANDOM[(i * 7) % (N * 4)] - 0.5) * 11;
    const material = new THREE.ShaderMaterial({
      vertexShader: pointVertex,
      fragmentShader: pointFragment,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      ...inkOrLight,
      uniforms: { ...atmosphere.uniforms, uHeight: { value: 900 }, uFocus: { value: 4.4 }, uForce: { value: 0 }, uPointer: { value: new THREE.Vector2() } },
    });
    return { geometry, material, from: { position: new Float32Array(N * 3), color: new Float32Array(N * 3), look: new Float32Array(N * 2) } };
  }, [atmosphere]);

  useEffect(
    () => () => {
      sim.geometry.dispose();
      sim.material.dispose();
    },
    [sim],
  );

  // A new field: remember what is on screen and travel from there.
  useEffect(() => {
    const read = (name: string) => sim.geometry.getAttribute(name).array as Float32Array;
    sim.from.position.set(read("position"));
    sim.from.color.set(read("aColor"));
    sim.from.look.set(read("aLook"));
    live.current.field = field;
    live.current.travel = travel;
    live.current.stray = reducedMotion ? 0 : stray;
    gsap.killTweensOf(morph.current);
    if (reducedMotion) {
      morph.current.v = 1;
      return;
    }
    morph.current.v = 0;
    gsap.to(morph.current, { v: 1, duration, ease: "power1.inOut" });
    // Only a new field starts a morph; the other settings are read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [field, reducedMotion, sim]);

  const narrow = size.width <= 900;

  // A new step: fly the camera to its place, pulling back on the way.
  useEffect(() => {
    const [tx, ty, tz] = view.target ?? [0, 0, 0];
    const [w, h] = view.size;
    const area = AREAS[narrow ? "narrow" : view.layout];
    const goal = { w, h, ...area, tx, ty, tz, pitch: view.pitch ?? 0, yaw: view.yaw ?? 0, roll: view.roll ?? 0, sway: view.sway ?? 0, glow: view.glow ?? 1 };
    // Undo any turning and zooming, by the shortest way round.
    const m = mouse.current;
    m.yaw = Math.atan2(Math.sin(m.yaw), Math.cos(m.yaw));
    m.yawGoal = m.pitchGoal = 0;
    m.zoomGoal = 1;
    gsap.killTweensOf(rig);
    if (reducedMotion) {
      Object.assign(rig, goal, { kick: 0 });
      return;
    }
    gsap.to(rig, { ...goal, duration: 2.8, ease: "power3.inOut" });
    // Rise and fall back to zero, even when a new step interrupts the last one.
    gsap.to(rig, { keyframes: [{ kick: 1, duration: 1.1, ease: "sine.inOut" }, { kick: 0, duration: 1.1, ease: "sine.inOut" }] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepKey, narrow, reducedMotion, rig]);

  // Move to look around, drag to turn all the way, scroll to come closer, double-click to reset.
  useEffect(() => {
    const canvas = gl.domElement;
    const m = mouse.current;
    const move = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      m.x = ((e.clientX - box.left) / box.width) * 2 - 1;
      m.y = -(((e.clientY - box.top) / box.height) * 2 - 1);
      m.moved = performance.now() / 1000;
      if (!m.down) return;
      m.yawGoal -= (e.clientX - m.lastX) * 0.007;
      m.pitchGoal = Math.max(-1.3, Math.min(1.3, m.pitchGoal + (e.clientY - m.lastY) * 0.005));
      m.lastX = e.clientX;
      m.lastY = e.clientY;
    };
    const press = (e: PointerEvent) => {
      m.down = true;
      m.lastX = e.clientX;
      m.lastY = e.clientY;
    };
    const release = () => (m.down = false);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      m.zoomGoal = Math.max(0.35, Math.min(2.2, m.zoomGoal * Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0013))));
    };
    const reset = () => {
      m.yawGoal = m.pitchGoal = 0;
      m.zoomGoal = 1;
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    canvas.addEventListener("pointerdown", press);
    canvas.addEventListener("wheel", wheel, { passive: false });
    canvas.addEventListener("dblclick", reset);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
      canvas.removeEventListener("pointerdown", press);
      canvas.removeEventListener("wheel", wheel);
      canvas.removeEventListener("dblclick", reset);
    };
  }, [gl]);

  const scratch = useMemo(() => ({ out: new Float32Array(5), target: new THREE.Vector3() }), []);

  useFrame((_, dt) => {
    const step = Math.min(dt, 0.05);
    const now = live.current;
    if (!reducedMotion) now.time += step;
    const f = now.field;
    const progress = morph.current.v;
    const position = sim.geometry.getAttribute("position") as THREE.BufferAttribute;
    const color = sim.geometry.getAttribute("aColor") as THREE.BufferAttribute;
    const look = sim.geometry.getAttribute("aLook") as THREE.BufferAttribute;
    const P = position.array as Float32Array;
    const C = color.array as Float32Array;
    const L = look.array as Float32Array;
    const from = sim.from;
    const out = scratch.out;
    const moving = progress < 1;
    for (let i = 0; i < N; i++) {
      targetAt(f, i, now.time, out);
      const j = i * 3;
      let x = out[0];
      let y = out[1];
      let z = out[2];
      let r = f.color[j];
      let g = f.color[j + 1];
      let b = f.color[j + 2];
      if (out[4] < 1) {
        r = TUNNEL_PLAIN[0] + (r - TUNNEL_PLAIN[0]) * out[4];
        g = TUNNEL_PLAIN[1] + (g - TUNNEL_PLAIN[1]) * out[4];
        b = TUNNEL_PLAIN[2] + (b - TUNNEL_PLAIN[2]) * out[4];
      }
      let size = f.look[i * 2];
      let alpha = f.look[i * 2 + 1] * out[3];
      if (moving) {
        // Points leave at slightly different moments; a wave sweeps them from left to right.
        const delay = now.travel === "wave" ? clamp01((x + 1.8) / 3.6) : RANDOM[i * 4 + 3];
        const t = smoothstep(clamp01(progress * 1.7 - delay * 0.7));
        x = from.position[j] + (x - from.position[j]) * t;
        y = from.position[j + 1] + (y - from.position[j + 1]) * t;
        z = from.position[j + 2] + (z - from.position[j + 2]) * t;
        const away = Math.sin(t * Math.PI) * now.stray;
        if (away > 0) {
          const a = RANDOM[i * 4];
          const c = RANDOM[i * 4 + 1];
          if (now.travel === "vortex") {
            const angle = away * (1.8 + a * 2.4);
            const px = x;
            x = px * Math.cos(angle) - z * Math.sin(angle);
            z = px * Math.sin(angle) + z * Math.cos(angle);
            y += away * (c - 0.5) * 0.7;
          } else if (now.travel === "burst") {
            const k = 1 + away * (0.2 + a * 1.2);
            x *= k;
            y *= k;
            z = z * k + away * (c - 0.3) * 1.4;
          } else if (now.travel === "wave") {
            y += away * 0.55 * Math.sin(x * 5 + a);
            z += away * 0.8;
          } else {
            x += away * 0.6 * Math.sin(a * 37 + y * 3);
            y += away * 0.6 * Math.cos(c * 41 + z * 3);
            z += away * 0.6 * Math.sin(RANDOM[i * 4 + 2] * 29 + x * 3);
          }
        }
        r = from.color[j] + (r - from.color[j]) * t;
        g = from.color[j + 1] + (g - from.color[j + 1]) * t;
        b = from.color[j + 2] + (b - from.color[j + 2]) * t;
        size = from.look[i * 2] + (size - from.look[i * 2]) * t;
        alpha = from.look[i * 2 + 1] + (alpha - from.look[i * 2 + 1]) * t;
      }
      P[j] = x;
      P[j + 1] = y;
      P[j + 2] = z;
      C[j] = r;
      C[j + 1] = g;
      C[j + 2] = b;
      L[i * 2] = size;
      L[i * 2 + 1] = alpha;
    }
    position.needsUpdate = true;
    color.needsUpdate = true;
    look.needsUpdate = true;

    const m = mouse.current;
    // Points only dodge a moving pointer, so a still scene stays whole.
    const wanted = !reducedMotion && !m.down && performance.now() / 1000 - m.moved < 1.4 ? 1 : 0;
    m.force += (wanted - m.force) * (1 - Math.exp(-step * 4));
    const slow = 1 - Math.exp(-step * 3.2);
    const quick = 1 - Math.exp(-step * 9);
    m.hoverYaw += ((reducedMotion ? 0 : m.x * 0.62) - m.hoverYaw) * slow;
    m.hoverPitch += ((reducedMotion ? 0 : m.y * 0.4) - m.hoverPitch) * slow;
    m.yaw += (m.yawGoal - m.yaw) * quick;
    m.pitch += (m.pitchGoal - m.pitch) * quick;
    m.zoom += (m.zoomGoal - m.zoom) * quick;
    rig.camYaw = m.hoverYaw + m.yaw;
    rig.camPitch = Math.max(-1.35, Math.min(1.35, m.hoverPitch + m.pitch));

    const aspect = size.width / size.height;
    const fitted = Math.max(rig.w / (rig.fw * SPREAD * aspect), rig.h / (rig.fh * SPREAD));
    const distance = (fitted + rig.kick * 0.9) * m.zoom;
    const u = sim.material.uniforms;
    u.uHeight.value = size.height * dpr;
    u.uForce.value = m.force;
    u.uPointer.value.set(m.x, m.y);
    u.uFocus.value = distance;

    const g = group.current;
    if (!g) return;
    const swing = reducedMotion ? 0 : Math.sin(now.time * 0.22) * rig.sway;
    g.rotation.set(rig.pitch, rig.yaw + swing, rig.roll);
    const target = scratch.target.set(rig.tx, rig.ty, rig.tz).applyEuler(g.rotation);
    const flat = Math.cos(rig.camPitch);
    camera.position.set(target.x + distance * Math.sin(rig.camYaw) * flat, target.y + distance * Math.sin(rig.camPitch), target.z + distance * Math.cos(rig.camYaw) * flat);
    camera.lookAt(target);
    camera.setViewOffset(size.width, size.height, rig.ox * size.width, rig.oy * size.height, size.width, size.height);
  });

  return (
    <group ref={group}>
      <points geometry={sim.geometry} material={sim.material} frustumCulled={false} />
      {labels.map((l) => (
        <Html key={`${stepKey}-${l.key}`} position={l.position} center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
          <span className={`tour-label${l.quiet ? " quiet" : ""}`} style={{ borderColor: l.color, animationDelay: `${reducedMotion ? 0 : (l.delay ?? 1.7)}s` }}>
            {l.text}
          </span>
        </Html>
      ))}
    </group>
  );
}

const starVertex = /* glsl */ `
  uniform float uTravel, uHeight;
  varying float vAlpha, vLight;
  ${WIPE_GLSL}
  void main() {
    vec3 p = position;
    p.z = mod(position.z + uTravel, 22.0) - 17.0;
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;
    gl_PointSize = (1.2 + fract(position.x * 13.7) * 2.2) * (uHeight / 900.0) * (7.0 / max(1.0, -view.z));
    vAlpha = smoothstep(-17.0, -11.0, p.z) * (1.0 - smoothstep(1.0, 5.0, p.z)) * 0.7;
    vLight = lightAt(gl_Position.xy / gl_Position.w * 0.5 + 0.5);
  }
`;

// Stars on a dark backdrop, specks of dust on a light one.
const starFragment = /* glsl */ `
  varying float vAlpha, vLight;
  void main() {
    float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vAlpha;
    gl_FragColor = vec4(mix(vec3(0.72, 0.72, 1.0) * a, vec3(0.4, 0.22, 0.5) * a * 0.5, vLight), a * 0.5 * vLight);
  }
`;

/** The sky behind everything, and the stars that rush past while the camera moves between steps. */
function Backdrop({ rig, atmosphere, stepKey, view, reducedMotion }: StageProps & { rig: Rig; atmosphere: Atmosphere }) {
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const { nebula, stars, starGeometry } = useMemo(() => {
    const nebula = new THREE.ShaderMaterial({
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: BACKDROP_GLSL,
      depthWrite: false,
      depthTest: false,
      uniforms: { ...atmosphere.uniforms, uTime: { value: 0 }, uKick: { value: 0 }, uShift: { value: new THREE.Vector2() }, uCalm: { value: new THREE.Vector2(-1, 0) } },
    });
    const starGeometry = new THREE.BufferGeometry();
    const at = new Float32Array(1800 * 3);
    for (let i = 0; i < 1800; i++) {
      at[i * 3] = (RANDOM[i * 4] - 0.5) * 24;
      at[i * 3 + 1] = (RANDOM[i * 4 + 1] - 0.5) * 15;
      at[i * 3 + 2] = RANDOM[i * 4 + 2] * 22;
    }
    starGeometry.setAttribute("position", new THREE.BufferAttribute(at, 3));
    const stars = new THREE.ShaderMaterial({
      vertexShader: starVertex,
      fragmentShader: starFragment,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      ...inkOrLight,
      uniforms: { ...atmosphere.uniforms, uTravel: { value: 0 }, uHeight: { value: 900 } },
    });
    return { nebula, stars, starGeometry };
  }, [atmosphere]);

  useEffect(() => {
    changeMood(atmosphere, view.mood, view.layout, reducedMotion);
    // The backdrop only changes with the step.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepKey, atmosphere, reducedMotion]);

  useEffect(
    () => () => {
      nebula.dispose();
      stars.dispose();
      starGeometry.dispose();
    },
    [nebula, stars, starGeometry],
  );

  useFrame((_, dt) => {
    const step = reducedMotion ? 0 : Math.min(dt, 0.05);
    nebula.uniforms.uTime.value += step;
    nebula.uniforms.uKick.value = rig.kick;
    atmosphere.uniforms.uAspect.value = size.width / size.height;
    // The quiet side slides over to where the next words are.
    const [cx, cy] = TOWARDS_TEXT[size.width <= 900 ? "bottom" : view.layout];
    const calm = nebula.uniforms.uCalm.value;
    const ease = reducedMotion ? 1 : 1 - Math.exp(-Math.min(dt, 0.05) * 2.4);
    calm.set(calm.x + (cx - calm.x) * ease, calm.y + (cy - calm.y) * ease);
    nebula.uniforms.uShift.value.set(rig.ox * 1.2 + rig.camYaw * 0.22, -rig.oy * 0.9 + rig.camPitch * 0.18);
    stars.uniforms.uTravel.value += step * (0.22 + rig.kick * rig.kick * 7);
    stars.uniforms.uHeight.value = size.height * dpr;
  });

  return (
    <>
      <mesh renderOrder={-20} frustumCulled={false} material={nebula}>
        <planeGeometry args={[2, 2]} />
      </mesh>
      <points renderOrder={-10} frustumCulled={false} geometry={starGeometry} material={stars} />
    </>
  );
}

const finishFragment = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform float uKick, uTime;
  uniform vec3 uRim;
  varying vec2 vUv;
  ${WIPE_GLSL}
  void main() {
    vec2 d = vUv - 0.5;
    float light = lightAt(vUv);
    // A little colour fringing, stronger while moving between steps.
    vec2 shift = d * dot(d, d) * (0.006 + uKick * 0.045) * (1.0 - light * 0.75);
    vec3 color = vec3(texture2D(tDiffuse, vUv - shift).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv + shift).b);
    // Compress the brightest glow by its strongest channel, so colours keep their hue.
    float peak = max(color.r, max(color.g, color.b));
    vec3 soft = peak > 0.62 ? color * (0.62 + 0.38 * (1.0 - exp(-(peak - 0.62) / 0.38))) / peak : color;
    color = mix(soft, min(color, vec3(1.0)), light);
    // Darkened corners would turn a light backdrop grey, so they almost disappear there.
    color *= 1.0 - dot(d, d) * mix(0.5, 0.05, light);
    // A bright edge where the next backdrop is spreading.
    if (uWipe < 1.0) {
      float ring = exp(-pow((wipeDistance(vUv) - wipeEdge() + 0.08) * 13.0, 2.0));
      color = mix(color, uRim, ring * sin(uWipe * 3.14159) * 0.75);
    }
    color += (fract(sin(dot(vUv + fract(uTime), vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.022;
    gl_FragColor = vec4(color, 1.0);
  }
`;

/** Replaces the normal render with one that adds glow. */
function Glow({ rig, atmosphere }: { rig: Rig; atmosphere: Atmosphere }) {
  const { gl, scene, camera, size } = useThree();
  const dpr = useThree((s) => s.viewport.dpr);
  const pipeline = useMemo(() => {
    const composer = new EffectComposer(gl);
    const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 1, 0.75, 0.24);
    // The default cut-off is abrupt and draws a hard edge across a smooth gradient. Ease into the glow.
    (bloom.highPassUniforms as Record<string, THREE.IUniform>).smoothWidth.value = 0.42;
    const finish = new ShaderPass(
      new THREE.ShaderMaterial({
        vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: finishFragment,
        uniforms: { ...atmosphere.uniforms, tDiffuse: { value: null }, uKick: { value: 0 }, uTime: { value: 0 } },
      }),
    );
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(bloom);
    composer.addPass(finish);
    return { composer, bloom, finish };
  }, [gl, scene, camera, atmosphere]);

  useEffect(() => {
    pipeline.composer.setPixelRatio(dpr);
    pipeline.composer.setSize(size.width, size.height);
  }, [pipeline, size.width, size.height, dpr]);

  useEffect(
    () => () => {
      pipeline.bloom.dispose();
      pipeline.finish.dispose();
      pipeline.composer.dispose();
    },
    [pipeline],
  );

  useFrame((state) => {
    // Glow would turn a light backdrop white, so it fades out there.
    pipeline.bloom.strength = (1.05 * rig.glow + rig.kick * 0.45) * (1 - lightness(atmosphere));
    pipeline.finish.uniforms.uKick.value = rig.kick;
    pipeline.finish.uniforms.uTime.value = state.clock.elapsedTime;
    pipeline.composer.render();
  }, 1);
  return null;
}

export function ParticleStage(props: StageProps) {
  const rig = useRef<Rig>({ w: 6, h: 5, ...AREAS.left, camYaw: 0, camPitch: 0, tx: 0, ty: 0, tz: 0, pitch: 0, yaw: -1.2, roll: 0, sway: 0, glow: 1, kick: 0 }).current;
  const atmosphere = useMemo(createAtmosphere, []);
  return (
    <Canvas dpr={[1, 1.5]} camera={{ position: [0, 0, 7.5], fov: 38 }} gl={{ antialias: false, powerPreference: "high-performance" }} aria-hidden="true">
      <Backdrop {...props} rig={rig} atmosphere={atmosphere} />
      <Cloud {...props} rig={rig} atmosphere={atmosphere} />
      <Glow rig={rig} atmosphere={atmosphere} />
    </Canvas>
  );
}
