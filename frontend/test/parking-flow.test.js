import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { isUncertain, request } from '../src/lib/api.js';
import { findTicket, recoverPayment, storeEntry, storePayment } from '../src/lib/parking-flow.js';
import { startFixture, testCredentials, testTickets } from './support/api-fixture.mjs';

async function openFixture(t, role) {
  const fixture = await startFixture();
  t.after(() => fixture.close());
  const { apiBase: baseUrl } = fixture;
  const { data } = await request('/auth/login', {
    method: 'POST', body: { username: testCredentials[role], password: testCredentials.password }, baseUrl
  });
  return {
    fixture,
    api: (path, options) => request(path, { ...options, token: data.token, baseUrl })
  };
}

async function paymentAttempt(api) {
  const ticket = await findTicket(api, testTickets.active);
  await assert.rejects(api(`/parkir/${ticket.id}/estimasi-keluar`, {
    method: 'POST', body: { plate: 'B888BB' }
  }), error => error.code === 'PLATE_MISMATCH');
  const { data: quote } = await api(`/parkir/${ticket.id}/estimasi-keluar`, {
    method: 'POST', body: { plate: ticket.plate }
  });
  return {
    key: randomUUID(), id: ticket.id, ticket: ticket.ticket,
    body: { quote_id: quote.quote_id, cash_received: quote.fee + 1000 }
  };
}

test('ulang penyimpanan masuk memakai kunci dan payload yang sama setelah respons hilang', async t => {
  const { fixture, api } = await openFixture(t, 'petugas_masuk');
  const areaBefore = (await api('/area')).data.find(area => area.id === 2);
  const operation = { key: randomUUID(), body: { plate: 'B1223QA', vehicle_type: 'motor', area_id: 2 } };
  fixture.failNext({ method: 'POST', path: '/api/parkir/masuk', when: 'after', disconnect: true });
  await assert.rejects(storeEntry(api, operation), isUncertain);
  const ticket = await storeEntry(api, operation);
  assert.equal(ticket.status, 'MASUK');
  assert.equal((await findTicket(api, ticket.ticket)).id, ticket.id);
  const areaAfter = (await api('/area')).data.find(area => area.id === 2);
  assert.equal(areaAfter.occupied, areaBefore.occupied + 1);
  const writes = fixture.requests.filter(log => log.path === '/api/parkir/masuk');
  assert.deepEqual(writes.map(log => [log.key, log.body]), [
    [operation.key, operation.body], [operation.key, operation.body]
  ]);
});

test('pelunasan yang sudah tersimpan mengambil struk tanpa mengulang POST', async t => {
  const { fixture, api } = await openFixture(t, 'petugas_keluar');
  const operation = await paymentAttempt(api);
  const path = `/api/parkir/${operation.id}/keluar`;
  fixture.failNext({ method: 'POST', path, when: 'after', disconnect: true });
  await assert.rejects(storePayment(api, operation), isUncertain);
  const { receipt } = await recoverPayment(api, operation);
  assert.equal(receipt.status, 'KELUAR');
  assert.equal(receipt.change_due, '1000');
  assert.deepEqual(fixture.requests.slice(-3).map(log => [log.method, log.path]), [
    ['POST', path], ['GET', `/api/parkir/tiket/${operation.ticket}`], ['GET', `/api/parkir/${operation.id}/struk`]
  ]);
});

test('status MASUK memicu satu retry dengan nominal dan kunci pelunasan yang asli', async t => {
  const { fixture, api } = await openFixture(t, 'petugas_keluar');
  const operation = await paymentAttempt(api);
  const path = `/api/parkir/${operation.id}/keluar`;
  fixture.failNext({ method: 'POST', path, disconnect: true });
  await assert.rejects(storePayment(api, operation), isUncertain);
  const { receipt } = await recoverPayment(api, operation);
  assert.equal(receipt.cash_received, String(operation.body.cash_received));
  const writes = fixture.requests.slice(-3);
  assert.equal(writes[1].path, `/api/parkir/tiket/${operation.ticket}`);
  assert.deepEqual([writes[0].key, writes[2].key], [operation.key, operation.key]);
  assert.deepEqual([writes[0].body, writes[2].body], [operation.body, operation.body]);
});

test('estimasi berubah setelah tunai diterima memerlukan verifikasi, tanpa membayar otomatis', async t => {
  const { fixture, api } = await openFixture(t, 'petugas_keluar');
  const operation = await paymentAttempt(api);
  await api(`/parkir/${operation.id}/estimasi-keluar/${operation.body.quote_id}`, { method: 'DELETE' });
  const { review, receipt } = await recoverPayment(api, operation);
  assert.equal(review.status, 'MASUK');
  assert.equal(receipt, undefined);
  assert.equal(fixture.requests.at(-1).status, 409);
});

test('respons sukses dengan nominal tunai berbeda perlu rekonsiliasi', async t => {
  const { api } = await openFixture(t, 'petugas_keluar');
  const operation = await paymentAttempt(api);
  const receipt = await storePayment(api, operation);
  await assert.rejects(
    storePayment(async () => ({ data: { ...receipt, cash_received: '0' } }), operation),
    isUncertain
  );
});
