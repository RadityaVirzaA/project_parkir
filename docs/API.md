# Dokumentasi API Backend Parkir

Base URL: http://localhost:3000/api. JSON request memakai Content-Type: application/json. Selain health/login, kirim Authorization: Bearer TOKEN. Respons sukses dibungkus `data`. Logout, pembatalan estimasi, dan penghapusan data master mengembalikan 204 tanpa body. Waktu sesi berupa ISO UTC.

| Method | Path | Peran | Request |
|---|---|---|---|
| GET | /health | Publik | Tidak ada |
| POST | /auth/login | Publik | {"username":"admin","password":"password-anda"} |
| GET | /auth/me | Semua akun | Tidak ada |
| POST | /auth/logout | Semua akun | Tidak ada |
| GET | /area | petugas_masuk, admin | Tidak ada |
| GET | /admin/users | admin | Tidak ada |
| POST | /admin/users | admin | {"username":"masuk1","password":"password-anda","role":"petugas_masuk"} |
| PATCH | /admin/users/:id | admin | {"role":"petugas_keluar","active":true,"password":"password-baru"} (minimal satu field) |
| DELETE | /admin/users/:id | admin | ID akun pada path, tanpa body |
| GET | /admin/area | admin | Tidak ada |
| POST | /admin/area | admin | {"name":"Area A","capacity":20} |
| PATCH | /admin/area/:id | admin | {"name":"Area A","capacity":30,"active":true} (ketiganya wajib) |
| DELETE | /admin/area/:id | admin | ID area pada path, tanpa body |
| GET | /admin/log?before=123 | admin | Cursor before opsional, berisi ID log. Maksimal 100 baris per halaman |

Role: petugas_masuk, petugas_keluar, admin, owner. Admin tidak dapat mengubah akun sendiri melalui endpoint pengguna. Penonaktifan pengguna, area, dan tarif tetap memakai PATCH dengan `active: false` serta field wajib pada masing-masing endpoint.

PATCH dan DELETE akun hanya dapat diterapkan ke akun lain oleh Admin yang masih aktif saat transaksi berlangsung. Jika akun pelaku sempat lolos autentikasi tetapi kemudian dinonaktifkan, dihapus, atau berubah peran sebelum pemeriksaan di dalam transaksi, responsnya `403 FORBIDDEN`. Aturan ini menjaga setidaknya satu Admin tetap aktif, termasuk saat permintaan berjalan bersamaan. PATCH terhadap akun sendiri tetap menghasilkan `400 VALIDATION_ERROR`.

### Penghapusan User, Tarif, dan Area

DELETE hanya tersedia untuk Admin dan berhasil dengan `204` tanpa body. Parameter yang tidak valid menghasilkan `400 VALIDATION_ERROR`, data yang tidak ditemukan menghasilkan `404 NOT_FOUND`, dan data yang masih terpakai menghasilkan `409 DATA_IN_USE`. Sesi tidak valid menghasilkan `401 UNAUTHENTICATED`. Peran selain Admin atau percobaan menghapus akun sendiri menghasilkan `403 FORBIDDEN`.

| Data | Kondisi yang menghasilkan `409 DATA_IN_USE` | Log sukses |
|---|---|---|
| User | Akun tercatat sebagai petugas masuk atau keluar pada transaksi, pelaku pada log aktivitas, atau pemilik rekaman permintaan parkir | `USER_DELETE` |
| Tarif | Jenis tarif direferensikan oleh kendaraan atau transaksi parkir | `RATE_DELETE` |
| Area | Area masih terisi atau direferensikan oleh transaksi parkir | `AREA_DELETE` |

Referensi transaksi berlaku untuk status `MASUK` maupun `KELUAR`. Penghapusan User yang berhasil juga mencabut sesinya. Log pengelolaan lama yang mencatat data sebagai objek perubahan tetap tersimpan. Penghapusan dan log sukses disimpan dalam satu transaksi. Jika log gagal disimpan, penghapusan dibatalkan. Log mencatat Admin pelaku, ID atau jenis tarif, dan data sebelum dihapus tanpa hash password atau token.

## Contoh respons

Login 200:
```json
{"data":{"token":"TOKEN_HEX_64_KARAKTER","expires_at":"2026-11-23T12:00:00.000Z","user":{"id":1,"username":"admin","role":"admin"}}}
```
GET /auth/me 200:
```json
{"data":{"id":1,"username":"admin","role":"admin"}}
```
GET /health 200:
```json
{"data":{"status":"ok"}}
```
POST /admin/users 201:
```json
{"data":{"id":2,"username":"masuk1","role":"petugas_masuk","active":true}}
```
GET /admin/users 200: data berupa array objek id, username, role, active (nilai boolean database 0/1).

POST /admin/area 201:
```json
{"data":{"id":1,"name":"Area A","capacity":20,"occupied":0,"active":true}}
```
GET /admin/area: data berupa array objek area yang sama; active dari database 0/1. GET /area mengembalikan hanya area aktif dengan id,name,capacity,occupied,available.

PATCH pengguna atau area sukses 200:
```json
{"data":{"id":1}}
```
GET /admin/log 200:
```json
{"data":[{"id":"1","user_id":1,"action":"AREA_CREATE","entity_id":"1","detail":{"name":"Area A","capacity":20},"created_at":"2026-11-23T04:00:00.000Z"}],"next_before":null}
```

Pada respons log, next_before adalah ID string untuk halaman berikutnya atau null. Kirim kembali nilainya sebagai query before.

## Error

```json
{"error":{"code":"VALIDATION_ERROR","message":"capacity harus bilangan bulat positif"}}
```

| Status | Code | Arti |
|---|---|---|
| 400 | VALIDATION_ERROR / INVALID_JSON | Input salah |
| 401 | LOGIN_FAILED / UNAUTHENTICATED | Login gagal, token salah, sesi habis, atau akun nonaktif |
| 403 | FORBIDDEN | Role tidak diizinkan |
| 404 | NOT_FOUND | Endpoint atau data tidak ditemukan |
| 409 | DUPLICATE / DATA_IN_USE / CAPACITY_TOO_SMALL | Konflik data |
| 413 / 415 | INTERNAL_ERROR | Body JSON di atas 32 KB atau encoding JSON tidak didukung |
| 429 | LOGIN_THROTTLED | Batas percobaan masuk alamat koneksi tercapai. Ikuti header `Retry-After` sebelum mencoba kembali. |
| 500 | INTERNAL_ERROR | Penyimpanan/layanan gagal; jangan menganggap operasi pasti belum terjadi |
| 503 | DATABASE_UNAVAILABLE | Pemeriksaan koneksi database pada `GET /health` gagal. |

Frontend harus menghapus token setelah logout/401, membatasi tampilan menu sesuai role, dan tetap mengandalkan validasi server.

## Parkir, tarif, kendaraan, dan laporan

Kolom Request berisi JSON kecuali parameter path/query yang disebutkan. Dua endpoint bertanda **Kunci** mewajibkan header Idempotency-Key. Angka biaya dinyatakan dalam rupiah.

| Method | Path | Peran | Request |
|---|---|---|---|
| GET | /parkir/jenis | petugas_masuk | Tanpa body. Jenis yang memiliki tarif aktif |
| POST | /parkir/masuk | petugas_masuk | **Kunci** dan {"plate":"B 1234 CD","vehicle_type":"motor","area_id":1} |
| GET | /parkir/cari | petugas_keluar | Tepat satu query `code` atau `plate`. Mengambil transaksi aktif. |
| GET | /parkir/riwayat-tiket | petugas_masuk, petugas_keluar | Query `code` wajib, `page` dan `limit` opsional. |
| GET | /parkir/tiket/:ticket | petugas_masuk, petugas_keluar | Nomor tiket pada path, tanpa body |
| POST | /parkir/:id/estimasi-keluar | petugas_keluar | {"plate":"B 1234 CD"} dari kendaraan fisik. `entry_at` opsional, kirim saat mengonfirmasi pencarian kode pendek. |
| DELETE | /parkir/:id/estimasi-keluar/:quote | petugas_keluar | ID estimasi yang hendak dibatalkan, tanpa body |
| POST | /parkir/:id/keluar | petugas_keluar | **Kunci** dan {"quote_id":"UUID-estimasi","cash_received":5000} |
| GET | /parkir/:id/struk | petugas_keluar | ID transaksi, tanpa body |
| GET | /admin/tarif | admin | Tanpa body |
| POST | /admin/tarif | admin | {"vehicle_type":"motor","hourly_rate":2000} |
| PATCH | /admin/tarif/:type | admin | {"hourly_rate":2500,"active":true} (keduanya wajib) |
| DELETE | /admin/tarif/:type | admin | Jenis tarif pada path, dipangkas dan dinormalisasi ke huruf kecil, tanpa body |
| GET | /admin/kendaraan | admin | Query opsional plate, page, limit. Pencarian plat persis setelah normalisasi |
| POST | /admin/kendaraan | admin | {"plate":"B 1234 CD","vehicle_type":"motor"} (keduanya wajib) |
| PATCH | /admin/kendaraan/:id | admin | {"plate":"B1234CE","vehicle_type":"motor"} (minimal satu field) |
| DELETE | /admin/kendaraan/:id | admin | ID kendaraan pada path, tanpa body |
| GET | /admin/riwayat | admin | Opsional `plate` atau `code`, `status` (MASUK/KELUAR), `page` dan `limit`. |
| GET | /laporan/pendapatan | owner | Query mulai dan akhir, keduanya YYYY-MM-DD. Query opsional page dan limit |

Path :ticket memakai nomor tiket UUID, sedangkan :id memakai ID numerik. Waktu API berbentuk ISO UTC. Tanggal laporan menggunakan WIB (Asia/Jakarta), dengan kedua tanggal termasuk dalam rentang. Filter memakai exit_at, yaitu waktu server ketika transaksi keluar disimpan. Biaya memakai quoted_at. Halaman dimulai dari 1, limit default 50 dan maksimum 100. Gunakan total_revenue dari server untuk seluruh rentang, termasuk transaksi di luar halaman saat ini.

## Kode tiket dan pencarian Phase 8.1

- Transaksi baru menyimpan `ticket_code` dengan prefiks tetap satu hingga delapan huruf dan dua digit `01` hingga kapasitas tiap area. Jika Area A dan Area B masing-masing berkapasitas 25, keduanya memakai rentang `A-01`–`A-25` dan `B-01`–`B-25` secara independen. Pelunasan melepaskan kode pada area transaksi. `ticket` (UUID) dan `id` tetap menjadi identitas permanen. `ticket_code` untuk transaksi sebelum migrasi bernilai `null`, termasuk pada percobaan ulang dengan kunci lama.
- `GET /parkir/cari?code=A-01` dan `GET /parkir/cari?plate=B%201234%20CD` mengembalikan satu objek tiket aktif. Kode dinormalisasi ke huruf kapital dan plat mengikuti aturan normalisasi proyek. Hasil kosong mengembalikan `404 ACTIVE_TICKET_NOT_FOUND`. Pencarian aktif tidak memilih riwayat lama.
- Setelah pencarian kode pendek, petugas mencocokkan waktu masuk dengan tiket dan memverifikasi plat fisik sebelum estimasi. Jika `entry_at` dikirim, server memeriksa waktu itu pada ID transaksi yang dikunci. Waktu berbeda menghasilkan `409 ENTRY_TIME_MISMATCH`. Ketika penyimpanan pembayaran perlu diperiksa ulang, gunakan UUID tiket yang sudah dipilih. Kode pendek dapat dipakai lagi oleh kendaraan berikutnya.
- `GET /parkir/riwayat-tiket?code=A-01&page=1&limit=25` menampilkan objek tiket yang cocok, termasuk transaksi aktif dan selesai, dalam respons `{data,count,page,limit}`. Pilih baris dengan memeriksa plat, waktu, dan status. Untuk membaca struk gunakan `GET /parkir/:id/struk` dengan ID transaksi terpilih. UUID dari tiket lama masih dapat dibuka langsung lewat `GET /parkir/tiket/:ticket`.
- `GET /admin/riwayat` hanya untuk Admin. Filter plat memakai kecocokan persis. Kode bisa mengembalikan beberapa baris. Respons `{data,count,page,limit}` memuat `id,ticket_code,plate,vehicle_type,area_name,entry_at,exit_at,status,fee`. Kedua daftar riwayat diurutkan berdasarkan `entry_at` dan `id` terbaru. Daftar tidak menawarkan perubahan transaksi.
- Objek tiket, struk, dan setiap transaksi pada rekap Owner menyertakan `ticket_code`. Respons area menyertakan `ticket_prefix`. Tambah atau ubah kapasitas area menerima 1–99. Pengurangan di bawah nomor aktif menghasilkan `409 TICKET_NUMBER_IN_USE`. Pengurangan di bawah keterisian tetap menghasilkan `409 CAPACITY_TOO_SMALL`. Konfigurasi lama di atas 99 perlu ditinjau sebelum migrasi. Endpoint masuk mengembalikan `409 AREA_CAPACITY_UNSUPPORTED` jika konfigurasi seperti itu masih ada.

Contoh POST /parkir/masuk (201), serta bentuk GET tiket (200) sebelum estimasi:

    {"data":{"id":8,"ticket":"f7aaa2e4-b6fd-406c-a6df-3b9533ccee04","ticket_code":"A-08","plate":"B1234CD","vehicle_type":"motor","area_id":1,"area_name":"Area A","entry_at":"2026-11-23T16:30:00.000Z","hourly_rate":2000,"status":"MASUK","quoted_at":null,"exit_at":null,"duration_seconds":null,"billed_hours":null,"fee":null,"cash_received":null,"change_due":null}}

Contoh POST /parkir/8/estimasi-keluar (200):

    {"data":{"quote_id":"4a3b701f-2dd7-4c69-b86e-44d161c99cae","quoted_at":"2026-11-23T17:45:00.000Z","duration_seconds":4500,"billed_hours":2,"fee":4000}}

Pembatalan estimasi berhasil (204) tanpa body. Pembatalan ulang saat belum ada estimasi juga menghasilkan 204. Jika ID estimasi sudah berganti, sistem mengembalikan QUOTE_CHANGED. GET tiket saat estimasi aktif mengisi quoted_at, duration_seconds, billed_hours, dan fee. POST estimasi dapat dipanggil lagi dengan plat fisik yang sama untuk mendapatkan quote_id dan nominal yang sudah disimpan.

Contoh POST /parkir/8/keluar (200) dan GET /parkir/8/struk (200):

    {"data":{"id":8,"ticket":"f7aaa2e4-b6fd-406c-a6df-3b9533ccee04","ticket_code":"A-08","plate":"B1234CD","vehicle_type":"motor","area_id":1,"area_name":"Area A","entry_at":"2026-11-23T16:30:00.000Z","hourly_rate":2000,"status":"KELUAR","quoted_at":"2026-11-23T17:45:00.000Z","exit_at":"2026-11-23T17:48:00.000Z","duration_seconds":"4500","billed_hours":2,"fee":"4000","cash_received":"5000","change_due":"1000"}}

Pada objek tiket dan struk, duration_seconds, fee, cash_received, dan change_due dikirim sebagai string desimal atau null. Objek estimasi memakai angka untuk fee dan duration_seconds.

Contoh respons admin dan jenis kendaraan:

    GET jenis 200: {"data":[{"vehicle_type":"motor"}]}
    POST tarif 201: {"data":{"vehicle_type":"motor","hourly_rate":2000,"active":true}}
    GET tarif 200: {"data":[{"vehicle_type":"motor","hourly_rate":2000,"active":1}]}
    PATCH tarif 200: {"data":{"vehicle_type":"motor","hourly_rate":2500,"active":true}}
    GET kendaraan 200: {"data":[{"id":1,"plate":"B1234CD","vehicle_type":"motor"}],"page":1,"limit":50}
    POST kendaraan 201: {"data":{"id":1,"plate":"B1234CD","vehicle_type":"motor"}}
    PATCH kendaraan 200: {"data":{"id":1,"plate":"B1234CE","vehicle_type":"motor"}}

POST menghapus spasi dan mengubah plat ke huruf besar. Hasil normalisasi harus berisi 3–12 huruf ASCII atau angka. `vehicle_type` dinormalisasi dengan memangkas spasi di awal dan akhir serta mengubahnya ke huruf kecil. Jenis kendaraan harus memiliki tarif aktif. Input yang salah atau tidak lengkap menghasilkan `400 VALIDATION_ERROR`. Plat yang sudah terdaftar menghasilkan `409 DUPLICATE`, dan jenis tanpa tarif aktif menghasilkan `409 RATE_UNAVAILABLE`.

DELETE berhasil dengan `204` tanpa body untuk kendaraan yang belum pernah memiliki transaksi. Jika kendaraan memiliki transaksi berstatus `MASUK` atau `KELUAR`, responsnya `409 DATA_IN_USE`. ID yang tidak valid menghasilkan `400 VALIDATION_ERROR` dan ID yang tidak ditemukan menghasilkan `404 NOT_FOUND`.

Pembuatan dan penghapusan yang berhasil tercatat pada log Admin sebagai `VEHICLE_CREATE` dan `VEHICLE_DELETE`. Log memuat ID akun Admin, ID kendaraan, plat, dan jenis kendaraan. Semua endpoint Admin kendaraan mengembalikan `401` jika sesi tidak valid dan `403` jika peran akun selain Admin.

Contoh GET /laporan/pendapatan?mulai=2026-11-24&akhir=2026-11-24 (200):

    {"data":{"mulai":"2026-11-24","akhir":"2026-11-24","timezone":"Asia/Jakarta","page":1,"limit":50,"count":1,"total_revenue":"4000","transactions":[{"id":8,"ticket":"f7aaa2e4-b6fd-406c-a6df-3b9533ccee04","ticket_code":"A-08","plate":"B1234CD","vehicle_type":"motor","area_id":1,"area_name":"Area A","entry_at":"2026-11-23T16:30:00.000Z","exit_at":"2026-11-23T17:48:00.000Z","fee":"4000"}]}}

### Integrasi tombol dan retry

1. **Masuk.** Ambil area aktif dan jenis kendaraan. Buat UUID sebagai kunci ketika petugas mulai satu pencatatan masuk. Pertahankan kunci dan payload bila respons terputus, lalu kirim kembali untuk mengambil hasil operasi lama. Cetak tiket setelah 201. Cetak ulang lewat GET tiket.
2. **Verifikasi keluar.** Cari tiket aktif lewat kode pendek atau plat. UUID lama tetap dapat dipakai. Cocokkan waktu masuk saat mencari kode dan kirim plat fisik ke POST estimasi. Tampilkan fee, lalu simpan quote_id selama proses pembayaran. Untuk tiket KELUAR, ambil struk berdasarkan ID dari UUID atau pilihan eksplisit di riwayat.
3. **Bayar atau batal.** Setelah menerima tunai, konfirmasi quote_id dan cash_received dengan UUID baru. Jika kurang, terima kekurangan sesuai proses fisik lalu kirim total tunai dengan kunci baru. Jika proses dibatalkan sebelum uang diterima, panggil DELETE estimasi. POST estimasi berikutnya menghitung ulang biaya. Tiket tetap aktif sampai pelunasan tersimpan.
4. **Respons keluar tidak pasti.** Pertahankan quote_id, nominal, dan kunci. Cek GET tiket. Jika KELUAR, ambil struk. Jika MASUK, ulangi POST konfirmasi dengan payload dan kunci yang sama. Jangan menerima uang lagi. Setelah berhasil, cetak struk dan buka pintu secara manual. Menonaktifkan tombol selama request membantu mencegah klik ganda.
5. Kunci berlaku per akun dan operasi. Panjang 8–100 karakter dengan huruf, angka, garis bawah, atau tanda hubung. Pengulangan sukses dengan input yang sama mengembalikan respons awal, bahkan jika status tiket sudah berubah. Input berbeda dengan kunci yang sudah berhasil menghasilkan 409. Operasi yang gagal sebelum commit tidak menyimpan keberhasilan.

Pada respons log, `next_before` adalah ID string untuk halaman berikutnya atau `null`. Kirim kembali nilainya sebagai query `before`.

## Error khusus parkir

Semua error memakai objek error berisi code dan message seperti contoh sebelumnya.

| Status | Code | Tindakan frontend |
|---|---|---|
| 409 | RATE_UNAVAILABLE | Pilih jenis dengan tarif aktif |
| 409 | AREA_UNAVAILABLE / AREA_FULL | Muat ulang area dan pilih area lain |
| 409 | ALREADY_PARKED | Tolak pencatatan ganda atau koreksi kendaraan aktif |
| 409 | VEHICLE_TYPE_MISMATCH | Periksa ulang jenis kendaraan yang dimasukkan |
| 409 | PLATE_MISMATCH | Verifikasi ulang plat fisik dan tiket |
| 409 | ALREADY_EXITED | Ambil struk transaksi lama |
| 409 | QUOTE_CHANGED | Cek status tiket. Jika masih MASUK, cek estimasi aktif sebelum memproses pembayaran |
| 409 | INSUFFICIENT_CASH | Tampilkan biaya yang sama dan minta pelunasan |
| 409 | NOT_PAID | Struk tersedia setelah pelunasan |
| 409 | IDEMPOTENCY_CONFLICT | Jangan mengganti payload pada operasi lama yang sudah disimpan |
