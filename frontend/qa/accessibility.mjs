// Run from frontend after npm run build. Set RUANG_EDGE to a Chromium executable.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { preview } from 'vite';
import { startFixture, testAccounts, testCredentials, testTickets } from '../test/support/api-fixture.mjs';

async function waitFor(check, description) {
  const end = Date.now() + 10000;
  while (Date.now() < end) {
    const value = await check();
    if (value) return value;
    await delay(50);
  }
  throw new Error('Timed out: ' + description);
}

const edge = process.env.RUANG_EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const images = process.env.RUANG_REVIEW_IMAGES;
const profile = await mkdtemp(join(tmpdir(), 'ruang-a11y-'));
const fixture = await startFixture({ areaNames: ['Area A', 'Area B', 'Area C'], includeAreaBRevenue: true });
let server;
let browser;
let socket;
try {
  server = await preview({ preview: {
    host: '127.0.0.1', port: 0, proxy: { '/api': new URL(fixture.apiBase).origin }
  } });
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
  browser = spawn(edge, ['--headless', '--disable-gpu', '--no-first-run', '--disable-background-networking',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
  let launchError;
  browser.once('error', error => { launchError = error; });
  const portFile = await waitFor(async () => {
    if (launchError) throw launchError;
    if (browser.exitCode !== null) throw new Error('Browser stopped before DevTools was ready');
    try { return await readFile(join(profile, 'DevToolsActivePort'), 'utf8'); }
    catch (error) { if (error.code !== 'ENOENT' && error.code !== 'EBUSY') throw error; }
  }, 'browser DevTools');
  const tabs = await (await fetch('http://127.0.0.1:' + portFile.trim().split(/\r?\n/)[0] + '/json/list')).json();
  socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let sequence = 0;
  const pending = new Map();
  socket.addEventListener('message', ({ data }) => {
    const event = JSON.parse(data);
    pending.get(event.id)?.(event);
  });

  function cdp(method, params) {
    return new Promise((resolve, reject) => {
      const id = ++sequence;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error('DevTools timed out: ' + method));
      }, 10000);
      pending.set(id, ({ error, result }) => {
        clearTimeout(timer);
        pending.delete(id);
        if (error) reject(new Error(error.message));
        else resolve(result);
      });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression) {
    const { result, exceptionDetails } = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  }
  function key(key, windowsVirtualKeyCode) {
    const text = key === 'Enter' ? '\r' : undefined;
    const params = { key, code: key, windowsVirtualKeyCode };
    return cdp('Input.dispatchKeyEvent', { ...params, type: text ? 'keyDown' : 'rawKeyDown', text })
      .then(() => cdp('Input.dispatchKeyEvent', { ...params, type: 'keyUp' }));
  }
  const find = selector => 'document.querySelector(' + JSON.stringify(selector) + ')';
  const focus = selector => evaluate(find(selector) + '.focus(); undefined');
  const focused = selector => waitFor(() => evaluate('document.activeElement === ' + find(selector)), 'focus on ' + selector);
  const activate = async selector => { await focus(selector); await key('Enter', 13); };
  const heading = text => waitFor(() => evaluate('document.querySelector("h1")?.textContent === ' + JSON.stringify(text)), text);
  const present = selector => waitFor(() => evaluate('Boolean(' + find(selector) + ')'), selector);
  async function fill(selector, value) {
    await evaluate(find(selector) + '.focus(); document.activeElement.select(); undefined');
    await cdp('Input.insertText', { text: value });
  }
  async function choose(selector, value, elementType = 'HTMLSelectElement') {
    await evaluate(`(() => {
      const element = ${find(selector)};
      Object.getOwnPropertyDescriptor(${elementType}.prototype, 'value').set.call(element, ${JSON.stringify(value)});
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
  }
  async function viewport(width, height) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, mobile: false, deviceScaleFactor: 1 });
  }
  async function shot(name) {
    await evaluate('document.fonts.ready.then(() => new Promise(resolve => requestAnimationFrame(() => resolve(true))))');
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'), 'overflow on ' + name);
    if (!images) return;
    await mkdir(images, { recursive: true });
    const result = await cdp('Page.captureScreenshot', { format: 'png' });
    await writeFile(join(images, name + '.png'), Buffer.from(result.data, 'base64'));
  }
  async function responsive(name) {
    await viewport(1440, 900);
    await evaluate('scrollTo(0,0); undefined');
    await shot(name + '-desktop');
    await viewport(390, 844);
    await evaluate('scrollTo(0,0); undefined');
    await shot(name + '-hp');
    await viewport(320, 700);
    await evaluate('scrollTo(0,0); undefined');
    await shot(name + '-sempit');
    await viewport(390, 844);
  }
  function stage(label) {
    return waitFor(() => evaluate(`[...document.querySelectorAll('.departure-steps [aria-current="step"]')]
      .map(step => step.textContent.trim()).join() === ${JSON.stringify(label)}`), 'departure step ' + label);
  }
  async function invalid(selector, message) {
    await waitFor(() => evaluate(`(() => {
      const input = ${find(selector)};
      const error = document.getElementById(input.getAttribute('aria-describedby')?.split(' ')[0]);
      return input.getAttribute('aria-invalid') === 'true' && error?.textContent.includes(${JSON.stringify(message)});
    })()`), 'associated error: ' + message);
    await focused(selector);
  }
  async function login(role, title) {
    await heading('Masuk');
    await fill('#username', testAccounts[role]);
    await fill('#password', testCredentials.password);
    await key('Enter', 13);
    await heading(title);
  }
  async function logout() {
    await activate('.work-account .work-logout');
    await heading('Masuk');
  }

  await viewport(1440, 900);
  await cdp('Page.navigate', { url: origin + '/masuk' });
  await heading('Masuk');
  await key('Tab', 9);
  await focused('.skip-link');
  await key('Enter', 13);
  await focused('#konten');
  await responsive('login');
  await activate('.auth-toggle');
  assert.equal(await evaluate('document.querySelector(".auth-toggle").getAttribute("aria-pressed")'), 'true');
  assert.equal(await evaluate('document.getElementById("password").type'), 'text');
  await key('Enter', 13);
  assert.equal(await evaluate('document.querySelector(".auth-toggle").getAttribute("aria-pressed")'), 'false');
  assert.equal(await evaluate('document.getElementById("password").type'), 'password');

  await login('petugas_masuk', 'Kendaraan masuk');
  await waitFor(() => evaluate('!document.querySelector(".operator-entry-form button[type=submit]").disabled'), 'entry options');
  const entrySubmit = '.operator-entry-form button[type=submit]';
  const plate = '.operator-entry-form input';
  const type = '.operator-entry-form select:first-of-type';
  const area = '.operator-fields .field:nth-child(2) select';
  await choose(type, 'motor');
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('.capacity-summary dd')].map(cell => cell.textContent)`),
    ['2', '29', '2', '27']);
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('.capacity-list li > strong')].map(name => name.textContent)`),
    ['Area A', 'Area C']);
  assert.equal(await evaluate('document.querySelectorAll(".capacity-list meter").length'), 2);
  assert.equal(await evaluate('document.querySelector(".capacity-list li:last-child .status-label").textContent'), 'Penuh');
  assert.equal(await evaluate(`[...${find(area)}.options].find(option => option.value === '3').disabled`), true);
  await choose(area, '1');
  assert.equal(await evaluate(find(area) + '.value'), '1');
  await choose(type, 'mobil');
  assert.equal(await evaluate(find(area) + '.value'), '');
  assert.deepEqual(await evaluate(`[...${find(area)}.options].map(option => option.value)`), ['', '2']);
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('.capacity-summary dd')].map(cell => cell.textContent)`),
    ['1', '12', '0', '12']);
  await choose(type, 'motor');
  await responsive('masuk');
  await evaluate('document.querySelector(".capacity-panel").scrollIntoView({block:"start"}); undefined');
  await shot('masuk-kapasitas-hp');
  await viewport(1440, 900);
  await evaluate('document.querySelector(".capacity-panel").scrollIntoView({block:"start"}); undefined');
  await shot('masuk-kapasitas-desktop');
  await viewport(390, 844);
  await choose(type, '');
  await activate(entrySubmit);
  await invalid(plate, 'Nomor plat');
  await fill(plate, 'B9123QA');
  await activate(entrySubmit);
  await invalid(type, 'Pilih jenis kendaraan');
  assert.equal(await evaluate(find(area) + '.getAttribute("aria-invalid")'), 'true');
  assert.equal(fixture.requests.filter(call => call.method === 'POST' && call.path === '/api/parkir/masuk').length, 0);
  await shot('masuk-validasi-hp');
  await logout();

  await login('petugas_keluar', 'Kendaraan keluar');
  await stage('Cari tiket');
  await responsive('keluar');
  const lookup = '.exit-search input';
  await activate('.exit-search button[type=submit]');
  await invalid(lookup, 'Masukkan kode tiket');
  await fill(lookup, '00000000-0000-4000-8000-000000000099');
  await activate('.exit-search-actions button[type=button]');
  await invalid(lookup, 'untuk membuka riwayat');
  await activate('.exit-search button[type=submit]');
  await present('.exit-search [role=alert]');
  assert.equal(await evaluate(find(lookup) + '.hasAttribute("aria-invalid")'), false);
  await fill(lookup, testTickets.active);
  await key('Enter', 13);
  await present('.exit-verification');
  await stage('Verifikasi');
  const verification = '.exit-verification input:not([type=checkbox])';
  await fill(verification, 'B9999QA');
  await key('Enter', 13);
  await invalid(verification, 'Plat tidak cocok');
  await shot('keluar-verifikasi-hp');
  await viewport(1440, 900);
  await evaluate('scrollTo(0,0); undefined');
  await shot('keluar-verifikasi-desktop');
  await viewport(390, 844);
  await logout();

  await login('admin', 'Akun pengguna');
  await present('.admin-text-action');
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('.admin-metrics dt')].map(item => item.textContent)`),
    ['Total akun', 'Aktif', 'Nonaktif']);
  await responsive('admin');
  assert.ok(await evaluate(`[...document.querySelectorAll('.admin-text-action')].every(button => {
    const label = document.createRange();
    label.selectNodeContents(button);
    return label.getClientRects().length === 1;
  })`), 'mobile action labels stay on one line');
  const deleteAction = '.admin-table .admin-delete-action';
  await activate(deleteAction);
  await present('dialog[open]');
  await key('Escape', 27);
  await focused(deleteAction);
  await activate('.admin-menu-toggle');
  const areaLink = '.admin-sidebar-nav a[href="/admin/area"]';
  await activate(areaLink);
  await heading('Area parkir');
  await present('.admin-metrics');
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('.admin-metrics dd')].map(item => item.textContent)`),
    ['3', '41', '2', '39']);
  await responsive('admin-area');
  await activate('.admin-menu-toggle');
  const historyLink = '.admin-sidebar-nav a[href="/admin/riwayat"]';
  await focus(historyLink);
  await evaluate('scrollTo(0, document.documentElement.scrollHeight); undefined');
  assert.ok(await evaluate('scrollY > 0'), 'mobile module can be navigated while scrolled');
  await key('Enter', 13);
  await heading('Riwayat parkir');
  await focused('#konten');
  await waitFor(() => evaluate('scrollY === 0'), 'new module at top');
  await present('#admin-history-results');
  fixture.failNext({ method: 'GET', path: '/api/admin/riwayat' });
  await activate('.admin-history-filter button[type=submit]');
  await focused('.admin-list-actions button');
  await key('Enter', 13);
  await focused('#admin-history-results');
  await activate('.admin-menu-toggle');
  await activate('.admin-sidebar-nav a[href="/admin/log"]');
  await heading('Log aktivitas');
  const logStart = '.admin-log-filter input[name="mulai"]';
  const logEnd = '.admin-log-filter input[name="akhir"]';
  const nextDay = new Date(Date.parse(fixture.today + 'T00:00:00Z') + 86_400_000).toISOString().slice(0, 10);
  assert.equal(await evaluate(find(logStart) + '.max'), fixture.today);
  assert.equal(await evaluate(find(logEnd) + '.max'), fixture.today);
  await choose(logStart, fixture.today, 'HTMLInputElement');
  await choose(logEnd, nextDay, 'HTMLInputElement');
  await activate('.admin-log-filter button[type=submit]');
  await invalid(logEnd, 'hari ini');
  await choose(logEnd, fixture.today, 'HTMLInputElement');
  await activate('.admin-log-filter button[type=submit]');
  await waitFor(() => fixture.requests.some(call => call.path === '/api/admin/log' &&
    call.query.mulai === fixture.today && call.query.akhir === fixture.today), 'rentang log WIB');
  await activate('.admin-menu-toggle');
  await activate('.admin-sidebar-account button');

  fixture.failNext({ method: 'GET', path: '/api/laporan/pendapatan' });
  await login('owner', 'Pendapatan parkir');
  await present('.revenue-error button');
  await activate('.revenue-error button');
  await focused('.revenue-transactions h2');
  await present('.revenue-chart-row');
  await present('.revenue-area-row');
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('.revenue-area-row dt')].map(area => area.textContent)`),
    ['Area A', 'Area B']);
  assert.equal(await evaluate('document.querySelector(".revenue-average").textContent'), 'Rp4.000');
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('.revenue-filter input[type=date]')].map(input => input.max)`),
    [fixture.today, fixture.today]);
  const ownerEnd = '.revenue-filter .field:nth-child(2) input';
  await choose(ownerEnd, nextDay, 'HTMLInputElement');
  await activate('.revenue-filter button[type=submit]');
  await invalid(ownerEnd, 'hari ini');
  await choose(ownerEnd, fixture.today, 'HTMLInputElement');
  await cdp('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: profile });
  await activate('.revenue-export button');
  const pdfBytes = await waitFor(async () => {
    try { return await readFile(join(profile, `laporan-ruang-${fixture.today}-${fixture.today}.pdf`)); }
    catch (error) { if (error.code !== 'ENOENT' && error.code !== 'EBUSY') throw error; }
  }, 'file PDF Owner');
  assert.equal(pdfBytes.subarray(0, 5).toString(), '%PDF-');
  await responsive('owner');
  async function reportPanelsShareRow() {
    return evaluate(`(() => {
      const summary = document.querySelector('.revenue-summary').getBoundingClientRect();
      const chart = document.querySelector('.revenue-distribution').getBoundingClientRect();
      return Math.abs(summary.top - chart.top) < 1 && chart.left >= summary.right;
    })()`);
  }
  assert.equal(await reportPanelsShareRow(), false, 'report panels stack on phones');
  await evaluate('document.querySelector(".revenue-areas").scrollIntoView({block:"start"}); undefined');
  await shot('owner-rinci-hp');
  await viewport(1440, 900);
  assert.equal(await reportPanelsShareRow(), true, 'report panels align side by side on desktop');
  await evaluate('document.querySelector(".revenue-transactions").scrollIntoView({block:"start"}); undefined');
  await shot('owner-rinci-desktop');
  await logout();

  await login('petugas_keluar', 'Kendaraan keluar');
  await fill(lookup, testTickets.active);
  await key('Enter', 13);
  await present('.exit-verification');
  await stage('Verifikasi');
  await fill(verification, 'B1234DM');
  await key('Enter', 13);
  await present('.exit-tender');
  await stage('Pembayaran');
  await fill('.exit-tender input', '2000');
  assert.ok(await evaluate('document.querySelector(".exit-tender button[type=submit]").disabled'));
  await viewport(1440, 900);
  await evaluate('scrollTo(0,0); undefined');
  await shot('keluar-pembayaran-desktop');
  await viewport(390, 844);
  await evaluate('document.querySelector(".exit-payment").scrollIntoView({block:"start"}); undefined');
  await shot('keluar-pembayaran-kurang-hp');
  await fill('.exit-tender input', '6000');
  await shot('keluar-pembayaran-siap-hp');
  await activate('.exit-tender button[type=submit]');
  await heading('Pembayaran tersimpan');
  await stage('Cetak struk');
  await responsive('keluar-struk');
  console.log('Keyboard, focus, validation, retry, and responsive layout passed for all five interfaces.');
} finally {
  socket?.close();
  if (browser?.pid && browser.exitCode === null) {
    const closed = once(browser, 'close');
    browser.kill();
    await closed;
  }
  try { await server?.close(); }
  finally { await fixture.close(); }
}
