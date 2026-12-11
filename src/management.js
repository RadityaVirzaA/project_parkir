import { AppError, audit, pagination, positiveInt, requireValue, transaction } from './core.js';
import { one, plateNumber, vehicleType } from './parking.js';
import { parkingHistory, shortTicketCode } from './tickets.js';

export async function requireActiveRate(connection, type) {
  if (!await one(connection, 'SELECT vehicle_type FROM rates WHERE vehicle_type=? AND active=1 LOCK IN SHARE MODE', [type])) {
    // Kunci bersama tarif aktif agar tarif tetap tersedia saat data kendaraan disimpan.
    throw new AppError(409, 'RATE_UNAVAILABLE', 'Jenis kendaraan aktif tidak tersedia');
  }
}

const wibCalendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta', calendar: 'iso8601', numberingSystem: 'latn',
  year: 'numeric', month: '2-digit', day: '2-digit'
});

export function todayWib(now = new Date()) {
  const parts = Object.fromEntries(wibCalendar.formatToParts(now).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function reportRange(start, end, now = new Date()) {
  function midnight(value) {
    // #tanggal-wib Validasi tanggal kalender lalu ubah tengah malam WIB menjadi waktu UTC.
    requireValue(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value), 'Tanggal harus YYYY-MM-DD');
    const utc = new Date(value + 'T00:00:00.000Z');
    requireValue(Number.isFinite(+utc) && utc.toISOString().slice(0, 10) === value &&
      value >= '1001-01-01' && value <= '9999-12-30', 'Tanggal tidak valid');
    return new Date(+utc - 7 * 3600000);
  }
  const from = midnight(start);
  const last = midnight(end);
  const today = todayWib(now);
  requireValue(start <= today && end <= today, 'Tanggal tidak boleh melewati hari ini (WIB)');
  requireValue(last >= from, 'akhir harus sama atau setelah mulai');
  // Batas akhir adalah tengah malam hari berikutnya agar tanggal akhir ikut dihitung.
  return [from, new Date(+last + 86400000)];
}

export function registerManagement(app, pool, allow) {
  app.get('/api/admin/tarif', async (req, res) => {
    const [rows] = await pool.query('SELECT vehicle_type,hourly_rate,active FROM rates ORDER BY vehicle_type');
    res.json({ data: rows });
  });

  app.post('/api/admin/tarif', async (req, res) => {
    const type = vehicleType(req.body?.vehicle_type);
    const rate = positiveInt(req.body?.hourly_rate, 'hourly_rate');
    // #crud-tarif Simpan tarif dan log pembuatannya dalam satu transaksi.
    await transaction(pool, async connection => {
      await connection.execute('INSERT INTO rates (vehicle_type,hourly_rate) VALUES (?,?)', [type, rate]);
      await audit(connection, req.user.id, 'RATE_CREATE', type, { hourly_rate: rate });
    });
    res.status(201).json({ data: { vehicle_type: type, hourly_rate: rate, active: true } });
  });

  app.patch('/api/admin/tarif/:type', async (req, res) => {
    const type = vehicleType(req.params.type);
    const rate = positiveInt(req.body?.hourly_rate, 'hourly_rate');
    const active = req.body?.active;
    requireValue(typeof active === 'boolean', 'active harus boolean');
    await transaction(pool, async connection => {
      // Kunci tarif sebelum memperbarui nominal atau statusnya.
      const row = await one(connection, 'SELECT vehicle_type FROM rates WHERE vehicle_type=? FOR UPDATE', [type]);
      if (!row) throw new AppError(404, 'NOT_FOUND', 'Tarif tidak ditemukan');
      await connection.execute('UPDATE rates SET hourly_rate=?,active=? WHERE vehicle_type=?', [rate, active, type]);
      await audit(connection, req.user.id, 'RATE_UPDATE', type, { hourly_rate: rate, active });
    });
    res.json({ data: { vehicle_type: type, hourly_rate: rate, active } });
  });

  app.delete('/api/admin/tarif/:type', async (req, res) => {
    const type = vehicleType(req.params.type);
    await transaction(pool, async connection => {
      const rate = await one(connection, 'SELECT hourly_rate,active FROM rates WHERE vehicle_type=? FOR UPDATE', [type]);
      if (!rate) throw new AppError(404, 'NOT_FOUND', 'Tarif tidak ditemukan');
      // Penghapusan dibatasi foreign key bila jenis tarif masih dipakai kendaraan atau transaksi.
      await connection.execute('DELETE FROM rates WHERE vehicle_type=?', [type]);
      await audit(connection, req.user.id, 'RATE_DELETE', type, rate);
    });
    res.sendStatus(204);
  });

  app.get('/api/admin/kendaraan', async (req, res) => {
    const { page, limit, offset } = pagination(req.query);
    const params = [];
    // #cari-kendaraan Filter plat bersifat cocok persis. Limit dan offset menentukan halaman.
    const filter = req.query.plate === undefined ? '' : ' WHERE plate=?';
    if (filter) params.push(plateNumber(req.query.plate));
    const [rows] = await pool.execute('SELECT id,plate,vehicle_type FROM vehicles'+filter+' ORDER BY id DESC LIMIT ? OFFSET ?',
      [...params, limit, offset]);
    res.json({ data: rows, page, limit });
  });

  app.post('/api/admin/kendaraan', async (req, res) => {
    const plate = plateNumber(req.body?.plate);
    const type = vehicleType(req.body?.vehicle_type);
    const data = await transaction(pool, async connection => {
      // #crud-kendaraan Kendaraan baru harus menunjuk jenis dengan tarif aktif.
      await requireActiveRate(connection, type);
      const [insert] = await connection.execute('INSERT INTO vehicles (plate,vehicle_type) VALUES (?,?)', [plate, type]);
      const created = { id: insert.insertId, plate, vehicle_type: type };
      await audit(connection, req.user.id, 'VEHICLE_CREATE', created.id, { plate, vehicle_type: type });
      return created;
    });
    res.status(201).json({ data });
  });

  app.patch('/api/admin/kendaraan/:id', async (req, res) => {
    const id = positiveInt(Number(req.params.id), 'id');
    const plate = req.body?.plate === undefined ? null : plateNumber(req.body.plate);
    const type = req.body?.vehicle_type === undefined ? null : vehicleType(req.body.vehicle_type);
    requireValue(plate !== null || type !== null, 'Isi plate atau vehicle_type');
    const data = await transaction(pool, async connection => {
      // Saat jenis diubah, cek tarif baru. Kendaraan yang masih parkir tidak bisa dikoreksi.
      if (type) await requireActiveRate(connection, type);
      const current = await one(connection, 'SELECT id,plate,vehicle_type FROM vehicles WHERE id=? FOR UPDATE', [id]);
      if (!current) throw new AppError(404, 'NOT_FOUND', 'Kendaraan tidak ditemukan');
      if (await one(connection, 'SELECT id FROM parking_transactions WHERE active_vehicle_id=?', [id])) {
        throw new AppError(409, 'ALREADY_PARKED', 'Kendaraan aktif tidak dapat dikoreksi');
      }
      // Simpan koreksi pada ID yang sama dan tulis data sebelum serta sesudah ke log.
      const updated = { id, plate: plate ?? current.plate, vehicle_type: type ?? current.vehicle_type };
      await connection.execute('UPDATE vehicles SET plate=?,vehicle_type=? WHERE id=?', [updated.plate, updated.vehicle_type, id]);
      await audit(connection, req.user.id, 'VEHICLE_UPDATE', id, { before: current, after: updated });
      return updated;
    });
    res.json({ data });
  });

  app.delete('/api/admin/kendaraan/:id', async (req, res) => {
    const id = positiveInt(Number(req.params.id), 'id');
    await transaction(pool, async connection => {
      // Kunci kendaraan sebelum membaca riwayat agar pencatatan masuk tidak dapat menyisipkan transaksi baru.
      const current = await one(connection, 'SELECT id,plate,vehicle_type FROM vehicles WHERE id=? FOR UPDATE', [id]);
      if (!current) throw new AppError(404, 'NOT_FOUND', 'Kendaraan tidak ditemukan');
      // Riwayat parkir melindungi kendaraan dari penghapusan meskipun parkir sudah selesai.
      if (await one(connection, 'SELECT id FROM parking_transactions WHERE vehicle_id=? LIMIT 1', [id])) {
        throw new AppError(409, 'DATA_IN_USE', 'Kendaraan memiliki riwayat transaksi');
      }
      await connection.execute('DELETE FROM vehicles WHERE id=?', [id]);
      await audit(connection, req.user.id, 'VEHICLE_DELETE', id, { plate: current.plate, vehicle_type: current.vehicle_type });
    });
    res.sendStatus(204);
  });

  app.get('/api/admin/riwayat', allow('admin'), async (req, res) => {
    const { plate, code, status } = req.query;
    requireValue(plate === undefined || code === undefined, 'Cari berdasarkan plat atau kode tiket');
    const conditions = [];
    const params = [];
    // #riwayat-admin Susun klausa tetap dari filter yang dipilih dan ikat nilai filter sebagai parameter.
    if (plate !== undefined) {
      conditions.push('plate=?');
      params.push(plateNumber(plate));
    }
    if (code !== undefined) {
      conditions.push('ticket_code=?');
      params.push(shortTicketCode(code));
    }
    if (status !== undefined) {
      requireValue(status === 'MASUK' || status === 'KELUAR', 'Status harus MASUK atau KELUAR');
      conditions.push('status=?');
      params.push(status);
    }
    res.json(await parkingHistory(pool, {
      columns: 'id,ticket_code,plate,vehicle_type,area_name,entry_at,exit_at,status,fee',
      conditions, params, ...pagination(req.query)
    }));
  });

  app.get('/api/laporan/pendapatan', allow('owner'), async (req, res) => {
    const { mulai, akhir } = req.query;
    const { page, limit, offset } = pagination(req.query);
    const range = reportRange(mulai, akhir);
    // #rekap-owner Pilih kunjungan selesai menurut waktu keluar dalam rentang WIB yang dikonversi.
    const where = " FROM parking_transactions WHERE status='KELUAR' AND exit_at>=? AND exit_at<?";
    const data = await transaction(pool, async connection => {
      // Ringkasan menjumlahkan semua hasil. LIMIT dan OFFSET hanya membatasi daftar transaksi.
      const summary = await one(connection, 'SELECT COUNT(*) AS count,CAST(COALESCE(SUM(fee),0) AS CHAR) AS total_revenue'+where, range);
      const [transactions] = await connection.execute(
        'SELECT id,ticket,ticket_code,plate,vehicle_type,area_id,area_name,entry_at,exit_at,fee'+where+' ORDER BY exit_at DESC,id DESC LIMIT ? OFFSET ?',
        [...range, limit, offset]);
      return { mulai, akhir, timezone: 'Asia/Jakarta', page, limit, count: Number(summary.count),
        total_revenue: summary.total_revenue, transactions };
    });
    res.json({ data });
  });
}
