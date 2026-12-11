import { ApiError } from '../../lib/api.js';
import { todayWib } from '../../lib/wib-dates.js';

export const reportLimit = 50;

export async function loadReport(api, { mulai, akhir, page, limit = reportLimit }, signal) {
  // Kirim rentang dan halaman yang dipilih ke API pendapatan. #pendapatan #api
  const query = new URLSearchParams({ mulai, akhir, page, limit });
  const envelope = await api(`/laporan/pendapatan?${query}`, { signal });
  const report = envelope?.data;
  // Cocokkan periode, zona waktu, dan bentuk data laporan dengan permintaan. #respons
  if (report?.mulai !== mulai || report.akhir !== akhir || report.timezone !== 'Asia/Jakarta' ||
      report.page !== page || report.limit !== limit || !Number.isSafeInteger(report.count) || report.count < 0 ||
      typeof report.total_revenue !== 'string' || !/^\d+$/.test(report.total_revenue) || !Array.isArray(report.transactions)) {
    throw new ApiError('Rekap pendapatan dari server belum dapat dibaca.', { code: 'INVALID_RESPONSE', status: 200 });
  }
  return report;
}

export function sameReportSummary(first, second) {
  return first?.mulai === second.mulai && first.akhir === second.akhir &&
    first.count === second.count && first.total_revenue === second.total_revenue;
}

export function averageRevenue(total, count) {
  if (count === 0) return null;
  const transactions = BigInt(count);
  return (BigInt(total) + transactions / 2n) / transactions;
}

async function* verifiedReportRows(api, source, signal, { refresh, fail }) {
  const { mulai, akhir, count, limit } = source;
  const seen = new Set();
  let previousDate = Infinity;
  let previousId = Infinity;
  let total = 0n;

  // Each response contains a range-wide summary. A change while paging invalidates the chart.
  for (let page = 1; page <= Math.max(1, Math.ceil(count / limit)); page++) {
    signal?.throwIfAborted();
    const report = !refresh && source.page === page ? source : await loadReport(api, { mulai, akhir, page, limit }, signal);
    if (!sameReportSummary(report, source) ||
        report.transactions.length !== Math.max(0, Math.min(limit, count - (page - 1) * limit))) throw fail();
    for (const row of report.transactions) {
      const date = typeof row?.exit_at === 'string' && /T.*(?:Z|[+-]\d{2}:\d{2})$/.test(row.exit_at)
        ? new Date(row.exit_at) : null;
      if (!date || !Number.isFinite(+date) || !Number.isSafeInteger(row.id) || row.id < 1 || seen.has(row.id) ||
          typeof row.fee !== 'string' || !/^\d+$/.test(row.fee)) throw fail();
      // Kelompokkan pendapatan menurut tanggal keluar WIB. #distribusi #wib
      const day = todayWib(date);
      if (day < mulai || day > akhir) throw fail();
      const fee = BigInt(row.fee);
      if (refresh && (+date > previousDate || (+date === previousDate && row.id >= previousId))) throw fail();
      previousDate = +date;
      previousId = row.id;
      seen.add(row.id);
      total += fee;
      yield { row, date, day, fee };
    }
  }

  // Periksa jumlah transaksi dan total sebelum menampilkan distribusi. #distribusi #validasi
  if (seen.size !== count || total !== BigInt(source.total_revenue)) throw fail();
}

export async function loadReportTransactions(api, source, signal) {
  const fail = () => new ApiError('Data laporan berubah atau belum lengkap. Muat ulang rekap, lalu coba unduh lagi.', {
    code: 'REPORT_CHANGED', status: 200
  });
  const rows = [];
  for await (const { row } of verifiedReportRows(api, source, signal, { refresh: true, fail })) {
    if ([row.plate, row.vehicle_type, row.area_name].some(value => typeof value !== 'string' || !value.trim()) ||
        typeof row.entry_at !== 'string' || !Number.isFinite(Date.parse(row.entry_at))) throw fail();
    rows.push(row);
  }
  const { mulai, akhir, page, limit } = source;
  const confirmed = await loadReport(api, { mulai, akhir, page, limit }, signal);
  const original = rows.slice((page - 1) * limit, page * limit);
  const fields = ['id', 'ticket_code', 'plate', 'vehicle_type', 'area_name', 'entry_at', 'exit_at', 'fee'];
  if (!sameReportSummary(confirmed, source) || confirmed.transactions.length !== original.length ||
      confirmed.transactions.some((row, index) => fields.some(field => row?.[field] !== original[index][field]))) throw fail();
  return rows;
}

export async function loadRevenueBreakdown(api, source, signal) {
  const totals = new Map();
  const areas = new Map();
  let areaDataComplete = true;
  const fail = () => new ApiError('Pendapatan harian belum dapat diverifikasi.', {
    code: 'INVALID_RESPONSE', status: 200
  });
  for await (const { row, date, day, fee } of verifiedReportRows(api, source, signal, { refresh: false, fail })) {
    // Jumlahkan biaya harian dan kumpulkan total per ID area. #distribusi #pendapatan
    totals.set(day, (totals.get(day) ?? 0n) + fee);
    if (!Number.isSafeInteger(row.area_id) || row.area_id < 1 ||
        typeof row.area_name !== 'string' || !row.area_name.trim()) {
      areaDataComplete = false;
    } else {
      const area = areas.get(row.area_id);
      if (area) {
        area.total += fee;
        if (+date > area.latest || (+date === area.latest && row.id > area.latestId)) {
          Object.assign(area, { name: row.area_name, latest: +date, latestId: row.id });
        }
      } else {
        areas.set(row.area_id, { id: row.area_id, name: row.area_name, total: fee, latest: +date, latestId: row.id });
      }
    }
  }
  return {
    days: [...totals].sort(([first], [second]) => first.localeCompare(second))
      .map(([date, amount]) => ({ date, total: amount })),
    areas: areaDataComplete ? [...areas.values()]
      .sort((first, second) => first.total === second.total ? first.id - second.id : first.total > second.total ? -1 : 1)
      .map(({ id, name, total }) => ({ id, name, total })) : null
  };
}

export async function loadDailyRevenue(api, source, signal) {
  return (await loadRevenueBreakdown(api, source, signal)).days;
}
