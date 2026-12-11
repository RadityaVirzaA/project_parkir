import { unwatchFile, watchFile } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.js';
import { createPool } from '../src/db.js';

// #launcher Backend dari launcher memeriksa konfigurasi localhost sebelum membuka pool.
const { DB_HOST, DB_PORT, DB_NAME, PORT = '3000' } = process.env;
if (DB_HOST !== '127.0.0.1' || DB_PORT !== '43306' || DB_NAME !== 'parkir' || PORT !== '3000') {
  throw new Error('Konfigurasi backend lokal di .env harus memakai parkir pada 127.0.0.1:43306 dan PORT=3000.');
}

const pool = createPool();
try {
  await pool.query('SELECT 1');
} catch (error) {
  await pool.end();
  throw new Error(`Koneksi database aplikasi gagal (${error.code ?? error.name}).`);
}

// Buka API di port launcher setelah MySQL berhasil menjawab.
const server = createApp(pool).listen(3000, '127.0.0.1', () => console.log('Backend RUANG. aktif.'));
const stopRequest = fileURLToPath(new URL(`../.backups/local-ruang/startup/backend-stop-${process.pid}.request`, import.meta.url));
let stopping = false;
// Permintaan berhenti menutup server HTTP sebelum menutup pool MySQL.
function shutdown() {
  if (stopping) return;
  stopping = true;
  unwatchFile(stopRequest);
  server.close(async () => {
    try {
      await pool.end();
      console.log('Backend RUANG. berhenti.');
    } catch {
      process.exitCode = 1;
    }
  });
}
// Launcher dapat meminta berhenti lewat file, sedangkan terminal memakai sinyal proses.
watchFile(stopRequest, { interval: 250, persistent: false }, current => {
  if (current.isFile()) shutdown();
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, shutdown);
