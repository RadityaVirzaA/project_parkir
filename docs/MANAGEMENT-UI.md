# Antarmuka Admin dan Owner RUANG. · Phase 9E

Admin memakai sidebar Charcoal berisi enam modul, dengan Signal Lime pada modul aktif. Pada layar sempit, tombol **Menu** membuka navigasi ringkas yang dapat ditutup dengan Escape. Owner memakai bilah horizontal RUANG. dan laporan berfokus pada total pendapatan, jumlah transaksi selesai, distribusi harian, dan tabel transaksi. Kedua peran memakai [sistem desain Phase 9C](DESIGN-SYSTEM.md).

## Keputusan antarmuka dan data

| Bagian | Penerapan |
|---|---|
| Akun pengguna, tarif, dan area | Aksi tambah terlihat di kepala modul. Tabel memakai pemisah tipis. Dialog mempertahankan validasi, konfirmasi, pembatasan peran, dan pemulihan saat hasil simpan belum pasti. |
| Kendaraan | Tabel menampilkan plat dan jenis. ID tetap dipakai untuk permintaan API. Daftar kendaraan tidak menyediakan status parkir maupun penanda riwayat. Server memeriksa riwayat saat penghapusan dikonfirmasi. Jika kendaraan punya riwayat, dialog menjelaskan penolakan dan menonaktifkan konfirmasi ulang. |
| Riwayat parkir | Tabel baca-saja menampilkan kode yang bisa dipakai ulang di atas ID transaksi yang berlabel. Filter plat atau kode serta status tetap menggunakan API dan halaman hasil. |
| Log aktivitas | Waktu WIB, akun pelaku, dan tindakan mendahului rincian yang dapat dibuka. Nama akun berasal dari daftar pengguna yang sudah tersedia. ID akun dipakai jika nama tidak tersedia. Rincian hanya menampilkan atribut audit yang diizinkan. Isi kata sandi, hash, token, dan objek mentah tidak ditampilkan. |
| Ringkasan Owner | Total dan jumlah transaksi selesai berasal dari ringkasan server untuk seluruh periode. Tabel tetap berhalaman. Tanggal awal dan akhir inklusif menurut WIB, dan transaksi dikelompokkan berdasarkan `exit_at`. |
| Grafik Owner | Halaman transaksi dikumpulkan untuk periode yang sama. Grafik tampil jika ringkasan semua halaman sama, jumlah baris lengkap, ID unik, tanggal valid, dan penjumlahan rupiah tepat sama dengan total server. Perhitungan memakai `BigInt`. Periode kosong menampilkan Rp0, jumlah 0, dan pesan kosong. |

Rincian audit dan pendapatan mengikuti [kontrak API](API.md). Grafik hanya memuat tanggal yang memiliki transaksi selesai. Sumbu mendatar dimulai dari Rp0 dan berakhir pada pendapatan harian tertinggi dalam periode.

## Tangkapan layar

| Tampilan | Bukti visual |
|---|---|
| Admin desktop | [Akun pengguna](../frontend-design/review/phase-9e/01-admin-akun-desktop.png) · [Tarif](../frontend-design/review/phase-9e/02-admin-tarif-desktop.png) · [Area](../frontend-design/review/phase-9e/03-admin-area-desktop.png) |
| Admin desktop lanjutan | [Kendaraan](../frontend-design/review/phase-9e/04-admin-kendaraan-desktop.png) · [Riwayat](../frontend-design/review/phase-9e/05-admin-riwayat-desktop.png) · [Log](../frontend-design/review/phase-9e/06-admin-log-desktop.png) |
| Admin tablet dan ponsel | [Menu tablet](../frontend-design/review/phase-9e/09-admin-menu-tablet.png) · [Kendaraan di ponsel](../frontend-design/review/phase-9e/07-admin-kendaraan-ponsel.png) · [Penghapusan ditolak](../frontend-design/review/phase-9e/08-admin-penghapusan-ditolak-ponsel.png) |
| Owner | [Desktop](../frontend-design/review/phase-9e/10-owner-desktop.png) · [Tablet](../frontend-design/review/phase-9e/11-owner-tablet.png) · [Ponsel](../frontend-design/review/phase-9e/12-owner-ponsel.png) · [Transaksi di ponsel](../frontend-design/review/phase-9e/13-owner-transaksi-ponsel.png) · [Periode kosong](../frontend-design/review/phase-9e/14-owner-periode-kosong-ponsel.png) |

## Hasil verifikasi

| Pemeriksaan | Hasil |
|---|---|
| Unit dan produksi | `npm test` lulus 37 dari 37 pengujian. `npm run build` berhasil. |
| Admin | Keenam menu dan penanda aktif berfungsi. Tambah, ubah, dan hapus akun, tarif, area, dan kendaraan berhasil pada API simulasi. Isian wajib dan kapasitas tidak valid menampilkan kesalahan. Kendaraan yang memiliki riwayat ditolak server. Klik ulang selama permintaan dan setelah penolakan tidak mengirim penghapusan kedua. |
| Riwayat dan log | Kode simulasi A-01 mengembalikan transaksi aktif dan selesai dengan ID berbeda. Riwayat tetap baca-saja. Filter, halaman hasil, dan pemuatan log berikutnya berfungsi. Nilai kata sandi yang disisipkan ke respons log simulasi tidak dirender. |
| Owner | Tanggal akhir sebelum tanggal mulai menampilkan kesalahan dan memfokuskan input terkait. Sebanyak 53 transaksi pada dua halaman menghasilkan Rp165.000 untuk tiga tanggal WIB. Jumlah per tanggal sesuai dengan fixture, dan perpindahan halaman mempertahankan ringkasan serta grafik. Periode kosong menghasilkan Rp0, jumlah 0, dan pesan kosong. |
| Responsif dan keyboard | Edge merender desktop 1440 px, tablet 768 × 1024, dan ponsel 390 × 844. Sidebar dan navigasi ringkas terbaca. Tabel kendaraan dan transaksi beralih ke susunan berlabel di ponsel tanpa luapan horizontal. Dialog penghapusan muat di ponsel. Escape menutup dialog dan mengembalikan fokus ke pemicu. |
| Peran dan regresi | Admin dan Owner diarahkan kembali ke halaman perannya saat membuka halaman peran lain. Permintaan Owner ke API Admin ditolak. Login dan pencarian Petugas Keluar identik dengan tangkapan layar yang disetujui. Formulir Petugas Masuk cocok secara visual, dengan selisih 13 piksel pada perbandingan gambar 1440 × 900. |

## Ringkasan berkas

| Berkas | Perubahan |
|---|---|
| [WorkLayout.jsx](../frontend/src/components/WorkLayout.jsx) dan [work-layout.css](../frontend/src/components/work-layout.css) | Sidebar, menu responsif, navigasi keyboard, dan identitas Admin. |
| [AdminPage.jsx](../frontend/src/features/admin/AdminPage.jsx), [AdminEditor.jsx](../frontend/src/features/admin/AdminEditor.jsx), [AdminHistory.jsx](../frontend/src/features/admin/AdminHistory.jsx), [ActivityLog.jsx](../frontend/src/features/admin/ActivityLog.jsx), dan [admin.css](../frontend/src/features/admin/admin.css) | Tabel, filter, dialog, perlindungan konfirmasi ulang, dan rincian log. |
| [OwnerPage.jsx](../frontend/src/features/owner/OwnerPage.jsx), [owner.css](../frontend/src/features/owner/owner.css), dan [report.js](../frontend/src/features/owner/report.js) | Filter tanggal, ringkasan, grafik lengkap per tanggal WIB, dan tabel transaksi. |
| [owner.test.js](../frontend/test/owner.test.js) | Pengujian rekonsiliasi semua halaman, data tak lengkap, duplikasi, batas hari WIB, dan presisi nominal. |
| Dokumen ini dan tangkapan layar | Bukti visual, hasil pengujian, batas verifikasi, dan backlog. |

## Batas verifikasi

Pengujian browser memakai Edge dengan [API simulasi proyek](../frontend/test/support/api-fixture.mjs). Sidebar ringkas, dialog, dan tabel diuji pada viewport desktop, tablet, dan ponsel. Perangkat fisik dan browser lain berada di luar pemeriksaan fase ini. Kapasitas API untuk kendaraan terbatas pada data master. Grafik harian perlu membaca halaman laporan tambahan untuk periode yang berisi banyak transaksi. Jika kumpulan halaman gagal diverifikasi, laporan tetap menampilkan total dan jumlah yang disediakan server beserta pesan tentang grafik.

## Backlog Phase 9F

1. Tinjau status tombol konfirmasi pembayaran saat tunai kosong atau kurang.
2. Tinjau ketersediaan pembatalan setelah kolom tunai diisi.
3. Tinjau ukuran judul layar operasional pada desktop yang lebih kecil.
4. Seragamkan kapitalisasi jenis kendaraan.
5. Tinjau jarak pada Login tablet dan pergeseran tata letak saat pesan error muncul.
