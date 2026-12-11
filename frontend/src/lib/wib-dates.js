import { useEffect, useState } from 'react';

export const firstReportDate = '1001-01-01';
const lastReportDate = '9999-12-30';
const dayMilliseconds = 86_400_000;
const todayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta', calendar: 'iso8601', numberingSystem: 'latn',
  year: 'numeric', month: '2-digit', day: '2-digit'
});

export function todayWib(date = new Date()) {
  const parts = Object.fromEntries(todayFormatter.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function millisecondsToNextWibDay(now) {
  return Date.parse(`${todayWib(now)}T00:00:00+07:00`) + dayMilliseconds - now.getTime();
}

export function useTodayWib() {
  const [today, setToday] = useState(() => todayWib());
  useEffect(() => {
    let timer;
    function refresh() {
      clearTimeout(timer);
      const now = new Date();
      setToday(todayWib(now));
      timer = setTimeout(refresh, millisecondsToNextWibDay(now));
    }
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  return today;
}

function reportDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      value < firstReportDate || value > lastReportDate) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === value;
}

export function validateReportRange({ mulai, akhir }, now = new Date()) {
  // Periksa tanggal di kalender dan urutan awal sampai akhir. #tanggal #filter-tanggal #validasi
  if (!reportDate(mulai)) return { field: 'mulai', text: 'Isi tanggal mulai yang valid.' };
  if (!reportDate(akhir)) return { field: 'akhir', text: 'Isi tanggal akhir yang valid.' };
  const today = todayWib(now);
  if (mulai > today) return { field: 'mulai', text: 'Tanggal mulai tidak boleh melewati hari ini (WIB).' };
  if (akhir > today) return { field: 'akhir', text: 'Tanggal akhir tidak boleh melewati hari ini (WIB).' };
  if (akhir < mulai) return { field: 'akhir', text: 'Tanggal akhir harus sama atau setelah tanggal mulai.' };
  return null;
}
