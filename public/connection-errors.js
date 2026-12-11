export const googleReconnectMessage = 'Phiên kết nối Google đã hết hiệu lực hoặc bị thu hồi. Hãy kết nối lại đúng kênh để cấp quyền.';
export const facebookPermissionMessage = 'Facebook chưa cấp đủ quyền cho Trang. Hãy kết nối lại bằng tài khoản có quyền quản lý Trang, chọn đúng Trang và cấp các quyền được yêu cầu.';

export function isInvalidGrant(error, seen = new Set()) {
  if (typeof error === 'string') return /\binvalid(?:_|[\s-]+)grant\b|\btoken has been expired or revoked\b/i.test(error);
  if (!error || typeof error !== 'object' || seen.has(error)) return false;
  seen.add(error);
  const details = Array.isArray(error) ? error : [
    error.message, error.cause,
    ...Object.entries(error).filter(([key])=>!/^(?:(?:access|refresh|id)[_-]?)?token$|^(?:client[_-]?secret|app[_-]?secret|password|authorization|cookie)$/i.test(key)).map(([,value])=>value)
  ];
  return details.some(detail => isInvalidGrant(detail, seen));
}

export function isFacebookPermission(error) {
  const code = Number(error?.providerCode ?? error?.code);
  const message = typeof error === 'string' ? error : error?.message;
  return error?.status === 'permission_required' || [10, 200, 294].includes(code)
    || Number(error?.providerStatus) === 403 && error?.responseFormat !== 'html'
    || /\(#(?:10|200|294)\)|pages_[a-z_]+|manage_pages|publish_pages|permissions? (?:error|required|missing)|requires? .*(?:permissions?|page access)|(?:missing|insufficient|lack of|does not have) .*permissions?/i.test(message || '');
}

export function connectionErrorMessage(provider, error) {
  if (['youtube', 'blogger', 'google_drive'].includes(provider) && isInvalidGrant(error)) return googleReconnectMessage;
  if (provider === 'facebook' && isFacebookPermission(error)) return facebookPermissionMessage;
  return typeof error === 'string' ? error : error?.message || '';
}
