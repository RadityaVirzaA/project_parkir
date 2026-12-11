import mysql from 'mysql2/promise';
export function createPool() {
  // #koneksi-db Pool memakai ulang koneksi. Nama database dan kredensial dibaca dari environment.
  const pool = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME || 'parkir',
    timezone: 'Z', connectionLimit: 10, multipleStatements: false, decimalNumbers: true,
    supportBigNumbers: true, bigNumberStrings: true
  });
  // Samakan zona waktu setiap koneksi MySQL ke UTC agar pembacaan waktu konsisten.
  pool.on('connection', connection => {
    connection.query("SET time_zone = '+00:00'", error => { if (error) connection.destroy(); });
  });
  return pool;
}
