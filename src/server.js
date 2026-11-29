import { createPool } from './db.js';
import { createApp } from './app.js';
const pool = createPool();
await pool.query('SELECT 1');
const server = createApp(pool).listen(Number(process.env.PORT || 3000), '127.0.0.1', () => console.log('Backend parkir aktif'));
for (const signal of ['SIGINT','SIGTERM']) process.on(signal, () => server.close(async () => { await pool.end(); process.exit(0); }));
