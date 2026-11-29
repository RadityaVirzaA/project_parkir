# Modul 02 · Kendaraan masuk

**Aktor.** Petugas Masuk dan Sistem.

| Proses dan metode | Input | Proses | Output |
|---|---|---|---|
| Muat referensi · `GET /api/parkir/jenis` dan `GET /api/area` | Sesi Petugas Masuk | Ambil jenis bertarif aktif serta area aktif beserta kapasitas dan keterisian. | Pilihan form dan jumlah tempat tersedia. |
| Terbitkan tiket · `POST /api/parkir/masuk` | `plate`, `vehicle_type`, `area_id`, header `Idempotency-Key` | Normalisasi plat. Validasi tarif, kendaraan, dan area. Kunci area, tolak parkir ganda, pilih kode bebas terendah. Simpan kendaraan baru bila diperlukan, transaksi, keterisian, dan log secara atomik. | 201 dengan ID transaksi, UUID, kode, waktu dan data tiket. Input atau konflik menampilkan galat. |
| Pulihkan penerbitan · `POST /api/parkir/masuk` | Kunci dan payload yang sama | Saat respons tidak pasti, gunakan permintaan tersimpan. Server mengembalikan hasil sebelumnya atau melakukan satu penyimpanan jika belum ada. | Tiket transaksi yang sama tanpa penambahan keterisian kedua. |
| Lanjut ke kendaraan berikutnya | Tombol **Catat kendaraan berikutnya** | Bersihkan hasil dan segarkan data kapasitas. | Form siap dengan sesi petugas yang sama. |

**Fungsi dan prosedur.** Di `EntrancePage`, `submitEntry` memeriksa formulir, `saveEntry` memanggil `storeEntry(api, operation)` dan menangani retry, lalu `beginNext` membuka input baru. `registerParking` memasang handler masuk, `plateNumber` memvalidasi dan menormalkan plat, `allocateTicketCode` mencari kode bebas, dan `idempotent` membungkus penulisan dalam transaksi. [Frontend](../../frontend/src/features/entrance/EntrancePage.jsx) · [API parkir](../../src/parking.js) · [Kode tiket](../../src/tickets.js)

**Bukti.** Penerbitan nyata di browser, rollback, masuk serentak, area penuh, dan A-01–A-50. [Pengujian Phase 10](../FINAL-TESTING.md) · [Regresi kode](../../test/phase81.test.js)
