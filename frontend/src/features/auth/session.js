import { ApiError, request } from '../../lib/api.js';
import { roles } from '../../lib/roles.js';

export const sessionStorageKey = 'ruang.auth.v1';
const expiredMessage = 'Sesi berakhir. Masuk kembali dengan akun Anda.';
const tokenPattern = /^[a-f0-9]{64}$/;

function isValidSession(session) {
  return typeof session?.token === 'string' && tokenPattern.test(session.token) &&
    Number.isFinite(session.expiresAt) && session.expiresAt > 0;
}

function isKnownUser(user) {
  return Number.isInteger(user?.id) && user.id > 0 && typeof user.username === 'string' &&
    user.username.length > 0 && Object.hasOwn(roles, user.role);
}

function readSession(storage) {
  try {
    // Baca token dan waktu berlaku dari penyimpanan tab. #token
    const session = JSON.parse(storage?.getItem(sessionStorageKey) ?? 'null');
    return isValidSession(session) ? session : null;
  } catch {
    return null;
  }
}

function saveSession(storage, session) {
  try {
    // Simpan sesi sebagai JSON atau hapus rekaman saat sesi ditutup. #token #penyimpanan-tab
    if (session) storage?.setItem(sessionStorageKey, JSON.stringify(session));
    else storage?.removeItem(sessionStorageKey);
  } catch {
    // Tetap gunakan sesi dalam memori jika browser membatasi penyimpanan tab.
  }
}

function invalidSession() {
  return new ApiError('Respons sesi tidak dapat digunakan.', { code: 'INVALID_RESPONSE' });
}

export function createSessionController({ storage, send = request, now = Date.now } = {}) {
  let session = readSession(storage);
  let state = { status: session ? 'checking' : 'anonymous', user: null, sessionMessage: '', expiresAt: session?.expiresAt };
  let revision = 0;
  let restoreRequest;
  const subscribers = new Set();

  function publish(status, user = null, sessionMessage = '') {
    state = { status, user, sessionMessage, expiresAt: session?.expiresAt };
    for (const subscriber of subscribers) subscriber();
  }

  function clearSession(message = '') {
    revision++;
    session = null;
    saveSession(storage, null);
    publish('anonymous', null, message);
  }

  function expire() {
    if (session && now() >= session.expiresAt) clearSession(expiredMessage);
  }

  async function verifyStoredSession() {
    expire();
    // Simpan rujukan sesi yang sedang diperiksa.
    const saved = session;
    if (!saved) return;
    const operation = ++revision;
    publish('checking');

    try {
      // Periksa token ke API dan ambil profil akun dari respons. #sesi
      const user = (await send('/auth/me', { token: saved.token }))?.data;
      // Abaikan hasil lama jika operasi sesi yang lebih baru sudah dimulai.
      if (operation !== revision) return;
      if (!isKnownUser(user)) throw invalidSession();
      expire();
      if (session === saved) publish('authenticated', user);
    } catch (error) {
      if (operation !== revision) return;
      // Hapus sesi yang ditolak dengan 401. Galat lain masih bisa dicoba ulang. #401 #sesi
      if (error.status === 401) clearSession(expiredMessage);
      else publish('unavailable', null, 'Sesi belum dapat diperiksa. Coba lagi.');
    }
  }

  function retrySession() {
    restoreRequest ??= verifyStoredSession().finally(() => { restoreRequest = undefined; });
    return restoreRequest;
  }

  async function signIn({ username, password }) {
    const operation = ++revision;
    // Kirim kredensial dengan POST dan ambil data sesi dari respons. #login
    const data = (await send('/auth/login', { method: 'POST', body: { username, password } }))?.data;
    if (operation !== revision) return;
    const next = { token: data?.token, expiresAt: Date.parse(data?.expires_at) };
    // Periksa token, masa berlaku, dan profil sebelum membuka akses UI. #token #validasi
    if (!isValidSession(next) || !isKnownUser(data?.user) || next.expiresAt <= now()) {
      throw invalidSession();
    }
    // Simpan sesi dan beri tahu komponen bahwa akun sudah masuk. #sesi
    session = next;
    saveSession(storage, next);
    publish('authenticated', data.user);
  }

  async function signOut() {
    // Tutup sesi di tab dan simpan token lama untuk permintaan logout. #logout
    const token = session?.token;
    clearSession();
    const operation = revision;
    if (!token) return;

    try {
      // Minta server mencabut token yang baru saja dikeluarkan dari tab. #logout
      await send('/auth/logout', { method: 'POST', token });
    } catch (error) {
      if (operation === revision && error.status !== 401) {
        publish('anonymous', null, 'Sesi pada perangkat ini sudah ditutup. Pencabutan di server belum terkonfirmasi.');
      }
    }
  }

  async function api(path, options) {
    expire();
    const active = session;
    if (!active || state.status !== 'authenticated') {
      throw new ApiError('Masuk diperlukan.', { status: 401, code: 'UNAUTHENTICATED' });
    }

    let result;
    try {
      // Sertakan token aktif saat fitur memanggil API. #token #api
      result = await send(path, { ...options, token: active.token });
    } catch (error) {
      // Hapus sesi hanya jika 401 berasal dari permintaan milik sesi yang masih aktif. #401
      if (error.status === 401 && session === active) clearSession(expiredMessage);
      throw error;
    }
    expire();
    if (session !== active) {
      throw new ApiError('Sesi untuk permintaan ini sudah berakhir.', { status: 401, code: 'SESSION_CHANGED' });
    }
    return result;
  }

  function subscribe(listener) {
    subscribers.add(listener);
    return () => subscribers.delete(listener);
  }

  return { subscribe, getSnapshot: () => state, retrySession, signIn, signOut, api, expire };
}
