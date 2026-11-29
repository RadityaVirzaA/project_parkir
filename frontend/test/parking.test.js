import test from 'node:test';
import assert from 'node:assert/strict';
import { isUncertain } from '../src/lib/api.js';
import {
  clearPending, confirmedEntry, confirmedQuote, confirmedTicket, normalizePlate, parseCash, paymentTender,
  readPending, ticketNumber, writePending
} from '../src/lib/parking.js';

const ticket = '00000000-0000-4000-8000-000000000001';
const parked = {
  id: 1, ticket, plate: 'B1234CD', vehicle_type: 'motor', area_id: 1, area_name: 'Area A',
  entry_at: '2026-11-23T16:00:00Z', hourly_rate: 2000, status: 'MASUK'
};

test('plat, UUID, dan tunai divalidasi sebelum dikirim', () => {
  assert.equal(normalizePlate(' b 1234 cd '), 'B1234CD');
  assert.equal(normalizePlate('B-1234'), '');
  assert.equal(normalizePlate('Bß1'), '');
  assert.equal(ticketNumber(' 2D8C92AB-36DD-4C42-901D-65FEF8B10427 '), '2d8c92ab-36dd-4c42-901d-65fef8b10427');
  assert.equal(ticketNumber('1234'), '');
  assert.equal(parseCash(' 0 '), 0);
  assert.equal(parseCash(' 5000 '), 5000);
  for (const invalid of ['', 'Rp5000', '5.000', '5e3', '-1', '9007199254740992']) {
    assert.equal(parseCash(invalid), null, invalid);
  }
});

test('konfirmasi menunggu tunai valid, biaya penuh, dan nominal pemulihan yang sudah diterima', () => {
  for (const value of ['', ' ', '5.000', '-1', '9007199254740992']) {
    assert.equal(paymentTender(value, '4000').ready, false);
  }
  assert.deepEqual(paymentTender('3999', '4000'), { amount: 3999, balance: -1n, belowMinimum: false, ready: false });
  assert.equal(paymentTender('4000', 4000).ready, true);
  assert.equal(paymentTender('4500', 4000).balance, 500n);
  assert.equal(paymentTender('4999', 4000, 5000).ready, false);
  assert.equal(paymentTender('4999', 4000, 5000).belowMinimum, true);
  assert.equal(paymentTender('5000', 4000, 5000).ready, true);
  assert.equal(paymentTender('0', 0).ready, true);
});

test('hasil masuk/keluar yang rusak memperlakukan penyimpanan sebagai belum pasti', () => {
  assert.equal(confirmedTicket({ data: parked }, 'MASUK'), parked);
  assert.equal(confirmedEntry({ data: parked }, parked), parked);
  assert.throws(() => confirmedEntry({ data: parked }, { ...parked, area_id: 2 }), isUncertain);
  const paid = {
    ...parked, status: 'KELUAR', exit_at: '2026-11-23T17:00:00Z', billed_hours: 1, duration_seconds: '3600', fee: '2000',
    cash_received: '5000', change_due: '3000'
  };
  assert.equal(confirmedTicket({ data: paid }, 'KELUAR', ticket), paid);
  for (const envelope of [null, { data: null }, { data: parked }, { data: { ...paid, change_due: null } }]) {
    assert.throws(() => confirmedTicket(envelope, 'KELUAR', ticket), isUncertain);
  }
  assert.throws(() => confirmedTicket({ data: paid }, 'KELUAR', 'another ticket'), isUncertain);
});

test('estimasi menggunakan data server dan membutuhkan quote ID untuk pelunasan', () => {
  const quote = { quote_id: ticket, quoted_at: '2026-11-23T17:00:00Z', billed_hours: 1, duration_seconds: 3600, fee: 2000 };
  assert.equal(confirmedQuote({ data: quote }), quote);
  assert.throws(() => confirmedQuote({ data: { ...quote, quote_id: null } }), isUncertain);
});

test('rekaman percobaan ulang dipisahkan per akun dan jenis operasi', () => {
  const entry = { key: ticket, body: { plate: 'B1234CD', vehicle_type: 'motor', area_id: 1 } };
  const exit = { key: ticket, id: 1, ticket, body: { quote_id: ticket, cash_received: 5000 } };
  writePending('masuk', 11, entry);
  writePending('keluar', 11, exit);
  assert.equal(readPending('masuk', 11), entry);
  assert.equal(readPending('keluar', 11), exit);
  assert.equal(readPending('masuk', 12), null);
  clearPending('masuk', 11);
  assert.equal(readPending('masuk', 11), null);
  assert.equal(readPending('keluar', 11), exit);
  clearPending('keluar', 11);
});
