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
    const session = JSON.parse(storage?.getItem(sessionStorageKey) ?? 'null');
    return isValidSession(session) ? session : null;
  } catch {
    return null;
  }
}

function saveSession(storage, session) {
  try {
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
    const saved = session;
    if (!saved) return;
    const operation = ++revision;
    publish('checking');

    try {
      const user = (await send('/auth/me', { token: saved.token }))?.data;
      if (operation !== revision) return;
      if (!isKnownUser(user)) throw invalidSession();
      expire();
      if (session === saved) publish('authenticated', user);
    } catch (error) {
      if (operation !== revision) return;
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
    const data = (await send('/auth/login', { method: 'POST', body: { username, password } }))?.data;
    if (operation !== revision) return;
    const next = { token: data?.token, expiresAt: Date.parse(data?.expires_at) };
    if (!isValidSession(next) || !isKnownUser(data?.user) || next.expiresAt <= now()) {
      throw invalidSession();
    }
    session = next;
    saveSession(storage, next);
    publish('authenticated', data.user);
  }

  async function signOut() {
    const token = session?.token;
    clearSession();
    const operation = revision;
    if (!token) return;

    try {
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
      result = await send(path, { ...options, token: active.token });
    } catch (error) {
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
