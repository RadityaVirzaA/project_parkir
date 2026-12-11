import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { AppError, newToken, passwordValue, positiveInt, requireValue, roles, textValue } from '../../../src/core.js';
import { reportRange } from '../../../src/management.js';
import { calculateFee, plateNumber, vehicleType } from '../../../src/parking.js';
import { shortTicketCode } from '../../../src/tickets.js';

// Synthetic contract fixture. Production uses Express and MySQL.
const testPassword = 'ruang-demo-saja';
export const testAccounts = Object.freeze({
  admin: 'demo_admin',
  petugas_masuk: 'demo_masuk',
  petugas_keluar: 'demo_keluar',
  owner: 'demo_owner',
});
export const testCredentials = Object.freeze({ ...testAccounts, password: testPassword });
export const testTickets = Object.freeze({
  active: '00000000-0000-4000-8000-000000000001',
  fullArea: '00000000-0000-4000-8000-000000000002',
  closed: '00000000-0000-4000-8000-000000000003',
});

const admin = ['admin'];
const entrance = ['petugas_masuk'];
const exit = ['petugas_keluar'];
const all = roles;
const publicRoute = null;
const okay = data => ({ status: 200, payload: { data } });
const created = data => ({ status: 201, payload: { data } });
const empty = { status: 204 };
const error = (status, code, message) => { throw new AppError(status, code, message); };
const forbidden = () => error(403, 'FORBIDDEN', 'Peran tidak memiliki akses');
const duplicate = () => error(409, 'DUPLICATE', 'Data sudah tersedia');
const inUse = () => error(409, 'DATA_IN_USE', 'Data masih digunakan');
const missing = label => error(404, 'NOT_FOUND', `${label} tidak ditemukan`);
const sessionUser = ({ id, username, role }) => ({ id, username, role });
const rowUser = user => ({ ...sessionUser(user), active: Number(user.active) });
const rowActive = row => ({ ...row, active: Number(row.active) });
const transactionFields = 'id,ticket,ticket_code,plate,vehicle_type,area_id,area_name,entry_at,hourly_rate,status,quoted_at,exit_at,duration_seconds,billed_hours,fee,cash_received,change_due'.split(',');
const reportFields = 'id,ticket,ticket_code,plate,vehicle_type,area_id,area_name,entry_at,exit_at,fee'.split(',');
const adminHistoryFields = 'id,ticket_code,plate,vehicle_type,area_name,entry_at,exit_at,status,fee'.split(',');
const fields = (row, keys) => Object.fromEntries(keys.map(key => [key, row[key]]));
const publicTicket = row => fields(row, transactionFields);
const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const rangePart = (value, fallback, name) => positiveInt(Number(value ?? fallback), name);

function paged(query, rows) {
  const page = rangePart(query.get('page'), 1, 'page');
  const limit = rangePart(query.get('limit'), 50, 'limit');
  requireValue(limit <= 100, 'limit maksimal 100');
  return { page, limit, data: rows.slice((page - 1) * limit, page * limit) };
}

function history(query, rows, columns) {
  const ordered = rows.toSorted((a, b) => b.entry_at.localeCompare(a.entry_at) || b.id - a.id);
  const page = paged(query, ordered);
  return { status: 200, payload: { ...page, count: rows.length, data: page.data.map(row => fields(row, columns)) } };
}

function areaCapacity(value) {
  const capacity = positiveInt(value, 'capacity');
  requireValue(capacity <= 99, 'Kapasitas maksimal 99 untuk kode tiket dua digit');
  return capacity;
}

function send(res, { status, payload }) {
  res.statusCode = status;
  if (payload) res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(payload ? JSON.stringify(payload) : undefined);
}

async function readBody(req) {
  if (!req.headers['content-type']?.startsWith('application/json')) return {};
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= 32768) chunks.push(chunk);
  }
  if (size > 32768) error(413, 'INTERNAL_ERROR', 'Permintaan gagal');
  if (!chunks.length) return {};
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (body && typeof body === 'object') return body;
  } catch {
    error(400, 'INVALID_JSON', 'JSON tidak valid');
  }
  error(400, 'INVALID_JSON', 'JSON tidak valid');
}

function seedTransaction({ id, ticket, code = null, vehicle, area, entered, left }) {
  return {
    id, ticket, ticket_code: code, vehicle_id: vehicle.id, plate: vehicle.plate, vehicle_type: vehicle.vehicle_type,
    area_id: area.id, area_name: area.name, entry_at: entered.toISOString(), entry_by: 2,
    hourly_rate: 2000, status: left ? 'KELUAR' : 'MASUK',
    quote_id: left ? randomUUID() : null, quoted_at: left?.toISOString() ?? null,
    exit_at: left?.toISOString() ?? null, exit_by: left ? 3 : null, duration_seconds: left ? '4500' : null,
    billed_hours: left ? 2 : null, fee: left ? '4000' : null, cash_received: left ? '5000' : null,
    change_due: left ? '1000' : null,
  };
}

export async function startFixture({
  port = 0, origin, clock = () => new Date(), onRequest,
  areaNames = ['Area Utara', 'Area Selatan', 'Area Timur'], includeAreaBRevenue = false
} = {}) {
  const users = new Map(Object.entries(testAccounts).map(([role, username], index) => [
    index + 1, { id: index + 1, username, role, active: true, password: testPassword },
  ]));
  const areas = new Map([
    [1, { id: 1, name: areaNames[0], ticket_prefix: 'A', vehicle_type: 'motor', capacity: 28, occupied: 1, active: true }],
    [2, { id: 2, name: areaNames[1], ticket_prefix: 'B', vehicle_type: 'mobil', capacity: 12, occupied: 0, active: true }],
    [3, { id: 3, name: areaNames[2], ticket_prefix: 'C', vehicle_type: 'motor', capacity: 1, occupied: 1, active: true }],
  ]);
  const rates = new Map([
    ['motor', { vehicle_type: 'motor', hourly_rate: 2000, active: true }],
    ['mobil', { vehicle_type: 'mobil', hourly_rate: 5000, active: true }],
    ['sepeda', { vehicle_type: 'sepeda', hourly_rate: 1000, active: false }],
  ]);
  const vehicles = new Map(['B1234DM', 'B5678DM', 'B4321DM'].map((plate, index) => [
    index + 1, { id: index + 1, plate, vehicle_type: 'motor' },
  ]));
  const now = clock();
  const today = new Date(+now + 7 * 3600000).toISOString().slice(0, 10);
  const entered = new Date(+now - 75 * 60000);
  const previousExit = new Date(+entered - 5 * 60000);
  const tickets = new Map([
    [1, seedTransaction({ id: 1, ticket: testTickets.active, code: 'A-01', vehicle: vehicles.get(1), area: areas.get(1), entered })],
    [2, seedTransaction({ id: 2, ticket: testTickets.fullArea, vehicle: vehicles.get(2), area: areas.get(3), entered })],
    [3, seedTransaction({ id: 3, ticket: testTickets.closed, code: 'A-01', vehicle: vehicles.get(3), area: areas.get(1),
      entered: new Date(+previousExit - 75 * 60000), left: previousExit })],
  ]);
  if (includeAreaBRevenue) {
    const vehicle = { id: 4, plate: 'B8802QA', vehicle_type: 'motor' };
    vehicles.set(vehicle.id, vehicle);
    tickets.set(4, seedTransaction({ id: 4, ticket: randomUUID(), code: 'B-01', vehicle, area: areas.get(2),
      entered: new Date(+previousExit - 105 * 60000), left: new Date(+previousExit - 30 * 60000) }));
  }
  const sessions = new Map();
  const retries = new Map();
  const faults = [];
  const logs = [];
  const requests = [];
  const routes = [];
  const next = { user: 5, area: 4, vehicle: vehicles.size + 1, ticket: tickets.size + 1 };
  const values = map => [...map.values()];

  function audit(user, action, entityId, detail = {}) {
    logs.unshift({ id: String(logs.length + 1), user_id: user.id, action, entity_id: String(entityId),
      detail, created_at: clock().toISOString() });
  }
  audit(users.get(1), 'AREA_CREATE', 1, { name: areas.get(1).name, capacity: 28 });
  audit(users.get(3), 'PARKING_EXIT', 3, { fee: 4000, cash_received: 5000, change_due: 1000 });

  function revoke(id) {
    for (const [token, session] of sessions) if (session.id === id) sessions.delete(token);
  }
  function find(map, key, label) {
    return map.get(key) ?? missing(label);
  }
  function availableRate(type) {
    const rate = rates.get(type);
    if (!rate?.active) error(409, 'RATE_UNAVAILABLE', 'Jenis kendaraan aktif tidak tersedia');
    return rate;
  }
  function activeTicket(id) {
    const row = find(tickets, id, 'Tiket');
    if (row.status !== 'MASUK') error(409, 'ALREADY_EXITED', 'Kendaraan sudah keluar. Ambil struk transaksi ini');
    return row;
  }
  function nextCode(area) {
    const taken = new Set(values(tickets).filter(row => row.status === 'MASUK' && row.area_id === area.id)
      .map(row => row.ticket_code));
    for (let number = 1; number <= area.capacity; number++) {
      const code = `${area.ticket_prefix}-${String(number).padStart(2, '0')}`;
      if (!taken.has(code)) return code;
    }
    return error(409, 'AREA_FULL', 'Kode tiket untuk area parkir ini penuh');
  }

  function nextPrefix(name, id) {
    const preferred = /^(?:AREA\s+)?([A-Z])$/i.exec(name)?.[1].toUpperCase();
    const used = new Set(values(areas).map(area => area.ticket_prefix));
    if (preferred && !used.has(preferred)) return preferred;
    let letters = '';
    while (id > 0) {
      id--;
      letters = String.fromCharCode(65 + id % 26) + letters;
      id = Math.floor(id / 26);
    }
    return `X${letters}`;
  }
  function validateQuote(quote) {
    requireValue(typeof quote === 'string' && uuidPattern.test(quote), 'quote_id tidak valid');
    return quote;
  }
  function idempotent({ user, key }, operation, values, apply) {
    requireValue(typeof key === 'string' && /^[\w-]{8,100}$/.test(key), 'Idempotency-Key tidak valid');
    const id = `${user.id}:${operation}:${key}`;
    const payload = JSON.stringify(values);
    const previous = retries.get(id);
    if (previous) {
      if (previous.payload !== payload) error(409, 'IDEMPOTENCY_CONFLICT', 'Kunci sudah digunakan untuk input lain');
      return previous.result;
    }
    const result = apply();
    retries.set(id, { payload, result });
    return result;
  }
  function route(method, path, allowed, handle) {
    const regex = new RegExp('^/api' + path.replace(/:\w+/g, '([^/]+)') + '$');
    routes.push({ method, regex, allowed, handle });
  }

  route('GET', '/health', publicRoute, () => okay({ status: 'ok' }));
  route('POST', '/auth/login', publicRoute, ({ body }) => {
    const username = textValue(body.username, 'username', 50);
    requireValue(typeof body.password === 'string' && body.password.length <= 128, 'Password tidak valid');
    const user = values(users).find(row => row.username === username);
    if (!user?.active || user.password !== body.password) error(401, 'LOGIN_FAILED', 'Username atau password salah, atau akun nonaktif');
    const token = newToken();
    const expires = +clock() + 8 * 3600000;
    sessions.set(token, { id: user.id, expires });
    return okay({ token, expires_at: new Date(expires).toISOString(), user: sessionUser(user) });
  });
  route('GET', '/auth/me', all, ({ user }) => okay(sessionUser(user)));
  route('POST', '/auth/logout', all, ({ token }) => { sessions.delete(token); return empty; });
  route('GET', '/area', ['petugas_masuk', 'admin'], () => okay(values(areas).filter(row => row.active)
    .map(({ id, name, capacity, occupied, ticket_prefix, vehicle_type }) =>
      ({ id, name, capacity, occupied, ticket_prefix, vehicle_type, available: String(capacity - occupied) }))));
  route('GET', '/parkir/jenis', entrance, () => okay(values(rates).filter(row => row.active)
    .map(({ vehicle_type }) => ({ vehicle_type })).sort((a, b) => a.vehicle_type.localeCompare(b.vehicle_type))));
  route('POST', '/parkir/masuk', entrance, context => {
    const { body, user } = context;
    const plate = plateNumber(body.plate);
    const type = vehicleType(body.vehicle_type);
    const areaId = positiveInt(body.area_id, 'area_id');
    return idempotent(context, 'entry', [plate, type, areaId], () => {
      const rate = availableRate(type);
      let vehicle = values(vehicles).find(row => row.plate === plate);
      if (vehicle && values(tickets).some(row => row.vehicle_id === vehicle.id && row.status === 'MASUK')) {
        error(409, 'ALREADY_PARKED', 'Kendaraan masih parkir');
      }
      if (vehicle && vehicle.vehicle_type !== type) error(409, 'VEHICLE_TYPE_MISMATCH', 'Jenis kendaraan berbeda dari data yang tercatat');
      const area = areas.get(areaId);
      if (!area?.active) error(409, 'AREA_UNAVAILABLE', 'Area parkir tidak tersedia');
      if (area.vehicle_type !== type) error(409, 'AREA_TYPE_MISMATCH', 'Area parkir tidak sesuai dengan jenis kendaraan');
      if (area.capacity > 99) error(409, 'AREA_CAPACITY_UNSUPPORTED', 'Kapasitas area melebihi batas 99 untuk kode tiket');
      if (area.occupied >= area.capacity) error(409, 'AREA_FULL', 'Area parkir penuh');
      const code = nextCode(area);
      if (!vehicle) {
        vehicle = { id: next.vehicle++, plate, vehicle_type: type };
        vehicles.set(vehicle.id, vehicle);
      }
      const row = seedTransaction({ id: next.ticket++, ticket: randomUUID(), code, vehicle, area, entered: clock() });
      Object.assign(row, { entry_by: user.id, hourly_rate: rate.hourly_rate });
      tickets.set(row.id, row);
      area.occupied++;
      audit(user, 'PARKING_ENTRY', row.id, { plate, vehicle_type: type, area_id: areaId, ticket_code: code });
      return created(publicTicket(row));
    });
  });
  route('GET', '/parkir/cari', exit, ({ query }) => {
    const plate = query.get('plate');
    const code = query.get('code');
    requireValue((plate === null) !== (code === null), 'Cari berdasarkan plat atau kode tiket');
    const criteria = code === null ? plateNumber(plate) : shortTicketCode(code);
    const row = values(tickets).find(ticket => ticket.status === 'MASUK' &&
      (code === null ? ticket.plate === criteria : ticket.ticket_code === criteria));
    if (!row) error(404, 'ACTIVE_TICKET_NOT_FOUND', 'Transaksi parkir aktif tidak ditemukan');
    return okay(publicTicket(row));
  });
  route('GET', '/parkir/riwayat-tiket', [...entrance, ...exit], ({ query }) => {
    const code = shortTicketCode(query.get('code'));
    return history(query, values(tickets).filter(row => row.ticket_code === code), transactionFields);
  });
  route('GET', '/parkir/tiket/:ticket', [...entrance, ...exit], ({ params: [ticket] }) => {
    const row = values(tickets).find(value => value.ticket === ticket);
    return okay(publicTicket(row ?? missing('Tiket')));
  });
  route('POST', '/parkir/:id/estimasi-keluar', exit, ({ body, params: [id] }) => {
    const plate = plateNumber(body.plate);
    const row = activeTicket(positiveInt(+id, 'id'));
    if (plate !== row.plate) error(409, 'PLATE_MISMATCH', 'Plat tidak cocok dengan tiket');
    if (body.entry_at !== undefined) {
      const entryTime = Date.parse(body.entry_at);
      requireValue(typeof body.entry_at === 'string' && Number.isFinite(entryTime), 'entry_at tidak valid');
      if (entryTime !== Date.parse(row.entry_at)) error(409, 'ENTRY_TIME_MISMATCH', 'Waktu masuk berbeda');
    }
    if (!row.quote_id) {
      const quoted = clock();
      const fee = calculateFee(new Date(row.entry_at), quoted, row.hourly_rate);
      Object.assign(row, { quote_id: randomUUID(), quoted_at: quoted.toISOString(), billed_hours: fee.billed_hours,
        duration_seconds: String(fee.duration_seconds), fee: String(fee.fee) });
    }
    const { quote_id, quoted_at, billed_hours, duration_seconds, fee } = row;
    return okay({ quote_id, quoted_at, billed_hours, duration_seconds: Number(duration_seconds), fee: Number(fee) });
  });
  route('DELETE', '/parkir/:id/estimasi-keluar/:quote', exit, ({ params: [id, quote] }) => {
    validateQuote(quote);
    const row = activeTicket(positiveInt(+id, 'id'));
    if (row.quote_id && row.quote_id !== quote) error(409, 'QUOTE_CHANGED', 'Estimasi sudah berubah');
    Object.assign(row, { quote_id: null, quoted_at: null, billed_hours: null, duration_seconds: null, fee: null });
    return empty;
  });
  route('POST', '/parkir/:id/keluar', exit, context => {
    const id = positiveInt(+context.params[0], 'id');
    const quote = validateQuote(context.body.quote_id);
    const cash = context.body.cash_received;
    requireValue(Number.isSafeInteger(cash) && cash >= 0, 'cash_received harus bilangan bulat nonnegatif');
    return idempotent(context, 'exit', [id, quote, cash], () => {
      const row = activeTicket(id);
      if (row.quote_id !== quote) error(409, 'QUOTE_CHANGED', 'Estimasi sudah dibatalkan atau berubah');
      const fee = Number(row.fee);
      if (cash < fee) error(409, 'INSUFFICIENT_CASH', 'Uang tunai kurang dari biaya parkir');
      const change = cash - fee;
      Object.assign(row, { status: 'KELUAR', exit_at: clock().toISOString(), exit_by: context.user.id,
        cash_received: String(cash), change_due: String(change) });
      areas.get(row.area_id).occupied--;
      audit(context.user, 'PARKING_EXIT', row.id, { fee, cash_received: cash, change_due: change, ticket_code: row.ticket_code });
      return okay(publicTicket(row));
    });
  });
  route('GET', '/parkir/:id/struk', exit, ({ params: [id] }) => {
    const row = find(tickets, positiveInt(+id, 'id'), 'Tiket');
    if (row.status !== 'KELUAR') error(409, 'NOT_PAID', 'Struk tersedia setelah pembayaran tersimpan');
    return okay(publicTicket(row));
  });

  route('GET', '/admin/users', admin, () => okay(values(users).map(rowUser)));
  route('POST', '/admin/users', admin, ({ body, user }) => {
    const username = textValue(body.username, 'username', 50);
    const password = passwordValue(body.password);
    requireValue(roles.includes(body.role), 'Peran tidak valid');
    if (values(users).some(row => row.username === username)) duplicate();
    const row = { id: next.user++, username, role: body.role, active: true, password };
    users.set(row.id, row);
    audit(user, 'USER_CREATE', row.id, { username, role: row.role });
    return created({ ...sessionUser(row), active: true });
  });
  route('PATCH', '/admin/users/:id', admin, ({ body, user, params }) => {
    const id = positiveInt(+params[0], 'id');
    requireValue(id !== user.id, 'Perubahan akun sendiri tidak tersedia melalui endpoint ini');
    const { role, active, password } = body;
    requireValue(role !== undefined || active !== undefined || password !== undefined, 'Tidak ada perubahan');
    if (role !== undefined) requireValue(roles.includes(role), 'Peran tidak valid');
    if (active !== undefined) requireValue(typeof active === 'boolean', 'active harus boolean');
    if (password !== undefined) passwordValue(password);
    const row = find(users, id, 'Pengguna');
    Object.assign(row, { role: role ?? row.role, active: active ?? row.active, password: password ?? row.password });
    revoke(id);
    audit(user, 'USER_UPDATE', id, { role, active, password_changed: password !== undefined });
    return okay({ id });
  });
  route('DELETE', '/admin/users/:id', admin, ({ user, params }) => {
    const id = positiveInt(+params[0], 'id');
    if (id === user.id) forbidden();
    const row = find(users, id, 'Pengguna');
    if (values(tickets).some(ticket => ticket.entry_by === id || ticket.exit_by === id) ||
        logs.some(log => log.user_id === id) || [...retries.keys()].some(key => key.startsWith(`${id}:`))) inUse();
    users.delete(id);
    revoke(id);
    audit(user, 'USER_DELETE', id, { username: row.username, role: row.role, active: Number(row.active) });
    return empty;
  });

  route('GET', '/admin/area', admin, () => okay(values(areas).map(rowActive)));
  route('POST', '/admin/area', admin, ({ body, user }) => {
    const name = textValue(body.name, 'name');
    const capacity = areaCapacity(body.capacity);
    const type = vehicleType(body.vehicle_type);
    availableRate(type);
    if (values(areas).some(row => row.name === name)) duplicate();
    const id = next.area++;
    const row = { id, name, ticket_prefix: nextPrefix(name, id), vehicle_type: type, capacity, occupied: 0, active: true };
    areas.set(row.id, row);
    audit(user, 'AREA_CREATE', row.id, { name, capacity, vehicle_type: type });
    return created(row);
  });
  route('PATCH', '/admin/area/:id', admin, ({ body, user, params }) => {
    const id = positiveInt(+params[0], 'id');
    const name = textValue(body.name, 'name');
    const capacity = areaCapacity(body.capacity);
    requireValue(typeof body.active === 'boolean', 'active harus boolean');
    const row = find(areas, id, 'Area');
    const type = body.vehicle_type === undefined ? row.vehicle_type : vehicleType(body.vehicle_type);
    if (type !== row.vehicle_type) {
      availableRate(type);
      if (values(tickets).some(ticket => ticket.area_id === id)) {
        error(409, 'AREA_TYPE_IN_USE', 'Jenis kendaraan area dengan riwayat parkir tidak dapat diubah');
      }
    }
    if (capacity < row.occupied) error(409, 'CAPACITY_TOO_SMALL', 'Kapasitas kurang dari keterisian');
    if (capacity < row.capacity && values(tickets).some(ticket => ticket.area_id === id && ticket.status === 'MASUK' &&
      ticket.ticket_code && Number(ticket.ticket_code.slice(-2)) > capacity)) {
      error(409, 'TICKET_NUMBER_IN_USE', 'Kapasitas lebih kecil dari nomor tiket aktif');
    }
    if (values(areas).some(value => value.id !== id && value.name === name)) duplicate();
    Object.assign(row, { name, capacity, active: body.active, vehicle_type: type });
    audit(user, 'AREA_UPDATE', id, { name, capacity, active: body.active, vehicle_type: type });
    return okay({ id });
  });
  route('DELETE', '/admin/area/:id', admin, ({ user, params }) => {
    const id = positiveInt(+params[0], 'id');
    const row = find(areas, id, 'Area');
    if (row.occupied || values(tickets).some(ticket => ticket.area_id === id)) inUse();
    areas.delete(id);
    const { name, capacity, occupied, active, vehicle_type } = rowActive(row);
    audit(user, 'AREA_DELETE', id, { name, capacity, occupied, active, vehicle_type });
    return empty;
  });

  route('GET', '/admin/tarif', admin, () => okay(values(rates).map(rowActive)
    .sort((a, b) => a.vehicle_type.localeCompare(b.vehicle_type))));
  route('POST', '/admin/tarif', admin, ({ body, user }) => {
    const type = vehicleType(body.vehicle_type);
    const hourlyRate = positiveInt(body.hourly_rate, 'hourly_rate');
    if (rates.has(type)) duplicate();
    const row = { vehicle_type: type, hourly_rate: hourlyRate, active: true };
    rates.set(type, row);
    audit(user, 'RATE_CREATE', type, { hourly_rate: hourlyRate });
    return created(row);
  });
  route('PATCH', '/admin/tarif/:type', admin, ({ body, user, params }) => {
    const type = vehicleType(params[0]);
    const hourlyRate = positiveInt(body.hourly_rate, 'hourly_rate');
    requireValue(typeof body.active === 'boolean', 'active harus boolean');
    const row = find(rates, type, 'Tarif');
    Object.assign(row, { hourly_rate: hourlyRate, active: body.active });
    audit(user, 'RATE_UPDATE', type, { hourly_rate: hourlyRate, active: body.active });
    return okay(row);
  });
  route('DELETE', '/admin/tarif/:type', admin, ({ user, params }) => {
    const type = vehicleType(params[0]);
    const row = find(rates, type, 'Tarif');
    if (values(vehicles).some(value => value.vehicle_type === type) ||
        values(tickets).some(value => value.vehicle_type === type)) inUse();
    rates.delete(type);
    audit(user, 'RATE_DELETE', type, { hourly_rate: row.hourly_rate, active: Number(row.active) });
    return empty;
  });

  route('GET', '/admin/kendaraan', admin, ({ query }) => {
    const plate = query.has('plate') ? plateNumber(query.get('plate')) : null;
    return { status: 200, payload: paged(query, values(vehicles).reverse().filter(row => plate === null || row.plate === plate)) };
  });
  route('POST', '/admin/kendaraan', admin, ({ body, user }) => {
    const plate = plateNumber(body.plate);
    const type = vehicleType(body.vehicle_type);
    availableRate(type);
    if (values(vehicles).some(row => row.plate === plate)) duplicate();
    const row = { id: next.vehicle++, plate, vehicle_type: type };
    vehicles.set(row.id, row);
    audit(user, 'VEHICLE_CREATE', row.id, { plate, vehicle_type: type });
    return created(row);
  });
  route('PATCH', '/admin/kendaraan/:id', admin, ({ body, user, params }) => {
    const id = positiveInt(+params[0], 'id');
    requireValue(body.plate !== undefined || body.vehicle_type !== undefined, 'Isi plate atau vehicle_type');
    if (body.vehicle_type !== undefined) availableRate(vehicleType(body.vehicle_type));
    const row = find(vehicles, id, 'Kendaraan');
    if (values(tickets).some(ticket => ticket.vehicle_id === id && ticket.status === 'MASUK')) {
      error(409, 'ALREADY_PARKED', 'Kendaraan aktif tidak dapat dikoreksi');
    }
    const plate = body.plate === undefined ? row.plate : plateNumber(body.plate);
    if (values(vehicles).some(value => value.id !== id && value.plate === plate)) duplicate();
    const updated = { id, plate, vehicle_type: body.vehicle_type === undefined ? row.vehicle_type : vehicleType(body.vehicle_type) };
    vehicles.set(id, updated);
    audit(user, 'VEHICLE_UPDATE', id, { before: row, after: updated });
    return okay(updated);
  });
  route('DELETE', '/admin/kendaraan/:id', admin, ({ user, params }) => {
    const id = positiveInt(+params[0], 'id');
    const row = find(vehicles, id, 'Kendaraan');
    if (values(tickets).some(ticket => ticket.vehicle_id === id)) inUse();
    vehicles.delete(id);
    audit(user, 'VEHICLE_DELETE', id, { plate: row.plate, vehicle_type: row.vehicle_type });
    return empty;
  });
  route('GET', '/admin/log', admin, ({ query }) => {
    const before = query.get('before');
    requireValue(before === null || (/^\d{1,20}$/.test(before) && BigInt(before) <= 18446744073709551615n), 'before tidak valid');
    const mulai = query.get('mulai');
    const akhir = query.get('akhir');
    const range = mulai === null && akhir === null ? null : reportRange(mulai, akhir, clock());
    const data = logs.filter(row => (before === null || BigInt(row.id) < BigInt(before)) &&
      (!range || (+new Date(row.created_at) >= +range[0] && +new Date(row.created_at) < +range[1]))).slice(0, 100);
    return { status: 200, payload: { data, next_before: data.length === 100 ? data.at(-1).id : null } };
  });
  route('GET', '/admin/riwayat', admin, ({ query }) => {
    const plate = query.has('plate') ? plateNumber(query.get('plate')) : null;
    const code = query.has('code') ? shortTicketCode(query.get('code')) : null;
    const status = query.get('status');
    requireValue(!plate || !code, 'Cari berdasarkan plat atau kode tiket');
    requireValue(status === null || status === 'MASUK' || status === 'KELUAR', 'Status harus MASUK atau KELUAR');
    return history(query, values(tickets).filter(row => (!plate || row.plate === plate) &&
      (!code || row.ticket_code === code) && (!status || row.status === status)), adminHistoryFields);
  });
  route('GET', '/laporan/pendapatan', ['owner'], ({ query }) => {
    const mulai = query.get('mulai');
    const akhir = query.get('akhir');
    const [start, end] = reportRange(mulai, akhir, clock());
    const rows = values(tickets).filter(row => row.status === 'KELUAR' &&
      +new Date(row.exit_at) >= +start && +new Date(row.exit_at) < +end)
      .sort((a, b) => b.exit_at.localeCompare(a.exit_at) || b.id - a.id);
    const { data, page, limit } = paged(query, rows);
    return okay({ mulai, akhir, timezone: 'Asia/Jakarta', page, limit, count: rows.length,
      total_revenue: String(rows.reduce((total, row) => total + BigInt(row.fee), 0n)),
      transactions: data.map(row => fields(row, reportFields)) });
  });

  function applyFault(log, when, res) {
    const index = faults.findIndex(fault => fault.when === when && fault.method === log.method &&
      (fault.path instanceof RegExp ? fault.path.test(log.path) : fault.path === log.path));
    if (index === -1) return false;
    const [fault] = faults.splice(index, 1);
    log.fault = when;
    if (fault.disconnect) { res.destroy(); return true; }
    error(fault.status, fault.code, 'Kegagalan yang disimulasikan');
  }

  const server = createServer(async (req, res) => {
    const { pathname: path, searchParams: query } = new URL(req.url, 'http://127.0.0.1');
    const token = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization ?? '')?.[1];
    const session = sessions.get(token);
    const user = session && session.expires > +clock() ? users.get(session.id) : undefined;
    const key = req.headers['idempotency-key'];
    const log = { method: req.method, path, query: Object.fromEntries(query), role: user?.role, key };
    requests.push(log);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (origin && req.headers.origin === origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Idempotency-Key');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
      res.setHeader('Vary', 'Origin');
    }
    try {
      if (req.method === 'OPTIONS') { send(res, empty); return; }
      const body = await readBody(req);
      const { password: omitted, ...safeBody } = body;
      log.body = safeBody;
      const candidates = routes.filter(route => route.method === req.method);
      const route = candidates.find(route => route.regex.test(path));
      if (path.startsWith('/api') && route?.allowed !== publicRoute && !user?.active) {
        error(401, 'UNAUTHENTICATED', 'Sesi berakhir atau akun nonaktif');
      }
      if (!route) missing('Endpoint');
      if (route.allowed && !route.allowed.includes(user.role)) forbidden();
      if (applyFault(log, 'before', res)) return;
      let params;
      try { params = route.regex.exec(path).slice(1).map(decodeURIComponent); }
      catch { error(400, 'VALIDATION_ERROR', 'Parameter tidak valid'); }
      const result = route.handle({ body, user, token, key, params, query });
      if (applyFault(log, 'after', res)) return;
      send(res, result);
    } catch (cause) {
      const code = cause instanceof AppError ? cause.code : 'INTERNAL_ERROR';
      const status = cause instanceof AppError ? cause.status : 500;
      send(res, { status, payload: { error: { code, message: status === 500 ? 'Permintaan gagal' : cause.message } } });
    } finally {
      log.status = res.headersSent ? res.statusCode : null;
      onRequest?.(log);
    }
  });
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  return {
    apiBase: `http://127.0.0.1:${server.address().port}/api`,
    today,
    requests,
    failNext({ method, path, when = 'before', status = 500, code = 'INTERNAL_ERROR', disconnect = false }) {
      faults.push({ method, path, when, status, code, disconnect });
    },
    invalidateSessions(username) {
      const user = values(users).find(row => row.username === username);
      if (user) revoke(user.id);
    },
    close: () => new Promise((resolve, reject) => server.close(err => err ? reject(err) : resolve())),
  };
}

if (process.argv.includes('--serve') && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const fixture = await startFixture({
    port: Number(process.env.RUANG_TEST_PORT ?? 0),
    origin: process.env.RUANG_TEST_ORIGIN,
    onRequest: process.env.RUANG_TEST_LOG_REQUESTS === '1' ? log => console.log(JSON.stringify(log)) : undefined,
  });
  console.log(fixture.apiBase);
}
