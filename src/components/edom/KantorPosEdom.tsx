'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { apiClient, ApiClientError } from '@/lib/api/client';
import type { PeriodDto, Scores } from '@/lib/api/types';
import { P256 } from '@/lib/ecc/curves';
import type { AffinePoint } from '@/lib/ecc/curve';
import { pointFromHex, pointHex, scalarFromHex, scalarHex } from '@/lib/ecc/encoding';
import { encodeToken } from '@/lib/blind/token';
import { generateKeyPair, signerCommit, signerRespond } from '@/lib/blind/signer';
import { newMessage, userBlind, userUnblind } from '@/lib/blind/user';
import { verifyToken } from '@/lib/blind/verify';
import { BLIND_COLORS } from '@/components/lab/params';
import { NavBar } from '@/components/ui/NavBar';
import { EditInputs, SetupPanel, StepCaption, setupClass, useStepPlayer, type Step } from '@/components/story/StepCaption';
import { Select } from '@/components/story/Select';
import { EdomScene } from './EdomScene';
import styles from './edom.module.css';

interface BoardData {
  students: { nrp: string; name: string; issued: boolean }[];
  summary?: { issued: number; evaluations: number };
}

const cut = (h: string, n = 8) => (h.length <= n * 2 + 1 ? h : `${h.slice(0, n)}…${h.slice(-4)}`);

type Blinded = ReturnType<typeof userBlind>;

/** The numbers shown in the captions, taken from one real blind-signature run. */
function describe(X: AffinePoint, R: AffinePoint, st: Blinded, s: bigint) {
  const token = userUnblind(P256, X, st, s);
  const ok = verifyToken(P256, X, token).ok;
  const hx = (v: bigint) => cut(scalarHex(P256, v));
  return {
    X: cut(pointHex(P256, X)),
    R: cut(pointHex(P256, R)),
    Rp: cut(pointHex(P256, st.Rp)),
    a: hx(st.a),
    b: hx(st.b),
    c: hx(st.c),
    cp: hx(st.cp),
    s: hx(s),
    sp: hx(token.s),
    m: cut(Array.from(st.m, (x) => x.toString(16).padStart(2, '0')).join('')),
    ok,
  };
}

/** Same run entirely in the browser, used when the demo server is not available. */
function runLocally() {
  const key = generateKeyPair(P256);
  const { k, R } = signerCommit(P256);
  const st = userBlind(P256, key.X, R, newMessage());
  return describe(key.X, R, st, signerRespond(P256, k, key.x, st.c));
}

function buildSteps(v: ReturnType<typeof describe>): Step[] {
  return [
    {
      label: 'Login',
      title: 'Mahasiswa datang ke loket BAA',
      formula: 'X = x·G',
      values: `X = ${v.X}`,
      body: 'Ia login dengan NRP. Petugas mengecek satu hal saja: apakah NRP ini sudah pernah mengambil token. Kunci publik X boleh diketahui siapa pun, sedangkan kunci privat x hanya disimpan server.',
    },
    {
      label: 'Komitmen',
      title: 'Petugas mengirim angka R',
      formula: 'R = k·G',
      values: `R = ${v.R}`,
      body: 'Petugas memilih angka acak k khusus untuk sesi ini, lalu mengirim R = k·G. Angka k tidak boleh dipakai dua kali. Akibatnya kalau dilanggar bisa kamu lihat di halaman Uji Serangan.',
    },
    {
      label: 'Samarkan',
      title: 'Kertasnya dimasukkan ke amplop berkarbon',
      formula: "R′ = R + a·G + b·X,  c′ = H(R′, X, m),  c = c′ + b",
      values: `a = ${v.a}   b = ${v.b}   c = ${v.c}`,
      body: 'Di laptopnya sendiri, mahasiswa membuat m (32 byte acak) dan dua angka rahasia a dan b. Yang dikirim ke petugas hanya c. Ibarat kertas di dalam amplop yang dilapisi karbon: petugas bisa menstempel, tapi tidak bisa membaca isinya.',
    },
    {
      label: 'Stempel',
      title: 'Petugas menstempel tanpa membuka amplop',
      formula: 's = k + c·x (mod n)',
      values: `s = ${v.s}`,
      body: 'Petugas menghitung s dari c, lalu mencatat di buku log bahwa NRP ini sudah dapat token. Hanya c dan s yang pernah ia lihat.',
    },
    {
      label: 'Buka',
      title: 'Amplop dibuka di meja mahasiswa',
      formula: "s′ = s + a,   token = (m, c′, s′)",
      values: `c′ = ${v.cp}   s′ = ${v.sp}`,
      body: 'Dengan melepas karbon, s berubah menjadi s′. Token (m, c′, s′) tetap sah, tetapi angkanya sudah berbeda dari yang tercatat di buku log. Setelah ini mahasiswa logout.',
    },
    {
      label: 'Kirim',
      title: 'Evaluasi masuk kotak tanpa nama',
      formula: "s′·G = R′ + c′·X",
      values: v.ok ? 'Persamaan cocok, token diterima' : 'Persamaan tidak cocok',
      body: 'Evaluasi dikirim tanpa login dan tanpa cookie. Server cukup memeriksa persamaan di atas, lalu mencatat H(m) supaya token yang sama tidak bisa dipakai lagi.',
    },
    {
      label: 'Rekap',
      title: 'Dosen membaca hasilnya, tapi tidak tahu siapa penulisnya',
      formula: 'c ≠ c′,   s ≠ s′',
      body: 'BAA tahu siapa saja yang mengambil token. Kotak tahu token mana yang masuk. Keduanya tidak bisa dicocokkan, karena penghubungnya, a dan b, hanya dipegang mahasiswa.',
    },
  ];
}

export default function KantorPosEdom() {
  const [values, setValues] = useState<ReturnType<typeof describe> | null>(null);
  const steps = useMemo(() => buildSteps(values ?? runLocally()), [values]);
  const player = useStepPlayer(7, 7500, false);
  const [phase, setPhase] = useState<'setup' | 'run'>('setup');

  const [board, setBoard] = useState<BoardData | null>(null);
  const [period, setPeriod] = useState<PeriodDto | null>(null);
  const [offline, setOffline] = useState(false);
  const [nrp, setNrp] = useState('');
  const [score, setScore] = useState(4);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const alive = useRef(true);

  const refresh = useCallback(async () => {
    const [b, p] = await Promise.all([fetch('/api/demo/board', { cache: 'no-store' }).then((r) => r.json() as Promise<BoardData>), apiClient.periods()]);
    if (!alive.current) return;
    setBoard(b);
    setPeriod(p.periods.find((x) => x.kind === 'real') ?? null);
    setNrp((cur) => (cur && !b.students.find((s) => s.nrp === cur)?.issued ? cur : b.students.find((s) => !s.issued)?.nrp || ''));
  }, []);

  useEffect(() => {
    alive.current = true;
    refresh().catch(() => setOffline(true));
    return () => {
      alive.current = false;
    };
  }, [refresh]);

  const play = (v: ReturnType<typeof describe>) => {
    setValues(v);
    setPhase('run');
    player.start();
  };

  /** Login, blind token, logout, then the anonymous submission: all for real against the demo server. */
  async function run() {
    if (offline || !period) {
      play(runLocally());
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      await apiClient.login(nrp, 'edom-demo');
      const session = await apiClient.openTokenSession(period.id);
      const X = pointFromHex(P256, period.X);
      const R = pointFromHex(P256, session.R);
      const st = userBlind(P256, X, R, newMessage());
      const reply = await apiClient.signToken(session.sessionId, scalarHex(P256, st.c));
      const s = scalarFromHex(P256, reply.s);
      const token = userUnblind(P256, X, st, s);
      await apiClient.logout().catch(() => undefined);
      const items = period.offerings.map((o, i) => ({
        offeringId: o.id,
        scores: [score, score, score, score, score] as Scores,
        comment: i === 0 && comment.trim() ? comment.trim() : undefined,
      }));
      const res = await apiClient.submitEvaluation({ periodId: period.id, token: encodeToken(P256, token), items });
      setMsg({ ok: true, text: `Evaluasi tersimpan dengan ID acak ${res.evaluationId.slice(0, 8)} dan H(m) ${cut(res.nullifier, 6)}, tanpa NRP.` });
      setComment('');
      play(describe(X, R, st, s));
      await refresh();
    } catch (e) {
      const code = e instanceof ApiClientError ? e.code : '';
      setMsg({
        ok: false,
        text: code === 'ALREADY_ISSUED' ? `NRP ${nrp} sudah pernah mengambil token. Satu NRP hanya dapat satu, pilih NRP lain.` : e instanceof Error ? e.message : 'Gagal menjalankan.',
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.page}>
      <NavBar overlay />
      <div className={styles.canvas} role="img" aria-label="Diorama kampus: loket BAA, meja mahasiswa, dan kotak evaluasi">
        <Canvas shadows="soft" dpr={[1, 1.5]} camera={{ fov: 36, near: 0.1, far: 60, position: [0, 2.5, 7] }}>
          <EdomScene step={phase === 'setup' ? 0 : player.idx} boxCount={Math.min(12, board?.summary?.evaluations ?? 3)} />
        </Canvas>
      </div>

      <header className={styles.intro} data-running={phase === 'run' || undefined}>
        <h1>Kantor Pos</h1>
        <p>
          Kampus perlu memastikan tiap mahasiswa cuma mengisi kuesioner IPD sekali. Mahasiswa perlu yakin dosennya tidak bisa tahu siapa yang
          memberi nilai jelek. Di sini kedua hal itu dipenuhi dengan Blind Schnorr di kurva P-256.
        </p>
      </header>

      {phase === 'setup' ? (
        <SetupPanel
          title="Isi kuesioner dulu"
          lead={
            offline
              ? 'Server demo tidak terjangkau, jadi prosesnya dihitung di browser saja.'
              : 'Token diambil dari server sungguhan, lalu evaluasimu dikirim tanpa nama.'
          }
          action={busy ? 'Sedang diproses…' : offline ? 'Jalankan' : 'Ambil token dan kirim'}
          onRun={run}
          disabled={busy || (!offline && (!period || !nrp))}
          note={
            msg?.text ??
            (board && !board.students.some((s) => !s.issued) ? 'Semua NRP demo sudah dipakai. Untuk mulai lagi, hapus data/edom.db lalu jalankan ulang server.' : undefined) ??
            (board?.summary ? `Sejauh ini ${board.summary.issued} token diambil dan ${board.summary.evaluations} evaluasi masuk.` : undefined)
          }
        >
          {!offline && (
            <div className={setupClass.field}>
              <span>NRP</span>
              <Select
                label="NRP"
                value={nrp}
                onChange={setNrp}
                empty="Semua NRP sudah dipakai"
                options={(board?.students ?? []).map((s) => ({ value: s.nrp, label: `${s.nrp}  ${s.name}`, hint: s.issued ? 'sudah ambil' : undefined, disabled: s.issued }))}
              />
            </div>
          )}
          <div className={setupClass.field}>
            <span>Nilai untuk dosen</span>
            <div className={setupClass.chips} role="group" aria-label="Nilai">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" aria-pressed={score === n} onClick={() => setScore(n)}>
                  {n}
                </button>
              ))}
            </div>
          </div>
          <label className={setupClass.field}>
            <span>Komentar (boleh kosong)</span>
            <input type="text" value={comment} maxLength={200} onChange={(e) => setComment(e.target.value)} />
          </label>
        </SetupPanel>
      ) : (
        <StepCaption
          steps={steps}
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
