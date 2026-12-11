'use client';

import { PixelPerson } from '@/components/three/pixel/PixelPerson';
import { BackWall, BallotBox, Chair, Counter, Desk, Plant, SetBase, Whiteboard } from '@/components/three/clay/Campus';
import { CameraRig, Studio } from '@/components/three/clay/Studio';

export type Station = 'kurva' | 'edom' | 'serangan';

type V3 = [number, number, number];
const F = 0.12;

/*
 * The whole campus room at a glance: the lecture corner with the whiteboard (Planet Kurva), the BAA
 * counter and ballot box (Kantor Pos), and the intruder by the box (Uji Serangan). Hovering a section
 * of the landing copy turns the camera toward that corner.
 */
const SHOTS: Record<Station | 'all', { cam: V3; look: V3 }> = {
  all: { cam: [-1.9, 4.0, 10.4], look: [-2.0, 0.85, -0.5] },
  kurva: { cam: [2.3, 2.0, 3.6], look: [2.6, 1.3, -1.0] },
  edom: { cam: [0.6, 2.0, 3.4], look: [-0.4, 1.0, -0.8] },
  serangan: { cam: [3.4, 1.9, 3.8], look: [1.6, 0.9, -0.3] },
};

export function HomeScene({ focus = null }: { focus?: Station | null }) {
  const shot = SHOTS[focus ?? 'all'];
  return (
    <>
      <Studio extent={6} />
      <CameraRig position={shot.cam} target={shot.look} parallax={0.3} />

      <group position={[0.6, 0, -0.2]}>
        <SetBase size={[8.6, 4.4]} />
        <BackWall width={8.6} z={-2.1} />
      </group>

      {/* lecture corner */}
      <Whiteboard position={[2.75, 1.85, -1.55]} board={[1.9, 1.3]} floor={F} />
      <PixelPerson variant="lecturer" position={[3.75, F, -1.1]} facing={-0.9} pose="point" talking />
      <Chair position={[2.3, F, -0.2]} rotation={Math.PI} />
      <Chair position={[3.2, F, -0.1]} rotation={Math.PI + 0.2} color="#d98a3e" />

      {/* BAA counter */}
      <Counter position={[-1.1, F, -0.85]} />
      <PixelPerson variant="officer" position={[-1.1, F, -1.45]} facing={0.3} pose="type" label="BAA" />
      <PixelPerson variant="student" position={[-0.2, F, -0.25]} facing={-1.1} pose="give" talking />

      {/* ballot box, watched by the intruder */}
      <Desk position={[0.9, F, -1.1]} laptop />
      <BallotBox position={[1.15, F, 0.4]} count={6} />
      <PixelPerson variant="intruder" position={[1.95, F, 1.05]} facing={-2.3} pose="sneak" />

      <Plant position={[-2.95, F, -1.7]} />
      <Plant position={[4.6, F, -1.7]} scale={1.15} />
    </>
  );
}
