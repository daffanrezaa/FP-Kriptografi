# Naskah Video Demo: Fokus Penjelasan Kode (maks. 5 menit)

Tiga pembicara, masing-masing pegang satu bagian. Yang ditulis dengan tanda `>` dibacakan, sisanya petunjuk layar. Total narasi sekitar 4 menit 30 detik, jadi masih ada cadangan 30 detik.

| Bagian | Pembicara | Isi | Durasi |
|---|---|---|---|
| 1 | Orang 1 | Masalah + operasi kurva eliptik di kode | 0:00 – 1:30 |
| 2 | Orang 2 | Protokol Blind Schnorr di kode + demo Kantor Pos | 1:30 – 3:20 |
| 3 | Orang 3 | Analisis keamanan di kode + hasil tes + penutup | 3:20 – 4:40 |

## Persiapan sebelum merekam

- `npm install`, lalu cek `npm test` lolos semua (angka jumlah tes di naskah: 112, sesuaikan kalau beda).
- `npm run build` lalu `npm start` supaya badge dev Next.js nggak ikut kerekam.
- Reset database: hapus `data/edom.db`, `data/edom.db-shm`, `data/edom.db-wal`, lalu buka `/edom` sekali.
- Semua kode yang ditunjukkan ada di satu file, `docs/demo-kode.ts`, sudah urut sesuai naskah dan diberi nomor **[1]** sampai **[18]**. Cukup buka file itu dan scroll ke bawah.
- Di VS Code, perbesar font editor (Ctrl + `=` dua sampai tiga kali) supaya kode kebaca di video. Tutup sidebar (Ctrl + B) biar layar lebih lega.
- Di browser siapkan tab: halaman depan, `/kurva`, `/edom`, `/serangan`.
- Tip pas ngomong: sorot (blok) baris yang lagi dibahas, jangan scroll kesana-kemari.

---

## Bagian 1 — Orang 1 (±1 menit 30 detik)

**Layar:** halaman depan aplikasi.

> Halo, kami dari kelompok [nama kelompok]. Proyek kami namanya Kuesioner IPD Anonim.
>
> Masalahnya gini: waktu ngisi IPD kita login pakai NRP, jadi server tahu siapa ngasih nilai apa. Tapi kampus juga butuh jaminan satu mahasiswa cuma ngisi sekali. Kami nyelesaiin dua-duanya pakai tanda tangan buta Schnorr di atas kurva eliptik.

**Layar:** `docs/demo-kode.ts` bagian **[1]**.

> Kami pakai dua kurva. Yang pertama kurva kecil, y kuadrat sama dengan x pangkat tiga tambah 10, modulo 97. Ini cuma buat peragaan dan simulasi serangan. Token yang beneran dipakai pakai kurva standar NIST P-256.

**Layar:** scroll ke **[2]** `modInv`.

> Aritmetika kurvanya kami tulis sendiri. Ini `modInv`, invers modular pakai algoritma Euclid diperluas. Fungsi ini dipakai setiap kali rumus kurva butuh pembagian.

**Layar:** scroll ke **[3]** `addRaw`, **[4]** `double`, lalu **[5]** `finish`.

> Di `point.ts` ada operasi grupnya. `addRaw` ngitung gradien garis lewat dua titik: selisih y dibagi selisih x. `double` pakai gradien garis singgung: tiga x kuadrat tambah a, dibagi dua y. Dua-duanya lalu masuk ke `finish` buat ngitung titik hasil. Rumusnya persis sama kayak di slide kuliah.

**Layar:** scroll ke **[6]**, sorot fungsi `multiplyTrace`.

> Perkalian skalar k kali P pakai double-and-add. Bit-bit k dibaca dari kiri. Tiap bit, titiknya digandakan. Kalau bitnya 1, ditambah P. Ini yang bikin kunci publik X sama dengan x kali G cepat dihitung. Sebaliknya, nyari x dari X itu masalah logaritma diskret, dan di situ keamanan ECC bergantung.

**Layar:** scroll ke **[7]**.

> Khusus P-256, operasinya lewat library `@noble/curves` karena lebih cepat dan constant-time. Di tes, hasilnya kami cocokkan dengan implementasi kami sendiri. Lanjut ke protokolnya, [Orang 2].

*(Kalau masih ada waktu: buka `/kurva`, klik dua titik, Jalankan, tunjukkan animasi P + Q selama ±10 detik.)*

---

## Bagian 2 — Orang 2 (±1 menit 50 detik)

**Layar:** scroll ke **[8]**, sorot `signerCommit` dan `signerRespond`.

> Server punya kunci privat x dan kunci publik X. Protokolnya dua ronde. Ronde pertama, `signerCommit`: server bikin angka acak k dan ngirim R sama dengan k kali G. Ronde kedua, `signerRespond`: s sama dengan k tambah c kali x, modulo n.

**Layar:** scroll ke **[9]** `userBlind`.

> Sisi mahasiswa jalan di browser. `userBlind` milih dua angka rahasia, a dan b. Lalu R aksen sama dengan R tambah a G tambah b X, c aksen itu hash dari R aksen, X, dan pesan m. Yang dikirim ke server cuma c, yaitu c aksen tambah b. Jadi server nggak pernah lihat c aksen.

**Layar:** scroll ke **[10]** `userUnblind`.

> Setelah server balikin s, `userUnblind` ngitung s aksen sama dengan s tambah a, terus ngecek s aksen G sama dengan R aksen tambah c aksen X. Tokennya: m, c aksen, s aksen.

**Layar:** scroll ke **[11]** `verifyToken`.

> Server verifikasi token dengan ngitung ulang R aksen dari s aksen dan c aksen, lalu cek hash-nya sama dengan c aksen. Karena a dan b nggak pernah keluar dari browser, server nggak bisa nyambungin c dan s yang dia lihat dengan token yang masuk.

**Layar:** scroll ke **[12]**, sorot cek `ALREADY_ISSUED` dan `SESSION_BUSY`. Lanjut ke **[13]**, sorot baris `k_hex = NULL`.

> Di server, `openSession` ngecek kuota: NRP yang udah dapat token ditolak dengan `ALREADY_ISSUED`. Server juga cuma ngizinin satu sesi tanda tangan terbuka dalam satu waktu, buat nangkal serangan sesi paralel atau ROS. Dan di `signSession`, nilai k langsung dihapus di transaksi yang sama begitu s dikirim.

**Layar:** scroll ke **[14]**, sorot `verifyToken` dan `TOKEN_SPENT`. Lalu **[15]**.

> Waktu kirim evaluasi, fungsi `redeem` sama sekali nggak baca identitas, dan request-nya dikirim tanpa cookie, ini `credentials: 'omit'`. Token diverifikasi, lalu hash dari m disimpan sebagai nullifier. Token yang sama dikirim dua kali langsung ditolak `TOKEN_SPENT`.

**Layar:** browser `/edom`. Pilih NRP 5025261007, isi nilai dan komentar singkat, klik *Ambil token dan kirim*. Biarkan langkahnya jalan.

> Ini jalan beneran ke server. Browser login, ambil token, logout, terus kirim evaluasi tanpa identitas. Angka c dan s yang dilihat petugas beda dengan c aksen dan s aksen di token. Terus, bisa diakalin nggak? [Orang 3].

---

## Bagian 3 — Orang 3 (±1 menit 20 detik)

**Layar:** `docs/demo-kode.ts` bagian **[16]**.

> Serangan paling bahaya di Schnorr itu kalau k dipakai dua kali. s1 dikurang s2 sama dengan c1 dikurang c2, dikali x. Jadi x bisa langsung dihitung, ini kodenya. Makanya tadi k langsung dihapus dan tiap sesi selalu bikin k baru.

**Layar:** browser `/serangan`, pilih *k kembar*, *Jalankan serangan*, tunjukkan kunci ketemu (±10 detik).

> Di halaman ini serangannya kami jalanin beneran di kurva kecil, dan kuncinya ketemu.

**Layar:** scroll ke **[17]**, lalu **[18]**.

> Angka acaknya dari `crypto.getRandomValues` dengan rejection sampling, jadi nggak ada bias modulo. Hash ke skalar pakai `expand_message_xmd` dari RFC 9380 dengan SHA-256. Kalau nebak kunci, di kurva kecil cukup 102 langkah, tapi di P-256 butuh sekitar 2 pangkat 128 langkah, jadi nggak mungkin.

**Layar:** terminal, jalankan `npm test`, tunggu sampai ringkasan hijau muncul.

> Semua ini kami uji. Ada 112 tes otomatis, termasuk vektor uji resmi RFC 9380, seribu kali percobaan protokol penuh, uji yang buktiin token nggak bisa dikaitkan ke NRP, dan uji kalau tabel evaluasi nggak nyimpen NRP sama sekali.
>
> Jadi kesimpulannya, dengan tanda tangan buta Schnorr di atas kurva eliptik, kampus tetap bisa membatasi satu evaluasi per mahasiswa, tapi nggak bisa tahu siapa nulis apa. Terima kasih.

---

## Kalau durasinya lewat

Potong sesuai urutan ini:

1. Animasi `/kurva` di akhir Bagian 1.
2. `random.ts` dan `hash.ts` di Bagian 3 (cukup sebut satu kalimat).
3. `client.ts` di Bagian 2 (cukup sebut "dikirim tanpa cookie").

Kalau Kantor Pos bilang *NRP ini sudah pernah mengambil token*, pilih NRP lain yang belum bertanda *sudah ambil*, atau reset database.
