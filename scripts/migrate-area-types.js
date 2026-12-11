import { resolve } from 'node:path';
import mysql from 'mysql2/promise';

const assignments = [
  { id: 1, name: 'Area A', prefix: 'A', capacity: 50, type: 'motor' },
  { id: 2, name: 'Area C', prefix: 'C', capacity: 50, type: 'mobil' }
];
const retirement = { id: 3, name: 'Bekasi', prefix: 'XC' };
const nameKey = name => name.trim().toLowerCase();
const compatible = column => column?.column_type === 'varchar(40)' &&
  column.character_set_name === 'utf8mb4' && column.collation_name === 'utf8mb4_bin';

export async function inspectAreaTypes(connection) {
  const [columns] = await connection.query(`
    SELECT TABLE_NAME AS table_name,COLUMN_TYPE AS column_type,CHARACTER_SET_NAME AS character_set_name,
      COLLATION_NAME AS collation_name FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('rates','parking_areas') AND COLUMN_NAME='vehicle_type'`);
  const areaColumn = columns.find(column => column.table_name === 'parking_areas');
  const [references] = await connection.query(`
    SELECT REFERENCED_TABLE_SCHEMA=DATABASE() AS same_schema,REFERENCED_TABLE_NAME AS table_name,
      REFERENCED_COLUMN_NAME AS column_name FROM information_schema.KEY_COLUMN_USAGE
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='parking_areas' AND COLUMN_NAME='vehicle_type'
      AND REFERENCED_TABLE_NAME IS NOT NULL`);
  const hasForeignKey = references.some(ref => ref.same_schema && ref.table_name === 'rates' && ref.column_name === 'vehicle_type');
  const [rateRows] = await connection.query('SELECT vehicle_type,active FROM rates');
  const rates = new Map(rateRows.map(rate => [rate.vehicle_type, Boolean(rate.active)]));
  const [areas] = await connection.query(
    'SELECT id,name,ticket_prefix,capacity,occupied,active,' + (areaColumn ? 'vehicle_type' : 'NULL AS vehicle_type') +
    ' FROM parking_areas ORDER BY id'
  );
  const [counts] = await connection.query(`
    SELECT area_id,vehicle_type,COUNT(*) AS count FROM parking_transactions
    WHERE status='MASUK' GROUP BY area_id,vehicle_type ORDER BY area_id,vehicle_type`);
  const planned = [];
  const blockers = [];
  const activeConflicts = [];
  if (!compatible(columns.find(column => column.table_name === 'rates')) ||
      (areaColumn && !compatible(areaColumn)) || (references.length && (!hasForeignKey || references.length !== 1))) {
    blockers.push('Definisi kolom atau foreign key vehicle_type tidak kompatibel.');
  }
  function findArea({ id, name, prefix }) {
    const matches = areas.filter(area => nameKey(area.name) === nameKey(name));
    if (matches.length !== 1) {
      blockers.push(`${name} harus ditemukan tepat sekali, ditemukan ${matches.length}.`);
      return null;
    }
    const [area] = matches;
    if (area.id !== id || area.name !== name || area.ticket_prefix !== prefix) {
      blockers.push(`Identitas ${name} berbeda dari target (ID ${id}, nama ${name}, prefiks ${prefix}).`);
      return null;
    }
    return area;
  }
  for (const target of assignments) {
    const area = findArea(target);
    if (!area) continue;
    const { type, capacity } = target;
    if (area.capacity !== capacity || !area.active) {
      blockers.push(`${area.name} harus aktif dengan kapasitas ${capacity}.`);
    }
    if (!rates.get(type)) blockers.push(`Tarif ${type} harus tersedia dan aktif.`);
    if (area.vehicle_type && area.vehicle_type !== type) blockers.push(`${area.name} sudah memiliki jenis lain.`);
    const conflicting = counts.filter(row => row.area_id === area.id && row.vehicle_type !== type);
    if (conflicting.length) {
      activeConflicts.push({ area_id: area.id, name: area.name, expected: type,
        active: conflicting.map(row => ({ vehicle_type: row.vehicle_type, count: Number(row.count) })) });
      blockers.push(`${area.name} masih memiliki kendaraan aktif yang berbeda jenis.`);
    }
    planned.push({ id: area.id, name: area.name, current: area.vehicle_type, vehicle_type: type });
  }
  const retiring = findArea(retirement);
  const deactivation = retiring && { id: retiring.id, name: retiring.name, current_active: Boolean(retiring.active), active: false };

  for (const area of areas) {
    const activeCount = counts.filter(row => row.area_id === area.id).reduce((sum, row) => sum + Number(row.count), 0);
    if (area.capacity < 1 || area.occupied > area.capacity) blockers.push(`Keterisian ${area.name} melampaui kapasitas yang valid.`);
    if (activeCount !== area.occupied) blockers.push(`Keterisian ${area.name} berbeda dari jumlah tiket aktif.`);
    if (area.vehicle_type && !rates.has(area.vehicle_type)) blockers.push(`Tarif jenis area ${area.name} tidak ditemukan.`);
    if (area.active && area.id !== retiring?.id && !planned.some(target => target.id === area.id)) {
      blockers.push(`Area aktif ${area.name} berada di luar konfigurasi akhir.`);
    }
  }
  return { hasColumn: Boolean(areaColumn), hasForeignKey, areas, planned, deactivation, activeConflicts,
    activeByType: counts.map(row => ({ ...row, count: Number(row.count) })), blockers };
}

export async function dryRunAreaTypes(connection) {
  await connection.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');
  try {
    return await inspectAreaTypes(connection);
  } finally {
    await connection.rollback();
  }
}

export async function applyAreaTypes(connection) {
  const before = await dryRunAreaTypes(connection);
  if (before.blockers.length) throw new Error(before.blockers.join(' '));
  const changes = [];
  if (!before.hasColumn) changes.push('ADD COLUMN vehicle_type VARCHAR(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin AFTER ticket_prefix');
  if (!before.hasForeignKey) changes.push('ADD CONSTRAINT fk_parking_areas_vehicle_type FOREIGN KEY (vehicle_type) REFERENCES rates(vehicle_type)');
  // DDL MySQL melakukan commit sendiri. Jika pengisian tertunda, kolom nullable dapat dipakai saat migrasi diulang.
  if (changes.length) await connection.query('ALTER TABLE parking_areas ' + changes.join(', '));

  await connection.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
  await connection.beginTransaction();
  try {
    // Tahan perubahan tarif dan area, lalu periksa ulang tiket aktif sebelum mengisi pemetaan.
    await connection.query('SELECT vehicle_type FROM rates ORDER BY vehicle_type LOCK IN SHARE MODE');
    await connection.query('SELECT id FROM parking_areas ORDER BY id FOR UPDATE');
    const current = await inspectAreaTypes(connection);
    if (current.blockers.length) throw new Error(current.blockers.join(' '));
    const pending = current.planned.filter(area => area.current === null);
    for (const area of pending) {
      await connection.execute('UPDATE parking_areas SET vehicle_type=? WHERE id=? AND vehicle_type IS NULL', [area.vehicle_type, area.id]);
    }
    const deactivated = current.deactivation.current_active;
    if (deactivated) {
      // Pertahankan baris area dan seluruh referensinya untuk riwayat serta pemulihan permintaan.
      await connection.execute('UPDATE parking_areas SET active=0 WHERE id=?', [current.deactivation.id]);
    }
    await connection.commit();
    return { schemaChanged: changes.length > 0, assigned: pending.length, deactivated };
  } catch (error) {
    await connection.rollback();
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const args = process.argv.slice(2);
  const apply = args.length === 1 && args[0] === '--apply';
  if (args.length && !apply && !(args.length === 1 && args[0] === '--dry-run')) {
    throw new Error('Gunakan --dry-run atau --apply.');
  }
  const config = {
    host: process.env.DB_HOST ?? '127.0.0.1',
    port: Number(process.env.DB_PORT ?? 3306),
    database: process.env.DB_NAME ?? 'parkir',
    user: apply ? process.env.RUANG_MIGRATION_USER : process.env.DB_USER,
    password: apply ? process.env.RUANG_MIGRATION_PASSWORD : process.env.DB_PASSWORD
  };
  if (!config.user || (apply && config.password === undefined)) throw new Error('Akun database belum dikonfigurasi.');
  let connection;
  try {
    connection = await mysql.createConnection(config);
    const result = apply ? await applyAreaTypes(connection) : await dryRunAreaTypes(connection);
    console.log(JSON.stringify(result, null, 2));
    if (result.blockers?.length) process.exitCode = 2;
  } catch (error) {
    console.error('Migrasi area:', error.code ?? error.message);
    process.exitCode = 1;
  } finally {
    await connection?.end();
  }
}
