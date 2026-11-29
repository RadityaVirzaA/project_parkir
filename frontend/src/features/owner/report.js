import { ApiError } from '../../lib/api.js';

export const firstReportDate = '1001-01-01';
export const lastReportDate = '9999-12-30';
export const reportLimit = 50;
const todayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta', calendar: 'iso8601', numberingSystem: 'latn',
  year: 'numeric', month: '2-digit', day: '2-digit'
});

export function todayWib(date = new Date()) {
  const parts = Object.fromEntries(todayFormatter.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function reportDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < firstReportDate || value > lastReportDate) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === value;
}

export function validateReportRange({ mulai, akhir }) {
  if (!reportDate(mulai)) return { field: 'mulai', text: 'Isi tanggal mulai yang valid.' };
  if (!reportDate(akhir)) return { field: 'akhir', text: 'Isi tanggal akhir yang valid.' };
  if (akhir < mulai) return { field: 'akhir', text: 'Tanggal akhir harus sama atau setelah tanggal mulai.' };
  return null;
}

export async function loadReport(api, { mulai, akhir, page, limit = reportLimit }, signal) {
  const query = new URLSearchParams({ mulai, akhir, page, limit });
  const envelope = await api(`/laporan/pendapatan?${query}`, { signal });
  const report = envelope?.data;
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

export async function loadRevenueBreakdown(api, source, signal) {
  const { mulai, akhir, count, limit } = source;
  const seen = new Set();
  const totals = new Map();
  const areas = new Map();
  let areaDataComplete = true;
  let total = 0n;
  const fail = () => new ApiError('Pendapatan harian belum dapat diverifikasi.', {
    code: 'INVALID_RESPONSE', status: 200
  });

  // Each response contains a range-wide summary. A change while paging invalidates the chart.
  for (let page = 1; page <= Math.max(1, Math.ceil(count / limit)); page++) {
    signal?.throwIfAborted();
    const report = source.page === page ? source : await loadReport(api, { mulai, akhir, page, limit }, signal);
    if (!sameReportSummary(report, source) ||
        report.transactions.length !== Math.max(0, Math.min(limit, count - (page - 1) * limit))) throw fail();
    for (const row of report.transactions) {
      const date = typeof row?.exit_at === 'string' && /T.*(?:Z|[+-]\d{2}:\d{2})$/.test(row.exit_at)
        ? new Date(row.exit_at) : null;
      if (!date || !Number.isFinite(+date) || !Number.isSafeInteger(row.id) || row.id < 1 || seen.has(row.id) ||
          typeof row.fee !== 'string' || !/^\d+$/.test(row.fee)) throw fail();
      const day = todayWib(date);
      if (day < mulai || day > akhir) throw fail();
      const fee = BigInt(row.fee);
      seen.add(row.id);
      total += fee;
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
  }

  if (seen.size !== count || total !== BigInt(source.total_revenue)) throw fail();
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
