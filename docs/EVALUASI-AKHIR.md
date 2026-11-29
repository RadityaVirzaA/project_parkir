# Evaluasi akhir RUANG. · Phase 10.1

**Alur teknis siap untuk demonstrasi lokal. Kesesuaian penuh P2-SPK masih memerlukan persetujuan penguji.** Empat halaman naskah asli Paket 2, KM25.4.1.1, Tahun Pelajaran 2025/2026 sudah diperiksa. Tabel fitur menuntut CRUD User lengkap dan transaksi Petugas. SSP dan Registrasi terpisah tidak tercantum pada naskah tersebut. [Matriks P2-SPK](AUDIT-P2-SPK.md)

## Yang sudah terbukti

- Petugas Masuk menerbitkan tiket setelah transaksi tersimpan. Kode aktif unik, kode lama dapat digunakan kembali setelah checkout, dan ID serta UUID transaksi tetap membedakan riwayat.
- Petugas Keluar memverifikasi data fisik, menghitung biaya dari tarif saat masuk, menangani tunai kurang, dan dapat memulihkan struk transaksi yang sudah tersimpan tanpa mencatat pembayaran ulang.
- Admin mengelola akun, tarif, area, dan kendaraan sesuai pembatasan referensi. Riwayat parkir bersifat baca-saja. Owner melihat rekap per tanggal WIB yang cocok dengan rekonsiliasi SQL.
- Startup, konflik port, proses asing, kegagalan database, shutdown, dan restart lulus di salinan terisolasi. Mesin cetak browser menghasilkan tiket dan struk satu halaman. [Hasil uji](FINAL-TESTING.md)
- Pseudocode login, transaksi, serta cetak struk dan sebelas dokumen modul melengkapi paket. Skema SQL, ERD, catatan debugging, dan bukti regresi tersedia. [Dokumentasi modul](AUDIT-P2-SPK.md#dokumentasi-modul-terpisah) · [Berkas pengumpulan](AUDIT-P2-SPK.md#halaman-4--berkas-pengumpulan)

## Selisih dan batas kesiapan

- **Model peran.** P2-SPK menyatakan tiga level. RUANG. memisahkan Petugas menjadi akun Masuk dan Keluar, sehingga skemanya memiliki empat peran teknis. Penguji perlu menyetujui pemisahan wewenang tersebut.
- **Model data.** RUANG. belum menyimpan nama lengkap pengguna, warna atau pemilik kendaraan, dan `id_user` pada master kendaraan. PK/FK tarif menggunakan jenis kendaraan alih-alih ID tarif numerik, dan hubungan pengguna pada transaksi dibagi menjadi petugas masuk dan keluar. Penguji perlu menilai bentuk alternatif, termasuk tambahan tabel sesi dan permintaan parkir. [Selisih skema](AUDIT-P2-SPK.md#halaman-2--skema-asli-dibandingkan-dengan-ddl-ruang)
- **Efisiensi.** Daftar master akun, tarif, dan area dibaca sekaligus. Latensi pada data besar dan perangkat ujian belum diukur. Daftar transaksi dan laporan sudah berpaginasi. [Langkah kerja](AUDIT-P2-SPK.md#halaman-3--langkah-kerja)
- Printer fisik serta penilaian SOP dan K3 di tempat ujian belum diverifikasi.
- Deployment internet tertahan sampai kontrol transport, reverse proxy, perlindungan login dan akses database divalidasi. [Review keamanan](SECURITY-REVIEW.md)

## Rencana tindak lanjut

Konfirmasi penerimaan model peran dan skema dengan penguji. Jika ada unsur yang harus diikuti secara literal, catat perubahan yang disetujui sebelum menyusun migrasi. Uji perangkat, printer, dan alur demonstrasi pada lokasi ujian. Pemeriksaan Phase 10.1 menggunakan bukti Phase 10 dan tidak mengulang pengujian runtime untuk perubahan dokumentasi.

## Checklist demonstrasi

- [ ] Bawa naskah asli dan matriks audit. Konfirmasi pemisahan dua akun Petugas dan penerimaan selisih skema, terutama kolom nama lengkap, atribut kendaraan, serta kunci tarif.
- [ ] Siapkan empat akun demonstrasi pada data uji. Masukkan kredensial di kolom login tanpa menayangkannya pada dokumen atau layar presentasi.
- [ ] Periksa launcher, ketiga port, halaman login, dan koneksi data pada mesin yang akan dipakai. Siapkan PDF bila printer ujian belum tersedia.
- [ ] Tunjukkan login tiap peran, tiket Area A, verifikasi plat dan waktu masuk, tunai kurang, checkout, struk, penggunaan ulang kode, serta riwayat.
- [ ] Tunjukkan penolakan penghapusan kendaraan bersejarah dan perbedaan antara kode tiket, ID transaksi, dan UUID.
- [ ] Cocokkan rekap Owner untuk rentang berisi data dan rentang kosong. Tampilkan grafik hanya bila datanya sudah cocok.
- [ ] Tampilkan ERD serta enam aktor swimlane. Jelaskan pintu manual, penguncian transaksi, dan pemulihan pembayaran.
- [ ] Siapkan folder proyek, `database.sql`, ERD, pseudocode, dokumen modul, catatan debugging, dan evaluasi sesuai daftar halaman 4.
- [ ] Tutup sesi secara independen dan jalankan STOP setelah demonstrasi.
