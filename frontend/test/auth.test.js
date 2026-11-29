import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, request } from '../src/lib/api.js';
import { roleHomePath } from '../src/lib/roles.js';
import { createSessionController, sessionStorageKey } from '../src/features/auth/session.js';
import { startFixture, testAccounts, testCredentials } from './support/api-fixture.mjs';

const checkpoint = Date.parse('2026-11-27T10:00:00.000Z');
const firstToken = 'a'.repeat(64);
const nextToken = 'b'.repeat(64);
const users = {
  petugas_masuk: { id: 1, username: 'contoh_masuk', role: 'petugas_masuk' },
  petugas_keluar: { id: 2, username: 'contoh_keluar', role: 'petugas_keluar' }
};

function memoryStorage() {
  const entries = new Map();
  return {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: key => entries.delete(key)
  };
}

function loginEnvelope(token = firstToken, user = users.petugas_masuk, expiry = checkpoint + 60000) {
  return { data: { token, user, expires_at: new Date(expiry).toISOString() } };
}

test('login dan tujuan empat peran, pemulihan tab, otorisasi, dan pencabutan sesi melalui API simulasi', async t => {
  const fixture = await startFixture();
  t.after(() => fixture.close());
  const send = (path, options) => request(path, { ...options, baseUrl: fixture.apiBase });
  const destinations = {
    petugas_masuk: '/petugas-masuk',
    petugas_keluar: '/petugas-keluar',
    admin: '/admin/akun',
    owner: '/owner/pendapatan'
  };

  const access = createSessionController({ send });
  await assert.rejects(access.signIn({ username: testAccounts.admin, password: 'uji-salah' }),
    { status: 401, code: 'LOGIN_FAILED' });
  assert.equal(access.getSnapshot().status, 'anonymous');

  for (const [role, username] of Object.entries(testAccounts)) {
    const storage = memoryStorage();
    const session = createSessionController({ send, storage });
    await session.signIn({ username, password: testCredentials.password });
    const actor = session.getSnapshot().user;
    assert.equal(actor.role, role);
    assert.equal(roleHomePath(actor.role), destinations[role]);
    const stored = JSON.parse(storage.getItem(sessionStorageKey));
    assert.deepEqual(Object.keys(stored).sort(), ['expiresAt', 'token']);
    assert.equal(stored.token.length, 64);

    const restored = createSessionController({ send, storage });
    assert.equal(restored.getSnapshot().status, 'checking');
    await restored.retrySession();
    assert.deepEqual(restored.getSnapshot().user, actor);
    if (role !== 'admin') {
      await assert.rejects(restored.api('/admin/users'), { status: 403, code: 'FORBIDDEN' });
      assert.equal(restored.getSnapshot().status, 'authenticated');
    }

    await restored.signOut();
    assert.equal(restored.getSnapshot().status, 'anonymous');
    assert.equal(storage.getItem(sessionStorageKey), null);
    await assert.rejects(send('/auth/me', { token: stored.token }), { status: 401, code: 'UNAUTHENTICATED' });
  }
  assert.equal(roleHomePath('pengendara'), '/masuk');
  assert.equal(roleHomePath('sistem'), '/masuk');
});

test('sesi aktif yang ditolak server segera ditutup pada frontend', async t => {
  const fixture = await startFixture();
  t.after(() => fixture.close());
  const storage = memoryStorage();
  const send = (path, options) => request(path, { ...options, baseUrl: fixture.apiBase });
  const session = createSessionController({ send, storage });
  await session.signIn({ username: testAccounts.petugas_masuk, password: testCredentials.password });
  fixture.invalidateSessions(testAccounts.petugas_masuk);

  await assert.rejects(session.api('/area'), { status: 401, code: 'UNAUTHENTICATED' });
  assert.equal(session.getSnapshot().status, 'anonymous');
  assert.match(session.getSnapshot().sessionMessage, /Sesi berakhir/);
  assert.equal(storage.getItem(sessionStorageKey), null);
});

test('gangguan verifikasi mempertahankan sesi dan dua pemeriksaan serentak berbagi satu permintaan', async () => {
  const storage = memoryStorage();
  storage.setItem(sessionStorageKey, JSON.stringify({ token: firstToken, expiresAt: checkpoint + 60000 }));
  let attempts = 0;
  const session = createSessionController({
    storage,
    now: () => checkpoint,
    send: async (path, { token }) => {
      assert.equal(path, '/auth/me');
      assert.equal(token, firstToken);
      attempts++;
      if (attempts === 1) throw new ApiError('Offline');
      return { data: users.petugas_masuk };
    }
  });

  const promise = session.retrySession();
  assert.equal(promise, session.retrySession());
  await promise;
  assert.equal(attempts, 1);
  assert.equal(session.getSnapshot().status, 'unavailable');
  assert.ok(storage.getItem(sessionStorageKey));
  await session.retrySession();
  assert.equal(attempts, 2);
  assert.equal(session.getSnapshot().status, 'authenticated');
});

test('kedaluwarsa lokal mencegah permintaan kerja tambahan', async () => {
  let now = checkpoint;
  const storage = memoryStorage();
  const session = createSessionController({
    storage,
    now: () => now,
    send: async path => {
      assert.equal(path, '/auth/login');
      return loginEnvelope();
    }
  });
  await session.signIn({ username: 'contoh_masuk', password: 'uji' });
  now += 60000;
  await assert.rejects(session.api('/area'), { status: 401 });
  assert.equal(session.getSnapshot().status, 'anonymous');
  assert.match(session.getSnapshot().sessionMessage, /Sesi berakhir/);
  assert.equal(storage.getItem(sessionStorageKey), null);
});

test('respons terlambat sesi lama tidak menutup atau memperbarui sesi akun baru', async () => {
  let rejectOld;
  let resolveOld;
  const oldDenied = new Promise((_, reject) => { rejectOld = reject; });
  const oldSuccess = new Promise(resolve => { resolveOld = resolve; });
  const session = createSessionController({
    now: () => checkpoint,
    send: async (path, { body, token }) => {
      if (path === '/auth/login') {
        return body.username === users.petugas_masuk.username ?
          loginEnvelope() : loginEnvelope(nextToken, users.petugas_keluar);
      }
      assert.equal(token, firstToken);
      if (path === '/auth/logout') return null;
      return path === '/area' ? oldDenied : oldSuccess;
    }
  });
  await session.signIn({ username: users.petugas_masuk.username, password: 'uji' });
  const denied = session.api('/area');
  const success = session.api('/parkir/jenis');
  await session.signOut();
  await session.signIn({ username: users.petugas_keluar.username, password: 'uji' });

  rejectOld(new ApiError('Sesi lama berakhir', { status: 401 }));
  resolveOld({ data: ['lama'] });
  await assert.rejects(denied, { status: 401 });
  await assert.rejects(success, { code: 'SESSION_CHANGED' });
  assert.deepEqual(session.getSnapshot().user, users.petugas_keluar);
});
