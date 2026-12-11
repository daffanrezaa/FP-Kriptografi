# Script Video Demo (maks. 5 menit)

Videonya dibagi menjadi tiga bagian, satu orang per bagian. Masing-masing memegang satu halaman. Durasi di bawah adalah perkiraan saat berbicara dengan tempo santai, jadi masih ada cadangan sekitar 20 detik.

| Bagian | Pembicara | Isi | Durasi |
|---|---|---|---|
| 1 | Orang 1 | Pembuka, masalah, dasar ECC di Planet Kurva | 0:00 sampai 1:40 |
| 2 | Orang 2 | Protokol Blind Schnorr sungguhan di Kantor Pos | 1:40 sampai 3:20 |
| 3 | Orang 3 | Uji Serangan, keamanan, pengujian, penutup | 3:20 sampai 4:40 |

## Sebelum merekam

- Reset database supaya NRP demo masih tersedia: matikan server, hapus `data/edom.db`, `data/edom.db-shm`, dan `data/edom.db-wal`, lalu jalankan lagi. Setelah reset, NRP 5025261001 sampai 5025261006 sudah terisi sebagai contoh, sedangkan 5025261007 sampai 5025261012 masih kosong.
- Jalankan versi production (`npm run build` lalu `npm start`) supaya badge dev Next.js di pojok kiri bawah tidak ikut terekam.
- Buka halaman Kantor Pos sekali sebelum merekam, agar database terisi dan adegan 3D sudah dimuat.
- Rekam di layar 1920×1080 dengan zoom browser 100%. Siapkan tiga tab: `/kurva`, `/edom`, dan `/serangan`.
- Kalau card bawah menutupi adegan yang sedang dibahas, kecilkan lewat tombol panah di pojok kanan atas card.

---

## Bagian 1: Orang 1 (sekitar 1 menit 40 detik)

**Layar:** halaman depan, lalu Planet Kurva.

> Halo, kami dari kelompok [nama kelompok]. Proyek kami namanya Kuesioner IPD Anonim.
>
> Kalian pasti pernah ngisi kuesioner evaluasi dosen di akhir semester. Masalahnya, kita ngisinya setelah login pakai NRP. Jadi secara teknis server tahu siapa yang ngasih nilai apa. Wajar kalau banyak yang akhirnya main aman dan ngasih nilai bagus aja.
>
> Di sisi lain, kampus juga butuh jaminan tiap mahasiswa cuma ngisi sekali. Nah, proyek ini nyelesaiin dua kebutuhan itu bareng-bareng, pakai tanda tangan buta Schnorr di atas kurva eliptik.

**Aksi:** klik *Mulai dari Planet Kurva*.

> Sebelum masuk ke protokolnya, kita lihat dulu kurva eliptiknya. Bintang-bintang di papan ini semua titik yang memenuhi y kuadrat sama dengan x pangkat tiga tambah 10, modulo 97. Totalnya ada 102 titik. Kurvanya sengaja kecil supaya tiap langkah kelihatan.

**Aksi:** mode P + Q. Klik satu bintang sebagai P dan satu bintang lagi sebagai Q, lalu tekan *Jalankan*. Biarkan animasinya berjalan sampai langkah Cermin.

> Kalau dua titik dijumlahkan, kita tarik garis lewat keduanya. Karena semuanya dihitung modulo 97, garisnya muncul lagi dari sisi seberang papan. Garis itu kena satu titik ketiga, terus titik ketiga ini dicerminkan. Hasil cerminannya itulah P tambah Q.

**Aksi:** klik *Ubah input*, pilih x · G, geser x ke nilai berapa saja, lalu tekan *Jalankan*. Cukup tunjukkan dua atau tiga langkah.

> Kunci publik dibuat dengan cara yang sama. Kunci privat x itu cuma angka, dan kunci publiknya X sama dengan x kali G, dihitung dengan menggandakan dan menambah titik sesuai bit-bit x. Ngitung X dari x itu cepat. Sebaliknya, nyari x dari X itu yang susah, dan di situlah keamanan ECC bergantung. Selanjutnya, [Orang 2] bakal nunjukin gimana ini dipakai buat kuesionernya.

---

## Bagian 2: Orang 2 (sekitar 1 menit 40 detik)

**Layar:** Kantor Pos.

> Di sistem sungguhan kami pakai kurva P-256, kurva standar yang angkanya sekitar 256 bit. Bayangin prosesnya kayak gini: mahasiswa masukin kertas ke amplop berkarbon, terus minta petugas BAA nyetempel tanpa buka amplopnya.

**Aksi:** buka pilihan NRP, tunjukkan bahwa NRP yang sudah dipakai tidak bisa dipilih, lalu pilih 5025261007. Beri nilai 2 dan tulis komentar singkat, misalnya "slide terlalu cepat". Tekan *Ambil token dan kirim*.

> Ini beneran jalan ke server ya. Browser login pakai NRP, ngambil token, logout, terus ngirim evaluasi tanpa identitas.

**Aksi:** biarkan langkah-langkahnya berjalan. Jeda sebentar di langkah Samarkan dan Stempel.

> Pertama, petugas ngirim R sama dengan k kali G. Di laptopnya sendiri, mahasiswa bikin dua angka rahasia, a dan b, buat nyamarin pesannya. Yang dikirim ke petugas cuma c.
>
> Petugas nyetempel dengan rumus s sama dengan k tambah c kali x, terus nyatet di buku log kalau NRP ini udah dapat token.
>
> Waktu amplopnya dibuka, s berubah jadi s aksen. Token yang masuk kotak isinya c aksen dan s aksen, beda sama c dan s yang dilihat petugas. Penghubungnya cuma a dan b, dan dua angka itu nggak pernah keluar dari laptop mahasiswa.

**Aksi:** tunjuk langkah Kirim dan Rekap.

> Server cukup ngecek satu persamaan: s aksen kali G sama dengan R aksen tambah c aksen kali X. Kalau cocok, tokennya sah. Tapi server tetap nggak bisa tahu token ini punya siapa.

**Aksi:** klik *Ubah input*. Pilihan 5025261007 sekarang bertanda *sudah ambil*.

> Kalau NRP yang sama nyoba lagi, server langsung nolak. Jadi tetap satu mahasiswa satu suara. Terus, apa ini bisa diakalin? Itu bagian [Orang 3].

---

## Bagian 3: Orang 3 (sekitar 1 menit 20 detik)

**Layar:** Uji Serangan.

> Di sini ada penyusup yang nyoba tiga cara. Semuanya dijalanin beneran pakai kode pemeriksaan yang sama dengan server.

**Aksi:** pilih *Tebak kunci*, lalu tekan *Jalankan serangan*. Lewati dengan tombol berikutnya sampai langkah yang membandingkan dengan P-256.

> Yang pertama nebak kunci: coba 1G, 2G, 3G, dan seterusnya. Di kurva kecil ini ketemu dalam paling banyak 102 langkah. Tapi di P-256 butuh sekitar 2 pangkat 128 langkah, jadi praktis nggak mungkin.

**Aksi:** *Ubah input*, pilih *k kembar*, lalu tekan *Jalankan serangan*.

> Yang kedua yang paling berbahaya. Kalau petugas lalai pakai angka k yang sama buat dua stempel, kunci privatnya bisa dihitung langsung dari dua hasil stempel itu. Karena itu server kami selalu bikin k baru tiap sesi dan langsung menghapusnya habis dipakai. Server juga cuma ngebuka satu sesi stempel dalam satu waktu, buat nangkal serangan yang manfaatin banyak sesi paralel.

**Aksi:** *Ubah input*, pilih *Kirim ulang*, lalu tekan *Jalankan serangan*. Tunjukkan langkah tempat token kedua ditolak.

> Yang ketiga, ngirim token yang sama dua kali. Tiap token ninggalin jejak berupa hash dari pesannya, jadi kiriman kedua langsung ditolak. Token karangan sendiri juga gagal di verifikasi.
>
> Semua ini kami uji: ada 112 tes otomatis, termasuk vektor resmi RFC 9380 untuk hash-nya, seribu kali percobaan protokol penuh, dan uji yang memastikan tabel evaluasi nggak nyimpen NRP sama sekali.
>
> Jadi kesimpulannya, dengan tanda tangan buta di atas kurva eliptik, kampus tetap bisa membatasi satu evaluasi per mahasiswa, tapi nggak bisa tahu siapa nulis apa. Terima kasih.

---

## Kalau ada yang meleset

- Kalau Kantor Pos menampilkan *NRP ini sudah pernah mengambil token*, pilih NRP lain yang belum bertanda *sudah ambil*.
- Kalau semua NRP sudah terpakai, reset database seperti di bagian *Sebelum merekam*.
- Kalau durasinya lewat 5 menit, bagian x · G di Planet Kurva dan serangan Kirim ulang paling aman dipotong.
