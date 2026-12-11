const grouped = new Intl.NumberFormat('id-ID');
const dateWib = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  day: 'numeric',
  month: 'short',
  year: 'numeric'
});
const timeWib = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23'
});

export function formatRupiah(value) {
  // Gunakan BigInt agar nominal dari string digit tetap tepat saat diformat. #rupiah
  if (typeof value === 'string' && /^\d+$/.test(value)) {
    return `Rp${grouped.format(BigInt(value))}`;
  }
  if ((typeof value === 'bigint' && value >= 0n) || (Number.isSafeInteger(value) && value >= 0)) {
    return `Rp${grouped.format(value)}`;
  }
  return '—';
}

function parseDate(value) {
  if (value === null || value === undefined || value === '') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDate(value) {
  const date = parseDate(value);
  return date ? dateWib.format(date) : '—';
}

export function formatDateTime(value) {
  const date = parseDate(value);
  if (!date) return '—';
  const milliseconds = date.getUTCMilliseconds();
  const fraction = milliseconds ? `,${String(milliseconds).padStart(3, '0')}` : '';
  // Tampilkan tanggal dan jam dalam WIB dengan milidetik jika ada. #tanggal #wib
  return `${dateWib.format(date)}, ${timeWib.format(date)}${fraction} WIB`;
}

export function formatVehicleType(value) {
  const text = typeof value === 'string' ? value.trim().toLocaleLowerCase('id-ID') : '';
  return text ? text.replace(/^\p{L}/u, letter => letter.toLocaleUpperCase('id-ID')) : '—';
}

export function formatDuration(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^\d+$/.test(value))) {
    return '—';
  }
  const seconds = Number(value);
  if (!Number.isSafeInteger(seconds) || seconds < 0) return '—';
  // Tampilkan detik untuk durasi singkat. Setelah itu gunakan hari, jam, dan menit. #durasi
  if (seconds < 60) return `${seconds} detik`;
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor(seconds / 3600) % 24;
  const minutes = Math.floor(seconds / 60) % 60;
  return [[days, 'hari'], [hours, 'jam'], [minutes, 'menit']]
    .filter(([amount]) => amount > 0)
    .map(([amount, unit]) => `${amount} ${unit}`)
    .join(' ');
}
