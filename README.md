# Kuesioner IPD Anonim: Penerapan Tanda Tangan Buta Schnorr pada Kriptografi Kurva Eliptik

**Final Project Mata Kuliah Kriptografi**

![Halaman utama](docs/screenshots/01-landing.png)

## Ringkasan

Proyek ini membangun prototipe kuesioner Indeks Pengajaran Dosen (IPD) yang memenuhi dua syarat sekaligus. Pertama, setiap mahasiswa hanya dapat mengirim satu evaluasi per periode. Kedua, evaluasi yang diterima tidak dapat dikaitkan dengan identitas pengirimnya. Kedua syarat ini dipenuhi dengan skema tanda tangan buta Schnorr (*Blind Schnorr signature*) di atas kurva eliptik NIST P-256.

Server bertindak sebagai penanda tangan. Server memeriksa identitas mahasiswa satu kali saat menerbitkan token, tetapi tidak pernah melihat token yang dihasilkan. Token tersebut kemudian dikirim bersama evaluasi tanpa autentikasi dan diverifikasi menggunakan kunci publik server.

Seluruh operasi kurva eliptik diimplementasikan dan diuji, meliputi aritmetika medan, operasi grup, perkalian skalar, penyandian titik, dan fungsi hash ke skalar. Sistem juga dilengkapi visualisasi tiga dimensi yang memperagakan operasi kurva, jalannya protokol, dan tiga skenario serangan.

Struktur dokumen ini mengikuti komponen laporan yang diminta: latar belakang, skema ECC yang digunakan, desain sistem, analisis keamanan, dan hasil pengujian.

---

## 1. Latar Belakang

### 1.1 Permasalahan

Kuesioner evaluasi dosen pada umumnya diisi setelah mahasiswa masuk dengan NRP. Mekanisme ini memungkinkan kampus membatasi satu pengisian per mahasiswa, tetapi juga membuat server mengetahui hubungan antara identitas mahasiswa dan isi evaluasinya. Selama hubungan tersebut dapat ditelusuri, mahasiswa memiliki alasan untuk tidak memberikan penilaian yang jujur, sehingga validitas hasil evaluasi menurun.

Kebutuhan sistem dapat dirumuskan sebagai berikut:

1. **Kelayakan (*eligibility*)**: hanya mahasiswa terdaftar yang dapat mengirim evaluasi.
2. **Keunikan**: setiap mahasiswa hanya dapat mengirim satu evaluasi per periode.
3. **Anonimitas (*unlinkability*)**: server tidak dapat menentukan evaluasi mana yang dikirim oleh mahasiswa tertentu, termasuk ketika server menyimpan seluruh catatan penerbitan token.
4. **Ketidakdapatan dipalsukan (*unforgeability*)**: pihak tanpa kunci privat server tidak dapat membuat token yang sah.

Kebutuhan 2 dan 3 tampak saling bertentangan, karena membatasi pengisian membutuhkan identitas, sedangkan anonimitas menuntut identitas tidak terhubung dengan isi. Tanda tangan buta (*blind signature*), yang diperkenalkan oleh Chaum [1], menyelesaikan pertentangan ini dengan memisahkan tahap pemeriksaan identitas dari tahap pengiriman.

### 1.2 Tujuan

1. Menerapkan skema tanda tangan buta Schnorr di atas kurva eliptik P-256 untuk penerbitan token evaluasi anonim.
2. Mengimplementasikan operasi kurva eliptik yang dibutuhkan skema tersebut beserta pengujiannya.
3. Menganalisis keamanan skema terhadap pemalsuan, pengiriman ganda, penggunaan ulang *nonce*, dan serangan sesi paralel.
4. Memperagakan cara kerja ECC dan protokol melalui visualisasi interaktif.

### 1.3 Batasan

1. Sistem berupa prototipe dengan data mahasiswa, dosen, dan mata kuliah fiktif.
2. Kunci privat server disimpan di basis data aplikasi, bukan di *Hardware Security Module* (HSM).
3. Kurva mainan y² = x³ + 10 (mod 97) hanya dipakai untuk peragaan dan simulasi serangan. Token yang sebenarnya selalu menggunakan P-256.

---

## 2. Landasan Teori Kurva Eliptik

### 2.1 Kurva eliptik atas medan prima

Kurva eliptik atas medan prima 𝔽ₚ dalam bentuk Weierstrass pendek adalah himpunan titik (x, y) yang memenuhi

```
E: y² ≡ x³ + a·x + b (mod p),   dengan 4a³ + 27b² ≢ 0 (mod p),
```

ditambah satu titik di tak hingga 𝒪 yang berperan sebagai elemen identitas. Syarat diskriminan menjamin kurva tidak memiliki titik singular. Dengan operasi penjumlahan titik, himpunan ini membentuk grup abelian berhingga. Banyaknya anggota grup dinyatakan dengan #E. Kriptografi kurva eliptik pertama kali diusulkan secara terpisah oleh Miller [2] dan Koblitz [3].

### 2.2 Operasi grup

Untuk P = (x₁, y₁) dan Q = (x₂, y₂), hasil R = P + Q = (x₃, y₃) dihitung dengan

```
λ = (y₂ − y₁)·(x₂ − x₁)⁻¹ mod p          jika P ≠ Q   (penjumlahan)
λ = (3x₁² + a)·(2y₁)⁻¹ mod p              jika P = Q   (penggandaan)
x₃ = λ² − x₁ − x₂ mod p
y₃ = λ·(x₁ − x₃) − y₁ mod p
```

Jika x₁ = x₂ dan y₁ = −y₂, hasilnya 𝒪. Secara geometris, garis yang melalui P dan Q memotong kurva di titik ketiga −R, dan R adalah pencerminan titik itu terhadap sumbu x. Pada medan prima, "garis" tersebut adalah himpunan titik kisi yang memenuhi y ≡ λx + ν (mod p).

**Contoh penjumlahan** pada kurva mainan y² = x³ + 10 (mod 97), dengan P = (1, 37) dan Q = (61, 60):

```
λ  = (60 − 37)·(61 − 1)⁻¹ = 23·60⁻¹ = 23·76 ≡ 2 (mod 97)
x₃ = 2² − 1 − 61 ≡ 39 (mod 97)
y₃ = 2·(1 − 39) − 37 ≡ 81 (mod 97)
P + Q = (39, 81),   titik ketiga pada garis: −R = (39, 16)
```

**Contoh penggandaan**, dengan G = (1, 37):

```
λ  = (3·1² + 0)·(2·37)⁻¹ = 3·74⁻¹ = 3·59 ≡ 80 (mod 97)
x₃ = 80² − 2·1 ≡ 93 (mod 97)
y₃ = 80·(1 − 93) − 37 ≡ 72 (mod 97)
2G = (93, 72)
```

Contoh dari materi kuliah, P(2, 4) + Q(5, 9) = (8, 8) pada y² = x³ + x + 6 (mod 11), juga dijadikan kasus uji (Bagian 6).

### 2.3 Perkalian skalar dan masalah logaritma diskret

Perkalian skalar k·P adalah penjumlahan P sebanyak k kali. Operasi ini dihitung dengan algoritma *double-and-add*: bit-bit k dipindai dari bit paling signifikan, setiap langkah menggandakan hasil sementara, dan P ditambahkan setiap kali bit bernilai 1. Kompleksitasnya O(log k) operasi grup.

Orde titik dasar G adalah bilangan prima n terkecil yang memenuhi n·G = 𝒪. Keamanan ECC bertumpu pada **masalah logaritma diskret kurva eliptik** (*Elliptic Curve Discrete Logarithm Problem*, ECDLP): diberikan G dan X = x·G, tentukan x. Untuk kurva yang dipilih dengan baik, algoritma generik terbaik adalah Pollard rho dengan kompleksitas sekitar √(πn/2) operasi grup. Untuk P-256, angka ini sekitar 2^127,8 operasi.

### 2.4 Parameter kurva yang digunakan

| Parameter | Kurva mainan (TOY) | NIST P-256 (secp256r1) [4], [5] |
|---|---|---|
| Persamaan | y² = x³ + 10 | y² = x³ − 3x + b |
| p | 97 | 2²⁵⁶ − 2²²⁴ + 2¹⁹² + 2⁹⁶ − 1 |
| a | 0 | p − 3 |
| b | 10 | `5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b` |
| G | (1, 37) | x = `6b17d1f2…d898c296`, y = `4fe342e2…37bf51f5` |
| n (orde G) | 103 (prima) | `ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551` |
| Kofaktor h | 1 | 1 |
| #E | 103 (102 titik afin + 𝒪) | n |
| Ukuran titik terkompresi | 2 byte | 33 byte |
| Penggunaan | Peragaan dan simulasi serangan | Token evaluasi sebenarnya |

Kofaktor 1 pada kedua kurva berarti setiap titik selain 𝒪 merupakan pembangkit grup, sehingga tidak ada subgrup kecil yang perlu diwaspadai. Kurva mainan dipilih karena seluruh 102 titik afinnya dapat ditampilkan dan dihitung satu per satu, sedangkan aturan aritmetikanya identik dengan P-256.

### 2.5 Tanda tangan Schnorr

Pada skema Schnorr [6] versi kurva eliptik, penanda tangan memiliki kunci privat x ∈ [1, n − 1] dan kunci publik X = x·G. Untuk menandatangani pesan m:

```
k acak,  R = k·G,  c = H(R, X, m),  s = k + c·x (mod n),  tanda tangan = (c, s)
```

Verifikasi menghitung R = s·G − c·X, lalu memeriksa apakah c = H(R, X, m). Persamaan ini berlaku karena s·G − c·X = (k + cx)·G − c·x·G = k·G.

### 2.6 Tanda tangan buta

Tanda tangan buta memungkinkan pengguna memperoleh tanda tangan atas pesan yang tidak diketahui penanda tangan [1]. Skema ini harus memenuhi dua sifat:

- **Kebutaan (*blindness*)**: penanda tangan tidak dapat mengaitkan tanda tangan yang beredar dengan sesi penandatanganan yang menghasilkannya.
- ***One-more unforgeability***: setelah ℓ sesi penandatanganan, pengguna tidak dapat menghasilkan ℓ + 1 tanda tangan yang sah.

Pointcheval dan Stern [7] memberikan argumen keamanan untuk tanda tangan buta berbasis Schnorr dalam model *random oracle*. Benhamouda dkk. [8] kemudian menunjukkan bahwa *one-more unforgeability* pada Blind Schnorr dapat dipatahkan dalam waktu polinomial jika penyerang dapat membuka banyak sesi secara paralel (serangan ROS). Temuan ini menjadi dasar mitigasi pada Bagian 5.6.

---

## 3. Skema yang Digunakan

### 3.1 Pembangkitan kunci

Untuk setiap periode evaluasi, server membangkitkan pasangan kunci pada P-256:

```
x ←$ [1, n − 1],   X = x·G
```

Bilangan acak diambil dari Web Crypto (`crypto.getRandomValues`) dengan *rejection sampling*, yaitu bit di luar panjang n dibuang dan nilai yang ≥ n diambil ulang, sehingga distribusinya seragam tanpa bias modulo. Kunci publik X dipublikasikan melalui `GET /api/periods`. Periode latihan memakai kunci terpisah pada kurva mainan.

### 3.2 Protokol penerbitan token

| No. | Pihak | Komputasi | Dikirim |
|---|---|---|---|
| 1 | Mahasiswa | Masuk dengan NRP. Server memeriksa kuota token NRP tersebut untuk periode berjalan. | NRP, kata sandi |
| 2 | Server | k ←$ [1, n − 1], R = k·G. k disimpan untuk sesi ini saja. | R |
| 3 | Mahasiswa (di peramban) | m ←$ {0,1}²⁵⁶, a, b ←$ [0, n − 1]<br>R′ = R + a·G + b·X<br>c′ = H(R′ ‖ X ‖ m)<br>c = c′ + b (mod n) | c |
| 4 | Server | s = k + c·x (mod n). k dihapus dan NRP dicatat telah menerima token. | s |
| 5 | Mahasiswa (di peramban) | s′ = s + a (mod n). Periksa s′·G = R′ + c′·X. Token = (m, c′, s′). Mahasiswa keluar dari sesi. | – |
| 6 | Mahasiswa | Kirim evaluasi dan token tanpa kuki atau autentikasi. | evaluasi, token |
| 7 | Server | Verifikasi token, periksa nullifier, simpan evaluasi tanpa identitas. | – |

Jika R′ = 𝒪 atau c = 0, mahasiswa memilih ulang a dan b. Kejadian ini hanya berpeluang berarti pada kurva mainan.

### 3.3 Bukti kebenaran

Dari langkah 4 dan 5:

```
s′·G = (s + a)·G
     = (k + c·x + a)·G
     = k·G + a·G + (c′ + b)·x·G
     = R + a·G + b·X + c′·X
     = R′ + c′·X
```

Jadi token yang dihasilkan protokol selalu memenuhi persamaan verifikasi Schnorr untuk pesan m, dengan R′ sebagai komitmen dan c′ sebagai tantangan.

### 3.4 Verifikasi token

Diberikan token (m, c′, s′) dan kunci publik X, server:

1. Memeriksa panjang m = 32 byte dan c′, s′ ∈ [0, n − 1].
2. Menghitung R′ = s′·G − c′·X dan menolak jika R′ = 𝒪.
3. Menerima jika dan hanya jika c′ = H(R′ ‖ X ‖ m).

### 3.5 Fungsi hash

Fungsi H memetakan data ke skalar modulo n menggunakan `expand_message_xmd` dari RFC 9380 [9] dengan SHA-256:

```
H(data) = OS2IP(expand_message_xmd(data, DST, 48)) mod n
DST = "EDOM-BlindSchnorr-V1-P256-SHA256"   (P-256)
DST = "EDOM-BlindSchnorr-V1-TOY97-SHA256"  (kurva mainan)
```

Panjang keluaran 48 byte, yaitu 128 bit lebih panjang dari n, membuat bias akibat reduksi modulo n dapat diabaikan. DST yang berbeda per kurva memisahkan domain hash, sehingga keluaran untuk satu kurva tidak dapat dipakai pada kurva lain. Titik disandikan dalam format SEC1 terkompresi sebelum di-*hash*.

### 3.6 Format token dan nullifier

Token disandikan sebagai `m ‖ c′ ‖ s′` dengan panjang tetap: 96 byte untuk P-256 (128 karakter base64url) dan 34 byte untuk kurva mainan. Skalar di luar rentang [0, n − 1] ditolak saat penguraian, sehingga setiap token hanya memiliki satu penyandian yang sah.

Untuk mencegah satu token dipakai lebih dari sekali, server menyimpan **nullifier** setiap token yang diterima:

```
nullifier = hex(expand_message_xmd(m, "EDOM-Nullifier-V1-SHA256", 32))
```

Nullifier hanya bergantung pada m. Pasangan (periode, nullifier) merupakan kunci primer, sehingga pengiriman kedua dengan m yang sama ditolak oleh basis data.

### 3.7 Contoh numerik pada kurva mainan

Dengan kunci privat x = 29, *nonce* k = 17, faktor penyamar a = 11 dan b = 5, serta m berupa 32 byte bernilai 0x07:

| Besaran | Nilai |
|---|---|
| X = 29·G | (18, 33) |
| R = 17·G | (91, 45) |
| R′ = R + 11·G + 5·X | (83, 46) |
| c′ = H(R′ ‖ X ‖ m) | 14 |
| c = c′ + b | 19 |
| s = k + c·x = 17 + 19·29 | 53 (mod 103) |
| s′ = s + a | 64 |
| s′·G | (72, 14) |
| R′ + c′·X | (72, 14) |

Kedua sisi persamaan verifikasi sama, sehingga token (m, 14, 64) sah. Server hanya melihat c = 19 dan s = 53, sedangkan token yang diterima berisi c′ = 14 dan s′ = 64.

---

## 4. Desain Sistem

### 4.1 Arsitektur

Sistem dibangun sebagai satu aplikasi Next.js 16 yang memuat antarmuka dan *backend* sekaligus.

| Lapisan | Teknologi | Tanggung jawab |
|---|---|---|
| Klien (peramban) | React 19, React Three Fiber | Langkah mahasiswa pada protokol: membangkitkan m, a, b, menyamarkan, membuka tanda tangan, dan memverifikasi token sebelum dikirim. Visualisasi 3D. |
| Server | *Route handler* Next.js (`src/app/api`), Node.js | Autentikasi, penerbitan tanda tangan buta, verifikasi token, pencatatan nullifier. |
| Penyimpanan | SQLite (`better-sqlite3`) | Pengguna, sesi, kunci, sesi penandatanganan, kuota, nullifier, evaluasi. |
| Pustaka kriptografi | Implementasi sendiri di `src/lib/ecc` dan `src/lib/blind` | Aritmetika medan dan kurva, penyandian SEC1, `expand_message_xmd`, protokol Blind Schnorr. |

Operasi grup pada kurva mainan menggunakan rumus afin yang diimplementasikan sendiri. Operasi grup pada P-256 dijalankan melalui `@noble/curves` demi kinerja, dan hasilnya dicocokkan dengan implementasi sendiri pada pengujian berbasis properti (Bagian 6).

### 4.2 Pemisahan pengetahuan

Pemisahan berikut merupakan inti anonimitas sistem:

| Nilai | Diketahui server | Diketahui mahasiswa |
|---|---|---|
| x, k | ya | tidak |
| X, R | ya | ya |
| c, s | ya | ya |
| a, b, m, R′, c′, s′ | tidak | ya |
| NRP | ya, hanya saat penerbitan | ya |

Faktor penyamar a dan b dibangkitkan di peramban dan tidak pernah dikirim ke server.

### 4.3 Skema data

| Tabel | Isi | Catatan |
|---|---|---|
| `signing_key` | Kunci per periode (kurva, X, x) | Satu kunci untuk setiap periode |
| `signing_session` | R, c, s, status, waktu kedaluwarsa | Kolom k dikosongkan setelah tanda tangan diberikan atau sesi kedaluwarsa (30 detik) |
| `issuance` | (NRP, periode) yang sudah menerima token | Kunci primer (user_id, period_id) menegakkan kuota satu token |
| `nullifier` | Nullifier token yang sudah dipakai | Kunci primer (period_id, value) mencegah pengiriman ganda |
| `evaluation`, `evaluation_item` | Nilai, komentar, token | Tanpa kolom identitas. ID berupa 16 byte acak dan tanggal dibulatkan ke hari. |

### 4.4 Antarmuka API

| Endpoint | Fungsi |
|---|---|
| `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` | Autentikasi (scrypt, kuki HttpOnly dan SameSite=Lax) |
| `GET /api/periods` | Periode, kunci publik X, dan kelas |
| `POST /api/token/session` | Langkah 2: membuka sesi dan mengirim R |
| `POST /api/token/sign` | Langkah 4: menerima c dan mengirim s |
| `POST /api/evaluations` | Langkah 6 dan 7: menerima evaluasi tanpa autentikasi |
| `GET /api/panitia/*` | Rekapitulasi untuk panitia (wajib masuk sebagai panitia) |
| `/api/lab/*` | Penanda tangan latihan pada kurva mainan untuk simulasi serangan |

### 4.5 Visualisasi

Antarmuka terdiri atas tiga halaman. Pada setiap halaman, pengguna mengisi masukan terlebih dahulu, kemudian animasi menjalankan langkah-langkahnya dengan penjelasan dan nilai hasil perhitungan.

1. **Planet Kurva** memperagakan Bagian 2 pada kurva mainan: penjumlahan, penggandaan, dan perkalian skalar *double-and-add* dengan titik yang dipilih pengguna.
2. **Kantor Pos** menjalankan protokol Bagian 3 secara nyata terhadap server dengan P-256. Nilai X, R, a, b, c, s, c′, dan s′ yang ditampilkan berasal dari proses yang sedang berjalan.
3. **Uji Serangan** menjalankan skenario Bagian 5 pada kurva mainan.

| Halaman | Tahap masukan | Tahap berjalan |
|---|---|---|
| Planet Kurva | ![](docs/screenshots/02-kurva-input.png) | ![](docs/screenshots/03-kurva-jalan.png) |
| Kantor Pos | ![](docs/screenshots/04-kantorpos-input.png) | ![](docs/screenshots/05-kantorpos-jalan.png) |
| Uji Serangan | ![](docs/screenshots/06-serangan-input.png) | ![](docs/screenshots/07-serangan-jalan.png) |

---

## 5. Analisis Keamanan

### 5.1 Model ancaman

| Aktor | Kemampuan | Tujuan |
|---|---|---|
| Mahasiswa curang | Memiliki satu akun sah | Mengirim lebih dari satu evaluasi |
| Pihak luar | Tidak memiliki akun, dapat mengakses API | Mengirim evaluasi palsu |
| Server atau panitia yang penasaran (*honest-but-curious*) | Membaca seluruh basis data | Mengetahui siapa menulis evaluasi tertentu |

### 5.2 Ketidakdapatan dipalsukan

Token yang sah harus memenuhi c′ = H(s′·G − c′·X ‖ X ‖ m). Tanpa x, membuat pasangan (c′, s′) yang memenuhi persamaan ini untuk m baru sama saja dengan memalsukan tanda tangan Schnorr, yang dalam model *random oracle* direduksi ke kesulitan ECDLP [7]. Pengujian memastikan bahwa token dengan m, c′, atau s′ yang diubah ditolak dengan alasan `CHALLENGE_MISMATCH`, dan token yang diverifikasi dengan kunci publik lain juga ditolak.

### 5.3 Anonimitas

Server mengetahui transkrip penerbitan (R, c, s) untuk setiap NRP. Untuk sembarang transkrip dan sembarang token sah (m, c′, s′), terdapat tepat satu pasangan (a, b) yang menghubungkannya:

```
b = c − c′ (mod n),   a = s′ − s (mod n)
```

Dengan pasangan tersebut, R + a·G + b·X = R′ selalu berlaku karena kedua token memenuhi persamaan verifikasi. Akibatnya, setiap token konsisten dengan setiap transkrip, dan karena a dan b diambil seragam, server tidak memperoleh informasi apa pun untuk mengaitkan token dengan NRP. Sifat ini berlaku secara informasi-teoretis, tidak bergantung pada asumsi komputasi, dan diuji secara menyeluruh pada kurva mainan (Bagian 6).

Selain itu, tabel evaluasi tidak menyimpan NRP, alamat IP, maupun waktu yang presisi, dan pengiriman evaluasi dilakukan tanpa kuki sesi.

### 5.4 Kuota satu token dan pengiriman ganda

- **Kuota penerbitan**: kunci primer (user_id, period_id) pada tabel `issuance` menolak penerbitan kedua untuk NRP yang sama (`409 ALREADY_ISSUED`).
- **Pengiriman ganda**: nullifier disimpan dalam transaksi yang sama dengan evaluasi. Token yang sama ditolak pada pengiriman kedua (`409 TOKEN_SPENT`) tanpa mengubah jumlah evaluasi.
- **Pemisahan periode**: token dari kunci periode lain gagal diverifikasi (`403`).

### 5.5 Penggunaan ulang *nonce*

Jika k yang sama dipakai untuk dua tantangan c₁ ≠ c₂, kunci privat dapat dihitung langsung:

```
s₁ − s₂ = (c₁ − c₂)·x (mod n)   sehingga   x = (s₁ − s₂)·(c₁ − c₂)⁻¹ (mod n)
```

Contoh pada kurva mainan dengan x = 29, k = 17, c₁ = 17, c₂ = 43 menghasilkan s₁ = 98 dan s₂ = 28, sehingga x = 70·77⁻¹ = 70·99 ≡ 29 (mod 103).

Mitigasinya: k dibangkitkan baru untuk setiap sesi, disimpan hanya selama sesi terbuka, dan dihapus begitu tanda tangan diberikan atau sesi kedaluwarsa. Sesi yang sudah ditandatangani tidak dapat dipakai lagi (`409 SESSION_CLOSED`). Pengujian memastikan setiap R unik dan kolom k kosong setelah penandatanganan.

### 5.6 Serangan sesi paralel (ROS)

Benhamouda dkk. [8] menunjukkan bahwa penyerang yang membuka ℓ sesi Blind Schnorr secara bersamaan, dengan ℓ lebih besar dari panjang bit modulus kurva, dapat menghasilkan ℓ + 1 tanda tangan sah dalam waktu polinomial. Sistem ini mencegahnya dengan **serialisasi**: untuk kunci periode sebenarnya, hanya satu sesi penandatanganan yang boleh terbuka pada satu waktu. Permintaan lain menerima `409 SESSION_BUSY` beserta `Retry-After`. Aturan ini ditegakkan di dalam transaksi basis data dan tidak dapat dinonaktifkan untuk periode sebenarnya, bahkan jika baris kunci di basis data diubah.

### 5.7 Kekuatan ECDLP

Pada kurva mainan (n = 103), kunci privat dapat ditemukan dengan mencoba 1·G, 2·G, dan seterusnya dalam paling banyak 102 langkah. Halaman Uji Serangan memperagakan hal ini, termasuk pembuatan token palsu yang lolos verifikasi setelah x ditemukan. Pada P-256, algoritma Pollard rho membutuhkan sekitar √(πn/2) ≈ 2^127,8 operasi grup. Pada laju 10⁹ operasi per detik, waktu yang dibutuhkan jauh melampaui umur alam semesta.

### 5.8 Validasi masukan

- Titik yang diterima diperiksa berada pada kurva. Penguraian SEC1 menolak awalan, panjang, dan koordinat x ≥ p yang tidak sah.
- Skalar harus berada dalam [1, n − 1] untuk tantangan c dan dalam [0, n − 1] untuk c′ dan s′.
- Kesalahan kriptografi dipetakan ke status 422 tanpa membocorkan detail internal.

### 5.9 Keterbatasan

1. Kunci privat disimpan di basis data aplikasi. Pada penerapan nyata, kunci ini sebaiknya berada di HSM atau layanan penanda tangan terpisah.
2. Serialisasi menutup serangan ROS, tetapi membatasi laju penerbitan menjadi satu sesi pada satu waktu. Alternatifnya adalah skema yang aman terhadap sesi paralel, misalnya varian Clause Blind Schnorr.
3. Anonimitas jaringan (alamat IP, waktu pengiriman) berada di luar cakupan kriptografi skema. Pembulatan tanggal hanya mengurangi risiko korelasi waktu.
4. Endpoint latihan `/api/lab/*` sengaja tidak diautentikasi karena hanya memakai kurva mainan.

---

## 6. Pengujian

Pengujian otomatis menggunakan Vitest dan fast-check (pengujian berbasis properti). Seluruh **112 kasus uji dalam 14 berkas lolos**.

| Berkas | Jumlah | Cakupan |
|---|---|---|
| `unit/ecc/field.test.ts` | 6 | Invers modular di 𝔽₉₇, akar kuadrat modular di 𝔽₉₇ dan medan P-256 |
| `unit/ecc/point.test.ts` | 11 | Kurva mainan memiliki 102 titik afin dan orde 103. Hukum grup. Contoh slide (2, 4) + (5, 9) = (8, 8). Kecocokan dengan noble untuk P-256. P + (−P) = 𝒪. |
| `unit/ecc/encoding.test.ts` | 13 | Penyandian SEC1 terkompresi, penolakan titik di luar kurva, skalar ≥ n, keseragaman skalar acak |
| `unit/ecc/hash.test.ts` | 10 | Vektor uji resmi RFC 9380 (lampiran K.1) untuk `expand_message_xmd` |
| `unit/blind/verify.test.ts` | 12 | Verifikasi token, penolakan token yang diubah, kunci salah, skalar di luar rentang |
| `unit/blind/protocol.test.ts` | 8 | Protokol penuh pada kedua kurva dan 1.000 kali eksekusi pada kurva mainan, semuanya terverifikasi |
| `unit/blind/blindness.test.ts` | 1 | Setiap transkrip server konsisten dengan setiap token (anonimitas informasi-teoretis) |
| `unit/attacks/attacks.test.ts` | 3 | Pencarian kunci berhasil pada kurva mainan dan ditolak pada P-256. Pemulihan x dan k dari *nonce* kembar pada kedua kurva. |
| `server/issuance.test.ts` | 13 | Kuota satu token, serialisasi sesi, penghapusan k, kedaluwarsa sesi, keunikan R |
| `server/redeem.test.ts` | 9 | Evaluasi tersimpan tanpa identitas, pengiriman ganda ditolak dengan *rollback*, ID acak |
| `server/api.test.ts` | 10 | Alur HTTP lengkap, dua permintaan serentak (tepat satu berhasil), hak akses panitia |
| `server/auth.test.ts` | 8 | Hash scrypt, sesi, atribut kuki |
| `server/lab.test.ts` | 3 | Endpoint latihan tidak pernah mengirim nilai rahasia |
| `unit/viz/steps.test.ts` | 5 | Langkah visualisasi (gradien, double-and-add, garis mod p) sama dengan perhitungan kriptografi |

Perintah: `npm test`. Pemeriksaan tipe (`npm run typecheck`) dan *lint* (`npm run lint`) juga lolos tanpa galat.

---

## 7. Menjalankan Aplikasi

```powershell
npm install
npm run dev
```

Aplikasi berjalan di http://localhost:3000. Basis data `data/edom.db` dibuat otomatis saat halaman Kantor Pos pertama kali dibuka, beserta kunci P-256 periode berjalan dan dua belas akun mahasiswa demo (NRP 5025261001 sampai 5025261012, kata sandi `edom-demo`). Enam akun pertama sudah terisi sebagai contoh. Untuk mengulang dari awal, hentikan server lalu hapus `data/edom.db`, `data/edom.db-shm`, dan `data/edom.db-wal`.

Struktur repositori:

```
src/lib/ecc/         aritmetika medan, operasi titik, penyandian SEC1, expand_message_xmd, bilangan acak
src/lib/blind/       Blind Schnorr: penanda tangan, pengguna, format token, verifikasi
src/lib/attacks/     pencarian kunci, estimasi Pollard rho, pemulihan kunci dari nonce kembar
src/lib/viz/         data langkah untuk visualisasi (dihitung dari src/lib/ecc)
src/lib/api/         klien HTTP dan tipe data API
src/server/          autentikasi, penerbitan token, penerimaan evaluasi, skema dan seed basis data
src/app/             halaman (/, /kurva, /edom, /serangan) dan route handler API (src/app/api)
src/components/      antarmuka dan adegan 3D tiap halaman
tests/               pengujian unit (tests/unit) dan server (tests/server)
scripts/seed.ts      mengisi basis data demo secara manual (npm run db:seed)
docs/                naskah video demo, dokumen desain, dan tangkapan layar
```

---

## Referensi

[1] D. Chaum, "Blind signatures for untraceable payments," dalam *Advances in Cryptology: Proceedings of Crypto 82*, Springer, 1983, hlm. 199–203. doi: 10.1007/978-1-4757-0602-4_18.

[2] V. S. Miller, "Use of elliptic curves in cryptography," dalam *Advances in Cryptology, CRYPTO '85*, LNCS 218, Springer, 1986, hlm. 417–426. doi: 10.1007/3-540-39799-X_31.

[3] N. Koblitz, "Elliptic curve cryptosystems," *Mathematics of Computation*, vol. 48, no. 177, hlm. 203–209, 1987. doi: 10.1090/S0025-5718-1987-0866109-5.

[4] L. Chen, D. Moody, K. Randall, A. Regenscheid, dan A. Robinson, *Recommendations for Discrete Logarithm-based Cryptography: Elliptic Curve Domain Parameters*, NIST SP 800-186, 2023. doi: 10.6028/NIST.SP.800-186.

[5] Certicom Research, *SEC 2: Recommended Elliptic Curve Domain Parameters*, versi 2.0, 2010. https://www.secg.org/sec2-v2.pdf.

[6] C. P. Schnorr, "Efficient signature generation by smart cards," *Journal of Cryptology*, vol. 4, no. 3, hlm. 161–174, 1991. doi: 10.1007/BF00196725.

[7] D. Pointcheval dan J. Stern, "Security arguments for digital signatures and blind signatures," *Journal of Cryptology*, vol. 13, no. 3, hlm. 361–396, 2000. doi: 10.1007/s001450010003.

[8] F. Benhamouda, T. Lepoint, J. Loss, M. Orrù, dan M. Raykova, "On the (in)security of ROS," dalam *Advances in Cryptology, EUROCRYPT 2021*, LNCS 12696, Springer, 2021. doi: 10.1007/978-3-030-77870-5_2.

[9] A. Faz-Hernández, S. Scott, N. Sullivan, R. S. Wahby, dan C. A. Wood, *Hashing to Elliptic Curves*, RFC 9380, IETF, 2023. https://www.rfc-editor.org/rfc/rfc9380.

[10] Materi kuliah Kriptografi, *Elliptic Curve Cryptography Part 1* dan *Part 2*.
