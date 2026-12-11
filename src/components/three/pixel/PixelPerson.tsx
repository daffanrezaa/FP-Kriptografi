'use client';

import { useMemo, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { armsFor, H, paint, W, type Frame, type Pose, type Variant } from './paint';

export type { Pose, Variant };

type V3 = [number, number, number];

/** Pixel size in world units: an adult sprite (34 px) stands about 1.56 m tall. */
const PX = 0.046;

const cache = new Map<string, { tex: THREE.CanvasTexture; hand: [number, number] }>();
function frameTexture(variant: Variant, f: Frame) {
  const key = `${variant}|${f.left}|${f.right}|${f.walk}|${+f.blink}|${+f.mouth}|${+f.alt}`;
  let hit = cache.get(key);
  if (!hit) {
    const { canvas, hand } = paint(variant, f);
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    hit = { tex, hand };
    cache.set(key, hit);
  }
  return hit;
}

export interface PixelPersonProps {
  variant: Variant;
  position: V3;
  /** Direction the person faces (radians, 0 = +z). Decides which way the sprite looks. */
  facing?: number;
  pose?: Pose;
  talking?: boolean;
  rightHand?: ReactNode;
  scale?: number;
  onClick?: () => void;
  label?: string;
}

/**
 * A pixel-art person standing in the 3D room. The sprite always turns to the camera, is mirrored
 * to look the way the person faces, walks to `position`, blinks, talks and plays its pose. On
 * hover it waves at the viewer.
 */
export function PixelPerson({ variant, position, facing = 0, pose = 'idle', talking = false, rightHand, scale = 1, onClick }: PixelPersonProps) {
  const [hover, setHover] = useState(false);
  const root = useRef<THREE.Group>(null);
  const board = useRef<THREE.Group>(null);
  const sprite = useRef<THREE.Mesh>(null);
  const item = useRef<THREE.Group>(null);
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ map: frameTexture(variant, { left: 'down', right: 'down', walk: -1, blink: false, mouth: false, alt: false }).tex, alphaTest: 0.5, side: THREE.DoubleSide, toneMapped: false }),
    [variant],
  );
  const state = useRef({ init: false, yaw: facing, phase: 0, blinkAt: 2 + (variant.length % 3), flip: 1 });
  const right = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock, camera }, dt) => {
    const g = root.current;
    if (!g) return;
    const s = state.current;
    const t = clock.elapsedTime;
    if (!s.init) {
      g.position.set(...position);
      s.init = true;
    }

    // walk toward the target spot
    const dx = position[0] - g.position.x;
    const dz = position[2] - g.position.z;
    const dist = Math.hypot(dx, dz);
    const walking = dist > 0.03;
    if (walking) {
      const step = Math.min(dist, dt * 1.1);
      g.position.x += (dx / dist) * step;
      g.position.z += (dz / dist) * step;
      s.phase += dt * 7;
      s.yaw = Math.atan2(dx, dz);
    } else s.yaw = facing;
    g.position.y = position[1];

    // turn the sprite to the camera; mirror it so it looks the way the person faces
    if (board.current) board.current.rotation.y = Math.atan2(camera.position.x - g.position.x, camera.position.z - g.position.z);
    right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    const side = Math.sin(s.yaw) * right.x + Math.cos(s.yaw) * right.z;
    if (Math.abs(side) > 0.15) s.flip = side >= 0 ? 1 : -1;

    const alt = Math.floor(t * 3.2) % 2 === 1;
    const [left, rightArm] = armsFor(hover && !walking ? 'wave' : walking ? 'idle' : pose, alt);
    let blink = false;
    if (t > s.blinkAt) {
      blink = t - s.blinkAt < 0.13;
      if (!blink) s.blinkAt = t + 2.2 + Math.random() * 3;
    }
    const f: Frame = {
      left,
      right: rightArm,
      walk: walking ? Math.floor(s.phase / Math.PI) % 2 : -1,
      blink,
      mouth: (talking || hover) && Math.floor(t * 7) % 2 === 0,
      alt,
    };
    const { tex, hand } = frameTexture(variant, f);
    const mat = sprite.current?.material as THREE.MeshBasicMaterial | undefined;
    if (mat && mat.map !== tex) mat.map = tex;

    // one-pixel bob: breathing when standing, a step bounce when walking
    const bob = walking ? (Math.floor(s.phase / (Math.PI / 2)) % 2) * PX : Math.floor(t * 1.4) % 2 ? PX * 0.5 : 0;
    if (sprite.current) {
      sprite.current.scale.x = s.flip;
      sprite.current.position.y = (H * PX) / 2 + bob;
    }
    if (item.current) item.current.position.set((hand[0] + 0.5 - W / 2) * PX * s.flip, (H - hand[1] - 0.5) * PX + bob, 0.02);
  });

  const over = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHover(true);
    document.body.style.cursor = 'pointer';
  };
  const out = () => {
    setHover(false);
    document.body.style.cursor = '';
  };

  return (
    <group ref={root} scale={scale}>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.01, 0]} userData={{ noShadow: true }}>
        <circleGeometry args={[0.36, 24]} />
        <meshBasicMaterial color="#5b4a3a" transparent opacity={0.18} depthWrite={false} />
      </mesh>
      <group ref={board}>
        <mesh
          ref={sprite}
          material={material}
          userData={{ noShadow: true }}
          onPointerOver={over}
          onPointerOut={out}
          onClick={(e) => (e.stopPropagation(), onClick?.())}
        >
          <planeGeometry args={[W * PX, H * PX]} />
        </mesh>
        <group ref={item}>
          <group rotation-y={-Math.PI / 2}>{rightHand}</group>
        </group>
      </group>
    </group>
  );
}
