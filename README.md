# Backend Aplikasi Parkir

API parkir manual dengan JavaScript, Express, dan MySQL. Petugas Masuk mencatat kendaraan dan menerbitkan tiket. Petugas Keluar memverifikasi tiket, mengonfirmasi pembayaran tunai, dan menerbitkan struk. Admin mengelola akun, area, tarif, koreksi kendaraan, dan log. Owner melihat laporan pendapatan. Pengendara dan Sistem tidak memiliki akun.

## Menjalankan aplikasi

1. Siapkan Node.js 22 atau lebih baru dan MySQL 8 dengan InnoDB. Jalankan npm ci.
2. Impor [database.sql](database.sql) melalui MySQL client atau phpMyAdmin dengan akun yang dapat membuat skema. Skrip membuat database parkir. Untuk proyek yang pernah mengimpor skema tahap fondasi, gunakan database kosong terpisah dengan mengganti nama pada perintah CREATE DATABASE dan USE, lalu sesuaikan DB_NAME. Simpan data lama sebelum melakukan migrasi.
3. Buat akun database aplikasi dengan akses SELECT, INSERT, UPDATE, DELETE pada skema parkir.
4. Salin [.env.example](.env.example) ke .env dan isi konfigurasi. Isi FRONTEND_ORIGIN dengan origin frontend, misalnya http://localhost:5173. Gunakan BOOTSTRAP_USERNAME dan BOOTSTRAP_PASSWORD untuk Admin awal.
5. Jalankan npm run bootstrap pada database tanpa pengguna. Hapus BOOTSTRAP_PASSWORD dari .env setelah bootstrap.
6. Jalankan npm start. Cek GET /api/health.
7. Login sebagai Admin. Buat akun Petugas Masuk, Petugas Keluar dan Owner, lalu tambahkan minimal satu tarif dan satu area sebelum melayani kendaraan pertama.

Sesi memakai bearer token dan dapat dicabut lewat logout atau perubahan akun oleh Admin. Pencetakan dilakukan oleh frontend dari data tiket atau struk. Pintu dibuka secara manual setelah penyimpanan berhasil.

## Pengujian dan integrasi

- Jalankan npm test untuk semua tes. Untuk menyertakan tes database, set PARKIR_TEST_DB_USER, PARKIR_TEST_DB_PASSWORD, PARKIR_TEST_DB_HOST, dan PARKIR_TEST_DB_PORT melalui environment proses. Host dan port default adalah 127.0.0.1 dan 3306.
- Akun tes memerlukan izin membuat dan menghapus skema uji serta membuat trigger. Tes membuat skema unik dengan awalan parkir_test_ dan menghapusnya setelah selesai. Gunakan server uji khusus.
- Baca [kontrak API frontend](docs/API.md), [hasil pengujian](docs/TESTING.md), [diagram swimlane](swimlane.drawio), dan [hasil review swimlane](docs/REVIEW.md). Dokumen P2-SPK masih diperlukan untuk memverifikasi cakupan aturan ujian.
