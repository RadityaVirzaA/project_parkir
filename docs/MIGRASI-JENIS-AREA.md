# Migrasi jenis area RUANG

| Area | ID | Prefiks | Kapasitas | Jenis sesudah migrasi | Status sesudah migrasi |
|---|---:|---|---:|---|---|
| Area A | 1 | A | 50 | motor | Aktif |
| Area C | 2 | C | 50 | mobil | Aktif |
| Bekasi | 3 | XC | Sesuai data sebelum migrasi | Sesuai data sebelum migrasi | Nonaktif |

## Pemeriksaan baca-saja

Dari root proyek, gunakan koneksi backend yang menunjuk ke database operasional.

```powershell
node --env-file=.env scripts/migrate-area-types.js --dry-run
```

Periksa identitas area, rencana pemetaan, rencana nonaktivasi, kesesuaian jumlah tiket aktif dengan `occupied`, dan `blockers`. Salin kondisi awal kolom dan foreign key `vehicle_type`, nilai jenis dan status setiap area, serta ringkasan transaksi aktif dan selesai per area dan jenis. Simpan ringkasan jumlah baris transaksi, log, dan permintaan parkir untuk pembanding. Motor aktif di Area A boleh tetap parkir selama perubahan konfigurasi. Kendaraan aktif yang salah jenis di Area A atau C harus diselesaikan lewat alur keluar sebelum migrasi.

## Backup dan eksekusi setelah persetujuan

1. Hentikan sementara penulisan aplikasi, termasuk transaksi masuk dan keluar, editor Admin, dan proses latar yang memakai database. Biarkan MySQL berjalan. Jalankan kembali dry-run dan ambil catatan kondisi awal setelah penulisan berhenti.
2. Buat dump skema target dengan `mysqldump` dari distribusi MySQL yang sesuai. Gunakan lokasi privat dan akun backup yang sudah diuji. Untuk tabel InnoDB, gunakan `--single-transaction`, `--no-tablespaces`, `--set-gtid-purged=OFF`, dan `--result-file`. Sertakan trigger, routine, dan event bila ada. Pilih nama file unik. Contoh PowerShell dengan kredensial yang dimasukkan melalui prompt.

   ```powershell
   & $ruangDumpExe --no-defaults --protocol=TCP "--host=$ruangDbHost" "--port=$ruangDbPort" "--user=$ruangBackupUser" --password --single-transaction --no-tablespaces --set-gtid-purged=OFF --triggers --routines --events "--result-file=$ruangBackupFile" $ruangSchema
   if ($LASTEXITCODE -ne 0) { throw 'Backup gagal.' }
   Get-FileHash -LiteralPath $ruangBackupFile -Algorithm SHA256
   ```

3. Verifikasi file terisi dan pulihkan dump ke skema bernama sama pada **instance MySQL terpisah**. Periksa UUID server, port, dan direktori data sebelum memulihkan. Cocokkan isi seluruh tabel, identitas dan kapasitas area, keterisian, serta foreign key. Jika `SHOW CREATE TABLE` menuliskan charset bawaan secara berbeda, verifikasi tipe, charset, dan kolasi aktual melalui `information_schema.COLUMNS` sebelum menerima definisi sebagai setara. Lanjutkan hanya jika pemulihan terverifikasi.
4. Sediakan `RUANG_MIGRATION_USER` dan `RUANG_MIGRATION_PASSWORD` lewat environment proses. Akun memerlukan izin baca, penguncian, penambahan kolom dan foreign key, serta pembaruan area. Pastikan target koneksi dan persetujuan, lalu jalankan satu kali.

   ```powershell
   node --env-file=.env scripts/migrate-area-types.js --apply
   ```

5. Saat penulisan masih dihentikan, jalankan dry-run lagi. Pastikan `blockers` kosong, kolom dan foreign key tersedia, pemetaan A dan C sesuai rencana, dan Bekasi nonaktif. Cocokkan ID, nama, prefiks, kapasitas, `occupied`, dan ringkasan transaksi, log, serta permintaan dengan catatan awal. Motor lama di Area A harus tetap memiliki tiket aktif dan mobil historis tetap tercatat pada area asal. Setelah backend yang kompatibel siap, periksa secara baca-saja bahwa daftar area masuk hanya berisi Area A dan C sebelum membuka kembali penulisan.

## Rollback

- Jika gagal saat pengisian jenis atau nonaktivasi, keduanya dibatalkan oleh transaksi MySQL. Penambahan kolom dan foreign key bisa sudah tersimpan karena `ALTER TABLE` melakukan commit sendiri. Biarkan penulisan terhenti, jalankan dry-run, lalu ulangi migrasi hanya setelah penyebab kegagalan diselesaikan. Skrip mengenali skema yang sudah ditambahkan.
- Jika hasil sudah tersimpan tetapi verifikasi gagal **sebelum penulisan dibuka kembali**, gunakan catatan awal untuk memulihkan nilai `vehicle_type` Area A dan C serta `active` Bekasi dalam satu transaksi, setelah memastikan identitas area dan keadaan hasil migrasi masih sesuai. Kolom nullable dan foreign key dapat tetap tersedia. Pemulihan skema penuh perlu diuji pada instance terpisah sebelum tindakan terpisah di database operasional.
- Jika sudah ada penulisan baru, pertahankan transaksi tersebut. Hentikan kembali penulisan, ambil backup kondisi terkini, lalu tentukan pemulihan bersama operator berdasarkan perubahan sejak migrasi. Dump awal hanya untuk pemulihan yang sudah ditinjau.
