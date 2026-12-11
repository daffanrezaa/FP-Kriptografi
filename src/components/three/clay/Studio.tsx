'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { EffectComposer, N8AO, Vignette } from '@react-three/postprocessing';

const STUDIO_BG = '#efe9df';

/**
 * Soft photo-studio set: a seamless warm off-white sweep, one large key light with soft
 * shadows, a reflection environment built from local light panels (nothing downloaded) and
 * ambient occlusion so creases and contact points read like a clay render.
 */
export function Studio({ extent = 6 }: { extent?: number }) {
  const shadows = useRef(true);
  useCastShadows(shadows);
  return (
    <>
      <color attach="background" args={[STUDIO_BG]} />
      <fog attach="fog" args={[STUDIO_BG, 12, 28]} />

      <hemisphereLight args={['#fff8ee', '#cdbfa8', 0.7]} />
      <directionalLight
        position={[4.5, 8, 5.5]}
        intensity={2.4}
        color="#fff6ea"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-radius={6}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-extent}
        shadow-camera-right={extent}
        shadow-camera-top={extent}
        shadow-camera-bottom={-extent}
        shadow-camera-near={1}
        shadow-camera-far={30}
      />
      <directionalLight position={[-6, 3, 2]} intensity={0.55} color="#c9d6ff" />

      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={2.2} color="#ffffff" position={[0, 6, 2]} rotation-x={Math.PI / 2} scale={[10, 6, 1]} />
        <Lightformer form="rect" intensity={1.1} color="#ffeedd" position={[6, 2, 4]} rotation-y={-Math.PI / 2.5} scale={[6, 4, 1]} />
        <Lightformer form="rect" intensity={0.8} color="#d8e0ff" position={[-6, 2, 3]} rotation-y={Math.PI / 2.5} scale={[6, 4, 1]} />
        <Lightformer form="ring" intensity={0.6} color="#ffffff" position={[0, 2, -8]} scale={4} />
      </Environment>

      {/* seamless sweep: floor that fades into the fogged background */}
      <mesh rotation-x={-Math.PI / 2} receiveShadow userData={{ noShadow: true }}>
        <circleGeometry args={[40, 64]} />
        <meshStandardMaterial color="#e9e2d6" roughness={0.95} />
      </mesh>

      <EffectComposer multisampling={0}>
        <N8AO aoRadius={0.35} intensity={2.2} distanceFalloff={0.6} quality="medium" halfRes />
        <Vignette offset={0.32} darkness={0.35} />
      </EffectComposer>
    </>
  );
}

/** Every mesh casts and receives shadows unless it opts out with userData.noShadow. */
function useCastShadows(enabled: React.RefObject<boolean>) {
  const scene = useThree((s) => s.scene);
  const last = useRef(0);
  useEffect(() => {
    last.current = 0;
  }, [scene]);
  useFrame(({ clock }) => {
    if (!enabled.current || clock.elapsedTime - last.current < 1) return;
    last.current = clock.elapsedTime;
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.Material & { transparent?: boolean };
      m.receiveShadow = true;
      m.castShadow = !m.userData.noShadow && !(mat && mat.transparent);
    });
  });
}

/**
 * Eases the camera toward a per-step shot and adds a little pointer parallax, so each step
 * visibly moves the view to its subject.
 */
export function CameraRig({ position, target, parallax = 0.35 }: { position: [number, number, number]; target: [number, number, number]; parallax?: number }) {
  const camera = useThree((s) => s.camera);
  const look = useRef(new THREE.Vector3(...target));
  const goal = useRef(new THREE.Vector3());
  const aim = useRef(new THREE.Vector3());
  const aspect = useThree((s) => s.size.width / s.size.height);
  useFrame(({ pointer }, dt) => {
    const k = 1 - Math.exp(-dt * 2.2);
    // pull back on narrow screens so the subject still fits
    const back = aspect < 1 ? 1 + (1 - aspect) * 0.9 : 1;
    goal.current.set(...position);
    goal.current.sub(aim.current.set(...target)).multiplyScalar(back).add(aim.current);
    goal.current.x += pointer.x * parallax;
    goal.current.y += pointer.y * parallax * 0.5;
    camera.position.lerp(goal.current, k);
    look.current.lerp(aim.current, k);
    camera.lookAt(look.current);
  });
  return null;
}
