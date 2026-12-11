/*
 * Pixel-art people painted in code: each sprite is a 32 x 34 grid. Parts are filled as plain
 * rectangles, then two passes give the hand-drawn look: a darker right edge on every part
 * (light from the left) and a one-pixel dark outline around the whole figure.
 */

export type Variant = 'student' | 'lecturer' | 'officer' | 'intruder';
export type Pose = 'idle' | 'wave' | 'hold' | 'give' | 'stamp' | 'point' | 'think' | 'cheer' | 'type' | 'shrug' | 'sneak' | 'read';
export type Arm = 'down' | 'forward' | 'up' | 'out' | 'outUp' | 'chin' | 'shrug';

export const W = 32;
export const H = 34;

interface Look {
  skin: string;
  hair: string;
  hairStyle: 'long' | 'short' | 'hijab' | 'hood';
  top: string;
  outer?: string;
  inner?: string;
  legs: 'skirt' | 'trousers' | 'longskirt';
  legColor: string;
  shoe: string;
  glasses?: boolean;
  tie?: string;
  lanyard?: boolean;
  blush?: boolean;
  brows?: boolean;
}

const LOOKS: Record<Variant, Look> = {
  student: { skin: '#f2bf98', hair: '#5a2e22', hairStyle: 'long', top: '#c99a3f', outer: '#c99a3f', inner: '#f6f1e6', legs: 'skirt', legColor: '#7a3b2c', shoe: '#f4f1ea', glasses: true, blush: true },
  lecturer: { skin: '#e2a982', hair: '#9d9891', hairStyle: 'short', top: '#5c4636', outer: '#5c4636', inner: '#f4f3ef', legs: 'trousers', legColor: '#34323a', shoe: '#5b3a28', glasses: true, tie: '#9a2f2b', brows: true },
  officer: { skin: '#d9a07a', hair: '#6f9a74', hairStyle: 'hijab', top: '#2f4f8f', legs: 'longskirt', legColor: '#383f52', shoe: '#2c2a2a', lanyard: true, blush: true },
  intruder: { skin: '#c48c6a', hair: '#3a3d45', hairStyle: 'hood', top: '#3a3d45', legs: 'trousers', legColor: '#252b3a', shoe: '#c8453a', brows: true },
};

const OUTLINE = '#2a1d1a';

export interface Frame {
  left: Arm;
  right: Arm;
  /** -1 standing, 0 or 1 for the two walking frames */
  walk: number;
  blink: boolean;
  mouth: boolean;
  /** alternate frame for waving and stamping */
  alt: boolean;
}

/** Arms for each pose. The right arm is the one on the side the person faces. */
export function armsFor(pose: Pose, alt: boolean): [Arm, Arm] {
  switch (pose) {
    case 'wave':
      return ['down', 'up'];
    case 'hold':
    case 'read':
    case 'type':
    case 'sneak':
      return ['forward', 'forward'];
    case 'give':
      return ['down', 'out'];
    case 'stamp':
      return ['down', alt ? 'up' : 'forward'];
    case 'point':
      return ['down', 'outUp'];
    case 'think':
      return ['forward', 'chin'];
    case 'cheer':
      return [alt ? 'up' : 'shrug', alt ? 'shrug' : 'up'];
    case 'shrug':
      return ['shrug', 'shrug'];
    default:
      return ['down', 'down'];
  }
}

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

/** Paints one frame; returns the canvas and the right hand position (pixel coords). */
export function paint(variant: Variant, f: Frame): { canvas: HTMLCanvasElement; hand: [number, number] } {
  const L = LOOKS[variant];
  // part id per pixel so shading follows part edges, colour per pixel
  const col: (string | null)[] = new Array(W * H).fill(null);
  const part: number[] = new Array(W * H).fill(0);
  let pid = 0;
  const rect = (x0: number, y0: number, x1: number, y1: number, c: string, id = pid) => {
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        col[y * W + x] = c;
        part[y * W + x] = id;
      }
  };
  const begin = () => ++pid;
  const sleeve = L.outer ?? L.top;
  const wrap = L.hairStyle === 'hijab' || L.hairStyle === 'hood';

  // hair or cloth behind the head
  begin();
  if (L.hairStyle === 'long') {
    rect(7, 4, 9, 18, L.hair);
    rect(22, 4, 24, 18, L.hair);
  }
  if (wrap) rect(8, 1, 23, 16, L.hair);

  // legs and shoes
  const shoeY = 31;
  const lift = (side: 0 | 1) => (f.walk === side ? 1 : 0);
  begin();
  if (L.legs === 'trousers') {
    rect(11, 24, 20, 26, L.legColor);
    rect(11, 27, 14, 30 - lift(0), L.legColor);
    rect(17, 27, 20, 30 - lift(1), L.legColor);
  } else if (L.legs === 'skirt') {
    rect(12, 29, 13, 30 - lift(0), L.skin);
    rect(18, 29, 19, 30 - lift(1), L.skin);
  }
  begin();
  rect(11, shoeY - lift(0), 14, shoeY + 1 - lift(0), L.shoe);
  begin();
  rect(17, shoeY - lift(1), 20, shoeY + 1 - lift(1), L.shoe);
  if (L.legs === 'skirt') {
    begin();
    rect(11, 23, 20, 24, L.legColor);
    rect(10, 25, 21, 26, L.legColor);
    rect(9, 27, 22, 28, L.legColor);
  }
  if (L.legs === 'longskirt') {
    begin();
    rect(11, 23, 20, 25, L.legColor);
    rect(10, 26, 21, 28, L.legColor);
    rect(9, 29, 22, 30, L.legColor);
  }

  // torso
  begin();
  rect(11, 15, 20, 23, L.top);
  if (L.inner) {
    rect(13, 15, 18, 23, L.inner);
    if (L.tie) {
      rect(14, 15, 17, 15, L.inner);
      rect(15, 16, 16, 21, L.tie);
      rect(15, 15, 16, 15, shade(L.tie, 0.8));
    }
  }
  if (L.lanyard) {
    for (let i = 0; i < 4; i++) {
      rect(12 + i, 15 + i, 12 + i, 15 + i, '#f4f1ea');
      rect(19 - i, 15 + i, 19 - i, 15 + i, '#f4f1ea');
    }
    rect(14, 19, 17, 22, '#fbfbf8');
    rect(15, 20, 16, 20, '#2f4f8f');
  }
  if (variant === 'intruder') {
    rect(14, 15, 14, 18, '#c9c9c9');
    rect(17, 15, 17, 18, '#c9c9c9');
    rect(13, 21, 18, 21, shade(L.top, 0.75));
  }
  rect(14, 14, 17, 14, L.skin); // neck

  // arms: left side x 9..10, right side x 21..22
  let hand: [number, number] = [21.5, 23.5];
  const arm = (a: Arm, side: -1 | 1) => {
    const mx = (x0: number, x1: number) => (side === 1 ? [x0, x1] : [31 - x1, 31 - x0]) as [number, number];
    begin();
    const r = (x0: number, y0: number, x1: number, y1: number, c: string) => {
      const [a0, a1] = mx(x0, x1);
      rect(a0, y0, a1, y1, c);
    };
    let h: [number, number];
    switch (a) {
      case 'forward':
        r(21, 15, 22, 19, sleeve);
        r(18, 19, 22, 20, sleeve);
        begin();
        r(16, 19, 17, 20, L.skin);
        h = [16.5, 19.5];
        break;
      case 'up':
        r(21, 9, 22, 16, sleeve);
        r(23, 9, 23, 12, sleeve);
        begin();
        r(22, 6 + (f.alt ? 1 : 0), 23, 8, L.skin);
        h = [22.5, 7];
        break;
      case 'out':
        r(21, 15, 22, 18, sleeve);
        r(23, 16, 27, 17, sleeve);
        begin();
        r(28, 16, 29, 17, L.skin);
        h = [28.5, 16.5];
        break;
      case 'outUp':
        r(21, 15, 22, 17, sleeve);
        r(23, 13, 24, 16, sleeve);
        r(25, 11, 26, 13, sleeve);
        begin();
        r(27, 9, 28, 11, L.skin);
        h = [27.5, 10];
        break;
      case 'chin':
        r(21, 15, 22, 18, sleeve);
        r(18, 16, 20, 17, sleeve);
        begin();
        r(17, 12, 18, 13, L.skin);
        h = [17.5, 12.5];
        break;
      case 'shrug':
        r(21, 15, 23, 18, sleeve);
        r(24, 15, 24, 16, sleeve);
        begin();
        r(25, 14, 26, 15, L.skin);
        h = [25.5, 14.5];
        break;
      default:
        r(21, 15, 22, 22, sleeve);
        begin();
        r(21, 23, 22, 24, L.skin);
        h = [21.5, 23.5];
    }
    if (side === 1) hand = h;
  };
  arm(f.left, -1);
  arm(f.right, 1);

  // head
  begin();
  if (wrap) {
    rect(11, 5, 20, 13, L.hairStyle === 'hood' ? shade(L.skin, 0.92) : L.skin);
    if (L.hairStyle === 'hood') rect(11, 5, 20, 5, shade(L.skin, 0.7));
  } else {
    rect(10, 3, 21, 13, L.skin);
    rect(9, 5, 22, 11, L.skin);
  }
  // hair on top
  if (!wrap) {
    begin();
    rect(10, 1, 21, 4, L.hair);
    rect(9, 2, 22, 5, L.hair);
    if (L.hairStyle === 'long') {
      rect(9, 6, 10, 10, L.hair);
      rect(21, 6, 22, 10, L.hair);
      rect(11, 5, 16, 5, L.hair);
    } else {
      rect(9, 6, 9, 8, L.hair);
      rect(22, 6, 22, 8, L.hair);
      rect(17, 5, 21, 5, L.hair);
    }
  } else {
    begin();
    rect(9, 1, 22, 4, L.hair);
    // drape over the shoulders
    rect(9, 14, 22, 16, L.hair);
    rect(10, 17, 21, 17, L.hair);
    rect(14, 14, 17, 14, L.hairStyle === 'hood' ? shade(L.hair, 0.8) : L.hair);
  }

  // face details (no part id: they never get edge shading)
  const face = (x0: number, y0: number, x1: number, y1: number, c: string) => rect(x0, y0, x1, y1, c, 0);
  if (L.brows) {
    face(12, 6, 13, 6, shade(L.hair === '#9d9891' ? '#5a5550' : L.hair, 0.6));
    face(18, 6, 19, 6, shade(L.hair === '#9d9891' ? '#5a5550' : L.hair, 0.6));
  }
  if (f.blink) {
    face(12, 9, 13, 9, OUTLINE);
    face(18, 9, 19, 9, OUTLINE);
  } else {
    face(12, 8, 13, 9, OUTLINE);
    face(18, 8, 19, 9, OUTLINE);
    face(12, 8, 12, 8, '#ffffff');
    face(18, 8, 18, 8, '#ffffff');
  }
  if (L.glasses) {
    const g = '#2a2220';
    for (const x0 of [11, 17]) {
      face(x0, 7, x0 + 3, 7, g);
      face(x0, 10, x0 + 3, 10, g);
      face(x0, 7, x0, 10, g);
      face(x0 + 3, 7, x0 + 3, 10, g);
    }
    face(15, 8, 16, 8, g);
  }
  if (L.blush) {
    face(11, 11, 11, 11, '#e98c7f');
    face(20, 11, 20, 11, '#e98c7f');
  }
  if (f.mouth) face(15, 11, 16, 12, '#6b2a22');
  else face(15, 12, 16, 12, shade(L.skin, 0.68));

  // right-edge shading: a pixel whose right neighbour belongs to another part gets darker
  const out = [...col];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const c = col[i];
      if (!c || part[i] === 0 || !c.startsWith('#')) continue;
      const right = x + 1 < W ? part[i + 1] : -1;
      const below = y + 1 < H ? part[i + W] : -1;
      if (right !== part[i]) out[i] = shade(c, 0.82);
      else if (below !== part[i]) out[i] = shade(c, 0.9);
    }

  // outline: empty pixels next to the figure
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (col[i]) continue;
      const near = (dx: number, dy: number) => {
        const nx = x + dx, ny = y + dy;
        return nx >= 0 && ny >= 0 && nx < W && ny < H && col[ny * W + nx] !== null;
      };
      if (near(1, 0) || near(-1, 0) || near(0, 1) || near(0, -1)) out[i] = OUTLINE;
    }

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  out.forEach((c, i) => {
    if (!c) return;
    g.fillStyle = c;
    g.fillRect(i % W, Math.floor(i / W), 1, 1);
  });
  return { canvas, hand };
}
