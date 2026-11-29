# Arsitektur pengalaman RUANG.

Usulan struktur halaman dan alur yang dapat dibangun dari API parkir manual. Path halaman bersifat rancangan. Path API di dokumen ini memakai awalan `/api`. Swimlane menjelaskan urutan kerja. Handler dan skema menentukan perilaku yang saat ini tersedia.

Dasar pemetaan: [README](../README.md), [kontrak API](../docs/API.md), [swimlane](../swimlane.drawio), [ERD](../docs/ERD.md), [skema](../database.sql), [autentikasi dan Admin](../src/app.js), [transaksi](../src/parking.js), dan [pengelolaan serta laporan](../src/management.js).

## Akses dan navigasi

| Akun | Halaman awal dan tujuan | API yang tersedia |
| --- | --- | --- |
| Semua akun | `/masuk`, lalu tujuan berdasarkan peran dari server. Aksi **Keluar akun** tersedia pada bilah kepala. | `POST /auth/login`, `GET /auth/me`, `POST /auth/logout` |
| Petugas Masuk `petugas_masuk` | `/petugas-masuk`. **Catat kendaraan** sebagai tugas awal dan **Cetak ulang tiket** melalui riwayat kode atau UUID lama. | `GET /area`, `GET /parkir/jenis`, `POST /parkir/masuk`, `GET /parkir/riwayat-tiket`, `GET /parkir/tiket/:ticket` |
| Petugas Keluar `petugas_keluar` | `/petugas-keluar`. **Cari tiket**, lalu verifikasi plat, pembayaran tunai, dan struk pada alur yang sama. | `GET /parkir/tiket/:ticket`, `POST /parkir/:id/estimasi-keluar`, `DELETE /parkir/:id/estimasi-keluar/:quote`, `POST /parkir/:id/keluar`, `GET /parkir/:id/struk` |
| Admin `admin` | `/admin/akun`, dengan navigasi ke **Tarif**, **Area**, **Kendaraan**, dan **Log aktivitas**. | `/admin/users`, `/admin/tarif`, `/admin/area`, `/admin/kendaraan`, `GET /admin/log` |
| Owner `owner` | `/owner/pendapatan`. **Rekap pendapatan** memuat filter tanggal, total untuk rentang itu, dan tabel transaksi. | `GET /laporan/pendapatan` |

Pengendara dan Sistem adalah aktor swimlane. Empat role teknis di atas mencakup tiga level P2-SPK, dengan tugas level Petugas dibagi menurut pos masuk dan keluar. Setiap petugas memakai sesi akunnya sendiri, lalu dapat melayani kendaraan berikutnya dengan sesi yang sama.

Login meminta **Nama pengguna** dan **Kata sandi**. Pakai role dari respons login atau `/auth/me` untuk memilih tujuan dan menu. API memakai bearer token. Jalur lintas origin harus cocok dengan `FRONTEND_ORIGIN` dan mengirim `Content-Type`, `Authorization`, serta `Idempotency-Key` ketika dibutuhkan. Untuk respons `401 UNAUTHENTICATED`, akhiri sesi lokal dan kembalikan fokus ke login dengan pesan sesi. Tampilkan `401 LOGIN_FAILED` pada formulir login. Tampilkan `403` sebagai akses ditolak. Validasi otorisasi akhir tetap pada server.

## Petugas Masuk

1. Muat jenis dari `GET /parkir/jenis` dan area dari `GET /area`. Tampilkan nama area dan jumlah slot `available` sebagai informasi saat data dimuat. Bedakan data kosong dari permintaan gagal. Jika jenis aktif atau area tersedia kosong, jelaskan kebutuhan penyiapan data. Endpoint jenis hanya menyediakan `vehicle_type`.
2. Petugas mengisi **Nomor plat**, **Jenis kendaraan**, dan **Area parkir**. Plat dinormalisasi ke huruf kapital tanpa spasi dengan 3–12 huruf ASCII atau angka. Pada **Simpan tiket**, kirim `plate`, `vehicle_type`, `area_id`, serta `Idempotency-Key` untuk pencatatan ini. Kendaraan baru yang valid dibuat bersama transaksi. Waktu masuk dan salinan tarif berasal dari server.
3. Setelah `201`, tampilkan kode pendek, ID transaksi, plat, jenis, area, dan waktu masuk. Petugas mencetak dan menyerahkan tiket, lalu membuka pintu secara manual. **Catat kendaraan berikutnya** mengembalikan fokus ke plat dan memuat ulang ketersediaan. Cetak ulang lewat pilihan pada `GET /parkir/riwayat-tiket?code=...` atau lookup UUID yang lama.
4. Bila server menolak area penuh atau tidak aktif, muat ulang area, pertahankan plat dan jenis yang masih valid, dan minta petugas memilih area lain. Untuk tarif nonaktif, muat ulang jenis. Beri pesan spesifik untuk kendaraan masih parkir, jenis yang berbeda, atau input tidak valid.
5. Bila status penyimpanan belum diketahui, tahan penerbitan tiket. Tawarkan **Periksa hasil penyimpanan** yang mengirim ulang payload dan kunci yang sama melalui endpoint masuk. Respons yang tersimpan mengembalikan hasil operasi awal.

## Petugas Keluar

1. Petugas mencari transaksi aktif melalui `GET /parkir/cari` berdasarkan kode pendek atau plat. UUID lama dapat dipakai lewat `GET /parkir/tiket/:ticket`. Saat mencari berdasarkan kode, cocokkan waktu masuk dengan tiket cetak dan cocokkan plat fisik. Jika hasil aktif kosong atau struk lama dibutuhkan, petugas membuka riwayat kode secara eksplisit dan memilih baris berdasarkan waktu, plat, dan status. Struk diambil dengan ID numerik.
2. Panggil `POST /parkir/:id/estimasi-keluar` dengan plat fisik. Setelah verifikasi, tampilkan durasi, jam ditagih, dan nominal dari server. Simpan `quote_id` untuk pelunasan. Bila estimasi sudah aktif, pemanggilan dengan plat yang cocok mengembalikan estimasi itu. Tarif disalin saat masuk, dengan minimum satu jam dan pembulatan ke atas lintas hari. Waktu estimasi menentukan biaya.
3. Sebelum menerima uang, petugas dapat memilih **Batalkan estimasi**. Panggil `DELETE /parkir/:id/estimasi-keluar/:quote`. Setelah `204`, tiket tetap `MASUK` dan jumlah terisi tetap. Memulai lagi memerlukan verifikasi dan estimasi dari waktu server terbaru.
4. Setelah tunai diterima, konfirmasi memakai `quote_id`, `cash_received` berupa bilangan bulat nonnegatif, dan kunci idempotensi untuk konfirmasi itu. Tampilkan **Konfirmasi pembayaran** dan cekal pengiriman ganda selama permintaan berlangsung. Pada `INSUFFICIENT_CASH`, pertahankan biaya. Setelah uang tambahan diterima, kirim total tunai yang baru dengan kunci baru. Pada `QUOTE_CHANGED`, cek tiket dan estimasi aktif sebelum melanjutkan.
5. Jika hasil konfirmasi belum diketahui, simpan kunci, nominal, dan payload untuk pemulihan. Tampilkan **Status belum diketahui. Cek tiket sebelum mengulang.** Jika cek menunjukkan `KELUAR`, ambil struk. Jika menunjukkan `MASUK`, kirim ulang payload dengan kunci yang sama. Petugas tidak menerima tunai kedua kali. Pada `ALREADY_EXITED`, ambil struk transaksi lama. Kunci berlaku per akun dan jenis operasi. Perlakukan `IDEMPOTENCY_CONFLICT` sebagai konflik dan periksa hasil sebelum tindakan lanjutan.
6. Setelah berhasil, tampilkan biaya, tunai, kembalian, waktu penyelesaian, kode pendek, dan ID transaksi. Checkout melepas kode untuk pemakaian berikutnya. Cetak struk dari respons transaksi atau `GET /parkir/:id/struk`, lalu buka pintu secara manual. Bila pencetakan gagal, ambil atau cetak ulang struk yang sama. Tampilan cetak tidak membuktikan bahwa printer fisik sudah mencetak.

Gunakan `:ticket` untuk UUID tiket, `:id` untuk ID transaksi, dan `:quote` untuk UUID estimasi. `MASUK` dan `KELUAR` adalah status transaksi. Verifikasi, estimasi aktif, dan pemulihan merupakan tahapan antarmuka.

## Admin

| Halaman | Aksi dan batas yang dipetakan |
| --- | --- |
| Akun | `GET/POST /admin/users` dan `PATCH/DELETE /admin/users/:id`. Buat akun dengan nama pengguna, kata sandi, dan peran. Ubah peran, status aktif, atau kata sandi akun lain. Nama pengguna dapat diberi saat pembuatan. Aksi ubah/hapus akun sendiri ditiadakan pada UI. Akun yang tercatat pada transaksi, log aktivitas, atau permintaan parkir tidak bisa dihapus. Penghapusan yang berhasil juga mengakhiri sesi akun itu. |
| Tarif | `GET/POST /admin/tarif` dan `PATCH/DELETE /admin/tarif/:type`. Jenis menjadi identitas tarif. PATCH mengirim tarif per jam dan status aktif. Referensi di kendaraan atau transaksi mencegah hapus. |
| Area | `GET/POST /admin/area` dan `PATCH/DELETE /admin/area/:id`. PATCH mengirim nama, kapasitas, dan status aktif. Tampilkan kapasitas serta jumlah terisi. Kapasitas di bawah keterisian ditolak. Area terisi atau sudah direferensikan tidak bisa dihapus. |
| Kendaraan | `GET/POST /admin/kendaraan` dan `PATCH/DELETE /admin/kendaraan/:id`. Pencarian adalah kecocokan plat persis setelah normalisasi. Daftar memakai `page` dan `limit` tanpa jumlah global. Pilihan jenis pada formulir berasal dari tarif aktif Admin. Server menolak koreksi saat kendaraan sedang parkir dan penghapusan jika kendaraan pernah bertransaksi. |
| Log aktivitas | `GET /admin/log?before=...`. Tampilkan waktu, ID akun, tindakan, ID objek, dan rincian bila dibutuhkan. Paginasi memakai `next_before` sebagai string hingga `null`. |
| Riwayat parkir | `GET /admin/riwayat`. Tampilkan kode, plat, jenis, area, waktu masuk/keluar, status, dan biaya. Admin dapat memfilter plat atau kode, serta status dan halaman. Beberapa transaksi dengan kode yang sama tampil sebagai baris terpisah. |

Tampilkan perbedaan tindakan **Nonaktifkan** dan **Hapus** secara eksplisit. Pada `409 DATA_IN_USE`, jelaskan bahwa data dipakai dan tawarkan penonaktifan hanya pada akun, tarif, atau area yang mendukungnya. Untuk mutasi yang responsnya hilang, muat ulang data sebelum menawarkan percobaan lagi. Ketersediaan hapus fisik mengikuti handler dan dokumentasi API saat ini. Audit P2-SPK di repositori mencatat kondisi sebelum endpoint Admin dilengkapi.

## Owner

1. Pilih **Tanggal mulai** dan **Tanggal akhir**, lalu **Tampilkan rekap**. Kirim `mulai` dan `akhir` dalam `YYYY-MM-DD`. Kedua tanggal termasuk dalam rentang WIB. Server mengelompokkan transaksi menggunakan `exit_at` untuk status `KELUAR`.
2. Tampilkan rentang, `total_revenue`, `count`, dan tabel `transactions`. Total dan jumlah milik seluruh rentang, termasuk transaksi di luar halaman yang tampil. Pertahankan filter saat berpindah halaman dan reset halaman ke 1 saat filter berubah. `limit` default 50, maksimum 100.
3. Tampilkan **Belum ada transaksi pada rentang ini** saat hasil sah kosong. Keadaan gagal memuat memakai pesan tersendiri dan tindakan **Coba lagi**. Format waktu dan rupiah untuk pembaca Indonesia. Nominal tiket, struk, dan rekap bisa berupa string desimal. Pertahankan presisinya ketika ditampilkan.

## Batas integrasi dan verifikasi lanjutan

- `database.sql` membuat struktur tanpa data awal area atau tarif. Pilihan Petugas Masuk berasal dari data yang aktif saat sistem berjalan. Ketersediaan slot tetap divalidasi saat penyimpanan.
- Permintaan sukses lazimnya memakai `data`. Respons `204` kosong. Tangani error lewat `error.code` agar pesan sesuai langkah pengguna. Gunakan waktu server dan tampilkan tanggal operasional dalam WIB.
- Struk dan tiket adalah data untuk tampilan cetak browser. Buka pintu dan serahkan kertas secara manual. Peta slot individual, sensor pintu, pembayaran digital, histori global bagi petugas, dan ekspor laporan tidak memiliki alur API pada ruang lingkup ini.
- Uji alur cetak pada perangkat dan ukuran kertas ujian, pemulihan ketika tab tertutup atau koneksi terputus, dan keterbacaan layar di pos. Verifikasi rincian P2-SPK pada dokumen soal yang dipakai penguji, terutama atribut kendaraan dan bukti cetak. Rujukan lokal tersedia di [audit P2-SPK](../docs/AUDIT-P2-SPK.md).
