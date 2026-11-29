# Sistem desain RUANG. · Phase 9C

**Every space matters.** Arah visual Urban Industrial × Editorial Minimalism tampil lewat tipografi besar, grid marka parkir, pemisah tipis, dan bidang warna datar. Halaman masuk memakai tata letak layar penuh dengan komposisi 55/45 pada desktop. Pada tablet panel merek berada di atas formulir. Pada ponsel panel merek dipadatkan agar aksi masuk langsung terlihat.

## Token dan tipografi

Token sumber berada di [styles.css](../frontend/src/styles.css). Nama semantik yang sudah dipakai layar kerja tetap tersedia melalui alias.

| Token | Nilai | Penggunaan |
|---|---|---|
| `--charcoal` | `#191E1B` | Latar merek, teks utama, dan tombol masuk |
| `--signal-lime` | `#D5EF79` | Titik wordmark gelap, petak aktif, panah masuk, fokus pada latar gelap |
| `--warm-white` | `#F2F1E8` | Latar formulir, teks pada latar gelap |
| `--muted-sage` | `#A5B29E` | Metadata dan garis marka pada latar gelap |
| `--secondary-text` | `#657062` | Teks pendukung pada latar terang |
| `--border` | `#C4CDC0` | Pemisah dekoratif dan baris tabel |
| `--danger` | `#973D35` | Pesan error dan tindakan destruktif |

`--surface` memakai `#FAF9F2` untuk bidang input. `--control-border` memakai `#788475` untuk batas kontrol yang dapat dikenali. `--focus` memakai `#40582F` pada permukaan terang. Jarak berbasis 4 px dengan langkah 4, 8, 12, 16, 24, 32, 48, dan 64 px. Kontrol dan dialog memakai radius 3 px. Transisi kontrol berjalan 170 ms. Preferensi gerak rendah menonaktifkan transisi, geser panah, dan rotasi indikator muat.

| Kebutuhan | Font |
|---|---|
| Wordmark, judul, dan tagline | Space Grotesk |
| Label, isi, dan kontrol | Inter |
| Nomor petak, identitas operasional, dan metadata marka | IBM Plex Mono |

Vite membundel font dari Fontsource dan menyajikannya dari origin aplikasi. Ketiga font berlisensi SIL OFL 1.1. Notice distribusi disalin ke direktori publik dan tersedia di hasil produksi. [Inter](../frontend/public/licenses/Inter-OFL.txt) · [Space Grotesk](../frontend/public/licenses/Space-Grotesk-OFL.txt) · [IBM Plex Mono](../frontend/public/licenses/IBM-Plex-Mono-OFL.txt)

Ikon Lucide dirender sebagai SVG lokal dan dilengkapi notice distribusi. Ikon dekoratif memakai `aria-hidden`. Tombol yang hanya berisi ikon memiliki nama aksesibel. [Dokumentasi Lucide React](https://lucide.dev/guide/react/) · [Lisensi distribusi](../frontend/public/licenses/Lucide.txt)

## Komponen bersama

| Komponen | Pedoman pemakaian |
|---|---|
| `Wordmark` | Gunakan untuk identitas merek, pengenal layar kerja, dan tiket atau struk. Titik berubah menjadi Signal Lime di permukaan gelap. |
| `Button` | Varian `primary` memakai lime dan `ink` memakai Charcoal untuk aksi masuk. Tersedia juga `secondary`, `danger`, dan `icon`. Gunakan teks tindakan dan label aksesibel untuk ikon. |
| `Field` dan select | Label tetap terlihat. Petunjuk dan kesalahan dihubungkan via `aria-describedby`, sementara error field menandai `aria-invalid`. Select tetap memakai kontrol native. Gunakan `actionPlacement="inside"` untuk aksi seperti penampil kata sandi. |
| `control-dialog` | Gaya bersama untuk elemen `dialog` native. Formulir Admin tetap memakai judul, fokus, dan perilaku batal yang sudah ada. |
| `StatusLabel` dan `Notice` | Gunakan kata yang menjelaskan status, termasuk sukses, peringatan, dan error. `Notice` memakai `role="alert"` pada error, atau `role="status"` untuk informasi lainnya. |
| `LoadingIndicator` | Pasangkan dengan teks status. Saat login diproses, tombol dan toggle nonaktif dan kolom menjadi hanya baca. Penjaga sinkron di formulir mencegah permintaan ganda. |
| `table-scroll` dan `data-table` | Pertahankan tabel semantik, caption atau label yang relevan, header kolom, pemisah baris, dan angka rata kanan. Tata letak modul tetap mengikuti kebutuhan layarnya. |

Kontras yang dihitung untuk pasangan utama ialah Warm White pada Charcoal 14,90:1, Signal Lime pada Charcoal 13,24:1, teks sekunder pada Warm White 4,58:1, batas kontrol pada bidang input 3,71:1, fokus pada Warm White 6,98:1, dan Danger pada panel kesalahan 5,81:1.

## Implementasi dan verifikasi

| Tampilan `/masuk` | Tangkapan layar produksi |
|---|---|
| 1920 × 1080 | [Desktop lebar](../frontend-design/review/phase-9c/login-1920x1080.png) |
| 1366 × 768 | [Desktop ringkas](../frontend-design/review/phase-9c/login-1366x768.png) |
| 768 × 1024 | [Tablet](../frontend-design/review/phase-9c/login-768x1024.png) |
| 390 × 844 | [Ponsel](../frontend-design/review/phase-9c/login-390x844.png) |
| Status pengiriman | [Sedang memeriksa](../frontend-design/review/phase-9c/login-memeriksa.png) |
| Status kesalahan autentikasi | [Kredensial tidak valid](../frontend-design/review/phase-9c/login-kredensial-tidak-valid.png) |

Versi produksi dirender dan diperiksa secara visual pada keempat viewport. Formulir tetap utuh, tanpa luapan horizontal, dan tombol **Masuk** terlihat pada tampilan awal. Font, ikon, skrip, dan permintaan API menggunakan origin lokal pada pemeriksaan browser.

Validasi keyboard mencakup tautan lewati navigasi, urutan Tab, cincin fokus, tombol tampilkan kata sandi, serta pengiriman dengan Enter. Formulir kosong memfokuskan kolom yang wajib diisi. Respons autentikasi 401 menampilkan pesan dan mengembalikan fokus ke kata sandi. Permintaan login yang sengaja ditahan hanya dikirim satu kali walaupun formulir dikirim lagi. Gerak rendah menonaktifkan indikator berputar dan transisi kontrol.

| Skenario | Hasil |
|---|---|
| Petugas Masuk | `/petugas-masuk` |
| Petugas Keluar | `/petugas-keluar` |
| Admin | `/admin/akun` |
| Owner | `/owner/pendapatan` |
| Pemulihan dan keluar akun | Keempat peran kembali ke halaman kerjanya setelah memuat ulang. Keluar akun mengembalikan halaman masuk. |
| Tes dan build | `npm test` lulus 35 dari 35. `npm run build` berhasil. |

### Ringkasan berkas

| Berkas | Perubahan |
|---|---|
| [LoginPage.jsx](../frontend/src/features/auth/LoginPage.jsx), [login.css](../frontend/src/features/auth/login.css) | Komposisi masuk, SVG marka, hierarki teks, toggling kata sandi, status proses, dan pesan autentikasi. |
| [styles.css](../frontend/src/styles.css), [ui.jsx](../frontend/src/components/ui.jsx) | Token, tipografi, jarak, fokus, dan kontrol bersama. |
| [App.jsx](../frontend/src/App.jsx), [WorkLayout.jsx](../frontend/src/components/WorkLayout.jsx), [TicketPaper.jsx](../frontend/src/components/TicketPaper.jsx), [AdminEditor.jsx](../frontend/src/features/admin/AdminEditor.jsx), [admin.css](../frontend/src/features/admin/admin.css) | Adopsi wordmark, indikator muat sesi, dan gaya dialog bersama dengan penyesuaian kompatibilitas. |
| [index.html](../frontend/index.html), [package.json](../frontend/package.json), [package-lock.json](../frontend/package-lock.json), [licenses](../frontend/public/licenses/) | Warna tema browser, dependensi Lucide, dan notice aset lokal. |
| Dokumen ini dan folder tangkapan layar | Spesifikasi visual, ringkasan, dan bukti pemeriksaan. |

### Batas verifikasi

Pemeriksaan interaktif memakai Edge desktop dengan viewport terkontrol dan API simulasi yang disediakan proyek. Ini mencakup perpindahan halaman dan pemulihan sesi dengan kontrak aplikasi. Data akun dan sesi pada MySQL lokal berada di luar skenario pengujian agar audit tetap bebas perubahan data. Perangkat fisik, browser lain, dan pembaca layar belum diuji pada fase ini.
