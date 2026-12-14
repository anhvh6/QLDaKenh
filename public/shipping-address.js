const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key=v=>String(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/đ/g,'d').replace(/\b(tp|p|q|phuong|quan|huyen|xa|tinh|thanh pho)\b/g,'').replace(/[^a-z0-9]/g,'');
export function addressSuggestion(original,parsed){
 const parts=String(parsed?.ADDRESS||'').split(/\s+-\s+|,/).map(v=>v.trim()).filter(Boolean);
 const segments=original.split(',').map(v=>v.trim()),admin=segments.findIndex(v=>/^(phường|xã|quận|huyện|tỉnh|thành phố|tp\.?|p\.|q\.)\s/i.test(v));
 const street=parsed.addressType&&parsed.addressType!=='unresolved'&&admin>0?segments.slice(0,admin).join(', '):original.trim();
 return [street,...parts.filter(v=>/^\d+$/.test(key(v))?!street.split(/,|\s+-\s+/).some(p=>key(p)===key(v)):!key(street).includes(key(v)))].filter(Boolean).join(', ');
}
let H,serial=0;
const target=f=>f.elements.fulfillmentTarget?.value||(f.elements.vtpAccount?.value?'vtp:'+f.elements.vtpAccount.value:'');
const field=f=>f.elements.address||f.elements.receiverAddress;
const isOrder=f=>f.matches('#order-form,#quick-chat-order,#order-detail-editor,#vtp-dispatch,form[data-learner-form="order"]');
function message(f,text){f.querySelector('[data-address-status]').textContent=text;}
function invalidate(f){clearTimeout(f.addressTimer);f.addressSequence=(f.addressSequence||0)+1;f.addressVerified=null;if(f.elements.addressProof)f.elements.addressProof.value='';}
function apply(f,result){const l=result.location;field(f).value=l.fullAddress;f.addressVerified={...result,target:target(f),address:l.fullAddress};f.elements.addressProof.value=result.proof;message(f,'Đã xác nhận: '+l.area+' · '+(l.format==='new'?'Địa chỉ mới':'Địa chỉ cũ'));field(f).dispatchEvent(new Event('change',{bubbles:true}));}
function mount(f){if(f.querySelector('.order-address-picker')||!field(f)||field(f).disabled||field(f).readOnly)return;const id='address-'+(++serial);field(f).insertAdjacentHTML('afterend',`<section class="order-address-picker"><input type="hidden" name="addressProof"><input type="hidden" name="requireAddressValidation" value="true"><div class="order-address-summary"><small data-address-status role="status">Nhập địa chỉ để tự nhận diện khu vực.</small><button type="button" class="btn small" data-address-manual>Chọn khu vực</button></div><div data-address-manual-fields hidden><label>Loại địa chỉ<select class="input" aria-label="Loại địa chỉ" data-address-format><option value="new">Địa chỉ mới</option><option value="old">Địa chỉ cũ</option></select></label><label>Số nhà, ngõ/đường, thôn/xóm<input class="input" aria-label="Số nhà, ngõ/đường, thôn/xóm" data-address-street autocomplete="off" placeholder="Ví dụ: 01 ngõ 191 Khương Thượng"></label><div class="order-address-areas">${[['province','Tỉnh/thành phố'],['district','Quận/huyện'],['ward','Phường/xã']].map(([level,label])=>`<label data-address-label="${level}" ${level==='district'?'hidden':''}>${label}<input class="input" aria-label="${label}" data-address-level="${level}" list="${id}-${level}" placeholder="Tìm và chọn ${label.toLowerCase()}" autocomplete="off" ${level==='province'?'':'disabled'}><datalist id="${id}-${level}"></datalist></label>`).join('')}</div><div data-address-catalog-error hidden><p class="form-error" role="alert"></p><button type="button" class="btn small" data-address-retry>Thử tải lại danh mục</button></div><button type="button" class="btn small" data-address-confirm>Xác nhận địa chỉ</button></div></section>`);f.addressRows={};}
const levels=['province','district','ward'];
const areaLabels={province:'tỉnh/thành phố',district:'quận/huyện',ward:'phường/xã'};
function selectedArea(rows,value){
 const exact=rows.filter(row=>row.name===value.trim());
 if(exact.length)return exact.length===1?exact[0]:null;
 const name=key(value);
 const matches=name?rows.filter(row=>key(row.name)===name):[];
 return matches.length===1?matches[0]:null;
}
function selection(f){
 const box=f.querySelector('.order-address-picker');
 const values={target:target(f),format:box.querySelector('[data-address-format]').value,street:box.querySelector('[data-address-street]').value};
 for(const level of levels){
  const value=box.querySelector('[data-address-level="'+level+'"]').value;
  values[level+'Id']=selectedArea(f.addressRows[level]||[],value)?.id||'';
 }
 return values;
}
function catalogError(f,level='',error){
 const box=f.querySelector('[data-address-catalog-error]');
 box.hidden=!level;
 box.querySelector('p').textContent=error?.message||'';
 box.querySelector('button').dataset.addressRetry=level;
}
function showAreas(f,level,rows){
 const el=f.querySelector('[data-address-level="'+level+'"]');
 f.addressRows[level]=rows;
 document.getElementById(el.getAttribute('list')).innerHTML=rows.map(r=>`<option value="${escape(r.name)}"></option>`).join('');
 el.disabled=false;
}
async function load(f,level){
 const el=f.querySelector('[data-address-level="'+level+'"]'),s=selection(f),seq=f.addressCatalogSequence;
 const current=()=>f.isConnected&&seq===f.addressCatalogSequence&&s.target===target(f);
 el.disabled=true;
 catalogError(f);
 message(f,'Đang tải danh mục '+areaLabels[level]+'…');
 let result;
 try{result=await H.api('/order-address/catalog',{method:'POST',body:{
  ...s,level,allowLegacyFallback:f.addressFallbackFormat!=='new',allowTwoLevelFallback:true
 }});}
 catch(error){
  if(current()){
   message(f,'Không tải được danh mục '+areaLabels[level]+'.');
   catalogError(f,level,error);
  }
  return false;
 }
 if(!current())return false;
 if(result?.format){
  f.querySelector('[data-address-format]').value=result.format;
  f.addressFallbackFormat=result.format;
  clearAreas(f);
  showAreas(f,'province',result.rows);
  const instruction=result.format==='new'
   ?'Chọn lại tỉnh/thành và phường/xã theo địa chỉ hai cấp.'
   :'Chọn tỉnh/thành, quận/huyện và phường/xã theo địa chỉ cũ.';
  message(f,[result.notice,instruction].filter(Boolean).join(' '));
  return false;
 }
 showAreas(f,level,result);
 message(f,'Chọn '+areaLabels[level]+' trong danh mục.');
 return true;
}
async function manual(f){
 mount(f);
 const box=f.querySelector('.order-address-picker'),l=f.addressVerified?.location;
 box.querySelector('[data-address-manual-fields]').hidden=false;
 box.querySelector('[data-address-street]').value=l?.street||field(f).value;
 if(l)box.querySelector('[data-address-format]').value=l.format;
 const loaded=await resetAreas(f);
 if(loaded&&l){
  box.querySelector('[data-address-level="province"]').value=l.provinceName;
  if(l.format==='old'){
   if(!await load(f,'district'))return;
   box.querySelector('[data-address-level="district"]').value=l.districtName;
  }
  if(await load(f,'ward'))box.querySelector('[data-address-level="ward"]').value=l.wardName;
 }
 if(f.isConnected&&!box.querySelector('[data-address-manual-fields]').hidden)box.querySelector('[data-address-street]').focus();
}
function clearAreas(f){
 const box=f.querySelector('.order-address-picker');
 invalidate(f);
 f.addressCatalogSequence=(f.addressCatalogSequence||0)+1;
 f.addressRows={};
 catalogError(f);
 for(const level of levels){
  const el=box.querySelector('[data-address-level="'+level+'"]');
  el.value='';el.disabled=true;
  document.getElementById(el.getAttribute('list')).replaceChildren();
 }
 box.querySelector('[data-address-label="district"]').hidden=selection(f).format!=='old';
}
function resetAreas(f){clearAreas(f);return load(f,'province');}
function changeArea(f,level){
 if(level==='ward')return;
 f.addressCatalogSequence++;
 catalogError(f);
 const children=level==='province'?['district','ward']:['ward'];
 for(const name of children){
  const input=f.querySelector('[data-address-level="'+name+'"]');
  input.value='';input.disabled=true;f.addressRows[name]=[];
  document.getElementById(input.getAttribute('list')).replaceChildren();
 }
 const s=selection(f);
 const next=level==='province'&&s.format==='old'?'district':'ward';
 if(s[level+'Id'])load(f,next);
 else message(f,'Chọn '+areaLabels[level]+' trong danh mục.');
}
async function recognize(f){mount(f);const address=field(f)?.value.trim(),selected=target(f),seq=f.addressSequence;if(!address||address.length<8)return false;message(f,'Đang kiểm tra địa chỉ…');try{const result=await H.api('/order-address/resolve',{method:'POST',body:{target:selected,address}});if(!f.isConnected||seq!==f.addressSequence||field(f).value.trim()!==address||target(f)!==selected)return false;if(result.resolved){apply(f,result);return true;}message(f,'Chưa xác định đủ khu vực. Bấm Chọn khu vực để nhập thủ công.');}catch(error){if(seq===f.addressSequence)message(f,error.message);}return false;}
export async function ensureOrderAddress(f){
 if(f.elements.createDraft?.checked||['order-form','quick-chat-order'].includes(f.id)||f.matches('[data-learner-form=order]')){
  if(f.elements.requireAddressValidation)f.elements.requireAddressValidation.value='';
  if(f.elements.addressProof&&(f.addressVerified?.target!==target(f)||f.addressVerified?.address!==field(f)?.value.trim()))f.elements.addressProof.value='';
  return;
 }
 if(f.dataset.savedShippingOrder)return;
 if(f.shippingItems?.length&&f.shippingItems.every(i=>(i.productType||H.state.products.find(p=>p.id===i.productId)?.productType||'physical')!=='physical')){if(f.elements.requireAddressValidation)f.elements.requireAddressValidation.value='';if(f.elements.addressProof)f.elements.addressProof.value='';return;}
 mount(f);if(!field(f)||field(f).disabled)return;f.elements.requireAddressValidation.value='true';
 const valid=()=>f.addressVerified?.target===target(f)&&f.addressVerified.address===field(f).value.trim();if(valid())return;clearTimeout(f.addressTimer);
 if(!f.querySelector('[data-address-manual-fields]')?.hidden){message(f,'Chọn khu vực và bấm Xác nhận địa chỉ trước khi tiếp tục.');throw Error('Chưa xác nhận khu vực nhận hàng.');}
 if(await recognize(f))return;
 await manual(f);throw Error('Chưa nhận diện được địa chỉ. Chọn tỉnh/thành, quận/huyện (địa chỉ cũ), phường/xã và xác nhận.');
}
export function initShippingAddress(host){
 H=host;const scan=()=>document.querySelectorAll('form').forEach(f=>{if(isOrder(f))mount(f);});new MutationObserver(scan).observe(document.body,{childList:true,subtree:true});scan();
 document.addEventListener('input',event=>{const el=event.target,f=el.closest('form');if(!f||!isOrder(f))return;if(el===field(f)&&!el.disabled){mount(f);invalidate(f);if(f.querySelector('[data-address-manual-fields]')?.hidden){message(f,'');f.addressTimer=setTimeout(()=>recognize(f),650);}}else if(el.matches('[data-address-level],[data-address-street]')){invalidate(f);if(el.dataset.addressLevel)changeArea(f,el.dataset.addressLevel);}});
 document.addEventListener('change',event=>{
  const el=event.target,f=el.closest('form');if(!f||!isOrder(f))return;
  if(el.matches('[data-address-format]')){
   f.addressFallbackFormat=null;
   resetAreas(f).catch(error=>message(f,error.message));
  }
  if(['fulfillmentTarget','vtpAccount'].includes(el.name)){
   mount(f);if(!f.querySelector('.order-address-picker'))return;
   if(f.addressFallbackFormat)f.querySelector('[data-address-format]').value='new';
   f.addressFallbackFormat=null;
   clearAreas(f);
   f.querySelector('[data-address-manual-fields]').hidden=true;
   message(f,'Nơi xử lý đã đổi. Kiểm tra lại khu vực nhận hàng.');
  }
 });
 document.addEventListener('click',async event=>{
  const b=event.target.closest('[data-address-manual],[data-address-confirm],[data-address-retry]');
  if(!b)return;
  const f=b.closest('form');
  b.disabled=true;
  try{
   if(b.hasAttribute('data-address-manual')){await manual(f);return;}
   if(b.dataset.addressRetry){
    const level=b.dataset.addressRetry;
    if(await load(f,level))f.querySelector('[data-address-level="'+level+'"]').focus();
    return;
   }
   const seq=f.addressSequence,s=selection(f);
   const missing=levels.find(level=>(level!=='district'||s.format==='old')&&!s[level+'Id']);
   if(missing){message(f,'Chọn '+areaLabels[missing]+' trước khi xác nhận.');return;}
   const result=await H.api('/order-address/validate',{method:'POST',body:{...s,originalAddress:field(f).value}});
   if(seq!==f.addressSequence||!f.isConnected)return;
   apply(f,result);
   f.querySelector('[data-address-manual-fields]').hidden=true;
  }catch(error){message(f,error.message);}finally{b.disabled=false;}
 });
}
