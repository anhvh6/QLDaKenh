import {spawn} from 'node:child_process';
import {open} from 'node:fs/promises';
import {join} from 'node:path';
import {imageSize} from 'image-size';
import {dataDir} from './store.mjs';
import {fetchPublicResource} from './quick-reply-assets.mjs';

const limit=5*1024*1024;
let active=0;

export function receiptAmountFromText(text){
 const amounts=new Set();
 for(const line of text.normalize('NFD').replace(/\p{M}/gu,'').replace(/đ/gi,'d').split('\n')){
  const match=line.match(/^\s*(?:so tien(?: chuyen(?: khoan)?| giao dich)?|transfer amount|amount)\s*:?\s*((?:\d{1,3}(?:[., ]\d{3})+|\d+))\s*(?:vnd|d|₫)?\s*$/i);
  if(!match)continue;
  const amount=Number(match[1].replace(/\D/g,''));
  if(Number.isSafeInteger(amount)&&amount>0&&amount<=1e12)amounts.add(amount);
 }
 return amounts.size===1?[...amounts][0]:null;
}

async function receiptBytes(url){
 if(!/^\/uploads\/asset_[\w-]+\.(?:jpe?g|png|webp)$/i.test(url))return (await fetchPublicResource(url,limit)).bytes;
 const file=await open(join(dataDir,url.slice(1)),'r');
 try{
  const bytes=Buffer.alloc(limit+1);
  const {bytesRead}=await file.read(bytes,0,bytes.length,0);
  if(bytesRead>limit)throw Error('Ảnh biên lai vượt 5 MB.');
  return bytes.subarray(0,bytesRead);
 }finally{await file.close();}
}

function recognize(bytes){
 return new Promise((resolve,reject)=>{
  const child=spawn('tesseract',['stdin','stdout','-l','vie+eng','--psm','6'],{
   stdio:['pipe','pipe','ignore'],signal:AbortSignal.timeout(10000)
  });
  let text='';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data',chunk=>{
   text+=chunk;
   if(text.length>64000)child.kill();
  });
  child.stdin.on('error',reject);
  child.once('error',reject);
  child.once('close',code=>code===0?resolve(text):reject(Error('OCR chưa trả kết quả.')));
  child.stdin.end(bytes);
 });
}

export async function readReceiptAmount(url){
 if(process.env.ORDER_RECEIPT_OCR!=='1')return {amount:null,reason:'Chưa bật đọc ảnh biên lai trên máy chủ.'};
 if(active>=2)return {amount:null,reason:'Đang đọc các biên lai khác. Vui lòng thử lại.'};
 active++;
 try{
  const bytes=await receiptBytes(url),{width,height,type}=imageSize(bytes);
  if(!['jpg','png','webp'].includes(type)||width*height>16e6)return {amount:null,reason:'Ảnh biên lai cần ở định dạng JPEG, PNG hoặc WebP và tối đa 16 megapixel.'};
  const amount=receiptAmountFromText(await recognize(bytes));
  return {amount,reason:amount===null?'Không nhận diện được một số tiền rõ ràng trong ảnh.':''};
 }catch{
  return {amount:null,reason:'Không đọc được ảnh biên lai. Kiểm tra ảnh hoặc nhập số tiền từ giao dịch.'};
 }finally{active--;}
}
