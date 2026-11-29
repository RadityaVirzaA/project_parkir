# Modul 08 · CRUD kendaraan

**Aktor.** Admin. Rute dasar `/api/admin/kendaraan`.

| Proses dan metode | Input | Proses | Output |
|---|---|---|---|
| Baca · GET | Opsional plat persis, halaman, dan batas jumlah | Normalisasi filter plat. Ambil daftar dengan ID terbaru dahulu dan batas jumlah. | Kendaraan, halaman, dan jumlah maksimum baris per halaman. |
| Tambah · POST | Plat dan jenis | Normalisasi plat, validasi jenis bertarif aktif, simpan master dan log. | 201 dengan identitas kendaraan. |
| Ubah · PATCH `/:id` | ID, plat atau jenis yang baru | Validasi jenis jika dikirim, kunci kendaraan, tolak kendaraan aktif, simpan koreksi tanpa mengubah snapshot transaksi lampau. | Data master terbaru atau konflik. |
| Hapus · DELETE `/:id` | ID kendaraan | Kunci kendaraan dan periksa keberadaan transaksi apa pun sebelum hapus. | 204 hanya bila tidak ada riwayat. Kendaraan bersejarah menghasilkan 409. |

**Fungsi dan prosedur.** `AdminPage` memanggil `adminListPath` dan `AdminEditor.submit` menggunakan `vehicleBody` lewat `validateAdminChange`. Backend memakai `plateNumber`, `requireActiveRate`, `pagination`, `transaction`, dan `audit`. [Model Admin](../../frontend/src/features/admin/adminModel.js) · [Backend kendaraan](../../src/management.js)

**Bukti.** CRUD, normalisasi, filter, paginasi, koreksi kendaraan, dan larangan hapus riwayat diuji. [Tes InnoDB](../../test/database.test.js) · [Tes frontend](../../frontend/test/admin.test.js)
