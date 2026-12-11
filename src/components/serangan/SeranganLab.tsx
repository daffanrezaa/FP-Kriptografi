'use client';

import { useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { bruteForceDlog, forgeToken, rhoEstimate } from '@/lib/attacks/bruteforce';
import { recoverKeyFromNonceReuse } from '@/lib/attacks/nonceReuse';
import { signerCommit, signerRespond } from '@/lib/blind/signer';
import { multiply } from '@/lib/ecc/point';
import type { AffinePoint } from '@/lib/ecc/curve';
import { nullifierOf } from '@/lib/blind/token';
import { newMessage, userBlind, userUnblind } from '@/lib/blind/user';
import { verifyToken } from '@/lib/blind/verify';
import { P256, TOY } from '@/lib/ecc/curves';
import { BLIND_COLORS } from '@/components/lab/params';
import { NavBar } from '@/components/ui/NavBar';
import { EditInputs, SetupPanel, SetupStep, StepCaption, setupClass, useStepPlayer, type Step } from '@/components/story/StepCaption';
import { SeranganScene, SPOT, type AttackShot } from './SeranganScene';
import styles from '@/components/edom/edom.module.css';

type Attack = 'guess' | 'nonce' | 'replay';

const n = TOY.n;
const fmt = (P: { x: bigint; y: bigint }) => `(${P.x}, ${P.y})`;

/** Every attack runs for real in the browser on the toy curve (p = 97), with the same code the server uses. */
function runAttacks(x: bigint, c1: bigint, c2: bigint) {
  const key = { x, X: multiply(TOY, x, TOY.G) as AffinePoint };

  // 1. guess the private key by trying 1G, 2G, 3G, ...
  const bf = bruteForceDlog(TOY, key.X);
  const forged = forgeToken(TOY, bf.x);
  const forgedOk = verifyToken(TOY, key.X, forged).ok;
  const rho = rhoEstimate(P256, 1e9);

  // 2. the officer signs two envelopes with the same k
  const { k } = signerCommit(TOY);
  const s1 = signerRespond(TOY, k, key.x, c1);
  const s2 = signerRespond(TOY, k, key.x, c2);
  const rec = recoverKeyFromNonceReuse(TOY, c1, s1, c2, s2);

  // 3. a real token, spent twice, plus a token signed with a wrong key
  const session = signerCommit(TOY);
  const st = userBlind(TOY, key.X, session.R, newMessage());
  const token = userUnblind(TOY, key.X, st, signerRespond(TOY, session.k, key.x, st.c));
  const spent = new Set<string>();
  const firstOk = verifyToken(TOY, key.X, token).ok && !spent.has(nullifierOf(token.m));
  spent.add(nullifierOf(token.m));
  const replayFresh = !spent.has(nullifierOf(token.m));
  const fake = forgeToken(TOY, key.x === n - 1n ? 1n : key.x + 1n); // signed with a key that is not the officer's
  const fakeOk = verifyToken(TOY, key.X, fake).ok;

  return { key, bf, forgedOk, rho, k, c1, c2, s1, s2, rec, token, nullifier: nullifierOf(token.m).slice(0, 12), firstOk, replayFresh, fake, fakeOk };
}
type Run = ReturnType<typeof runAttacks>;

const still = (at: (typeof SPOT)[keyof typeof SPOT], face: number) => ({ at, face, pose: 'idle' as const });

function guessSteps(r: Run): [Step, AttackShot][] {
  return [
    [
      {
        label: 'Kunci publik',
        title: 'Kunci publik loket bisa dilihat siapa saja',
        formula: `X = x·G = ${fmt(r.key.X)}`,
        body: 'Penyusup tidak perlu membobol apa pun untuk tahu X, karena memang ditempel terbuka. Yang ia incar adalah x, kunci privat yang dipakai petugas untuk menstempel.',
      },
      {
        cam: [-0.9, 1.7, 2.6],
        look: [-1.5, 1.05, -0.6],
        intruder: { at: SPOT.peek, face: -1.9, pose: 'sneak' },
        student: still(SPOT.away, -2.4),
        officer: { pose: 'type' },
        envelope: { by: 'none', state: 'paper' },
        notes: [{ on: 'intruder', text: 'Penyusup', sub: 'mengincar kunci privat x milik petugas' }, { on: 'officer', text: 'Kunci publik X = x·G', sub: 'boleh dilihat siapa saja' }],
      },
    ],
    [
      {
        label: 'Coba satu-satu',
        title: 'Dicoba 1G, 2G, 3G, sampai cocok',
        formula: `${r.bf.x}·G = ${fmt(r.key.X)}`,
        values: `ketemu setelah ${r.bf.tries} percobaan`,
        body: `Kurva mainan ini cuma punya ${n} titik, jadi laptop biasa langsung menemukan x = ${r.bf.x}. Inilah soal logaritma diskret: mudah kalau kelompoknya kecil.`,
      },
      {
        cam: [1.15, 1.45, 2.3],
        look: [0.55, 0.95, -0.2],
        intruder: { at: SPOT.desk, face: 0, pose: 'type', talk: true },
        student: still(SPOT.away, -2.4),
        officer: { pose: 'idle' },
        envelope: { by: 'none', state: 'paper' },
        notes: [{ on: 'intruder', text: 'Mencoba x = 1, 2, 3, dan seterusnya', sub: 'sampai x·G sama dengan X' }],
      },
    ],
    [
      {
        label: 'Token palsu',
        title: 'Dengan x di tangan, ia bisa membuat stempel sendiri',
        formula: "s' = k + c'·x",
        values: `token palsu ${r.forgedOk ? 'lolos' : 'ditolak'} pemeriksaan s'·G = R' + c'·X`,
        body: 'Token yang ia buat sendiri lolos pemeriksaan, karena secara matematika memang sah. Di kurva sekecil ini, satu orang bisa mengisi evaluasi sebanyak yang ia mau.',
      },
      {
        cam: [2.7, 1.55, 2.7],
        look: [2.0, 0.95, -0.2],
        intruder: { at: SPOT.box, face: 1.25, pose: 'give' },
        student: still(SPOT.away, -2.4),
        officer: { pose: 'idle' },
        envelope: { by: 'intruder', state: 'ballot' },
        box: r.forgedOk ? 'ok' : 'bad',
        notes: [{ on: 'box', text: r.forgedOk ? 'Token palsu diterima' : 'Token palsu ditolak', sub: 'kotak tidak bisa membedakan, karena x sudah bocor' }],
      },
    ],
    [
      {
        label: 'P-256',
        title: 'Di kurva P-256 cara ini tidak jalan',
        formula: `≈ 2^${r.rho.log2Ops} operasi`,
        values: `1 miliar percobaan per detik: ${r.rho.universeAgeMultiple.toExponential(1)} kali umur alam semesta`,
        body: 'Kantor Pos memakai P-256 yang punya sekitar 2^256 titik. Bahkan dengan algoritma tercepat yang diketahui (Pollard rho), mencari x tetap mustahil dalam waktu yang masuk akal.',
      },
      {
        cam: [0.4, 2.2, 4.6],
        look: [0.2, 0.75, -0.5],
        intruder: { at: SPOT.desk, face: 0.4, pose: 'shrug', talk: true },
        student: still(SPOT.away, -2.4),
        officer: { pose: 'idle' },
        envelope: { by: 'none', state: 'paper' },
        notes: [{ on: 'intruder', text: `Di P-256: sekitar 2^${r.rho.log2Ops} langkah`, sub: 'tidak selesai sampai kapan pun' }],
      },
    ],
  ];
}

function nonceSteps(r: Run): [Step, AttackShot][] {
  return [
    [
      {
        label: 'k kembar',
        title: 'Petugas menstempel dua amplop dengan k yang sama',
        formula: `s₁ = k + c₁·x,   s₂ = k + c₂·x`,
        values: `c₁ = ${r.c1}, s₁ = ${r.s1}    c₂ = ${r.c2}, s₂ = ${r.s2}`,
        body: 'Seharusnya k diambil acak setiap kali ada sesi baru. Di sini, karena kelalaian, k yang sama dipakai dua kali.',
      },
      {
        cam: [-0.7, 2.0, 2.1],
        look: [-1.5, 1.0, -0.5],
        intruder: { at: SPOT.peek, face: -1.9, pose: 'sneak' },
        student: { at: SPOT.counter, face: -1.25, pose: 'idle' },
        officer: { pose: 'stamp' },
        envelope: { by: 'counter', state: 'stamped' },
        stamp: true,
        notes: [{ on: 'stamp', text: 'k yang sama dipakai lagi', sub: 'dua stempel, satu k' }, { on: 'intruder', text: 'Penyusup', sub: 'mencatat c dan s dari kedua stempel' }],
      },
    ],
    [
      {
        label: 'Catat',
        title: 'Penyusup mencatat kedua balasan',
        formula: 's₁ − s₂ = (c₁ − c₂)·x',
        body: 'Kalau dua persamaan itu dikurangkan, k hilang. Yang tersisa hanya x, dan nilai lainnya bisa dilihat siapa saja yang memperhatikan loket.',
      },
      {
        cam: [0.6, 1.6, 2.6],
        look: [-0.3, 1.0, 0.0],
        intruder: { at: SPOT.peek, face: 0.2, pose: 'read', talk: true },
        student: still(SPOT.away, -2.4),
        officer: { pose: 'idle' },
        envelope: { by: 'none', state: 'paper' },
        notes: [{ on: 'intruder', text: 's₁ − s₂ = (c₁ − c₂)·x', sub: 'k saling menghapus, tinggal x' }],
      },
    ],
    [
      {
        label: 'Bongkar',
        title: 'Kunci privat x terbongkar tanpa menebak',
        formula: 'x = (s₁ − s₂) / (c₁ − c₂)  mod n',
        values: `x = ${r.rec.x}, k = ${r.rec.k} ${r.rec.x === r.key.x ? '(cocok dengan kunci asli)' : ''}`,
        body: 'Cukup satu pembagian mod n. Ukuran kurva tidak menolong di sini, karena di P-256 pun hitungannya sama cepat.',
      },
      {
        cam: [1.15, 1.45, 2.3],
        look: [0.55, 0.95, -0.2],
        intruder: { at: SPOT.desk, face: 0, pose: 'cheer' },
        student: still(SPOT.away, -2.4),
        officer: { pose: 'idle' },
        envelope: { by: 'none', state: 'paper' },
        notes: [{ on: 'intruder', text: `x = ${r.rec.x}`, sub: 'ketemu dengan satu pembagian mod n' }],
      },
    ],
    [
      {
        label: 'Pencegahan',
        title: 'Karena itu k selalu baru dan acak',
        formula: 'k baru tiap sesi,  R = k·G',
        body: 'Server Kantor Pos membuat k baru untuk tiap sesi, menyimpannya sekali pakai, lalu menghapusnya setelah menstempel. Sesi yang sama tidak bisa dipakai menstempel dua kali.',
      },
      {
        cam: [-0.5, 1.7, 3.3],
        look: [-1.35, 0.95, -0.5],
        intruder: { at: SPOT.corner, face: 0.8, pose: 'shrug' },
        student: { at: SPOT.counter, face: -1.25, pose: 'idle' },
        officer: { pose: 'give', talk: true },
        envelope: { by: 'none', state: 'paper' },
        notes: [{ on: 'officer', text: 'k baru di setiap sesi', sub: 'dihapus setelah menstempel' }],
      },
    ],
  ];
}

function replaySteps(r: Run): [Step, AttackShot][] {
  return [
    [
      {
        label: 'Kiriman sah',
        title: 'Mahasiswa memasukkan token yang sah',
        formula: "s'·G = R' + c'·X",
        values: `nullifier ${r.nullifier}… dicatat`,
        body: `Token lolos pemeriksaan (${r.firstOk ? 'diterima' : 'ditolak'}). Kotak lalu mencatat sidik jari token, yaitu H(m), supaya token yang sama tidak bisa dipakai lagi.`,
      },
      {
        cam: [2.7, 1.55, 2.7],
        look: [2.0, 0.95, -0.2],
        intruder: { at: SPOT.desk, face: 0.9, pose: 'sneak' },
        student: { at: SPOT.box, face: 1.25, pose: 'give' },
        officer: { pose: 'idle' },
        envelope: { by: 'student', state: 'ballot' },
        box: r.firstOk ? 'ok' : 'bad',
        notes: [{ on: 'box', text: 'Token sah diterima', sub: 'H(m) dicatat di daftar nullifier' }, { on: 'student', text: 'Mahasiswa', sub: 'kiriman pertama' }],
      },
    ],
    [
      {
        label: 'Kirim ulang',
        title: 'Penyusup menyalin token itu dan memasukkannya lagi',
        formula: 'H(m) sudah tercatat',
        values: r.replayFresh ? 'diterima' : 'ditolak: token sudah dipakai',
        body: 'Tanda tangannya tetap sah, tetapi sidik jarinya sudah ada di daftar. Satu token hanya berlaku untuk satu kiriman.',
      },
      {
        cam: [2.7, 1.55, 2.7],
        look: [2.0, 0.95, -0.2],
        intruder: { at: SPOT.box, face: 1.25, pose: 'give' },
        student: still(SPOT.desk, 0.6),
        officer: { pose: 'idle' },
        envelope: { by: 'intruder', state: 'ballot' },
        box: r.replayFresh ? 'ok' : 'bad',
        notes: [{ on: 'box', text: r.replayFresh ? 'Salinan diterima' : 'Salinan ditolak', sub: 'H(m) sudah ada di daftar' }, { on: 'intruder', text: 'Salinan token mahasiswa', sub: 'tanda tangannya tetap sah' }],
      },
    ],
    [
      {
        label: 'Token karangan',
        title: 'Lalu ia mencoba stempel buatannya sendiri',
        formula: "c' ≠ H(R', X, m)",
        values: r.fakeOk ? 'diterima' : 'ditolak: stempel tidak cocok dengan kunci petugas',
        body: "Tanpa x milik petugas, pasangan (c', s') yang ia buat tidak memenuhi persamaan pemeriksaan. Kotak menolaknya.",
      },
      {
        cam: [2.7, 1.55, 2.7],
        look: [2.0, 0.95, -0.2],
        intruder: { at: SPOT.box, face: 1.25, pose: 'give', card: '?' },
        student: still(SPOT.desk, 0.6),
        officer: { pose: 'idle' },
        envelope: { by: 'intruder', state: 'ballot' },
        box: r.fakeOk ? 'ok' : 'bad',
        notes: [{ on: 'box', text: r.fakeOk ? 'Token karangan diterima' : 'Token karangan ditolak', sub: "s'G tidak sama dengan R' + c'X" }, { on: 'intruder', text: 'Stempel buatan sendiri', sub: 'tanpa kunci privat x' }],
      },
    ],
    [
      {
        label: 'Hasil',
        title: 'Satu mahasiswa, satu suara, tetap anonim',
        formula: 'verifikasi + nullifier',
        body: 'Pemeriksaan tanda tangan menolak token karangan, daftar nullifier menolak token salinan. Petugas tetap tidak tahu token mana milik siapa.',
      },
      {
        cam: [0.4, 2.2, 4.6],
        look: [0.2, 0.75, -0.5],
        intruder: { at: SPOT.corner, face: 0.8, pose: 'shrug' },
        student: still(SPOT.desk, 0.3),
        officer: { pose: 'idle' },
        envelope: { by: 'none', state: 'ballot' },
        notes: [{ on: 'box', text: 'Satu token, satu suara', sub: 'yang palsu dan yang disalin sama-sama ditolak' }, { on: 'officer', text: 'Petugas', sub: 'tidak tahu token mana milik siapa' }],
      },
    ],
  ];
}

const ATTACKS: [Attack, string][] = [
  ['guess', 'Tebak kunci'],
  ['nonce', 'k kembar'],
  ['replay', 'Kirim ulang'],
];

const LEAD: Record<Attack, string> = {
  guess: 'Penyusup menebak kunci privat petugas satu per satu.',
  nonce: 'Petugas lalai memakai k yang sama untuk dua stempel.',
  replay: 'Penyusup mengirim ulang token orang lain, lalu token karangannya.',
};

const toInt = (v: string, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(Number(v) || lo)));

export default function SeranganLab() {
  const [attack, setAttack] = useState<Attack>('guess');
  const [phase, setPhase] = useState<'setup' | 'run'>('setup');
  const [x, setX] = useState(() => 2 + Math.floor(Math.random() * 100));
  const [c1, setC1] = useState(17);
  const [c2, setC2] = useState(43);
  const [run, setRun] = useState(() => runAttacks(BigInt(x), 17n, 43n));
  const beats = useMemo(() => (attack === 'guess' ? guessSteps(run) : attack === 'nonce' ? nonceSteps(run) : replaySteps(run)), [attack, run]);
  const player = useStepPlayer(beats.length, 7500, false);
  const setup = phase === 'setup';
  const shot = beats[setup ? 0 : player.idx]![1];
  const sameC = attack === 'nonce' && c1 === c2;

  return (
    <div className={styles.page}>
      <NavBar overlay />
      <div className={styles.canvas} role="img" aria-label="Ruang BAA: penyusup mencoba mengakali kotak evaluasi">
        <Canvas shadows="soft" dpr={[1, 1.5]} camera={{ fov: 36, near: 0.1, far: 60, position: [0, 2.2, 6] }}>
          <SeranganScene shot={setup ? { ...shot, notes: [] } : shot} boxCount={3} />
        </Canvas>
      </div>

      <header className={styles.intro} data-running={!setup || undefined}>
        <h1>Uji Serangan</h1>
        <p>
          Seorang penyusup mencoba tiga cara untuk mengisi evaluasi lebih dari sekali atau memalsukan suara. Semua serangan dijalankan sungguhan di
          browser pada kurva mainan p = 97, dengan kode pemeriksaan yang sama seperti di server.
        </p>
      </header>

      {setup ? (
        <SetupPanel
          title="Atur serangannya dulu"
          lead={LEAD[attack]}
          action="Jalankan serangan"
          disabled={sameC}
          note={sameC ? 'Dua nilai c harus berbeda, kalau sama tidak ada yang bisa dikurangkan.' : undefined}
          onRun={() => {
            setRun(runAttacks(BigInt(x), BigInt(c1), BigInt(c2)));
            setPhase('run');
            player.start();
          }}
        >
          <SetupStep n={1} label="Pilih serangan">
            <div className={setupClass.chips} role="group" aria-label="Jenis serangan">
              {ATTACKS.map(([a, l]) => (
                <button key={a} type="button" aria-pressed={attack === a} onClick={() => setAttack(a)}>
                  {l}
                </button>
              ))}
            </div>
          </SetupStep>
          <SetupStep n={2} label={attack === 'nonce' ? `Atur kunci petugas x = ${x} dan dua nilai c yang ia stempel` : `Atur kunci privat petugas x = ${x}`}>
            <input className={setupClass.range} type="range" min={2} max={Number(n) - 1} value={x} aria-label="Kunci privat petugas x" onChange={(e) => setX(Number(e.target.value))} />
            {attack === 'nonce' && (
              <div className={setupClass.pair}>
                <label className={setupClass.field}>
                  <span>c₁</span>
                  <input type="number" min={1} max={Number(n) - 1} value={c1} onChange={(e) => setC1(toInt(e.target.value, 1, Number(n) - 1))} />
                </label>
                <label className={setupClass.field}>
                  <span>c₂</span>
                  <input type="number" min={1} max={Number(n) - 1} value={c2} onChange={(e) => setC2(toInt(e.target.value, 1, Number(n) - 1))} />
                </label>
              </div>
            )}
          </SetupStep>
        </SetupPanel>
      ) : (
        <StepCaption
          steps={beats.map((b) => b[0])}
          player={player}
          colors={BLIND_COLORS}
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
