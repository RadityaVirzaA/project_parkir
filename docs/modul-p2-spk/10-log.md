# Modul 10 · Log aktivitas

**Aktor.** Admin untuk melihat log. Sistem mencatat aksi bisnis yang diaudit.

| Proses dan metode | Input | Proses | Output |
|---|---|---|---|
| Catat perubahan · prosedur internal | Akun pelaku, kode aksi, identitas objek, dan detail | Selama mutasi terkait, fungsi `audit` menulis JSON detail di dalam transaksi yang sama. | Log dan mutasi tersimpan bersama atau keduanya dibatalkan. |
| Baca log · `GET /api/admin/log` | Sesi Admin dan cursor `before` opsional | Ambil paling banyak 100 baris dengan ID di bawah cursor, terbaru lebih dulu. UI mencari nama akun pelaku dari daftar pengguna dan membatasi rincian yang dirender. | Waktu WIB, aktor, aksi, rincian, dan cursor lanjutan atau `null`. |
| Lanjutkan daftar · GET dengan cursor | `next_before` dari respons terakhir | Gunakan cursor sebagai string dan tambahkan hasil ke daftar. | Riwayat log lanjutan tanpa konversi ID ke angka JavaScript. |

**Fungsi dan prosedur.** `audit(connection, userId, action, entityId, detail)` mencatat perubahan. `ActivityLog` memakai `nextLogPath`, dan `detailEntries` menyaring atribut yang dirender. [Audit SQL](../../src/core.js) · [Backend log](../../src/app.js) · [Frontend](../../frontend/src/features/admin/ActivityLog.jsx)

**Bukti.** Audit SQL atomik, rollback, dan paginasi cursor diperiksa. [Tes InnoDB](../../test/database.test.js) · [Tes frontend](../../frontend/test/admin.test.js)
