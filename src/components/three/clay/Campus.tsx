'use client';

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import { canvasMaterial, clayMaterial, glossy, labelTexture, woodMaterial } from './materials';

type V3 = [number, number, number];

function useWood(tint = '#ffffff') {
  return useMemo(() => woodMaterial(tint), [tint]);
}

function Label({ text, position, size, bg = '#ffffff', fg = '#2b2f3a', rotation }: { text: string; position: V3; size: [number, number]; bg?: string; fg?: string; rotation?: V3 }) {
  const map = useMemo(() => labelTexture(text, { bg, fg, w: 512, h: Math.round((512 * size[1]) / size[0]), size: 74 }), [text, bg, fg, size]);
  return (
    <mesh position={position} rotation={rotation} userData={{ noShadow: true }}>
      <planeGeometry args={size} />
      <meshPhysicalMaterial map={map} roughness={0.5} />
    </mesh>
  );
}

/** A floor slab the set stands on, slightly raised with a rounded edge, like a diorama base. */
export function SetBase({ size = [7, 4.2], color = '#e9e3d8' }: { size?: [number, number]; color?: string }) {
  const mat = useMemo(() => clayMaterial(color, 0.85), [color]);
  const tile = useMemo(() => clayMaterial('#ddd5c7', 0.9), []);
  return (
    <group>
      <RoundedBox args={[size[0], 0.12, size[1]]} radius={0.05} smoothness={4} position={[0, 0.06, 0]} material={mat} />
      {Array.from({ length: Math.floor(size[0] / 0.7) - 1 }, (_, i) => (
        <mesh key={i} material={tile} position={[-size[0] / 2 + 0.7 * (i + 1), 0.121, 0]} userData={{ noShadow: true }}>
          <boxGeometry args={[0.012, 0.002, size[1] - 0.1]} />
        </mesh>
      ))}
    </group>
  );
}

/** Back wall with a window, a clock and a notice board. */
export function BackWall({ width = 7, z = -2.1, notice = 'KUESIONER IPD\nSEMESTER GANJIL' }: { width?: number; z?: number; notice?: string }) {
  const wall = useMemo(() => clayMaterial('#f1e9dc', 0.9), []);
  const trim = useMemo(() => clayMaterial('#d6c3a6', 0.7), []);
  const frame = useMemo(() => clayMaterial('#f7f5f0', 0.5), []);
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#bcd9f2', roughness: 0.1, emissive: '#9cc7ef', emissiveIntensity: 0.25 }), []);
  const cork = useMemo(() => canvasMaterial('#c79a63'), []);
  const pinRed = useMemo(() => glossy('#d64545'), []);
  const pinBlue = useMemo(() => glossy('#3f6fd6'), []);
  const hand = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (hand.current) hand.current.rotation.z = -clock.elapsedTime * 0.5;
  });
  return (
    <group position={[0, 0, z]}>
      <RoundedBox args={[width, 2.7, 0.16]} radius={0.04} smoothness={3} position={[0, 1.47, 0]} material={wall} />
      <mesh material={trim} position={[0, 0.2, 0.09]}>
        <boxGeometry args={[width, 0.16, 0.04]} />
      </mesh>
      {/* window */}
      <group position={[width / 2 - 1.3, 1.75, 0.09]}>
        <RoundedBox args={[1.5, 1.15, 0.06]} radius={0.03} smoothness={3} material={frame} />
        {[-0.36, 0.36].map((x) => (
          <mesh key={x} material={glass} position={[x, 0, 0.032]}>
            <planeGeometry args={[0.66, 1.03]} />
          </mesh>
        ))}
        <RoundedBox args={[1.62, 0.08, 0.14]} radius={0.02} smoothness={3} position={[0, -0.6, 0.05]} material={frame} />
      </group>
      {/* clock */}
      <group position={[0, 2.38, 0.1]}>
        <mesh material={trim} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.2, 0.2, 0.05, 40]} />
        </mesh>
        <mesh material={frame} position={[0, 0, 0.027]}>
          <circleGeometry args={[0.17, 40]} />
        </mesh>
        <mesh ref={hand} material={trim} position={[0, 0, 0.03]}>
          <boxGeometry args={[0.012, 0.15, 0.005]} />
        </mesh>
        <mesh material={trim} position={[0.03, 0.02, 0.031]} rotation-z={-1}>
          <boxGeometry args={[0.014, 0.1, 0.005]} />
        </mesh>
      </group>
      {/* notice board */}
      <group position={[-width / 2 + 1.25, 1.7, 0.09]}>
        <RoundedBox args={[1.3, 0.9, 0.05]} radius={0.03} smoothness={3} material={cork} />
        <Label text={notice} position={[-0.12, 0.12, 0.03]} size={[0.75, 0.42]} fg="#3b3f6b" rotation={[0, 0, 0.03]} />
        <Label text="1 NRP = 1 SUARA" position={[0.38, -0.25, 0.03]} size={[0.44, 0.24]} bg="#fff4b8" fg="#6b4a1a" rotation={[0, 0, -0.06]} />
        {[[-0.48, 0.33], [0.24, 0.33], [0.2, -0.16]].map(([x = 0, y = 0], i) => (
          <mesh key={i} material={i === 1 ? pinRed : pinBlue} position={[x, y, 0.05]}>
            <sphereGeometry args={[0.022, 12, 10]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** Service counter of the academic office (BAA): wooden front, white top, sign, laptop, stamp and ink pad. */
export function Counter({ position, stampDown = 0 }: { position: V3; stampDown?: number }) {
  const wood = useWood('#f1dcc4');
  const top = useMemo(() => clayMaterial('#f6f4ef', 0.4), []);
  const dark = useMemo(() => clayMaterial('#3c3f48', 0.5), []);
  const screen = useMemo(() => new THREE.MeshStandardMaterial({ color: '#1d2433', emissive: '#4f7bd9', emissiveIntensity: 0.35, roughness: 0.2 }), []);
  const ink = useMemo(() => clayMaterial('#3a4fae', 0.4), []);
  const handle = useMemo(() => glossy('#b5462f'), []);
  const book = useMemo(() => clayMaterial('#2f6f5f', 0.6), []);
  const stamp = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (stamp.current) stamp.current.position.y = THREE.MathUtils.damp(stamp.current.position.y, 1.17 - stampDown * 0.09, 12, dt);
  });
  return (
    <group position={position}>
      <RoundedBox args={[1.5, 1.0, 0.6]} radius={0.05} smoothness={4} position={[0, 0.62, 0]} material={wood} />
      {[-0.45, 0, 0.45].map((x) => (
        <RoundedBox key={x} args={[0.4, 0.7, 0.02]} radius={0.02} smoothness={3} position={[x, 0.6, 0.305]} material={wood} />
      ))}
      <RoundedBox args={[1.62, 0.06, 0.72]} radius={0.025} smoothness={4} position={[0, 1.14, 0.02]} material={top} />
      <Label text="LOKET BAA" position={[0, 0.92, 0.33]} size={[0.8, 0.18]} bg="#2f4f8f" fg="#ffffff" />
      {/* laptop */}
      <group position={[-0.42, 1.17, -0.08]} rotation-y={0.5}>
        <RoundedBox args={[0.42, 0.02, 0.3]} radius={0.008} smoothness={2} material={dark} />
        <group position={[0, 0.01, -0.15]} rotation-x={-1.25}>
          <RoundedBox args={[0.42, 0.015, 0.3]} radius={0.008} smoothness={2} position={[0, 0, 0.15]} material={dark} />
          <mesh material={screen} position={[0, 0.009, 0.15]} rotation-x={-Math.PI / 2}>
            <planeGeometry args={[0.38, 0.26]} />
          </mesh>
        </group>
      </group>
      {/* ink pad and stamp */}
      <RoundedBox args={[0.2, 0.03, 0.14]} radius={0.01} smoothness={2} position={[0.42, 1.18, 0.05]} material={dark} />
      <mesh material={ink} position={[0.42, 1.196, 0.05]} userData={{ noShadow: true }}>
        <boxGeometry args={[0.17, 0.004, 0.11]} />
      </mesh>
      <group ref={stamp} position={[0.12, 1.17, 0.1]}>
        <RoundedBox args={[0.1, 0.035, 0.07]} radius={0.01} smoothness={2} position={[0, 0.02, 0]} material={ink} />
        <mesh material={handle} position={[0, 0.07, 0]}>
          <cylinderGeometry args={[0.018, 0.022, 0.07, 14]} />
        </mesh>
        <mesh material={handle} position={[0, 0.115, 0]}>
          <sphereGeometry args={[0.032, 16, 12]} />
        </mesh>
      </group>
      {/* logbook: NRP list the counter keeps */}
      <group position={[0.05, 1.175, -0.15]} rotation-y={-0.2}>
        <RoundedBox args={[0.34, 0.03, 0.24]} radius={0.01} smoothness={2} material={book} />
        <Label text={'NRP      c\n5025…   3fa1…\n5025…   91c0…'} position={[0, 0.017, 0]} size={[0.3, 0.2]} rotation={[-Math.PI / 2, 0, 0]} fg="#2b2f3a" />
      </group>
    </group>
  );
}

/** Clear evaluation box with a slot; ballots inside pile up as `count` grows. */
export function BallotBox({ position, count = 3, glow = 0, tone = 'ok' }: { position: V3; count?: number; glow?: number; tone?: 'ok' | 'bad' }) {
  const acrylic = useMemo(() => new THREE.MeshStandardMaterial({ color: '#e8f2ff', roughness: 0.08, transparent: true, opacity: 0.32, depthWrite: false }), []);
  const lid = useMemo(() => clayMaterial('#2f4f8f', 0.45), []);
  const table = useWood('#e9d2b8');
  const paper = useMemo(() => clayMaterial('#fbfaf5', 0.8), []);
  const glowMat = useRef<THREE.MeshBasicMaterial>(null);
  useFrame((_, dt) => {
    if (glowMat.current) glowMat.current.opacity = THREE.MathUtils.damp(glowMat.current.opacity, glow * 0.35, 6, dt);
  });
  const papers = useMemo(() => {
    const r = (i: number) => ((Math.sin(i * 91.7) + 1) / 2) % 1;
    return Array.from({ length: 14 }, (_, i) => ({ x: (r(i) - 0.5) * 0.34, z: (r(i + 7) - 0.5) * 0.24, ry: r(i + 3) * 3, y: 0.012 * i }));
  }, []);
  return (
    <group position={position}>
      {/* small table */}
      <RoundedBox args={[0.8, 0.05, 0.6]} radius={0.02} smoothness={3} position={[0, 0.75, 0]} material={table} />
      {[[-0.34, -0.24], [0.34, -0.24], [-0.34, 0.24], [0.34, 0.24]].map(([x = 0, z = 0]) => (
        <mesh key={`${x}${z}`} material={table} position={[x, 0.37, z]}>
          <cylinderGeometry args={[0.025, 0.02, 0.74, 10]} />
        </mesh>
      ))}
      <group position={[0, 0.775, 0]}>
        <mesh material={acrylic} position={[0, 0.25, 0]}>
          <boxGeometry args={[0.48, 0.5, 0.36]} />
        </mesh>
        <RoundedBox args={[0.52, 0.04, 0.4]} radius={0.015} smoothness={3} position={[0, 0.52, 0]} material={lid} />
        <mesh position={[0, 0.541, 0]} userData={{ noShadow: true }}>
          <boxGeometry args={[0.28, 0.005, 0.035]} />
          <meshStandardMaterial color="#111" />
        </mesh>
        <Label text="KOTAK EVALUASI" position={[0, 0.3, 0.182]} size={[0.38, 0.09]} bg="#2f4f8f" fg="#ffffff" />
        {papers.slice(0, Math.min(papers.length, count)).map((p, i) => (
          <mesh key={i} material={paper} position={[p.x, 0.01 + p.y, p.z]} rotation={[-Math.PI / 2, 0, p.ry]}>
            <boxGeometry args={[0.16, 0.11, 0.006]} />
          </mesh>
        ))}
        <mesh position={[0, 0.25, 0]} userData={{ noShadow: true }}>
          <boxGeometry args={[0.56, 0.6, 0.44]} />
          <meshBasicMaterial ref={glowMat} color={tone === 'ok' ? '#7fe3a0' : '#f06a5a'} transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>
    </group>
  );
}

export function Desk({ position, rotation = 0, laptop = false }: { position: V3; rotation?: number; laptop?: boolean }) {
  const wood = useWood('#f3dfc7');
  const metal = useMemo(() => new THREE.MeshStandardMaterial({ color: '#5a5f6b', metalness: 0.6, roughness: 0.35 }), []);
  const dark = useMemo(() => clayMaterial('#3c3f48', 0.5), []);
  return (
    <group position={position} rotation-y={rotation}>
      <RoundedBox args={[1.0, 0.05, 0.55]} radius={0.02} smoothness={3} position={[0, 0.74, 0]} material={wood} />
      {[[-0.45, -0.22], [0.45, -0.22], [-0.45, 0.22], [0.45, 0.22]].map(([x = 0, z = 0]) => (
        <mesh key={`${x}${z}`} material={metal} position={[x, 0.37, z]}>
          <cylinderGeometry args={[0.018, 0.018, 0.73, 10]} />
        </mesh>
      ))}
      {laptop && (
        <group position={[0.22, 0.77, -0.05]} rotation-y={-0.3}>
          <RoundedBox args={[0.34, 0.016, 0.24]} radius={0.006} smoothness={2} material={dark} />
          <RoundedBox args={[0.34, 0.012, 0.24]} radius={0.006} smoothness={2} position={[0, 0.11, -0.12]} rotation-x={-1.25} material={dark} />
        </group>
      )}
    </group>
  );
}

export function Chair({ position, rotation = 0, color = '#5d7fc9' }: { position: V3; rotation?: number; color?: string }) {
  const shell = useMemo(() => clayMaterial(color, 0.5), [color]);
  const metal = useMemo(() => new THREE.MeshStandardMaterial({ color: '#5a5f6b', metalness: 0.6, roughness: 0.35 }), []);
  return (
    <group position={position} rotation-y={rotation}>
      <RoundedBox args={[0.42, 0.05, 0.4]} radius={0.02} smoothness={3} position={[0, 0.46, 0]} material={shell} />
      <RoundedBox args={[0.42, 0.42, 0.04]} radius={0.02} smoothness={3} position={[0, 0.7, -0.19]} rotation-x={-0.1} material={shell} />
      {[[-0.18, -0.16], [0.18, -0.16], [-0.18, 0.16], [0.18, 0.16]].map(([x = 0, z = 0]) => (
        <mesh key={`${x}${z}`} material={metal} position={[x, 0.23, z]}>
          <cylinderGeometry args={[0.014, 0.014, 0.46, 8]} />
        </mesh>
      ))}
    </group>
  );
}

export function Plant({ position, scale = 1 }: { position: V3; scale?: number }) {
  const pot = useMemo(() => clayMaterial('#c96f4a', 0.6), []);
  const leaf = useMemo(() => clayMaterial('#5f9a5a', 0.55), []);
  const leaves = useMemo(
    () =>
      Array.from({ length: 9 }, (_, i) => ({
        ry: (i / 9) * Math.PI * 2,
        rx: 0.5 + (i % 3) * 0.18,
        s: 0.85 + (i % 2) * 0.25,
      })),
    [],
  );
  return (
    <group position={position} scale={scale}>
      <mesh material={pot} position={[0, 0.16, 0]}>
        <cylinderGeometry args={[0.16, 0.12, 0.32, 24]} />
      </mesh>
      <mesh material={pot} position={[0, 0.32, 0]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.16, 0.02, 8, 24]} />
      </mesh>
      {leaves.map((l, i) => (
        <group key={i} position={[0, 0.3, 0]} rotation={[0, l.ry, 0]}>
          <mesh material={leaf} position={[0, 0.2 * l.s, 0.1 * l.s]} rotation-x={l.rx} scale={[0.07 * l.s, 0.24 * l.s, 0.018]}>
            <sphereGeometry args={[1, 14, 10]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * A rolling whiteboard frame. Children are drawn on the writing surface (local plane z = 0.035,
 * size `board`).
 */
export function Whiteboard({ position, board = [3.2, 2.2], floor, children }: { position: V3; board?: [number, number]; floor?: number; children?: React.ReactNode }) {
  const frame = useMemo(() => new THREE.MeshStandardMaterial({ color: '#c8ccd4', metalness: 0.55, roughness: 0.3 }), []);
  const surface = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fbfbf8', roughness: 0.22 }), []);
  const leg = useMemo(() => new THREE.MeshStandardMaterial({ color: '#6b707c', metalness: 0.6, roughness: 0.35 }), []);
  const wheel = useMemo(() => clayMaterial('#2c2e35', 0.5), []);
  const markers = useMemo(() => ['#2f5fc9', '#c93b3b', '#2c8a4b'].map((c) => glossy(c)), []);
  const [w, h] = board;
  const down = floor ?? position[1]; // distance from the board centre to the floor
  const legLen = down + h / 2 + 0.05;
  return (
    <group position={position}>
      <RoundedBox args={[w + 0.12, h + 0.12, 0.06]} radius={0.03} smoothness={3} material={frame} />
      <mesh material={surface} position={[0, 0, 0.031]} userData={{ noShadow: true }}>
        <planeGeometry args={[w, h]} />
      </mesh>
      <RoundedBox args={[w * 0.6, 0.04, 0.1]} radius={0.015} smoothness={2} position={[0, -h / 2 - 0.06, 0.07]} material={frame} />
      {markers.map((m, i) => (
        <mesh key={i} material={m} position={[-0.3 + i * 0.16, -h / 2 - 0.025, 0.08]} rotation-z={Math.PI / 2}>
          <capsuleGeometry args={[0.014, 0.1, 4, 10]} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <group key={s} position={[(s * (w + 0.16)) / 2, 0, -0.02]}>
          <mesh material={leg} position={[0, h / 2 + 0.05 - legLen / 2, 0]}>
            <cylinderGeometry args={[0.025, 0.025, legLen, 10]} />
          </mesh>
          <mesh material={leg} position={[0, -down + 0.1, 0]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.022, 0.022, 0.62, 10]} />
          </mesh>
          {[-0.28, 0.28].map((z) => (
            <mesh key={z} material={wheel} position={[0, -down + 0.04, z]}>
              <sphereGeometry args={[0.04, 12, 10]} />
            </mesh>
          ))}
        </group>
      ))}
      <group position={[0, 0, 0.035]}>{children}</group>
    </group>
  );
}

export type EnvelopeState = 'paper' | 'sealed' | 'stamped' | 'open' | 'ballot';

/**
 * The carbon-lined envelope of the blind signature. `paper`: the evaluation slip m alone;
 * `sealed`: slip inside an envelope whose lining is carbon paper (blinded); `stamped`: the stamp
 * mark shows on the outside and has transferred through the carbon; `open`: envelope peeled away,
 * slip carries the stamp (unblinded token); `ballot`: the slip folded, ready for the box.
 */
export function Envelope({ state, scale = 1 }: { state: EnvelopeState; scale?: number }) {
  const paper = useMemo(() => clayMaterial('#fbfaf5', 0.8), []);
  const env = useMemo(() => canvasMaterial('#e9d3a8'), []);
  const carbon = useMemo(() => clayMaterial('#2c3566', 0.35), []);
  const stampMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3a4fae', roughness: 0.6, transparent: true, opacity: 0.9 }), []);
  const line = useMemo(() => clayMaterial('#b7bccb', 0.8), []);
  const g = useRef<THREE.Group>(null);
  const flap = useRef<THREE.Group>(null);
  const envGroup = useRef<THREE.Group>(null);
  const slip = useRef<THREE.Group>(null);
  const closed = state === 'sealed' || state === 'stamped';
  const hasEnv = state !== 'paper' && state !== 'ballot';
  const stamped = state === 'stamped' || state === 'open' || state === 'ballot';

  useFrame((_, dt) => {
    if (flap.current) flap.current.rotation.x = THREE.MathUtils.damp(flap.current.rotation.x, closed ? 0 : -2.6, 7, dt);
    if (envGroup.current) {
      const target = hasEnv ? 1 : 0.001;
      const s = THREE.MathUtils.damp(envGroup.current.scale.x, target, 8, dt);
      envGroup.current.scale.setScalar(s);
      envGroup.current.visible = s > 0.01;
    }
    if (slip.current) {
      const y = state === 'open' ? 0.16 : 0;
      slip.current.position.y = THREE.MathUtils.damp(slip.current.position.y, y, 6, dt);
      const fold = state === 'ballot' ? 0.5 : 1;
      slip.current.scale.y = THREE.MathUtils.damp(slip.current.scale.y, fold, 8, dt);
    }
    if (g.current) g.current.rotation.z = Math.sin(performance.now() / 700) * 0.04;
  });

  return (
    <group ref={g} scale={scale}>
      <group ref={slip}>
        <RoundedBox args={[0.26, 0.17, 0.006]} radius={0.004} smoothness={2} material={paper} />
        {[0.045, 0.015, -0.015].map((y) => (
          <mesh key={y} material={line} position={[-0.02, y, 0.004]}>
            <boxGeometry args={[0.17, 0.009, 0.002]} />
          </mesh>
        ))}
        {stamped && (
          <mesh material={stampMat} position={[0.07, -0.045, 0.005]} rotation-z={0.2}>
            <ringGeometry args={[0.022, 0.032, 24]} />
          </mesh>
        )}
      </group>
      <group ref={envGroup}>
        <mesh material={carbon} position={[0, 0, 0.006]}>
          <boxGeometry args={[0.27, 0.18, 0.002]} />
        </mesh>
        <RoundedBox args={[0.3, 0.2, 0.012]} radius={0.005} smoothness={2} position={[0, 0, 0.012]} material={env} />
        <group ref={flap} position={[0, 0.1, 0.019]}>
          <mesh material={env} position={[0, -0.05, 0]} rotation-z={Math.PI}>
            <circleGeometry args={[0.15, 3, Math.PI / 2 - Math.PI / 3, (Math.PI * 2) / 3]} />
          </mesh>
        </group>
        {state === 'stamped' && (
          <mesh material={stampMat} position={[0.07, -0.045, 0.02]} rotation-z={0.2}>
            <ringGeometry args={[0.022, 0.032, 24]} />
          </mesh>
        )}
      </group>
    </group>
  );
}
