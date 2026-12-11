import {createHmac, randomBytes} from 'node:crypto';
import {audit, db, get, transaction, uid} from './store.mjs';
import {fail, required} from './domain.mjs';
import {digest, isoTimestamp, readResource} from './operator-data.mjs';
import * as actions from './operator-actions.mjs';

export const operatorPrefix = '/api/operator/v1';
const adminPrefix = '/api/settings/muse';
const rateLimit = 60;
const replayWindow = 86400000;
const expiryDays = [1, 7, 30, 90, 180, 365];
const scopes = {
  'system:read': 'Tổng quan, thông báo và nhật ký của khóa',
  'channels:read': 'Xem trạng thái và đồng bộ dữ liệu kênh',
  'inbox:read': 'Xem hội thoại, tin nhắn và mẫu trả lời',
  'inbox:reply': 'Gửi tin nhắn và gắn thẻ hội thoại',
  'comments:read': 'Xem bình luận',
  'comments:reply': 'Trả lời bình luận',
  'comments:moderate': 'Thích, ẩn, xóa, gắn thẻ và xử lý bình luận',
  'content:read': 'Xem nội dung và lịch đăng',
  'content:publish': 'Soạn nháp, lên lịch và đăng bài',
  'customers:read': 'Xem hồ sơ khách hàng',
  'customers:write': 'Tạo, sửa hồ sơ và ghi chú khách hàng',
  'orders:read': 'Xem đơn hàng và danh mục sản phẩm',
  'orders:write': 'Tạo và sửa đơn nháp',
  'learners:read': 'Xem học viên và tóm tắt phác đồ',
  'automation:read': 'Xem quy tắc tự động hóa'
};
const scopeOptions = Object.entries(scopes).map(([id, label]) => ({id, label, default: id.endsWith(':read')}));
const defaultScopes = scopeOptions.filter(scope => scope.default).map(scope => scope.id);

db.exec(`
  CREATE TABLE IF NOT EXISTS operator_keys (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, key_hash TEXT UNIQUE NOT NULL, owner_id TEXT NOT NULL,
    scopes TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL, revoked INTEGER,
    last_used INTEGER, rate_window INTEGER NOT NULL DEFAULT 0, rate_count INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS operator_audit (
    id INTEGER PRIMARY KEY, key_id TEXT, scope TEXT, method TEXT NOT NULL, endpoint TEXT NOT NULL,
    target TEXT, status INTEGER, outcome TEXT NOT NULL, started INTEGER NOT NULL, duration INTEGER
  );
  CREATE INDEX IF NOT EXISTS operator_audit_key ON operator_audit(key_id,id DESC);
  CREATE INDEX IF NOT EXISTS operator_audit_started ON operator_audit(started);
  CREATE TABLE IF NOT EXISTS operator_operations (
    key_id TEXT NOT NULL, request_key TEXT NOT NULL, fingerprint TEXT NOT NULL,
    status INTEGER, response TEXT, started INTEGER NOT NULL, PRIMARY KEY(key_id,request_key)
  );
  CREATE TABLE IF NOT EXISTS operator_previews (
    token_hash TEXT PRIMARY KEY, key_id TEXT NOT NULL, customer_id TEXT, version INTEGER,
    patch TEXT NOT NULL, expires INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0
  );
`);

const iso = time => time == null ? null : new Date(time).toISOString();
function keySummary(key) {
  return {
    id: key.id, name: key.name, scopes: JSON.parse(key.scopes), createdAt: iso(key.created),
    expiresAt: iso(key.expires), revokedAt: iso(key.revoked), lastUsedAt: iso(key.last_used),
    status: key.revoked ? 'revoked' : key.expires <= Date.now() ? 'expired' : 'active'
  };
}

export function expireOperatorData(time = Date.now()) {
  db.prepare('DELETE FROM operator_previews WHERE expires<=?').run(time);
  db.prepare('UPDATE operator_operations SET response=NULL WHERE response IS NOT NULL AND started<=?').run(time - replayWindow);
}

function pageAudit(query, keyId = null) {
  let before = Number.MAX_SAFE_INTEGER;
  const limit = query.get('limit') ?? '25';
  if (!/^\d{1,3}$/.test(limit) || Number(limit) < 1 || Number(limit) > 100) fail('limit phải nằm trong khoảng 1–100.');
  if (query.has('cursor')) {
    const raw = query.get('cursor');
    if (!/^[\w-]{1,256}$/.test(raw)) fail('Cursor nhật ký không hợp lệ.');
    const [scope, sequence, extra] = Buffer.from(raw, 'base64url').toString('utf8').split(':');
    if (scope !== (keyId || 'all') || !/^\d{1,16}$/.test(sequence || '') || extra !== undefined || !Number.isSafeInteger(Number(sequence))) fail('Cursor nhật ký không hợp lệ.');
    before = Number(sequence);
  }
  const fields = 'id,key_id AS keyId,scope,method,endpoint,target,status,outcome,started,duration AS durationMs';
  const rows = keyId ? db.prepare(`SELECT ${fields} FROM operator_audit WHERE key_id=? AND id<? ORDER BY id DESC LIMIT ?`).all(keyId, before, Number(limit) + 1)
    : db.prepare(`SELECT ${fields} FROM operator_audit WHERE id<? ORDER BY id DESC LIMIT ?`).all(before, Number(limit) + 1);
  const more = rows.length > Number(limit);
  if (more) rows.pop();
  return {
    items: rows.map(({started, ...row}) => ({...row, startedAt: iso(started)})),
    nextCursor: more ? Buffer.from((keyId || 'all') + ':' + rows.at(-1).id).toString('base64url') : null
  };
}

export function operatorAdmin(path, method, query, user, input) {
  if (user.role !== 'owner') fail('Chỉ chủ hệ thống được quản lý khóa Muse.', 403);
  if (path === adminPrefix + '/audit' && method === 'GET') {
    const id = query.get('keyId');
    if (id && !actions.identifier(id)) fail('Mã khóa không hợp lệ.');
    return pageAudit(query, id);
  }
  if (path === adminPrefix + '/keys' && method === 'GET') return {
    keys: db.prepare('SELECT * FROM operator_keys ORDER BY created DESC,id DESC').all().map(keySummary),
    scopes: scopeOptions, expiryDays, rateLimit
  };
  if (method !== 'POST') fail('Không tìm thấy chức năng quản lý khóa.', 404);
  const match = path.match(/^\/api\/settings\/muse\/keys\/([\w-]+)\/(rotate|revoke)$/);
  if (path !== adminPrefix + '/keys' && !match) fail('Không tìm thấy chức năng quản lý khóa.', 404);
  return transaction(() => {
    const prior = match && db.prepare('SELECT * FROM operator_keys WHERE id=?').get(match[1]);
    if (match && !prior) fail('Không tìm thấy khóa Muse.', 404);
    const time = Date.now();
    if (prior && match[2] === 'revoke') {
      actions.object(input, []);
      if (!prior.revoked) {
        db.prepare('UPDATE operator_keys SET revoked=? WHERE id=?').run(time, prior.id);
        db.prepare('DELETE FROM operator_previews WHERE key_id=?').run(prior.id);
        db.prepare('UPDATE operator_operations SET response=NULL WHERE key_id=?').run(prior.id);
        audit(user.id, 'operator_key_revoked', prior.id);
      }
      return {key: keySummary({...prior, revoked: prior.revoked || time})};
    }
    if (prior?.revoked) fail('Khóa đã thu hồi. Hãy tạo khóa mới.', 409);
    actions.object(input, prior ? ['expiresInDays'] : ['name','scopes','expiresInDays']);
    const days = input.expiresInDays ?? 30;
    if (!expiryDays.includes(days)) fail('Hạn dùng khóa không hợp lệ.');
    const selected = prior ? JSON.parse(prior.scopes) : input.scopes ?? defaultScopes;
    if (!Array.isArray(selected) || !selected.length || selected.some(scope => typeof scope !== 'string' || !Object.hasOwn(scopes, scope))
      || new Set(selected).size !== selected.length) fail('Chọn ít nhất một quyền hợp lệ cho khóa.');
    const key = {
      id: uid('muse'), name: prior?.name || required(input.name, 'Tên khóa', 100), owner_id: user.id,
      scopes: JSON.stringify(selected), created: time, expires: time + days * 86400000
    };
    const secret = 'muse_v1_' + randomBytes(32).toString('base64url');
    db.prepare('INSERT INTO operator_keys(id,name,key_hash,owner_id,scopes,created,expires) VALUES(?,?,?,?,?,?,?)')
      .run(key.id, key.name, digest(secret), key.owner_id, key.scopes, key.created, key.expires);
    if (prior) {
      db.prepare('UPDATE operator_keys SET revoked=? WHERE id=?').run(time, prior.id);
      db.prepare('DELETE FROM operator_previews WHERE key_id=?').run(prior.id);
      db.prepare('UPDATE operator_operations SET response=NULL WHERE key_id=?').run(prior.id);
    }
    audit(user.id, prior ? 'operator_key_rotated' : 'operator_key_created', key.id, prior ? {previousKeyId: prior.id} : {});
    return {key: keySummary(key), secret};
  });
}

const routes = [];
function route(method, path, scope, run, options = {}) {
  routes.push({method, path, scope, run, ...options, pattern: new RegExp('^' + path.replace(':id', '([\\w.:-]{1,160})') + '$')});
}
function read(path, scope, resource, filters = '') {
  route('GET', path, scope, ({query, id, user, scopes}) => readResource(resource, query, id, user, scopes), {filters});
}
function write(method, path, scope, fields, run, options) {
  route(method, path, scope, run, {fields: fields ? fields.split(' ') : [], ...options});
}

read('/health', 'system:read', 'health');
read('/overview', 'system:read', 'overview');
read('/channels', 'channels:read', 'channels', 'status q');
read('/channels/:id', 'channels:read', 'channels');
read('/conversations', 'inbox:read', 'conversations', 'channelId status unread q');
read('/conversations/:id', 'inbox:read', 'conversations');
read('/conversations/:id/messages', 'inbox:read', 'messages');
read('/comments', 'comments:read', 'comments', 'channelId tab q');
read('/comments/:id', 'comments:read', 'comments');
read('/comments/:id/messages', 'comments:read', 'commentMessages');
read('/contents', 'content:read', 'contents', 'channelId status q');
read('/contents/:id', 'content:read', 'contents');
read('/calendar', 'content:read', 'publications', 'channelId status from to');
read('/customers', 'customers:read', 'customers', 'q');
read('/customers/:id', 'customers:read', 'customers');
read('/orders', 'orders:read', 'orders', 'customerId channelId status q');
read('/orders/:id', 'orders:read', 'orders');
read('/products', 'orders:read', 'products', 'q');
read('/learners', 'learners:read', 'learners', 'customerId status q');
read('/templates', 'inbox:read', 'templates', 'q');
read('/conversation-tags', 'inbox:read', 'tags', 'q');
read('/notifications', 'system:read', 'notifications');
read('/automation', 'automation:read', 'workflows', 'q');
route('GET', '/audit', 'system:read', ({query, keyId}) => pageAudit(query, keyId));

write('POST', '/channels/:id/sync', 'channels:read', 'target', actions.syncChannel, {external: true});
write('POST', '/conversations/:id/messages', 'inbox:reply', 'version headMessageId text assetIds', actions.sendReply, {external: true});
write('POST', '/conversations/:id/tags', 'inbox:reply', 'changes', actions.tagConversation);
write('POST', '/comments/:id/replies', 'comments:reply', 'version text assetIds', ctx => actions.sendReply(ctx, true), {external: true});
write('POST', '/comments/:id/tags', 'comments:moderate', 'changes', ctx => actions.tagConversation(ctx, true));
write('POST', '/comments/:id/resolve', 'comments:moderate', 'version', actions.resolveComment);
write('POST', '/comment-messages/:id/like', 'comments:moderate', 'like', ctx => actions.moderate(ctx, 'commentLike'), {external: true});
write('POST', '/comment-messages/:id/hide', 'comments:moderate', 'hidden', ctx => actions.moderate(ctx, 'commentHide'), {external: true});
write('DELETE', '/comment-messages/:id', 'comments:moderate', '', ctx => actions.moderate(ctx, 'commentDelete'), {external: true});
write('POST', '/contents', 'content:publish', 'title caption type channels assets', actions.draft);
write('PATCH', '/contents/:id', 'content:publish', 'title caption type channels assets version', actions.draft);
for (const mode of ['preflight','schedule','publish']) {
  const fields = {preflight: 'version immediate scheduleAt', schedule: 'version scheduleAt warningAcknowledgement', publish: 'version warningAcknowledgement'};
  write('POST', '/contents/:id/' + mode, 'content:publish', fields[mode], ctx => actions.publish(ctx, mode));
}
write('POST', '/customers/preview', 'customers:write', 'customerId changes', actions.customerPreview);
write('POST', '/customers/apply', 'customers:write', 'confirmationToken', actions.customerApply);
const orderFields = 'receiverName phone address email note items';
write('POST', '/orders', 'orders:write', 'customerId conversationId ' + orderFields, actions.createOrder);
write('PATCH', '/orders/:id', 'orders:write', 'version ' + orderFields, actions.updateOrder);

const findKey = db.prepare(`SELECT k.*,u.role,u.active FROM operator_keys k
  LEFT JOIN users u ON u.id=k.owner_id WHERE k.key_hash=?`);
const rate = db.prepare(`UPDATE operator_keys SET last_used=?,
  rate_count=CASE WHEN rate_window=? THEN rate_count+1 ELSE 1 END, rate_window=?
  WHERE id=? RETURNING rate_count`);
const startAudit = db.prepare("INSERT INTO operator_audit(key_id,scope,method,endpoint,target,outcome,started) VALUES(?,?,?,?,?,'pending',?)");
const finishAudit = db.prepare('UPDATE operator_audit SET target=?,status=?,outcome=?,duration=? WHERE id=?');
const previousOperation = db.prepare('SELECT fingerprint,status,response,started FROM operator_operations WHERE key_id=? AND request_key=?');
const claimOperation = db.prepare('INSERT INTO operator_operations(key_id,request_key,fingerprint,started) VALUES(?,?,?,?) ON CONFLICT DO NOTHING');
const finishOperation = db.prepare('UPDATE operator_operations SET status=?,response=? WHERE key_id=? AND request_key=?');
const forgetOperation = db.prepare('DELETE FROM operator_operations WHERE key_id=? AND request_key=?');
const inFlight = new Set();

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
}

function errorResult(error, external) {
  if (error.unknown === true || error.externalMessages?.length || external && error.messageId && !error.providerStatus && !error.status) return {
    status: 409, outcome: 'unknown', body: {error: 'Chưa xác định kết quả trên kênh. Hãy đối soát trước khi gửi thao tác mới.', code: 'result_unknown'}
  };
  const providerError = external && (error.providerStatus || error.providerCode || error.networkCode || !error.status);
  const status = providerError ? 502 : Number.isInteger(error.status) && error.status >= 400 && error.status <= 599 ? error.status : 500;
  const message = providerError ? 'Kênh chưa xác nhận thao tác. Kiểm tra kết nối và quyền của kênh trong Cài đặt.'
    : status >= 500 ? 'Thao tác tạm thời không thực hiện được.' : error.message;
  return {status, outcome: 'failed', body: {error: message}};
}

function validateQuery(query, definition) {
  const allowed = definition.fields ? [] : ['cursor','limit',...(definition.filters || '').split(' ').filter(Boolean)];
  const seen = new Set();
  for (const [field, value] of query) {
    if (seen.has(field) || !allowed.includes(field) || value.length > (field === 'cursor' ? 1024 : 300)) fail('Tham số truy vấn không hợp lệ.');
    if (['from','to'].includes(field) && !isoTimestamp(value)) fail('Ngày lọc phải ở định dạng ISO UTC.');
    if (['channelId','customerId'].includes(field) && !actions.identifier(value)) fail('Mã đối tượng lọc không hợp lệ.');
    seen.add(field);
  }
}

export async function operatorRequest(req, res, url, readBody) {
  const started = Date.now();
  const path = url.pathname.slice(operatorPrefix.length);
  const matched = routes.filter(route => route.pattern.test(path));
  const definition = matched.find(route => route.method === req.method);
  const entry = definition || matched[0];
  let target = entry?.pattern.exec(path)?.[1] || null;
  const bearer = /^Bearer (muse_v1_[\w-]{43})$/i.exec(req.headers.authorization || '')?.[1];
  const key = bearer && findKey.get(digest(bearer));
  const keyId = key?.id ?? null;
  const auditId = startAudit.run(keyId, entry?.scope ?? null, req.method, entry?.path || '/(không xác định)', target, started).lastInsertRowid;
  const setTarget = value => { if (actions.identifier(value)) target = value; };
  const finish = (status, outcome) => finishAudit.run(target, status, outcome, Date.now() - started, auditId);
  let claimed, lock, completed = false;
  try {
    if (!key || key.revoked || key.expires <= started || key.role !== 'owner' || key.active !== 1) {
      res.setHeader('WWW-Authenticate','Bearer realm="Muse"');
      fail('Khóa Muse không hợp lệ, đã hết hạn hoặc đã thu hồi.', 401);
    }
    const window = Math.floor(started / 60000);
    if (rate.get(started, window, window, keyId).rate_count > rateLimit) {
      res.setHeader('Retry-After', String(Math.ceil(((window + 1) * 60000 - started) / 1000)));
      fail('Đã quá giới hạn yêu cầu của khóa. Vui lòng thử lại sau.', 429);
    }
    if (!definition) {
      if (matched.length) res.setHeader('Allow', matched.map(route => route.method).join(', '));
      fail(matched.length ? 'Phương thức không hợp lệ.' : 'Không tìm thấy API Muse.', matched.length ? 405 : 404);
    }
    const allowedScopes = new Set(JSON.parse(key.scopes));
    if (!allowedScopes.has(definition.scope)) fail('Khóa Muse thiếu quyền ' + definition.scope + '.', 403);
    validateQuery(url.searchParams, definition);
    const user = {id: key.owner_id, role: 'owner'};
    const context = {keyId, query: url.searchParams, id: target, user, setTarget, scopes: allowedScopes};
    if (!target) setTarget(url.searchParams.get('channelId') || url.searchParams.get('customerId'));
    if (!definition.fields) {
      const body = await definition.run(context);
      finish(200, 'ok');
      return {status: 200, body};
    }

    const requestKey = req.headers['idempotency-key'];
    if (typeof requestKey !== 'string' || !/^[\w.-]{1,128}$/.test(requestKey)) fail('Cần Idempotency-Key hợp lệ cho thao tác này.');
    const input = actions.object((await readBody(req, 256000)).value, definition.fields);
    const current = findKey.get(digest(bearer));
    if (!current || current.revoked || current.expires <= Date.now() || current.role !== 'owner' || current.active !== 1)
      fail('Khóa Muse đã hết hạn hoặc đã thu hồi.', 401);
    context.input = input;
    if (definition.path === '/customers/preview') setTarget(input.customerId);
    const fingerprint = digest(JSON.stringify([req.method, path, canonical(input)]));
    const requestHash = digest(requestKey);
    if (definition.path === '/customers/preview') {
      context.confirmationToken = createHmac('sha256', bearer).update('muse/customer-preview/' + requestHash).digest('base64url');
    }
    const reserve = () => {
      const claim = claimOperation.run(keyId, requestHash, fingerprint, started);
      if (claim.changes) {
        claimed = requestHash;
        return;
      }
      const previous = previousOperation.get(keyId, requestHash);
      if (previous.fingerprint !== fingerprint) fail('Idempotency-Key đã dùng cho yêu cầu khác.', 409);
      if (previous.status === null) fail('Thao tác đang chạy hoặc chưa xác định kết quả. Hãy đối soát trước khi gửi thao tác mới.', 409);
      if (!previous.response || Date.now() - previous.started >= replayWindow) fail('Kết quả cũ đã hết hạn lưu. Khóa thao tác đã dùng.', 409);
      res.setHeader('Idempotency-Replayed', 'true');
      const {body, target: previousTarget} = JSON.parse(previous.response);
      if (context.confirmationToken) {
        if (Date.parse(body.expiresAt) <= Date.now()) fail('Mã xác nhận đã hết hạn. Hãy xem trước với Idempotency-Key mới.', 409);
        body.confirmationToken = context.confirmationToken;
      }
      setTarget(previousTarget);
      finish(previous.status, 'replayed');
      return {status: previous.status, body};
    };
    const commit = body => {
      if (!target) setTarget(body?.id);
      const revokedDuringOperation = definition.external && findKey.get(digest(bearer))?.revoked;
      finishOperation.run(200, revokedDuringOperation ? null : JSON.stringify({body, target}), keyId, claimed);
      finish(200, 'ok');
      return {status: 200, body: context.confirmationToken ? {...body, confirmationToken: context.confirmationToken} : body};
    };
    if (!definition.external) {
      try {
        return transaction(() => reserve() || commit(definition.run(context)));
      } catch (error) {
        claimed = null; // SQLite already rolled back the claim and the business change together.
        throw error;
      }
    }
    const replay = reserve();
    if (replay) return replay;
    lock = definition.path.startsWith('/comment-messages/') ? 'conversation:' + (get('messages', target)?.conversationId || target)
      : definition.path.startsWith('/channels/') ? 'sync:' + target + ':' + input.target : 'conversation:' + target;
    if (inFlight.has(lock)) {
      lock = null;
      fail('Đối tượng đang có thao tác xử lý. Vui lòng chờ.', 409);
    }
    inFlight.add(lock);
    const body = await definition.run(context);
    completed = true;
    return transaction(() => commit(body));
  } catch (error) {
    const result = errorResult(error, definition?.external);
    if (result.status === 401) res.setHeader('WWW-Authenticate','Bearer realm="Muse"');
    transaction(() => {
      if (claimed && !completed) {
        if (result.outcome === 'unknown' || definition?.external && result.status >= 500 && !error.status)
          finishOperation.run(result.status, JSON.stringify({body: result.body, target}), keyId, claimed);
        else forgetOperation.run(keyId, claimed);
      }
      finish(result.status, completed ? 'unknown' : result.outcome);
    });
    return result;
  } finally {
    if (lock) inFlight.delete(lock);
  }
}
