'use client';

import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Billboard, Line } from '@react-three/drei';
import type { Line2, LineSegments2 } from 'three-stdlib';
import { FLAT_SIZE, lineLattice, linePieces, planePosition, type Vec3 } from '@/lib/viz/layout';
import { makeStarGeometry } from '@/components/three/assets/shapes';
import { palette, roleColor, type Role } from '@/components/three/style/palette';
import { CameraRig as ClayCamera, Studio } from '@/components/three/clay/Studio';
import { BackWall, Chair, Desk, Plant, SetBase, Whiteboard } from '@/components/three/clay/Campus';
import { PixelPerson, type Pose } from '@/components/three/pixel/PixelPerson';
import { Toon } from '@/components/three/style/toon';
import { TextSprite } from '@/components/three/style/TextSprite';

export interface Highlight {
  key: string;
  x: number;
  y: number;
  role: Role;
  label: string;
  /** Short explanation drawn under the label, e.g. what this point is. */
  note?: string;
  glow?: boolean;
  at?: number;
}

export interface Arc {
  key: string;
  from: [number, number];
  to: [number, number];
  role: Role;
  dashed?: boolean;
  at: number;
  dur?: number;
}

export interface SceneProps {
  p: number;
  points: { x: number; y: number }[];
  /** Changes whenever a new step starts; restarts the step clock. */
  stepKey: string | number;
  highlights: Highlight[];
  /** y ≡ m·x + nu (mod p) or a vertical line x = verticalX, drawn from `at`. */
  line: (({ m: number; nu: number } | { verticalX: number }) & { at: number }) | null;
  arcs: Arc[];
  onPick?: (index: number) => void;
  /** Curve point the camera should move to for this step (null shows the whole board). */
  focus?: { x: number; y: number } | null;
  lecturerPose?: Pose;
  /** Where the camera sits and the lecturer stands when no step is focused; changing it slides both. */
  stage?: { cam: Vec3; look: Vec3; lecturer: Vec3; facing: number };
}

/** The curve board hangs on the classroom whiteboard at this centre and scale. */
const BOARD_C: Vec3 = [-0.45, 2.02, -1.2];
const BOARD_S = 0.38;

const STAR_LIFT = 0.16;
const LINE_LIFT = 0.12;
const POP = 0.4;
const LINE_DRAW = 1.05;

const StepClock = createContext<{ current: number }>({ current: 0 });
function useElapsed() {
  const start = useContext(StepClock);
  return () => (performance.now() - start.current) / 1000;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOutBack = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
const easeInOut = (t: number) => t * t * (3 - 2 * t);

export function CurveScene(props: SceneProps) {
  const clock = useRef(0);
  useLayoutEffect(() => {
    clock.current = performance.now();
  }, [props.stepKey]);
  const pos = (x: number, y: number, lift: number): Vec3 => planePosition(x, y, props.p, lift);
  // camera: whole board, or a close-up on this step's point
  // the board sits right of centre so the page intro on the left stays clear
  let cam: Vec3 = props.stage?.cam ?? [-0.75, 1.8, 5.4];
  let look: Vec3 = props.stage?.look ?? [-1.25, 1.62, -1.1];
  if (props.focus) {
    const q = planePosition(props.focus.x, props.focus.y, props.p);
    const w: Vec3 = [BOARD_C[0] + q[0] * BOARD_S, BOARD_C[1] + q[1] * BOARD_S, BOARD_C[2]];
    cam = [w[0] * 0.45 + 0.4, w[1] * 0.5 + 0.9, 3.6];
    look = [w[0] * 0.55 - 0.1, w[1] * 0.6 + 0.7, w[2]];
  }

  return (
    <StepClock.Provider value={clock}>
      <Studio extent={5} />
      <ClayCamera position={cam} target={look} parallax={0.25} />
      <group position={[0, 0, -0.2]}>
        <SetBase size={[7.6, 4.2]} />
        <BackWall width={7.6} z={-2.0} notice={'KRIPTOGRAFI\nKURVA ELIPTIK'} />
      </group>
      <Whiteboard position={[BOARD_C[0], BOARD_C[1], BOARD_C[2] - 0.05]} board={[2.75, 2.45]} floor={BOARD_C[1] - 0.12} />
      <PixelPerson
        variant="lecturer"
        position={props.stage?.lecturer ?? [2.05, 0.12, -1.15]}
        facing={props.stage?.facing ?? -0.45}
        pose={props.lecturerPose ?? 'point'}
        talking
      />
      <Desk position={[-2.75, 0.12, 0.9]} rotation={0.25} />
      <Chair position={[-2.95, 0.12, 1.45]} rotation={Math.PI + 0.25} />
      <Desk position={[2.7, 0.12, 0.9]} rotation={-0.25} laptop />
      <Chair position={[2.9, 0.12, 1.45]} rotation={Math.PI - 0.25} color="#d98a3e" />
      <Plant position={[3.4, 0.12, -1.6]} scale={1.15} />

      <group position={BOARD_C} scale={BOARD_S}>
        <group>
          <GridBoard p={props.p} opacity={1} mirror={props.arcs.some((a) => a.dashed)} />
          <CurveField points={props.points} pos={pos} onPick={props.onPick} />
          {props.line && <ChordLine key={`${props.stepKey}`} p={props.p} line={props.line} pos={pos} />}
          {props.arcs.map(({ key, ...a }) => (
            <ArcLine key={key} {...a} pos={pos} />
          ))}
          {props.highlights.map((h) => (
            <Marker
              key={h.key}
              position={pos(h.x, h.y, STAR_LIFT + 0.03)}
              role={h.role}
              label={h.label}
              note={h.note}
              glow={h.glow}
              at={h.at ?? -1}
              stepKey={props.stepKey}
            />
          ))}
        </group>
      </group>
    </StepClock.Provider>
  );
}

/** All affine curve points as clickable stars. */
function CurveField({
  points,
  pos,
  onPick,
}: {
  points: { x: number; y: number }[];
  pos: (x: number, y: number, lift: number) => Vec3;
  onPick?: (i: number) => void;
}) {
  const geo = useMemo(() => makeStarGeometry(0.06, 0.028, 0.025), []);
  const mesh = useRef<THREE.InstancedMesh>(null);
  const [hover, setHover] = useState<number | null>(null);

  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const dummy = new THREE.Object3D();
    const base = new THREE.Color('#6b7184');
    const hoverColor = new THREE.Color('#2E231D');
    points.forEach((pt, i) => {
      dummy.position.set(...pos(pt.x, pt.y, STAR_LIFT));
      dummy.scale.setScalar(i === hover ? 1.85 : 1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      m.setColorAt(i, i === hover ? hoverColor : base);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  useFrame(({ camera }) => {
    const m = mesh.current;
    if (!m) return;
    const inv = new THREE.Quaternion();
    m.parent?.getWorldQuaternion(inv);
    const q = inv.invert().multiply(camera.quaternion);
    const mat = new THREE.Matrix4();
    const p = new THREE.Vector3(),
      s = new THREE.Vector3(),
      r = new THREE.Quaternion();
    for (let i = 0; i < points.length; i++) {
      m.getMatrixAt(i, mat);
      mat.decompose(p, r, s);
      mat.compose(p, q, s);
      m.setMatrixAt(i, mat);
    }
    m.instanceMatrix.needsUpdate = true;
  });

  const hovered = hover === null ? null : points[hover];
  return (
    <>
      <instancedMesh
        ref={mesh}
        args={[geo, undefined, points.length]}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          if (e.instanceId !== undefined) onPick?.(e.instanceId);
        }}
        onPointerMove={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          if (e.instanceId !== undefined && e.instanceId !== hover) setHover(e.instanceId);
        }}
        onPointerOut={() => setHover(null)}
      >
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      {hovered && (
        <TextSprite
          position={pos(hovered.x, hovered.y, STAR_LIFT + 0.3)}
          text={`(${hovered.x}, ${hovered.y})`}
          color="#2F251F"
          border="rgba(47, 37, 31, 0.3)"
          background="rgba(255, 252, 246, 0.94)"
          size={0.036}
          mono
        />
      )}
    </>
  );
}

/** The line through P and Q in GF(p). */
function ChordLine({
  p,
  line,
  pos,
}: {
  p: number;
  line: NonNullable<SceneProps['line']>;
  pos: (x: number, y: number, lift: number) => Vec3;
}) {
  const elapsed = useElapsed();
  const { segments, dots } = useMemo(() => {
    const pieces: [number, number][][] =
      'verticalX' in line
        ? [
            [
              [line.verticalX, 0],
              [line.verticalX, p],
            ],
          ]
        : linePieces(p, line.m, line.nu);
    const lattice =
      'verticalX' in line ? Array.from({ length: p }, (_, y) => [line.verticalX, y] as [number, number]) : lineLattice(p, line.m, line.nu);
    return { segments: pieces, dots: lattice };
  }, [p, line]);

  const { segPoints, segX } = useMemo(() => {
    const pts: Vec3[] = [];
    const xs: number[] = [];
    for (const piece of segments) {
      const dense: [number, number][] = [];
      for (let i = 0; i < piece.length - 1; i++) {
        const [x0, y0] = piece[i]!,
          [x1, y1] = piece[i + 1]!;
        const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 1.5));
        for (let k = 0; k < n; k++) dense.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
      }
      dense.push(piece.at(-1)!);
      for (let i = 0; i < dense.length - 1; i++) {
        pts.push(pos(...dense[i]!, LINE_LIFT), pos(...dense[i + 1]!, LINE_LIFT));
        xs.push('verticalX' in line ? dense[i]![1] : dense[i]![0]);
      }
    }
    return { segPoints: pts, segX: xs };
  }, [segments, pos, line]);

  const lineRef = useRef<LineSegments2 | Line2>(null);
  const dotMesh = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame(() => {
    const t = clamp01((elapsed() - line.at) / LINE_DRAW);
    const front = easeInOut(t) * p;
    const geo = lineRef.current?.geometry as THREE.InstancedBufferGeometry | undefined;
    if (geo) geo.instanceCount = segX.filter((x) => x <= front).length;
    const m = dotMesh.current;
    if (!m) return;
    dots.forEach(([x, y], i) => {
      const order = 'verticalX' in line ? y : x;
      const s = order <= front ? easeOutBack(clamp01((front - order) / 8)) : 0;
      dummy.position.set(...pos(x, y, LINE_LIFT));
      dummy.scale.setScalar(Math.max(0.0001, s));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <Line ref={lineRef} points={segPoints} segments color={palette.blind} lineWidth={2.8} transparent opacity={0.92} />
      <instancedMesh ref={dotMesh} args={[undefined, undefined, dots.length]} userData={{ noShadow: true }}>
        <sphereGeometry args={[0.026, 8, 6]} />
        <meshBasicMaterial color="#FFFDF8" />
      </instancedMesh>
    </group>
  );
}

/** Reflection / hop arc between two points. */
function ArcLine({
  from,
  to,
  role,
  dashed,
  at,
  dur = 0.85,
  pos,
}: Omit<Arc, 'key'> & { pos: (x: number, y: number, lift: number) => Vec3 }) {
  const elapsed = useElapsed();
  const pts = useMemo(() => {
    const a = new THREE.Vector3(...pos(from[0], from[1], STAR_LIFT));
    const b = new THREE.Vector3(...pos(to[0], to[1], STAR_LIFT));
    const mid = a.clone().add(b).multiplyScalar(0.5);
    // bow the arc out of the board towards the camera
    return new THREE.QuadraticBezierCurve3(a, mid.add(new THREE.Vector3(0, 0, 0.85)), b).getPoints(64);
  }, [from, to, pos]);
  const lineRef = useRef<Line2>(null);
  const head = useRef<THREE.Group>(null);
  const headGeo = useMemo(() => makeStarGeometry(0.1, 0.045, 0.04), []);
  const segments = pts.length - 1;

  useFrame(() => {
    const t = clamp01((elapsed() - at) / dur);
    const shown = at < 0 ? 1 : easeInOut(t);
    const geo = lineRef.current?.geometry as THREE.InstancedBufferGeometry | undefined;
    if (geo) geo.instanceCount = Math.round(segments * shown);
    if (head.current) {
      head.current.visible = at >= 0 && t > 0 && t < 1;
      head.current.position.copy(pts[Math.min(segments, Math.round(segments * shown))]!);
    }
  });

  return (
    <group>
      <Line ref={lineRef} points={pts} color={roleColor[role]} lineWidth={3.2} dashed={dashed} dashSize={0.12} gapSize={0.08} />
      <group ref={head} visible={false}>
        <Billboard>
          <mesh geometry={headGeo} userData={{ noShadow: true }}>
            <Toon color={roleColor[role]} glow={1.25} />
          </mesh>
        </Billboard>
      </group>
    </group>
  );
}

/** Highlighted star marker with its label. */
function Marker({
  position,
  role,
  label,
  glow,
  at,
  stepKey,
  note,
}: Pick<Highlight, 'role' | 'label' | 'note' | 'glow'> & { position: Vec3; at: number; stepKey: string | number }) {
  const elapsed = useElapsed();
  const geo = useMemo(() => makeStarGeometry(0.19, 0.088, 0.06), []);
  const root = useRef<THREE.Group>(null);
  const star = useRef<THREE.Group>(null);

  useEffect(() => {
    // trigger reset when stepKey changes
  }, [at, stepKey]);

  useFrame(({ clock }) => {
    const t = at < 0 ? 1 : clamp01((elapsed() - at) / POP);
    if (root.current) root.current.scale.setScalar(Math.max(0.0001, easeOutBack(t)));
    if (star.current) star.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 2.8) * (glow ? 0.08 : 0.03));
  });

  return (
    <group position={position}>
      <group ref={root} scale={at < 0 ? 1 : 0.0001}>
        <Billboard>
          <group ref={star}>
            <mesh geometry={geo} userData={{ noShadow: true }}>
              <Toon color={roleColor[role]} glow={glow ? 1.35 : 1.05} />
            </mesh>
          </group>
        </Billboard>
        <TextSprite position={[0, 0.38, 0]} text={label} sub={note} color="#2F251F" background="rgba(255,252,246,0.95)" size={0.038} />
      </group>
    </group>
  );
}

/** Axes, grid and tick labels drawn on the whiteboard for the flat p × p view. */
function GridBoard({ p, opacity, mirror }: { p: number; opacity: number; mirror: boolean }) {
  const half = FLAT_SIZE / 2;
  const ticks = useMemo(() => [0, Math.floor(p / 4), Math.floor(p / 2), Math.floor((3 * p) / 4), p - 1], [p]);
  const gridPts = useMemo(() => {
    const out: Vec3[] = [];
    for (const t of ticks) {
      const s = (t / p - 0.5) * FLAT_SIZE;
      out.push([s, -half, -0.02], [s, half, -0.02], [-half, s, -0.02], [half, s, -0.02]);
    }
    return out;
  }, [p, ticks, half]);

  return (
    <group>
      <Line points={gridPts} segments color="#c3c9d6" lineWidth={1.2} transparent opacity={0.85 * opacity} />
      {ticks.map((t) => (
        <group key={t}>
          <TextSprite
            position={[(t / p - 0.5) * FLAT_SIZE, -half - 0.32, 0]}
            text={String(t)}
            color="#2F251F"
            background={null}
            size={0.03}
            mono
          />
          <TextSprite
            position={[-half - 0.34, (t / p - 0.5) * FLAT_SIZE, 0]}
            text={String(t)}
            color="#2F251F"
            background={null}
            size={0.03}
            mono
          />
        </group>
      ))}
      {mirror && (
        <>
          <Line
            points={[
              [-half, 0, 0.01],
              [half, 0, 0.01],
            ]}
            color={palette.ok}
            lineWidth={1.8}
            dashed
            dashSize={0.1}
            gapSize={0.08}
            transparent
            opacity={opacity}
          />
          <TextSprite position={[half - 0.72, 0.22, 0.02]} text={`cermin: y jadi ${p} − y`} color="#15803D" background={null} size={0.03} />
        </>
      )}
      <TextSprite position={[half + 0.38, -half - 0.32, 0]} text="x" color="#2f4f8f" background={null} size={0.04} />
      <TextSprite position={[-half - 0.34, half + 0.36, 0]} text="y" color="#2f4f8f" background={null} size={0.04} />
    </group>
  );
}
