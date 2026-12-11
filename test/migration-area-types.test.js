import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import mysql from 'mysql2/promise';
import { applyAreaTypes, dryRunAreaTypes } from '../scripts/migrate-area-types.js';

test('Migrasi memetakan Area A dan C serta menonaktifkan Bekasi dengan menjaga seluruh riwayat', {
  skip: !process.env.PARKIR_TEST_DB_USER && 'PARKIR_TEST_DB_USER belum diatur'
}, async t => {
  const connection = await mysql.createConnection({
    host: process.env.PARKIR_TEST_DB_HOST || '127.0.0.1',
    port: Number(process.env.PARKIR_TEST_DB_PORT || 3306),
    user: process.env.PARKIR_TEST_DB_USER,
    password: process.env.PARKIR_TEST_DB_PASSWORD,
    multipleStatements: true
  });
  t.after(() => connection.end());
  const name = 'parkir_test_area_' + randomUUID().replaceAll('-', '');
  await connection.query('CREATE DATABASE ??', [name]);
  try {
    const schema = (await readFile(new URL('../database.sql', import.meta.url), 'utf8'))
      .replace(/^\uFEFF/, '').replace(/^CREATE DATABASE[^\n]*\nUSE[^\n]*\n/, '')
      .replace(/^ vehicle_type VARCHAR\(40\) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin,\r?\n/m, '')
      .replace(/^ CONSTRAINT fk_parking_areas_vehicle_type .*\r?\n/m, '');
    assert.doesNotMatch(schema, /^\s*(?:USE\s|(?:CREATE|DROP|ALTER)\s+(?:DATABASE|SCHEMA)\s)/im);
    await connection.query('USE ??', [name]);
    await connection.query(schema);
    await connection.query("INSERT INTO rates (vehicle_type,hourly_rate) VALUES ('motor',2000),('mobil',5000)");
    await connection.query("INSERT INTO users (id,username,password_hash,role) VALUES (1,'uji','placeholder','petugas_masuk')");
    await connection.query(`INSERT INTO vehicles (id,plate,vehicle_type)
      VALUES (8,'B771QA','motor'),(9,'B772QA','motor'),(10,'B773QA','mobil'),(11,'B774QA','mobil')`);
    await connection.query(`INSERT INTO parking_areas (id,name,ticket_prefix,capacity,occupied)
      VALUES (1,'Area A','A',50,1),(3,'Bekasi','XC',99,0)`);
    const insertVisit = (vehicle, plate, type, areaId, areaName, code) => connection.execute(`
      INSERT INTO parking_transactions
        (ticket,ticket_code,vehicle_id,plate,vehicle_type,area_id,area_name,entry_by,entry_at,hourly_rate)
      VALUES (?,?,?,?,?,?,?,1,'2026-12-10 01:00:00',?)`,
    [randomUUID(), code, vehicle, plate, type, areaId, areaName, type === 'motor' ? 2000 : 5000]);
    const completeVisit = id => connection.execute(`
      UPDATE parking_transactions SET status='KELUAR',quote_id=?,quoted_at='2026-12-10 02:00:00',
        exit_at='2026-12-10 02:00:00',exit_by=1,duration_seconds=3600,billed_hours=1,fee=hourly_rate,
        cash_received=hourly_rate,change_due=0 WHERE id=?`, [randomUUID(), id]);
    await insertVisit(8, 'B771QA', 'motor', 1, 'Area A', 'A-01');
    const [{ insertId: oldCar }] = await insertVisit(10, 'B773QA', 'mobil', 1, 'Area A', 'A-02');
    await completeVisit(oldCar);
    const [{ insertId: bekasiCar }] = await insertVisit(11, 'B774QA', 'mobil', 3, 'Bekasi', 'XC-01');
    await completeVisit(bekasiCar);
    await connection.execute(`INSERT INTO activity_logs (user_id,action,entity_id,detail)
      VALUES (1,'PARKING_ENTRY',?,JSON_OBJECT('area_id',3)),(1,'PARKING_EXIT',?,JSON_OBJECT('ticket_code','XC-01'))`,
    [String(bekasiCar), String(bekasiCar)]);
    for (const operation of ['entry', 'exit']) {
      await connection.execute(`INSERT INTO parking_requests (user_id,operation,request_key,payload_hash,result)
        VALUES (1,?,?,?,JSON_OBJECT('id',?,'area_id',3,'ticket_code','XC-01'))`,
      [operation, randomUUID(), 'a'.repeat(64), bekasiCar]);
    }

    const missing = await dryRunAreaTypes(connection);
    assert.equal(missing.hasColumn, false);
    assert.match(missing.blockers[0], /Area C.*ditemukan 0/);
    await assert.rejects(applyAreaTypes(connection), /Area C/);
    const [stillLegacy] = await connection.query("SHOW COLUMNS FROM parking_areas LIKE 'vehicle_type'");
    assert.equal(stillLegacy.length, 0);

    await connection.query("INSERT INTO parking_areas (id,name,ticket_prefix,capacity,occupied) VALUES (2,'Area C','C',50,1)");
    const [{ insertId: conflictId }] = await insertVisit(9, 'B772QA', 'motor', 2, 'Area C', 'C-07');
    const clash = await dryRunAreaTypes(connection);
    assert.deepEqual(clash.activeConflicts, [{ area_id: 2, name: 'Area C', expected: 'mobil',
      active: [{ vehicle_type: 'motor', count: 1 }] }]);
    await assert.rejects(applyAreaTypes(connection), /Area C masih memiliki/);
    assert.equal((await dryRunAreaTypes(connection)).hasColumn, false);

    // Selesaikan kunjungan di area asal melalui kondisi pembayaran lama sebelum backfill.
    await completeVisit(conflictId);
    await connection.query('UPDATE parking_areas SET occupied=0,capacity=49 WHERE id=2');
    await assert.rejects(applyAreaTypes(connection), /Area C harus aktif dengan kapasitas 50/);
    await connection.query('UPDATE parking_areas SET capacity=50 WHERE id=2');
    const [oldAreas] = await connection.query('SELECT id,name,ticket_prefix,capacity,occupied,active FROM parking_areas ORDER BY id');
    const snapshots = await Promise.all([
      connection.query('SELECT * FROM parking_transactions ORDER BY id'),
      connection.query('SELECT * FROM activity_logs ORDER BY id'),
      connection.query('SELECT * FROM parking_requests ORDER BY user_id,operation,request_key')
    ]);
    const plan = await dryRunAreaTypes(connection);
    assert.deepEqual(plan.blockers, []);
    assert.deepEqual(plan.planned.map(({ id, vehicle_type }) => [id, vehicle_type]), [[1, 'motor'], [2, 'mobil']]);
    assert.deepEqual(plan.deactivation, { id: 3, name: 'Bekasi', current_active: true, active: false });
    assert.equal(plan.hasColumn, false);
    await connection.query(`CREATE TRIGGER fail_retirement BEFORE UPDATE ON parking_areas FOR EACH ROW
      BEGIN
        IF OLD.id=3 AND NEW.active=0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Simulasi gagal nonaktif'; END IF;
      END`);
    await assert.rejects(applyAreaTypes(connection), { code: 'ER_SIGNAL_EXCEPTION' });
    const interrupted = await dryRunAreaTypes(connection);
    assert.equal(interrupted.hasForeignKey, true);
    assert.deepEqual(interrupted.planned.map(area => area.current), [null, null]);
    assert.equal(interrupted.deactivation.current_active, true);
    await connection.query('DROP TRIGGER fail_retirement');
    assert.deepEqual(await applyAreaTypes(connection), { schemaChanged: false, assigned: 2, deactivated: true });
    const result = await dryRunAreaTypes(connection);
    assert.equal(result.hasForeignKey, true);
    assert.deepEqual(result.areas.map(({ vehicle_type, ...area }) => area),
      oldAreas.map(area => area.id === 3 ? { ...area, active: 0 } : area));
    assert.deepEqual(result.areas.map(({ id, vehicle_type }) => [id, vehicle_type]), [[1, 'motor'], [2, 'mobil'], [3, null]]);
    assert.deepEqual(result.activeByType, [{ area_id: 1, vehicle_type: 'motor', count: 1 }]);
    assert.deepEqual(await applyAreaTypes(connection), { schemaChanged: false, assigned: 0, deactivated: false });
    const preserved = await Promise.all([
      connection.query('SELECT * FROM parking_transactions ORDER BY id'),
      connection.query('SELECT * FROM activity_logs ORDER BY id'),
      connection.query('SELECT * FROM parking_requests ORDER BY user_id,operation,request_key')
    ]);
    assert.deepEqual(preserved.map(([rows]) => rows), snapshots.map(([rows]) => rows));
    await assert.rejects(connection.query('DELETE FROM parking_areas WHERE id=3'), { code: 'ER_ROW_IS_REFERENCED_2' });
  } finally {
    await connection.query('DROP DATABASE ??', [name]);
  }
});
