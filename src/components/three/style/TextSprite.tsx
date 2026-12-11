'use client';

import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';

/**
 * A label pinned to a point in the scene. It is a plain DOM element laid over the canvas (always
 * sharp text, soft paper background, no border), moved every frame to the projected position.
 * An optional `sub` line explains the object.
 */
export function TextSprite({
  text,
  sub,
  color = '#2b2f3a',
  subColor = '#5b6070',
  background = 'rgba(255, 253, 248, 0.94)',
  size = 0.045,
  position = [0, 0, 0],
  mono = false,
}: {
  text: string;
  sub?: string;
  color?: string;
  subColor?: string;
  /** Ignored: labels have no outline. Kept so existing call sites still type-check. */
  border?: string;
  background?: string | null;
  size?: number;
  position?: [number, number, number];
  mono?: boolean;
}) {
  const { gl } = useThree();
  const anchor = useRef<THREE.Group>(null);
  const elRef = useRef<HTMLDivElement | null>(null);
  const v = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    const host = gl.domElement.parentElement;
    if (!host) return;
    const el = document.createElement('div');
    Object.assign(el.style, { position: 'absolute', left: '0', top: '0', pointerEvents: 'none', zIndex: '5', willChange: 'transform', display: 'none' });
    host.appendChild(el);
    elRef.current = el;
    const px = Math.round(size * 400);
    const box = document.createElement('div');
    Object.assign(box.style, {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: '1px',
      padding: background ? (sub ? '5px 10px 6px' : '3px 9px') : '0',
      borderRadius: sub ? '10px' : '999px',
      background: background ?? 'transparent',
      boxShadow: background ? '0 4px 14px -6px rgba(43, 35, 25, 0.28)' : 'none',
      whiteSpace: 'nowrap',
      textAlign: 'center',
      lineHeight: '1.25',
      transform: 'translate(-50%, -50%)',
    });
    const main = document.createElement('span');
    main.textContent = text;
    main.style.font = `800 ${px}px ${mono ? 'var(--font-jetbrains), ui-monospace, monospace' : 'var(--font-body), system-ui, sans-serif'}`;
    main.style.color = color;
    box.appendChild(main);
    if (sub) {
      const s = document.createElement('span');
      s.textContent = sub;
      s.style.font = `600 ${Math.max(11, Math.round(px * 0.78))}px var(--font-body), system-ui, sans-serif`;
      s.style.color = subColor;
      box.appendChild(s);
    }
    el.appendChild(box);
    return () => {
      el.remove();
      elRef.current = null;
    };
  }, [gl, text, sub, color, subColor, background, size, mono]);

  useFrame(({ camera, size: view }) => {
    const a = anchor.current;
    const el = elRef.current;
    if (!a || !el) return;
    a.getWorldPosition(v);
    v.project(camera);
    // the lower part of the screen belongs to the step caption, so labels there stay hidden
    const visible = v.z < 1 && a.visible && Math.abs(v.x) < 1.05 && v.y < 1.05 && v.y > -0.42;
    el.style.display = visible ? 'block' : 'none';
    if (visible) el.style.transform = `translate(${((v.x + 1) / 2) * view.width}px, ${((1 - v.y) / 2) * view.height}px)`;
  });

  return <group ref={anchor} position={position} />;
}
