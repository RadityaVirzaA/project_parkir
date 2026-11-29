# Sistem desain RUANG.

Spesifikasi usulan Phase 0 untuk layar petugas, Admin, dan Owner. Nama token mencerminkan pemakaiannya. Nilai dalam [pratinjau](preview.html) menunjukkan penerapan awal.

## Warna

| Token | Nilai | Pemakaian |
| --- | --- | --- |
| `asphalt` | `#1B211E` | Teks utama, panel gelap, garis tombol utama |
| `concrete` | `#F4F3E8` | Latar utama dan teks pada Asphalt |
| `surface` | `#FFFEF7` | Bidang formulir, input, dan data |
| `lime` | `#C8F36B` | Aksen merek, aksi utama dengan teks Asphalt, fokus di panel gelap |
| `lime-hover` / `lime-pressed` | `#D5F68F` / `#B4E153` | Tombol utama saat ditunjuk atau ditekan |
| `sage` | `#6B786A` | Marka dan detail dekoratif |
| `muted` / `inverse-muted` | `#536154` / `#B8C1AE` | Teks pendukung di bidang terang / gelap |
| `divider` / `border` | `#CFD2C4` / `#747E73` | Pemisah dekoratif / batas input dan kontrol |
| `focus` | `#255595` | Fokus keyboard di bidang terang |

| Fungsi | Teks dan garis | Latar | Contoh pesan | Rasio |
| --- | --- | --- | --- | ---: |
| Sukses | `#205335` | `#E5F1E7` | Pembayaran tersimpan | 7,69:1 |
| Peringatan | `#684300` | `#FFF0D4` | Tunai belum cukup | 7,81:1 |
| Kesalahan | `#862A23` | `#FBE7E2` | Plat tidak cocok | 7,44:1 |
| Informasi | `#254D72` | `#E5EDF7` | Sedang memeriksa status | 7,46:1 |
| Netral | `#354235` | `#E4E7DE` | Sedang parkir | 8,47:1 |

Asphalt pada Concrete mencapai 14,68:1 dan pada Signal Lime 12,85:1. Sage Teks pada Concrete mencapai 5,87:1. Batas kontrol pada Concrete mencapai 3,79:1. Fokus biru pada Concrete mencapai 6,70:1. Gunakan status dengan kata dan makna yang lengkap di samping aksen warna. Label kondisi tiket `MASUK` dapat ditampilkan sebagai **Sedang parkir**. `KELUAR` dapat ditampilkan sebagai **Selesai**. Kondisi proses seperti **Estimasi aktif** atau **Memeriksa status** tampil terpisah dari status tiket.

## Tipografi

| Tingkat | Ukuran / tinggi baris | Bobot | Pemakaian |
| --- | --- | --- | --- |
| Display login | 52–152 px / 0,82 | 700 | Nama RUANG. pada rambu login. Tagline memakai 20–40 px dengan tinggi baris 1,12. |
| Judul halaman | 40–48 px / 1,06 | 700 | Nama tugas atau modul |
| Judul bagian | 28–36 px / 1,15 | 700 | Formulir, hasil, rekap |
| Nominal utama | 40–56 px / 1,06 | 700 | Tagihan atau total pendapatan, angka tabular |
| Isi dan label | 16 px / 1,5 | 400 atau 600 | Instruksi, nilai, label kontrol |
| Metadata | 14 px / 1,45 | 400 atau 600 | Status, caption, tanggal, petunjuk dan error |
| Identitas | 14–16 px / 1,45 | 400 atau 600 | Kode tiket, plat, ID transaksi atau log, huruf monospace |

- Judul memakai Space Grotesk, lalu Bahnschrift, Segoe UI, dan sans-serif sistem. Isi memakai Inter, lalu Segoe UI dan sans-serif sistem. Identitas memakai IBM Plex Mono, lalu Consolas dan monospace sistem.
- Gunakan satuan relatif, biarkan teks memenggal secara wajar, dan izinkan nomor tiket utuh membungkus di layar kecil. Pertahankan plat yang dapat dibaca dan disalin. Rata kanan angka yang dibandingkan dalam kolom.

## Jarak dan tata letak

- Gunakan kelipatan dasar 4 px dengan langkah 4, 8, 12, 16, 24, 32, 48, 64, 96. Jarak 8 px membentuk pasangan label dan kontrol. Jarak 16–24 px memisahkan input. Jarak 32–48 px memisahkan kelompok keputusan.
- Pada lebar 960 px ke atas, gunakan kisi 12 kolom dengan sela 24 px dan kontainer maksimal 1328 px. Login memakai pembagian 5/7 dengan formulir lebih dulu. Pada lebar 640–959 px gunakan kisi 8 kolom dengan sela 16 px. Di bawah 640 px gunakan 4 kolom dengan sela 12–16 px. Pada lebar 760 px ke bawah, tumpuk pasangan panel login dan pembayaran dalam satu urutan baca.
- Gunakan batas 1 px, radius 0 untuk panel, dan 2 px untuk kontrol. Kelompok data memakai pemisah horizontal. Jaga konten dalam panel tetap lapang tanpa meninggikan setiap elemen sebagai kartu.
- Pada ruang sempit, pertahankan urutan label → input → bantuan → tindakan. Susun ledger Admin dan Owner per baris dengan label yang terlihat pada ponsel. Identitas, status, biaya, dan tindakan tetap muncul di dalam lebar layar. Tata letak desktop memakai header kolom semantik.

## Komponen dan interaksi

| Komponen | Kondisi dan perilaku |
| --- | --- |
| Tombol | Utama memakai limau dengan batas Asphalt. Sekunder memakai bidang datar dan garis. Tindakan penghapusan memakai teks eksplisit dan warna kesalahan di konfirmasi. Definisikan normal, hover, pressed, fokus, sedang diproses, dan nonaktif. Ketika mengirim transaksi, cekal aktivasi ganda dan tampilkan teks seperti **Menyimpan tiket…**. |
| Input | Label permanen, batas kontras, pesan di bawah input, dan fokus terlihat. Error memberi tanda pada field, memakai `aria-invalid`, dan terhubung ke pesan melalui `aria-describedby`. Pertahankan isian setelah error agar petugas dapat memperbaiki bagian yang salah. |
| Status dan pesan | Gunakan label ringkas untuk status data. Pesan proses menyebut kondisi dan tindakan berikutnya. Umumkan hasil asinkron melalui `role="status"` dan sediakan pengumuman yang lebih langsung untuk error yang menghalangi penyelesaian. |
| Tabel | Header kolom dan caption semantik, baris dipisah garis, angka rata kanan. Sediakan pesan berbeda untuk belum dimuat, sedang dimuat, kosong, dan gagal. Tombol historis seperti **Muat log berikutnya** mengikuti cursor. |
| Hasil tiket atau struk | Kode pendek, ID transaksi, plat, stempel waktu dengan detik, dan biaya relevan. Aksi cetak muncul setelah data penyimpanan tersedia. Siapkan tampilan cetak yang terbaca dalam hitam putih dan muat di media yang dipakai. |
| Dialog konfirmasi | Tampilkan nama objek, dampak, **Batal**, dan kata kerja yang spesifik. Saat ditutup, kembalikan fokus ke pemicu atau baris terdekat yang masih ada. |

## Aksesibilitas dan gerak

- Targetkan WCAG 2.2 AA dengan kontras minimal 4,5:1 untuk teks biasa, 3:1 untuk teks besar dan batas kontrol yang diperlukan. Beri fokus terlihat 2 px dengan jarak 3 px. Gunakan ring biru pada permukaan terang dan ring limau pada Asphalt. [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- Targetkan area tekan kontrol umum minimal 44 × 44 px. Gunakan label eksplisit, urutan tab sesuai susunan visual, tautan lewati navigasi, dan pengujian pada 320 px serta pembesaran teks. Atribut bahasa halaman adalah `id`. Tetapkan `lang="en"` pada tagline.
- Batasi transisi pada perubahan warna 120 ms saat interaksi. Hentikan transisi dekoratif saat `prefers-reduced-motion: reduce`. Marka login tetap statis dan disembunyikan dari teknologi bantu. Umpan balik status dan fokus muncul langsung.
- Verifikasi komposisi dengan keyboard, zoom, mode kontras tinggi dan pembaca layar sebelum klaim kesesuaian penuh. Uji kertas asli agar kode tiket, ID, plat, nama area, dan nilai rupiah terbaca pada hasil cetak.
