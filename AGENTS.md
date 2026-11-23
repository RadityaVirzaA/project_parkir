@'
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
- Jangan meminta konfirmasi untuk tugas kecil.

## Aturan Implementasi
- Ikuti swimlane dan ketentuan P2-SPK.
- Jangan mengarang ketentuan yang belum tersedia.
- Bedakan aktor sistem dan akun pengguna.
- Buat validasi, hak akses, dan error handling.
- Sertakan database.sql, .env.example,
  .gitignore, README.md, dan dokumentasi API.
- Jangan commit file .env atau credentials.
- Jalankan pengujian sebelum menyatakan siap.
- Minta persetujuan sebelum push ke GitHub.
'@ | Set-Content -Encoding UTF8 AGENTS.md