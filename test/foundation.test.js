import test from 'node:test';
import assert from 'node:assert/strict';
import { request as httpRequest } from 'node:http';
import { hashPassword, verifyPassword, positiveInt, passwordValue, transaction, tokenHash, newToken } from '../src/core.js';
import { createApp } from '../src/app.js';

test('password di-hash dengan salt dan diverifikasi',async () => {
  const first = await hashPassword('contoh-password');
  const second = await hashPassword('contoh-password');
  assert.notEqual(first,second);
  assert.equal(await verifyPassword('contoh-password',first),true);
  assert.equal(await verifyPassword('password-salah',first),false);
});
test('validasi kapasitas menolak nol, negatif, pecahan, dan string',() => {
  for (const value of [0,-1,1.5,'10',null,NaN,Infinity,2147483648]) assert.throws(() => positiveInt(value,'capacity'));
  assert.equal(positiveInt(10,'capacity'),10);
});
test('password lemah ditolak',() => {
  for (const value of ['', 'pendek', null, 'x'.repeat(129)]) assert.throws(() => passwordValue(value));
});
test('token sesi acak dan hash satu arah',() => {
  const token = newToken();
  assert.match(token,/^[a-f0-9]{64}$/);
  assert.notEqual(token,newToken());
  assert.notEqual(tokenHash(token),token);
});
test('transaksi berhasil commit dan release',async () => {
  const calls = [];
  const c = {beginTransaction:async () => calls.push('begin'),commit:async () => calls.push('commit'),rollback:async () => calls.push('rollback'),release:() => calls.push('release')};
  const result = await transaction({getConnection:async () => c},async () => {calls.push('work'); return 12;});
  assert.equal(result,12);
  assert.deepEqual(calls,['begin','work','commit','release']);
});
for (const stage of ['work','commit']) test(`kegagalan ${stage} rollback dan release`,async () => {
  const calls = [];
  const failure = new Error('DB unavailable');
  const c = {beginTransaction:async () => {},commit:async () => {if(stage==='commit') throw failure;},rollback:async () => calls.push('rollback'),release:() => calls.push('release')};
  await assert.rejects(transaction({getConnection:async () => c},async () => {if(stage==='work') throw failure;}),failure);
  assert.deepEqual(calls,['rollback','release']);
});
async function withApi(pool,run) {
  const server = createApp(pool).listen(0,'127.0.0.1');
  await new Promise(resolve => server.once('listening',resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  // Port loopback yang dipilih Windows dapat masuk daftar port terlarang Fetch.
  const request = (path, { body, ...options } = {}) => new Promise((resolve, reject) => {
    const outgoing = httpRequest(base + path, options, async incoming => {
      try {
        const chunks = [];
        for await (const chunk of incoming) chunks.push(chunk);
        resolve(new Response(chunks.length ? Buffer.concat(chunks) : null, {
          status: incoming.statusCode, headers: incoming.headers
        }));
      } catch (error) {
        reject(error);
      }
    });
    outgoing.on('error', reject);
    outgoing.end(body);
  });
  try { await run(request); }
  finally { await new Promise(resolve => server.close(resolve)); }
}
const bearer = {Authorization:`Bearer ${'a'.repeat(64)}`};
for (const role of ['petugas_masuk','petugas_keluar','owner']) test(`${role} tidak dapat mengelola admin`,async () => {
  await withApi({execute:async () => [[{id:2,role}]]},async request => {
    const response = await request('/api/admin/users',{headers:bearer});
    assert.equal(response.status,403);
    assert.equal((await response.json()).error.code,'FORBIDDEN');
  });
});
test('akses tanpa token ditolak',async () => {
  await withApi({},async request => assert.equal((await request('/api/admin/users')).status,401));
});
test('sesi tidak ditemukan ditolak',async () => {
  await withApi({execute:async () => [[]]},async request => assert.equal((await request('/api/auth/me',{headers:bearer})).status,401));
});
test('login sukses menyimpan hash token dan logout menghapus sesi',async () => {
  const hash = await hashPassword('password-pengujian');
  const user = {id:1,username:'admin',role:'admin',active:1,password_hash:hash};
  let saved;
  const pool = {execute:async (sql,params) => {
    if (sql.startsWith('SELECT id,username')) return [[user]];
    if (sql.startsWith('SELECT u.id')) return [saved === params[0] ? [{id:1,username:'admin',role:'admin'}] : []];
    if (sql.startsWith('DELETE FROM sessions')) {saved=null; return [{}];}
    throw new Error('Unexpected SQL');
  }, getConnection:async () => ({
    beginTransaction:async () => {}, commit:async () => {}, rollback:async () => {}, release:() => {},
    execute:async (sql,params) => {
      if (sql.endsWith('FOR UPDATE')) return [[user]];
      if (sql.startsWith('INSERT INTO sessions')) { saved=params[0]; return [{}]; }
      throw new Error('Unexpected transaction SQL');
    }
  })};
  await withApi(pool,async request => {
    const login = await request('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'admin',password:'password-pengujian'})});
    assert.equal(login.status,200);
    const {data} = await login.json();
    assert.equal(saved,tokenHash(data.token));
    assert.equal(data.user.password_hash,undefined);
    const headers = {Authorization:`Bearer ${data.token}`};
    assert.equal((await request('/api/auth/me',{headers})).status,200);
    assert.equal((await request('/api/auth/logout',{method:'POST',headers})).status,204);
    assert.equal((await request('/api/auth/me',{headers})).status,401);
  });
});
test('perubahan kredensial saat login membatalkan penyimpanan sesi',async () => {
  const user = {id:1,username:'admin',role:'admin',active:1,password_hash:await hashPassword('password-lama')};
  const changed = {...user,password_hash:await hashPassword('password-baru')};
  const statements = [];
  const pool = {
    execute:async () => [[user]],
    getConnection:async () => ({
      beginTransaction:async () => {}, commit:async () => statements.push('commit'),
      rollback:async () => statements.push('rollback'), release:() => statements.push('release'),
      execute:async sql => {
        assert.match(sql,/FOR UPDATE$/);
        return [[changed]];
      }
    })
  };
  await withApi(pool,async request => {
    const response = await request('/api/auth/login',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({username:user.username,password:'password-lama'})
    });
    assert.equal(response.status,401);
    assert.equal((await response.json()).error.code,'LOGIN_FAILED');
    assert.deepEqual(statements,['rollback','release']);
  });
});
test('percobaan login gagal dibatasi sebelum query atau verifikasi berikutnya',async () => {
  let reads = 0;
  await withApi({execute:async () => { reads++; return [[]]; }},async request => {
    const submit = () => request('/api/auth/login',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({username:'audit',password:'nilai-pengujian'})
    });
    for (let i = 0; i < 10; i++) assert.equal((await submit()).status,401);
    const blocked = await submit();
    assert.equal(blocked.status,429);
    assert.ok(Number(blocked.headers.get('Retry-After')) > 0);
    assert.equal((await blocked.json()).error.code,'LOGIN_THROTTLED');
    assert.equal(reads,10);
  });
});
test('health tanpa Origin tetap tersedia dan gangguan DB menghasilkan pesan terkontrol',async () => {
  let ready = true;
  await withApi({query:async () => { if (!ready) throw new Error('audit internal detail'); }},async request => {
    const healthy = await request('/api/health');
    assert.equal(healthy.status,200);
    assert.deepEqual(await healthy.json(),{data:{status:'ok'}});
    assert.equal(healthy.headers.get('Access-Control-Allow-Origin'),null);
    assert.equal(healthy.headers.get('Vary'),'Origin');
    ready = false;
    const degraded = await request('/api/health');
    assert.equal(degraded.status,503);
    assert.deepEqual(await degraded.json(),{error:{code:'DATABASE_UNAVAILABLE',message:'Basis data belum tersedia'}});
    ready = true;
    assert.equal((await request('/api/health')).status,200);
  });
});
test('CORS memberi izin hanya pada origin yang dikonfigurasi',async () => {
  const saved = process.env.FRONTEND_ORIGIN;
  const allowed = 'http://127.0.0.1:5173';
  process.env.FRONTEND_ORIGIN = allowed;
  try {
    await withApi({},async request => {
      for (const origin of [allowed,'http://localhost:4173']) {
        const response = await request('/api/health',{method:'OPTIONS',headers:{Origin:origin}});
        assert.equal(response.status,204);
        assert.equal(response.headers.get('Access-Control-Allow-Origin'),origin === allowed ? allowed : null);
        assert.equal(response.headers.get('Access-Control-Allow-Credentials'),null);
        assert.equal(response.headers.get('Vary'),'Origin');
      }
    });
  } finally {
    if (saved === undefined) delete process.env.FRONTEND_ORIGIN;
    else process.env.FRONTEND_ORIGIN = saved;
  }
});
test('login salah atau nonaktif ditolak',async () => {
  const hash = await hashPassword('password-pengujian');
  for (const user of [undefined,{id:1,active:0,password_hash:hash},{id:1,active:1,password_hash:hash}]) {
    await withApi({execute:async () => [user ? [user] : []]},async request => {
      const response = await request('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'admin',password:'salah'})});
      assert.equal(response.status,401);
    });
  }
});
test('JSON rusak menghasilkan 400',async () => {
  await withApi({},async request => {
    const response = await request('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:'{broken'});
    assert.equal(response.status,400);
  });
});
test('kapasitas di bawah keterisian rollback tanpa UPDATE',async () => {
  const calls=[];
  const c={beginTransaction:async()=>{},commit:async()=>calls.push('commit'),rollback:async()=>calls.push('rollback'),release:()=>{},execute:async sql=>{assert.ok(sql.startsWith('SELECT'));return [[{id:1,occupied:5}]];}};
  const pool={execute:async()=>[[{id:1,role:'admin'}]],getConnection:async()=>c};
  await withApi(pool,async request=>{
    const response=await request('/api/admin/area/1',{method:'PATCH',headers:{...bearer,'Content-Type':'application/json'},body:JSON.stringify({name:'A',capacity:4,active:true})});
    assert.equal(response.status,409);
    assert.equal((await response.json()).error.code,'CAPACITY_TOO_SMALL');
    assert.deepEqual(calls,['rollback']);
  });
});
test('gagal menyimpan log membatalkan pembuatan area',async()=>{
  const calls=[];
  const c={beginTransaction:async()=>{},commit:async()=>calls.push('commit'),rollback:async()=>calls.push('rollback'),release:()=>{},execute:async sql=>{
    if(sql.startsWith('SELECT vehicle_type FROM rates')) {calls.push('rate');return [[{vehicle_type:'motor'}]];}
    if(sql.startsWith('INSERT INTO parking_areas')) {calls.push('insert');return [{insertId:7}];}
    if(sql.startsWith('UPDATE parking_areas SET ticket_prefix')) {calls.push('prefix');return [{affectedRows:1}];}
    assert.match(sql, /^INSERT INTO activity_logs/);
    calls.push('audit');
    throw new Error('log failure');
  }};
  await withApi({execute:async()=>[[{id:1,role:'admin'}]],getConnection:async()=>c},async request=>{
    const response=await request('/api/admin/area',{method:'POST',headers:{...bearer,'Content-Type':'application/json'},body:JSON.stringify({name:'A',capacity:5,vehicle_type:'motor'})});
    assert.equal(response.status,500);
    assert.deepEqual(calls,['rate','insert','prefix','audit','rollback']);
  });
});
