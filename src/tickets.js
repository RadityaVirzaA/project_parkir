import { AppError, requireValue, textValue, transaction } from './core.js';

export const maxTicketNumber = 99;

export function shortTicketCode(value) {
  const code = textValue(value, 'code', 11);
  // #kode-tiket Kode pendek memiliki prefiks huruf dan nomor 01–99.
  requireValue(/^[A-Za-z]{1,8}-(?:0[1-9]|[1-9][0-9])$/.test(code), 'Kode tiket harus berisi prefiks dan dua digit 01–99');
  return code.toUpperCase();
}

function fallbackPrefix(id) {
  // Ubah ID area menjadi rangkaian huruf untuk membentuk prefiks cadangan.
  let number = Number(id);
  let letters = '';
  while (number > 0) {
    number--;
    letters = String.fromCharCode(65 + number % 26) + letters;
    number = Math.floor(number / 26);
  }
  return 'X' + letters;
}

export async function assignAreaPrefix(connection, id, name) {
  // Coba pakai huruf dari nama area. Jika sudah dipakai, pilih prefiks cadangan berdasarkan ID.
  const preferred = /^(?:AREA\s+)?([A-Z])$/i.exec(name)?.[1].toUpperCase();
  if (preferred) {
    try {
      await connection.execute('UPDATE parking_areas SET ticket_prefix=? WHERE id=?', [preferred, id]);
      return preferred;
    } catch (error) {
      if (error.code !== 'ER_DUP_ENTRY') throw error;
    }
  }
  const prefix = fallbackPrefix(id);
  await connection.execute('UPDATE parking_areas SET ticket_prefix=? WHERE id=?', [prefix, id]);
  return prefix;
}

export async function allocateTicketCode(connection, area) {
  // #alokasi-kode Periksa batas kode dua digit dan kapasitas sebelum mencari nomor kosong.
  if (area.capacity > maxTicketNumber) {
    throw new AppError(409, 'AREA_CAPACITY_UNSUPPORTED', 'Kapasitas area melebihi batas 99 untuk kode tiket');
  }
  if (area.occupied >= area.capacity) throw new AppError(409, 'AREA_FULL', 'Area parkir penuh');
  const prefix = area.ticket_prefix ?? await assignAreaPrefix(connection, area.id, area.name);
  // Kumpulkan kode kunjungan aktif di area itu. Pilih angka kosong pertama dari 01 sampai kapasitas.
  const [rows] = await connection.execute(
    "SELECT ticket_code FROM parking_transactions WHERE area_id=? AND status='MASUK' AND ticket_code IS NOT NULL", [area.id]
  );
  const unavailable = new Set(rows.map(row => row.ticket_code));
  for (let number = 1; number <= area.capacity; number++) {
    const code = prefix + '-' + String(number).padStart(2, '0');
    if (!unavailable.has(code)) return code;
  }
  throw new AppError(409, 'AREA_FULL', 'Kode tiket untuk area parkir ini penuh');
}

export function parkingHistory(pool, { columns, conditions, params, page, limit, offset }) {
  // #riwayat Pakai filter yang sama untuk menghitung jumlah hasil dan mengambil satu halaman.
  const selection = ' FROM parking_transactions' + (conditions.length ? ' WHERE ' + conditions.join(' AND ') : '');
  return transaction(pool, async connection => {
    const [[summary]] = await connection.execute('SELECT COUNT(*) AS count' + selection, params);
    const [data] = await connection.execute(
      'SELECT ' + columns + selection + ' ORDER BY entry_at DESC,id DESC LIMIT ? OFFSET ?', [...params, limit, offset]
    );
    return { data, count: Number(summary.count), page, limit };
  });
}
