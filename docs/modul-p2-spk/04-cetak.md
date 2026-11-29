# Modul 04 · Cetak tiket dan struk

**Aktor.** Petugas Masuk mencetak tiket. Petugas Keluar mencetak struk setelah pelunasan atau dari riwayat.

| Proses dan metode | Input | Proses | Output |
|---|---|---|---|
| Cetak tiket baru | Hasil transaksi masuk yang sudah dikonfirmasi | Tampilkan kode/ID, plat, jenis, area, waktu masuk WIB, dan tarif, lalu jalankan `window.print()`. | Tiket masuk untuk pengendara. |
| Cetak ulang tiket · GET tiket/riwayat | UUID tiket lama atau pilihan transaksi pada riwayat kode pendek | Ambil rekaman asal dan gunakan templat tiket yang sama. | Salinan tiket dengan data historis tanpa mutasi. |
| Cetak struk baru | Hasil checkout atau pemulihan yang telah dikonfirmasi | Tampilkan waktu masuk dan keluar WIB, durasi, biaya, tunai, dan kembalian dengan identitas transaksi. | Struk parkir satu halaman pada pratinjau yang diuji. |
| Cetak ulang struk · `GET /api/parkir/:id/struk` | ID transaksi berstatus `KELUAR` | Baca hasil tersimpan, validasi identitas dan status, tampilkan struk, lalu panggil dialog cetak browser. | Salinan struk tanpa pembayaran, perubahan okupansi, atau instruksi buka pintu untuk cetak ulang historis. Status aktif ditolak oleh API struk. |

**Fungsi dan prosedur.** `TicketPaper({ ticket, receipt })` membentuk isi. `ticketReference` memilih kode pendek atau ID tiket lama. `formatDateTime` dan `formatRupiah` menyiapkan nilai tampilan. `fetchReceipt(api, ticket)` memastikan ID dan UUID respons sesuai dengan transaksi sebelum cetak. CSS print menyembunyikan navigasi dan tombol. [Templat](../../frontend/src/components/TicketPaper.jsx) · [Gaya cetak](../../frontend/src/components/ticket-paper.css) · [Alur API klien](../../frontend/src/lib/parking-flow.js) · [Backend](../../src/parking.js)

**Bukti.** PDF monokrom satu halaman ditinjau di Edge. Printer fisik belum diuji. [Pengujian Phase 10](../FINAL-TESTING.md#integrasi-react-express-dan-mysql-asli)
