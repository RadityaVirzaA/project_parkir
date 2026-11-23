import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';
import { createApp } from '../src/app.js';
import { createPool } from '../src/db.js';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

test('API dengan database InnoDB', {skip: !process.env.PARKIR_TEST_DB_USER && 'PARKIR_TEST_DB_USER belum diatur'}, async t => {
  const config = {
    host: process.env.PARKIR_TEST_DB_HOST || '127.0.0.1',
    port: Number(process.env.PARKIR_TEST_DB_PORT || 3306),
    user: process.env.PARKIR_TEST_DB_USER,
    password: process.env.PARKIR_TEST_DB_PASSWORD,
    timezone: 'Z',
    supportBigNumbers: true,
    bigNumberStrings: true
  };
  const dbName = 'parkir_test_' + randomUUID().replaceAll('-', '');
  const admin = await mysql.createConnection({...config, multipleStatements: true});
  let dbCreated = false;
  let db;
  let server;
  try {
    const [version] = await admin.query('SELECT VERSION() AS version');
    t.diagnostic('Server teruji: ' + version[0].version);
    const schema = (await readFile(new URL('../database.sql', import.meta.url), 'utf8'))
      .replace(/^\uFEFF/, '').replace(/^CREATE DATABASE[^\n]*\nUSE[^\n]*\n/, '');
    await admin.query('CREATE DATABASE ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci', [dbName]);
    dbCreated = true;
    await admin.query('USE ??', [dbName]);
    await admin.query(schema);
    Object.assign(process.env, { DB_HOST: config.host, DB_PORT: String(config.port),
      DB_USER: config.user, DB_PASSWORD: config.password ?? "", DB_NAME: dbName });
    db = createPool();
    const password = randomBytes(20).toString('hex');
    await promisify(execFile)(process.execPath, ['scripts/bootstrap.js'], {
      env: { ...process.env, BOOTSTRAP_USERNAME: 'admin', BOOTSTRAP_PASSWORD: password }
    });
    server = createApp(db).listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    const base = 'http://127.0.0.1:' + server.address().port + '/api';

    async function api(status, method, path, token, body, key) {
      const headers = {};
      if (token) headers.Authorization = 'Bearer ' + token;
      if (key) headers['Idempotency-Key'] = key;
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
      const result = response.status === 204 ? null : await response.json();
      if (status !== null) assert.equal(response.status, status, JSON.stringify(result));
      return status === null ? { status: response.status, ...result } : result?.data ?? result?.error;
    }

    const login = async username => (await api(200, 'POST', '/auth/login', null, { username, password })).token;
    assert.deepEqual(await api(200, 'GET', '/health'), { status: 'ok' });
    const adminToken = await login('admin');
    for (const role of ['petugas_masuk','petugas_keluar','owner']) {
      await api(201, 'POST', '/admin/users', adminToken, { username: role, password, role });
    }
    const entry = await login('petugas_masuk');
    const exit = await login('petugas_keluar');
    const owner = await login('owner');
    const rate = { vehicle_type:'motor', hourly_rate:2000 };
    await api(201, 'POST', '/admin/tarif', adminToken, rate);
    const areaA = (await api(201, 'POST', '/admin/area', adminToken, { name:'A', capacity:1 })).id;
    const areaB = (await api(201, 'POST', '/admin/area', adminToken, { name:'B', capacity:3 })).id;
    const enter = (plate, area_id, key = randomUUID(), status = 201) =>
      api(status, 'POST', '/parkir/masuk', entry, { plate, vehicle_type:'motor', area_id }, key);
    const park = (method, path, body, key, status = 200) =>
      api(status, method, '/parkir' + path, exit, body, key);

    const areaWinner = await (async () => {
        const entries = await Promise.all([enter('B 101 AA', areaA, randomUUID(), null), enter('B102AA', areaA, randomUUID(), null)]);
        assert.deepEqual(entries.map(r => r.status).sort(), [201,409]);
        assert.equal(entries.find(r => r.status === 409).error.code, 'AREA_FULL');
        const [[{ total }]] = await db.query("SELECT COUNT(*) AS total FROM vehicles WHERE plate IN ('B101AA','B102AA')");
        assert.equal(Number(total), 1);
        return entries.find(r => r.status === 201).data;
    })();
    const same = await Promise.all([enter('B 200 AA', areaB, randomUUID(), null), enter('b200aa', areaB, randomUUID(), null)]);
    assert.deepEqual(same.map(r => r.status).sort(), [201,409]);
    assert.equal(same.find(r => r.status === 409).error.code, 'ALREADY_PARKED');
    const active = same.find(r => r.status === 201).data;
    await assert.rejects(db.execute(
      'INSERT INTO parking_transactions (ticket,vehicle_id,plate,vehicle_type,area_id,area_name,entry_by,entry_at,hourly_rate) ' +
      'SELECT UUID(),vehicle_id,plate,vehicle_type,area_id,area_name,entry_by,entry_at,hourly_rate FROM parking_transactions WHERE id=?',
      [active.id]), /one_active_vehicle/);

    const key = randomUUID();
    const entries = await Promise.all([enter('B300AA', areaB, key), enter('b 300 aa', areaB, key)]);
    assert.deepEqual(entries[0], entries[1]);
    assert.equal((await enter('B301AA', areaB, key, 409)).code, 'IDEMPOTENCY_CONFLICT');
    const ticket = entries[0];
    const endpoint = '/' + ticket.id;
    const [vehicle] = await api(200,'GET','/admin/kendaraan?plate=B300AA',adminToken);
    assert.equal((await api(409,'PATCH','/admin/kendaraan/'+vehicle.id,adminToken,{plate:'B301AA'})).code, 'ALREADY_PARKED');
    assert.equal((await api(409,'PATCH','/admin/area/'+areaB,adminToken,{name:'B',capacity:1,active:true})).code, 'CAPACITY_TOO_SMALL');
    await api(200,'PATCH','/admin/tarif/motor',adminToken,{ hourly_rate:7000,active:true });
    await api(403,'GET','/admin/tarif',entry);
    await api(403,'GET','/laporan/pendapatan',exit);

    const quotePath = endpoint + '/estimasi-keluar';
    const payment = endpoint + '/keluar';
    assert.equal((await park('POST',quotePath,{plate:'B999AA'},null,409)).code,'PLATE_MISMATCH');
    const first = await park('POST',quotePath,{plate:ticket.plate});
    assert.equal(first.fee,2000);
    assert.deepEqual(await park('POST',quotePath,{plate:ticket.plate}),first);
    await db.execute('UPDATE parking_transactions SET entry_at=entry_at-INTERVAL 61 MINUTE WHERE id=?',[ticket.id]);
    assert.deepEqual(await park('POST',quotePath,{plate:ticket.plate}),first);
    await park('DELETE',quotePath+'/'+first.quote_id,undefined,null,204);
    const second = await park('POST',quotePath,{plate:ticket.plate});
    assert.equal(second.fee,4000);
    assert.notEqual(second.quote_id,first.quote_id);
    assert.equal((await park('POST',payment,{quote_id:first.quote_id,cash_received:5000},randomUUID(),409)).code,'QUOTE_CHANGED');
    assert.equal((await park('POST',payment,{quote_id:second.quote_id,cash_received:3000},randomUUID(),409)).code,'INSUFFICIENT_CASH');
    const cash = {quote_id:second.quote_id,cash_received:5000};
    const paymentKey = randomUUID();

    await db.query("CREATE TRIGGER fail_audit BEFORE INSERT ON activity_logs FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='intentional test failure'");
    try {
      await enter('B400AA',areaB,randomUUID(),500);
      await park('POST',payment,cash,paymentKey,500);
      const [[{ occupied }]] = await db.execute('SELECT occupied FROM parking_areas WHERE id=?',[areaB]);
      const [[{ plate } = {}]] = await db.execute("SELECT plate FROM vehicles WHERE plate='B400AA'");
      assert.equal(occupied,2);
      assert.equal(plate,undefined);
      assert.equal((await park('GET','/tiket/'+ticket.ticket)).status,'MASUK');
      assert.deepEqual(await park('POST',quotePath,{plate:ticket.plate}),second);
    } finally {
      await db.query('DROP TRIGGER fail_audit');
    }

    const receipts = await Promise.all([park('POST',payment,cash,paymentKey),park('POST',payment,cash,paymentKey)]);
    assert.deepEqual(receipts[0],receipts[1]);
    const receipt = receipts[0];
    assert.equal(receipt.status,'KELUAR');
    assert.equal(receipt.change_due,'1000');
    assert.equal(receipt.fee,'4000');
    assert.deepEqual(await park('GET',endpoint+'/struk'),receipt);
    assert.equal((await park('POST',payment,cash,randomUUID(),409)).code,'ALREADY_EXITED');
    assert.equal((await park('POST',payment,{...cash,cash_received:6000},paymentKey,409)).code,'IDEMPOTENCY_CONFLICT');
    assert.deepEqual(await enter('B300AA', areaB, key),ticket);
    const [[area]] = await db.execute('SELECT occupied FROM parking_areas WHERE id=?',[areaB]);
    assert.equal(area.occupied,1);
    const [[log]] = await db.execute("SELECT COUNT(*) AS total FROM activity_logs WHERE action='PARKING_EXIT' AND entity_id=?",[String(ticket.id)]);
    assert.equal(Number(log.total),1);
    const records = await api(200, 'GET', '/admin/log', adminToken);
    assert.equal(records.find(record => record.action === 'PARKING_EXIT').detail.cash_received, 5000);
    await api(200,'PATCH','/admin/kendaraan/'+vehicle.id,adminToken,{plate:'B301AA'});
    assert.equal((await park('GET',endpoint+'/struk')).plate,'B300AA');
    const reentry = await enter('B301AA',areaB);
    assert.equal(reentry.hourly_rate,7000);
    const [[{ total }]] = await db.execute("SELECT COUNT(*) AS total FROM vehicles WHERE plate IN ('B301AA','B300AA')");
    assert.equal(Number(total),1);

    await db.execute("UPDATE parking_transactions SET exit_at='2026-11-22 17:00:00.000' WHERE id=?",[ticket.id]);
    const report = await api(200,'GET','/laporan/pendapatan?mulai=2026-11-23&akhir=2026-11-23',owner);
    assert.equal(report.count,1);
    assert.equal(report.total_revenue,'4000');
    assert.equal(report.transactions[0].plate,'B300AA');
    const empty = await api(200,'GET','/laporan/pendapatan?mulai=2026-11-22&akhir=2026-11-22',owner);
    assert.equal(empty.count,0);
    assert.equal(empty.total_revenue,'0');
    assert.equal((await park('GET','/tiket/'+areaWinner.ticket)).status,'MASUK');
    const otherQuote = await park('POST', '/' + active.id + '/estimasi-keluar', { plate: active.plate });
    const competing = await Promise.all([randomUUID(), randomUUID()].map(key =>
      park('POST', '/' + active.id + '/keluar', { quote_id: otherQuote.quote_id, cash_received: 2000 }, key, null)));
    assert.deepEqual(competing.map(response => response.status).sort(), [200, 409]);
    assert.equal(competing.find(response => response.status === 409).error.code, 'ALREADY_EXITED');
    await assert.rejects(db.execute('DELETE FROM parking_areas WHERE id=?',[areaA]), {code:'ER_ROW_IS_REFERENCED_2'});
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    if (db) await db.end();
    try { if (dbCreated) await admin.query('DROP DATABASE ??', [dbName]); }
    finally { await admin.end(); }
  }
});
