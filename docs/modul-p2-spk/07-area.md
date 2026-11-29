# Modul 07 · CRUD area parkir

**Aktor.** Admin. Rute dasar `/api/admin/area`.

| Proses dan metode | Input | Proses | Output |
|---|---|---|---|
| Baca · GET | Sesi Admin | Ambil area, nama, prefiks, kapasitas, keterisian, dan status aktif. | Daftar area. |
| Tambah · POST | Nama dan kapasitas | Validasi kapasitas 1–99. Simpan area, tetapkan prefiks yang tersedia, dan tulis log. | 201 dengan area baru dan keterisian nol. |
| Ubah · PATCH `/:id` | ID, nama, kapasitas, status aktif | Kunci area, cegah kapasitas turun di bawah keterisian atau nomor aktif yang lebih tinggi. Pertahankan prefiks. | ID area yang diubah atau konflik kapasitas. |
| Hapus · DELETE `/:id` | ID area | Kunci area dan tolak area yang terisi atau masih memiliki referensi. | 204 atau konflik referensi. |

**Fungsi dan prosedur.** `AdminEditor.submit` memakai `validateAdminChange` dan `areaBody`. Backend memakai `areaCapacity`, `assignAreaPrefix`, `transaction`, dan `audit`. [Model Admin](../../frontend/src/features/admin/adminModel.js) · [Backend area](../../src/app.js) · [Prefiks](../../src/tickets.js)

**Bukti.** CRUD area, kapasitas, konkurensi, dan penolakan perubahan kapasitas yang masih dipakai kode tiket. [Tes InnoDB](../../test/database.test.js) · [Tes kode](../../test/phase81.test.js)
