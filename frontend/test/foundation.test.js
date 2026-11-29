import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, isUncertain, request } from '../src/lib/api.js';
import { formatDate, formatDateTime, formatDuration, formatRupiah, formatVehicleType } from '../src/lib/format.js';

test('permintaan JSON mempertahankan autentikasi, kunci, dan metadata respons', async () => {
  const payload = { data: [{ id: 1 }], page: 1, limit: 50 };
  const body = { plate: 'B1234CD', vehicle_type: 'motor', area_id: 1 };
  const result = await request('/parkir/masuk', {
    method: 'POST',
    body,
    token: 'token-uji',
    idempotencyKey: 'kunci-uji',
    fetcher: async (url, init) => {
      assert.equal(url, '/api/parkir/masuk');
      assert.equal(init.method, 'POST');
      assert.equal(init.headers.get('Authorization'), 'Bearer token-uji');
      assert.equal(init.headers.get('Idempotency-Key'), 'kunci-uji');
      assert.equal(init.headers.get('Content-Type'), 'application/json');
      assert.equal(init.credentials, 'omit');
      assert.equal(init.redirect, 'error');
      assert.deepEqual(JSON.parse(init.body), body);
      return Response.json(payload, { status: 201 });
    }
  });
  assert.deepEqual(result, payload);
});

test('respons 204 tidak mencoba membaca JSON', async () => {
  const result = await request('/auth/logout', {
    method: 'POST',
    baseUrl: 'http://127.0.0.1:3000/api/',
    fetcher: async (url, init) => {
      assert.equal(url, 'http://127.0.0.1:3000/api/auth/logout');
      assert.equal(init.headers.get('Content-Type'), null);
      return new Response(null, { status: 204 });
    }
  });
  assert.equal(result, null);
});

test('konflik eksplisit meneruskan kode API tanpa penanda hasil tidak pasti', async () => {
  await assert.rejects(request('/parkir/masuk', {
    fetcher: async () => Response.json({
      error: { code: 'AREA_FULL', message: 'Area parkir penuh' }
    }, { status: 409 })
  }), error => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 409);
    assert.equal(error.code, 'AREA_FULL');
    assert.equal(error.message, 'Area parkir penuh');
    assert.equal(isUncertain(error), false);
    return true;
  });
});

test('jaringan, 5xx, dan respons sukses rusak menandai hasil tidak pasti', async () => {
  const errors = [
    async () => { throw new TypeError('Offline'); },
    async () => new Response('Gangguan', { status: 502 }),
    async () => Response.json({ html: true }, { status: 200 })
  ];

  for (const fetcher of errors) {
    await assert.rejects(request('/parkir/masuk', { fetcher }), isUncertain);
  }
});

test('pembatalan eksplisit diteruskan ke pemanggil', async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(request('/area', {
    signal: controller.signal,
    fetcher: async (_url, { signal }) => { throw signal.reason; }
  }), error => error.name === 'AbortError' && !isUncertain(error));
});

test('nominal desimal besar ditampilkan tanpa pembulatan', () => {
  assert.equal(formatRupiah('9007199254740993'), 'Rp9.007.199.254.740.993');
  assert.equal(formatRupiah(0), 'Rp0');
  assert.equal(formatRupiah(Number.MAX_SAFE_INTEGER + 1), '—');
});

test('waktu WIB melewati tanggal UTC dan durasi tetap terbaca', () => {
  assert.equal(formatDate('2026-11-24'), '24 Nov 2026');
  assert.equal(formatDateTime('2026-11-23T17:45:00.000Z'), '24 Nov 2026, 00.45.00 WIB');
  assert.equal(formatDateTime('2026-11-23T16:59:59.007Z'), '23 Nov 2026, 23.59.59,007 WIB');
  assert.equal(formatVehicleType(' SEPEDA motor '), 'Sepeda motor');
  assert.equal(formatVehicleType(null), '—');
  assert.equal(formatDateTime(null), '—');
  assert.equal(formatDuration('90060'), '1 hari 1 jam 1 menit');
  assert.equal(formatDuration(59), '59 detik');
});
