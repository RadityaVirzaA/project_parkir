# Pengujian akhir RUANG. · Phase 10

Pengujian dijalankan pada Windows dengan Node.js portabel 24.22.3, Express dari lockfile, build produksi React/Vite, Edge, dan MySQL Community Server 8.4.13. Tes mutasi memakai skema sementara dengan nama unik pada instance MySQL terpisah. Data operasional diperiksa memakai SQL baca-saja.

| Perintah atau pemeriksaan | Lulus | Gagal | Dilewati |
|---|---:|---:|---:|
| `npm test` di root dengan `PARKIR_TEST_DB_*` mengarah ke MySQL terisolasi | 81 | 0 | 0 |
| `npm test` di `frontend` | 38 | 0 | 0 |
| `npm run build` di `frontend` | 1 | 0 | 0 |
| `npm audit` dengan dev dependencies untuk dua lockfile | 2 | 0 | 0 |

Suite root mendeteksi tes frontend dan satu berkas pendukung fixture. Angka 81 dan 38 memiliki cakupan yang bertumpang tindih. Kesalahan trigger InnoDB yang muncul di konsol adalah kegagalan sengaja dalam skenario rollback. Status di atas berasal dari pengujian ulang setelah koreksi kode yang relevan.

## Integrasi React, Express, dan MySQL asli

| Alur | Hasil dan bukti |
|---|---|
| Empat peran dan sesi | Admin, Petugas Masuk, Petugas Keluar, dan Owner login, memulihkan sesi sesudah muat ulang, menerima penolakan pada rute peran lain, dan logout. Express menolak token yang dicabut dari keempat peran. Tautan terlindung mengarahkan tamu ke Login. Sesi Owner yang dikedaluwarsakan dalam SQL juga kembali ke Login. |
| Masuk | Plat dengan spasi dan huruf kecil menjadi kanonis. Kendaraan baru tersimpan bersama transaksi dan kode A-01. Kode A-01 muncul kembali setelah checkout, dengan ID transaksi dan UUID baru. SQL memeriksa bahwa interval kode yang dipakai ulang tidak tumpang tindih. |
| Keluar dan respons hilang | Estimasi menunggu pemeriksaan kendaraan, kekurangan tunai menonaktifkan konfirmasi, dan pembatalan mengembalikan alur verifikasi. Browser menerima hasil checkout dari server lalu sengaja membuang respons di sisi klien. Pemulihan mengambil struk tersimpan. SQL menunjukkan satu log checkout dan okupansi yang konsisten. |
| Admin | Browser membuka enam menu dan menampilkan A-01 historis serta aktif dalam tabel baca-saja. CRUD akun, tarif, area, kendaraan, dan pembatasannya diperiksa melalui suite InnoDB. Nilai master dengan tanda kurung sudut dirender sebagai teks. |
| Owner | Laporan dua hari memuat 52 transaksi selesai pada dua halaman. SQL dan UI sama-sama menunjukkan Rp104.000. Grafik memberi Rp50.000 dan Rp54.000 per tanggal WIB dan tetap sama saat pindah halaman. Rentang tanpa data menghasilkan keadaan kosong. Suite MySQL memeriksa batas tengah malam WIB dan membandingkan total penuh dari halaman berbeda. |
| Backend usai berhenti | Backend uji dihentikan saat halaman perlu memulihkan sesi. Frontend menampilkan keadaan belum terverifikasi, mempertahankan sesi lokal, dan pulih setelah backend aktif serta pengguna memilih **Coba lagi**. |
| Cetak | Browser membentuk tiket dan struk satu halaman. Pratinjau PDF dirasterkan dan ditinjau secara visual. Keduanya monokrom dengan isi dalam lebar 80 mm. Tombol dan navigasi tersembunyi. Kode, ID, plat, waktu WIB, tarif, pembayaran, dan kembalian diperiksa. Bukti Phase 10 disimpan di `.backups/phase-10/browser-evidence/`. [Contoh tampilan cetak sebelumnya](UI-FINAL-REVIEW.md#sebelum-dan-sesudah) |

## Cakupan integritas dalam suite SQL

- [Database dan admin](../test/database.test.js). Mencakup registrasi otomatis, normalisasi plat, duplikasi aktif, masuk serentak, area penuh, perubahan tarif ketika transaksi aktif, estimasi, tunai kurang, pembatalan, checkout serentak dengan kunci sama dan berbeda, pemulihan setelah rollback, aturan penghapusan dan kapasitas, log, otorisasi, serta rekap WIB.
- [Alokasi dan riwayat](../test/phase81.test.js). Mencakup A-01 sampai A-50, pemilihan nomor terendah, pembatasan kapasitas serentak, indeks unik, identitas riwayat yang terpisah, dan tiket lama tanpa kode. Kode tetap aktif setelah penolakan, pembatalan, dan rollback.
- [Migrasi](../test/migration-phase81.test.js). Menguji basis data legacy, menjaga transaksi, estimasi dan keterisian, serta menyisakan referensi lama apa adanya.
- [Fondasi API](../test/foundation.test.js). Menguji hash dan token, penolakan sesi lama, rollback, validasi JSON, pembatasan login, CORS, health dan perubahan akun saat login.
- SQL langsung menguji agar jumlah transaksi aktif persis sama dengan keterisian per area. Tidak ada kode aktif ganda dan aritmetika `cash_received = fee + change_due` cocok. Transaksi `READ ONLY` pada instance operasional juga memverifikasi ini untuk data yang tersedia saat audit.

## Operasi Windows

Pengujian menjalankan salinan `START-RUANG.bat` dan `STOP-RUANG.bat` dengan proses nyata, data audit terpisah, dan pemetaan port lokal 43336/44182/44183. Instance operasional tetap menggunakan 43306/3000/5173.

| Skenario | Hasil |
|---|---|
| Konflik port dan pemilik lain | START gagal dengan pesan port terpakai. STOP membiarkan listener Node lain tetap hidup. |
| Koneksi database backend gagal | START berhenti dengan kode 1 dan pesan backend gagal. Frontend tidak dimulai. START ulang berhasil setelah konfigurasi salinan dikembalikan dan skema disiapkan. |
| Startup dan pengulangan | Ketiga layanan siap. START kedua memakai tiga PID yang sama dan proksi frontend tetap lolos health. |
| Shutdown, pengulangan, dan restart | STOP menutup backend dan pool sebelum MySQL. Ketiga port uji kembali bebas. STOP berikutnya selesai. Restart memakai proses baru dan health kembali lulus sebelum penutupan terakhir. |

## Batas verifikasi

Phase 10 memakai Edge di localhost. Pembukaan browser bawaan memakai pemeriksaan kode launcher karena pengujian otomatis menggunakan `-NoBrowser`. Printer fisik, perangkat ujian, beban jangka panjang, dan deployment publik **NOT VERIFIED**. Kegagalan jaringan server penuh dan variasi perangkat diuji secara terbatas sesuai skenario di atas.
