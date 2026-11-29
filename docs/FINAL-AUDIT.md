# Audit akhir sistem RUANG. · Phase 10

**Keputusan.** Alur inti dapat didemonstrasikan pada Windows lokal dengan database yang sudah disiapkan. Kepatuhan ujian masih perlu dikonfirmasi memakai naskah sekolah. Deployment publik memiliki persyaratan keamanan dan operasional tambahan. [Evaluasi akhir](EVALUASI-AKHIR.md)

## Baseline dan isolasi

- Audit dimulai dari commit `4be435c`, dengan 31 entri pada `git status --short`, 25 berkas terlacak, dan tanpa perubahan staged. Banyak berkas frontend, diagram, serta bukti fase sebelumnya sudah berada di worktree. Snapshot status Git rinci dan salinan berkas sebelum koreksi disimpan secara lokal di `.backups/phase-10/`.
- Mutasi, konkurensi, rollback, impor, dan migrasi berjalan pada MySQL 8.4.13 terisolasi. Uji launcher memakai salinan dengan data dan port tersendiri karena instance operasional sedang melayani port standar.
- Database operasional diperiksa dengan transaksi `READ ONLY`. Terlihat delapan tabel, dua indeks unik aktif, satu transaksi aktif, dan empat transaksi selesai. SQL mengembalikan nol ketidaksesuaian okupansi, nol selisih aritmetika pembayaran, dan nol interval kode yang tumpang tindih pada snapshot itu.

## Temuan, koreksi, dan keputusan

| ID dan keparahan | Temuan | Koreksi atau status bukti |
|---|---|---|
| A-01 · **High** | Verifikasi kata sandi dan pembuatan sesi terpisah. Perubahan akun dapat mencabut sesi yang sudah ada ketika permintaan login masih memproses verifikasi. | **Diselesaikan.** Pembuatan sesi mengunci baris akun dan memeriksa kembali snapshot kredensial, nama, peran, serta status sebelum insert. Uji regresi memastikan perubahan kredensial membatalkan insert. [Kode](../src/app.js) · [Tes](../test/foundation.test.js) |
| A-02 · **Medium lokal**, **High jika dipublikasikan tanpa perlindungan** | Login belum membatasi percobaan berulang dan jalur akun tidak ditemukan melewati KDF. | **Dikurangi untuk localhost.** Batas sepuluh slot percobaan gagal atau sedang diproses per alamat koneksi per jendela satu menit. Jalur akun yang tidak ditemukan tetap memakai scrypt. Regresi memverifikasi HTTP 429, dan layar login menampilkan pesan yang sesuai. Publikasi memerlukan pembatasan trafik di sisi deployment. [Keamanan](SECURITY-REVIEW.md) |
| A-03 · **Medium** | Saat `FRONTEND_ORIGIN` kosong dan permintaan tidak memiliki Origin, API mencoba menulis nilai header yang tidak valid. Health juga memakai respons generik ketika MySQL gagal. | **Diselesaikan.** CORS menerbitkan izin hanya untuk origin yang dikonfigurasi, dan health mengembalikan 503 dengan pesan yang aman saat koneksi gagal. Regresi mencakup CORS, akses tanpa Origin, kegagalan, dan pemulihan. [Tes](../test/foundation.test.js) |
| A-04 · **Medium** | `STOP-RUANG.bat` sebelumnya mematikan backend secara paksa. Deteksi pemilik proses dari catatan PID belum selalu memeriksa ulang argumen proses. | **Diselesaikan untuk backend launcher terkini.** Perintah penghentian diverifikasi, lalu backend berhenti menerima HTTP dan menutup pool sebelum STOP meminta MySQL berhenti. Bukti mencakup proses Node lain yang tetap hidup, penutupan pool, dan restart. [Launcher](../scripts/ruang-local.ps1) · [Backend launcher](../scripts/ruang-local-backend.js) |
| A-05 · **Medium** | `npm start` generik mendengarkan pada antarmuka yang tidak dibatasi secara eksplisit. | **Diselesaikan untuk pemasangan lokal.** Backend generik dan launcher sama-sama menggunakan loopback. Konfigurasi internet perlu ditinjau secara terpisah. [Server](../src/server.js) |
| A-06 · **Low** | Log inisialisasi MySQL lokal masih memiliki satu nilai lama. | **Diinvestigasi.** Nilai berbeda dari kredensial admin lokal saat audit. Log diabaikan Git dan tidak ditemukan dalam objek Git yang diperiksa. Pengamanan artefak privat diperluas di `.gitignore`. [Keamanan](SECURITY-REVIEW.md) |
| A-07 · **Medium**, verifikasi ujian | Naskah resmi penguji belum diperoleh. Pengurutan transaksi mengikuti urutan tetap, dan Petugas terdiri dari dua akun teknis. | **Terbuka.** Matriks sementara mencatat perbedaan dan bukti. Kemampuan pengurutan tambahan atau perubahan peran memerlukan keputusan setelah konfirmasi. [Matriks P2-SPK](AUDIT-P2-SPK.md) |
| A-08 · **Low**, lingkungan demonstrasi | Printer, pembukaan browser bawaan Windows, dan SOP ujian belum diamati pada uji Phase 10. | PDF dari mesin cetak Edge diperiksa. Uji launcher memakai `-NoBrowser` dan memeriksa halaman serta proksi health. Siapkan pemeriksaan fisik saat gladi. [Hasil uji](FINAL-TESTING.md) |

Tidak ada temuan Critical atau High yang masih menghalangi alur lokal yang diuji. Batas ini hanya berlaku untuk konfigurasi lokal dan skenario yang tercantum. [Keamanan publik](SECURITY-REVIEW.md)

## Dokumen dan batas perubahan

| Artefak | Hasil pemeriksaan |
|---|---|
| README dan API | Langkah instalasi, loopback, penghentian, respons 429 dan 503, serta perilaku stok dan transaksi dicocokkan dengan sumber. [README](../README.md) · [API](API.md) |
| SQL dan migrasi | Skema baru dan migrasi data lama lulus pada InnoDB 8.4.13. ID, UUID, riwayat, kolom kode aktif dan aturan `NULL` terjaga. [SQL](../database.sql) · [Migrasi](MIGRASI-8.1.md) |
| ERD dan swimlane | XML dapat dibaca. Dua model ERD dan satu model swimlane tanpa ID ganda atau referensi konektor putus. Enam lajur tetap Pengendara, Sistem, Petugas Masuk, Petugas Keluar, Admin, dan Owner. Pengendara dan Sistem bukan akun. Pintu dan tunai ditangani secara manual. [ERD](ERD.md) · [Swimlane](REVIEW.md) |
| Testing dan desain | Angka tes historis tetap diberi konteks. Sistem desain, tangkapan layar yang disetujui, dan perilaku fase sebelumnya dirujuk bersama bukti Phase 10. [Testing](TESTING.md) · [Sistem desain](DESIGN-SYSTEM.md) · [Review UI](UI-FINAL-REVIEW.md) |

## Ringkasan berkas Phase 10

- Backend dan autentikasi. `src/app.js`, `src/core.js`, `src/server.js`, dan `frontend/src/features/auth/LoginPage.jsx`.
- Launcher. `scripts/ruang-local.ps1` dan `scripts/ruang-local-backend.js`.
- Regresi. `test/foundation.test.js` dan `test/database.test.js`.
- Git dan dokumentasi. `.gitignore`, `README.md`, `SPESIFIKASI-BACKEND-PARKIR-REVISI.md`, `docs/API.md`, `docs/TESTING.md`, dan lima laporan audit.
- Data operasional, rute bisnis parkir, skema SQL, ERD, swimlane, dan tata letak frontend berada dalam cakupan preservasi. Bukti lokal, data uji, dan salinan sebelum perubahan berada di `.backups/phase-10/`.
