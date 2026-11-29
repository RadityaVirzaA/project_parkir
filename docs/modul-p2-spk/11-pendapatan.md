# Modul 11 · Rekap pendapatan Owner

**Aktor.** Owner.

| Proses dan metode | Input | Proses | Output |
|---|---|---|---|
| Rekap dan halaman · `GET /api/laporan/pendapatan` | `mulai`, `akhir`, halaman dan batas opsional | Validasi tanggal kalender. Konversi awal hari WIB ke UTC, gunakan batas akhir hari berikutnya yang eksklusif. Hitung transaksi `KELUAR` berdasarkan `exit_at` serta jumlah rupiah untuk seluruh rentang. | Total dan jumlah, zona waktu, serta transaksi pada halaman yang diminta. |
| Grafik harian · GET halaman tambahan bila perlu | Rentang terbukti valid dan ringkasan API | Ambil seluruh halaman terkait. Kelompokkan tanggal keluar WIB. Periksa jumlah, keunikan ID, dan total menggunakan nilai rupiah presisi penuh. | Grafik jika rekonsiliasi berhasil. Total dan tabel masih tersedia jika grafik tidak bisa dibentuk. |
| Rentang kosong atau salah | Filter tanpa transaksi atau tidak valid | API mengembalikan total nol untuk rentang valid kosong. Klien dan backend memeriksa urutan tanggal. | Pesan kosong atau validasi pada kolom yang relevan. |

**Fungsi dan prosedur.** `OwnerPage.submit` memanggil `validateReportRange`. `loadReport` memeriksa bentuk respons. `loadDailyRevenue` memverifikasi dan menggabungkan halaman. Di backend, `reportRange` membentuk batas waktu, dan handler menggunakan `pagination` serta `transaction` saat membaca. [Frontend](../../frontend/src/features/owner/OwnerPage.jsx) · [Rekonsiliasi](../../frontend/src/features/owner/report.js) · [Backend](../../src/management.js)

**Bukti.** Edge dan MySQL mencocokkan 52 transaksi pada dua halaman dengan Rp104.000, dua nilai harian WIB, dan keadaan kosong. [Pengujian Phase 10](../FINAL-TESTING.md)
