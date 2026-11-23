# Aturan Proyek Backend Parkir

## Teknologi
- Node.js, Express.js, MySQL.
- JavaScript wajib.
- Parkir manual tanpa IoT.
- Hindari kompleksitas yang tidak diperlukan.

## Model Advisor
- Sebelum tugas besar, rekomendasikan model
  dan reasoning paling hemat yang memadai.
- Tugas standar: reasoning Medium.
- Debugging kritis: reasoning High jika perlu.
- Jangan mengklaim model berubah jika belum.
- Jangan meminta konfirmasi untuk tugas kecil yang tidak termasuk pengecualian pada Aturan Otonomi Kerja.

## Aturan Implementasi
- Ikuti swimlane dan ketentuan P2-SPK.
- Jangan mengarang ketentuan yang belum tersedia.
- Bedakan aktor sistem dan akun pengguna.
- Buat validasi, hak akses, dan error handling.
- Sertakan database.sql, .env.example,
  .gitignore, README.md, dan dokumentasi API.
- Jangan commit file .env atau credentials.
- Jalankan pengujian sebelum menyatakan siap.

## Aturan Otonomi Kerja
1. Jalankan tugas rutin secara mandiri tanpa meminta persetujuan berulang. Tugas ini mencakup membaca file, menulis kode, memperbaiki bug, menjalankan pengujian, memperbarui dokumentasi, dan melakukan refactoring.
2. Jika pengujian gagal, analisis penyebabnya, perbaiki, dan uji ulang secara mandiri.
3. Langsung kerjakan perubahan lokal yang aman dan sesuai tugas. Lanjutkan pekerjaan tanpa berhenti setelah setiap tahapan kecil.
4. Boleh membuat commit Git lokal setelah pemeriksaan perubahan dan keamanan berhasil.
5. Minta persetujuan terlebih dahulu untuk mengubah aturan bisnis, menghapus data penting, melakukan migrasi database yang destruktif, mengekspos kredensial, membuat atau mengubah repository remote, melakukan push pertama, mengubah visibilitas repository, atau melakukan deployment. Pengecualian ini tetap berlaku untuk tindakan yang tergolong kecil atau lokal. Larangan memasukkan .env atau kredensial ke Git tetap berlaku.
6. Selesaikan hambatan teknis secara mandiri jika solusinya tidak mengubah kebutuhan proyek dan tidak termasuk tindakan yang memerlukan persetujuan.
7. Jika persetujuan diperlukan, jelaskan keputusan yang dibutuhkan secara singkat dan berikan rekomendasi.
8. Pertahankan pengujian, keamanan, dan kesesuaian dengan swimlane. Jangan mengabaikannya demi menghindari konfirmasi.
