# Antarmuka operasional RUANG. · Phase 9D

Petugas Masuk dan Petugas Keluar memakai bilah Charcoal dengan peran aktif, identitas akun, dan aksi keluar. Keduanya menggunakan palet, font lokal, kontrol, dan fokus keyboard dari [sistem desain Phase 9C](DESIGN-SYSTEM.md). Pada desktop, panel kerja memakai pembagian 60/40. Pada tablet dan ponsel, panel disusun mengikuti urutan kerja.

## Perubahan dan temuan visual

| Bagian | Implementasi |
|---|---|
| Kendaraan masuk | Fokus visual pada plat berhuruf besar, pemilih jenis dan area, serta tombol terbitkan tiket selebar formulir. Error plat tampil di kolom yang perlu diperbaiki. |
| Kapasitas area | Panel Charcoal menampilkan jumlah tersedia, terisi, dan kapasitas total dari `GET /area`. Sebelum area dipilih, panel merangkum area aktif dan memperlihatkan area penuh. Meter mengukur jumlah slot tersedia dalam agregat. |
| Pencarian tiket | Pencarian selebar kontainer mendukung kode pendek, UUID, dan plat. Pencarian kode atau plat menemukan tiket aktif, sedangkan riwayat kode memperlihatkan transaksi aktif dan selesai dengan plat dan waktu masing-masing. |
| Verifikasi dan pembayaran | Detail tiket serta verifikasi fisik berada di kiri. Panel pembayaran menampilkan nominal lime, durasi estimasi, tarif saat masuk, jam yang ditagih, input tunai, dan hasil hitung kekurangan atau kembalian. Kontrol pembayaran baru tersedia setelah Sistem memberikan estimasi valid. |
| Hasil dan riwayat | Kode singkat, plat, dan waktu masuk tetap terlihat pada tiket. Struk historis membuka hasil baca-saja dengan aksi cetak ulang dan kembali ke pencarian. Hasil pelunasan baru menampilkan kembalian dan instruksi pintu manual. |
| Responsif dan cetak | Formulir dan panel dapat digulir dalam alur normal. Tunai memakai input numerik. Pada ponsel, kembalian dan aksi cetak struk tampil sebelum lembar struk. Pratinjau cetak tetap menampilkan lembar tiket atau struk dan menyembunyikan navigasi serta aksi layar. |

Implementasi mencakup [tampilan masuk](../frontend/src/features/entrance/EntrancePage.jsx), [tampilan keluar](../frontend/src/features/exit/ExitPage.jsx), [gaya operasional](../frontend/src/features/operations.css), serta penyesuaian terbatas pada [layout kerja](../frontend/src/components/WorkLayout.jsx) dan [gaya navigasi](../frontend/src/components/work-layout.css).

## Tangkapan layar produksi

| Alur | Tangkapan layar |
|---|---|
| Pencatatan | [Desktop](../frontend-design/review/phase-9d/03-masuk-desktop.png) · [Tablet](../frontend-design/review/phase-9d/04-masuk-tablet.png) · [Ponsel](../frontend-design/review/phase-9d/05-masuk-ponsel.png) |
| Kondisi area dan validasi | [Area penuh](../frontend-design/review/phase-9d/01-kapasitas-penuh-desktop.png) · [Plat tidak valid](../frontend-design/review/phase-9d/02-validasi-masuk-desktop.png) |
| Penerbitan tiket | [Tiket terbit](../frontend-design/review/phase-9d/06-tiket-terbit-ponsel.png) |
| Pencarian dan riwayat | [Cari tiket](../frontend-design/review/phase-9d/07-cari-tiket-desktop.png) · [Riwayat kode pakai ulang](../frontend-design/review/phase-9d/08-riwayat-kode-ponsel.png) · [Cetak ulang struk](../frontend-design/review/phase-9d/09-cetak-ulang-struk-desktop.png) |
| Verifikasi | [Verifikasi cetakan dan fisik](../frontend-design/review/phase-9d/10-verifikasi-desktop.png) · [Estimasi dibatalkan](../frontend-design/review/phase-9d/14-estimasi-batal-desktop.png) |
| Pembayaran | [Desktop](../frontend-design/review/phase-9d/11-pembayaran-desktop.png) · [Tablet](../frontend-design/review/phase-9d/12-pembayaran-tablet.png) · [Ponsel](../frontend-design/review/phase-9d/15-pembayaran-ponsel.png) |
| Hasil pembayaran | [Tunai kurang](../frontend-design/review/phase-9d/13-tunai-kurang-ponsel.png) · [Checkout tersimpan](../frontend-design/review/phase-9d/16-checkout-desktop.png) |

## Verifikasi

- Pemeriksaan produksi di Edge mencakup desktop 1440 × 900 dan 1366 × 768, tablet 768 × 1024, serta ponsel 390 × 844. Pada viewport pendek 390 × 500, aksi konfirmasi tetap dapat dijangkau dengan menggulir.
- Plat tidak valid ditolak sebelum permintaan dibuat. Pengiriman ganda pada pencatatan hanya menerbitkan satu tiket. Setelah respons penyimpanan hilang, percobaan ulang memakai kunci dan input yang sama. Aksi kendaraan berikutnya memuat ulang kapasitas.
- Pencarian kode, plat, dan UUID menghasilkan transaksi yang sesuai. Riwayat `A-01` menampilkan satu transaksi aktif dan satu transaksi selesai. Pengambilan struk historis hanya melakukan pembacaan dan jumlah keterisian tetap sama.
- Verifikasi plat yang salah menjaga panel pembayaran terkunci. Estimasi yang valid menampilkan durasi, tarif, dan tagihan dari API. Tunai kurang menampilkan kekurangan tanpa permintaan pelunasan. Pembatalan mengosongkan estimasi serta mempertahankan keterisian.
- Checkout langsung dan pemulihan setelah respons checkout hilang menghasilkan struk. Pengiriman ganda hanya menghasilkan satu permintaan pelunasan. Pemulihan membaca status transaksi yang sama dan mengambil struk tanpa mengulangi pelunasan yang sudah tersimpan.
- Tombol cetak memanggil fungsi cetak browser, dan media cetak mempertahankan lebar lembar hingga 80 mm. Tangkapan halaman masuk 1366 × 768 identik dengan tangkapan Phase 9C.
- Seluruh 35 tes frontend lulus dan build produksi berhasil.

## Batas verifikasi

Pengujian menggunakan Edge dan data sintetis melalui [API simulasi proyek](../frontend/test/support/api-fixture.mjs). Kapasitas merupakan cuplikan saat data dimuat, dapat disegarkan, dan tidak memetakan petak fisik. Durasi mengikuti waktu estimasi dari API. Ruang yang tersisa ketika keyboard tampil diuji dengan viewport pendek. Keyboard perangkat fisik, browser lain, dan keluaran printer fisik berada di luar pemeriksaan ini.
