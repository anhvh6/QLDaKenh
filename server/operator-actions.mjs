import {audit, db, get, now, put} from './store.mjs';
import * as domain from './domain.mjs';
import {hideMetaComment} from './connectors.mjs';
import {syncComments} from './comments.mjs';
import {syncFacebookChat} from './facebook-chat.mjs';
import {syncSocialChat} from './social-chat.mjs';
import {forceSync} from './zalo.mjs';
import {updateConversationTags} from './conversation-tag-update.mjs';
import {publicationPreflight} from './publish-preflight.mjs';
import {orderEditorRoute} from './order-editor.mjs';
import {channelConnected} from '../public/chat-connection-state.js';
import {queueCopiedPublication} from './social-copy.mjs';
import {active, capabilities, chatHead, conversation, digest, isoTimestamp, phoneDigits, pick, project, record, rows} from './operator-data.mjs';

const {fail, required} = domain;
export const identifier = value => typeof value === 'string' && /^[\w.:-]{1,160}$/.test(value);
export function object(input, fields) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(field => !fields.includes(field))) fail('Dữ liệu hoặc trường gửi lên không hợp lệ.');
  return input;
}

const fields = (input, limits) => Object.fromEntries(Object.entries(input).map(([field, value]) => {
  if (typeof value !== 'string' || value.length > limits[field]) fail('Giá trị không hợp lệ cho trường ' + field + '.');
  return [field, value.trim()];
}));
const ids = (values, max = 20) => {
  if (!Array.isArray(values) || values.length > max || !values.every(identifier) || new Set(values).size !== values.length) fail('Danh sách mã đối tượng không hợp lệ.');
  return values;
};
const positiveVersion = version => {
  if (!Number.isInteger(version) || version < 1) fail('Cần version hợp lệ.');
  return version;
};
const requireVersion = (record, supplied) => {
  if (positiveVersion(supplied) !== record.version) fail('Dữ liệu vừa thay đổi. Hãy tải lại trước khi thao tác.', 409);
};

function connected(id, operation) {
  const channel = record('connections', id);
  if (!channelConnected(channel)) fail('Kênh chưa kết nối hoặc chưa sẵn sàng.', 409);
  if (operation && !capabilities(channel)[operation]) fail('Kênh chưa hỗ trợ thao tác này.', 422);
  return channel;
}

function assetIds(value, scope) {
  const selected = ids(value || [], 10);
  for (const id of selected) {
    const asset = record('assets', id);
    if (asset.active === false || !(asset.scopes || [scope]).includes(scope)) fail('Tệp không hỗ trợ thao tác này.', 422);
  }
  return selected;
}

export async function sendReply({id, input, user}, comment = false) {
  const target = conversation(id, comment);
  const channel = connected(target.connectionId, comment ? 'commentReply' : 'message');
  if (channel.mode === 'api') {
    if (comment && !target.externalCommentId) fail('Bình luận chưa có mã trên nền tảng.', 409);
    if (!comment && !target.externalUserId && !target.privateReplyCommentId) fail('Hội thoại chưa có người nhận trên nền tảng.', 409);
    if (!comment && ['facebook','instagram'].includes(channel.provider) && target.metaRoutingState === 'standby')
      fail('Meta đang chuyển hội thoại cho ứng dụng khác xử lý.', 409);
  }
  const assets = assetIds(input.assetIds, 'chat');
  if (assets.some(assetId => {
    const asset = get('assets', assetId);
    return asset.connectionId && asset.connectionId !== channel.id || asset.conversationId && asset.conversationId !== id;
  })) fail('Tệp thuộc hội thoại hoặc kênh khác.', 403);
  const text = input.text === undefined ? '' : required(input.text, 'Nội dung', 5000);
  if (!text && !assets.length) fail('Nhập nội dung hoặc chọn media.');
  if (!comment && input.headMessageId !== null && !identifier(input.headMessageId)) fail('Cần headMessageId từ lần đọc hội thoại gần nhất.');
  const expected = input.version;
  requireVersion(target, expected);
  const beforeSend = () => {
    connected(target.connectionId, comment ? 'commentReply' : 'message');
    const head = chatHead(id);
    if (!comment && (head?.id ?? null) !== input.headMessageId) fail('Đuôi hội thoại đã đổi. Đọc tin nhắn trước khi gửi.', 409);
    if (head?.direction === 'outgoing' && (head.status !== 'failed' || head.externalMessages?.length) && head.status !== 'deleted'
      && String(head.text || '').trim() === text && JSON.stringify((head.attachments || []).map(item => item.assetId)) === JSON.stringify(assets))
      fail('Đuôi hội thoại đã có nội dung này hoặc tin đang chờ đối soát.', 409);
  };
  const result = await domain.reply(user, id, {version: expected, text, assetIds: assets}, {beforeSend});
  return {...project('messages', result), conversationVersion: result.conversationVersion};
}

export function tagConversation({id, input, user}, comment = false) {
  conversation(id, comment);
  if (!Array.isArray(input.changes) || input.changes.length > 100) fail('Danh sách thẻ không hợp lệ.');
  for (const change of input.changes) object(change, ['name','selected']);
  return project(comment ? 'comments' : 'conversations', updateConversationTags(user, id, input.changes));
}

export function resolveComment({id, input, user}) {
  const comment = conversation(id, true);
  requireVersion(comment, input.version);
  const saved = put('conversations', {...comment, status: 'resolved', unread: false}, comment.version);
  audit(user.id, 'comment_resolved', id);
  return project('comments', saved);
}

export async function moderate({id, input, user}, operation) {
  const message = record('messages', id);
  const comment = conversation(message.conversationId, true);
  if (message.direction !== 'incoming') fail('Chỉ quản lý được bình luận của khách.', 422);
  const channel = connected(comment.connectionId, operation);
  if (channel.mode !== 'demo' && !message.externalId) fail('Bình luận chưa có mã trên nền tảng.', 409);
  if (operation === 'commentDelete') return project('messages', await domain.deleteCommentMessage(user, id));
  const name = operation === 'commentLike' ? 'like' : 'hidden';
  if (typeof input[name] !== 'boolean') fail('Cần giá trị true hoặc false cho ' + name + '.');
  if (operation === 'commentLike') return project('messages', await domain.reactMessage(user, id, input));
  if (channel.mode === 'demo' && message.hidden === input.hidden) return project('messages', message);
  if (channel.mode !== 'demo') await hideMetaComment(channel, message.externalId, input.hidden);
  const latest = get('messages', id);
  if (!active(latest)) fail('Bình luận đã thay đổi trong lúc cập nhật.', 409);
  const saved = put('messages', {...latest, hidden: input.hidden});
  audit(user.id, 'comment_visibility_changed', id, {hidden: input.hidden});
  return project('messages', saved);
}

export function draft({id, user, input}) {
  const existing = id ? record('contents', id) : null;
  if (existing) requireVersion(existing, input.version);
  const details = fields(pick(input, 'title caption type'), {title: 250, caption: 100000, type: 10});
  if (!existing) {
    details.title = required(details.title, 'Tên nội dung', 250);
    details.type ||= 'text';
  }
  if (input.channels !== undefined) {
    details.channels = ids(input.channels);
    for (const channelId of details.channels) record('connections', channelId);
  }
  if (input.assets !== undefined) {
    details.assets = assetIds(input.assets, 'post');
    if (details.assets.some(id => get('assets', id).conversationId || get('assets', id).connectionId)) fail('Chỉ dùng tệp trong thư viện đăng bài.', 403);
  }
  return project('contents', domain.editRecord(user, 'contents', id, {...details, version: input.version}));
}

export function publish({id, user, input}, mode) {
  const content = record('contents', id);
  requireVersion(content, input.version);
  for (const channelId of content.channels || []) {
    const channel = connected(channelId);
    if (!capabilities(channel).publishFormats.includes(content.variants?.[channelId]?.type || content.type)) fail('Kênh chưa hỗ trợ định dạng đăng đã chọn.', 422);
  }
  const request = {version: input.version, immediate: mode === 'publish' || mode === 'preflight' && input.immediate === true,
    scheduleAt: input.scheduleAt, reviewWarnings: true, warningAcknowledgement: input.warningAcknowledgement};
  if (!request.immediate && !isoTimestamp(input.scheduleAt)) fail('Lịch đăng cần ngày giờ ISO UTC.');
  if (input.warningAcknowledgement !== undefined && (typeof input.warningAcknowledgement !== 'string' || !/^[a-f0-9]{64}$/.test(input.warningAcknowledgement)))
    fail('Mã xác nhận cảnh báo không hợp lệ.');
  if (mode === 'preflight') return publicationPreflight(user, content, request);
  if (content.sourceCopyId && !content.copyReady) {
    const result = queueCopiedPublication(user, id, request, {defer: true});
    return {preparing: true, jobId: result.job.id};
  }
  const result = domain.schedule(user, id, request);
  return {items: result.map(row => project('publications', row))};
}

const customerFields = {name: 150, phone: 35, email: 200, address: 500, note: 10000};
function customerSnapshot(customerId, patch) {
  const before = customerId ? record('customers', customerId) : null;
  if (!before || patch.name !== undefined) required(patch.name, 'Tên khách hàng', 150);
  if (patch.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(patch.email)) fail('Email không hợp lệ.');
  if (patch.phone) {
    const digits = phoneDigits(patch.phone);
    if (!/^[+() .\d-]+$/.test(patch.phone) || digits.length < 7 || digits.length > 15) fail('Số điện thoại không hợp lệ.');
    if (digits !== phoneDigits(before?.phone) && rows('customers').some(row => active(row) && row.id !== customerId && phoneDigits(row.phone) === digits)) fail('Số điện thoại đã có hồ sơ. Hãy đối chiếu khách trước khi cập nhật.', 409);
  }
  return before;
}

export function customerPreview({input, keyId, confirmationToken}) {
  const customerId = input.customerId ?? null;
  if (customerId !== null && !identifier(customerId)) fail('Mã khách hàng không hợp lệ.');
  const patch = fields(object(input.changes, Object.keys(customerFields)), customerFields);
  if (!Object.keys(patch).length) fail('Chọn thông tin cần thay đổi.');
  const before = customerSnapshot(customerId, patch);
  const expires = Date.now() + 300000;
  db.prepare('DELETE FROM operator_previews WHERE expires <= ?').run(Date.now());
  db.prepare('INSERT INTO operator_previews(token_hash,key_id,customer_id,version,patch,expires) VALUES(?,?,?,?,?,?)')
    .run(digest(confirmationToken), keyId, customerId, before?.version ?? null, JSON.stringify(patch), expires);
  const visible = before && pick(before, Object.keys(customerFields).join(' '));
  return {customerId, before: visible, after: {...visible, ...patch}, expiresAt: new Date(expires).toISOString()};
}

export function customerApply({input, keyId, user, setTarget}) {
  if (typeof input.confirmationToken !== 'string' || !/^[\w-]{43}$/.test(input.confirmationToken)) fail('Mã xác nhận không hợp lệ.', 409);
  const hash = digest(input.confirmationToken);
  const preview = db.prepare('SELECT * FROM operator_previews WHERE token_hash=? AND key_id=? AND expires>? AND used=0').get(hash, keyId, Date.now());
  if (!preview) fail('Mã xác nhận đã hết hạn, đã dùng hoặc không thuộc khóa này.', 409);
  setTarget(preview.customer_id);
  const current = preview.customer_id ? get('customers', preview.customer_id) : null;
  if (preview.customer_id && (!active(current) || current.version !== preview.version)) fail('Hồ sơ vừa thay đổi. Hãy xem trước lại.', 409);
  const changes = JSON.parse(preview.patch);
  customerSnapshot(preview.customer_id, changes);
  const saved = domain.editRecord(user, 'customers', preview.customer_id, {...changes, version: preview.version});
  db.prepare('UPDATE operator_previews SET used=1 WHERE token_hash=?').run(hash);
  return project('customers', saved);
}

const orderFields = {receiverName: 200, phone: 30, address: 500, email: 200, note: 2000};
function orderItems(items) {
  if (!Array.isArray(items) || !items.length || items.length > 200) fail('Chọn từ 1 đến 200 sản phẩm.');
  return items.map(item => {
    object(item, ['productId','quantity']);
    if (!identifier(item.productId) || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 10000) fail('Mã sản phẩm hoặc số lượng không hợp lệ.');
    return item;
  });
}

export function createOrder({input, user}) {
  if (!identifier(input.customerId)) fail('Cần mã khách hàng hợp lệ.');
  record('customers', input.customerId);
  if (input.conversationId !== undefined) {
    if (!identifier(input.conversationId)) fail('Mã hội thoại không hợp lệ.');
    const conv = conversation(input.conversationId);
    if (conv.customerId !== input.customerId) fail('Hội thoại không khớp khách hàng.', 409);
    if (rows('orders').some(order => active(order) && order.conversationId === conv.id && order.status === 'draft' && order.items?.length))
      fail('Hội thoại đã có đơn nháp. Hãy cập nhật đơn hiện có.', 409);
  }
  const details = fields(pick(input, Object.keys(orderFields).join(' ')), orderFields);
  return project('orders', domain.createOrder(user, {...details, customerId: input.customerId, conversationId: input.conversationId, items: orderItems(input.items)}));
}

export function updateOrder({id, input, user}) {
  const order = record('orders', id);
  requireVersion(order, input.version);
  const details = fields(pick(input, Object.keys(orderFields).join(' ')), orderFields);
  const items = input.items === undefined ? order.items.map(item => pick(item, 'productId quantity price')) : orderItems(input.items);
  if (input.items !== undefined && (order.discount || order.shippingFee || order.surcharge || order.freeShipping || order.bankTransfer || order.paid))
    fail('Đơn có điều chỉnh giá hoặc đã ghi nhận thanh toán. Chủ hệ thống cần kiểm tra trước khi đổi sản phẩm.', 409);
  if (input.items === undefined && Object.keys(details).length === 0) fail('Chọn thông tin cần thay đổi.');
  const request = {...pick(order, Object.keys(orderFields).join(' ') + ' discount shippingFee freeShipping bankTransfer transferAmount'),
    ...details, version: input.version, items};
  return project('orders', orderEditorRoute('/api/orders/' + id + '/editor', 'PATCH', request, user));
}

export async function syncChannel({id, input}) {
  if (!['inbox','comments'].includes(input.target)) fail('target phải là inbox hoặc comments.');
  const channel = connected(id, input.target === 'inbox' ? 'syncInbox' : 'syncComments');
  if (channel.mode === 'demo') return {id, target: input.target, status: 'demo'};
  if (input.target === 'comments') {
    const state = await syncComments(channel);
    if (!state || state.status !== 'ready' || state.lastTransientError) fail('Chưa đồng bộ được bình luận. Kiểm tra trạng thái kênh trong Cài đặt.', 502);
    return {id, target: input.target, status: state.status, syncedAt: state.syncedAt};
  }
  if (channel.provider === 'zalo_personal') {
    await forceSync(id);
    return {id, target: input.target, status: 'started'};
  }
  const meta = ['facebook','instagram'].includes(channel.provider);
  const result = meta ? await syncFacebookChat(channel) : await syncSocialChat(channel);
  const state = meta ? result : get('social_chat_sync', id);
  return {id, target: input.target, status: result?.running ? 'running' : 'complete', ...pick(state || {}, 'imported more syncedAt')};
}
