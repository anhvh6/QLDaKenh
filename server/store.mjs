import {recordNotification} from '../public/notification-permissions.js';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { randomUUID, randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';

export const dataDir = resolve(process.env.DATA_DIR || 'data');
mkdirSync(join(dataDir, 'uploads'), { recursive: true });
mkdirSync(join(dataDir, 'backups'), { recursive: true });
const keyPath = join(dataDir, 'encryption.key');
if (!existsSync(keyPath)) writeFileSync(keyPath, randomBytes(32), { mode: 0o600 });
const key = readFileSync(keyPath);
export const db = new DatabaseSync(join(dataDir, 'hub.sqlite'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS records(kind TEXT NOT NULL,id TEXT NOT NULL,data TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1,updated_at TEXT NOT NULL,PRIMARY KEY(kind,id));
CREATE INDEX IF NOT EXISTS idx_records_kind_updated ON records(kind,updated_at);
CREATE INDEX IF NOT EXISTS idx_order_status_message_state ON records(json_extract(data,'$.state')) WHERE kind='order_status_messages';
CREATE INDEX IF NOT EXISTS idx_publications_content ON records(json_extract(data,'$.contentId'),updated_at DESC) WHERE kind='publications';
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON records(json_extract(data,'$.conversationId')) WHERE kind='messages';
CREATE INDEX IF NOT EXISTS idx_messages_live_revision ON records(json_extract(data,'$.conversationId'),id,version) WHERE kind='messages';
CREATE INDEX IF NOT EXISTS idx_messages_live_order ON records(json_extract(data,'$.conversationId'),json_extract(data,'$.createdAt'),id) WHERE kind='messages';
CREATE INDEX IF NOT EXISTS idx_messages_pinned ON records(json_extract(data,'$.conversationId')) WHERE kind='messages' AND json_extract(data,'$.pinned')=1;
CREATE INDEX IF NOT EXISTS idx_messages_conversation_external ON records(json_extract(data,'$.conversationId'),json_extract(data,'$.externalId')) WHERE kind='messages';
CREATE INDEX IF NOT EXISTS idx_identities_channel_external ON records(json_extract(data,'$.connectionId'),json_extract(data,'$.externalUserId')) WHERE kind='identities';
CREATE INDEX IF NOT EXISTS idx_conversations_kind_last_at ON records(json_extract(data,'$.kind'),json_extract(data,'$.lastAt') DESC,id) WHERE kind='conversations';
CREATE INDEX IF NOT EXISTS idx_conversations_channel_kind_last_at ON records(json_extract(data,'$.connectionId'),json_extract(data,'$.kind'),json_extract(data,'$.lastAt') DESC,id) WHERE kind='conversations';
CREATE INDEX IF NOT EXISTS idx_zalo_conversation ON records(json_extract(data,'$.connectionId'),json_extract(data,'$.externalUserId'),coalesce(json_extract(data,'$.threadType'),0)) WHERE kind='conversations';
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,name TEXT NOT NULL,role TEXT NOT NULL,password TEXT NOT NULL,active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),csrf TEXT NOT NULL,expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS secrets(id TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS idempotency(key TEXT PRIMARY KEY,hash TEXT NOT NULL,result TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,source TEXT NOT NULL,received_at TEXT NOT NULL,payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit(id TEXT PRIMARY KEY,actor TEXT NOT NULL,action TEXT NOT NULL,entity TEXT,detail TEXT,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS migrations(version INTEGER PRIMARY KEY,applied_at TEXT NOT NULL);
INSERT OR IGNORE INTO migrations VALUES(1,datetime('now'));`);
db.exec(`CREATE TABLE IF NOT EXISTS record_revision(id INTEGER PRIMARY KEY CHECK(id=1),value INTEGER NOT NULL);
INSERT OR IGNORE INTO record_revision VALUES(1,0);
CREATE TRIGGER IF NOT EXISTS records_revision_insert AFTER INSERT ON records BEGIN UPDATE record_revision SET value=value+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS records_revision_update AFTER UPDATE ON records BEGIN UPDATE record_revision SET value=value+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS records_revision_delete AFTER DELETE ON records BEGIN UPDATE record_revision SET value=value+1 WHERE id=1; END;`);
// Repair the name collision from the first inbox release without rebuilding healthy indexes.
if(db.prepare("SELECT sql FROM sqlite_master WHERE name='idx_messages_external'").get()?.sql.includes('conversationId'))db.exec('DROP INDEX idx_messages_external');
db.exec("CREATE INDEX IF NOT EXISTS idx_messages_external ON records(json_extract(data,'$.externalId')) WHERE kind='messages'");
export const recordRevision=()=>db.prepare('SELECT value FROM record_revision WHERE id=1').get().value;
// Channel sync timestamps/progress must not broadcast a full CRM refresh. The pollers rewrite these rows every few seconds; counting them
// made every dashboard/workspace/notification cache miss and every open client refetch its snapshot continuously.
db.exec('DROP TRIGGER IF EXISTS state_revision_insert;DROP TRIGGER IF EXISTS state_revision_delete;DROP TRIGGER IF EXISTS state_revision_update;');
db.exec(`CREATE TABLE IF NOT EXISTS state_revision(id INTEGER PRIMARY KEY CHECK(id=1),value INTEGER NOT NULL);
INSERT OR IGNORE INTO state_revision VALUES(1,0);
CREATE TRIGGER IF NOT EXISTS state_revision_insert AFTER INSERT ON records WHEN NEW.kind!='push_subscriptions' AND NEW.kind NOT IN ('facebook_chat_sync','facebook_chat_cursors','comment_sync','comment_post_sync') BEGIN UPDATE state_revision SET value=value+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS state_revision_delete AFTER DELETE ON records WHEN OLD.kind!='push_subscriptions' AND OLD.kind NOT IN ('facebook_chat_sync','facebook_chat_cursors','comment_sync','comment_post_sync') BEGIN UPDATE state_revision SET value=value+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS state_revision_update AFTER UPDATE ON records WHEN NEW.kind!='push_subscriptions' AND NEW.kind NOT IN ('facebook_chat_sync','facebook_chat_cursors','comment_sync','comment_post_sync') AND (NEW.kind!='connections' OR
 json_extract(NEW.data,'$.status','$.name','$.provider','$.mode','$.accountId','$.listenerState','$.error') IS NOT json_extract(OLD.data,'$.status','$.name','$.provider','$.mode','$.accountId','$.listenerState','$.error'))
 BEGIN UPDATE state_revision SET value=value+1 WHERE id=1; END;`);
export const stateRevision=()=>db.prepare('SELECT value FROM state_revision WHERE id=1').get().value;
// Small invalidation counters, not another copy of private message payloads.
db.exec(`CREATE TABLE IF NOT EXISTS kind_revision(kind TEXT PRIMARY KEY,value INTEGER NOT NULL);

CREATE TRIGGER IF NOT EXISTS kind_revision_insert AFTER INSERT ON records BEGIN INSERT INTO kind_revision VALUES(NEW.kind,1) ON CONFLICT(kind) DO UPDATE SET value=value+1; END;
CREATE TRIGGER IF NOT EXISTS kind_revision_delete AFTER DELETE ON records BEGIN INSERT INTO kind_revision VALUES(OLD.kind,1) ON CONFLICT(kind) DO UPDATE SET value=value+1; END;
CREATE TRIGGER IF NOT EXISTS kind_revision_update AFTER UPDATE ON records WHEN NEW.kind!='connections' OR
 json_extract(NEW.data,'$.status','$.name','$.provider','$.mode','$.accountId','$.listenerState','$.error') IS NOT json_extract(OLD.data,'$.status','$.name','$.provider','$.mode','$.accountId','$.listenerState','$.error')
 BEGIN INSERT INTO kind_revision VALUES(NEW.kind,1) ON CONFLICT(kind) DO UPDATE SET value=value+1; END;
CREATE TABLE IF NOT EXISTS chat_message_revision(conversation_id TEXT PRIMARY KEY,value INTEGER NOT NULL);

CREATE TRIGGER IF NOT EXISTS chat_message_revision_insert AFTER INSERT ON records WHEN NEW.kind='messages' AND json_extract(NEW.data,'$.conversationId') IS NOT NULL BEGIN
 INSERT INTO chat_message_revision VALUES(json_extract(NEW.data,'$.conversationId'),1) ON CONFLICT(conversation_id) DO UPDATE SET value=value+1; END;
CREATE TRIGGER IF NOT EXISTS chat_message_revision_delete AFTER DELETE ON records WHEN OLD.kind='messages' AND json_extract(OLD.data,'$.conversationId') IS NOT NULL BEGIN
 INSERT INTO chat_message_revision VALUES(json_extract(OLD.data,'$.conversationId'),1) ON CONFLICT(conversation_id) DO UPDATE SET value=value+1; END;
CREATE TRIGGER IF NOT EXISTS chat_message_revision_update AFTER UPDATE ON records WHEN NEW.kind='messages' BEGIN
 INSERT INTO chat_message_revision SELECT json_extract(NEW.data,'$.conversationId'),1 WHERE json_extract(NEW.data,'$.conversationId') IS NOT NULL ON CONFLICT(conversation_id) DO UPDATE SET value=value+1;
 INSERT INTO chat_message_revision SELECT json_extract(OLD.data,'$.conversationId'),1 WHERE json_extract(OLD.data,'$.conversationId') IS NOT NULL AND json_extract(OLD.data,'$.conversationId') IS NOT json_extract(NEW.data,'$.conversationId') ON CONFLICT(conversation_id) DO UPDATE SET value=value+1; END;`);
export function kindsRevision(kinds){return kinds.map(kind=>kind+':'+kindRevisionOf(kind)).join('|');}
export const chatMessageRevision=id=>statement('SELECT value FROM chat_message_revision WHERE conversation_id=?').get(id)?.value||0;
export const uid = (prefix='id') => `${prefix}_${randomUUID()}`;
export const now = () => new Date().toISOString();
import {supabaseAuth} from './supabase-auth.mjs';
export const SUPABASE_URL = process.env.SUPABASE_URL;
export const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY;
export const SUPABASE_SYSTEM_EMAIL = process.env.SUPABASE_SYSTEM_EMAIL;
export const getSupabaseHeaders = supabaseAuth({
  url: SUPABASE_URL, key: SUPABASE_KEY, email: SUPABASE_SYSTEM_EMAIL,
  password: process.env.SUPABASE_SYSTEM_PASSWORD
});

db.exec(readFileSync(new URL('../docs/chat-crm-storage.sqlite.sql',import.meta.url),'utf8'));

// A transaction may roll back and reuse a revision for different rows.
const statements=new Map();
const statement=sql=>{let st=statements.get(sql);if(!st){st=db.prepare(sql);statements.set(sql,st);}return st;};
const rowCache=new Map(),rowCacheLimits={perKind:24*1024*1024,total:96*1024*1024};let rowCacheBytes=0;
const kindRevisionOf=kind=>statement('SELECT value FROM kind_revision WHERE kind=?').get(kind)?.value||0;
function evictRows(kind){const old=rowCache.get(kind);if(old){rowCacheBytes-=old.bytes;rowCache.delete(kind);}}
function freezeJSON(value){
  if(value&&typeof value==='object'){for(const child of Object.values(value))freezeJSON(child);Object.freeze(value);}
  return value;
}
function cloneJSON(value){
  if(!value||typeof value!=='object')return value;
  if(Array.isArray(value))return value.map(cloneJSON);
  const copy={...value};
  for(const key of Object.keys(copy))copy[key]=cloneJSON(copy[key]);
  return copy;
}
export function all(kind,{readonly=false}={}) {
  const parse=r=>({...JSON.parse(r.data),version:r.version,id:r.id});
  const load=()=>statement('SELECT id, data, version FROM records WHERE kind=? ORDER BY updated_at DESC').all(kind);
  // Connection revisions omit bookkeeping-only writes.
  if(db.isTransaction||kind==='connections'){
    const rows=load().map(parse);
    return readonly?freezeJSON(rows):rows;
  }
  const revision=kindRevisionOf(kind),hit=rowCache.get(kind);
  if(hit?.revision===revision){
    rowCache.delete(kind);rowCache.set(kind,hit);
    return readonly?hit.rows:cloneJSON(hit.rows);
  }
  evictRows(kind);
  const raw=load(),rows=raw.map(parse),bytes=raw.reduce((n,r)=>n+Buffer.byteLength(r.data)+64,0);
  if(bytes>rowCacheLimits.perKind)return readonly?freezeJSON(rows):rows;
  rowCache.set(kind,{revision,rows:freezeJSON(rows),bytes});rowCacheBytes+=bytes;
  while(rowCacheBytes>rowCacheLimits.total&&rowCache.size>1)evictRows(rowCache.keys().next().value);
  return readonly?rows:cloneJSON(rows);
}

export function get(kind, id) {
  if (id == null) return null;
  const row = statement('SELECT data, version FROM records WHERE kind=? AND id=?').get(kind, id);
  if (!row) return null;
  return {...JSON.parse(row.data), version: row.version, id};
}

export function put(kind, data, expected) {
  const id = data.id || uid(kind);
  const prev = get(kind, id);
  if (expected !== undefined && prev?.version !== expected) throw Object.assign(new Error('Dữ liệu đã thay đổi. Vui lòng tải lại trước khi lưu.'), {status: 409});
  const record = {...data, id, createdAt: prev?.createdAt || data.createdAt || now(), updatedAt: now()};
  if(kind==='messages'&&!prev&&data.direction==='incoming'&&data.history!==true)record.pushReceivedAt=now();
  delete record.version;
  const newVersion = prev ? prev.version + 1 : 1;
  db.prepare('INSERT INTO records(kind, id, data, version, updated_at) VALUES(?,?,?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data,version=excluded.version,updated_at=excluded.updated_at').run(kind, id, JSON.stringify(record), newVersion, record.updatedAt);
  const notice=recordNotification(kind,record,prev);if(notice)put('notifications',notice);
  return get(kind, id);
}

export function remove(kind, id) {
  db.prepare('DELETE FROM records WHERE kind=? AND id=?').run(kind, id);
}

export function transaction(fn) {
  let inTx = false;
  try { db.exec('BEGIN'); inTx = true; } catch (e) { /* already in transaction */ }
  try {
    const res = fn();
    if (inTx) db.exec('COMMIT');
    return res;
  } catch (err) {
    if (inTx) db.exec('ROLLBACK');
    throw err;
  }
}
export function audit(actor,action,entity='',detail='') { db.prepare('INSERT INTO audit VALUES(?,?,?,?,?,?)').run(uid('log'),actor,action,entity,typeof detail==='string'?detail:JSON.stringify(detail),now()); }
export function saveSecret(id,value) { const iv=randomBytes(12); const cipher=createCipheriv('aes-256-gcm',key,iv); const body=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]); db.prepare('INSERT OR REPLACE INTO secrets VALUES(?,?)').run(id,Buffer.concat([iv,cipher.getAuthTag(),body]).toString('base64')); }
export function secret(id) { const row=db.prepare('SELECT value FROM secrets WHERE id=?').get(id); if(!row)return {}; const b=Buffer.from(row.value,'base64'); const cipher=createDecipheriv('aes-256-gcm',key,b.subarray(0,12)); cipher.setAuthTag(b.subarray(12,28)); return JSON.parse(Buffer.concat([cipher.update(b.subarray(28)),cipher.final()]).toString()); }
export function notification(title,body,route='dashboard',extra={}) { return put('notifications',{title,body,route,read:false,...extra}); }
