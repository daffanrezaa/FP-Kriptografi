'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Formula, type SymbolColors } from '@/components/lab/Formula';
import styles from './caption.module.css';

export interface Step {
  /** Short name on the progress rail. */
  label: string;
  title: string;
  formula?: string;
  body: ReactNode;
  /** Real values for this step (hex or numbers), shown under the formula. */
  values?: string;
}

/**
 * Steps advance on their own; picking one by hand pauses, and play resumes from there.
 * At the last step playback stops instead of looping.
 */
export function useStepPlayer(count: number, ms = 7000, autoplay = true) {
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(autoplay);
  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => {
      if (idx >= count - 1) setPlaying(false);
      else setIdx(idx + 1);
    }, ms);
    return () => clearTimeout(id);
  }, [playing, idx, count, ms]);
  const go = useCallback(
    (i: number) => {
      setIdx(Math.max(0, Math.min(count - 1, i)));
      setPlaying(false);
    },
    [count],
  );
  const toggle = useCallback(() => {
    setPlaying((p) => {
      if (!p && idx >= count - 1) setIdx(0);
      return !p;
    });
  }, [idx, count]);
  const start = useCallback(() => {
    setIdx(0);
    setPlaying(true);
  }, []);
  return {
    idx: Math.min(idx, count - 1),
    playing,
    go,
    toggle,
    setPlaying,
    start,
    ms,
  };
}

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={d} />
  </svg>
);
const PLAY = 'M8 5.5v13a1 1 0 0 0 1.52.85l10.4-6.5a1 1 0 0 0 0-1.7L9.52 4.65A1 1 0 0 0 8 5.5Z';
const PAUSE = 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z';
const PREV = 'M15.5 5.5 8.5 12l7 6.5';
const NEXT = 'M8.5 5.5 15.5 12l-7 6.5';

const CHEV_DOWN = 'M6 9.5 12 15.5l6-6';
const CHEV_UP = 'M6 14.5 12 8.5l6 6';

/** Semi-transparent card at the bottom left that can be folded down to one row. */
function Dock({
  label,
  small,
  onToggle,
  head,
  children,
  foot,
}: {
  label: string;
  small: boolean;
  onToggle: () => void;
  head: ReactNode;
  children: ReactNode;
  foot: ReactNode;
}) {
  return (
    <section className={styles.wrap} data-small={small || undefined} aria-label={label}>
      <div className={styles.head}>
        <div className={styles.headMain}>{head}</div>
        <button
          type="button"
          className={styles.icon}
          onClick={onToggle}
          aria-expanded={!small}
          aria-label={small ? 'Besarkan panel' : 'Kecilkan panel'}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className={styles.stroke}>
            <path d={small ? CHEV_UP : CHEV_DOWN} />
          </svg>
        </button>
      </div>
      {!small && <div className={styles.inner}>{children}</div>}
      {foot}
    </section>
  );
}

/** The step explanation in the bottom card. Folded, only the playback row stays. */
export function StepCaption({
  steps,
  player,
  colors,
  aside,
}: {
  steps: Step[];
  player: ReturnType<typeof useStepPlayer>;
  colors?: SymbolColors;
  aside?: ReactNode;
}) {
  const [small, setSmall] = useState(false);
  const s = steps[player.idx]!;
  return (
    <Dock
      foot={<Controls steps={steps} player={player} aside={aside} />}
      label="Penjelasan langkah"
      small={small}
      onToggle={() => setSmall((v) => !v)}
      head={<h2 className={styles.title}>{s.title}</h2>}
    >
      <div className={styles.text} key={player.idx} aria-live="polite">
        {s.formula && (
          <div className={styles.formula}>
            <Formula text={s.formula} colors={colors} />
          </div>
        )}
        {s.values && <div className={styles.values}>{s.values}</div>}
        <p className={styles.body}>{s.body}</p>
      </div>
    </Dock>
  );
}

function Controls({ steps, player, aside }: { steps: Step[]; player: ReturnType<typeof useStepPlayer>; aside?: ReactNode }) {
  const { idx, playing, go, toggle, ms } = player;
  return (
    <div className={styles.controls}>
      <button type="button" className={styles.icon} onClick={() => go(idx - 1)} disabled={idx === 0} aria-label="Langkah sebelumnya">
        <svg viewBox="0 0 24 24" aria-hidden="true" className={styles.stroke}>
          <path d={PREV} />
        </svg>
      </button>
      <button type="button" className={`${styles.icon} ${styles.play}`} onClick={toggle} aria-label={playing ? 'Jeda' : 'Putar otomatis'}>
        <Icon d={playing ? PAUSE : PLAY} />
      </button>
      <button
        type="button"
        className={styles.icon}
        onClick={() => go(idx + 1)}
        disabled={idx === steps.length - 1}
        aria-label="Langkah berikutnya"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className={styles.stroke}>
          <path d={NEXT} />
        </svg>
      </button>

      <div className={styles.track}>
        <ol className={styles.rail}>
          {steps.map((st, i) => (
            <li key={st.label}>
              <button
                type="button"
                className={styles.seg}
                data-state={i < idx ? 'done' : i === idx ? 'now' : 'todo'}
                aria-current={i === idx ? 'step' : undefined}
                aria-label={`Langkah ${i + 1}: ${st.label}`}
                title={st.label}
                onClick={() => go(i)}
              >
                <span className={styles.bar}>
                  {i === idx && (
                    <span
                      className={styles.fill}
                      key={`${idx}-${playing}`}
                      data-playing={playing || undefined}
                      style={{ animationDuration: `${ms}ms` }}
                    />
                  )}
                </span>
              </button>
            </li>
          ))}
        </ol>
        <p className={styles.railNow} aria-live="polite">
          <span>
            Langkah {idx + 1} dari {steps.length}
          </span>
          {steps[idx]?.label}
        </p>
      </div>
      {aside}
    </div>
  );
}

/**
 * Inputs that are asked before the animation starts, in the same spot as the step caption.
 * Pressing the main button hands over to the caption and the steps start playing.
 */
export function SetupPanel({
  title,
  lead,
  children,
  action,
  onRun,
  disabled,
  note,
}: {
  title: string;
  lead?: ReactNode;
  children: ReactNode;
  action: string;
  onRun: () => void;
  disabled?: boolean;
  note?: ReactNode;
}) {
  const [small, setSmall] = useState(false);
  return (
    <Dock
      label="Isi input"
      small={small}
      onToggle={() => setSmall((v) => !v)}
      head={<h2 className={styles.title}>{title}</h2>}
      foot={
        <div className={styles.runRow}>
          <button type="button" className={styles.run} onClick={onRun} disabled={disabled}>
            {action}
          </button>
          {note && !small && <p className={styles.note}>{note}</p>}
        </div>
      }
    >
      {lead && <p className={styles.body}>{lead}</p>}
      <div className={styles.inputs}>{children}</div>
    </Dock>
  );
}

/** One numbered input step inside SetupPanel: step 2 depends on what was picked in step 1. */
export function SetupStep({ n, label, children }: { n: number; label: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.step}>
      <span className={styles.stepNum} aria-hidden="true">
        {n}
      </span>
      <span className={styles.stepLabel}>{label}</span>
      <div className={styles.stepBody}>{children}</div>
    </div>
  );
}

/** Small link under the step rail to go back to the inputs. */
export function EditInputs({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className={styles.edit} onClick={onClick}>
      Ubah input
    </button>
  );
}

/** Class names for the inputs inside SetupPanel. */
export const setupClass = {
  field: styles.field,
  chips: styles.chips,
  pick: styles.pick,
  pair: styles.pair,
  range: styles.range,
};
