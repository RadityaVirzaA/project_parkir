import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';
import { createApp } from '../src/app.js';
import { createPool } from '../src/db.js';
import { tokenHash } from '../src/core.js';
import { todayWib } from '../src/management.js';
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
    assert.doesNotMatch(schema, /^\s*(?:USE\s|(?:CREATE|DROP|ALTER)\s+(?:DATABASE|SCHEMA)\s)/im);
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
    let beforeTransaction;
    server = createApp({
      query: db.query.bind(db),
      execute: db.execute.bind(db),
      async getConnection() {
        await beforeTransaction?.();
        return db.getConnection();
      }
    }).listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    const base = 'http://127.0.0.1:' + server.address().port + '/api';

    async function api(status, method, path, token, body, key) {
      const headers = {};
      if (token) headers.Authorization = 'Bearer ' + token;
      if (key) headers['Idempotency-Key'] = key;
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
      if (response.status === 204) assert.equal(await response.text(), '');
      const result = response.status === 204 ? null : await response.json();
      if (status !== null) assert.equal(response.status, status, JSON.stringify(result));
      return status === null ? { status: response.status, ...result } : result?.data ?? result?.error;
    }

    const login = async username => (await api(200, 'POST', '/auth/login', null, { username, password })).token;
    assert.deepEqual(await api(200, 'GET', '/health'), { status: 'ok' });
    const adminToken = await login('admin');
    const adminUser = await api(200, 'GET', '/auth/me', adminToken);
    const createUser = (username, role) => api(201, 'POST', '/admin/users', adminToken, { username, password, role });
    for (const role of ['petugas_masuk','petugas_keluar','owner']) {
      await createUser(role, role);
    }
    const entry = await login('petugas_masuk');
    const exit = await login('petugas_keluar');
    const owner = await login('owner');
    const rate = { vehicle_type:'motor', hourly_rate:2000 };
    await api(201, 'POST', '/admin/tarif', adminToken, rate);
    const areaA = (await api(201, 'POST', '/admin/area', adminToken, { name:'A', capacity:1, vehicle_type:'motor' })).id;
    const areaB = (await api(201, 'POST', '/admin/area', adminToken, { name:'B', capacity:3, vehicle_type:'motor' })).id;
    const enter = (plate, area_id, key = randomUUID(), status = 201) =>
      api(status, 'POST', '/parkir/masuk', entry, { plate, vehicle_type:'motor', area_id }, key);
    const park = (method, path, body, key, status = 200) =>
      api(status, method, '/parkir' + path, exit, body, key);

    await t.test('Sesi kedaluwarsa dan pembatasan peran berlaku pada ID yang valid', async () => {
      const expiredUser = await createUser('pengguna-kedaluwarsa', 'owner');
      const expired = await login(expiredUser.username);
      const [[session]] = await db.execute('SELECT token_hash FROM sessions WHERE user_id=?',[expiredUser.id]);
      assert.equal(session.token_hash,tokenHash(expired));
      await db.execute('UPDATE sessions SET expires_at=UTC_TIMESTAMP(3)-INTERVAL 1 SECOND WHERE token_hash=?',[session.token_hash]);
      await api(401,'GET','/auth/me',expired);
      await api(403,'PATCH','/admin/users/'+adminUser.id,entry,{active:false});
      await api(403,'DELETE','/admin/area/'+areaA,owner);
      await api(403,'POST','/parkir/1/estimasi-keluar',entry,{plate:'B1234AA'});
      await api(400,'PATCH','/admin/users/'+adminUser.id,adminToken,{active:false});
      assert.equal((await api(200,'GET','/auth/me',adminToken)).id,adminUser.id);
    });

    await t.test('Admin menghapus User, Tarif, dan Area tanpa referensi dengan audit atomik', async () => {
      const user = await createUser('hapus-user', 'owner');
      const userToken = await login(user.username);
      const tariff = await api(201, 'POST', '/admin/tarif', adminToken, { vehicle_type: 'hapus-tarif', hourly_rate: 3000 });
      const area = await api(201, 'POST', '/admin/area', adminToken, { name: 'Hapus Area', capacity: 5, vehicle_type: 'motor' });
      const cases = [
        { list: '/admin/users', key: 'id', id: user.id, param: user.id, invalid: '0', action: 'USER_DELETE',
          detail: { username: user.username, role: user.role, active: 1 } },
        { list: '/admin/tarif', key: 'vehicle_type', id: tariff.vehicle_type, param: '%20HAPUS-TARIF%20', invalid: '%20',
          action: 'RATE_DELETE', detail: { hourly_rate: tariff.hourly_rate, active: 1 } },
        { list: '/admin/area', key: 'id', id: area.id, param: area.id, invalid: '0', action: 'AREA_DELETE',
          detail: { name: area.name, capacity: area.capacity, occupied: 0, active: 1, vehicle_type: 'motor' } }
      ];
      const path = item => `${item.list}/${item.param}`;
      const read = async item => (await api(200, 'GET', item.list, adminToken)).find(row => row[item.key] === item.id);
      const records = () => api(200, 'GET', '/admin/log', adminToken);

      assert.equal((await api(403, 'DELETE', `/admin/users/${adminUser.id}`, adminToken)).code, 'FORBIDDEN');
      for (const item of cases) {
        assert.equal((await api(401, 'DELETE', path(item))).code, 'UNAUTHENTICATED');
        for (const token of [entry, exit, owner]) {
          assert.equal((await api(403, 'DELETE', path(item), token)).code, 'FORBIDDEN');
        }
        assert.equal((await api(400, 'DELETE', `${item.list}/${item.invalid}`, adminToken)).code, 'VALIDATION_ERROR');
      }

      const before = await Promise.all(cases.map(read));
      assert.ok(before.every(Boolean));
      const logsBefore = await records();
      await db.query("CREATE TRIGGER fail_delete_audit BEFORE INSERT ON activity_logs FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='intentional test failure'");
      try {
        for (const item of cases) {
          assert.equal((await api(500, 'DELETE', path(item), adminToken)).code, 'INTERNAL_ERROR');
        }
        assert.deepEqual(await Promise.all(cases.map(read)), before);
        assert.deepEqual(await records(), logsBefore);
        assert.equal((await api(200, 'GET', '/auth/me', userToken)).id, user.id);
      } finally {
        await db.query('DROP TRIGGER fail_delete_audit');
      }

      for (const item of cases) {
        await api(204, 'DELETE', path(item), adminToken);
        assert.equal(await read(item), undefined);
        assert.equal((await api(404, 'DELETE', path(item), adminToken)).code, 'NOT_FOUND');
      }
      assert.equal((await api(401, 'GET', '/auth/me', userToken)).code, 'UNAUTHENTICATED');
      const logs = await records();
      for (const { action, id, detail } of cases) {
        const matching = logs.filter(row => row.action === action && row.entity_id === String(id));
        assert.deepEqual(matching.map(row => [row.user_id, row.detail]), [[adminUser.id, detail]]);
      }
    });

    const concurrentChanges = [
      { name: 'PATCH nonaktif vs PATCH nonaktif', firstMethod: 'PATCH', firstBody: { active: false }, secondMethod: 'PATCH', secondBody: { active: false } },
      { name: 'PATCH role vs PATCH role', firstMethod: 'PATCH', firstBody: { role: 'owner' }, secondMethod: 'PATCH', secondBody: { role: 'owner' } },
      { name: 'PATCH nonaktif vs DELETE', firstMethod: 'PATCH', firstBody: { active: false }, secondMethod: 'DELETE' },
      { name: 'DELETE vs PATCH role', firstMethod: 'DELETE', secondMethod: 'PATCH', secondBody: { role: 'owner' } }
    ];
    for (const [index, scenario] of concurrentChanges.entries()) {
      await t.test(`${scenario.name} menyisakan satu Admin aktif`, async () => {
        const first = await createUser(`admin-uji-${index}-a`, 'admin');
        const second = await createUser(`admin-uji-${index}-b`, 'admin');
        const [firstToken, secondToken] = await Promise.all([login(first.username), login(second.username)]);
        await db.execute('UPDATE users SET active=0 WHERE id=?', [adminUser.id]);
        const waiting = Promise.withResolvers();
        const resume = Promise.withResolvers();
        // Tahan permintaan kedua setelah lolos middleware, lalu selesaikan perubahan pertama.
        beforeTransaction = async () => {
          beforeTransaction = undefined;
          waiting.resolve();
          await resume.promise;
        };
        const pending = api(null, scenario.secondMethod, `/admin/users/${first.id}`, secondToken, scenario.secondBody);
        try {
          await Promise.race([waiting.promise, pending.then(() => assert.fail('Permintaan selesai sebelum transaksi'))]);
          const status = scenario.firstMethod === 'PATCH' ? 200 : 204;
          await api(status, scenario.firstMethod, `/admin/users/${second.id}`, firstToken, scenario.firstBody);
          resume.resolve();
          const response = await pending;
          const [admins] = await db.query("SELECT id FROM users WHERE role='admin' AND active=1 ORDER BY id");
          assert.deepEqual({ status: response.status, code: response.error?.code, admins },
            { status: 403, code: 'FORBIDDEN', admins: [{ id: first.id }] });
          const [logs] = await db.execute('SELECT action,entity_id FROM activity_logs WHERE user_id=? OR user_id=?', [first.id, second.id]);
          assert.deepEqual(logs, [{ action: scenario.firstMethod === 'PATCH' ? 'USER_UPDATE' : 'USER_DELETE', entity_id: String(second.id) }]);
        } finally {
          beforeTransaction = undefined;
          resume.resolve();
          await pending.catch(() => {});
          await db.execute('UPDATE users SET active=(id=?) WHERE id IN (?,?,?)', [adminUser.id, adminUser.id, first.id, second.id]);
        }
      });
    }

    await t.test('Dua Admin yang saling menghapus secara bersamaan menyisakan satu dari kedua akun aktif', async () => {
      const first = await createUser('admin-pertama', 'admin');
      const second = await createUser('admin-kedua', 'admin');
      const [firstToken, secondToken] = await Promise.all([login(first.username), login(second.username)]);
      const responses = await Promise.all([
        api(null, 'DELETE', `/admin/users/${second.id}`, firstToken),
        api(null, 'DELETE', `/admin/users/${first.id}`, secondToken)
      ]);
      assert.equal(responses.filter(({ status }) => status === 204).length, 1);
      const rejected = responses.find(({ status }) => status !== 204);
      assert.equal(rejected.error.code, { 401: 'UNAUTHENTICATED', 403: 'FORBIDDEN' }[rejected.status]);
      const remaining = (await api(200, 'GET', '/admin/users', adminToken))
        .filter(row => [first.id, second.id].includes(row.id));
      assert.equal(remaining.length, 1);
      assert.equal(remaining[0].role, 'admin');
      assert.equal(remaining[0].active, 1);
    });

    const vehicles = '/admin/kendaraan';
    await t.test('Admin dapat membuat, membaca, mengoreksi, dan menghapus kendaraan tanpa transaksi', async () => {
      const input = { plate: 'b 505 aa', vehicle_type: ' MOTOR ' };
      const creates = await Promise.all([input, { plate: 'B505AA', vehicle_type: 'motor' }].map(body =>
        api(null, 'POST', vehicles, adminToken, body)));
      assert.deepEqual(creates.map(response => response.status).sort(), [201, 409]);
      assert.equal(creates.find(response => response.status === 409).error.code, 'DUPLICATE');
      const created = creates.find(response => response.status === 201).data;
      assert.deepEqual(created, { id: created.id, plate: 'B505AA', vehicle_type: 'motor' });
      const path = vehicles + '/' + created.id;
      const search = plate => api(200, 'GET', vehicles + '?plate=' + encodeURIComponent(plate), adminToken);
      assert.deepEqual(await search(input.plate), [created]);

      for (const [method, route, body] of [
        ['GET', vehicles], ['POST', vehicles, input],
        ['PATCH', path, { plate: 'B506AA' }], ['DELETE', path]
      ]) {
        assert.equal((await api(401, method, route, null, body)).code, 'UNAUTHENTICATED');
        for (const token of [entry, exit, owner]) {
          assert.equal((await api(403, method, route, token, body)).code, 'FORBIDDEN');
        }
      }

      for (const body of [{}, { ...input, plate: 'B@1' }, { ...input, vehicle_type: 1 }]) {
        assert.equal((await api(400, 'POST', vehicles, adminToken, body)).code, 'VALIDATION_ERROR');
      }
      await api(201, 'POST', '/admin/tarif', adminToken, { vehicle_type: 'mobil', hourly_rate: 5000 });
      await api(200, 'PATCH', '/admin/tarif/mobil', adminToken, { hourly_rate: 5000, active: false });
      for (const vehicle_type of ['mobil', 'jenis-tidak-terdaftar']) {
        const error = await api(409, 'POST', vehicles, adminToken, { plate: 'B506AA', vehicle_type });
        assert.equal(error.code, 'RATE_UNAVAILABLE');
      }
      assert.deepEqual(await search('B506AA'), []);
      assert.equal((await api(400, 'DELETE', vehicles + '/0', adminToken)).code, 'VALIDATION_ERROR');

      const updated = { ...created, plate: 'B506AA' };
      assert.deepEqual(await api(200, 'PATCH', path, adminToken, { plate: updated.plate }), updated);
      assert.deepEqual(await search(created.plate), []);
      assert.deepEqual(await search(updated.plate), [updated]);
      assert.equal(await api(204, 'DELETE', path, adminToken), undefined);
      assert.deepEqual(await search(updated.plate), []);
      assert.equal((await api(404, 'DELETE', path, adminToken)).code, 'NOT_FOUND');

      const records = await api(200, 'GET', '/admin/log', adminToken);
      const actions = records.filter(record => record.entity_id === String(created.id) && record.action.startsWith('VEHICLE_'));
      assert.deepEqual(actions.map(record => [record.action, record.user_id, record.detail]), [
        ['VEHICLE_DELETE', adminUser.id, { plate: updated.plate, vehicle_type: updated.vehicle_type }],
        ['VEHICLE_UPDATE', adminUser.id, { before: created, after: updated }],
        ['VEHICLE_CREATE', adminUser.id, { plate: created.plate, vehicle_type: created.vehicle_type }]
      ]);
    });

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
    assert.equal((await api(409, 'DELETE', vehicles + '/' + vehicle.id, adminToken)).code, 'DATA_IN_USE');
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

    const spare = await api(201, 'POST', vehicles, adminToken, { plate: 'B507AA', vehicle_type: 'motor' });
    await db.query("CREATE TRIGGER fail_audit BEFORE INSERT ON activity_logs FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='intentional test failure'");
    try {
      await api(500, 'POST', vehicles, adminToken, { plate: 'B508AA', vehicle_type: 'motor' });
      await api(500, 'DELETE', vehicles + '/' + spare.id, adminToken);
      assert.deepEqual(await api(200, 'GET', vehicles + '?plate=B508AA', adminToken), []);
      assert.deepEqual(await api(200, 'GET', vehicles + '?plate=B507AA', adminToken), [spare]);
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
    assert.equal((await api(409, 'DELETE', vehicles + '/' + vehicle.id, adminToken)).code, 'DATA_IN_USE');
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

    await t.test('DELETE menjaga transaksi aktif dan selesai, kendaraan, log, dan permintaan parkir', async () => {
      const tariff = await api(201, 'POST', '/admin/tarif', adminToken, { vehicle_type: 'riwayat', hourly_rate: 3000 });
      const historyArea = await api(201, 'POST', '/admin/area', adminToken, {
        name: 'Area Riwayat', capacity: 1, vehicle_type: tariff.vehicle_type
      });
      const history = await api(201, 'POST', '/parkir/masuk', entry,
        { plate: 'B600AA', vehicle_type: tariff.vehicle_type, area_id: historyArea.id }, randomUUID());
      const historyPath = '/' + history.id;
      const areaPath = `/admin/area/${historyArea.id}`;
      const ratePath = `/admin/tarif/${tariff.vehicle_type}`;
      const inUse = async path => assert.equal((await api(409, 'DELETE', path, adminToken)).code, 'DATA_IN_USE', path);
      await inUse(areaPath);
      await inUse(ratePath);
      assert.deepEqual(await park('GET', '/tiket/' + history.ticket), history);

      await api(200, 'PATCH', areaPath, adminToken, { name: historyArea.name, capacity: 1, active: false });
      assert.equal((await api(409, 'POST', '/parkir/masuk', entry,
        { plate: 'B603AA', vehicle_type: tariff.vehicle_type, area_id: historyArea.id }, randomUUID())).code, 'AREA_UNAVAILABLE');
      const quote = await park('POST', historyPath + '/estimasi-keluar', { plate: history.plate });
      const completed = await park('POST', historyPath + '/keluar', { quote_id: quote.quote_id, cash_received: quote.fee }, randomUUID());
      assert.equal(completed.status, 'KELUAR');
      assert.equal((await api(409, 'PATCH', areaPath, adminToken, {
        name: historyArea.name, capacity: 1, active: false, vehicle_type: 'motor'
      })).code, 'AREA_TYPE_IN_USE');
      const [historyVehicle] = await api(200, 'GET', vehicles + '?plate=' + history.plate, adminToken);
      await api(200, 'PATCH', vehicles + '/' + historyVehicle.id, adminToken, { vehicle_type: 'motor' });
      await api(200, 'PATCH', ratePath, adminToken, { hourly_rate: tariff.hourly_rate, active: false });
      await api(200, 'PATCH', areaPath, adminToken, { name: historyArea.name, capacity: 1, active: false });
      const areas = await api(200, 'GET', '/admin/area', adminToken);
      assert.equal(areas.find(row => row.id === historyArea.id).occupied, 0);
      await inUse(areaPath);
      await inUse(ratePath);
      assert.deepEqual(await park('GET', historyPath + '/struk'), completed);

      await api(201, 'POST', '/admin/tarif', adminToken, { vehicle_type: 'khusus-kendaraan', hourly_rate: 3000 });
      const unusedVehicle = await api(201, 'POST', vehicles, adminToken, { plate: 'B601AA', vehicle_type: 'khusus-kendaraan' });
      await inUse('/admin/tarif/khusus-kendaraan');
      assert.deepEqual(await api(200, 'GET', vehicles + '?plate=B601AA', adminToken), [unusedVehicle]);

      const logUser = await createUser('admin-dengan-log', 'admin');
      const logToken = await login(logUser.username);
      await api(201, 'POST', '/admin/area', logToken, { name: 'Area dari Admin lain', capacity: 1, vehicle_type: 'motor' });
      await api(200, 'PATCH', `/admin/users/${logUser.id}`, adminToken, { active: false });
      const requestUser = await createUser('petugas-dengan-permintaan', 'petugas_masuk');
      await db.execute("INSERT INTO parking_requests (user_id,operation,request_key,payload_hash) VALUES (?,'entry',?,?)",
        [requestUser.id, randomUUID(), 'a'.repeat(64)]);
      const [transactionUsers] = await db.execute('SELECT entry_by,exit_by FROM parking_transactions WHERE id=?', [history.id]);
      const snapshots = await Promise.all([
        api(200, 'GET', '/admin/log', adminToken),
        db.execute('SELECT * FROM parking_requests WHERE user_id=?', [requestUser.id])
      ]);
      for (const id of [logUser.id, requestUser.id, transactionUsers[0].entry_by, transactionUsers[0].exit_by]) {
        await inUse(`/admin/users/${id}`);
      }
      assert.deepEqual(await api(200, 'GET', '/admin/log', adminToken), snapshots[0]);
      assert.deepEqual((await db.execute('SELECT * FROM parking_requests WHERE user_id=?', [requestUser.id]))[0], snapshots[1][0]);
      assert.deepEqual(await park('GET', historyPath + '/struk'), completed);
    });
    await t.test('Okupansi, kode aktif dan total Owner cocok dengan data SQL', async () => {
      const [occupancy] = await db.query(`
        SELECT a.id FROM parking_areas a LEFT JOIN parking_transactions p ON p.area_id=a.id AND p.status='MASUK'
        GROUP BY a.id,a.occupied HAVING a.occupied<>COUNT(p.id)`);
      assert.deepEqual(occupancy,[]);
      const [duplicates] = await db.query(`
        SELECT active_ticket_code FROM parking_transactions WHERE active_ticket_code IS NOT NULL
        GROUP BY active_ticket_code HAVING COUNT(*)>1`);
      assert.deepEqual(duplicates,[]);
      const [cashMismatches] = await db.query(`
        SELECT id FROM parking_transactions WHERE status='KELUAR' AND cash_received<>fee+change_due`);
      assert.deepEqual(cashMismatches,[]);
      const [[sql]] = await db.query(`
        SELECT COUNT(*) AS count,CAST(COALESCE(SUM(fee),0) AS CHAR) AS total FROM parking_transactions
        WHERE status='KELUAR'`);
      const last = todayWib();
      const first = await api(200,'GET',`/laporan/pendapatan?mulai=2000-01-01&akhir=${last}&page=1&limit=1`,owner);
      const second = await api(200,'GET',`/laporan/pendapatan?mulai=2000-01-01&akhir=${last}&page=2&limit=1`,owner);
      assert.equal(first.count,Number(sql.count));
      assert.equal(first.total_revenue,sql.total);
      assert.equal(second.total_revenue,sql.total);
      assert.notEqual(first.transactions[0].id,second.transactions[0].id);
    });
    await t.test('Jenis area berlaku untuk API langsung, termasuk entri yang bersamaan', async () => {
      await api(200, 'PATCH', '/admin/tarif/mobil', adminToken, { hourly_rate: 5000, active: true });
      await api(400, 'POST', '/admin/area', adminToken, { name: 'Area Tanpa Jenis', capacity: 1 });
      await api(409, 'POST', '/admin/area', adminToken, { name: 'Area Salah', capacity: 1, vehicle_type: 'tidak-ada' });
      const motor = await api(201, 'POST', '/admin/area', adminToken, { name: 'Area A', capacity: 1, vehicle_type: 'motor' });
      const mobil = await api(201, 'POST', '/admin/area', adminToken, { name: 'Area B', capacity: 1, vehicle_type: 'mobil' });
      const areas = await api(200, 'GET', '/area', entry);
      assert.equal(areas.find(area => area.id === motor.id).vehicle_type, 'motor');
      assert.equal(areas.find(area => area.id === mobil.id).vehicle_type, 'mobil');
      const attempt = (plate, type, area, requestKey = randomUUID()) =>
        api(null, 'POST', '/parkir/masuk', entry, { plate, vehicle_type: type, area_id: area.id }, requestKey);
      const [wrongMotor, wrongMobil] = await Promise.all([
        attempt('B904MA', 'motor', mobil), attempt('B905MA', 'mobil', motor)
      ]);
      assert.equal(wrongMotor.error.code, 'AREA_TYPE_MISMATCH');
      assert.equal(wrongMobil.error.code, 'AREA_TYPE_MISMATCH');
      const [[untouched]] = await db.query("SELECT COUNT(*) AS count FROM vehicles WHERE plate IN ('B904MA','B905MA')");
      assert.equal(Number(untouched.count), 0);
      const requestKey = randomUUID();
      const [firstMotor, replay, car] = await Promise.all([
        attempt('B904MA', 'motor', motor, requestKey), attempt('B904MA', 'motor', motor, requestKey),
        attempt('B905MA', 'mobil', mobil)
      ]);
      assert.deepEqual(firstMotor, replay);
      assert.equal(firstMotor.status, 201);
      assert.equal(car.status, 201);
      assert.notEqual(firstMotor.data.ticket_code, car.data.ticket_code);
      assert.equal((await attempt('B906MA', 'motor', motor)).error.code, 'AREA_FULL');
      for (const ticket of [firstMotor.data, car.data]) {
        const quote = await park('POST', `/${ticket.id}/estimasi-keluar`, { plate: ticket.plate });
        const receipt = await park('POST', `/${ticket.id}/keluar`, { quote_id: quote.quote_id, cash_received: quote.fee }, randomUUID());
        assert.equal(receipt.status, 'KELUAR');
      }
      assert.deepEqual((await api(200, 'GET', '/area', entry)).filter(area => [motor.id, mobil.id].includes(area.id))
        .map(area => area.occupied), [0, 0]);
    });

    await t.test('Filter log WIB menjaga pagination 100 baris dan menolak tanggal masa depan', async () => {
      const start = '2026-11-22 17:00:00.000';
      const last = '2026-11-23 16:59:59.999';
      await db.query('INSERT INTO activity_logs (user_id,action,entity_id,detail,created_at) VALUES ?', [
        Array.from({ length: 105 }, (_, index) => [adminUser.id, 'FILTER_TEST', String(index), '{}', index === 0 ? start : last])
          .concat([[adminUser.id, 'OUTSIDE', 'before', '{}', '2026-11-22 16:59:59.999'],
            [adminUser.id, 'OUTSIDE', 'after', '{}', '2026-11-23 17:00:00.000']])
      ]);
      const url = '/admin/log?mulai=2026-11-23&akhir=2026-11-23';
      const first = await api(null, 'GET', url, adminToken);
      assert.equal(first.status, 200);
      assert.equal(typeof first.next_before, 'string');
      assert.equal(first.data.length, 100);
      assert.equal(first.next_before, first.data.at(-1).id);
      const next = await api(null, 'GET', url + '&before=' + first.next_before, adminToken);
      assert.equal(next.data.length, 5);
      assert.equal(next.next_before, null);
      const all = [...first.data, ...next.data];
      assert.equal(new Set(all.map(row => row.id)).size, 105);
      assert.ok(all.every(row => row.action === 'FILTER_TEST'));
      assert.equal(all.at(-1).created_at, '2026-11-22T17:00:00.000Z');
      const unfiltered = await api(200, 'GET', '/admin/log', adminToken);
      assert.equal(unfiltered[0].action, 'OUTSIDE');
      assert.equal((await api(400, 'GET', '/admin/log?mulai=2026-11-23', adminToken)).code, 'VALIDATION_ERROR');
      for (const [path, token] of [['/admin/log', adminToken], ['/laporan/pendapatan', owner]]) {
        const future = '2099-12-11';
        assert.equal((await api(400, 'GET', `${path}?mulai=${todayWib()}&akhir=${future}`, token)).code, 'VALIDATION_ERROR');
      }
    });
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    if (db) await db.end();
    try { if (dbCreated) await admin.query('DROP DATABASE ??', [dbName]); }
    finally { await admin.end(); }
  }
});
