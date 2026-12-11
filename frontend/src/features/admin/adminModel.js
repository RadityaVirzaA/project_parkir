import { ApiError, isUncertain } from '../../lib/api.js';
import { normalizePlate, ticketCode } from '../../lib/parking.js';
import { roles } from '../../lib/roles.js';

export const vehiclePageSize = 25;
export const adminHistoryLimit = 25;

export const resources = {
  users: { path: '/admin/users', noun: 'akun', title: 'Akun pengguna', key: 'id', label: 'username' },
  rates: { path: '/admin/tarif', noun: 'tarif', title: 'Tarif parkir', key: 'vehicle_type', label: 'vehicle_type' },
  areas: { path: '/admin/area', noun: 'area', title: 'Area parkir', key: 'id', label: 'name' },
  vehicles: { path: '/admin/kendaraan', noun: 'kendaraan', title: 'Kendaraan', key: 'id', label: 'plate' }
};

export function adminListPath(section, { page = 1, plate = '' } = {}) {
  const { path } = resources[section];
  if (section !== 'vehicles') return path;
  const query = new URLSearchParams({ page: String(page), limit: String(vehiclePageSize) });
  if (plate) query.set('plate', plate);
  return `${path}?${query}`;
}

export function adminRecordPath(section, row) {
  const { path, key } = resources[section];
  const value = String(row[key]);
  // Router browser membuang segmen "." dan "..". API memangkas spasi pada jenis tarif.
  const segment = /^\.{1,2}$/.test(value) ? `${value} ` : value;
  return `${path}/${encodeURIComponent(segment)}`;
}

export function nextLogPath(cursor, range = {}) {
  const query = new URLSearchParams(range);
  if (cursor !== null && cursor !== undefined) query.set('before', String(cursor));
  return query.size ? `/admin/log?${query}` : '/admin/log';
}

export function adminHistoryFilter(mode, input) {
  return mode === 'code' ? ticketCode(input) : normalizePlate(input);
}

export async function loadAdminHistory(api, { mode, value, status, page }, signal) {
  const query = new URLSearchParams({ page, limit: adminHistoryLimit });
  if (value) query.set(mode, value);
  if (status) query.set('status', status);
  const response = await api(`/admin/riwayat?${query}`, { signal });
  if (!Array.isArray(response?.data) || response.page !== page || response.limit !== adminHistoryLimit ||
      !Number.isSafeInteger(response.count) || response.count < response.data.length) {
    throw new ApiError('Riwayat transaksi belum dapat dibaca.', { status: 200, code: 'INVALID_RESPONSE' });
  }
  return response;
}

export function isActive(value) {
  return value === true || value === 1;
}

export function editableRow(section, row, user) {
  return section !== 'users' || row.id !== user.id;
}

function textInput(value, maxLength) {
  const text = value.trim();
  return text.length > 0 && text.length <= maxLength ? text : null;
}

function positiveNumber(value) {
  if (!/^\d+$/.test(value.trim())) return null;
  const number = Number(value);
  return Number.isInteger(number) && number > 0 && number <= 2_147_483_647 ? number : null;
}

export function initialValues(section, row) {
  if (section === 'users') {
    return { username: row?.username ?? '', role: row?.role ?? '', active: isActive(row?.active), password: '' };
  }
  if (section === 'rates') {
    return { vehicle_type: row?.vehicle_type ?? '', hourly_rate: String(row?.hourly_rate ?? ''), active: isActive(row?.active) };
  }
  if (section === 'areas') {
    return { name: row?.name ?? '', capacity: String(row?.capacity ?? ''), active: isActive(row?.active), vehicle_type: row?.vehicle_type ?? '' };
  }
  return { plate: row?.plate ?? '', vehicle_type: row?.vehicle_type ?? '' };
}

function userBody(values, row, errors) {
  const username = textInput(values.username, 50);
  if (!row && !username) errors.username = 'Masukkan nama pengguna 1–50 karakter.';
  if (!Object.hasOwn(roles, values.role)) errors.role = 'Pilih peran akun.';
  if ((!row || values.password) && (values.password.length < 10 || values.password.length > 128)) {
    errors.password = 'Gunakan kata sandi 10–128 karakter.';
  }
  if (!row) return { username, role: values.role, password: values.password };

  const body = {};
  if (values.role !== row.role) body.role = values.role;
  if (values.active !== isActive(row.active)) body.active = values.active;
  if (values.password) body.password = values.password;
  return body;
}

function rateBody(values, row, errors) {
  const type = textInput(values.vehicle_type, 40)?.toLowerCase();
  const hourlyRate = positiveNumber(values.hourly_rate);
  if (!row && !type) errors.vehicle_type = 'Masukkan jenis kendaraan 1–40 karakter.';
  if (hourlyRate === null) errors.hourly_rate = 'Masukkan tarif sebagai bilangan bulat positif.';
  return row ? { hourly_rate: hourlyRate, active: values.active } : { vehicle_type: type, hourly_rate: hourlyRate };
}

function areaBody(values, row, errors) {
  const name = textInput(values.name, 100);
  // Baca kapasitas sebagai bilangan bulat dan periksa rentang 1 sampai 99. #validasi
  const capacity = positiveNumber(values.capacity);
  if (!name) errors.name = 'Masukkan nama area 1–100 karakter.';
  if (capacity === null || capacity > 99) errors.capacity = 'Masukkan kapasitas antara 1 dan 99.';
  const type = textInput(values.vehicle_type ?? '', 40)?.toLowerCase();
  if (!row && !type) errors.vehicle_type = 'Pilih jenis kendaraan dengan tarif aktif.';
  const body = row ? { name, capacity, active: values.active } : { name, capacity };
  if (type && type !== row?.vehicle_type) body.vehicle_type = type;
  return body;
}

function vehicleBody(values, row, errors) {
  const plate = normalizePlate(values.plate);
  const type = textInput(values.vehicle_type, 40)?.toLowerCase();
  if (!plate) errors.plate = 'Masukkan 3–12 huruf atau angka untuk nomor plat.';
  if (!type) errors.vehicle_type = 'Pilih jenis kendaraan dengan tarif aktif.';
  if (!row) return { plate, vehicle_type: type };

  const body = {};
  if (plate !== row.plate) body.plate = plate;
  if (type !== row.vehicle_type) body.vehicle_type = type;
  return body;
}

// Pilih pembentuk payload sesuai jenis data yang dikelola. #payload #crud
const buildBody = { users: userBody, rates: rateBody, areas: areaBody, vehicles: vehicleBody };

export function validateAdminChange(section, values, row) {
  const errors = {};
  const body = buildBody[section](values, row, errors);
  // Bandingkan isi form dengan baris lama untuk menemukan perubahan kosong. #validasi
  const unchanged = row && (section === 'rates' || section === 'areas')
    ? Object.entries(body).every(([key, value]) => key === 'active' ? value === isActive(row.active) : value === row[key])
    : Object.keys(body).length === 0;
  return { body, errors, unchanged: Boolean(unchanged) };
}

export function requireAdminResult(section, method, result, row) {
  const record = result?.data;
  const key = resources[section].key;
  const identifier = record?.[key];
  const identified = key === 'id' ? Number.isSafeInteger(identifier) && identifier > 0 :
    typeof identifier === 'string' && identifier.length > 0;
  // Harapkan hasil kosong untuk DELETE dan identitas data untuk simpan. #respons #crud
  const valid = method === 'DELETE' ? result === null : identified && (!row || row[key] === identifier);
  if (!valid) throw new ApiError('Hasil perubahan belum dapat diverifikasi.', { code: 'INVALID_RESPONSE' });
  return record;
}

const usedMessages = {
  users: 'Akun masih dirujuk oleh transaksi, log, atau permintaan parkir.',
  rates: 'Tarif masih dirujuk oleh kendaraan atau transaksi.',
  areas: 'Area masih terisi atau dirujuk oleh transaksi.',
  vehicles: 'Kendaraan memiliki riwayat transaksi.'
};

export function adminError(section, error) {
  if (error.code === 'DATA_IN_USE') {
    return section === 'vehicles' ? usedMessages[section] : `${usedMessages[section]} Gunakan status Nonaktif bila diperlukan.`;
  }
  if (error.code === 'CAPACITY_TOO_SMALL') return 'Kapasitas lebih kecil dari jumlah kendaraan yang terisi. Muat ulang data untuk melihat keterisian terbaru.';
  if (error.code === 'TICKET_NUMBER_IN_USE') return 'Kapasitas belum bisa diturunkan. Nomor tiket di atas kapasitas baru masih dipakai kendaraan yang sedang parkir.';
  if (error.code === 'AREA_TYPE_IN_USE') return 'Jenis kendaraan area tidak dapat diubah karena sudah memiliki riwayat parkir.';
  if (error.code === 'ALREADY_PARKED') return 'Kendaraan sedang parkir. Koreksi bisa dilakukan setelah kendaraan keluar.';
  if (error.code === 'RATE_UNAVAILABLE') return 'Jenis kendaraan ini belum memiliki tarif aktif.';
  if (error.code === 'DUPLICATE') return 'Data sudah ada. Periksa nama, jenis, atau nomor plat.';
  if (error.status === 403) return 'Akun ini tidak memiliki akses untuk melakukan tindakan tersebut.';
  if (error.status === 404) return 'Data sudah tidak ditemukan. Muat ulang daftar.';
  if (error.status === 400) return 'Server menolak isian. Periksa kembali data sebelum menyimpan.';
  return 'Permintaan belum berhasil. Coba lagi.';
}

export function adminWriteUncertain(error) {
  return isUncertain(error) || error.name === 'TimeoutError';
}
