import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import mysql from 'mysql2/promise';
import { createApp } from '../src/app.js';
import { hashPassword, tokenHash } from '../src/core.js';

const databaseUser = process.env.PARKIR_TEST_DB_USER;

test('Phase 8.1: kode tiket dan riwayat pada InnoDB', {
  skip: !databaseUser && 'PARKIR_TEST_DB_USER belum diatur',
}, async t => {
  const config = {
    host: process.env.PARKIR_TEST_DB_HOST || '127.0.0.1',
    port: Number(process.env.PARKIR_TEST_DB_PORT || 3306),
    user: databaseUser,
    password: process.env.PARKIR_TEST_DB_PASSWORD,
    timezone: 'Z',
    supportBigNumbers: true,
    bigNumberStrings: true,
  };
  const schemaName = 'parkir_test_' + randomUUID().replaceAll('-', '');
  const connection = await mysql.createConnection({ ...config, multipleStatements: true });
  let schemaCreated = false;
  let pool;
  let server;
  t.after(async () => {
    try {
      if (server?.listening) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      if (pool) await pool.end();
      if (schemaCreated) await connection.query('DROP DATABASE ??', [schemaName]);
    } finally {
      await connection.end();
    }
  });

  const schema = (await readFile(new URL('../database.sql', import.meta.url), 'utf8'))
    .replace(/^\uFEFF/, '').replace(/^CREATE DATABASE[^\n]*\nUSE[^\n]*\n/, '');
  assert.doesNotMatch(schema, /^\s*(?:USE\s|(?:CREATE|DROP|ALTER)\s+(?:DATABASE|SCHEMA)\s)/im);
  await connection.query('CREATE DATABASE ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci', [schemaName]);
  schemaCreated = true;
  await connection.query('USE ??', [schemaName]);
  await connection.query(schema);
  pool = mysql.createPool({ ...config, database: schemaName, connectionLimit: 10 });
  pool.on('connection', db => {
    db.query("SET time_zone = '+00:00'", error => { if (error) db.destroy(); });
  });
  const password = randomBytes(20).toString('hex');
  await pool.execute("INSERT INTO users (username,password_hash,role) VALUES (?,?,'admin')",
    ['admin-phase81', await hashPassword(password)]);

  server = createApp(pool).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api`;

  async function api(method, path, { token, body, key, status = 200 } = {}) {
    const headers = {};
    if (token) headers.Authorization = 'Bearer ' + token;
    if (key) headers['Idempotency-Key'] = key;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
    const text = await response.text();
    const result = text ? JSON.parse(text) : undefined;
    if (status !== null) assert.equal(response.status, status, method + ' ' + path + ' ' + text);
    if (response.status === 204) assert.equal(text, '');
    return status === null ? { status: response.status, ...result } : result;
  }

  const login = async username => (await api('POST', '/auth/login', { body: { username, password } })).data.token;
  const admin = await login('admin-phase81');
  const users = {};
  const tokens = {};
  for (const role of ['petugas_masuk', 'petugas_keluar', 'owner']) {
    users[role] = (await api('POST', '/admin/users', {
      token: admin, status: 201, body: { username: role, password, role },
    })).data;
    tokens[role] = await login(role);
  }
  const entry = tokens.petugas_masuk;
  const exit = tokens.petugas_keluar;
  await api('POST', '/admin/tarif', { token: admin, status: 201, body: { vehicle_type: 'motor', hourly_rate: 2000 } });

  async function addArea(name, capacity) {
    return (await api('POST', '/admin/area', {
      token: admin, status: 201, body: { name, capacity, vehicle_type: 'motor' }
    })).data;
  }

  const areaA = await addArea('Area A', 50);
  const areaB = await addArea('Area B', 50);
  const otherArea = await addArea('Lantai Uji', 2);
  const updateArea = (area, fields, status = 200) => api('PATCH', '/admin/area/' + area.id, {
    token: admin, status, body: { name: area.name, capacity: area.capacity, active: true, ...fields },
  });
  const enter = (plate, area, { status = 201, key = randomUUID() } = {}) => api('POST', '/parkir/masuk', {
    token: entry, body: { plate, vehicle_type: 'motor', area_id: area.id }, key, status,
  });
  const findActive = (search, status = 200, token = exit) =>
    api('GET', '/parkir/cari?' + new URLSearchParams(search), { token, status });
  const ticketHistory = (search, token = exit, status = 200) =>
    api('GET', '/parkir/riwayat-tiket?' + new URLSearchParams(search), { token, status });
  const adminHistory = (search, token = admin, status = 200) =>
    api('GET', '/admin/riwayat?' + new URLSearchParams(search), { token, status });
  const fromUuid = async (uuid, token = exit) => (await api('GET', '/parkir/tiket/' + uuid, { token })).data;
  const quote = (ticket, { plate = ticket.plate, entry_at, status = 200 } = {}) => api('POST', '/parkir/' + ticket.id + '/estimasi-keluar', {
    token: exit, body: { plate, entry_at }, status,
  });
  const pay = (ticket, estimate, { cash = estimate.fee, key = randomUUID(), status = 200, token = exit } = {}) =>
    api('POST', '/parkir/' + ticket.id + '/keluar', {
      token, key, status, body: { quote_id: estimate.quote_id, cash_received: cash },
    });
  const expectedCodes = prefix => Array.from({ length: 50 }, (_, index) => prefix + '-' + String(index + 1).padStart(2, '0'));
  const adminRow = ({ id, ticket_code, plate, vehicle_type, area_name, entry_at, exit_at, status, fee }) =>
    ({ id, ticket_code, plate, vehicle_type, area_name, entry_at, exit_at, status, fee });
  let firstTicket;
  let firstReceipt;
  let reusedTicket;
  let otherPrefix;

  await t.test('50 transaksi berurutan memakai A-01 sampai A-50 tanpa duplikasi', async () => {
    const rows = [];
    for (const [index, expected] of expectedCodes('A').entries()) {
      const { data } = await enter('AA81' + String(index + 1).padStart(2, '0') + 'X', areaA);
      assert.equal(data.ticket_code, expected);
      assert.equal(data.status, 'MASUK');
      rows.push(data);
    }
    firstTicket = rows[0];
    assert.equal(new Set(rows.map(row => row.id)).size, 50);
    assert.equal(new Set(rows.map(row => row.ticket)).size, 50);
    assert.ok(rows.every(row => Number.isFinite(Date.parse(row.entry_at))));
    const rejection = await enter('A81OVERX', areaA, { status: 409 });
    assert.equal(rejection.error.code, 'AREA_FULL');
    const [[{ total }]] = await pool.execute("SELECT COUNT(*) AS total FROM vehicles WHERE plate='A81OVERX'");
    assert.equal(Number(total), 0);
    assert.equal((await updateArea(areaA, { capacity: 49 }, 409)).error.code, 'CAPACITY_TOO_SMALL');
    assert.equal((await updateArea(areaA, { capacity: 100 }, 400)).error.code, 'VALIDATION_ERROR');
    const incompatible = await api('POST', '/admin/area', {
      token: admin, status: 400, body: { name: 'Area Di Atas Batas', capacity: 100 },
    });
    assert.equal(incompatible.error.code, 'VALIDATION_ERROR');
    const [{ insertId }] = await pool.execute("INSERT INTO parking_areas (name,capacity,vehicle_type) VALUES (?,100,'motor')", ['Area Lama Besar']);
    assert.equal((await enter('A81LARGEX', { id: insertId }, { status: 409 })).error.code, 'AREA_CAPACITY_UNSUPPORTED');
    await pool.execute('DELETE FROM parking_areas WHERE id=?', [insertId]);
  });

  await t.test('permintaan serentak dibatasi kapasitas dan kode aktif unik pada basis data', async () => {
    const results = await Promise.all(Array.from({ length: 52 }, (_, index) =>
      enter('BB81' + String(index + 1).padStart(2, '0') + 'X', areaB, { status: null })));
    const successes = results.filter(result => result.status === 201).map(result => result.data);
    const failures = results.filter(result => result.status !== 201);
    assert.deepEqual(successes.map(row => row.ticket_code).sort(), expectedCodes('B'));
    assert.equal(new Set(successes.map(row => row.ticket)).size, 50);
    assert.deepEqual(failures.map(result => [result.status, result.error.code]), [
      [409, 'AREA_FULL'], [409, 'AREA_FULL'],
    ]);
    const [prefixes] = await pool.query('SELECT id,ticket_prefix,occupied FROM parking_areas ORDER BY id');
    assert.deepEqual(prefixes.slice(0, 2).map(row => [row.ticket_prefix, row.occupied]), [['A', 50], ['B', 50]]);
    otherPrefix = prefixes.find(row => row.id === otherArea.id).ticket_prefix;
    assert.match(otherPrefix, /^[A-Z]+$/);
    assert.equal(new Set(prefixes.map(row => row.ticket_prefix)).size, 3);

    const { data: spare } = await api('POST', '/admin/kendaraan', {
      token: admin, status: 201, body: { plate: 'A81DUPX', vehicle_type: 'motor' },
    });
    await assert.rejects(pool.execute(
      'INSERT INTO parking_transactions (ticket,ticket_code,vehicle_id,plate,vehicle_type,area_id,area_name,entry_by,entry_at,hourly_rate) ' +
      'VALUES (?,?,?,?,?,?,?,?,UTC_TIMESTAMP(3),?)',
      [randomUUID(), firstTicket.ticket_code, spare.id, spare.plate, 'motor',
        areaA.id, areaA.name, users.petugas_masuk.id, 2000],
    ), { code: 'ER_DUP_ENTRY' });
  });

  await t.test('kode bertahan saat pembatalan, tunai kurang, dan rollback, lalu dapat dipakai ulang setelah keluar', async () => {
    assert.equal((await findActive({ code: firstTicket.ticket_code })).data.ticket, firstTicket.ticket);
    assert.equal((await findActive({ plate: 'aa 8101 x' })).data.ticket, firstTicket.ticket);
    assert.equal((await quote(firstTicket, { plate: 'XX8123X', status: 409 })).error.code, 'PLATE_MISMATCH');
    const wrongEntry = new Date(Date.parse(firstTicket.entry_at) - 60000).toISOString();
    assert.equal((await quote(firstTicket, { entry_at: wrongEntry, status: 409 })).error.code, 'ENTRY_TIME_MISMATCH');
    assert.equal((await quote(firstTicket, { entry_at: 'bukan-tanggal', status: 400 })).error.code, 'VALIDATION_ERROR');
    const { data: beforeCancel } = await quote(firstTicket, { entry_at: firstTicket.entry_at });
    await api('DELETE', `/parkir/${firstTicket.id}/estimasi-keluar/${beforeCancel.quote_id}`, { token: exit, status: 204 });
    const afterCancel = (await findActive({ code: firstTicket.ticket_code })).data;
    assert.equal(afterCancel.id, firstTicket.id);
    assert.equal(afterCancel.quoted_at, null);
    assert.equal(afterCancel.ticket_code, firstTicket.ticket_code);
    const { data: estimate } = await quote(firstTicket);
    assert.notEqual(estimate.quote_id, beforeCancel.quote_id);
    assert.equal((await pay(firstTicket, estimate, { cash: estimate.fee - 1, status: 409 })).error.code, 'INSUFFICIENT_CASH');
    assert.equal((await pay(firstTicket, estimate, { token: entry, status: 403 })).error.code, 'FORBIDDEN');

    const entryKey = randomUUID();
    const paymentKey = randomUUID();
    await pool.query("CREATE TRIGGER fail_phase81_audit BEFORE INSERT ON activity_logs FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='intentional Phase 8.1 failure'");
    try {
      await enter('C81ROLLX', otherArea, { status: 500, key: entryKey });
      await pay(firstTicket, estimate, { key: paymentKey, status: 500 });
      assert.equal((await enter('A81WAITX', areaA, { status: 409 })).error.code, 'AREA_FULL');
      assert.equal((await findActive({ code: firstTicket.ticket_code })).data.id, firstTicket.id);
      const [[{ total }]] = await pool.execute('SELECT COUNT(*) AS total FROM parking_transactions WHERE area_id=?', [otherArea.id]);
      assert.equal(Number(total), 0);
    } finally {
      await pool.query('DROP TRIGGER fail_phase81_audit');
    }
    const { data: otherTicket } = await enter('C81ROLLX', otherArea, { key: entryKey });
    assert.equal(otherTicket.ticket_code, otherPrefix + '-01');

    firstReceipt = (await pay(firstTicket, estimate, { key: paymentKey })).data;
    assert.equal(firstReceipt.status, 'KELUAR');
    assert.equal(firstReceipt.ticket_code, firstTicket.ticket_code);
    assert.equal(firstReceipt.ticket, firstTicket.ticket);
    assert.equal(firstReceipt.entry_at, firstTicket.entry_at);
    assert.ok(Date.parse(firstReceipt.exit_at) >= Date.parse(firstReceipt.entry_at));
    assert.deepEqual((await pay(firstTicket, estimate, { key: paymentKey })).data, firstReceipt);
    assert.deepEqual((await api('GET', '/parkir/' + firstReceipt.id + '/struk', { token: exit })).data, firstReceipt);
    assert.equal((await findActive({ code: firstTicket.ticket_code }, 404)).error.code, 'ACTIVE_TICKET_NOT_FOUND');
    assert.equal((await findActive({ plate: firstTicket.plate }, 404)).error.code, 'ACTIVE_TICKET_NOT_FOUND');
    assert.equal((await updateArea(areaA, { capacity: 49 }, 409)).error.code, 'TICKET_NUMBER_IN_USE');
    await updateArea(areaA, { name: 'Beranda' });
    const [[{ ticket_prefix }]] = await pool.execute('SELECT ticket_prefix FROM parking_areas WHERE id=?', [areaA.id]);
    assert.equal(ticket_prefix, 'A');
    const newAreaA = await addArea('Area A', 1);
    assert.notEqual(newAreaA.ticket_prefix, ticket_prefix);
    assert.equal((await enter('A81OTHERX', newAreaA)).data.ticket_code, newAreaA.ticket_prefix + '-01');

    const key = randomUUID();
    reusedTicket = (await enter('A81NEXTX', areaA, { key })).data;
    assert.equal(reusedTicket.ticket_code, firstTicket.ticket_code);
    assert.equal(reusedTicket.area_name, 'Beranda');
    assert.notEqual(reusedTicket.id, firstTicket.id);
    assert.notEqual(reusedTicket.ticket, firstTicket.ticket);
    assert.ok(Date.parse(reusedTicket.entry_at) > Date.parse(firstReceipt.entry_at));
    assert.deepEqual((await enter('A81NEXTX', areaA, { key })).data, reusedTicket);
    assert.equal((await findActive({ code: reusedTicket.ticket_code })).data.ticket, reusedTicket.ticket);
    assert.deepEqual(await fromUuid(firstTicket.ticket, entry), firstReceipt);
    assert.deepEqual(await fromUuid(reusedTicket.ticket), reusedTicket);
  });

  await t.test('riwayat kode berulang dan pencarian Admin memiliki paginasi, filter, dan hak akses', async () => {
    const code = firstTicket.ticket_code;
    const recent = await ticketHistory({ code, page: 1, limit: 1 }, entry);
    const older = await ticketHistory({ code, page: 2, limit: 1 });
    assert.deepEqual(recent, { data: [reusedTicket], count: 2, page: 1, limit: 1 });
    assert.deepEqual(older, { data: [firstReceipt], count: 2, page: 2, limit: 1 });
    const noMatch = await ticketHistory({ code: 'A-99', page: 1, limit: 25 });
    assert.deepEqual(noMatch, { data: [], count: 0, page: 1, limit: 25 });
    assert.equal((await findActive({ code: 'a-01' })).data.ticket, reusedTicket.ticket);
    assert.equal((await findActive({}, 400)).error.code, 'VALIDATION_ERROR');
    assert.equal((await findActive({ code, plate: firstTicket.plate }, 400)).error.code, 'VALIDATION_ERROR');
    assert.equal((await ticketHistory({ code: 'tidak-valid' }, exit, 400)).error.code, 'VALIDATION_ERROR');

    const foundBoth = await adminHistory({ code, page: 1, limit: 2 });
    assert.deepEqual(foundBoth, { data: [reusedTicket, firstReceipt].map(adminRow), count: 2, page: 1, limit: 2 });
    const paidOnly = await adminHistory({ code, status: 'KELUAR', page: 1, limit: 25 });
    assert.deepEqual(paidOnly, { data: [adminRow(firstReceipt)], count: 1, page: 1, limit: 25 });
    const activeOnly = await adminHistory({ plate: 'a81nextx', status: 'MASUK', page: 1, limit: 25 });
    assert.deepEqual(activeOnly, { data: [adminRow(reusedTicket)], count: 1, page: 1, limit: 25 });
    assert.equal((await adminHistory({ code, plate: reusedTicket.plate }, admin, 400)).error.code, 'VALIDATION_ERROR');
    assert.equal((await adminHistory({ code, status: 'SELESAI' }, admin, 400)).error.code, 'VALIDATION_ERROR');
    assert.equal((await api('GET', '/parkir/cari?code=' + code, { status: 401 })).error.code, 'UNAUTHENTICATED');
    assert.equal((await findActive({ code }, 403, entry)).error.code, 'FORBIDDEN');
    assert.equal((await findActive({ code }, 403, tokens.owner)).error.code, 'FORBIDDEN');
    assert.equal((await ticketHistory({ code }, tokens.owner, 403)).error.code, 'FORBIDDEN');
    for (const token of [entry, exit, tokens.owner]) {
      assert.equal((await adminHistory({ code }, token, 403)).error.code, 'FORBIDDEN');
    }
  });

  await t.test('tiket lama tanpa kode di area nonaktif tetap ditemukan, dibayar, dan disalin', async () => {
    const area = await addArea('Area Uji Legacy', 2);
    const { data: vehicle } = await api('POST', '/admin/kendaraan', {
      token: admin, status: 201, body: { plate: 'L81LEGACY', vehicle_type: 'motor' },
    });
    const uuid = randomUUID();
    await pool.execute(
      'INSERT INTO parking_transactions (ticket,vehicle_id,plate,vehicle_type,area_id,area_name,entry_by,entry_at,hourly_rate) ' +
      'VALUES (?,?,?,?,?,?,?,UTC_TIMESTAMP(3),?)',
      [uuid, vehicle.id, vehicle.plate, 'motor', area.id, area.name, users.petugas_masuk.id, 2000],
    );
    await pool.execute('UPDATE parking_areas SET occupied=1,active=0,vehicle_type=NULL WHERE id=?', [area.id]);
    const legacy = await fromUuid(uuid);
    assert.equal(legacy.ticket_code, null);
    assert.equal(legacy.status, 'MASUK');
    assert.deepEqual((await findActive({ plate: vehicle.plate })).data, legacy);
    const oldReplay = { ...legacy };
    delete oldReplay.ticket_code;
    const legacyKey = randomUUID();
    const payloadHash = tokenHash(JSON.stringify([vehicle.plate, 'motor', area.id]));
    await pool.execute(
      "INSERT INTO parking_requests (user_id,operation,request_key,payload_hash,result) VALUES (?,'entry',?,?,?)",
      [users.petugas_masuk.id, legacyKey, payloadHash, JSON.stringify(oldReplay)],
    );
    const { data: estimate } = await quote(legacy);
    const { data: receipt } = await pay(legacy, estimate);
    assert.equal(receipt.ticket_code, null);
    assert.equal(receipt.ticket, uuid);
    assert.equal(receipt.status, 'KELUAR');
    assert.deepEqual((await enter(vehicle.plate, area, { key: legacyKey })).data, legacy);
    assert.deepEqual((await api('GET', `/parkir/${legacy.id}/struk`, { token: exit })).data, receipt);
    assert.deepEqual((await adminHistory({ plate: vehicle.plate, status: 'KELUAR', page: 1, limit: 25 })).data, [adminRow(receipt)]);
  });
});
