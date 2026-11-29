# Review Swimlane RUANG. Phase 8.4

Versi terbaru memakai bahasa presentasi dan panah langsung. Rincian prosedur dan perubahan diagram tersedia pada [penyederhanaan akhir](#penyederhanaan-akhir-untuk-presentasi). Pemeriksaan Phase 8.4 di bawah merekam versi sebelumnya.

[Diagram Draw.io](../swimlane.drawio) dan [PNG resolusi tinggi](swimlane.png) menampilkan satu diagram dengan enam lajur vertikal. Proses administratif dan rekap berjalan menurut sesi masing-masing. Lingkaran berkode sama menyambungkan alur pada halaman yang sama.

## Tanggung jawab aktor

| Aktor | Tanggung jawab |
|---|---|
| Pengendara | Datang, menerima tiket, menunjukkan tiket atau menyebutkan plat, membayar tunai, lalu menerima struk saat keluar. |
| Sistem | Memeriksa sandi, akun, sesi, dan hak akses. Memvalidasi data terhadap database, mengalokasikan kode, menyimpan transaksi, menerima atau menolak permintaan pengelolaan data, membaca struk, dan menghitung rekap. |
| Petugas Masuk | Masuk ke akun sendiri, mencatat plat, jenis kendaraan, dan area. Mencetak dan menyerahkan tiket setelah penyimpanan terkonfirmasi, membuka pintu manual, lalu siap melayani kendaraan berikutnya. |
| Petugas Keluar | Masuk ke akun sendiri, mencari tiket, melihat plat fisik, dan mencocokkan waktu masuk pada tiket cetak berkode pendek ketika digunakan. Menyampaikan biaya, menerima tunai, dan membuka pintu secara manual setelah pelunasan terkonfirmasi. Untuk struk historis, mencetak ulang dan kembali ke pencarian. |
| Admin | Mengelola akun, tarif, area, dan kendaraan dengan pengaman dari Sistem. Melihat log serta riwayat parkir yang hanya dapat dibaca. |
| Owner | Memilih tanggal awal dan akhir lalu membaca transaksi selesai dan total pendapatan yang disiapkan Sistem. |

Empat peran petugas dan pengelola memakai sesi masing-masing. Pengendara dan Sistem adalah aktor operasional tanpa akun. Diagram memakai **S1** untuk pemeriksaan masuk akun dan **S2** untuk penghapusan sesi akun pemohon.

## Ringkasan sebelum dan sesudah

| Bagian | Sebelum Phase 8.4 | Sesudah Phase 8.4 |
|---|---|---|
| Validasi rekap | Keputusan “Sistem” berada di lajur Owner. | Owner memasukkan rentang. Sistem memeriksa rentang WIB dan menyiapkan rekap atau mengembalikan permintaan perbaikan. |
| Verifikasi keluar | Plat fisik, waktu cetak, dan data digital dirangkum dalam satu keputusan. | Petugas Keluar memeriksa kendaraan dan tiket. Sistem memvalidasi status, plat, dan waktu masuk yang dikirim. |
| Penghapusan kendaraan | Pengelolaan master diringkas tanpa batas hapus kendaraan. | Sistem menolak penghapusan permanen jika kendaraan pernah memiliki transaksi berstatus `MASUK` atau `KELUAR`. |
| Kendaraan berikutnya | Sesi yang dapat digunakan kembali disebut di catatan. | Selesai mencetak tiket atau struk baru, petugas dapat kembali ke dasbor yang sama dan melayani kendaraan berikutnya. |
| Cetak ulang struk | Cabang berhenti setelah pencetakan. | Sistem membaca struk menurut ID transaksi yang sudah selesai. Petugas mencetak ulang lalu kembali ke pencarian. Jalur ini selesai tanpa pembayaran, perubahan keterisian, atau pembukaan pintu. |
| Penyajian | Catatan teknis tersebar di dalam lajur. | Catatan skema dan pemulihan diletakkan di bawah alur utama. Simbol keputusan, dokumen, awal dan akhir, serta penyambung alur dipakai secara konsisten. |

## Laporan verifikasi

| Pemeriksaan | Hasil |
|---|---|
| Sesi dan otorisasi | `POST /auth/login` memvalidasi sandi dan akun aktif serta membuat sesi. Rute terlindungi memeriksa hak akses. `POST /auth/logout` mencabut sesi pemohon. Empat jalur login dan keluar tetap mandiri. |
| Masuk dan alokasi | Admin menambah area dan kapasitas. Sistem memilih nomor bebas terkecil dalam area yang dipilih Petugas Masuk. Dengan kapasitas 25 per area, contoh rentangnya `A-01`–`A-25` dan `B-01`–`B-25`. Kode dapat dipakai ulang di area yang sama setelah pelunasan tersimpan. Indeks unik membatasi satu transaksi aktif per kendaraan dan per kode non-NULL. |
| Verifikasi dan estimasi | Pencarian kode atau plat mencari tiket aktif, UUID membuka transaksi tertentu, dan pencarian riwayat kode dapat menghasilkan beberapa baris. Petugas memilih berdasarkan plat, waktu, dan status. Sistem mencocokkan plat serta `entry_at` apabila dikirim. Tarif saat masuk dipakai untuk estimasi. |
| Pembatalan dan pembayaran | Entri dan pelunasan mengubah transaksi, keterisian, dan log secara atomik. Tunai kurang kembali ke penerimaan tunai dengan biaya yang sama. Pembatalan sebelum bayar menghapus estimasi dan mempertahankan status `MASUK`, kode, dan keterisian. |
| Pemulihan | Hasil masuk yang belum pasti diperiksa dengan pemakaian ulang kunci dan input. Untuk pelunasan, periksa UUID tiket terpilih. Status `MASUK` dapat memakai kunci dan input semula. Status `KELUAR` mengambil struk. Jika estimasi berubah, petugas memeriksa ulang biaya dengan tunai yang sudah diterima. |
| Riwayat dan cetak ulang | `GET /parkir/:id/struk` membaca transaksi `KELUAR`. Frontend menampilkan tombol cetak ulang dan **Cari tiket berikutnya**. Instruksi buka pintu ditampilkan pada hasil pelunasan baru atau pemulihan pelunasan yang sedang diproses. ID kendaraan, ID transaksi, UUID, dan salinan data pada riwayat tetap merujuk ke rekaman asal meskipun kode dipakai lagi. |
| Admin | `DELETE /admin/kendaraan/:id` menolak kendaraan dengan riwayat melalui `409 DATA_IN_USE`. FK dari transaksi ke kendaraan menjaga referensi. `GET /admin/riwayat` hanya membaca transaksi. |
| Owner | `GET /laporan/pendapatan` memvalidasi tanggal kalender dan urutan awal–akhir. Rekap memakai rentang tanggal WIB inklusif serta waktu penyelesaian transaksi `KELUAR`. |

Sumber audit ialah [backend sesi](../src/app.js), [backend parkir](../src/parking.js), [alokasi tiket](../src/tickets.js), [backend administrasi dan rekap](../src/management.js), [alur Petugas Masuk](../frontend/src/features/entrance/EntrancePage.jsx), [alur Petugas Keluar](../frontend/src/features/exit/ExitPage.jsx), [pemulihan pembayaran](../frontend/src/lib/parking-flow.js), [API](API.md), [DDL](../database.sql), dan [ERD final](ERD.md). Alur operasional yang ditinjau sesuai dengan implementasi. Rincian error API dan persyaratan P2-SPK dibahas di dokumen tersendiri. [Kontrak API](API.md) · [Audit P2-SPK](AUDIT-P2-SPK.md)

### Hasil pemeriksaan

- Pemeriksaan baca-saja Phase 8.4 pada MySQL lokal 8.4.13 mencatat kapasitas area dan prefiks pada saat itu. Kedua indeks transaksi aktif unik, dan `parking_transactions.vehicle_id` merujuk ke `vehicles.id`.
- XML lulus validasi skema Draw.io. Seluruh 130 ID awal dipertahankan. Berkas akhir memiliki 192 ID unik dan 86 konektor dengan referensi yang valid. Setiap aktivitas berada di lajur aktornya. Rute yang diperiksa bebas tumpang tindih dan persilangan konektor. Cabang masuk, keluar, cetak ulang, sesi, Admin, dan Owner diperiksa dari titik awal sampai tujuannya.
- Diagram dirender dan diperiksa secara visual. PNG berukuran 4072 × 6500 piksel.
- Sebanyak 17 tes terkait login, rekap Owner, pemulihan pembayaran, dan kode tiket lulus dengan API simulasi.

## Verifikasi multi-area

Uji dijalankan pada Edge dengan frontend React, backend Express, dan MySQL 8.4.13 terisolasi. Area dibuat lewat UI Admin. Data operasional tidak digunakan untuk mutasi.

| Skenario | Hasil |
|---|---|
| Penambahan area | Admin membuat Area A dan B, masing-masing berkapasitas 25, serta Area C berkapasitas 3. Ketiganya tampil di Petugas Masuk dan mendapat prefiks A, B, dan C. |
| Alokasi awal | Area A menerbitkan `A-01` dan `A-02`. Area B menerbitkan `B-01` dan `B-02`. Area C menerbitkan `C-01`. A dan B masing-masing menunjukkan 2 terisi dan 23 tersedia pada UI serta API. |
| Satu area penuh | Area A mencapai 25 terisi dan 0 tersedia. API menolak entri tambahan dengan `AREA_FULL`, dan calon kendaraan tidak tersimpan. Area B tetap dapat dipilih, memiliki 23 slot sebelum menerima `B-03`, lalu memiliki 22 slot. |
| Checkout dan pakai ulang | Setelah hasil checkout `A-01` tersimpan, A berubah dari 25 menjadi 24 terisi. B tetap 3 terisi dan `B-01` tetap aktif. Entri berikutnya di A mendapat `A-01` dengan ID transaksi dan UUID baru. Checkout `B-01` kemudian mengubah B dari 3 menjadi 2 terisi tanpa mengubah A, dan entri berikutnya di B menerima `B-01` kembali. SQL mengonfirmasi bahwa keterisian semua area sesuai jumlah transaksi aktif. |
| Riwayat Admin | Filter kode menampilkan pasangan transaksi selesai dan aktif dengan identitas berbeda untuk `A-01` dan `B-01`. Filter selesai di UI Admin menampilkan transaksi dari kedua area. Struk lama masih dapat dibaca melalui ID aslinya. |
| Rekap Owner | Dua transaksi selesai tampil bersama dalam rentang WIB. Area A Rp2.000 dan Area B Rp5.000. Total Rp7.000 sesuai SQL. |

Penambahan area memakai konfigurasi data master melalui Admin. Frontend mengambil area aktif dari API, dan backend memilih prefiks, kapasitas, serta nomor bebas dari data area. Kedua Draw.io lulus validasi XML, dan perubahan hanya pada teks catatan. ERD mempertahankan delapan tabel dan sembilan FK. Swimlane mempertahankan enam lajur vertikal dan 86 konektor. Catatan yang diperbarui diperiksa pada hasil render 2×. [ERD](ERD.drawio) · [Swimlane](../swimlane.drawio) · [Aturan API](API.md#kode-tiket-dan-pencarian-phase-81)

## Penyederhanaan akhir untuk presentasi

Diagram dibaca per bagian kendaraan masuk, kendaraan keluar, pengelolaan Admin, dan laporan Owner. Bagian-bagian itu tetap berada di satu lembar dengan enam lajur vertikal. Login dan Logout ditampilkan pada tiap peran. Sistem memeriksa login dan tanggal laporan. Petugas Keluar mencocokkan kendaraan fisik sebelum Sistem memeriksa data tiket.

Kode subproses dan sambungan berbentuk lingkaran diganti dengan label kegiatan dan 83 panah langsung. Diagram menunjukkan area penuh atau input salah, perkiraan biaya yang dibatalkan, uang kurang, pemeriksaan hasil penyimpanan, cetak ulang tanpa pembayaran, dan kendaraan berikutnya. Catatan singkat di bawah menjelaskan kode pakai ulang tiap area, tarif, riwayat, dan sesi terpisah.

XML lulus validasi Draw.io. ID unik dan semua ujung panah terhubung ke aktivitas yang ada. Hasil render diperiksa secara visual dan diekspor pada 4072 × 9200 piksel. [Diagram editable](../swimlane.drawio) · [PNG](swimlane.png)
