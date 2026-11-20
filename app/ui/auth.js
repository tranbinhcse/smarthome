// Đăng nhập nhiều cách, khoá bằng sinh trắc học, màn Tài khoản. Token không bao giờ tới đây:
// lệnh `auth` của lõi Rust cất token, chỉ trả phần còn lại của phản hồi.

const PROVIDERS = { zalo: 'Zalo', google: 'Google', apple: 'Apple' };
// Đăng nhập qua Zalo/Google/Apple chờ cấu hình nhà cung cấp (client ID, trang chuyển tiếp): hiện mờ, ghi "sắp có".
const SSO_READY = false;
const isApple = () => /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
const lastId = () => { try { return localStorage.getItem('last-id') || ''; } catch { return ''; } };
const keepId = (id) => { try { localStorage.setItem('last-id', id); } catch {} };
// +84912000222 → 0912 000 222
const phoneText = (p) => (p && /^\+84\d{9}$/.test(p) ? `0${p.slice(3, 6)} ${p.slice(6, 9)} ${p.slice(9)}` : p || '');
const idBody = (id) => (id.includes('@') ? { email: id.trim() } : { phone: id.trim() });

// Gọi một route đăng nhập qua lõi; thành công thì vào danh sách nhà.
async function signIn(path, body, id) {
  const r = await invoke('auth', { path, body });
  if (r.status !== 200) throw new Error(errOf(r));
  if (id) keepId(id);
  S.logged = true;
  S.locked = false;
  S.homes = null;
  go('#/homes');
}

async function busy(btn, fn) {
  btn.disabled = true;
  try {
    await fn();
  } catch (e) {
    if (!/cancel|huỷ/i.test(msgOf(e))) toast(msgOf(e));
  } finally {
    btn.disabled = false;
  }
}

// ---------- màn đăng nhập ----------

function viewLogin(mode = 'phone', phone = '') {
  const otp = mode === 'otp';
  const reg = mode === 'register';
  const tab = mode === 'email' || reg ? 'email' : 'phone';
  const forms = {
    phone: `<label for="phone">Số điện thoại</label>
      <input id="phone" type="tel" autocomplete="tel" inputmode="tel" required placeholder="0912 345 678" value="${esc(lastId().includes('@') ? '' : lastId())}">
      <div class="actions"><button class="primary wide">Gửi mã đăng nhập</button></div>`,
    otp: `<p>Mã 6 số đã gửi tới <b>${esc(phone)}</b>.</p>
      <label for="code">Mã đăng nhập</label>
      <input id="code" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required>
      <div class="actions"><button class="primary wide">Đăng nhập</button></div>
      <p class="row small"><button type="button" class="link" id="resend">Gửi lại mã</button><button type="button" class="link" id="other">Đổi số khác</button></p>`,
    email: `<label for="email">Email</label>
      <input id="email" type="email" autocomplete="email" inputmode="email" required value="${esc(lastId().includes('@') ? lastId() : '')}">
      <label for="pass">Mật khẩu</label>
      <input id="pass" type="password" autocomplete="current-password" required>
      <div class="actions"><button class="primary wide">Đăng nhập</button></div>
      <p class="small"><button type="button" class="link" id="toreg">Tạo tài khoản bằng email</button></p>`,
    register: `<label for="name">Tên hiển thị</label><input id="name" autocomplete="name">
      <label for="email">Email</label><input id="email" type="email" autocomplete="email" inputmode="email" required>
      <label for="pass">Mật khẩu</label><input id="pass" type="password" autocomplete="new-password" required minlength="8">
      <p class="small muted">Ít nhất 8 ký tự.</p>
      <div class="actions"><button class="primary wide">Tạo tài khoản</button></div>
      <p class="small"><button type="button" class="link" id="tologin">Đã có tài khoản? Đăng nhập</button></p>`,
  };
  $app.innerHTML = `
  <section class="auth">
    <img class="brandmark" src="icon.svg" alt="">
    <h1>${reg ? 'Tạo tài khoản' : 'Đăng nhập iNIX'}</h1>
    <p class="muted">Một tài khoản cho mọi ngôi nhà của bạn.</p>
    <div class="tabs" role="tablist"><button role="tab" data-mode="phone" aria-selected="${tab === 'phone'}">Số điện thoại</button><button role="tab" data-mode="email" aria-selected="${tab === 'email'}">Email</button></div>
    <form id="auth">${forms[mode]}</form>
    <div class="alt">
      ${Object.keys(PROVIDERS).filter((p) => p !== 'apple' || isApple()).map((p) => `<button data-oauth="${p}"${SSO_READY ? '' : ' disabled'}>Tiếp tục với ${PROVIDERS[p]}${SSO_READY ? '' : '<span class="soon">sắp có</span>'}</button>`).join('')}
      <button id="passkey">Đăng nhập bằng passkey</button>
    </div>
    <p class="switch small muted">Máy chủ: <button class="link small" id="server">${esc(S.server)}</button></p>
  </section>`;
  const $ = (id) => document.getElementById(id);
  $app.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => viewLogin(b.dataset.mode)));
  if ($('toreg')) $('toreg').onclick = () => viewLogin('register');
  if ($('tologin')) $('tologin').onclick = () => viewLogin('email');
  if ($('other')) $('other').onclick = () => viewLogin('phone');
  if ($('resend')) $('resend').onclick = (ev) => busy(ev.target, async () => {
    const r = await invoke('auth', { path: '/v1/auth/otp/request', body: { phone } });
    if (r.status !== 202) throw new Error(errOf(r));
    toast('Đã gửi mã mới.');
  });
  $('server').onclick = async () => {
    const url = await ask('Địa chỉ máy chủ iNIX', { input: true, value: S.server, ok: 'Lưu' });
    if (!url) return;
    try {
      S.server = (await invoke('set_server', { url })).server;
      viewLogin(mode);
    } catch (e) {
      toast(msgOf(e));
    }
  };
  $('auth').onsubmit = (ev) => {
    ev.preventDefault();
    const btn = ev.target.querySelector('.primary');
    if (btn.disabled) return; // phím Enter khi đang gửi: không gửi lần hai (mã OTP chỉ dùng một lần)
    busy(btn, async () => {
      if (mode === 'phone') {
        const p = $('phone').value.trim();
        const r = await invoke('auth', { path: '/v1/auth/otp/request', body: { phone: p } });
        if (r.status !== 202) throw new Error(errOf(r));
        viewLogin('otp', p);
        $('code').focus();
      } else if (otp) {
        await signIn('/v1/auth/otp/verify', { phone, code: $('code').value.trim() }, phone);
      } else {
        const email = $('email').value.trim();
        const password = $('pass').value;
        if (reg) {
          const r = await invoke('auth', { path: '/v1/auth/register', body: { email, password, name: $('name').value.trim() } });
          if (r.status !== 201) throw new Error(errOf(r));
        }
        await signIn('/v1/auth/login', { email, password }, email);
      }
    });
  };
  $app.querySelectorAll('[data-oauth]').forEach((b) => (b.onclick = () => busy(b, () => oauth(b.dataset.oauth, false))));
  $('passkey').onclick = (ev) => busy(ev.target, async () => {
    const typed = $('phone')?.value || $('email')?.value || (otp ? phone : '');
    const id = typed.trim() || (await ask('Email hoặc số điện thoại của tài khoản', { input: true, value: lastId(), ok: 'Tiếp tục' }));
    if (!id) return;
    const r = await invoke('auth', { path: '/v1/auth/passkey/start', body: idBody(id) });
    if (r.status !== 200) throw new Error(errOf(r));
    const credential = await native.passkeyGet(r.body.options);
    await signIn('/v1/auth/passkey/finish', { ticket: r.body.ticket, credential }, id);
  });
}

// Google, Apple, Zalo: đăng nhập (`link` = false) hoặc gắn vào tài khoản đang đăng nhập.
async function oauth(provider, link) {
  if (provider === 'zalo') {
    const { url, scheme } = await invoke('zalo_begin');
    const callback = await native.authSession(url, scheme);
    const r = await invoke('zalo_finish', { callback, link });
    if (r.status === 401) throw new Error(errOf(r));
    if (![200, 201].includes(r.status)) throw new Error(errOf(r));
    if (!link) {
      S.logged = true;
      S.homes = null;
      go('#/homes');
    }
    return;
  }
  const body = provider === 'google' ? { id_token: await native.googleIdToken() } : await native.appleIdToken();
  if (link) {
    const r = await api('POST', `/v1/me/identities/${provider}`, body);
    if (![200, 201].includes(r.status)) throw new Error(errOf(r));
  } else {
    await signIn(`/v1/auth/oauth/${provider}`, body);
  }
}

// ---------- khoá bằng sinh trắc học ----------

function viewLock() {
  $app.innerHTML = `
  <section class="auth">
    <img class="brandmark" src="icon.svg" alt="">
    <h1>iNIX đang khoá</h1>
    <p class="muted">Mở bằng Face ID hoặc vân tay.</p>
    <div class="actions"><button class="primary wide" id="unlock">Mở khoá</button></div>
    <p class="switch"><button class="link" id="other">Đăng nhập tài khoản khác</button></p>
  </section>`;
  const unlock = document.getElementById('unlock');
  unlock.onclick = () => busy(unlock, async () => {
    await invoke('unlock');
    S.locked = false;
    route();
  });
  document.getElementById('other').onclick = async () => {
    await invoke('logout');
    S.logged = false;
    S.locked = false;
    viewLogin();
  };
  unlock.click();
}

// ---------- tài khoản ----------

async function viewAccount() {
  const [me, ids, keys, s] = await Promise.all([
    api('GET', '/v1/me'),
    api('GET', '/v1/me/identities'),
    api('GET', '/v1/me/passkeys'),
    invoke('session'),
  ]);
  const id = ids.body;
  const linked = (p) => (id.providers || []).find((x) => x.provider === p);
  const providers = Object.keys(PROVIDERS).filter((p) => p !== 'apple' || isApple() || linked(p));
  const dt = (t) => new Date(t * 1000).toLocaleDateString('vi-VN');
  $app.innerHTML = `
  ${bar('Tài khoản', '#/homes')}
  <p class="muted">${esc(me.body.name || id.email || phoneText(id.phone))}</p>
  <h2>Cách đăng nhập</h2>
  <ul class="list">
    <li><div class="grow"><h3>Email</h3><span class="tag">${id.email ? `${esc(id.email)}${id.password ? ' · có mật khẩu' : ''}` : 'Chưa có'}</span></div></li>
    <li><div class="grow"><h3>Số điện thoại</h3><span class="tag">${esc(phoneText(id.phone) || 'Chưa có')}</span></div><button class="link" id="phone">${id.phone ? 'Đổi số' : 'Thêm số'}</button></li>
    ${providers.map((p) => `<li><div class="grow"><h3>${PROVIDERS[p]}</h3><span class="tag">${linked(p) ? `Đã gắn${linked(p).email ? ` · ${esc(linked(p).email)}` : ''}` : 'Chưa gắn'}</span></div>
      ${linked(p) ? `<button class="link danger" data-unlink="${p}">Gỡ</button>` : SSO_READY ? `<button class="link" data-link="${p}">Gắn</button>` : '<span class="soon">sắp có</span>'}</li>`).join('')}
  </ul>
  <h2>Passkey</h2>
  <p class="small muted">Đăng nhập bằng Face ID, vân tay hoặc khoá màn hình thay cho mật khẩu.</p>
  <ul class="list">${(keys.body.passkeys || []).map((k) => `<li><div class="grow"><h3>${esc(k.name || 'Passkey')}</h3><span class="tag">Tạo ${dt(k.created)}${k.last_used ? ` · dùng gần nhất ${dt(k.last_used)}` : ''}</span></div><button class="link danger" data-pkdel="${esc(k.id)}">Xoá</button></li>`).join('') || '<li class="muted">Chưa có passkey.</li>'}</ul>
  <div class="actions"><button id="pkadd">Tạo passkey trên máy này</button></div>
  ${s.biometric_available ? `<h2>Khoá app</h2>
  <label class="check"><input type="checkbox" id="bio" ${s.biometric ? 'checked' : ''}> Mở app bằng Face ID / vân tay</label>` : ''}
  <h2>Phiên đăng nhập</h2>
  <button class="danger" id="out">Đăng xuất</button>`;
  const again = () => viewAccount().catch((e) => toast(msgOf(e)));
  document.getElementById('out').onclick = async () => {
    await invoke('logout');
    S.logged = false;
    go('#/login');
  };
  const phoneBtn = document.getElementById('phone');
  phoneBtn.onclick = () => busy(phoneBtn, async () => {
    const phone = await ask('Số điện thoại mới', { input: true, ok: 'Gửi mã' });
    if (!phone) return;
    const r = await invoke('auth', { path: '/v1/auth/otp/request', body: { phone } });
    if (r.status !== 202) throw new Error(errOf(r));
    const code = await ask(`Nhập mã 6 số vừa gửi tới ${phone}`, { input: true, ok: 'Xác nhận' });
    if (!code) return;
    const v = await api('POST', '/v1/me/phone', { phone, code: code.trim() });
    if (![200, 201, 204].includes(v.status)) throw new Error(errOf(v));
    toast('Đã lưu số điện thoại.');
    again();
  });
  $app.querySelectorAll('[data-link]').forEach((b) => (b.onclick = () => busy(b, async () => {
    await oauth(b.dataset.link, true);
    toast(`Đã gắn ${PROVIDERS[b.dataset.link]}.`);
    again();
  })));
  $app.querySelectorAll('[data-unlink]').forEach((b) => (b.onclick = () => busy(b, async () => {
    if (!(await ask(`Gỡ ${PROVIDERS[b.dataset.unlink]} khỏi tài khoản?`, { ok: 'Gỡ' }))) return;
    const r = await api('DELETE', `/v1/me/identities/${b.dataset.unlink}`);
    if (r.status !== 204) throw new Error(errOf(r));
    again();
  })));
  $app.querySelectorAll('[data-pkdel]').forEach((b) => (b.onclick = () => busy(b, async () => {
    if (!(await ask('Xoá passkey này? Máy đang giữ nó sẽ không dùng nó đăng nhập được nữa.', { ok: 'Xoá' }))) return;
    const r = await api('DELETE', `/v1/me/passkeys/${b.dataset.pkdel}`);
    if (r.status !== 204) throw new Error(errOf(r));
    again();
  })));
  const add = document.getElementById('pkadd');
  add.onclick = () => busy(add, async () => {
    const start = await api('POST', '/v1/me/passkeys/start');
    if (start.status !== 200) throw new Error(errOf(start));
    const credential = await native.passkeyCreate(start.body.options);
    const name = (await ask('Đặt tên cho passkey', { input: true, value: deviceName(), ok: 'Lưu' })) || deviceName();
    const r = await api('POST', '/v1/me/passkeys/finish', { ticket: start.body.ticket, credential, name });
    if (![200, 201].includes(r.status)) throw new Error(errOf(r));
    toast('Đã tạo passkey.');
    again();
  });
  const bio = document.getElementById('bio');
  if (bio) bio.onchange = async () => {
    try {
      await invoke('biometric_set', { on: bio.checked });
      toast(bio.checked ? 'Lần sau mở app sẽ cần Face ID / vân tay.' : 'Đã tắt khoá app.');
    } catch (e) {
      bio.checked = !bio.checked;
      if (!/cancel|huỷ/i.test(msgOf(e))) toast(msgOf(e));
    }
  };
}

const deviceName = () => (/iPad/.test(navigator.userAgent) ? 'iPad' : /iPhone/.test(navigator.userAgent) ? 'iPhone' : /Android/.test(navigator.userAgent) ? 'Điện thoại Android' : 'Máy tính');

// ---------- gọi plugin native ----------

const native = {
  // Android dùng client ID Web (thành `aud` của id_token), iOS dùng client ID iOS.
  async googleIdToken() {
    if (!S.config.google_client_id) throw new Error('bản dựng này chưa cấu hình đăng nhập Google');
    const r = await invoke('plugin:google-auth|sign_in', { payload: { clientId: S.config.google_client_id, scopes: ['openid', 'email', 'profile'] } });
    if (!r?.idToken) throw new Error('Google không trả mã đăng nhập');
    return r.idToken;
  },
  // Apple chỉ gửi tên ở lần đăng nhập đầu, nên chuyển luôn cho máy chủ.
  async appleIdToken() {
    const r = await invoke('plugin:siwa|get_apple_id_credential', { payload: { scope: ['email', 'fullName'] } });
    const name = [r.familyName, r.givenName].filter(Boolean).join(' ');
    return name ? { id_token: r.identityToken, name } : { id_token: r.identityToken };
  },
  authSession(url, scheme) {
    return invoke('plugin:auth-session|start', { authUrl: url, callbackUrlScheme: scheme });
  },
  // Máy chủ (webauthn-rs) gửi {publicKey: …}; plugin nhận phần publicKey, trả JSON WebAuthn chuẩn (base64url).
  passkeyCreate(options) {
    return invoke('plugin:passkey|register', { origin: S.config.rp_origin, options: options.publicKey });
  },
  passkeyGet(options) {
    return invoke('plugin:passkey|authenticate', { origin: S.config.rp_origin, options: options.publicKey });
  },
};
