'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './ui.module.css';

const LINKS = [
  { href: '/kurva', label: 'Planet Kurva' },
  { href: '/edom', label: 'Kantor Pos' },
  { href: '/serangan', label: 'Uji Serangan' },
];

/** Top bar: brand on the left, the three acts on the right; the current act is underlined. */
export function NavBar({ overlay = true }: { overlay?: boolean }) {
  const path = usePathname();
  return (
    <header className={`${styles.navWrap} ${overlay ? styles.navWrapOverlay : ''}`}>
      <div className={styles.navPill}>
        <Link href="/" className={styles.brand} aria-current={path === '/' ? 'page' : undefined}>
          <span className={styles.brandText}>
            Kuesioner IPD Anonim
            <small className={styles.brandSub}>Indeks Pengajaran Dosen, diamankan ECC</small>
          </span>
        </Link>
        <nav aria-label="Navigasi utama" className={styles.linksWrap}>
          <ul className={styles.links}>
            {LINKS.map(({ href, label }) => {
              const active = path === href || path.startsWith(`${href}/`);
              return (
                <li key={href}>
                  <Link href={href} className={styles.link} aria-current={active ? 'page' : undefined}>
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </header>
  );
}
