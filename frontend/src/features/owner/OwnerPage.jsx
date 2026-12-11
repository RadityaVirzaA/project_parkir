import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { CalendarDays, Download } from 'lucide-react';
import { Button, Field, LoadingIndicator, Notice } from '../../components/ui.jsx';
import { RoleArt } from '../../components/role-visuals.jsx';
import { formatDate, formatDateTime, formatRupiah, formatVehicleType } from '../../lib/format.js';
import { ticketReference } from '../../lib/parking.js';
import { firstReportDate, todayWib, useTodayWib, validateReportRange } from '../../lib/wib-dates.js';
import { useAuth } from '../auth/AuthContext.jsx';
import {
  averageRevenue, loadRevenueBreakdown, loadReport, loadReportTransactions, sameReportSummary
} from './report.js';
import '../operations.css';
import './owner.css';

const numbers = new Intl.NumberFormat('id-ID');
const formatReportDate = date => formatDate(`${date}T00:00:00+07:00`);

function RevenueDistribution({ set }) {
  if (!set) return <Notice className="inline-status"><LoadingIndicator /> Memeriksa data pendapatan harian…</Notice>;
  if (set.failed) return <Notice tone="warning">Distribusi harian belum dapat diverifikasi untuk periode ini.</Notice>;
  // Gunakan pendapatan harian tertinggi sebagai skala batang. #distribusi #pendapatan
  const peak = set.days.reduce((max, day) => day.total > max ? day.total : max, 0n);
  return (
    <section className="revenue-distribution" aria-labelledby="distribution-title">
      <h2 id="distribution-title">Pendapatan harian</h2>
      <div className="revenue-chart-labels" aria-hidden="true">
        <span>Tanggal keluar (WIB)</span>
        <span className="revenue-chart-scale"><span>Rp0</span>{peak > 0n && <span>{formatRupiah(peak)}</span>}</span>
        <span>Pendapatan</span>
      </div>
      <div className="revenue-chart-scroll" role="region" aria-labelledby="distribution-title" tabIndex={0}>
        <dl className="revenue-chart">
          {set.days.map(({ date, total }) => (
            <div key={date} className="revenue-chart-row">
              <dt><time dateTime={date}>{formatReportDate(date)}</time></dt>
              <dd>
                <span className="revenue-chart-track" aria-hidden="true">
                  <span style={{ inlineSize: peak ? `${Number(total * 10000n / peak) / 100}%` : '0%' }} />
                </span>
                <strong className="type-code">{formatRupiah(total)}</strong>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function AreaRevenue({ areas, total }) {
  // Hitung nama area yang sama agar labelnya bisa dibedakan dengan ID.
  const names = areas.reduce((count, area) => count.set(area.name, (count.get(area.name) ?? 0) + 1), new Map());
  return (
    <section className="revenue-areas" aria-labelledby="revenue-area-title">
      <h2 id="revenue-area-title">Pendapatan per area</h2>
      <div className="revenue-chart-scroll" role="region" aria-labelledby="revenue-area-title" tabIndex={0}>
        <dl>
          {areas.map(area => (
            <div className="revenue-area-row" key={area.id}>
              <dt>{area.name}{names.get(area.name) > 1 && <span className="text-meta"> · #{area.id}</span>}</dt>
              <dd>
                <strong className="type-code">{formatRupiah(area.total)}</strong>
                <span className="revenue-area-track" aria-hidden="true">
                  <span style={{ inlineSize: total ? `${Number(area.total * 10000n / total) / 100}%` : '0%' }} />
                </span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function RevenueReport({ report, breakdown, onPage, tableTitle, tableHeading }) {
  const pageCount = Math.max(1, Math.ceil(report.count / report.limit));
  // Hitung rata-rata dari total dan jumlah transaksi seluruh periode. #ringkasan #pendapatan
  const average = averageRevenue(report.total_revenue, report.count);
  return (
    <>
      <div className="revenue-overview" data-distribution={report.count > 0 || undefined}>
        <section className="revenue-summary on-asphalt" aria-label="Ringkasan pendapatan">
          <div className="revenue-total">
            <p>Total pendapatan</p>
            <p className="amount type-code">{formatRupiah(report.total_revenue)}</p>
            <RoleArt scene="insight" className="revenue-hero-art" />
          </div>
          <dl className="revenue-meta">
            <div>
              <dt>Periode WIB</dt>
              <dd>{formatReportDate(report.mulai)}
                {report.mulai !== report.akhir && <> – {formatReportDate(report.akhir)}</>}
              </dd>
            </div>
            <div>
              <dt>Transaksi selesai</dt>
              <dd className="type-code revenue-count">{numbers.format(report.count)}</dd>
            </div>
            <div>
              <dt>Rata-rata per transaksi</dt>
              <dd className="type-code revenue-average">{average === null ? '—' : formatRupiah(average)}</dd>
            </div>
          </dl>
        </section>
        {report.count > 0 && (
          <div className="revenue-analysis">
            <RevenueDistribution set={breakdown} />
            {breakdown?.areas?.length > 0 &&
              <AreaRevenue areas={breakdown.areas} total={BigInt(report.total_revenue)} />}
          </div>
        )}
      </div>

      <section className="revenue-transactions" aria-labelledby={tableTitle}>
        <h2 id={tableTitle} ref={tableHeading} tabIndex={-1}>Transaksi keluar</h2>
        {/* Tampilkan pesan kosong saat tidak ada transaksi selesai, atau tabel jika ada. #data-kosong */}
        {report.count === 0 ? <Notice>Belum ada transaksi pada rentang ini.</Notice> : <>
          <div className="revenue-register table-scroll" tabIndex={0} role="region" aria-labelledby={tableTitle}>
            <table className="data-table revenue-table" role="table">
              <thead role="rowgroup">
                <tr role="row">
                  <th scope="col" role="columnheader">Waktu keluar</th>
                  <th scope="col" role="columnheader">Kendaraan</th>
                  <th scope="col" role="columnheader">Area</th>
                  <th scope="col" role="columnheader">Tiket</th>
                  <th scope="col" role="columnheader" className="numeric">Biaya</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {report.transactions.map(row => {
                  const reference = ticketReference(row);
                  return (
                    <tr key={row.id} role="row">
                      <td className="revenue-time" role="cell">
                        <span className="revenue-cell-label" aria-hidden="true">Waktu keluar</span>
                        <time dateTime={row.exit_at}>{formatDateTime(row.exit_at)}</time>
                      </td>
                      <td role="cell">
                        <span className="revenue-cell-label" aria-hidden="true">Kendaraan</span>
                        <strong className="type-code">{row.plate}</strong><br /><span className="text-meta">{formatVehicleType(row.vehicle_type)}</span>
                      </td>
                      <td role="cell">
                        <span className="revenue-cell-label" aria-hidden="true">Area</span>
                        {row.area_name}
                      </td>
                      <td className="revenue-id" role="cell">
                        <span className="revenue-cell-label" aria-hidden="true">Tiket</span>
                        <code className="type-code">{reference.value}</code>
                        {reference.label === 'Tiket lama' && <span className="text-meta"> · Tiket lama</span>}
                      </td>
                      <td className="numeric type-code revenue-fee" role="cell">
                        <span className="revenue-cell-label" aria-hidden="true">Biaya</span>
                        {formatRupiah(row.fee)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {pageCount > 1 && (
            <nav className="page-pagination" aria-label="Halaman transaksi">
              <Button onClick={() => onPage(report.page - 1)} disabled={report.page <= 1}>Sebelumnya</Button>
              <p className="text-meta" role="status">Halaman {report.page} dari {pageCount}</p>
              <Button onClick={() => onPage(report.page + 1)} disabled={report.page >= pageCount}>Berikutnya</Button>
            </nav>
          )}
        </>}
      </section>
    </>
  );
}

export default function OwnerPage() {
  const { api } = useAuth();
  const maxDate = useTodayWib();
  const [dates, setDates] = useState(() => {
    const today = todayWib();
    return { mulai: today, akhir: today };
  });
  // Simpan rentang yang diterapkan dan halaman yang sedang dibuka. #state #filter-tanggal
  const [query, setQuery] = useState({ ...dates, page: 1 });
  const [status, setStatus] = useState({ kind: 'loading' });
  const [chartSource, setChartSource] = useState(null);
  const [breakdown, setBreakdown] = useState(null);
  const [fieldError, setFieldError] = useState(null);
  const [exportStatus, setExportStatus] = useState(null);
  const exportJob = useRef(null);
  const startInput = useRef(null);
  const endInput = useRef(null);
  const tableHeading = useRef(null);
  const retryButton = useRef(null);
  const pendingFocus = useRef(null);
  const tableTitle = useId();

  useEffect(() => () => exportJob.current?.abort(), []);

  useEffect(() => {
    const controller = new AbortController();
    // Muat rekap saat query berubah dan perbarui state sesuai hasilnya. #efek #loading
    loadReport(api, query, controller.signal)
      .then(report => {
        if (!controller.signal.aborted) {
          setStatus({ kind: 'loaded', report });
          setChartSource(previous => sameReportSummary(previous, report) ? previous : report);
        }
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          setStatus({ kind: 'failed', message: error.message || 'Rekap gagal dimuat.' });
        }
      });
    return () => controller.abort();
  }, [api, query]);

  useEffect(() => {
    // Ambil distribusi hanya jika laporan memiliki transaksi. #distribusi
    if (!chartSource?.count) return undefined;
    const controller = new AbortController();
    loadRevenueBreakdown(api, chartSource, controller.signal).then(
      report => { if (!controller.signal.aborted) setBreakdown({ source: chartSource, ...report }); },
      () => { if (!controller.signal.aborted) setBreakdown({ source: chartSource, failed: true }); }
    );
    return () => controller.abort();
  }, [api, chartSource]);

  useEffect(() => {
    if (status.kind === 'loading' || !pendingFocus.current) return;
    const { activeElement, body } = document;
    if (activeElement === body || activeElement === pendingFocus.current) {
      (status.kind === 'loaded' ? tableHeading : retryButton).current?.focus();
    }
    pendingFocus.current = null;
  }, [status.kind]);

  useLayoutEffect(() => {
    if (fieldError) (fieldError.field === 'mulai' ? startInput : endInput).current?.focus();
  }, [fieldError]);

  function updateDate(field, value) {
    setDates(current => ({ ...current, [field]: value }));
    if (fieldError) setFieldError(null);
  }

  function display(next, moveFocus = false) {
    exportJob.current?.abort();
    exportJob.current = null;
    setExportStatus(null);
    pendingFocus.current = moveFocus ? document.activeElement : null;
    // Masuk ke tampilan pemuatan sebelum menjalankan query baru. #loading #state
    setStatus({ kind: 'loading' });
    setQuery(next);
  }

  function submit(event) {
    event.preventDefault();
    // Periksa tanggal dan muat halaman pertama hanya jika rentang valid. #filter-tanggal #validasi
    const invalid = validateReportRange(dates);
    setFieldError(invalid);
    if (invalid) return;
    setChartSource(null);
    setBreakdown(null);
    display({ ...dates, page: 1 });
  }

  async function downloadReport(report) {
    if (exportJob.current) return;
    const controller = new AbortController();
    exportJob.current = controller;
    setExportStatus({ busy: true });
    try {
      const rows = await loadReportTransactions(api, report, controller.signal);
      const { createReportPdf } = await import('./reportPdf.js');
      if (controller.signal.aborted) return;
      createReportPdf(report, rows).save(`laporan-ruang-${report.mulai}-${report.akhir}.pdf`);
      setExportStatus(null);
    } catch (error) {
      if (!controller.signal.aborted) {
        setExportStatus({ message: error.code === 'REPORT_CHANGED' ? error.message : 'PDF gagal diunduh. Coba lagi.' });
      }
    } finally {
      if (exportJob.current === controller) exportJob.current = null;
    }
  }

  return (
    <div className="operation-page owner-page">
      <header className="revenue-heading">
        <h1>Pendapatan parkir</h1>
        <p>Rekap transaksi selesai berdasarkan waktu keluar (WIB).</p>
      </header>
      <form className="revenue-filter" onSubmit={submit} noValidate>
        <Field label="Tanggal mulai" error={fieldError?.field === 'mulai' ? fieldError.text : undefined}>
          <input type="date" ref={startInput} required min={firstReportDate} max={maxDate}
            value={dates.mulai} onChange={event => updateDate('mulai', event.target.value)} />
        </Field>
        <Field label="Tanggal akhir" error={fieldError?.field === 'akhir' ? fieldError.text : undefined}>
          <input type="date" ref={endInput} required min={firstReportDate} max={maxDate}
            value={dates.akhir} onChange={event => updateDate('akhir', event.target.value)} />
        </Field>
        <Button type="submit" variant="primary"><CalendarDays size={18} aria-hidden="true" /> Tampilkan rekap</Button>
      </form>
      <div className="revenue-content" aria-busy={status.kind === 'loading'}>
        {status.kind === 'loading' && <Notice className="inline-status"><LoadingIndicator /> Memuat rekap pendapatan…</Notice>}
        {status.kind === 'failed' && <div className="revenue-error">
          <Notice tone="error">{status.message}</Notice>
          <Button ref={retryButton} onClick={() => display({ ...query }, true)}>Coba lagi</Button>
        </div>}
        {/* Render ringkasan dan tabel setelah rekap selesai dimuat. #pendapatan */}
        {status.kind === 'loaded' && <>
          <div className="revenue-export">
            <Button onClick={() => downloadReport(status.report)} disabled={exportStatus?.busy}>
              <Download size={18} aria-hidden="true" /> {exportStatus?.busy ? 'Menyiapkan PDF…' : 'Unduh PDF'}
            </Button>
            {exportStatus?.message && <Notice tone="error">{exportStatus.message}</Notice>}
          </div>
          <RevenueReport report={status.report}
            breakdown={breakdown?.source === chartSource ? breakdown : null} tableTitle={tableTitle}
            tableHeading={tableHeading} onPage={page => display({ ...query, page }, true)} />
        </>}
      </div>
    </div>
  );
}
