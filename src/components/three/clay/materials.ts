'use client';

import * as THREE from 'three';

/** Materials for the low-poly campus set, plus canvas-painted labels. Textures are drawn once and shared. */

type Painter = (g: CanvasRenderingContext2D, n: number, rnd: () => number) => void;
const cache = new Map<string, THREE.CanvasTexture>();

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvasTexture(key: string, n: number, repeat: number, paint: Painter, color = false) {
  const hit = cache.get(key);
  if (hit) return hit;
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const g = cv.getContext('2d')!;
  paint(g, n, rng(key.length * 9973 + n));
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t);
  return t;
}

function noise(g: CanvasRenderingContext2D, n: number, rnd: () => number, amount: number, base = 128) {
  const img = g.getImageData(0, 0, n, n);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = (rnd() - 0.5) * amount;
    img.data[i] = Math.max(0, Math.min(255, (img.data[i] || base) + v));
    img.data[i + 1] = Math.max(0, Math.min(255, (img.data[i + 1] || base) + v));
    img.data[i + 2] = Math.max(0, Math.min(255, (img.data[i + 2] || base) + v));
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

/** Jersey knit: rows of small V stitches. */
/** Denim: diagonal twill and slubby colour variation (used as colour map, tinted by material colour). */
/** Very fine grain so skin and clay props are not perfectly smooth. */
/** Combed hair strands. */
/** Plain-weave canvas for sneakers, bags and the hoodie. */
/** Light wood grain for desks and the counter. */
const woodMap = () =>
  canvasTexture(
    'wood',
    256,
    1,
    (g, n, rnd) => {
      g.fillStyle = '#c99a6b';
      g.fillRect(0, 0, n, n);
      for (let y = 0; y < n; y += 2) {
        const w = Math.sin(y * 0.09 + rnd() * 0.4) * 6;
        g.strokeStyle = `rgba(120,78,44,${0.08 + rnd() * 0.14})`;
        g.lineWidth = 1 + rnd() * 1.5;
        g.beginPath();
        g.moveTo(0, y + w);
        g.bezierCurveTo(n * 0.3, y - w, n * 0.6, y + w, n, y - w);
        g.stroke();
      }
      noise(g, n, rnd, 10);
    },
    true,
  );

/* Low-poly look: flat-shaded facets, matte, no bump detail. */
const facet = (color: string, roughness = 0.85, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, flatShading: true, ...extra });

export const clayMaterial = (color: string, roughness = 0.85) => facet(color, roughness);
export const canvasMaterial = (color: string) => facet(color, 0.92);
export const glossy = (color: string) => facet(color, 0.35);
export const woodMaterial = (tint = '#ffffff') => facet(tint, 0.75, { map: woodMap() });

/** A label painted on a canvas, for signs, stickers and name plates. */
export function labelTexture(text: string, opts: { bg?: string; fg?: string; w?: number; h?: number; size?: number; weight?: number } = {}) {
  const { bg = '#ffffff', fg = '#2b2f3a', w = 512, h = 128, size = 64, weight = 800 } = opts;
  const key = `label:${text}:${bg}:${fg}:${w}x${h}:${size}`;
  const hit = cache.get(key);
  if (hit) return hit;
  // Paint at 4x (capped at 2048 px) so small signs stay crisp in close-ups.
  const k = Math.min(4, 2048 / Math.max(w, h));
  const cv = document.createElement('canvas');
  cv.width = Math.round(w * k);
  cv.height = Math.round(h * k);
  const g = cv.getContext('2d')!;
  g.scale(k, k);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  const family = getComputedStyle(document.documentElement).getPropertyValue('--font-rounded') || 'system-ui';
  const lines = text.split('\n');
  // shrink the font until the widest line fits with a margin
  let px = size;
  const font = (s: number) => `${weight} ${s}px ${family}, system-ui, sans-serif`;
  g.font = font(px);
  const widest = Math.max(...lines.map((l) => g.measureText(l).width));
  if (widest > w * 0.88) px = (size * w * 0.88) / widest;
  px = Math.min(px, (h * 0.86) / (lines.length * 1.15));
  g.font = font(px);
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  lines.forEach((line, i) => g.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * px * 1.15));
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  cache.set(key, t);
  return t;
}
