import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { Button, Field, LoadingIndicator, Notice, StatusLabel } from '../../components/ui.jsx';
import { areaCapacity } from '../../lib/dashboard.js';
import { formatRupiah, formatVehicleType } from '../../lib/format.js';
import { normalizePlate } from '../../lib/parking.js';
import { roles } from '../../lib/roles.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { adminListPath, editableRow, isActive, resources, vehiclePageSize } from './adminModel.js';
import { ActivityLog } from './ActivityLog.jsx';
import { AdminEditor } from './AdminEditor.jsx';
import { AdminHistory } from './AdminHistory.jsx';
import { AdminHeading, AdminMetrics } from './AdminOverview.jsx';
import './admin.css';

function activeStatus(row) {
  return isActive(row.active) ? <StatusLabel tone="success">Aktif</StatusLabel> : <StatusLabel>Nonaktif</StatusLabel>;
}

function areaStatus(row) {
  if (isActive(row.active) && areaCapacity(row)?.available === 0) return <StatusLabel tone="warning">Penuh</StatusLabel>;
  return activeStatus(row);
}

const columns = {
  users: [
    { heading: 'Nama pengguna', className: 'admin-identity-cell', render: row => row.username },
    { heading: 'Peran', render: row => roles[row.role]?.label ?? row.role },
    { heading: 'Status', render: activeStatus }
  ],
  rates: [
    { heading: 'Jenis kendaraan', className: 'admin-identity-cell', render: row => formatVehicleType(row.vehicle_type) },
    { heading: 'Tarif per jam', className: 'numeric', render: row => formatRupiah(row.hourly_rate) },
    { heading: 'Status', render: activeStatus }
  ],
  areas: [
    { heading: 'Nama area', className: 'admin-identity-cell', render: row => row.name },
    { heading: 'Jenis kendaraan', render: row => formatVehicleType(row.vehicle_type) },
    { heading: 'Terisi', className: 'numeric', render: row => row.occupied },
    { heading: 'Kapasitas', className: 'numeric', render: row => row.capacity },
    { heading: 'Tersedia', className: 'numeric', render: row => isActive(row.active) ? areaCapacity(row)?.available ?? '—' : '—' },
    { heading: 'Status', render: areaStatus }
  ],
  vehicles: [
    { heading: 'Nomor plat', className: 'admin-identity-cell type-code', render: row => row.plate },
    { heading: 'Jenis kendaraan', render: row => formatVehicleType(row.vehicle_type) }
  ]
};

const descriptions = {
  users: 'Kelola akun, peran, dan akses pengguna.',
  rates: 'Atur tarif per jam dan ketersediaan jenis kendaraan.',
  areas: 'Kelola area, kapasitas, dan status penggunaan.',
  vehicles: 'Kelola data kendaraan. Kendaraan dengan riwayat parkir tidak dapat dihapus.'
};

const emptyHelp = {
  users: 'Gunakan Tambah akun untuk mendaftarkan pengguna.',
  rates: 'Tambahkan tarif untuk jenis kendaraan yang dilayani.',
  areas: 'Tambahkan area dan kapasitas agar petugas dapat menerbitkan tiket.',
  vehicles: 'Data kendaraan akan tercatat saat petugas menerbitkan tiket masuk.'
};

function useAdminList(api, path, attempt) {
  const [result, setResult] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    // Ambil daftar untuk tabel dan pastikan data dari API berupa array. #crud #baca-data
    api(path, { signal: controller.signal }).then(payload => {
      if (!Array.isArray(payload.data)) throw new Error('Daftar tidak dapat dibaca.');
      if (!controller.signal.aborted) setResult({ path, attempt, rows: payload.data });
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ path, attempt, error });
    });
    return () => controller.abort();
  }, [api, path, attempt]);

  // Pakai hasil yang sesuai dengan alamat dan percobaan pemuatan saat ini.
  return result?.path === path && result.attempt === attempt ? result : null;
}

function RecordTable({ section, rows, user, onEdit, onDelete }) {
  const resource = resources[section];
  return (
    <div className="table-scroll admin-register" role="region" aria-label={`Daftar ${resource.noun}`} tabIndex={0}>
      <table className="data-table admin-table" data-resource={section} role="table">
        <caption className="sr-only">Daftar {resource.noun}</caption>
        <thead role="rowgroup">
          <tr role="row">
            {columns[section].map((column, index) => (
              <th id={`admin-col-${index}`} key={column.heading} scope="col" role="columnheader"
                className={column.className === 'numeric' ? 'numeric' : undefined}>{column.heading}</th>
            ))}
            <th id="admin-col-actions" scope="col" role="columnheader" className="admin-action-cell">Tindakan</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map(row => (
            <tr key={row[resource.key]} role="row">
              {columns[section].map((column, index) => (
                index === 0
                  ? <th key={column.heading} scope="row" role="rowheader" headers="admin-col-0"
                      className={column.className}>{column.render(row)}</th>
                  : <td key={column.heading} role="cell" headers={`admin-col-${index}`} className={column.className}>
                      <span className="admin-mobile-label" aria-hidden="true">{column.heading}</span>
                      {column.render(row)}
                    </td>
              ))}
              <td role="cell" headers="admin-col-actions" className="admin-action-cell">
                {editableRow(section, row, user) ? (
                  <div className="admin-row-actions">
                    <button type="button" className="admin-text-action" onClick={event => onEdit(row, event.currentTarget)}
                      aria-label={`Ubah ${resource.noun} ${row[resource.label]}`}>Ubah</button>
                    <button type="button" className="admin-text-action admin-delete-action" onClick={event => onDelete(row, event.currentTarget)}
                      aria-label={`Hapus ${resource.noun} ${row[resource.label]}`}>Hapus</button>
                  </div>
                ) : <span className="text-meta">Akun Anda</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Register({ section, api, user }) {
  const resource = resources[section];
  const vehicleSection = section === 'vehicles';
  const [criteria, setCriteria] = useState({ page: 1, plate: '' });
  const [search, setSearch] = useState('');
  const [searchError, setSearchError] = useState('');
  // Simpan penghitung pemuatan ulang, dialog aktif, dan pesan pada halaman. #state
  const [attempt, setAttempt] = useState(0);
  const [editor, setEditor] = useState(null);
  const [notice, setNotice] = useState(null);
  const trigger = useRef(null);
  const heading = useRef(null);
  const searchField = useRef(null);
  const path = adminListPath(section, criteria);
  const data = useAdminList(api, path, attempt);
  const rows = data?.rows ?? [];
  const loading = data === null;

  useLayoutEffect(() => {
    if (searchError) searchField.current?.focus();
  }, [searchError]);

  function refresh() {
    // Ubah penghitung agar efek daftar mengambil data terbaru. #sinkronisasi-tabel
    setAttempt(value => value + 1);
  }

  function findPlate(event) {
    event.preventDefault();
    // Rapikan plat dan tolak pencarian jika formatnya salah.
    const plate = normalizePlate(search);
    if (!plate) {
      setSearchError('Masukkan 3–12 huruf atau angka untuk nomor plat.');
      return;
    }
    setSearchError('');
    setNotice(null);
    setCriteria({ page: 1, plate });
    refresh();
  }

  function showAll() {
    setSearch('');
    setSearchError('');
    setNotice(null);
    setCriteria({ page: 1, plate: '' });
    refresh();
  }

  function open(mode, row, target) {
    trigger.current = target;
    setEditor({ mode, row });
  }

  function dismiss({ refreshed = false } = {}) {
    setEditor(null);
    const target = trigger.current;
    requestAnimationFrame(() => {
      if (!refreshed && target?.isConnected) target.focus();
      else heading.current?.focus();
    });
  }

  function reloadAfterWrite({ uncertain, row, body }) {
    // Ketika hasil belum pasti, siapkan filter dan peringatan sebelum memuat ulang. #sinkronisasi-tabel
    if (uncertain) {
      const plate = body?.plate ?? row?.plate;
      if (vehicleSection && plate) {
        setSearch(plate);
        setSearchError('');
        setCriteria({ page: 1, plate });
      }
      setNotice({ tone: 'warning', message: 'Hasil perubahan belum terkonfirmasi. Periksa data dan log aktivitas sebelum mengulangi tindakan.' });
    }
    dismiss({ refreshed: true });
    refresh();
  }

  function saved({ mode, body }) {
    if (vehicleSection && criteria.plate && body?.plate) {
      setCriteria({ page: 1, plate: body.plate });
      setSearch(body.plate);
    } else if (vehicleSection && mode === 'create' && !criteria.plate) {
      setCriteria({ page: 1, plate: '' });
    } else if (vehicleSection && mode === 'delete' && rows.length === 1 && criteria.page > 1) {
      setCriteria({ page: criteria.page - 1, plate: '' });
    }
    // Pilih pesan sukses lalu muat ulang daftar dari server. #sinkronisasi-tabel #pesan-sukses
    const action = mode === 'delete' ? 'dihapus' : mode === 'create' ? 'ditambahkan' : 'disimpan';
    const noun = resource.noun[0].toUpperCase() + resource.noun.slice(1);
    setNotice({ tone: 'success', message: `${noun} ${action}.` });
    dismiss({ refreshed: true });
    refresh();
  }

  return (
    <section className="admin-page" aria-labelledby="admin-page-title">
      <AdminHeading id="admin-page-title" headingRef={heading} title={resource.title} description={descriptions[section]}>
        <Button className="admin-button-icon" variant="primary" onClick={event => open('create', null, event.currentTarget)}>
          <Plus size={18} aria-hidden="true" /> Tambah {resource.noun}
        </Button>
      </AdminHeading>
      {data && !data.error && <AdminMetrics section={section} rows={rows} />}
      {vehicleSection && (
        <form className="admin-search" onSubmit={findPlate} noValidate>
          <Field label="Nomor plat" hint="Pencarian memakai kecocokan persis." error={searchError}>
            <input
              ref={searchField}
              className="type-code"
              maxLength={100}
              value={search}
              autoComplete="off"
              enterKeyHint="search"
              onChange={event => { setSearch(event.target.value); setSearchError(''); }}
            />
          </Field>
          <div className="row-actions admin-search-actions">
            <Button className="admin-button-icon" type="submit"><Search size={17} aria-hidden="true" /> Cari kendaraan</Button>
            {criteria.plate && <Button onClick={showAll}>Tampilkan semua</Button>}
          </div>
        </form>
      )}
      {/* Render pesan hasil, status pemuatan, atau galat sesuai state daftar. #umpan-balik #loading #error */}
      {notice && <Notice tone={notice.tone}>{notice.message}</Notice>}
      {loading && <Notice className="inline-status"><LoadingIndicator /> Memuat daftar {resource.noun}…</Notice>}
      {data?.error && (
        <div className="form-stack admin-list-actions">
          <Notice tone="error">Daftar {resource.noun} gagal dimuat.</Notice>
          <Button onClick={refresh}>Muat ulang daftar</Button>
        </div>
      )}
      {data && !data.error && rows.length === 0 && (
        <div className="admin-empty">
          <strong>{criteria.plate ? `Kendaraan dengan plat ${criteria.plate} tidak ditemukan.` : `Belum ada ${resource.noun} pada daftar ini.`}</strong>
          <p>{criteria.plate ? 'Periksa plat atau tampilkan semua kendaraan.' : emptyHelp[section]}</p>
        </div>
      )}
      {rows.length > 0 && (
        <RecordTable section={section} rows={rows} user={user}
          onEdit={(row, target) => open('edit', row, target)}
          onDelete={(row, target) => open('delete', row, target)}
        />
      )}
      {vehicleSection && !criteria.plate && (criteria.page > 1 || rows.length >= vehiclePageSize) && (
        <nav className="page-pagination" aria-label="Halaman kendaraan">
          <Button disabled={loading || criteria.page <= 1} onClick={() => setCriteria({ page: criteria.page - 1, plate: '' })}>Sebelumnya</Button>
          <span className="text-meta" role="status">Halaman {criteria.page}</span>
          <Button disabled={loading || rows.length < vehiclePageSize} onClick={() => setCriteria({ page: criteria.page + 1, plate: '' })}>Berikutnya</Button>
        </nav>
      )}
      {editor && (
        <AdminEditor key={editor.mode} api={api} section={section} editor={editor} onClose={dismiss}
          onReload={reloadAfterWrite} onSaved={saved}
          onChangeStatus={() => setEditor(previous => ({ ...previous, mode: 'edit' }))} />
      )}
    </section>
  );
}

export default function AdminPage({ section }) {
  const { api, user } = useAuth();
  if (section === 'logs') return <ActivityLog api={api} />;
  if (section === 'history') return <AdminHistory api={api} />;
  return <Register key={section} section={section} api={api} user={user} />;
}
