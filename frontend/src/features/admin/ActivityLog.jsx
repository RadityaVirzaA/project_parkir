import { useEffect, useState } from 'react';
import { Button, LoadingIndicator, Notice } from '../../components/ui.jsx';
import { MetricStrip } from '../../components/role-visuals.jsx';
import { formatDateTime, formatRupiah, formatVehicleType } from '../../lib/format.js';
import { roles } from '../../lib/roles.js';
import { isActive, nextLogPath } from './adminModel.js';
import { AdminHeading } from './AdminOverview.jsx';

const actionLabels = {
  BOOTSTRAP: 'Siapkan akun Admin',
  USER_CREATE: 'Tambah akun',
  USER_UPDATE: 'Ubah akun',
  USER_DELETE: 'Hapus akun',
  RATE_CREATE: 'Tambah tarif',
  RATE_UPDATE: 'Ubah tarif',
  RATE_DELETE: 'Hapus tarif',
  AREA_CREATE: 'Tambah area',
  AREA_UPDATE: 'Ubah area',
  AREA_DELETE: 'Hapus area',
  VEHICLE_CREATE: 'Tambah kendaraan',
  VEHICLE_UPDATE: 'Koreksi kendaraan',
  VEHICLE_DELETE: 'Hapus kendaraan',
  PARKING_ENTRY: 'Catat kendaraan masuk',
  PARKING_EXIT: 'Konfirmasi kendaraan keluar'
};

const detailLabels = {
  username: 'Nama pengguna',
  role: 'Peran',
  active: 'Status',
  password_changed: 'Kata sandi diubah',
  hourly_rate: 'Tarif per jam',
  name: 'Nama area',
  capacity: 'Kapasitas',
  occupied: 'Terisi',
  plate: 'Nomor plat',
  ticket_code: 'Kode tiket',
  vehicle_type: 'Jenis kendaraan',
  area_id: 'ID area',
  fee: 'Tagihan',
  cash_received: 'Tunai diterima',
  change_due: 'Kembalian',
  before: 'Sebelum',
  after: 'Sesudah'
};

function displayDetail(key, value) {
  if (key === 'vehicle_type') return formatVehicleType(value);
  if (key === 'role') return typeof value === 'string' && Object.hasOwn(roles, value) ? roles[value].label : '—';
  if (key === 'active') return isActive(value) ? 'Aktif' : 'Nonaktif';
  if (key === 'password_changed') return value ? 'Ya' : 'Tidak';
  if (['hourly_rate', 'fee', 'cash_received', 'change_due'].includes(key)) return formatRupiah(value);
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return typeof value === 'string' ? value : '—';
}

function detailEntries(detail, nested = false) {
  if (!detail || typeof detail !== 'object' || Array.isArray(detail)) return [];
  return Object.entries(detail).filter(([key, value]) => Object.hasOwn(detailLabels, key) && (
    key === 'before' || key === 'after' ? !nested && detailEntries(value, true).length > 0 :
      value === null || ['string', 'number', 'boolean'].includes(typeof value)
  ));
}

function DetailsList({ detail, nested = false }) {
  return (
    <dl className="admin-details-list">
      {detailEntries(detail, nested).map(([key, value]) => (
        <div key={key}>
          <dt>{detailLabels[key]}</dt>
          <dd>{key === 'before' || key === 'after' ? <DetailsList detail={value} nested /> : displayDetail(key, value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function LogRegister({ rows, actors }) {
  return (
    <div className="table-scroll admin-register" role="region" aria-label="Daftar aktivitas" tabIndex={0}>
      <table className="data-table admin-table admin-log-table" role="table">
        <caption className="sr-only">Riwayat tindakan pengguna</caption>
        <thead role="rowgroup">
          <tr role="row">
            <th id="log-time" scope="col" role="columnheader">Waktu (WIB)</th>
            <th id="log-user" scope="col" role="columnheader">Akun pelaku</th>
            <th id="log-action" scope="col" role="columnheader">Tindakan</th>
            <th id="log-detail" scope="col" role="columnheader">Rincian</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map(row => (
            <tr key={row.id} role="row">
              <td role="cell" headers="log-time" className="admin-log-time-cell">
                <span className="admin-mobile-label" aria-hidden="true">Waktu (WIB)</span>
                <time className="type-code admin-log-time" dateTime={row.created_at}>{formatDateTime(row.created_at)}</time>
              </td>
              <td role="cell" headers="log-user" className="admin-log-actor">
                <span className="admin-mobile-label" aria-hidden="true">Akun pelaku</span>
                {actors.get(row.user_id) ?? (Number.isSafeInteger(row.user_id) ? `Akun #${row.user_id}` : '—')}
              </td>
              <th scope="row" role="rowheader" headers="log-action" className="admin-identity-cell">
                {Object.hasOwn(actionLabels, row.action) ? actionLabels[row.action] : 'Tindakan lain'}
              </th>
              <td role="cell" headers="log-detail" className="admin-log-detail-cell">
                {detailEntries(row.detail).length > 0 ? (
                  <details className="admin-details">
                    <summary>Rincian</summary>
                    <DetailsList detail={row.detail} />
                  </details>
                ) : <span className="text-meta">—</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ActivityLog({ api }) {
  const [rows, setRows] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [actors, setActors] = useState(() => new Map());
  const [job, setJob] = useState({ before: null });
  const [phase, setPhase] = useState('loading');

  useEffect(() => {
    const controller = new AbortController();
    api('/admin/users', { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted && Array.isArray(data)) {
        setActors(new Map(data.filter(user => Number.isSafeInteger(user.id) && typeof user.username === 'string')
          .map(user => [user.id, user.username])));
      }
    }).catch(() => { /* The log still identifies actors by account ID. */ });
    return () => controller.abort();
  }, [api]);

  useEffect(() => {
    const controller = new AbortController();
    api(nextLogPath(job.before), { signal: controller.signal }).then(payload => {
      if (!Array.isArray(payload.data)) throw new Error('Daftar log tidak dapat dibaca.');
      if (!controller.signal.aborted) {
        const { data, next_before: before } = payload;
        setRows(current => job.before === null ? data : [...current, ...data]);
        setCursor(before === null || before === undefined ? null : String(before));
        setPhase('ready');
      }
    }).catch(() => {
      if (!controller.signal.aborted) setPhase('failed');
    });
    return () => controller.abort();
  }, [api, job]);

  function load(before) {
    setPhase('loading');
    setJob({ before });
  }

  return (
    <section className="admin-page" aria-labelledby="activity-title">
      <AdminHeading id="activity-title" title="Log aktivitas"
        description="Telusuri tindakan pengguna berdasarkan waktu dan akun pelaku." />
      {(phase === 'ready' || rows.length > 0) && <MetricStrip className="admin-metrics"
        label="Ringkasan log aktivitas" items={[{ label: 'Log yang telah dimuat', value: rows.length }]} />}
      {rows.length > 0 && <LogRegister rows={rows} actors={actors} />}
      {phase === 'loading' && <Notice className="inline-status"><LoadingIndicator /> Memuat log aktivitas…</Notice>}
      {phase === 'ready' && rows.length === 0 && <p className="admin-empty">Belum ada log aktivitas.</p>}
      {phase === 'failed' && (
        <div className="form-stack admin-list-actions">
          <Notice tone="error">Log aktivitas gagal dimuat.</Notice>
          <Button onClick={() => load(job.before)}>Coba lagi</Button>
        </div>
      )}
      {phase !== 'failed' && cursor !== null && (
        <div className="admin-pages">
          <Button onClick={() => load(cursor)} disabled={phase === 'loading'}>Muat log berikutnya</Button>
        </div>
      )}
    </section>
  );
}
