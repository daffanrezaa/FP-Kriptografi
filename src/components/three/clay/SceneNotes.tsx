'use client';

import { TextSprite } from '@/components/three/style/TextSprite';

type V3 = [number, number, number];

/** A short caption pinned above something in the room: what it is, then what it means. */
export interface Note {
  on: string;
  text: string;
  sub?: string;
}

/** Draws each note above its anchor. Unknown anchors are skipped. */
export function SceneNotes({ notes, anchors }: { notes?: Note[]; anchors: Record<string, V3> }) {
  return (
    <>
      {notes?.map((n, i) => {
        const a = anchors[n.on];
        if (!a) return null;
        return (
          <TextSprite
            key={i}
            position={a}
            text={n.text}
            sub={n.sub}
            color="#2b2f3a"
            subColor="#5b6070"
            background="rgba(255, 253, 248, 0.93)"
            size={0.034}
          />
        );
      })}
    </>
  );
}
