import type { CSSProperties, ReactNode } from 'react';
import type { Role } from '@/components/three/style/palette';
import styles from './formula.module.css';

/**
 * Typesets a plain-text formula like a textbook: single-letter symbols in math italic
 * (coloured by role, matching the 3D markers), subscripts after "_", words upright, hex in mono.
 */
export type SymbolColors = Record<string, Role>;

const TOKEN = /("[^"]*")|([0-9a-f]{4,}…[0-9a-f]{4,})|([A-Za-zÀ-ž]{2,})|([A-Za-z])(′?)(?:_([A-Za-z0-9]+))?|(\d+)|([\s\S])/gu;

export function Formula({ text, colors = {}, className = '', style }: { text: string; colors?: SymbolColors; className?: string; style?: CSSProperties }) {
  const src = text.replace(/'/g, '′');
  const out: ReactNode[] = [];
  let i = 0;
  for (const m of src.matchAll(TOKEN)) {
    const [, quoted, hex, word, letter, prime, sub, num, other] = m;
    const k = i++;
    if (quoted && /^"[\w.…-]{8,}"$/.test(quoted)) out.push(<span key={k} className={styles.fMono}>{quoted.slice(1, -1)}</span>);
    else if (quoted) out.push(<span key={k} className={styles.fWord}>{quoted}</span>);
    else if (hex) out.push(<span key={k} className={styles.fMono}>{hex}</span>);
    else if (word) out.push(<span key={k} className={styles.fWord}>{word}</span>);
    else if (letter) {
      const role = colors[letter + (prime ?? '')] ?? colors[letter];
      out.push(
        <span key={k} className={styles.fVar} data-role={role}>
          {letter}
          {prime}
          {sub && <sub>{sub}</sub>}
        </span>,
      );
    } else if (num) out.push(<span key={k} className={styles.fNum}>{num}</span>);
    else if (other && '=≡+−·→≠'.includes(other)) out.push(<span key={k} className={styles.fOp}>{other}</span>);
    else out.push(other);
  }
  return (
    <span className={`${styles.formula} ${className}`} style={style}>
      {out}
    </span>
  );
}
