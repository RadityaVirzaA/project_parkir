# Modul 03 · Kendaraan keluar

**Aktor.** Petugas Keluar dan Sistem. Pembayaran tunai serta buka pintu dilakukan secara manual.

| Proses dan metode | Input | Proses | Output |
|---|---|---|---|
| Cari dan pilih · `GET /api/parkir/cari`, `GET /api/parkir/tiket/:ticket`, `GET /api/parkir/riwayat-tiket` | Kode atau plat aktif, UUID, atau kode riwayat dan halaman | Ambil transaksi aktif atau transaksi tertentu. Riwayat menunjukkan plat, waktu, status, dan ID untuk membedakan kode ulang. | Tiket yang akan diverifikasi atau pilihan struk selesai. |
| Estimasi · `POST /api/parkir/:id/estimasi-keluar` | ID transaksi, plat kendaraan fisik, `entry_at` saat verifikasi kode pendek | Kunci transaksi aktif, cocokkan plat dan waktu bila dikirim, gunakan tarif saat masuk dan bulatkan ke atas dengan minimum satu jam. | UUID estimasi, waktu, durasi, jam tertagih, dan biaya. Konflik jika data atau status berbeda. |
| Batalkan estimasi · `DELETE /api/parkir/:id/estimasi-keluar/:quote` | ID transaksi dan UUID estimasi | UI hanya mengizinkan sebelum tunai diterima serta tanpa pembayaran tertunda. Server memeriksa estimasi aktif dan mengosongkan kolom estimasi. | 204. Kendaraan tetap parkir dan kode tetap aktif. |
| Konfirmasi tunai · `POST /api/parkir/:id/keluar` | ID transaksi, `quote_id`, `cash_received`, kunci idempotensi | Validasi estimasi dan kecukupan uang, lalu simpan status keluar, waktu, petugas, tunai dan kembalian bersama perubahan okupansi dan log. | Transaksi selesai dan data struk. Kode aktif dilepas setelah commit. |
| Pulihkan pembayaran · GET tiket/struk atau POST checkout | ID transaksi, UUID tiket, kunci dan nominal semula | Baca UUID terpilih. Jika selesai, ambil struk. Jika aktif, coba operasi semula. Jika estimasi berubah, petugas memeriksa ulang dengan mempertahankan batas jumlah tunai yang tercatat. | Struk yang benar atau layar verifikasi ulang tanpa pembayaran otomatis. |

**Fungsi dan prosedur.** Di `ExitPage`, `submitLookup`, `verifyPlate`, `cancelQuote`, `submitPayment`, dan `checkPayment` mengatur tahapan UI. `exitVerification` dan `paymentTender` membentuk input tervalidasi. `findActiveTicket`, `findTicket`, `storePayment`, dan `recoverPayment` menghubungkan UI ke API. `lockedTicket`, `calculateFee`, dan `idempotent` memeriksa dan menyimpan proses di backend. [Frontend](../../frontend/src/features/exit/ExitPage.jsx) · [Alur API klien](../../frontend/src/lib/parking-flow.js) · [Backend](../../src/parking.js)

**Bukti.** Checkout nyata di browser, pembayaran kurang, estimasi dibatalkan, retry, dan satu log checkout. [Pengujian Phase 10](../FINAL-TESTING.md)
