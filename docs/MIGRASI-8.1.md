# Migrasi kode tiket Phase 8.1

`database.sql` sudah memuat skema Phase 8.1 untuk instalasi baru. Untuk database yang sudah berjalan, hentikan penerimaan transaksi dan backend sebelum migrasi. Biarkan MySQL lokal aktif. Gunakan akun migrasi yang memiliki izin dump dan ALTER pada skema target. Pertahankan akun backend untuk operasi aplikasi sehari-hari.

Atur `RUANG_MYSQLDUMP` ke executable `mysqldump` MySQL 8. Sediakan `RUANG_MIGRATION_USER` dan `RUANG_MIGRATION_PASSWORD` lewat environment proses. Selanjutnya jalankan perintah dari root proyek.

```sh
node --env-file=.env scripts/migrate-phase-8.1.js
```

Script membaca host, port, dan nama skema dari konfigurasi backend, lalu memeriksa kapasitas di atas 99 dan ketidaksesuaian antara keterisian dan jumlah transaksi aktif. Temuan prasyarat dilaporkan sebelum perubahan. Jika perlu menulis, script membuat dump lokal di `.backups/phase-8.1/`, menambah kolom dan indeks, lalu mengisi prefiks untuk area yang belum memiliki prefiks. Jalankan kembali script setelah interupsi untuk melengkapi langkah yang belum diterapkan. MySQL menjalankan ALTER per tabel secara terpisah.

Transaksi, UUID, ID, pemakaian slot, estimasi, dan pembayaran lama tetap membawa nilainya. Kolom kode pada tiket lama mulai dengan NULL. Tiket lama yang aktif ikut menghitung keterisian dan dapat diselesaikan lewat plat atau UUID. Pengalokasian memilih angka terkecil dari 01 hingga kapasitas dan menyimpan kode bersama transaksi masuk. Saat transaksi selesai, kolom unik untuk kode aktif menjadi NULL, sedangkan kode pada baris riwayat tetap tersedia.

Area bernama seperti **Area A** memperoleh prefiks **A** bila tersedia. Area lain memperoleh prefiks stabil berbasis identitas apabila nama tidak memberi huruf tunggal atau prefiks yang diinginkan sudah dipakai. Prefiks tidak berubah saat area diubah nama. Kode tiket adalah referensi operasional dan tidak mewakili posisi petak fisik.

Setelah migrasi, jalankan kembali backend, periksa endpoint kesehatan dan daftar area, kemudian uji satu alur masuk/keluar pada data uji. Untuk pemulihan, periksa dump pada database terpisah sebelum mengambil keputusan tentang database yang digunakan. Dump menyertakan data akun dan sesi. Simpan di lokasi lokal privat.
