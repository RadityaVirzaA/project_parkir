import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { adminError, adminHistoryFilter, loadAdminHistory, validateAdminChange } from '../src/features/admin/adminModel.js';
import { loadReport } from '../src/features/owner/report.js';
import { isUncertain, request } from '../src/lib/api.js';
import { formatDateTime } from '../src/lib/format.js';
import { exitVerification, ticketCode, ticketReference } from '../src/lib/parking.js';
import { fetchReceipt, findActiveTicket, findTicket, listTicketHistory, recoverPayment, storeEntry, storePayment } from '../src/lib/parking-flow.js';
import { startFixture, testCredentials, testTickets } from './support/api-fixture.mjs';

async function openFixture(t) {
  const fixture = await startFixture({ clock: () => new Date('2026-11-24T09:45:12.654Z') });
  t.after(() => fixture.close());
  async function login(role) {
    const { apiBase: baseUrl } = fixture;
    const { data } = await request('/auth/login', {
      method: 'POST', body: { username: testCredentials[role], password: testCredentials.password }, baseUrl
    });
    return (path, options) => request(path, { ...options, baseUrl, token: data.token });
  }
  return { ...fixture, login };
}

async function preparePayment(api, ticket) {
  const body = exitVerification(ticket, ticket.plate, { compareEntry: true, entryConfirmed: true });
  const { data: quote } = await api(`/parkir/${ticket.id}/estimasi-keluar`, { method: 'POST', body });
  return {
    id: ticket.id, key: randomUUID(), ticket: ticket.ticket, ticket_code: ticket.ticket_code,
    body: { quote_id: quote.quote_id, cash_received: quote.fee + 1000 }
  };
}

test('kode dan fallback Tiket lama menyembunyikan UUID, serta waktu cetak menampilkan detik WIB', () => {
  assert.equal(ticketCode(' a-01 '), 'A-01');
  assert.equal(ticketCode('SEKTORAB-99'), 'SEKTORAB-99');
  assert.equal(ticketCode('A-00'), '');
  assert.equal(ticketCode('A-1'), '');
  assert.equal(ticketCode('A-100'), '');
  assert.equal(ticketCode('ß-01'), '');
  assert.deepEqual(ticketReference({ id: 12, ticket: testTickets.active, ticket_code: 'A-01' }), { label: 'Kode tiket', value: 'A-01' });
  assert.deepEqual(ticketReference({ id: 12, ticket: testTickets.active, ticket_code: null }), { label: 'Tiket lama', value: '#12' });
  assert.equal(formatDateTime('2026-11-23T17:45:12.654Z'), '24 Nov 2026, 00.45.12,654 WIB');
});

test('pencarian aktif memakai kode atau plat dan riwayat memisahkan transaksi dengan kode sama', async t => {
  const fixture = await openFixture(t);
  const exit = await fixture.login('petugas_keluar');
  const entrance = await fixture.login('petugas_masuk');
  const active = await findActiveTicket(exit, { code: 'a-01' });
  assert.equal(active.ticket, testTickets.active);
  assert.equal((await findActiveTicket(exit, { plate: 'b 1234 dm' })).id, active.id);
  await assert.rejects(findActiveTicket(exit, { plate: 'B4321DM' }), { code: 'ACTIVE_TICKET_NOT_FOUND' });
  await assert.rejects(findActiveTicket(entrance, { code: 'A-01' }), { status: 403 });

  const report = await listTicketHistory(entrance, 'A-01');
  const duplicateCode = await listTicketHistory(exit, 'a-01');
  assert.equal(report.count, 2);
  assert.deepEqual(duplicateCode.data.map(row => [row.ticket, row.status]), [
    [testTickets.active, 'MASUK'], [testTickets.closed, 'KELUAR']
  ]);
  const [newer, older] = duplicateCode.data;
  assert.ok(Date.parse(older.entry_at) < Date.parse(older.exit_at));
  assert.ok(Date.parse(older.exit_at) < Date.parse(newer.entry_at));
  assert.notEqual(older.id, newer.id);
  const selectedReceipt = await fetchReceipt(exit, report.data[1]);
  assert.equal(selectedReceipt.ticket, testTickets.closed);
  assert.equal(fixture.requests.at(-1).path, `/api/parkir/${report.data[1].id}/struk`);
  const legacy = await findTicket(exit, testTickets.fullArea);
  assert.equal(legacy.ticket_code, null);
  assert.equal((await findActiveTicket(exit, { plate: legacy.plate })).id, legacy.id);
});

test('estimasi dengan kode menunggu persetujuan dan mengirim entry_at asli ke server', async t => {
  const fixture = await openFixture(t);
  const exit = await fixture.login('petugas_keluar');
  const active = await findActiveTicket(exit, { code: 'A-01' });
  assert.equal(exitVerification(active, active.plate, { compareEntry: true }), null);
  assert.deepEqual(exitVerification(active, active.plate), { plate: active.plate });
  const checked = exitVerification(active, active.plate, { compareEntry: true, entryConfirmed: true });
  assert.deepEqual(checked, { plate: active.plate, entry_at: active.entry_at });
  const path = `/parkir/${active.id}/estimasi-keluar`;
  await assert.rejects(exit(path, {
    method: 'POST', body: { ...checked, entry_at: new Date(Date.parse(active.entry_at) - 1000).toISOString() }
  }), { code: 'ENTRY_TIME_MISMATCH' });
  assert.ok((await exit(path, { method: 'POST', body: checked })).data.quote_id);
});

test('pemulihan pembayaran tetap menuju UUID lama setelah kode diberikan pada kendaraan lain', async t => {
  const fixture = await openFixture(t);
  const exit = await fixture.login('petugas_keluar');
  const entrance = await fixture.login('petugas_masuk');
  const original = await findActiveTicket(exit, { code: 'A-01' });
  const canceled = await preparePayment(exit, original);
  await exit(`/parkir/${original.id}/estimasi-keluar/${canceled.body.quote_id}`, { method: 'DELETE' });
  assert.equal((await findActiveTicket(exit, { code: 'A-01' })).id, original.id);
  const operation = await preparePayment(exit, original);
  await assert.rejects(storePayment(exit, {
    ...operation, key: randomUUID(), body: { ...operation.body, cash_received: 0 }
  }), { code: 'INSUFFICIENT_CASH' });
  const whileActive = await storeEntry(entrance, {
    key: randomUUID(), body: { plate: 'B9987RU', vehicle_type: 'motor', area_id: original.area_id }
  });
  assert.equal(whileActive.ticket_code, 'A-02');
  fixture.failNext({ method: 'POST', path: `/api/parkir/${operation.id}/keluar`, when: 'after', disconnect: true });
  await assert.rejects(storePayment(exit, operation), isUncertain);
  const next = await storeEntry(entrance, {
    key: randomUUID(), body: { plate: 'B9988RU', vehicle_type: 'motor', area_id: original.area_id }
  });
  assert.equal(next.ticket_code, original.ticket_code);
  assert.notEqual(next.ticket, original.ticket);
  assert.equal((await findActiveTicket(exit, { code: 'A-01' })).ticket, next.ticket);

  const { receipt } = await recoverPayment(exit, operation);
  assert.equal(receipt.id, original.id);
  assert.equal(receipt.ticket, original.ticket);
  assert.ok(Date.parse(receipt.exit_at) <= Date.parse(next.entry_at));
  assert.deepEqual(fixture.requests.slice(-2).map(call => call.path), [
    `/api/parkir/tiket/${original.ticket}`, `/api/parkir/${original.id}/struk`
  ]);
});

test('riwayat Admin read-only, rekap Owner memakai kode, dan penyusutan nomor aktif dikonfirmasi API', async t => {
  const fixture = await openFixture(t);
  const admin = await fixture.login('admin');
  const owner = await fixture.login('owner');
  const exit = await fixture.login('petugas_keluar');
  const entrance = await fixture.login('petugas_masuk');
  const all = await loadAdminHistory(admin, { mode: 'plate', value: '', status: '', page: 1 });
  assert.equal(all.count, 3);
  const activeOnly = await loadAdminHistory(admin, { mode: 'plate', value: '', status: 'MASUK', page: 1 });
  assert.equal(activeOnly.count, 2);
  const history = await loadAdminHistory(admin, { mode: 'code', value: 'A-01', status: 'KELUAR', page: 1 });
  assert.equal(history.count, 1);
  assert.equal(history.data[0].ticket_code, 'A-01');
  assert.equal('ticket' in history.data[0], false);
  const exact = await loadAdminHistory(admin, {
    mode: 'plate', value: adminHistoryFilter('plate', 'b 5678 dm'), status: '', page: 1
  });
  assert.equal(exact.data[0].ticket_code, null);
  await assert.rejects(loadAdminHistory(owner, { mode: 'code', value: 'A-01', page: 1 }), { status: 403 });
  const revenue = await loadReport(owner, { mulai: fixture.today, akhir: fixture.today, page: 1 });
  assert.equal(revenue.transactions[0].ticket_code, 'A-01');

  const other = await storeEntry(entrance, {
    key: randomUUID(), body: { plate: 'B9999RU', vehicle_type: 'motor', area_id: 1 }
  });
  assert.equal(other.ticket_code, 'A-02');
  const first = await findActiveTicket(exit, { code: 'A-01' });
  await storePayment(exit, await preparePayment(exit, first));
  await assert.rejects(admin('/admin/area/1', {
    method: 'PATCH', body: { name: 'Area Utara', capacity: 1, active: true }
  }), error => error.code === 'TICKET_NUMBER_IN_USE' && /masih dipakai/.test(adminError('areas', error)));
  assert.ok(validateAdminChange('areas', { name: 'Area Uji', capacity: '100' }).errors.capacity);
});
