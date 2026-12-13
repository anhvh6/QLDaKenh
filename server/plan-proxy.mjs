// The embedded Plan manager uses these PostgREST operations. Keep the
// service-role boundary independent of workspace roles, including owner.
const taskColumns = 'id,day,type,title,detail,link,nhom,sort_order';
const tables = {
  customers: {
    read: 'id,customer_id,customer_name,sdt,email,dia_chi,san_pham,gia_tien,trang_thai_gan,trang_thai,ma_vd,note,chewing_status,start_date,end_date,duration_days,video_date,status,sidebar_blocks_json,link,token,created_at,updated_at,app_title,app_slogan,is_customized,require_google_auth,require_device_limit,pending_email,is_deposit,deposit_amount,is_consultation,raw_backup',
    methods: ['GET', 'HEAD', 'POST', 'PATCH'], targets: ['customer_id', 'id']
  },
  customer_tasks: {
    read: taskColumns + ',customer_id,is_deleted',
    methods: ['GET', 'HEAD', 'POST', 'DELETE'], targets: ['customer_id']
  },
  master_video_tasks: {
    read: taskColumns + ',video_date',
    methods: ['GET', 'HEAD', 'POST', 'DELETE'], targets: ['video_date', 'id']
  },
  attendance_logs: {
    read: 'id,customer_id,access_date,created_at',
    methods: ['GET', 'HEAD'], targets: ['customer_id']
  },
  customer_devices: {
    read: 'id,customer_id,device_name,is_approved,approved_at,last_used_at,created_at',
    write: ['is_approved', 'approved_at'],
    methods: ['GET', 'HEAD', 'PATCH', 'DELETE'], targets: ['id']
  }
};
const identifier = /^[\p{L}\d_.:@+ -]{1,200}$/u;
const fail = (status = 403) => {
  throw Object.assign(Error('Thao tác không được phép qua kết nối phác đồ.'), {status});
};

export function planProxyRequest(url, method, input, headers) {
  const table = url.pathname.match(/^\/api\/proxy\/supabase\/rest\/v1\/([a-z_]+)$/)?.[1];
  const policy = Object.hasOwn(tables, table) && tables[table];
  if (!policy || !policy.methods.includes(method)) fail();
  const columns = policy.read.split(',');
  const write = !['GET', 'HEAD'].includes(method);
  const writable = policy.write || columns.filter(c => method === 'POST' || !['id','customer_id','created_at'].includes(c));
  const params = new URLSearchParams();
  for (const [name, value] of url.searchParams) {
    // PostgREST filters may repeat a column (e.g. pending_email=not.is.null
    // plus pending_email=neq.); each repeat is validated below before append.
    if (params.has(name) && !columns.includes(name)) fail();
    if (name === 'select') {
      const fields = value.replace(/\s/g, '').split(',');
      const legacyAttendance=table==='customers'&&!write?['raw_backup->video_open_dates','raw_backup->last_video_open_time']:[];
      if (value === '*') params.set(name, policy.read);
      else if (fields.every(field => columns.includes(field) || legacyAttendance.includes(field) || (table === 'customer_devices' && !write && field === 'customers(customer_name)'))) params.set(name, fields.join(','));
      else fail();
      continue;
    }
    if (name === 'order' && !write && value.split(',').every(order => {
      const [column, direction, ...rest] = order.split('.');
      return columns.includes(column) && (!direction || ['asc','desc'].includes(direction)) && rest.length === 0;
    })) {
      params.set(name, value);
      continue;
    }
    if (['offset','limit'].includes(name) && !write && /^\d{1,5}$/.test(value) && Number(value) <= (name === 'limit' ? 1000 : 20000)) {
      params.set(name, value);
      continue;
    }
    if (name === 'on_conflict' && method === 'POST' && table === 'customers' && value === 'customer_id') {
      // The customer guard converts existing rows to version-checked updates.
      continue;
    }
    if (name === 'columns' && method === 'POST' && value.split(',').every(key => writable.includes(key.replace(/^"|"$/g, '')))) continue;
    if (!columns.includes(name) || !/^(?:eq\.|neq\.|is\.|not\.is\.)[\p{L}\d_.:@+ -]*$/u.test(value)) fail();
    if (write && (method === 'POST' || ![...policy.targets, ...(table === 'customers' ? ['updated_at'] : [])].includes(name) || !value.startsWith('eq.') || !identifier.test(value.slice(3)))) fail();
    params.append(name, value);
  }

  if (['PATCH','DELETE'].includes(method) && !policy.targets.some(key => params.has(key))) fail();
  if (['POST','PATCH'].includes(method)) {
    const rows = Array.isArray(input) ? input : [input];
    if (!rows.length || rows.length > 1000 || (Array.isArray(input) && (method === 'PATCH' || table === 'customers'))) fail(400);
    for (const row of rows) {
      if (!row || typeof row !== 'object' || Array.isArray(row) || !Object.keys(row).length || Object.keys(row).some(key => !writable.includes(key))) fail();
      if (method === 'POST' && !identifier.test(row[policy.targets[0]] ?? '')) fail(400);
    }
  }
  // Never forward arbitrary profiles, headers or PostgREST preferences.
  const prefer = String(headers.prefer || '').split(',').map(value => value.trim()).filter(value => [
    'return=representation','return=minimal','count=exact','missing=default'
  ].includes(value)).join(',');
  if (!params.has('select') && !write) params.set('select', policy.read);
  if (!params.has('select') && prefer.includes('return=representation')) params.set('select', policy.read);
  const accept = headers.accept === 'application/vnd.pgrst.object+json' ? headers.accept : 'application/json';
  return {table, params, headers: {'Content-Type':'application/json', Accept:accept, ...(prefer ? {Prefer:prefer} : {})}};
}
