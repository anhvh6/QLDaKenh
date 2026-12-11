const indexes=new WeakMap();

export function rowIndex(rows){
 if(!rows)return new Map();
 let entry=indexes.get(rows);
 if(!entry||entry.size!==rows.length){
  entry={size:rows.length,ids:new Map(rows.map(row=>[row.id,row]))};
  indexes.set(rows,entry);
 }
 return entry.ids;
}
