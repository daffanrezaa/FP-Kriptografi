'use client';

import { useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { TOY } from '@/lib/ecc/curves';
import { INFINITY, isInfinity, type AffinePoint } from '@/lib/ecc/curve';
import { addTrace, chordLine, listPoints } from '@/lib/ecc/point';
import { explainAddition, explainMultiply, fmtPoint, type AdditionView } from '@/lib/viz/steps';
import { CurveScene, type Highlight, type SceneProps } from '@/components/lab/curve/CurveScene';
import type { Pose } from '@/components/three/pixel/PixelPerson';
import { CURVE_COLORS } from '@/components/lab/params';
import { NavBar } from '@/components/ui/NavBar';
import { EditInputs, SetupPanel, SetupStep, StepCaption, setupClass, useStepPlayer, type Step } from '@/components/story/StepCaption';
import styles from '@/components/edom/edom.module.css';

const P_NUM = Number(TOY.p);
const POINTS = listPoints(TOY);
const XY = POINTS.map((pt) => ({ x: Number(pt.x), y: Number(pt.y) }));
const indexOf = (A: AffinePoint) => POINTS.findIndex((pt) => pt.x === A.x && pt.y === A.y);

/** A Q that gives a gentle, easy-to-follow line from G (well separated points, small slope). */
const DEFAULT_Q = (() => {
  const P = TOY.G;
  let best = 0;
  let bestScore = -1;
  POINTS.forEach((Q, i) => {
    const line = chordLine(TOY, P, Q);
    if (!line || Q.x === P.x) return;
    const m = Number(line.m);
    const slope = Math.abs(m > P_NUM / 2 ? m - P_NUM : m);
    const t = addTrace(TOY, P, Q);
    if (slope > 2 || isInfinity(t.result)) return;
    const R = t.result as AffinePoint;
    const xs = [P.x, Q.x, R.x].map(Number);
    const ys = [P.y, Q.y, R.y, TOY.p - R.y].map(Number);
    const score = Math.min(...xs.flatMap((a, j) => xs.slice(j + 1).map((b) => Math.abs(a - b)))) + Math.min(Math.abs(ys[2]! - ys[3]!), 40);
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
})();

type Mode = 'add' | 'double' | 'mul';

interface Frame {
  step: Step;
  scene: Omit<SceneProps, 'p' | 'points' | 'flat' | 'stepKey' | 'onPick'>;
  pose: Pose;
}

function additionFrames(mode: 'add' | 'double', view: AdditionView): Frame[] {
  const { P, Q, third, result, slope } = view.trace;
  const dbl = mode === 'double';
  const name = dbl ? '2P' : 'P + Q';
  const xy = (A: AffinePoint) => ({ x: Number(A.x), y: Number(A.y) });
  const hlP: Highlight | null = isInfinity(P)
    ? null
    : {
        key: 'P',
        ...xy(P),
        role: 'client',
        label: `P ${fmtPoint(P)}`,
        note: dbl
          ? 'titik yang digandakan'
          : P.x === TOY.G.x && P.y === TOY.G.y
            ? 'titik awal G, dipakai semua kunci'
            : 'titik pertama pilihanmu',
        at: -1,
      };
  const hlQ: Highlight | null =
    dbl || isInfinity(Q)
      ? null
      : {
          key: 'Q',
          ...xy(Q),
          role: 'server',
          label: `Q ${fmtPoint(Q)}`,
          note: 'titik kedua yang dijumlahkan',
          at: -1,
        };
  const hlT: Highlight | null = isInfinity(third)
    ? null
    : {
        key: 'T',
        ...xy(third),
        role: 'bad',
        label: `−(${name})`,
        note: 'titik ketiga yang kena garis',
        at: 0.05,
      };
  const hlR: Highlight | null = isInfinity(result)
    ? null
    : {
        key: 'R',
        ...xy(result),
        role: 'ok',
        label: `${name} ${fmtPoint(result)}`,
        note: 'hasil: cermin titik ketiga',
        glow: true,
        at: 0.55,
      };
  const line = view.line
    ? { m: Number(view.line.m), nu: Number(view.line.nu), at: 0.05 }
    : view.verticalX !== null
      ? { verticalX: Number(view.verticalX), at: 0.05 }
      : null;
  const settled = line ? { ...line, at: -1 } : null;
  const base = [hlP, hlQ].filter((h): h is Highlight => h !== null);
  const arcs: SceneProps['arcs'] =
    hlT && hlR
      ? [
          {
            key: 'reflect',
            from: [hlT.x, hlT.y],
            to: [hlR.x, hlR.y],
            role: 'ok',
            dashed: true,
            at: 0.05,
            dur: 0.85,
          },
        ]
      : [];
  const lineText = view.line ? `y ≡ ${view.line.m}·x + ${view.line.nu} (mod 97)` : `m = ${slope ?? '∞'}`;

  return [
    {
      step: {
        label: 'Titik',
        title: dbl ? 'Satu titik P di papan' : 'Dua titik di papan: P dan Q',
        formula: dbl ? `P = ${fmtPoint(P)}` : `P = ${fmtPoint(P)},  Q = ${fmtPoint(Q)}`,
        body: dbl
          ? 'Menggandakan berarti menjumlahkan P dengan dirinya sendiri. Semua titik di papan memenuhi y² = x³ + 10 (mod 97).'
          : 'Semua titik di papan memenuhi y² = x³ + 10 (mod 97). P di sini adalah titik awal G. Klik titik lain di papan kalau ingin mengganti P atau Q.',
      },
      scene: { highlights: base, line: null, arcs: [], focus: null },
      pose: 'idle',
    },
    {
      step: {
        label: 'Garis',
        title: dbl ? 'Tarik garis singgung di P' : 'Tarik garis lewat P dan Q',
        formula: dbl ? `m = (3x² + a) / (2y) ≡ ${slope ?? '∞'} (mod 97)` : lineText,
        body: 'Garis dihitung mod 97. Ketika keluar dari tepi papan, ia muncul lagi dari sisi seberang. Karena itu garisnya tampak terpotong menjadi beberapa ruas sejajar.',
      },
      scene: { highlights: base, line, arcs: [], focus: hlQ ?? hlP },
      pose: 'point',
    },
    {
      step: {
        label: 'Titik ketiga',
        title: 'Garis itu mengenai satu titik lagi',
        formula: `−(${name}) = ${fmtPoint(third)}`,
        body: 'Garis yang memotong kurva di dua titik selalu mengenai tepat satu titik lain. Itu belum hasilnya. Titik ini masih harus dicerminkan.',
      },
      scene: {
        highlights: [...base, ...(hlT ? [hlT] : [])],
        line: settled,
        arcs: [],
        focus: hlT,
      },
      pose: 'point',
    },
    {
      step: {
        label: 'Cermin',
        title: `Cerminkan, hasilnya ${name}`,
        formula: `${name} = ${fmtPoint(result)}`,
        values: isInfinity(third) || isInfinity(result) ? undefined : `y = 97 − ${String(third.y)} = ${String(result.y)}`,
        body: 'Ganti y dengan 97 − y. Semua operasi kunci di Kantor Pos dibangun dari langkah kecil ini, diulang berkali-kali.',
      },
      scene: {
        highlights: [...base, ...(hlT ? [{ ...hlT, at: -1 }] : []), ...(hlR ? [hlR] : [])],
        line: settled,
        arcs,
        focus: hlR,
      },
      pose: 'think',
    },
  ];
}

function multiplyFrames(k: number): Frame[] {
  const info = explainMultiply(TOY, BigInt(k), TOY.G);
  const adds = info.additions.length
    ? info.additions
    : [
        {
          view: explainAddition(TOY, TOY.G, INFINITY),
          before: 1n,
          after: 1n,
          op: 'add' as const,
          bitIndex: 0,
        },
      ];
  return adds.map((f, i): Frame => {
    const { P, Q, third, result } = f.view.trace;
    const last = i === adds.length - 1;
    const hl: Highlight[] = [];
    if (!isInfinity(P))
      hl.push({
        key: `P${i}`,
        x: Number(P.x),
        y: Number(P.y),
        role: 'client',
        label: `${f.before}G`,
        note: 'titik dari langkah sebelumnya',
        at: -1,
      });
    if (f.view.trace.kind !== 'double' && !isInfinity(Q))
      hl.push({
        key: `G${i}`,
        x: Number(Q.x),
        y: Number(Q.y),
        role: 'server',
        label: 'G',
        note: 'titik awal, ditambahkan karena bit 1',
        at: -1,
      });
    const R = isInfinity(result) ? null : { x: Number(result.x), y: Number(result.y) };
    if (R)
      hl.push({
        key: `R${i}`,
        ...R,
        role: 'ok',
        label: last ? `X = ${k}G` : `${f.after}G`,
        note: last ? 'kunci publik, boleh diumumkan' : 'hasil langkah ini',
        glow: true,
        at: 0.45,
      });
    return {
      step: {
        label: String(i + 1),
        title: last
          ? `Selesai: kunci publik X = ${k}·G`
          : f.op === 'double'
            ? `Gandakan ${f.before}G menjadi ${f.after}G`
            : `Bit ini 1, jadi tambah G: ${f.after}G`,
        formula: `${f.after}·G = ${fmtPoint(result)}`,
        values: `x dalam biner: ${info.bits}, sedang di bit ke-${f.bitIndex + 1}`,
        body: last
          ? `Dari kunci privat x = ${k} ke kunci publik X cukup ${adds.length} langkah. Arah sebaliknya, mencari x dari X, jauh lebih sulit. Itulah soal logaritma diskret (ECDLP).`
          : f.op === 'double'
            ? 'Setiap kali pindah ke bit berikutnya, titik yang sudah ada digandakan dulu.'
            : 'Kalau bitnya 1, titik G ditambahkan sekali setelah penggandaan.',
      },
      scene: {
        highlights: hl,
        line: f.view.line ? { m: Number(f.view.line.m), nu: Number(f.view.line.nu), at: 0.05 } : null,
        arcs:
          !isInfinity(third) && R
            ? [
                {
                  key: `r${i}`,
                  from: [Number(third.x), Number(third.y)],
                  to: [R.x, R.y],
                  role: 'ok',
                  dashed: true,
                  at: 0.2,
                  dur: 0.7,
                },
              ]
            : [],
        focus: R,
      },
      pose: last ? 'cheer' : 'point',
    };
  });
}

/** Each operation gets its own spot: switching between them slides the camera and walks the lecturer over. */
const STAGES: Record<
  Mode,
  { cam: [number, number, number]; look: [number, number, number]; lecturer: [number, number, number]; facing: number }
> = {
  add: { cam: [-0.75, 1.8, 5.4], look: [-1.25, 1.62, -1.1], lecturer: [2.05, 0.12, -1.15], facing: -0.45 },
  double: { cam: [0.1, 1.95, 5.1], look: [-0.7, 1.66, -1.1], lecturer: [1.3, 0.12, -1.05], facing: -0.6 },
  mul: { cam: [-1.2, 1.75, 5.3], look: [-1.5, 1.62, -1.1], lecturer: [-2.4, 0.12, -1.4], facing: 0.5 },
};

export default function PlanetKurva() {
  const [mode, setMode] = useState<Mode>('add');
  const [phase, setPhase] = useState<'setup' | 'run'>('setup');
  const [pIdx, setPIdx] = useState(indexOf(TOY.G));
  const [qIdx, setQIdx] = useState(DEFAULT_Q);
  const [nextPick, setNextPick] = useState<'P' | 'Q'>('P');
  const [k, setK] = useState(13);

  const frames = useMemo(() => {
    if (mode === 'mul') return multiplyFrames(k);
    const A = POINTS[pIdx]!;
    return additionFrames(mode, explainAddition(TOY, A, mode === 'double' ? A : POINTS[qIdx]!));
  }, [mode, pIdx, qIdx, k]);

  const player = useStepPlayer(frames.length, mode === 'mul' ? 4500 : 6500, false);
  const frame = frames[player.idx]!;
  const setup = phase === 'setup';

  // While the inputs are being chosen the board shows only the chosen points, no line yet.
  const G: Highlight = {
    key: 'G',
    x: Number(TOY.G.x),
    y: Number(TOY.G.y),
    role: 'client',
    label: `G ${fmtPoint(TOY.G)}`,
    note: 'titik awal yang akan dikalikan x',
    at: -1,
  };
  const stage = STAGES[mode];
  const scene: Frame['scene'] = setup
    ? {
        highlights: mode === 'mul' ? [G] : frames[0]!.scene.highlights,
        line: null,
        arcs: [],
        focus: null,
      }
    : frame.scene;

  const pick = (i: number) => {
    if (!setup || mode === 'mul') return;
    if (mode === 'double' || nextPick === 'P') {
      setPIdx(i);
      if (mode === 'add') setNextPick('Q');
    } else {
      setQIdx(i);
      setNextPick('P');
    }
  };
  const xy = (i: number) => `(${POINTS[i]!.x}, ${POINTS[i]!.y})`;

  return (
    <div className={styles.page}>
      <NavBar overlay />
      <div className={styles.canvas} role="img" aria-label="Ruang kelas: dosen menerangkan titik-titik kurva eliptik di papan tulis">
        <Canvas shadows="soft" dpr={[1, 1.5]} camera={{ fov: 36, near: 0.1, far: 60, position: [0, 2.2, 6] }}>
          <CurveScene
            p={P_NUM}
            points={XY}
            stepKey={`${mode}-${pIdx}-${qIdx}-${k}-${phase}-${player.idx}`}
            {...scene}
            stage={stage}
            lecturerPose={setup ? 'idle' : frame.pose}
            onPick={setup && mode !== 'mul' ? pick : undefined}
          />
        </Canvas>
      </div>

      <header className={styles.intro} data-running={!setup || undefined}>
        <h1>Planet Kurva</h1>
        <p>
          Titik-titik di papan adalah semua pasangan (x, y) yang memenuhi y² = x³ + 10 (mod 97). Kurvanya sengaja dibuat kecil supaya tiap
          langkah kelihatan. Kantor Pos memakai kurva P-256 dengan aturan yang sama, hanya angkanya jauh lebih besar.
        </p>
      </header>

      {setup ? (
        <SetupPanel
          title="Atur perhitungannya dulu"
          lead={
            mode === 'add'
              ? 'Menjumlahkan dua titik berbeda: tarik garis lewat P dan Q, cari titik ketiga di kurva, lalu cerminkan.'
              : mode === 'double'
                ? 'Menjumlahkan titik dengan dirinya sendiri: garisnya menyinggung kurva di P.'
                : 'Menambahkan G ke dirinya sendiri x kali, dihitung cepat dengan gandakan-dan-tambah. Inilah cara kunci publik dibuat.'
          }
          action="Jalankan"
          onRun={() => {
            setPhase('run');
            player.start();
          }}
        >
          <SetupStep n={1} label="Pilih operasi">
            <div className={setupClass.chips} role="group" aria-label="Operasi">
              {(
                [
                  ['add', 'P + Q'],
                  ['double', '2P'],
                  ['mul', 'x · G'],
                ] as [Mode, string][]
              ).map(([m, l]) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mode === m}
                  onClick={() => {
                    setMode(m);
                    setNextPick('P');
                  }}
                >
                  {l}
                </button>
              ))}
            </div>
          </SetupStep>
          {mode === 'mul' ? (
            <SetupStep n={2} label={`Geser kunci privat x = ${k}, dosen menghitung X = x·G`}>
              <input
                className={setupClass.range}
                type="range"
                min={2}
                max={102}
                value={k}
                aria-label="Kunci privat x"
                onChange={(e) => setK(Number(e.target.value))}
              />
            </SetupStep>
          ) : (
            <SetupStep
              n={2}
              label={mode === 'add' ? 'Klik bintang di papan untuk mengisi titik yang aktif' : 'Klik bintang di papan untuk memilih P'}
            >
              <div className={setupClass.chips} role="group" aria-label="Titik yang diganti saat klik">
                <button type="button" aria-pressed={mode === 'double' || nextPick === 'P'} onClick={() => setNextPick('P')}>
                  P = {xy(pIdx)}
                </button>
                {mode === 'add' && (
                  <button type="button" aria-pressed={nextPick === 'Q'} onClick={() => setNextPick('Q')}>
                    Q = {xy(qIdx)}
                  </button>
                )}
              </div>
            </SetupStep>
          )}
        </SetupPanel>
      ) : (
        <StepCaption
          steps={frames.map((f) => f.step)}
          player={player}
          colors={CURVE_COLORS}
          aside={
            <EditInputs
              onClick={() => {
                player.setPlaying(false);
                setPhase('setup');
              }}
            />
          }
        />
      )}
    </div>
  );
}
