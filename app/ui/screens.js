// Các màn theo hình mẫu đã duyệt. Phần cần API mới (tự động hoá, an ninh, thời tiết, năng lượng, Tuya)
// gọi đúng route trong bản đề nghị; máy chủ chưa có (404/405) thì hiện "sắp có" thay vì lỗi.

const unsupported = (r) => !r || [404, 405, 501].includes(r.status);
const option = (v, label, cur) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(label)}</option>`;
const vnd = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });

// Ảnh minh hoạ phòng: theo `kind` của phòng, chưa có thì đoán theo tên.
const ROOM_IMGS = ['living', 'bedroom', 'kitchen', 'office', 'garden', 'bathroom'];
function roomKind(r) {
  const k = { dining: 'kitchen', other: 'living' }[r.kind] || r.kind;
  if (ROOM_IMGS.includes(k)) return k;
  const n = String(r.name || '').toLowerCase();
  return /ngủ/.test(n) ? 'bedroom' : /bếp|ăn/.test(n) ? 'kitchen' : /làm việc|văn phòng|đọc|học/.test(n) ? 'office'
    : /vườn|sân|ban công|cổng|hiên/.test(n) ? 'garden' : /tắm|vệ sinh|wc/.test(n) ? 'bathroom' : 'living';
}
const roomImg = (r) => `img/${roomKind(r)}.jpg`;

// Trung bình số đo của các bo đang kết nối.
function envOf(devs) {
  const live = devs.filter((d) => d.online && d.reported);
  const out = {};
  for (const k of ['nhiet_do', 'do_am', 'co2', 'pm25', 'pm10', 'voc', 'nox', 'lux']) {
    const v = live.map((d) => d.reported[k]).filter((x) => typeof x === 'number');
    if (v.length) out[k] = v.reduce((a, b) => a + b, 0) / v.length;
  }
  return out;
}
const deg = (v) => (v == null ? '–' : `${nf.format(Math.round(v * 10) / 10)}°`);

async function loadWeather() {
  if (S.weather !== undefined) return S.weather;
  const r = await api('GET', `/v1/homes/${S.home.id}/weather`).catch(() => null);
  return (S.weather = r?.status === 200 ? r.body : null);
}
async function loadAutos() {
  if (S.autos != null) return S.autos;
  const r = await api('GET', `/v1/homes/${S.home.id}/automations`).catch(() => null);
  return (S.autos = r?.status === 200 ? r.body.automations || [] : false);
}
// Tự động hoá có nhắc tới thiết bị không (ở điều kiện kích hoạt hay việc cần làm).
function mentions(a, key, val) {
  let hit = false;
  JSON.stringify(a, (k, v) => { if (k === key && v === val) hit = true; return v; });
  return hit;
}

// ---------- trang chủ ----------

const CATS = [['all', 'Tất cả', 'rooms'], ['light', 'Chiếu sáng', 'bulb'], ['security', 'An ninh', 'shield'], ['climate', 'Khí hậu', 'snow'],
  ['curtain', 'Rèm cửa', 'curtain'], ['media', 'Giải trí', 'speaker'], ['sensor', 'Cảm biến', 'chip'], ['other', 'Khác', 'plug']];

function greeting() {
  const h = new Date().getHours();
  return h < 11 ? 'Chào buổi sáng' : h < 13 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
}
const myName = () => S.me?.name || (S.me?.email || '').split('@')[0] || phoneText(S.me?.phone) || 'bạn';

async function viewHome() {
  const h = S.home;
  const [scenes, weather] = await Promise.all([S.scenes || loadScenes().catch(() => []), loadWeather()]);
  if (S.home !== h) return;
  const all = items();
  const cats = CATS.filter(([k]) => k === 'all' || ['light', 'security', 'climate'].includes(k) || all.some((i) => i.group === k));
  const cat = cats.some(([k]) => k === S.homeCat) ? S.homeCat : 'all';
  const shown = cat === 'all' ? all.filter((i) => isFav(i.key)) : all.filter((i) => i.group === cat);
  const env = envOf(S.devices);
  const fire = S.devices.filter(smoke);
  const lost = all.filter((i) => !i.online).length;
  const askNotify = isPhone() && pref('notify-ask', '') !== 'done';
  $app.innerHTML = `
  <header class="greet">
    <span class="avatar" aria-hidden="true">${esc(myName().slice(0, 1).toUpperCase())}</span>
    <div class="grow"><span>${greeting()},</span><b>${esc(myName())}</b></div>
    ${liveBadge()}
    <button class="iconbtn" data-go="#/more/security" aria-label="Cảnh báo và an ninh">${I.bell}${fire.length ? '<i class="pip"></i>' : ''}</button>
  </header>
  <button class="homesel" id="homesel" aria-label="Đổi nhà, đang ở ${esc(h.name)}"><h1>${esc(h.name)}</h1>${I.down}</button>
  ${fire.map((d) => `<div class="alarm" data-go="#/dev/${esc(encodeURIComponent(d.id))}">${I.flame} Phát hiện khói: ${esc(devName(d))}${d.room_id ? ` · ${esc(roomName(d.room_id))}` : ''}</div>`).join('')}
  <button class="hero" style="background-image:url(img/home.jpg)" data-go="#/more/env" aria-label="Môi trường trong nhà">
    <div class="txt"><p>Trong nhà${weather ? ` · ngoài trời ${deg(weather.temp)}` : ''}</p>
      <div class="hero-stats"><span>${I.thermo}<b>${deg(env.nhiet_do)}</b></span><span>${I.drop}<b>${env.do_am == null ? '–' : `${nf.format(Math.round(env.do_am))}%`}</b></span><span>${I.wind}<b>${esc({ good: 'Tốt', fair: 'Vừa', bad: 'Kém', '': '–' }[airLevel(env)])}</b></span></div></div>
  </button>
  ${lost ? `<button class="notice" data-go="#/devices/offline">${I.alert}<span>${lost} thiết bị mất kết nối</span>${I.chev}</button>` : ''}
  ${askNotify ? `<div class="panel ask"><span class="lead">${I.bell}</span><div class="grow"><h3>Nhận cảnh báo ngay trên máy</h3><span class="tag">Khói, rò nước, cửa mở khi vắng nhà.</span></div>
    <div class="row"><button class="link" id="nlater">Để sau</button><button class="primary" id="non">Bật</button></div></div>` : ''}
  <div class="cats hscroll" role="tablist">${cats.map(([k, l, ic]) => `<button class="cat" role="tab" aria-selected="${k === cat}" data-cat="${k}">${I[ic]}<span>${l}</span></button>`).join('')}</div>
  <div class="row between"><h2>${cat === 'all' ? 'Thiết bị yêu thích' : esc(cats.find(([k]) => k === cat)[1])}</h2><button class="link" data-go="#/devices">Xem tất cả</button></div>
  ${shown.length ? tiles(shown) : `<p class="empty">${all.length ? (cat === 'all' ? 'Chạm ⋮ trên một thiết bị để thêm vào yêu thích.' : 'Chưa có thiết bị nhóm này.') : 'Nhà chưa có thiết bị.'}
    ${can(MANAGE) ? `<br><button class="link" data-go="#/devices/add">Thêm thiết bị</button>` : ''}</p>`}
  <div class="row between"><h2>Thao tác nhanh</h2><button class="link" data-go="#/auto">Kịch bản</button></div>
  ${scenes.length ? `<div class="quick">${scenes.slice(0, 8).map((sc) => `<button data-quick="${esc(sc.id)}">${icon(sc.icon)}<span>${esc(sc.name)}</span></button>`).join('')}</div>`
    : `<p class="empty">Chưa có kịch bản.${can(MANAGE) ? ' <button class="link" data-go="#/auto/scene/new">Tạo kịch bản</button>' : ''}</p>`}
  ${h.rooms.length ? `<div class="row between"><h2>Phòng</h2><button class="link" data-go="#/rooms">Xem tất cả</button></div>
  <div class="hscroll rooms-strip">${h.rooms.map(roomCard).join('')}</div>` : ''}`;
  document.getElementById('homesel').onclick = pickHome;
  $app.querySelectorAll('[data-cat]').forEach((b) => (b.onclick = () => { haptic('select'); S.homeCat = b.dataset.cat; viewHome(); }));
  $app.querySelectorAll('[data-quick]').forEach((b) => (b.onclick = async () => {
    b.classList.add('ran');
    await runScene(scenes.find((x) => String(x.id) === b.dataset.quick), null, b);
    setTimeout(() => b.classList.remove('ran'), 1200);
  }));
  const non = document.getElementById('non');
  if (non) non.onclick = async () => {
    setPref('notify-ask', 'done');
    const p = await notifyPermission();
    toast(p === 'granted' ? 'Đã bật thông báo cảnh báo.' : 'Có thể bật lại trong Khác → Thông báo.');
    viewHome();
  };
  const nl = document.getElementById('nlater');
  if (nl) nl.onclick = () => { setPref('notify-ask', 'done'); viewHome(); };
}

async function pickHome() {
  const k = await sheet('Nhà của bạn', (S.homes || []).map((x) => ({ key: x.id, label: x.name, icon: 'home', on: x.id === S.home.id }))
    .concat([{ key: 'manage', label: 'Quản lý nhà', icon: 'gear' }]));
  if (k === 'manage') nav('#/more/homes');
  else if (k) switchHome(k);
}

// ---------- phòng ----------

function roomCard(r) {
  const its = items().filter((i) => i.room === r.id);
  const on = its.filter((i) => i.t && isOn(i.t)).length;
  const t = envOf(S.devices.filter((d) => d.room_id === r.id)).nhiet_do;
  return `<button class="room" style="background-image:url(${esc(roomImg(r))})" data-go="#/rooms/${esc(r.id)}">
    <div class="txt"><h3>${esc(r.name)}</h3><span>${its.length} thiết bị${on ? ` · <b class="on">${on} đang bật</b>` : ''}${t != null ? ` · ${deg(t)}` : ''}</span></div></button>`;
}

function viewRooms() {
  const h = S.home;
  const floors = [...new Set(h.rooms.map((r) => r.floor))].sort((a, b) => a - b);
  const loose = items().filter((i) => i.room == null);
  $app.innerHTML = `
  ${bar('Phòng', false, can(MANAGE) ? `<button class="iconbtn accent" data-go="#/rooms/new" aria-label="Thêm phòng">${I.plus}</button>` : '', h.name)}
  ${h.rooms.length ? floors.map((f) => `${floors.length > 1 ? `<h2>Tầng ${esc(f)}</h2>` : ''}<div class="grid">${h.rooms.filter((r) => r.floor === f).map(roomCard).join('')}</div>`).join('')
    : `<p class="empty">Chưa có phòng nào.${can(MANAGE) ? ' <button class="link" data-go="#/rooms/new">Thêm phòng đầu tiên</button>' : ''}</p>`}
  ${loose.length ? `<h2>Chưa xếp phòng</h2>${tiles(loose)}` : ''}`;
}

function viewRoomDetail(id) {
  const rooms = S.home.rooms;
  const i = rooms.findIndex((r) => r.id === id);
  if (i < 0) return nav('#/rooms', { replace: true });
  const r = rooms[i], prev = rooms[i - 1], next = rooms[i + 1];
  const its = items().filter((x) => x.room === id);
  const env = envOf(S.devices.filter((d) => d.room_id === id));
  S.swipe = { left: next && `#/rooms/${next.id}`, right: prev && `#/rooms/${prev.id}` };
  const chip = (ic, v, l) => (v == null ? '' : `<span>${I[ic]}<b>${v}</b><small>${l}</small></span>`);
  $app.innerHTML = `
  <div class="roomhero" style="background-image:url(${esc(roomImg(r))})">
    ${bar(r.name, true, can(MANAGE) ? `<button class="iconbtn" data-go="#/rooms/${id}/edit" aria-label="Sửa phòng">${I.edit}</button>` : '', `Tầng ${r.floor}`)}
    <div class="roomenv">${chip('thermo', env.nhiet_do == null ? null : deg(env.nhiet_do), 'Nhiệt độ')}${chip('drop', env.do_am == null ? null : `${Math.round(env.do_am)}%`, 'Độ ẩm')}${chip('wind', env.co2 == null ? null : nf.format(Math.round(env.co2)), 'CO₂ ppm')}</div>
  </div>
  <div class="pager">${prev ? `<button data-swap="#/rooms/${prev.id}" data-anim="in-right">${I.back} ${esc(prev.name)}</button>` : '<span></span>'}
    <span>${i + 1}/${rooms.length}</span>${next ? `<button data-swap="#/rooms/${next.id}" data-anim="in-left">${esc(next.name)} ${I.chev}</button>` : '<span></span>'}</div>
  ${its.length ? tiles(its) : `<p class="empty">Phòng chưa có thiết bị.${can(MANAGE) ? ' <button class="link" data-go="#/devices/add">Thêm thiết bị</button>' : ''}</p>`}`;
}

// ---------- tất cả thiết bị ----------

function viewDevices(filter) {
  if (filter) S.devFilter = filter;
  const f = S.devFilter || 'all';
  $app.innerHTML = `
  ${bar('Thiết bị', true, can(MANAGE) ? `<button class="iconbtn accent" data-go="#/devices/add" aria-label="Thêm thiết bị">${I.plus}</button>` : '')}
  <label class="search">${I.search}<input type="search" id="q" placeholder="Tìm theo tên hoặc phòng" enterkeyhint="search" autocomplete="off" value="${esc(S.devQuery || '')}" aria-label="Tìm thiết bị"></label>
  <div class="seg" role="tablist">${[['all', 'Tất cả'], ['online', 'Đang kết nối'], ['offline', 'Mất kết nối']].map(([k, l]) => `<button role="tab" aria-selected="${k === f}" data-f="${k}">${l}</button>`).join('')}</div>
  <div id="devlist"></div>`;
  const draw = () => {
    const q = (S.devQuery || '').trim().toLowerCase();
    const list = items().filter((i) => (f === 'all' || (f === 'online') === i.online) && (!q || `${i.name} ${roomName(i.room)}`.toLowerCase().includes(q)));
    document.getElementById('devlist').innerHTML = list.length ? GROUPS.map(([g, l, ic]) => {
      const rows = list.filter((i) => i.group === g);
      return rows.length ? `<h2>${I[ic]} ${l} <span class="tag">${rows.length}</span></h2><ul class="list">${rows.map((i) => `
        <li class="go" data-go="${esc(i.href)}"><span class="lead${i.online ? '' : ' off'}">${I[i.icon]}</span>
        <div class="grow"><h3>${esc(i.name)}</h3><span class="tag">${esc(roomName(i.room))} · <span ${i.t ? `data-ts="${i.t.id}"` : ''}>${esc(i.t ? thingStatus(i.t) : boardStatus(i.d))}</span></span></div>
        ${i.t ? toggleOf(i.t) : ''}<span class="chev">${I.chev}</span></li>`).join('')}</ul>` : '';
    }).join('') : `<p class="empty">${q ? 'Không thấy thiết bị nào khớp.' : f === 'offline' ? 'Mọi thiết bị đều đang kết nối.' : 'Chưa có thiết bị.'}</p>`;
  };
  draw();
  document.getElementById('q').oninput = (e) => { S.devQuery = e.target.value; draw(); };
  $app.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { haptic('select'); S.devFilter = b.dataset.f; viewDevices(); }));
}

// ---------- thêm thiết bị ----------

function viewAdd() {
  if (!can(MANAGE)) { toast('Chỉ chủ nhà, quản trị hoặc thợ lắp được thêm thiết bị.'); return nav('#/', { replace: true }); }
  const mode = S.addMode || 'auto';
  const groups = GROUPS.filter(([g]) => g !== 'sensor');
  $app.innerHTML = `
  ${bar('Thêm thiết bị', true)}
  <div class="seg" role="tablist"><button role="tab" aria-selected="${mode === 'auto'}" data-mode="auto">Tự động tìm</button><button role="tab" aria-selected="${mode === 'manual'}" data-mode="manual">Thêm thủ công</button></div>
  ${mode === 'auto' ? `
    <div class="radar"><div class="core">${I.bt}</div></div>
    <p class="center" id="scanmsg">Đang tìm thiết bị iNIX quanh đây qua Bluetooth…</p>
    <p class="small muted center">Bật thiết bị và để điện thoại cách thiết bị dưới 2 mét.</p>
    <ul class="list" id="found" hidden></ul>
    <div class="actions stack"><button class="primary wide" data-go="#/devices/add/qr">${I.qr} Quét mã QR trên nhãn</button><button class="wide" id="rescan">${I.bt} Tìm lại</button></div>`
  : `
    <h2>Thiết bị iNIX</h2>
    <div class="kinds"><button data-go="#/devices/add/qr">${I.chip}<span>Bộ cảm biến iNIX</span><small>Quét mã QR</small></button></div>
    ${groups.map(([g, l]) => `<h2>${l}</h2><div class="kinds">${Object.entries(KINDS).filter(([, k]) => k.group === g).map(([key, k]) => `<button data-kind="${key}" class="${S.support.things ? '' : 'soon-off'}">${I[k.icon]}<span>${k.label}</span></button>`).join('')}</div>`).join('')}
    <h2>Kết nối khác</h2>
    <ul class="list"><li class="go" data-kind="camera"><span class="lead">${I.cam}</span><div class="grow"><h3>Camera IP</h3><span class="tag">Nhập địa chỉ camera trong mạng nhà</span></div><span class="chev">${I.chev}</span></li>
      <li class="go" data-go="#/more/tuya"><span class="lead">${I.link}</span><div class="grow"><h3>Tuya / Smart Life</h3><span class="tag">Đưa thiết bị từ app Smart Life sang iNIX</span></div><span class="chev">${I.chev}</span></li></ul>`}`;
  $app.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => { haptic('select'); S.addMode = b.dataset.mode; viewAdd(); }));
  $app.querySelectorAll('[data-kind]').forEach((b) => (b.onclick = () => {
    if (!S.support.things) return toast(`Thêm ${KINDS[b.dataset.kind].label.toLowerCase()} sẽ có khi máy chủ hỗ trợ.`);
    nav(`#/devices/add/${b.dataset.kind}`);
  }));
  if (mode === 'auto') {
    document.getElementById('rescan').onclick = bleScan;
    bleScan();
  }
}

async function bleScan() {
  const here = location.hash;
  const msg = document.getElementById('scanmsg');
  const box = document.getElementById('found');
  msg.textContent = 'Đang tìm thiết bị iNIX quanh đây qua Bluetooth…';
  document.querySelector('.radar')?.classList.remove('idle');
  let list;
  try {
    list = await invoke('ble_scan');
  } catch (e) {
    if (location.hash !== here) return;
    msg.textContent = `Không tìm được: ${msgOf(e)}`;
    document.querySelector('.radar')?.classList.add('idle');
    return;
  }
  if (location.hash !== here || !document.getElementById('found')) return;
  document.querySelector('.radar')?.classList.add('idle');
  const mine = (name) => S.devices.find((d) => `iNIX-${d.id.slice(-4)}` === name);
  msg.textContent = list.length ? `Thấy ${list.length} thiết bị.` : 'Chưa thấy thiết bị nào. Kiểm tra thiết bị đã bật, rồi tìm lại hoặc quét mã QR.';
  if (list.length) haptic('success');
  box.hidden = !list.length;
  box.innerHTML = list.map(({ name, rssi }) => {
    const d = mine(name);
    return `<li class="go" ${d ? `data-go="#/dev/${esc(encodeURIComponent(d.id))}"` : 'data-go="#/devices/add/qr"'}><span class="lead">${I.chip}</span>
      <div class="grow"><h3>${esc(d ? devName(d) : name)}</h3><span class="tag">${d ? 'Đã có trong nhà' : 'Thiết bị mới · quét mã QR để thêm'} · sóng ${rssi > -65 ? 'mạnh' : rssi > -80 ? 'khá' : 'yếu'}</span></div><span class="chev">${I.chev}</span></li>`;
  }).join('');
}

// Ba bước: Quét mã → Kết nối (nạp Wi-Fi qua Bluetooth rồi nhận vào nhà) → Cấu hình (tên, phòng).
function stepper(n) {
  return `<div class="stepper">${['Quét mã', 'Kết nối', 'Cấu hình'].map((l, i) => `<div class="${i + 1 < n ? 'done' : i + 1 === n ? 'now' : ''}"><i>${i + 1 < n ? I.check : i + 1}</i>${l}</div>`).join('')}</div>`;
}

function viewAddQR() {
  if (!can(MANAGE)) return nav('#/', { replace: true });
  const A = (S.add ||= { step: 1 });
  const h = S.home;
  const $ = (id) => document.getElementById(id);
  if (A.step === 1) {
    $app.innerHTML = `${bar('Thêm bộ cảm biến', true)}${stepper(1)}
    <div class="panel center"><div class="qrbox">${I.qr}</div><h3>Quét mã QR trên nhãn</h3><p class="small muted">Nhãn dán ở mặt sau thiết bị hoặc trên hộp.</p>
      ${isPhone() && T.barcodeScanner ? `<button class="primary wide" id="scan">${I.qr} Mở máy ảnh</button>` : ''}</div>
    <details class="panel" ${isPhone() ? '' : 'open'}><summary>Nhập mã bằng tay</summary>
      <form id="manual"><label for="cid">Mã thiết bị</label><input id="cid" required autocapitalize="none" autocomplete="off" spellcheck="false" placeholder="ix…" pattern="[iI][xX][a-zA-Z0-9]{12}" value="${esc(A.id || '')}">
      <label for="ccode">Mã trên nhãn</label><input id="ccode" required autocapitalize="none" autocomplete="off" spellcheck="false" minlength="10" maxlength="10" value="${esc(A.code || '')}">
      <label for="ctransfer">Mã nhận từ chủ cũ (nếu mua lại)</label><input id="ctransfer" autocapitalize="none" autocomplete="off" spellcheck="false" minlength="10" maxlength="10" value="${esc(A.transfer || '')}">
      <div class="actions"><button class="primary wide">Tiếp tục</button></div></form></details>`;
    const fill = (text) => {
      const l = parseLabel(text);
      if (!l) { haptic('error'); return toast('Mã QR này không phải nhãn thiết bị iNIX.'); }
      haptic('success');
      Object.assign(A, { id: l.id, code: l.code, step: 2 });
      viewAddQR();
    };
    if ($('scan')) $('scan').onclick = async () => {
      try { const text = await scanQR(); if (text) fill(text); } catch (e) { toast(`Không quét được: ${msgOf(e)}`); }
    };
    $('cid').addEventListener('paste', (ev) => {
      const text = ev.clipboardData.getData('text');
      if (parseLabel(text)) { ev.preventDefault(); fill(text); }
    });
    $('manual').onsubmit = (ev) => {
      ev.preventDefault();
      Object.assign(A, { id: $('cid').value.trim().toLowerCase(), code: $('ccode').value.trim().toLowerCase(), transfer: $('ctransfer').value.trim().toLowerCase(), step: 2 });
      viewAddQR();
    };
    return;
  }
  if (A.step === 2) {
    $app.innerHTML = `${bar('Thêm bộ cảm biến', true)}${stepper(2)}
    <form class="panel" id="wifi"><div class="row"><span class="lead">${I.wifi}</span><div class="grow"><h3>Wi-Fi cho thiết bị</h3><span class="tag">Thiết bị ${esc(A.id)}</span></div></div>
      <label for="ssid">Tên mạng Wi-Fi (2,4 GHz)</label><input id="ssid" autocomplete="off" autocapitalize="none" required value="${esc(pref('ssid', ''))}">
      <label for="wpass">Mật khẩu Wi-Fi</label><div class="pass"><input id="wpass" type="password" autocomplete="off"><button type="button" class="link" id="eye" aria-label="Hiện mật khẩu">${I.eye}</button></div>
      <ol class="progress-steps" id="prog" hidden><li data-p="ble">Tìm thiết bị qua Bluetooth</li><li data-p="wifi">Gửi Wi-Fi cho thiết bị</li><li data-p="claim">Thêm vào ${esc(h.name)}</li></ol>
      <p class="result" data-result></p>
      <div class="actions"><button class="primary wide">Kết nối</button></div>
      <p class="center"><button type="button" class="link small" id="skip">Thiết bị đã có Wi-Fi, bỏ qua bước này</button></p></form>`;
    $('eye').onclick = () => { $('wpass').type = $('wpass').type === 'password' ? 'text' : 'password'; };
    const run = async (withWifi) => {
      const out = $app.querySelector('[data-result]');
      const btn = $app.querySelector('#wifi .primary');
      const mark = (p, st) => $app.querySelector(`[data-p="${p}"]`)?.setAttribute('class', st);
      btn.disabled = true;
      $('prog').hidden = false;
      say(out, '');
      try {
        if (withWifi) {
          setPref('ssid', $('ssid').value.trim());
          mark('ble', 'now');
          await invoke('ble_provision', { device: A.id, setupCode: A.code, ssid: $('ssid').value.trim(), password: $('wpass').value });
          mark('ble', 'done'); mark('wifi', 'done');
        } else { mark('ble', 'skip'); mark('wifi', 'skip'); }
        mark('claim', 'now');
        const r = await api('POST', `/v1/homes/${h.id}/devices/claim`, { device_id: A.id, claim_code: A.transfer || A.code, name: '', room_id: null });
        if (r.status !== 201) throw new Error(errOf(r));
        mark('claim', 'done');
        await ensureHome(h.id, true);
        invoke('keys_sync', { home: h.id }).catch(() => {});
        haptic('success');
        A.step = 3;
        viewAddQR();
      } catch (e) {
        haptic('error');
        $app.querySelectorAll('.progress-steps .now').forEach((li) => (li.className = 'fail'));
        say(out, msgOf(e), 'err');
        btn.disabled = false;
      }
    };
    $('wifi').onsubmit = (ev) => { ev.preventDefault(); run(true); };
    $('skip').onclick = () => run(false);
    return;
  }
  const d = findDev(A.id);
  if (A.step === 3 && d) {
    $app.innerHTML = `${bar('Thêm bộ cảm biến', true)}${stepper(3)}
    <form class="panel" id="conf"><label for="cname">Tên thiết bị</label><input id="cname" maxlength="64" placeholder="${esc(MODELS[d.model] || 'Thiết bị')}" value="${esc(d.name || '')}">
      <label>Phòng</label><div class="chips" id="rooms">${h.rooms.map((r) => `<button type="button" class="chip" aria-pressed="false" data-room="${r.id}">${esc(r.name)}</button>`).join('')}</div>
      <label class="check" style="margin-top:14px"><input type="checkbox" id="cfav" checked> Thêm vào yêu thích</label>
      <div class="actions"><button class="primary wide">Hoàn tất</button></div></form>`;
    let room = null;
    $app.querySelectorAll('[data-room]').forEach((b) => (b.onclick = () => {
      haptic('select');
      room = room === Number(b.dataset.room) ? null : Number(b.dataset.room);
      $app.querySelectorAll('[data-room]').forEach((x) => x.setAttribute('aria-pressed', Number(x.dataset.room) === room));
    }));
    $('conf').onsubmit = async (ev) => {
      ev.preventDefault();
      const name = $('cname').value.trim();
      const r = await api('PATCH', `/v1/homes/${h.id}/devices/${encodeURIComponent(d.id)}`, { name, room_id: room });
      if (r.status !== 204) return toast(errOf(r));
      if ($('cfav').checked) setFav(`d:${d.id}`, true);
      await ensureHome(h.id, true);
      A.step = 4;
      A.room = room;
      viewAddQR();
    };
    return;
  }
  // Xong.
  const done = findDev(A.id);
  $app.innerHTML = `${bar('Thêm bộ cảm biến', true)}
  <div class="center"><div class="okmark">${I.check}</div><h1>Đã thêm thiết bị</h1>
  <p class="muted">${esc(done ? devName(done) : A.id)}${A.room ? ` · ${esc(roomName(A.room))}` : ''}</p></div>
  <div class="actions stack"><button class="primary wide" id="open">Xem thiết bị</button><button class="wide" id="more_">Thêm thiết bị khác</button></div>`;
  $('open').onclick = () => { S.add = null; nav(`#/dev/${encodeURIComponent(A.id)}`, { replace: true }); };
  $('more_').onclick = () => { S.add = null; nav('#/devices/add', { replace: true }); };
}

// Thêm thiết bị trong nhà (đèn, rèm, camera IP…): POST …/things.
function viewAddThing(kind) {
  const k = KINDS[kind];
  if (!k || !can(MANAGE)) return nav('#/devices/add', { replace: true });
  const cam = kind === 'camera';
  $app.innerHTML = `${bar(`Thêm ${k.label.toLowerCase()}`, true)}
  <div class="devhead"><div class="pic">${I[k.icon]}</div></div>
  <form class="panel" id="thing">
    <label for="tname">Tên</label><input id="tname" required maxlength="64" placeholder="Ví dụ: ${esc(k.label)} phòng khách">
    <label for="troom">Phòng</label>${roomSelect('troom', null)}
    ${cam ? `<label for="curl">Địa chỉ luồng (RTSP) hoặc IP camera</label><input id="curl" required autocapitalize="none" autocomplete="off" spellcheck="false" placeholder="rtsp://192.168.1.20:554/stream1">
      <div class="row"><div class="grow"><label for="cuser">Tài khoản</label><input id="cuser" autocapitalize="none" autocomplete="off"></div><div class="grow"><label for="cpass">Mật khẩu</label><input id="cpass" type="password" autocomplete="off"></div></div>
      <label for="cbrand">Hãng</label><select id="cbrand">${['Hikvision', 'Dahua', 'Imou', 'Ezviz', 'TP-Link Tapo', 'Khác'].map((b) => option(b, b, '')).join('')}</select>
      <p class="small muted">Mật khẩu camera được máy chủ lưu mã hoá.</p>`
    : S.devices.length ? `<label for="tvia">Điều khiển qua bo (hồng ngoại, RF)</label><select id="tvia"><option value="">Thiết bị tự nối mạng</option>${S.devices.map((d) => option(d.id, devName(d), '')).join('')}</select>` : ''}
    <div class="actions"><button class="primary wide">Thêm vào ${esc(S.home.name)}</button></div><p class="result" data-result></p>
  </form>`;
  document.getElementById('thing').onsubmit = async (ev) => {
    ev.preventDefault();
    const v = (id) => document.getElementById(id)?.value.trim();
    const body = { kind, name: v('tname'), room_id: v('troom') ? Number(v('troom')) : null };
    if (cam) Object.assign(body, { url: v('curl'), user: v('cuser'), password: document.getElementById('cpass').value, brand: v('cbrand') });
    else if (v('tvia')) body.via_device = v('tvia');
    const r = await api('POST', `/v1/homes/${S.home.id}/things`, body).catch((e) => ({ status: 0, body: { error: msgOf(e) } }));
    if (unsupported(r)) return say($app.querySelector('[data-result]'), 'Máy chủ chưa hỗ trợ thêm loại thiết bị này.', 'err');
    if (![200, 201].includes(r.status)) return say($app.querySelector('[data-result]'), errOf(r), 'err');
    await ensureHome(S.home.id, true);
    haptic('success');
    toast(`Đã thêm ${body.name}.`);
    nav(`#/thing/${r.body.id}`, { replace: true });
  };
}

// ---------- tự động ----------

const DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const EVENTS = { motion: 'có chuyển động', open: 'cửa mở', smoke: 'có khói', leak: 'rò nước' };
function daysText(days = []) {
  const s = [...days].sort().join();
  return !days.length || days.length === 7 ? 'Hằng ngày' : s === '1,2,3,4,5' ? 'T2–T6' : s === '6,7' ? 'Cuối tuần' : [...days].sort().map((d) => DAYS[d - 1]).join(', ');
}
const srcName = (x) => (x.thing != null ? findThing(x.thing)?.name || 'Thiết bị đã xoá' : x.device ? nameOf(x.device) : '');
function autoText(a) {
  const t = a.trigger || {};
  const R = READINGS[t.key];
  let s = t.type === 'time' ? `${t.at} · ${daysText(t.days)}`
    : t.type === 'sensor' ? `Khi ${R?.label || t.key} ${t.op === '<' ? 'dưới' : 'trên'} ${nf.format(t.value)}${R?.unit ? ` ${R.unit}` : ''} · ${srcName(t)}`
    : `Khi ${EVENTS[t.event] || t.event} · ${srcName(t)}`;
  const w = (a.conditions || []).find((c) => c.type === 'time_between');
  if (w) s += ` · ${w.from}–${w.to}`;
  return s;
}

const autoList = (list, empty) => (list.length ? `<ul class="list">${list.map((a) => `
  <li class="go" data-go="#/auto/rule/${esc(a.id)}"><span class="lead">${I[a.trigger?.type === 'time' ? 'clock' : a.trigger?.type === 'event' ? 'shield' : 'auto']}</span>
  <div class="grow"><h3>${esc(a.name)}</h3><span class="tag">${esc(autoText(a))}</span></div>
  <button class="switch" role="switch" aria-checked="${!!a.enabled}" data-en="${esc(a.id)}" ${can(MANAGE) ? '' : 'disabled'} aria-label="Bật ${esc(a.name)}"></button></li>`).join('')}</ul>`
  : `<p class="empty">${empty}</p>`);

function bindAutos(autos) {
  $app.querySelectorAll('[data-en]').forEach((b) => (b.onclick = async () => {
    const a = autos.find((x) => String(x.id) === b.dataset.en);
    const on = !a.enabled;
    b.setAttribute('aria-checked', on);
    haptic('select');
    const r = await api('PATCH', `/v1/homes/${S.home.id}/automations/${a.id}`, { enabled: on });
    if (![200, 204].includes(r.status)) { b.setAttribute('aria-checked', !on); return toast(errOf(r)); }
    a.enabled = on;
  }));
}

// Mẫu hiện khi máy chủ chưa có tự động hoá: cho thấy sẽ dùng thế nào.
const soonAuto = () => `<div class="panel soonbox"><p><b>Tự động hoá sắp có.</b> Khi máy chủ cập nhật, bạn tạo được những việc như:</p>
  <ul class="list">${[['clock', 'Tưới vườn', '06:00 · Hằng ngày'], ['motion', 'Đèn lối đi', 'Khi có chuyển động · 18:00–06:00'], ['thermo', 'Máy lạnh phòng ngủ', 'Khi nhiệt độ trên 30 °C'],
    ['drop', 'Cảnh báo rò nước', 'Khi rò nước · gửi thông báo'], ['wind', 'Thông gió', 'Khi CO₂ trên 1000 ppm']].map(([ic, n, t]) => `<li><span class="lead">${I[ic]}</span><div class="grow"><h3>${n}</h3><span class="tag">${t}</span></div><span class="soon">sắp có</span></li>`).join('')}</ul></div>`;

async function viewAuto(tab) {
  const tabs = [['scenes', 'Kịch bản'], ['schedule', 'Lịch'], ['rules', 'Điều kiện']];
  const i = Math.max(0, tabs.findIndex((x) => x[0] === tab));
  const href = (k) => (k === 'scenes' ? '#/auto' : `#/auto/${k}`);
  const plus = { scenes: '#/auto/scene/new', schedule: '#/auto/rule/new/time', rules: '#/auto/rule/new/sensor' }[tabs[i][0]];
  const head = `${bar('Tự động', false, can(MANAGE) ? `<button class="iconbtn accent" data-go="${plus}" aria-label="Thêm">${I.plus}</button>` : '')}
  <div class="seg" role="tablist">${tabs.map(([k, l], j) => `<button role="tab" aria-selected="${j === i}" data-swap="${href(k)}" data-anim="${j > i ? 'in-left' : 'in-right'}">${l}</button>`).join('')}</div>`;
  const swipe = { left: tabs[i + 1] ? href(tabs[i + 1][0]) : '#/more', right: tabs[i - 1] ? href(tabs[i - 1][0]) : '#/rooms' };
  if (i === 0) {
    const scenes = S.scenes || (await loadScenes());
    const draw = (cat) => { $app.innerHTML = head + scenesBody(scenes, cat); bindScenes(scenes, draw); };
    draw('');
  } else {
    const autos = await loadAutos();
    const list = autos ? autos.filter((a) => (a.trigger?.type === 'time') === (i === 1)) : [];
    $app.innerHTML = head + (autos === false ? soonAuto() : autoList(list, i === 1 ? 'Chưa có lịch. Ví dụ: 06:00 hằng ngày bật máy bơm tưới vườn.' : 'Chưa có tự động hoá theo cảm biến. Ví dụ: CO₂ trên 1000 ppm thì bật quạt thông gió.'));
    if (autos) bindAutos(autos);
  }
  S.swipe = swipe;
}

// Tab "Lịch" của một thiết bị: tự động hoá có nhắc tới nó.
async function viewSchedule(head, seed, filter) {
  const autos = await loadAutos();
  $app.innerHTML = `${head}${autos === false ? soonAuto() : autoList(autos.filter(filter), 'Chưa có lịch nào cho thiết bị này.')}
  ${autos && can(MANAGE) ? `<div class="actions"><button class="primary wide" id="newrule">${I.plus} Thêm lịch hẹn giờ</button></div>` : ''}`;
  if (autos) bindAutos(autos);
  const b = document.getElementById('newrule');
  if (b) b.onclick = () => { S.ruleSeed = seed; nav('#/auto/rule/new/time'); };
}

const ACTS = [['scene', 'Chạy kịch bản'], ['thing', 'Điều khiển thiết bị'], ['device', 'Lệnh máy lạnh qua bo'], ['notify', 'Gửi thông báo']];
const actType = (a) => (a.scene != null ? 'scene' : a.notify != null ? 'notify' : a.thing != null ? 'thing' : 'device');
const ctlThings = () => S.things.filter((t) => kindOf(t).on || ['curtain', 'door_lock', 'gate'].includes(t.kind));
function setOptions(t) {
  if (!t) return [];
  if (t.kind === 'curtain') return [['{"position":100}', 'Mở'], ['{"position":0}', 'Đóng']];
  if (t.kind === 'door_lock') return [['{"locked":true}', 'Khoá']];
  if (t.kind === 'gate') return [['{"open":false}', 'Đóng']];
  return [['{"on":true}', 'Bật'], ['{"on":false}', 'Tắt']];
}
function actDefault(k) {
  const t = ctlThings()[0];
  return { scene: { scene: S.scenes?.[0]?.id }, thing: { thing: t?.id, set: JSON.parse(setOptions(t)[0]?.[0] || '{}') },
    device: { device: S.devices[0]?.id, do: 'ac', args: { code: 'on' } }, notify: { notify: '' } }[k];
}

async function viewRuleEdit(id, type) {
  if (!can(MANAGE)) return nav('#/auto', { replace: true });
  const autos = await loadAutos();
  if (autos === false) { toast('Tự động hoá sẽ có khi máy chủ hỗ trợ.'); return nav('#/auto/schedule', { replace: true }); }
  if (!S.scenes) await loadScenes().catch(() => {});
  const base = id === 'new' ? null : autos.find((a) => String(a.id) === id);
  if (id !== 'new' && !base) return nav('#/auto', { replace: true });
  const seed = S.ruleSeed || {};
  S.ruleSeed = null;
  const sensors = S.devices;
  const evThings = S.things.filter((t) => ['door_sensor', 'motion_sensor', 'smoke_sensor', 'leak_sensor'].includes(t.kind));
  const defaults = {
    time: () => ({ type: 'time', at: '06:00', days: [1, 2, 3, 4, 5, 6, 7] }),
    sensor: () => ({ type: 'sensor', device: sensors[0]?.id, key: 'co2' in (sensors[0]?.reported || {}) ? 'co2' : 'nhiet_do', op: '>', value: 1000 }),
    event: () => ({ type: 'event', thing: evThings[0]?.id, event: 'motion' }),
  };
  const draft = base ? JSON.parse(JSON.stringify(base)) : {
    name: '', enabled: true,
    trigger: (type === 'sensor' && sensors.length ? defaults.sensor : type === 'sensor' && evThings.length ? defaults.event : defaults.time)(),
    conditions: [],
    actions: seed.thing != null ? [{ thing: seed.thing, set: { on: true } }] : seed.device ? [{ device: seed.device, do: 'ac', args: { code: 'on' } }] : [],
  };
  draft.conditions ||= [];
  draft.actions ||= [];

  function triggerForm(t) {
    if (t.type === 'time') return `<label for="tat">Giờ</label><input type="time" id="tat" value="${esc(t.at)}" required>
      <label>Ngày trong tuần</label><div class="days">${DAYS.map((d, i) => `<button type="button" class="chip" aria-pressed="${(t.days || []).includes(i + 1)}" data-day="${i + 1}">${d}</button>`).join('')}</div>`;
    if (t.type === 'sensor') {
      const d = findDev(t.device) || sensors[0];
      const keys = Object.keys(d?.reported || {}).filter((k) => READINGS[k] && !['rssi', 'uptime', 'khoi'].includes(k));
      return `<label for="tdev">Thiết bị đo</label><select id="tdev">${sensors.map((x) => option(x.id, devName(x), t.device)).join('')}</select>
        <label for="tkey">Số đo</label><select id="tkey">${(keys.length ? keys : ['nhiet_do', 'do_am', 'co2']).map((k) => option(k, READINGS[k].label, t.key)).join('')}</select>
        <div class="row" style="margin-top:10px"><select id="top" aria-label="So sánh">${option('>', 'trên', t.op)}${option('<', 'dưới', t.op)}</select>
        <input id="tval" type="number" inputmode="decimal" step="any" value="${esc(t.value)}" aria-label="Ngưỡng"><span class="muted">${READINGS[t.key]?.unit || ''}</span></div>`;
    }
    return `<label for="tthing">Thiết bị</label><select id="tthing">${evThings.map((x) => option(x.id, x.name, t.thing)).join('')}</select>
      <label for="tev">Sự kiện</label><select id="tev">${Object.entries(EVENTS).map(([k, l]) => option(k, l, t.event)).join('')}</select>`;
  }
  function actionForm(a, i) {
    const k = actType(a);
    const body = k === 'scene' ? `<select data-af="${i}" data-k="scene" aria-label="Kịch bản">${(S.scenes || []).map((sc) => option(sc.id, sc.name, a.scene)).join('')}</select>`
      : k === 'thing' ? `<select data-af="${i}" data-k="thing" aria-label="Thiết bị">${ctlThings().map((x) => option(x.id, x.name, a.thing)).join('')}</select>
          <select data-af="${i}" data-k="set" aria-label="Việc">${setOptions(findThing(a.thing)).map(([v, l]) => option(v, l, JSON.stringify(a.set))).join('')}</select>`
      : k === 'device' ? `<select data-af="${i}" data-k="device" aria-label="Bo">${S.devices.map((d) => option(d.id, devName(d), a.device)).join('')}</select>
          <select data-af="${i}" data-k="code" aria-label="Lệnh máy lạnh">${AC_CODES.map(([c, l]) => option(c, l, a.args?.code)).join('')}</select>`
      : `<input data-af="${i}" data-k="notify" maxlength="120" placeholder="Ví dụ: Phát hiện rò nước ở bếp" value="${esc(a.notify)}" aria-label="Nội dung thông báo">`;
    return `<div class="panel step stack"><div class="row between"><select data-atype="${i}" aria-label="Loại việc">${ACTS.map(([x, l]) => option(x, l, k)).join('')}</select>
      <button type="button" class="link danger" data-adel="${i}">Bỏ</button></div>${body}</div>`;
  }
  function render() {
    const t = draft.trigger;
    const win = draft.conditions.find((c) => c.type === 'time_between');
    $app.innerHTML = `${bar(base ? 'Sửa tự động hoá' : 'Tự động hoá mới', true)}
    <form id="rule" class="stack">
      <div class="panel"><label for="aname">Tên</label><input id="aname" required maxlength="64" placeholder="Ví dụ: Tưới vườn buổi sáng" value="${esc(draft.name)}"></div>
      <h2>Khi</h2>
      <div class="seg" role="tablist">${[['time', 'Theo giờ', true], ['sensor', 'Theo số đo', sensors.length], ['event', 'Theo sự kiện', evThings.length]]
        .map(([k, l, ok]) => `<button type="button" role="tab" aria-selected="${t.type === k}" data-ttype="${k}" ${ok ? '' : 'disabled'}>${l}</button>`).join('')}</div>
      <div class="panel">${triggerForm(t)}</div>
      <h2>Chỉ khi</h2>
      <div class="panel"><label class="check"><input type="checkbox" id="win" ${win ? 'checked' : ''}> Trong khung giờ</label>
        ${win ? `<div class="row" style="margin-top:10px"><input type="time" id="wfrom" value="${esc(win.from)}" aria-label="Từ"><span class="muted">đến</span><input type="time" id="wto" value="${esc(win.to)}" aria-label="Đến"></div>` : ''}</div>
      <h2>Thì</h2>
      ${draft.actions.map(actionForm).join('') || '<p class="small muted">Chưa có việc nào.</p>'}
      <button type="button" id="addact">${I.plus} Thêm việc</button>
      <div class="actions row"><button class="primary">Lưu</button>${base ? '<button type="button" class="danger" id="adel">Xoá</button>' : ''}</div>
    </form>`;
    const $ = (q) => $app.querySelector(q);
    $('#aname').oninput = (e) => (draft.name = e.target.value);
    $app.querySelectorAll('[data-ttype]').forEach((b) => (b.onclick = () => { haptic('select'); draft.trigger = defaults[b.dataset.ttype](); render(); }));
    if ($('#tat')) $('#tat').onchange = (e) => (t.at = e.target.value);
    $app.querySelectorAll('[data-day]').forEach((b) => (b.onclick = () => {
      const d = Number(b.dataset.day);
      t.days = t.days.includes(d) ? t.days.filter((x) => x !== d) : t.days.concat(d);
      b.setAttribute('aria-pressed', t.days.includes(d));
      haptic('select');
    }));
    if ($('#tdev')) $('#tdev').onchange = (e) => { t.device = e.target.value; render(); };
    if ($('#tkey')) $('#tkey').onchange = (e) => { t.key = e.target.value; render(); };
    if ($('#top')) $('#top').onchange = (e) => (t.op = e.target.value);
    if ($('#tval')) $('#tval').onchange = (e) => (t.value = Number(e.target.value));
    if ($('#tthing')) $('#tthing').onchange = (e) => (t.thing = Number(e.target.value));
    if ($('#tev')) $('#tev').onchange = (e) => (t.event = e.target.value);
    $('#win').onchange = (e) => {
      draft.conditions = draft.conditions.filter((c) => c.type !== 'time_between').concat(e.target.checked ? [{ type: 'time_between', from: '18:00', to: '06:00' }] : []);
      render();
    };
    if ($('#wfrom')) $('#wfrom').onchange = (e) => (win.from = e.target.value);
    if ($('#wto')) $('#wto').onchange = (e) => (win.to = e.target.value);
    $app.querySelectorAll('[data-atype]').forEach((s) => (s.onchange = () => { draft.actions[s.dataset.atype] = actDefault(s.value); render(); }));
    $app.querySelectorAll('[data-adel]').forEach((b) => (b.onclick = () => { draft.actions.splice(Number(b.dataset.adel), 1); render(); }));
    $app.querySelectorAll('[data-af]').forEach((el) => (el[el.tagName === 'INPUT' ? 'oninput' : 'onchange'] = () => {
      const a = draft.actions[el.dataset.af];
      const v = el.value;
      if (el.dataset.k === 'scene') a.scene = Number(v);
      else if (el.dataset.k === 'thing') { a.thing = Number(v); a.set = JSON.parse(setOptions(findThing(a.thing))[0][0]); render(); }
      else if (el.dataset.k === 'set') a.set = JSON.parse(v);
      else if (el.dataset.k === 'device') a.device = v;
      else if (el.dataset.k === 'code') a.args = { code: v };
      else a.notify = v;
    }));
    $('#addact').onclick = () => { draft.actions.push(actDefault(S.scenes?.length ? 'scene' : ctlThings().length ? 'thing' : S.devices.length ? 'device' : 'notify')); render(); };
    $('#rule').onsubmit = async (ev) => {
      ev.preventDefault();
      if (draft.trigger.type === 'time' && !draft.trigger.days.length) return toast('Chọn ít nhất một ngày trong tuần.');
      if (!draft.actions.length) return toast('Thêm ít nhất một việc cần làm.');
      if (draft.actions.some((a) => a.notify === '')) return toast('Nhập nội dung thông báo.');
      const body = { name: draft.name.trim(), enabled: draft.enabled !== false, trigger: draft.trigger, conditions: draft.conditions, actions: draft.actions };
      const r = base ? await api('PATCH', `/v1/homes/${S.home.id}/automations/${base.id}`, body) : await api('POST', `/v1/homes/${S.home.id}/automations`, body);
      if (![200, 201, 204].includes(r.status)) return toast(errOf(r));
      S.autos = null;
      haptic('success');
      toast('Đã lưu tự động hoá.');
      back();
    };
    const del = $('#adel');
    if (del) del.onclick = async () => {
      if (!(await ask(`Xoá "${base.name}"?`, { ok: 'Xoá' }))) return;
      const r = await api('DELETE', `/v1/homes/${S.home.id}/automations/${base.id}`);
      if (![200, 204].includes(r.status)) return toast(errOf(r));
      S.autos = null;
      back();
    };
  }
  render();
}

// ---------- năng lượng ----------

const RANGES = [['day', 'Ngày', 'hôm qua'], ['week', 'Tuần', 'tuần trước'], ['month', 'Tháng', 'tháng trước'], ['year', 'Năm', 'năm trước']];
function bars(buckets, range) {
  if (!buckets?.length) return '<p class="empty">Chưa có số liệu trong khoảng này.</p>';
  const W = 600, H = 230, P = { l: 48, r: 6, t: 14, b: 30 };
  const max = Math.max(...buckets.map((b) => b[1]), 0.001);
  const bw = (W - P.l - P.r) / buckets.length;
  const y = (v) => H - P.b - (v / max) * (H - P.t - P.b);
  const lab = (ts) => { const d = new Date(ts * 1000); return range === 'day' ? `${d.getHours()}h` : range === 'week' ? ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][d.getDay()] : range === 'month' ? d.getDate() : `T${d.getMonth() + 1}`; };
  const every = Math.ceil(buckets.length / 8);
  return `<div class="bars"><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Điện năng theo ${range === 'day' ? 'giờ' : range === 'year' ? 'tháng' : 'ngày'}">
    <g class="grid">${[max, max / 2, 0].map((v) => `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${P.l - 8}" y="${y(v) + 6}" text-anchor="end">${nf.format(v)}</text>`).join('')}</g>
    ${buckets.map(([ts, v], i) => `<rect class="bar" x="${(P.l + i * bw + bw * 0.18).toFixed(1)}" y="${y(v).toFixed(1)}" width="${(bw * 0.64).toFixed(1)}" height="${Math.max(H - P.b - y(v), 1).toFixed(1)}" rx="${Math.min(6, bw * 0.3).toFixed(1)}" data-tip="${esc(`${nf.format(v)} kWh · ${lab(ts)}`)}"/>
      ${i % every === 0 ? `<text x="${(P.l + i * bw + bw / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle">${esc(lab(ts))}</text>` : ''}`).join('')}
  </svg><div class="tip" hidden></div></div>`;
}
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-tip]');
  if (!b) return;
  const box = b.closest('.bars');
  box.querySelectorAll('.bar.sel').forEach((x) => x.classList.remove('sel'));
  b.classList.add('sel');
  const tip = box.querySelector('.tip');
  tip.textContent = b.dataset.tip;
  tip.hidden = false;
  haptic('select');
});

async function energyData(range, thing) {
  const r = await api('GET', `/v1/homes/${S.home.id}/energy?range=${range}${thing ? `&thing=${thing}` : ''}`).catch(() => null);
  return unsupported(r) ? false : r.status === 200 ? r.body : null;
}

function kpis(e, range) {
  const total = (e.buckets || []).reduce((a, b) => a + b[1], 0);
  const price = Number(pref('kwh-price', 3000));
  const cost = e.cost_vnd ?? total * price;
  const prev = RANGES.find((x) => x[0] === range)[2];
  const ch = e.change_pct;
  const change = ch == null ? '' : `<small class="${ch <= 0 ? 'down' : 'up'}">${ch <= 0 ? '↓' : '↑'} ${nf.format(Math.abs(ch))}% ${ch <= 0 ? 'ít hơn' : 'nhiều hơn'} ${prev}</small>`;
  return `<div class="kpis"><div class="kpi"><span>Tổng điện năng</span><i>${I.bolt}</i><b>${nf.format(total)} <small>kWh</small></b>${change}</div>
    <button class="kpi" id="price"><span>Tiền điện${e.cost_vnd == null ? ' (ước tính)' : ''}</span><i>₫</i><b>${vnd.format(cost)}</b>${change}</button></div>`;
}

async function viewEnergy() {
  const range = S.energyRange || 'week';
  const head = `${bar('Năng lượng', true, '', S.home.name)}<div class="seg" role="tablist">${RANGES.map(([k, l]) => `<button role="tab" aria-selected="${k === range}" data-range-btn="${k}">${l}</button>`).join('')}</div>`;
  $app.innerHTML = `${head}<p class="muted">Đang tải…</p>`;
  const e = await energyData(range);
  if (e === false) {
    $app.innerHTML = `${head}<div class="devhead"><div class="pic">${I.bolt}</div></div>
    <p class="empty">Theo dõi điện năng sẽ có khi máy chủ hỗ trợ. Cần đồng hồ điện hoặc ổ cắm đo điện trong nhà; app sẽ hiện tổng kWh, tiền điện, thiết bị tốn điện nhất.</p>`;
  } else if (!e) {
    $app.innerHTML = `${head}<p class="empty">Không tải được số liệu điện năng.</p>`;
  } else {
    const total = (e.top || []).reduce((a, b) => a + b.kwh, 0) || 1;
    $app.innerHTML = `${head}${kpis(e, range)}
    <div class="panel"><div class="row between"><h3>Tổng quan</h3>${e.power_w != null ? `<span class="tag">Đang dùng ${nf.format(e.power_w)} W</span>` : ''}</div>${bars(e.buckets, range)}</div>
    ${e.top?.length ? `<h2>Tốn điện nhiều nhất</h2><ul class="list">${e.top.map((x) => {
      const t = findThing(x.thing);
      return `<li ${t ? `class="go" data-go="#/thing/${t.id}"` : ''}><span class="lead">${I[t ? kindOf(t).icon : 'bolt']}</span><div class="grow"><div class="row between"><h3>${esc(t?.name || x.name || 'Thiết bị')}</h3><span class="tag">${nf.format(x.kwh)} kWh · ${Math.round((x.kwh / total) * 100)}%</span></div>
        <div class="meter"><i style="width:${Math.round((x.kwh / total) * 100)}%"></i></div></div>${t ? `<span class="chev">${I.chev}</span>` : ''}</li>`;
    }).join('')}</ul>` : ''}`;
  }
  $app.querySelectorAll('[data-range-btn]').forEach((b) => (b.onclick = () => { haptic('select'); S.energyRange = b.dataset.rangeBtn; viewEnergy(); }));
  const p = document.getElementById('price');
  if (p) p.onclick = async () => {
    const v = await ask('Giá điện trung bình (đồng/kWh) để ước tính tiền điện', { input: true, value: pref('kwh-price', '3000'), ok: 'Lưu' });
    if (v && Number(v) > 0) { setPref('kwh-price', String(Number(v))); viewEnergy(); }
  };
}

async function viewUsage(head, t) {
  $app.innerHTML = `${head}<p class="muted">Đang tải…</p>`;
  const e = await energyData('week', t.id);
  $app.innerHTML = e === false || !e
    ? `${head}<p class="empty">${e === false ? 'Thống kê điện năng của thiết bị sẽ có khi máy chủ hỗ trợ.' : 'Không tải được số liệu.'}</p>`
    : `${head}${kpis(e, 'week')}<div class="panel">${bars(e.buckets, 'week')}</div>`;
}

// ---------- môi trường ----------

function gauge(frac, big, small) {
  const f = Math.max(0, Math.min(1, frac));
  return `<div class="gauge"><svg viewBox="0 0 230 140" aria-hidden="true"><path class="g-track" d="M20 125 A95 95 0 0 1 210 125" pathLength="100"/>
    <path class="g-val" d="M20 125 A95 95 0 0 1 210 125" pathLength="100" stroke-dasharray="${(f * 100).toFixed(1)} 100"/>
    <text x="115" y="104" text-anchor="middle" font-size="38" font-weight="600">${esc(big)}</text><text x="115" y="128" text-anchor="middle" font-size="14" class="g-sub">${esc(small)}</text></svg></div>`;
}

async function viewEnv() {
  const env = envOf(S.devices);
  const weather = await loadWeather();
  const lvl = airLevel(env);
  const main = env.pm25 != null ? ['pm25', env.pm25] : env.co2 != null ? ['co2', env.co2] : null;
  const firstWith = (k) => S.devices.find((d) => d.online && d.reported?.[k] != null);
  $app.innerHTML = `${bar('Môi trường', true, liveBadge(), S.home.name)}
  <div class="panel center ${lvl}">${main ? gauge(main[1] / READINGS[main[0]].max, nf.format(Math.round(main[1])), `${READINGS[main[0]].label} ${READINGS[main[0]].unit}`) : gauge(0, '–', 'Chưa có số đo')}
    <h2 style="margin:0">${esc(airWord(env))}</h2><p class="small muted">Trung bình các bộ cảm biến đang kết nối.</p></div>
  ${weather ? `<div class="panel row outdoor"><span class="lead">${I.sun}</span><div class="grow"><h3>Ngoài trời ${deg(weather.temp)}</h3><span class="tag">Độ ẩm ${nf.format(weather.humidity)}%${weather.pm25 != null ? ` · PM2.5 ${nf.format(weather.pm25)}` : ''}${weather.aqi != null ? ` · AQI ${nf.format(weather.aqi)}` : ''}</span></div></div>` : ''}
  <h2>Trong nhà</h2>
  <div class="readings">${Object.keys(env).map((k) => {
    const d = firstWith(k), lv = level(k, env[k]);
    return `<${d && can(HISTORY) ? `button data-go="#/dev/${esc(encodeURIComponent(d.id))}/h/${k}"` : 'div'} class="reading"><div class="k">${lv ? `<span class="lv ${lv}"></span>` : ''}${esc(READINGS[k].label)}</div>
      <div class="v">${nf.format(Math.round(env[k] * 10) / 10)}<small>${READINGS[k].unit}</small></div></${d && can(HISTORY) ? 'button' : 'div'}>`;
  }).join('') || '<p class="muted">Chưa có số đo.</p>'}</div>
  ${S.home.rooms.length ? `<h2>Theo phòng</h2><ul class="list">${S.home.rooms.map((r) => {
    const e = envOf(S.devices.filter((d) => d.room_id === r.id));
    if (!Object.keys(e).length) return '';
    return `<li class="go" data-go="#/rooms/${r.id}"><span class="lv ${airLevel(e)}"></span><div class="grow"><h3>${esc(r.name)}</h3>
      <span class="tag">${[e.nhiet_do != null && deg(e.nhiet_do), e.do_am != null && `${Math.round(e.do_am)}%`, e.co2 != null && `CO₂ ${nf.format(Math.round(e.co2))}`].filter(Boolean).join(' · ')}</span></div><span class="chev">${I.chev}</span></li>`;
  }).join('')}</ul>` : ''}`;
}

// ---------- an ninh ----------

async function viewSecurity() {
  const r = await api('GET', `/v1/homes/${S.home.id}/security`).catch(() => null);
  const sec = r?.status === 200 ? r.body : null;
  const locks = S.things.filter((t) => ['door_lock', 'gate'].includes(t.kind));
  const cams = S.things.filter((t) => t.kind === 'camera');
  const sensors = S.things.filter((t) => ['door_sensor', 'motion_sensor', 'smoke_sensor', 'leak_sensor'].includes(t.kind));
  const row = (i) => `<li class="go" data-go="${esc(i.href)}"><span class="lead${i.online ? '' : ' off'}">${I[i.icon]}</span><div class="grow"><h3>${esc(i.name)}</h3>
    <span class="tag">${esc(roomName(i.room))} · <span ${i.t ? `data-ts="${i.t.id}"` : ''}>${esc(i.t ? thingStatus(i.t) : smoke(i.d) ? 'Phát hiện khói' : i.d.online ? 'Không có khói' : offline(i.d))}</span></span></div>${i.t ? toggleOf(i.t) : ''}<span class="chev">${I.chev}</span></li>`;
  $app.innerHTML = `${bar('An ninh', true, '', S.home.name)}
  <div class="stage${sec?.armed ? ' on' : ''}"><button class="bigbtn" id="arm" ${sec && can(HISTORY) ? '' : 'disabled'} aria-label="${sec?.armed ? 'Tắt' : 'Bật'} chế độ an ninh">${I.shield}</button>
    <p><b>${sec ? (sec.armed ? 'Đang bật an ninh' : 'Đã tắt an ninh') : 'Chế độ an ninh sắp có'}</b></p>
    <p class="small muted">${sec ? (sec.armed ? 'Cửa mở, chuyển động sẽ báo ngay về máy.' : 'Chạm để bật khi ra khỏi nhà.') : 'Khi máy chủ hỗ trợ, bật một chạm khi ra khỏi nhà; cửa mở hay có chuyển động sẽ báo ngay.'}</p></div>
  ${locks.length ? `<h2>Khoá và cổng</h2><ul class="list">${locks.map((t) => row(itemOf(t))).join('')}</ul>` : ''}
  ${cams.length ? `<h2>Camera</h2><div class="grid">${cams.map((t) => `<button class="camcard" data-go="#/thing/${t.id}">${I.cam}<span>${esc(t.name)}</span><small>${esc(roomName(t.room_id))}</small></button>`).join('')}</div>` : ''}
  <h2>Cảm biến</h2><ul class="list">${sensors.map((t) => row(itemOf(t))).concat(S.devices.map((d) => row(itemOfDev(d)))).join('') || '<li class="muted">Chưa có cảm biến.</li>'}</ul>
  ${sec?.recent?.length ? `<h2>Gần đây</h2><ul class="list">${sec.recent.map((e) => `<li><span class="lead">${I[{ motion: 'motion', open: 'door', smoke: 'flame', leak: 'drop' }[e.event] || 'bell']}</span>
    <div class="grow"><h3>${esc(srcName(e))}: ${esc(EVENTS[e.event] || e.event)}</h3><span class="tag">${esc(ago(e.ts))}</span></div></li>`).join('')}</ul>` : ''}`;
  const arm = document.getElementById('arm');
  arm.onclick = async () => {
    const on = !sec.armed;
    if (!on && !(await confirmUser('Tắt chế độ an ninh'))) return;
    const p = await api('POST', `/v1/homes/${S.home.id}/security`, { armed: on });
    if (![200, 204].includes(p.status)) return toast(errOf(p));
    haptic('success');
    toast(on ? 'Đã bật an ninh.' : 'Đã tắt an ninh.');
    viewSecurity();
  };
}

// ---------- khác ----------

function viewMore() {
  const me = S.me || {};
  const li = (href, ic, title, sub = '', extra = '') => `<li class="go" data-go="${href}"><span class="lead">${I[ic]}</span><div class="grow"><h3>${title}</h3>${sub ? `<span class="tag">${sub}</span>` : ''}</div>${extra}<span class="chev">${I.chev}</span></li>`;
  $app.innerHTML = `${bar('Khác', false)}
  <button class="profile panel" data-go="#/account"><span class="avatar big">${esc(myName().slice(0, 1).toUpperCase())}</span>
    <div class="grow"><h3>${esc(me.name || myName())}</h3><span class="tag">${esc(me.email || phoneText(me.phone) || 'Tài khoản')}</span></div>${I.chev}</button>
  <h2>Nhà</h2><ul class="list">
    ${li('#/more/homes', 'home', 'Nhà của tôi', esc(`${S.home.name} · ${ROLES[S.home.role] || S.home.role}`))}
    ${can(PEOPLE) ? li('#/more/members', 'users', 'Thành viên', `${(S.home.members || []).length} người`) : ''}
    ${li('#/devices', 'chip', 'Tất cả thiết bị', `${items().length} thiết bị`)}
    ${li('#/rooms', 'rooms', 'Phòng', `${S.home.rooms.length} phòng`)}</ul>
  <h2>Theo dõi</h2><ul class="list">
    ${li('#/more/env', 'wind', 'Môi trường', esc(airWord(envOf(S.devices))))}
    ${li('#/more/security', 'shield', 'An ninh & Camera')}
    ${li('#/more/energy', 'bolt', 'Năng lượng')}</ul>
  <h2>Cài đặt</h2><ul class="list">
    ${li('#/more/theme', 'palette', 'Giao diện', `${(ACCENTS.find((a) => a[0] === pref('accent', ACCENTS[0][0])) || ['', 'Tuỳ chọn'])[1]} · ${MODES.find((m) => m[0] === pref('mode', 'dark'))[1]}`, `<span class="swatch mini" style="background:${esc(pref('accent', ACCENTS[0][0]))}"></span>`)}
    ${li('#/more/notify', 'bell', 'Thông báo')}
    ${li('#/more/tuya', 'link', 'Tuya / Smart Life', 'Đưa thiết bị từ app khác sang')}
    <li class="go" id="server"><span class="lead">${I.server}</span><div class="grow"><h3>Máy chủ</h3><span class="tag">${esc(S.server)}</span></div><span class="chev">${I.chev}</span></li></ul>
  <div class="actions"><button class="danger wide" id="out">${I.logout} Đăng xuất</button></div>
  <p class="small muted center" style="margin-top:16px">iNIX 0.1.0</p>`;
  document.getElementById('out').onclick = signOut;
  document.getElementById('server').onclick = async () => {
    const url = await ask('Địa chỉ máy chủ iNIX. Đổi máy chủ sẽ đăng xuất.', { input: true, value: S.server, ok: 'Lưu' });
    if (!url || url === S.server) return;
    try {
      await invoke('logout');
      S.server = (await invoke('set_server', { url })).server;
      Object.assign(S, { logged: false, home: null, homes: null, me: null });
      stopEvents();
      nav('#/login', { replace: true });
    } catch (e) { toast(msgOf(e)); }
  };
}

async function viewHomes() {
  const r = await api('GET', '/v1/homes');
  S.homes = cleanHomes(r.body?.homes);
  $app.innerHTML = `${bar('Nhà của tôi', true)}
  <ul class="list">${S.homes.map((x) => `<li class="go" data-home="${x.id}"><span class="lead">${I.home}</span><div class="grow"><h3>${esc(x.name)}</h3><span class="tag">${ROLES[x.role] || esc(x.role)}</span></div>${x.id === S.home.id ? `<span class="accent-ico">${I.check}</span>` : ''}</li>`).join('')}</ul>
  <h2>Tạo nhà mới</h2>
  <form id="newhome" class="row"><input id="hname" placeholder="Ví dụ: Nhà Đà Lạt" required aria-label="Tên nhà"><button class="primary" style="flex:0 0 auto">Tạo nhà</button></form>
  <p class="small muted" style="margin-top:12px">Được mời vào nhà khác? Chủ nhà thêm email hoặc số điện thoại của bạn là nhà hiện ở đây.</p>`;
  $app.querySelectorAll('[data-home]').forEach((li) => (li.onclick = () => switchHome(Number(li.dataset.home))));
  document.getElementById('newhome').onsubmit = (ev) => { ev.preventDefault(); createHome(document.getElementById('hname').value.trim()); };
}

async function createHome(name) {
  const r = await api('POST', '/v1/homes', { name });
  if (r.status !== 201) return toast(errOf(r));
  S.homes = null;
  haptic('success');
  stopEvents();
  setPref('home', r.body.id);
  S.home = null;
  nav('#/', { replace: true });
}

function viewWelcome() {
  $app.innerHTML = `<div class="hero tall" style="background-image:url(img/home.jpg)"><div class="txt"><h1>Chào mừng tới iNIX</h1><p>Tạo nhà đầu tiên để thêm phòng và thiết bị.</p></div></div>
  <form id="newhome" class="panel" style="margin-top:16px"><label for="hname">Tên nhà</label><input id="hname" placeholder="Ví dụ: Nhà phố Quận 7" required>
    <div class="actions"><button class="primary wide">Tạo nhà</button></div></form>
  <p class="small muted center" style="margin-top:14px">Được mời vào nhà người khác? Nhờ chủ nhà thêm email hoặc số điện thoại của bạn, rồi kéo xuống để tải lại.</p>
  <p class="center"><button class="link" id="out">Đăng xuất</button></p>`;
  document.getElementById('newhome').onsubmit = (ev) => { ev.preventDefault(); createHome(document.getElementById('hname').value.trim()); };
  document.getElementById('out').onclick = signOut;
}

function viewTheme() {
  const accent = pref('accent', ACCENTS[0][0]), mode = pref('mode', 'dark');
  $app.innerHTML = `${bar('Giao diện', true)}
  <h2>Màu chủ đạo</h2>
  <div class="swatches">${ACCENTS.map(([c, l]) => `<button class="swatch" style="background:${c}" aria-pressed="${c === accent}" aria-label="${l}" data-accent="${c}"></button>`).join('')}
    <label class="swatch custom" aria-label="Màu khác">${I.plus}<input type="color" id="custom" value="${esc(accent)}"></label></div>
  <h2>Chế độ</h2>
  <div class="seg" role="tablist">${MODES.map(([k, l]) => `<button role="tab" aria-selected="${k === mode}" data-mode="${k}">${l}</button>`).join('')}</div>
  <h2>Xem trước</h2>
  <div class="tiles"><div class="tile on"><div class="tile-head"><div><h3>Đèn trần</h3><span>Phòng khách</span></div></div><div class="tile-art"><span class="glow">${I.bulb}</span></div><div class="tile-foot"><span>Đang bật · 80%</span><span class="switch" aria-checked="true"></span></div></div>
    <div class="tile"><div class="tile-head"><div><h3>Máy lạnh</h3><span>Phòng ngủ</span></div></div><div class="tile-art">${ring(26, '°', 'Làm mát', 0.7)}</div><div class="tile-foot"><span>26°C · Làm mát</span><span class="switch" aria-checked="false"></span></div></div></div>`;
  const pick = (c) => { setPref('accent', c); applyTheme(); haptic('select'); viewTheme(); };
  $app.querySelectorAll('[data-accent]').forEach((b) => (b.onclick = () => pick(b.dataset.accent)));
  document.getElementById('custom').onchange = (e) => pick(e.target.value);
  $app.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => { setPref('mode', b.dataset.mode); applyTheme(); haptic('select'); viewTheme(); }));
}

async function viewNotify() {
  const granted = await invoke('plugin:notification|is_permission_granted').catch(() => null);
  $app.innerHTML = `${bar('Thông báo', true)}
  <div class="panel row"><span class="lead">${I.bell}</span><div class="grow"><h3>Thông báo của máy</h3><span class="tag">${granted ? 'Đã cho phép' : granted === false ? 'Chưa cho phép' : 'Máy này không hỗ trợ'}</span></div>
    ${granted === false ? '<button class="primary" id="allow">Cho phép</button>' : ''}</div>
  <h2>Cảnh báo</h2>
  <ul class="list">${ALERTS.map(([k, l]) => `<li><div class="grow"><h3>${l}</h3></div><button class="switch" role="switch" aria-checked="${alertOn(k)}" data-alert="${k}" aria-label="${l}"></button></li>`).join('')}</ul>
  <p class="small muted" style="margin-top:12px">Khi app đang mở hoặc vừa ẩn, cảnh báo hiện ngay kèm rung. Nhận cảnh báo cả khi đã tắt hẳn app cần máy chủ gửi thông báo đẩy (sắp có).</p>`;
  const allow = document.getElementById('allow');
  if (allow) allow.onclick = async () => { await notifyPermission(); viewNotify(); };
  $app.querySelectorAll('[data-alert]').forEach((b) => (b.onclick = () => {
    const on = !alertOn(b.dataset.alert);
    setPref(`alert:${b.dataset.alert}`, on ? '1' : '0');
    b.setAttribute('aria-checked', on);
    haptic('select');
  }));
}

// Tuya / Smart Life (đề nghị mục 7): liên kết tài khoản, chọn thiết bị để đưa vào nhà.
async function viewTuya() {
  const r = await api('GET', '/v1/me/tuya/devices').catch(() => null);
  const head = bar('Tuya / Smart Life', true);
  if (unsupported(r)) {
    $app.innerHTML = `${head}<div class="devhead"><div class="pic">${I.link}</div></div>
    <p class="empty">Đưa thiết bị đang dùng app Smart Life hoặc Tuya sang iNIX sẽ có khi máy chủ hỗ trợ. Bạn chỉ cần đăng nhập Smart Life một lần, chọn thiết bị, iNIX tự xếp vào phòng.</p>
    <button class="primary wide" disabled>Liên kết tài khoản Smart Life</button>`;
    return;
  }
  const list = r.status === 200 ? r.body.devices || r.body || [] : [];
  $app.innerHTML = `${head}
  ${r.status === 200 ? `<p class="muted">Chọn thiết bị muốn đưa vào ${esc(S.home.name)}.</p>
    <ul class="list">${list.map((d) => `<li><span class="lead">${I[KINDS[d.kind]?.icon || 'plug']}</span><div class="grow"><h3>${esc(d.name)}</h3><span class="tag">${esc(KINDS[d.kind]?.label || d.kind)}${d.room_hint ? ` · ${esc(d.room_hint)}` : ''}</span></div>
      ${d.imported ? '<span class="tag">Đã thêm</span>' : `<input type="checkbox" class="pick" data-tuya="${esc(d.id)}" checked aria-label="Chọn ${esc(d.name)}">`}</li>`).join('') || '<li class="muted">Tài khoản chưa có thiết bị.</li>'}</ul>
    <div class="actions"><button class="primary wide" id="import">Thêm thiết bị đã chọn</button></div>`
    : '<button class="primary wide" id="link">Liên kết tài khoản Smart Life</button>'}`;
  const link = document.getElementById('link');
  if (link) link.onclick = async () => {
    const p = await api('POST', '/v1/me/tuya/link');
    if (p.status !== 200 || !p.body?.url) return toast(errOf(p));
    try { await native.authSession(p.body.url, 'inix'); } catch (e) { if (!/cancel|huỷ/i.test(msgOf(e))) toast(msgOf(e)); }
    viewTuya();
  };
  const imp = document.getElementById('import');
  if (imp) imp.onclick = async () => {
    const ids = [...$app.querySelectorAll('[data-tuya]:checked')].map((x) => x.dataset.tuya);
    if (!ids.length) return toast('Chọn ít nhất một thiết bị.');
    const p = await api('POST', `/v1/homes/${S.home.id}/tuya/import`, { ids });
    if (![200, 201].includes(p.status)) return toast(errOf(p));
    await ensureHome(S.home.id, true);
    haptic('success');
    toast(`Đã thêm ${ids.length} thiết bị.`);
    nav('#/devices', { replace: true });
  };
}
