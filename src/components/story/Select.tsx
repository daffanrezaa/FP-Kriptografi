'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import styles from './caption.module.css';

export interface Option {
  value: string;
  label: string;
  hint?: string;
  disabled?: boolean;
}

/**
 * Small listbox that opens upward (the setup card sits at the bottom of the screen).
 * Arrow keys move, Enter or Space picks, Escape closes. Disabled options stay visible.
 */
export function Select({ value, options, onChange, label, empty }: { value: string; options: Option[]; onChange: (v: string) => void; label: string; empty?: string }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const current = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  useEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const step = (from: number, dir: 1 | -1) => {
    for (let i = from + dir; i >= 0 && i < options.length; i += dir) if (!options[i]!.disabled) return i;
    return from;
  };
  const show = () => {
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };
  const pick = (i: number) => {
    const o = options[i];
    if (!o || o.disabled) return;
    onChange(o.value);
    setOpen(false);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) show();
      else setActive((a) => step(a, e.key === 'ArrowDown' ? 1 : -1));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (open) pick(active);
      else show();
    } else if (e.key === 'Escape') setOpen(false);
  };

  return (
    <div className={styles.select} ref={root}>
      <button
        type="button"
        className={styles.selectBtn}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKey}
      >
        <span>{current?.label ?? empty ?? 'Pilih'}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true" data-open={open || undefined}>
          <path d="M6 9.5 12 15.5l6-6" />
        </svg>
      </button>
      {open && (
        <ul className={styles.selectList} role="listbox" id={id} ref={list} aria-label={label}>
          {options.map((o, i) => (
            <li
              key={o.value}
              id={`${id}-${i}`}
              role="option"
              data-index={i}
              aria-selected={o.value === value}
              aria-disabled={o.disabled || undefined}
              data-active={i === active || undefined}
              onPointerEnter={() => !o.disabled && setActive(i)}
              onClick={() => pick(i)}
            >
              <span>{o.label}</span>
              {o.hint && <small>{o.hint}</small>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
