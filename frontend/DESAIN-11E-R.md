# Identitas visual dan dashboard RUANG.

**Pengarah, pengembang, dan penyusun dokumentasi frontend** — Alif (TotallyNotAlif).

## Arahan dan keputusan desain

Evaluasi kandidat Phase 11E menilai perubahannya terlalu konservatif. Phase 11E-R memakai konsep **One Brand, Different Roles**. Antarmuka berbagi Charcoal, Lime, Off-white, Sage, dan tipografi RUANG. Isi dan komposisi tiap halaman mengikuti keputusan yang perlu diambil pengguna.

Kelima ilustrasi lokal memakai proyeksi isometrik, balok dasar dengan sisi gelap, bidang matte, dan aksen lime. Ilustrasi adalah SVG statis. Ukurannya berkurang pada HP dan ilustrasi tertentu disembunyikan pada viewport sempit sehingga formulir dan tabel tetap mudah dijangkau.

| Peran | Penerapan |
|---|---|
| Login · The Gateway | Diorama area parkir, petak, kendaraan, rambu, dan marka jalur. Wordmark, tagline, serta akses ke formulir dipertahankan. |
| Petugas Masuk · Arrival | Formulir pencatatan memiliki judul dan ikon. Panel kapasitas menampilkan Total area, kapasitas, terisi, tersedia, dan meter keterisian masing-masing area aktif. |
| Petugas Keluar · Departure | Empat tahap mengikuti state transaksi. Palang pada ilustrasi bersifat simbolis. Layar penagihan memakai blok biaya yang terpisah dari input tunai. |
| Admin · Control | Terminal pengelolaan menandai kelompok layar Admin. Statistik mengikuti menu dan ruang lingkup datanya. Baris tabel membedakan peran, status akun dan area, serta informasi kendaraan yang tersedia. |
| Owner · Insight | Panel pendapatan, distribusi harian, distribusi per area bila lengkap, dan tabel memakai hierarki berbeda. Total, jumlah transaksi, serta rata-rata mengikuti periode WIB. |

## Sumber dan batas data

- **Petugas Masuk.** Total area menjumlahkan area aktif yang dikembalikan API kapasitas. Total tersebut tidak menjadi pilihan area. Area A, B, dan C berasal dari fixture browser, sehingga tidak mengganti nama atau kapasitas pada database operasional.
- **Admin.** Total akun dan tarif berasal dari daftar masing-masing. Total area mencakup area terdaftar, sedangkan kapasitas, keterisian, dan ketersediaan pada ringkasan dihitung untuk area aktif. Riwayat memakai jumlah hasil sesuai filter. Ringkasan kendaraan dan log memakai label yang membatasi angka pada halaman atau data yang telah dimuat. API daftar kendaraan belum memberi status parkir per kendaraan.
- **Owner.** Rata-rata memakai total dan jumlah transaksi untuk seluruh periode, dibulatkan ke rupiah terdekat dengan setengah dibulatkan ke atas. Tidak ada rata-rata ketika jumlah transaksi nol. Grafik memakai seluruh halaman yang direkonsiliasi dengan jumlah, total dan tanggal keluar WIB. Area dikelompokkan menurut ID sehingga nama lama tidak memecah total. Label memakai nama dari transaksi terbaru di periode itu. Distribusi area dihilangkan ketika ID atau nama area tidak lengkap. Revisi ini memakai endpoint dan alur pemuatan yang sudah tersedia. API belum menyediakan satu snapshot lintas halaman, sehingga grafik dihilangkan bila data yang terbaca tidak dapat direkonsiliasi.

## Verifikasi lokal

Build produksi, 42 tes frontend, dan 85 tes suite root dengan MySQL 8.4.13 terisolasi lulus. Suite root mencakup tes frontend. Regresi Edge memeriksa lima antarmuka, fokus keyboard, kapasitas, tahapan transaksi, pembatalan estimasi, pemulihan pembayaran, serta cetak tiket dan struk di browser.

Perbandingan memakai build Phase 11E sebelum revisi dan build Phase 11E-R, dengan API simulasi dan nama area yang sama. Bukti lokal disimpan di `.backups/phase-11e/revision-comparison` untuk 1440 × 900 dan 390 × 844. Cuplikan 320 × 700, panel kapasitas, dan tahapan pembayaran tersedia di `.backups/phase-11e/revision-after`.

## Bukti pengumpulan

Desain ini telah disetujui dalam review visual. Paket lokal pengumpulan RUANG memakai tangkapan layar Desktop dan HP dari browser, termasuk daftar area dan tahapan pembayaran. Nama area, pelat, dan nominal dalam tangkapan layar merupakan data simulasi. Berkas dokumentasi Phase 9 menyimpan bukti dari tahap masing-masing.
