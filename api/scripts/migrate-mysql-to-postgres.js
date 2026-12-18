#!/usr/bin/env node
/**
 * Migra TODOS los datos de MySQL a PostgreSQL.
 *
 * - MySQL: solo lectura (transaccion con snapshot consistente). Credenciales: DB_* de api/.env
 * - PostgreSQL: PG_HOST, PG_PORT, PG_USER, PG_PASSWORD, PG_DATABASE (el esquema de las entidades debe existir:
 *   `npx ts-node -r tsconfig-paths/register scripts/pg-sync-schema.ts`).
 * - Todo ocurre en UNA transaccion de PostgreSQL. Se verifica fila por fila y columna por columna
 *   antes del COMMIT; si algo difiere se hace ROLLBACK y la base queda intacta.
 *
 * Uso:  node scripts/migrate-mysql-to-postgres.js [--dry-run]
 *   --dry-run: hace todo y la verificacion, pero termina con ROLLBACK.
 *   --reset:   vacia primero TODAS las tablas de PostgreSQL (para repetir la copia el dia del corte).
 */
const path = require('path');
const mysql = require('mysql2/promise');
const { Client } = require('pg');
require('dotenv').config({ path: path.resolve(__dirname, '../.env'), quiet: true });

const DRY = process.argv.includes('--dry-run');
const RESET = process.argv.includes('--reset');
const log = (...a) => console.log(...a);

// ---------- conexiones ----------
async function connect() {
  const my = await mysql.createConnection({
    host: process.env.DB_HOST, port: +process.env.DB_PORT,
    user: process.env.DB_USERNAME, password: process.env.DB_PASSWORD, database: process.env.DB_DATABASE,
    dateStrings: true, supportBigNumbers: true, bigNumberStrings: true,
    typeCast: (field, next) => (field.type === 'JSON' ? field.string('utf8') : next()),
  });
  const pg = new Client({
    host: process.env.PG_HOST, port: +(process.env.PG_PORT || 5432),
    user: process.env.PG_USER, password: process.env.PG_PASSWORD, database: process.env.PG_DATABASE,
    ssl: process.env.PG_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
    // Devuelve todo como texto crudo para comparar sin que el driver transforme valores.
    types: { getTypeParser: () => (v) => v },
  });
  await pg.connect();
  return { my, pg };
}

const q = (id) => '"' + String(id).replace(/"/g, '""') + '"';
const bq = (id) => '`' + String(id).replace(/`/g, '``') + '`';
const row = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.toLowerCase(), v]));

// ---------- metadatos MySQL ----------
async function mysqlMeta(my) {
  const [tabs] = await my.query(
    "select table_name t from information_schema.tables where table_schema=database() and table_type='BASE TABLE'");
  const tables = tabs.map((r) => row(r).t);
  const [cols] = await my.query(
    `select table_name t, column_name c, data_type d, column_type ct, is_nullable n, column_default df, extra x, ordinal_position o
       from information_schema.columns where table_schema=database() order by table_name, ordinal_position`);
  const [fks] = await my.query(
    `select kcu.constraint_name n, kcu.table_name t, kcu.column_name c, kcu.referenced_table_name rt, kcu.referenced_column_name rc,
            rc.delete_rule dr, rc.update_rule ur
       from information_schema.key_column_usage kcu
       join information_schema.referential_constraints rc
         on rc.constraint_schema=kcu.constraint_schema and rc.constraint_name=kcu.constraint_name and rc.table_name=kcu.table_name
      where kcu.table_schema=database() and kcu.referenced_table_name is not null order by kcu.constraint_name, kcu.ordinal_position`);
  const [idx] = await my.query(
    `select table_name t, index_name n, non_unique nu, column_name c, seq_in_index s
       from information_schema.statistics where table_schema=database() order by table_name, index_name, seq_in_index`);
  return { tables, cols: cols.map(row), fks: fks.map(row), idx: idx.map(row) };
}

async function pgTables(pg) {
  const { rows } = await pg.query("select table_name t from information_schema.tables where table_schema='public' and table_type='BASE TABLE'");
  return new Set(rows.map((r) => r.t));
}
async function pgColumns(pg) {
  const { rows } = await pg.query(
    `select table_name t, column_name c, data_type d, udt_name u, ordinal_position o
       from information_schema.columns where table_schema='public' order by table_name, ordinal_position`);
  const m = {};
  for (const r of rows) (m[r.t] = m[r.t] || []).push(r);
  return m;
}

function parseArr(v) { return String(v).replace(/^\{|\}$/g, '').split(',').map((x) => x.replace(/^"|"$/g, '')); }
async function pgFkDefs(pg) {
  const { rows } = await pg.query(
    `select c.conname name, c.conrelid::regclass::text t, c.confrelid::regclass::text rt, pg_get_constraintdef(c.oid) def,
            (select array_agg(a.attname order by k.o) from unnest(c.conkey) with ordinality k(n,o) join pg_attribute a on a.attrelid=c.conrelid and a.attnum=k.n) cols,
            (select array_agg(a.attname order by k.o) from unnest(c.confkey) with ordinality k(n,o) join pg_attribute a on a.attrelid=c.confrelid and a.attnum=k.n) rcols
       from pg_constraint c where c.contype='f' and c.connamespace='public'::regnamespace order by 1`);
  return rows.map((r) => ({ name: r.name, t: r.t.replace(/"/g, ''), rt: r.rt.replace(/"/g, ''), def: r.def, cols: parseArr(r.cols), rcols: parseArr(r.rcols) }));
}
async function pgFks(pg) {
  const { rows } = await pg.query(
    `select c.conrelid::regclass::text t, c.confrelid::regclass::text rt, a.attname col
       from pg_constraint c join pg_attribute a on a.attrelid=c.conrelid and a.attnum=any(c.conkey)
      where c.contype='f' and c.connamespace='public'::regnamespace`);
  return rows.map((r) => ({ t: r.t.replace(/"/g, ''), rt: r.rt.replace(/"/g, ''), c: r.col }));
}

// ---------- DDL de tablas heredadas (sin entidad en el codigo) ----------
function pgType(c, uuidCols) {
  const key = `${c.t}.${c.c}`;
  if (uuidCols.has(key)) return 'uuid';
  const ct = c.ct.toLowerCase();
  let m;
  if ((m = ct.match(/^varchar\((\d+)\)/))) return `varchar(${m[1]})`;
  if ((m = ct.match(/^char\((\d+)\)/))) return `char(${m[1]})`;
  if ((m = ct.match(/^decimal\((\d+),(\d+)\)/))) return `numeric(${m[1]},${m[2]})`;
  if ((m = ct.match(/^datetime(?:\((\d+)\))?/))) return `timestamp(${m[1] || 0})`;
  if ((m = ct.match(/^timestamp(?:\((\d+)\))?/))) return `timestamp(${m[1] || 0})`;
  if (c.d === 'tinyint') return 'boolean';
  if (['int', 'integer'].includes(c.d)) return 'integer';
  if (c.d === 'bigint') return 'bigint';
  if (['text', 'longtext', 'mediumtext'].includes(c.d)) return 'text';
  if (c.d === 'json') return 'json';
  if (c.d === 'date') return 'date';
  if (c.d === 'time') return 'time';
  throw new Error(`Tipo MySQL sin mapeo para tabla heredada: ${key} ${c.ct}`);
}
function pgDefault(c, type) {
  if (c.df === null || c.df === undefined) return '';
  const d = String(c.df);
  if (/^CURRENT_TIMESTAMP/i.test(d)) return ' DEFAULT CURRENT_TIMESTAMP';
  if (type === 'boolean') return ` DEFAULT ${Number(d) ? 'true' : 'false'}`;
  if (/^(integer|bigint|numeric)/.test(type)) return ` DEFAULT ${Number(d)}`;
  return ` DEFAULT '${d.replace(/'/g, "''")}'`;
}
function legacyDDL(meta, missing) {
  const stmts = [];
  const pkCols = new Map();
  for (const i of meta.idx) if (i.n === 'PRIMARY') (pkCols.get(i.t) || pkCols.set(i.t, []).get(i.t)).push(i.c);
  const uuidCols = new Set();
  for (const t of missing) for (const c of pkCols.get(t) || []) {
    const col = meta.cols.find((x) => x.t === t && x.c === c);
    if (/^varchar\(36\)/i.test(col.ct)) uuidCols.add(`${t}.${c}`);
  }
  for (const f of meta.fks) if (missing.includes(f.t)) uuidCols.add(`${f.t}.${f.c}`);
  for (const t of missing) {
    const lines = meta.cols.filter((c) => c.t === t).map((c) => {
      const type = pgType(c, uuidCols);
      return `${q(c.c)} ${type}${c.n === 'NO' ? ' NOT NULL' : ''}${pgDefault(c, type)}`;
    });
    if (pkCols.get(t)) lines.push(`PRIMARY KEY (${pkCols.get(t).map(q).join(',')})`);
    stmts.push(`CREATE TABLE ${q(t)} (\n  ${lines.join(',\n  ')}\n)`);
  }
  // indices (unicos y normales) y FKs, una vez creadas todas las tablas
  const byIdx = {};
  for (const i of meta.idx) if (i.n !== 'PRIMARY' && missing.includes(i.t)) (byIdx[`${i.t}|${i.n}`] = byIdx[`${i.t}|${i.n}`] || { ...i, cols: [] }).cols.push(i.c);
  for (const i of Object.values(byIdx)) {
    stmts.push(`CREATE ${i.nu === 0 ? 'UNIQUE ' : ''}INDEX ${q(i.n)} ON ${q(i.t)} (${i.cols.map(q).join(',')})`);
  }
  const byFk = {};
  for (const f of meta.fks) if (missing.includes(f.t)) (byFk[f.n] = byFk[f.n] || { ...f, cs: [], rcs: [] }, byFk[f.n].cs.push(f.c), byFk[f.n].rcs.push(f.rc));
  for (const f of Object.values(byFk)) {
    stmts.push(`ALTER TABLE ${q(f.t)} ADD CONSTRAINT ${q(f.n)} FOREIGN KEY (${f.cs.map(q).join(',')}) REFERENCES ${q(f.rt)} (${f.rcs.map(q).join(',')}) ON DELETE ${f.dr} ON UPDATE ${f.ur}`);
  }
  return stmts;
}

// ---------- orden de carga ----------
function loadOrder(meta, allFks) {
  const deps = {};
  for (const f of allFks) if (f.t !== f.rt) (deps[f.t] = deps[f.t] || new Set()).add(f.rt);
  const done = new Set(); const order = []; let left = [...meta.tables];
  while (left.length) {
    const next = left.filter((t) => [...(deps[t] || [])].every((d) => done.has(d)));
    if (!next.length) throw new Error('Ciclo de FKs entre tablas: ' + left.join(', '));
    next.forEach((t) => { done.add(t); order.push(t); });
    left = left.filter((t) => !done.has(t));
  }
  return order;
}

// ---------- conversion de valores ----------
function toPg(value, pgCol) {
  if (value === null || value === undefined) return null;
  if (pgCol.d === 'boolean') return Number(value) !== 0;
  if (typeof value === 'string' && value.includes('\u0000')) throw new Error('Valor con byte NUL no soportado por PostgreSQL');
  return value;
}

async function insertRows(pg, table, cols, rows) {
  const per = Math.max(1, Math.min(500, Math.floor(60000 / cols.length)));
  for (let i = 0; i < rows.length; i += per) {
    const chunk = rows.slice(i, i + per); const params = []; const tuples = [];
    for (const r of chunk) {
      tuples.push('(' + r.map((v) => { params.push(v); return '$' + params.length; }).join(',') + ')');
    }
    await pg.query(`INSERT INTO ${q(table)} (${cols.map((c) => q(c.c)).join(',')}) VALUES ${tuples.join(',')}`, params);
  }
}

// ---------- normalizacion para verificar ----------
const stable = (v) => Array.isArray(v) ? v.map(stable)
  : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable(v[k])])) : v;
function norm(v, pgCol) {
  if (v === null || v === undefined) return null;
  switch (pgCol.d) {
    case 'boolean': return (v === true || v === 't' || v === 1 || v === '1') ? '1' : '0';
    case 'json': case 'jsonb': return JSON.stringify(stable(JSON.parse(v)));
    case 'timestamp without time zone': case 'time without time zone': {
      const [a, f = ''] = String(v).split('.'); return a + '.' + f.padEnd(6, '0');
    }
    case 'numeric': { let s = String(v); if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, ''); return s; }
    case 'uuid': return String(v).toLowerCase();
    case 'character': return String(v).replace(/ +$/, '');
    default: return String(v);
  }
}

// ---------- main ----------
(async () => {
  const { my, pg } = await connect();
  const t0 = Date.now();
  try {
    await my.query('SET SESSION TRANSACTION READ ONLY');
    await my.query('START TRANSACTION WITH CONSISTENT SNAPSHOT');
    const meta = await mysqlMeta(my);
    const existing = await pgTables(pg);
    const missing = meta.tables.filter((t) => !existing.has(t));
    log(`MySQL: ${meta.tables.length} tablas | PostgreSQL: ${existing.size} tablas | heredadas a crear: ${missing.length}`);

    await pg.query('BEGIN');
    for (const s of legacyDDL(meta, missing)) await pg.query(s);
    const pgCols = await pgColumns(pg);
    // Se quitan las FK durante la carga y se recrean al final (ver abajo). Asi se conservan tambien filas
    // huerfanas que MySQL permitio (p. ej. empleados borrados con FOREIGN_KEY_CHECKS=0).
    const fkDefs = await pgFkDefs(pg);
    for (const f of fkDefs) await pg.query(`ALTER TABLE ${q(f.t)} DROP CONSTRAINT ${q(f.name)}`);
    const allFks = [...meta.fks, ...(await pgFks(pg))];
    const order = loadOrder(meta, allFks);

    if (RESET) await pg.query(`TRUNCATE ${order.map(q).join(',')} RESTART IDENTITY`);
    // PostgreSQL debe estar vacio
    const { rows: nonEmpty } = await pg.query(
      'select ' + order.map((t) => `(select count(*) from ${q(t)}) as ${q(t)}`).join(','));
    const filled = Object.entries(nonEmpty[0]).filter(([, n]) => Number(n) > 0);
    if (filled.length) throw new Error('La base PostgreSQL ya tiene datos en: ' + filled.map(([t]) => t).join(', '));

    const selfFk = {};
    
    const expected = {};

    for (const t of order) {
      const cols = pgCols[t];
      if (!cols) throw new Error('Tabla sin columnas en PG: ' + t);
      const [data] = await my.query({ sql: `select * from ${bq(t)}`, rowsAsArray: false });
      expected[t] = data.length;
      const names = cols.map((c) => c.c);
      const sf = selfFk[t];
      const pending = [];
      const rows = data.map((r) => cols.map((c) => {
        if (!(c.c in r)) throw new Error(`Columna ${t}.${c.c} no existe en MySQL`);
        let v = toPg(r[c.c], { d: c.d });
        if (sf && c.c === sf && v !== null) { pending.push([r, v]); v = null; }
        return v;
      }));
      await insertRows(pg, t, cols.map((c) => ({ c: c.c })), rows);
      if (sf && pending.length) {
        const pk = meta.idx.filter((i) => i.t === t && i.n === 'PRIMARY').map((i) => i.c)[0];
        for (const [r, v] of pending) await pg.query(`UPDATE ${q(t)} SET ${q(sf)}=$1 WHERE ${q(pk)}=$2`, [v, r[pk]]);
      }
      log(`  ${t.padEnd(36)} ${String(data.length).padStart(7)} filas`);
    }

    // ---- secuencias ----
    const { rows: seqs } = await pg.query(
      `select table_name t, column_name c from information_schema.columns where table_schema='public' and column_default like 'nextval(%'`);
    for (const s of seqs) {
      await pg.query(`select setval(pg_get_serial_sequence('${q(s.t)}','${s.c}'), coalesce((select max(${q(s.c)}) from ${q(s.t)}),0)+1, false)`);
    }

    // ---- recrear FKs ----
    const orphansReport = [];
    for (const f of fkDefs) {
      const on = f.cols.map((c, i) => `y.${q(f.rcols[i])} = x.${q(c)}`).join(' and ');
      const nn = f.cols.map((c) => `x.${q(c)} is not null`).join(' and ');
      const { rows: [{ n }] } = await pg.query(
        `select count(*) n from ${q(f.t)} x where ${nn} and not exists (select 1 from ${q(f.rt)} y where ${on})`);
      const orphan = Number(n) > 0;
      await pg.query(`ALTER TABLE ${q(f.t)} ADD CONSTRAINT ${q(f.name)} ${f.def}${orphan ? ' NOT VALID' : ''}`);
      if (orphan) orphansReport.push(`${f.t}(${f.cols.join(',')}) -> ${f.rt}: ${n} fila(s) huerfana(s) conservada(s)`);
    }
    log(`\nFKs recreadas: ${fkDefs.length}. Con huerfanos (NOT VALID): ${orphansReport.length}`);
    orphansReport.forEach((l) => log('  ! ' + l));

    // ---- verificacion fila por fila ----
    log('\nVerificando contenido (fila por fila, columna por columna)...');
    let bad = 0;
    for (const t of order) {
      const cols = pgCols[t];
      const [mrows] = await my.query(`select * from ${bq(t)}`);
      const { rows: prows } = await pg.query(`select ${cols.map((c) => q(c.c)).join(',')} from ${q(t)}`);
      if (mrows.length !== prows.length) { log(`  x ${t}: MySQL ${mrows.length} vs PG ${prows.length}`); bad++; continue; }
      const key = (get) => cols.map((c) => norm(get(c), c));
      const a = mrows.map((r) => JSON.stringify(key((c) => r[c.c]))).sort();
      const b = prows.map((r) => JSON.stringify(key((c) => r[c.c]))).sort();
      let diff = 0;
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { diff++; if (diff <= 2) log(`  x ${t}\n     MySQL: ${a[i].slice(0, 300)}\n     PG   : ${b[i].slice(0, 300)}`); }
      if (diff) { log(`  x ${t}: ${diff} filas distintas`); bad++; }
    }
    if (bad) throw new Error(`Verificacion fallida en ${bad} tabla(s). ROLLBACK.`);
    const total = Object.values(expected).reduce((a, b) => a + b, 0);
    log(`Verificacion OK: ${order.length} tablas, ${total} filas identicas.`);

    if (DRY) { await pg.query('ROLLBACK'); log('--dry-run: ROLLBACK (no se guardo nada).'); }
    else { await pg.query('COMMIT'); log('COMMIT realizado.'); }
    log(`Tiempo: ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  } catch (e) {
    try { await pg.query('ROLLBACK'); } catch (_) { /* ya cerrada */ }
    console.error('\nERROR:', e.message);
    process.exitCode = 1;
  } finally {
    try { await my.query('ROLLBACK'); } catch (_) { /* sin transaccion */ }
    await my.end(); await pg.end();
  }
})();
