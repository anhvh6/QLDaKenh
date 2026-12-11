import test, {after, before} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {Readable} from 'node:stream';
import {randomUUID, createHash} from 'node:crypto';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'hub-operator-'));
process.env.DATA_DIR = dir;
process.env.PLAN_REMOTE_CATALOG = '0';
delete process.env.SUPABASE_URL;
const {db, put, get, all, saveSecret} = await import('../server/store.mjs');
const {hideMetaComment} = await import('../server/connectors.mjs');
const {server} = await import('../server/index.mjs');
const {expireOperatorData} = await import('../server/operator-api.mjs');
const serve = server.listeners('request')[0];
let cookie, csrf;

function insertFixtures() {
  put('connections', {id: 'qa-chat', mode: 'demo', provider: 'facebook', name: 'Kênh QA', status: 'connected',
    token: 'fixture-channel-secret', accountId: 'fixture-private-channel-account'});
  saveSecret('qa-chat', {token: 'fixture-connector-secret'});
  put('connections', {id: 'qa-unavailable', mode: 'api', provider: 'youtube', name: 'YouTube QA', status: 'connected'});
  put('connections', {id: 'qa-offline', mode: 'demo', provider: 'facebook', name: 'Kênh ngoại tuyến', status: 'disconnected'});
  put('customers', {id: 'qa-customer', name: 'Huyền Mướp', phone: '+84 912 345 678', note: 'Ghi chú cũ'});
  put('customers', {id: 'qa-learner', name: 'Lan QA', origin: 'taophacdo', customer_id: 'LEARN-QA', status: 'ACTIVE', video_date: '2026-12-01'});
  put('conversations', {id: 'qa-conversation', kind: 'message', connectionId: 'qa-chat', customerId: 'qa-customer', unread: true,
    lastMessage: 'Xin chào', lastAt: '2026-12-01T09:00:00Z', status: 'open'});
  put('conversations', {id: 'qa-offline-thread', kind: 'message', connectionId: 'qa-offline', customerId: 'qa-customer', status: 'open'});
  put('conversations', {id: 'qa-comment', externalCommentId: 'qa-social-comment', kind: 'comment', connectionId: 'qa-chat',
    customerId: 'qa-customer', unread: true, lastCommentDirection: 'incoming', lastAt: '2026-12-02T09:00:00Z', lastMessage: 'Sản phẩm tốt', status: 'open'});
  put('messages', {id: 'qa-head', conversationId: 'qa-conversation', direction: 'incoming', text: 'Xin chào', createdAt: '2026-12-01T09:00:00Z'});
  put('messages', {id: 'qa-earlier', conversationId: 'qa-conversation', direction: 'incoming', text: 'Tin trước đó', createdAt: '2026-12-01T08:00:00Z'});
  put('messages', {id: 'qa-comment-message', conversationId: 'qa-comment', direction: 'incoming', text: 'Sản phẩm tốt', externalId: 'qa-social-comment', createdAt: '2026-12-02T09:00:00Z'});
  put('tags', {id: 'qa-tag', name: 'Đang tư vấn'});
  put('products', {id: 'qa-product', name: 'Gói dịch vụ', sku: 'QA-1', price: 120000, productType: 'service', active: true});
  put('templates', {id: 'qa-template', name: 'Mẫu QA', text: 'Xin chào'});
  put('notifications', {id: 'qa-notification', route: 'comments', title: 'Bình luận mới', body: 'Nội dung mẫu'});
  put('workflows', {id: 'qa-workflow', name: 'Quy tắc QA', enabled: false});
}

async function request(path, {method = 'GET', payload, token, session = false, key, csrfToken = csrf} = {}) {
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (session) {
    headers.Cookie = typeof session === 'string' ? session : cookie;
    if (csrfToken) headers['X-CSRF-Token'] = csrfToken;
  }
  if (payload !== undefined) headers['Content-Type'] = 'application/json';
  if (key) headers['Idempotency-Key'] = key;
  const req = Readable.from(payload === undefined ? [] : [Buffer.from(JSON.stringify(payload))]);
  Object.assign(req, {url: path, method, headers: Object.fromEntries(new Headers(headers))});
  const res = Object.assign(new EventEmitter(), {
    req, headers: new Headers(), statusCode: 200,
    setHeader(name, value) { this.headers.set(name, value); },
    getHeader(name) { return this.headers.get(name); },
    writeHead(status, values) {
      this.statusCode = status;
      for (const [name, value] of Object.entries(values)) this.setHeader(name, value);
      this.headersSent = true;
    }
  });
  const response = new Promise(resolve => {
    res.end = data => {
      res.emit('finish');
      resolve({status: res.statusCode, headers: res.headers, body: JSON.parse(data)});
    };
  });
  await serve(req, res);
  return response;
}
async function createKey(scopes) {
  const result = await request('/api/settings/muse/keys', {method: 'POST', session: true, key: 'web-create', payload: {name: 'Fixture Muse', scopes}});
  assert.equal(result.status, 200);
  return result.body;
}
const op = '/api/operator/v1';
const write = (path, token, payload, method = 'POST', key = randomUUID()) =>
  request(op + path, {token, payload, method, key});
const ok = async requestPromise => {
  const result = await requestPromise;
  assert.equal(result.status, 200, result.body.error);
  return result.body;
};

before(async () => {
  insertFixtures();
  const setup = await request('/api/setup', {method: 'POST', payload: {email: 'muse-owner@example.test', name: 'QA Owner', password: 'fixture-passphrase-qa'}});
  assert.equal(setup.status, 200);
  cookie = setup.headers.get('set-cookie').split(';')[0];
  csrf = setup.body.csrf;
});

after(() => {
  db.close();
  rmSync(dir, {recursive: true, force: true});
});

test('Bearer authentication, owner and CSRF boundaries, expiry, rotation and revocation', async () => {
  const created = await createKey();
  const {key, secret} = created;
  assert.ok(/^muse_v1_[\w-]{43}$/.test(secret));
  assert.ok(key.scopes.every(scope => scope.endsWith(':read')));
  const hash = db.prepare('SELECT key_hash FROM operator_keys WHERE id=?').get(key.id).key_hash;
  assert.ok(hash === createHash('sha256').update(secret).digest('hex'));
  assert.equal(db.prepare("SELECT count(*) AS count FROM idempotency WHERE key LIKE '%/api/settings/muse/%'").get().count, 0);

  const anonymous = await request(op + '/health', {session: true});
  assert.equal(anonymous.status, 401);
  assert.match(anonymous.headers.get('www-authenticate'), /Bearer/);
  assert.equal((await request('/api/state', {token: secret})).status, 401);
  assert.equal((await request('/api/settings/muse/keys', {token: secret})).status, 401);
  assert.equal((await request('/api/settings/muse/keys', {method: 'POST', session: true, csrfToken: '', payload: {name: 'Blocked'}})).status, 403);
  db.prepare('INSERT INTO users(id,email,name,role,password) VALUES(?,?,?,?,?)').run('operator-qa-staff','staff@example.test','QA Staff','manager','unused');
  db.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run(createHash('sha256').update('qa-staff-session').digest('hex'), 'operator-qa-staff', 'qa-staff-csrf', Date.now()+60000);
  assert.equal((await request('/api/settings/muse/keys', {session: 'hub_session=qa-staff-session'})).status, 403);
  assert.equal((await request('/api/settings/muse/keys/' + key.id + '/revoke', {method: 'POST', session: 'hub_session=qa-staff-session', csrfToken: 'qa-staff-csrf', payload: {}})).status, 403);

  assert.equal((await request(op + '/health', {token: secret})).status, 200);
  assert.equal((await write('/orders', secret, {})).status, 403);
  assert.equal((await request(op + '/connections/qa-chat/oauth/start', {token: secret})).status, 404);
  const summary = await ok(request('/api/settings/muse/keys', {session: true}));
  assert.ok(summary.keys.find(row => row.id === key.id).lastUsedAt);
  assert.ok(!JSON.stringify(summary).includes(secret));
  const rotated = await ok(request('/api/settings/muse/keys/' + key.id + '/rotate', {method: 'POST', session: true, payload: {expiresInDays: 7}}));
  assert.ok(rotated.secret !== secret);
  assert.equal((await request(op + '/health', {token: secret})).status, 401);
  assert.equal((await request(op + '/health', {token: rotated.secret})).status, 200);
  db.prepare('UPDATE operator_keys SET expires=? WHERE id=?').run(Date.now() - 1, rotated.key.id);
  assert.equal((await request(op + '/health', {token: rotated.secret})).status, 401);
  await ok(request('/api/settings/muse/keys/' + rotated.key.id + '/revoke', {method: 'POST', session: true, payload: {}}));
  const revoked = await ok(request('/api/settings/muse/keys', {session: true}));
  assert.equal(revoked.keys.find(row => row.id === rotated.key.id).status, 'revoked');
});

test('scoped reads, cursor filters, accentless comments, private response projections and audit', async () => {
  const {key, secret} = await createKey();
  const health = await ok(request(op + '/health', {token: secret}));
  assert.equal(health.ok, true);
  const overview = await ok(request(op + '/overview', {token: secret}));
  assert.equal(overview.metrics.channels.connected, 2);
  const channel = await ok(request(op + '/channels/qa-chat', {token: secret}));
  assert.equal(channel.capabilities.commentHide, true);
  assert.ok(!JSON.stringify(channel).includes('fixture-'));
  const first = await ok(request(op + '/channels?limit=1', {token: secret}));
  const second = await ok(request(op + '/channels?limit=1&cursor=' + first.nextCursor, {token: secret}));
  assert.notEqual(first.items[0].id, second.items[0].id);
  assert.equal((await request(op + '/channels?status=connected&cursor=' + first.nextCursor, {token: secret})).status, 400);
  const conversations = await ok(request(op + '/conversations?channelId=qa-chat&unread=true&q=xin%20chao', {token: secret}));
  assert.deepEqual(conversations.items.map(row => row.id), ['qa-conversation']);
  const tail = await ok(request(op + '/conversations/qa-conversation/messages?limit=1', {token: secret}));
  assert.equal(tail.headMessageId, 'qa-head');
  assert.equal(tail.items[0].id, 'qa-head');
  const prior = await ok(request(op + '/conversations/qa-conversation/messages?limit=1&cursor=' + tail.nextCursor, {token: secret}));
  assert.equal(prior.items[0].id, 'qa-earlier');
  assert.equal(prior.nextCursor, null);
  assert.equal((await request(op + '/conversations/qa-comment/messages', {token: secret})).status, 404);
  assert.equal((await ok(request(op + '/comments?tab=pending&channelId=qa-chat&q=huyen%20muop', {token: secret}))).items[0].id, 'qa-comment');
  assert.equal((await ok(request(op + '/customers?q=0912345678', {token: secret}))).items[0].id, 'qa-customer');
  assert.equal((await ok(request(op + '/learners?q=lan', {token: secret}))).items[0].hasPlan, true);
  const resources = {products: 'qa-product', templates: 'qa-template', notifications: 'qa-notification', automation: 'qa-workflow'};
  for (const [resource, id] of Object.entries(resources)) {
    const result = await ok(request(op + '/' + resource, {token: secret}));
    assert.ok(result.items.some(row => row.id === id));
  }
  const limited = await createKey(['system:read']);
  assert.deepEqual((await ok(request(op + '/overview', {token: limited.secret}))).metrics, {});
  const notification = (await ok(request(op + '/notifications', {token: limited.secret}))).items.find(row => row.id === 'qa-notification');
  assert.equal(notification.body, undefined);
  assert.equal((await request(op + '/customers', {token: limited.secret})).status, 403);
  const ownLog = await ok(request(op + '/audit?limit=100', {token: secret}));
  assert.ok(ownLog.items.every(row => row.keyId === key.id));
  assert.ok(ownLog.items.some(row => row.endpoint === '/channels/:id' && row.target === 'qa-chat' && row.status === 200 && row.durationMs >= 0));
  const log = await ok(request('/api/settings/muse/audit?keyId=' + limited.key.id, {session: true}));
  assert.ok(log.items.some(row => row.scope === 'customers:read' && row.status === 403));
});

test('rate limit is isolated per key and recorded', async t => {
  const time = Date.now();
  t.mock.method(Date, 'now', () => time);
  const {key, secret} = await createKey(['system:read']);
  const limit = (await ok(request('/api/settings/muse/keys', {session: true}))).rateLimit;
  db.prepare('UPDATE operator_keys SET rate_window=?,rate_count=? WHERE id=?').run(Math.floor(Date.now() / 60000), limit, key.id);
  const blocked = await request(op + '/health', {token: secret});
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);
  const other = await createKey(['system:read']);
  assert.equal((await request(op + '/health', {token: other.secret})).status, 200);
  assert.equal((await ok(request('/api/settings/muse/audit?keyId=' + key.id, {session: true}))).items[0].status, 429);
});

test('preview/apply is per-key, single-use and invalidated by changes or expiry', async () => {
  const {secret} = await createKey(['customers:write']);
  const other = await createKey(['customers:write']);
  const previewRequest = {customerId: 'qa-customer', changes: {note: 'Ghi chú mới'}};
  const previewKey = randomUUID();
  const preview = await ok(write('/customers/preview', secret, previewRequest, 'POST', previewKey));
  const repeated = await ok(write('/customers/preview', secret, previewRequest, 'POST', previewKey));
  assert.ok(repeated.confirmationToken === preview.confirmationToken);
  assert.ok(!db.prepare('SELECT response FROM operator_operations WHERE request_key=?').get(createHash('sha256').update(previewKey).digest('hex')).response.includes(preview.confirmationToken));
  assert.equal(preview.before.note, 'Ghi chú cũ');
  assert.equal(preview.after.note, 'Ghi chú mới');
  assert.ok(Date.parse(preview.expiresAt) - Date.now() <= 300000);
  assert.equal(get('customers','qa-customer').note, 'Ghi chú cũ');
  assert.equal((await write('/customers/apply', other.secret, {confirmationToken: preview.confirmationToken})).status, 409);
  put('customers', {...get('customers','qa-customer'), address: 'Địa chỉ đổi'});
  assert.equal((await write('/customers/apply', secret, {confirmationToken: preview.confirmationToken})).status, 409);
  const second = await ok(write('/customers/preview', secret, previewRequest));
  const operationKey = randomUUID();
  const apply = () => write('/customers/apply', secret, {confirmationToken: second.confirmationToken}, 'POST', operationKey);
  const applied = await ok(apply());
  assert.equal(applied.note, 'Ghi chú mới');
  assert.equal((await apply()).headers.get('idempotency-replayed'), 'true');
  assert.equal((await write('/customers/apply', secret, {confirmationToken: second.confirmationToken})).status, 409);
  const expired = await ok(write('/customers/preview', secret, {changes: {name: 'Khách mới', phone: '0987654321'}}));
  db.prepare('UPDATE operator_previews SET expires=0 WHERE token_hash=?').run(createHash('sha256').update(expired.confirmationToken).digest('hex'));
  assert.equal((await write('/customers/apply', secret, {confirmationToken: expired.confirmationToken})).status, 409);
  const create = await ok(write('/customers/preview', secret, {changes: {name: 'Khách mới', phone: '0987654321'}}));
  assert.equal(create.before, null);
  assert.equal((await ok(write('/customers/apply', secret, {confirmationToken: create.confirmationToken}))).name, 'Khách mới');
  assert.equal((await write('/customers/preview', secret, {changes: {name: 'Tên khác', phone: '+84 987 654 321'}})).status, 409);
});

test('chat receipt idempotency, changed tail, unsupported channel and comment moderation', async () => {
  const {secret} = await createKey(['inbox:read','inbox:reply','comments:read','comments:reply','comments:moderate','channels:read']);
  const input = {version: get('conversations','qa-conversation').version, headMessageId: 'qa-head', text: 'Chào từ fixture'};
  assert.equal((await request(op + '/conversations/qa-conversation/messages', {token: secret, method: 'POST', payload: input})).status, 400);
  const dedupe = randomUUID();
  const send = payload => write('/conversations/qa-conversation/messages', secret, payload, 'POST', dedupe);
  const attempts = await Promise.all([send(input), send(input)]);
  assert.ok(attempts.some(result => result.status === 200));
  const sent = attempts.find(result => result.status === 200).body;
  assert.equal((await send(input)).headers.get('idempotency-replayed'), 'true');
  assert.equal((await send({...input, text: 'Khác'})).status, 409);
  assert.equal(all('messages').filter(row => row.text === input.text).length, 1);
  const current = get('conversations','qa-conversation');
  assert.equal((await write('/conversations/qa-conversation/messages', secret, {...input, version: current.version})).status, 409);
  assert.equal((await write('/conversations/qa-conversation/messages', secret, {...input, version: current.version, headMessageId: sent.id})).status, 409);
  const offline = {version: get('conversations','qa-offline-thread').version, headMessageId: null, text: input.text};
  assert.equal((await write('/conversations/qa-offline-thread/messages', secret, offline)).status, 409);
  const tag = {changes: [{name: 'Đang tư vấn', selected: true}]};
  assert.deepEqual((await ok(write('/conversations/qa-conversation/tags', secret, tag))).tags, ['Đang tư vấn']);
  assert.deepEqual((await ok(write('/comments/qa-comment/tags', secret, tag))).tags, ['Đang tư vấn']);
  const comment = () => get('conversations','qa-comment');
  const reply = await ok(write('/comments/qa-comment/replies', secret, {version: comment().version, text: 'Cảm ơn'}));
  assert.equal(reply.text, 'Cảm ơn');
  assert.equal((await ok(request(op + '/comments?tab=pending', {token: secret}))).items.length, 0);
  assert.equal((await ok(write('/comment-messages/qa-comment-message/like', secret, {like: true}))).liked, true);
  assert.equal((await ok(write('/comment-messages/qa-comment-message/hide', secret, {hidden: true}))).hidden, true);
  assert.equal((await ok(write('/comments/qa-comment/resolve', secret, {version: comment().version}))).status, 'resolved');
  assert.equal((await ok(write('/comment-messages/qa-comment-message', secret, undefined, 'DELETE'))).status, 'deleted');
  assert.equal((await ok(write('/channels/qa-chat/sync', secret, {target: 'comments'}))).status, 'demo');
  assert.equal((await write('/channels/qa-unavailable/sync', secret, {target: 'inbox'})).status, 422);
});

test('publishing queue and draft order mutations use existing business rules', async () => {
  const {secret} = await createKey(['content:read','content:publish','orders:read','orders:write']);
  const content = await ok(write('/contents', secret, {title: 'Nội dung QA', type: 'text', caption: 'Nội dung mẫu', channels: ['qa-chat']}));
  const edited = await ok(write('/contents/' + content.id, secret, {version: content.version, caption: 'Nội dung mẫu đã sửa'}, 'PATCH'));
  const preflight = await ok(write('/contents/' + content.id + '/preflight', secret, {version: edited.version, immediate: true}));
  assert.equal(preflight.ok, true);
  const jobs = await ok(write('/contents/' + content.id + '/publish', secret, {version: edited.version, warningAcknowledgement: preflight.reviewToken}));
  assert.equal(jobs.items[0].connectionId, 'qa-chat');
  assert.equal((await ok(request(op + '/calendar?channelId=qa-chat', {token: secret}))).items[0].contentId, content.id);
  const future = await ok(write('/contents', secret, {title: 'Lịch QA', caption: 'Lịch đăng mẫu', channels: ['qa-chat']}));
  const scheduleAt = new Date(Date.now() + 30 * 60000).toISOString();
  const plan = await ok(write('/contents/' + future.id + '/preflight', secret, {version: future.version, scheduleAt}));
  const scheduled = await ok(write('/contents/' + future.id + '/schedule', secret, {version: future.version, scheduleAt, warningAcknowledgement: plan.reviewToken}));
  assert.equal(scheduled.items[0].scheduleAt, scheduleAt);
  const orderInput = {customerId: 'qa-customer', conversationId: 'qa-conversation', items: [{productId: 'qa-product', quantity: 2}]};
  assert.equal((await write('/orders', secret, {...orderInput, discount: 1})).status, 400);
  const order = await ok(write('/orders', secret, orderInput));
  assert.equal(order.total, 240000);
  assert.equal((await write('/orders', secret, orderInput)).status, 409);
  const updated = await ok(write('/orders/' + order.id, secret, {version: order.version, note: 'Đơn QA', items: [{productId: 'qa-product', quantity: 3}]}, 'PATCH'));
  assert.equal(updated.note, 'Đơn QA');
  assert.equal(updated.total, 360000);
  assert.equal((await write('/orders/' + order.id, secret, {version: order.version, note: 'Cũ'}, 'PATCH')).status, 409);
  assert.equal((await ok(request(op + '/orders?customerId=qa-customer', {token: secret}))).items[0].id, order.id);
});

test('Meta moderation uses the provider-specific visibility parameter and requires acknowledgment', async () => {
  const channel = get('connections','qa-chat');
  let called = false;
  await hideMetaComment(channel, 'fixture/comment', true, async (url, request) => {
    assert.match(url, /fixture%2Fcomment$/);
    assert.equal(request.method, 'POST');
    assert.deepEqual(JSON.parse(request.body), {is_hidden: true});
    called = true;
    return {success: true};
  });
  assert.equal(called, true);
  await assert.rejects(hideMetaComment(channel, 'fixture', false, async () => ({})), {unknown: true});
  const instagram = {id: 'qa-ig', provider: 'instagram'};
  saveSecret(instagram.id, {userToken: 'fixture-instagram-user-credential'});
  await hideMetaComment(instagram, 'fixture', false, async (url, request) => {
    assert.equal(new URL(url).searchParams.get('hide'), 'false');
    assert.equal(request.method, 'POST');
    assert.ok(request.headers.Authorization === 'Bearer fixture-instagram-user-credential');
    return {success: true};
  });
});

test('provider ambiguity is recorded without leaking responses or repeating the send', async t => {
  const channel = {id: 'qa-facebook', status: 'connected', mode: 'api', provider: 'facebook', accountId: 'fixture-page'};
  put('connections', channel);
  saveSecret(channel.id, {token: 'fixture-private-token'});
  put('conversations', {id: 'qa-uncertain', kind: 'message', connectionId: channel.id, customerId: 'qa-customer',
    externalUserId: 'fixture-person', lastInboundAt: new Date().toISOString(), status: 'open'});
  const {key, secret} = await createKey(['inbox:reply','system:read']);
  let sends = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    sends++;
    return Response.json({error: {code: 2, message: 'fixture-private-provider-response'}}, {status: 503});
  });
  const payload = {version: get('conversations','qa-uncertain').version, headMessageId: null, text: 'Tin chờ đối soát'};
  const operation = randomUUID();
  const send = () => write('/conversations/qa-uncertain/messages', secret, payload, 'POST', operation);
  const result = await send();
  assert.equal(result.status, 409);
  assert.equal(result.body.code, 'result_unknown');
  assert.ok(!JSON.stringify(result.body).includes('fixture-private'));
  assert.equal(get('conversations', 'qa-uncertain').sending, false);
  assert.equal((await send()).headers.get('idempotency-replayed'), 'true');
  const entries = (await ok(request(op + '/audit', {token: secret}))).items;
  assert.ok(entries.some(row => row.keyId === key.id && row.target === 'qa-uncertain' && row.outcome === 'unknown'));
  const storedKey = createHash('sha256').update(operation).digest('hex');
  db.prepare('UPDATE operator_operations SET started=? WHERE request_key=?').run(Date.now() - 86400001, storedKey);
  expireOperatorData();
  assert.equal(db.prepare('SELECT response FROM operator_operations WHERE request_key=?').get(storedKey).response, null);
  assert.equal((await send()).status, 409);
  assert.equal(sends, 1);
});

test('copied posts enter the existing preparation queue only once', async () => {
  const {secret} = await createKey(['content:read','content:publish']);
  const owner = db.prepare("SELECT id FROM users WHERE role='owner'").get().id;
  saveSecret('drive-' + owner, {refreshToken: 'fixture-drive-refresh'});
  put('copy_posts', {id: 'qa-copy-source', userId: owner, title: 'Nội dung sao chép', media: []});
  const draft = put('contents', {id: 'qa-copy-draft', sourceCopyId: 'qa-copy-source', copyReady: false,
    title: 'Nội dung sao chép', caption: 'Nội dung mẫu', type: 'text', channels: ['qa-chat']});
  const preflight = await ok(write('/contents/qa-copy-draft/preflight', secret, {version: draft.version, immediate: true}));
  const input = {version: draft.version, warningAcknowledgement: preflight.reviewToken};
  const operation = randomUUID();
  const path = '/contents/qa-copy-draft/publish';
  const result = await ok(write(path, secret, input, 'POST', operation));
  assert.equal(result.preparing, true);
  assert.equal((await ok(write(path, secret, input, 'POST', operation))).jobId, result.jobId);
  assert.equal((await write(path, secret, input)).status, 409);
  const info = await ok(request(op + '/contents/qa-copy-draft', {token: secret}));
  assert.equal(info.preparation.status, 'queued');
  assert.equal(all('copy_jobs').filter(job => job.contentId === draft.id).length, 1);
});
