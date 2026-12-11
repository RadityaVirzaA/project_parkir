import { randomUUID } from 'node:crypto';
import { AppError, audit, pagination, positiveInt, requireValue, textValue, tokenHash, transaction } from './core.js';
import { allocateTicketCode, parkingHistory, shortTicketCode } from './tickets.js';

export const vehicleType = value => textValue(value, 'vehicle_type', 40).toLowerCase();
export function plateNumber(value) {
  // #plat Hapus spasi, cek 3–12 huruf atau angka, lalu simpan dalam huruf kapital.
  const input = textValue(value, 'plate', 100).replace(/\s/g, '');
  requireValue(/^[a-z0-9]{3,12}$/i.test(input), 'Plat harus 3–12 huruf atau angka');
  return input.toUpperCase();
}

export function calculateFee(entryAt, quotedAt, hourlyRate) {
  // #hitung-biaya Hitung selisih waktu dan bulatkan jam tagihan ke atas, minimal satu jam.
  const elapsed = Math.max(0, quotedAt - entryAt);
  const billed_hours = Math.max(1, Math.ceil(elapsed / 3600000));
  return { duration_seconds: Math.floor(elapsed / 1000), billed_hours, fee: billed_hours * hourlyRate };
}

export async function one(db, sql, params) {
  // execute mengikat nilai pada placeholder SQL. Ambil satu baris pertama jika ada.
  const [rows] = await db.execute(sql, params);
  return rows[0];
}

const conflict = (code, message) => new AppError(409, code, message);
const ticketColumns = 'id,ticket,ticket_code,plate,vehicle_type,area_id,area_name,entry_at,hourly_rate,status,quoted_at,exit_at,duration_seconds,billed_hours,fee,cash_received,change_due';

function idempotent(pool, req, operation, payload, write) {
  // #idempotency Bedakan request menurut akun, operasi, dan kunci. Hash mewakili isi request yang sudah dinormalisasi.
  const key = req.get('Idempotency-Key');
  requireValue(typeof key === 'string' && /^[\w-]{8,100}$/.test(key), 'Idempotency-Key tidak valid');
  const hash = tokenHash(JSON.stringify(payload));
  const identity = [req.user.id, operation, key];
  return transaction(pool, async connection => {
    // Buat atau kunci catatan request agar dua request dengan identitas sama diproses bergiliran.
    await connection.execute(
      'INSERT INTO parking_requests (user_id,operation,request_key,payload_hash) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE request_key=request_key',
      [...identity, hash]
    );
    const request = await one(connection,
      'SELECT payload_hash,result FROM parking_requests WHERE user_id=? AND operation=? AND request_key=? FOR UPDATE', identity);
    // Kunci yang sama harus memakai isi yang sama. Jika hasil tersimpan, kembalikan hasil itu.
    if (request.payload_hash !== hash) throw conflict('IDEMPOTENCY_CONFLICT', 'Kunci sudah digunakan untuk input lain');
    if (request.result !== null) {
      const result = typeof request.result === 'string' ? JSON.parse(request.result) : request.result;
      return { ticket_code: null, ...result };
    }
    // Simpan hasil bersama perubahan bisnis agar retry bisa memakai hasil dari commit yang sama.
    const result = await write(connection);
    await connection.execute('UPDATE parking_requests SET result=? WHERE user_id=? AND operation=? AND request_key=?',
      [JSON.stringify(result), ...identity]);
    return result;
  });
}

async function lockedTicket(connection, id) {
  // #tiket-terkunci Kunci transaksi sesuai ID dan pastikan kendaraan masih berstatus MASUK.
  const ticket = await one(connection, 'SELECT * FROM parking_transactions WHERE id=? FOR UPDATE', [id]);
  if (!ticket) throw new AppError(404, 'NOT_FOUND', 'Tiket tidak ditemukan');
  if (ticket.status !== 'MASUK') throw conflict('ALREADY_EXITED', 'Kendaraan sudah keluar. Ambil struk transaksi ini');
  return ticket;
}

function quoteId(value) {
  requireValue(typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value), 'quote_id tidak valid');
  return value;
}

export function registerParking(app, pool, allow) {
  const entrance = allow('petugas_masuk');
  const exit = allow('petugas_keluar');
  const operators = allow('petugas_masuk', 'petugas_keluar');

  app.get('/api/parkir/jenis', entrance, async (req, res) => {
    const [rows] = await pool.query('SELECT vehicle_type FROM rates WHERE active=1 ORDER BY vehicle_type');
    res.json({ data: rows });
  });

  app.post('/api/parkir/masuk', entrance, async (req, res) => {
    // #kendaraan-masuk Validasi plat, jenis, dan area sebelum menulis data.
    const plate = plateNumber(req.body?.plate);
    const type = vehicleType(req.body?.vehicle_type);
    const areaId = positiveInt(req.body?.area_id, 'area_id');
    const data = await idempotent(pool, req, 'entry', [plate, type, areaId], async connection => {
      // Pastikan tarif aktif dan tahan perubahan tarif saat nominalnya disalin ke tiket.
      const rate = await one(connection, 'SELECT hourly_rate FROM rates WHERE vehicle_type=? AND active=1 LOCK IN SHARE MODE', [type]);
      if (!rate) throw conflict('RATE_UNAVAILABLE', 'Tarif aktif untuk jenis kendaraan tidak tersedia');
      // Daftarkan plat baru bila perlu dan kunci kendaraan serta area untuk mencegah benturan.
      await connection.execute('INSERT INTO vehicles (plate,vehicle_type) VALUES (?,?) ON DUPLICATE KEY UPDATE plate=plate', [plate, type]);
      const vehicle = await one(connection, 'SELECT id,vehicle_type FROM vehicles WHERE plate=? FOR UPDATE', [plate]);
      const area = await one(connection, 'SELECT id,name,active,capacity,occupied,ticket_prefix,vehicle_type FROM parking_areas WHERE id=? FOR UPDATE', [areaId]);
      // First consistent read follows the area lock. Checkout takes the same area lock before releasing a code.
      // Tolak plat yang masih parkir, jenis yang tidak cocok, atau area yang sudah nonaktif.
      const active = await one(connection, 'SELECT id FROM parking_transactions WHERE active_vehicle_id=?', [vehicle.id]);
      if (active) throw conflict('ALREADY_PARKED', 'Kendaraan masih parkir');
      if (vehicle.vehicle_type !== type) throw conflict('VEHICLE_TYPE_MISMATCH', 'Jenis kendaraan berbeda dari data yang tercatat');
      if (!area?.active) throw conflict('AREA_UNAVAILABLE', 'Area parkir tidak tersedia');
      if (area.vehicle_type !== type) throw conflict('AREA_TYPE_MISMATCH', 'Area parkir tidak sesuai dengan jenis kendaraan');

      // Buat UUID kunjungan dan pilih nomor kode yang masih tersedia di area yang dikunci.
      const ticket = randomUUID();
      const code = await allocateTicketCode(connection, area);
      const [insert] = await connection.execute(
        'INSERT INTO parking_transactions (ticket,ticket_code,vehicle_id,plate,vehicle_type,area_id,area_name,entry_by,entry_at,hourly_rate) VALUES (?,?,?,?,?,?,?,?,UTC_TIMESTAMP(3),?)',
        [ticket, code, vehicle.id, plate, type, areaId, area.name, req.user.id, rate.hourly_rate]
      );
      // Tambah keterisian, catat pelaku, lalu baca kembali tiket untuk respons.
      await connection.execute('UPDATE parking_areas SET occupied=occupied+1 WHERE id=?', [areaId]);
      await audit(connection, req.user.id, 'PARKING_ENTRY', insert.insertId, { plate, vehicle_type: type, area_id: areaId, ticket_code: code });
      return one(connection, 'SELECT '+ticketColumns+' FROM parking_transactions WHERE id=?', [insert.insertId]);
    });
    res.status(201).json({ data });
  });

  app.get('/api/parkir/cari', exit, async (req, res) => {
    // #cari-tiket Cari transaksi aktif dengan tepat satu pilihan, yaitu plat atau kode tiket.
    const { code, plate } = req.query;
    requireValue((code === undefined) !== (plate === undefined), 'Pilih satu kode tiket atau plat');
    const data = code === undefined
      ? await one(pool, 'SELECT '+ticketColumns+" FROM parking_transactions WHERE plate=? AND status='MASUK'", [plateNumber(plate)])
      : await one(pool, 'SELECT '+ticketColumns+' FROM parking_transactions WHERE active_ticket_code=?', [shortTicketCode(code)]);
    if (!data) throw new AppError(404, 'ACTIVE_TICKET_NOT_FOUND', 'Transaksi parkir aktif tidak ditemukan');
    res.json({ data });
  });

  app.get('/api/parkir/riwayat-tiket', operators, async (req, res) => {
    // Riwayat bisa berisi beberapa kunjungan dengan kode pendek yang sama.
    res.json(await parkingHistory(pool, {
      columns: ticketColumns, conditions: ['ticket_code=?'], params: [shortTicketCode(req.query.code)], ...pagination(req.query)
    }));
  });

  app.get('/api/parkir/tiket/:ticket', operators, async (req, res) => {
    // UUID pada kolom ticket mengarah ke satu kunjungan, termasuk kunjungan yang sudah selesai.
    const data = await one(pool, 'SELECT '+ticketColumns+' FROM parking_transactions WHERE ticket=?', [req.params.ticket]);
    if (!data) throw new AppError(404, 'NOT_FOUND', 'Tiket tidak ditemukan');
    res.json({ data });
  });

  app.post('/api/parkir/:id/estimasi-keluar', exit, async (req, res) => {
    const id = positiveInt(Number(req.params.id), 'id');
    const plate = plateNumber(req.body?.plate);
    const expectedEntry = req.body?.entry_at;
    if (expectedEntry !== undefined) {
      requireValue(typeof expectedEntry === 'string' && Number.isFinite(Date.parse(expectedEntry)), 'Waktu masuk tidak valid');
    }
    const data = await transaction(pool, async connection => {
      // #estimasi-keluar Cocokkan plat dan waktu masuk bila dikirim dengan tiket yang telah dikunci.
      const ticket = await lockedTicket(connection, id);
      if (plate !== ticket.plate) throw conflict('PLATE_MISMATCH', 'Plat tidak cocok dengan tiket');
      if (expectedEntry !== undefined && Date.parse(expectedEntry) !== +ticket.entry_at) {
        throw conflict('ENTRY_TIME_MISMATCH', 'Waktu masuk berbeda. Periksa waktu yang tercetak pada tiket');
      }
      // Buat estimasi satu kali dengan waktu MySQL dan tarif yang disalin saat masuk.
      if (!ticket.quote_id) {
        const clock = await one(connection, 'SELECT UTC_TIMESTAMP(3) AS now_at', []);
        ticket.quote_id = randomUUID();
        ticket.quoted_at = clock.now_at;
        Object.assign(ticket, calculateFee(ticket.entry_at, ticket.quoted_at, ticket.hourly_rate));
        await connection.execute('UPDATE parking_transactions SET quote_id=?,quoted_at=?,duration_seconds=?,billed_hours=?,fee=? WHERE id=?',
          [ticket.quote_id, ticket.quoted_at, ticket.duration_seconds, ticket.billed_hours, ticket.fee, id]);
      }
      return { quote_id: ticket.quote_id, quoted_at: ticket.quoted_at,
        duration_seconds: Number(ticket.duration_seconds), billed_hours: ticket.billed_hours, fee: Number(ticket.fee) };
    });
    res.json({ data });
  });

  app.delete('/api/parkir/:id/estimasi-keluar/:quote', exit, async (req, res) => {
    const id = positiveInt(Number(req.params.id), 'id');
    const quote = quoteId(req.params.quote);
    await transaction(pool, async connection => {
      const ticket = await lockedTicket(connection, id);
      if (ticket.quote_id === null) return;
      if (ticket.quote_id !== quote) throw conflict('QUOTE_CHANGED', 'Estimasi sudah berubah');
      // Kosongkan estimasi yang cocok agar biaya dapat dihitung ulang tanpa menutup parkir.
      await connection.execute('UPDATE parking_transactions SET quote_id=NULL,quoted_at=NULL,duration_seconds=NULL,billed_hours=NULL,fee=NULL WHERE id=?', [id]);
    });
    res.sendStatus(204);
  });

  app.post('/api/parkir/:id/keluar', exit, async (req, res) => {
    // #pembayaran Validasi ID transaksi, UUID estimasi, dan jumlah uang tunai.
    const id = positiveInt(Number(req.params.id), 'id');
    const quote = quoteId(req.body?.quote_id);
    const cash = req.body?.cash_received;
    requireValue(Number.isSafeInteger(cash) && cash >= 0, 'cash_received harus bilangan bulat nonnegatif');
    const data = await idempotent(pool, req, 'exit', [id, quote, cash], async connection => {
      // Kunci tiket dan periksa estimasi serta kecukupan uang sebelum menyimpan pembayaran.
      const ticket = await lockedTicket(connection, id);
      if (ticket.quote_id !== quote) throw conflict('QUOTE_CHANGED', 'Estimasi sudah dibatalkan atau berubah');
      const fee = Number(ticket.fee);
      if (cash < fee) throw conflict('INSUFFICIENT_CASH', 'Uang tunai kurang dari biaya parkir');

      // Kurangi keterisian area. Jika jumlahnya tidak konsisten, batalkan seluruh transaksi.
      const [area] = await connection.execute('UPDATE parking_areas SET occupied=occupied-1 WHERE id=? AND occupied>0', [ticket.area_id]);
      if (area.affectedRows !== 1) throw new Error('Keterisian area tidak konsisten');
      // Simpan waktu keluar, petugas, uang tunai, dan kembalian. Status KELUAR membebaskan kode aktif.
      await connection.execute(
        "UPDATE parking_transactions SET status='KELUAR',exit_at=UTC_TIMESTAMP(3),exit_by=?,cash_received=?,change_due=? WHERE id=?",
        [req.user.id, cash, cash - fee, id]
      );
      // Tulis log dan baca data pembayaran. Hasil baru dikirim setelah commit.
      await audit(connection, req.user.id, 'PARKING_EXIT', id, { fee, cash_received: cash, change_due: cash - fee, ticket_code: ticket.ticket_code });
      return one(connection, 'SELECT '+ticketColumns+' FROM parking_transactions WHERE id=?', [id]);
    });
    res.json({ data });
  });

  app.get('/api/parkir/:id/struk', exit, async (req, res) => {
    // #struk Baca transaksi yang sama berdasarkan ID dan izinkan struk jika pembayaran tersimpan.
    const id = positiveInt(Number(req.params.id), 'id');
    const data = await one(pool, 'SELECT '+ticketColumns+' FROM parking_transactions WHERE id=?', [id]);
    if (!data) throw new AppError(404, 'NOT_FOUND', 'Tiket tidak ditemukan');
    if (data.status !== 'KELUAR') throw conflict('NOT_PAID', 'Struk tersedia setelah pembayaran tersimpan');
    res.json({ data });
  });
}
