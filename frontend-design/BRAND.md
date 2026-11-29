# RUANG.

*Every space matters.*

RUANG. adalah identitas aplikasi parkir manual untuk pencatatan kendaraan masuk, verifikasi keluar dan pembayaran tunai, pengelolaan data, serta rekap pendapatan. Nama ini merujuk pada petak parkir dan pada ruang yang dibutuhkan petugas untuk membaca, memeriksa, dan bertindak saat kendaraan menunggu. Titik pada `RUANG.` menutup nama seperti penanda pada papan arah. Gunakan ejaan huruf kapital dengan satu titik. Tagline memakai bahasa Inggris sebagai bagian dari identitas. Label, petunjuk, dan pesan operasional memakai bahasa Indonesia.

## Arah visual

**Urban Industrial** hadir lewat bidang Asphalt, garis lurus, pembatas tegas, dan pengulangan modul seperti petak parkir. **Editorial** hadir lewat ukuran huruf yang berbeda jauh, pembagian bidang yang asimetris, dan ruang kosong yang memisahkan judul dari tindakan. Inspirasi diambil dari fungsi marka jalan, sistem penunjuk arah kota, grafis modernis, dan papan arsitektur. Komposisi dan bentuk marka dibuat khusus untuk RUANG.

| Keputusan | Alasan untuk presentasi |
| --- | --- |
| Login menempatkan formulir terang di kiri dan rambu identitas gelap yang lebih lebar di kanan | Formulir mengikuti arah baca dan menerima fokus lebih dulu. Rambu menonjolkan nama RUANG. dengan garis limau sebagai batas bidang. Pada layar sempit, formulir tampil sebelum panel identitas. |
| Modul marka miring dengan satu petak limau | Diagonal mengisyaratkan arah perjalanan. Pengulangan garis memberi kesan pembagian ruang. Satu petak yang disorot menetapkan titik orientasi. Motif ini abstrak dan tidak membawa informasi kapasitas. |
| Asphalt `#1B211E` dan Concrete `#F4F3E8` dipertahankan | Kedua warna membangun kontras kuat tanpa kesan putih dan hitam murni. Concrete memberi dasar yang cukup tenang untuk formulir dan tabel. |
| Signal Lime `#C8F36B` dipertahankan sebagai aksen merek dan tindakan utama | Limau menarik mata ke satu tindakan pada tiap tahap. Teks Asphalt di atas limau tetap terbaca. Status sukses memakai hijau semantik tersendiri dengan label yang menjelaskan hasil. |
| Muted Sage `#6B786A` dipertahankan untuk marka dan detail dekoratif | Pada Concrete, kontrasnya 4,17:1. Teks pendukung memakai Sage Teks `#536154` dengan 5,87:1 agar label kecil tetap terbaca. |
| Space Grotesk, Inter, dan IBM Plex Mono dipertahankan sebagai pilihan utama | Space Grotesk memberi karakter pada judul pendek. Inter dipakai untuk pembacaan label, pesan, dan tabel. IBM Plex Mono dibatasi pada nomor tiket, plat, dan ID pendek agar pengelompokan karakter terlihat. Nominal rupiah menggunakan angka tabular agar kolom mudah dibandingkan. |

Pratinjau bekerja dari satu berkas lokal tanpa unduhan font. Ia memakai font utama jika ditemukan oleh browser, dengan Bahnschrift untuk judul, Segoe UI untuk UI, dan Consolas untuk identitas sebagai fallback utama di Windows. Bentuk huruf dan pemenggalan judul perlu diperiksa lagi memakai font pilihan sebelum aset tipografi produksi ditetapkan.

## Perbandingan komposisi

| Komposisi | Hasil tinjauan |
| --- | --- |
| [Marka diagonal](review/phase-0/a-marka-diagonal.png) | Tagline dan marka tampil kuat, tetapi nama RUANG. hanya ada di masthead. Penempatan poster sebelum formulir memperlambat akses pada ponsel. |
| [Rambu akses](review/phase-0/b-rambu-akses.png) | Formulir langsung terlihat dari awal arah baca. Nama RUANG. menjadi penanda utama pada bidang gelap. Versi terpilih memakai rambu ini, dengan marka miring dari komposisi pertama, garis limau yang lebih tipis, dan tagline sebagai tingkat hierarki berikutnya. |
| [Karcis](review/phase-0/c-karcis.png) | Bidang lime menyatukan judul dan garis perforasi memberi rujukan ke tiket. Luas aksen bersaing dengan tindakan utama, dan perwajahan karcis membuat pemisah antara identitas dan artefak transaksi kurang jelas. |

## Penerapan di layar operasional

- Petugas Masuk langsung melihat formulir pencatatan dan tindakan **Simpan tiket**. Petugas Keluar langsung melihat pencarian tiket, lalu tagihan dan tindakan **Konfirmasi pembayaran** setelah plat cocok.
- Gunakan garis pembatas 1 piksel untuk mengelompokkan data, bidang datar, dan satu tombol utama per tahap. Simpan majas visual marka untuk login dan materi identitas.
- Tampilkan informasi menurut dampaknya terhadap keputusan. Tagihan lebih menonjol daripada metadata tiket. Pada laporan, total untuk rentang terpilih lebih menonjol daripada baris transaksi.
- Gunakan ikon hanya saat membawa fungsi yang jelas. Untuk kondisi penting, teks tetap terlihat, misalnya **Area penuh**, **Sedang parkir**, atau **Pembayaran tersimpan**.
- Singkirkan ucapan sambutan, dekorasi stok, dasbor statistik generik, metrik buatan, gradasi, kaca buram, bayangan berat, dan kumpulan kartu seragam. Ruang kosong berfungsi memisahkan kelompok tugas.

## Bahasa antarmuka

Pakai kata kerja dan objek yang dikenali petugas, seperti **Cari tiket**, **Cetak ulang struk**, dan **Buka pintu secara manual**. Pesan menyebutkan kondisi yang terjadi dan langkah yang tersedia. Contohnya, **Area penuh. Pilih area lain.** Saat hasil penyimpanan belum diketahui, gunakan **Status belum diketahui. Cek tiket sebelum mengulang.**

## Dasar presentasi

Tunjukkan login untuk menjelaskan marka, komposisi, dan karakter huruf. Lanjutkan ke contoh pembayaran untuk menunjukkan bagaimana identitas yang sama bertahan lewat kontras, garis pembatas, angka tabular, dan satu tindakan utama setelah dekorasi dikurangi. Masukkan tunai Rp3.000 pada tagihan contoh Rp4.000 untuk memperlihatkan kondisi kurang bayar yang dibaca lewat nominal, pesan, dan warna semantik. Seluruh transaksi di [pratinjau](preview.html) adalah contoh lokal.
