# ERD Backend Aplikasi Parkir

## Sumber dan cakupan

ERD dibuat dari berkas [`database.sql`](../database.sql) pada repository ini, **bukan menyalin diagram contoh soal**. Buka [`ERD.drawio`](ERD.drawio) di [diagrams.net](https://app.diagrams.net/) untuk mengedit. Diagram berisi dua halaman: **Relasi - Overview** (kardinalitas dan arah hubungan) dan **Detail - Semua Kolom** (seluruh kolom, tipe data, serta penanda kunci). Kode backend, `database.sql`, dan data database lokal tidak diubah oleh pembuatan dokumentasi ini.

**Legenda:** PK = primary key (kunci utama); FK = foreign key (kunci tamu); UQ = unique; PK* = bagian dari primary key gabungan. Kardinalitas `1 — 0..N` menunjukkan satu baris induk bisa direferensikan nol atau banyak baris anak. Untuk hubungan `entry_by` dan `exit_by`, keduanya berasal dari tabel `users` tetapi melaksanakan fungsi berbeda. `exit_by` boleh NULL sebelum pembayaran selesai.

## Fungsi setiap tabel

| Tabel | Primary key | Fungsi utama |
|---|---|---|
| `users` | `id` | Akun Admin, Petugas Masuk, Petugas Keluar, Owner; username unik, hash password, role, status aktif |
| `sessions` | `token_hash` | Sesi login dengan token yang disimpan dalam bentuk hash, pemilik sesi, dan waktu kedaluwarsa |
| `parking_areas` | `id` | Nama area, kapasitas, jumlah terisi, status aktif |
| `activity_logs` | `id` | Catatan tindakan pengguna dan rincian aktivitas dalam kolom JSON |
| `rates` | `vehicle_type` | Tarif parkir per jam berdasarkan jenis kendaraan (misalnya motor/mobil) |
| `vehicles` | `id` | Kendaraan berdasarkan plat unik dan jenis kendaraan |
| `parking_transactions` | `id` | Riwayat kendaraan masuk/keluar, tiket, petugas, durasi, tarif historis, estimasi, tunai, dan kembalian |
| `parking_requests` | (`user_id`, `operation`, `request_key`) | Rekam permintaan idempotensi untuk mencegah efek ganda saat permintaan masuk/keluar diulang |

## Relasi foreign key (sembilan hubungan)

| Induk | Anak | Kolom di anak | Keterangan |
|---|---|---|---|
| `users.id` | `sessions` | `user_id` | 1 ke 0..N; `ON DELETE CASCADE` |
| `users.id` | `activity_logs` | `user_id` | 1 ke 0..N |
| `users.id` | `parking_requests` | `user_id` | 1 ke 0..N; juga komponen PK gabungan |
| `rates.vehicle_type` | `vehicles` | `vehicle_type` | 1 ke 0..N |
| `rates.vehicle_type` | `parking_transactions` | `vehicle_type` | 1 ke 0..N |
| `vehicles.id` | `parking_transactions` | `vehicle_id` | 1 ke 0..N dalam sejarah; maksimum satu transaksi aktif per kendaraan |
| `parking_areas.id` | `parking_transactions` | `area_id` | 1 ke 0..N |
| `users.id` | `parking_transactions` | `entry_by` | 1 ke 0..N; petugas masuk |
| `users.id` | `parking_transactions` | `exit_by` | 1 ke 0..N; petugas keluar, nullable |

**Penting:** `parking_transactions.plate`, `area_name`, dan `hourly_rate` adalah snapshot yang disimpan ketika transaksi dibuat. Tidak ada foreign key dari `plate` ke `vehicles.plate` maupun dari `area_name` ke `parking_areas.name`. Perbedaan ini disengaja agar histori tetap merekam nilai pada waktu masuk.

## Aturan integritas yang relevan

- `parking_areas`: `capacity > 0` dan `occupied <= capacity`. Kapasitas aktual **Area A = 50** adalah data yang telah diubah melalui API pada database lokal, **bukan nilai default yang ditanam dalam `database.sql`**. Berkas skema hanya membuat struktur tabel, tidak melakukan INSERT area atau tarif.
- `rates`: `hourly_rate > 0`.
- `parking_transactions`: `status` `MASUK` atau `KELUAR`; estimasi `quote_id/quoted_at/duration_seconds/billed_hours/fee` harus konsisten menurut CHECK; pada status `KELUAR` data pelunasan lengkap, `cash_received >= fee`, dan `cash_received = fee + change_due`.
- `parking_transactions.active_vehicle_id` adalah kolom GENERATED yang berisi `vehicle_id` hanya selama status `MASUK`, dan NULL setelah `KELUAR`. Indeks unik `one_active_vehicle` mencegah dua transaksi aktif untuk kendaraan yang sama.
- `parking_requests`: kunci gabungan membatasi satu hasil per pengguna, operasi, dan kunci permintaan. Ini membantu retry aman.
- Kolom `active` pada master data menunjukkan penonaktifan; bukan penghapusan fisik.

## Hubungan dengan skema dan persyaratan P2-SPK

Dokumen P2-SPK menampilkan **enam tabel contoh**: kendaraan, transaksi, tarif, user, area parkir, dan log aktivitas. Implementasi backend mempertahankan keenam konsep itu dengan nama tabel/kolom yang disesuaikan, serta menambah `sessions` dan `parking_requests` sehingga menjadi **delapan tabel**. Tabel tambahan membantu manajemen sesi dan pencegahan pencatatan/pembayaran ganda.

Perbedaan lain yang perlu dicatat saat presentasi:

1. P2-SPK menyebut **tiga level pengguna**: Admin, Petugas, dan Owner. Backend memakai empat role akun (`admin`, `petugas_masuk`, `petugas_keluar`, `owner`). Dua role petugas memisahkan tugas operasional dalam **satu level Petugas**; Pengendara dan Sistem pada swimlane bukan akun login.
2. Skema contoh menyertakan atribut detail kendaraan seperti warna dan pemilik, sedangkan skema yang berjalan menyimpan plat dan jenis kendaraan. **Kesesuaian atribut dengan gambar soal perlu dikonfirmasi guru/penguji**; jangan klaim otomatis identik.
3. Dokumen P2-SPK mensyaratkan CRUD User/Tarif/Area/Kendaraan. Backend memakai penonaktifan untuk sejumlah master data dan koreksi kendaraan lewat Admin. **Ini masih harus dievaluasi terhadap definisi CRUD penguji**, bukan dianggap selesai hanya karena ERD sudah ada.
4. Selain ERD, P2-SPK juga meminta diagram atau pseudocode login, transaksi, cetak struk; dokumentasi input–proses–output tiap modul; catatan debugging; dan laporan evaluasi singkat. Berkas ERD ini **hanya memenuhi bagian desain database** dari berkas tersebut.

## Cara memeriksa

1. Buka `docs/ERD.drawio` di diagrams.net (File → Open From → Device setelah mengunduh dari GitHub).
2. Periksa halaman **Relasi - Overview** untuk sembilan garis FK.
3. Periksa halaman **Detail - Semua Kolom** untuk delapan tabel, tipe data, PK/FK/unique. Jika tabel berubah di `database.sql`, revisi ERD secara bersamaan.
4. Cocokkan area/tarif yang ditampilkan aplikasi dengan isi database **saat berjalan**, sebab `database.sql` tidak mengisi data awal itu.
