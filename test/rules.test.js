import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateFee, plateNumber } from '../src/parking.js';
import { reportRange } from '../src/management.js';

test('plat dinormalisasi dan karakter di luar format ditolak', () => {
  assert.equal(plateNumber(' b 1234 cd '), 'B1234CD');
  for (const value of ['AB', 'B-123', 'ÁBC', 'ABCDEFGHIJKLM', 123]) {
    assert.throws(() => plateNumber(value), { code: 'VALIDATION_ERROR' });
  }
});

test('tarif minimum satu jam, membulatkan sisa, dan berjalan lintas hari', () => {
  const start = new Date('2026-11-23T23:30:00+07:00');
  for (const [elapsed, hours] of [[0, 1], [3600000, 1], [3600001, 2], [4500000, 2], [90000000, 25]]) {
    assert.deepEqual(calculateFee(start, new Date(+start + elapsed), 2000), {
      duration_seconds: Math.floor(elapsed / 1000), billed_hours: hours, fee: hours * 2000
    });
  }
});

test('laporan memakai awal hari WIB dan batas akhir eksklusif', () => {
  const now = new Date('2026-12-10T16:59:59.999Z');
  assert.deepEqual(reportRange('2026-11-23', '2026-11-23', now).map(date => date.toISOString()),
    ['2026-11-22T17:00:00.000Z', '2026-11-23T17:00:00.000Z']);
  assert.throws(() => reportRange('2026-02-30', '2026-03-01'));
  assert.throws(() => reportRange('2026-03-02', '2026-03-01'));
});

test('tanggal masa depan diblokir sampai pergantian hari WIB', () => {
  const beforeMidnight = new Date('2026-12-10T16:59:59.999Z');
  const midnight = new Date('2026-12-10T17:00:00.000Z');
  assert.throws(() => reportRange('2026-12-10', '2026-12-11', beforeMidnight), { code: 'VALIDATION_ERROR' });
  assert.throws(() => reportRange('2026-12-11', '2026-12-11', beforeMidnight), { code: 'VALIDATION_ERROR' });
  assert.deepEqual(reportRange('2026-12-11', '2026-12-11', midnight).map(date => date.toISOString()),
    ['2026-12-10T17:00:00.000Z', '2026-12-11T17:00:00.000Z']);
});
