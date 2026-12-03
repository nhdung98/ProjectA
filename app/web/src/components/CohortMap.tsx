import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import { Billboard, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { CohortPoint, LayoutKey } from "../lib/cohort";
import { SUBTYPES, SUBTYPE_COLORS } from "../lib/subtypes";
import type { Subtype } from "../lib/subtypes";

const FIELD = new THREE.Color("#0e0a22");
const RADIUS = 0.024;

/** A sample that is not part of the cohort, drawn as a glowing marker that flies in. */
export interface QueryPoint {
  id: string;
  subtype: Subtype;
  position: Record<LayoutKey, [number, number, number]>;
}

export interface CohortMapProps {
  points: CohortPoint[];
  layout: LayoutKey;
  reducedMotion: boolean;
  /** Subtypes to keep bright. Others dim. */
  active?: Set<Subtype> | null;
  /** Patients to keep bright, taking precedence over `active`. Others dim. */
  highlightIds?: Set<string> | null;
  hoveredId?: string | null;
  selectedId?: string | null;
  queries?: QueryPoint[];
  /** Push the cloud right of the overlay text. Only the Overview uses this. */
  shift?: boolean;
  onHover?: (id: string | null) => void;
  onSelect?: (id: string) => void;
}

function Points({ points, layout, active = null, highlightIds = null, hoveredId = null, selectedId = null, queries = [], reducedMotion, onHover, onSelect }: CohortMapProps) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const labels = useRef<(THREE.Group | null)[]>([]);
  const n = points.length;
  const current = useRef(new Float32Array(n * 3));
  const scales = useRef(new Float32Array(n).fill(0.01));
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);
  const indexOf = useMemo(() => new Map(points.map((p, i) => [p.id, i])), [points]);
  const isOn = (p: CohortPoint) => (highlightIds ? highlightIds.has(p.id) : !active || active.has(p.subtype));

  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    // Instances move every frame, so the cached bounding sphere must cover the whole layout.
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
    if (reducedMotion) {
      points.forEach((p, i) => current.current.set(p[layout], i * 3));
    }
  }, [points, layout, reducedMotion]);

  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    points.forEach((p, i) => {
      color.set(SUBTYPE_COLORS[p.subtype]);
      if (!(highlightIds ? highlightIds.has(p.id) : !active || active.has(p.subtype))) color.lerp(FIELD, highlightIds ? 0.86 : 0.82);
      m.setColorAt(i, color);
    });
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [points, active, highlightIds, color]);

  const only = active && active.size === 1 ? [...active][0] : null;
  const hoveredIndex = hoveredId ? (indexOf.get(hoveredId) ?? -1) : -1;
  const selectedIndex = selectedId ? (indexOf.get(selectedId) ?? -1) : -1;

  useFrame((_, dt) => {
    const m = mesh.current;
    if (!m) return;
    const k = reducedMotion ? 1 : 1 - Math.exp(-Math.min(dt, 0.05) * 2.6);
    const sums = SUBTYPES.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) {
      const p = points[i];
      const target = p[layout];
      const c = current.current;
      c[i * 3] += (target[0] - c[i * 3]) * k;
      c[i * 3 + 1] += (target[1] - c[i * 3 + 1]) * k;
      c[i * 3 + 2] += (target[2] - c[i * 3 + 2]) * k;
      const on = isOn(p);
      const goal = i === selectedIndex ? 2.3 : i === hoveredIndex ? 2 : on ? (highlightIds ? 1.45 : 1) : highlightIds ? 0.5 : 0.55;
      scales.current[i] += (goal - scales.current[i]) * (reducedMotion ? 1 : 1 - Math.exp(-Math.min(dt, 0.05) * 9));
      dummy.position.set(c[i * 3], c[i * 3 + 1], c[i * 3 + 2]);
      dummy.scale.setScalar(scales.current[i]);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      if (on) {
        const s = sums[SUBTYPES.indexOf(p.subtype)];
        s[0] += c[i * 3];
        s[1] += c[i * 3 + 1];
        s[2] += c[i * 3 + 2];
        s[3] += 1;
      }
    }
    m.instanceMatrix.needsUpdate = true;
    sums.forEach((s, j) => {
      const g = labels.current[j];
      if (!g) return;
      g.visible = only === SUBTYPES[j] && s[3] > 0;
      if (s[3] > 0) g.position.set(s[0] / s[3], s[1] / s[3], s[2] / s[3]);
    });
  });

  const idAt = (e: ThreeEvent<PointerEvent | MouseEvent>) => (e.instanceId == null ? null : points[e.instanceId]?.id ?? null);

  return (
    <>
      <instancedMesh
        ref={mesh}
        args={[undefined, undefined, n]}
        frustumCulled={false}
        onPointerMove={(e) => {
          e.stopPropagation();
          onHover?.(idAt(e));
        }}
        onPointerOut={() => onHover?.(null)}
        onClick={(e) => {
          if (e.delta > 4) return;
          e.stopPropagation();
          const id = idAt(e);
          if (id) onSelect?.(id);
        }}
      >
        <sphereGeometry args={[RADIUS, 20, 14]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>

      {queries.map((q, i) => (
        <QueryMarker key={q.id} query={q} layout={layout} delay={0.2 + i * 0.35} reducedMotion={reducedMotion} />
      ))}

      {selectedIndex >= 0 && <SelectionRing position={() => current.current.subarray(selectedIndex * 3, selectedIndex * 3 + 3)} />}

      {SUBTYPES.map((code, j) => (
        <group key={code} ref={(g) => void (labels.current[j] = g)}>
          <Billboard>
            <SubtypeLabel code={code} />
          </Billboard>
        </group>
      ))}
    </>
  );
}

const EASE_OUT = (t: number) => 1 - Math.pow(1 - t, 3);

/** A new sample flying in from outside the cohort and settling at its place, with a pulsing ring. */
function QueryMarker({ query, layout, delay, reducedMotion }: { query: QueryPoint; layout: LayoutKey; delay: number; reducedMotion: boolean }) {
  const group = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const clock = useRef(0);
  const current = useRef(new THREE.Vector3());
  const start = useMemo(() => new THREE.Vector3(...query.position.pca).normalize().multiplyScalar(2.8), [query]);
  const target = useMemo(() => new THREE.Vector3(), []);
  const color = SUBTYPE_COLORS[query.subtype];

  useFrame((_, dt) => {
    clock.current += Math.min(dt, 0.05);
    target.set(...query.position[layout]);
    const fly = reducedMotion ? 1 : Math.min(1, Math.max(0, (clock.current - delay) / 1.5));
    if (fly < 1) current.current.lerpVectors(start, target, EASE_OUT(fly));
    else current.current.lerp(target, reducedMotion ? 1 : 1 - Math.exp(-Math.min(dt, 0.05) * 2.6));
    group.current?.position.copy(current.current);
    if (group.current) group.current.visible = clock.current >= delay || reducedMotion;
    if (ring.current && !reducedMotion) ring.current.scale.setScalar(1 + 0.18 * Math.sin(clock.current * 3));
  });

  return (
    <group ref={group} visible={false}>
      <Billboard>
        <mesh renderOrder={20}>
          <circleGeometry args={[0.2, 40]} />
          <meshBasicMaterial color={color} transparent opacity={0.22} depthWrite={false} depthTest={false} toneMapped={false} />
        </mesh>
        <mesh ref={ring} renderOrder={21}>
          <ringGeometry args={[0.105, 0.118, 48]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.95} depthWrite={false} depthTest={false} toneMapped={false} />
        </mesh>
      </Billboard>
      <mesh renderOrder={22}>
        <sphereGeometry args={[0.05, 24, 18]} />
        <meshBasicMaterial color="#ffffff" depthTest={false} toneMapped={false} />
      </mesh>
      <Billboard>
        <SubtypeLabel code={query.subtype} />
      </Billboard>
    </group>
  );
}

function SelectionRing({ position }: { position: () => ArrayLike<number> }) {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    const p = position();
    group.current?.position.set(p[0], p[1], p[2]);
  });
  return (
    <group ref={group}>
      <Billboard>
        <mesh>
          <ringGeometry args={[0.085, 0.095, 48]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
      </Billboard>
    </group>
  );
}

// Text is drawn to a small canvas texture so labels stay crisp and need no font loading inside WebGL.
function SubtypeLabel({ code }: { code: Subtype }) {
  const texture = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 96;
    const g = c.getContext("2d")!;
    g.font = "600 44px 'IBM Plex Sans', system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.lineWidth = 10;
    g.strokeStyle = "rgba(14,10,34,0.9)";
    g.strokeText(code, 128, 48);
    g.fillStyle = "#f4f2f8";
    g.fillText(code, 128, 48);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [code]);
  return (
    <mesh position={[0, 0.17, 0]} renderOrder={10}>
      <planeGeometry args={[0.32, 0.12]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} depthTest={false} toneMapped={false} />
    </mesh>
  );
}

function Frame() {
  const geometries = useMemo(() => {
    const sphere = new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(1.1, 2));
    const ring = (axis: "x" | "y" | "z") => {
      const pts = Array.from({ length: 128 }, (_, i) => {
        const a = (i / 128) * Math.PI * 2;
        const [u, v] = [Math.cos(a) * 1.1, Math.sin(a) * 1.1];
        return axis === "x" ? new THREE.Vector3(0, u, v) : axis === "y" ? new THREE.Vector3(u, 0, v) : new THREE.Vector3(u, v, 0);
      });
      return new THREE.BufferGeometry().setFromPoints(pts);
    };
    return { sphere, rings: [ring("x"), ring("y"), ring("z")] };
  }, []);
  return (
    <group>
      <lineSegments geometry={geometries.sphere}>
        <lineBasicMaterial color="#8c82d6" transparent opacity={0.07} depthWrite={false} />
      </lineSegments>
      {geometries.rings.map((g, i) => (
        <lineLoop key={i} geometry={g}>
          <lineBasicMaterial color="#8c82d6" transparent opacity={0.22} depthWrite={false} />
        </lineLoop>
      ))}
    </group>
  );
}

// Fit the sphere to the canvas and, on wide screens, push the cloud right of the legend and title.
// The view offset moves the picture only; the camera still orbits the cloud's own centre.
function Framing({ shift }: { shift: boolean }) {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const aspect = size.width / size.height;
    cam.position.setLength(Math.max(3.9, 4.2 / aspect));
    if (shift && size.width > 900) cam.setViewOffset(size.width, size.height, -0.13 * size.width, 0.03 * size.height, size.width, size.height);
    else cam.clearViewOffset();
    cam.updateProjectionMatrix();
  }, [camera, shift, size.width, size.height]);
  return null;
}

export function CohortMap(props: CohortMapProps) {
  const interacting = !!props.hoveredId || !!props.selectedId;
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [0, 0.15, 3.3], fov: 38 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      style={{ touchAction: "pan-y" }}
      aria-hidden="true"
    >
      <Framing shift={props.shift ?? false} />
      <Frame />
      <Points {...props} />
      <OrbitControls
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        minDistance={1.8}
        maxDistance={5}
        rotateSpeed={0.6}
        autoRotate={!props.reducedMotion && !interacting}
        autoRotateSpeed={0.5}
      />
    </Canvas>
  );
}
