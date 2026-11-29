# Review keamanan RUANG. · Phase 10

**Cakupan terverifikasi.** Windows localhost, React/Vite, Express, dan MySQL 8.4.13. Pemeriksaan terdiri dari audit kode sumber, inspeksi Git, regresi defensif, serta uji peran pada instance terisolasi. Kesimpulan ini terbatas pada cakupan tersebut.

## Kontrol dan bukti

| Kontrol | Hasil |
|---|---|
| Kata sandi | scrypt dengan salt acak 16 byte per kata sandi, kunci 64 byte, dan perbandingan `timingSafeEqual`. Respons gagal memakai pesan yang sama untuk akun tidak tersedia atau kata sandi salah. Akun tidak ditemukan memicu KDF dengan nilai dummy. [Kode](../src/core.js) · [Tes](../test/foundation.test.js) |
| Sesi | Token acak 32 byte. MySQL menerima hash SHA-256 untuk token, dan frontend menyimpan token layanan pada `sessionStorage` tab. API mengecek kedaluwarsa dan status akun. Logout sukses mencabut token. Perubahan akun dan insert sesi dikunci pada baris akun yang sama. [Server](../src/app.js) · [Klien](../frontend/src/features/auth/session.js) |
| Otorisasi vertikal dan ID | API dan frontend membatasi setiap peran. Uji InnoDB meliputi akses Petugas ke ID akun Admin dan Owner ke ID area, pemeriksaan perubahan akun sendiri, serta sesi kedaluwarsa. [Tes](../test/database.test.js) |
| Akses horizontal | Antrean dan transaksi adalah sumber bersama dalam peran operasional yang berwenang. Petugas Keluar mencari/verifikasi semua transaksi yang ditangani loket. Owner membaca seluruh laporan, dan Admin mengelola master. Pemeriksaan menemukan batas berbasis peran yang konsisten dengan model satu lokasi. Isolasi per petugas, cabang, atau tenant belum menjadi kontrak dan perlu model baru bila aplikasi diperluas. [API](API.md) |
| SQL dan validasi | Nilai pengguna diikat sebagai parameter. Fragmen dinamis pada riwayat berasal dari klausa yang dikodekan. DB aplikasi menggunakan `multipleStatements: false`. Tes memeriksa input numerik, JSON, plat, status, rentang waktu, FK, dan pembatasan peran. Audit tidak menjalankan pengujian penetrasi aktif. [Koneksi](../src/db.js) · [Riwayat](../src/tickets.js) · [Hasil uji](FINAL-TESTING.md) |
| XSS dan data UI | Data operasional dikirim ke komponen React sebagai teks. Nilai teks dengan tanda kurung sudut terlihat sebagai teks biasa di browser terisolasi. Tidak ditemukan pemakaian `dangerouslySetInnerHTML` pada sumber UI yang diperiksa. [UI Admin](../frontend/src/features/admin/AdminPage.jsx) |
| CORS dan CSRF | CORS hanya menyediakan izin kepada origin yang dikonfigurasi. Respons menyertakan cache-control no-store dan vary Origin. Frontend mengirim bearer secara eksplisit dengan `credentials: 'omit'`. API tidak menggunakan cookie autentikasi, sehingga login state tidak otomatis ikut pada form lintas situs. [Middleware](../src/app.js) · [Fetch](../frontend/src/lib/api.js) |
| Percobaan login berulang | Batas sepuluh slot gagal atau sedang diproses per alamat koneksi dalam satu menit. Respons 429 memuat `Retry-After`. Pembatas berada di memori satu proses dan alamat koneksi dilihat dari backend. [Kode](../src/app.js) · [Regresi](../test/foundation.test.js) |
| Error dan log | Respons gangguan database 503 dan error internal bersifat generik. Log backend mencatat kode kesalahan. Log bisnis menyimpan tindakan, pelaku, dan detail audit, termasuk penanda perubahan kata sandi tanpa nilainya. Antarmuka log membatasi atribut yang ditampilkan. [API](API.md) · [UI log](../frontend/src/features/admin/ActivityLog.jsx) |
| Dependensi | `npm audit --include=dev` terhadap registry resmi lulus untuk dua lockfile dengan 0 temuan tercatat saat audit. Vite 7.3.8 juga tercantum sebagai rilis perbaikan pada advisory yang diperiksa. Dev server dibatasi ke loopback untuk penggunaan ujian. [Advisory Vite](https://github.com/vitejs/vite/security/advisories/GHSA-p4f5-76q4-ffq7) |

## Pemeriksaan kredensial dan kesiapan Git

- Log MySQL yang dilaporkan Phase 8.2 ditemukan pada `.backups/local-ruang/mysql.log`. Satu nilai inisialisasi dikenali secara lokal dan dibandingkan dalam memori. Nilai itu berbeda dari nilai admin lokal yang tersimpan. Tidak ada percobaan autentikasi dengan nilai historis. Audit hanya menghasilkan hitungan, status perbandingan, dan lokasi berkas.
- Pemeriksaan membandingkan tujuh nilai lokal yang diketahui dengan isi yang dapat masuk commit dan blob riwayat Git dari semua ref serta reflog. Heuristik tambahan mencari pola umum token dan kunci privat. Tidak ditemukan kecocokan pada 226 jalur worktree yang dapat masuk commit maupun 34 blob sejarah yang dipindai. Pencarian berbasis pola memiliki batas cakupan. Pemeriksaan ini tidak menyimpulkan ketiadaan semua kemungkinan rahasia.
- `.env`, `.backups/`, dump privat, data MySQL, log, runtime portabel, `node_modules/`, dan build `frontend/dist/` di luar daftar berkas calon commit normal. Aturan diperluas untuk log rotasi, `.private`, dan executable. `database.sql` dan `.env.example` adalah pengecualian yang disengaja. PNG yang dirujuk dokumentasi adalah bukti visual proyek. [Aturan Git](../.gitignore)
- Indeks Git kosong dari perubahan staged saat audit. GitHub tidak diubah. Riwayat dan worktree perlu diperiksa ulang jika staging, konfigurasi lokal, atau daftar artefak berubah.

## Batas lokal dan penghalang deployment publik

| Keparahan | Risiko tersisa dan keputusan |
|---|---|
| **High untuk publik** | HTTPS, konfigurasi reverse proxy dan origin, perlindungan login lintas proses, pembatasan koneksi/permintaan, serta pengelolaan akses database harus menjadi bagian dari deployment. Launcher Windows dan Vite dev server ditujukan untuk localhost. Gate ini belum diverifikasi. |
| **Medium** | Token tab dapat dibaca skrip pada origin yang sama. Dependensi dan kebijakan penyajian aset perlu ditinjau pada deployment publik. Saat API gagal ketika logout, UI menutup sesi perangkat dan memberi tahu bahwa pencabutan server belum terkonfirmasi. Token server tetap diatur oleh masa berlaku. |
| **Low lokal** | Log inisialisasi yang diabaikan Git masih tersimpan sebagai artefak lokal. Sesi kedaluwarsa ditolak tetapi pembersihan periodik tabel belum tersedia. |

Uji penetrasi publik, klaim bebas celah, dan kepatuhan keamanan formal berada di luar bukti ini.
