import { formatDateTime, formatDuration, formatRupiah, formatVehicleType } from '../lib/format.js';
import { ticketReference } from '../lib/parking.js';
import { Wordmark } from './ui.jsx';
import './ticket-paper.css';

export default function TicketPaper({ ticket, receipt = false }) {
  const reference = ticketReference(ticket);
  // Siapkan data kendaraan, area, dan waktu masuk untuk kedua dokumen. #cetak-tiket #cetak-struk
  const rows = [
    ['Kendaraan', formatVehicleType(ticket.vehicle_type)],
    ['Area parkir', ticket.area_name],
    ['Waktu masuk', formatDateTime(ticket.entry_at)]
  ];
  // Tambahkan rincian pembayaran untuk struk atau tarif per jam untuk tiket. #cetak-struk
  if (receipt) {
    rows.push(
      ['Waktu keluar', formatDateTime(ticket.exit_at)],
      ['Durasi', formatDuration(ticket.duration_seconds)],
      ['Jam ditagih', `${ticket.billed_hours} jam`],
      ['Biaya parkir', formatRupiah(ticket.fee)],
      ['Tunai diterima', formatRupiah(ticket.cash_received)],
      ['Kembalian', formatRupiah(ticket.change_due)]
    );
  } else {
    rows.push(['Tarif per jam', formatRupiah(ticket.hourly_rate)]);
  }

  return (
    <article className="ticket-paper print-record" aria-label={receipt ? 'Struk parkir' : 'Tiket masuk'}>
      <header className="ticket-paper-head">
        <Wordmark as="p" />
        <p>{receipt ? 'Struk parkir' : 'Tiket masuk'}</p>
      </header>
      <dl className="ticket-paper-data">
        <div className="ticket-paper-code">
          <dt>{reference.label === 'Tiket lama' ? 'ID transaksi' : reference.label}</dt>
          <dd className="type-code">{reference.value}</dd>
        </div>
        <div className="ticket-paper-plate">
          <dt>Nomor plat</dt>
          <dd className="type-code">{ticket.plate}</dd>
        </div>
        {/* Render setiap label dan nilai sebagai satu baris pada dokumen. #komponen */}
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className="numeric">{value}</dd>
          </div>
        ))}
        {reference.label === 'Kode tiket' && (
          <div className="ticket-paper-id">
            <dt>ID transaksi</dt>
            <dd className="type-code">#{ticket.id}</dd>
          </div>
        )}
      </dl>
      {!receipt && reference.label === 'Tiket lama' &&
        <p className="ticket-paper-note text-meta">Untuk keluar, petugas dapat mencari dengan nomor plat.</p>}
    </article>
  );
}
