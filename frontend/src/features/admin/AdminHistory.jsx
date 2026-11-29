import { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { Button, Field, LoadingIndicator, Notice, StatusLabel } from '../../components/ui.jsx';
import { MetricStrip } from '../../components/role-visuals.jsx';
import { formatDateTime, formatRupiah, formatVehicleType } from '../../lib/format.js';
import { adminHistoryFilter, loadAdminHistory } from './adminModel.js';
import { AdminHeading } from './AdminOverview.jsx';

const firstPage = { mode: 'plate', value: '', status: '', page: 1 };
const historyColumns = [
  ['Tiket', row => <>
    <strong className="type-code">{row.ticket_code ?? 'Tiket lama'}</strong>
    <span className="history-id">Transaksi <span className="type-code">#{row.id}</span></span>
  </>],
  ['Kendaraan', row => <>
    <strong className="type-code">{row.plate}</strong>
    <span className="history-id">{formatVehicleType(row.vehicle_type)}</span>
  </>],
  ['Area', row => row.area_name],
  ['Waktu (WIB)', row => <>
    <span className="history-time"><span>Masuk</span> <time dateTime={row.entry_at}>{formatDateTime(row.entry_at)}</time></span>
    {row.exit_at && <span className="history-time"><span>Keluar</span> <time dateTime={row.exit_at}>{formatDateTime(row.exit_at)}</time></span>}
  </>],
  ['Status', row => row.status === 'KELUAR' ? <StatusLabel tone="success">Selesai</StatusLabel> : <StatusLabel>Sedang parkir</StatusLabel>],
  ['Biaya', row => <span className="type-code">{formatRupiah(row.fee)}</span>]
];

function HistoryTable({ rows }) {
  return (
    <div className="table-scroll admin-register" role="region" aria-label="Daftar riwayat parkir" tabIndex={0}>
      <table className="data-table admin-table admin-history-table" role="table">
        <caption className="sr-only">Riwayat parkir</caption>
        <thead role="rowgroup"><tr role="row">
          {historyColumns.map(([label], index) =>
            <th id={`history-col-${index}`} key={label} scope="col" role="columnheader">{label}</th>
          )}
        </tr></thead>
        <tbody role="rowgroup">
          {rows.map(row => <tr key={row.id} role="row">
            {historyColumns.map(([label, render], index) => index === 0 ? (
              <th key={label} scope="row" role="rowheader" headers="history-col-0" className="admin-identity-cell">{render(row)}</th>
            ) : (
              <td key={label} role="cell" headers={`history-col-${index}`}>
                <span className="admin-mobile-label" aria-hidden="true">{label}</span>
                {render(row)}
              </td>
            ))}
          </tr>)}
        </tbody>
      </table>
    </div>
  );
}

export function AdminHistory({ api }) {
  const [mode, setMode] = useState('plate');
  const [input, setInput] = useState('');
  const [status, setStatus] = useState('');
  const [query, setQuery] = useState(firstPage);
  const [result, setResult] = useState({ kind: 'loading' });
  const [error, setError] = useState('');
  const inputRef = useRef(null);
  const resultRef = useRef(null);
  const retryRef = useRef(null);
  const pendingFocus = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    loadAdminHistory(api, query, controller.signal).then(
      report => {
        if (!controller.signal.aborted) setResult({ kind: 'ready', report });
      },
      () => {
        if (!controller.signal.aborted) setResult({ kind: 'failed' });
      }
    );
    return () => controller.abort();
  }, [api, query]);

  useEffect(() => {
    if (result.kind === 'loading' || !pendingFocus.current) return;
    const { activeElement, body } = document;
    if (activeElement === body || activeElement === pendingFocus.current) {
      (result.kind === 'ready' ? resultRef : retryRef).current?.focus();
    }
    pendingFocus.current = null;
  }, [result.kind]);

  function load(next) {
    pendingFocus.current = document.activeElement;
    setResult({ kind: 'loading' });
    setQuery(next);
  }

  function submit(event) {
    event.preventDefault();
    const value = adminHistoryFilter(mode, input);
    if (input.trim() && !value) {
      setError(mode === 'code' ? 'Masukkan kode tiket seperti A-01.' : 'Masukkan 3–12 huruf atau angka untuk nomor plat.');
      requestAnimationFrame(() => inputRef.current?.focus());
      return;
    }
    setError('');
    load({ mode, value, status, page: 1 });
  }

  const { report } = result;
  const pages = report ? Math.ceil(report.count / report.limit) : 0;
  const defaultTitle = query.status === 'MASUK' ? 'Kendaraan sedang parkir' :
    query.status === 'KELUAR' ? 'Transaksi selesai' : 'Semua transaksi';

  return (
    <section className="admin-page" aria-labelledby="admin-history-title">
      <AdminHeading id="admin-history-title" title="Riwayat parkir"
        description="Lihat transaksi aktif dan selesai menurut plat atau kode tiket." />
      <form className="admin-history-filter" onSubmit={submit} noValidate>
        <Field label="Cari berdasarkan">
          <select value={mode} onChange={event => { setMode(event.target.value); setInput(''); setError(''); }}>
            <option value="plate">Nomor plat</option>
            <option value="code">Kode tiket</option>
          </select>
        </Field>
        <Field label={mode === 'code' ? 'Kode tiket' : 'Nomor plat'} error={error}
          hint="Kosongkan untuk mencari tanpa kode atau plat.">
          <input ref={inputRef} value={input} onChange={event => { setInput(event.target.value); setError(''); }}
            autoComplete="off" spellCheck={false} maxLength={32} className="type-code" />
        </Field>
        <Field label="Status">
          <select value={status} onChange={event => setStatus(event.target.value)}>
            <option value="">Semua status</option>
            <option value="MASUK">Sedang parkir</option>
            <option value="KELUAR">Selesai</option>
          </select>
        </Field>
        <Button className="admin-button-icon" variant="primary" type="submit">
          <Search size={17} aria-hidden="true" /> Cari transaksi
        </Button>
      </form>
      {result.kind === 'loading' && <Notice className="inline-status"><LoadingIndicator /> Memuat riwayat transaksi…</Notice>}
      {result.kind === 'failed' && (
        <div className="form-stack admin-list-actions">
          <Notice tone="error">Riwayat transaksi gagal dimuat.</Notice>
          <Button ref={retryRef} onClick={() => load({ ...query })}>Coba lagi</Button>
        </div>
      )}
      {report && (
        <section className="admin-history-results" aria-labelledby="admin-history-results">
          <h2 id="admin-history-results" ref={resultRef} tabIndex={-1}>
            {query.value ? <>Hasil untuk <span className="type-code">{query.value}</span></> : defaultTitle}
          </h2>
          <MetricStrip className="admin-metrics" label="Ringkasan riwayat" items={[
            { label: 'Transaksi sesuai filter', value: report.count },
            { label: 'Transaksi di halaman', value: report.data.length }
          ]} />
          {report.data.length > 0 ? <HistoryTable rows={report.data} /> :
            <Notice>Belum ada transaksi yang cocok.</Notice>}
          {pages > 1 && (
            <nav className="page-pagination" aria-label="Halaman riwayat transaksi">
              <Button onClick={() => load({ ...query, page: report.page - 1 })} disabled={report.page <= 1}>Sebelumnya</Button>
              <span className="text-meta" role="status">Halaman {report.page} dari {pages}</span>
              <Button onClick={() => load({ ...query, page: report.page + 1 })} disabled={report.page >= pages}>Berikutnya</Button>
            </nav>
          )}
        </section>
      )}
    </section>
  );
}
