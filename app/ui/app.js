// Giao diện app iNIX. Mọi lời gọi mạng đi qua lõi Rust (token và khoá Bluetooth không ở đây).
const T = window.__TAURI__;
const invoke = (cmd, args) => T.core.invoke(cmd, args);
const $app = document.getElementById('app');
const $toast = document.getElementById('toast');

// ---------- từ vựng ----------

const MODELS = { sensor: 'Bộ cảm biến đa chức năng', full: 'Bộ cảm biến kèm loa' };
const ROLES = { owner: 'Chủ nhà', admin: 'Quản trị', member: 'Thành viên', guest: 'Khách', installer: 'Thợ lắp' };
const MANAGE = ['owner', 'admin', 'installer'];
const PEOPLE = ['owner', 'admin'];
const HISTORY = ['owner', 'admin', 'member'];

// Khoá số đo (PROTOCOL.md mục 4.1): nhãn, đơn vị, ngưỡng tốt/vừa (trên ngưỡng vừa là kém).
const READINGS = {
  co2: { label: 'CO₂', unit: 'ppm', lv: [800, 1200], max: 2000 },
  nhiet_do: { label: 'Nhiệt độ', unit: '°C' },
  do_am: { label: 'Độ ẩm', unit: '%' },
  pm25: { label: 'Bụi mịn PM2.5', unit: 'µg/m³', lv: [12, 35], max: 75 },
  pm10: { label: 'Bụi PM10', unit: 'µg/m³', lv: [50, 100], max: 200 },
  pm1: { label: 'Bụi PM1', unit: 'µg/m³', lv: [10, 25], max: 50 },
  voc: { label: 'Chỉ số khí hữu cơ (VOC)', unit: '', lv: [150, 250], max: 500 },
  nox: { label: 'Chỉ số khí NOx', unit: '', lv: [20, 150], max: 500 },
  lux: { label: 'Ánh sáng', unit: 'lx' },
  khoi: { label: 'Khói', unit: '' },
  rssi: { label: 'Sóng Wi-Fi', unit: 'dBm' },
  uptime: { label: 'Đã chạy', unit: '' },
};
const ORDER = Object.keys(READINGS);
const ROOM_KINDS = { living: 'Phòng khách', bedroom: 'Phòng ngủ', kitchen: 'Bếp', dining: 'Phòng ăn', office: 'Phòng làm việc', garden: 'Sân vườn, ban công', bathroom: 'Phòng tắm', other: 'Khác' };

const AC_MODES = [['mode_cool', 'Làm mát'], ['mode_heat', 'Sưởi'], ['mode_dry', 'Hút ẩm'], ['mode_fan', 'Quạt'], ['mode_auto', 'Tự động']];
const AC_FANS = [['fan_1', 'Gió 1'], ['fan_2', 'Gió 2'], ['fan_3', 'Gió 3'], ['fan_auto', 'Gió tự động']];
const AC_EXTRA = [['swing', 'Đảo gió'], ['sleep', 'Ngủ'], ['turbo', 'Làm lạnh nhanh']];
const AC_CODES = [['on', 'Bật'], ['off', 'Tắt']]
  .concat(Array.from({ length: 15 }, (_, i) => [`temp_${i + 16}`, `${i + 16}°C`]), AC_MODES, AC_FANS, AC_EXTRA);
const acLabel = (c) => (AC_CODES.find(([k]) => k === c) || [c, c ?? '–'])[1];
// Trạng thái bo báo lại sau lệnh (không phải số đo): lệnh máy lạnh gần nhất, âm lượng loa.
const STATE_KEYS = ['may_lanh', 'am_luong'];

// ---------- trạng thái ----------

const S = {
  config: {}, // từ lệnh session: máy chủ, client ID Google, origin passkey
  logged: false,
  locked: false,
  server: '',
  homes: null,
  home: null, // chi tiết nhà: {id, name, role, rooms, members}
  devices: [], // /state
  stream: 'off', // open | lost | off
  acks: new Map(), // lệnh id → ack đã tới qua SSE
  waiters: new Map(), // lệnh id → hàm chờ ack
  ir: {}, // thiết bị → mã hồng ngoại đã lưu
  scenes: null, // kịch bản của nhà đang mở
  learning: null, // {device, until}
  temp: 24,
  support: {}, // route máy chủ đã có: things…
  things: [], // thiết bị trong nhà (đèn, rèm, khoá…), [] khi máy chủ chưa hỗ trợ
  autos: null, // tự động hoá; false = máy chủ chưa hỗ trợ
  weather: undefined, // thời tiết ngoài trời; null = chưa hỗ trợ
  me: null,
  swipe: null, // {left, right}: trang đích khi vuốt
  homeCat: 'all',
};

// ---------- tiện ích ----------

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nf = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
const go = (hash) => nav(hash);
// Dữ liệu máy chủ được chèn vào thuộc tính HTML (data-go, data-tile…): id phải là số nguyên, mã bo chỉ chữ và số.
const idNum = (v) => (v != null && v !== '' && Number.isSafeInteger(Number(v)) ? Number(v) : null);
const DEV_ID = /^[a-z0-9]{1,32}$/i;
const cleanHomes = (list) => (list || []).map((h) => ({ ...h, id: idNum(h.id) })).filter((h) => h.id != null);
const can = (roles) => S.home && roles.includes(S.home.role);

// Hộp thoại tự dựng: hộp thoại gốc của trình duyệt không hiện trên WKWebView của iOS.
function ask(message, { input = false, value = '', ok = 'Đồng ý' } = {}) {
  return new Promise((resolve) => {
    const box = document.createElement('div');
    box.className = 'modal';
    box.innerHTML = `<form class="sheet" role="dialog" aria-modal="true"><p></p>${input ? '<input>' : ''}<div class="row"><button type="button" data-no>Huỷ</button><button class="primary">${esc(ok)}</button></div></form>`;
    box.querySelector('p').textContent = message;
    const field = box.querySelector('input');
    if (field) field.value = value;
    const done = (v) => { box.remove(); resolve(v); };
    box.querySelector('[data-no]').onclick = () => done(input ? null : false);
    box.querySelector('form').onsubmit = (e) => { e.preventDefault(); done(input ? field.value : true); };
    document.body.append(box);
    (field || box.querySelector('.primary')).focus();
  });
}

let toastTimer;
function toast(msg) {
  $toast.textContent = msg;
  $toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($toast.hidden = true), 4500);
}

// Gọi API qua lõi; trả {status, body}. Phiên hết hạn thì về màn đăng nhập.
async function api(method, path, body) {
  const r = await invoke('api', { method, path, body: body ?? null });
  if (r.status === 401) {
    S.logged = false;
    go('#/login');
    throw new Error('Phiên đăng nhập đã hết, hãy đăng nhập lại.');
  }
  return r;
}
const errOf = (r) => r.body?.error || `Máy chủ báo lỗi ${r.status}.`;
const msgOf = (e) => (typeof e === 'string' ? e : e?.message || JSON.stringify(e));

function fmt(key, v) {
  if (v === undefined || v === null) return '–';
  if (key === 'may_lanh') return esc(acLabel(String(v)));
  if (key === 'am_luong') return `${nf.format(v)}%`;
  if (key === 'khoi') return v === true || v >= 0.5 ? 'Có khói' : 'Bình thường';
  if (key === 'uptime') {
    const h = Math.floor(v / 3600);
    return h >= 24 ? `${Math.floor(h / 24)} ngày` : h >= 1 ? `${h} giờ` : `${Math.floor(v / 60)} phút`;
  }
  return typeof v === 'number' ? nf.format(v) : esc(v);
}

function level(key, v) {
  const lv = READINGS[key]?.lv;
  if (!lv || typeof v !== 'number') return '';
  return v <= lv[0] ? 'good' : v <= lv[1] ? 'fair' : 'bad';
}

const smoke = (d) => d.reported?.khoi === true || d.reported?.khoi >= 0.5;
const devName = (d) => d.name || MODELS[d.model] || 'Thiết bị';
const findDev = (id) => S.devices.find((d) => d.id === id);

const offline = (d) => (d.last_seen ? `Mất kết nối ${ago(d.last_seen)}` : 'Chưa từng kết nối');

function ago(ts) {
  const s = Math.max(0, Date.now() / 1000 - ts);
  if (s < 90) return 'vừa xong';
  if (s < 3600) return `${Math.round(s / 60)} phút trước`;
  if (s < 86400) return `${Math.round(s / 3600)} giờ trước`;
  return `${Math.round(s / 86400)} ngày trước`;
}

// Đầu trang con: nút quay lại (lịch sử), tiêu đề, phần phụ bên phải.
function bar(title, back, extra = '', sub = '') {
  return `<header class="top">${back ? `<button class="back" data-back aria-label="Quay lại">${I.back}</button>` : ''}<h1>${esc(title)}${sub ? `<span class="sub">${esc(sub)}</span>` : ''}</h1>${extra}</header>`;
}

function liveBadge() {
  const t = { open: ['on', 'Trực tiếp'], lost: ['off', 'Đang nối lại'], off: ['', 'Chưa nối'] }[S.stream];
  return `<span class="live" data-live><span class="dot ${t[0]}"></span>${t[1]}</span>`;
}

// ---------- định tuyến ----------

async function ensureHome(id, force) {
  if (!force && S.home?.id === id) return;
  const [h, st, th] = await Promise.all([
    api('GET', `/v1/homes/${id}`),
    api('GET', `/v1/homes/${id}/state`),
    api('GET', `/v1/homes/${id}/things`).catch(() => null),
  ]);
  if (h.status !== 200) {
    S.home = null;
    S.homes = null;
    setPref('home', '');
    throw new Error(h.status === 404 ? 'Bạn không còn là thành viên của nhà này.' : errOf(h));
  }
  const changed = S.home?.id !== id;
  if (changed) Object.assign(S, { scenes: null, autos: null, weather: undefined, notes: null, discover: null, homeCat: 'all' });
  S.home = { ...h.body, rooms: (h.body.rooms || []).map((r) => ({ ...r, id: idNum(r.id), floor: idNum(r.floor) ?? 1, kind: ROOM_KINDS[r.kind] ? r.kind : null })).filter((r) => r.id != null) };
  S.devices = (st.body.devices || []).filter((d) => DEV_ID.test(d.id)).map((d) => ({ ...d, room_id: idNum(d.room_id) }));
  S.support.things = th?.status === 200;
  S.things = (S.support.things ? th.body.things || [] : [])
    .map((t) => ({ ...t, id: idNum(t.id), room_id: idNum(t.room_id), kind: KINDS[t.kind] ? t.kind : 'switch', via_device: DEV_ID.test(t.via_device) ? t.via_device : null }))
    .filter((t) => t.id != null);
  if (changed) {
    S.stream = 'off';
    invoke('events_start', { home: id });
    // Khoá Bluetooth để điều khiển bo khi bo mất mạng; lấy lúc còn mạng.
    invoke('keys_sync', { home: id }).catch(() => {});
  }
}

function stopEvents() {
  if (S.home) invoke('events_stop');
  S.home = null;
  S.stream = 'off';
}

// ---------- phòng ----------

function viewRoom(id) {
  const h = S.home;
  if (!can(MANAGE)) return go('#/rooms');
  const room = id ? h.rooms.find((r) => r.id === id) : null;
  if (id && !room) return go('#/rooms');
  $app.innerHTML = `
  ${bar(room ? 'Sửa phòng' : 'Thêm phòng', true)}
  <form id="room" class="panel">
    <label for="rname">Tên phòng</label><input id="rname" required maxlength="64" placeholder="Ví dụ: Phòng khách" value="${esc(room?.name ?? '')}">
    <label for="rkind">Loại phòng</label><select id="rkind">${Object.entries(ROOM_KINDS).map(([k, l]) => `<option value="${k}"${k === (room?.kind || roomKind({ name: room?.name || '' })) ? ' selected' : ''}>${l}</option>`).join('')}</select>
    <label for="floor">Tầng</label><input id="floor" type="number" value="${esc(room?.floor ?? 1)}" min="-5" max="100" inputmode="numeric">
    <div class="actions row"><button class="primary">${room ? 'Lưu' : 'Thêm phòng'}</button>${room ? '<button type="button" class="danger" id="rdel">Xoá phòng</button>' : ''}</div>
  </form>`;
  const done = async (msg) => {
    await ensureHome(h.id, true);
    toast(msg);
    go(room ? `#/rooms/${room.id}` : '#/rooms');
  };
  document.getElementById('room').onsubmit = async (ev) => {
    ev.preventDefault();
    const body = { name: document.getElementById('rname').value.trim(), floor: Number(document.getElementById('floor').value) || 1, kind: document.getElementById('rkind').value };
    const r = room ? await api('PATCH', `/v1/homes/${h.id}/rooms/${room.id}`, body) : await api('POST', `/v1/homes/${h.id}/rooms`, body);
    if (![201, 204].includes(r.status)) return toast(errOf(r));
    done(room ? 'Đã lưu phòng.' : 'Đã thêm phòng.');
  };
  const del = document.getElementById('rdel');
  if (del) del.onclick = async () => {
    if (!(await ask(`Xoá phòng "${room.name}"? Thiết bị trong phòng chuyển sang "Chưa xếp phòng".`, { ok: 'Xoá phòng' }))) return;
    const r = await api('DELETE', `/v1/homes/${h.id}/rooms/${room.id}`);
    if (r.status !== 204) return toast(errOf(r));
    done('Đã xoá phòng.');
  };
}

// ---------- một thiết bị ----------

function viewDevice(d) {
  const h = S.home;
  const v = d.reported || {};
  const keys = ORDER.filter((k) => v[k] !== undefined).concat(Object.keys(v).filter((k) => !READINGS[k] && !STATE_KEYS.includes(k)));
  const histOk = can(HISTORY);
  const codes = S.ir[d.id] || [];
  if (!S.ir[d.id]) loadIr(d);
  const t = /^temp_(\d+)$/.exec(v.may_lanh || '');
  if (t) S.temp = Number(t[1]);
  const id = esc(d.id);
  $app.innerHTML = `
  ${devHead(d, 'control')}
  <p class="muted small"><span class="dot ${d.online ? 'on' : 'off'}" data-online="${id}"></span>
    ${MODELS[d.model] || ''} · <span data-status="${id}">${d.online ? 'Đang kết nối' : offline(d)}</span></p>
  ${smoke(d) ? '<div class="alarm">Phát hiện khói</div>' : ''}
  <div class="cols"><div>
  ${keys.length
    ? `<div class="readings">${keys.map((k) => {
        const s = READINGS[k] || { label: k, unit: '' };
        const lv = level(k, v[k]);
        const tag = histOk ? 'button' : 'div';
        return `<${tag} class="reading" ${histOk ? `data-go="#/dev/${esc(encodeURIComponent(d.id))}/h/${esc(encodeURIComponent(k))}"` : ''}>
          <div class="k">${lv ? `<span class="lv ${lv}" data-lv="${id}:${esc(k)}"></span>` : ''}${esc(s.label)}</div>
          <div class="v"><span data-r="${id}:${esc(k)}">${fmt(k, v[k])}</span><small>${s.unit}</small></div></${tag}>`;
      }).join('')}</div>
      ${histOk ? '<p class="small muted" style="margin-top:8px">Chạm vào một số đo để xem lịch sử.</p>' : ''}`
    : '<p class="muted">Chưa có số đo.</p>'}

  ${d.online ? '' : `<h2>Bluetooth</h2>
  <div class="panel"><p class="small muted" style="margin-top:0">Thiết bị đang mất kết nối Internet. Ở gần thiết bị thì đọc số đo qua Bluetooth; lệnh điều khiển cũng sẽ được đề nghị gửi qua Bluetooth.</p>
    <button data-bleread>Đọc số đo qua Bluetooth</button><div class="result" data-result></div><div id="blestate"></div></div>`}

  <p class="small muted" style="margin-top:20px">Mã thiết bị ${id}${d.fw ? ` · phiên bản ${esc(d.fw)}` : ''}</p>
  </div><div>

  <h2>Máy lạnh</h2>
  <div class="panel">
    <p class="small muted" style="margin-top:0">Lệnh gần nhất: <b data-r="${id}:may_lanh">${fmt('may_lanh', v.may_lanh)}</b></p>
    <div class="ac"><button data-temp="-1" aria-label="Giảm nhiệt độ">−</button><div class="temp"><span id="temp">${S.temp}</span><small>°C</small></div><button data-temp="1" aria-label="Tăng nhiệt độ">+</button></div>
    <div class="row"><button class="primary" data-cmd="ac" data-code="on">Bật</button><button data-cmd="ac" data-code="off">Tắt</button><button data-cmd="ac" data-code="temp">Đặt ${S.temp}°C</button></div>
    <p class="small muted" style="margin:14px 0 6px">Chế độ</p>
    <div class="chips">${AC_MODES.map(([c, l]) => `<button data-cmd="ac" data-code="${c}">${l}</button>`).join('')}</div>
    <p class="small muted" style="margin:14px 0 6px">Quạt và tiện ích</p>
    <div class="chips">${AC_FANS.concat(AC_EXTRA).map(([c, l]) => `<button data-cmd="ac" data-code="${c}">${l}</button>`).join('')}</div>
    <div class="result" data-result></div>
  </div>

  <h2>Còi báo</h2>
  <div class="panel"><div class="row"><button data-cmd="buzzer" data-on="1">Kêu 5 giây</button><button data-cmd="buzzer" data-on="0">Tắt còi</button></div><div class="result" data-result></div></div>

  ${d.model === 'full' ? `<h2>Âm lượng loa</h2><div class="panel"><p class="small muted" style="margin-top:0">Hiện tại: <b data-r="${id}:am_luong">${fmt('am_luong', v.am_luong)}</b></p>
    <input type="range" min="0" max="100" value="${esc(v.am_luong ?? 50)}" id="vol" aria-label="Âm lượng"><div class="result" data-result></div></div>` : ''}

  <h2>Điều khiển hồng ngoại</h2>
  <div class="panel">
    ${codes.length ? `<ul class="list" style="margin-bottom:12px">${codes.map((c, i) => `<li><div class="grow">${esc(c.name)}</div><button data-ir="${i}">Phát</button>${can(MANAGE) ? `<button class="link danger" data-irdel="${i}" aria-label="Xoá ${esc(c.name)}">Xoá</button>` : ''}</li>`).join('')}</ul>` : `<p class="small muted">${S.ir[d.id] ? 'Chưa có mã nào.' : 'Đang tải mã đã lưu…'}${can(MANAGE) ? ' Bấm "Học mã mới" rồi bấm nút trên điều khiển, hướng vào thiết bị.' : ''}</p>`}
    ${can(MANAGE) ? `<div class="row"><button data-learn>${S.learning?.device === d.id ? 'Đang chờ mã…' : 'Học mã mới'}</button><button data-paste>Dán mã Pronto</button></div>` : ''}
    <div class="result" data-result></div>
  </div>
  </div></div>`;

  const resultIn = (el) => el.closest('.panel').querySelector('[data-result]');
  $app.querySelectorAll('[data-temp]').forEach((b) => (b.onclick = () => {
    S.temp = Math.min(30, Math.max(16, S.temp + Number(b.dataset.temp)));
    document.getElementById('temp').textContent = S.temp;
    $app.querySelector('[data-code="temp"]').textContent = `Đặt ${S.temp}°C`;
  }));
  $app.querySelectorAll('[data-cmd]').forEach((b) => (b.onclick = () => {
    const code = b.dataset.code === 'temp' ? `temp_${S.temp}` : b.dataset.code;
    const args = b.dataset.cmd === 'ac' ? { code } : b.dataset.on === '1' ? { on: true, seconds: 5 } : { on: false };
    command(d, b.dataset.cmd, args, resultIn(b));
  }));
  const vol = document.getElementById('vol');
  if (vol) vol.onchange = () => command(d, 'volume', { level: Number(vol.value) }, resultIn(vol));
  $app.querySelectorAll('[data-ir]').forEach((b) => (b.onclick = () => command(d, 'ir_send', { pronto: codes[b.dataset.ir].pronto }, resultIn(b))));
  $app.querySelectorAll('[data-irdel]').forEach((b) => (b.onclick = async () => {
    const c = codes[b.dataset.irdel];
    if (!(await ask(`Xoá mã "${c.name}"? Mọi thành viên sẽ không thấy mã này nữa.`, { ok: 'Xoá' }))) return;
    const r = await api('DELETE', `/v1/homes/${h.id}/devices/${encodeURIComponent(d.id)}/ir-codes/${encodeURIComponent(c.id)}`);
    if (r.status !== 204) return toast(errOf(r));
    loadIr(d);
  }));
  const learn = $app.querySelector('[data-learn]');
  if (learn) learn.onclick = async (ev) => {
    const out = resultIn(ev.target);
    const ok = await command(d, 'ir_learn', {}, out);
    if (!ok) return;
    S.learning = { device: d.id, until: Date.now() + 30000 };
    ev.target.textContent = 'Đang chờ mã…';
    say(out, 'Hướng điều khiển vào thiết bị và bấm nút cần học (trong 30 giây).');
  };
  const paste = $app.querySelector('[data-paste]');
  if (paste) paste.onclick = async () => {
    const pronto = await ask('Dán mã hồng ngoại dạng Pronto (0000 006D …)', { input: true, ok: 'Tiếp tục' });
    if (pronto && /^[0-9a-f]{4}( [0-9a-f]{4})+$/i.test(pronto.trim())) addIr(d, pronto.trim());
    else if (pronto) toast('Mã Pronto gồm các nhóm 4 chữ số hex, cách nhau bằng dấu cách.');
  };
  const bleRead = $app.querySelector('[data-bleread]');
  if (bleRead) bleRead.onclick = async () => {
    const out = resultIn(bleRead);
    bleRead.disabled = true;
    say(out, 'Đang tìm thiết bị qua Bluetooth…');
    try {
      const r = await invoke('ble_read', { device: d.id });
      const st = r.state || {};
      say(out, 'Đã đọc qua Bluetooth.', 'ok');
      document.getElementById('blestate').innerHTML = `<ul class="list" style="margin-top:10px">${Object.keys(st).map((k) => `<li><div class="grow">${esc(READINGS[k]?.label || k)}</div><b>${fmt(k, st[k])}</b><span class="tag">${READINGS[k]?.unit || ''}</span></li>`).join('')}</ul>`;
    } catch (e) {
      say(out, `Không đọc được qua Bluetooth: ${msgOf(e)}`, 'err');
    } finally {
      bleRead.disabled = false;
    }
  };
}

function say(el, msg, cls = '') {
  if (!el) return toast(msg);
  el.className = `result ${cls}`;
  el.textContent = msg;
}

// Mã hồng ngoại đã học lưu trên máy chủ, dùng chung cho mọi thành viên của nhà.
const onDevice = (d) => location.hash === `#/dev/${encodeURIComponent(d.id)}`;
async function loadIr(d) {
  const r = await api('GET', `/v1/homes/${S.home.id}/devices/${encodeURIComponent(d.id)}/ir-codes`).catch(() => null);
  S.ir[d.id] = r?.status === 200 ? r.body.codes || [] : [];
  if (onDevice(d) && !document.querySelector('.modal')) viewDevice(findDev(d.id) || d);
}
async function addIr(d, pronto) {
  const name = await ask('Đặt tên cho mã này (ví dụ: TV bật/tắt)', { input: true, ok: 'Lưu mã' });
  if (!name) return;
  const r = await api('POST', `/v1/homes/${S.home.id}/devices/${encodeURIComponent(d.id)}/ir-codes`, { name: name.trim(), pronto });
  if (![200, 201].includes(r.status)) return toast(errOf(r));
  toast(`Đã lưu mã "${name.trim()}".`);
  loadIr(d);
}

// Gửi lệnh qua máy chủ, chờ bo xác nhận; bo mất kết nối (409) thì đề nghị gửi qua Bluetooth.
async function command(d, action, args, out) {
  say(out, 'Đang gửi…');
  let r;
  try {
    r = await api('POST', `/v1/homes/${S.home.id}/devices/${encodeURIComponent(d.id)}/commands`, { do: action, args });
  } catch (e) {
    say(out, e.message || String(e), 'err');
    return false;
  }
  if (r.status === 409) {
    say(out, `${devName(d)} đang mất kết nối Internet.`, 'err');
    if (await ask(`${devName(d)} đang mất kết nối Internet. Gửi lệnh qua Bluetooth? Bạn cần ở gần thiết bị.`, { ok: 'Gửi qua Bluetooth' })) {
      say(out, 'Đang tìm thiết bị qua Bluetooth…');
      try {
        const ack = await invoke('ble_command', { device: d.id, action, args });
        say(out, ack.ok ? 'Đã thực hiện qua Bluetooth.' : `Thiết bị báo lỗi: ${ackErr(ack.err)}`, ack.ok ? 'ok' : 'err');
        return !!ack.ok;
      } catch (e) {
        say(out, `Không gửi được qua Bluetooth: ${msgOf(e)}`, 'err');
      }
    }
    return false;
  }
  if (r.status !== 202) {
    say(out, errOf(r), 'err');
    return false;
  }
  const ack = await waitAck(r.body.id);
  if (!ack) {
    say(out, 'Đã gửi, thiết bị chưa xác nhận.', '');
    return true;
  }
  say(out, ack.ok ? 'Đã thực hiện.' : `Thiết bị báo lỗi: ${ackErr(ack.err)}`, ack.ok ? 'ok' : 'err');
  return !!ack.ok;
}

const ackErr = (e) => (e === 'unknown' ? 'thiết bị không hỗ trợ lệnh này' : e || 'không rõ');

function waitAck(id) {
  if (S.acks.has(id)) return Promise.resolve(S.acks.get(id));
  return new Promise((resolve) => {
    const timer = setTimeout(async () => {
      S.waiters.delete(id);
      // Không thấy ack qua luồng sự kiện: hỏi thẳng máy chủ.
      try {
        const r = await api('GET', `/v1/homes/${S.home.id}/commands/${id}`);
        resolve(r.body?.acked ? r.body : null);
      } catch {
        resolve(null);
      }
    }, 8000);
    S.waiters.set(id, (ack) => { clearTimeout(timer); resolve(ack); });
  });
}

async function releaseDevice(d) {
  if (!(await ask(`Gỡ "${devName(d)}" khỏi nhà? Thiết bị sẽ ngắt khỏi nhà và cần mã nhận mới để thêm lại.`, { ok: 'Gỡ thiết bị' }))) return;
  const r = await api('DELETE', `/v1/homes/${S.home.id}/devices/${encodeURIComponent(d.id)}`);
  if (r.status !== 200) return toast(errOf(r));
  await ensureHome(S.home.id, true);
  $app.innerHTML = `${bar('Đã gỡ thiết bị', true)}
  <div class="panel stack"><p>Mã nhận mới của ${esc(d.id)} (chỉ hiện một lần). Ghi lại để giao cho người dùng sau:</p>
  <div class="code">${esc(r.body.claim_code)}</div>
  <div class="row"><button data-copy="${esc(r.body.claim_code)}">${I.copy} Chép mã</button><button class="primary" id="sharecode">${I.share} Gửi mã</button></div></div>`;
  document.getElementById('sharecode').onclick = () => share(`Mã nhận thiết bị iNIX ${d.id}: ${r.body.claim_code}`, 'Mã nhận thiết bị');
}

// ---------- lịch sử ----------

async function viewHistory(d, key, hours = 24) {
  const s = READINGS[key] || { label: key, unit: '' };
  $app.innerHTML = `${bar(s.label, `#/dev/${encodeURIComponent(d.id)}`)}
  <p class="muted">${esc(devName(d))}</p>
  <div class="tabs" role="tablist">${[[24, '24 giờ'], [168, '7 ngày'], [720, '30 ngày']].map(([h, l]) => `<button role="tab" aria-selected="${h === hours}" data-hours="${h}">${l}</button>`).join('')}</div>
  <div class="panel" id="chart"><p class="muted">Đang tải…</p></div>`;
  $app.querySelectorAll('[data-hours]').forEach((b) => (b.onclick = () => viewHistory(d, key, Number(b.dataset.hours))));
  const r = await api('GET', `/v1/homes/${S.home.id}/history?device=${encodeURIComponent(d.id)}&key=${encodeURIComponent(key)}&hours=${hours}`);
  const box = document.getElementById('chart');
  if (!box) return;
  if (r.status !== 200) return (box.innerHTML = `<p class="muted">${esc(errOf(r))}</p>`);
  box.innerHTML = chart(r.body.points || [], key, hours);
}

function chart(points, key, hours) {
  if (points.length < 2) return '<p class="empty">Chưa đủ số liệu trong khoảng này.</p>';
  const W = 600, H = 240, P = { l: 72, r: 12, t: 16, b: 38 };
  const ts = points.map((p) => p[0]), vs = points.map((p) => p[1]);
  let lo = Math.min(...vs), hi = Math.max(...vs);
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const t0 = ts[0], t1 = ts[ts.length - 1];
  const x = (t) => P.l + ((t - t0) / (t1 - t0 || 1)) * (W - P.l - P.r);
  const y = (v) => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join('');
  const area = `${line}L${x(t1).toFixed(1)},${H - P.b}L${x(t0).toFixed(1)},${H - P.b}Z`;
  const tf = new Intl.DateTimeFormat('vi-VN', hours <= 24 ? { hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: '2-digit' });
  const mid = (lo + hi) / 2;
  const avg = vs.reduce((a, b) => a + b, 0) / vs.length;
  const unit = READINGS[key]?.unit || '';
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Biểu đồ ${esc(READINGS[key]?.label || key)}">
    <g class="grid">${[hi, mid, lo].map((v) => `<line x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}"/>`).join('')}</g>
    ${[hi, mid, lo].map((v) => `<text x="${P.l - 8}" y="${y(v) + 7}" text-anchor="end">${nf.format(v)}</text>`).join('')}
    <path class="area" d="${area}"/><path class="line" d="${line}"/>
    <text x="${P.l}" y="${H - 6}">${tf.format(t0 * 1000)}</text><text x="${W - P.r}" y="${H - 6}" text-anchor="end">${tf.format(t1 * 1000)}</text>
  </svg>
  <div class="chartstats"><span>Thấp nhất<b>${nf.format(Math.min(...vs))} ${unit}</b></span><span>Trung bình<b>${nf.format(avg)} ${unit}</b></span><span>Cao nhất<b>${nf.format(Math.max(...vs))} ${unit}</b></span></div>`;
}

// ---------- thành viên ----------

function viewMembers() {
  const h = S.home;
  if (!can(PEOPLE)) return go('#/more');
  const members = h.members || [];
  const roles = ['member', 'guest', 'installer'].concat(h.role === 'owner' ? ['admin'] : []);
  $app.innerHTML = `
  ${bar('Thành viên', true, '', h.name)}
  <h2>Thành viên</h2>
  <ul class="list">${members.map((m) => `<li><div class="grow"><h3>${esc(m.name || m.email || phoneText(m.phone))}</h3>
    <span class="tag">${ROLES[m.role] || esc(m.role)}${m.name ? ` · ${esc(m.email || phoneText(m.phone))}` : ''}${m.expires ? ` · hết hạn ${new Date(m.expires * 1000).toLocaleDateString('vi-VN')}` : ''}</span></div>
    ${m.role !== 'owner' && !(m.role === 'admin' && h.role !== 'owner') ? `<button class="link danger" data-remove="${esc(m.id)}">Gỡ</button>` : ''}</li>`).join('')}</ul>
  <h2>Mời bằng liên kết</h2>
  <form id="inv" class="panel"><p class="small muted" style="margin-top:0">Gửi liên kết qua Zalo, tin nhắn… Người nhận mở app iNIX, vào Khác → Nhà của tôi → nhập mã. Liên kết dùng một lần, hết hạn sau 7 ngày.</p>
    <div class="row"><select id="irole" aria-label="Vai trò">${roles.map((r) => `<option value="${r}">${ROLES[r]}</option>`).join('')}</select>
    <input id="idays" type="number" min="1" max="365" value="7" inputmode="numeric" aria-label="Số ngày được vào (khách, thợ lắp)" hidden></div>
    <div class="actions"><button class="primary wide">${I.share} Tạo và gửi liên kết mời</button></div></form>
  <h2>Thêm thành viên</h2>
  <form id="add" class="panel">
    <label for="memail">Email hoặc số điện thoại đã có tài khoản iNIX</label><input id="memail" required autocomplete="off">
    <label for="mrole">Vai trò</label><select id="mrole">${roles.map((r) => `<option value="${r}">${ROLES[r]}</option>`).join('')}</select>
    <div id="daysbox" hidden><label for="mdays">Số ngày được vào</label><input id="mdays" type="number" min="1" max="365" value="7" inputmode="numeric"></div>
    <p class="small muted" style="margin-top:10px">Khách và thợ lắp tự hết quyền sau số ngày đã chọn.</p>
    <div class="actions"><button class="primary">Thêm thành viên</button></div>
  </form>`;
  const irole = document.getElementById('irole'), idays = document.getElementById('idays');
  irole.onchange = () => (idays.hidden = !['guest', 'installer'].includes(irole.value));
  document.getElementById('inv').onsubmit = async (ev) => {
    ev.preventDefault();
    const body = { role: irole.value, ...(idays.hidden ? {} : { days: Number(idays.value) }) };
    const r = await api('POST', `/v1/homes/${h.id}/invites`, body);
    if (![200, 201].includes(r.status)) return toast(errOf(r));
    haptic('success');
    await share(`Mời bạn vào nhà "${h.name}" trên app iNIX (${ROLES[body.role]}). Mở liên kết hoặc nhập mã ${r.body.code} trong app: ${r.body.link}`, 'Lời mời iNIX');
  };
  const role = document.getElementById('mrole');
  const days = document.getElementById('daysbox');
  role.onchange = () => (days.hidden = !['guest', 'installer'].includes(role.value));
  document.getElementById('add').onsubmit = async (ev) => {
    ev.preventDefault();
    const body = { ...idBody(document.getElementById('memail').value), role: role.value };
    if (!days.hidden) body.days = Number(document.getElementById('mdays').value);
    const r = await api('POST', `/v1/homes/${h.id}/members`, body);
    if (r.status !== 201) return toast(errOf(r));
    await ensureHome(h.id, true);
    haptic('success');
    viewMembers();
    if (await ask('Đã thêm thành viên. Gửi lời nhắn báo cho người đó (Zalo, tin nhắn…)?', { ok: 'Gửi lời nhắn' })) {
      share(`Mình đã thêm bạn vào nhà "${h.name}" trên app iNIX. Mở app iNIX và đăng nhập bằng ${body.email || body.phone} để điều khiển thiết bị trong nhà.`, 'Lời mời iNIX');
    }
  };
  $app.querySelectorAll('[data-remove]').forEach((b) => (b.onclick = async () => {
    const m = members.find((x) => String(x.id) === b.dataset.remove);
    if (!(await ask(`Gỡ ${m.name || m.email || m.phone} khỏi nhà? Khoá Bluetooth của mọi thiết bị trong nhà sẽ được đổi.`, { ok: 'Gỡ thành viên' }))) return;
    const r = await api('DELETE', `/v1/homes/${h.id}/members/${m.id}`);
    if (r.status !== 204) return toast(errOf(r));
    await ensureHome(h.id, true);
    invoke('keys_sync', { home: h.id }).catch(() => {});
    toast('Đã gỡ thành viên.');
    viewMembers();
  }));
}

// ---------- nhận thiết bị ----------

// Nhãn có QR chứa mã thiết bị và mã nhận: "ix…:mã", "ix… mã", hoặc URL có ?d=…&c=….
function parseLabel(text) {
  const t = String(text || '').trim();
  try {
    const u = new URL(t);
    const id = u.searchParams.get('d') || u.searchParams.get('id');
    const code = u.searchParams.get('c') || u.searchParams.get('code');
    if (id && code) return { id: id.toLowerCase(), code: code.toLowerCase() };
  } catch {}
  const m = t.toLowerCase().match(/(ix[a-z0-9]{12})[^a-z0-9]+([a-z0-9]{10})(?![a-z0-9])/);
  return m ? { id: m[1], code: m[2] } : null;
}

// Camera nằm dưới giao diện (windowed): trang trong suốt, chỉ còn thanh "Huỷ quét".
let scanning = false;
async function scanQR() {
  if ((await T.barcodeScanner.requestPermissions()) !== 'granted') throw new Error('cần cho phép dùng máy ảnh để quét mã QR');
  scanning = true;
  document.documentElement.classList.add('scanning');
  const bar = document.createElement('div');
  bar.className = 'scanbar';
  bar.innerHTML = '<p>Đưa mã QR trên nhãn thiết bị vào khung hình.</p><button class="primary">Huỷ quét</button>';
  bar.querySelector('button').onclick = () => T.barcodeScanner.cancel();
  document.body.append(bar);
  try {
    return (await T.barcodeScanner.scan({ windowed: true, formats: ['QR_CODE'] })).content;
  } catch (e) {
    if (/cancel/i.test(msgOf(e))) return null;
    throw e;
  } finally {
    scanning = false;
    bar.remove();
    document.documentElement.classList.remove('scanning');
  }
}

const isPhone = () => /Android|iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));

// ---------- sự kiện trực tiếp ----------

function patchDevice(id) {
  const d = findDev(id);
  if (!d) return;
  const v = d.reported || {};
  document.querySelectorAll('[data-r]').forEach((el) => {
    const [dev, k] = el.dataset.r.split(':');
    if (dev === id && v[k] !== undefined) el.textContent = fmt(k, v[k]);
  });
  document.querySelectorAll('[data-pos]').forEach((el) => {
    const [dev, k] = el.dataset.pos.split(':');
    if (dev === id && READINGS[k]?.max) el.style.left = `${Math.min(100, (v[k] / READINGS[k].max) * 100)}%`;
  });
  document.querySelectorAll('[data-lv]').forEach((el) => {
    const [dev, k] = el.dataset.lv.split(':');
    if (dev === id) el.className = `lv ${level(k, v[k])}`;
  });
  document.querySelectorAll(`[data-online="${CSS.escape(id)}"]`).forEach((el) => (el.className = `dot ${d.online ? 'on' : 'off'}`));
  document.querySelectorAll(`[data-status="${CSS.escape(id)}"]`).forEach((el) => (el.textContent = d.online ? 'Đang kết nối' : offline(d)));
}

function onEvent(e) {
  if (e.type === 'stream') {
    // Nối lại sau khi đứt: số đo và trạng thái trong lúc đứt có thể đã cũ, tải lại cả nhà.
    if (e.state === 'open' && S.stream === 'lost' && S.home) {
      ensureHome(S.home.id, true).then(() => isLive() && route()).catch(() => {});
    }
    S.stream = e.state === 'open' ? 'open' : e.state === 'lost' ? 'lost' : 'off';
    document.querySelectorAll('[data-live]').forEach((el) => (el.outerHTML = liveBadge()));
    if (e.state === 'closed' && e.status === 404) {
      toast('Bạn không còn là thành viên của nhà này.');
      S.home = null;
      S.homes = null;
      nav('#/', { replace: true });
    }
    return;
  }
  const d = findDev(e.device);
  // Trang nhà/thiết bị đang mở (không có hộp thoại): vẽ lại khi bố cục đổi; còn lại vá số tại chỗ.
  const live = isLive();
  if (e.type === 'state' && d) {
    const wasSmoke = smoke(d), wasOnline = d.online;
    const fresh = Object.keys(e.v).some((k) => !(k in (d.reported || {})));
    d.reported = { ...d.reported, ...e.v };
    d.online = true;
    d.last_seen = e.ts;
    if (smoke(d) && !wasSmoke) raiseAlert('smoke', 'Phát hiện khói', `${devName(d)}${d.room_id ? ` · ${roomName(d.room_id)}` : ''}`);
    if (live && (fresh || !wasOnline || smoke(d) !== wasSmoke)) route(); else patchDevice(d.id);
  } else if (e.type === 'status' && d) {
    d.online = e.online;
    if (!e.online) {
      d.last_seen = Date.now() / 1000;
      raiseAlert('offline', 'Thiết bị mất kết nối', devName(d));
    }
    if (live) route(); else patchDevice(d.id);
  } else if (e.type === 'ack') {
    S.acks.set(e.command, e);
    if (S.acks.size > 50) S.acks.delete(S.acks.keys().next().value);
    S.waiters.get(e.command)?.(e);
    S.waiters.delete(e.command);
  } else if (e.type === 'thing') {
    const t = findThing(idNum(e.id));
    if (!t) return;
    const was = hazardOn(t);
    t.state = { ...t.state, ...e.state };
    if ('online' in e) t.online = e.online;
    // Gas, khói, rò nước… vừa xuất hiện hoặc hết: vẽ lại để thẻ cảnh báo hiện / ẩn ngay.
    if (hazardOn(t) !== was && isLive()) return route();
    thingChanged(t);
  } else if (e.type === 'thing_event') {
    const t = findThing(idNum(e.id));
    if (t && e.event === 'motion') { t.state = { ...t.state, last_motion: num(e.ts, Date.now() / 1000) }; thingChanged(t); }
  } else if (e.type === 'alert') {
    const t = findThing(idNum(e.thing));
    const what = { smoke: ['smoke', 'Phát hiện khói'], gas: ['smoke', 'Phát hiện rò gas'], leak: ['leak', 'Phát hiện rò nước'], open: ['door', 'Cửa vừa mở'], motion: ['door', 'Có chuyển động'] }[e.event] || ['door', 'Cảnh báo an ninh'];
    raiseAlert(what[0], what[1], typeof e.text === 'string' ? e.text : t ? `${t.name} · ${roomName(t.room_id)}` : '');
    S.notes = null;
  } else if (e.type === 'notify') {
    S.notes = null;
    if (e.level === 'urgent' || e.level === 'warn') raiseAlert(e.level === 'urgent' ? 'smoke' : 'door', 'iNIX', typeof e.text === 'string' ? e.text : '');
    if (!location.hash.replace('#/', '') && isLive()) route();
  } else if (e.type === 'security') {
    if (S.home) S.home.armed = !!e.armed;
    if (isLive()) route();
  } else if (e.type === 'learned') {
    onLearned(e);
  } else if (e.type === 'found') {
    onFound(e);
  } else if (e.type === 'update') {
    onUpdate(e);
  } else if (e.type === 'event' && d && e.event?.type === 'ir_learned' && S.learning?.device === d.id && Date.now() < S.learning.until) {
    S.learning = null;
    addIr(d, e.event.pronto);
  }
}
