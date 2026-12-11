import { createPool } from '../src/db.js';
import { hashPassword, passwordValue, textValue, transaction, audit } from '../src/core.js';
const username = textValue(process.env.BOOTSTRAP_USERNAME,'BOOTSTRAP_USERNAME',50);
const hash = await hashPassword(passwordValue(process.env.BOOTSTRAP_PASSWORD));
const pool = createPool();
try {
  await transaction(pool,async c => {
    // #bootstrap Admin pertama hanya dapat dibuat saat tabel akun kosong.
    const [rows] = await c.query('SELECT id FROM users LIMIT 1 FOR UPDATE');
    if (rows.length) throw new Error('Bootstrap hanya untuk database tanpa pengguna');
    // Simpan Admin awal dengan hash kata sandi dan catat bootstrap pada transaksi yang sama.
    const [r] = await c.execute("INSERT INTO users (username,password_hash,role) VALUES (?,?,'admin')",[username,hash]);
    await audit(c,r.insertId,'BOOTSTRAP',r.insertId);
  }); console.log('Admin awal berhasil dibuat');
} finally { await pool.end(); }
