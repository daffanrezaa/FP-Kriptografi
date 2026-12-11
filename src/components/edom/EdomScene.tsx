'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import { PixelPerson, type Pose } from '@/components/three/pixel/PixelPerson';
import { BackWall, BallotBox, Chair, Counter, Desk, Envelope, Plant, SetBase, type EnvelopeState } from '@/components/three/clay/Campus';
import { CameraRig, Studio } from '@/components/three/clay/Studio';
import { labelTexture } from '@/components/three/clay/materials';
import { SceneNotes, type Note } from '@/components/three/clay/SceneNotes';

type V3 = [number, number, number];
const F = 0.12; // floor height of the set

/** Where everyone stands and what they do, per step of the protocol. */
interface Shot {
  cam: V3;
  look: V3;
  student: { at: V3; face: number; pose: Pose; talk?: boolean };
  officer: { pose: Pose; talk?: boolean };
  lecturer: { at: V3; face: number; pose: Pose; talk?: boolean };
  envelope: { where: 'none' | 'hand' | 'counter'; state: EnvelopeState };
  card?: 'ktm' | 'R';
  stamp?: boolean;
  ballot?: boolean;
  notes?: Note[];
}

const AT_COUNTER: V3 = [-0.95, F, -0.2];
const AT_DESK: V3 = [0.55, F, -0.05];
const AT_BOX: V3 = [1.6, F, 0.15];
const LECT_AWAY: V3 = [3.1, F, -1.3];
const LECT_BOX: V3 = [2.75, F, 0.2];

export const EDOM_SHOTS: Shot[] = [
  {
    cam: [-0.5, 1.7, 3.3],
    look: [-1.35, 0.95, -0.5],
    student: { at: AT_COUNTER, face: -1.25, pose: 'give', talk: true },
    officer: { pose: 'idle' },
    lecturer: { at: LECT_AWAY, face: -0.6, pose: 'read' },
    envelope: { where: 'none', state: 'paper' },
    card: 'ktm',
    notes: [
      { on: 'student', text: 'Mahasiswa', sub: 'login dengan NRP, minta satu token' },
      { on: 'officer', text: 'Petugas BAA = server', sub: 'memegang kunci privat x untuk menstempel' },
    ],
  },
  {
    cam: [-1.6, 1.65, 2.7],
    look: [-1.6, 1.05, -0.7],
    student: { at: AT_COUNTER, face: -1.25, pose: 'idle' },
    officer: { pose: 'give', talk: true },
    lecturer: { at: LECT_AWAY, face: -0.6, pose: 'read' },
    envelope: { where: 'none', state: 'paper' },
    card: 'R',
    notes: [{ on: 'officer', text: 'Kartu R = k·G', sub: 'k angka acak baru, hanya untuk sesi ini' }],
  },
  {
    cam: [1.15, 1.45, 2.3],
    look: [0.55, 0.95, -0.2],
    student: { at: AT_DESK, face: 0, pose: 'hold', talk: true },
    officer: { pose: 'type' },
    lecturer: { at: LECT_AWAY, face: -0.6, pose: 'read' },
    envelope: { where: 'hand', state: 'sealed' },
    notes: [
      { on: 'envelope', text: 'Amplop berkarbon', sub: "pesan m disamarkan dengan a dan b: R' = R + aG + bX" },
      { on: 'student', text: 'Yang dibawa ke loket hanya c', sub: "c = H(R', X, m) + b, tidak bisa dikaitkan ke m" },
    ],
  },
  {
    cam: [-0.7, 2.0, 2.1],
    look: [-1.5, 1.0, -0.5],
    student: { at: AT_COUNTER, face: -1.25, pose: 'idle' },
    officer: { pose: 'stamp', talk: true },
    lecturer: { at: LECT_AWAY, face: -0.6, pose: 'read' },
    envelope: { where: 'counter', state: 'stamped' },
    stamp: true,
    notes: [
      { on: 'stamp', text: 'Stempel = s = k + c·x', sub: 'menembus karbon tanpa amplop dibuka' },
      { on: 'log', text: 'Buku log', sub: 'mencatat NRP ini sudah dapat token' },
    ],
  },
  {
    cam: [1.1, 1.45, 2.2],
    look: [0.55, 0.95, -0.2],
    student: { at: AT_DESK, face: 0, pose: 'read', talk: true },
    officer: { pose: 'idle' },
    lecturer: { at: LECT_AWAY, face: -0.6, pose: 'read' },
    envelope: { where: 'hand', state: 'open' },
    notes: [{ on: 'envelope', text: "Token: (R', s')", sub: "s' = s + a. Petugas belum pernah melihat pasangan ini" }],
  },
  {
    cam: [2.7, 1.55, 2.7],
    look: [2.0, 0.95, -0.2],
    student: { at: AT_BOX, face: 1.25, pose: 'give' },
    officer: { pose: 'idle' },
    lecturer: { at: LECT_AWAY, face: -0.6, pose: 'idle' },
    envelope: { where: 'hand', state: 'ballot' },
    ballot: true,
    notes: [{ on: 'box', text: 'Kotak evaluasi', sub: "cek s'G = R' + c'X, lalu catat H(m) agar tidak dipakai lagi" }],
  },
  {
    cam: [0.4, 2.2, 4.6],
    look: [0.2, 0.75, -0.5],
    student: { at: AT_DESK, face: 0.3, pose: 'idle' },
    officer: { pose: 'shrug', talk: true },
    lecturer: { at: LECT_BOX, face: -1.1, pose: 'read', talk: true },
    envelope: { where: 'none', state: 'ballot' },
    notes: [
      { on: 'lecturer', text: 'Dosen', sub: 'membaca isi evaluasi, tanpa NRP' },
      { on: 'officer', text: 'Petugas', sub: 'tahu siapa yang ambil token, bukan isinya' },
    ],
  },
];

/** A prop that glides to its target and fades in or out by scaling. */
export function Drift({ position, rotation, visible, children }: { position: V3; rotation: V3; visible: boolean; children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null);
  const q = useMemo(() => new THREE.Quaternion(), []);
  useFrame((_, dt) => {
    const o = g.current;
    if (!o) return;
    const k = 1 - Math.exp(-dt * 3);
    o.position.lerp(new THREE.Vector3(...position), k);
    o.quaternion.slerp(q.setFromEuler(new THREE.Euler(...rotation)), k);
    const s = THREE.MathUtils.damp(o.scale.x, visible ? 1 : 0.001, 6, dt);
    o.scale.setScalar(s);
    o.visible = s > 0.02;
  });
  return (
    <group ref={g} position={position} scale={visible ? 1 : 0.001}>
      {children}
    </group>
  );
}

/** Moves a camera position away from its target by `f`, keeping the angle. */
export const pullBack = (cam: V3, look: V3, f: number): V3 => [look[0] + (cam[0] - look[0]) * f, look[1] + (cam[1] - look[1]) * f, look[2] + (cam[2] - look[2]) * f];

export function HandCard({ text, color }: { text: string; color: string }) {
  const map = useMemo(() => labelTexture(text, { bg: color, fg: '#ffffff', w: 256, h: 160, size: 70 }), [text, color]);
  return (
    <group rotation={[0, Math.PI / 2, 0]}>
      <RoundedBox args={[0.16, 0.1, 0.006]} radius={0.006} smoothness={2}>
        <meshPhysicalMaterial map={map} roughness={0.4} clearcoat={0.5} />
      </RoundedBox>
    </group>
  );
}

export function EdomScene({ step, boxCount }: { step: number; boxCount: number }) {
  const shot = EDOM_SHOTS[Math.min(step, EDOM_SHOTS.length - 1)]!;
  // The ballot leaves the hand a moment after the student reaches the box.
  const [droppedFor, setDroppedFor] = useState<Shot | null>(null);
  useEffect(() => {
    if (!shot.ballot) return;
    const id = setTimeout(() => setDroppedFor(shot), 2600);
    return () => clearTimeout(id);
  }, [shot]);
  const dropped = droppedFor === shot;

  const studentHand = shot.card === 'ktm' ? <HandCard text="KTM" color="#2f4f8f" /> : null;
  // The envelope floats in world space in front of whoever handles it, always facing the viewer.
  const st = shot.student.at;
  const env: { pos: V3; rot: V3; show: boolean } =
    shot.envelope.where === 'counter'
      ? { pos: [-1.38, F + 1.19, -0.5], rot: [-Math.PI / 2, 0, 0.3], show: true }
      : shot.envelope.where === 'hand'
        ? shot.ballot
          ? dropped
            ? { pos: [2.2, F + 1.2, -0.35], rot: [0, 0, 0], show: false }
            : { pos: [1.98, F + 1.28, -0.12], rot: [0, -0.4, 0], show: true }
          : { pos: [st[0], F + 1.13, st[2] + 0.3], rot: [shot.student.pose === 'read' ? -0.35 : 0, 0, 0], show: true }
        : { pos: [st[0], F + 1.1, st[2] + 0.3], rot: [0, 0, 0], show: false };

  return (
    <>
      <Studio extent={5} />
      <CameraRig position={pullBack(shot.cam, shot.look, 1.55)} target={shot.look} />

      <group position={[0, 0, -0.2]}>
        <SetBase size={[7.6, 4.2]} />
        <BackWall width={7.6} z={-2.0} />
      </group>

      <Counter position={[-1.75, F, -0.75]} stampDown={shot.stamp ? 1 : 0} />
      <Drift position={env.pos} rotation={env.rot} visible={env.show}>
        <Envelope state={shot.envelope.state} scale={0.95} />
      </Drift>

      <Desk position={[0.55, F, -0.75]} laptop />
      <Chair position={[0.15, F, -1.25]} rotation={0.2} />
      <BallotBox position={[2.2, F, -0.35]} count={boxCount + (dropped ? 1 : 0)} glow={dropped ? 1 : 0} />
      <Plant position={[-3.35, F, -1.55]} />
      <Plant position={[3.4, F, -1.6]} scale={1.2} />
      <Chair position={[-0.2, F, -1.5]} rotation={-0.3} color="#d98a3e" />

      <PixelPerson
        variant="officer"
        position={[-1.75, F, -1.35]}
        facing={0.35}
        pose={shot.officer.pose}
        talking={shot.officer.talk}
        label="BAA"
        rightHand={shot.card === 'R' ? <HandCard text="R" color="#c25e00" /> : null}
      />
      <PixelPerson
        variant="student"
        position={shot.student.at}
        facing={shot.student.face}
        pose={shot.student.pose}
        talking={shot.student.talk}
        rightHand={studentHand}
      />
      <PixelPerson variant="lecturer" position={shot.lecturer.at} facing={shot.lecturer.face} pose={shot.lecturer.pose} talking={shot.lecturer.talk} />
      <SceneNotes
        notes={shot.notes}
        anchors={{
          student: [st[0], F + 1.92, st[2]],
          officer: [-2.0, F + 2.3, -1.35],
          lecturer: [shot.lecturer.at[0], F + 2.05, shot.lecturer.at[2]],
          envelope: [env.pos[0], env.pos[1] - 0.32, env.pos[2] + 0.1],
          stamp: [-2.2, F + 1.7, -0.65],
          log: [-1.95, F + 1.2, -0.15],
          box: [2.2, F + 1.65, -0.35],
        }}
      />
    </>
  );
}
