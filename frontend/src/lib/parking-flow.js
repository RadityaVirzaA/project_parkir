import { ApiError } from './api.js';
import { confirmedEntry, confirmedTicket, normalizePlate, ticketCode, ticketNumber } from './parking.js';

export const ticketHistoryLimit = 25;

function invalidTicketResponse() {
  return new ApiError('Data tiket dari server belum dapat diverifikasi.', { status: 200, code: 'INVALID_RESPONSE' });
}

function writeOptions(operation) {
  // Kirim kunci operasi yang sama saat memeriksa ulang penyimpanan. #transaksi-ganda
  return { method: 'POST', body: operation.body, idempotencyKey: operation.key, signal: AbortSignal.timeout(15000) };
}

export async function storeEntry(api, operation) {
  return confirmedEntry(await api('/parkir/masuk', writeOptions(operation)), operation.body);
}

export async function findTicket(api, number) {
  const uuid = ticketNumber(typeof number === 'string' ? number : '');
  if (!uuid) throw new ApiError('Nomor tiket lama tidak valid.', { status: 400, code: 'VALIDATION_ERROR' });
  return confirmedTicket(await api(`/parkir/tiket/${uuid}`), undefined, uuid);
}

export async function findActiveTicket(api, filter, signal) {
  if ((filter.code === undefined) === (filter.plate === undefined)) {
    throw new ApiError('Pilih pencarian dengan kode atau plat.', { status: 400, code: 'VALIDATION_ERROR' });
  }
  const key = filter.code === undefined ? 'plate' : 'code';
  const value = key === 'code' ? ticketCode(filter.code) : normalizePlate(filter.plate ?? '');
  if (!value) throw new ApiError('Isian pencarian tiket tidak valid.', { status: 400, code: 'VALIDATION_ERROR' });
  const query = new URLSearchParams({ [key]: value });
  const result = confirmedTicket(await api(`/parkir/cari?${query}`, { signal }), 'MASUK');
  // Cocokkan hasil aktif dengan kode atau plat yang diminta. #pencarian-tiket #plat
  if ((key === 'code' ? result.ticket_code : result.plate) !== value) throw invalidTicketResponse();
  return result;
}

export async function listTicketHistory(api, code, page = 1, signal) {
  const normalized = ticketCode(code);
  if (!normalized) throw new ApiError('Kode tiket tidak valid.', { status: 400, code: 'VALIDATION_ERROR' });
  const query = new URLSearchParams({ code: normalized, page, limit: ticketHistoryLimit });
  const result = await api(`/parkir/riwayat-tiket?${query}`, { signal });
  if (!Array.isArray(result?.data) || result.page !== page || result.limit !== ticketHistoryLimit ||
      !Number.isSafeInteger(result.count) || result.count < result.data.length) throw invalidTicketResponse();

  const data = result.data.map(row => {
    const ticket = confirmedTicket({ data: row });
    if (ticket.ticket_code !== normalized) throw invalidTicketResponse();
    return ticket;
  });
  return { ...result, data };
}

export async function fetchReceipt(api, ticket) {
  const receipt = confirmedTicket(await api(`/parkir/${ticket.id}/struk`), 'KELUAR', ticket.ticket);
  if (receipt.id !== ticket.id) throw invalidTicketResponse();
  return receipt;
}

export async function storePayment(api, operation) {
  const receipt = confirmedTicket(await api(`/parkir/${operation.id}/keluar`,
    writeOptions(operation)), 'KELUAR', operation.ticket);
  if (receipt.id !== operation.id) throw invalidTicketResponse();
  if (BigInt(receipt.cash_received) !== BigInt(operation.body.cash_received)) {
    throw new ApiError('Nominal tunai dari server perlu diperiksa.', { status: 200, code: 'INVALID_RESPONSE' });
  }
  return receipt;
}

export async function recoverPayment(api, operation) {
  // Periksa UUID dan ID transaksi sebelum mengambil struk atau mencoba bayar lagi. #pemulihan
  const current = await findTicket(api, operation.ticket);
  if (current.id !== operation.id) throw invalidTicketResponse();
  // Ambil struk langsung jika pembayaran sudah tercatat. #status-transaksi
  if (current.status === 'KELUAR') return { receipt: await fetchReceipt(api, current) };
  try {
    return { receipt: await storePayment(api, operation) };
  } catch (error) {
    if (error.code === 'ALREADY_EXITED') return { receipt: await fetchReceipt(api, current) };
    // Minta peninjauan ulang jika estimasi, tunai, atau kunci perlu diperiksa. #estimasi #pemulihan
    if (['QUOTE_CHANGED', 'INSUFFICIENT_CASH', 'IDEMPOTENCY_CONFLICT'].includes(error.code)) {
      return { review: current };
    }
    throw error;
  }
}
