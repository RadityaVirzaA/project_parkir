# Modul 01 · Autentikasi dan sesi

**Aktor.** Admin, Petugas Masuk, Petugas Keluar, Owner. Proteksi rute React mengarahkan pengguna sesuai perannya.

| Proses dan metode | Input | Proses | Output |
|---|---|---|---|
| Masuk · `POST /api/auth/login` | `username`, `password` | Validasi ukuran dan frekuensi permintaan. Bandingkan hash scrypt. Kunci akun dan periksa ulang status, peran, dan kredensial sebelum menyimpan hash token sesi. | 200 dengan token, tenggat, dan identitas ringkas. 400 untuk input, 401 untuk kredensial atau status akun, 429 jika dibatasi. |
| Pulihkan sesi · `GET /api/auth/me` | Bearer token dari tab | Hash token, cocokkan dengan sesi belum kedaluwarsa dan akun aktif. React memulihkan rute peran. | Identitas akun atau 401 dan kembali ke Login. Jika API belum tersedia, UI menampilkan percobaan ulang. |
| Keluar · `POST /api/auth/logout` | Bearer token | Tutup sesi lokal. Hapus sesi server menurut hash token saat API terjangkau. | 204 dan kembali ke Login. Jika server tidak dapat dijangkau, UI memberi tahu bahwa pencabutan belum dikonfirmasi. |

**Fungsi dan prosedur.** Handler `submit(event)` di `LoginPage` mengirim formulir sekali. `createSessionController` menyediakan metode `signIn`, `retrySession`, `signOut`, dan `api`. Di backend, `createApp(pool)` memasang middleware sesi serta RBAC. `hashPassword`, `verifyPassword`, `newToken`, dan `tokenHash` memisahkan logika kriptografi. [Frontend](../../frontend/src/features/auth/session.js) · [Backend](../../src/app.js) · [Utilitas](../../src/core.js)

**Bukti.** Empat peran login, pulih setelah muat ulang, ditolak pada rute peran lain, dan logout. [Pengujian Phase 10](../FINAL-TESTING.md)
