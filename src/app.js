import express from 'express';
import { one, registerParking, vehicleType } from './parking.js';
import { registerManagement, reportRange, requireActiveRate } from './management.js';
import { assignAreaPrefix, maxTicketNumber } from './tickets.js';
import { AppError, requireValue, positiveInt, textValue, passwordValue, roles, hashPassword, verifyPassword, newToken, tokenHash, transaction, audit } from './core.js';

const loginWindowMs = 60_000;
const loginLimit = 10;
const dummyPasswordHash = `${'0'.repeat(32)}:${'0'.repeat(128)}`;
const loginFailed = () => new AppError(401,'LOGIN_FAILED','Username atau password salah, atau akun nonaktif');

async function lockAdminUserChange(connection, actorId, targetId) {
  const lockUser = id => one(connection, 'SELECT id,username,role,active FROM users WHERE id=? FOR UPDATE', [id]);
  // PATCH dan DELETE selalu mengunci kedua akun dari ID terkecil.
  const lower = await lockUser(Math.min(actorId, targetId));
  const higher = await lockUser(Math.max(actorId, targetId));
  const [actor, target] = actorId < targetId ? [lower, higher] : [higher, lower];
  // Pelaku yang berbeda dari target tetap Admin aktif sampai transaksi selesai.
  if (!actor?.active || actor.role !== 'admin') throw new AppError(403,'FORBIDDEN','Peran tidak memiliki akses');
  if (!target) throw new AppError(404,'NOT_FOUND','Pengguna tidak ditemukan');
  return target;
}

function areaCapacity(value) {
  const capacity = positiveInt(value, 'capacity');
  requireValue(capacity <= maxTicketNumber, 'Kapasitas maksimal 99 untuk kode tiket dua digit');
  return capacity;
}

export function createApp(pool) {
  const app = express();
  const frontendOrigin = process.env.FRONTEND_ORIGIN;
  const loginClients = new Map();
  let loginWindowEnds = 0;
  app.disable('x-powered-by');
  // #http Atur header respons dan jawab preflight browser sebelum memeriksa sesi.
  app.use((req,res,next) => {
    res.vary('Origin');
    if (frontendOrigin && req.headers.origin === frontendOrigin) {
      res.set('Access-Control-Allow-Origin', req.headers.origin);
      res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, Idempotency-Key');
      res.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    }
    res.set('Cache-Control', 'no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
  // Express membaca body JSON hingga 32 KB. Health memeriksa koneksi database tanpa login.
  app.use(express.json({limit:'32kb'}));
  app.get('/api/health', async (req,res) => {
    try { await pool.query('SELECT 1'); }
    catch { throw new AppError(503,'DATABASE_UNAVAILABLE','Basis data belum tersedia'); }
    res.json({data:{status:'ok'}});
  });
  app.post('/api/auth/login', async (req,res) => {
    // #login Periksa bentuk username dan kata sandi sebelum menjalankan pencarian akun.
    const username = textValue(req.body?.username, 'username', 50);
    requireValue(typeof req.body?.password === 'string' && req.body.password.length <= 128, 'Password tidak valid');
    // Jendela login satu menit dipakai bersama. Jumlah percobaan dicatat terpisah per alamat IP.
    const now = Date.now();
    if (now >= loginWindowEnds) {
      loginClients.clear();
      loginWindowEnds = now + loginWindowMs;
    }
    const previous = loginClients.get(req.ip);
    const attempt = previous ?? { failed: 0, inFlight: 0 };
    // #batas-login Hitung kegagalan dan request yang masih berjalan agar request paralel ikut dibatasi.
    if ((!previous && loginClients.size >= 1024) || attempt.failed + attempt.inFlight >= loginLimit) {
      res.set('Retry-After', String(Math.ceil((loginWindowEnds - now) / 1000)));
      throw new AppError(429,'LOGIN_THROTTLED','Terlalu banyak percobaan masuk. Coba lagi sebentar.');
    }
    loginClients.set(req.ip, attempt);
    attempt.inFlight++;
    try {
      // Cari akun dengan parameter SQL. Akun yang tidak ditemukan tetap melalui pemeriksaan hash dummy.
      const user = await one(pool,'SELECT id,username,role,active,password_hash FROM users WHERE username=?',[username]);
      const validPassword = await verifyPassword(req.body.password,user?.password_hash ?? dummyPasswordHash);
      if (!user?.active || !validPassword) throw loginFailed();
      // Buat token acak dan hitung batas waktunya. Nilai bawaan sesi adalah delapan jam.
      const token = newToken();
      const hours = Number(process.env.SESSION_HOURS || 8);
      const expires = new Date(Date.now() + hours * 3600000);
      await transaction(pool,async connection => {
        // An admin's account change and this session insert must serialize on the same user row.
        const current = await one(connection,'SELECT username,role,active,password_hash FROM users WHERE id=? FOR UPDATE',[user.id]);
        if (!current?.active || current.password_hash !== user.password_hash ||
            current.role !== user.role || current.username !== user.username) throw loginFailed();
        // Simpan hash token dan masa berlakunya setelah memastikan data akun belum berubah.
        await connection.execute('INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)',
          [tokenHash(token),user.id,expires]);
      });
      // Kirim token asli satu kali bersama masa berlaku dan profil akun yang dibutuhkan frontend.
      res.json({data:{token,expires_at:expires,user:{id:user.id,username:user.username,role:user.role}}});
    } catch (error) {
      if (error.code === 'LOGIN_FAILED') attempt.failed++;
      throw error;
    } finally {
      attempt.inFlight--;
    }
  });
  app.use('/api', async (req,res,next) => {
    // #sesi Ambil token Bearer, lalu cari sesi yang belum kedaluwarsa milik akun aktif.
    const match = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || '');
    if (!match) throw new AppError(401,'UNAUTHENTICATED','Login diperlukan');
    req.tokenHash = tokenHash(match[1]);
    const [rows] = await pool.execute('SELECT u.id,u.username,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>UTC_TIMESTAMP(3) AND u.active=1',[req.tokenHash]);
    if (!rows[0]) throw new AppError(401,'UNAUTHENTICATED','Sesi berakhir atau akun nonaktif');
    // Teruskan profil akun ke middleware hak akses dan handler setelah sesi ditemukan.
    req.user = rows[0]; next();
  });
  app.get('/api/auth/me', (req,res) => res.json({data:req.user}));
  app.post('/api/auth/logout', async (req,res) => {
    // #logout Cabut sesi ini dengan menghapus baris yang hash tokennya cocok.
    await pool.execute('DELETE FROM sessions WHERE token_hash=?',[req.tokenHash]);
    res.sendStatus(204);
  });
  const allow = (...allowed) => (req,res,next) => {
    // #hak-akses Sesi sudah sah. Periksa apakah perannya diizinkan pada route ini.
    if (!allowed.includes(req.user.role)) throw new AppError(403,'FORBIDDEN','Peran tidak memiliki akses');
    next();
  };
  app.get('/api/area',allow('petugas_masuk','admin'),async (req,res) => {
    const [rows] = await pool.query('SELECT id,name,ticket_prefix,vehicle_type,capacity,occupied,capacity-occupied AS available FROM parking_areas WHERE active=1 ORDER BY id');
    res.json({data:rows});
  });
  // Semua route di bawah /api/admin melewati pemeriksaan peran Admin.
  app.use('/api/admin',allow('admin'));
  app.get('/api/admin/users',async (req,res) => {
    const [rows] = await pool.query('SELECT id,username,role,active FROM users ORDER BY id'); res.json({data:rows});
  });
  app.post('/api/admin/users',async (req,res) => {
    const username = textValue(req.body?.username,'username',50);
    requireValue(roles.includes(req.body?.role),'Peran tidak valid');
    const hash = await hashPassword(passwordValue(req.body?.password));
    // #crud-akun Simpan akun baru dan log pembuatannya di transaksi yang sama.
    const id = await transaction(pool,async c => {
      const [r] = await c.execute('INSERT INTO users (username,password_hash,role) VALUES (?,?,?)',[username,hash,req.body.role]);
      await audit(c,req.user.id,'USER_CREATE',r.insertId,{username,role:req.body.role}); return r.insertId;
    }); res.status(201).json({data:{id,username,role:req.body.role,active:true}});
  });
  app.patch('/api/admin/users/:id',async (req,res) => {
    const id = positiveInt(Number(req.params.id),'id');
    requireValue(id !== req.user.id,'Perubahan akun sendiri tidak tersedia melalui endpoint ini');
    const { role, active, password } = req.body || {};
    // PATCH akun perlu minimal satu dari tiga isian. Kolom lain tetap memakai nilai sebelumnya.
    requireValue(role !== undefined || active !== undefined || password !== undefined,'Tidak ada perubahan');
    if (role !== undefined) requireValue(roles.includes(role),'Peran tidak valid');
    if (active !== undefined) requireValue(typeof active === 'boolean','active harus boolean');
    const hash = password === undefined ? null : await hashPassword(passwordValue(password));
    await transaction(pool,async c => {
      // Kunci akun Admin pelaku dan akun sasaran sebelum mengubah data.
      await lockAdminUserChange(c,req.user.id,id);
      await c.execute('UPDATE users SET role=COALESCE(?,role),active=COALESCE(?,active),password_hash=COALESCE(?,password_hash) WHERE id=?',[role ?? null,active ?? null,hash,id]);
      // Cabut semua sesi akun sasaran setelah perubahan peran, status, atau kata sandi.
      await c.execute('DELETE FROM sessions WHERE user_id=?',[id]);
      await audit(c,req.user.id,'USER_UPDATE',id,{role,active,password_changed:hash !== null});
    }); res.json({data:{id}});
  });
  app.delete('/api/admin/users/:id',async (req,res) => {
    const id = positiveInt(Number(req.params.id),'id');
    if (id === req.user.id) throw new AppError(403,'FORBIDDEN','Admin tidak dapat menghapus akun sendiri');
    await transaction(pool,async c => {
      const target = await lockAdminUserChange(c,req.user.id,id);
      // Hapus fisik akun. Foreign key akan menolak bila riwayat atau data lain masih merujuk akun itu.
      await c.execute('DELETE FROM users WHERE id=?',[id]);
      await audit(c,req.user.id,'USER_DELETE',id,{username:target.username,role:target.role,active:target.active});
    });
    res.sendStatus(204);
  });
  app.get('/api/admin/area',async (req,res) => {
    const [rows] = await pool.query('SELECT * FROM parking_areas ORDER BY id'); res.json({data:rows});
  });
  app.post('/api/admin/area',async (req,res) => {
    const name = textValue(req.body?.name,'name');
    const capacity = areaCapacity(req.body?.capacity);
    const type = vehicleType(req.body?.vehicle_type);
    const data = await transaction(pool,async c => {
      await requireActiveRate(c, type);
      // #crud-area Buat area dan tentukan prefiks tiket sebelum transaksi di-commit.
      const [r] = await c.execute('INSERT INTO parking_areas (name,capacity,vehicle_type) VALUES (?,?,?)',[name,capacity,type]);
      const ticket_prefix = await assignAreaPrefix(c, r.insertId, name);
      await audit(c,req.user.id,'AREA_CREATE',r.insertId,{name,capacity,vehicle_type:type});
      return { id:r.insertId, name, ticket_prefix, vehicle_type:type, capacity, occupied:0, active:true };
    }); res.status(201).json({ data });
  });
  app.patch('/api/admin/area/:id',async (req,res) => {
    const id = positiveInt(Number(req.params.id),'id');
    const name = textValue(req.body?.name,'name');
    const capacity = areaCapacity(req.body?.capacity);
    const type = req.body?.vehicle_type === undefined ? null : vehicleType(req.body.vehicle_type);
    requireValue(typeof req.body?.active === 'boolean','active harus boolean');
    await transaction(pool,async c => {
      // Ambil kunci tarif sebelum kunci area, mengikuti urutan transaksi masuk.
      const rate = type && await one(c, 'SELECT active FROM rates WHERE vehicle_type=? LOCK IN SHARE MODE', [type]);
      const [rows] = await c.execute('SELECT * FROM parking_areas WHERE id=? FOR UPDATE',[id]);
      if (!rows[0]) throw new AppError(404,'NOT_FOUND','Area tidak ditemukan');
      if (type && type !== rows[0].vehicle_type) {
        if (!rate?.active) throw new AppError(409, 'RATE_UNAVAILABLE', 'Jenis kendaraan aktif tidak tersedia');
        if (await one(c, 'SELECT id FROM parking_transactions WHERE area_id=? LIMIT 1', [id])) {
          throw new AppError(409, 'AREA_TYPE_IN_USE', 'Jenis kendaraan area dengan riwayat parkir tidak dapat diubah');
        }
      }
      // Kapasitas baru harus cukup untuk keterisian dan untuk nomor tiket aktif terbesar.
      if (capacity < rows[0].occupied) throw new AppError(409,'CAPACITY_TOO_SMALL','Kapasitas kurang dari keterisian');
      if (capacity < rows[0].capacity) {
        const higherCode = await one(c,
          "SELECT id FROM parking_transactions WHERE area_id=? AND status='MASUK' AND CAST(RIGHT(ticket_code,2) AS UNSIGNED)>? LIMIT 1",
          [id, capacity]);
        if (higherCode) throw new AppError(409, 'TICKET_NUMBER_IN_USE', 'Kapasitas lebih kecil dari nomor tiket aktif');
      }
      const areaType = type ?? rows[0].vehicle_type;
      await c.execute('UPDATE parking_areas SET name=?,capacity=?,active=?,vehicle_type=? WHERE id=?',[name,capacity,req.body.active,areaType,id]);
      await audit(c,req.user.id,'AREA_UPDATE',id,{name,capacity,active:req.body.active,vehicle_type:areaType});
    }); res.json({data:{id}});
  });
  app.delete('/api/admin/area/:id',async (req,res) => {
    const id = positiveInt(Number(req.params.id),'id');
    await transaction(pool,async c => {
      const [[area]] = await c.execute('SELECT name,capacity,occupied,active,vehicle_type FROM parking_areas WHERE id=? FOR UPDATE',[id]);
      if (!area) throw new AppError(404,'NOT_FOUND','Area tidak ditemukan');
      // Area terisi langsung ditolak. Foreign key juga menjaga area yang dipakai riwayat.
      if (area.occupied > 0) throw new AppError(409,'DATA_IN_USE','Area masih terisi');
      await c.execute('DELETE FROM parking_areas WHERE id=?',[id]);
      await audit(c,req.user.id,'AREA_DELETE',id,area);
    });
    res.sendStatus(204);
  });
  app.get('/api/admin/log',async (req,res) => {
    // #log-aktivitas Ambil hingga 100 log sebelum ID cursor, dari ID paling baru.
    const { before, mulai, akhir } = req.query;
    const conditions = [];
    const params = [];
    if (before !== undefined) {
      requireValue(typeof before === 'string' && /^\d{1,20}$/.test(before) && BigInt(before) <= 18446744073709551615n,
        'before tidak valid');
      conditions.push('id < CAST(? AS UNSIGNED)');
      params.push(before);
    }
    if (mulai !== undefined || akhir !== undefined) {
      requireValue(mulai !== undefined && akhir !== undefined, 'Isi tanggal mulai dan tanggal akhir');
      conditions.push('created_at >= ? AND created_at < ?');
      params.push(...reportRange(mulai, akhir));
    }
    const where = conditions.length ? ' WHERE ' + conditions.join(' AND ') : '';
    const [rows] = await pool.execute('SELECT * FROM activity_logs' + where + ' ORDER BY id DESC LIMIT 100', params);
    const data = rows.map(row => ({ ...row, detail: typeof row.detail === 'string' ? JSON.parse(row.detail) : row.detail }));
    // Kirim ID terakhir sebagai cursor jika halaman penuh agar frontend bisa meminta halaman selanjutnya.
    res.json({ data, next_before: data.length === 100 ? String(data.at(-1).id) : null });
  });
  registerParking(app, pool, allow);
  registerManagement(app, pool, allow);
  app.use((req,res,next) => next(new AppError(404,'NOT_FOUND','Endpoint tidak ditemukan')));
  app.use((error,req,res,next) => {
    if (res.headersSent) return next(error);
    // #galat-api Ubah konflik MySQL dan JSON rusak menjadi kode galat yang dipahami frontend.
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({error:{code:'DUPLICATE',message:'Data sudah tersedia'}});
    if (error.code === 'ER_ROW_IS_REFERENCED_2') return res.status(409).json({error:{code:'DATA_IN_USE',message:'Data masih digunakan'}});
    if (error.type === 'entity.parse.failed') return res.status(400).json({error:{code:'INVALID_JSON',message:'JSON tidak valid'}});
    // Pesan galat tak terduga dibuat umum. Konsol menerima kode atau nama galat.
    const status = error.status || 500;
    if (status >= 500) console.error('Request gagal:', error.code || error.name);
    res.status(status).json({error:{code:error instanceof AppError ? error.code : 'INTERNAL_ERROR',message:error instanceof AppError ? error.message : 'Permintaan gagal; periksa status sebelum mengulang'}});
  });
  return app;
}
