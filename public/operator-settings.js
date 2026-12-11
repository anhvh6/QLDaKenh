const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const date = value => value ? new Date(value).toLocaleString('vi-VN') : 'Chưa dùng';
const statuses = {active: 'Đang hoạt động', expired: 'Hết hạn', revoked: 'Đã thu hồi'};
const outcomes = {ok: 'Thành công', failed: 'Thất bại', replayed: 'Trả lại kết quả trước', pending: 'Đang xử lý hoặc gián đoạn', unknown: 'Cần đối soát'};
const base = '/settings/muse';

export function museSettingsPage(user) {
  return `<div id="muse-settings" class="stack" data-owner="${escape(user.id)}">
    <section class="panel"><div class="panel-head muse-actions"><h2>Khóa API Muse</h2>
      <button type="button" class="btn primary" data-muse="create" disabled>Tạo khóa</button></div>
      <div class="panel-body stack"><p class="help-text">Cấp quyền để Muse truy cập dữ liệu và thực hiện thao tác qua API.</p>
      <div data-muse-keys aria-live="polite"><p>Đang tải khóa…</p></div></div></section>
    <section class="panel"><div class="panel-head muse-actions"><h2>Nhật ký truy cập</h2>
      <label class="sr-only" for="muse-audit-key">Lọc theo khóa</label>
      <select id="muse-audit-key"><option value="">Tất cả khóa</option></select>
      <button type="button" class="btn" data-muse="refresh">Làm mới</button></div>
      <div class="panel-body stack" data-muse-audit aria-live="polite"><p>Đang tải nhật ký…</p></div></section>
  </div>`;
}

export function mountMuseSettings(panel, host) {
  const keysPanel = panel.querySelector('[data-muse-keys]');
  const auditPanel = panel.querySelector('[data-muse-audit]');
  const filter = panel.querySelector('#muse-audit-key');
  const createButton = panel.querySelector('[data-muse=create]');
  const states = new Map();
  let config, cursor, auditRequest = 0;

  async function loadKeys() {
    const selected = filter.value;
    try {
      config = await host.api(base + '/keys');
      states.clear();
      config.keys.forEach(key => states.set(key.id, key));
      createButton.disabled = false;
      filter.innerHTML = '<option value="">Tất cả khóa</option>' + config.keys.map(key =>
        `<option value="${escape(key.id)}">${escape(key.name)} · ${escape(statuses[key.status])} · ${escape(key.id.slice(-8))}</option>`).join('');
      if (states.has(selected)) filter.value = selected;
      keysPanel.innerHTML = config.keys.length ? config.keys.map(key => `<article class="doc-line muse-key">
        <div class="row between muse-actions"><h3>${escape(key.name)}</h3><span class="muted small">${escape(statuses[key.status])}</span></div>
        <p class="small">Hết hạn ${escape(date(key.expiresAt))} · Dùng lần cuối ${escape(date(key.lastUsedAt))}</p>
        <details><summary>Quyền đã cấp (${key.scopes.length})</summary><ul>${key.scopes.map(id => '<li>' + escape(id) + '</li>').join('')}</ul></details>
        <div class="row muse-actions"><button type="button" class="btn small" data-muse="audit" data-id="${escape(key.id)}">Xem nhật ký</button>
        ${key.status === 'revoked' ? '' : `<button type="button" class="btn small" data-muse="rotate" data-id="${escape(key.id)}">Xoay khóa</button>
          <button type="button" class="btn small danger" data-muse="revoke" data-id="${escape(key.id)}">Thu hồi</button>`}</div></article>`).join('')
        : '<p class="muted">Chưa có khóa Muse.</p>';
    } catch (error) {
      keysPanel.innerHTML = `<p role="alert">${escape(error.message)}</p><button type="button" class="btn small" data-muse="refresh">Thử lại</button>`;
    }
  }

  async function loadAudit(append = false) {
    const ticket = ++auditRequest;
    const query = new URLSearchParams({limit: '15'});
    if (filter.value) query.set('keyId', filter.value);
    if (append && cursor) query.set('cursor', cursor);
    const previous = auditPanel.querySelector('[data-muse=more]');
    if (previous) previous.disabled = true;
    if (!append) auditPanel.innerHTML = '<p>Đang tải nhật ký…</p>';
    try {
      const result = await host.api(base + '/audit?' + query);
      if (ticket !== auditRequest) return;
      cursor = result.nextCursor;
      previous?.remove();
      const html = result.items.map(row => `<article class="doc-line muse-event">
        <div class="row between muse-actions"><strong>${escape(row.method)} ${escape(row.endpoint)}</strong><span class="small">${escape(outcomes[row.outcome] || row.outcome)}${row.status ? ' · ' + row.status : ''}</span></div>
        <div class="help-text">${escape(date(row.startedAt))}${row.durationMs == null ? '' : ' · ' + row.durationMs + ' ms'} · ${escape(states.get(row.keyId)?.name || row.keyId || 'Khóa không xác định')}</div>
        ${row.scope || row.target ? '<div class="help-text">' + escape([row.scope, row.target].filter(Boolean).join(' · ')) + '</div>' : ''}
      </article>`).join('');
      if (!append) auditPanel.innerHTML = html || '<p class="muted">Chưa có lượt truy cập.</p>';
      else auditPanel.insertAdjacentHTML('beforeend', html);
      if (cursor) auditPanel.insertAdjacentHTML('beforeend', '<button type="button" class="btn small" data-muse="more">Xem thêm</button>');
    } catch (error) {
      if (ticket !== auditRequest) return;
      if (append && previous) {
        previous.disabled = false;
        host.toast(error.message, true);
      } else auditPanel.innerHTML = `<p role="alert">${escape(error.message)}</p>`;
    }
  }

  function showSecret(secret) {
    host.modal('Sao chép khóa Muse', `<div class="stack">
      <p>Khóa chỉ hiển thị một lần. Hãy sao chép và lưu vào nơi quản lý bí mật của bạn.</p>
      <label for="muse-issued-key">Khóa API</label><input id="muse-issued-key" readonly autocomplete="off" spellcheck="false">
      <p data-muse-copy-status role="status" class="help-text"></p></div>`,
      '<button type="button" class="btn" data-action="close-modal">Đóng</button><button type="button" class="btn primary" id="muse-copy">Sao chép khóa</button>');
    const field = document.querySelector('#muse-issued-key');
    field.value = secret;
    document.querySelector('#muse-copy').addEventListener('click', async () => {
      const status = document.querySelector('[data-muse-copy-status]');
      try {
        await navigator.clipboard.writeText(field.value);
        status.textContent = 'Đã sao chép khóa.';
      } catch {
        field.select();
        status.textContent = 'Hãy sao chép khóa đã được chọn.';
      }
    });
  }

  function keyDialog(action, key) {
    const creating = action === 'create';
    const revoking = action === 'revoke';
    const heading = creating ? 'Tạo khóa Muse' : revoking ? 'Thu hồi khóa Muse' : 'Xoay khóa Muse';
    const expiry = '<label class="field">Hạn dùng<select name="expiresInDays">' + config.expiryDays.map(days =>
      `<option value="${days}" ${days === 30 ? 'selected' : ''}>${days} ngày</option>`).join('') + '</select></label>';
    const createFields = creating ? `<label class="field">Tên khóa<input name="name" maxlength="100" autocomplete="off" required></label>${expiry}
      <fieldset class="muse-scopes"><legend>Quyền truy cập</legend>
      ${config.scopes.map(scope => `<label><input type="checkbox" name="scopes" value="${escape(scope.id)}" ${scope.default ? 'checked' : ''}>
        <span>${escape(scope.label)} <small class="muted">${escape(scope.id)}</small></span></label>`).join('')}</fieldset>` : '';
    const confirm = revoking ? `Khóa <strong>${escape(key?.name)}</strong> sẽ mất quyền ngay khi thu hồi.`
      : `Khóa <strong>${escape(key?.name)}</strong> sẽ hết hiệu lực ngay khi khóa thay thế được tạo. Khóa mới giữ các quyền đã cấp.`;
    host.modal(heading, `<form id="muse-key-form" class="stack">${creating ? createFields : `<p>${confirm}</p>${revoking ? '' : expiry}`}
      <p data-muse-form-error role="alert" class="help-text" hidden></p></form>`,
      `<button type="button" class="btn" data-action="close-modal">Hủy</button>
       <button type="submit" form="muse-key-form" class="btn ${revoking ? 'danger' : 'primary'}">${heading}</button>`, creating);
    const form = document.querySelector('#muse-key-form');
    const submit = document.querySelector('[form=muse-key-form]');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (submit.disabled) return;
      const data = new FormData(form);
      const scopes = data.getAll('scopes');
      const errorBox = form.querySelector('[data-muse-form-error]');
      errorBox.hidden = true;
      if (creating && !scopes.length) {
        errorBox.textContent = 'Chọn ít nhất một quyền.';
        errorBox.hidden = false;
        return;
      }
      submit.disabled = true;
      const body = revoking ? {} : {expiresInDays: Number(data.get('expiresInDays'))};
      if (creating) Object.assign(body, {name: data.get('name'), scopes});
      try {
        const result = await host.api(base + '/keys' + (creating ? '' : '/' + encodeURIComponent(key.id) + '/' + action), {method: 'POST', body});
        if (form.isConnected) {
          if (result.secret) showSecret(result.secret);
          else host.closeModal();
        }
        await loadKeys();
        await loadAudit();
      } catch (error) {
        errorBox.textContent = error.message;
        errorBox.hidden = false;
      } finally {
        submit.disabled = false;
      }
    });
  }

  filter.addEventListener('change', () => void loadAudit());
  panel.addEventListener('click', async event => {
    const button = event.target.closest('button[data-muse]');
    if (!button) return;
    const action = button.dataset.muse;
    if (action === 'refresh') {
      await loadKeys();
      await loadAudit();
    } else if (action === 'more') {
      await loadAudit(true);
    } else if (action === 'audit') {
      filter.value = button.dataset.id;
      filter.closest('section').scrollIntoView({block: 'nearest'});
      filter.focus({preventScroll: true});
      await loadAudit();
    } else if (config) {
      keyDialog(action, states.get(button.dataset.id));
    }
  });
  void loadKeys().then(() => loadAudit());
}
