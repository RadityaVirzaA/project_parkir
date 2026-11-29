# Progres RUANG.

## Status

Phase 0–8 selesai untuk evaluasi lokal. Hasil revisi operasional dicatat di [Phase 8.1](#phase-81--revisi-operasional).

## Phase 0 · Identitas dan arah visual

- Brief dari sesi yang terputus ditemukan kembali. Checkout berada di `C:\RUANG\project_parkir` dan folder desain belum ada saat dilanjutkan.
- Sumber yang diperiksa mencakup AGENTS.md, README, kontrak API, skema SQL, handler Express, swimlane, dan ERD. Empat akun teknis dan dua aktor alur dipetakan. Pemetaan Admin mengikuti CRUD dalam kode terkini.
- Dokumen [merek](BRAND.md), [sistem desain](DESIGN-SYSTEM.md), [arsitektur UX](UX-ARCHITECTURE.md), dan [pratinjau](preview.html) tersedia.
- Native subagent reviewer desain menginspeksi render awal dan merekomendasikan menonjolkan nama RUANG., memperpendek panel di ponsel, dan membedakan pemakaian font sistem. Reviewer juga menemukan referensi pesan error tersembunyi dan satuan kas yang perlu diberi label. Supervisor memperbaiki keduanya.
- Reviewer desain menginspeksi empat render final Chrome, termasuk 320 px, dan menerima gerbang visual. Ia mencatat proporsi kontrol tampilkan kata sandi di tablet serta pengulangan satuan Rp pada contoh ponsel sebagai detail kecil untuk desain produksi.
- Native subagent Testing memeriksa 30 pasangan metode/path terhadap handler, cakupan 29 endpoint non-health di UX, tautan, relasi elemen, 16 pasangan kontras, serta simulasi input, login, dan pembayaran. Dua redaksi alur dikoreksi setelah review.
- Native subagent Developer memeriksa ketersediaan runtime dan menyiapkan pendekatan Vite, routing peran, dan proksi lokal. Inventaris menemukan runtime Node untuk uji standar melalui VS Code. npm dan server MySQL belum tersedia di PATH.

### Bukti visual dan interaksi

Tiga komposisi dirender dan ditinjau. Rambu akses menempatkan formulir di jalur baca awal dan memberi ukuran utama pada RUANG. Versi terpilih menambahkan marka miring dan membatasi lebar garis limau. Karcis memperkenalkan referensi tiket yang lebih literal dan memberi aksen terlalu luas. [Marka diagonal](review/phase-0/a-marka-diagonal.png) · [Rambu akses](review/phase-0/b-rambu-akses.png) · [Karcis](review/phase-0/c-karcis.png)

Supervisor menginspeksi Chrome dengan profil baru pada localhost. Formulir terlihat dalam viewport dan halaman tidak meluber secara horizontal pada 1440 × 1000, 768 × 1024, 390 × 844, dan 320 × 650. Uji keyboard, lewati navigasi, validasi login, tampil/sembunyi kata sandi, nominal salah, kurang bayar, konfirmasi, kembalian, reset, dan reduced motion lulus. Host HTTP sementara mencatat satu koneksi ditutup Chrome saat pengujian berakhir. Assertion browser selesai dengan kode 0.

[Desktop](review/phase-0/rambu-terpilih-desktop.png) · [Tablet](review/phase-0/rambu-terpilih-tablet.png) · [Ponsel](review/phase-0/rambu-terpilih-ponsel.png) · [Ponsel 320 px](review/phase-0/rambu-terpilih-320.png) · [Kurang bayar](review/phase-0/pembayaran-kurang.png)

### Catatan produksi

Pratinjau mandiri memakai fallback bila font belum terpasang. Pada aplikasi, Space Grotesk, Inter, dan IBM Plex Mono dikemas secara lokal.

## Phase 1 · Fondasi

- Developer menyiapkan React, Vite, JavaScript, Tailwind CSS, React Router, font lokal, primitive kontrol, dan helper Fetch. Proxy Vite dibatasi pada loopback untuk pengembangan dan pratinjau.
- Instalasi frontend selesai dengan lockfile. Audit npm saat instalasi melaporkan 0 advisori. Node.js 24.22.3 portabel diverifikasi checksum di direktori kerja yang diabaikan Git.
- Build produksi dan 7 tes fondasi lulus. Vite memakai konfigurasi PostCSS lokal karena JSON backend dengan BOM tidak dapat diparse saat penelusuran otomatis dari subfolder. Salinan backend asli tidak diubah.
- Testing menyiapkan fixture kontrak loopback. Uji smoke 63 request HTTP meliputi empat role, otorisasi, transaksi, pemulihan, CRUD, dan rekap. Fixture digunakan untuk kondisi terkontrol seperti respons yang diputus setelah commit.
- Supervisor menjalankan suite backend dari salinan terisolasi dengan MySQL Community 8.4.13 pada loopback. Hasil 29 lulus, 0 gagal, 0 dilewati. Beberapa pesan penyimpanan gagal berasal dari trigger uji rollback.
- Reviewer menguji ulang fondasi dan memeriksa penyimpanan bearer, isolasi rute/proxy, serta penanganan respons mutasi. Hasilnya memicu pemeriksaan kontrak transaksi sebelum frontend menganggap simpan berhasil.

## Phase 2 · Login dan autentikasi

Developer mengimplementasikan login Rambu Akses, penjagaan rute berdasarkan role dari server, pemulihan bearer sesi tab, kedaluwarsa, dan logout. Reviewer independen memeriksa pemisahan peran dan respons terlambat dari sesi yang lama. Tes Node dan Chrome mencakup login salah, masuk sesuai peran, pembatasan akses, dan pengalihan ke login ketika sesi dicabut.

## Phase 3 · Petugas Masuk

Supervisor mengimplementasikan formulir plat, jenis aktif, area aktif, ketersediaan area yang bisa dimuat ulang, penyimpanan dengan kunci idempotensi, serta cetak dan cetak ulang tiket. Reviewer memeriksa kecocokan plat, jenis, dan area pada respons sukses. Browser mensimulasikan koneksi putus setelah penyimpanan, memuat ulang tab, memeriksa hasil dengan data asli, lalu mencetak tiket. MySQL 8.4 mengembalikan nilai `available` sebagai string numerik pada lingkungan uji. UI mendukung string maupun angka.

## Phase 4 · Petugas Keluar

Supervisor mengimplementasikan pencarian tiket, verifikasi plat, estimasi dan pembatalan, pelunasan tunai, kembalian, pemulihan, struk, dan cetak ulang. Reviewer menemukan kasus tiket sudah selesai tetapi layanan struk gagal, yang bisa membiarkan formulir pembayaran terlihat. UI kini mengunci keadaan selesai dan menawarkan pengambilan struk. Tes menguji permintaan sebelum dan sesudah penyimpanan terputus, pencarian status sebelum percobaan ulang, kunci serta nominal yang sama pada tiket masih aktif, dan pemeriksaan ulang jika estimasi berubah.

## Phase 5 · Admin

Developer mengimplementasikan daftar, tambah, perubahan, dan penghapusan akun, tarif, area, serta kendaraan sesuai kontrak. Log memakai cursor string, dan pencarian kendaraan memakai plat persis. Reviewer memeriksa dialog, hak akses, konflik riwayat, dan validasi kapasitas. Keputusan atas kapasitas memakai pemeriksaan server yang atomik. Browser menjalankan perjalanan lima modul, dialog, pencarian kendaraan, tambah/ubah/hapus area sintetis, dan pembukaan rincian log.

## Phase 6 · Owner

Supervisor mengimplementasikan rentang WIB, total server dan jumlah transaksi untuk seluruh rentang, tabel dan paginasi, serta status kosong dan gagal. Tes memeriksa perpindahan hari UTC ke WIB, validasi tanggal, presisi nominal, dan total yang sama di setiap halaman. Browser memeriksa daftar, rentang tidak sah, keadaan kosong, dan kedaluwarsa sesi.

## Phase 7 · Integrasi dan kualitas

| Pemeriksaan | Hasil |
| --- | --- |
| Frontend | 30 tes Node lulus, termasuk gangguan jaringan yang disimulasikan, otorisasi, CRUD, idempotensi, dan rekap. Build Vite berhasil. |
| Backend asli | 29 tes lulus pada MySQL Community Server 8.4.13, tanpa tes dilewati. Uji terpisah menghubungkan helper Fetch frontend ke Express dan MySQL asli, meliputi empat role, 403, transaksi masuk/keluar dan retry, struk, kapasitas, konflik Admin, log, rekap, dan logout. |
| Browser | Chrome memakai profil terisolasi dan loopback. Build produksi dipreview pada 1440 × 1000, 768 × 1024, dan 390 × 844. Semua skenario browser selesai. Kondisi jaringan tak pasti memakai fixture, dengan galat proksi yang disengaja saat respons pemulihan diputus. Pengujian cetak memeriksa elemen media cetak dan keluaran PDF. |
| Arah visual | Reviewer desain meninjau tangkapan layar lintas peran sebelum dan sesudah iterasi. Ledger Admin dan Owner menampilkan kontrol, status, dan biaya dalam lebar layar ponsel. Formulir tunai tampil sebelum rincian tiket pada layar kecil. Meter penuh memakai warna peringatan dan teks. Pada render terakhir, supervisor memeriksa tombol cetak dan angka kembalian yang langsung terlihat di ponsel. |

Tangkapan layar produksi memakai data sintetis dari fixture. Tangkapan layar ini memperlihatkan komposisi, formulir, dan umpan balik lokal.

| Tampilan | Desktop | Tablet | Ponsel |
| --- | --- | --- | --- |
| Masuk | [Desktop](review/production/02-login-desktop.png) | [Tablet](review/production/02-login-tablet.png) | [Ponsel](review/production/02-login-ponsel.png) |
| Catat kendaraan | [Desktop](review/production/03-catat-kendaraan-desktop.png) | [Tablet](review/production/03-catat-kendaraan-tablet.png) | [Ponsel](review/production/03-catat-kendaraan-ponsel.png) |
| Tiket masuk | [Desktop](review/production/03-tiket-desktop.png) | [Tablet](review/production/03-tiket-tablet.png) | [Ponsel](review/production/03-tiket-ponsel.png) |
| Cari tiket | [Desktop](review/production/04-cari-tiket-desktop.png) | [Tablet](review/production/04-cari-tiket-tablet.png) | [Ponsel](review/production/04-cari-tiket-ponsel.png) |
| Verifikasi kendaraan | [Desktop](review/production/04-verifikasi-desktop.png) | [Tablet](review/production/04-verifikasi-tablet.png) | [Ponsel](review/production/04-verifikasi-ponsel.png) |
| Pembayaran tunai | [Desktop](review/production/04-pembayaran-desktop.png) | [Tablet](review/production/04-pembayaran-tablet.png) | [Ponsel](review/production/04-pembayaran-ponsel.png) |
| Pemulihan pembayaran | [Desktop](review/production/04-pemulihan-desktop.png) | [Tablet](review/production/04-pemulihan-tablet.png) | [Ponsel](review/production/04-pemulihan-ponsel.png) |
| Struk | [Desktop](review/production/04-struk-desktop.png) | [Tablet](review/production/04-struk-tablet.png) | [Ponsel](review/production/04-struk-ponsel.png) |
| Akun pengguna | [Desktop](review/production/05-akun-desktop.png) | [Tablet](review/production/05-akun-tablet.png) | [Ponsel](review/production/05-akun-ponsel.png) |
| Tarif parkir | [Desktop](review/production/05-tarif-desktop.png) | [Tablet](review/production/05-tarif-tablet.png) | [Ponsel](review/production/05-tarif-ponsel.png) |
| Area parkir | [Desktop](review/production/05-area-desktop.png) | [Tablet](review/production/05-area-tablet.png) | [Ponsel](review/production/05-area-ponsel.png) |
| Dialog tambah area | [Desktop](review/production/05-tambah-area-desktop.png) | [Tablet](review/production/05-tambah-area-tablet.png) | [Ponsel](review/production/05-tambah-area-ponsel.png) |
| Kendaraan | [Desktop](review/production/05-kendaraan-desktop.png) | [Tablet](review/production/05-kendaraan-tablet.png) | [Ponsel](review/production/05-kendaraan-ponsel.png) |
| Log aktivitas | [Desktop](review/production/05-log-desktop.png) | [Tablet](review/production/05-log-tablet.png) | [Ponsel](review/production/05-log-ponsel.png) |
| Rekap pendapatan | [Desktop](review/production/06-rekap-desktop.png) | [Tablet](review/production/06-rekap-tablet.png) | [Ponsel](review/production/06-rekap-ponsel.png) |
| Rekap kosong | [Desktop](review/production/06-rekap-kosong-desktop.png) | [Tablet](review/production/06-rekap-kosong-tablet.png) | [Ponsel](review/production/06-rekap-kosong-ponsel.png) |

## Phase 8 · Finalisasi lokal

Petunjuk instalasi, konfigurasi proxy/backend, alur tiap peran, dan perintah build/tes tersedia di [README frontend](../frontend/README.md). Model kerja, constraint kontrak, dan keputusan visual tersedia di [arsitektur UX](UX-ARCHITECTURE.md) dan [dokumen merek](BRAND.md).

Pemeriksaan perangkat cetak fisik, uji pembaca layar lengkap, dan evaluasi terhadap lembar P2-SPK yang dipakai penguji tetap terbuka. Pemulihan penyimpanan bertahan saat tab yang sama dimuat ulang. Saat tab ditutup, petugas perlu mencocokkan tiket yang sudah diterbitkan atau status kendaraan sebelum mencoba ulang. Hasil kerja tersedia lokal di `frontend/` dan `frontend-design/`.

## Phase 8.1 · Revisi operasional

- Sistem mengalokasikan nomor terkecil dalam kapasitas area pada transaksi masuk atomik. Area A berkapasitas 50 memakai `A-01` hingga `A-50`. Prefiks stabil saat nama area berubah. Indeks aktif menjaga keunikan kode sampai checkout berhasil. Pembatalan dan kegagalan bayar mempertahankan kode.
- Frontend menampilkan kode dan referensi ID pada tiket baru. Petugas Keluar dapat mencari kode atau plat aktif, serta UUID lama. Tampilan kode meminta pencocokan waktu dan ID pada tiket cetak, lalu memeriksa plat fisik. Riwayat kode menampilkan waktu dan status sebelum petugas memilih struk berdasarkan ID. Menu Admin **Riwayat parkir** hanya baca dan menyediakan filter, status, dan paginasi.
- Backup database lokal dibuat sebelum migrasi dan tersimpan di `.backups/phase-8.1/parkir-2026-11-28T09-31-48-644Z.sql`. Dump berhasil dipulihkan ke instance MySQL terpisah. Pemeriksaan sebelum dan sesudah ALTER cocok untuk tiga transaksi lama, termasuk dua aktif, serta area, keterisian, dan data idempotensi. Kode tiket lama bernilai kosong. Area A mendapat prefiks `A` dengan kapasitas tetap 50. [Petunjuk migrasi](../docs/MIGRASI-8.1.md)
- Password empat akun demo direset menggunakan hash scrypt yang sudah dipakai backend. Empat token yang dibuat sebelum reset ditolak, dan keempat akun lulus login sesudah reset. Password demo disampaikan kepada pemilik secara terpisah. Kebijakan pembuatan password akun aplikasi tetap memakai validasi yang ada.
- Developer mengimplementasikan antarmuka, Testing membuat cakupan InnoDB dan memperkuat tes rollback, dan reviewer desain memperbarui swimlane serta ERD. Pemeriksaan diagram mencakup enam lajur, 62 konektor valid, delapan tabel, sembilan relasi FK, batas geometri, dan tiga render diagnostik. Tampilan native diagrams.net belum diuji.
- **36 tes backend pada MySQL 8.4.13 dan 35 tes frontend lulus.** Build produksi berhasil. Tes backend mencakup 50 kode penuh secara berurutan dan serentak, alokasi lintas area, rollback, kode lama, pencarian, riwayat, penolakan akses dan percobaan bayar ganda. Chrome memakai frontend build produksi, Express, dan MySQL uji untuk menguji alur lengkap termasuk dua transaksi kode dan plat sama yang dibedakan dengan waktu dan ID. Cetak tiket dan struk diperiksa hingga keluaran PDF.

[Tiket pendek](review/phase-8.1/tiket-pendek.png) · [Verifikasi masuk](review/phase-8.1/konfirmasi-waktu-masuk.png) · [Pemilihan riwayat kode](review/phase-8.1/pilih-riwayat-kode.png) · [Admin desktop](review/phase-8.1/riwayat-admin-desktop.png) · [Admin ponsel](review/phase-8.1/riwayat-admin-ponsel.png) · [Rekap Owner](review/phase-8.1/rekap-owner.png)

Tiket lama dapat diproses dari plat aktif atau UUID asli. Pada kondisi catatan kode berulang, petugas perlu mencocokkan identitas tercetak dengan baris transaksi. Pemeriksaan printer fisik dan evaluasi P2-SPK oleh penguji tetap terbuka.
