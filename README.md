# Backend Aplikasi Parkir

Aplikasi parkir manual dengan React, Express, dan MySQL. Petugas Masuk mencatat kendaraan dan menerbitkan tiket. Petugas Keluar memverifikasi tiket, mengonfirmasi pembayaran tunai, dan menerbitkan struk. Admin mengelola akun, area, tarif, dan kendaraan serta melihat riwayat dan log. Owner melihat laporan pendapatan WIB. Pengendara dan Sistem adalah aktor tanpa akun.

## Menjalankan RUANG. di Windows

1. Klik dua kali `START-RUANG.bat` di folder proyek. Launcher menggunakan Node.js dan MySQL portabel yang sudah tersedia di `.backups`, memeriksa MySQL, backend, dan frontend, lalu membuka `http://127.0.0.1:5173/masuk` di browser bawaan.
2. Klik dua kali `STOP-RUANG.bat` untuk menutup frontend, backend, dan MySQL RUANG. secara berurutan. Backend dari launcher menutup koneksi database sebelum MySQL dihentikan. Setelah selesai, jalankan `START-RUANG.bat` lagi untuk membuka aplikasi.

Launcher memakai `.env`, konfigurasi MySQL, dan database lokal yang sudah ada. Shutdown MySQL menggunakan kredensial admin lokal dari `.backups/local-ruang/mysql-admin.private`. Jika startup gagal, lihat pesan di jendela launcher dan log backend atau frontend di `.backups/local-ruang/startup/` serta log MySQL di `.backups/local-ruang/mysql.log`.

## Instalasi backend baru

1. Siapkan Node.js 22.12 atau lebih baru untuk backend dan frontend, serta MySQL 8 dengan InnoDB. Jalankan npm ci dari folder proyek.
2. Untuk instalasi baru, impor [database.sql](database.sql) melalui MySQL client atau phpMyAdmin dengan akun yang dapat membuat skema. Skrip membuat database parkir. Database yang sudah ada mengikuti [migrasi Phase 8.1](docs/MIGRASI-8.1.md), termasuk backup.
3. Buat akun database aplikasi dengan akses SELECT, INSERT, UPDATE, DELETE pada skema parkir.
4. Salin [.env.example](.env.example) ke .env dan isi konfigurasi. Isi FRONTEND_ORIGIN dengan origin frontend, misalnya http://localhost:5173. Gunakan BOOTSTRAP_USERNAME dan BOOTSTRAP_PASSWORD untuk Admin awal.
5. Jalankan npm run bootstrap pada database tanpa pengguna. Hapus BOOTSTRAP_PASSWORD dari .env setelah bootstrap.
6. Jalankan npm start. Cek GET /api/health.
7. Login sebagai Admin. Buat akun Petugas Masuk, Petugas Keluar dan Owner, lalu tambahkan minimal satu tarif dan satu area sebelum melayani kendaraan pertama.

Backend dari `npm start` mendengarkan di `127.0.0.1`. Untuk menyiapkan frontend secara terpisah, jalankan `npm ci` lalu `npm run dev` di folder `frontend`. Jalankan `npm run build` di folder tersebut untuk menghasilkan build produksi.

Sesi memakai bearer token dan dapat dicabut lewat logout atau perubahan akun oleh Admin. Login membatasi percobaan berulang per alamat koneksi. Pencetakan dilakukan oleh frontend dari data tiket atau struk. Pintu dibuka secara manual setelah penyimpanan berhasil.

## Pengujian dan integrasi

- Jalankan npm test untuk semua tes. Untuk menyertakan tes database, set PARKIR_TEST_DB_USER, PARKIR_TEST_DB_PASSWORD, PARKIR_TEST_DB_HOST, dan PARKIR_TEST_DB_PORT melalui environment proses. Host dan port default adalah 127.0.0.1 dan 3306.
- Akun tes memerlukan izin membuat dan menghapus skema uji serta membuat trigger. Tes membuat skema unik dengan awalan parkir_test_ dan menghapusnya setelah selesai. Gunakan server uji khusus.
- Baca [kontrak API](docs/API.md), [hasil pengujian terakhir](docs/FINAL-TESTING.md), [diagram swimlane](swimlane.drawio), dan [matriks P2-SPK](docs/AUDIT-P2-SPK.md). Cocokkan matriks dengan naskah resmi yang dipakai penguji.
