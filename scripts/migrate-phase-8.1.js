import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import mysql from 'mysql2/promise';
import { assignAreaPrefix, maxTicketNumber } from '../src/tickets.js';

const columnsToAdd = {
  parking_areas: ['ticket_prefix'],
  parking_transactions: ['ticket_code', 'active_ticket_code']
};

async function needsColumns(connection, table, columns) {
  const [rows] = await connection.execute(
    'SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?', [table]
  );
  const present = columns.filter(column => rows.some(row => row.COLUMN_NAME === column));
  if (present.length && present.length !== columns.length) throw new Error('Kolom migrasi tidak lengkap pada ' + table);
  return present.length === 0;
}

async function verifyIndexes(connection) {
  const [rows] = await connection.query(
    `SELECT TABLE_NAME, INDEX_NAME, COLUMN_NAME, NON_UNIQUE FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA=DATABASE() AND INDEX_NAME IN ('ticket_prefix','one_active_ticket_code')`
  );
  if (!rows.some(row => row.TABLE_NAME === 'parking_areas' && row.INDEX_NAME === 'ticket_prefix' &&
      row.COLUMN_NAME === 'ticket_prefix' && Number(row.NON_UNIQUE) === 0) ||
      !rows.some(row => row.TABLE_NAME === 'parking_transactions' && row.INDEX_NAME === 'one_active_ticket_code' &&
      row.COLUMN_NAME === 'active_ticket_code' && Number(row.NON_UNIQUE) === 0)) {
    throw new Error('Indeks unik kode tiket belum lengkap.');
  }
}

async function backup(config) {
  const dump = process.env.RUANG_MYSQLDUMP;
  if (!dump) throw new Error('Isi RUANG_MYSQLDUMP dengan lokasi mysqldump MySQL 8.');
  const directory = resolve('.backups/phase-8.1');
  await mkdir(directory, { recursive: true });
  const file = resolve(directory, config.database + '-' + new Date().toISOString().replace(/[:.]/g, '-') + '.sql');
  const child = spawn(dump, ['--no-defaults', '--protocol=TCP', '--host=' + config.host,
    '--port=' + config.port, '--user=' + config.user, '--single-transaction', '--no-tablespaces',
    '--set-gtid-purged=OFF', '--skip-add-drop-table', '--hex-blob', '--result-file=' + file, config.database], {
    env: { ...process.env, MYSQL_PWD: config.password }, stdio: 'ignore', windowsHide: true
  });
  const [exitCode] = await once(child, 'exit');
  if (exitCode !== 0 || (await stat(file)).size === 0) throw new Error('Backup MySQL gagal. Migrasi belum dimulai.');
  console.log('Backup lokal:', file);
}

export async function migrateTicketCodes(connection, makeBackup) {
  const [areas] = await connection.query(
    `SELECT a.id,a.name,a.capacity,a.occupied,
       (SELECT COUNT(*) FROM parking_transactions t WHERE t.area_id=a.id AND t.status='MASUK') AS active_count
     FROM parking_areas a ORDER BY (LOWER(a.name)='area a') DESC,a.id`
  );
  const incompatible = areas.filter(area => area.capacity > maxTicketNumber);
  if (incompatible.length) {
    throw new Error('Kapasitas melebihi 99 pada ' + incompatible.map(area => area.name + ' (' + area.capacity + ')').join(', '));
  }
  const inconsistent = areas.filter(area => Number(area.active_count) !== area.occupied);
  if (inconsistent.length) {
    throw new Error('Keterisian perlu direkonsiliasi pada ' + inconsistent.map(area => area.name).join(', '));
  }
  // #migrasi-tiket Periksa kolom dan prefiks yang sudah ada agar eksekusi ulang aman pada skema lengkap.
  const missingAreaColumns = await needsColumns(connection, 'parking_areas', columnsToAdd.parking_areas);
  const missingTicketColumns = await needsColumns(connection, 'parking_transactions', columnsToAdd.parking_transactions);
  const [unassigned] = missingAreaColumns ? [areas] : await connection.query(
    "SELECT id,name FROM parking_areas WHERE ticket_prefix IS NULL ORDER BY (LOWER(name)='area a') DESC,id"
  );
  if (!missingAreaColumns && !missingTicketColumns && !unassigned.length) {
    await verifyIndexes(connection);
    return { changed: false };
  }
  // Lakukan backup sebelum DDL. Kolom kode baru membolehkan data kunjungan lama tetap kosong.
  await makeBackup();
  if (missingAreaColumns) {
    await connection.query(`ALTER TABLE parking_areas
      ADD ticket_prefix VARCHAR(8) CHARACTER SET ascii COLLATE ascii_bin AFTER name,
      ADD UNIQUE KEY ticket_prefix (ticket_prefix)`);
  }
  if (missingTicketColumns) {
    await connection.query(`ALTER TABLE parking_transactions
      ADD ticket_code VARCHAR(11) CHARACTER SET ascii COLLATE ascii_bin AFTER ticket,
      ADD active_ticket_code VARCHAR(11) CHARACTER SET ascii COLLATE ascii_bin
        GENERATED ALWAYS AS (CASE WHEN status='MASUK' THEN ticket_code ELSE NULL END) STORED AFTER active_vehicle_id,
      ADD UNIQUE KEY one_active_ticket_code (active_ticket_code),
      ADD INDEX area_active_codes (area_id,status,ticket_code),
      ADD INDEX ticket_code_history (ticket_code,entry_at,id),
      ADD INDEX plate_history (plate,status,id)`);
  }
  await verifyIndexes(connection);
  // Isi prefiks lama dalam transaksi tersendiri setelah perubahan struktur dan indeks.
  await connection.beginTransaction();
  try {
    for (const area of unassigned) await assignAreaPrefix(connection, area.id, area.name);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  }
  return { changed: true, areas: unassigned.length };
}

const invoked = process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename);
if (invoked) {
  const config = {
    host: process.env.DB_HOST ?? '127.0.0.1',
    port: Number(process.env.DB_PORT ?? 3306),
    database: process.env.DB_NAME ?? 'parkir',
    user: process.env.RUANG_MIGRATION_USER,
    password: process.env.RUANG_MIGRATION_PASSWORD,
    supportBigNumbers: true,
    bigNumberStrings: true
  };
  if (!['127.0.0.1', 'localhost', '::1'].includes(config.host) || !config.user ||
      config.password === undefined || !/^\w+$/.test(config.database)) {
    throw new Error('Migrasi membutuhkan database lokal dan akun migrasi terpisah.');
  }
  const connection = await mysql.createConnection(config);
  try {
    const result = await migrateTicketCodes(connection, () => backup(config));
    console.log(result.changed ? 'Migrasi selesai. Area dengan prefiks baru: ' + result.areas : 'Skema Phase 8.1 sudah tersedia.');
  } finally {
    await connection.end();
  }
}
