'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Canvas } from '@react-three/fiber';
import { NavBar } from '@/components/ui/NavBar';
import { HomeScene, type Station } from './HomeScene';
import styles from './landing.module.css';

/** The three acts, in the order the story is meant to be read. */
const ACTS: { id: Station; href: string; title: string; text: string }[] = [
  {
    id: 'kurva',
    href: '/kurva',
    title: 'Planet Kurva',
    text: 'Di papan tulis kelas, dosen menunjukkan titik-titik kurva y² = x³ + 10 (mod 97): cara menjumlahkan dua titik dan cara kunci publik X = x·G dibuat.',
  },
  {
    id: 'edom',
    href: '/edom',
    title: 'Kantor Pos',
    text: 'Mahasiswa meminta stempel di loket BAA tanpa memperlihatkan isinya (Blind Schnorr di P-256), lalu mengirim evaluasi yang tidak bisa dilacak ke NRP-nya.',
  },
  {
    id: 'serangan',
    href: '/serangan',
    title: 'Uji Serangan',
    text: 'Seorang penyusup mencoba menebak kunci, memanfaatkan k yang dipakai dua kali, dan mengirim token yang sama lagi. Lihat mana yang berhasil dan kenapa.',
  },
];

export default function LandingPage() {
  const [focus, setFocus] = useState<Station | null>(null);
  return (
    <div className={styles.shell}>
      <NavBar overlay />

      <div className={styles.bg3d} role="img" aria-label="Ruang kampus: papan tulis kelas, loket BAA, kotak evaluasi, dan seorang penyusup">
        <Canvas shadows="soft" dpr={[1, 1.5]} camera={{ fov: 36, near: 0.1, far: 60, position: [-1.4, 3, 7.2] }}>
          <HomeScene focus={focus} />
        </Canvas>
      </div>

      <main className={styles.content}>
        <section className={styles.hero}>
          <p className={styles.credit}>Final Project Mata Kuliah Kriptografi</p>
          <h1 className={styles.heroTitle}>Bagaimana ECC menjaga kuesioner dosen tetap anonim?</h1>
          <p className={styles.heroLead}>
            Kampus perlu memastikan satu mahasiswa hanya mengisi kuesioner IPD sekali, tetapi tidak boleh tahu siapa menulis apa. Prototipe ini
            menjawabnya dengan tanda tangan buta Schnorr di kurva eliptik P-256: server menstempel token tanpa melihat isinya, lalu evaluasi
            dikirim tanpa identitas. Setiap langkah perhitungannya diperagakan di sini.
          </p>
          <div className={styles.heroActions}>
            <Link href="/kurva" className={styles.ctaBig}>
              Mulai dari Planet Kurva
            </Link>
          </div>
        </section>

        <ol className={styles.acts} aria-label="Tiga babak" onMouseLeave={() => setFocus(null)}>
          {ACTS.map((a) => (
            <li key={a.id}>
              <Link
                href={a.href}
                className={styles.act}
                data-focus={focus === a.id || undefined}
                onMouseEnter={() => setFocus(a.id)}
                onFocus={() => setFocus(a.id)}
                onBlur={() => setFocus(null)}
              >
                <span className={styles.actTitle}>{a.title}</span>
                <span className={styles.actText}>{a.text}</span>
              </Link>
            </li>
          ))}
        </ol>
      </main>
    </div>
  );
}
