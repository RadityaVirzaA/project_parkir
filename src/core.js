import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
const scrypt = promisify(scryptCallback);
export const roles = ['petugas_masuk', 'petugas_keluar', 'admin', 'owner'];
export class AppError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
export function requireValue(condition, message) {
  // Pemeriksaan yang gagal menghasilkan galat 400 dengan pesan yang bisa ditampilkan frontend.
  if (!condition) throw new AppError(400, 'VALIDATION_ERROR', message);
}
export function positiveInt(value, name) {
  requireValue(Number.isSafeInteger(value) && value > 0 && value <= 2147483647, `${name} harus bilangan bulat positif`);
  return value;
}
export function textValue(value, name, max = 100) {
  requireValue(typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max, `${name} tidak valid`);
  return value.trim();
}
export function pagination(query) {
  // #paginasi Ubah query string menjadi nomor halaman, batas baris, dan posisi awal data.
  const page = positiveInt(Number(query.page ?? 1), 'page');
  const limit = positiveInt(Number(query.limit ?? 50), 'limit');
  requireValue(limit <= 100, 'limit maksimal 100');
  return { page, limit, offset: (page - 1) * limit };
}
export function passwordValue(value) {
  requireValue(typeof value === 'string' && value.length >= 10 && value.length <= 128, 'Password harus 10–128 karakter');
  return value;
}
export async function hashPassword(password) {
  // #hash-password Salt acak membuat dua kata sandi yang sama menghasilkan hash berbeda.
  const salt = randomBytes(16).toString('hex');
  const key = await scrypt(password, salt, 64);
  return `${salt}:${key.toString('hex')}`;
}
export async function verifyPassword(password, stored) {
  // Baca salt dari hash tersimpan, hitung ulang scrypt, lalu bandingkan hasilnya.
  if (typeof stored !== 'string' || !/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(stored)) return false;
  const [salt, hex] = stored.split(':');
  const actual = await scrypt(password, salt, 64);
  const expected = Buffer.from(hex, 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
// #token Hash token dipakai untuk mencari sesi di database. Token aslinya diberikan saat login.
export const tokenHash = token => createHash('sha256').update(token).digest('hex');
export const newToken = () => randomBytes(32).toString('hex');
export async function transaction(pool, work) {
  // #transaksi Jalankan semua query dalam satu koneksi agar berhasil atau batal bersama.
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    // Commit baru dilakukan setelah semua langkah, termasuk penulisan log, berhasil.
    await connection.commit();
    return result;
  } catch (error) {
    // #rollback Batalkan perubahan yang belum di-commit jika satu langkah gagal.
    try { await connection.rollback(); } catch { /* Pertahankan error asli. */ }
    throw error;
  } finally { connection.release(); }
}
export async function audit(connection, userId, action, entityId, detail = {}) {
  // #audit Simpan ID pelaku dan objek yang diubah bersama rincian dalam bentuk JSON.
  await connection.execute('INSERT INTO activity_logs (user_id, action, entity_id, detail) VALUES (?,?,?,?)', [userId, action, String(entityId), JSON.stringify(detail)]);
}
