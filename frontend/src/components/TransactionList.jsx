import { formatDateTime, formatRupiah, formatVehicleType } from '../lib/format.js';
import { ticketReference } from '../lib/parking.js';
import { Button, StatusLabel } from './ui.jsx';
import './transaction-list.css';

export default function TransactionList({ rows, onChoose, chooseClosedLabel = 'Pilih tiket', busy = false }) {
  return (
    <ul className="transaction-list" role="list">
      {rows.map(row => {
        const reference = ticketReference(row);
        const closed = row.status === 'KELUAR';
        const action = closed ? chooseClosedLabel : 'Pilih tiket';
        return (
          <li key={row.id} className="transaction-row" data-selectable={Boolean(onChoose)}>
            <div className="transaction-identity">
              <strong className="type-code">{row.plate}</strong>
              <span className="transaction-reference text-meta">
                <b className="type-code">{reference.value}</b>
                <span>{reference.label === 'Tiket lama' ? reference.label : `#${row.id}`}</span>
              </span>
              <StatusLabel tone={closed ? 'success' : 'neutral'}>{closed ? 'Selesai' : 'Sedang parkir'}</StatusLabel>
            </div>
            <dl className="transaction-fields">
              <div>
                <dt>Waktu masuk</dt>
                <dd><time dateTime={row.entry_at}>{formatDateTime(row.entry_at)}</time></dd>
              </div>
              <div>
                <dt>Waktu keluar</dt>
                <dd>{row.exit_at ? <time dateTime={row.exit_at}>{formatDateTime(row.exit_at)}</time> : '—'}</dd>
              </div>
              {!onChoose && <>
                <div><dt>Area parkir</dt><dd>{row.area_name}</dd></div>
                <div><dt>Jenis kendaraan</dt><dd>{formatVehicleType(row.vehicle_type)}</dd></div>
                <div>
                  <dt>{closed ? 'Biaya parkir' : 'Estimasi biaya'}</dt>
                  <dd className="numeric">{formatRupiah(row.fee)}</dd>
                </div>
              </>}
            </dl>
            {onChoose && (
              <Button disabled={busy} onClick={() => onChoose(row)}
                aria-label={`${action} ${row.plate}, transaksi ${row.id}`}>{action}</Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
