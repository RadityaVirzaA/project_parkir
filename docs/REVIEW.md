# Review alur dan finalisasi backend parkir

Diagram aktif adalah [swimlane.drawio](../swimlane.drawio). Nama swimlane-parkir-revisi.drawio di spesifikasi merupakan referensi historis. Berkas awal swimlane.drawio.xml disalin byte demi byte sebelum revisi. Backup lokal berada di .backups/swimlane-sebelum-finalisasi.drawio dan dikecualikan dari Git.

## Pencocokan proses

| Bagian diagram | Implementasi dan hasil perbandingan |
|---|---|
| Login dan sesi | Empat peran login secara independen melalui /auth/login. Sistem memeriksa password dan akun aktif. /auth/me memberi peran untuk dashboard dan /auth/logout menghapus sesi. Pengendara dan Sistem tidak punya akun. Dashboard merupakan pekerjaan frontend. |
| Kedatangan dan input | Petugas Masuk memilih jenis dengan tarif aktif dan area aktif, lalu mengirim plat untuk dinormalisasi. Sistem memeriksa kecocokan jenis kendaraan, transaksi aktif, dan slot. Pesan penolakan membedakan tarif, jenis, area, dan keterisian. |
| Simpan masuk dan tiket | Backend membuat kendaraan baru bila perlu, menyimpan waktu server dan salinan tarif, menambah keterisian, serta mencatat log dalam satu transaksi. Indeks database membatasi satu parkir aktif per kendaraan. Permintaan dengan hasil belum pasti dikirim ulang dengan kunci dan input yang sama. Frontend mengambil tiket setelah penyimpanan dan petugas membuka pintu manual. |
| Verifikasi keluar | Nomor tiket dicari lewat API. Petugas mencocokkan kendaraan secara fisik dan backend mengecek plat serta status saat estimasi diminta. Tiket tidak ditemukan atau plat berbeda kembali ke verifikasi. Tiket KELUAR menuju cabang cetak ulang struk yang sama. |
| Estimasi, pembayaran kurang, dan pembatalan | Sistem menyimpan durasi, biaya, dan waktu estimasi. Biaya memakai tarif yang disalin saat masuk, minimum satu jam, pembulatan ke atas, dan terus dihitung lintas hari. Tunai kurang kembali ke pembayaran dengan estimasi tetap. Pembatalan menghapus estimasi, mempertahankan status MASUK serta keterisian, dan proses baru melalui verifikasi serta penghitungan berdasarkan waktu server terbaru. |
| Konfirmasi, pemulihan, dan struk | Sistem mengunci tiket dan memeriksa estimasi. Uang diterima, kembalian, waktu penyelesaian, status KELUAR, pengurangan keterisian, dan log tersimpan secara atomik. Jika hasil belum diketahui, cek status. MASUK mengulang simpan dengan kunci serta input yang sama dan KELUAR mengambil struk. Petugas tidak menerima uang lagi. Cetak ulang tidak mengubah transaksi. |
| Admin | API mengelola pengguna, tarif dan area, menampilkan log, serta mengoreksi kendaraan yang sedang tidak parkir. Riwayat tiket mempertahankan data saat masuk. Penonaktifan digunakan untuk data master yang mendukungnya, dan kapasitas tidak boleh turun di bawah keterisian. |
| Owner | API memvalidasi rentang inklusif WIB dan menghitung total biaya untuk transaksi KELUAR berdasarkan exit_at. Quoted_at dipakai untuk tagihan dan exit_at untuk tanggal laporan. |
| Aktivitas fisik | Datang, menerima atau menyerahkan tiket, membayar tunai, mencetak tiket atau struk, serta membuka pintu secara manual tetap ditangani pengendara, petugas, dan frontend. |

Revisi memperjelas cabang yang sudah didukung, termasuk pembatalan, mulai ulang, cetak ulang tiket KELUAR, dan pemulihan saat respons terputus. Revisi juga menghapus judul ganda. Aturan bisnis yang disetujui tetap berlaku.

## Validasi dan audit sebelum GitHub

- XML dapat diparse. Ada enam lajur vertikal, 127 ID unik, serta 60 koneksi valid. Sembilan koneksi kunci diperiksa menurut tujuan alurnya. Semua aktivitas berada dalam batas satu lajur dan kotak aktivitas tidak tumpang tindih. Pemeriksaan visual melalui editor diagrams.net belum dilakukan karena aplikasinya tidak ditemukan di lingkungan ini.
- Method dan path pada 25 endpoint cocok dengan kode. Role, isi request, respons, dan error diperiksa terhadap handler. Spesifikasi awal masih memuat usulan GET estimasi. Endpoint final menggunakan POST untuk membuat atau mengambil estimasi aktif dan DELETE untuk membatalkannya.
- Pemindaian nama dan isi berkas proyek tidak menemukan file konfigurasi rahasia, pola token, kunci privat, atau URL berkredensial. Kedua kolom password pada .env.example kosong. Password contoh di dokumentasi dan tes adalah data contoh. .gitignore mencakup .env, varian .env, log, dependency lokal, dan backup diagram.
- Password memakai scrypt dengan salt. Database menyimpan hash token sesi dan kata sandi diambil dari environment saat bootstrap. Role diperiksa pada rute terlindungi dan input SQL dinamis diparameterkan. Audit npm tidak melaporkan advisori untuk dependensi produksi yang terpasang saat pemeriksaan.
- Workspace belum memiliki .git, sehingga audit ini mencakup berkas lokal yang akan disiapkan untuk GitHub. Riwayat Git dan daftar staged belum tersedia untuk diperiksa. Push tetap menunggu persetujuan.
- Untuk penggunaan di jaringan publik, server aplikasi saat ini mendengarkan HTTP dan login belum memiliki pembatas percobaan. TLS dan pembatas percobaan perlu disediakan oleh lingkungan deployment.

Pengujian database dilakukan pada MariaDB 10.4.32. Pengujian Oracle MySQL 8 dan verifikasi terhadap dokumen P2-SPK masih tertunda. Lihat [hasil pengujian](TESTING.md).
