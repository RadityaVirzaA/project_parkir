# Hasil pengujian backend parkir

Audit terakhir menggunakan MySQL 8.4.13 dan mencakup browser yang terhubung langsung ke backend. Lihat [hasil Phase 10](FINAL-TESTING.md) untuk angka regresi dan cakupan terbaru.

Phase 8.1 diverifikasi pada MySQL Community Server 8.4.13. Suite backend menghasilkan **36 lulus, 0 gagal, 0 dilewati**, termasuk uji alokasi penuh, konkurensi, checkout, migrasi legacy, dan riwayat. Chrome dan frontend juga diuji terhadap backend asli di instance terpisah. [Bukti Phase 8.1](../frontend-design/PROGRESS.md#phase-81--revisi-operasional)

## Catatan pengujian sebelumnya

Pengujian ulang saat finalisasi diagram dan audit sebelum GitHub dengan npm test pada Node.js v25.2.1 dan instance sementara MariaDB 10.4.32 (InnoDB) menghasilkan **21 lulus, 0 gagal, 0 dilewati**. Server database berjalan di loopback dengan data uji terpisah dari data XAMPP.

| Pengujian | Cakupan |
|---|---|
| Fondasi dan HTTP | Login, logout, token, autentikasi dan otorisasi, validasi dasar, rollback transaksi |
| Aturan bisnis | Normalisasi plat, tarif minimum satu jam, pembulatan lintas hari, batas laporan WIB |
| Integrasi HTTP dan InnoDB | Impor skema, bootstrap Admin, health, akun empat peran, kendaraan otomatis, pembatasan area dan plat saat request bersamaan, penolakan duplikasi aktif langsung oleh indeks unik, salinan tarif saat masuk, pembatalan estimasi, salah plat, pembayaran kurang, pembayaran serentak dengan kunci sama dan berbeda, cetak ulang, koreksi kendaraan, log, dan rekap Owner menurut waktu keluar |
| Pemulihan saat gagal | Trigger sengaja menggagalkan insert log untuk menguji rollback masuk dan keluar. Tes memeriksa status, keterisian, data kendaraan, dan keberhasilan retry dengan kunci yang sama |

Pesan Request gagal dengan ER_SIGNAL_EXCEPTION dan Error berasal dari simulasi kegagalan penyimpanan. Assertion memastikan operasi tersebut dibatalkan.

Pada pemeriksaan lama tersebut, impor skema, penguncian baris, indeks unik, dan rollback dijalankan di MariaDB. Pemeriksaan Phase 8.1 dan Phase 10 memakai MySQL Community Server 8.4.13. Jalankan suite dengan konfigurasi uji terisolasi di [README](../README.md).
