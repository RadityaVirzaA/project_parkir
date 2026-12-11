import { useEffect, useId, useRef, useState } from 'react';
import { listTicketHistory } from '../lib/parking-flow.js';
import TransactionList from './TransactionList.jsx';
import { Button, Notice } from './ui.jsx';

export default function TicketHistory({ api, code, onChoose, chooseClosedLabel, busy }) {
  const [request, setRequest] = useState({ page: 1 });
  const [state, setState] = useState({ status: 'loading' });
  const heading = useRef(null);
  const titleId = useId();

  useEffect(() => {
    heading.current?.focus();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    // Ambil satu halaman riwayat transaksi untuk kode yang dipilih. #riwayat-tiket #pencarian-tiket
    listTicketHistory(api, code, request.page, controller.signal).then(
      report => {
        if (!controller.signal.aborted) setState({ status: 'ready', report });
      },
      () => {
        if (!controller.signal.aborted) setState({ status: 'failed' });
      }
    );
    return () => controller.abort();
  }, [api, code, request]);

  function load(page) {
    if (busy) return;
    setState({ status: 'loading' });
    setRequest({ page });
    heading.current?.focus();
  }

  const { report } = state;
  // Hitung jumlah halaman dari total transaksi dan batas per halaman. #paginasi
  const pages = report ? Math.ceil(report.count / report.limit) : 0;

  return (
    <section className="transaction-history" aria-labelledby={titleId}>
      <h2 id={titleId} ref={heading} tabIndex={-1}>Riwayat kode <span className="type-code">{code}</span></h2>
      {state.status === 'loading' && <Notice>Memuat riwayat kode tiket…</Notice>}
      {state.status === 'failed' && (
        <div className="form-stack">
          <Notice tone="error">Riwayat kode gagal dimuat.</Notice>
          <Button onClick={() => load(request.page)} disabled={busy}>Coba lagi</Button>
        </div>
      )}
      {report && (
        <>
          {report.data.length > 0 ? <TransactionList rows={report.data} onChoose={onChoose}
            busy={busy} chooseClosedLabel={chooseClosedLabel} /> :
            <Notice>Belum ada transaksi untuk kode ini.</Notice>}
          {pages > 1 && (
            <nav className="page-pagination" aria-label="Halaman riwayat kode">
              <Button onClick={() => load(report.page - 1)} disabled={busy || report.page <= 1}>Sebelumnya</Button>
              <span className="text-meta" role="status">Halaman {report.page} dari {pages}</span>
              <Button onClick={() => load(report.page + 1)} disabled={busy || report.page >= pages}>Berikutnya</Button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
