import {get,put,secret,db} from './store.mjs';
import {connectionErrorMessage,isFacebookPermission,isInvalidGrant} from '../public/connection-errors.js';

export function connectionFailure(error={},provider){
 const code=String(error.providerCode||error.code||''),http=Number(error.providerStatus||0);
 if(isInvalidGrant(error)||error.reconnectRequired||http===401||['invalid_client','unauthorized_client','190'].includes(code))return 'auth_required';
 if(provider==='x'&&(http===402||/credits?[_ -]?depleted|insufficient[_ -]?credits|nạp thêm credits/i.test(code+' '+error.message)))return 'quota_exhausted';
 if(http===429||['quotaExceeded','rateLimitExceeded','80002'].includes(code))return 'rate_limited';
 if(error.networkCode||error.retryable||http>=500||error.responseFormat==='html')return 'temporary_error';
 if(http===403&&error.responseFormat!=='html'||provider==='facebook'&&isFacebookPermission(error))return 'permission_required';
 return 'error';
}

function profileFields(c,profile){
 const data=profile.data?.user||profile.data||profile;
 const youtube=c.provider==='youtube'?profile.items?.[0]:null;
 const name=youtube?.snippet?.title||data.display_name||data.name||profile.name;
 const handle=youtube?.snippet?.customUrl||profile.handle||data.username;
 const accountId=youtube?.id||profile.accountId||data.open_id||data.id;
 const storedId=String(c.accountId||'').trim();
 const storedHandle=[c.name,c.remoteName].find(value=>String(value||'').trim().startsWith('@'));
 const canonicalId=profile.accountId&&handle&&storedId.replace(/^@/,'').toLowerCase()===String(handle).toLowerCase();
 return {
  status:'connected',
  ...(accountId&&(!storedId||canonicalId)?{accountId:String(accountId)}:{}),
  ...(name&&(![c.name,c.remoteName].some(value=>String(value||'').trim())||c.provider==='tiktok'&&(!c.remoteName||/^tiktok$/i.test(c.remoteName))&&!/^tiktok$/i.test(name))?{remoteName:String(name)}:{}),
  ...(![c.handle,c.expectedAccount].some(value=>String(value||'').trim())&&(storedHandle||handle)?{handle:String(storedHandle||handle)}:{})
 };
}

export function connectionCheckMessage(c,error){
 const s=secret(c.id);
 let message=connectionErrorMessage(c.provider,error)||'Không kiểm tra được API.';
 for(const [key,value] of Object.entries(s)){
  if(/token|secret|password/i.test(key)&&typeof value==='string'&&value)message=message.split(value).join('[redacted]');
 }
 return message.replace(/https?:\/\/\S+/g,'[đường dẫn]').slice(0,700);
}

export function recordConnectionCheck(c,error=null,source='profile',details=null){
 const current=get('connections',c.id);
 if(!current||current.deletedAt||current.status==='disconnected'||current.provider!==c.provider||current.mode!==c.mode||current.accountId!==c.accountId||current.authSessionAt!==c.authSessionAt)return;
 const key=source==='publish'?'publishingCheck':'connectionCheck',previous=current[key]||{},checkedAt=new Date().toISOString();
 const attempt=source==='publish'?details:null;
 if(attempt?.dispatchedAt&&previous.publicationId!==attempt.id&&previous.dispatchedAt>attempt.dispatchedAt)return;
 const saved=put('connections',{
  ...current,
  [key]:{
   status:error?connectionFailure(error,c.provider):'ok',
   checkedAt,
   lastSuccessAt:error?previous.lastSuccessAt:checkedAt,
   message:error?connectionCheckMessage(c,error):source==='publish'?'Nền tảng đã xác nhận bài đăng.':'Đọc thông tin kênh thành công.',
   code:isInvalidGrant(error)?'invalid_grant':String(error?.providerCode||''),
   http:error?.providerStatus||null,
   ...(source==='publish'&&error?.unknown?{unknown:true}:{}),
   ...(attempt?{publicationId:attempt.id,dispatchedAt:attempt.dispatchedAt}:{})
  },
  ...(!error&&source==='profile'?{
   verifiedAt:checkedAt,oauthError:'',
   ...(details?profileFields(current,details):{}),
   ...(current.health?.checks?.length?{health:{...current.health,checks:current.health.checks.filter(x=>x.key!=='profile')}}:{})
  }:{})
 });
 invalidateConnectionHealth();
 return saved;
}

export function invalidateConnectionHealth(){
 // Routine sync timestamps intentionally do not invalidate state.
 db.prepare('UPDATE state_revision SET value=value+1 WHERE id=1').run();
 db.prepare("INSERT INTO kind_revision VALUES('connections',1) ON CONFLICT(kind) DO UPDATE SET value=value+1").run();
}
