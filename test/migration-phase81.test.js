import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import mysql from 'mysql2/promise';
import { migrateTicketCodes } from '../scripts/migrate-phase-8.1.js';

test('Migrasi 8.1 menjaga transaksi, estimasi, keterisian, dan kapasitas lama', {
  skip: !process.env.PARKIR_TEST_DB_USER && 'PARKIR_TEST_DB_USER belum diatur'
}, async () => {
  const connection = await mysql.createConnection({
    host: process.env.PARKIR_TEST_DB_HOST || '127.0.0.1',
    port: Number(process.env.PARKIR_TEST_DB_PORT || 3306),
    user: process.env.PARKIR_TEST_DB_USER,
    password: process.env.PARKIR_TEST_DB_PASSWORD,
    multipleStatements: true
  });
  const name = 'parkir_test_migration_' + randomUUID().replaceAll('-', '');
  let created = false;
  try {
    const schema = (await readFile(new URL('../database.sql', import.meta.url), 'utf8'))
      .replace(/^\uFEFF/, '').replace(/^CREATE DATABASE[^\n]*\nUSE[^\n]*\n/, '')
      .replace(/^ (?:ticket_prefix |ticket_code |active_ticket_code |UNIQUE KEY one_active_ticket_code |INDEX (?:area_active_codes|ticket_code_history|plate_history) ).*\r?\n/gm, '');
    assert.doesNotMatch(schema, /^\s*(?:USE\s|(?:CREATE|DROP|ALTER)\s+(?:DATABASE|SCHEMA)\s)/im);
    await connection.query('CREATE DATABASE ??', [name]);
    created = true;
    await connection.query('USE ??', [name]);
    await connection.query(schema);
    await connection.query("INSERT INTO users (username,password_hash,role) VALUES ('migrasi','placeholder','petugas_masuk')");
    await connection.query("INSERT INTO parking_areas (name,capacity,occupied) VALUES ('Area B',100,0),('Area A',50,1)");
    await connection.query("INSERT INTO rates (vehicle_type,hourly_rate) VALUES ('motor',2000)");
    await connection.query("INSERT INTO vehicles (plate,vehicle_type) VALUES ('B7777QA','motor')");
    const uuid = randomUUID();
    const quote = randomUUID();
    await connection.execute(`INSERT INTO parking_transactions
      (ticket,vehicle_id,plate,vehicle_type,area_id,area_name,entry_by,entry_at,hourly_rate,
       quote_id,quoted_at,duration_seconds,billed_hours,fee)
      VALUES (?,1,'B7777QA','motor',2,'Area A',1,'2026-11-27 01:00:00',2000,?,'2026-11-27 02:00:00',3600,1,2000)`,
    [uuid, quote]);

    const originalFields = 'id,ticket,area_id,status,quote_id,quoted_at,fee,entry_at';
    const [before] = await connection.query('SELECT ' + originalFields + ' FROM parking_transactions');
    await assert.rejects(migrateTicketCodes(connection, async () => assert.fail('Backup belum perlu')), /Area B \(100\)/);
    const [beforeColumns] = await connection.query("SHOW COLUMNS FROM parking_transactions LIKE 'ticket_code'");
    assert.equal(beforeColumns.length, 0);
    await connection.execute("UPDATE parking_areas SET capacity=40 WHERE name='Area B'");

    const result = await migrateTicketCodes(connection, async () => {
      const [columns] = await connection.query("SHOW COLUMNS FROM parking_transactions LIKE 'ticket_code'");
      assert.equal(columns.length, 0);
    });
    assert.deepEqual(result, { changed: true, areas: 2 });
    const [after] = await connection.query('SELECT ' + originalFields + ' FROM parking_transactions');
    assert.deepEqual(after, before);
    const [[{ ticket_code, active_ticket_code }]] = await connection.query(
      'SELECT ticket_code,active_ticket_code FROM parking_transactions'
    );
    assert.equal(ticket_code, null);
    assert.equal(active_ticket_code, null);
    const [areas] = await connection.query('SELECT name,ticket_prefix,capacity,occupied FROM parking_areas ORDER BY id');
    assert.deepEqual(areas, [
      { name: 'Area B', ticket_prefix: 'B', capacity: 40, occupied: 0 },
      { name: 'Area A', ticket_prefix: 'A', capacity: 50, occupied: 1 }
    ]);
    assert.deepEqual(await migrateTicketCodes(connection, async () => assert.fail('Migrasi ulang tidak menulis')), { changed: false });
  } finally {
    if (created) await connection.query('DROP DATABASE ??', [name]);
    await connection.end();
  }
});
