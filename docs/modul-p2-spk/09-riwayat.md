# Modul 09 · Riwayat parkir Admin

**Aktor.** Admin. Riwayat baca-saja.

| Proses dan metode | Input | Proses | Output |
|---|---|---|---|
| Daftar dan filter · `GET /api/admin/riwayat` | Plat atau kode tiket, opsi status, halaman dan batas | Validasi filter. Baca jumlah serta baris dari snapshot yang sama, urutkan dari waktu masuk terbaru dan ID sebagai pembeda, lalu batasi halaman. | Baris aktif atau selesai, ID transaksi, kode, plat, jenis, area, waktu dan biaya yang tersedia. |
| Pindah halaman · GET dengan halaman baru | Filter aktif dan nomor halaman | Pertahankan filter dan ambil halaman terpilih. | Riwayat halaman baru dengan total sesuai query. |

**Fungsi dan prosedur.** `AdminHistory` menggunakan `adminHistoryFilter` untuk menyiapkan input dan `loadAdminHistory` untuk memanggil API. `parkingHistory` menjalankan query jumlah dan halaman, dengan kolom dan filter yang dipilih oleh handler Admin. [Frontend](../../frontend/src/features/admin/AdminHistory.jsx) · [Model Admin](../../frontend/src/features/admin/adminModel.js) · [Backend](../../src/management.js) · [Query](../../src/tickets.js)

**Bukti.** A-01 aktif dan historis tampil bersama ID berbeda tanpa aksi mutasi, dan paginasi diuji. [Pengujian Phase 10](../FINAL-TESTING.md) · [Tes kode](../../test/phase81.test.js)
