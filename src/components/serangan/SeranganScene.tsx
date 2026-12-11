'use client';

import { PixelPerson, type Pose } from '@/components/three/pixel/PixelPerson';
import { BackWall, BallotBox, Chair, Counter, Desk, Envelope, Plant, SetBase, type EnvelopeState } from '@/components/three/clay/Campus';
import { CameraRig, Studio } from '@/components/three/clay/Studio';
import { Drift, HandCard, pullBack } from '@/components/edom/EdomScene';
import { SceneNotes, type Note } from '@/components/three/clay/SceneNotes';

type V3 = [number, number, number];
const F = 0.12;

export const SPOT = {
  counter: [-0.95, F, -0.2] as V3,
  desk: [0.55, F, -0.05] as V3,
  box: [1.6, F, 0.15] as V3,
  corner: [-2.9, F, 0.4] as V3,
  peek: [-0.25, F, 0.35] as V3,
  away: [3.15, F, -1.25] as V3,
};

export interface Actor {
  at: V3;
  face: number;
  pose: Pose;
  talk?: boolean;
  card?: string;
}

/** One beat of an attack: who stands where, what is on the counter, how the box reacts. */
export interface AttackShot {
  cam: V3;
  look: V3;
  intruder: Actor;
  student: Actor;
  officer: { pose: Pose; talk?: boolean };
  envelope: { by: 'none' | 'intruder' | 'student' | 'counter'; state: EnvelopeState };
  stamp?: boolean;
  box?: 'ok' | 'bad';
  notes?: Note[];
}

function envelopePose(shot: AttackShot): { pos: V3; rot: V3; show: boolean } {
  const e = shot.envelope;
  if (e.by === 'counter') return { pos: [-1.38, F + 1.19, -0.5], rot: [-Math.PI / 2, 0, 0.3], show: true };
  const who = e.by === 'intruder' ? shot.intruder : shot.student;
  if (e.by === 'none') return { pos: [who.at[0], F + 1.1, who.at[2] + 0.3], rot: [0, 0, 0], show: false };
  if (who.at === SPOT.box) return { pos: [1.98, F + 1.28, -0.12], rot: [0, -0.4, 0], show: true };
  return { pos: [who.at[0], F + 1.13, who.at[2] + 0.3], rot: [who.pose === 'read' ? -0.35 : 0, 0, 0], show: true };
}

export function SeranganScene({ shot, boxCount }: { shot: AttackShot; boxCount: number }) {
  const env = envelopePose(shot);
  return (
    <>
      <Studio extent={5} />
      <CameraRig position={pullBack(shot.cam, shot.look, 1.5)} target={shot.look} />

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
      <BallotBox position={[2.2, F, -0.35]} count={boxCount} glow={shot.box ? 1 : 0} tone={shot.box ?? 'ok'} />
      <Plant position={[-3.35, F, -1.55]} />
      <Plant position={[3.4, F, -1.6]} scale={1.2} />

      <PixelPerson variant="officer" position={[-1.75, F, -1.35]} facing={0.35} pose={shot.officer.pose} talking={shot.officer.talk} label="BAA" />
      <PixelPerson
        variant="student"
        position={shot.student.at}
        facing={shot.student.face}
        pose={shot.student.pose}
        talking={shot.student.talk}
        rightHand={shot.student.card ? <HandCard text={shot.student.card} color="#2f4f8f" /> : null}
      />
      <PixelPerson
        variant="intruder"
        position={shot.intruder.at}
        facing={shot.intruder.face}
        pose={shot.intruder.pose}
        talking={shot.intruder.talk}
        rightHand={shot.intruder.card ? <HandCard text={shot.intruder.card} color="#b0443a" /> : null}
      />
      <SceneNotes
        notes={shot.notes}
        anchors={{
          intruder: [shot.intruder.at[0], F + 2.0, shot.intruder.at[2]],
          student: [shot.student.at[0], F + 2.0, shot.student.at[2]],
          officer: [-1.75, F + 2.05, -1.35],
          stamp: [-1.63, F + 1.5, -0.65],
          box: [2.2, F + 1.65, -0.35],
        }}
      />
    </>
  );
}
