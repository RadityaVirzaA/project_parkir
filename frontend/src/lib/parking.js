import { ApiError } from './api.js';

const uuidPattern = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const platePattern = /^[A-Z0-9]{3,12}$/;
const ticketCodePattern = /^[A-Za-z]{1,8}-(?:0[1-9]|[1-9][0-9])$/;
const memory = new Map();

export function normalizePlate(value) {
  // Hapus spasi lalu terima 3 sampai 12 huruf A–Z atau angka. #plat
  const plate = value.replace(/\s/g, '');
  return /^[A-Za-z0-9]{3,12}$/.test(plate) ? plate.toUpperCase() : '';
}

export function ticketNumber(value) {
  const number = value.trim().toLowerCase();
  return uuidPattern.test(number) ? number : '';
}

export function ticketCode(value) {
  const code = typeof value === 'string' ? value.trim() : '';
  return ticketCodePattern.test(code) ? code.toUpperCase() : '';
}

export function ticketReference(ticket) {
  const code = ticketCode(ticket.ticket_code);
  return code ? { label: 'Kode tiket', value: code } : { label: 'Tiket lama', value: `#${ticket.id}` };
}

export function exitVerification(ticket, plate, { compareEntry = false, entryConfirmed = false } = {}) {
  // Wajibkan konfirmasi waktu masuk jika petugas mencari lewat alur kode. #verifikasi
  if (compareEntry && (!entryConfirmed || !ticketCode(ticket.ticket_code) || !isTime(ticket.entry_at))) {
    return null;
  }
  return compareEntry ? { plate, entry_at: ticket.entry_at } : { plate };
}

export function parseCash(value) {
  const input = value.trim();
  if (!/^\d+$/.test(input)) return null;
  const cash = Number(input);
  return Number.isSafeInteger(cash) ? cash : null;
}

export function paymentTender(value, fee, minimum = 0) {
  const amount = parseCash(value);
  // Kurangi tagihan dari tunai dan periksa batas tunai saat pemulihan. #kembalian #pembayaran
  const balance = amount === null ? null : BigInt(amount) - BigInt(fee);
  const belowMinimum = amount !== null && amount < minimum;
  return { amount, balance, belowMinimum, ready: balance !== null && balance >= 0n && !belowMinimum };
}

function isId(value) {
  return Number.isInteger(value) && value > 0;
}

function isAmount(value) {
  return (Number.isSafeInteger(value) && value >= 0) || (typeof value === 'string' && /^\d+$/.test(value));
}

function isTime(value) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function isUuid(value) {
  return typeof value === 'string' && uuidPattern.test(value);
}

function isText(value) {
  return typeof value === 'string' && value.length > 0;
}

function unexpectedData() {
  return new ApiError('Hasil layanan parkir belum dapat diverifikasi.', { status: 200, code: 'INVALID_RESPONSE' });
}

export function confirmedTicket(envelope, expectedStatus, expectedTicket) {
  const data = envelope?.data;
  if (!data || !isUuid(data.ticket) || !isId(data.id) ||
      typeof data.plate !== 'string' || !platePattern.test(data.plate) ||
      !isText(data.vehicle_type) || !isText(data.area_name) ||
      !isTime(data.entry_at) || !isAmount(data.hourly_rate) ||
      !['MASUK', 'KELUAR'].includes(data.status) ||
      (data.ticket_code != null && !ticketCode(data.ticket_code)) ||
      (expectedStatus && data.status !== expectedStatus) ||
      (expectedTicket && data.ticket !== expectedTicket)) {
    throw unexpectedData();
  }
  if (data.status === 'KELUAR' &&
      (!isTime(data.exit_at) || !isId(data.billed_hours) || !isAmount(data.duration_seconds) ||
       !isAmount(data.fee) || !isAmount(data.cash_received) || !isAmount(data.change_due))) {
    throw unexpectedData();
  }
  return data;
}

export function confirmedEntry(envelope, input) {
  const data = confirmedTicket(envelope, 'MASUK');
  if (data.plate !== input.plate || data.vehicle_type !== input.vehicle_type || data.area_id !== input.area_id) {
    throw unexpectedData();
  }
  return data;
}

export function confirmedQuote(envelope) {
  const data = envelope?.data;
  if (!data || !isUuid(data.quote_id) || !isTime(data.quoted_at) ||
      !isId(data.billed_hours) || !isAmount(data.duration_seconds) || !isAmount(data.fee)) {
    throw unexpectedData();
  }
  return data;
}

function pendingKey(operation, userId) {
  return `ruang.parkir.v1.${operation}.${userId}`;
}

function isPending(operation, record) {
  if (!isUuid(record?.key)) return false;
  const body = record?.body;
  if (operation === 'masuk') {
    return body && typeof body.plate === 'string' && platePattern.test(body.plate) &&
      isText(body.vehicle_type) && isId(body.area_id);
  }
  return body && isId(record.id) && isUuid(record.ticket) &&
    isUuid(body.quote_id) && Number.isSafeInteger(body.cash_received) && body.cash_received >= 0;
}

export function readPending(operation, userId) {
  const key = pendingKey(operation, userId);
  // Gunakan rekaman di memori atau baca dari penyimpanan tab. #penyimpanan-tab #pemulihan
  if (memory.has(key)) return memory.get(key);
  try {
    const record = JSON.parse(window.sessionStorage.getItem(key));
    return isPending(operation, record) ? record : null;
  } catch {
    return null;
  }
}

export function writePending(operation, userId, record) {
  const key = pendingKey(operation, userId);
  // Simpan operasi berdasarkan jenis dan akun agar bisa dipakai saat pemulihan.
  memory.set(key, record);
  try {
    window.sessionStorage.setItem(key, JSON.stringify(record));
  } catch {
    // State in memory still supports retry if storage is unavailable.
  }
}

export function clearPending(operation, userId) {
  const key = pendingKey(operation, userId);
  memory.set(key, null);
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Clearing memory still disables retry within this page.
  }
}

export const parkingMessages = {
  RATE_UNAVAILABLE: 'Tarif aktif untuk jenis ini tidak tersedia. Pilih jenis kendaraan lain.',
  AREA_UNAVAILABLE: 'Area tidak tersedia. Pilih area parkir lain.',
  AREA_TYPE_MISMATCH: 'Area parkir tidak sesuai dengan jenis kendaraan. Pilih area yang sesuai.',
  AREA_FULL: 'Area penuh. Pilih area parkir lain.',
  AREA_CAPACITY_UNSUPPORTED: 'Kapasitas area melebihi 99. Pilih area lain dan beri tahu Admin.',
  ALREADY_PARKED: 'Kendaraan masih tercatat parkir. Periksa tiket sebelumnya.',
  VEHICLE_TYPE_MISMATCH: 'Jenis kendaraan berbeda dari data yang tercatat. Periksa isian.',
  PLATE_MISMATCH: 'Plat tidak cocok. Periksa kendaraan fisik dan nomor tiket.',
  ENTRY_TIME_MISMATCH: 'Waktu masuk tidak cocok. Cari tiket kembali dan cocokkan dengan tiket cetak.',
  ACTIVE_TICKET_NOT_FOUND: 'Tiket aktif tidak ditemukan.',
  NOT_FOUND: 'Tiket tidak ditemukan. Periksa nomor tiket.',
  NOT_PAID: 'Pembayaran belum tersimpan. Struk tersedia setelah transaksi selesai.',
  IDEMPOTENCY_CONFLICT: 'Penyimpanan memiliki data berbeda. Periksa transaksi sebelum mencatat lagi.'
};
