import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, CarFront, Printer, RotateCw } from 'lucide-react';
import TicketHistory from '../../components/TicketHistory.jsx';
import TicketPaper from '../../components/TicketPaper.jsx';
import { Button, Field, Notice, StatusLabel } from '../../components/ui.jsx';
import { MetricStrip, RoleArt } from '../../components/role-visuals.jsx';
import { isUncertain } from '../../lib/api.js';
import { areaCapacity, areasForVehicleType, summarizeCapacity } from '../../lib/dashboard.js';
import { formatVehicleType } from '../../lib/format.js';
import {
  clearPending, normalizePlate, parkingMessages, readPending, ticketCode, ticketNumber, writePending
} from '../../lib/parking.js';
import { findTicket, storeEntry } from '../../lib/parking-flow.js';
import { useAuth } from '../auth/AuthContext.jsx';
import '../operations.css';

const emptyMaster = { status: 'loading', areas: [], types: [] };
const refreshable = ['AREA_UNAVAILABLE', 'AREA_TYPE_MISMATCH', 'AREA_FULL', 'RATE_UNAVAILABLE'];

function CapacityPanel({ master, areas, type, selected, busy, onRefresh }) {
  const total = master.status === 'ready' && areas.length ? summarizeCapacity(areas) : null;
  const current = selected ? areaCapacity(selected) : null;
  return (
    <section className="operator-ink on-asphalt capacity-panel"
      aria-labelledby="availability-title" aria-busy={master.status === 'loading'}>
      <div className="capacity-intro">
        <div>
          <h2 id="availability-title">Kapasitas parkir</h2>
          {type && <p>Area {formatVehicleType(type)}</p>}
        </div>
        <RoleArt scene="arrival" />
      </div>
      {master.status === 'loading' ? (
        <p role="status" className="text-meta">Memuat kapasitas area…</p>
      ) : master.status === 'failed' ? (
        <Notice tone="error">Area atau jenis kendaraan gagal dimuat.</Notice>
      ) : <>
        {total && <MetricStrip className="capacity-summary" label="Total area aktif" items={[
          { label: 'Total area', value: total.count },
          { label: 'Kapasitas', value: total.capacity },
          { label: 'Terisi', value: total.occupied },
          { label: 'Tersedia', value: total.available }
        ]} />}
        {areas.length > 0 && !total && <Notice tone="warning">Ringkasan kapasitas belum dapat ditampilkan.</Notice>}
        {current && (
          <div className="capacity-selection">
            <h3>{selected.name}</h3>
            <p className="capacity-reading">
              <strong className="operator-number">{current.available}</strong>
              <span>slot tersedia dari {current.capacity}</span>
            </p>
          </div>
        )}
        {areas.length ? (
          <ul className="capacity-list" aria-label="Keterisian setiap area">
            {areas.map(item => {
              const slots = areaCapacity(item);
              return (
                <li key={item.id} data-selected={item.id === selected?.id || undefined}>
                  <strong>{item.name}</strong>
                  {!slots ? <span>Kapasitas belum tersedia</span> : <>
                    {slots.available > 0 ?
                      <span className="capacity-free"><b className="type-code">{slots.available}</b> tersedia</span> :
                      <StatusLabel tone="warning">Penuh</StatusLabel>}
                    <meter className="capacity-meter" min={0} max={slots.capacity} value={slots.occupied}
                      aria-label={`Slot terisi di ${item.name}`} />
                    <span className="capacity-fraction type-code">{slots.occupied}/{slots.capacity} terisi</span>
                  </>}
                </li>
              );
            })}
          </ul>
        ) : <p>{type ? 'Belum ada area aktif untuk jenis kendaraan ini.' : 'Pilih jenis kendaraan untuk melihat kapasitas.'}</p>}
      </>}
      {master.status === 'ready' && !master.types.length &&
        <Notice tone="warning">Belum ada tarif aktif untuk jenis kendaraan.</Notice>}
      <Button className="operator-ink-secondary" onClick={onRefresh} disabled={busy || master.status === 'loading'}>
        <RotateCw size={16} aria-hidden="true" />
        Muat ulang kapasitas
      </Button>
    </section>
  );
}

export default function EntrancePage() {
  const { api, user } = useAuth();
  const [mode, setMode] = useState('entry');
  const [plate, setPlate] = useState('');
  const [type, setType] = useState('');
  const [area, setArea] = useState('');
  const [lookup, setLookup] = useState('');
  const [history, setHistory] = useState(null);
  const [master, setMaster] = useState(emptyMaster);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [entryErrors, setEntryErrors] = useState({});
  const [lookupError, setLookupError] = useState('');
  // Buka operasi masuk yang tersimpan untuk akun petugas ini. #pemulihan
  const [pending, setPending] = useState(() => readPending('masuk', user.id));
  const [result, setResult] = useState(null);
  const plateInput = useRef(null);
  const lookupInput = useRef(null);
  const entryForm = useRef(null);
  const focusEntryError = useRef(false);
  const resultTitle = useRef(null);
  const saving = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    // Ambil jenis kendaraan dan area secara bersamaan. #kendaraan-masuk
    Promise.all([api('/parkir/jenis', { signal }), api('/area', { signal })])
      .then(([types, areas]) => {
        if (signal.aborted) return;
        if (!Array.isArray(types?.data) || !Array.isArray(areas?.data)) throw new Error('Data induk tidak dapat dibaca.');
        // Isi pilihan form dan kosongkan pilihan lama yang sudah tidak tersedia.
        setMaster({ status: 'ready', types: types.data, areas: areas.data });
        setType(current => types.data.some(item => item.vehicle_type === current) ? current : '');
        setArea(current => areas.data.some(item => String(item.id) === current && item.available > 0) ? current : '');
      })
      .catch(() => {
        if (!signal.aborted) setMaster({ status: 'failed', areas: [], types: [] });
      });
    return () => controller.abort();
  }, [api, reload]);

  useEffect(() => {
    if (result) resultTitle.current?.focus();
  }, [result]);

  useLayoutEffect(() => {
    if (focusEntryError.current) {
      entryForm.current?.querySelector('[aria-invalid="true"]')?.focus();
      focusEntryError.current = false;
    }
  }, [entryErrors]);

  function clearEntryError(field) {
    setEntryErrors(current => current[field] ? { ...current, [field]: '' } : current);
  }

  function refreshMaster() {
    setMaster(emptyMaster);
    setReload(value => value + 1);
  }

  function beginNext() {
    setResult(null);
    setMessage(null);
    setEntryErrors({});
    setLookupError('');
    setPlate('');
    setType('');
    setArea('');
    setLookup('');
    setHistory(null);
    setMode('entry');
    refreshMaster();
    requestAnimationFrame(() => plateInput.current?.focus());
  }

  async function saveEntry(operation) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setMessage(null);
    // Simpan isi permintaan dan kuncinya sebelum mengirim data kendaraan masuk. #kendaraan-masuk #pemulihan
    writePending('masuk', user.id, operation);
    try {
      const stored = await storeEntry(api, operation);
      clearPending('masuk', user.id);
      setPending(null);
      // Tampilkan tiket yang sudah dikonfirmasi oleh API.
      setResult({ ticket: stored, reprint: false });
    } catch (error) {
      // Pertahankan operasi saat hasil belum jelas agar bisa diperiksa kembali. #pemulihan #error
      if (isUncertain(error) || error.status === 401) {
        setPending(operation);
        setMessage({ tone: 'warning', text: 'Status penyimpanan belum diketahui. Periksa hasil sebelum membuat tiket baru.' });
      } else {
        clearPending('masuk', user.id);
        setPending(null);
        setMessage({ tone: 'error', text: parkingMessages[error.code] || error.message || 'Permintaan gagal. Coba lagi.' });
        if (refreshable.includes(error.code)) refreshMaster();
      }
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  function submitEntry(event) {
    event.preventDefault();
    if (busy || saving.current || pending || !entryReady) return;
    // Rapikan plat dan periksa plat, jenis kendaraan, serta area. #kendaraan-masuk #plat #validasi
    const normalized = normalizePlate(plate);
    const errors = {};
    if (!normalized) errors.plate = 'Nomor plat harus berisi 3–12 huruf A–Z atau angka.';
    if (!type) errors.type = 'Pilih jenis kendaraan.';
    if (!selectedArea || !(selectedArea.available > 0)) errors.area = 'Pilih area parkir yang tersedia untuk jenis kendaraan ini.';
    focusEntryError.current = Object.keys(errors).length > 0;
    setEntryErrors(errors);
    if (focusEntryError.current) {
      return;
    }
    // Buat kunci permintaan baru dan kirim ID area sebagai angka. #kendaraan-masuk
    void saveEntry({ key: crypto.randomUUID(), body: { plate: normalized, vehicle_type: type, area_id: Number(area) } });
  }

  async function submitLookup(event) {
    event.preventDefault();
    if (busy) return;
    const code = ticketCode(lookup);
    const number = ticketNumber(lookup);
    if (!code && !number) {
      setLookupError('Masukkan kode tiket seperti A-01 atau nomor lengkap tiket lama.');
      requestAnimationFrame(() => lookupInput.current?.focus());
      return;
    }
    setMessage(null);
    // Buka riwayat jika masukan berupa kode. UUID dicari sebagai satu tiket. #pencarian-tiket #cetak-ulang
    if (code) {
      setHistory(previous => ({ code, revision: (previous?.revision ?? 0) + 1 }));
      return;
    }
    setHistory(null);
    setBusy(true);
    try {
      const ticket = await findTicket(api, number);
      setResult({ ticket, reprint: true });
    } catch (error) {
      setMessage({ tone: 'error', text: parkingMessages[error.code] || error.message || 'Permintaan gagal. Coba lagi.' });
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    return (
      <div className="operator-page">
        <header className="operator-heading no-print">
          <h1 tabIndex={-1} ref={resultTitle}>{result.reprint ? 'Cetak ulang tiket' : 'Tiket diterbitkan'}</h1>
        </header>
        <div className="operator-result">
          <TicketPaper ticket={result.ticket} />
          <div className="operator-ink operator-result-actions on-asphalt no-print">
            {result.reprint ? <p>Gunakan salinan tiket untuk transaksi yang sama.</p> :
              <p>Cetak dan serahkan tiket, lalu buka pintu secara manual.</p>}
            {/* Buka dialog cetak browser untuk tiket yang sedang ditampilkan. #cetak-tiket */}
            <Button className="operator-action" variant="primary" onClick={() => window.print()}>
              {result.reprint ? 'Cetak ulang tiket' : 'Cetak tiket'} <Printer size={19} aria-hidden="true" />
            </Button>
            <Button className="operator-action operator-ink-secondary" onClick={beginNext}>
              Catat kendaraan berikutnya <ArrowRight size={19} aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const typeReady = master.status === 'ready' && master.types.length > 0;
  const areas = areasForVehicleType(master.areas, type);
  const entryReady = typeReady && (!type || areas.some(item => item.available > 0));
  const selectedArea = areas.find(item => String(item.id) === area && item.available > 0);

  return (
    <div className="operator-page">
      <header className="operator-heading">
        <div>
          <h1>{mode === 'entry' ? 'Kendaraan masuk' : 'Cetak ulang tiket'}</h1>
          {mode === 'entry' && <p className="operator-intro">Catat kendaraan dan terbitkan tiket parkir.</p>}
        </div>
        {!pending && <Button className="operator-action" disabled={busy} onClick={() => {
          setMode(mode === 'entry' ? 'reprint' : 'entry');
          setMessage(null);
          setEntryErrors({});
          setLookupError('');
          setHistory(null);
          requestAnimationFrame(() => (mode === 'entry' ? lookupInput : plateInput).current?.focus());
        }}>
          {mode === 'entry' && <Printer size={18} aria-hidden="true" />}
          {mode === 'entry' ? 'Cetak ulang tiket' : 'Kembali ke pencatatan'}
        </Button>}
      </header>

      {pending ? (
        <section className="operator-sheet operator-single" aria-labelledby="entry-recovery" aria-busy={busy}>
          <h2 id="entry-recovery">Periksa penyimpanan</h2>
          <p>Gunakan isian dan identitas permintaan yang sama untuk kendaraan <strong className="type-code">{pending.body.plate}</strong>.</p>
          {message && <Notice tone={message.tone}>{message.text}</Notice>}
          <Button variant="primary" disabled={busy} onClick={() => void saveEntry(pending)}>
            {busy ? 'Memeriksa…' : 'Periksa hasil penyimpanan'}
          </Button>
        </section>
      ) : mode === 'reprint' ? (
        <>
          <form className="operator-sheet operator-single form-stack" onSubmit={submitLookup} aria-busy={busy} noValidate>
            <Field label="Kode atau nomor tiket" hint="Gunakan kode seperti A-01 atau nomor lengkap tiket lama." error={lookupError}>
              <input required value={lookup} onChange={event => {
                setLookup(event.target.value);
                setLookupError('');
                setHistory(null);
                setMessage(null);
              }} ref={lookupInput} maxLength={48} spellCheck={false} autoComplete="off" className="type-code" disabled={busy} />
            </Field>
            {message && <Notice tone={message.tone}>{message.text}</Notice>}
            <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Mencari…' : 'Cari tiket'}</Button>
          </form>
          {history && <TicketHistory key={history.revision} api={api} code={history.code}
            onChoose={ticket => setResult({ ticket, reprint: true })} />}
        </>
      ) : (
        <div className="operator-columns">
          <form ref={entryForm} className="operator-sheet operator-entry-form form-stack" onSubmit={submitEntry} aria-busy={busy} noValidate>
            <h2 className="entry-form-title"><CarFront size={23} aria-hidden="true" /> Data kendaraan</h2>
            <Field label="Nomor plat" error={entryErrors.plate} hint="Gunakan 3–12 huruf atau angka. Spasi diabaikan.">
              <input required value={plate} onChange={event => {
                setPlate(event.target.value);
                clearEntryError('plate');
              }} ref={plateInput}
                maxLength={32} spellCheck={false} autoComplete="off" autoCapitalize="characters"
                enterKeyHint="next" placeholder="B 1234 CD" className="type-code operator-plate-input" disabled={busy} />
            </Field>
            <div className="operator-fields">
              <Field label="Jenis kendaraan" error={entryErrors.type}>
                <select required value={type} onChange={event => {
                  setType(event.target.value);
                  setArea('');
                  clearEntryError('type');
                  clearEntryError('area');
                }} disabled={busy || !typeReady}>
                  <option value="">Pilih jenis</option>
                  {master.types.map(item => <option key={item.vehicle_type} value={item.vehicle_type}>{formatVehicleType(item.vehicle_type)}</option>)}
                </select>
              </Field>
              <Field label="Area parkir" error={entryErrors.area}>
                <select required value={selectedArea ? area : ''} onChange={event => {
                  setArea(event.target.value);
                  clearEntryError('area');
                }} disabled={busy || !typeReady || areas.length === 0}>
                  <option value="">Pilih area</option>
                  {areas.map(item => (
                    <option key={item.id} value={item.id} disabled={item.available <= 0}>
                      {item.name} · {item.available > 0 ? `${item.available} slot tersisa` : 'Penuh'}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            {message && <Notice tone={message.tone}>{message.text}</Notice>}
            <Button className="operator-action operator-primary" type="submit" variant="primary" disabled={busy || !entryReady}>
              {busy ? 'Menyimpan tiket…' : 'Terbitkan tiket'} <ArrowRight size={20} aria-hidden="true" />
            </Button>
          </form>
          <CapacityPanel master={master} areas={areas} type={type} selected={selectedArea} busy={busy} onRefresh={refreshMaster} />
        </div>
      )}
    </div>
  );
}
