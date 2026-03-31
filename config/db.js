const knexLib = require('knex');
require('dotenv').config();

const client = (process.env.DB_CLIENT || 'mysql').toLowerCase();
const isPg = client === 'pg' || client === 'postgres' || client === 'postgresql';

const knex = knexLib({
  client: isPg ? 'pg' : 'mysql2',
  connection: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT || (isPg ? '5432' : '3306'), 10),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined
  },
  pool: { min: 0, max: 10 }
});

async function ping() {
  if (isPg) {
    const r = await knex.raw('select 1');
    return !!r;
  }
  const r = await knex.raw('select 1 as ok');
  return !!r;
}

async function findUserByEmail(email, tenantId) {
  const rows = await knex('users').select('*').where({ email, tenant_id: tenantId }).limit(1);
  return rows[0] || null;
}

async function updateUser(id, patch) {
  return knex('users').where({ id }).update(patch);
}

async function detectSessionTable(){
  const preferred = ['ui_sessions', 'sessions'];
  for (const t of preferred){
    try {
      const exists = await knex.schema.hasTable(t);
      if (exists) return t;
    } catch (_) {}
  }
  return null;
}

async function detectExpirationColumn(table){
  try {
    const info = await knex(table).columnInfo();
    const cols = Object.keys(info || {});
    // Prefer explicit names
    const candidates = ['expires_at', 'expired', 'expires'];
    for (const c of candidates){
      if (cols.includes(c)) return { name: c, type: (info[c] && info[c].type) || null };
    }
  } catch (_) {}
  return null;
}

function epochNow(){
  return Date.now();
}

async function deleteExpiredSessions(){
  const table = await detectSessionTable();
  if (!table) return { ok: false, reason: 'no session table' };
  const col = await detectExpirationColumn(table);
  if (!col) return { ok: false, reason: 'no expiration column' };
  const colName = col.name;
  const type = (col.type || '').toLowerCase();
  try {
    let deleted = 0;
    if (type.includes('int')){
      // Assume seconds if small, but we can only compare numerically.
      // We'll compute both seconds and millis thresholds and delete if less than either as safe best-effort.
      const nowMs = epochNow();
      const nowSec = Math.floor(nowMs / 1000);
      // Delete rows where col < now in ms OR in sec (DB-specific; use two passes)
      deleted += await knex(table).where(colName, '<', nowSec).del();
      deleted += await knex(table).where(colName, '<', nowMs).del();
    } else if (type.includes('timestamp') || type.includes('datetime') || type.includes('date')){
      const nowIso = new Date().toISOString().slice(0, 19).replace('T', ' ');
      deleted = await knex(table).where(colName, '<', nowIso).del();
    } else {
      // Fallback: try raw comparison with current timestamp functions per dialect
      if (isPg){
        deleted = await knex(table).whereRaw(`${colName} < NOW()`).del();
      } else {
        deleted = await knex(table).whereRaw(`${colName} < NOW()`).del();
      }
    }
    return { ok: true, deleted, table, column: colName };
  } catch (e){
    return { ok: false, reason: String(e), table, column: colName };
  }
}

function scheduleExpiredSessionCleanup(){
  const intervalMs = parseInt(process.env.SESSION_CLEANUP_INTERVAL_MS || '', 10);
  const every = Number.isFinite(intervalMs) && intervalMs > 0 ? intervalMs : (15 * 60 * 1000);
  // Run once at startup
  deleteExpiredSessions().then(r => {
    if (r && r.ok) console.log(`[sessions] cleanup ran once: deleted=${r.deleted} table=${r.table}.${r.column}`);
  }).catch(()=>{});
  setInterval(() => {
    deleteExpiredSessions().then(r => {
      if (r && r.ok) console.log(`[sessions] cleanup: deleted=${r.deleted} table=${r.table}.${r.column}`);
    }).catch(err => console.error('[sessions] cleanup error', err));
  }, every);
  return { every };
}

module.exports = { knex, ping, findUserByEmail, updateUser, isPg, deleteExpiredSessions, scheduleExpiredSessionCleanup };
