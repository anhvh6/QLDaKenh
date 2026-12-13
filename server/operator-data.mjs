import {deletedLearner,progressFor} from '../public/learner-progress.js';
import {prepareLearnerLookups} from '../public/learner-lookups.js';
import {studyPlanStatus} from './plan-access.mjs';
import {createHash} from 'node:crypto';
import {all, db, get} from './store.mjs';
import {fail} from './domain.mjs';
import {providers} from './connectors.mjs';
import {commentProviders} from './comments.mjs';
import {commentPresentation} from './comment-presentation.mjs';
import {directoryLearnerSource, mergeDirectoryLearners} from './learner-directory-source.mjs';
import {clientNotifications} from './student-care.mjs';
import {commentGroups, matchesCommentGroup, normalizeCommentSearch} from '../public/comment-presentation.js';

export const digest = value => createHash('sha256').update(value).digest('hex');
export const pick = (record, fields) => Object.fromEntries(fields.split(' ').filter(field => record[field] !== undefined).map(field => [field, record[field]]));
export const rows = kind => all(kind, {readonly: true});
export const active = record => record && !record.deletedAt && !record.mergedInto && !record.purgePending;
export const phoneDigits = value => String(value ?? '').replace(/\D/g, '').replace(/^84(?=\d{9}$)/, '0');
export const isoTimestamp = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value) && Number.isFinite(Date.parse(value));
const messagePageStatement = db.prepare(`SELECT id,data,version FROM records INDEXED BY idx_messages_live_order
  WHERE kind='messages' AND json_extract(data,'$.conversationId')=?
    AND coalesce(json_extract(data,'$.deletedAt'),'')=''
    AND (? IS NULL OR (coalesce(json_extract(data,'$.createdAt'),''),id)<(?,?))
  ORDER BY json_extract(data,'$.createdAt') DESC,id DESC LIMIT ?`);
const headStatement = db.prepare(`SELECT id,data FROM records WHERE kind='messages' AND json_extract(data,'$.conversationId')=?
  AND json_extract(data,'$.direction') IN ('incoming','outgoing') AND coalesce(json_extract(data,'$.deletedAt'),'')=''
  ORDER BY json_extract(data,'$.createdAt') DESC,id DESC LIMIT 1`);
const commentReplies = new Set(['facebook','instagram','threads','youtube','x','mastodon','bluesky','reddit']);
const commentLikes = new Set(['facebook','instagram','bluesky','mastodon','reddit']);
const commentDeletes = new Set(['facebook','instagram']);

export function capabilities(channel) {
  const demo = channel.mode === 'demo';
  const api = channel.mode === 'api';
  return {
    message: demo || api && (Boolean(providers[channel.provider]?.message) || ['mastodon','bluesky'].includes(channel.provider)),
    commentReply: demo || api && commentReplies.has(channel.provider),
    commentLike: demo || api && commentLikes.has(channel.provider),
    commentDelete: demo || api && commentDeletes.has(channel.provider),
    commentHide: demo || api && ['facebook','instagram'].includes(channel.provider),
    publishFormats: demo ? ['text','image','video','audio'] : api ? providers[channel.provider]?.formats || [] : [],
    syncComments: demo || api && commentProviders.has(channel.provider),
    syncInbox: demo || api && ['facebook','instagram','zalo_personal','mastodon','bluesky'].includes(channel.provider)
  };
}

const projections = {
  channels: record => ({...pick(record, 'id name remoteName provider mode status verifiedAt listenerState'), capabilities: capabilities(record)}),
  conversations: record => pick(record, 'id version kind connectionId customerId status unread tags lastAt lastMessage sending'),
  comments: record => pick(record, 'id version connectionId customerId status unread tags lastAt lastMessage ownComment lastCommentDirection'),
  messages: record => ({
    ...pick(record, 'id version conversationId direction status text createdAt updatedAt liked likeCount hidden quoteId'),
    attachments: (Array.isArray(record.attachments) ? record.attachments : []).filter(asset => asset && typeof asset === 'object').map(asset => pick(asset, 'assetId name type'))
  }),
  contents: record => pick(record, 'id version title caption type status channels assets createdAt updatedAt'),
  publications: record => pick(record, 'id version contentId connectionId status scheduleAt publishedAt title type'),
  customers: record => pick(record, 'id version name phone email address tags note notes origin createdAt updatedAt'),
  orders: record => ({
    ...pick(record, 'id version code customerId conversationId connectionId receiverName phone address email note status paymentStatus subtotal discount shippingFee total paid createdAt updatedAt'),
    items: (record.items || []).map(item => pick(item, 'productId name sku quantity price productType'))
  }),
  products: record => ({...pick(record, 'id sku name price productType'), available: Math.max(0, Number(record.stock || 0) - Number(record.reserved || 0))}),
  learners: record => pick(record, 'id customerId customer_id name status startDate endDate hasPlan stage onHold'),
  templates: record => pick(record, 'id name text usageInstructions assetIds'),
  tags: record => pick(record, 'id name color'),
  notifications: record => pick(record, 'id type notificationType level route read createdAt title body'),
  workflows: record => pick(record, 'id name trigger action enabled runs updatedAt')
};
export const project = (resource, record) => projections[resource](record);

export function record(kind, id) {
  const value = get(kind, id);
  if (!active(value)) fail('Không tìm thấy dữ liệu.', 404);
  return value;
}

export function conversation(id, comment = false) {
  const value = record('conversations', id);
  if ((value.kind === 'comment') !== comment || value.remoteDeleted) fail('Không tìm thấy hội thoại hoặc bình luận.', 404);
  return value;
}

function commentThreads() {
  return commentPresentation(rows('conversations').filter(active));
}

export function chatHead(id) {
  const row = headStatement.get(id);
  return row ? {...JSON.parse(row.data), id: row.id} : null;
}

const dateFor = (resource, row) => String(({conversations: row.lastAt, comments: row.lastAt, messages: row.createdAt, publications: row.scheduleAt, audit: row.startedAt})[resource] ?? row.createdAt ?? '');
const compare = (left, right) => left === right ? 0 : left < right ? -1 : 1;
function pageOptions(resource, query) {
  const rawLimit = query.get('limit') ?? '25';
  const limit = Number(rawLimit);
  if (!/^\d{1,3}$/.test(rawLimit) || limit < 1 || limit > 100) fail('limit phải nằm trong khoảng 1–100.');
  const filters = [...query].filter(([key]) => key !== 'cursor' && key !== 'limit').sort();
  const fingerprint = digest(JSON.stringify([resource, filters]));
  let cursor;
  if (query.has('cursor')) {
    try {
      const encoded = query.get('cursor');
      if (!/^[\w-]{1,1024}$/.test(encoded)) throw Error();
      cursor = JSON.parse(Buffer.from(encoded, 'base64url'));
      if (!Array.isArray(cursor) || cursor.length !== 3 || !cursor.every(value => typeof value === 'string') || cursor[0] !== fingerprint) throw Error();
    } catch { fail('Cursor không hợp lệ cho bộ lọc này.'); }
  }
  return {limit, fingerprint, cursor: cursor?.slice(1), key: row => [dateFor(resource.split(':')[0], row), String(row.id)]};
}

function packPage(result, {limit, fingerprint, key}, transform) {
  const more = result.length > limit;
  if (more) result.pop();
  return {
    items: result.map(transform),
    nextCursor: more ? Buffer.from(JSON.stringify([fingerprint, ...key(result.at(-1))])).toString('base64url') : null
  };
}

function page(resource, records, query, transform = projections[resource]) {
  const options = pageOptions(resource, query);
  const {cursor, key, limit} = options;
  const order = (a, b) => compare(b[0], a[0]) || compare(b[1], a[1]);
  const result = records.filter(row => !cursor || order(key(row), cursor) > 0)
    .sort((a, b) => order(key(a), key(b))).slice(0, limit + 1);
  return packPage(result, options, transform);
}

function messagePage(id, query) {
  const options = pageOptions('messages:' + id, query);
  const [at = null, cursorId = null] = options.cursor || [];
  const records = messagePageStatement.all(id, at, at, cursorId, options.limit + 1)
    .map(row => ({...JSON.parse(row.data), id: row.id, version: row.version}));
  return packPage(records, options, projections.messages);
}

const matches = (query, ...values) => values.some(value => normalizeCommentSearch(value).includes(query));

export async function readResource(resource, query, id, user, scopes) {
  const channelId = query.get('channelId');
  const customerId = query.get('customerId');
  const status = query.get('status');
  const search = normalizeCommentSearch(query.get('q') || '');
  const unread = query.get('unread');
  if (unread !== null && !['true','false'].includes(unread)) fail('unread phải là true hoặc false.');
  const common = record => active(record) && (!channelId || record.connectionId === channelId)
    && (!customerId || record.customerId === customerId) && (!status || record.status === status);
  if (resource === 'health') return {ok: true, version: 'v1', time: new Date().toISOString()};
  if (resource === 'overview') {
    const settings = get('settings','general') || {};
    const channelScope = scopes.has('channels:read');
    const channels = channelScope ? rows('connections').filter(active) : [];
    const conversations = scopes.has('inbox:read') || scopes.has('comments:read') ? rows('conversations').filter(active) : [];
    const metrics = {};
    if (channelScope) metrics.channels = {total: channels.length, connected: channels.filter(row => row.status === 'connected').length};
    if (scopes.has('inbox:read')) metrics.unreadChats = conversations.filter(row => row.kind !== 'comment' && row.unread).length;
    if (scopes.has('comments:read')) {
      const groups = commentGroups(commentThreads(), rows('customers'), rows('connections').filter(active));
      metrics.pendingComments = groups.filter(group => matchesCommentGroup(group, 'pending', '', [], null)).length;
      metrics.unreadComments = groups.filter(group => matchesCommentGroup(group, 'unread', '', [], null)).length;
    }
    if (scopes.has('orders:read')) metrics.draftOrders = rows('orders').filter(row => active(row) && row.status === 'draft').length;
    if (scopes.has('content:read')) metrics.scheduledPosts = rows('publications').filter(row => row.status === 'scheduled').length;
    return {workspace: pick(settings, 'name timezone'), metrics,
      ...(scopes.has('comments:read')?{metricDefinitions:{
        pendingComments:'Chưa trả lời · tất cả kênh đang kết nối trong workspace',
        unreadComments:'Chưa đọc · tất cả kênh đang kết nối trong workspace'
      }}:{}), version: 'v1', time: new Date().toISOString()};
  }
  if (resource === 'messages' || resource === 'commentMessages') {
    const conv = conversation(id, resource === 'commentMessages');
    const result = messagePage(id, query);
    return resource === 'messages' ? {...result, headMessageId: chatHead(conv.id)?.id ?? null, conversationVersion: conv.version} : result;
  }
  if (resource === 'conversations' && id) {
    const conv = conversation(id);
    return {...project(resource, conv), headMessageId: chatHead(id)?.id ?? null};
  }
  if (resource === 'comments' && id) return project(resource, commentPresentation([conversation(id, true)])[0]);
  if (resource === 'comments') {
    const tab = query.get('tab') || 'all';
    if (!['all','pending','unread','resolved','own','open'].includes(tab)) fail('Tab bình luận không hợp lệ.');
    const groups = commentGroups(commentThreads(), rows('customers'), rows('connections').filter(active));
    const selected = groups.filter(group => matchesCommentGroup(group, tab, search, [], channelId ? [channelId] : null));
    return page(resource, selected.map(group => ({...group.latest, ownComment: group.own, unread: group.unread, authorName: group.name})), query,
      row => ({...project(resource, row), authorName: row.authorName}));
  }
  if (resource === 'learners') {
    const source = await directoryLearnerSource();
    const plans = rows('study_plans').filter(active);
    const merged = mergeDirectoryLearners({customers: rows('customers'), study_plans: plans}, source.rows);
    const byCustomer = new Map(plans.map(plan => [plan.customerId, plan]));
    const enrollments = new Set(rows('enrollments').filter(active).map(enrollment => enrollment.customerId));
    const orders=rows('orders');
    const ordersById=new Map(orders.map(order=>[order.id,order]));
    const progressState=prepareLearnerLookups({customers:merged.customers,orders,journeys:rows('journeys'),chat_reminders:rows('chat_reminders'),
      chatPlanSummaries:plans.map(plan=>({customerId:plan.customerId,startDate:plan.customer?.start_date,endDate:plan.customer?.end_date,
        status:studyPlanStatus(plan,ordersById.get(plan.lastOrderId))}))});
    const learners = merged.customers.filter(customer => active(customer) && !deletedLearner(customer)
      && (customer.origin === 'taophacdo' || byCustomer.has(customer.id) || enrollments.has(customer.id)))
      .map(customer => {
        const plan = byCustomer.get(customer.id);
        const stage=progressFor(progressState,customer).stage;
        return {...customer, customerId: customer.id, status: customer.status || (plan&&studyPlanStatus(plan,ordersById.get(plan.lastOrderId))),stage,onHold:stage==='HOLD',
          startDate: customer.start_date || plan?.customer?.start_date || plan?.startDate,
          endDate: customer.end_date || plan?.customer?.end_date || plan?.endDate,
          hasPlan: Boolean(plan && !plan.registrationOnly || customer.video_date || customer.is_customized)};
      });
    const filtered=learners.filter(row=>common(row)&&matches(search,row.name,row.customer_id));
    return {...page(resource,filtered,query),total:filtered.length,
      sourceReady: source.ready, sourceLearnerCount:source.ready&&!source.disabled?source.learnerCount:null,
      sourceUpdatedAt: source.updatedAt || null, sourceStale:!!source.stale, sourceError:source.error||null};
  }
  if (resource === 'notifications') {
    const requiredScope = {comments: 'comments:read', inbox: 'inbox:read', calendar: 'content:read', content: 'content:read', phacdo: 'learners:read', orders: 'orders:read'};
    return page(resource, clientNotifications(rows(resource), user).filter(common), query, row => {
      const scope = Object.hasOwn(requiredScope, row.route) && requiredScope[row.route];
      const metadata = pick(row, 'id type notificationType level route read createdAt');
      if (!scope || !scopes.has(scope)) return metadata;
      // Publishing notifications can contain provider error details.
      if (row.route !== 'comments' && row.route !== 'inbox') return {...metadata, title: row.title};
      return project(resource, row);
    });
  }
  const kind = resource === 'channels' ? 'connections' : resource;
  if (id) {
    const value = project(resource, record(kind, id));
    if (resource === 'contents') {
      const job = rows('copy_jobs').find(row => row.contentId === id && row.publish);
      if (job) value.preparation = pick(job, 'id status createdAt completedAt');
    }
    return value;
  }
  const results = rows(kind).filter(row => {
    if (resource === 'contents') {
      if (channelId && !row.channels?.includes(channelId)) return false;
      return active(row) && (!status || row.status === status) && matches(search, row.title, row.caption);
    }
    if (!common(row)) return false;
    if (resource === 'conversations') return row.kind !== 'comment' && !row.remoteDeleted && (unread === null || Boolean(row.unread) === (unread === 'true'))
      && matches(search, row.lastMessage, search ? get('customers', row.customerId)?.name : '');
    if (resource === 'orders' || resource === 'customers') {
      const digits = /^[+() .\d-]+$/.test(search) && phoneDigits(search);
      return matches(search, row.name, row.receiverName, row.code) || digits && phoneDigits(row.phone).includes(digits);
    }
    if (resource === 'publications') return (!query.has('from') || Date.parse(row.scheduleAt) >= Date.parse(query.get('from')))
      && (!query.has('to') || Date.parse(row.scheduleAt) <= Date.parse(query.get('to')));
    if (['products','templates','tags'].includes(resource)) return row.active !== false && row.enabled !== false && matches(search, row.name, row.sku);
    return matches(search, row.name, row.title);
  });
  return page(resource, results, query);
}
