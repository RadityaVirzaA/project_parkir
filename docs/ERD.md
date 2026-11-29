# ERD RUANG.

[Berkas Draw.io](ERD.drawio) memiliki dua halaman. **Relasi Crow’s Foot** menampilkan kedelapan tabel dan sembilan foreign key untuk presentasi. **Struktur Fisik** memuat seluruh kolom, tipe MySQL, kunci, dan kolom yang boleh bernilai `NULL`. Tersedia [PNG relasi](ERD.png) dan [PNG struktur fisik](ERD-DETAIL.png).

## Entitas

| Tabel | Primary key | Fungsi |
|---|---|---|
| `users` | `id` | Akun Admin, Petugas Masuk, Petugas Keluar, dan Owner. Menyimpan username unik, hash password, peran, dan status aktif. |
| `sessions` | `token_hash` | Sesi login beserta akun pemilik dan waktu kedaluwarsa. Logout menghapus sesi. |
| `activity_logs` | `id` | Jejak tindakan pengguna, waktu, identitas objek yang dicatat, dan detail JSON. |
| `parking_requests` | `(user_id, operation, request_key)` | Menyimpan hash payload dan hasil operasi masuk atau keluar agar percobaan ulang dengan kunci dan payload yang sama memakai hasil tersimpan. |
| `parking_areas` | `id` | Nama, prefiks kode tiket, kapasitas, jumlah kendaraan yang sedang parkir, dan status aktif area. |
| `rates` | `vehicle_type` | Tarif per jam untuk setiap jenis kendaraan, beserta status aktif tarif. |
| `vehicles` | `id` | Identitas kendaraan yang dipakai lintas kunjungan. Plat saat ini unik dan jenis kendaraan merujuk pada tarif. |
| `parking_transactions` | `id` | Satu kunjungan kendaraan sejak masuk sampai pelunasan. Menyimpan identitas tiket, petugas, data saat masuk, estimasi, dan pembayaran. |

Pengendara dan Sistem adalah aktor swimlane. Empat peran akun tetap disimpan dalam satu tabel `users`. Parkir dan pembayaran dilakukan manual.

## Relasi dan kardinalitas

Setiap induk dapat memiliki **0..N** anak. Kolom “Induk per anak” dibaca dari sisi sebaliknya. Angka **1** berarti FK wajib terisi. **0..1** berarti FK boleh `NULL`. Kaki gagak dengan lingkaran menandai **0..N**.

| Induk | Foreign key di anak | Induk per anak | Arti |
|---|---|---:|---|
| `users.id` | `sessions.user_id` | 1 | Setiap sesi milik satu akun. Penghapusan akun menghapus sesinya lewat `ON DELETE CASCADE`. |
| `users.id` | `activity_logs.user_id` | 1 | Setiap log memiliki satu akun pelaku. |
| `users.id` | `parking_requests.user_id` | 1 | Setiap rekaman percobaan ulang terikat pada satu akun. FK ini juga bagian dari PK gabungan. |
| `rates.vehicle_type` | `vehicles.vehicle_type` | 1 | Setiap kendaraan mempunyai satu jenis yang terdaftar pada tarif. |
| `rates.vehicle_type` | `parking_transactions.vehicle_type` | 1 | Setiap transaksi merujuk jenis tarif yang digunakan saat masuk. Nominal per jam disalin ke transaksi. |
| `vehicles.id` | `parking_transactions.vehicle_id` | 1 | Setiap transaksi milik satu kendaraan. Satu kendaraan dapat muncul berkali-kali dalam riwayat dan paling banyak sekali dalam transaksi aktif. |
| `parking_areas.id` | `parking_transactions.area_id` | 1 | Setiap transaksi tercatat pada satu area. |
| `users.id` | `parking_transactions.entry_by` | 1 | Setiap transaksi mencatat akun Petugas Masuk. |
| `users.id` | `parking_transactions.exit_by` | 0..1 | Transaksi `MASUK` belum mencatat petugas keluar. Transaksi `KELUAR` wajib mencatat satu akun Petugas Keluar. |

FK selain sesi menggunakan aksi bawaan `NO ACTION` saat induk dihapus. Aksi update seluruh FK adalah `NO ACTION`. Backend menerapkan pemisahan peran petugas, sementara kedua FK petugas merujuk ke `users.id`. API mengizinkan penghapusan fisik master yang memenuhi pengaman. Contohnya, kendaraan dengan riwayat dan area yang masih terisi atau dirujuk transaksi dipertahankan. [Kontrak API](API.md#penghapusan-user-tarif-dan-area)

`parking_transactions.plate`, `area_name`, dan `hourly_rate` menyimpan nilai saat masuk. Kolom ini tetap merekam kondisi awal ketika master dikoreksi. `activity_logs.entity_id` menyimpan identitas objek dalam teks dan `parking_requests.result` menyimpan hasil sebagai JSON. Keduanya tidak mendefinisikan FK ke transaksi.

## Identitas transaksi dan kode pakai ulang

| Kolom | Makna |
|---|---|
| `vehicles.id` | ID numerik permanen untuk baris kendaraan. Koreksi plat atau jenis mempertahankan ID tersebut. |
| `parking_transactions.id` | ID numerik permanen untuk satu kunjungan. Dipakai pada endpoint `:id` untuk estimasi, pelunasan, dan struk. |
| `parking_transactions.ticket` | UUID unik yang tetap terikat pada satu transaksi. Bisa dipakai untuk membuka tiket lama melalui endpoint `:ticket`. |
| `parking_transactions.ticket_code` | Kode operasional yang dicetak. Setiap area memiliki prefiks tetap dan alokasi sendiri, dari nomor `01` sampai kapasitas area. Contohnya, Area A dan Area B masing-masing berkapasitas 25 sehingga memiliki rentang `A-01`–`A-25` dan `B-01`–`B-25`. Transaksi sebelum migrasi dapat memiliki `NULL`. |
| `parking_transactions.quote_id` | UUID estimasi pembayaran dalam baris transaksi. Dapat dikosongkan lewat pembatalan selama transaksi masih `MASUK`, lalu dibuat ulang saat estimasi berikutnya. |

1. **Masuk.** Backend mengunci area, memilih nomor bebas terkecil dari `01` sampai kapasitas, lalu menyimpan kode bersama transaksi, keterisian, log, dan hasil permintaan. Prefiks area ditetapkan saat pembuatan area, migrasi, atau alokasi pertama jika masih kosong. Perubahan nama mempertahankan prefiks. Nomor kode tidak menunjukkan petak fisik.
2. **Aktif.** Kolom turunan `active_vehicle_id` berisi `vehicle_id` ketika `MASUK`. Kolom turunan `active_ticket_code` berisi `ticket_code` ketika `MASUK`. Indeks unik `one_active_vehicle` dan `one_active_ticket_code` membatasi masing-masing nilai aktif non-`NULL` di seluruh tabel. Tiket lama berkode `NULL` tetap menghitung keterisian dan dapat dicari lewat plat atau UUID.
3. **Keluar.** Backend mengunci transaksi dan mengonfirmasi estimasi serta kecukupan uang tunai. Pelunasan menyimpan status `KELUAR`, petugas, waktu, tunai, dan kembalian secara atomik bersama keterisian area transaksi, log, dan hasil permintaan. Kedua kolom turunan menjadi `NULL`, sehingga kode dapat dipakai ulang di area yang sama setelah commit. Pembatalan estimasi mempertahankan status `MASUK` dan kepemilikan kode aktif.
4. **Riwayat.** Kode lama tetap tersimpan pada baris asal. Kode yang sama bisa mengembalikan beberapa transaksi dengan plat, waktu masuk, dan status berbeda. Verifikasi plat dan waktu membantu petugas memilih baris yang benar. UUID tiket atau ID numerik transaksi yang dipilih tetap merujuk kunjungan yang sama. [Alur API](API.md#kode-tiket-dan-pencarian-phase-81)

Admin menambah area dan kapasitas melalui data master. Petugas Masuk mengambil daftar area aktif dari API. Keterisian, ketersediaan, dan nomor bebas dihitung untuk area masing-masing. [Verifikasi multi-area](REVIEW.md#verifikasi-multi-area)

## Laporan verifikasi Phase 8.3

Audit pada skema lokal `parkir` di MySQL 8.4.13 menggunakan `SHOW CREATE TABLE` dan metadata baca-saja dari `INFORMATION_SCHEMA`. Struktur dicocokkan dengan [database.sql](../database.sql). Aturan alokasi, migrasi, verifikasi, pembayaran, dan pelaporan dicocokkan dengan [skrip migrasi](../scripts/migrate-phase-8.1.js), [catatan migrasi](MIGRASI-8.1.md), [backend parkir](../src/parking.js), [alokasi kode](../src/tickets.js), [pengelolaan data](../src/management.js), [API](API.md), dan [swimlane](../swimlane.drawio).

| Pemeriksaan | Hasil terhadap MySQL lokal |
|---|---|
| Entitas, tipe, nilai default, dan optionality | 8 tabel InnoDB dan 55 kolom cocok. `BOOLEAN` di SQL tampil sebagai `TINYINT(1)` di MySQL. Lima kolom `id` memakai `AUTO_INCREMENT` pada `users`, `parking_areas`, `vehicles`, `parking_transactions`, dan `activity_logs`. Kolasi bawaan `utf8mb4_unicode_ci`, kolasi `ascii_bin` untuk plat, kode, UUID, dan kunci permintaan, serta `utf8mb4_bin` untuk `vehicle_type` cocok dengan DDL. |
| PK dan FK | 8 PK, termasuk satu PK gabungan tiga kolom. Sembilan FK cocok dengan diagram. `exit_by` adalah satu-satunya FK nullable. |
| Indeks unik selain PK | 7 cocok. `users.username`, `parking_areas.name`, `parking_areas.ticket_prefix`, `vehicles.plate`, `parking_transactions.ticket`, `one_active_vehicle`, dan `one_active_ticket_code`. |
| Kolom turunan | 2 kolom `GENERATED ALWAYS ... STORED` cocok. Ekspresi bergantung pada status. `active_vehicle_id` dan `active_ticket_code` dapat bernilai `NULL`. |
| CHECK area dan tarif | `capacity > 0`, `occupied <= capacity`, dan `hourly_rate > 0`. Batas kapasitas 99 dan penolakan penyusutan di bawah nomor kode aktif diterapkan backend. |
| CHECK transaksi | Data estimasi seluruhnya kosong atau lengkap, dengan `billed_hours >= 1` jika lengkap. Pada `MASUK`, petugas keluar, waktu keluar, tunai, dan kembalian kosong. Pada `KELUAR`, estimasi dan data pelunasan lengkap, `cash_received >= fee`, serta `cash_received = fee + change_due`. Total 4 CHECK aktif di seluruh skema. |
| Indeks pencarian | 5 indeks eksplisit nonunik cocok. `activity_logs.created_at`, `area_active_codes(area_id, status, ticket_code)`, `ticket_code_history(ticket_code, entry_at, id)`, `plate_history(plate, status, id)`, dan `report_exits(status, exit_at, id)`. MySQL membuat 7 indeks pendukung FK tambahan. |
| Migrasi Phase 8.1 | Prefiks dan kedua kolom kode tiket tersedia. Indeks dan aturan `NULL` sesuai skema instalasi baru. Migrasi mengisi prefiks lama, sementara transaksi lama mempertahankan ID dan UUID serta dapat tetap berkode `NULL`. |
| Swimlane dan API | Alokasi kode dilakukan saat masuk. Kode aktif dilepas setelah pelunasan. Riwayat dipilih dengan bantuan plat dan waktu, struk memakai ID transaksi, dan rekap Owner memakai waktu keluar dalam WIB. |

Tidak ditemukan perbedaan skema material antara MySQL lokal dan `database.sql`. Audit membetulkan dokumentasi atas optionality petugas keluar, representasi kolom nullable, indeks, dan aturan penghapusan master. Untuk presentasi P2-SPK, enam konsep tabel dasar tetap terwakili. `sessions` dan `parking_requests` mendukung autentikasi dan percobaan ulang yang aman. Cakupan pemeriksaan P2-SPK dicatat terpisah. [Audit P2-SPK](AUDIT-P2-SPK.md)

File Draw.io lulus validasi XML terhadap `mxfile.xsd`. Kesembilan konektor diperiksa terhadap FK dan optionality pada MySQL. Tidak ada entitas yang bertumpuk atau konektor yang berpotongan. Kedua halaman dirender dengan penampil Draw.io, diperiksa secara visual, lalu disimpan sebagai PNG 2×. [Referensi validasi Draw.io](https://www.drawio.com/docs/reference/diagram-generation/)
