import {csvText,parseCommerceCsv,searchText} from './commerce-model.js';

const e=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=value=>Number(value||0).toLocaleString('vi-VN')+' ₫';
const button=(label,action,id='',extra='',primary=false)=>`<button type="button" class="btn small${primary?' primary':''}" data-commerce="${action}" data-id="${e(id)}" ${extra}>${e(label)}</button>`;
const option=(value,label,current)=>`<option value="${e(value)}"${String(current)===String(value)?' selected':''}>${e(label)}</option>`;
const input=(name,value,type='text',extra='')=>`<input class="input" name="${name}" value="${e(value)}" type="${type}" ${extra}>`;
const choices={
 productType:[['physical','Hàng vật lý'],['service','Dịch vụ'],['course','Khóa học']],
 active:[['true','Đang bán'],['false','Ngừng bán']]
};
const productFields=[
 ['name','Tên','text',true],['sku','SKU','text',true],['productType','Loại','select'],
 ['category','Danh mục'],['brand','Thương hiệu'],['price','Giá bán','number',true],['cost','Giá vốn','number'],
 ['stock','Tồn kho','number'],['weight','Khối lượng (g)','number'],['barcode','Mã vạch'],
 ['location','Vị trí'],['length','Dài (cm)','number'],['width','Rộng (cm)','number'],['height','Cao (cm)','number'],
 ['image','URL ảnh','url'],['video','URL video','url'],['tags','Nhãn'],['description','Mô tả','textarea'],['active','Cho phép bán','select']
];
const inventoryFilters=[['','Mọi mức tồn'],['sellable','Có thể bán'],['low','Sắp hết hàng'],['out','Hết hàng']];
const sortChoices=[['name','Tên sản phẩm'],['sku','SKU'],['price','Giá tăng dần'],['stock','Khả dụng tăng dần']];
const pageSize=30;
let H,user,page=1,filters={};
const importBatches=new WeakMap();
const inStock=p=>Math.max(0,Number(p.stock||0)-Number(p.reserved||0));
const physical=p=>(p.productType||'physical')==='physical';
const categoryOf=p=>String(p.category??'').trim();
const saleStatus=p=>p.active===false?'false':physical(p)&&inStock(p)===0?'out':'true';
const nameOf=p=>choices.productType.find(([id])=>id===(p.productType||'physical'))?.[1]||p.productType;

function productRow(p){
 const status=saleStatus(p);
 const image=/^https?:\/\/[^\s]+$/i.test(p.image||'')?`<img class="commerce-thumb" src="${e(p.image)}" alt="" loading="lazy">`:'—';
 return `<tr><td>${e(p.sku)}</td><td>${button(p.name,'edit',p.id,`aria-label="Sửa ${e(p.name)}"`)}</td><td>${image}</td>
 <td>${e(categoryOf(p)||'Chưa phân loại')}</td><td>${e(nameOf(p))}</td><td>${e(p.barcode||'—')}</td>
 <td>${physical(p)?inStock(p):'Không giới hạn'}</td><td>${physical(p)?Number(p.reserved||0):'—'}</td>
 <td>${physical(p)?Number(p.stock||0):'—'}</td><td>${money(p.price)}</td>
 <td class="commerce-sticky"><span class="badge commerce-status" data-status="${status==='true'?'active':status==='out'?'out':'inactive'}">${status==='out'?'Hết hàng':choices.active.find(([key])=>key===status)[1]}</span></td></tr>`;
}

function matchesInventory(p){
 if(!filters.inventory)return true;
 if(p.active===false)return false;
 if(!physical(p))return filters.inventory==='sellable';
 const qty=inStock(p);
 if(filters.inventory==='out')return qty<=0;
 return qty>0&&(filters.inventory!=='low'||qty<=10);
}

function filteredProducts(){
 const query=searchText(filters.search?.trim());
 const sort=filters.sort||'name';
 return (H.state.products||[]).filter(p=>
  (!query||searchText([p.name,p.sku,p.barcode,p.category,p.description].join(' ')).includes(query))&&
  (!filters.category||filters.category===(categoryOf(p)?'category:'+categoryOf(p):'uncategorized'))&&
  (!filters.productType||(p.productType||'physical')===filters.productType)&&
  (!filters.active||saleStatus(p)===filters.active)&&matchesInventory(p)
 ).sort((a,b)=>sort==='stock'?inStock(a)-inStock(b):sort==='price'?a.price-b.price:String(a[sort]||'').localeCompare(String(b[sort]||''),'vi'));
}

function catalogFilter(key,label,items){
 return `<select class="input" name="${key}" data-commerce-filter aria-label="${label}">${items.map(([id,name])=>option(id,name,filters[key]||'')).join('')}</select>`;
}

export function productsManagementPage(){
 if(user!==H.state.user?.id){user=H.state.user?.id;page=1;filters={};}
 const categories=[...new Set((H.state.products||[]).map(categoryOf).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'vi'));
 const rows=filteredProducts();
 const pages=Math.max(1,Math.ceil(rows.length/pageSize));
 page=Math.max(1,Math.min(page,pages));
 const inventory=rows.filter(physical);
 return `<section class="commerce-page">
 <header class="orders-top"><div class="orders-title"><h1>Sản phẩm</h1></div><div class="commerce-tools">${button('Xuất CSV','products-export')}${button('Tạo sản phẩm','new','','',true)}</div></header>
 <div class="orders-surface commerce-surface">
  <div class="commerce-tools commerce-filters">
   ${input('search',filters.search,'text','inputmode="search" data-commerce-filter aria-label="Tìm sản phẩm" placeholder="Tìm theo tên, SKU, mã vạch…"')}
   ${catalogFilter('category','Danh mục',[['','Mọi danh mục'],...categories.map(c=>['category:'+c,c]),...((H.state.products||[]).some(p=>!categoryOf(p))?[['uncategorized','Chưa phân loại']]:[])])}
   ${catalogFilter('productType','Loại sản phẩm',[['','Mọi loại hàng'],...choices.productType])}
   ${catalogFilter('active','Trạng thái sản phẩm',[['','Mọi trạng thái'],...choices.active,['out','Hết hàng']])}
   ${catalogFilter('inventory','Mức tồn',inventoryFilters)}
   ${catalogFilter('sort','Sắp xếp',sortChoices)}
  </div>
  <div class="commerce-scroll table-wrap" tabindex="0" role="region" aria-label="Bảng sản phẩm">
   <table class="commerce-table product-catalog-table"><thead><tr>${['SKU','Sản phẩm','Ảnh','Danh mục','Loại','Mã vạch','Có thể bán','Đang giữ','Tồn kho','Giá bán','Trạng thái'].map((label,index)=>`<th scope="col"${index===10?' class="commerce-sticky"':''}>${label}</th>`).join('')}</tr></thead>
   <tbody>${rows.slice((page-1)*pageSize,page*pageSize).map(productRow).join('')||'<tr><td colspan="11">Không có sản phẩm phù hợp.</td></tr>'}</tbody></table>
  </div>
  <footer class="commerce-footer"><div><strong>${rows.length}</strong> sản phẩm · Tồn kho <strong>${inventory.reduce((n,p)=>n+Number(p.stock||0),0)}</strong> · Đang giữ <strong>${inventory.reduce((n,p)=>n+Number(p.reserved||0),0)}</strong></div>
  <div class="commerce-tools">${button('‹','page',page-1,'aria-label="Trang trước" '+(page===1?'disabled':''))}<span>${page} / ${pages}</span>${button('›','page',page+1,'aria-label="Trang sau" '+(page===pages?'disabled':''))}</div></footer>
 </div></section>`;
}

function editor(record={}){
 const fields=productFields.map(([key,label,type='text',required=false])=>{
  const value=record[key]??(key==='active'?true:key==='productType'?'physical':'');
  const req=required?'required':'';
  const range=type==='number'?`min="${key==='weight'?1:0}" step="1"`:'';
  const control=type==='select'?`<select class="input" name="${key}">${choices[key].map(([id,name])=>option(id,name,value)).join('')}</select>`
   :type==='textarea'?`<textarea class="input" name="${key}">${e(value)}</textarea>`
   :input(key,value,type,`${req} ${range}`);
  return `<label>${e(label)}${required?' *':''}${control}</label>`;
 }).join('');
 H.modal(record.id?'Sửa sản phẩm':'Tạo sản phẩm',`<form data-commerce-form="product" data-record="${e(record.id)}" data-version="${e(record.version)}"><div class="form-error" role="alert"></div>
 <section class="commerce-card"><div class="commerce-form-grid">${fields}</div></section>
 <div class="commerce-tools commerce-editor-footer"><button class="btn primary" type="submit">Lưu sản phẩm</button></div></form>`,'',true);
}

function download(filename,rows){
 const url=URL.createObjectURL(new Blob([csvText(rows)],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');
 link.href=url;link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
function importDialog(){
 H.modal('Nhập đơn hàng',`<form data-commerce-form="orders-import"><div class="form-error" role="alert"></div><p>Mỗi dòng tạo một đơn nháp. Dùng ID khách hàng và sản phẩm từ bảng mã. Tối đa 300 đơn mỗi lần.</p>
 <div class="commerce-tools">${button('Tải mẫu CSV','template')}${button('Tải bảng mã tham chiếu','references')}</div>
 <label>Tệp CSV UTF-8 <input class="input" type="file" name="file" required accept=".csv,.tsv,text/csv,text/tab-separated-values"></label>
 <div class="commerce-tools commerce-editor-footer"><button class="btn primary" type="submit">Nhập dữ liệu</button></div></form>`);
}

async function saveForm(form){
 const data=new FormData(form);
 if(form.dataset.commerceForm==='orders-import'){
  const file=data.get('file');
  if(!file?.size||file.size>1000000)throw Error('Chọn tệp CSV dưới 1 MB.');
  const rows=parseCommerceCsv(await file.text());
  const payload=JSON.stringify(rows);
  let batch=importBatches.get(form);
  if(batch?.payload!==payload){
   batch={payload,id:crypto.randomUUID()};
   importBatches.set(form,batch);
  }
  const result=await H.api('/orders/commerce/orders/import',{method:'POST',body:{rows,batchId:batch.id}});
  H.closeModal();H.toast('Đã nhập '+result.count+' đơn nháp');
 }else{
  const id=form.dataset.record,body=Object.fromEntries(data);
  if(id)body.version=Number(form.dataset.version);
  await H.api('/products/commerce/products'+(id?'/'+encodeURIComponent(id):''),{method:id?'PUT':'POST',body});
  H.closeModal();H.toast('Đã lưu sản phẩm');
 }
 await H.refresh(false);
 H.render();
}

export function initCommerce(host){
 H=host;
 document.addEventListener('click',event=>{
  const control=event.target.closest('[data-commerce]');
  if(!control||control.disabled)return;
  event.preventDefault();
  const {commerce:action,id}=control.dataset;
  if(action==='orders-import')importDialog();
  if(action==='template')download('don-hang-mau.csv',[
   ['customerId','items','source','receiverName','phone','email','address','note','discount','shippingFee'],
   ['ID_KHACH','[{"productId":"ID_SAN_PHAM","quantity":1}]','Nhập CSV','','','','','',0,0]
  ]);
  if(action==='references')download('don-hang-ma-tham-chieu.csv',[
   ['Loại','ID','Mã','Tên'],
   ...(H.state.products||[]).filter(p=>p.active!==false).map(p=>['Sản phẩm',p.id,p.sku,p.name]),
   ...(H.state.customers||[]).filter(c=>!c.mergedInto).map(c=>['Khách hàng',c.id,'',c.name])
  ]);
  if(action==='products-export')download('san-pham.csv',[
   ['SKU','Tên sản phẩm','Danh mục','Loại','Giá bán','Tồn thực tế','Đang giữ','Có thể bán','Khối lượng g','Trạng thái'],
   ...filteredProducts().map(p=>[p.sku,p.name,p.category,nameOf(p),p.price,p.stock,p.reserved||0,physical(p)?inStock(p):'',p.weight,p.active===false?'Ngừng bán':'Đang bán'])
  ]);
  if(action==='page'){page=Number(id);H.render();}
  if(action==='new')editor();
  if(action==='edit'){
   const record=H.state.products.find(p=>p.id===id);
   if(record)editor(record);
  }
 });
 document.addEventListener('submit',async event=>{
  const form=event.target;
  if(!form.dataset.commerceForm)return;
  event.preventDefault();
  const submit=event.submitter||form.querySelector('[type=submit]');
  if(submit.disabled)return;
  submit.disabled=true;
  const errorBox=form.querySelector('.form-error');
  errorBox.textContent='';
  try{await saveForm(form);}
  catch(error){if(form.isConnected)errorBox.textContent=error.message;else H.toast(error.message,true);}
  finally{submit.disabled=false;}
 });
 document.addEventListener('change',event=>{
  const control=event.target;
  if(control.matches('select[data-commerce-filter]')){
   filters[control.name]=control.value;page=1;H.render();
  }
 });
 document.addEventListener('input',event=>{
  const control=event.target;
  if(control.matches('[data-commerce-product-search]')){
   const keyword=searchText(control.value.trim());
   const matches=new Set(H.state.products.filter(p=>searchText([p.name,p.sku,p.barcode].join(' ')).includes(keyword)).map(p=>p.id));
   for(const entry of control.form.elements.productSelector.options)entry.hidden=!!entry.value&&!matches.has(entry.value);
  }
 });
 const updateSearch=event=>{
  const control=event.target;
  if(!control.matches('input[data-commerce-filter]')||event.isComposing||control.value===(filters.search||''))return;
  const {selectionStart,selectionEnd}=control;
  filters.search=control.value;page=1;H.render();
  const next=document.querySelector('input[data-commerce-filter]');
  next?.focus();next?.setSelectionRange(selectionStart,selectionEnd);
 };
 document.addEventListener('input',updateSearch);
 document.addEventListener('compositionend',updateSearch);
 document.addEventListener('keydown',event=>{
  if(event.altKey||event.ctrlKey||event.metaKey||event.repeat)return;
  const form=document.querySelector('#order-form');
  if(form&&event.key==='Enter'&&event.target.matches('[data-commerce-product-search]')){
   event.preventDefault();
   const search=event.target,select=form.elements.productSelector,code=search.value.trim().toLowerCase();
   const product=H.state.products.find(p=>p.active!==false&&code&&[p.sku,p.barcode].some(v=>String(v||'').toLowerCase()===code));
   if(!product)return;
   select.value=product.id;select.dispatchEvent(new Event('change',{bubbles:true}));
   search.value='';search.dispatchEvent(new Event('input',{bubbles:true}));
  }else if(form&&['F2','F3','F9'].includes(event.key)){
   event.preventDefault();
   if(event.key==='F2')document.querySelector('[form=order-form][type=submit]')?.click();
   else form.querySelector('[name=productSearch]')?.focus();
  }else if(event.key==='F6'&&H.route()==='orders'&&!document.querySelector('.modal-backdrop')){
   event.preventDefault();document.querySelector('.orders-workspace [data-action=new-order]')?.click();
  }
 });
}
