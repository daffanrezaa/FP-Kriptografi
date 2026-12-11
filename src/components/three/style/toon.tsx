'use client';

import * as THREE from 'three';
import type { ThreeElements } from '@react-three/fiber';

let ramp: THREE.DataTexture | null = null;

/**
 * Two-band light ramp with a soft terminator. The shadow band keeps only a little
 * direct light, so shadows are filled by the colored hemisphere light (lavender),
 * which is what gives anime cel shading its "colored shadow" look.
 */
export function toonRamp(): THREE.DataTexture {
  if (ramp) return ramp;
  const size = 64;
  const data = new Uint8Array(size);
  for (let i = 0; i < size; i++) {
    const t = i / (size - 1);
    const k = Math.min(1, Math.max(0, (t - 0.38) / 0.1));
    const band = k * k * (3 - 2 * k);
    data[i] = Math.round(255 * (0.12 + 0.88 * band));
  }
  ramp = new THREE.DataTexture(data, size, 1, THREE.RedFormat);
  ramp.minFilter = THREE.LinearFilter;
  ramp.magFilter = THREE.LinearFilter;
  ramp.needsUpdate = true;
  return ramp;
}

const RIM_COLOR = new THREE.Color('#FFF0D2');

/** Adds a crisp fresnel rim light on top of three's toon lighting. */
function withRim(strength: number) {
  return (shader: THREE.WebGLProgramParametersWithUniforms) => {
    shader.uniforms.rimColor = { value: RIM_COLOR };
    shader.uniforms.rimStrength = { value: strength };
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform vec3 rimColor;\nuniform float rimStrength;\nvoid main() {')
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        float rimF = 1.0 - max(dot(normalize(normal), normalize(vViewPosition)), 0.0);
        outgoingLight += rimColor * smoothstep(0.6, 0.78, rimF) * rimStrength;
        #include <opaque_fragment>`,
      );
  };
}

type ToonProps = ThreeElements['meshToonMaterial'] & { glow?: number; rim?: number };

/** Anime cel material. `glow` > 1 blooms (emissive, not tone mapped); `rim` = rim light strength. */
export function Toon({ color, glow = 0, rim = 0.35, ...rest }: ToonProps) {
  return (
    <meshToonMaterial
      color={color}
      gradientMap={toonRamp()}
      emissive={glow > 0 ? color : '#000000'}
      emissiveIntensity={glow}
      toneMapped={glow === 0}
      onBeforeCompile={withRim(rim)}
      customProgramCacheKey={() => 'toon-rim'}
      {...rest}
    />
  );
}
