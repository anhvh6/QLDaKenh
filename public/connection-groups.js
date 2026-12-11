import {connectionInProgress,connectionState} from './connection-health-model.js';
export const connectionGroups=[['attention','Cần xử lý'],['connecting','Đang kết nối'],['pending','Chưa xác thực'],['connected','Đã thiết lập'],['manual','Hỗ trợ thủ công'],['disconnected','Đã ngắt']];
export function connectionGroup(c){
 if(c.status==='disconnected')return 'disconnected';
 if(c.mode==='assisted')return 'manual';
 if(connectionInProgress(c))return 'connecting';
 const state=connectionState(c);
 if(state.status==='auth_required'||c.provider==='facebook'&&state.status==='permission_required')return 'attention';
 if(c.provider==='zalo_personal'&&c.status==='connected'&&c.listenerState!=='listening')return 'attention';
 // Keep established channels in place when a feature probe has a transient or partial failure.
 if(c.status==='connected')return 'connected';
 if(c.status==='error'&&(c.verifiedAt||c.connectionCheck?.lastSuccessAt||c.provider==='zalo_personal'))return 'attention';
 return 'pending';
}
export function groupConnections(channels){
 const real=channels.filter(c=>!c.deletedAt&&c.mode!=='demo'&&c.status!=='demo')
  .sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||''))||String(a.id||'').localeCompare(String(b.id||'')));
 return connectionGroups.map(([key,label])=>({key,label,channels:real.filter(c=>connectionGroup(c)===key)})).filter(g=>g.channels.length);
}
