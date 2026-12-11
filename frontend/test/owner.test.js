import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { averageRevenue, loadDailyRevenue, loadReport, loadReportTransactions, loadRevenueBreakdown } from '../src/features/owner/report.js';
import { createReportPdf } from '../src/features/owner/reportPdf.js';
import { request } from '../src/lib/api.js';
import { millisecondsToNextWibDay, todayWib, validateReportRange } from '../src/lib/wib-dates.js';
import { startFixture, testCredentials, testTickets } from './support/api-fixture.mjs';

test('tanggal WIB, kalender yang valid, dan urutan rentang', () => {
  assert.equal(todayWib(new Date('2026-11-23T16:59:59Z')), '2026-11-23');
  assert.equal(todayWib(new Date('2026-11-23T17:00:00Z')), '2026-11-24');
  assert.equal(validateReportRange({ mulai: '2024-02-29', akhir: '2024-02-29' }), null);
  assert.equal(validateReportRange({ mulai: '2026-02-29', akhir: '2026-03-01' }).field, 'mulai');
  assert.equal(validateReportRange({ mulai: '2026-11-25', akhir: '2026-11-24' }, new Date('2026-12-10T12:00:00Z')).field, 'akhir');
});

test('batas date picker bergerak pada tengah malam WIB dan validasi memakai waktu submit', () => {
  const before = new Date('2026-12-10T16:59:59.999Z');
  const midnight = new Date('2026-12-10T17:00:00Z');
  assert.equal(todayWib(before), '2026-12-10');
  assert.equal(millisecondsToNextWibDay(before), 1);
  assert.equal(todayWib(midnight), '2026-12-11');
  assert.equal(millisecondsToNextWibDay(midnight), 86_400_000);
  const range = { mulai: '2026-12-10', akhir: '2026-12-11' };
  assert.match(validateReportRange(range, before).text, /hari ini/);
  assert.equal(validateReportRange(range, midnight), null);
});

test('total rekap server mencakup transaksi di luar halaman dan tetap utuh sebagai desimal', async t => {
  const fixture = await startFixture({ clock: () => new Date('2026-11-23T18:25:00Z') });
  t.after(() => fixture.close());
  async function login(role) {
    const baseUrl = fixture.apiBase;
    const { data } = await request('/auth/login', {
      method: 'POST', body: { username: testCredentials[role], password: testCredentials.password }, baseUrl
    });
    return (path, options) => request(path, { ...options, baseUrl, token: data.token });
  }
  const cashier = await login('petugas_keluar');
  const { data: active } = await cashier(`/parkir/tiket/${testTickets.active}`);
  const { data: quote } = await cashier(`/parkir/${active.id}/estimasi-keluar`, {
    method: 'POST', body: { plate: active.plate }
  });
  await cashier(`/parkir/${active.id}/keluar`, {
    method: 'POST', body: { quote_id: quote.quote_id, cash_received: quote.fee }, idempotencyKey: randomUUID()
  });
  const owner = await login('owner');
  const day = { mulai: fixture.today, akhir: fixture.today, limit: 1 };
  const first = await loadReport(owner, { ...day, page: 1 });
  const second = await loadReport(owner, { ...day, page: 2 });
  assert.equal(first.count, 2);
  assert.equal(first.transactions.length, 1);
  assert.notEqual(first.transactions[0].ticket, second.transactions[0].ticket);
  assert.equal(second.total_revenue, first.total_revenue);
  assert.equal(BigInt(first.total_revenue), BigInt(first.transactions[0].fee) + BigInt(second.transactions[0].fee));
  const empty = await loadReport(owner, { mulai: '2026-11-22', akhir: '2026-11-22', page: 1 });
  assert.equal(empty.total_revenue, '0');
  assert.deepEqual(empty.transactions, []);
});

test('grafik menggabungkan halaman lengkap berdasarkan exit_at WIB dan menjaga presisi rupiah', async () => {
  const first = {
    mulai: '2026-11-23', akhir: '2026-11-24', timezone: 'Asia/Jakarta',
    page: 1, limit: 1, count: 2, total_revenue: '9007199254741993',
    transactions: [{ id: 2, fee: '9007199254740993', exit_at: '2026-11-23T17:00:00.000Z' }]
  };
  const second = {
    ...first, page: 2,
    transactions: [{ id: 1, fee: '1000', exit_at: '2026-11-23T16:59:59.000Z' }]
  };
  const calls = [];
  const api = async path => { calls.push(path); return { data: second }; };
  assert.deepEqual(await loadDailyRevenue(api, first), [
    { date: '2026-11-23', total: 1000n },
    { date: '2026-11-24', total: 9007199254740993n }
  ]);
  assert.deepEqual(calls, ['/laporan/pendapatan?mulai=2026-11-23&akhir=2026-11-24&page=2&limit=1']);
  assert.deepEqual(await loadDailyRevenue(api, { ...first, transactions: [], count: 0, total_revenue: '0' }), []);
});

test('grafik ditolak bila halaman bergeser, tidak lengkap, atau gagal direkonsiliasi', async () => {
  const first = {
    mulai: '2026-11-23', akhir: '2026-11-23', timezone: 'Asia/Jakarta',
    page: 1, limit: 1, count: 2, total_revenue: '2000',
    transactions: [{ id: 2, fee: '1000', exit_at: '2026-11-23T10:00:00.000Z' }]
  };
  const second = { id: 1, fee: '1000', exit_at: '2026-11-23T12:00:00.000Z' };
  for (const update of [
    { count: 3 },
    { transactions: [] },
    { transactions: [{ ...second, id: 2 }] },
    { transactions: [{ ...second, fee: '999' }] },
    { transactions: [{ ...second, exit_at: '2026-11-23T17:01:00.000Z' }] }
  ]) {
    const api = async () => ({ data: { ...first, page: 2, transactions: [second], ...update } });
    await assert.rejects(loadDailyRevenue(api, first), { code: 'INVALID_RESPONSE' });
  }
});

test('distribusi mencakup semua halaman dan satu area tetap utuh ketika nama historis berbeda', async () => {
  const first = {
    mulai: '2026-11-23', akhir: '2026-11-24', timezone: 'Asia/Jakarta', page: 1, limit: 2,
    count: 3, total_revenue: '5501',
    transactions: [
      { id: 3, fee: '3001', exit_at: '2026-11-23T17:02:00Z', area_id: 1, area_name: 'Area A' },
      { id: 2, fee: '1500', exit_at: '2026-11-23T16:59:59Z', area_id: 2, area_name: 'Area B' }
    ]
  };
  const older = { id: 1, fee: '1000', exit_at: '2026-11-23T16:50:00Z', area_id: 1, area_name: 'Nama lama' };
  const api = row => async () => ({ data: { ...first, page: 2, transactions: [row] } });
  const result = await loadRevenueBreakdown(api(older), first);
  assert.deepEqual(result, {
    days: [{ date: '2026-11-23', total: 2500n }, { date: '2026-11-24', total: 3001n }],
    areas: [{ id: 1, name: 'Area A', total: 4001n }, { id: 2, name: 'Area B', total: 1500n }]
  });
  const partial = await loadRevenueBreakdown(api({ ...older, area_id: undefined }), first);
  assert.equal(partial.areas, null);
  assert.deepEqual(partial.days, result.days);
});

test('rata-rata rupiah dibulatkan tanpa kehilangan presisi atau membagi nol', () => {
  assert.equal(averageRevenue('0', 0), null);
  assert.equal(averageRevenue('0', 3), 0n);
  assert.equal(averageRevenue('5', 2), 3n);
  assert.equal(averageRevenue('10', 3), 3n);
  assert.equal(averageRevenue('9007199254740995', 2), 4503599627370498n);
});

test('PDF mencakup seluruh halaman API, tabel lintas halaman, dan nominal BigInt', async () => {
  const transactions = Array.from({ length: 70 }, (_, index) => ({
    id: 70 - index, ticket_code: `A-${String(70 - index).padStart(2, '0')}`, plate: `B${70 - index}UJI`,
    vehicle_type: 'motor', area_name: 'Area A', entry_at: '2026-12-10T11:00:00Z', exit_at: '2026-12-10T12:00:00Z',
    fee: index === 0 ? '9007199254740993' : '1000'
  }));
  const summary = {
    mulai: '2026-12-10', akhir: '2026-12-10', timezone: 'Asia/Jakarta', count: 70, limit: 30,
    total_revenue: '9007199254809993'
  };
  const pageAt = page => ({
    ...summary, page, transactions: transactions.slice((page - 1) * summary.limit, page * summary.limit)
  });
  const calls = [];
  const api = async path => {
    const page = Number(new URL(path, 'http://localhost').searchParams.get('page'));
    calls.push(page);
    return { data: pageAt(page) };
  };
  const rows = await loadReportTransactions(api, pageAt(2));
  assert.deepEqual(rows, transactions);
  assert.deepEqual(calls, [1, 2, 3, 2]);
  const pdf = createReportPdf(summary, rows);
  assert.ok(pdf.getNumberOfPages() > 1);
  const output = pdf.output();
  assert.match(output, /^%PDF-/);
  assert.match(output, /A-70/);
  assert.match(output, /B70UJI/);
  assert.match(output, /B1UJI/);
  assert.match(output, /Rp9\.007\.199\.254\.809\.993/);
  assert.equal((output.match(/Waktu keluar/g) ?? []).length, pdf.getNumberOfPages());
});

test('ekspor ditolak saat ringkasan berubah, halaman kurang, atau transaksi terduplikasi', async () => {
  const row = {
    id: 2, fee: '1000', plate: 'B123UJI', area_name: 'Area A', vehicle_type: 'motor',
    entry_at: '2026-12-10T11:00:00.000Z', exit_at: '2026-12-10T12:00:00.000Z'
  };
  const first = {
    mulai: '2026-12-10', akhir: '2026-12-10', timezone: 'Asia/Jakarta', page: 1, limit: 1,
    count: 2, total_revenue: '2000', transactions: [row]
  };
  const second = { ...first, page: 2, transactions: [{ ...row, id: 1 }] };
  for (const pages of [
    [first, { ...second, count: 3 }],
    [first, { ...second, transactions: [] }],
    [first, { ...second, transactions: [row] }],
    [first, { ...second, transactions: [{ ...second.transactions[0], plate: undefined }] }],
    [first, second, { ...first, total_revenue: '3000' }]
  ]) {
    await assert.rejects(loadReportTransactions(async () => ({ data: pages.shift() }), first),
      { code: 'REPORT_CHANGED' });
  }
});
