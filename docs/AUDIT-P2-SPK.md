# Verifikasi P2-SPK RUANG. · Phase 10.1

## Naskah acuan dan kesimpulan

Empat halaman **P2-SPK Rekayasa Perangkat Lunak.pdf** yang diberikan pengguna ditinjau langsung, termasuk gambar skema dan letak tanda centang pada tabel fitur halaman 2. Identitas naskah adalah Paket 2, KM25.4.1.1, Tahun Pelajaran 2025/2026, *Pengembangan Aplikasi Parkir*. SHA-256 `80ABDE7D4E858B9BF1741384DBDAFC3F740269E2E3E9C869B68C41B936E181D5`. PDF sumber disimpan pengguna di luar repo.

Naskah ini menetapkan **CRUD User** untuk Admin dan **Transaksi** untuk Petugas. Baris Registrasi terpisah dan SSP yang disebut salinan publik pada Phase 10 tidak tercantum pada naskah asli. Pengurutan interaktif bukan kewajiban dari dokumen ini. Ketentuan efisiensi dan penggunaan batas hasil pada langkah 11 tetap dinilai. Audit historis Phase 10 tetap menjadi bukti uji teknis. Matriks berikut menggantikan penafsiran P2-SPK berdasarkan salinan publik. [Bukti pengujian Phase 10](FINAL-TESTING.md) · [Evaluasi akhir](EVALUASI-AKHIR.md)

**PASS** berarti tersedia dengan bukti yang sesuai. **PARTIAL** berarti penerapan atau bukti baru memenuhi sebagian butir. **FAIL** menandai unsur eksplisit yang absen jika dibaca secara literal. **REQUIRES EXAMINER APPROVAL** menandai variasi desain atau keputusan penerimaan yang menjadi kewenangan penguji.

## Halaman 1–2 · Administrasi ujian dan peralatan

| Acuan | Status | Verifikasi dan bukti |
|---|---|---|
| Sampul, format perorangan dan alokasi 11 jam | **REQUIRES EXAMINER APPROVAL** | Dokumen menyatakan format dan waktu ujian. Audit proyek tidak membuktikan pelaksanaan perorangan dalam sesi 11 jam. Verifikasi administrasi dengan penguji. |
| I.1, telaah naskah empat halaman | **PASS** | Seluruh halaman PDF diperiksa. Tabel fitur dan skema dibaca dari gambar asli. |
| I.2, pemeriksaan alat dan bahan | **PARTIAL** | Lingkungan Windows dan aplikasi pendukung dipakai pada Phase 10. Pemeriksaan fisik lokasi ujian masih diperlukan. [Bukti](FINAL-TESTING.md) |
| I.3–I.5, penggunaan alat, keselamatan kerja, SOP, dan petunjuk penguji | **REQUIRES EXAMINER APPROVAL** | Pelaksanaan kondisi ini dinilai di tempat ujian. [Checklist](EVALUASI-AKHIR.md#checklist-demonstrasi) |
| II, PC/laptop, spesifikasi perangkat, dan internet minimal 1 Mbps | **PARTIAL** | Proyek didemonstrasikan pada Windows. Prosesor, RAM, NIC, layar, periferal, dan kecepatan jaringan mesin ujian belum diukur. |
| II, sistem operasi, editor/perangkat pemrograman, server basis data, dan alat debugging | **PASS** | Windows, Node.js, React/Vite, Express, MySQL, dan alat debugging browser/Node dipakai pada audit. [Panduan](../README.md) · [Pengujian](FINAL-TESTING.md) |
| II, aplikasi pengolah kata pada halaman 2 | **PARTIAL** | Dokumen proyek tersedia dalam Markdown. Ketersediaan pengolah kata pada mesin ujian belum diperiksa. |

## Halaman 2 · Tabel fitur

| Kebutuhan dalam naskah | Status | Implementasi | Demonstrasi dan bukti |
|---|---|---|---|
| 3 level Admin, Petugas, Owner | **REQUIRES EXAMINER APPROVAL** | Terdapat empat nilai peran di SQL dan empat otorisasi di API. Level fungsional Petugas dijalankan oleh dua akun berbeda, Petugas Masuk dan Petugas Keluar. [DDL](../database.sql) · [Rute](../frontend/src/App.jsx) | Login empat peran. Perlihatkan kedua antarmuka petugas dan bahwa kewenangan transaksi serta cetak struk berada di kelompok Petugas. Minta penguji menerima pemisahan akses ini. [Bukti](FINAL-TESTING.md) |
| Login · Admin, Petugas, Owner | **PASS** | Akses autentikasi tersedia untuk keempat peran teknis. [Modul](modul-p2-spk/01-autentikasi.md) | Masuk pada tiap peran dan buka ulang halaman untuk melihat pemulihan sesi. [Bukti](FINAL-TESTING.md) |
| Logout · Admin, Petugas, Owner | **PASS** | Sesi pada tab ditutup dan token dicabut server pada permintaan berhasil. [Modul](modul-p2-spk/01-autentikasi.md) | Keluar pada tiap peran dan akses ulang halaman terlindung. [Bukti](FINAL-TESTING.md) |
| CRUD User · Admin | **PASS** | List, tambah, ubah peran/status/kata sandi, serta hapus akun yang memenuhi syarat. Akun sendiri dan akun bersejarah mendapat pengaman. Status ini menilai operasi CRUD. Selisih kolom nama lengkap dinilai pada skema. [Modul](modul-p2-spk/05-akun.md) | Buat, baca, ubah, dan hapus akun uji tanpa referensi. Tunjukkan pembatasan akun sendiri. [Tes](../test/database.test.js) |
| CRUD Tarif Parkir · Admin | **PASS** | List, tambah, ubah, dan hapus tarif yang tidak direferensikan. [Modul](modul-p2-spk/06-tarif.md) | Gunakan tarif uji, lalu tunjukkan nominal transaksi lama tetap sesuai tarif saat masuk. [Tes](../test/database.test.js) |
| CRUD Area Parkir · Admin | **PASS** | List, tambah, ubah, dan hapus area yang memenuhi syarat. [Modul](modul-p2-spk/07-area.md) | Gunakan area uji, lalu tunjukkan penolakan penghapusan area bersejarah atau pengurangan kapasitas di bawah batas. [Tes](../test/database.test.js) |
| CRUD Kendaraan · Admin | **PASS** | Baca, tambah, koreksi, dan hapus kendaraan tanpa riwayat. Operasi CRUD tersedia untuk atribut yang didukung implementasi. Selisih atribut diperiksa pada skema. [Modul](modul-p2-spk/08-kendaraan.md) | Kelola kendaraan uji dan tunjukkan penolakan hapus kendaraan yang pernah parkir. [Tes](../test/database.test.js) |
| Akses log aktivitas · Admin | **PASS** | Daftar log perubahan dengan aktor, aksi, waktu, detail, dan cursor. [Modul](modul-p2-spk/10-log.md) | Simpan satu perubahan Admin, lalu buka log. [Bukti](FINAL-TESTING.md) |
| Cetak struk parkir · Petugas | **PASS** | Petugas Keluar mencetak struk pembayaran dan bisa mencetak ulang transaksi selesai. Printer fisik di lokasi ujian masih perlu dicoba. [Modul](modul-p2-spk/04-cetak.md) | Tunjukkan struk baru dan cetak ulang tanpa perubahan keterisian. PDF satu halaman telah diperiksa. [Bukti](FINAL-TESTING.md) |
| Transaksi · Petugas | **PASS** | Petugas Masuk mencatat kendaraan dan menerbitkan tiket. Petugas Keluar memverifikasi dan menyelesaikan transaksi serta pembayaran. [Masuk](modul-p2-spk/02-kendaraan-masuk.md) · [Keluar](modul-p2-spk/03-kendaraan-keluar.md) | Mulai satu parkir, tunjukkan tunai kurang dan pembatalan, selesaikan pembayaran, lalu periksa riwayat kode. [Bukti](FINAL-TESTING.md) |
| Rekap transaksi sesuai waktu · Owner | **PASS** | Hanya transaksi selesai dalam rentang waktu keluar WIB. Total mencakup semua halaman. [Modul](modul-p2-spk/11-pendapatan.md) | Tampilkan rentang berisi data dan rentang kosong. Pada Phase 10, 52 transaksi dari dua halaman menghasilkan Rp104.000 sesuai SQL. [Bukti](FINAL-TESTING.md) |

## Halaman 2 · Skema asli dibandingkan dengan DDL RUANG.

Enam konsep tabel pada gambar memiliki padanan fungsional. Implementasi menambah dua tabel, memperluas beberapa atribut, dan mengubah beberapa kunci serta relasi. Gambar ujian memperlihatkan kolom, tipe, kunci utama, dan garis relasi, tetapi tidak menetapkan DDL lengkap untuk nullability, indeks, atau aksi referensial. Detail RUANG. diambil dari [database.sql](../database.sql) dan [ERD terverifikasi](ERD.md).

| Tabel pada PDF | Atribut asli dan padanannya | Status dan selisih |
|---|---|---|
| `tb_user` → `users` | `id_user INT(11)` → PK `id INT UNSIGNED`. `username VARCHAR(50)` → `username VARCHAR(50)` unik. `password VARCHAR(100)` → `password_hash VARCHAR(255)`. `role ENUM` untuk Admin, Petugas, dan Owner → enum empat peran teknis. `status_aktif TINYINT(1)` → `active BOOLEAN`. | **PARTIAL.** `nama_lengkap VARCHAR(50)` tidak tersedia dan tidak dapat dimasukkan lewat CRUD akun. `created_at DATETIME(3)` ditambahkan. Pemisahan Petugas dan keputusan atas kolom nama lengkap perlu persetujuan penguji. |
| `tb_kendaraan` → `vehicles` | `id_kendaraan INT(11)` → PK `id INT UNSIGNED`. `plat_nomor VARCHAR(15)` → `plate VARCHAR(12)` ASCII unik, dinormalisasi menjadi 3–12 huruf/angka. `jenis_kendaraan VARCHAR(20)` → `vehicle_type VARCHAR(40)` dan FK ke tarif. | **PARTIAL.** `warna VARCHAR(20)`, `pemilik VARCHAR(100)`, dan `id_user INT(11)` tidak ada pada master. Gambar menuliskan `id_user` pada kendaraan tanpa garis relasi yang terlihat. RUANG. mencatat petugas pada transaksi, sehingga atribusi transaksi tidak menggantikan atribut master tersebut. |
| `tb_tarif` → `rates` | `id_tarif INT(11)` sebagai PK numerik → PK natural `vehicle_type VARCHAR(40)`. `jenis_kendaraan ENUM` pada gambar mencantumkan motor, mobil, dan lainnya → jenis ditentukan lewat data tarif. `tarif_per_jam DECIMAL(10,0)` → `hourly_rate INT UNSIGNED` untuk rupiah bulat. | **REQUIRES EXAMINER APPROVAL.** ID tarif numerik tidak disimpan. Jenis tarif menjadi kunci relasi. Status `active` dan batas nominal positif ditambahkan. |
| `tb_area_parkir` → `parking_areas` | `id_area INT(11)` → PK `id INT UNSIGNED`. `nama_area VARCHAR(50)` → `name VARCHAR(100)` unik. `kapasitas INT(5)` dan `terisi INT(5)` → `capacity` dan `occupied` bertipe `INT UNSIGNED`. | **PASS** untuk padanan atribut inti. Ditambahkan `ticket_prefix` unik, `active`, dan aturan okupansi. Batas operasional 1–99 per area berasal dari alokasi dua digit RUANG. |
| `tb_transaksi` → `parking_transactions` | `id_parkir INT(11)` → PK `id`. `id_kendaraan`/ `id_area INT(11)` → FK `vehicle_id`/ `area_id`. `waktu_masuk` dan `waktu_keluar DATETIME` → `entry_at` dan `exit_at DATETIME(3)`. `id_tarif INT(11)` → FK `vehicle_type` dan snapshot `hourly_rate`. `durasi_jam INT(5)` → `duration_seconds BIGINT UNSIGNED` untuk durasi aktual serta `billed_hours INT UNSIGNED` untuk pembulatan tagihan. `biaya_total DECIMAL(10,0)` → `fee BIGINT UNSIGNED`. Status masuk/keluar → enum `MASUK`/`KELUAR`. `id_user INT(11)` → `entry_by` dan `exit_by`. | **REQUIRES EXAMINER APPROVAL.** Kunci tarif memakai jenis dan satu relasi petugas dipisah menjadi dua. Ditambahkan snapshot plat/nama area, UUID, kode pendek, data estimasi, tunai, kembalian, serta indeks unik aktif. `exit_by` dan data pelunasan baru wajib saat selesai. |
| `tb_log_aktivitas` → `activity_logs` | `id_log INT(11)` → PK `id BIGINT UNSIGNED`. `id_user INT(11)` → FK `user_id`. `aktivitas VARCHAR(100)` → `action VARCHAR(80)` dan tambahan `entity_id` serta `detail JSON`. `waktu_aktivitas DATETIME` → `created_at DATETIME(3)`. | **PASS** untuk padanan fungsi log dan relasi pelaku. Representasinya memakai kode aksi dan detail terstruktur. |

### Relasi

| Relasi yang terlihat pada gambar | Relasi RUANG. dan hasil |
|---|---|
| Kendaraan ke transaksi melalui ID kendaraan | **PASS.** `vehicles.id → parking_transactions.vehicle_id`. Satu kendaraan dapat mempunyai banyak riwayat. Indeks tambahan membatasi satu transaksi aktif. |
| Tarif ke transaksi melalui `id_tarif` | **REQUIRES EXAMINER APPROVAL.** Relasi fungsional tetap ada melalui `rates.vehicle_type → parking_transactions.vehicle_type`, tetapi FK numerik pada gambar tidak digunakan. `hourly_rate` disalin untuk integritas historis. |
| Area ke transaksi melalui ID area | **PASS.** `parking_areas.id → parking_transactions.area_id`. |
| Pengguna ke transaksi melalui satu `id_user` | **REQUIRES EXAMINER APPROVAL.** `users.id → parking_transactions.entry_by` wajib, dan `users.id → parking_transactions.exit_by` opsional selama aktif serta wajib setelah selesai. |
| Pengguna ke log melalui ID pengguna | **PASS.** `users.id → activity_logs.user_id` mencatat pelaku. |
| Relasi tambahan RUANG. | **REQUIRES EXAMINER APPROVAL** sebagai perluasan skema. Master kendaraan merujuk tarif menurut jenisnya. `sessions.user_id` dan `parking_requests.user_id` merujuk akun untuk pencabutan sesi dan idempotensi. Diagram RUANG. memiliki delapan tabel serta sembilan FK; gambar ujian menampilkan enam tabel dan lima garis relasi. |

### Unsur skema asli yang belum tersedia

| Unsur asli | Status literal | Dampak dan keputusan |
|---|---|---|
| `tb_user.nama_lengkap` | **FAIL** | Daftar akun dapat dibuat dengan username, tetapi nama lengkap tidak bisa dicatat sebagai atribut mandiri. |
| `tb_kendaraan.warna`, `pemilik`, dan `id_user` | **FAIL** | Master kendaraan hanya menyimpan ID, plat, dan jenis. Peran Owner aplikasi mengakses laporan dan tidak merepresentasikan pemilik kendaraan. |
| `tb_tarif.id_tarif` dan `tb_transaksi.id_tarif` numerik | **FAIL** | PK/FK menurut jenis memenuhi relasi bisnis, namun bentuk numerik asli tidak tersedia. |
| Penerimaan model alternatif secara keseluruhan | **REQUIRES EXAMINER APPROVAL** | Penguji perlu memutuskan apakah perbedaan peran, atribut, tipe, dan kunci dapat diterima. Jika literal diwajibkan, perubahan aplikasi serta migrasi data memerlukan persetujuan proyek. |

## Halaman 3 · Langkah kerja

| Langkah | Status | Implementasi, artefak, dan bukti |
|---|---|---|
| 1. Persiapan komputer dan lingkungan | **PASS** untuk lingkungan audit | Windows, runtime portabel, dan instance terisolasi digunakan. Validasi ulang mesin ujian sebelum presentasi. [Hasil operasional](FINAL-TESTING.md#operasi-windows) |
| 2. Instalasi sistem operasi | **PARTIAL** | OS Windows yang sudah terpasang digunakan. Instalasi OS baru pada mesin penilaian belum menjadi bagian dari bukti. |
| 3. Instalasi perangkat lunak aplikasi | **PASS** untuk stack yang dipakai | Project menyediakan manifest, prosedur instalasi, runtime portabel dan launcher. Kelengkapan pengolah kata di ruangan dinilai pada daftar peralatan. [Panduan](../README.md) |
| 4. OS dan aplikasi berjalan | **PASS** | Browser, backend, dan MySQL 8.4.13 bekerja bersama, termasuk pengujian restart. [Bukti](FINAL-TESTING.md) |
| 5. Struktur, tipe, dan akses data | **PASS** | DDL, FK, constraint, validasi API, serta akses per peran teruji. Penerimaan bentuk fisik terhadap gambar ujian dicatat tersendiri. [ERD](ERD.md) · [API](API.md) |
| 6. Metode pengembangan | **PASS** | Jejak proyek merekam prototipe visual, implementasi per peran, integrasi, dan revisi sesudah pemeriksaan. Bukti tahapannya dirinci pada 6a–6e. [Progres desain](../frontend-design/PROGRESS.md) |
| 6a. Analisis kebutuhan | **PASS** | Spesifikasi awal dan keputusan operasional dilacak pada dokumen proyek. [Spesifikasi](../SPESIFIKASI-BACKEND-PARKIR-REVISI.md) |
| 6b. Desain ERD dan diagram program | **PASS** | ERD akhir, swimlane enam aktor, dan desain antarmuka terdokumentasi. [ERD](ERD.md) · [Swimlane](REVIEW.md) |
| 6c. Implementasi kode | **PASS** | Modul React dan Express, skema MySQL, serta implementasi parkir manual tersedia. [Struktur proyek](../README.md) |
| 6d. Pengujian | **PASS** | SQL terisolasi, browser nyata, regresi, dan audit keamanan dari Phase 10. [Bukti](FINAL-TESTING.md) |
| 6e. Dokumentasi | **PASS** | API, ERD, operasi, modul terpisah, dan evaluasi tersedia. [API](API.md) · [Daftar modul](#dokumentasi-modul-terpisah) |
| 7a. Alur login | **PASS** | Pseudocode login di bawah, swimlane dan dokumentasi autentikasi. [Modul](modul-p2-spk/01-autentikasi.md) |
| 7b. Alur transaksi | **PASS** | Pseudocode masuk, keluar dan pemulihan di bawah. [Swimlane](REVIEW.md) |
| 7c. Alur cetak struk | **PASS** | Pseudocode cetak baru dan ulang di bawah. [Modul](modul-p2-spk/04-cetak.md) |
| 8. Dokumentasi terpisah tiap modul | **PASS** | Sebelas dokumen merinci input, proses, output, metode HTTP atau prosedur internal, fungsi terkait, dan bukti. [Daftar modul](#dokumentasi-modul-terpisah) |
| 9. Database dari ERD | **PASS** | [ERD implementasi](ERD.md) cocok dengan DDL dan hasil audit skema MySQL. Penyesuaian terhadap gambar ujian tetap tercatat. [Migrasi](MIGRASI-8.1.md) |
| 10. Folder proyek dan aplikasi pendukung berjalan | **PASS** | Folder proyek lengkap. Build dan uji launcher terisolasi berhasil. [Panduan](../README.md) · [Bukti](FINAL-TESTING.md) |
| 11a. Halaman cepat dan query efisien | **PARTIAL** | Filter terikat parameter, indeks unik dan indeks riwayat/laporan tersedia. Pengujian Phase 10 memeriksa fungsi, bukan latensi pada volume besar atau perangkat ujian. [Indeks](ERD.md#laporan-verifikasi-phase-83) |
| 11b. Prosedur dan fungsi | **PASS** | Handler dan fungsi JavaScript membagi validasi, alokasi, transaksi, dan pencatatan. Langkah ini tidak menyebut stored procedure SQL sebagai bentuk wajib. [Utilitas](../src/core.js) · [Backend](../src/parking.js) |
| 11c. Array | **PASS** | Backend menggunakan array kondisi dan parameter untuk filter. Frontend menggunakan array daftar menu, baris, dan opsi. [Manajemen](../src/management.js) · [Navigasi](../frontend/src/components/WorkLayout.jsx) |
| 11d. Hindari pengulangan yang tidak perlu | **PASS** | Alokasi berhenti ketika menemukan nomor kosong, dengan batas maksimal 99. Grafik meninjau seluruh halaman hanya untuk mendapatkan data lengkap dan memeriksa rekonsiliasi. [Alokasi](../src/tickets.js) · [Grafik](../frontend/src/features/owner/report.js) |
| 11e. Batasi hasil data besar | **PARTIAL** | Kendaraan, riwayat, laporan, dan log membatasi jumlah per permintaan. Daftar master akun, tarif, dan area masih dibaca sekaligus. Grafik membaca beberapa halaman bila diperlukan. [API](API.md) |
| 12. Debugging dan perbaikan | **PASS** | Penyebab, dampak, perbaikan, dan regresi untuk sesi, CORS, health, dan launcher tercatat. [Temuan](FINAL-AUDIT.md#temuan-koreksi-dan-keputusan) · [Pengujian](FINAL-TESTING.md) |
| 13a. Fitur yang sudah berjalan | **PASS** | Alur yang telah diuji dan cara demonstrasinya diringkas di [evaluasi akhir](EVALUASI-AKHIR.md#yang-sudah-terbukti). |
| 13b. Bug atau selisih yang tersisa | **PASS** | Laporan menyebut perbedaan level dan skema, keterbatasan kinerja yang belum diukur, serta pemeriksaan fisik yang tersisa. [Evaluasi akhir](EVALUASI-AKHIR.md#selisih-dan-batas-kesiapan) |
| 13c. Rencana pengembangan berikutnya | **PASS** | Laporan menetapkan keputusan yang perlu diperoleh sebelum mengubah implementasi atau skema. [Rencana](EVALUASI-AKHIR.md#rencana-tindak-lanjut) |

## Pseudocode proses yang diwajibkan

### Login

```text
Terima username dan password
Jika input tidak valid atau batas login tercapai, tampilkan pesan dan berhenti
Cari akun dan verifikasi hash
Jika kredensial tidak cocok atau akun nonaktif, tolak login
Dalam transaksi database, kunci akun dan periksa kembali status dan kredensial
Simpan hash token dan waktu kedaluwarsa, lalu commit
Kirim token ke tab dan arahkan pengguna ke halaman perannya
Saat tab dimuat ulang, periksa token pada server sebelum membuka halaman
Saat logout, tutup sesi tab dan cabut token server jika terjangkau
```

### Transaksi parkir

```text
MASUK
Petugas Masuk mengisi plat, jenis, dan area
Sistem menormalisasi data serta memeriksa tarif, kendaraan, dan area
Dalam transaksi database, kunci area dan cek duplikasi serta kapasitas
Jika valid, tentukan kode bebas terendah lalu simpan transaksi, okupansi, dan log bersama
Setelah commit terkonfirmasi, tampilkan tiket untuk dicetak dan pintu dibuka manual
Jika hasil belum pasti, periksa dengan payload dan kunci permintaan yang sama

KELUAR
Petugas Keluar memilih transaksi dari kode, plat, UUID, atau riwayat kode
Jika transaksi selesai, arahkan ke cetak ulang struk
Petugas memeriksa plat fisik dan waktu masuk pada tiket berkode pendek
Sistem mencocokkan data, lalu menghitung estimasi dari snapshot tarif
Jika estimasi dibatalkan sebelum tunai diterima, pertahankan transaksi aktif
Jika tunai tidak valid atau kurang, pertahankan transaksi aktif dan tampilkan kekurangan
Jika tunai cukup, validasi ulang estimasi dalam transaksi yang dikunci
Simpan pelunasan, kurangi okupansi, dan tulis log dalam satu commit
Setelah commit terkonfirmasi, gunakan data checkout untuk struk
Jika hasil belum pasti, baca transaksi melalui UUID
Jika sudah selesai, ambil struk tersimpan
Jika masih aktif, pulihkan memakai nominal dan kunci awal atau periksa ulang estimasi
```

### Cetak struk

```text
Jika pembayaran baru sudah terkonfirmasi, gunakan hasil checkout
Jika mencetak ulang, pilih transaksi KELUAR dan ambil struk menurut ID
Periksa identitas transaksi dan status pada data yang diterima
Tampilkan kode atau ID lama, plat, waktu WIB, biaya, tunai, dan kembalian
Saat petugas menekan Cetak, panggil fasilitas cetak browser
Jika cetak ulang, kembali ke pencarian tanpa pembayaran atau perubahan okupansi
```

## Dokumentasi modul terpisah

| Kelompok | Dokumen |
|---|---|
| Akses | [01 Autentikasi](modul-p2-spk/01-autentikasi.md) |
| Petugas | [02 Kendaraan masuk](modul-p2-spk/02-kendaraan-masuk.md) · [03 Kendaraan keluar](modul-p2-spk/03-kendaraan-keluar.md) · [04 Cetak](modul-p2-spk/04-cetak.md) |
| Admin | [05 Pengguna](modul-p2-spk/05-akun.md) · [06 Tarif](modul-p2-spk/06-tarif.md) · [07 Area](modul-p2-spk/07-area.md) · [08 Kendaraan](modul-p2-spk/08-kendaraan.md) · [09 Riwayat](modul-p2-spk/09-riwayat.md) · [10 Log](modul-p2-spk/10-log.md) |
| Owner | [11 Rekap pendapatan](modul-p2-spk/11-pendapatan.md) |

## Halaman 4 · Berkas pengumpulan

| Artefak | Status | Letak dan bukti |
|---|---|---|
| 1. Folder proyek dengan kode program lengkap | **PASS** | Frontend, backend, skrip, dan manifest tersedia. [README](../README.md) |
| 2. Database dengan ekstensi SQL | **PASS** sebagai artefak | [database.sql](../database.sql) adalah DDL instalasi baru yang telah diimpor saat Phase 10. Migrasi database lama terpisah. Penerimaan isi terhadap skema gambar tetap mengikuti keputusan penguji. [Migrasi](MIGRASI-8.1.md) · [Bukti](FINAL-TESTING.md) |
| 3a. ERD | **PASS** | [ERD editable](ERD.drawio) dan [dokumentasi relasi](ERD.md). |
| 3b. Deskripsi program | **PASS** | [README](../README.md), [swimlane](../swimlane.drawio), dan pseudocode pada dokumen ini. |
| 3c. Dokumentasi fungsi dan prosedur | **PASS** | [Sebelas dokumen modul](#dokumentasi-modul-terpisah) memetakan fungsi dan metode ke proses. |
| 3d. Debugging | **PASS** | [Daftar temuan dan koreksi](FINAL-AUDIT.md#temuan-koreksi-dan-keputusan) dan [regresi](FINAL-TESTING.md). |
| 4. Evaluasi singkat | **PASS** | [Evaluasi akhir](EVALUASI-AKHIR.md). |

Verifikasi Phase 10.1 menggunakan pembacaan naskah asli, inspeksi sumber, dan hasil Phase 10. Pengujian runtime tidak dijalankan ulang untuk perubahan dokumentasi.
