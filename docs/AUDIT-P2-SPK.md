# Audit CRUD Admin dan P2-SPK

**Tanggal:** 23 November 2026.
**Sumber soal:** P2-SPK Rekayasa Perangkat Lunak Paket 2 (UKK 2025/2026), halaman 2–4.
**Sumber kode:** `src/app.js`, `src/management.js`, `src/parking.js`, `database.sql`.
**Status:** audit implementasi, belum konfirmasi kriteria penilai.

## Matriks fitur

| Persyaratan | Endpoint yang ada | Status | Kekurangan |
|---|---|---|---|
| Login/Logout semua level | `POST /api/auth/login`, `POST /api/auth/logout` | Ada | Peran Petugas dibagi dua sub-role |
| CRUD User (Admin) | `GET/POST /api/admin/users`, `PATCH /api/admin/users/:id` | Parsial | Delete fisik tidak tersedia; `active=false` |
| CRUD Tarif (Admin) | `GET/POST /api/admin/tarif`, `PATCH /api/admin/tarif/:type` | Parsial | Delete fisik tidak tersedia; `active=false` |
| CRUD Area (Admin) | `GET/POST /api/admin/area`, `PATCH /api/admin/area/:id` | Parsial | Delete fisik tidak tersedia; `active=false` |
| CRUD Kendaraan (Admin) | `GET /api/admin/kendaraan`, `PATCH /api/admin/kendaraan/:id` | Belum lengkap | Tidak ada Create atau Delete oleh Admin. Create otomatis melalui Petugas Masuk |
| Log aktivitas (Admin) | `GET /api/admin/log` | Ada | Maksimal 100 data per halaman; cursor `before` |
| Transaksi Petugas | `POST /api/parkir/masuk`, estimasi keluar, `POST /api/parkir/:id/keluar` | Ada | Butuh frontend untuk interaksi |
| Cetak struk (Petugas) | `GET /api/parkir/:id/struk` | API tersedia | Pencetakan aktual belum teruji; menjadi tanggung jawab frontend |
| Rekap Owner | `GET /api/laporan/pendapatan` | Ada | Frontend laporan belum teruji |

## Temuan utama

1. **CRUD kendaraan adalah celah paling jelas.** Sistem membuat kendaraan otomatis saat pencatatan masuk oleh Petugas Masuk. Admin baru punya Read dan Update. Persyaratan P2-SPK memberi CRUD kendaraan kepada Admin.
2. **Delete tidak identik dengan nonaktifkan.** Penonaktifan (`active=false`) mencegah pemakaian master data baru dan menjaga riwayat, tetapi apakah diterima sebagai Delete harus dikonfirmasi kepada penguji.
3. **Jangan menghapus data bersejarah sembarangan.** User, tarif, kendaraan, dan area sudah direferensikan foreign key dari transaksi/log/data lain. Hard delete tanpa pemeriksaan referensi dapat gagal atau merusak histori.
4. **Tiga level vs empat role teknis.** Soal menyebut Admin, Petugas, Owner. Backend memecah level Petugas menjadi `petugas_masuk` dan `petugas_keluar` demi pemisahan tanggung jawab; jelaskan pada presentasi.
5. **Fitur cetak struk** tersedia sebagai endpoint data, bukan printer/halaman cetak. Belum bisa dinyatakan lulus secara end-to-end sebelum frontend siap.

## Tindakan yang disarankan (belum diimplementasikan)

**Prioritas 1:** Buat endpoint Admin Create Kendaraan, dengan validasi plat, jenis, duplikasi, dan audit log. Perbarui dokumentasi API dan tes.

**Prioritas 2:** Putuskan kebijakan Delete bersama penguji. Opsi aman: penghapusan fisik hanya untuk data yang belum pernah dipakai dalam transaksi/log dan tolak dengan HTTP 409 jika ada referensi; untuk data bersejarah tetap gunakan penonaktifan atau pertahankan rekamannya. Jangan gunakan cascade yang menghapus transaksi.

**Prioritas 3:** Lengkapi flowchart/pseudocode login, transaksi dan cetak struk; dokumentasi input–proses–output untuk setiap modul; debugging; evaluasi singkat. Ini diwajibkan pada halaman 3–4 P2-SPK.

**Prioritas 4:** Pastikan konfigurasi Area A kapasitas 50 dan tarif motor Rp2.000/mobil Rp5.000 disiapkan saat instalasi baru. `database.sql` saat ini hanya membuat struktur tabel, tidak menyisipkan konfigurasi tersebut.

## Batas audit dan bukti uji

- Pengujian manual sebelumnya menunjukkan dua transaksi selesai dengan total pendapatan Rp7.000 serta Area A kosong dari kapasitas 50.
- Suite pengujian pada MariaDB dilaporkan 21 lulus; Oracle MySQL 8 belum diverifikasi.
- Audit ini tidak mengubah kode backend, struktur database, data lokal, atau kontrak API.
- Hasilnya belum berarti seluruh persyaratan ujian otomatis terpenuhi.
