import {orderAmounts,orderShipments,orderTotals,unmatchedCarrierOrders} from './order-totals.js';
import {initOrderColumnResize} from './order-column-resize.js';
import {orderStatusFeedback} from './order-status-feedback.js';
import {initOrderEditor,orderChatButton,openOrderEditor,openCarrierOrder} from './order-detail-editor.js';
import {orderSortChoices,sortOrderRows,orderBuiltInViews,orderColumnWidth,orderColumns,defaultOrderColumns,orderDisplayStatus,orderStatuses as names,emptyOrderFilters,cleanOrderWorkspace,filterOrderRows,lateOrder} from './order-workspace-model.js';
import {csvText} from './commerce-model.js';
import {printOrder} from './order-editor-tools.js';
import {icon} from './icons.js';
import {posStatusNames} from './order-status-policy.js';
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>v==null?'—':Number(v).toLocaleString('vi-VN')+' ₫';
const date=v=>v&&Number.isFinite(Date.parse(v))?new Date(v).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'2-digit'}):'—';
const btn=(label,action,id='',extra='')=>`<button type="button" class="btn small" data-orders-action="${action}" data-id="${e(id)}" ${extra}>${label}</button>`;
let H,loadedUser='',prefs=cleanOrderWorkspace(),version=0,filters=emptyOrderFilters(),view='all',page=1,sort='createdAt',direction=-1,columnDraft=[],selectionMode=false;const selected=new Set();
const mainStatuses=['draft','waiting_stock','confirmed','packing','pickup_pending','shipping','delivered','collected','returning','exchanging','partially_returned'];
let moreStatuses=false;
const statusGroup=key=>key==='shipping'?['shipping','fulfilling']:key==='all'?[]:[key];
const extraStatuses=Object.keys(names).filter(key=>key!=='fulfilling'&&!mainStatuses.includes(key));
const sourceIcon=row=>row.carrierOnly?'truck':row.remoteId?'bag':row.conversationId?'chat':'box';
const statusFeedback=orderStatusFeedback();
let statusMenu=null;
function renderStatusChange(){const scroll=document.querySelector('.orders-table-scroll'),top=scroll?.scrollTop||0,left=scroll?.scrollLeft||0;H.render();const next=document.querySelector('.orders-table-scroll');if(next){next.scrollTop=top;next.scrollLeft=left;}}
function restoreStatusMenu(){if(!statusMenu)return;const anchor=[...document.querySelectorAll('[data-orders-action="status-menu"]')].find(b=>b.dataset.id===statusMenu.key);if(!anchor){closeStatusMenu();return;}statusMenu.anchor=anchor;anchor.setAttribute('aria-expanded','true');statusMenu.position?.();}
function closeStatusMenu(){if(!statusMenu)return;statusMenu.anchor.setAttribute('aria-expanded','false');statusMenu.box.remove();statusMenu=null;}
async function openStatusMenu(anchor,key){
 if(statusFeedback.get(key.replace(/^local:/,''))){H.toast('Đơn đang đồng bộ POS.');return;}
 if(statusMenu?.key===key){closeStatusMenu();return;}closeStatusMenu();
 const row=orderGridRows(H.state).find(r=>r.key===key);if(!row)return;
 const box=document.createElement('div');box.className='orders-status-popup';box.setAttribute('role','menu');box.setAttribute('aria-label','Trạng thái '+row.code);document.body.append(box);anchor.setAttribute('aria-expanded','true');const menu={anchor,box,key};statusMenu=menu;
 const position=()=>{const r=menu.anchor.getBoundingClientRect(),width=Math.min(320,innerWidth-24);box.style.width=width+'px';box.style.left=Math.max(12,Math.min(r.right-width,innerWidth-width-12))+'px';box.style.maxHeight=Math.max(160,innerHeight-32)+'px';box.style.top=Math.max(12,Math.min(r.bottom+6,innerHeight-box.offsetHeight-12))+'px';};
 const add=(label,action,{reason='',danger=false}={})=>{const b=document.createElement('button');b.type='button';b.setAttribute('role','menuitem');b.textContent=label;if(danger)b.className='danger';if(reason){b.disabled=true;b.title=reason;const small=document.createElement('small');small.textContent=reason;b.append(small);}b.onclick=action;box.append(b);return b;};
 const detail=()=>{closeStatusMenu();row.carrierOnly?openCarrierOrder(row.id):void openOrderEditor(row.id).catch(err=>H.toast(err.message,true));};
 menu.position=position;box.textContent='Đang kiểm tra trạng thái POS…';position();
 try{
  const data=!row.carrierOnly&&row.remoteId?await H.api('/pos/orders/'+encodeURIComponent(row.id)+'/status'):null;
  if(statusMenu!==menu)return;box.textContent='';
  if(data){const title=document.createElement('strong');title.textContent=posStatusNames[data.status]||'Trạng thái POS';box.append(title);
   if(data.operation?.state==='unknown'){const note=document.createElement('p');note.textContent='Lần đổi trước chưa rõ kết quả. Chọn lại trạng thái đã yêu cầu để đối soát, không gửi lại.';box.append(note);}
   for(const option of data.options)add(option.label,async()=>{
    if(!confirm('Chuyển đơn '+row.code+' sang “'+option.label+'” trên POS?'))return;
    box.querySelectorAll('button').forEach(b=>b.disabled=true);
    const pending=statusFeedback.start(row.id,option.status);closeStatusMenu();renderStatusChange();try{const result=await H.api('/pos/orders/'+encodeURIComponent(row.id)+'/status',{method:'POST',body:{status:option.status,expectedStatus:data.status,version:row.version}});if(result.order)H.state.orders=H.state.orders.map(o=>o.id===row.id?result.order:o);statusFeedback.finish(row.id,pending);renderStatusChange();H.toast(result.carrierPending?'POS đã hủy đơn. Đang chờ hãng xác nhận hủy vận đơn.':'POS đã xác nhận trạng thái mới.');void H.refresh(false).then(()=>renderStatusChange()).catch(()=>{});}catch(err){statusFeedback.finish(row.id,pending);renderStatusChange();H.toast(err.message,true);void H.refresh(false).then(()=>renderStatusChange()).catch(()=>{});}
   },{reason:option.reason,danger:option.status===6});
   if(data.operation?.state==='unknown'&&!data.options.some(o=>o.status===data.operation.target))add('Đối soát lần đổi trước',async()=>{try{await H.api('/pos/orders/'+encodeURIComponent(row.id)+'/status',{method:'POST',body:{status:data.operation.target,expectedStatus:data.status,version:row.version}});closeStatusMenu();await H.refresh(false);H.render();H.toast('Đã đối soát POS.');}catch(err){H.toast(err.message,true);}});
   if(!data.options.length){const p=document.createElement('p');p.textContent='Trạng thái cuối. Mở POS để xử lý nghiệp vụ tiếp theo.';box.append(p);}
  }else if(!row.carrierOnly){
   if((!row.shipment||row.shipment.status==='cancelled')&&!row.fulfillmentTarget?.startsWith('pos:')&&row.requiresShipping!==false&&['draft','confirmed'].includes(row.status)){
    const options=row.status==='draft'?['waiting_stock','draft']:['waiting_stock','packing','confirmed'];
    for(const status of options.filter(status=>status!==row.displayStatus)){
     add(names[status],async()=>{
      box.querySelectorAll('button').forEach(button=>button.disabled=true);
      closeStatusMenu();
      try{
       const updated=await H.api('/orders/commerce/orders/'+encodeURIComponent(row.id)+'/preparation',{method:'PUT',body:{status,version:row.version}});
       H.state.orders=H.state.orders.map(order=>order.id===updated.id?updated:order);
       renderStatusChange();
       if(document.querySelector('[data-orders-operation]'))operations(document.querySelector('[data-orders-operation]').dataset.ordersOperation);
       H.toast('Đã cập nhật trạng thái đơn.');
      }catch(error){H.toast(error.message,true);}
     });
    }
   }
   if(!row.tracking&&['draft','confirmed'].includes(row.status)){
    const change=async(action,label)=>{
     if(action==='cancel'&&!confirm('Hủy đơn '+row.code+'?'))return;
     box.querySelectorAll('button').forEach(button=>button.disabled=true);
     closeStatusMenu();
     try{
      const order=await H.api('/orders/'+encodeURIComponent(row.id)+'/action',{method:'POST',body:{action,version:row.version}});
      H.state.orders=H.state.orders.map(item=>item.id===order.id?{...item,...order}:item);
      H.toast(label);
      try{await H.refresh(false);}catch(error){H.toast(error.message,true);}
      renderStatusChange();
      const operation=document.querySelector('[data-orders-operation]');
      if(operation)operations(operation.dataset.ordersOperation);
     }catch(error){H.toast(error.message,true);}
    };
    if(row.status==='draft')add('Xác nhận đơn hàng',()=>change('confirm','Đã xác nhận đơn và giữ tồn.'),{reason:row.items?.length?'':'Thêm sản phẩm trước khi xác nhận.'});
    add('Hủy đơn',()=>change('cancel','Đã hủy đơn và giải phóng hàng giữ.'),{danger:true,reason:row.paid>0?'Ghi nhận hoàn tiền trước khi hủy.':''});
   }
  }
  if(!row.carrierOnly&&row.shipment?.status!=='cancelled'&&
     ['manual','demo','ghn','viettelpost_manual','viettelpost'].includes(row.shipment?.carrier)){
   const shipment=add('Xử lý vận đơn',()=>closeStatusMenu());
   shipment.dataset.action='shipment-detail';
   shipment.dataset.id=row.shipment.id;
  }
  add('Chi tiết / xử lý đơn',detail);
  if(!row.carrierOnly)add('In đơn',()=>{closeStatusMenu();try{printOrder(row,names[row.displayStatus]||row.displayStatus);}catch(error){H.toast(error.message,true);}});
  if(row.orderLink){const a=document.createElement('a');a.textContent='Mở Pancake POS ↗';a.href=row.orderLink;a.target='_blank';a.rel='noopener';box.append(a);}
  if(row.tracking){const note=document.createElement('p');note.textContent='Trạng thái giao hàng cập nhật từ hãng → POS → hệ thống.';box.append(note);}
  position();
 }catch(err){if(statusMenu!==menu)return;box.textContent=err.message;add('Chi tiết / xử lý đơn',detail);position();}
}
export function orderGridRows(state){
 const shipments=orderShipments(state.shipments);
 const customers=new Map((state.customers||[]).map(customer=>[customer.id,customer]));
 const orders=(state.orders||[]).filter(o=>!o.deletedAt);
 const rows=orders.map(o=>{const p=o.posDisplay||{},s=shipments.get(o.id),c=customers.get(o.customerId),carrier=(state.shippingAccounts||[]).find(a=>a.id===(s?.accountId||o.shippingAccountId));
 const preparation=o.preparation?.baseStatus===o.status?o.preparation:null;
 const status=orderDisplayStatus(o,s);
 const pending=statusFeedback.get(o.id);
 return {...o,...p,status:o.status,key:'local:'+o.id,remoteId:p.remoteId||'',customerName:c?.name||o.receiverName||'',tracking:s?.tracking||o.posTracking||p.tracking||'',carrierId:s?.accountId||o.shippingAccountId||o.fulfillmentTarget||p.carrierName||'',carrierName:o.posCarrier||p.carrierName||(s?.carrier==='viettelpost'?'VTP':carrier?.name)||'',shipment:s,carrierVerified:s?.carrier==='viettelpost'&&!!s.tracking&&!['failed','unknown','creating'].includes(s.status),displayStatus:pending?.status||status,statusPending:!!pending,posStatusName:p.statusName||'',statusAt:s?.carrierUpdatedAt||o.carrierUpdatedAt||p.updatedAt||preparation?.at||o.updatedAt,createdAt:o.createdAt||p.createdAt,updatedAt:p.updatedAt||o.updatedAt,sourceName:p.sourceName||o.source||'Hệ thống',...orderAmounts(o,s),sku:(o.items||[]).filter(i=>i.sku).map(i=>i.sku+' × '+i.quantity).join(', '),product:(o.items||[]).map(i=>`${i.name} × ${i.quantity}`).join(', '),quantity:(o.items||[]).reduce((n,i)=>n+Number(i.quantity||0),0),online:o.salesChannel?o.salesChannel==='online':p.counter===true?false:!!o.conversationId||o.source==='Hội thoại'||!!o.posDisplay||o.source==='Pancake POS',tags:[...new Set([...(p.tags||[]),...(o.tags||[])])],assigneeName:(state.users||[]).find(u=>u.id===o.assigneeId)?.name||'',sellerName:(state.users||[]).find(u=>u.id===o.sellerId)?.name||p.sellerName||'',careName:(state.users||[]).find(u=>u.id===o.careId)?.name||p.careName||'',note:o.note||p.note||'',creatorId:p.creatorId||o.createdBy||'',creatorName:(o.createdBy==='system'?'Hệ thống':p.creatorName||(state.users||[]).find(u=>u.id===o.createdBy)?.name)||'',weight:o.parcel?.weight||s?.parcel?.weight||p.weight||null,expectedDelivery:s?.expectedDelivery||p.expectedDelivery||o.expectedDelivery||'',deliveryNote:s?.history?.at(-1)?.note||'',carrierOnly:false};});
 for(const o of unmatchedCarrierOrders(state.carrierOrders,orders,shipments)){rows.push({...o,key:'carrier:'+o.id,code:o.reference||o.tracking,customerName:o.receiverName,carrierId:o.accountId,carrierName:'VTP',displayStatus:o.status,statusAt:o.carrierUpdatedAt,sku:'—',product:`${o.productName||''} × ${o.quantity||0}`,...orderAmounts(o),paymentStatus:'unknown',online:true,tags:[],deliveryNote:o.history?.at(-1)?.note||'',carrierOnly:true,carrierVerified:!!o.tracking});}
 const phones=new Map();for(const r of rows)if(r.phone&&!['cancelled','delivered','returned'].includes(r.displayStatus))phones.set(r.phone,(phones.get(r.phone)||0)+1);
 return rows.map(r=>({...r,duplicate:!!r.phone&&phones.get(r.phone)>1,missing:!r.phone||!r.address||!r.product}));
}
function initState(state){if(loadedUser===state.user?.id)return;loadedUser=state.user?.id;prefs=cleanOrderWorkspace(state.orderWorkspace);version=state.orderWorkspace?.version||0;sort=prefs.sort.key;direction=prefs.sort.direction;filters=emptyOrderFilters();selected.clear();selectionMode=false;moreStatuses=false;view='all';page=1;}
function rowsFor(state,ignoreStatus=false,rows=orderGridRows(state)){const f=ignoreStatus?{...filters,statuses:[]}:filters;return sortOrderRows(filterOrderRows(rows,f,view.startsWith('view-')?'all':view),sort,direction);}
function statusCell(o){return `<button type="button" class="orders-status status-${e(o.displayStatus)}" data-orders-action="status-menu" data-id="${e(o.key)}" aria-haspopup="menu" aria-expanded="false" ${o.statusPending?'disabled aria-busy="true"':''}>${e(names[o.displayStatus]||o.displayStatus)} ${o.statusPending?'⟳':'⌄'}</button>${o.statusPending?'<small class="orders-sync-pending" role="status">Đang đồng bộ POS…</small>':''}${o.shipment?.error?`<small class="shipping-error">${e(o.shipment.error)}</small>`:''}`;}

const missingReceivedTotals=new Set();
function cell(o,k,index){
 if(k==='index')return index;
 if(k==='code')return `<span class="orders-cell-inline"><span title="${e(o.sourceName||o.carrierName)}">${icon(sourceIcon(o),15)}</span><button class="orders-link" ${o.carrierOnly?'data-carrier-action="detail"':'data-action="order-detail"'} data-id="${e(o.id)}">${e(o.code)}</button>${btn(icon('copy',14),'copy-code',o.code,'aria-label="Sao chép mã đơn '+e(o.code)+'" title="Sao chép mã đơn"')}</span>`;
 if(k==='customerName'){
  return `<span class="orders-cell-inline"><span class="orders-avatar-wrap" aria-hidden="true">${H?.avatar?.(o.customerName)||''}</span><span>${e(o.customerName||'—')}</span>${orderChatButton(o,H?.state||{})}</span>`;
 }
 if(k==='phone'){
  const dial=String(o.phone||'').replace(/[^+0-9]/g,'');
  return dial?`<span class="orders-cell-inline"><a class="orders-link" href="tel:${e(dial)}">${e(o.phone)}</a>${o.phoneNetwork?`<span class="badge">${e(o.phoneNetwork)}</span>`:''}</span>`:'—';
 }
 if(k==='address')return o.address?`<button type="button" class="orders-copy-value orders-address" data-orders-copy="${e(o.address)}" title="${e(o.address)}">${e(o.address)}</button>`:'—';
 if(k==='status')return statusCell(o);if(k==='tracking')return o.tracking?btn(e(o.tracking),'copy',o.tracking,'title="Sao chép mã vận đơn"'):'—';if(k==='orderLink')return o.orderLink?`<a href="${e(o.orderLink)}" target="_blank" rel="noopener">Mở POS ↗</a>`:'—';if(k==='tags')return (o.tags||[]).map(t=>`<span class="tag">${e(t)}</span>`).join('\r\n')||'—';if(k==='carrierName')return o.carrierName?`<span class="orders-carrier">${e(o.carrierName)}${o.carrierVerified?' <span aria-label="Đã xác minh vận đơn" title="Đã xác minh vận đơn">✓</span>':''}</span>`:'—';if(['createdAt','statusAt','updatedAt','handoverAt','expectedDelivery'].includes(k))return date(o[k]);if(k==='total'&&o.displayStatus==='delivered'&&o.total==null){if(!missingReceivedTotals.has(o.key)){missingReceivedTotals.add(o.key);console.warn('Đơn đã nhận chưa có tổng tiền.');}return 'Chưa có tổng tiền';}if(['total','paid','cod','fee','shippingFee','discount','surcharge'].includes(k))return money(o[k]);if(k==='paymentStatus')return e(({paid:'Đã thanh toán',partial:'Thanh toán một phần',unpaid:'Chưa thanh toán',unknown:'Chưa đối soát'})[o[k]]||'—');return e(o[k]??'—');}
export function ordersGridPage(state){if(statusMenu)requestAnimationFrame(restoreStatusMenu);initState(state);const merged=orderGridRows(state),rows=rowsFor(state,false,merged),count=filters.statuses.length?rowsFor(state,true,merged):rows,size=prefs.pageSize,pages=Math.max(1,Math.ceil(rows.length/size));page=Math.max(1,Math.min(page,pages));const visible=rows.slice((page-1)*size,page*size),cols=prefs.columns.map(k=>{const c=orderColumns.find(c=>c.id===k);return {...c,width:orderColumnWidth(c,prefs.columnWidths[k])};}),totals=orderTotals(rows),allChecked=rows.length&&rows.every(r=>selected.has(r.key)),dirty=JSON.stringify(filters)!==JSON.stringify(emptyOrderFilters());
 return `<section class="orders-workspace"><div class="orders-top"><div class="orders-title"><h1>Đơn hàng</h1></div><div class="row wrap">${btn(selectionMode?'Bỏ chọn đơn':'Chọn đơn','select')}${selectionMode?btn('Quét mã / dán danh sách','scan'):''}${btn('Vận hành','operations')}${btn('Xuất','export-dialog')}<button class="btn small" data-commerce="orders-import">Nhập</button><button class="btn primary" data-action="new-order">${icon('plus',15)} Tạo đơn</button></div></div><div class="orders-surface"><div class="orders-segments" aria-label="Kênh bán">${[['all','Tất cả'],['online','Online']].map(([key,label])=>btn(label,'source',key,`aria-pressed="${filters.salesChannel===key}"`)).join('')}</div><div class="orders-view-tabs">${[['all','Đơn hàng'],...orderBuiltInViews.filter(([id])=>!prefs.hiddenViews.includes(id)&&(id!=='late'||view==='late')),...prefs.views.map(v=>[v.id,v.name])].map(([k,v])=>`<span class="orders-view-tab">${btn(e(v),'view',k,`aria-pressed="${view===k}"`)}${k!=='all'?btn('×','remove-view',k,`title="Xóa tab ${e(v)}" aria-label="Xóa tab ${e(v)}"`):''}</span>`).join('')}${btn('+','new-view','','title="Tạo tab bộ lọc" aria-label="Tạo tab bộ lọc"')}${btn(icon('settings',15),'manage-views','','title="Quản lý tab lọc" aria-label="Quản lý tab lọc"')}<div class="orders-tools">${btn(icon('refresh',16),'refresh','','title="Tải lại" aria-label="Tải lại đơn hàng"')}${btn(icon('calendar',16),'calendar','','title="Lọc theo ngày" aria-label="Lọc theo ngày"')}${btn(icon('grid',16),'columns','','title="Cấu hình cột" aria-label="Cấu hình cột"')}${btn('↕','sort-dialog','','title="Sắp xếp đơn hàng" aria-label="Sắp xếp đơn hàng"')}${btn(icon('filter',16),'filters','','title="Bộ lọc" aria-label="Bộ lọc nâng cao"')}</div></div><div class="orders-search-row"><input class="input" data-orders-filter="search" value="${e(filters.search)}" placeholder="Tìm đơn, khách hàng, SĐT…" aria-label="Tìm đơn hàng">${btn('Bộ lọc'+(dirty?' •':''),'filters')}${dirty?btn('Xóa lọc','clear'):''}${btn('Lưu thành tab','new-view')}${view.startsWith('view-')?btn('Cập nhật tab','update-view')+btn('Sửa / xóa tab','edit-view'):''}<small>${rows.length} kết quả${selected.size?' · '+selected.size+' đã chọn':''}</small></div><div class="orders-status-tabs">${['all',...mainStatuses,...(moreStatuses?extraStatuses:extraStatuses.filter(key=>filters.statuses.includes(key)))].map(k=>btn(`${k==='all'?'Tất cả':names[k]} <small>${count.filter(r=>k==='all'||statusGroup(k).includes(r.displayStatus)).length}</small>`,'status',k,`aria-pressed="${k==='all'?!filters.statuses.length:filters.statuses.length===statusGroup(k).length&&statusGroup(k).every(status=>filters.statuses.includes(status))}"`)).join('\r\n')}${btn(moreStatuses?'Thu gọn':'Thêm trạng thái','more-status','','aria-expanded="'+moreStatuses+'"')}</div><div class="orders-table-scroll" tabindex="0" role="region" aria-label="Bảng đơn hàng"><table class="shipping-orders orders-dense" style="width:${cols.reduce((n,c)=>n+c.width,40)}px;min-width:${cols.reduce((n,c)=>n+c.width,40)}px"><colgroup><col style="width:40px">${cols.map(c=>`<col data-orders-col="${c.id}" style="width:${c.id==='status'?'var(--orders-status-width,'+c.width+'px)':c.width+'px'}">`).join('\r\n')}</colgroup><thead><tr>${`<th><input type="checkbox" data-orders-select-all ${allChecked?'checked':''} aria-label="Chọn tất cả đơn đang lọc"></th>`}${cols.map(c=>`<th scope="col" data-column="${c.id}">${btn(e(c.label)+(sort===c.id?(direction===1?' ↑':' ↓'):''),'sort',c.id)}<span class="orders-column-resize" data-orders-resize="${c.id}" role="separator" aria-orientation="vertical" tabindex="0" aria-label="Đổi độ rộng cột ${e(c.label)}" aria-valuemin="64" aria-valuemax="1000" aria-valuenow="${c.width}"></span></th>`).join('\r\n')}</tr></thead><tbody>${visible.map((o,n)=>`<tr title="Nhấn giữ để chọn nhiều đơn" data-order-row="${e(o.key)}" data-order-id="${e(o.id)}" data-carrier-only="${o.carrierOnly}" class="${prefs.colors.missing&&o.missing?'order-missing':prefs.colors.duplicate&&o.duplicate?'order-duplicate':prefs.colors.overdue&&lateOrder(o)?'order-overdue':''}">${`<td><input type="checkbox" data-orders-choice="${e(o.key)}" ${selected.has(o.key)?'checked':''} aria-label="Chọn ${e(o.code)}"></td>`}${cols.map(c=>`<td data-column="${c.id}" data-label="${e(c.label)}">${cell(o,c.id,(page-1)*size+n+1)}</td>`).join('\r\n')}</tr>`).join('\r\n')||`<tr><td colspan="${cols.length+1}">Không có đơn phù hợp.</td></tr>`}</tbody></table></div><footer class="orders-footer"><div>COD: <strong>${money(totals.cod)}</strong> · Trả trước: <strong>${money(totals.paid)}</strong> · Cước VC: <strong>${money(totals.fee)}</strong> · Phí VC thu khách: <strong>${money(totals.shippingFee)}</strong><small>Tổng theo ${rows.length} đơn đang lọc · Trường chưa được nguồn cung cấp hiển thị —.</small></div><div class="row">${btn('‹','page',page-1,'aria-label="Trang trước" '+(page===1?'disabled':''))}<span>${page} / ${pages}</span>${btn('›','page',page+1,'aria-label="Trang sau" '+(page===pages?'disabled':''))}<select class="input" data-orders-filter="size" aria-label="Số đơn mỗi trang">${[10,30,50,100].map(n=>`<option value="${n}" ${size===n?'selected':''}>${n} / trang</option>`).join('\r\n')}</select></div></footer></div></section>`;
}
async function save(next){const result=await H.api('/orders/workspace',{method:'PUT',body:{...next,version}});prefs=cleanOrderWorkspace(result);version=result.version;H.state.orderWorkspace=result;}
const textField=(label,key,type='text')=>`<label>${label}<input class="input" name="${key}" type="${type}" value="${e(filters[key])}" ${type==='number'?'min="0"':''}></label>`;
function multiple(label,key,options){return `<details class="orders-multiselect"><summary>${label} · ${filters[key].length||'Tất cả'}</summary><div><label class="check-label"><input type="checkbox" data-orders-multi-all="${key}" ${!filters[key].length?'checked':''}>Tất cả</label>${options.map(([id,name])=>`<label class="check-label"><input type="checkbox" name="${key}" value="${e(id)}" ${filters[key].includes(String(id))?'checked':''}>${e(name)}</label>`).join('\r\n')}</div></details>`;}
function filterDialog(){const rows=orderGridRows(H.state),options=(field,label=field)=>[...new Map(rows.filter(r=>r[field]).map(r=>[String(r[field]),String(r[label]||r[field])])).entries()],select=(label,key,opts)=>`<label>${label}<select class="input" name="${key}">${opts.map(([id,n])=>`<option value="${id}" ${filters[key]===id?'selected':''}>${n}</option>`).join('\r\n')}</select></label>`;
 H.modal('Bộ lọc đơn hàng',`<form data-orders-form="filters"><div class="form-error"></div><div class="orders-filter-grid">${multiple('Trạng thái','statuses',Object.entries(names))}${multiple('Đơn vị vận chuyển','carriers',options('carrierId','carrierName'))}${multiple('Kho chứa hàng','warehouses',options('warehouseId','warehouseName'))}${multiple('Nhân viên tạo','creators',options('creatorId','creatorName'))}${multiple('Shop POS','shops',options('shopId','shopName'))}${multiple('Nguồn đơn hàng','sources',options('sourceName'))}${multiple('Thẻ đơn hàng','tags',[...new Set(rows.flatMap(r=>r.tags||[]))].map(t=>[t,t]))}${select('Thanh toán','payment',[['all','Tất cả'],['paid','Đã thanh toán'],['partial','Một phần'],['unpaid','Chưa thanh toán'],['unknown','Chưa đối soát']])}${select('Thời gian lọc','dateField',[['createdAt','Thời gian tạo'],['statusAt','Cập nhật trạng thái'],['updatedAt','Cập nhật'],['handoverAt','Hạn bàn giao'],['expectedDelivery','Dự kiến nhận hàng']])}${textField('Từ ngày','from','date')}${textField('Đến ngày','to','date')}${textField('Tổng tiền từ','minTotal','number')}${textField('Tổng tiền đến','maxTotal','number')}${textField('Địa chỉ chứa','address')}${select('Ghi chú','note',[['all','Tất cả'],['yes','Có ghi chú'],['no','Chưa có ghi chú']])}${select('Mã vận đơn','tracking',[['all','Tất cả'],['yes','Đã có'],['no','Chưa có']])}</div><div class="orders-dialog-footer">${btn('Xóa bộ lọc','clear-dialog')}<button type="submit" class="btn primary">Áp dụng bộ lọc</button></div></form>`,'',true);}
function calendarDialog(){
 H.modal('Lọc theo ngày tạo',`<form data-orders-form="calendar"><div class="form-error" role="alert"></div><div class="orders-filter-grid">${textField('Từ ngày','from','date')}${textField('Đến ngày','to','date')}</div><div class="orders-dialog-footer"><button type="submit" class="btn primary">Áp dụng</button></div></form>`);
}
function sortDialog(){H.modal('Sắp xếp đơn hàng',`<form data-orders-form="sort"><div class="form-error"></div><div class="orders-sort-options">${orderSortChoices.map(([key,label])=>`<label class="check-label"><input type="radio" name="sortKey" value="${key}" ${sort===key?'checked':''}>${label}</label>`).join('')}</div><label>Thứ tự<select class="input" name="direction" aria-label="Thứ tự"><option value="-1" ${direction===-1?'selected':''}>Giảm dần</option><option value="1" ${direction===1?'selected':''}>Tăng dần</option></select></label><div class="orders-dialog-footer"><button type="submit" class="btn primary">Áp dụng</button></div></form>`);}
function columnDialog(){columnDraft=prefs.columns.slice();H.modal('Cấu hình cột',`<form data-orders-form="columns"><div class="form-error"></div><div class="orders-column-config"><div><input class="input" placeholder="Tìm cột" aria-label="Tìm cột" data-orders-column-search><div class="orders-column-options">${orderColumns.map(c=>`<label class="check-label" data-column-option="${c.id}"><input type="checkbox" data-orders-column="${c.id}" ${columnDraft.includes(c.id)?'checked':''}>${c.label}</label>`).join('\r\n')}</div></div><div><h4>Hiển thị màu cho đơn hàng</h4>${[['missing','Đơn thiếu thông tin'],['duplicate','Đơn trùng SĐT chưa hoàn tất'],['overdue','Đơn quá hạn bàn giao']].map(([key,label])=>`<label class="check-label"><input type="checkbox" name="${key}" ${prefs.colors[key]?'checked':''}>${label}</label>`).join('\r\n')}<h4>Cột hiển thị · kéo để sắp xếp</h4><div id="orders-column-order"></div></div></div><div class="orders-dialog-footer">${btn('Khôi phục mặc định','reset-columns')}<button type="submit" class="btn primary">Áp dụng</button></div></form>`,'',true);columnOrder();}
function columnOrder(){const box=document.querySelector('#orders-column-order');if(!box)return;box.innerHTML=columnDraft.map((id,n)=>`<div draggable="true" data-column-drag="${id}"><span>⠿ ${e(orderColumns.find(c=>c.id===id).label)}</span><span>${btn('↑','column-up',id,n===0?'disabled':'')}${btn('↓','column-down',id,n===columnDraft.length-1?'disabled':'')}${btn('×','column-remove',id,'aria-label="Ẩn cột '+e(orderColumns.find(c=>c.id===id).label)+'"')}</span></div>`).join('\r\n');}
async function removeView(id){const builtin=orderBuiltInViews.some(([key])=>key===id);if(!builtin&&!prefs.views.some(v=>v.id===id))return;await save({...prefs,...(builtin?{hiddenViews:[...new Set([...prefs.hiddenViews,id])]}:{views:prefs.views.filter(v=>v.id!==id)})});if(view===id){view='all';filters=emptyOrderFilters();}if(document.querySelector('[data-orders-manage]'))manageViews();}
function manageViews(){H.modal('Quản lý tab lọc',`<div data-orders-manage>${[...orderBuiltInViews,...prefs.views.map(v=>[v.id,v.name])].map(([id,name])=>`<div class="orders-operation-row"><strong>${e(name)}</strong>${prefs.hiddenViews.includes(id)?btn('Thêm lại','restore-view',id):btn('Xóa tab','remove-view',id)}</div>`).join('')}<p class="help-text">Tab mặc định có thể thêm lại. Dùng dấu + hoặc Lưu thành tab để tạo tab mới.</p></div>`);}
function viewDialog(edit=false){const current=prefs.views.find(v=>v.id===view);H.modal(edit?'Sửa tab bộ lọc':'Tạo tab bộ lọc',`<form data-orders-form="view" data-view-id="${edit?e(view):''}"><div class="form-error"></div><label>Tên tab<input class="input" name="name" maxlength="60" required value="${edit?e(current?.name):''}"></label><p class="help-text">Lưu các điều kiện lọc hiện tại thành tab riêng của tài khoản.</p><div class="orders-dialog-footer">${edit?btn('Xóa tab','delete-view',view):''}<button class="btn primary" type="submit">Lưu tab</button></div></form>`);}
function exportRows(scope,operation=''){
 let rows=['all','selected'].includes(scope)?orderGridRows(H.state):scope==='operation'?operationRows(operation):rowsFor(H.state);
 if(scope==='selected')rows=rows.filter(r=>selected.has(r.key));
 if(!rows.length)throw Error('Không có đơn để xuất.');
 const cols=prefs.columns.map(id=>orderColumns.find(c=>c.id===id));
 const lines=[cols.map(c=>c.label),...rows.map((r,i)=>cols.map(c=>c.id==='status'?names[r.displayStatus]:c.id==='index'?i+1:Array.isArray(r[c.id])?r[c.id].join(', '):r[c.id]))];
 const url=URL.createObjectURL(new Blob([csvText(lines)],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');
 link.href=url;link.download='don-hang.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
const operationGroups={packing:['Đóng hàng',['confirmed','packing','waiting_stock']],returned:['Hoàn hàng',['return_pending_check','returning','returned','partially_returned']],handover:['Bàn giao',['pickup_pending','shipping','fulfilling','in_transit']]};
function operationRows(group){
 const rows=selected.size?orderGridRows(H.state).filter(row=>selected.has(row.key)):rowsFor(H.state,true);
 return rows.filter(row=>operationGroups[group][1].includes(row.displayStatus));
}
function operations(group='packing'){
 const rows=operationRows(group);
 H.modal('Vận hành',`<div class="commerce-tools" data-orders-operation="${group}">${Object.entries(operationGroups).map(([id,[label]])=>btn(label,'operations',id,`aria-pressed="${id===group}"`)).join('')}${btn('Xuất CSV','export-operation',group)}</div>
 <div>${rows.map(r=>`<div class="orders-operation-row"><strong>${e(r.code)}</strong>${statusCell(r)}</div>`).join('')||'<p>Chưa có đơn trong nhóm này.</p>'}</div>`,'',true);
}
function scanDialog(){
 H.modal('Chọn đơn bằng mã',`<form data-orders-form="scan"><div class="form-error" role="alert"></div><label>Mã đơn hoặc mã vận đơn<textarea class="input" name="codes" placeholder="Dán mã từ Excel hoặc quét mã và xuống dòng"></textarea></label><label>Hoặc chọn tệp mã CSV/TXT<input class="input" type="file" name="codesFile" accept=".csv,.tsv,.txt,text/plain,text/csv"></label><button type="submit" class="btn primary">Chọn đơn</button></form>`);
}
function exportDialog(){
 H.modal('Xuất đơn hàng',`<div class="commerce-tools">${btn('Toàn bộ đơn','export','all')}${btn('Theo bộ lọc','export','filtered')}${btn('Các đơn đã chọn','export','selected',selected.size?'':'disabled')}</div>`);
}
export function initOrdersGrid(host){H=host;initOrderEditor(host);initOrderColumnResize({getWidths:()=>prefs.columnWidths,setWidth:(id,width)=>{prefs.columnWidths={...prefs.columnWidths,[id]:width};},saveWidths:()=>save({...prefs}),onError:error=>H.toast(error.message,true)});let dragged='';
 document.addEventListener('click',event=>{if(statusMenu&&!statusMenu.box.contains(event.target)&&!statusMenu.anchor.contains(event.target))closeStatusMenu();});
 document.addEventListener('keydown',event=>{if(!statusMenu)return;if(event.key==='Escape'){const anchor=statusMenu.anchor;closeStatusMenu();anchor.focus();}if(['ArrowDown','ArrowUp'].includes(event.key)){const buttons=[...statusMenu.box.querySelectorAll('button:not(:disabled),a')],i=buttons.indexOf(document.activeElement);event.preventDefault();buttons[(i+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length]?.focus();}});
 window.addEventListener('hashchange',closeStatusMenu);window.addEventListener('resize',closeStatusMenu);document.addEventListener('scroll',event=>{if(statusMenu&&!statusMenu.box.contains(event.target)&&statusMenu.anchor.isConnected)statusMenu.position?.();},true);
 let hold=null,suppressedKey='',suppressUntil=0;
 const cancelHold=()=>{if(hold)clearTimeout(hold.timer);hold=null;};
 window.addEventListener('pointerdown',event=>{const row=event.target.closest('[data-order-row]');if(!row||event.button!==0||event.target.closest('input,select,textarea,a,button,summary'))return;cancelHold();const key=row.dataset.orderRow;hold={x:event.clientX,y:event.clientY,timer:setTimeout(()=>{selectionMode=true;selected.add(key);suppressedKey=key;suppressUntil=Date.now()+1200;cancelHold();H.render();},600)};});
 window.addEventListener('pointermove',event=>{if(hold&&Math.hypot(event.clientX-hold.x,event.clientY-hold.y)>10)cancelHold();});
 for(const type of ['pointerup','pointercancel','blur'])window.addEventListener(type,cancelHold);
 document.addEventListener('scroll',cancelHold,true);
 window.addEventListener('contextmenu',event=>{if(event.target.closest('[data-order-row]'))event.preventDefault();});
 window.addEventListener('click',async event=>{const row=event.target.closest('[data-order-row]');if(!row)return;const key=row.dataset.orderRow;
 if(key===suppressedKey&&Date.now()<suppressUntil){event.preventDefault();event.stopImmediatePropagation();return;}
 if(event.target.closest('input,select,textarea,a,button:not([data-orders-copy]),summary,[data-order-editor],[data-orders-action]'))return;
 event.preventDefault();event.stopImmediatePropagation();
 if(selectionMode){selected.has(key)?selected.delete(key):selected.add(key);H.render();return;}
 const copy=event.target.closest('[data-orders-copy]');if(copy){try{await navigator.clipboard.writeText(copy.dataset.ordersCopy);H.toast('Đã sao chép');}catch{H.toast('Không sao chép được. Cho phép quyền clipboard trên trình duyệt.',true);}return;}
 try{if(row.dataset.carrierOnly==='true')openCarrierOrder(row.dataset.orderId);else await openOrderEditor(row.dataset.orderId);}catch(error){H.toast(error.message,true);}
 },true);

 const searchOrders=event=>{
  const el=event.target;
  if(el.dataset.ordersFilter!=='search'||event.isComposing||filters.search===el.value)return;
  const {selectionStart,selectionEnd}=el;
  filters.search=el.value;page=1;H.render();
  const next=document.querySelector('[data-orders-filter=search]');
  next?.focus();next?.setSelectionRange(selectionStart,selectionEnd);
 };
 document.addEventListener('input',searchOrders);
 document.addEventListener('compositionend',searchOrders);
 document.addEventListener('input',event=>{const el=event.target;if(el.hasAttribute('data-orders-column-search'))document.querySelectorAll('[data-column-option]').forEach(row=>row.hidden=!row.textContent.toLocaleLowerCase().includes(el.value.toLocaleLowerCase()));});
 document.addEventListener('change',async event=>{const el=event.target;try{if(el.dataset.ordersFilter==='size'){await save({...prefs,pageSize:Number(el.value)});page=1;H.render();}if(el.dataset.ordersChoice){if(el.checked)selectionMode=true;el.checked?selected.add(el.dataset.ordersChoice):selected.delete(el.dataset.ordersChoice);H.render();}if(el.hasAttribute('data-orders-select-all')){if(el.checked)selectionMode=true;for(const row of rowsFor(H.state))el.checked?selected.add(row.key):selected.delete(row.key);H.render();}if(el.dataset.ordersColumn){const id=el.dataset.ordersColumn;columnDraft=columnDraft.filter(k=>k!==id);if(el.checked)columnDraft.push(id);columnOrder();}if(el.dataset.ordersMultiAll){const key=el.dataset.ordersMultiAll;el.closest('details').querySelectorAll('[name="'+key+'"]').forEach(c=>c.checked=false);}if(['statuses','carriers','warehouses','creators','tags','shops','sources'].includes(el.name)){const all=el.closest('details')?.querySelector('[data-orders-multi-all]');if(all)all.checked=!el.closest('details').querySelector('input[name]:checked');}}catch(err){H.toast(err.message,true);}});
 document.addEventListener('dragstart',event=>{dragged=event.target.closest('[data-column-drag]')?.dataset.columnDrag||'';});document.addEventListener('dragover',event=>{if(dragged&&event.target.closest('[data-column-drag]'))event.preventDefault();});document.addEventListener('drop',event=>{const target=event.target.closest('[data-column-drag]')?.dataset.columnDrag;if(!dragged||!target)return;event.preventDefault();const from=columnDraft.indexOf(dragged),to=columnDraft.indexOf(target);columnDraft.splice(from,1);columnDraft.splice(to,0,dragged);dragged='';columnOrder();});
 document.addEventListener('click',async event=>{const b=event.target.closest('[data-orders-action]');if(!b)return;event.preventDefault();const action=b.dataset.ordersAction,id=b.dataset.id;try{if(action==='manage-views')return manageViews();if(action==='remove-view'){await removeView(id);H.render();return;}if(action==='restore-view'){await save({...prefs,hiddenViews:prefs.hiddenViews.filter(k=>k!==id)});manageViews();H.render();return;}if(action==='status-menu')return openStatusMenu(b,id);if(action==='calendar')return calendarDialog();if(action==='more-status'){moreStatuses=!moreStatuses;H.render();return;}if(action==='sort-dialog')return sortDialog();if(action==='filters')return filterDialog();if(action==='columns')return columnDialog();if(action==='new-view')return viewDialog();if(action==='edit-view')return viewDialog(true);if(action==='clear-dialog'){filters=emptyOrderFilters();page=1;H.render();return filterDialog();}if(action==='reset-columns'){columnDraft=defaultOrderColumns.slice();document.querySelectorAll('[data-orders-column]').forEach(el=>el.checked=columnDraft.includes(el.dataset.ordersColumn));columnOrder();return;}if(action.startsWith('column-')){const n=columnDraft.indexOf(id);if(action==='column-remove'){columnDraft=columnDraft.filter(k=>k!==id);const check=document.querySelector('[data-orders-column="'+id+'"]');if(check)check.checked=false;}else{const at=action==='column-up'?n-1:n+1;if(at>=0&&at<columnDraft.length)[columnDraft[n],columnDraft[at]]=[columnDraft[at],columnDraft[n]];}return columnOrder();}
 if(action==='copy'||action==='copy-code'){await navigator.clipboard.writeText(id);return H.toast(action==='copy'?'Đã sao chép mã vận đơn':'Đã sao chép mã đơn');}if(action==='source')filters.salesChannel=id;if(action==='status')filters.statuses=statusGroup(id);if(action==='clear'){filters=emptyOrderFilters();view='all';}if(action==='view'){const salesChannel=filters.salesChannel;view=id;const saved=prefs.views.find(v=>v.id===id);filters=saved?structuredClone(saved.filters):{...emptyOrderFilters(),salesChannel};}if(action==='sort'){if(sort===id)direction*=-1;else{sort=id;direction=1;}await save({...prefs,sort:{key:sort,direction}});}if(action==='select'){selectionMode=!selectionMode;selected.clear();}if(action==='operations')return operations(id||'packing');if(action==='scan')return scanDialog();if(action==='export-dialog')return exportDialog();if(action==='refresh')await H.refresh(false);if(action==='export')return exportRows(id);if(action==='export-operation')return exportRows('operation',id);if(action==='update-view'){await save({...prefs,views:prefs.views.map(v=>v.id===view?{...v,filters:structuredClone(filters)}:v)});H.toast('Đã cập nhật bộ lọc của tab');}if(action==='delete-view'){await save({...prefs,views:prefs.views.filter(v=>v.id!==id)});view='all';filters=emptyOrderFilters();H.closeModal();}page=action==='page'?Number(id):1;H.render();}catch(error){H.toast(error.message,true);}});
 document.addEventListener('submit',async event=>{const form=event.target;if(!form.dataset.ordersForm)return;event.preventDefault();const submit=form.querySelector('[type=submit]');if(submit.disabled)return;submit.disabled=true;try{const data=new FormData(form);if(form.dataset.ordersForm==='scan'){
 const file=data.get('codesFile');
 if(file?.size>1000000)throw Error('Tệp mã phải dưới 1 MB.');
 const codes=[data.get('codes'),file?.size?await file.text():''].join(' ');
 const keys=new Set(codes.toLowerCase().split(/[\s,;"]+/).filter(Boolean));
 if(!keys.size)throw Error('Nhập mã hoặc chọn tệp mã đơn.');
 const matches=rowsFor(H.state).filter(r=>[r.code,r.tracking,r.remoteId].some(value=>value&&keys.has(String(value).toLowerCase())));
 if(!matches.length)throw Error('Không tìm thấy mã trong danh sách đang lọc.');
 selectionMode=true;
 for(const row of matches)selected.add(row.key);
 H.toast('Đã chọn '+matches.length+' đơn');
 }if(form.dataset.ordersForm==='sort'){const key=data.get('sortKey');if(!orderSortChoices.some(([id])=>id===key))throw Error('Chọn trường sắp xếp.');sort=key;direction=Number(data.get('direction'))===1?1:-1;await save({...prefs,sort:{key:sort,direction}});page=1;}if(form.dataset.ordersForm==='calendar'){const from=data.get('from'),to=data.get('to');if(from&&to&&from>to)throw Error('Ngày kết thúc phải sau ngày bắt đầu.');filters={...filters,from,to,dateField:'createdAt'};page=1;}if(form.dataset.ordersForm==='filters'){const next={...filters,...Object.fromEntries(data)};for(const key of ['statuses','carriers','warehouses','creators','tags','shops','sources'])next[key]=data.getAll(key);if(next.from&&next.to&&next.from>next.to)throw Error('Ngày kết thúc phải sau ngày bắt đầu.');if(next.minTotal!==''&&next.maxTotal!==''&&Number(next.minTotal)>Number(next.maxTotal))throw Error('Khoảng tổng tiền không hợp lệ.');filters=next;page=1;}if(form.dataset.ordersForm==='columns'){if(!columnDraft.length)throw Error('Chọn ít nhất một cột.');await save({...prefs,columns:columnDraft,colors:Object.fromEntries(['missing','duplicate','overdue'].map(k=>[k,data.has(k)]))});}if(form.dataset.ordersForm==='view'){const id=form.dataset.viewId||'view-'+crypto.randomUUID(),name=String(data.get('name')||'').trim();if(!name)throw Error('Nhập tên tab.');if(prefs.views.some(v=>v.name.toLocaleLowerCase()===name.toLocaleLowerCase()&&v.id!==id))throw Error('Tên tab đã tồn tại.');if(!form.dataset.viewId&&prefs.views.length>=30)throw Error('Tối đa 30 tab.');await save({...prefs,views:[...prefs.views.filter(v=>v.id!==id),{id,name,filters:{...structuredClone(filters),workflow:orderBuiltInViews.some(([key])=>key===view)?view:filters.workflow}}]});view=id;}H.closeModal();H.render();}catch(error){form.querySelector('.form-error').textContent=error.message;}finally{submit.disabled=false;}});
}
