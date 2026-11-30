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
const roomImg = (r) => photoOf('room', r) || `img/${roomKind(r)}.jpg`;

// ---------- ảnh riêng của nhà / phòng (API §12) ----------
// Máy chủ giữ ảnh; `photo` của nhà/phòng là số phiên bản (đổi mỗi lần đổi ảnh) nên dùng làm khoá bộ nhớ đệm. Máy chủ chưa có
// route thì ảnh nằm trên chính máy này (localStorage). Thẻ cần ảnh mang data-photo="kind:id" data-photov="phiên bản".
const photos = new Map(); // `${kind}:${id}:${v}` → data URL | null (đang tải / không có)
const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const PHOTO_MAX = 500 * 1024;
const photoV = (o) => (Number.isSafeInteger(o?.photo) && o.photo > 0 ? o.photo : 0);
const photoPath = (kind, id) => (kind === 'home' ? `/v1/homes/${id}/photo` : `/v1/homes/${S.home.id}/rooms/${id}/photo`);
const photoKey = (kind, id) => (kind === 'home' ? `photo:home:${id}` : `photo:room:${S.home.id}:${id}`);
const photoAttr = (kind, o) => `data-photo="${kind}:${esc(o.id)}" data-photov="${photoV(o)}"`;
function photoOf(kind, o) {
  if (!o) return null;
  if (photoV(o)) return photos.get(`${kind}:${o.id}:${photoV(o)}`) || null;
  const v = pref(photoKey(kind, o.id), '');
  return PHOTO_RE.test(v) ? v : null;
}
function showPhoto(el, src) {
  if (el.matches('.homehero, .roomhero')) { el.style.setProperty('--img', `url(${src})`); el.classList.add('own'); }
  else el.style.backgroundImage = `url(${src})`;
}
async function fillPhotos() {
  for (const el of document.querySelectorAll('[data-photo]')) {
    const [kind, id] = el.dataset.photo.split(':'), v = Number(el.dataset.photov) || 0;
    if (!v || !['home', 'room'].includes(kind) || !idNum(id)) continue;
    const k = `${kind}:${id}:${v}`;
    if (!photos.has(k)) {
      photos.set(k, null);
      const r = await api('GET', photoPath(kind, id)).catch(() => null);
      photos.set(k, r?.status === 200 && PHOTO_RE.test(r.body?.image || '') ? r.body.image : null);
    }
    if (photos.get(k) && el.isConnected) showPhoto(el, photos.get(k));
  }
}

// Ảnh từ máy (iOS: chụp hoặc thư viện) → cắt giữa khung 16:10, tối đa 1600×1000 → JPEG ≤ 500 KB. null nếu bỏ chọn/không đọc được.
function pickPhoto() {
  return new Promise((ok) => {
    const inp = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
    inp.onchange = () => {
      const f = inp.files?.[0];
      if (!f) return ok(null);
      const fr = new FileReader(); // data: chứ không blob: — CSP chỉ cho ảnh 'self' và data:
      fr.onload = () => shrinkPhoto(String(fr.result)).then(ok, () => { toast('Không đọc được ảnh này, chọn ảnh khác.'); ok(null); });
      fr.onerror = () => ok(null);
      fr.readAsDataURL(f);
    };
    inp.click();
  });
}
async function shrinkPhoto(src) {
  const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  const R = 16 / 10, W = im.naturalWidth, H = im.naturalHeight;
  const [sw, sh] = W / H > R ? [H * R, H] : [W, W / R];
  for (const max of [1600, 1280, 960, 720]) {
    const c = document.createElement('canvas');
    c.width = Math.round(Math.min(max, sw));
    c.height = Math.round(c.width / R);
    c.getContext('2d').drawImage(im, (W - sw) / 2, (H - sh) / 2, sw, sh, 0, 0, c.width, c.height);
    for (const q of [0.86, 0.76, 0.66, 0.56]) {
      const d = c.toDataURL('image/jpeg', q);
      if (((d.length - d.indexOf(',') - 1) * 3) / 4 <= PHOTO_MAX) return d;
    }
  }
  throw new Error('Ảnh quá lớn.');
}
// Lưu (data URL) hoặc bỏ ảnh riêng (null). Trả 'server' | 'local' (máy chủ chưa hỗ trợ: chỉ giữ trên máy này).
async function savePhoto(kind, id, img) {
  const r = await api(img ? 'POST' : 'DELETE', photoPath(kind, id), img ? { image: img } : undefined).catch(() => null);
  const key = photoKey(kind, id);
  if (r && [200, 201, 204].includes(r.status)) {
    try { localStorage.removeItem(key); } catch {}
    return 'server';
  }
  if (!r || unsupported(r)) {
    if (img) setPref(key, img); else try { localStorage.removeItem(key); } catch {}
    return 'local';
  }
  throw new Error(r.status === 413 ? 'Ảnh quá lớn.' : errOf(r));
}
// Ô chọn ảnh trong form: xem trước + "Chọn ảnh" + "Dùng ảnh mặc định". get() → undefined (không đổi) | null (về mặc định) | data URL.
function photoField(box, cur, def, onPick) {
  let pick;
  const draw = () => {
    const d = typeof def === 'function' ? def() : def;
    const src = pick === undefined ? cur || d : pick || d;
    const own = pick === undefined ? !!cur : !!pick;
    box.innerHTML = `<span class="pf-prev" style="background-image:url(${esc(src)})"></span>
      <div class="pf-acts"><button type="button" data-pf="pick">${own ? 'Đổi ảnh' : 'Chọn ảnh'}</button>${own ? '<button type="button" class="link" data-pf="none">Dùng ảnh mặc định</button>' : ''}</div>`;
  };
  box.onclick = async (ev) => {
    const b = ev.target.closest('[data-pf]');
    if (!b) return;
    const d = b.dataset.pf === 'none' ? null : await pickPhoto();
    if (d === null && b.dataset.pf !== 'none') return;
    pick = d;
    draw();
    onPick?.(d);
  };
  draw();
  return { get: () => pick, draw };
}
// Lưu ảnh đã chọn trong photoField sau khi lưu nhà/phòng; trả câu báo thêm (rỗng nếu không đổi ảnh).
async function applyPhoto(kind, id, pick) {
  if (pick === undefined) return '';
  try { return (await savePhoto(kind, id, pick)) === 'local' ? ' Ảnh chỉ lưu trên máy này (máy chủ chưa hỗ trợ lưu ảnh).' : ''; }
  catch (e) { return ` Chưa lưu được ảnh: ${msgOf(e)}`; }
}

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
  ['curtain', 'Rèm cửa', 'curtain'], ['media', 'Giải trí', 'speaker'], ['energy', 'Điện năng', 'bolt'], ['sensor', 'Bộ điều khiển', 'chip'], ['other', 'Khác', 'plug']];

const myName = () => S.me?.name || (S.me?.email || '').split('@')[0] || phoneText(S.me?.phone) || 'bạn';

async function viewHome() {
  const h = S.home;
  const [scenes, weather, notes] = await Promise.all([S.scenes || loadScenes().catch(() => []), loadWeather(), loadNotes()]);
  const unread = notes.filter((n) => n.ts > Number(pref(`seen:${h.id}`, 0))).length;
  if (S.home !== h) return;
  const all = items();
  const cats = catsFor(all, ['light', 'security', 'climate']);
  const env = envOf(S.devices);
  const haz = hazards();
  const lost = all.filter((i) => !i.online).length;
  const askNotify = isPhone() && pref('notify-ask', '') !== 'done';
  $app.innerHTML = `<div class="home-cols"><div class="home-a">
  <section class="homehero${photoOf('home', h) ? ' own' : ''}" style="--img:url(${esc(photoOf('home', h) || 'img/home.jpg')})" ${photoAttr('home', h)}>
    <header class="greet">
      <button class="homesel grow" id="homesel" aria-label="Đổi nhà, đang ở ${esc(h.name)}"><h1>${esc(h.name)}</h1>${I.down}</button>
      ${liveBadge()}
      <button class="iconbtn" id="addmenu" aria-label="Thêm">${I.plus}</button>
      <button class="iconbtn" data-go="#/alerts" aria-label="Thông báo${unread ? `, ${unread} tin mới` : ''}">${I.bell}${haz.length || unread ? '<i class="pip"></i>' : ''}</button>
    </header>
    <button class="hero-env" data-go="#/more/env" aria-label="Môi trường trong nhà">
      <div class="hero-stats"><span>${I.thermo}<b>${deg(env.nhiet_do)}</b></span><span>${I.drop}<b>${env.do_am == null ? '–' : `${nf.format(Math.round(env.do_am))}%`}</b></span><span>${I.wind}<b>${esc({ good: 'Tốt', fair: 'Vừa', bad: 'Kém', '': '–' }[airLevel(env)])}</b></span></div>
    </button>
  </section>
  ${hazCards(haz)}
  ${airCards(env, weather)}
  ${energySection()}
  ${lost ? `<button class="notice" data-go="#/devices/offline">${I.alert}<span>${lost} thiết bị mất kết nối</span>${I.chev}</button>` : ''}
  ${askNotify ? `<div class="panel ask"><span class="lead">${I.bell}</span><div class="grow"><h3>Nhận cảnh báo ngay trên máy</h3><span class="tag">Khói, rò nước, cửa mở khi vắng nhà.</span></div>
    <div class="row"><button class="link" id="nlater">Để sau</button><button class="primary" id="non">Bật</button></div></div>` : ''}
  ${musicSection()}
  </div><div class="home-b">
  ${catSection('homeCat', cats, all, 'homecat')}
  </div><div class="home-quick">
  ${quickSection(scenes)}
  </div><div class="home-rooms">
  ${h.rooms.length ? `<div class="row between"><h2>Phòng</h2></div>
  <div class="hscroll rooms-strip">${h.rooms.map(roomCard).join('')}</div>` : ''}
  </div></div>`;
  document.getElementById('homesel').onclick = pickHome;
  bindCats('homeCat', cats, all, 'homecat');
  document.getElementById('addmenu').onclick = addMenu;
  bindQuick(scenes);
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

// Thông báo của nhà (máy chủ giữ 50 tin gần nhất); đánh dấu đã xem theo máy.
async function loadNotes(force) {
  if (S.notes && !force) return S.notes;
  const r = await api('GET', `/v1/homes/${S.home.id}/notifications`).catch(() => null);
  return (S.notes = r?.status === 200 ? r.body.notifications || [] : []);
}
const LEVEL_ICON = { urgent: 'alert', warn: 'alert', info: 'info' };

async function viewAlerts() {
  const notes = await loadNotes(true);
  const seen = Number(pref(`seen:${S.home.id}`, 0));
  setPref(`seen:${S.home.id}`, String(Math.max(seen, ...notes.map((n) => n.ts))));
  $app.innerHTML = `${bar('Thông báo', true, `<button class="iconbtn" data-go="#/more/notify" aria-label="Cài đặt thông báo">${I.gear}</button>`, S.home.name)}
  ${notes.length ? `<ul class="list">${notes.map((n) => {
    const t = findThing(idNum(n.thing));
    return `<li ${t ? `class="go" data-go="#/thing/${esc(t.id)}"` : ''}><span class="lead${['urgent', 'warn'].includes(n.level) ? ' off' : ''}">${I[LEVEL_ICON[n.level] || 'bell']}</span>
      <div class="grow"><h3 class="wrap">${esc(n.text)}</h3><span class="tag">${esc(ago(num(n.ts, 0)))}${t ? ` · ${esc(t.name)}` : ''}</span></div>${n.ts > seen ? '<span class="dot on"></span>' : ''}</li>`;
  }).join('')}</ul>` : '<p class="empty">Chưa có thông báo.</p>'}
  ${can(HISTORY) ? `<div class="actions"><button class="wide" data-go="#/more/activity">${I.log} Nhật ký hoạt động</button></div>` : ''}`;
}

async function viewActivity(before) {
  const r = await api('GET', `/v1/homes/${S.home.id}/activity${before ? `?before=${Number(before)}` : ''}`);
  const list = r.status === 200 ? r.body.activity || [] : [];
  const rows = list.map((a) => `<li><span class="lead">${I.log}</span><div class="grow"><h3 class="wrap">${esc(a.text)}</h3>
    <span class="tag">${esc(a.user_name || 'Hệ thống')} · ${esc(new Date(num(a.ts, 0) * 1000).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }))}</span></div></li>`).join('');
  if (before) {
    document.getElementById('actlist')?.insertAdjacentHTML('beforeend', rows);
  } else {
    $app.innerHTML = `${bar('Nhật ký hoạt động', true, '', S.home.name)}
    ${r.status === 200 ? `<ul class="list" id="actlist">${rows || '<li class="muted">Chưa có hoạt động.</li>'}</ul>` : `<p class="empty">${esc(errOf(r))}</p>`}
    <div class="actions"><button class="wide" id="older" hidden>Xem cũ hơn</button></div>`;
  }
  const older = document.getElementById('older');
  if (older) {
    older.hidden = list.length < 100;
    older.onclick = () => viewActivity(num(list[list.length - 1].ts, 0));
  }
}

// Thẻ chất lượng không khí (trung bình các bo đang kết nối) + AQI ngoài trời; chạm mở trang Môi trường.
const AQ_SHORT = { co2: 'CO₂', pm25: 'PM2.5', pm10: 'PM10', voc: 'VOC', nox: 'NOx' };
const AQ_ICON = { co2: 'cloud', pm25: 'dust', pm10: 'dust', voc: 'leaf', nox: 'wind', nhiet_do: 'thermo', do_am: 'drop', lux: 'sun' };
const AQ_WORD = { good: 'Tốt', fair: 'Trung bình', bad: 'Kém' };
const AQ_LABEL = { ...AQ_SHORT, nhiet_do: 'Nhiệt độ', do_am: 'Độ ẩm', lux: 'Ánh sáng' };

// Một thẻ số đo: biểu tượng, nhãn mức (viên màu), giá trị, biểu đồ 24 giờ ở đáy (vẽ sau khi tải lịch sử).
function aqCard(key, value, href, room) {
  const lv = level(key, value);
  const v = key === 'nhiet_do' ? nf.format(Math.round(value * 10) / 10) : nf.format(Math.round(value));
  const label = AQ_LABEL[key] || READINGS[key].label;
  return `<button class="aq ${lv || 'plain'}" data-go="${esc(href)}" aria-label="${esc(`${label} ${v} ${READINGS[key].unit}${lv ? `, ${AQ_WORD[lv]}` : ''}`)}">
    <span class="aq-top"><span class="aq-ic">${I[AQ_ICON[key] || 'wind']}</span><b>${esc(v)}<small>${esc(READINGS[key].unit)}</small></b></span>
    <span class="aq-k">${esc(label)}</span>
    <svg class="spark" viewBox="0 0 100 30" preserveAspectRatio="none" data-spark="${esc(key)}"${room != null ? ` data-room="${esc(room)}"` : ''} aria-hidden="true"></svg></button>`;
}
// Thời tiết ngoài trời: máy chủ gửi `condition` (clear, partly_cloudy, cloudy, rain, thunderstorm, fog) khi có; chưa có thì
// chỉ phân biệt ngày/đêm theo giờ (không đoán mưa từ độ ẩm).
const SKY = { clear: ['sun', 'Nắng'], partly_cloudy: ['partly', 'Ít mây'], cloudy: ['cloud', 'Nhiều mây'], rain: ['rain', 'Mưa'],
  drizzle: ['rain', 'Mưa nhỏ'], thunderstorm: ['storm', 'Dông'], fog: ['fog', 'Sương mù'] };
function sky(weather) {
  const h = new Date().getHours();
  const day = weather?.is_day ?? (h >= 6 && h < 18);
  const c = SKY[weather?.condition] || SKY.clear;
  if (!day && (c[0] === 'sun' || c[0] === 'partly')) return ['moon', c[0] === 'sun' ? 'Trời quang' : 'Ít mây'];
  return c;
}
// Thẻ ngoài trời: biểu tượng thời tiết, nhiệt độ ở góc, AQI và thang màu 0–200 với vạch vị trí hiện tại.
function aqiCard(aqi, href, weather) {
  const lv = aqi <= 50 ? 'good' : aqi <= 100 ? 'fair' : 'bad';
  const [ic, word] = sky(weather);
  const t = num(weather?.temp);
  return `<button class="aq ${lv} outdoor-card" data-go="${esc(href)}" aria-label="${esc(`Ngoài trời ${word}${t != null ? `, ${deg(t)}` : ''}, chỉ số AQI ${aqi}, ${AQ_WORD[lv]}`)}">
    <span class="aq-top"><span class="aq-ic sky-${ic}">${I[ic]}</span><b>${t != null ? esc(deg(t)) : esc(nf.format(aqi))}</b></span>
    <span class="aq-k">${esc(word)} · AQI ${esc(nf.format(aqi))}</span>
    <span class="aq-scale"><i style="left:${Math.min(100, Math.max(0, aqi / 2))}%"></i></span></button>`;
}
// room: id phòng thì biểu đồ lấy lịch sử của bo trong phòng đó.
function airCards(env, weather, room) {
  const cards = Object.keys(AQ_SHORT).filter((k) => env[k] != null).map((k) => aqCard(k, env[k], '#/more/env', room));
  const aqi = num(weather?.aqi);
  if (aqi != null) cards.push(aqiCard(aqi, '#/more/env', weather));
  return cards.length ? `<div class="row between"><h2>Không khí</h2></div><div class="hscroll aqs">${cards.join('')}</div>` : '';
}

// Biểu đồ 24 giờ cho các thẻ đang hiện: lịch sử của bo đầu tiên có số đo đó, gộp còn ~24 điểm, giữ 10 phút.
const sparks = new Map();
let sparkSeq = 0;
async function fillSparks() {
  if (!S.home || !can(HISTORY)) return;
  const want = [...new Set([...document.querySelectorAll('svg[data-spark]:not(.done)')].map((el) => `${el.dataset.room || ''}|${el.dataset.spark}`))];
  await Promise.all(want.map(async (w) => {
    const [room, key] = w.split('|');
    const pool = room ? S.devices.filter((x) => String(x.room_id) === room) : S.devices;
    let hit = sparks.get(w);
    if (!hit || Date.now() - hit.at > 600000) {
      const d = pool.find((x) => x.online && x.reported?.[key] != null) || pool.find((x) => x.reported?.[key] != null);
      if (!d) return;
      const r = await api('GET', `/v1/homes/${S.home.id}/history?device=${encodeURIComponent(d.id)}&key=${encodeURIComponent(key)}&hours=24`).catch(() => null);
      const pts = (r?.status === 200 ? r.body.points || [] : []).map((p) => [num(p[0], 0), num(p[1])]).filter((p) => p[1] != null);
      hit = { pts: downsample(pts, 24), at: Date.now() };
      sparks.set(w, hit);
    }
    [...document.querySelectorAll(`svg[data-spark="${key}"]:not(.done)`)].filter((el) => (el.dataset.room || '') === room).forEach((el) => drawSpark(el, hit.pts));
  }));
}
function downsample(pts, n) {
  if (pts.length <= n) return pts;
  const out = [];
  for (let i = 0; i < n; i++) {
    const part = pts.slice(Math.floor((i * pts.length) / n), Math.floor(((i + 1) * pts.length) / n));
    out.push([part[0][0], part.reduce((a, p) => a + p[1], 0) / part.length]);
  }
  return out;
}
function drawSpark(el, pts) {
  el.classList.add('done');
  if (pts.length < 2) return;
  const vs = pts.map((p) => p[1]);
  let lo = Math.min(...vs), hi = Math.max(...vs);
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const xy = pts.map((p, i) => [(i / (pts.length - 1)) * 100, 27 - ((p[1] - lo) / (hi - lo)) * 22]);
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
  const id = `sg${++sparkSeq}`;
  el.innerHTML = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".3"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
    <path d="${line}L100,30L0,30Z" fill="url(#${id})"/><path d="${line}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    <circle cx="${xy[xy.length - 1][0]}" cy="${xy[xy.length - 1][1].toFixed(1)}" r="2.2"/>`;
}

// Thao tác nhanh (Trang chủ; chi tiết phòng: kịch bản có điều khiển thiết bị trong phòng). room: id phòng hoặc bỏ trống.
function quickSection(scenes, room) {
  if (room != null && !scenes.length) return '';
  return `<div class="row between"><h2>Thao tác nhanh</h2></div>
  ${scenes.length ? `<div class="quick hscroll">${scenes.slice(0, 8).map((sc) => `<button data-quick="${esc(sc.id)}">${icon(sc.icon)}<span>${esc(sc.name)}</span></button>`).join('')}</div>`
    : `<p class="empty">Chưa có kịch bản.${can(MANAGE) ? ' <button class="link" data-go="#/auto/scene/new">Tạo kịch bản</button>' : ''}</p>`}`;
}
const bindQuick = (scenes) => $app.querySelectorAll('[data-quick]').forEach((b) => (b.onclick = () => runScene(scenes.find((x) => String(x.id) === b.dataset.quick), null, b)));
// Kịch bản có ít nhất một bước điều khiển thiết bị (hoặc bộ điều khiển) trong phòng.
const sceneInRoom = (sc, room) => (sc.steps || []).some((st) => (st.thing != null && findThing(idNum(st.thing))?.room_id === room)
  || (st.device != null && findDev(String(st.device))?.room_id === room));

// Nhóm thiết bị có mặt trong danh sách (Trang chủ luôn hiện thêm vài nhóm chính, kể cả khi trống).
const catsFor = (all, always = []) => CATS.filter(([k]) => k === 'all' || always.includes(k) || all.some((i) => i.group === k));
// Hàng chip nhóm + vùng thiết bị (Trang chủ, chi tiết phòng); key: khoá trong S nhớ nhóm đang chọn.
function catSection(key, cats, all, box) {
  const cat = cats.some(([k]) => k === S[key]) ? S[key] : 'all';
  S[key] = cat;
  return `<div class="cats hscroll" role="tablist">${cats.map(([k, l, ic]) => `<button class="cat" role="tab" aria-selected="${k === cat}" data-cat="${k}">${I[ic]}<span>${l}</span></button>`).join('')}</div>
  <div id="${box}">${catBody(cat, cats, all)}</div>`;
}
// Đổi nhóm: chạm chip hoặc vuốt (lật tại chỗ); chỉ vùng thiết bị đổi, phần còn lại và vị trí cuộn giữ nguyên.
function bindCats(key, cats, all, box) {
  const el = document.getElementById(box);
  if (!el) return;
  const keys = cats.map(([k]) => k);
  const show = (k) => {
    S[key] = k;
    $app.querySelectorAll('[data-cat]').forEach((x) => x.setAttribute('aria-selected', x.dataset.cat === k));
    $app.querySelector(`[data-cat="${k}"]`)?.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
  };
  S.pager = { el, keys, cur: () => S[key], html: (k) => catBody(k, cats, all), commit: show };
  $app.querySelectorAll('[data-cat]').forEach((b) => (b.onclick = () => {
    const k = b.dataset.cat;
    if (k === S[key]) return;
    haptic('select');
    const dir = keys.indexOf(k) > keys.indexOf(S[key]) ? 'swap-l' : 'swap-r';
    show(k);
    swapIn(el, catBody(k, cats, all), dir);
  }));
}
// Mỗi mục một hàng ô, vuốt ngang để xem thêm: trang không dài ra theo số thiết bị.
const strip = (list) => `<div class="hscroll tiles strip">${list.map(tile).join('')}</div>`;
function catBody(cat, cats, all = items()) {
  // "Tất cả": thiết bị yêu thích (ghim qua menu ⋮) ở trên, rồi các thiết bị còn lại (không lặp lại ô đã ở Yêu thích).
  const fav = cat === 'all' ? all.filter((i) => isFav(i.key)) : [];
  const shown = cat === 'all' ? all.filter((i) => !fav.includes(i)) : all.filter((i) => i.group === cat);
  if (fav.length && !shown.length) return `<div class="row between"><h2>Yêu thích</h2></div>${strip(fav)}`;
  return `${fav.length ? `<div class="row between"><h2>Yêu thích</h2></div>${strip(fav)}` : ''}
  <div class="row between"><h2>${cat === 'all' ? 'Tất cả thiết bị' : esc((cats.find(([k]) => k === cat) || [, ''])[1])}</h2></div>
  ${shown.length ? strip(shown) : `<p class="empty">${all.length ? 'Chưa có thiết bị nhóm này.' : 'Chưa có thiết bị.'}
    ${can(MANAGE) ? `<br><button class="link" data-go="#/devices/add">Thêm thiết bị</button>` : ''}</p>`}`;
}
// Thay nội dung một vùng và cho riêng vùng đó trượt vào (không vẽ lại cả trang).
function swapIn(box, html, dir) {
  if (!box) return;
  box.innerHTML = html;
  box.classList.remove('swap-l', 'swap-r');
  void box.offsetWidth;
  box.classList.add(dir);
  camThumbs();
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
  const hz = hazards(r.id)[0];
  return `<button class="room${hz ? ' hzr' : ''}" style="background-image:url(${esc(roomImg(r))})" ${photoAttr('room', r)} data-go="#/rooms/${esc(r.id)}">
    <div class="txt"><h3>${esc(r.name)}</h3><span>${its.length} thiết bị${t != null ? ` · ${deg(t)}` : ''}</span>${hz ? `<span class="hzb">${I.alert} ${esc(hz.title)}</span>` : on ? `<span class="on">${on} đang bật</span>` : ''}</div></button>`;
}

function viewRooms() {
  const h = S.home;
  const floors = [...new Set(h.rooms.map((r) => r.floor))].sort((a, b) => a - b);
  const loose = items().filter((i) => i.room == null);
  $app.innerHTML = `
  ${bar('Phòng', false, can(MANAGE) ? `<button class="iconbtn accent" data-go="#/rooms/new" aria-label="Thêm phòng">${I.plus}</button>` : '', h.name)}
  ${h.rooms.length ? floors.map((f) => `${floors.length > 1 ? `<h2>Tầng ${esc(f)}</h2>` : ''}<div class="hscroll roomgrid">${h.rooms.filter((r) => r.floor === f).map(roomCard).join('')}</div>`).join('')
    : `<p class="empty">Chưa có phòng nào.${can(MANAGE) ? ' <button class="link" data-go="#/rooms/new">Thêm phòng đầu tiên</button>' : ''}</p>`}
  ${loose.length ? `<h2>Chưa xếp phòng</h2>${strip(loose)}` : ''}`;
}

async function viewRoomDetail(id) {
  const rooms = S.home.rooms;
  const i = rooms.findIndex((r) => r.id === id);
  if (i < 0) return nav('#/rooms', { replace: true });
  const r = rooms[i], prev = rooms[i - 1], next = rooms[i + 1];
  const its = items().filter((x) => x.room === id);
  const env = envOf(S.devices.filter((d) => d.room_id === id));
  const on = its.filter((x) => x.t && isOn(x.t)).length;
  const cats = catsFor(its);
  const scenes = (await Promise.resolve(S.scenes || loadScenes()).catch(() => [])).filter((sc) => sceneInRoom(sc, id));
  if (seg()[1] !== String(id)) return;
  // Bố cục như Trang chủ: ảnh phòng + số đo, cảnh báo, không khí của phòng | nhóm thiết bị theo hàng vuốt ngang.
  $app.innerHTML = `<div class="home-cols"><div class="home-a">
  <section class="roomhero${photoOf('room', r) ? ' own' : ''}" style="--img:url(${esc(roomImg(r))})" ${photoAttr('room', r)}>
    ${bar(r.name, true, can(MANAGE) ? `<button class="iconbtn" data-go="#/rooms/${id}/edit" aria-label="Sửa phòng">${I.edit}</button>` : '', `Tầng ${r.floor}`)}
    <div class="hero-env"><p>${its.length} thiết bị${on ? ` · ${on} đang bật` : ''}</p>
      <div class="hero-stats"><span>${I.thermo}<b>${deg(env.nhiet_do)}</b></span><span>${I.drop}<b>${env.do_am == null ? '–' : `${nf.format(Math.round(env.do_am))}%`}</b></span><span>${I.wind}<b>${esc({ good: 'Tốt', fair: 'Vừa', bad: 'Kém', '': '–' }[airLevel(env)])}</b></span></div></div>
  </section>
  ${hazCards(hazards(id))}
  ${airCards(env, null, id)}
  ${musicSection(id)}
  <div class="pager">${prev ? `<button data-swap="#/rooms/${prev.id}" data-anim="in-right">${I.back} ${esc(prev.name)}</button>` : '<span></span>'}
    <span>${i + 1}/${rooms.length}</span>${next ? `<button data-swap="#/rooms/${next.id}" data-anim="in-left">${esc(next.name)} ${I.chev}</button>` : '<span></span>'}</div>
  </div><div class="home-b">
  ${its.length ? catSection('roomCat', cats, its, 'roomcat') : `<p class="empty">Phòng chưa có thiết bị.${can(MANAGE) ? ' <button class="link" data-go="#/devices/add">Thêm thiết bị</button>' : ''}</p>`}
  </div><div class="home-quick">${quickSection(scenes, id)}</div></div>`;
  bindCats('roomCat', cats, its, 'roomcat');
  bindQuick(scenes);
}

// ---------- tất cả thiết bị ----------

function viewDevices(filter) {
  if (filter) S.devFilter = filter;
  const f = S.devFilter || 'all';
  $app.innerHTML = `
  ${bar('Thiết bị', !!filter, can(MANAGE) ? `<button class="iconbtn accent" data-go="#/devices/add" aria-label="Thêm thiết bị">${I.plus}</button>` : '')}
  <label class="search">${I.search}<input type="search" id="q" placeholder="Tìm theo tên hoặc phòng" enterkeyhint="search" autocomplete="off" value="${esc(S.devQuery || '')}" aria-label="Tìm thiết bị"></label>
  <div class="seg" role="tablist">${[['all', 'Tất cả'], ['online', 'Đang kết nối'], ['offline', 'Mất kết nối']].map(([k, l]) => `<button role="tab" aria-selected="${k === f}" data-f="${k}">${l}</button>`).join('')}</div>
  <div id="devlist"></div>`;
  const draw = () => {
    const q = (S.devQuery || '').trim().toLowerCase();
    const list = items().filter((i) => (f === 'all' || (f === 'online') === i.online) && (!q || `${i.name} ${roomName(i.room)}`.toLowerCase().includes(q)));
    document.getElementById('devlist').innerHTML = list.length ? GROUPS.map(([g, l, ic]) => {
      const rows = list.filter((i) => i.group === g);
      return rows.length ? `<h2>${I[ic]} ${l} <span class="tag">${rows.length}</span></h2>${tiles(rows)}` : '';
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
  if (S.add?.ble) S.add = null; // nút "Quét mã QR" không quay lại lượt ghép Bluetooth dở
  const groups = GROUPS.filter(([g]) => g !== 'sensor');
  $app.innerHTML = `
  ${bar('Thêm thiết bị', true)}
  <div class="seg" role="tablist"><button role="tab" aria-selected="${mode === 'auto'}" data-mode="auto">Tự động tìm</button><button role="tab" aria-selected="${mode === 'manual'}" data-mode="manual">Thêm thủ công</button></div>
  ${mode === 'auto' ? `
    <div class="radar"><div class="core">${I.search}</div></div>
    <p class="center" id="scanmsg">Đang dò thiết bị…</p>
    <p class="small muted center">Đang tìm thiết bị mới trong nhà. Bật thiết bị và để gần điện thoại.</p>
    <ul class="list" id="found" hidden></ul>
    <div class="actions stack"><button class="primary wide" data-go="#/devices/add/qr">${I.qr} Quét mã QR trên nhãn</button><button class="wide" id="rescan">${I.auto} Dò lại</button></div>`
  : `
    <h2>Thiết bị iNIX</h2>
    <div class="kinds"><button data-go="#/devices/add/qr">${I.chip}<span>Bộ cảm biến iNIX</span><small>Quét mã QR</small></button>
      <button data-go="#/devices/add/qr">${I.energy}<span>Bo năng lượng iNIX</span><small>Quét mã QR</small></button></div>
    ${groups.map(([g, l]) => `<h2>${l}</h2><div class="kinds">${Object.entries(KINDS).filter(([, k]) => k.group === g).map(([key, k]) => `<button data-kind="${key}" class="${S.support.things ? '' : 'soon-off'}">${I[k.icon]}<span>${k.label}</span></button>`).join('')}</div>`).join('')}
    <h2>Kết nối khác</h2>
    <ul class="list"><li class="go" data-kind="camera"><span class="lead">${I.cam}</span><div class="grow"><h3>Camera IP</h3><span class="tag">Camera trong mạng nhà (ONVIF, RTSP)</span></div><span class="chev">${I.chev}</span></li>
      <li class="go" data-go="#/more/tuya"><span class="lead">${I.link}</span><div class="grow"><h3>Tuya / Smart Life</h3><span class="tag">Đưa thiết bị từ app Smart Life sang iNIX</span></div><span class="chev">${I.chev}</span></li></ul>`}`;
  $app.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => { haptic('select'); S.addMode = b.dataset.mode; viewAdd(); }));
  $app.querySelectorAll('[data-kind]').forEach((b) => (b.onclick = () => {
    if (!S.support.things) return toast(`Thêm ${KINDS[b.dataset.kind].label.toLowerCase()} sẽ có khi máy chủ hỗ trợ.`);
    nav(`#/devices/add/${b.dataset.kind}`);
  }));
  if (mode === 'auto') {
    document.getElementById('rescan').onclick = scanAll;
    if (S.scan?.here === location.hash && Date.now() - S.scan.at < 120000) drawScan(); else scanAll();
  }
}

// Ba bước: Quét mã (màn hình: Bluetooth) → Kết nối (nạp Wi-Fi qua Bluetooth rồi nhận vào nhà) → Cấu hình (tên, phòng).
function stepper(n, first = 'Quét mã') {
  return `<div class="stepper">${[first, 'Kết nối', 'Cấu hình'].map((l, i) => `<div class="${i + 1 < n ? 'done' : i + 1 === n ? 'now' : ''}"><i>${i + 1 < n ? I.check : i + 1}</i>${l}</div>`).join('')}</div>`;
}

// Ô Wi-Fi khi nạp cho thiết bị: chọn mạng (Wi-Fi điện thoại đang nối chọn sẵn, mạng thiết bị dò được), chỉ gõ mật khẩu.
// "Mạng khác…" (giá trị rỗng) mở ô gõ tên, cho mạng ẩn hoặc khi không lấy được tên nào.
function wifiFields() {
  return `<label for="ssidpick">Mạng Wi-Fi (2,4 GHz)</label><select id="ssidpick"></select>
      <input id="ssid" autocomplete="off" autocapitalize="none" placeholder="Tên mạng Wi-Fi" aria-label="Tên mạng Wi-Fi" hidden>
      <p class="small muted" id="netnote"></p>
      <label for="wpass">Mật khẩu Wi-Fi</label><div class="pass"><input id="wpass" type="password" autocomplete="off"><button type="button" class="link" id="eye" aria-label="Hiện mật khẩu">${I.eye}</button></div>`;
}

// Tên Wi-Fi điện thoại đang nối. iOS chỉ cho đọc khi app có quyền vị trí (chính xác); không có: null.
async function phoneWifi() {
  if (!isPhone()) return null;
  try {
    const p = await invoke('plugin:geolocation|check_permissions');
    if (p.location !== 'granted') await invoke('plugin:geolocation|request_permissions', { permissions: ['location'] });
    return await invoke('wifi_ssid');
  } catch { return null; }
}

// Điền ô chọn của wifiFields: tên dùng lần trước, Wi-Fi điện thoại (chọn sẵn), rồi mạng thiết bị dò được qua Bluetooth
// (`scan`: () => Promise<[{ssid, secure}]>, chậm). Trả `ssid()` đọc tên đã chọn và `ready`: chờ dò xong trước khi nối
// Bluetooth lần nữa (hai kết nối cùng lúc tới một thiết bị sẽ hỏng cả hai).
function bindWifi(scan) {
  const $ = (id) => document.getElementById(id);
  const pick = $('ssidpick'), other = $('ssid'), note = $('netnote');
  const nets = new Map(); // tên → chú thích
  let want = pref('ssid', ''), touched = false;
  const draw = () => {
    if (!pick.isConnected) return;
    const sel = touched ? pick.value : want;
    if (sel && !nets.has(sel)) nets.set(sel, '');
    pick.innerHTML = [...nets].map(([n, t]) => `<option value="${esc(n)}">${esc(n)}${t ? ` (${t})` : ''}</option>`).join('') + '<option value="">Mạng khác…</option>';
    pick.value = sel;
    other.hidden = pick.value !== '';
    other.required = !other.hidden;
  };
  pick.onchange = () => { touched = true; draw(); if (!other.hidden) other.focus(); };
  other.oninput = () => { touched = true; }; // đang gõ tên thì tên điện thoại đến sau không giành chỗ
  $('eye').onclick = () => { $('wpass').type = $('wpass').type === 'password' ? 'text' : 'password'; };
  draw();
  phoneWifi().then((n) => {
    if (!n) return;
    const rest = [...nets].filter(([k]) => k !== n);
    nets.clear();
    nets.set(n, 'điện thoại đang dùng');
    rest.forEach(([k, t]) => nets.set(k, t));
    want = n;
    draw();
  });
  note.textContent = 'Đang tìm mạng Wi-Fi quanh thiết bị…';
  const ready = scan().then((list) => {
    for (const w of list || []) if (!nets.has(w.ssid)) nets.set(w.ssid, w.secure ? '' : 'không mật khẩu');
  }).catch(() => {}).finally(() => { note.textContent = ''; draw(); });
  return { ssid: () => pick.value || other.value.trim(), ready };
}

function viewAddQR() {
  if (!can(MANAGE)) return nav('#/', { replace: true });
  const A = (S.add ||= { step: 1 });
  const h = S.home;
  const $ = (id) => document.getElementById(id);
  const title = A.display ? 'Thêm màn hình' : A.ble ? 'Thêm thiết bị' : 'Thêm bộ cảm biến';
  const first = A.ble ? 'Bluetooth' : 'Quét mã';
  if (A.step === 2 && A.ble) {
    // Chạm dòng Bluetooth iNIX-xxxx (drawScan): màn hình iNIX ghép thẳng, không cần QR (lõi `ble_pair`, PROTOCOL.md mục 7);
    // Wi-Fi chỉ hỏi khi màn chưa có mạng. Thiết bị không báo là màn hình (bo cảm biến) thì đi luồng quét QR.
    $app.innerHTML = `${bar(title, true)}${stepper(2, first)}
    <form class="panel" id="wifi"><div class="row"><span class="lead">${I.tv}</span><div class="grow"><h3>${esc(A.ble)}</h3><span class="tag">${A.display ? 'Màn hình iNIX' : 'Thiết bị iNIX qua Bluetooth'}</span></div></div>
      ${A.needWifi ? `<p class="small muted">Màn hình chưa có Wi-Fi. Nhập Wi-Fi để màn nối mạng.</p>
      ${wifiFields()}` : ''}
      <ol class="progress-steps"><li data-p="ble">Nối với thiết bị qua Bluetooth</li>${A.needWifi ? '<li data-p="wifi">Gửi Wi-Fi cho màn hình</li>' : ''}<li data-p="claim">Thêm vào ${esc(h.name)}</li></ol>
      <p class="result" data-result></p>
      <div class="actions"><button class="primary wide">${A.needWifi ? 'Kết nối' : 'Thử lại'}</button></div>
      <p class="center"><button type="button" class="link small" id="toqr">Quét mã QR trên thiết bị thay thế</button></p></form>`;
    // Mã ghép ở đây là mã nhận, không phải mã cài đặt: dò mạng bằng `<id>-pair` như ble_pair.
    const w = A.needWifi ? bindWifi(() => invoke('ble_wifi_scan', { device: A.id, setupCode: null })) : null;
    const btn = $app.querySelector('#wifi .primary');
    const out = $app.querySelector('[data-result]');
    const mark = (p, st) => $app.querySelector(`[data-p="${p}"]`)?.setAttribute('class', st);
    const run = async () => {
      const wifi = w ? { ssid: w.ssid(), password: $('wpass').value } : { ssid: null, password: null };
      btn.disabled = true;
      say(out, '');
      try {
        if (w && !wifi.ssid) throw new Error('Chọn hoặc nhập tên mạng Wi-Fi.');
        await w?.ready;
        mark('ble', 'now');
        if (wifi.ssid) { setPref('ssid', wifi.ssid); mark('wifi', 'now'); }
        const p = await invoke('ble_pair', { name: A.ble, ...wifi });
        if (!p) { toast('Thiết bị này ghép bằng mã QR: quét mã QR trên thiết bị.'); S.add = { step: 1 }; return viewAddQR(); }
        Object.assign(A, { id: p.id, code: p.code, display: true });
        if (!can(PEOPLE)) throw new Error('Chỉ chủ nhà hoặc quản trị thêm được màn hình.');
        if (!p.online && !wifi.ssid) { A.needWifi = true; return viewAddQR(); }
        mark('ble', 'done'); mark('wifi', 'done');
        mark('claim', 'now');
        const r = await api('POST', `/v1/homes/${h.id}/devices/claim`, { device_id: A.id, claim_code: A.code, name: '', room_id: null });
        await ensureHome(h.id, true);
        // 409: màn đã thuộc một nhà. Ghép lại màn của chính nhà này (để đổi Wi-Fi) là xong.
        if (r.status !== 201 && !(r.status === 409 && findDev(A.id))) throw new Error(errOf(r));
        mark('claim', 'done');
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
    $('wifi').onsubmit = (ev) => { ev.preventDefault(); run(); };
    $('toqr').onclick = () => { S.add = { step: 1 }; viewAddQR(); };
    if (!A.started) { A.started = true; run(); }
    return;
  }
  if (A.step === 1) {
    $app.innerHTML = `${bar(title, true)}${stepper(1, first)}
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
    $app.innerHTML = `${bar(title, true)}${stepper(2, first)}
    <form class="panel" id="wifi"><div class="row"><span class="lead">${I.wifi}</span><div class="grow"><h3>Wi-Fi cho thiết bị</h3><span class="tag">Thiết bị ${esc(A.id)}</span></div></div>
      ${wifiFields()}
      <ol class="progress-steps" id="prog" hidden><li data-p="ble">Tìm thiết bị qua Bluetooth</li><li data-p="wifi">Gửi Wi-Fi cho thiết bị</li><li data-p="claim">Thêm vào ${esc(h.name)}</li></ol>
      <p class="result" data-result></p>
      <div class="actions"><button class="primary wide">Kết nối</button></div>
      <p class="center"><button type="button" class="link small" id="skip">Thiết bị đã có Wi-Fi, bỏ qua bước này</button></p></form>`;
    const w = bindWifi(() => invoke('ble_wifi_scan', { device: A.id, setupCode: A.code }));
    const run = async (withWifi) => {
      const out = $app.querySelector('[data-result]');
      const btn = $app.querySelector('#wifi .primary');
      const mark = (p, st) => $app.querySelector(`[data-p="${p}"]`)?.setAttribute('class', st);
      btn.disabled = true;
      $('prog').hidden = false;
      say(out, '');
      try {
        if (withWifi) {
          const ssid = w.ssid();
          if (!ssid) throw new Error('Chọn hoặc nhập tên mạng Wi-Fi.');
          setPref('ssid', ssid);
          mark('ble', 'now');
          await w.ready;
          await invoke('ble_provision', { device: A.id, setupCode: A.code, ssid, password: $('wpass').value });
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
    $app.innerHTML = `${bar(title, true)}${stepper(3, first)}
    <form class="panel" id="conf"><label for="cname">Tên thiết bị</label><input id="cname" maxlength="64" placeholder="${esc(MODELS[d.model] || 'Thiết bị')}" value="${esc(d.name || '')}">
      <label>Phòng</label><div class="chips" id="rooms">${h.rooms.map((r) => `<button type="button" class="chip" aria-pressed="${r.id === d.room_id}" data-room="${r.id}">${esc(r.name)}</button>`).join('')}</div>
      <label class="check" style="margin-top:14px"><input type="checkbox" id="cfav" checked> Thêm vào yêu thích</label>
      <div class="actions"><button class="primary wide">Hoàn tất</button></div></form>`;
    let room = d.room_id ?? null; // màn ghép lại (đổi Wi-Fi) giữ phòng cũ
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
  const encId = encodeURIComponent(A.id);
  $app.innerHTML = `${bar(title, true)}
  <div class="center"><div class="okmark">${I.check}</div><h1>Đã thêm thiết bị</h1>
  <p class="muted">${esc(done ? devName(done) : A.id)}${A.room ? ` · ${esc(roomName(A.room))}` : ''}</p></div>
  <div class="actions stack">
    ${done?.model === 'energy' ? `<button class="primary wide" id="rs485">Thiết lập thiết bị RS485</button><button class="wide" id="open">Xem bo năng lượng</button>`
      : '<button class="primary wide" id="open">Xem thiết bị</button>'}
    <button class="wide" id="more_">Thêm thiết bị khác</button></div>`;
  if ($('rs485')) $('rs485').onclick = () => { S.add = null; nav(`#/dev/${encId}/rs485`, { replace: true }); };
  $('open').onclick = () => { S.add = null; nav(`#/dev/${encId}`, { replace: true }); };
  $('more_').onclick = () => { S.add = null; nav('#/devices/add', { replace: true }); };
}

// Kênh nối và giao thức mỗi kênh (cloud/src/hub.rs LINKS); ô cấu hình theo giao thức.
const PROTOS = {
  wifi: [['tuya', 'Tuya / Smart Life'], ['onvif', 'Camera ONVIF'], ['rtsp', 'Camera RTSP'], ['hikvision', 'Camera Hikvision'], ['shelly', 'Shelly'], ['esphome', 'ESPHome'], ['http', 'HTTP']],
  ble: [['tuya_ble', 'Tuya Bluetooth'], ['xiaomi', 'Xiaomi'], ['switchbot', 'SwitchBot'], ['generic', 'Khác']],
  ir: [['learned', 'Học từng nút'], ['ac', 'Máy lạnh theo hãng']],
  rf: [['learned', 'Học từng nút']],
  zigbee: [['zcl', 'Zigbee']],
  matter: [['matter', 'Matter']],
  rs485: [['modbus', 'Modbus (biến tần / đồng hồ)'], ['jk_rs485', 'JK BMS (RS485 nội bộ)']],
};
const FIELDS = {
  tuya: ['host', 'uid', 'local_key'], onvif: ['host', 'port', 'user', 'password'], rtsp: ['host', 'port', 'path', 'user', 'password'], hikvision: ['host', 'port', 'user', 'password'],
  shelly: ['host', 'user', 'password'], esphome: ['host', 'port', 'password'], http: ['host', 'port', 'path'],
  tuya_ble: ['mac', 'uid', 'local_key'], xiaomi: ['mac'], switchbot: ['mac'], generic: ['mac'],
  learned: ['brand'], ac: ['brand'], zcl: ['mac'], matter: ['node'], modbus: ['model', 'addr', 'grid_ct'], jk_rs485: [],
};
const FIELD_LABEL = { host: 'Địa chỉ IP trong mạng nhà', port: 'Cổng', user: 'Tài khoản', password: 'Mật khẩu', uid: 'Mã thiết bị (device ID)',
  local_key: 'Local key', mac: 'Địa chỉ MAC', path: 'Đường dẫn', brand: 'Hãng', model: 'Model', node: 'Node ID', addr: 'Địa chỉ Modbus', grid_ct: 'Cảm biến dòng lưới (CT)', freq: 'Tần số (MHz)' };
const NUM_FIELDS = ['port', 'addr', 'node', 'freq'];
// Kênh hợp lý nhất cho từng loại khi thêm thủ công.
function defaultLink(kind) {
  if (kind === 'ac') return ['ir', 'ac'];
  if (['tv', 'speaker', 'fan', 'remote'].includes(kind)) return ['ir', 'learned'];
  if (['curtain', 'gate', 'rolling_door'].includes(kind)) return ['rf', 'learned'];
  if (kind === 'camera') return ['wifi', 'onvif'];
  if (/_sensor$/.test(kind)) return ['ble', 'xiaomi'];
  if (kind === 'solar') return ['rs485', 'modbus'];
  if (kind === 'battery') return ['rs485', 'jk_rs485'];
  if (kind === 'energy_meter') return energyBoards().length ? ['rs485', 'modbus'] : ['wifi', 'shelly'];
  return ['wifi', 'tuya'];
}
const hubs = () => S.devices.filter((d) => d.online && isHub(d));

// Thêm thiết bị trong nhà (POST …/things), qua một bo làm hub; S.addPrefill do màn dò thiết bị điền sẵn.
function viewAddThing(kind) {
  const k = KINDS[kind];
  if (!k || !can(MANAGE)) return nav('#/devices/add', { replace: true });
  const pre = S.addPrefill?.kind === kind ? S.addPrefill : null;
  if (kind === 'camera' && ['hikvision', 'dahua'].includes(pre?.config?.brand)) return viewAddCamera(pre);
  const [l0, p0] = defaultLink(kind);
  const link0 = pre?.link || l0;
  const st = { link: link0, protocol: pre?.config?.protocol || p0,
    via: pre?.via_device || (link0 === 'rs485' ? energyBoards()[0]?.id : '') || hubs()[0]?.id || S.devices.find(isHub)?.id || '',
    cfg: { ...(pre?.config || {}) } };
  const rsProtosFor = () => (kind === 'battery' ? PROTOS.rs485 : PROTOS.rs485.filter(([p]) => p === 'modbus'));
  const render = () => {
    const name = document.getElementById('tname')?.value ?? pre?.name ?? '';
    const room = document.getElementById('troom')?.value ?? '';
    const fields = (FIELDS[st.protocol] || []).concat(st.link === 'rf' ? ['freq'] : []);
    const protos = st.link === 'rs485' ? rsProtosFor() : (PROTOS[st.link] || []);
    if (st.link && !protos.some(([p]) => p === st.protocol)) st.protocol = protos[0][0];
    const hubOpts = S.devices.filter(isHub).slice().sort((a, b) => (st.link === 'rs485' ? (b.model === 'energy' ? 1 : 0) - (a.model === 'energy' ? 1 : 0) : 0));
    $app.innerHTML = `${bar(`Thêm ${k.label.toLowerCase()}`, true)}
    <div class="devhead"><div class="pic">${I[k.icon]}</div></div>
    <form class="panel" id="thing">
      <label for="tname">Tên</label><input id="tname" required maxlength="64" placeholder="Ví dụ: ${esc(k.label)} phòng khách" value="${esc(name)}">
      <label for="troom">Phòng</label>${roomSelect('troom', room ? Number(room) : null)}
      <label for="tlink">Kết nối</label><select id="tlink">${Object.keys(PROTOS).map((l) => option(l, LINKS[l], st.link)).join('')}${option('', 'Không kết nối (thiết bị ảo để thử)', st.link)}</select>
      ${st.link ? `<label for="tvia">${st.link === 'rs485' ? 'Bo năng lượng' : 'Điều khiển qua'}</label><select id="tvia">${hubOpts.map((d) => option(d.id, `${devName(d)}${d.online ? '' : ' (mất kết nối)'}`, st.via)).join('')}</select>
        <label for="tproto">Giao thức</label><select id="tproto">${protos.map(([v, l]) => option(v, l, st.protocol)).join('')}</select>
        ${st.link === 'rs485'
          ? rs485ConfigHtml(kind, st.protocol, st.cfg, 'c')
          : fields.map((f) => f === 'freq' ? `<label for="c-freq">${FIELD_LABEL.freq}</label><select id="c-freq" data-cfg="freq">${[315, 433, 868].map((v) => option(v, `${v} MHz`, st.cfg.freq ?? 433)).join('')}</select>`
            : `<label for="c-${f}">${FIELD_LABEL[f]}</label><input id="c-${f}" data-cfg="${f}" ${['password', 'local_key'].includes(f) ? 'type="password"' : NUM_FIELDS.includes(f) ? 'type="number" inputmode="numeric"' : ''} autocapitalize="none" autocomplete="off" spellcheck="false" value="${esc(st.cfg[f] ?? '')}">`).join('')}
        ${st.link === 'ir' || st.link === 'rf' ? '<p class="small muted">Thêm xong, vào trang thiết bị → "Học nút mới" và bấm từng nút trên remote cũ, hướng về bộ điều khiển iNIX.</p>' : ''}
        ${fields.some((f) => ['password', 'local_key'].includes(f)) ? '<p class="small muted">Mật khẩu và local key được máy chủ lưu mã hoá, không gửi lại về app.</p>' : ''}` : ''}
      <div class="actions"><button class="primary wide">Thêm vào ${esc(S.home.name)}</button></div><p class="result" data-result></p>
    </form>`;
    const $ = (id) => document.getElementById(id);
    $app.querySelectorAll('[data-cfg], [data-rscfg]').forEach((el) => (el.onchange = el.oninput = () => (st.cfg[el.dataset.cfg || el.dataset.rscfg] = el.value)));
    $('tlink').onchange = (e) => {
      st.link = e.target.value;
      st.protocol = st.link ? (st.link === 'rs485' ? rsProtosFor()[0][0] : PROTOS[st.link][0][0]) : '';
      if (st.link === 'rs485' && energyBoards().length) st.via = energyBoards()[0].id;
      render();
    };
    if ($('tproto')) $('tproto').onchange = (e) => { st.protocol = e.target.value; render(); };
    if ($('tvia')) $('tvia').onchange = (e) => (st.via = e.target.value);
    $('thing').onsubmit = async (ev) => {
      ev.preventDefault();
      const out = $app.querySelector('[data-result]');
      const body = { kind, name: $('tname').value.trim(), room_id: $('troom').value ? Number($('troom').value) : null };
      if (st.link) {
        if (!st.via) return say(out, 'Nhà chưa có bộ điều khiển iNIX để kết nối thiết bị này.', 'err');
        let config;
        if (st.link === 'rs485') {
          config = buildRs485Config(kind, st.protocol, $('c-model')?.value ?? st.cfg.model, $('c-addr')?.value ?? st.cfg.addr, $('c-ct')?.value ?? st.cfg.grid_ct);
        } else {
          config = { protocol: st.protocol };
          for (const f of fields) {
            const v = String(st.cfg[f] ?? '').trim();
            if (v) config[f] = NUM_FIELDS.includes(f) ? Number(v) : v;
          }
        }
        Object.assign(body, { link: st.link, via_device: st.via, config });
      }
      const r = await api('POST', `/v1/homes/${S.home.id}/things`, body).catch((e) => ({ status: 0, body: { error: msgOf(e) } }));
      if (![200, 201].includes(r.status)) return say(out, st.link === 'rs485' ? rs485Error(r) : errOf(r), 'err');
      S.addPrefill = null;
      await ensureHome(S.home.id, true);
      haptic('success');
      toast(`Đã thêm ${body.name}.`);
      nav(`#/thing/${idNum(r.body.id)}`, { replace: true });
    };
  };
  render();
}

// Thiết lập nhanh các thiết bị RS485 gắn bo năng lượng (thay thế script add_things.py).
function viewEnergySetup(d) {
  if (!can(MANAGE)) { toast('Chỉ chủ nhà, quản trị hoặc thợ lắp được cấu hình thiết bị.'); return nav(`#/dev/${encodeURIComponent(d.id)}`, { replace: true }); }
  const enc = encodeURIComponent(d.id);
  const linked = (S.things || []).filter((t) => String(t.via_device) === String(d.id) && t.link === 'rs485');
  const hasPair = (kind, proto) => linked.some((t) => t.kind === kind && (t.config?.protocol || 'modbus') === proto);
  let tab = 'quick';
  const render = () => {
    const hasSolar = hasPair('solar', 'modbus'), hasMeter = hasPair('energy_meter', 'modbus');
    const hasJk = hasPair('battery', 'jk_rs485'), hasBatMb = hasPair('battery', 'modbus');
    const defBat = hasJk ? (hasBatMb ? 'none' : 'modbus') : 'jk_rs485';
    $app.innerHTML = `${bar('Thiết bị RS485', true, '', devName(d))}
    <div class="seg" role="tablist">
      <button role="tab" aria-selected="${tab === 'quick'}" data-rstab="quick">Thiết lập nhanh</button>
      <button role="tab" aria-selected="${tab === 'single'}" data-rstab="single">Thêm từng thiết bị</button>
    </div>
    ${tab === 'quick' ? `<form class="panel" id="rsquick">
      <p class="small muted" style="margin-top:0">Tạo các thiết bị RS485 gắn bo năng lượng <b>${esc(devName(d))}</b>. Thiết bị cùng loại và giao thức đã có sẽ được giữ nguyên.</p>
      <label for="rs-model">Model biến tần</label>
      <select id="rs-model">${INV_MODELS.map(([k, l]) => option(k, l, 'deye_1p')).join('')}</select>
      <label for="rs-addr">Địa chỉ Modbus (1–247)</label>
      <input id="rs-addr" type="number" min="1" max="247" inputmode="numeric" value="1">
      <label for="rs-ct">Cảm biến dòng lưới (CT)</label>
      <select id="rs-ct">${GRID_CTS.map(([k, l]) => option(k, l, 'internal')).join('')}</select>
      <label for="rs-room">Phòng</label>${roomSelect('rs-room', d.room_id)}
      <h2>Thiết bị cần tạo</h2>
      <div class="stack">
        <div class="rs-item"><label class="check"><input type="checkbox" id="rs-en-solar" ${hasSolar ? '' : 'checked'}><b>Điện mặt trời</b>${hasSolar ? '<span class="soon">đã có</span>' : ''}</label>
          <input id="rs-n-solar" maxlength="64" value="Điện mặt trời" aria-label="Tên thiết bị điện mặt trời"></div>
        <div class="rs-item"><label class="check"><input type="checkbox" id="rs-en-meter" ${hasMeter ? '' : 'checked'}><b>Đồng hồ điện tổng</b>${hasMeter ? '<span class="soon">đã có</span>' : ''}</label>
          <input id="rs-n-meter" maxlength="64" value="Đồng hồ điện tổng" aria-label="Tên đồng hồ điện"></div>
        <div class="rs-item"><label for="rs-bat-proto" style="margin-top:0">Pin lưu trữ ${(hasJk || hasBatMb) ? '<span class="soon">đã có trên bo</span>' : ''}</label>
          <select id="rs-bat-proto">${option('jk_rs485', 'JK BMS (RS485 nội bộ)', defBat)}${option('modbus', 'Modbus (qua biến tần)', defBat)}${option('none', 'Không thêm pin', defBat)}</select>
          <input id="rs-n-bat" maxlength="64" value="Pin lưu trữ" aria-label="Tên pin lưu trữ" style="margin-top:8px"${defBat === 'none' ? ' hidden' : ''}></div>
      </div>
      <div class="actions"><button class="primary wide">Tạo thiết bị đã chọn</button></div>
      <p class="result" data-result></p>
    </form>` : `<div class="panel stack">
      <p class="small muted" style="margin:0">Chọn từng loại thiết bị RS485 để tự nhập tên và thông số riêng:</p>
      <ul class="list">
        ${RS485_KINDS.map((k) => `<li class="go" data-rsadd="${k}"><span class="lead">${I[KINDS[k].icon]}</span><div class="grow"><h3>${esc(KINDS[k].label)}</h3>
          <span class="tag">${k === 'battery' ? 'JK BMS RS485 hoặc Modbus' : 'Modbus RTU (Deye 1 pha / 3 pha)'}</span></div><span class="chev">${I.chev}</span></li>`).join('')}
      </ul>
    </div>`}
    ${linked.length ? `<h2>Đang gắn vào bo <span class="tag">${linked.length}</span></h2>
      <ul class="list">${linked.map((t) => `<li class="go" data-go="#/thing/${esc(t.id)}/settings"><span class="lead">${I[kindOf(t).icon]}</span>
        <div class="grow"><h3>${esc(t.name)}</h3><span class="tag">${esc(rs485Summary(t))}</span></div><span class="chev">${I.chev}</span></li>`).join('')}</ul>` : ''}`;
    $app.querySelectorAll('[data-rstab]').forEach((b) => (b.onclick = () => { haptic('select'); tab = b.dataset.rstab; render(); }));
    $app.querySelectorAll('[data-rsadd]').forEach((li) => (li.onclick = () => {
      const k = li.dataset.rsadd;
      S.addPrefill = { kind: k, link: 'rs485', via_device: d.id, config: { protocol: k === 'battery' ? 'jk_rs485' : 'modbus', model: 'deye_1p', addr: 1 } };
      nav(`#/devices/add/${k}`);
    }));
    const bp = document.getElementById('rs-bat-proto');
    if (bp) bp.onchange = () => { document.getElementById('rs-n-bat').hidden = bp.value === 'none'; };
    const form = document.getElementById('rsquick');
    if (form) form.onsubmit = async (ev) => {
      ev.preventDefault();
      const $ = (id) => document.getElementById(id);
      const out = form.querySelector('[data-result]');
      const btn = form.querySelector('.primary');
      const model = $('rs-model').value, addr = $('rs-addr').value, ct = $('rs-ct').value;
      const room = $('rs-room').value ? Number($('rs-room').value) : null;
      const want = [];
      if ($('rs-en-solar').checked) want.push({ kind: 'solar', name: $('rs-n-solar').value.trim() || 'Điện mặt trời', proto: 'modbus' });
      if ($('rs-en-meter').checked) want.push({ kind: 'energy_meter', name: $('rs-n-meter').value.trim() || 'Đồng hồ điện tổng', proto: 'modbus' });
      if ($('rs-bat-proto').value !== 'none') want.push({ kind: 'battery', name: $('rs-n-bat').value.trim() || 'Pin lưu trữ', proto: $('rs-bat-proto').value });
      if (!want.length) return say(out, 'Chọn ít nhất một thiết bị để tạo.', 'err');
      const todo = want.filter((w) => !hasPair(w.kind, w.proto));
      if (!todo.length) return say(out, 'Các thiết bị đã chọn đều đã có trên bo này.', 'ok');
      btn.disabled = true;
      say(out, 'Đang tạo thiết bị…');
      let created = 0, errs = [];
      for (const w of todo) {
        const body = { kind: w.kind, name: w.name, room_id: room, via_device: d.id, link: 'rs485', config: buildRs485Config(w.kind, w.proto, model, addr, ct) };
        const r = await api('POST', `/v1/homes/${S.home.id}/things`, body).catch((e) => ({ status: 0, body: { error: msgOf(e) } }));
        if ([200, 201].includes(r.status)) created++;
        else errs.push(`${w.name}: ${rs485Error(r)}`);
      }
      if (created) await ensureHome(S.home.id, true);
      btn.disabled = false;
      if (errs.length) {
        haptic('error');
        return say(out, errs.join(' · '), 'err');
      }
      haptic('success');
      toast(`Đã tạo ${created} thiết bị RS485.`);
      nav(`#/dev/${enc}`, { replace: true });
    };
  };
  render();
}

// Camera dò được trong mạng nhà: chỉ hỏi mật khẩu, điện thoại thử kết nối thật (lõi `cam_test`: đăng nhập + ảnh chụp), thấy
// hình mới cho lưu. Địa chỉ, cổng, giao thức, bo điều khiển đã điền sẵn từ màn dò, người dùng không phải biết.
function viewAddCamera(pre) {
  const cfg = { ...pre.config }, label = cfg.brand === 'dahua' ? 'Dahua' : 'Hikvision';
  const n = S.things.filter((t) => t.kind === 'camera').length + 1;
  let ok = null;
  $app.innerHTML = `${bar(`Camera ${label}`, true)}
  <form class="panel" id="cam">
    <div class="camview" id="ctest">${I.cam}<p>Nhập mật khẩu camera rồi bấm Kết nối thử để xem hình.</p></div>
    <label for="cuser">Tài khoản camera</label><input id="cuser" value="${esc(cfg.user || 'admin')}" autocapitalize="none" autocomplete="off" spellcheck="false">
    <label for="cpass">Mật khẩu camera</label><input id="cpass" type="password" autocomplete="off" placeholder="Mật khẩu đặt khi lắp camera">
    <div class="actions"><button type="button" class="wide" id="ctry">Kết nối thử</button></div>
    <div id="csave" hidden>
      <label for="tname">Tên</label><input id="tname" required maxlength="64">
      <label for="troom">Phòng</label>${roomSelect('troom', null)}
      <div class="actions"><button class="primary wide">Lưu camera</button></div>
    </div>
    <p class="small muted center">${esc(cfg.host)} · trong mạng nhà</p><p class="result" data-result></p>
  </form>`;
  const $ = (id) => document.getElementById(id), view = $('ctest'), save = $('csave'), btn = $('ctry');
  const reset = () => { ok = null; save.hidden = true; };
  $('cuser').oninput = $('cpass').oninput = reset;
  btn.onclick = async () => {
    const user = $('cuser').value.trim(), password = $('cpass').value;
    if (!user || !password) return toast('Nhập tài khoản và mật khẩu camera.');
    btn.disabled = true;
    btn.textContent = 'Đang kết nối…';
    const r = await invoke('cam_test', { host: cfg.host, port: Number(cfg.port) || 80, user, password, brand: cfg.brand }).catch((e) => ({ error: msgOf(e) }));
    if (!btn.isConnected) return;
    btn.disabled = false;
    btn.textContent = 'Kết nối thử';
    if (r.error || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(r.image || '')) {
      view.innerHTML = `${I.alert}<p>${esc(r.error || 'Camera không gửi ảnh.')}</p>`;
      return haptic('error');
    }
    ok = { user, password };
    view.innerHTML = `<img alt="Ảnh từ camera" src="${r.image}"><span class="camtime">${esc(r.model || label)}</span>`;
    const generic = /^(ip ?camera|camera ?\d*|embedded net dvr|)$/i;
    if (!$('tname').value) $('tname').value = r.name && !generic.test(r.name.trim()) ? r.name.trim() : `Camera ${n}`;
    save.hidden = false;
    haptic('success');
  };
  $('cam').onsubmit = async (ev) => {
    ev.preventDefault();
    if (!ok) return toast('Bấm Kết nối thử và thấy hình camera trước khi lưu.');
    const out = $app.querySelector('[data-result]');
    const via = pre.via_device || hubs()[0]?.id;
    if (!via) return say(out, 'Nhà chưa có bộ điều khiển iNIX để chuyển hình camera lên máy chủ.', 'err');
    const config = { protocol: cfg.protocol, host: cfg.host, port: Number(cfg.port) || 80, brand: cfg.brand, user: ok.user, password: ok.password };
    const body = { kind: 'camera', name: $('tname').value.trim(), room_id: $('troom').value ? Number($('troom').value) : null, link: 'wifi', via_device: via, config };
    const r = await api('POST', `/v1/homes/${S.home.id}/things`, body).catch((e) => ({ status: 0, body: { error: msgOf(e) } }));
    if (![200, 201].includes(r.status)) return say(out, errOf(r), 'err');
    S.addPrefill = null;
    await ensureHome(S.home.id, true);
    haptic('success');
    toast(`Đã thêm ${body.name}.`);
    nav(`#/thing/${idNum(r.body.id)}`, { replace: true });
  };
}

// Dò thiết bị trong nhà: chỉ chính điện thoại (Bluetooth + Wi-Fi mạng nhà). Máy chủ ở xa không biết trong nhà có gì.
function scanAll() {
  const here = location.hash;
  const sc = { here, at: Date.now(), phone: [], phoneDone: false, lan: [], lanDone: false };
  S.scan = sc;
  haptic('light');
  drawScan();
  invoke('ble_scan').then((list) => { sc.phone = Array.isArray(list) ? list : []; }).catch((e) => { sc.phoneErr = msgOf(e); })
    .finally(() => { sc.phoneDone = true; drawScan(); });
  // Mạng nhà (lõi `lan_scan`: thử TCP từng địa chỉ trên cổng Tuya/ESPHome/camera/Shelly).
  invoke('lan_scan').then((list) => { sc.lan = Array.isArray(list) ? list : []; }).catch((e) => { sc.lanErr = msgOf(e); })
    .finally(() => { sc.lanDone = true; drawScan(); });
}
function drawScan() {
  const sc = S.scan;
  const box = document.getElementById('found');
  if (!sc || !box || location.hash !== sc.here) return;
  const busy = !sc.phoneDone || !sc.lanDone;
  document.querySelector('.radar')?.classList.toggle('idle', !busy);
  const mine = (name) => S.devices.find((d) => `iNIX-${d.id.slice(-4)}` === name);
  // Chỉ hiện thứ thêm được ngay. Thiết bị Tuya (lõi vẫn nhận ra) cần Smart Life cấp khoá nên không hiện ở đây: đi mục
  // "Tuya / Smart Life" ở Kết nối khác.
  const phoneRows = sc.phone.filter((x) => !x.tuya).map(({ name }) => {
    const d = mine(name);
    // Thiết bị mới: chạm để ghép (màn hình ghép thẳng qua Bluetooth, bo cảm biến sang quét QR). Bo trong nhà luôn phát
    // Bluetooth để điều khiển tại chỗ; màn hình trong nhà chỉ phát khi mất Wi-Fi, nên chạm là ghép lại để đổi Wi-Fi.
    const pair = !d || !isHub(d);
    return `<li class="go" ${pair ? `data-ble="${esc(name)}"` : `data-go="#/dev/${esc(encodeURIComponent(d.id))}"`}><span class="lead">${I[d ? devIcon(d) : 'chip']}</span>
      <div class="grow"><h3>${esc(d ? devName(d) : name)}</h3><span class="tag">${!d ? 'Thiết bị iNIX mới · Chạm để thêm' : pair ? 'Đã có trong nhà · Chạm để nối lại Wi-Fi' : 'Đã có trong nhà'}</span></div><span class="chev">${I.chev}</span></li>`;
  });
  // Thiết bị điện thoại thấy trong mạng nhà.
  const ownHosts = new Set(S.things.map((t) => t.config?.host).filter(Boolean));
  const lanList = sc.lan.filter((d) => d.kind !== 'tuya');
  const brandOf = (b) => (b ? b[0].toUpperCase() + b.slice(1) : '');
  const lanRows = lanList.map((d, i) => `<li class="go" data-lan="${i}"><span class="lead">${I[KINDS[d.kind]?.icon || 'plug']}</span><div class="grow"><h3>${esc([KINDS[d.kind]?.label, brandOf(d.brand)].filter(Boolean).join(' '))}</h3>
      <span class="tag">${esc(d.host)} · trong mạng nhà${ownHosts.has(d.host) ? ' · đã có trong nhà' : ''}</span></div><span class="chev">${I.chev}</span></li>`);
  const n = phoneRows.length + lanRows.length;
  document.getElementById('scanmsg').textContent = busy
    ? `Đang dò…${n ? ` đã thấy ${n} thiết bị` : ''}`
    : n ? `Thấy ${n} thiết bị.` : (sc.phoneErr && sc.lanErr ? `Không dò được: ${sc.lanErr}` : 'Chưa thấy thiết bị mới. Kiểm tra thiết bị đã bật và ở gần, rồi dò lại hoặc quét mã QR.');
  if (!busy && n && !sc.buzzed) { sc.buzzed = true; haptic('success'); }
  box.hidden = !n;
  box.innerHTML = phoneRows.concat(lanRows).join('');
  box.querySelectorAll('[data-ble]').forEach((li) => (li.onclick = () => { S.add = { step: 2, ble: li.dataset.ble }; nav('#/devices/add/qr'); }));
  box.querySelectorAll('[data-lan]').forEach((li) => (li.onclick = () => {
    const d = lanList[Number(li.dataset.lan)];
    const kind = KINDS[d.kind] ? d.kind : 'switch';
    const config = { protocol: d.protocol, host: d.host, port: d.port, ...(d.brand ? { brand: d.brand } : {}) };
    S.addPrefill = { kind, name: '', link: 'wifi', via_device: hubs()[0]?.id, config };
    nav(`#/devices/add/${kind}`);
  }));
}

// Tuya / Smart Life: GET /v1/me/tuya → {configured, demo, linked}; danh sách; đưa vào nhà qua một bo.
// Mã QR đăng nhập Smart Life + hỏi trạng thái. Mỗi lần lấy mã mới thì vòng hỏi cũ dừng (tuyaRun); rời trang cũng dừng.
let tuyaRun = 0;
// Lấy mã QR đăng nhập Smart Life. Mã Tuya chỉ sống khoảng 3 phút và mã mới thay mã cũ, nên hết hạn thì tự lấy mã mới (tối đa
// 3 lần) để người dùng không phải nhập lại; luôn nhắc lưu lại ảnh mới. Trả false nếu máy chủ từ chối (đã báo lỗi).
async function tuyaLink(code, renew = 0) {
  const p = await api('POST', '/v1/me/tuya/link', { user_code: code });
  if (![200, 201].includes(p.status)) { toast(errOf(p)); return false; }
  if (p.body?.linked) { haptic('success'); viewTuya(); return true; }
  if (!PHOTO_RE.test(p.body?.qr_image || '')) { toast('Máy chủ chưa gửi mã QR, thử lại sau.'); return false; }
  tuyaQr(p.body.qr_image, Number(p.body.expires_in) || 180, code, renew);
  return true;
}
function tuyaQr(qr, seconds, code, renew) {
  const run = ++tuyaRun, box = document.getElementById('tqr'), until = Date.now() + seconds * 1000;
  const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  box.innerHTML = `<div class="panel tqr"><img src="${esc(qr)}" alt="Mã QR đăng nhập Smart Life">
    <p class="center"><b id="tleft">Quét trong ${mmss(seconds)}</b></p>
    <ol class="tsteps"><li>Bấm <b>Lưu ảnh mã QR</b> (hoặc quét bằng máy khác).</li>
      <li>Mở app Smart Life, bấm nút quét ở góc trên, chọn <b>ảnh vừa lưu</b>.</li>
      <li>Bấm <b>Xác nhận đăng nhập</b> rồi quay lại iNIX.</li></ol>
    ${renew ? '<p class="small muted center">Đây là mã mới, ảnh lưu trước đó không dùng được nữa.</p>' : ''}
    <div class="actions"><button type="button" class="primary wide" id="tsave">Lưu ảnh mã QR</button></div></div>`;
  document.activeElement?.blur(); // ẩn bàn phím
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  document.getElementById('tsave').onclick = async () => {
    const [meta, b64] = qr.split(',');
    const f = new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'ma-qr-smart-life.png', { type: meta.slice(5, meta.indexOf(';')) });
    if (!navigator.canShare?.({ files: [f] })) return toast('Máy này chưa lưu được ảnh từ app, hãy quét bằng máy khác.');
    try { await navigator.share({ files: [f], title: 'Mã QR Smart Life' }); } catch {}
  };
  const tick = async () => {
    if (run !== tuyaRun || !box.isConnected) return;
    const r = await api('GET', '/v1/me/tuya/link').catch(() => null);
    if (run !== tuyaRun || !box.isConnected) return;
    const left = Math.round((until - Date.now()) / 1000);
    if (r?.body?.state === 'linked') { haptic('success'); toast('Đã liên kết Smart Life.'); return viewTuya(); }
    if (r?.body?.state === 'expired' || left <= 0) {
      if (renew < 3) return void tuyaLink(code, renew + 1);
      box.innerHTML = '<p class="center muted">Mã QR đã hết hạn. Bấm "Lấy mã QR" để thử lại.</p>';
      return;
    }
    document.getElementById('tleft').textContent = `Quét trong ${mmss(left)}`;
    setTimeout(tick, 2000);
  };
  setTimeout(tick, 2000);
}

async function viewTuya() {
  const head = bar('Tuya / Smart Life', true);
  const st = await api('GET', '/v1/me/tuya').catch(() => null);
  if (unsupported(st) || !st.body?.configured) {
    $app.innerHTML = `${head}<div class="devhead"><div class="pic">${I.link}</div></div>
    <p class="empty">Đưa thiết bị đang dùng app Smart Life hoặc Tuya sang iNIX: máy chủ chưa được cấu hình kết nối Tuya.</p>`;
    return;
  }
  if (!st.body.linked) {
    // Liên kết thật (API §13): Mã người dùng Smart Life → máy chủ trả ảnh QR → quét bằng app Smart Life → app hỏi trạng
    // thái mỗi 2 giây tới khi "linked" / "expired". Máy chủ chạy thử (demo) liên kết ngay, không có QR.
    $app.innerHTML = `${head}<div class="devhead"><div class="pic">${I.link}</div></div>
    <p class="muted center">Thiết bị Tuya chỉ điều khiển được bằng khoá do Tuya cấp khi ghép. Liên kết tài khoản Smart Life một lần rồi chọn thiết bị để thêm.${st.body.demo ? ' (Máy chủ đang chạy thử với thiết bị mẫu.)' : ''}</p>
    <form id="tlink" class="panel"><label for="tcode">Mã người dùng Smart Life</label>
      <input id="tcode" required maxlength="64" autocapitalize="none" autocomplete="off" spellcheck="false" placeholder="Ví dụ: aB3dE9">
      <p class="small muted">Trong app Smart Life: Tôi → Cài đặt → Tài khoản và bảo mật → Mã người dùng.</p>
      <div class="actions"><button class="primary wide">Lấy mã QR</button></div></form>
    <div id="tqr"></div>`;
    document.getElementById('tlink').onsubmit = async (ev) => {
      ev.preventDefault();
      tuyaLink(document.getElementById('tcode').value.trim());
    };
    return;
  }
  const r = await api('GET', `/v1/me/tuya/devices?home=${S.home.id}`).catch((e) => ({ status: 0, body: { error: msgOf(e) } }));
  const failed = r.status !== 200;
  const list = failed ? [] : Array.isArray(r.body) ? r.body : r.body?.devices || [];
  $app.innerHTML = `${head}
  <p class="muted">Chọn thiết bị và phòng muốn đưa vào ${esc(S.home.name)}. Máy chủ điều khiển qua Smart Life, không cần bộ điều khiển iNIX.</p>
  <ul class="list tlist">${list.map((d) => {
    // Phòng gợi ý của máy chủ (tên phòng iNIX có trong tên thiết bị); phải là phòng của nhà này.
    const sug = S.home.rooms.some((x) => x.id === idNum(d.room_id)) ? idNum(d.room_id) : null;
    const pick = !d.imported && can(MANAGE) ? `<select class="troom" data-troom="${esc(d.id)}" aria-label="Phòng của ${esc(d.name)}"><option value="">Chưa xếp phòng</option>${S.home.rooms.map((x) => `<option value="${esc(x.id)}"${x.id === sug ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : '';
    return `<li><span class="lead">${I[KINDS[d.kind]?.icon || 'plug']}</span><div class="grow"><h3>${esc(d.name)}</h3>
      <span class="tag">${esc([KINDS[d.kind]?.label || d.kind, d.online === false ? 'mất kết nối' : ''].filter(Boolean).join(' · '))}</span>${pick}</div>
      ${d.imported ? '<span class="tag">Đã thêm</span>' : can(MANAGE) ? `<input type="checkbox" class="pick" data-tuya="${esc(d.id)}" checked aria-label="Chọn ${esc(d.name)}">` : ''}</li>`;
  }).join('') || `<li class="muted">${failed ? `Chưa tải được danh sách thiết bị từ Smart Life: ${esc(errOf(r))}` : 'Tài khoản Smart Life chưa có thiết bị nào.'}</li>`}</ul>
  ${can(MANAGE) ? (list.some((d) => !d.imported) ? '<div class="actions"><button class="primary wide" id="import">Thêm thiết bị đã chọn</button></div>' : '') : '<p class="small muted">Chủ nhà, quản trị hoặc thợ lắp mới thêm được thiết bị.</p>'}
  <p class="center"><button class="link danger" id="unlink">Gỡ liên kết Smart Life</button></p>`;
  const imp = document.getElementById('import');
  if (imp) imp.onclick = async () => {
    // Mỗi thiết bị một phòng; máy chủ điều khiển qua API Smart Life (link "cloud"), không cần bo trong nhà.
    const items = [...$app.querySelectorAll('[data-tuya]:checked')].map((x) => {
      const sel = [...$app.querySelectorAll('[data-troom]')].find((s) => s.dataset.troom === x.dataset.tuya);
      return { id: x.dataset.tuya, room_id: sel?.value ? Number(sel.value) : null };
    });
    if (!items.length) return toast('Chọn ít nhất một thiết bị.');
    imp.disabled = true;
    const p = await api('POST', `/v1/homes/${S.home.id}/tuya/import`, { items }).catch((e) => ({ status: 0, body: { error: msgOf(e) } }));
    imp.disabled = false;
    if (![200, 201].includes(p.status)) return toast(errOf(p));
    await ensureHome(S.home.id, true);
    haptic('success');
    toast(`Đã thêm ${(p.body?.things || items).length} thiết bị.`);
    nav('#/devices', { replace: true });
  };
  document.getElementById('unlink').onclick = async () => {
    if (!(await ask('Gỡ liên kết tài khoản Smart Life? Thiết bị đã thêm vẫn ở trong nhà.', { ok: 'Gỡ liên kết' }))) return;
    const p = await api('DELETE', '/v1/me/tuya');
    if (![200, 204].includes(p.status)) return toast(errOf(p));
    viewTuya();
  };
}

// ---------- vị trí nhà, tự báo về/rời nhà ----------

// Vị trí hiện tại: plugin của máy (iOS/Android), máy tính dùng API trình duyệt.
async function position() {
  try {
    let p = await invoke('plugin:geolocation|check_permissions');
    if (p.location !== 'granted') p = await invoke('plugin:geolocation|request_permissions', { permissions: ['location'] });
    if (p.location !== 'granted') throw new Error('chưa được cho phép dùng vị trí');
    const r = await invoke('plugin:geolocation|get_current_position', { options: { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 } });
    return { lat: r.coords.latitude, lon: r.coords.longitude };
  } catch (e) {
    if (!navigator.geolocation || /cho phép/.test(msgOf(e))) throw e;
    return new Promise((ok, no) => navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lon: p.coords.longitude }), () => no(new Error('không lấy được vị trí')), { timeout: 10000 }));
  }
}
function meters(a, b) {
  const R = 6371000, rad = Math.PI / 180;
  const x = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
const presenceOn = () => S.home && pref(`presence:${S.home.id}`, '0') === '1';
let presenceAt = 0;
// Khi mở app hoặc quay lại app: đo khoảng cách tới nhà, đổi trạng thái thì báo máy chủ (chạy tự động hoá "về/rời nhà").
async function checkPresence(force) {
  const h = S.home;
  if (!presenceOn() || !can(HISTORY) || h.lat == null || h.lon == null || (!force && Date.now() - presenceAt < 5 * 60000)) return;
  presenceAt = Date.now();
  try {
    const here = await position();
    const present = meters(here, { lat: Number(h.lat), lon: Number(h.lon) }) <= num(h.radius_m, 150);
    if (!force && pref(`present:${h.id}`, '') === String(present)) return;
    const r = await api('POST', `/v1/homes/${h.id}/presence`, { present });
    if ([200, 204].includes(r.status)) setPref(`present:${h.id}`, String(present));
  } catch {}
}

function viewPlace() {
  const h = S.home;
  const owner = can(PEOPLE);
  const where = h.lat != null ? `${Number(h.lat).toFixed(5)}, ${Number(h.lon).toFixed(5)}` : 'Chưa đặt';
  $app.innerHTML = `${bar('Vị trí nhà', true, '', h.name)}
  <form class="panel" id="place">
    <label for="addr">Địa chỉ</label><input id="addr" maxlength="200" autocomplete="street-address" value="${esc(h.address || '')}" ${owner ? '' : 'disabled'}>
    <label>Toạ độ</label><p class="row between" style="margin:0"><span>${esc(where)}</span>${owner ? `<button type="button" class="link" id="here">${I.pin} Dùng vị trí hiện tại</button>` : ''}</p>
    <label for="radius">Bán kính tính là "ở nhà"</label><select id="radius" ${owner ? '' : 'disabled'}>${[100, 150, 300, 500, 1000].map((m) => option(m, m >= 1000 ? '1 km' : `${m} m`, num(h.radius_m, 150))).join('')}</select>
    ${owner ? '<div class="actions"><button class="primary wide">Lưu</button></div>' : ''}
  </form>
  ${can(HISTORY) ? `<ul class="list" style="margin-top:14px"><li><div class="grow"><h3>Tự báo khi về hoặc rời nhà</h3><span class="tag">Mỗi lần mở app, iNIX so vị trí của bạn với nhà để chạy tự động hoá theo vị trí. ${pref(`present:${h.id}`, '') === 'true' ? 'Đang ở nhà.' : pref(`present:${h.id}`, '') === 'false' ? 'Đang ở ngoài.' : ''}</span></div>
    <button class="switch" role="switch" aria-checked="${presenceOn()}" id="pres" aria-label="Tự báo khi về hoặc rời nhà" ${h.lat == null ? 'disabled' : ''}></button></li></ul>
    ${h.lat == null ? '<p class="small muted" style="margin-top:8px">Cần đặt toạ độ nhà trước.</p>' : ''}` : ''}`;
  const draft = { lat: h.lat, lon: h.lon };
  const here = document.getElementById('here');
  if (here) here.onclick = async () => {
    try {
      Object.assign(draft, await position());
      haptic('success');
      here.previousElementSibling.textContent = `${draft.lat.toFixed(5)}, ${draft.lon.toFixed(5)} (chưa lưu)`;
    } catch (e) { toast(`Không lấy được vị trí: ${msgOf(e)}`); }
  };
  const form = document.getElementById('place');
  if (owner) form.onsubmit = async (ev) => {
    ev.preventDefault();
    const body = { address: document.getElementById('addr').value.trim(), radius_m: Number(document.getElementById('radius').value), ...(draft.lat != null ? { lat: draft.lat, lon: draft.lon } : {}) };
    const r = await api('PATCH', `/v1/homes/${h.id}`, body);
    if (![200, 204].includes(r.status)) return toast(errOf(r));
    await ensureHome(h.id, true);
    haptic('success');
    toast('Đã lưu vị trí nhà.');
    viewPlace();
  };
  const pres = document.getElementById('pres');
  if (pres) pres.onclick = async () => {
    const on = !presenceOn();
    setPref(`presence:${h.id}`, on ? '1' : '0');
    pres.setAttribute('aria-checked', on);
    haptic('select');
    if (on) { await checkPresence(true); viewPlace(); }
  };
}

// ---------- tự động ----------

const DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const EVENTS = { motion: 'có chuyển động', open: 'cửa mở', close: 'cửa đóng', smoke: 'có khói', gas: 'rò gas', leak: 'rò nước', clear: 'trở lại bình thường' };
function daysText(days = []) {
  const s = [...days].sort().join();
  return !days.length || days.length === 7 ? 'Hằng ngày' : s === '1,2,3,4,5' ? 'T2–T6' : s === '6,7' ? 'Cuối tuần' : [...days].sort().map((d) => DAYS[d - 1]).join(', ');
}
const srcName = (x) => (x.thing != null ? findThing(x.thing)?.name || 'Thiết bị đã xoá' : x.device ? nameOf(x.device) : '');
function autoText(a) {
  const t = a.trigger || {};
  const R = READINGS[t.key];
  let s = t.type === 'time' ? `${t.at} · ${daysText(t.days)}`
    : t.type === 'sensor' ? `Khi ${R?.label || t.key} ${t.op === '<' ? 'dưới' : 'trên'} ${nf.format(num(t.value, 0))}${R?.unit ? ` ${R.unit}` : ''} · ${srcName(t)}`
    : t.type === 'presence' ? (t.event === 'leave' ? 'Khi có người rời nhà' : 'Khi có người về nhà')
    : `Khi ${EVENTS[t.event] || t.event} · ${srcName(t)}`;
  for (const c of a.conditions || []) {
    if (c.type === 'time_between') s += ` · ${c.from}–${c.to}`;
    if (c.type === 'presence') s += c.state === 'nobody_home' ? ' · nhà vắng' : ' · có người ở nhà';
    if (c.type === 'armed') s += c.armed ? ' · đang bật an ninh' : ' · đã tắt an ninh';
  }
  return s;
}

const autoList = (list, empty) => (list.length ? `<ul class="list">${list.map((a) => `
  <li class="go" data-go="#/auto/rule/${esc(a.id)}"><span class="lead">${I[{ time: 'clock', event: 'shield', presence: 'pin' }[a.trigger?.type] || 'auto']}</span>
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
  const swipe = { left: tabs[i + 1] && href(tabs[i + 1][0]), right: tabs[i - 1] && href(tabs[i - 1][0]) };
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

const ACTS = [['scene', 'Chạy kịch bản'], ['thing', 'Điều khiển thiết bị'], ['device', 'Máy lạnh (hồng ngoại)'], ['notify', 'Gửi thông báo']];
const LEVELS = [['info', 'Thông tin'], ['warn', 'Cảnh báo'], ['urgent', 'Khẩn cấp']];
const actType = (a) => (a.scene != null ? 'scene' : a.notify != null ? 'notify' : a.thing != null ? 'thing' : 'device');
// Thiết bị đặt được trạng thái; khách/thợ lắp không đưa khoá, cổng, cửa cuốn vào tự động hoá (máy chủ trả 403).
const ctlThings = () => S.things.filter((t) => (kindOf(t).on || ['curtain', ...LOCKS].includes(t.kind)) && mayControl(t));
function setOptions(t) {
  if (!t) return [];
  if (t.kind === 'curtain') return [['{"position":100}', 'Mở'], ['{"position":0}', 'Đóng']];
  if (t.kind === 'door_lock') return [['{"locked":true}', 'Khoá']];
  if (t.kind === 'gate' || t.kind === 'rolling_door') return [['{"open":false}', 'Đóng'], ['{"open":true}', 'Mở']];
  return [['{"on":true}', 'Bật'], ['{"on":false}', 'Tắt']];
}
function actDefault(k) {
  const t = ctlThings()[0];
  return { scene: { scene: S.scenes?.[0]?.id }, thing: { thing: t?.id, set: JSON.parse(setOptions(t)[0]?.[0] || '{}') },
    device: { device: S.devices[0]?.id, do: 'ac', args: { code: 'on' } }, notify: { notify: '', level: 'info' } }[k];
}
// Sự kiện mỗi loại cảm biến báo được (cloud/src/things.rs KINDS).
const KIND_EVENTS = { door_sensor: ['open', 'close'], motion_sensor: ['motion', 'clear'], smoke_sensor: ['smoke', 'clear'], gas_sensor: ['gas', 'clear'],
  leak_sensor: ['leak', 'clear'], camera: ['motion'], gate: ['open', 'close'], rolling_door: ['open', 'close'] };

async function viewRuleEdit(id, type) {
  if (!can(MANAGE)) return nav('#/auto', { replace: true });
  const autos = await loadAutos();
  if (autos === false) { toast('Tự động hoá sẽ có khi máy chủ hỗ trợ.'); return nav('#/auto/schedule', { replace: true }); }
  if (!S.scenes) await loadScenes().catch(() => {});
  const base = id === 'new' ? null : autos.find((a) => String(a.id) === id);
  if (id !== 'new' && !base) return nav('#/auto', { replace: true });
  const seed = S.ruleSeed || {};
  S.ruleSeed = null;
  const sensors = S.devices.filter(hasAir);
  const evThings = S.things.filter((t) => KIND_EVENTS[t.kind]);
  const defaults = {
    time: () => ({ type: 'time', at: '06:00', days: [1, 2, 3, 4, 5, 6, 7] }),
    sensor: () => ({ type: 'sensor', device: sensors[0]?.id, key: 'co2' in (sensors[0]?.reported || {}) ? 'co2' : 'nhiet_do', op: '>', value: 1000 }),
    event: () => ({ type: 'event', thing: evThings[0]?.id, event: KIND_EVENTS[evThings[0]?.kind]?.[0] || 'motion' }),
    presence: () => ({ type: 'presence', event: 'arrive' }),
  };
  const draft = base ? JSON.parse(JSON.stringify(base)) : {
    name: '', enabled: true,
    trigger: (type === 'sensor' && sensors.length ? defaults.sensor : type === 'sensor' && evThings.length ? defaults.event : defaults.time)(),
    conditions: [],
    actions: seed.thing != null ? [{ thing: seed.thing, set: { on: true } }] : seed.device ? [{ device: seed.device, do: 'ac', args: { code: 'on' } }] : [],
    else_actions: [],
  };
  draft.conditions ||= [];
  draft.actions ||= [];
  draft.else_actions ||= [];
  const cond = (type) => draft.conditions.find((c) => c.type === type);
  const setCond = (type, c) => { draft.conditions = draft.conditions.filter((x) => x.type !== type).concat(c ? [{ type, ...c }] : []); };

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
    if (t.type === 'presence') return `<label for="tpres">Khi</label><select id="tpres">${option('arrive', 'Có người về nhà', t.event)}${option('leave', 'Có người rời nhà', t.event)}</select>
      <p class="small muted" style="margin-top:8px">App trên điện thoại báo khi bạn tới hoặc rời nhà (bật ở Khác → Vị trí nhà).</p>`;
    const th = findThing(t.thing) || evThings[0];
    return `<label for="tthing">Thiết bị</label><select id="tthing">${evThings.map((x) => option(x.id, x.name, t.thing)).join('')}</select>
      <label for="tev">Sự kiện</label><select id="tev">${(KIND_EVENTS[th?.kind] || []).map((k) => option(k, EVENTS[k] || k, t.event)).join('')}</select>`;
  }
  function actionForm(list, a, i) {
    const k = actType(a);
    const body = k === 'scene' ? `<select data-af="${i}" data-k="scene" aria-label="Kịch bản">${(S.scenes || []).map((sc) => option(sc.id, sc.name, a.scene)).join('')}</select>`
      : k === 'thing' ? `<select data-af="${i}" data-k="thing" aria-label="Thiết bị">${ctlThings().map((x) => option(x.id, x.name, a.thing)).join('')}</select>
          <select data-af="${i}" data-k="set" aria-label="Việc">${setOptions(findThing(a.thing)).map(([v, l]) => option(v, l, JSON.stringify(a.set))).join('')}</select>`
      : k === 'device' ? `<select data-af="${i}" data-k="device" aria-label="Bộ điều khiển">${S.devices.filter(hasAir).map((d) => option(d.id, devName(d), a.device)).join('')}</select>
          <select data-af="${i}" data-k="code" aria-label="Lệnh máy lạnh">${AC_CODES.map(([c, l]) => option(c, l, a.args?.code)).join('')}</select>`
      : `<input data-af="${i}" data-k="notify" maxlength="200" placeholder="Ví dụ: Phát hiện rò nước ở bếp" value="${esc(a.notify)}" aria-label="Nội dung thông báo">
          <select data-af="${i}" data-k="level" aria-label="Mức thông báo">${LEVELS.map(([v, l]) => option(v, l, a.level || 'info')).join('')}</select>`;
    return `<div class="panel step stack" data-list="${list}"><div class="row between"><select data-atype="${i}" aria-label="Loại việc">${ACTS.map(([x, l]) => option(x, l, k)).join('')}</select>
      <button type="button" class="link danger" data-adel="${i}">Bỏ</button></div>${body}</div>`;
  }
  function render() {
    const t = draft.trigger;
    const win = cond('time_between'), pres = cond('presence'), armed = cond('armed');
    $app.innerHTML = `${bar(base ? 'Sửa tự động hoá' : 'Tự động hoá mới', true)}
    <form id="rule" class="stack">
      <div class="panel"><label for="aname">Tên</label><input id="aname" required maxlength="64" placeholder="Ví dụ: Tưới vườn buổi sáng" value="${esc(draft.name)}"></div>
      <h2>Khi</h2>
      <div class="seg four" role="tablist">${[['time', 'Giờ', true], ['sensor', 'Số đo', sensors.length], ['event', 'Sự kiện', evThings.length], ['presence', 'Vị trí', true]]
        .map(([k, l, ok]) => `<button type="button" role="tab" aria-selected="${t.type === k}" data-ttype="${k}" ${ok ? '' : 'disabled'}>${l}</button>`).join('')}</div>
      <div class="panel">${triggerForm(t)}</div>
      <h2>Nếu (tuỳ chọn)</h2>
      <div class="panel"><label class="check"><input type="checkbox" id="win" ${win ? 'checked' : ''}> Trong khung giờ</label>
        ${win ? `<div class="row" style="margin-top:10px"><input type="time" id="wfrom" value="${esc(win.from)}" aria-label="Từ"><span class="muted">đến</span><input type="time" id="wto" value="${esc(win.to)}" aria-label="Đến"></div>` : ''}
        <label for="cpres">Người ở nhà</label><select id="cpres">${option('', 'Không xét', pres?.state || '')}${option('someone_home', 'Có người ở nhà', pres?.state)}${option('nobody_home', 'Nhà vắng', pres?.state)}</select>
        <label for="carmed">Chế độ an ninh</label><select id="carmed">${option('', 'Không xét', armed ? String(armed.armed) : '')}${option('true', 'Đang bật', armed ? String(armed.armed) : '')}${option('false', 'Đã tắt', armed ? String(armed.armed) : '')}</select></div>
      <h2>Thì</h2>
      ${draft.actions.map((a, i) => actionForm('actions', a, i)).join('') || '<p class="small muted">Chưa có việc nào.</p>'}
      <button type="button" data-add="actions">${I.plus} Thêm việc</button>
      ${draft.conditions.length ? `<h2>Không thì</h2><p class="small muted">Chạy khi sự kiện xảy ra mà điều kiện ở trên sai.</p>
        ${draft.else_actions.map((a, i) => actionForm('else_actions', a, i)).join('')}
        <button type="button" data-add="else_actions">${I.plus} Thêm việc khi điều kiện sai</button>` : ''}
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
    if ($('#tthing')) $('#tthing').onchange = (e) => { t.thing = Number(e.target.value); t.event = KIND_EVENTS[findThing(t.thing)?.kind]?.[0]; render(); };
    if ($('#tev')) $('#tev').onchange = (e) => (t.event = e.target.value);
    if ($('#tpres')) $('#tpres').onchange = (e) => (t.event = e.target.value);
    $('#win').onchange = (e) => { setCond('time_between', e.target.checked ? { from: '18:00', to: '06:00' } : null); render(); };
    if ($('#wfrom')) $('#wfrom').onchange = (e) => (win.from = e.target.value);
    if ($('#wto')) $('#wto').onchange = (e) => (win.to = e.target.value);
    $('#cpres').onchange = (e) => { setCond('presence', e.target.value ? { state: e.target.value } : null); render(); };
    $('#carmed').onchange = (e) => { setCond('armed', e.target.value ? { armed: e.target.value === 'true' } : null); render(); };
    const listOf = (el) => draft[el.closest('[data-list]').dataset.list];
    $app.querySelectorAll('[data-atype]').forEach((sel) => (sel.onchange = () => { listOf(sel)[sel.dataset.atype] = actDefault(sel.value); render(); }));
    $app.querySelectorAll('[data-adel]').forEach((b) => (b.onclick = () => { listOf(b).splice(Number(b.dataset.adel), 1); render(); }));
    $app.querySelectorAll('[data-af]').forEach((el) => (el[el.tagName === 'INPUT' ? 'oninput' : 'onchange'] = () => {
      const a = listOf(el)[el.dataset.af];
      const v = el.value;
      if (el.dataset.k === 'scene') a.scene = Number(v);
      else if (el.dataset.k === 'thing') { a.thing = Number(v); a.set = JSON.parse(setOptions(findThing(a.thing))[0][0]); render(); }
      else if (el.dataset.k === 'set') a.set = JSON.parse(v);
      else if (el.dataset.k === 'device') a.device = v;
      else if (el.dataset.k === 'code') a.args = { code: v };
      else if (el.dataset.k === 'level') a.level = v;
      else a.notify = v;
    }));
    $app.querySelectorAll('[data-add]').forEach((b) => (b.onclick = () => {
      draft[b.dataset.add].push(actDefault(S.scenes?.length ? 'scene' : ctlThings().length ? 'thing' : S.devices.length ? 'device' : 'notify'));
      render();
    }));
    $('#rule').onsubmit = async (ev) => {
      ev.preventDefault();
      if (draft.trigger.type === 'time' && !draft.trigger.days.length) return toast('Chọn ít nhất một ngày trong tuần.');
      if (!draft.actions.length) return toast('Thêm ít nhất một việc cần làm.');
      if ([...draft.actions, ...draft.else_actions].some((a) => a.notify === '')) return toast('Nhập nội dung thông báo.');
      const body = { name: draft.name.trim(), enabled: draft.enabled !== false, trigger: draft.trigger, conditions: draft.conditions,
        actions: draft.actions, else_actions: draft.conditions.length ? draft.else_actions : [] };
      const r = base ? await api('PATCH', `/v1/homes/${S.home.id}/automations/${base.id}`, body) : await api('POST', `/v1/homes/${S.home.id}/automations`, body);
      if (![200, 201, 204].includes(r.status)) return toast(r.status === 403 ? 'Khách và thợ lắp không đặt khoá cửa, cổng, cửa cuốn vào tự động hoá.' : errOf(r));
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
  const lab = (ts) => {
    const d = new Date(ts * 1000);
    if (range === 'day') return `${d.getHours()}h`;
    if (range === 'week') return ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][d.getDay()];
    if (range === 'year') return `T${d.getMonth() + 1}`;
    return d.getDate();
  };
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

async function energyData(range, thingId = null) {
  const q = thingId != null ? `&thing=${encodeURIComponent(thingId)}` : '';
  const r = await api('GET', `/v1/homes/${S.home.id}/energy?range=${range}${q}`).catch(() => null);
  return unsupported(r) ? false : r.status === 200 ? r.body : null;
}

function kpis(e, range) {
  const total = num(e.range_kwh, (e.buckets || []).reduce((a, b) => a + num(b[1], 0), 0));
  const price = Number(pref('kwh-price', 3000));
  const cost = e.cost_vnd ?? total * price;
  const prev = (RANGES.find((x) => x[0] === range) || RANGES[0])[2];
  const ch = e.change_pct;
  const change = ch == null ? '' : `<small class="${ch <= 0 ? 'down' : 'up'}">${ch <= 0 ? '↓' : '↑'} ${nf.format(Math.abs(ch))}% ${ch <= 0 ? 'ít hơn' : 'nhiều hơn'} ${prev}</small>`;
  return `<div class="kpis"><div class="kpi"><span>Tổng điện năng</span><i>${I.bolt}</i><b>${nf.format(total)} <small>kWh</small></b>${change}</div>
    <button class="kpi" id="price"><span>Tiền điện${e.cost_vnd == null ? ' (ước tính)' : ''}</span><i>₫</i><b>${vnd.format(cost)}</b>${change}</button></div>`;
}

async function viewEnergy() {
  const sys = energySystem();
  const range = S.energyRange || (sys.hasSystem ? 'day' : 'week');
  const flow = sys.hasSystem ? `<div data-eflow="" data-ef-title="1" data-ef-link="0">${energyFlowHtml(null, { title: true, linkEnergy: false })}</div>` : '';
  const energyList = () => {
    const devs = S.devices.filter((d) => d.model === 'energy');
    const ths = (S.things || []).filter((t) => RS485_KINDS.includes(t.kind));
    if (!devs.length && !ths.length) return '';
    return `<h2>Thiết bị năng lượng</h2><ul class="list">
      ${devs.map((d) => `<li class="go" data-go="#/dev/${esc(encodeURIComponent(d.id))}"><span class="lead${d.online ? '' : ' off'}">${I.energy}</span>
        <div class="grow"><h3>${esc(devName(d))}</h3><span class="tag">${esc(MODELS[d.model])} · ${d.online ? 'Đang kết nối' : esc(offline(d))}</span></div><span class="chev">${I.chev}</span></li>`).join('')}
      ${ths.map((t) => `<li class="go" data-go="#/thing/${esc(t.id)}"><span class="lead${t.online === false ? ' off' : ''}">${I[kindOf(t).icon]}</span>
        <div class="grow"><h3>${esc(t.name)}</h3><span class="tag" data-ts="${esc(t.id)}">${esc(thingStatus(t))}</span></div><span class="chev">${I.chev}</span></li>`).join('')}
    </ul>`;
  };
  const head = `${bar('Năng lượng', true, '', S.home.name)}<div class="seg" role="tablist">${RANGES.map(([k, l]) => `<button role="tab" aria-selected="${k === range}" data-range-btn="${k}">${l}</button>`).join('')}</div>`;
  $app.innerHTML = `${head}${flow}<p class="muted">Đang tải…</p>`;

  const meters = (S.things || []).filter((t) => t.kind === 'energy_meter');
  const meterId = sys.meter && (sys.meter.link === 'rs485' || meters.length > 1) ? sys.meter.id : null;
  const hours = { day: 24, week: 168, month: 720, year: 2160 }[range] || 24;
  const nowTs = Math.floor(Date.now() / 1000);
  const start = range === 'day' ? Math.floor((nowTs + 25200) / 86400) * 86400 - 25200 : nowTs - hours * 3600;
  const end = range === 'day' ? start + 86400 : nowTs;
  const fetchHist = (thing, key) => (!thing
    ? Promise.resolve([])
    : api('GET', `/v1/homes/${S.home.id}/history?device=${encodeURIComponent(`thing:${thing.id}`)}&key=${key}&hours=${hours}`)
      .then((r) => (r?.status === 200 ? r.body?.points || [] : []))
      .then((pts) => pts.filter((p) => Number(p[0]) >= start && Number(p[0]) <= end))
      .catch(() => []));

  const [e, pvPts, loadPts, gridPts, battPts, socPts] = await Promise.all([
    energyData(range, meterId),
    ...(sys.hasSystem
      ? [fetchHist(sys.solar, 'pv_w'), fetchHist(sys.solar, 'load_w'), fetchHist(sys.meter, 'power_w'), fetchHist(sys.batt, 'power_w'), fetchHist(sys.batt, 'soc')]
      : [Promise.resolve([]), Promise.resolve([]), Promise.resolve([]), Promise.resolve([]), Promise.resolve([])]),
  ]);

  const hist = { range, start, end, series: { pv: pvPts, load: loadPts, grid: gridPts, batt: battPts, soc: socPts } };
  const distModel = sys.hasSystem ? energyDistModel(sys, hist, e || null, range) : null;
  let distMode = S.energyDistMode || pref('energy-dist-mode', 'donut');
  if (!['donut', 'sankey'].includes(distMode)) distMode = 'donut';
  const deyeWidgets = sys.hasSystem
    ? `${energyHistoryHtml(hist)}<div id="edist">${energyDistHtml(distModel, distMode)}</div>${energyEcoHtml(distModel.pv, range)}`
    : '';

  if (e === false) {
    $app.innerHTML = `${head}${flow}${deyeWidgets}${sys.hasSystem ? '' : `<div class="devhead"><div class="pic">${I.bolt}</div></div>`}
    <p class="empty">Theo dõi điện năng sẽ có khi máy chủ hỗ trợ. Cần đồng hồ điện hoặc ổ cắm đo điện trong nhà; app sẽ hiện tổng kWh, tiền điện, thiết bị tốn điện nhất.</p>${energyList()}`;
  } else if (!e) {
    $app.innerHTML = `${head}${flow}${deyeWidgets}<p class="empty">Không tải được số liệu điện năng.</p>${energyList()}`;
  } else {
    const total = num(e.range_kwh, 0) || (e.top || []).reduce((a, b) => a + num(b.kwh, 0), 0) || 1;
    const share = (kwh) => Math.min(100, Math.round((num(kwh, 0) / total) * 100));
    $app.innerHTML = `${head}${flow}${deyeWidgets}${kpis(e, range)}
    <div class="panel"><div class="row between"><h3>Tổng quan</h3>${e.power_w != null ? `<span class="tag">Đang dùng ${esc(fmtW(e.power_w, true).text)}</span>` : ''}</div>${bars(e.buckets, range)}</div>
    ${e.top?.length ? `<h2>Tốn điện nhiều nhất</h2><ul class="list">${e.top.map((x) => {
      const t = findThing(x.thing);
      return `<li ${t ? `class="go" data-go="#/thing/${esc(t.id)}"` : ''}><span class="lead">${I[t ? kindOf(t).icon : 'bolt']}</span><div class="grow"><div class="row between"><h3>${esc(t?.name || x.name || 'Thiết bị')}</h3><span class="tag">${nf.format(num(x.kwh, 0))} kWh · ${share(x.kwh)}%</span></div>
        <div class="meter"><i style="width:${share(x.kwh)}%"></i></div></div>${t ? `<span class="chev">${I.chev}</span>` : ''}</li>`;
    }).join('')}</ul>` : ''}
    ${e.by_room?.length ? `<h2>Theo phòng</h2><ul class="list">${e.by_room.map((x) => `<li><span class="lead">${I.rooms}</span><div class="grow"><div class="row between"><h3>${esc(x.room_id == null ? 'Chung (không thuộc phòng)' : roomName(idNum(x.room_id)))}</h3><span class="tag">${nf.format(num(x.kwh, 0))} kWh · ${share(x.kwh)}%</span></div>
      <div class="meter"><i style="width:${share(x.kwh)}%"></i></div></div></li>`).join('')}</ul>` : ''}
    ${energyList()}`;
  }
  if (sys.hasSystem) {
    bindEnergyHistory($app.querySelector('[data-eh]'), hist);
    const bindDist = () => {
      const box = document.getElementById('edist');
      if (!box) return;
      box.querySelectorAll('[data-dist-mode]').forEach((b) => (b.onclick = () => {
        const m = b.dataset.distMode;
        if (!['donut', 'sankey'].includes(m) || m === distMode) return;
        distMode = m;
        S.energyDistMode = m;
        setPref('energy-dist-mode', m);
        haptic('select');
        box.innerHTML = energyDistHtml(distModel, distMode);
        bindDist();
      }));
    };
    bindDist();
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
  if (t.kind === 'energy_meter') {
    const [rw, rm, hp] = await Promise.all([
      api('GET', `/v1/homes/${S.home.id}/energy?range=week&thing=${t.id}`).catch(() => null),
      api('GET', `/v1/homes/${S.home.id}/energy?range=month&thing=${t.id}`).catch(() => null),
      api('GET', `/v1/homes/${S.home.id}/history?device=${encodeURIComponent(`thing:${t.id}`)}&key=power_w&hours=24`).catch(() => null),
    ]);
    const w = rw?.status === 200 ? rw.body : null, m = rm?.status === 200 ? rm.body : null;
    const pts = hp?.status === 200 ? hp.body?.points || [] : [];
    const price = Number(pref('kwh-price', 3000));
    $app.innerHTML = `${head}
      ${w || m ? `<div class="kpis">
        <div class="kpi"><span>7 ngày qua</span><i>${I.bolt}</i><b>${nf.format(num(w?.range_kwh, 0))} <small>kWh</small></b>${w?.today_kwh != null ? `<small>Hôm nay ${nf.format(num(w.today_kwh, 0))} kWh</small>` : ''}</div>
        <div class="kpi"><span>30 ngày qua</span><i>₫</i><b>${nf.format(num(m?.month_kwh ?? m?.range_kwh, 0))} <small>kWh</small></b><small>${vnd.format(m?.cost_vnd ?? num(m?.range_kwh, 0) * price)}</small></div>
      </div>` : ''}
      ${w?.buckets?.length ? `<div class="panel"><h3>Điện mua theo ngày (7 ngày)</h3>${bars(w.buckets, 'week')}</div>` : ''}
      <div class="panel" style="margin-top:12px"><h3>Công suất lưới 24 giờ</h3>${chart(pts, 'power_w', 24)}</div>
      <button class="panel rowbtn" data-go="#/more/energy"><span>Năng lượng cả nhà<b>Xem chi tiết</b></span>${I.chev}</button>`;
    return;
  }
  if (t.kind === 'solar' || t.kind === 'battery') {
    const keys = t.kind === 'solar' ? [['pv_w', 'Công suất mặt trời 24 giờ'], ['load_w', 'Tải nhà 24 giờ']]
      : [['soc', 'Dung lượng pin (SOC) 24 giờ'], ['power_w', 'Công suất sạc / xả 24 giờ']];
    const res = await Promise.all(keys.map(([k]) => api('GET', `/v1/homes/${S.home.id}/history?device=${encodeURIComponent(`thing:${t.id}`)}&key=${k}&hours=24`).catch(() => null)));
    $app.innerHTML = `${head}
      ${keys.map(([k, title], i) => `<div class="panel" style="margin-bottom:12px"><h3>${title}</h3>${chart(res[i]?.status === 200 ? res[i].body?.points || [] : [], k, 24)}</div>`).join('')}
      <button class="panel rowbtn" data-go="#/more/energy"><span>Luồng năng lượng nhà<b>Xem tổng quan</b></span>${I.chev}</button>`;
    return;
  }
  const [w, m] = await Promise.all([energyData('week'), energyData('month')]);
  const mine = (e) => (e && e.top || []).find((x) => idNum(x.thing) === t.id);
  const pct = (e) => Math.round((num(mine(e)?.kwh, 0) / (num(e?.range_kwh, 0) || 1)) * 100);
  const price = Number(pref('kwh-price', 3000));
  if (!w || (!mine(w) && !mine(m))) {
    $app.innerHTML = `${head}<div class="devhead"><div class="pic">${I.bolt}</div></div>
    <p class="empty">${w === false ? 'Máy chủ chưa có số liệu điện năng.' : 'Thiết bị này không đo điện năng riêng, hoặc dùng ít điện nên chưa vào nhóm tốn điện nhất của nhà.'}</p>`;
    return;
  }
  $app.innerHTML = `${head}<div class="kpis">
    <div class="kpi"><span>7 ngày qua</span><i>${I.bolt}</i><b>${nf.format(num(mine(w)?.kwh, 0))} <small>kWh</small></b><small>${pct(w)}% điện của nhà</small></div>
    <div class="kpi"><span>30 ngày qua</span><i>₫</i><b>${nf.format(num(mine(m)?.kwh, 0))} <small>kWh</small></b><small>khoảng ${vnd.format(num(mine(m)?.kwh, 0) * price)}</small></div></div>
    <button class="panel rowbtn" data-go="#/more/energy"><span>Điện năng cả nhà<b>Xem chi tiết</b></span>${I.chev}</button>`;
}

// ---------- môi trường ----------

// Đồng hồ nửa vòng: dải màu xanh → vàng → cam → đỏ theo ngưỡng của chỉ số (lv), phần đã đạt đậm, phần còn lại mờ,
// nút tròn ở vị trí hiện tại.
function gauge(frac, big, small, lv = [0.33, 0.66]) {
  const f = Math.max(0, Math.min(1, frac));
  const a = Math.PI * (1 - f);
  const kx = 115 + 95 * Math.cos(a), ky = 125 - 95 * Math.sin(a);
  const [g, y] = lv.map((x) => Math.round(Math.max(0, Math.min(1, x)) * 100));
  const arc = 'M20 125 A95 95 0 0 1 210 125';
  return `<div class="gauge"><svg viewBox="0 0 230 150" aria-hidden="true">
    <defs><linearGradient id="gaugeg" x1="20" y1="0" x2="210" y2="0" gradientUnits="userSpaceOnUse">
      <stop offset="0" style="stop-color:var(--good)"/><stop offset="${g}%" style="stop-color:var(--good)"/><stop offset="${Math.round((g + y) / 2)}%" style="stop-color:var(--fair)"/>
      <stop offset="${y}%" style="stop-color:#f97316"/><stop offset="100%" style="stop-color:var(--bad)"/></linearGradient></defs>
    <path d="${arc}" fill="none" stroke="url(#gaugeg)" stroke-width="14" stroke-linecap="round" opacity=".22"/>
    <path d="${arc}" fill="none" stroke="url(#gaugeg)" stroke-width="14" stroke-linecap="round" pathLength="100" stroke-dasharray="${(f * 100).toFixed(1)} 100"/>
    <circle cx="${kx.toFixed(1)}" cy="${ky.toFixed(1)}" r="10" class="g-knob"/>
    <text x="115" y="104" text-anchor="middle" font-size="40" font-weight="650">${esc(big)}</text><text x="115" y="128" text-anchor="middle" font-size="14" class="g-sub">${esc(small)}</text></svg></div>`;
}

async function viewEnv() {
  const env = envOf(S.devices);
  const weather = await loadWeather();
  const lvl = airLevel(env);
  const main = env.pm25 != null ? ['pm25', env.pm25] : env.co2 != null ? ['co2', env.co2] : null;
  const firstWith = (k) => S.devices.find((d) => d.online && d.reported?.[k] != null);
  $app.innerHTML = `${bar('Môi trường', true, liveBadge(), S.home.name)}
  <div class="panel center envhero ${lvl}">${main ? gauge(main[1] / READINGS[main[0]].max, nf.format(Math.round(main[1])), `${READINGS[main[0]].label} ${READINGS[main[0]].unit}`, READINGS[main[0]].lv.map((x) => x / READINGS[main[0]].max)) : gauge(0, '–', 'Chưa có số đo')}
    <h2 style="margin:0">${esc(airWord(env))}</h2><p class="small muted">Trung bình các bộ cảm biến đang kết nối.</p></div>
  ${weather ? `<div class="panel row outdoor"><span class="lead sky-${sky(weather)[0]}">${I[sky(weather)[0]]}</span><div class="grow"><h3>Ngoài trời ${deg(weather.temp)} · ${esc(sky(weather)[1])}</h3><span class="tag">Độ ẩm ${nf.format(weather.humidity)}%${weather.pm25 != null ? ` · PM2.5 ${nf.format(weather.pm25)}` : ''}${weather.aqi != null ? ` · AQI ${nf.format(weather.aqi)}` : ''}</span></div></div>` : ''}
  <h2>Trong nhà</h2>
  <div class="aqgrid">${Object.keys(env).map((k) => {
    const d = firstWith(k);
    return aqCard(k, env[k], d && can(HISTORY) ? `#/dev/${encodeURIComponent(d.id)}/h/${k}` : '#/more/env');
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
  const locks = S.things.filter((t) => LOCKS.includes(t.kind));
  const cams = S.things.filter((t) => t.kind === 'camera');
  const sensors = S.things.filter((t) => ['door_sensor', 'motion_sensor', 'smoke_sensor', 'gas_sensor', 'leak_sensor'].includes(t.kind));
  if (sec) S.home.armed = !!sec.armed;
  const row = (i) => `<li class="go" data-go="${esc(i.href)}"><span class="lead${i.online ? '' : ' off'}">${I[i.icon]}</span><div class="grow"><h3>${esc(i.name)}</h3>
    <span class="tag">${esc(roomName(i.room))} · <span ${i.t ? `data-ts="${i.t.id}"` : ''}>${esc(i.t ? thingStatus(i.t) : smoke(i.d) ? 'Phát hiện khói' : i.d.online ? 'Không có khói' : offline(i.d))}</span></span></div>${i.t ? toggleOf(i.t) : ''}<span class="chev">${I.chev}</span></li>`;
  $app.innerHTML = `${bar('An ninh', true, '', S.home.name)}
  <div class="stage${sec?.armed ? ' on' : ''}"><button class="bigbtn" id="arm" ${sec && can(HISTORY) ? '' : 'disabled'} aria-label="${sec?.armed ? 'Tắt' : 'Bật'} chế độ an ninh">${I.shield}</button>
    <p><b>${sec ? (sec.armed ? 'Đang bật an ninh' : 'Đã tắt an ninh') : 'Chế độ an ninh sắp có'}</b></p>
    <p class="small muted">${sec ? (sec.armed ? 'Cửa mở, chuyển động sẽ báo ngay về máy.' : 'Chạm để bật khi ra khỏi nhà.') : 'Khi máy chủ hỗ trợ, bật một chạm khi ra khỏi nhà; cửa mở hay có chuyển động sẽ báo ngay.'}</p></div>
  ${locks.length ? `<h2>Khoá và cổng</h2><ul class="list">${locks.map((t) => row(itemOf(t))).join('')}</ul>` : ''}
  ${cams.length ? `<h2>Camera</h2><div class="grid cams">${cams.map((t) => `<button class="camcard" data-go="#/thing/${esc(t.id)}" data-cam="${esc(t.id)}">${I.cam}<span>${esc(t.name)}</span><small>${esc(roomName(t.room_id))}</small></button>`).join('')}</div>` : ''}
  <h2>Cảm biến</h2><ul class="list">${sensors.map((t) => row(itemOf(t))).concat(S.devices.filter(hasAir).map((d) => row(itemOfDev(d)))).join('') || '<li class="muted">Chưa có cảm biến.</li>'}</ul>
  ${sec?.recent?.length ? `<h2>Gần đây</h2><ul class="list">${sec.recent.map((e) => `<li><span class="lead">${I[{ motion: 'motion', open: 'door', smoke: 'flame', leak: 'drop' }[e.event] || 'bell']}</span>
    <div class="grow"><h3>${esc(e.name || srcName(e))}: ${esc(EVENTS[e.event] || e.event)}</h3><span class="tag">${esc(ago(num(e.ts, 0)))}</span></div></li>`).join('')}</ul>` : ''}`;
  camThumbs();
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
  <ul class="list">${li('#/ai', 'spark', 'Trợ lý iNIX', 'Điều khiển và hỏi về nhà bằng lời')}</ul>
  <h2>Nhà</h2><ul class="list">
    ${li('#/more/homes', 'home', 'Nhà của tôi', esc(`${S.home.name} · ${ROLES[S.home.role] || S.home.role}`))}
    ${can(PEOPLE) ? li('#/more/members', 'users', 'Thành viên', `${(S.home.members || []).length} người`) : ''}
    ${li('#/devices', 'chip', 'Tất cả thiết bị', `${items().length} thiết bị`)}
    ${li('#/rooms', 'rooms', 'Phòng', `${S.home.rooms.length} phòng`)}
    ${li('#/more/place', 'pin', 'Vị trí nhà', esc(S.home.address || (presenceOn() ? 'Tự báo khi về/rời nhà' : 'Dùng cho tự động hoá theo vị trí')))}</ul>
  <h2>Theo dõi</h2><ul class="list">
    ${li('#/more/env', 'wind', 'Môi trường', esc(airWord(envOf(S.devices))))}
    ${li('#/more/security', 'shield', 'An ninh & Camera')}
    ${li('#/more/energy', 'bolt', 'Năng lượng')}
    ${li('#/alerts', 'bell', 'Thông báo của nhà')}
    ${can(HISTORY) ? li('#/more/activity', 'log', 'Nhật ký hoạt động') : ''}</ul>
  <h2>Bảng điều khiển</h2><ul class="list">
    ${li('#/panel', 'rooms', 'Mở bảng điều khiển', 'Cho iPad gắn tường: đồng hồ, thời tiết, an ninh, thiết bị, kịch bản, camera; màn hình luôn sáng')}</ul>
  <h2>Cài đặt</h2><ul class="list">
    ${li('#/more/theme', 'palette', 'Giao diện', `${(ACCENTS.find((a) => a[0] === pref('accent', ACCENTS[0][0])) || ['', 'Tuỳ chọn'])[1]} · ${MODES.find((m) => m[0] === pref('mode', 'dark'))[1]}`, `<span class="swatch mini" style="background:${esc(pref('accent', ACCENTS[0][0]))}"></span>`)}
    ${li('#/more/notify', 'bell', 'Cảnh báo trên máy')}
    ${li('#/more/tuya', 'link', 'Tuya / Smart Life', 'Đưa thiết bị từ app khác sang')}
    <li class="go" id="server"><span class="lead">${I.server}</span><div class="grow"><h3>Máy chủ</h3><span class="tag">${esc(S.server)}</span></div><span class="chev">${I.chev}</span></li></ul>
  <div class="actions"><button class="danger wide" id="out">${I.logout} Đăng xuất</button></div>
  <p class="small muted center" style="margin-top:16px" id="ver">iNIX</p>`;
  Promise.resolve().then(() => invoke('plugin:app|version')).then((v) => { const el = document.getElementById('ver'); if (el) el.textContent = `iNIX ${v}`; }).catch(() => {});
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
  ${can(MANAGE) ? `<h2>Ảnh ${esc(S.home.name)}</h2><div class="panel"><div class="photofield" id="hphoto"></div></div>` : ''}
  <h2>Vào nhà được mời</h2>
  <form id="invite" class="row"><input id="icode" placeholder="Mã mời" required autocapitalize="none" autocomplete="off" spellcheck="false" aria-label="Mã mời"><button class="primary" style="flex:0 0 auto">Vào nhà</button></form>
  <p class="small muted" style="margin-top:8px">Mã nằm cuối liên kết mời (inix.vn/moi/…). Chủ nhà cũng có thể thêm thẳng email hoặc số điện thoại của bạn.</p>
  <h2>Tạo nhà mới</h2>
  <form id="newhome" class="panel"><label for="hname">Tên nhà</label><input id="hname" placeholder="Ví dụ: Nhà Đà Lạt" required>
    <label>Ảnh nhà</label><div class="photofield" id="nphoto"></div>
    <div class="actions"><button class="primary wide">Tạo nhà</button></div></form>`;
  document.getElementById('invite').onsubmit = (ev) => { ev.preventDefault(); acceptInvite(document.getElementById('icode').value); };
  $app.querySelectorAll('[data-home]').forEach((li) => (li.onclick = () => switchHome(Number(li.dataset.home))));
  const npf = photoField(document.getElementById('nphoto'), null, 'img/home.jpg');
  document.getElementById('newhome').onsubmit = (ev) => { ev.preventDefault(); createHome(document.getElementById('hname').value.trim(), npf.get()); };
  const box = document.getElementById('hphoto');
  if (box) {
    // Ảnh nhà đang ở: chọn xong lưu luôn (không có nút Lưu riêng).
    photoField(box, photoOf('home', S.home), 'img/home.jpg', async (pick) => {
      const msg = await applyPhoto('home', S.home.id, pick);
      await ensureHome(S.home.id, true).catch(() => {});
      toast(msg.trim() || (pick ? 'Đã đổi ảnh nhà.' : 'Đã về ảnh mặc định.'));
    });
  }
}

// Mã mời: dán cả liên kết inix.vn/moi/<mã> cũng được.
async function acceptInvite(text) {
  const code = String(text).trim().split('/').pop();
  if (!code) return;
  const r = await api('POST', '/v1/invites/accept', { code });
  if (![200, 201].includes(r.status)) return toast(r.status === 404 ? 'Mã mời không đúng hoặc đã hết hạn.' : errOf(r));
  S.homes = null;
  haptic('success');
  toast('Đã vào nhà được mời.');
  const id = idNum(r.body?.home ?? r.body?.id);
  if (id) { stopEvents(); setPref('home', id); S.home = null; }
  nav('#/', { replace: true });
}

async function createHome(name, photo) {
  const r = await api('POST', '/v1/homes', { name });
  if (r.status !== 201) return toast(errOf(r));
  const extra = idNum(r.body?.id) ? await applyPhoto('home', idNum(r.body.id), photo) : '';
  if (extra) toast(extra.trim());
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
    <label>Ảnh nhà</label><div class="photofield" id="nphoto"></div>
    <div class="actions"><button class="primary wide">Tạo nhà</button></div></form>
  <p class="small muted center" style="margin-top:14px">Được mời vào nhà người khác? Nhờ chủ nhà thêm email hoặc số điện thoại của bạn, rồi kéo xuống để tải lại.</p>
  <p class="center"><button class="link" id="out">Đăng xuất</button></p>`;
  const npf = photoField(document.getElementById('nphoto'), null, 'img/home.jpg');
  document.getElementById('newhome').onsubmit = (ev) => { ev.preventDefault(); createHome(document.getElementById('hname').value.trim(), npf.get()); };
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
  <h2>Hình nền</h2>
  <p class="small muted">Ảnh</p>
  <div class="bgpick">${PHOTO_BGS.map(([k, l]) => `<button class="bgopt" data-lightbg="${k}" aria-pressed="${k === pref('lightbg', 'sun')}"><span class="bgprev" data-bg="${k}"></span><span>${l}</span></button>`).join('')}</div>
  <p class="small muted">Màu (chế độ sáng)</p>
  <div class="bgpick">${LIGHT_BGS.map(([k, l]) => `<button class="bgopt" data-lightbg="${k}" aria-pressed="${k === pref('lightbg', 'sun')}"><span class="bgprev" data-bg="${k}"></span><span>${l}</span></button>`).join('')}</div>
  <h2>Xem trước</h2>
  <div class="tiles"><div class="tile on"><div class="tile-head"><div><h3>Đèn trần</h3><span>Phòng khách</span></div></div><div class="tile-art"><span class="glow">${I.bulb}</span></div><div class="tile-foot"><span>Đang bật · 80%</span></div></div>
    <div class="tile"><div class="tile-head"><div><h3>Máy lạnh</h3><span>Phòng ngủ</span></div></div><div class="tile-art">${ring(26, '°', 'Đang tắt', 0)}</div><div class="tile-foot"><span>Đang tắt</span></div></div></div>`;
  const pick = (c) => { setPref('accent', c); applyTheme(); haptic('select'); viewTheme(); };
  $app.querySelectorAll('[data-accent]').forEach((b) => (b.onclick = () => pick(b.dataset.accent)));
  document.getElementById('custom').onchange = (e) => pick(e.target.value);
  $app.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => { setPref('mode', b.dataset.mode); applyTheme(); haptic('select'); viewTheme(); }));
  $app.querySelectorAll('[data-lightbg]').forEach((b) => (b.onclick = () => {
    setPref('lightbg', b.dataset.lightbg);
    // Nền màu chỉ có ở chế độ sáng: chọn khi đang tối thì chuyển sang sáng để thấy ngay. Ảnh dùng được cả hai chế độ.
    if (!b.dataset.lightbg.startsWith('img-') && pref('mode', 'dark') === 'dark') setPref('mode', 'light');
    applyTheme(); haptic('select'); viewTheme();
  }));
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

// ---------- bảng điều khiển (iPad gắn tường làm trung tâm) ----------

const DOW = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
function clockText() {
  const d = new Date();
  return { time: d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }), date: `${DOW[d.getDay()]}, ${d.getDate()} tháng ${d.getMonth() + 1}` };
}
let panelClock = null;
// Toàn màn hình, không thanh tab; màn hình luôn sáng; thoát phải xác nhận bằng mã máy / Face ID.
async function viewPanel() {
  const h = S.home;
  const [scenes, weather] = await Promise.all([S.scenes || loadScenes().catch(() => []), loadWeather()]);
  if (S.home !== h) return;
  setPref('panel', '1');
  document.body.classList.add('panelmode');
  invoke('keep_awake', { on: true }).catch(() => {});
  const env = envOf(S.devices);
  const room = S.panelRoom ?? 'fav';
  const all = items();
  const shown = room === 'fav' ? all.filter((i) => isFav(i.key)) : all.filter((i) => i.room === room);
  const cams = S.things.filter((t) => t.kind === 'camera');
  const c = clockText();
  const armed = !!S.home.armed;
  $app.innerHTML = `<div class="pwrap">
  <aside class="pside">
    <div class="pclock"><b id="ptime">${c.time}</b><span id="pdate">${c.date}</span><span class="tag">${esc(h.name)}</span></div>
    <button class="pweather" data-go-panel="#/more/env">
      <span>${I.thermo}<b>${deg(env.nhiet_do)}</b><small>Trong nhà</small></span>
      <span>${I.drop}<b>${env.do_am == null ? '–' : `${Math.round(env.do_am)}%`}</b><small>Độ ẩm</small></span>
      ${weather ? `<span class="sky-${sky(weather)[0]}">${I[sky(weather)[0]]}<b>${deg(weather.temp)}</b><small>${esc(sky(weather)[1])}</small></span>` : ''}
    </button>
    ${airCards(env, weather).replace(/<div class="row between">.*?<\/div>/s, '')}
    ${hazCards(hazards())}
    ${can(HISTORY) ? `<button class="parm${armed ? ' on' : ''}" id="parm">${I.shield}<span>${armed ? 'Đang bật an ninh' : 'An ninh đang tắt'}<small>${armed ? 'Chạm để tắt' : 'Chạm để bật khi ra khỏi nhà'}</small></span></button>` : ''}
    <button class="link small pexit" id="pexit">${I.logout} Thoát bảng điều khiển</button>
  </aside>
  <section class="pmain">
    <div class="hscroll prooms">${[['fav', 'Yêu thích']].concat(h.rooms.map((r) => [r.id, r.name])).map(([k, l]) => `<button class="chip" aria-pressed="${k === room}" data-proom="${esc(k)}">${esc(l)}</button>`).join('')}</div>
    <div id="ptiles">${shown.length ? tiles(shown) : '<p class="empty">Chưa có thiết bị ở đây.</p>'}</div>
    ${scenes.length ? `<h2>Kịch bản</h2><div class="quick">${scenes.slice(0, 12).map((sc) => `<button data-quick="${esc(sc.id)}">${icon(sc.icon)}<span>${esc(sc.name)}</span></button>`).join('')}</div>` : ''}
    ${cams.length ? `<h2>Camera</h2><div class="grid cams">${cams.map((t) => `<button class="camcard" data-cam="${esc(t.id)}" data-panelcam="t:${esc(t.id)}">${I.cam}<span>${esc(t.name)}</span><small>${esc(roomName(t.room_id))}</small></button>`).join('')}</div>` : ''}
  </section></div>`;
  clearInterval(panelClock);
  panelClock = setInterval(() => {
    if (!document.getElementById('ptime')) return clearInterval(panelClock);
    const n = clockText();
    document.getElementById('ptime').textContent = n.time;
    document.getElementById('pdate').textContent = n.date;
  }, 15000);
  const roomTiles = (k) => { const list = k === 'fav' ? items().filter((i) => isFav(i.key)) : items().filter((i) => i.room === k); return list.length ? tiles(list) : '<p class="empty">Chưa có thiết bị ở đây.</p>'; };
  S.pager = {
    el: document.getElementById('ptiles'), keys: ['fav'].concat(h.rooms.map((r) => r.id)), cur: () => S.panelRoom ?? 'fav', html: roomTiles,
    commit: (k) => {
      S.panelRoom = k;
      $app.querySelectorAll('[data-proom]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.proom === String(k))));
      $app.querySelector(`[data-proom="${k}"]`)?.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
    },
  };
  $app.querySelectorAll('[data-proom]').forEach((b) => (b.onclick = () => {
    const next = b.dataset.proom === 'fav' ? 'fav' : Number(b.dataset.proom);
    if (next === (S.panelRoom ?? 'fav')) return;
    haptic('select');
    const keys = ['fav'].concat(h.rooms.map((r) => r.id));
    const dir = keys.indexOf(next) > keys.indexOf(S.panelRoom ?? 'fav') ? 'swap-l' : 'swap-r';
    S.panelRoom = next;
    $app.querySelectorAll('[data-proom]').forEach((x) => x.setAttribute('aria-pressed', x === b));
    const list = next === 'fav' ? items().filter((i) => isFav(i.key)) : items().filter((i) => i.room === next);
    swapIn(document.getElementById('ptiles'), list.length ? tiles(list) : '<p class="empty">Chưa có thiết bị ở đây.</p>', dir);
  }));
  $app.querySelectorAll('[data-quick]').forEach((b) => (b.onclick = () => runScene(scenes.find((x) => String(x.id) === b.dataset.quick), null, b)));
  $app.querySelectorAll('[data-panelcam]').forEach((b) => (b.onclick = () => openSheet(b.dataset.panelcam)));
  $app.querySelectorAll('[data-go-panel]').forEach((b) => (b.onclick = () => openEnvSheet()));
  const arm = document.getElementById('parm');
  if (arm) arm.onclick = async () => {
    if (armed && !(await confirmUser('Tắt chế độ an ninh'))) return;
    const r = await api('POST', `/v1/homes/${h.id}/security`, { armed: !armed });
    if (![200, 204].includes(r.status)) return toast(errOf(r));
    S.home.armed = !armed;
    haptic('success');
    viewPanel();
  };
  document.getElementById('pexit').onclick = async () => {
    if (!(await confirmUser('Thoát bảng điều khiển'))) return;
    exitPanel();
    nav('#/', { replace: true });
  };
}
function exitPanel() {
  setPref('panel', '0');
  clearInterval(panelClock);
  document.body.classList.remove('panelmode');
  invoke('keep_awake', { on: false }).catch(() => {});
}
// Bảng điều khiển: chạm thời tiết mở số đo trong nhà dạng tấm (không rời bảng).
function openEnvSheet() {
  const env = envOf(S.devices);
  closeSheet(true);
  const box = document.createElement('div');
  box.className = 'modal dwrap';
  box.innerHTML = `<section class="dsheet" role="dialog" aria-modal="true" aria-label="Môi trường trong nhà" data-key="env">
    <div class="grab" aria-hidden="true"></div>
    <header class="dhead"><div class="grow"><h2>Môi trường trong nhà</h2><span class="tag">${esc(airWord(env))}</span></div><button class="iconbtn cancel" aria-label="Đóng">${I.x}</button></header>
    <div class="readings">${Object.keys(env).map((k) => `<div class="reading"><div class="k">${level(k, env[k]) ? `<span class="lv ${level(k, env[k])}"></span>` : ''}${esc(READINGS[k].label)}</div><div class="v">${nf.format(Math.round(env[k] * 10) / 10)}<small>${READINGS[k].unit}</small></div></div>`).join('')}</div>
  </section>`;
  document.body.append(box);
  lockPage(true);
  requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('open')));
  box.addEventListener('click', (e) => { if (e.target === box || e.target.closest('.cancel')) closeSheet(); });
}
