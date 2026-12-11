/**
 * Where a GF(p) × GF(p) coordinate is drawn: the p × p grid on the whiteboard, facing the camera.
 * Coordinates are numbers so a line can be sampled between lattice points.
 */
export type Vec3 = [number, number, number];

export const FLAT_SIZE = 5.4;

/** Grid position of (x, y), raised `lift` towards the camera. */
export function planePosition(x: number, y: number, p: number, lift = 0): Vec3 {
  return [(x / p - 0.5) * FLAT_SIZE, (y / p - 0.5) * FLAT_SIZE, lift];
}

/**
 * The line y ≡ m·x + nu (mod p) as continuous pieces inside the square [0,p]².
 * The slope is taken in (−p/2, p/2] (same lattice points, fewest wraps). Each piece ends
 * on one edge of the grid and the next starts on the opposite edge: the line wraps mod p.
 */
export function linePieces(p: number, m: number, nu: number, samplesPerWrap = 48): [number, number][][] {
  const slope = m > p / 2 ? m - p : m;
  const wraps = Math.max(1, Math.abs(slope));
  const n = Math.ceil(wraps * samplesPerWrap);
  const pieces: [number, number][][] = [];
  let piece: [number, number][] = [];
  let band = Math.floor(nu / p);
  for (let i = 0; i <= n; i++) {
    const x = (i / n) * p;
    const y = slope * x + nu;
    const b = Math.floor(y / p);
    if (b !== band) {
      // close this piece at the edge it crossed and reopen on the opposite edge
      const edge = (slope > 0 ? b : band) * p;
      const xe = (edge - nu) / slope;
      piece.push([xe, slope > 0 ? p : 0]);
      pieces.push(piece);
      piece = [[xe, slope > 0 ? 0 : p]];
      band = b;
    }
    piece.push([x, y - b * p]);
  }
  pieces.push(piece);
  return pieces.filter((pc) => pc.length > 1);
}

/** The p lattice points of the line: what "a line" means over GF(p). */
export function lineLattice(p: number, m: number, nu: number): [number, number][] {
  return Array.from({ length: p }, (_, x) => [x, (((m * x + nu) % p) + p) % p] as [number, number]);
}
