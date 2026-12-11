import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Banknote, CircleCheck, ClipboardCheck, Printer, Search } from 'lucide-react';
import TicketHistory from '../../components/TicketHistory.jsx';
import TicketPaper from '../../components/TicketPaper.jsx';
import { Button, Field, LoadingIndicator, Notice, StatusLabel } from '../../components/ui.jsx';
import { RoleArt } from '../../components/role-visuals.jsx';
import { isUncertain } from '../../lib/api.js';
import { formatDateTime, formatDuration, formatRupiah, formatVehicleType } from '../../lib/format.js';
import {
  clearPending, confirmedQuote, exitVerification, normalizePlate, parkingMessages, paymentTender,
  readPending, ticketCode, ticketNumber, ticketReference, writePending
} from '../../lib/parking.js';
import { fetchReceipt, findActiveTicket, findTicket, recoverPayment, storePayment } from '../../lib/parking-flow.js';
import { useAuth } from '../auth/AuthContext.jsx';
import '../operations.css';

const departureSteps = [
  ['Cari tiket', Search], ['Verifikasi', ClipboardCheck], ['Pembayaran', Banknote], ['Cetak struk', Printer]
];

function DepartureSteps({ current, historical = false }) {
  return (
    <ol className="departure-steps no-print" aria-label="Tahapan kendaraan keluar">
      {departureSteps.map(([label, Icon], index) => (
        <li key={label} aria-current={index === current ? 'step' : undefined}
          data-completed={(!historical && index < current) || undefined}>
          <Icon size={17} aria-hidden="true" />
          <span>{label}</span>
        </li>
      ))}
    </ol>
  );
}

function TicketDetails({ ticket }) {
  const reference = ticketReference(ticket);
  const active = ticket.status === 'MASUK';
  return (
    <>
      <div className="exit-ticket-heading">
        <div>
          <p className="operator-label">{reference.label}</p>
          <h2 id="exit-ticket-title" className="operator-number" data-legacy={!ticket.ticket_code || undefined}>
            {reference.value}
          </h2>
        </div>
        <StatusLabel tone={active ? 'neutral' : 'success'}>{active ? 'Sedang parkir' : 'Selesai'}</StatusLabel>
      </div>
      <dl className="exit-ticket-details">
        <div><dt>Nomor plat</dt><dd className="operator-number exit-plate">{ticket.plate}</dd></div>
        <div><dt>Jenis kendaraan</dt><dd>{formatVehicleType(ticket.vehicle_type)}</dd></div>
        <div><dt>Waktu masuk</dt><dd><time className="type-code" dateTime={ticket.entry_at}>{formatDateTime(ticket.entry_at)}</time></dd></div>
        <div><dt>Area parkir</dt><dd>{ticket.area_name}</dd></div>
      </dl>
    </>
  );
}

export default function ExitPage() {
  const { api, user } = useAuth();
  const [lookup, setLookup] = useState('');
  const [lookupMode, setLookupMode] = useState('ticket');
  const [history, setHistory] = useState(null);
  const [plate, setPlate] = useState('');
  const [cash, setCash] = useState('');
  const [ticket, setTicket] = useState(null);
  const [compareEntry, setCompareEntry] = useState(false);
  const [entryConfirmed, setEntryConfirmed] = useState(false);
  const [quote, setQuote] = useState(null);
  const [receipt, setReceipt] = useState(null);
  // Muat operasi keluar yang masih perlu diperiksa untuk akun ini. #pemulihan
  const [pending, setPending] = useState(() => readPending('keluar', user.id));
  const [reviewingQuote, setReviewingQuote] = useState(false);
  const [operationInProgress, setBusy] = useState(false);
  const busy = Boolean(operationInProgress);
  const [message, setMessage] = useState(null);
  const [lookupError, setLookupError] = useState(null);
  const [plateError, setPlateError] = useState(null);
  const lookupInput = useRef(null);
  const entryCheck = useRef(null);
  const plateInput = useRef(null);
  const cashInput = useRef(null);
  const resultTitle = useRef(null);
  const invalidControl = useRef(null);
  const paymentInFlight = useRef(false);
  const minimumCash = reviewingQuote ? pending.body.cash_received : 0;
  // Hitung kembalian dan kesiapan bayar dari tunai serta estimasi. #kembalian #pembayaran
  const tender = quote ? paymentTender(cash, quote.fee, minimumCash) : null;
  const cancellationBlocked = Boolean(pending || cash.trim());

  useEffect(() => {
    if (receipt) resultTitle.current?.focus();
  }, [receipt]);

  useLayoutEffect(() => {
    if (!busy && invalidControl.current) {
      invalidControl.current.current?.focus();
      invalidControl.current = null;
    }
  }, [busy, entryConfirmed, lookupError, message, plateError]);

  function showMessage(text, tone = 'error') {
    setMessage({ text, tone });
  }

  function showError(error) {
    showMessage(parkingMessages[error.code] || error.message || 'Permintaan gagal. Coba lagi.');
  }

  function rejectLookup(text) {
    setMessage(null);
    invalidControl.current = lookupInput;
    setLookupError({ text });
  }

  function rejectPlate(text) {
    setMessage(null);
    invalidControl.current = plateInput;
    setPlateError({ text });
  }

  function clearPayment() {
    clearPending('keluar', user.id);
    setPending(null);
    setReviewingQuote(false);
  }

  function showReceipt(stored, reprint = false) {
    clearPayment();
    setQuote(null);
    setMessage(null);
    setReceipt({ ticket: stored, reprint });
  }

  async function showClosedTicket(stored) {
    setTicket({ ...stored, status: 'KELUAR' });
    setQuote(null);
    try {
      showReceipt(await fetchReceipt(api, stored), !pending);
    } catch (error) {
      showError(error);
    }
  }

  function startOver() {
    setTicket(null);
    setQuote(null);
    setReceipt(null);
    setLookup('');
    setLookupMode('ticket');
    setHistory(null);
    setCompareEntry(false);
    setEntryConfirmed(false);
    setPlate('');
    setCash('');
    setMessage(null);
    setLookupError(null);
    setPlateError(null);
    requestAnimationFrame(() => lookupInput.current?.focus());
  }

  async function selectTicket(stored, verifyEntry) {
    setTicket(stored);
    setHistory(null);
    setEntryConfirmed(false);
    setCompareEntry(verifyEntry && stored.status === 'MASUK');
    if (stored.status === 'KELUAR') await showClosedTicket(stored);
    else requestAnimationFrame(() => (verifyEntry ? entryCheck : plateInput).current?.focus());
  }

  function switchLookup(mode) {
    if (lookupMode === mode) return;
    setLookupMode(mode);
    setLookup('');
    setHistory(null);
    setMessage(null);
    setLookupError(null);
    requestAnimationFrame(() => lookupInput.current?.focus());
  }

  function showHistory() {
    if (busy) return;
    const code = ticketCode(lookup);
    if (!code) {
      rejectLookup('Masukkan kode tiket seperti A-01 untuk membuka riwayat.');
      return;
    }
    setLookupError(null);
    setMessage(null);
    setHistory(previous => ({ code, revision: (previous?.revision ?? 0) + 1 }));
  }

  async function submitLookup(event) {
    event.preventDefault();
    if (busy) return;
    const plateMode = lookupMode === 'plate';
    const code = plateMode ? '' : ticketCode(lookup);
    const number = plateMode ? '' : ticketNumber(lookup);
    const queryPlate = plateMode ? normalizePlate(lookup) : '';
    setHistory(null);
    if (!code && !number && !queryPlate) {
      rejectLookup(plateMode ? 'Nomor plat harus berisi 3–12 huruf A–Z atau angka.' :
        'Masukkan kode tiket seperti A-01 atau nomor lengkap tiket lama.');
      return;
    }
    setLookupError(null);
    setBusy(true);
    setMessage(null);
    try {
      // Cari lewat UUID lengkap atau cari tiket aktif lewat kode maupun plat. #kendaraan-keluar #pencarian-tiket
      const stored = number ? await findTicket(api, number) :
        await findActiveTicket(api, code ? { code } : { plate: queryPlate });
      await selectTicket(stored, Boolean(code));
    } catch (error) {
      if (code && error.code === 'ACTIVE_TICKET_NOT_FOUND') {
        showMessage('Tiket aktif tidak ditemukan. Buka riwayat kode untuk mencari transaksi selesai.', 'info');
      } else showError(error);
    } finally {
      setBusy(false);
    }
  }

  async function verifyPlate(event) {
    event.preventDefault();
    if (busy) return;
    // Siapkan plat fisik dan waktu masuk bila alur meminta konfirmasi tiket cetak. #verifikasi #plat
    const check = exitVerification(ticket, normalizePlate(plate), { compareEntry, entryConfirmed });
    if (!check) {
      invalidControl.current = entryCheck;
      showMessage('Cocokkan waktu masuk dengan tiket cetak sebelum menghitung biaya parkir.');
      return;
    }
    if (!check.plate) {
      rejectPlate('Nomor plat harus berisi 3–12 huruf A–Z atau angka.');
      return;
    }
    setPlateError(null);
    setBusy(true);
    setMessage(null);
    try {
      // Kirim data verifikasi dan periksa estimasi yang dikembalikan API. #verifikasi #estimasi
      const estimate = confirmedQuote(await api(`/parkir/${ticket.id}/estimasi-keluar`, {
        method: 'POST', body: check
      }));
      // Simpan estimasi agar durasi, biaya, dan form tunai bisa ditampilkan. #estimasi #biaya #durasi
      setQuote(estimate);
      requestAnimationFrame(() => cashInput.current?.focus());
      if (reviewingQuote) {
        showMessage(`Tunai ${formatRupiah(pending.body.cash_received)} sudah dicatat di pos. Periksa tagihan sebelum mengonfirmasi.`, 'warning');
      }
    } catch (error) {
      if (error.code === 'ALREADY_EXITED') {
        await showClosedTicket(ticket);
      } else if (error.code === 'PLATE_MISMATCH') {
        rejectPlate(parkingMessages[error.code]);
      } else {
        showError(error);
        if (error.code === 'ENTRY_TIME_MISMATCH') {
          invalidControl.current = entryCheck;
          setEntryConfirmed(false);
        }
      }
    } finally {
      setBusy(false);
    }
  }

  async function cancelQuote() {
    if (busy || paymentInFlight.current || !quote || cancellationBlocked) return;
    paymentInFlight.current = true;
    setBusy('canceling');
    setMessage(null);
    try {
      await api(`/parkir/${ticket.id}/estimasi-keluar/${quote.quote_id}`, { method: 'DELETE' });
      setQuote(null);
      setPlate('');
      showMessage('Estimasi dibatalkan. Kendaraan masih tercatat parkir.', 'info');
      requestAnimationFrame(() => plateInput.current?.focus());
    } catch (error) {
      if (error.code === 'ALREADY_EXITED') {
        await showClosedTicket(ticket);
      } else if (error.code === 'QUOTE_CHANGED' || isUncertain(error)) {
        setQuote(null);
        setPlate('');
        showMessage('Periksa ulang plat untuk mengambil estimasi yang berlaku.', 'warning');
      } else {
        showError(error);
      }
    } finally {
      paymentInFlight.current = false;
      setBusy(false);
    }
  }

  function holdForRecovery(operation) {
    setPending(operation);
    setReviewingQuote(false);
    showMessage('Status pembayaran perlu diperiksa. Gunakan tunai yang sudah diterima.', 'warning');
  }

  async function submitPayment(event) {
    event.preventDefault();
    // Terima konfirmasi hanya saat tiket masih aktif, tunai cukup, dan layar siap. #kendaraan-keluar #pembayaran #transaksi-ganda #status-transaksi
    if (busy || paymentInFlight.current || !tender?.ready || ticket?.status !== 'MASUK' || (pending && !reviewingQuote)) return;
    const operation = {
      key: crypto.randomUUID(), id: ticket.id, ticket: ticket.ticket,
      ticket_code: ticket.ticket_code ?? null,
      body: { quote_id: quote.quote_id, cash_received: tender.amount }
    };
    paymentInFlight.current = true;
    setBusy('saving');
    setMessage(null);
    // Simpan identitas tiket, estimasi, dan tunai sebelum mengirim pembayaran. #pembayaran #pemulihan
    writePending('keluar', user.id, operation);
    try {
      showReceipt(await storePayment(api, operation));
    } catch (error) {
      if (isUncertain(error) || error.status === 401 ||
          ['QUOTE_CHANGED', 'ALREADY_EXITED', 'IDEMPOTENCY_CONFLICT'].includes(error.code)) {
        // Tahan operasi yang perlu diperiksa sebelum pembayaran diulang. #pemulihan
        holdForRecovery(operation);
      } else {
        if (reviewingQuote) writePending('keluar', user.id, pending);
        else clearPayment();
        if (error.code === 'INSUFFICIENT_CASH') {
          showMessage('Tunai belum cukup. Masukkan total tunai setelah pelunasan.', 'warning');
        } else {
          showError(error);
        }
      }
    } finally {
      paymentInFlight.current = false;
      setBusy(false);
    }
  }

  async function checkPayment() {
    if (busy || paymentInFlight.current || !pending) return;
    paymentInFlight.current = true;
    setBusy(true);
    setMessage(null);
    try {
      // Periksa transaksi lama sebelum memilih struk atau estimasi ulang. #pemulihan
      const checked = await recoverPayment(api, pending);
      if (checked.receipt) {
        showReceipt(checked.receipt);
      } else {
        setTicket(checked.review);
        setQuote(null);
        setPlate('');
        // Isi tunai dari rekaman lama saat petugas perlu memeriksa tagihan baru.
        setCash(String(pending.body.cash_received));
        setCompareEntry(false);
        setReviewingQuote(true);
        showMessage('Cocokkan plat dan periksa estimasi. Gunakan jumlah tunai yang sudah diterima.', 'warning');
        requestAnimationFrame(() => plateInput.current?.focus());
      }
    } catch (error) {
      if (isUncertain(error)) showMessage('Hasil belum diketahui. Periksa kembali setelah koneksi tersedia.', 'warning');
      else showError(error);
    } finally {
      paymentInFlight.current = false;
      setBusy(false);
    }
  }

  async function retryReceipt() {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      showReceipt(await fetchReceipt(api, ticket), !pending);
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  }

  if (receipt) {
    return (
      <div className="operator-page">
        <header className="operator-heading no-print">
          <h1 tabIndex={-1} ref={resultTitle}>{receipt.reprint ? 'Cetak ulang struk' : 'Pembayaran tersimpan'}</h1>
        </header>
        <DepartureSteps current={3} historical={receipt.reprint} />
        <div className="operator-result operator-receipt">
          <div className="operator-ink operator-result-actions on-asphalt no-print">
            {receipt.reprint ? <p>Gunakan salinan struk untuk transaksi ini.</p> : <>
              <p className="operator-label">Kembalian</p>
              <p className="operator-number">{formatRupiah(receipt.ticket.change_due)}</p>
              <p>Cetak dan serahkan struk. Buka pintu secara manual.</p>
            </>}
            {/* Cetak struk transaksi yang ditampilkan lewat dialog browser. #cetak-struk #cetak-ulang */}
            <Button className="operator-action" variant="primary" onClick={() => window.print()}>
              {receipt.reprint ? 'Cetak ulang struk' : 'Cetak struk'} <Printer size={19} aria-hidden="true" />
            </Button>
            <Button className="operator-action operator-ink-secondary" onClick={startOver}>
              Cari tiket berikutnya <ArrowRight size={19} aria-hidden="true" />
            </Button>
          </div>
          <TicketPaper ticket={receipt.ticket} receipt />
        </div>
      </div>
    );
  }

  const recovery = pending && !reviewingQuote;
  const pendingReference = recovery ? ticketReference(pending) : null;
  const balance = tender?.balance ?? null;
  const short = balance !== null && balance < 0n;
  const cashError = cash.trim() && tender?.amount === null ? 'Masukkan nominal tunai utuh dengan angka.' :
    tender?.belowMinimum ? `Gunakan total tunai yang diterima, minimal ${formatRupiah(minimumCash)}.` : undefined;
  const cancelHint = pending ? 'Estimasi tidak dapat dibatalkan saat pembayaran sedang diperiksa.' :
    cancellationBlocked ? 'Pembatalan hanya sebelum tunai diterima. Kosongkan nominal hanya jika belum menerima tunai.' : '';
  const notice = message && <Notice tone={message.tone}>{message.text}</Notice>;
  let stage = 0;
  if (recovery || quote) stage = 2;
  else if (ticket) stage = ticket.status === 'KELUAR' ? 3 : 1;

  return (
    <div className="operator-page operator-exit">
      <header className="operator-heading">
        <div>
          <h1>{recovery ? 'Periksa pembayaran' : 'Kendaraan keluar'}</h1>
          {!recovery && <p className="operator-intro">Temukan tiket dan verifikasi kendaraan sebelum menerima tunai.</p>}
        </div>
        <RoleArt scene="departure" className="departure-art" />
      </header>
      <DepartureSteps current={stage} historical={stage === 3} />
      {recovery ? (
        <section className="operator-sheet operator-single" aria-busy={busy}>
          <p>Cek status tiket sebelum mengulang penyimpanan. Tunai yang sudah diterima <strong>{formatRupiah(pending.body.cash_received)}</strong>.</p>
          <dl>
            <dt className="text-meta">{pendingReference.label}</dt>
            <dd className="type-code">{pendingReference.value}</dd>
          </dl>
          {notice}
          <Button variant="primary" disabled={busy} onClick={checkPayment}>
            {busy ? 'Memeriksa…' : 'Periksa status tiket'}
          </Button>
        </section>
      ) : !ticket ? (
        <>
          <form className="operator-sheet exit-search" onSubmit={submitLookup} aria-busy={busy} noValidate>
            <div className="exit-search-modes" role="group" aria-label="Metode pencarian">
              <Button aria-pressed={lookupMode === 'ticket'} onClick={() => switchLookup('ticket')} disabled={busy}>
                Kode atau UUID
              </Button>
              <Button aria-pressed={lookupMode === 'plate'} onClick={() => switchLookup('plate')} disabled={busy}>
                Nomor plat
              </Button>
            </div>
            <div className="exit-search-controls">
              <Field label={lookupMode === 'plate' ? 'Nomor plat' : 'Kode atau UUID tiket'} error={lookupError?.text}>
                <input required value={lookup} ref={lookupInput} onChange={event => {
                  setLookup(event.target.value);
                  setLookupError(null);
                  setMessage(null);
                  setHistory(null);
                }} className="type-code" spellCheck={false} autoComplete="off" autoCapitalize="characters"
                  enterKeyHint="search" placeholder={lookupMode === 'plate' ? 'B 1234 CD' : 'A-01'}
                  maxLength={48} disabled={busy} aria-describedby="exit-search-hint" />
              </Field>
              <div className="row-actions exit-search-actions">
                <Button className="operator-action" type="submit" variant="primary" disabled={busy}>
                  <Search size={18} aria-hidden="true" /> {busy ? 'Mencari…' : 'Cari tiket'}
                </Button>
                {lookupMode === 'ticket' && <Button disabled={busy} onClick={showHistory}>Lihat riwayat kode</Button>}
              </div>
            </div>
            <p id="exit-search-hint" className="text-meta">
              {lookupMode === 'plate' ? 'Pencarian plat hanya menampilkan tiket aktif.' :
                'Kode mencari tiket aktif. Buka riwayat kode atau gunakan UUID untuk memilih transaksi lama.'}
            </p>
            {notice}
          </form>
          {history && <TicketHistory key={history.revision} api={api} code={history.code} busy={busy}
            chooseClosedLabel="Pilih struk" onChoose={async row => {
              if (busy) return;
              setBusy(true);
              setMessage(null);
              try {
                await selectTicket(row, true);
              } finally {
                setBusy(false);
              }
            }} />}
        </>
      ) : (
        <>
          <div className="exit-selection">
            <p><Search size={18} aria-hidden="true" /> Tiket terpilih</p>
            {!quote && !pending && <Button onClick={startOver} disabled={busy}>Cari tiket lain</Button>}
          </div>
          <div className="operator-columns exit-columns">
            <section className="operator-sheet exit-ticket" aria-labelledby="exit-ticket-title">
              <TicketDetails ticket={ticket} />
              {ticket.status === 'MASUK' && (quote ? (
                <p className="exit-verified" role="status">
                  <CircleCheck size={19} aria-hidden="true" /> Kendaraan terverifikasi
                </p>
              ) : (
                <form className="exit-verification form-stack" onSubmit={verifyPlate} aria-busy={busy} noValidate>
                  <h3>Verifikasi kendaraan</h3>
                  {notice}
                  {compareEntry && (
                    <label className="entry-time-check">
                      <input type="checkbox" ref={entryCheck} checked={entryConfirmed} disabled={busy}
                        onChange={event => { setEntryConfirmed(event.target.checked); setMessage(null); }} />
                      <span>Waktu masuk <strong className="type-code">{formatDateTime(ticket.entry_at)}</strong> dan ID transaksi
                        {' '}<strong className="type-code">#{ticket.id}</strong> cocok dengan tiket cetak.</span>
                    </label>
                  )}
                  <Field label="Nomor plat kendaraan fisik" hint="Cocokkan plat kendaraan di depan Anda dengan tiket." error={plateError?.text}>
                    <input required value={plate} ref={plateInput} onChange={event => {
                      setPlate(event.target.value);
                      setPlateError(null);
                    }}
                      maxLength={32} className="type-code" spellCheck={false} autoComplete="off" autoCapitalize="characters"
                      enterKeyHint="go" disabled={busy} />
                  </Field>
                  <Button className="operator-action" type="submit" variant="primary" disabled={busy || (compareEntry && !entryConfirmed)}>
                    {busy ? 'Memeriksa…' : 'Hitung biaya parkir'} <ArrowRight size={18} aria-hidden="true" />
                  </Button>
                </form>
              ))}
            </section>

            {ticket.status === 'KELUAR' ? (
              <section className="operator-ink on-asphalt" aria-labelledby="closed-ticket-title">
                <h2 id="closed-ticket-title">Struk transaksi</h2>
                {notice}
                <Button className="operator-action" variant="primary" onClick={retryReceipt} disabled={busy}>
                  {busy ? 'Memuat…' : 'Ambil struk'} <Printer size={18} aria-hidden="true" />
                </Button>
              </section>
            ) : (
              <section className="operator-ink on-asphalt exit-payment" aria-labelledby="payment-title">
                <div className="exit-payment-total">
                  <h2 id="payment-title" className="operator-label">Total tagihan</h2>
                  <p className="operator-number">{quote ? formatRupiah(quote.fee) : '—'}</p>
                </div>
                {quote ? (
                  <>
                    <dl className="payment-facts">
                      {/* Tampilkan durasi dan jam ditagih dari estimasi yang disimpan. #durasi */}
                      <div><dt>Durasi parkir</dt><dd className="type-code">{formatDuration(quote.duration_seconds)}</dd></div>
                      <div><dt>Tarif saat masuk</dt><dd className="type-code">{formatRupiah(ticket.hourly_rate)}/jam</dd></div>
                      <div><dt>Jam ditagih</dt><dd className="type-code">{quote.billed_hours} jam</dd></div>
                    </dl>
                    <form className="exit-tender form-stack" onSubmit={submitPayment} aria-busy={busy} noValidate>
                      <Field label="Tunai diterima (rupiah)" hint="Masukkan jumlah tanpa pemisah." error={cashError}>
                        <input required value={cash} ref={cashInput} onChange={event => setCash(event.target.value)}
                          className="type-code" inputMode="numeric" enterKeyHint="done" autoComplete="off" disabled={busy} />
                      </Field>
                      <div className="payment-balance" data-short={short} role="status" aria-atomic="true">
                        <span>{short ? 'Kekurangan' : 'Kembalian'}</span>
                        <strong className="type-code">{balance === null ? '—' : formatRupiah(short ? -balance : balance)}</strong>
                      </div>
                      {notice}
                      <Button className="operator-action operator-primary" type="submit" variant="primary"
                        disabled={busy || !tender.ready} aria-busy={operationInProgress === 'saving'}>
                        {operationInProgress === 'saving' ? <>Menyimpan pembayaran… <LoadingIndicator /></> :
                          <>Konfirmasi pembayaran <ArrowRight size={20} aria-hidden="true" /></>}
                      </Button>
                      <div className="payment-cancel">
                        <Button className="operator-ink-secondary" onClick={cancelQuote} disabled={busy || cancellationBlocked}
                          aria-busy={operationInProgress === 'canceling'} aria-describedby={cancelHint ? 'cancel-estimate-hint' : undefined}>
                          {operationInProgress === 'canceling' ? 'Membatalkan estimasi…' : 'Batalkan estimasi'}
                        </Button>
                        {cancelHint && <p id="cancel-estimate-hint" className="text-meta">{cancelHint}</p>}
                      </div>
                    </form>
                  </>
                ) : <p className="text-meta">Verifikasi kendaraan untuk menghitung biaya parkir.</p>}
              </section>
            )}
          </div>
        </>
      )}
    </div>
  );
}
