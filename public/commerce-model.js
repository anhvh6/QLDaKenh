export const searchText=value=>String(value??'').toLocaleLowerCase('vi').normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/đ/g,'d');
export function csvText(rows){
 return '\uFEFF'+rows.map(row=>row.map(value=>{
  const str=String(value??'');
  return '"'+(typeof value!=='number'&&/^\s*[=+@\-\t\r]/.test(str)?"'"+str:str).replaceAll('"','""')+'"';
 }).join(',')).join('\r\n');
}
export function parseCommerceCsv(value){
 const input=String(value).replace(/^\uFEFF/,'');
 // Separators inside quoted headers do not determine the file format.
 const header=input.split(/\r?\n/,1)[0].replace(/"(?:[^"]|"")*"/g,'');
 const delimiter=(header.match(/[;,\t]/)||[','])[0];
 const rows=[]; let row=[], cell='', quoted=false, closed=false;
 const push=()=>{row.push(cell);cell='';closed=false;};
 for(let i=0;i<input.length;i++){
  const char=input[i];
  if(quoted){
   if(char==='"'&&input[i+1]==='"'){cell+='"';i++;}
   else if(char==='"'){quoted=false;closed=true;}
   else cell+=char;
  }else if(char===delimiter)push();
  else if(char==='\n'||char==='\r'){
   push();if(row.some(Boolean))rows.push(row);row=[];
   if(char==='\r'&&input[i+1]==='\n')i++;
  }else if(char==='"'&&!cell&&!closed)quoted=true;
  else if(closed||char==='"')throw Error('Ô CSV không hợp lệ.');
  else cell+=char;
 }
 if(quoted)throw Error('Thiếu dấu nháy đóng trong CSV.');
 push();if(row.some(Boolean))rows.push(row);
 const headers=rows.shift()?.map(s=>s.trim())||[];
 if(!headers.length||headers.some(s=>!s)||new Set(headers).size!==headers.length)throw Error('Tiêu đề CSV bị thiếu hoặc trùng.');
 if(rows.length>300)throw Error('Tối đa 300 dòng mỗi lần nhập.');
 return rows.map((cells,i)=>{
  if(cells.length!==headers.length)throw Error('Sai số cột ở dòng '+(i+2)+'.');
  return Object.fromEntries(headers.map((h,n)=>[h,cells[n]]));
 });
}
