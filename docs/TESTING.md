# Hasil pengujian backend parkir

Pengujian ulang saat finalisasi diagram dan audit sebelum GitHub dengan npm test pada Node.js v25.2.1 dan instance sementara MariaDB 10.4.32 (InnoDB) menghasilkan **21 lulus, 0 gagal, 0 dilewati**. Server database berjalan di loopback dengan data uji terpisah dari data XAMPP.

| Pengujian | Cakupan |
|---|---|
| Fondasi dan HTTP | Login, logout, token, autentikasi dan otorisasi, validasi dasar, rollback transaksi |
| Aturan bisnis | Normalisasi plat, tarif minimum satu jam, pembulatan lintas hari, batas laporan WIB |
| Integrasi HTTP dan InnoDB | Impor skema, bootstrap Admin, health, akun empat peran, kendaraan otomatis, pembatasan area dan plat saat request bersamaan, penolakan duplikasi aktif langsung oleh indeks unik, salinan tarif saat masuk, pembatalan estimasi, salah plat, pembayaran kurang, pembayaran serentak dengan kunci sama dan berbeda, cetak ulang, koreksi kendaraan, log, dan rekap Owner menurut waktu keluar |
| Pemulihan saat gagal | Trigger sengaja menggagalkan insert log untuk menguji rollback masuk dan keluar. Tes memeriksa status, keterisian, data kendaraan, dan keberhasilan retry dengan kunci yang sama |

Pesan Request gagal dengan ER_SIGNAL_EXCEPTION dan Error berasal dari simulasi kegagalan penyimpanan. Assertion memastikan operasi tersebut dibatalkan.

Server Oracle MySQL tidak tersedia saat pemeriksaan. Impor skema, penguncian baris, indeks unik, serta rollback sudah teruji pada MariaDB. Pengujian sifat tersebut pada Oracle MySQL 8 masih tertunda. Suite integrasi yang sama dapat dijalankan pada MySQL menggunakan konfigurasi di [README](../README.md). Tanpa konfigurasi database, npm test menjalankan 20 tes dan melewati suite integrasi.
