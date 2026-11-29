# Modul 06 · CRUD tarif parkir

**Aktor.** Admin. Rute dasar `/api/admin/tarif`.

| Proses dan metode | Input | Proses | Output |
|---|---|---|---|
| Baca · GET | Sesi Admin | Baca tarif dan status berdasarkan jenis kendaraan. | Daftar tarif. |
| Tambah · POST | `vehicle_type`, `hourly_rate` | Normalisasi jenis, validasi nominal rupiah bulat positif, lalu simpan tarif dan log. | 201 dengan jenis, tarif, dan status aktif. |
| Ubah · PATCH `/:type` | Jenis pada path, tarif per jam, status aktif | Kunci tarif dan ubah nilai atau status. Riwayat memakai snapshot saat masuk. | Data tarif baru, dengan jenis yang sama. |
| Hapus · DELETE `/:type` | Jenis pada path | Tolak jika kendaraan atau transaksi merujuk tarif. Catat penghapusan saat berhasil. | 204 atau konflik referensi. |

**Fungsi dan prosedur.** `AdminEditor.submit` memanggil `validateAdminChange` yang memakai `rateBody`. Handler di `registerManagement` memakai `vehicleType`, `positiveInt`, `transaction`, dan `audit`. [Model Admin](../../frontend/src/features/admin/adminModel.js) · [Backend tarif](../../src/management.js)

**Bukti.** CRUD tarif dan pengujian perubahan tarif setelah kendaraan masuk, dengan tagihan tetap memakai snapshot. [Tes InnoDB](../../test/database.test.js)
