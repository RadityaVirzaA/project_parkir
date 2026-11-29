# Frontend RUANG.

Frontend lokal berbasis JavaScript, React, Vite, Tailwind CSS, dan React Router. Gunakan Node.js 22.12 atau lebih baru agar versi yang sama dapat menjalankan backend dan Vite.

Di workspace Windows yang dipakai saat pengujian, tersedia Node.js portabel di `.backups/ruang-tooling/node/node-v24.22.3-win-x64`. Jika Node.js belum ada di PATH, jalankan ini dari root proyek pada setiap terminal yang akan menjalankan backend atau frontend.

```powershell
$ruangNode = (Resolve-Path '.backups/ruang-tooling/node/node-v24.22.3-win-x64').Path
$env:Path = "$ruangNode;$env:Path"
```

Jalankan perintah berikut dari folder `frontend`.

```sh
npm ci
npm run dev
```

Buka `http://127.0.0.1:5173`. Jalankan backend sesuai [README backend](../README.md) pada port 3000. Vite meneruskan `/api` ke `http://127.0.0.1:3000`. Set `PARKIR_API_TARGET` untuk mengganti target proxy pada sesi pengembangan atau pratinjau. Jika frontend diakses langsung bersama backend lintas origin, isi `VITE_API_BASE_URL` dengan URL basis yang berakhiran `/api` dan samakan `FRONTEND_ORIGIN` backend dengan origin frontend.

Selesaikan bootstrap Admin dan siapkan area serta tarif aktif di backend. Gunakan akun petugas, Admin, atau Owner yang sudah dibuat. Masing-masing akun masuk ke halaman kerja sesuai role dari server.

```sh
npm test
npm run build
npm run preview
```

Pratinjau build tersedia di `http://127.0.0.1:4173`. Font dikemas bersama aset dan dimuat dari frontend lokal.

## Alur pengguna

| Akun | Halaman awal | Alur |
| --- | --- | --- |
| Petugas Masuk | `/petugas-masuk` | Pilih jenis dan area aktif, simpan kendaraan, dan cetak kode pendek. Cetak ulang berdasarkan pilihan eksplisit dari riwayat kode atau UUID lama. |
| Petugas Keluar | `/petugas-keluar` | Cari tiket aktif dengan kode, plat, atau UUID lama. Cocokkan waktu masuk pada tiket cetak dan plat fisik sebelum estimasi. Setelah checkout, cetak struk. Untuk cetak ulang, pilih transaksi selesai dari riwayat kode. |
| Admin | `/admin/akun` | Kelola akun, tarif, area, dan kendaraan. Lihat log perubahan dan filter transaksi melalui menu Riwayat parkir. |
| Owner | `/owner/pendapatan` | Lihat transaksi selesai dan total pendapatan pada rentang tanggal WIB. Paginasi mempertahankan rentang yang dipilih. |

Saat hasil pencatatan masuk belum diketahui, gunakan **Periksa hasil penyimpanan**. Pada pembayaran, gunakan **Periksa status tiket**. Sistem mengecek tiket dan memakai kembali kunci serta data asli bila transaksi masih perlu disimpan. Jika tunai sudah diterima, lanjutkan dengan jumlah yang sama atau total yang sudah ditambah untuk melunasi kekurangan. Token sesi dan data permintaan yang belum selesai disimpan di tab browser agar pemulihan tetap tersedia setelah muat ulang. Saat tab ditutup, cek kembali tiket sebelum memulai percobaan baru.

Kode seperti `A-01` bisa dipakai lagi setelah checkout. Cocokkan plat dan waktu masuk ketika memilih riwayat. Gunakan ID cetak untuk membedakan transaksi yang berdekatan. Lihat [migrasi backend](../docs/MIGRASI-8.1.md) sebelum menjalankan frontend ini dengan database lama.

Gunakan cetak browser untuk tiket dan struk yang sudah tersimpan. Konfirmasi hasil pada printer fisik dan buka pintu secara manual. Tampilan cetak telah diperiksa melalui Chrome dan PDF. Ukuran kertas dan margin printer lokasi ujian perlu diuji pada perangkat yang dipakai.

## Pengujian

`npm test` menjalankan tes Node dengan fixture kontrak di loopback. Fixture menggunakan data sintetis dan dapat menguji putus koneksi sebelum maupun sesudah penyimpanan. Browser memakai fixture untuk mengulang kondisi tersebut. Pemeriksaan terpisah memakai backend asli dengan MySQL 8.4 pada instance uji lokal terisolasi. Bukti visual, cakupan pemeriksaan, dan batas yang masih terbuka tersedia di [progres dan penerimaan](../frontend-design/PROGRESS.md).

## Titik integrasi

- `src/lib/api.js` menerima path yang diawali `/` tanpa awalan `/api`. Berikan bearer token dan `idempotencyKey` pada permintaan terkait. Helper mengembalikan envelope utuh, termasuk metadata paginasi, dan `null` pada status 204. `ApiError` menyediakan `status` serta `code`. `isUncertain` membantu memisahkan kegagalan jaringan atau server dari penolakan yang diketahui. Tiap alur transaksi menentukan pemulihan berdasarkan [kontrak API](../docs/API.md).
- `src/lib/format.js` menyediakan penulisan tanggal dan waktu WIB, nominal rupiah termasuk string desimal besar, serta durasi yang mudah dipindai.
- `src/components/ui.jsx` menyediakan `Button`, `Field`, `Notice`, dan `StatusLabel`. `Field` menerima satu input atau select sebagai anak dan menghubungkannya dengan label, petunjuk, dan pesan error. Gunakan properti `action` untuk kontrol di samping input.
- `src/styles.css` menerapkan token dari [sistem desain](../frontend-design/DESIGN-SYSTEM.md). Gunakan komponen berlabel dan fokus keyboard yang terlihat dalam tiap alur.
