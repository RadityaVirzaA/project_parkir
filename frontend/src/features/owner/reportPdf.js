import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { formatDateTime, formatRupiah, formatVehicleType } from '../../lib/format.js';
import { ticketReference } from '../../lib/parking.js';

export function createReportPdf(report, rows) {
  const doc = new jsPDF({ orientation: 'landscape', format: 'a4' });
  const title = 'Laporan Pendapatan Parkir RUANG';
  doc.setProperties({ title });
  doc.setFontSize(19);
  doc.text(title, 14, 18);
  doc.setFontSize(11);
  doc.text([
    `Periode (WIB): ${report.mulai} sampai ${report.akhir}`,
    `Jumlah transaksi: ${new Intl.NumberFormat('id-ID').format(report.count)}`,
    `Total pendapatan: ${formatRupiah(report.total_revenue)}`
  ], 14, 26);

  if (rows.length === 0) doc.text('Belum ada transaksi pada periode ini.', 14, 46);
  else autoTable(doc, {
    startY: 44,
    margin: { top: 14, right: 14, bottom: 17, left: 14 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    head: [['No.', 'Tiket', 'Plat', 'Jenis', 'Area', 'Waktu masuk (WIB)', 'Waktu keluar (WIB)', 'Biaya']],
    body: rows.map((row, index) => [
      String(index + 1), ticketReference(row).value, row.plate, formatVehicleType(row.vehicle_type),
      row.area_name, formatDateTime(row.entry_at), formatDateTime(row.exit_at), formatRupiah(row.fee)
    ]),
    styles: { fontSize: 9, overflow: 'linebreak' },
    columnStyles: { 0: { halign: 'right' }, 7: { halign: 'right' } }
  });

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFontSize(9);
    doc.text(`Halaman ${page} dari ${pages}`, 283, 201, { align: 'right' });
  }
  return doc;
}
