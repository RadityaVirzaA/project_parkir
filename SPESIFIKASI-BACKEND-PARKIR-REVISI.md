# Review dan Spesifikasi Awal Backend Parkir

Dokumen ini merekam usulan awal. Untuk perilaku terkini, lihat [kontrak API](docs/API.md), [ERD final](docs/ERD.md), [review swimlane](docs/REVIEW.md), dan [audit Phase 10](docs/FINAL-AUDIT.md).

**Sumber:** `swimlane-parkir-revisi.drawio` (revisi dari diagram asli yang diunggah pengguna).\
**Status:** Dapat diimplementasikan; bukan tanda bahwa semua aturan bisnis sudah disepakati atau diuji.\
**Catatan:** Dokumen standar P2-SPK belum dianalisis bersama berkas ini. Jangan mengklaim kesesuaian terhadap ketentuan P2-SPK hanya berdasarkan diagram.

## 1. Aktor

- Pengendara: datang, menerima tiket, menyerahkan tiket, membayar tunai, dan keluar; **bukan akun login**.
- Sistem: memvalidasi, menyimpan, menghitung, dan membuat rekap; **bukan akun login**.
- Petugas Masuk: login, input data kendaraan dan area, menyerahkan tiket, membuka pintu manual.
- Petugas Keluar: login, verifikasi tiket/kendaraan, menyampaikan biaya, mengonfirmasi pembayaran tunai, menyerahkan struk, membuka pintu manual.
- Admin: login, kelola pengguna/tarif/area, koreksi data kendaraan, melihat log aktivitas. Bukan prasyarat pendaftaran kendaraan baru saat masuk.
- Owner: login, memilih rentang tanggal, melihat transaksi berstatus KELUAR dan total pendapatan berdasarkan waktu keluar.

Login dilakukan secara independen; petugas tidak harus login bersamaan. Petugas yang masih memiliki sesi aktif boleh melayani kendaraan berikutnya tanpa login ulang.

## 2. Alur masuk (sesuai diagram)

1. Pengendara datang ke pintu masuk.
2. Petugas Masuk yang sudah login memasukkan plat, jenis kendaraan, dan area parkir.
3. Sistem memvalidasi input, tarif, apakah nomor plat sedang memiliki transaksi parkir aktif, dan kapasitas area. Kendaraan yang belum terdaftar **bukan alasan penolakan**.
4. Jika input salah, masih ada transaksi parkir aktif, atau area penuh: tampilkan alasan; petugas memperbaiki input atau memilih area lain.
5. Jika valid, dalam **satu transaksi database**: apabila kendaraan belum terdaftar, buat catatan kendaraan baru otomatis dari input Petugas Masuk; buat transaksi berstatus MASUK, simpan waktu masuk dan snapshot tarif, tambah keterisian area satu, catat log. Jika transaksi gagal, seluruh perubahan dibatalkan.
6. Jika operasi penyimpanan gagal, batalkan seluruh perubahan; jangan mengeluarkan tiket seolah sudah berhasil.
7. Jika berhasil, cetak/serahkan tiket untuk transaksi yang sama, kemudian pintu dibuka secara manual.

## 3. Alur keluar (sesuai diagram)

1. Pengendara menyerahkan tiket, Petugas Keluar memasukkan nomor tiket dan mengecek kecocokan kendaraan secara manual.
2. Sistem memastikan tiket ditemukan dan status transaksi masih MASUK; jika sudah KELUAR, hanya boleh cetak ulang struk.
3. Sistem menghitung durasi dan biaya dengan tarif yang disimpan ketika masuk.
4. Petugas menyampaikan jumlah biaya, lalu pengendara membayar tunai.
5. Petugas mengonfirmasi pembayaran cukup.
6. Dalam satu transaksi database: periksa ulang status MASUK, simpan waktu keluar/durasi/biaya, ubah status ke KELUAR, kurangi keterisian area satu, catat log.
7. Jika penyimpanan gagal, batalkan perubahan; cek status dulu sebelum mengulang dan **jangan menerima uang kedua kali**.
8. Jika berhasil, cetak struk untuk transaksi yang sama dan buka pintu manual.

## 4. Alur admin dan owner (sesuai diagram)

- Admin: kelola User, Tarif, Area; koreksi Data Kendaraan; lihat log aktivitas; validasi dan catat log pada perubahan. Data kendaraan baru dicatat melalui alur Petugas Masuk dan Sistem, **tanpa persetujuan Admin**.
- Owner: pilih tanggal mulai/akhir; validasi rentang; lihat rekap transaksi KELUAR dan total pendapatan menggunakan waktu keluar.
- Keduanya bisa bekerja tanpa menunggu transaksi masuk atau keluar.

## 5. Ketentuan teknis yang dinyatakan diagram

- Satu kendaraan hanya boleh memiliki satu transaksi parkir aktif.
- Operasi transaksi parkir, perubahan keterisian, dan log harus **atomik**: semuanya berhasil atau semuanya dibatalkan.
- Pemeriksaan kapasitas area dan status aktif harus aman terhadap request bersamaan.
- Percobaan ulang setelah respons hilang harus memeriksa transaksi lama sebelum membuat/mengubah transaksi lagi.
- Cetak ulang harus menggunakan ID transaksi lama; tidak boleh membuat transaksi baru atau mengubah kapasitas.
- Data master yang dipakai transaksi tidak boleh dihapus begitu saja; kapasitas area tidak boleh diturunkan di bawah jumlah terisi.
- Waktu dari server, bukan dari perangkat klien.
- Diagram **mengasumsikan** minimum 1 jam dan sisa durasi dibulatkan ke atas; **wajib dikonfirmasi** sebagai aturan bisnis final.
- Nilai tarif disimpan pada saat kendaraan masuk, sehingga perubahan tarif baru tidak mengubah transaksi parkir yang sedang berjalan.

## 6. Keputusan yang belum eksplisit / memerlukan konfirmasi

**A. Kendaraan baru (SUDAH DISEPAKATI).** Petugas Masuk menginput nomor plat, jenis kendaraan, dan area parkir. Jika nomor plat belum ada, Sistem otomatis membuat data kendaraan baru pada saat menyimpan transaksi MASUK dalam transaksi database yang sama. Admin hanya melakukan pengelolaan/koreksi data, bukan pendaftaran wajib sebelum masuk.

**B. Pembayaran kurang atau batal (prioritas tinggi).** Cabang "Tidak" di keputusan pembayaran kembali ke "Pengendara membayar tunai" tanpa menjelaskan tambahan pembayaran, penundaan, atau pembatalan. Tentukan apakah sistem harus mencatat nominal diterima dan kembalian, serta bagaimana menangani pelanggan yang belum bisa melunasi. Jangan menandai transaksi KELUAR atau mengurangi kapasitas sebelum transaksi keluar berhasil.

**C. Respons hilang, penagihan ganda, dan retry (prioritas tinggi).** Perlu identitas operasi/strategi idempotensi dan cek status transaksi server sebelum retry. Jangan menganggap request gagal hanya karena client tidak menerima respons.

**D. Perhitungan biaya.** Konfirmasi apakah tarif per jenis kendaraan, minimum 1 jam, pembulatan ke atas, aturan lintas hari, dan cara menentukan waktu keluar untuk tarif final. Biaya yang dikutip harus konsisten dengan jumlah yang disimpan; jika berubah, petugas harus mendapat informasi sebelum konfirmasi.

**E. Tiket/struk cetak gagal.** Catatan diagram mengizinkan cetak ulang tetapi tidak menampilkan cabang visual khusus. Ini boleh diimplementasikan sebagai endpoint cetak ulang yang menggunakan data lama.

**F. Nomor plat / identitas kendaraan.** Tentukan format plat, apakah plat wajib unik, dan cara menangani koreksi kesalahan input tanpa menghapus riwayat.

**G. Awal sesi login.** Diagram menampilkan login masing-masing akun sebagai alur independen. Ini cukup sebagai penjelasan, walaupun untuk notasi diagram formal bisa ditambah penanda start sesi agar tidak tampak terputus.

## 7. Kandidat entitas (usulan implementasi, bukan ERD final)

- `users`: akun dan peran (petugas_masuk, petugas_keluar, admin, owner).
- `vehicles`: data kendaraan dan jenisnya.
- `parking_areas`: kapasitas, jumlah terisi.
- `rates`: tarif per jenis kendaraan, atau aturan tarif yang disetujui.
- `parking_transactions`: ID/nomor tiket unik, kendaraan, area, petugas masuk/keluar, waktu masuk/keluar, snapshot tarif, durasi, biaya, status MASUK/KELUAR; data konfirmasi uang tunai jika disepakati.
- `activity_logs`: catatan aktivitas perubahan data/parkir.

## 8. Kandidat kontrak API (usulan; tetapkan bersama frontend sebelum implementasi)

- `POST /api/auth/login`
- `POST /api/auth/logout`
- `POST /api/parkir/masuk` (menerima plat/jenis/area; jika plat baru, sistem membuat record kendaraan secara atomik)
- `GET /api/parkir/tiket/:nomorTiket`
- `GET /api/parkir/:id/estimasi-keluar`
- `POST /api/parkir/:id/keluar`
- `GET /api/parkir/:id/struk` (boleh untuk cetak ulang; tidak membuat transaksi baru)
- `GET /api/laporan/pendapatan?mulai=YYYY-MM-DD&akhir=YYYY-MM-DD`
- API admin untuk `/api/admin/users`, `/api/admin/tarif`, `/api/admin/area`, `/api/admin/kendaraan` (khusus pengelolaan/koreksi), dan endpoint log.

Nama endpoint di atas adalah *proposal teknis* dan belum disebut secara literal di diagram.

## 9. Uji penerimaan minimal

1. Login dengan role berbeda hanya memberi akses ke fungsi yang sesuai.
2. Kendaraan **baru** valid masuk: data kendaraan otomatis tercatat, satu transaksi MASUK, kapasitas bertambah satu, log tercatat.
2a. Kendaraan **yang sudah tercatat** masuk: gunakan record yang ada tanpa membuat data kendaraan duplikat.
3. Kendaraan yang masih parkir tidak bisa dicatat masuk lagi.
4. Area penuh menolak parkir tanpa mengubah data.
5. Dua request masuk bersamaan tidak bisa melewati kapasitas yang tersedia.
6. Keluar dengan tiket valid dan pembayaran terkonfirmasi: status KELUAR, kapasitas berkurang satu, biaya tercatat.
7. Keluar dua kali atau retry setelah respons terputus tidak membuat pembayaran/pengurangan kapasitas ganda.
8. Kegagalan database tidak meninggalkan perubahan separuh jalan.
9. Cetak ulang tiket/struk tidak memengaruhi transaksi dan kapasitas.
10. Rekap owner hanya menjumlahkan transaksi KELUAR dalam rentang waktu keluar yang dipilih.
11. Admin tidak dapat menghapus data master yang masih dibutuhkan transaksi.
12. Petugas yang masih login dapat melayani kendaraan berikutnya tanpa login ulang.

## 10. Instruksi khusus untuk Codex

Baca file `.drawio` sumber dan spesifikasi ini. Jangan menyamakan keputusan terbuka dengan kebutuhan final. Bangun fondasi dan fitur yang sudah pasti terlebih dahulu; keputusan A (pendaftaran kendaraan baru oleh Petugas Masuk melalui Sistem) sudah final, sedangkan keputusan B–G perlu dipastikan sebelum menulis logika yang bergantung padanya. Gunakan Node.js + Express + MySQL sesuai keputusan proyek, dengan transaksi database, validasi server, hak akses, pengujian otomatis, dan dokumentasi API. Jangan mengklaim spesifikasi ini memenuhi semua persyaratan ujian sampai dokumen P2-SPK diperiksa.
