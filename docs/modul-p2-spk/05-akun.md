# Modul 05 · CRUD pengguna

**Aktor.** Admin. Rute dasar `/api/admin/users`.

| Proses dan metode | Input | Proses | Output |
|---|---|---|---|
| Baca · GET | Sesi Admin | Ambil daftar ID, username, peran, dan status. | Daftar akun. UI utama menyembunyikan ID internal. |
| Tambah · POST | Username, kata sandi, dan peran | Validasi nilai, hash kata sandi, simpan akun dan log. | 201 dengan data akun yang aman ditampilkan. Duplikasi menghasilkan konflik. |
| Ubah · PATCH `/:id` | ID akun lain dan setidaknya satu dari peran, status, atau kata sandi | Kunci pelaku dan target, simpan perubahan, cabut sesi target, dan catat log. | ID akun yang diperbarui. Akun sendiri tidak dapat diubah melalui rute ini. |
| Hapus · DELETE `/:id` | ID akun lain | Kunci akun dan hapus akun tanpa referensi yang melarang. Log tindakan dalam transaksi yang sama. | 204. Akun sendiri ditolak, dan akun yang memiliki referensi terkait transaksi, log, atau permintaan parkir menghasilkan 409. |

**Fungsi dan prosedur.** `AdminPage` memakai `adminListPath` dan `adminRecordPath`. `AdminEditor.submit` memanggil `validateAdminChange` sebelum mengirim metode CRUD. `lockAdminUserChange` mengunci kedua akun dalam urutan ID, lalu `transaction` dan `audit` menjaga konsistensi. [UI Admin](../../frontend/src/features/admin/AdminEditor.jsx) · [Model Admin](../../frontend/src/features/admin/adminModel.js) · [Backend](../../src/app.js)

**Bukti.** CRUD, akun sendiri, pencabutan sesi, penghapusan dengan referensi, dan konkurensi perubahan Admin diuji. [Tes InnoDB](../../test/database.test.js)
