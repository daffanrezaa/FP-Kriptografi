import { isInfinity, type AffinePoint, type Curve, type Point } from '@/lib/ecc/curve';
import { mod, modInv } from '@/lib/ecc/field';
import { addTrace, chordLine, equals, multiplyTrace, type AddTrace } from '@/lib/ecc/point';

/**
 * Turns the engine's traces into an explanation the UI can reveal step by step.
 * Every number here comes from lib/ecc; the UI only decides how much to show.
 */

/** 0 = the two points, 1 = the line through them, 2 = the third intersection −R, 3 = reflect to R. */
export type AddPhase = 0 | 1 | 2 | 3;

export interface MathLine {
  phase: AddPhase;
  text: string;
}

export interface AdditionView {
  trace: AddTrace;
  /** y ≡ m·x + nu (mod p); null for a vertical line or when a point is O. */
  line: { m: bigint; nu: bigint } | null;
  /** x of the vertical line when P = −Q. */
  verticalX: bigint | null;
  math: MathLine[];
}

export const fmtPoint = (P: Point) => (isInfinity(P) ? 'O' : `(${P.x}, ${P.y})`);

export function explainAddition(c: Curve, P: Point, Q: Point): AdditionView {
  const trace = addTrace(c, P, Q);
  const p = c.p;
  const math: MathLine[] = [{ phase: 0, text: `P = ${fmtPoint(P)},  Q = ${fmtPoint(Q)}` }];

  if (trace.kind === 'identity') {
    math.push({ phase: 3, text: `Salah satu titik adalah O (titik tak hingga), jadi P + Q = ${fmtPoint(trace.result)}` });
    return { trace, line: null, verticalX: null, math };
  }
  const A = P as AffinePoint;
  const B = Q as AffinePoint;
  if (trace.kind === 'inverse') {
    math.push(
      { phase: 1, text: `x_P = x_Q = ${A.x} dan y_Q ≡ −y_P (mod ${p}), jadi garisnya vertikal` },
      { phase: 3, text: 'Garis vertikal tidak mengenai titik ketiga di kurva, jadi P + Q = O' },
    );
    return { trace, line: null, verticalX: A.x, math };
  }

  const m = trace.slope!;
  if (trace.kind === 'double') {
    const num = mod(3n * A.x * A.x + c.a, p);
    const den = mod(2n * A.y, p);
    math.push({
      phase: 1,
      text: `Garis singgung: m = (3·${A.x}² + ${c.a}) / (2·${A.y}) = ${num} · ${den}⁻¹ = ${num} · ${modInv(den, p)} ≡ ${m} (mod ${p})`,
    });
  } else {
    const dy = mod(B.y - A.y, p);
    const dx = mod(B.x - A.x, p);
    math.push({
      phase: 1,
      text: `m = (${B.y} − ${A.y}) / (${B.x} − ${A.x}) = ${dy} · ${dx}⁻¹ = ${dy} · ${modInv(dx, p)} ≡ ${m} (mod ${p})`,
    });
  }
  const line = chordLine(c, P, Q);
  if (line) math.push({ phase: 1, text: `Garis: y ≡ ${line.m}·x + ${line.nu} (mod ${p}). Di mod p, "garis" adalah deretan titik kisi yang membungkus.` });

  const R = trace.result as AffinePoint;
  const third = trace.third as AffinePoint;
  math.push(
    { phase: 2, text: `x_R = m² − x_P − x_Q = ${m}² − ${A.x} − ${B.x} ≡ ${R.x} (mod ${p})` },
    { phase: 2, text: `Garis mengenai kurva tepat di titik ketiga −R = ${fmtPoint(third)}` },
    { phase: 3, text: `y_R = m·(x_P − x_R) − y_P = ${m}·(${A.x} − ${R.x}) − ${A.y} ≡ ${R.y} (mod ${p})` },
    { phase: 3, text: `Cerminkan −R terhadap sumbu x (y → ${p} − y): P + Q = R = ${fmtPoint(R)}` },
  );
  return { trace, line, verticalX: null, math };
}

export interface MulAddition {
  op: 'double' | 'add';
  /** Index into `bits` of the bit being processed (0 = most significant). */
  bitIndex: number;
  /** acc = before·P going in, after·P coming out. */
  before: bigint;
  after: bigint;
  view: AdditionView;
}

/** Double-and-add (MSB first) as a list of point additions, each explainable like P + Q. */
export function explainMultiply(c: Curve, k: bigint, P: AffinePoint): { bits: string; additions: MulAddition[]; result: Point } {
  const kk = mod(k, c.n);
  const { result, steps } = multiplyTrace(c, kk, P);
  const additions: MulAddition[] = [];
  let acc: Point = P;
  let j = 1n;
  let bitIndex = 0;
  for (const step of steps) {
    const before = j;
    let view: AdditionView;
    if (step.op === 'double') {
      bitIndex++;
      view = explainAddition(c, acc, acc);
      j *= 2n;
    } else {
      view = explainAddition(c, acc, P);
      j += 1n;
    }
    if (!equals(view.trace.result, step.acc)) throw new Error('multiplyTrace and addTrace disagree');
    additions.push({ op: step.op, bitIndex, before, after: j, view });
    acc = step.acc;
  }
  return { bits: kk.toString(2), additions, result };
}
