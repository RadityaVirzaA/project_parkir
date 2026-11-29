# Tinjauan akhir antarmuka RUANG. · Phase 9F

Phase 9F menyelesaikan butir peninjauan dari Phase 9E dengan mempertahankan susunan halaman dan sistem desain RUANG.

## Backlog yang diselesaikan

| Butir | Hasil |
|---|---|
| Konfirmasi pembayaran | Tombol dinonaktifkan saat tunai kosong, tidak valid, kurang dari tagihan, atau kurang dari jumlah tunai yang sudah tercatat untuk pemulihan. Kekurangan tampil sebelum konfirmasi. Nominal valid menampilkan kembalian. Status menyimpan memiliki label dan indikator sendiri. Setelah penyimpanan terkonfirmasi, fokus berpindah ke judul **Pembayaran tersimpan**. |
| Pembatalan estimasi | Pembatalan tetap tersedia selama kolom tunai kosong, estimasi masih aktif, dan tidak ada operasi yang sedang diproses atau perlu dipulihkan. Saat kolom berisi nominal, UI menjelaskan bahwa pembatalan hanya sebelum tunai diterima. Kosongkan kolom hanya jika tunai memang belum diterima. Saat pemulihan, pembatalan tetap diblokir meskipun kolom dikosongkan. |
| Judul operasional | Judul Masuk dan Keluar diperkecil pada desktop dengan tinggi hingga 820 px, termasuk 1366 × 768. |
| Kapitalisasi dan waktu | Pilihan jenis kendaraan, detail, riwayat, log, dan dokumen cetak memakai kapitalisasi yang sama. Nilai pilihan dan payload tetap memakai data asli. Waktu memakai WIB dengan detik dan pecahan milidetik jika tersedia. Verifikasi tiket tetap mengirim timestamp asli. |
| Login tablet dan galat | Panel merek lebih ringkas pada tablet. Ruang tetap untuk pesan validasi dan autentikasi menjaga posisi kolom dan tombol dalam pengujian. Login juga dipadatkan pada lebar hingga 360 px. |
| Navigasi, paginasi, dan tindakan tabel | Owner dan kedua petugas memakai lebar serta posisi navigasi yang sama. Paginasi ponsel menempatkan keterangan halaman di atas dua tombol. Tindakan tabel mempertahankan target minimal 44 × 44 px dan mendapat penanda fokus yang tetap terbaca di dalam tabel. |
| ID dan keluaran cetak | Daftar akun menampilkan nama, peran, dan status. ID pengguna tetap tersedia untuk operasi API dan identifikasi pelaku yang namanya sudah tidak tersedia. ID transaksi tetap terlihat pada tiket, struk, dan riwayat. Tiket lama menggunakan ID transaksi sebagai referensi cetak. |

## Investigasi penggunaan ulang kode tiket

Tangkapan layar Admin Phase 9E menampilkan dua interval A-01 yang bertumpang tindih karena data awal simulasi memberi transaksi selesai waktu keluar setelah transaksi aktif sudah dimulai. Tanggal pada fixture kini memastikan transaksi lama selesai sebelum kendaraan berikutnya menerima A-01. Uji regresi memeriksa urutan timestamp serta ID dan UUID kedua transaksi. Simulasi laporan multi-halaman juga memakai jam yang bergerak maju antartransaksi.

Pada backend, alokasi mengunci baris area, membaca kode yang masih aktif, lalu memilih nomor terendah yang tersedia. Checkout memvalidasi estimasi dan tunai sebelum memperbarui okupansi dan status dalam satu transaksi. Kolom terhitung `active_ticket_code` dan indeks unik `one_active_ticket_code` mencegah dua transaksi aktif memegang kode yang sama. Pembatalan estimasi, tunai kurang, dan rollback mempertahankan kode aktif. Checkout yang berhasil melepaskan kode untuk alokasi berikutnya, sedangkan transaksi lama tetap dapat ditemukan melalui ID atau UUID. [Alokasi kode](../src/tickets.js) · [Checkout](../src/parking.js) · [Skema](../database.sql)

Suite integrasi pada instance MySQL 8.4.13 terisolasi lulus, termasuk pengisian A-01 sampai A-50, konkurensi, penolakan kode aktif ganda, rollback yang disengaja, serta penggunaan ulang setelah checkout. Tidak ditemukan pemblokir backend Phase 10 terkait kasus ini. Pemeriksaan memakai skema uji pada direktori data terpisah. [Suite InnoDB](../test/phase81.test.js)

## Hasil verifikasi

| Pemeriksaan | Hasil |
|---|---|
| Frontend | `npm test` lulus **38/38**. `npm run build` berhasil. |
| MySQL terisolasi | `node --test test/phase81.test.js` lulus **6/6** dengan koneksi ke instance uji. |
| Login | Navigasi Tab dan fokus terlihat. Kolom terlabel, kontrol lihat kata sandi berfungsi, validasi memfokuskan kolom terkait, dan kredensial salah menampilkan galat. Posisi vertikal kedua kolom serta tombol identik pada 768 × 1024 sebelum dan sesudah galat. Pengalihan ke empat peran diperiksa. |
| Petugas Masuk | Kapasitas API, area penuh, validasi plat, penerbitan dan cetak tiket, serta kendaraan berikutnya berfungsi. Pemulihan setelah respons terputus memakai ulang payload dan kunci idempotensi. |
| Petugas Keluar | Pencarian kode, plat, dan UUID, verifikasi, pembatalan, kekurangan tunai, pembayaran berhasil, pemulihan setelah checkout, dan cetak ulang diperiksa. Submit keyboard maupun programatis saat tunai kosong, tidak valid, atau kurang menghasilkan nol POST pembayaran. Pengulangan saat menyimpan hanya menghasilkan satu POST. Cetak ulang mengambil struk tanpa mengubah okupansi. |
| Admin | Enam menu, CRUD, validasi, kendaraan dengan riwayat yang tidak dapat dihapus, filter, paginasi, riwayat baca-saja, dan penyaringan rahasia dalam log diuji. Escape menutup dialog dan mengembalikan fokus. |
| Owner | Validasi tanggal, filter, akses peran, periode kosong, dan laporan dua halaman diperiksa. Grafik cocok dengan ringkasan API simulasi Rp165.000 dari 53 transaksi pada tiga tanggal WIB. |
| Responsif dan kontras | Edge digunakan pada desktop 1366 × 768 dan 1440 px, tablet 768 × 1024, dan ponsel 390 × 844 serta 320 px. Tidak ada luapan horizontal pada keadaan yang diuji. Skenario panjang memakai nama pengguna 50 karakter, plat 12 karakter, area 100 karakter, dan tagihan Rp8.589.934.588. Uji perbandingan warna mencakup teks utama, teks sekunder, galat, dan penanda fokus pada palet terang dan gelap. Preferensi pengurangan gerakan diperiksa di browser. |
| Cetak | Edge menghasilkan pratinjau PDF satu halaman untuk tiket dan struk. Hasil render monokrom dan lebar isi berada dalam 80 mm. Navigasi, tombol, dan panel aksi tersembunyi. Kode, ID transaksi, plat, waktu WIB, tarif atau biaya, tunai, dan kembalian sesuai data simulasi. |

## Sebelum dan sesudah

| Perubahan | Bukti |
|---|---|
| Jarak Login tablet dan posisi form saat muncul galat | [Sebelum](../frontend-design/review/phase-9c/login-768x1024.png) · [Sesudah](../frontend-design/review/phase-9f/sesudah-login-tablet.png) · [Galat](../frontend-design/review/phase-9f/login-galat-tablet.png) · [Login 320 px](../frontend-design/review/phase-9f/login-320.png) |
| Konfirmasi saat tunai kurang | [Sebelum](../frontend-design/review/phase-9d/13-tunai-kurang-ponsel.png) · [Sesudah](../frontend-design/review/phase-9f/sesudah-tunai-kurang.png) |
| Keadaan pembayaran | [Tunai kosong](../frontend-design/review/phase-9f/pembayaran-kosong-desktop.png) · [Siap](../frontend-design/review/phase-9f/pembayaran-siap-ponsel.png) · [Menyimpan](../frontend-design/review/phase-9f/pembayaran-menyimpan-desktop.png) · [Tersimpan](../frontend-design/review/phase-9f/pembayaran-tersimpan-desktop.png) |
| Daftar akun | [Sebelum](../frontend-design/review/phase-9e/01-admin-akun-desktop.png) · [Sesudah](../frontend-design/review/phase-9f/sesudah-akun.png) |
| Urutan historis A-01 pada fixture | [Sebelum](../frontend-design/review/phase-9e/05-admin-riwayat-desktop.png) · [Sesudah](../frontend-design/review/phase-9f/sesudah-riwayat-fixture.png) |
| Petugas Masuk dan Keluar | [Masuk 1366 × 768](../frontend-design/review/phase-9f/sesudah-masuk-desktop.png) · [Masuk ponsel](../frontend-design/review/phase-9f/masuk-ponsel.png) · [Tiket terbit](../frontend-design/review/phase-9f/tiket-terbit-ponsel.png) · [Pencarian Keluar](../frontend-design/review/phase-9d/07-cari-tiket-desktop.png) |
| Admin dan Owner responsif | [Menu Admin](../frontend-design/review/phase-9f/admin-menu-tablet.png) · [Dialog Admin](../frontend-design/review/phase-9f/admin-dialog-ponsel.png) · [Owner desktop](../frontend-design/review/phase-9f/owner-desktop.png) · [Owner tablet](../frontend-design/review/phase-9f/owner-tablet.png) · [Paginasi](../frontend-design/review/phase-9f/owner-paginasi-ponsel.png) · [Periode kosong](../frontend-design/review/phase-9f/owner-kosong-ponsel.png) · [Akun panjang](../frontend-design/review/phase-9f/owner-data-panjang-320.png) · [Nominal panjang](../frontend-design/review/phase-9f/owner-nominal-panjang-320.png) |
| Hasil cetak monokrom | [Tiket](../frontend-design/review/phase-9f/tiket-cetak.png) · [Struk](../frontend-design/review/phase-9f/struk-cetak.png) |

## Batas verifikasi

- Pengujian browser dan tangkapan layar memakai API simulasi. Verifikasi konkurensi dan rollback memakai MySQL terisolasi.
- Pratinjau memakai mesin cetak Edge dengan pengaturan PDF. Kertas dan printer fisik, perangkat ponsel fisik, serta pembaca layar belum diperiksa.
- Estimasi dan kolom nominal tidak mendeteksi penyerahan uang fisik. Petugas mengikuti petunjuk pembatalan sesuai kondisi tunai di loket.

## Checklist audit Phase 10

- [ ] Verifikasi versi dan konfigurasi awal aplikasi pada lingkungan audit.
- [ ] Periksa integritas okupansi, kode aktif unik, dan interval penggunaan ulang pada data dengan akses baca-saja.
- [ ] Ulangi audit hak akses empat peran, siklus sesi, dan sanitasi log.
- [ ] Uji checkout bersamaan, kegagalan koneksi, pemulihan berbasis UUID, dan konsistensi pembayaran pada data terisolasi.
- [ ] Cocokkan sampel laporan WIB dan total rupiah dengan transaksi selesai, termasuk di sekitar tengah malam.
- [ ] Uji printer yang digunakan di loket dan jalur keyboard dengan pembaca layar.
