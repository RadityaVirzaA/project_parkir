import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, request } from '../src/lib/api.js';
import {
  adminError, adminListPath, adminRecordPath, adminWriteUncertain, editableRow,
  initialValues, isActive, nextLogPath, requireAdminResult, resources, validateAdminChange
} from '../src/features/admin/adminModel.js';
import { startFixture, testCredentials } from './support/api-fixture.mjs';

async function adminFixture(t) {
  const fixture = await startFixture();
  t.after(() => fixture.close());
  const { data: { token, user } } = await request('/auth/login', {
    baseUrl: fixture.apiBase,
    method: 'POST',
    body: { username: testCredentials.admin, password: testCredentials.password }
  });
  const api = (path, options) => request(path, { ...options, baseUrl: fixture.apiBase, token });
  return { api, fixture, user };
}

test('akun sendiri disembunyikan dari aksi dan PATCH mengirim hanya perubahan', () => {
  const row = { id: 1, username: 'uji', role: 'admin', active: 1 };
  assert.equal(editableRow('users', row, { id: 1 }), false);
  assert.equal(editableRow('users', row, { id: 2 }), true);
  assert.equal(editableRow('areas', row, { id: 1 }), true);
  const values = initialValues('users', row);
  assert.equal(validateAdminChange('users', values, row).unchanged, true);
  assert.deepEqual(validateAdminChange('users', { ...values, active: false }, row).body, { active: false });
  assert.deepEqual(validateAdminChange('users', { ...values, password: 'kata-uji-saja' }, row).body, { password: 'kata-uji-saja' });
  assert.ok(validateAdminChange('users', { ...values, password: 'singkat' }, row).errors.password);
});

test('tarif dan area memakai bilangan bulat serta field PATCH wajib', () => {
  const rate = { vehicle_type: 'motor', hourly_rate: 3000, active: 1 };
  const rateValues = initialValues('rates', rate);
  assert.equal(validateAdminChange('rates', rateValues, rate).unchanged, true);
  assert.deepEqual(validateAdminChange('rates', { ...rateValues, active: false }, rate).body, { hourly_rate: 3000, active: false });
  assert.ok(validateAdminChange('rates', { ...rateValues, hourly_rate: '2.5' }, rate).errors.hourly_rate);
  assert.ok(validateAdminChange('rates', { ...rateValues, hourly_rate: '2147483648' }, rate).errors.hourly_rate);

  const area = { id: 1, name: 'Area Uji', capacity: 10, occupied: 3, active: 0 };
  const areaValues = initialValues('areas', area);
  assert.equal(validateAdminChange('areas', areaValues, area).unchanged, true);
  const staleOccupancy = validateAdminChange('areas', { ...areaValues, capacity: '2' }, area);
  assert.deepEqual(staleOccupancy.errors, {});
  assert.equal(staleOccupancy.body.capacity, 2);
  assert.deepEqual(validateAdminChange('areas', { ...areaValues, capacity: '3' }, area).body,
    { name: 'Area Uji', capacity: 3, active: false });
  assert.ok(validateAdminChange('areas', { ...areaValues, capacity: '3' }).errors.vehicle_type);
});

test('koreksi plat mempertahankan tarif lama jika jenis kendaraan tidak berubah', () => {
  const row = { id: 1, plate: 'B1234DM', vehicle_type: 'sepeda' };
  const values = initialValues('vehicles', row);
  assert.deepEqual(validateAdminChange('vehicles', { ...values, plate: 'b 3456 cx' }, row).body, { plate: 'B3456CX' });
  assert.ok(validateAdminChange('vehicles', { ...values, plate: 'Bß999Z' }, row).errors.plate);
  assert.equal(adminListPath('vehicles', { page: 2, plate: 'B3456CX' }), '/admin/kendaraan?page=2&limit=25&plate=B3456CX');
  assert.equal(nextLogPath('18446744073709551614'), '/admin/log?before=18446744073709551614');
  assert.equal(nextLogPath('18446744073709551614', { mulai: '2026-12-09', akhir: '2026-12-10' }),
    '/admin/log?mulai=2026-12-09&akhir=2026-12-10&before=18446744073709551614');
  assert.equal(adminRecordPath('rates', { vehicle_type: 'motor/listrik' }), '/admin/tarif/motor%2Flistrik');
  assert.equal(adminRecordPath('rates', { vehicle_type: '..' }), '/admin/tarif/..%20');
});

test('CRUD akun, tarif dan area memakai kontrak backend pada API simulasi', async t => {
  const { api, user } = await adminFixture(t);
  const scenarios = [
    { section: 'users', create: { username: 'akun_uji', role: 'owner', password: 'kata-uji-saja' }, patch: { role: 'petugas_keluar', active: false } },
    { section: 'rates', create: { vehicle_type: '..', hourly_rate: '2750' }, patch: { hourly_rate: '3000', active: false } },
    { section: 'areas', create: { name: 'Area Uji Sementara', capacity: '10', vehicle_type: 'motor' },
      patch: { name: 'Area Uji Lokal', capacity: '11', active: false, vehicle_type: 'mobil' } }
  ];

  for (const { section, create, patch } of scenarios) {
    const resource = resources[section];
    const fields = { ...initialValues(section), ...create };
    const creation = validateAdminChange(section, fields);
    assert.deepEqual(creation.errors, {});
    const response = await api(resource.path, { method: 'POST', body: creation.body });
    const created = requireAdminResult(section, 'POST', response);
    const recordPath = adminRecordPath(section, created);
    assert.equal(isActive(created.active), true);

    const edits = validateAdminChange(section, { ...initialValues(section, created), ...patch }, created);
    assert.deepEqual(edits.errors, {});
    const modified = await api(recordPath, { method: 'PATCH', body: edits.body });
    requireAdminResult(section, 'PATCH', modified, created);
    const { data } = await api(resource.path);
    const found = data.find(row => row[resource.key] === created[resource.key]);
    assert.equal(isActive(found.active), false);

    const deleted = await api(recordPath, { method: 'DELETE' });
    requireAdminResult(section, 'DELETE', deleted, created);
    assert.equal((await api(resource.path)).data.some(row => row[resource.key] === created[resource.key]), false);
  }

  await assert.rejects(api(adminRecordPath('users', user), { method: 'DELETE' }), { status: 403 });
  await assert.rejects(api('/admin/tarif/motor', { method: 'DELETE' }), error => {
    assert.match(adminError('rates', error), /dirujuk/);
    return error.code === 'DATA_IN_USE';
  });
  await assert.rejects(api('/admin/area/1', { method: 'DELETE' }), { status: 409, code: 'DATA_IN_USE' });
});

test('kendaraan mendukung pencarian plat persis, koreksi, paginasi dan konflik riwayat', async t => {
  const { api } = await adminFixture(t);
  const body = validateAdminChange('vehicles', { plate: 'b 4567 zz', vehicle_type: 'motor' }).body;
  const created = requireAdminResult('vehicles', 'POST', await api(resources.vehicles.path, { method: 'POST', body }));
  assert.equal(created.plate, 'B4567ZZ');
  const exact = await api(adminListPath('vehicles', { plate: created.plate }));
  assert.deepEqual(exact, { data: [created], page: 1, limit: 25 });
  assert.deepEqual((await api(adminListPath('vehicles', { plate: 'B4567' }))).data, []);
  assert.deepEqual((await api(adminListPath('vehicles', { page: 2 }))).data, []);
  const path = adminRecordPath('vehicles', created);
  const patched = await api(path, { method: 'PATCH', body: { plate: 'B4567ZX' } });
  assert.equal(requireAdminResult('vehicles', 'PATCH', patched, created).plate, 'B4567ZX');
  await assert.rejects(api('/admin/kendaraan/1', { method: 'PATCH', body: { plate: 'B4567ZY' } }), { code: 'ALREADY_PARKED' });
  await assert.rejects(api('/admin/kendaraan/3', { method: 'DELETE' }), { code: 'DATA_IN_USE' });
  await assert.rejects(api(path, { method: 'PATCH', body: { vehicle_type: 'sepeda' } }), { code: 'RATE_UNAVAILABLE' });
  requireAdminResult('vehicles', 'DELETE', await api(path, { method: 'DELETE' }), created);
});

test('cursor ID log merujuk ke halaman berikutnya tanpa konversi angka', async t => {
  const { api } = await adminFixture(t);
  for (let index = 0; index < 101; index++) {
    await api('/admin/area/2', { method: 'PATCH', body: { name: 'Area Selatan', capacity: 12 + index % 2, active: true } });
  }
  const current = await api(nextLogPath());
  assert.equal(current.data.length, 100);
  assert.equal(typeof current.next_before, 'string');
  assert.equal(current.next_before, current.data.at(-1).id);
  const older = await api(nextLogPath(current.next_before));
  assert.equal(older.data.length, 3);
  assert.equal(older.next_before, null);
  assert.ok(older.data.every(row => BigInt(row.id) < BigInt(current.next_before)));
});

test('mutasi dengan respons putus atau rusak harus diperiksa melalui daftar', async t => {
  const { api, fixture } = await adminFixture(t);
  fixture.failNext({ method: 'POST', path: '/api/admin/area', when: 'after', disconnect: true });
  await assert.rejects(api('/admin/area', { method: 'POST', body: { name: 'Area Periksa', capacity: 3, vehicle_type: 'motor' } }), adminWriteUncertain);
  assert.ok((await api('/admin/area')).data.some(row => row.name === 'Area Periksa'));
  const attempts = fixture.requests.filter(call => call.method === 'POST' && call.path === '/api/admin/area');
  assert.equal(attempts.length, 1);
  assert.equal(adminWriteUncertain(new ApiError('Konflik', { status: 409 })), false);
  assert.throws(() => requireAdminResult('areas', 'PATCH', { data: { id: 8 } }, { id: 2 }), adminWriteUncertain);
  assert.throws(() => requireAdminResult('areas', 'DELETE', { data: null }, { id: 2 }), adminWriteUncertain);
});
