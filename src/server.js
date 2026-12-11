import { createPool } from './db.js';
import { createApp } from './app.js';
// #startup Buat koneksi dan pastikan MySQL menjawab sebelum membuka port API.
const pool = createPool();
await pool.query('SELECT 1');
const server = createApp(pool).listen(Number(process.env.PORT || 3000), '127.0.0.1', () => console.log('Backend parkir aktif'));
// Saat proses dihentikan, tutup server HTTP lalu lepaskan koneksi MySQL.
for (const signal of ['SIGINT','SIGTERM']) process.on(signal, () => server.close(async () => { await pool.end(); process.exit(0); }));
