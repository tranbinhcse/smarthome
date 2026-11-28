// Thiết bị trong nhà (things: đèn, rèm, máy lạnh, khoá…) và bo iNIX, gom chung thành "mục" để hiện ô, danh sách.
// Hợp đồng: cloud/README.md (bảng route), ghi chú backend-thiet-bi-hub-2026-11-20.md. Bo là hub: thing đi qua bo
// bằng `link` (wifi, ble, ir, rf, zigbee, matter, rs485) hoặc là thiết bị ảo (`virtual`, đặt là đổi ngay).

const KINDS = {
  light: { label: 'Đèn', icon: 'bulb', group: 'light', on: true },
  dimmer: { label: 'Đèn chỉnh độ sáng', icon: 'bulb', group: 'light', on: true },
  rgb: { label: 'Đèn màu', icon: 'bulb', group: 'light', on: true },
  ac: { label: 'Máy lạnh', icon: 'snow', group: 'climate', on: true },
  fan: { label: 'Quạt', icon: 'fan', group: 'climate', on: true },
  air_purifier: { label: 'Máy lọc không khí', icon: 'wind', group: 'climate', on: true },
  climate_sensor: { label: 'Cảm biến nhiệt ẩm', icon: 'thermo', group: 'climate' },
  curtain: { label: 'Rèm cửa', icon: 'curtain', group: 'curtain' },
  tv: { label: 'TV', icon: 'tv', group: 'media', on: true },
  speaker: { label: 'Loa', icon: 'speaker', group: 'media', on: true },
  remote: { label: 'Remote hồng ngoại, RF', icon: 'remote', group: 'media' },
  door_lock: { label: 'Khoá cửa', icon: 'lock', group: 'security' },
  gate: { label: 'Cổng', icon: 'gate', group: 'security' },
  rolling_door: { label: 'Cửa cuốn', icon: 'garage', group: 'security' },
  camera: { label: 'Camera', icon: 'cam', group: 'security', on: true },
  door_sensor: { label: 'Cảm biến cửa', icon: 'door', group: 'security' },
  motion_sensor: { label: 'Cảm biến chuyển động', icon: 'motion', group: 'security' },
  smoke_sensor: { label: 'Cảm biến khói', icon: 'flame', group: 'security' },
  gas_sensor: { label: 'Cảm biến gas', icon: 'flame', group: 'security' },
  leak_sensor: { label: 'Cảm biến rò nước', icon: 'drop', group: 'security' },
  switch: { label: 'Công tắc', icon: 'switch', group: 'other', on: true },
  plug: { label: 'Ổ cắm', icon: 'plug', group: 'other', on: true },
  water_heater: { label: 'Bình nóng lạnh', icon: 'heater', group: 'other', on: true },
  valve: { label: 'Van nước', icon: 'drop', group: 'other', on: true },
  pump: { label: 'Máy bơm tưới', icon: 'sprout', group: 'other', on: true },
  energy_meter: { label: 'Đồng hồ điện', icon: 'bolt', group: 'energy' },
  solar: { label: 'Điện mặt trời', icon: 'sun', group: 'energy' },
  battery: { label: 'Pin lưu trữ', icon: 'battery', group: 'energy' },
};
const GROUPS = [['light', 'Chiếu sáng', 'bulb'], ['climate', 'Khí hậu', 'snow'], ['curtain', 'Rèm cửa', 'curtain'], ['media', 'Giải trí', 'speaker'],
  ['security', 'An ninh & Camera', 'shield'], ['energy', 'Điện năng', 'bolt'], ['sensor', 'Bộ điều khiển', 'chip'], ['other', 'Khác', 'plug']];
const LINKS = { wifi: 'Wi-Fi', ble: 'Bluetooth', ir: 'Hồng ngoại', rf: 'Sóng RF', zigbee: 'Zigbee', matter: 'Matter', rs485: 'RS485', cloud: 'Smart Life' };
// Thiết bị cần bo nhưng bo đã bị gỡ khỏi nhà (via_device null, không ảo, không qua Smart Life): máy chủ trả 409 khi điều khiển.
const unbound = (t) => !t.via_device && !t.virtual && !!t.link && t.link !== 'cloud';
const T_AC_MODES = [['cool', 'Làm mát', 'snow'], ['heat', 'Sưởi', 'sun'], ['dry', 'Hút ẩm', 'drop'], ['fan', 'Quạt', 'fan'], ['auto', 'Tự động', 'auto']];
const T_FANS = [['1', 'Gió 1'], ['2', 'Gió 2'], ['3', 'Gió 3'], ['auto', 'Tự động']];
const SPEEDS = [['1', 'Tốc độ 1'], ['2', 'Tốc độ 2'], ['3', 'Tốc độ 3']];
const SOURCES = { local: 'Trong máy', online: 'Trực tuyến', bluetooth: 'Bluetooth', aux: 'AUX' };
// Nút chọn nguồn phát chỉ có biểu tượng (chữ rớt dòng trên điện thoại); tên nằm ở aria-label/title.
const SOURCE_ICON = { local: 'sd', online: 'cloud', bluetooth: 'bt', aux: 'aux' };
const srcSeg = (cur, cls = 'seg') => `<div class="${cls} srcseg">${Object.entries(SOURCES).map(([v, l]) => `<button aria-selected="${cur === v}" aria-label="${l}" title="${l}" data-set="${esc(JSON.stringify({ source: v, on: true }))}">${I[SOURCE_ICON[v]]}</button>`).join('')}</div>`;
const COLORS = ['#ffffff', '#ffd27a', '#ff6b1a', '#f43f5e', '#a855f7', '#3b82f6', '#14b8a6', '#22d36b'];
// Khoá cửa, cổng, cửa cuốn: khách và thợ lắp không điều khiển (máy chủ trả 403), app ẩn luôn nút.
const LOCKS = ['door_lock', 'gate', 'rolling_door'];
const BUTTONS = { power: 'Nguồn', on: 'Bật', off: 'Tắt', vol_up: 'Âm lượng +', vol_down: 'Âm lượng −', mute: 'Tắt tiếng', ch_up: 'Kênh +',
  ch_down: 'Kênh −', source: 'Nguồn vào', open: 'Mở', close: 'Đóng', stop: 'Dừng', lock: 'Khoá', unlock: 'Mở khoá', brightness_up: 'Sáng hơn',
  brightness_down: 'Tối hơn', ok: 'OK', menu: 'Menu', back: 'Quay lại', up: 'Lên', down: 'Xuống', left: 'Trái', right: 'Phải' };
const BUTTON_BASE = { vol: 'Âm lượng', ch: 'Kênh', echo: 'Vang', mic: 'Micro', brightness: 'Độ sáng', temp: 'Nhiệt độ', speed: 'Tốc độ', bass: 'Trầm', treble: 'Bổng' };
function buttonName(b) {
  if (BUTTONS[b]) return BUTTONS[b];
  if (/^temp_\d+$/.test(b)) return `${b.slice(5)}°C`;
  const ud = /^([a-z0-9]+)_(up|down)$/.exec(b);
  if (ud && BUTTON_BASE[ud[1]]) return `${BUTTON_BASE[ud[1]]} ${ud[2] === 'up' ? '+' : '−'}`;
  if (/^(mode|fan|speed)_/.test(b)) return `${{ mode: 'Chế độ', fan: 'Gió', speed: 'Tốc độ' }[b.split('_')[0]]} ${b.split('_').slice(1).join(' ')}`;
  return b.replace(/_/g, ' ');
}

// Số từ máy chủ ép về số trước khi chèn vào trang.
const num = (v, d) => (v != null && Number.isFinite(Number(v)) ? Number(v) : d);
const findThing = (id) => S.things.find((t) => t.id === id);
const roomName = (id) => S.home.rooms.find((r) => r.id === id)?.name || 'Chưa xếp phòng';
const kindOf = (t) => KINDS[t.kind] || KINDS.switch;
const mayControl = (t) => !LOCKS.includes(t.kind) || !['guest', 'installer'].includes(S.home.role);
const viaIr = (t) => t.link === 'ir' || t.link === 'rf';
const linkText = (t) => (t.virtual || !t.link ? 'Thiết bị ảo' : `${LINKS[t.link] || t.link}${t.via_device ? ` qua ${nameOf(t.via_device)}` : ''}`);

const itemOf = (t) => ({ key: `t:${t.id}`, name: t.name, room: t.room_id, online: t.online !== false, group: kindOf(t).group, icon: kindOf(t).icon, href: `#/thing/${t.id}`, t });
const itemOfDev = (d) => ({ key: `d:${d.id}`, name: devName(d), room: d.room_id, online: d.online, group: 'sensor', icon: 'chip', href: `#/dev/${encodeURIComponent(d.id)}`, d });
const items = () => S.things.map(itemOf).concat(S.devices.map(itemOfDev));

// "Đang bật" theo nghĩa hiển thị (ô sáng màu nhấn): đèn bật, rèm mở, khoá đã khoá, cổng mở, cảm biến báo.
function isOn(t) {
  const s = t.state || {};
  switch (t.kind) {
    case 'curtain': return num(s.position, 0) > 0;
    case 'door_lock': return !!s.locked;
    case 'gate': case 'rolling_door': case 'door_sensor': return !!s.open;
    case 'motion_sensor': return !!s.motion;
    case 'smoke_sensor': return !!s.smoke;
    case 'leak_sensor': return !!s.leak;
    case 'gas_sensor': return !!s.gas;
    case 'solar': return num(s.pv_w, 0) > 0;
    case 'remote': case 'climate_sensor': case 'energy_meter': case 'battery': return false;
    default: return !!s.on;
  }
}

function thingStatus(t) {
  const s = t.state || {};
  if (t.online === false) return 'Mất kết nối';
  const on = (...extra) => (s.on ? ['Đang bật', ...extra].filter(Boolean).join(' · ') : 'Đang tắt');
  const low = s.battery != null && num(s.battery, 100) < 20 ? ` · pin yếu ${num(s.battery)}%` : '';
  switch (t.kind) {
    case 'dimmer': case 'rgb': return on(s.brightness != null && `${num(s.brightness)}%`);
    case 'plug': return on(s.power_w != null && `${nf.format(num(s.power_w, 0))} W`);
    case 'fan': return on(s.speed && `Tốc độ ${s.speed}`);
    case 'air_purifier': return on(s.speed && (s.speed === 'auto' ? 'Tự động' : `Tốc độ ${s.speed}`), s.pm25 != null && `PM2.5 ${num(s.pm25)}`);
    case 'tv': return on(s.volume != null && `Âm lượng ${num(s.volume)}%`);
    case 'speaker': return on(SOURCES[s.source], s.volume != null && `${num(s.volume)}%`);
    case 'ac': return s.on ? `${num(s.temp, '–')}°C · ${(T_AC_MODES.find((m) => m[0] === s.mode) || [, 'Đang chạy'])[1]}` : 'Đang tắt';
    case 'curtain': return num(s.position, 0) > 0 ? `Mở ${num(s.position)}%` : 'Đã đóng';
    case 'door_lock': return (s.locked ? 'Đã khoá' : 'Đang mở khoá') + low;
    case 'gate': case 'rolling_door': return s.open ? 'Đang mở' : 'Đã đóng';
    case 'door_sensor': return (s.open ? 'Cửa đang mở' : 'Cửa đóng') + low;
    case 'motion_sensor': return (s.motion ? 'Có chuyển động' : s.last_motion ? `Chuyển động ${ago(num(s.last_motion, 0))}` : 'Yên tĩnh') + low;
    case 'smoke_sensor': return (s.smoke ? 'Phát hiện khói' : 'Bình thường') + low;
    case 'gas_sensor': return (s.gas ? 'Phát hiện gas' : 'Bình thường') + low;
    case 'leak_sensor': return (s.leak ? 'Phát hiện rò nước' : 'Khô ráo') + low;
    case 'climate_sensor': return `${nf.format(num(s.temp, 0))}°C · ${nf.format(num(s.humidity, 0))}%` + low;
    case 'energy_meter': return `${nf.format(num(s.power_w, 0))} W${s.voltage != null ? ` · ${nf.format(num(s.voltage, 0))} V` : ''}`;
    case 'solar': return `${nf.format(num(s.pv_w, 0))} W · hôm nay ${nf.format(num(s.today_kwh, 0))} kWh`;
    case 'battery': return `${num(s.soc, 0)}% · ${num(s.power_w, 0) < 0 ? 'đang sạc' : num(s.power_w, 0) > 0 ? 'đang cấp điện' : 'nghỉ'}`;
    case 'camera': return s.on === false ? 'Tắt ghi hình' : s.motion ? 'Có chuyển động' : 'Đang ghi hình';
    case 'remote': return LINKS[t.link] || 'Remote';
    default: return on();
  }
}

// Vòng tròn số (kiểu bộ điều nhiệt trong hình mẫu): giá trị, đơn vị, dòng phụ, tỉ lệ 0–1 của cung.
function ring(value, unit, label, frac) {
  const f = Math.max(0, Math.min(1, frac));
  return `<div class="ring"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="r-track" cx="50" cy="50" r="42" pathLength="100"/>
    <circle class="r-val" cx="50" cy="50" r="42" pathLength="100" stroke-dasharray="${(f * 75).toFixed(1)} 100"/></svg>
    <div><b>${esc(value)}<small>${unit}</small></b><span>${esc(label)}</span></div></div>`;
}

// Camera không bật/tắt bằng chạm ô (chạm là xem hình); tắt ghi hình nằm trong chi tiết.
const canToggle = (t) => t.kind !== 'camera' && t.online !== false && mayControl(t) && (kindOf(t).on || ['curtain', ...LOCKS].includes(t.kind));

function toggleOf(t) {
  if (t.online === false || !mayControl(t)) return '';
  if (kindOf(t).on || ['curtain', ...LOCKS].includes(t.kind)) {
    return `<button class="switch" role="switch" aria-checked="${isOn(t)}" data-toggle="${esc(t.id)}" aria-label="${esc(t.name)}: ${esc(thingStatus(t))}"></button>`;
  }
  return '';
}

function thingArt(t) {
  const s = t.state || {};
  if (t.kind === 'camera') return `<span class="camthumb" data-cam="${esc(t.id)}">${s.on === false ? I.eye : I.cam}</span>`;
  if (t.kind === 'ac' && s.temp != null) return ring(num(s.temp), '°', s.on ? (T_AC_MODES.find((m) => m[0] === s.mode) || [, 'Đang chạy'])[1] : 'Đang tắt', s.on ? (num(s.temp, 16) - 16) / 14 : 0);
  if (t.kind === 'climate_sensor') return ring(nf.format(num(s.temp, 0)), '°', `Độ ẩm ${nf.format(num(s.humidity, 0))}%`, (num(s.temp, 10) - 10) / 30);
  if (t.kind === 'battery') return ring(num(s.soc, 0), '%', num(s.power_w, 0) < 0 ? 'Đang sạc' : 'Đang cấp', num(s.soc, 0) / 100);
  return `<span class="glow">${I[kindOf(t).icon]}</span>`;
}

// Thiết bị đang chờ lệnh tới nơi (máy chủ nhận, hub xác nhận): ô và tấm chi tiết hiện vòng quay.
const busyThings = new Set();

function tile(it) {
  // Ô gọn: chỉ tên thiết bị (tên thường đã có phòng), không dòng trạng thái (màu và biểu tượng đã cho biết); mất kết nối thì
  // có dòng chữ đỏ.
  const head = `<div class="tile-head"><div><h3>${esc(it.name)}</h3>${it.online ? '' : '<span class="lostx">Mất kết nối</span>'}</div>
    <button class="kebab" data-menu="${esc(it.key)}" aria-label="Tuỳ chọn cho ${esc(it.name)}">${I.dots}</button></div>`;
  if (it.t) {
    const t = it.t;
    // Chạm biểu tượng giữa ô để bật/tắt (ô đổi màu theo trạng thái); xem chi tiết qua menu ⋮.
    // Ô không bật/tắt được (cảm biến, đồng hồ, mất kết nối, khoá với khách) thì chạm ô là mở chi tiết.
    const art = canToggle(t)
      ? `<button class="tile-art tap" data-tap aria-pressed="${isOn(t)}" aria-label="${esc(t.name)}: ${esc(thingStatus(t))}. Chạm để ${isOn(t) ? 'tắt' : 'bật'}, chạm hai lần để xem chi tiết">${thingArt(t)}</button>`
      : `<div class="tile-art">${thingArt(t)}</div>`;
    return `<div class="tile${isOn(t) ? ' on' : ''}${it.online ? '' : ' lost'}${canToggle(t) ? '' : ' opens'}${busyThings.has(t.id) ? ' busy' : ''}" data-href="${esc(it.href)}" data-tile="${esc(it.key)}">${head}
      ${art}<div class="tile-foot"><span>${esc(thingStatus(t))}</span></div></div>`;
  }
  const d = it.d;
  // Bộ điều khiển: ô là cái loa (bản đầy đủ) hoặc con chip; số đo nằm ở mục không khí của phòng.
  const art = `<span class="glow">${I[d.model === 'full' ? 'speaker' : d.model === 'panel' ? 'tv' : 'chip']}</span>`;
  return `<div class="tile opens${smoke(d) ? ' alarm-tile' : ''}${d.online ? '' : ' lost'}" data-href="${esc(it.href)}" data-tile="${esc(it.key)}">${head}
    <div class="tile-art">${art}</div><div class="tile-foot"><span>${smoke(d) ? 'Phát hiện khói' : esc(d.online ? 'Đang kết nối' : offline(d))}</span></div></div>`;
}
const tiles = (list) => `<div class="tiles">${list.map(tile).join('')}</div>`;

// ---------- cảnh báo nổi bật: mối nguy đang diễn ra, theo phòng ----------

// kind: [trường trạng thái, tiêu đề, biểu tượng, chỉ tính khi đang bật an ninh, lời khuyên]
const HAZ = {
  gas_sensor: ['gas', 'Rò rỉ khí gas', 'flame', false, 'Không bật, tắt công tắc hay lửa. Khoá van gas, mở cửa cho thoáng.'],
  smoke_sensor: ['smoke', 'Phát hiện khói', 'flame', false, 'Kiểm tra ngay. Nếu có cháy: rời khỏi nhà và gọi 114.'],
  leak_sensor: ['leak', 'Rò nước', 'drop', false, 'Khoá van nước tổng nếu nước chảy nhiều.'],
  door_sensor: ['open', 'Cửa mở khi đang bật an ninh', 'door', true, 'Xem camera hoặc nhờ người nhà kiểm tra.'],
  motion_sensor: ['motion', 'Có người khi đang bật an ninh', 'motion', true, 'Xem camera hoặc nhờ người nhà kiểm tra.'],
};
const hazardOn = (t) => { const h = HAZ[t.kind]; return !!(h && t.state?.[h[0]] && (!h[3] || S.home?.armed)); };
// Mối nguy (đỏ) xếp trước nhắc nhở (vàng); room = id phòng thì chỉ lấy của phòng đó.
function hazards(room) {
  const out = (S.things || []).filter(hazardOn).map((t) => {
    const h = HAZ[t.kind];
    return { key: `t:${t.id}`, title: h[1], icon: h[2], lv: 'bad', where: t.name, room: t.room_id, tip: h[4] };
  });
  // Bo nào cũng có cảm biến: thẻ ghi đúng thứ đã đo, không ghi tên bo (bo phòng khách tên "Bộ phát nhạc…" mà báo CO₂ thì khó hiểu).
  for (const d of S.devices || []) {
    const it = { key: `d:${d.id}`, room: d.room_id };
    if (smoke(d)) out.push({ ...it, where: 'Cảm biến khói', title: 'Phát hiện khói', icon: 'flame', lv: 'bad', tip: HAZ.smoke_sensor[4] });
    else if (d.online && level('co2', d.reported?.co2) === 'bad') {
      out.push({ ...it, where: `Cảm biến không khí · ${nf.format(Math.round(num(d.reported.co2, 0)))} ppm`, title: 'CO₂ trong phòng cao', icon: 'wind', lv: 'fair', tip: 'Mở cửa hoặc bật quạt cho thoáng khí.' });
    }
  }
  return (room === undefined ? out : out.filter((x) => x.room === room)).sort((a, b) => (a.lv === 'bad' ? 0 : 1) - (b.lv === 'bad' ? 0 : 1));
}
// Chạm thẻ cảnh báo: mở tấm chi tiết của thiết bị (không rời trang, dùng được cả trên bảng điều khiển).
const hazCards = (list) => list.map((a) => `<button class="hz ${a.lv}" data-sheet="${esc(a.key)}" role="alert">
  <span class="hz-ic">${I[a.icon]}</span><span class="grow"><b>${esc(a.title)}${a.room != null ? ` · ${esc(roomName(a.room))}` : ''}</b>
  <span>${esc(a.where)}</span><small>${esc(a.tip)}</small></span>${I.chev}</button>`).join('');

// Chất lượng không khí: mức kém nhất trong CO₂, bụi mịn, VOC.
function airLevel(v) {
  const lv = ['co2', 'pm25', 'voc'].map((k) => level(k, v[k])).filter(Boolean);
  return lv.includes('bad') ? 'bad' : lv.includes('fair') ? 'fair' : lv.length ? 'good' : '';
}
const AIR = { good: 'Không khí tốt', fair: 'Không khí trung bình', bad: 'Không khí kém', '': 'Đang kết nối' };
const airWord = (v) => AIR[airLevel(v)];

// ---------- yêu thích (lưu trên máy, theo nhà) ----------

const favKey = () => `fav:${S.home.id}`;
function favs() {
  try { return JSON.parse(pref(favKey(), 'null')) || items().filter((i) => i.t && kindOf(i.t).on).slice(0, 4).map((i) => i.key); } catch { return []; }
}
const isFav = (key) => favs().includes(key);
function setFav(key, on) {
  setPref(favKey(), JSON.stringify(favs().filter((k) => k !== key).concat(on ? [key] : [])));
  haptic('select');
}

// ---------- điều khiển ----------

function setError(t, r) {
  if (r.status === 409 && unbound(t)) return 'Thiết bị chưa gắn bộ điều khiển iNIX. Chọn bộ điều khiển ở trang thiết bị.';
  if (r.status === 409 && t.link === 'cloud') return errOf(r);
  if (r.status === 409) return viaIr(t) ? 'Bộ điều khiển iNIX đang mất kết nối, hoặc nút này chưa được học.' : 'Bộ điều khiển iNIX của thiết bị này đang mất kết nối.';
  if (r.status === 403) return 'Bạn không có quyền điều khiển thiết bị này.';
  return errOf(r);
}

// Phản hồi 202: thiết bị ảo {state}; qua hub {command} (trạng thái về qua SSE "thing"); IR/RF {commands, state}.
async function setThing(t, patch) {
  if (!mayControl(t)) return toast('Khách và thợ lắp không điều khiển khoá cửa, cổng, cửa cuốn.');
  if ((t.kind === 'door_lock' && patch.locked === false) || (['gate', 'rolling_door'].includes(t.kind) && patch.open === true)) {
    if (!(await confirmUser(`${t.kind === 'door_lock' ? 'Mở khoá' : 'Mở'} ${t.name}`))) return;
  }
  const before = t.state;
  t.state = { ...t.state, ...patch };
  haptic(LOCKS.includes(t.kind) ? 'success' : 'light');
  busyThings.add(t.id);
  thingChanged(t);
  try {
    const r = await api('POST', `/v1/homes/${S.home.id}/things/${t.id}/set`, patch).catch((e) => ({ status: 0, body: { error: msgOf(e) } }));
    if ([200, 202, 204].includes(r.status)) {
      if (r.body?.state && typeof r.body.state === 'object') t.state = { ...t.state, ...r.body.state };
      // Qua hub (Wi-Fi, Bluetooth…): chờ hub xác nhận; hub báo lỗi thì trả trạng thái cũ.
      const ack = typeof r.body?.command === 'string' ? await waitAck(r.body.command) : null;
      if (ack && !ack.ok) { t.state = before; haptic('error'); toast(`${t.name}: ${ackErr(ack.err)}`); }
      return;
    }
    t.state = before;
    haptic('error');
    toast(setError(t, r));
  } finally {
    busyThings.delete(t.id);
    thingChanged(t);
  }
}

// Bấm một nút đã học (remote, thiết bị hồng ngoại/RF).
async function press(t, button) {
  if (!mayControl(t)) return toast('Khách và thợ lắp không điều khiển khoá cửa, cổng, cửa cuốn.');
  haptic('light');
  const r = await api('POST', `/v1/homes/${S.home.id}/things/${t.id}/press`, { button }).catch((e) => ({ status: 0, body: { error: msgOf(e) } }));
  if (![200, 202].includes(r.status)) { haptic('error'); return toast(setError(t, r)); }
  if (r.body?.state && typeof r.body.state === 'object') { t.state = { ...t.state, ...r.body.state }; thingChanged(t); }
}

function toggleThing(t) {
  const s = t.state || {};
  if (t.kind === 'curtain') return setThing(t, { position: num(s.position, 0) > 0 ? 0 : 100 });
  if (t.kind === 'door_lock') return setThing(t, { locked: !s.locked });
  if (t.kind === 'gate' || t.kind === 'rolling_door') return setThing(t, { open: !s.open });
  return setThing(t, { on: !s.on });
}

// Trạng thái đổi (bấm hoặc sự kiện sống): trang của chính nó thì vẽ lại, nơi khác thay ô tại chỗ.
function thingChanged(t) {
  if (t.kind === 'speaker' && S.music?.local) musicChanged();
  if (document.querySelector(`.dsheet[data-thing="${t.id}"]`)) drawSheet();
  if (location.hash.startsWith(`#/thing/${t.id}`)) {
    if (isLive()) route();
    return;
  }
  document.querySelectorAll(`[data-tile="t:${t.id}"]`).forEach((el) => (el.outerHTML = tile(itemOf(t))));
  document.querySelectorAll(`[data-toggle="${t.id}"][role="switch"]`).forEach((el) => el.setAttribute('aria-checked', isOn(t)));
  document.querySelectorAll(`[data-ts="${t.id}"]`).forEach((el) => (el.textContent = thingStatus(t)));
}

async function itemMenu(key) {
  const [type, id] = [key.slice(0, 1), key.slice(2)];
  const fav = isFav(key);
  const base = type === 't' ? `#/thing/${id}` : `#/dev/${encodeURIComponent(id)}`;
  const k = await sheet(type === 't' ? findThing(Number(id))?.name : devName(findDev(id) || {}), [
    { key: 'sheet', label: 'Chi tiết', icon: 'info' },
    { key: `${base}/schedule`, label: 'Lịch hẹn giờ', icon: 'clock' },
    { key: `${base}/settings`, label: 'Cài đặt', icon: 'gear' },
    { key: 'fav', label: fav ? 'Bỏ khỏi yêu thích' : 'Thêm vào yêu thích', icon: 'star' },
  ]);
  if (k === 'sheet') return openSheet(key);
  if (k === 'fav') {
    setFav(key, !fav);
    toast(fav ? 'Đã bỏ khỏi yêu thích.' : 'Đã thêm vào yêu thích.');
    if (!location.hash.replace('#/', '')) route();
  } else if (k) nav(k);
}

// Ô thiết bị: chạm biểu tượng giữa ô = bật/tắt (chờ ~0,25 giây xem có chạm lần hai không); chạm hai lần vào ô =
// mở chi tiết; ô không bật/tắt được thì chạm một lần là mở chi tiết. Gắn trước các bộ xử lý khác để chặn chúng.
let lastTap = null;
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('.tile[data-tile]');
  if (!el || ev.target.closest('.kebab')) return;
  ev.stopImmediatePropagation();
  const key = el.dataset.tile;
  const open = () => { lastTap = null; openSheet(key); };
  if (lastTap?.key === key && Date.now() - lastTap.at < 330) { clearTimeout(lastTap.timer); return open(); }
  clearTimeout(lastTap?.timer);
  const t = key.startsWith('t:') ? findThing(Number(key.slice(2))) : null;
  if (!t || !canToggle(t)) return open();
  const onIcon = !!ev.target.closest('[data-tap]');
  lastTap = { key, at: Date.now(), timer: onIcon ? setTimeout(() => { lastTap = null; toggleThing(t); }, 260) : null };
});

// Uỷ quyền sự kiện: ô và trang vẽ lại nhiều lần, gắn một lần ở document.
document.addEventListener('click', (ev) => {
  const tg = ev.target.closest('[data-toggle]');
  if (tg) { const t = findThing(Number(tg.dataset.toggle)); if (t) toggleThing(t); return; }
  const mn = ev.target.closest('[data-menu]');
  if (mn) return itemMenu(mn.dataset.menu);
  const st = ev.target.closest('[data-set]');
  const host = () => findThing(Number(ev.target.closest('[data-thing]')?.dataset.thing));
  if (st) { const t = host(); if (t) setThing(t, JSON.parse(st.dataset.set)); return; }
  const pr = ev.target.closest('[data-press]');
  if (pr) { const t = host(); if (t) press(t, pr.dataset.press); return; }
  const cp = ev.target.closest('[data-copy]');
  if (cp) copy(cp.dataset.copy);
});
document.addEventListener('input', (ev) => {
  const rg = ev.target.closest('[data-range]');
  if (rg) document.querySelectorAll(`[data-rv="${rg.dataset.range}"]`).forEach((el) => (el.textContent = rg.value));
});
document.addEventListener('change', (ev) => {
  const rg = ev.target.closest('[data-range]');
  const t = rg && findThing(Number(rg.closest('[data-thing]')?.dataset.thing));
  if (t) setThing(t, { [rg.dataset.range]: Number(rg.value) });
});

// ---------- trang một thiết bị (thing) ----------

const THING_TABS = [['control', 'Điều khiển'], ['schedule', 'Lịch'], ['usage', 'Sử dụng'], ['settings', 'Cài đặt']];
function utabs(base, tabs, cur) {
  const i = tabs.findIndex((x) => x[0] === cur);
  const href = (k) => (k === tabs[0][0] ? base : `${base}/${k}`);
  S.swipe = { left: tabs[i + 1] && href(tabs[i + 1][0]), right: tabs[i - 1] && href(tabs[i - 1][0]) };
  return `<nav class="utabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${k === cur}" data-swap="${href(k)}" data-anim="${tabs.findIndex((x) => x[0] === k) > i ? 'in-left' : 'in-right'}">${l}</button>`).join('')}</nav>`;
}

async function viewThing(t, tab) {
  const base = `#/thing/${t.id}`;
  const head = `${bar(t.name, true, `<button class="iconbtn" data-swap="${base}/settings" aria-label="Cài đặt">${I.gear}</button>`, roomName(t.room_id))}${utabs(base, THING_TABS, tab)}`;
  if (tab === 'schedule') return viewSchedule(head, { thing: t.id }, (a) => mentions(a, 'thing', t.id));
  if (tab === 'usage') return viewUsage(head, t);
  if (tab === 'settings') return viewThingSettings(head, t);
  $app.innerHTML = `${head}<div data-thing="${esc(t.id)}" class="thing">
    ${unbound(t) ? hubPick(t) : t.online === false ? '<p class="notice">Thiết bị đang mất kết nối; lệnh sẽ không tới được.</p>' : ''}
    ${mayControl(t) ? '' : '<p class="notice">Khách và thợ lắp xem được trạng thái nhưng không điều khiển khoá cửa, cổng, cửa cuốn.</p>'}
    ${thingControl(t)}<div id="codes"></div></div>`;
  if (t.kind === 'camera') loadSnapshot(t);
  if (viaIr(t) && mayControl(t)) loadCodes(t);
  bindHubPick(t);
}

// Bo của thiết bị đã bị gỡ: chọn bo khác (PATCH things/{id} {via_device, link}); khách/thành viên chỉ thấy thông báo.
function hubPick(t) {
  const boards = S.devices.filter((d) => d.online && isHub(d));
  if (!can(MANAGE) || !boards.length) return '<p class="notice">Thiết bị chưa gắn bộ điều khiển iNIX nên chưa điều khiển được. Nhờ chủ nhà chọn bộ điều khiển.</p>';
  return `<div class="notice hubpick"><p>Thiết bị chưa gắn bộ điều khiển iNIX. Chọn bộ điều khiển để dùng lại:</p>
    <select id="hubsel">${boards.map((d) => `<option value="${esc(d.id)}">${esc(devName(d))}</option>`).join('')}</select>
    <button class="primary wide" id="hubsave">Gắn vào bộ điều khiển này</button></div>`;
}
function bindHubPick(t) {
  const btn = document.getElementById('hubsave');
  if (!btn) return;
  btn.onclick = async () => {
    btn.disabled = true;
    const r = await api('PATCH', `/v1/homes/${S.home.id}/things/${t.id}`, { via_device: document.getElementById('hubsel').value, link: t.link }).catch((e) => ({ status: 0, body: { error: msgOf(e) } }));
    btn.disabled = false;
    if (![200, 204].includes(r.status)) return toast(errOf(r));
    await ensureHome(S.home.id, true);
    haptic('success');
    toast('Đã gắn bộ điều khiển.');
    route();
  };
}

function thingControl(t) {
  const raw = t.state || {}, k = kindOf(t), on = isOn(t);
  const s = { ...raw, brightness: num(raw.brightness), temp: num(raw.temp), volume: num(raw.volume), position: num(raw.position, 0), power_w: num(raw.power_w), battery: num(raw.battery) };
  const set = (patch) => esc(JSON.stringify(patch));
  const big = (label) => `<div class="stage${on ? ' on' : ''}${busyThings.has(t.id) ? ' busy' : ''}"><span class="glow big">${I[k.icon]}</span><p data-ts="${esc(t.id)}">${esc(label || thingStatus(t))}</p></div>`;
  const power = `<button class="ptile${s.on ? ' on' : ''}" data-set="${set({ on: !s.on })}">${I.power}<span>Nguồn<b>${s.on ? 'Bật' : 'Tắt'}</b></span></button>`;
  const tileOf = (ic, label, value) => `<div class="ptile">${I[ic]}<span>${label}<b>${esc(value)}</b></span></div>`;
  const battery = s.battery != null ? tileOf('battery', 'Pin', `${s.battery}%`) : '';
  const slider = (key, val, min, max, label, unit = '%') => `<div class="slider panel"><div class="row between"><span>${label}</span><b><span data-rv="${key}">${val ?? min}</span>${unit}</b></div>
    <div class="row">${I.sun}<input type="range" min="${min}" max="${max}" value="${val ?? min}" data-range="${key}" aria-label="${label}">${I.sun}</div></div>`;
  // Hồng ngoại/RF không đặt được giá trị tuyệt đối: dùng nút tăng/giảm đã học.
  const steps = (key, label) => `<div class="ptiles three"><button class="ptile" data-press="${key}_down">${I.x}<span>${label} −</span></button>
    <button class="ptile" data-press="mute">${I.speaker}<span>Tắt tiếng</span></button><button class="ptile" data-press="${key}_up">${I.plus}<span>${label} +</span></button></div>`;
  const seg = (key, opts, cur, extra = {}) => `<div class="seg">${opts.map(([v, l]) => `<button aria-selected="${String(cur) === v}" data-set="${set({ [key]: v, ...extra })}">${l}</button>`).join('')}</div>`;
  switch (t.kind) {
    case 'light': return `${big()}<div class="ptiles">${power}</div>`;
    case 'dimmer': case 'rgb':
      return `${big()}<div class="ptiles">${power}${tileOf('sun', 'Độ sáng', `${s.brightness ?? 100}%`)}</div>
        ${viaIr(t) ? `<div class="ptiles"><button class="ptile" data-press="brightness_down">${I.moon}<span>Tối hơn</span></button><button class="ptile" data-press="brightness_up">${I.sun}<span>Sáng hơn</span></button></div>` : slider('brightness', s.brightness ?? 100, 1, 100, 'Độ sáng')}
        ${t.kind === 'rgb' ? `<h2>Màu</h2><div class="swatches">${COLORS.map((c) => `<button class="swatch" style="background:${c}" aria-pressed="${raw.color === c}" aria-label="Màu ${c}" data-set="${set({ color: c, on: true })}"></button>`).join('')}</div>` : ''}`;
    case 'ac': {
      const temp = s.temp ?? 26;
      return `<div class="stage${s.on ? ' on' : ''}">${ring(temp, '°C', s.on ? (T_AC_MODES.find((m) => m[0] === raw.mode) || [, 'Đang chạy'])[1] : 'Đang tắt', s.on ? (temp - 16) / 14 : 0)}
        <div class="row center"><button class="round" data-set="${set({ temp: Math.max(16, temp - 1), on: true })}" aria-label="Giảm nhiệt độ">−</button><button class="round" data-set="${set({ temp: Math.min(30, temp + 1), on: true })}" aria-label="Tăng nhiệt độ">+</button></div></div>
        <div class="ptiles">${power}${tileOf('thermo', 'Nhiệt độ đặt', `${temp}°C`)}</div>
        <h2>Chế độ</h2><div class="modes five">${T_AC_MODES.map(([m, l, ic]) => `<button class="mode${raw.mode === m ? ' on' : ''}" data-set="${set({ mode: m, on: true })}">${I[ic]}<span>${l}</span></button>`).join('')}</div>
        <h2>Tốc độ gió</h2>${seg('fan', T_FANS, raw.fan)}`;
    }
    case 'fan': return `${big()}<div class="ptiles">${power}</div><h2>Tốc độ</h2>${seg('speed', SPEEDS, raw.speed, { on: true })}`;
    case 'air_purifier':
      return `${big()}<div class="ptiles">${power}${raw.pm25 != null ? tileOf('wind', 'Bụi mịn PM2.5', `${num(raw.pm25)} µg/m³`) : ''}</div>
        <h2>Tốc độ</h2>${seg('speed', SPEEDS.concat([['auto', 'Tự động']]), raw.speed, { on: true })}`;
    case 'tv': return `${big()}<div class="ptiles">${power}</div>${viaIr(t) ? steps('vol', 'Âm lượng') : slider('volume', s.volume ?? 30, 0, 100, 'Âm lượng')}`;
    case 'speaker':
      return `${big()}<div class="ptiles">${power}</div>${viaIr(t) ? steps('vol', 'Âm lượng') : slider('volume', s.volume ?? 30, 0, 100, 'Âm lượng')}
        <h2>Nguồn phát</h2>${srcSeg(raw.source)}`;
    case 'curtain':
      return `${big(s.position > 0 ? `Đang mở ${s.position}%` : 'Đã đóng')}${viaIr(t)
        ? `<div class="ptiles three"><button class="ptile" data-press="open">${I.curtain}<span>Mở</span></button><button class="ptile" data-press="stop">${I.pause}<span>Dừng</span></button><button class="ptile" data-press="close">${I.x}<span>Đóng</span></button></div>`
        : `${slider('position', s.position, 0, 100, 'Độ mở')}<div class="ptiles three"><button class="ptile" data-set="${set({ position: 100 })}">${I.curtain}<span>Mở hết</span></button><button class="ptile" data-set="${set({ position: 50 })}">${I.pause}<span>Mở nửa</span></button><button class="ptile" data-set="${set({ position: 0 })}">${I.x}<span>Đóng</span></button></div>`}`;
    case 'door_lock': case 'gate': case 'rolling_door': {
      const lock = t.kind === 'door_lock';
      const shut = lock ? raw.locked : !raw.open;
      const what = lock ? ['mở khoá', 'khoá'] : ['mở', 'đóng'];
      return `<div class="stage${shut ? ' on' : ''}"><button class="bigbtn" ${mayControl(t) ? `data-set="${set(lock ? { locked: !raw.locked } : { open: !raw.open })}"` : 'disabled'} aria-label="${shut ? what[0] : what[1]}">${I[shut ? 'lock' : 'unlock']}</button>
        <p data-ts="${esc(t.id)}">${esc(thingStatus(t))}</p>${mayControl(t) ? `<p class="small muted">${shut ? `Chạm để ${what[0]}; cần xác nhận bằng ${bioName()}.` : `Chạm để ${what[1]}.`}</p>` : ''}</div>
        ${battery ? `<div class="ptiles">${battery}</div>` : ''}`;
    }
    case 'camera':
      return `<div class="camview" id="snap">${I.cam}<p>Đang tải ảnh…</p></div>
        <div class="ptiles">${mayControl(t) ? `<button class="ptile${s.on !== false ? ' on' : ''}" data-set="${set({ on: s.on === false })}">${I.eye}<span>Ghi hình<b>${s.on === false ? 'Đang tắt' : 'Đang bật'}</b></span></button>` : ''}
</div>
        <button class="wide" id="resnap">${I.pause} Tạm dừng</button>`;
    case 'climate_sensor':
      return `<div class="stage">${ring(nf.format(raw.temp ?? 0), '°C', 'Nhiệt độ', (num(raw.temp, 10) - 10) / 30)}</div>
        <div class="ptiles">${tileOf('drop', 'Độ ẩm', `${nf.format(num(raw.humidity, 0))}%`)}${battery}</div>`;
    case 'energy_meter':
      return `${big(`${nf.format(s.power_w ?? 0)} W đang dùng`)}<div class="ptiles">${raw.voltage != null ? tileOf('bolt', 'Điện áp', `${nf.format(num(raw.voltage, 0))} V`) : ''}</div>
        <button class="panel rowbtn" data-go="#/more/energy"><span>Điện năng tiêu thụ<b>Xem chi tiết</b></span>${I.chev}</button>`;
    case 'solar':
      return `${big(`${nf.format(num(raw.pv_w, 0))} W đang phát`)}<div class="ptiles">${tileOf('sun', 'Hôm nay', `${nf.format(num(raw.today_kwh, 0))} kWh`)}</div>`;
    case 'battery':
      return `<div class="stage on">${ring(num(raw.soc, 0), '%', num(raw.power_w, 0) < 0 ? 'Đang sạc' : num(raw.power_w, 0) > 0 ? 'Đang cấp điện' : 'Nghỉ', num(raw.soc, 0) / 100)}</div>
        <div class="ptiles">${tileOf('bolt', num(raw.power_w, 0) < 0 ? 'Công suất sạc' : 'Công suất cấp', `${nf.format(Math.abs(num(raw.power_w, 0)))} W`)}</div>`;
    case 'remote':
      return `${big(linkText(t))}<p class="small muted center">Bấm các nút đã học bên dưới.</p>`;
    default:
      return k.on ? `${big()}<div class="ptiles">${power}${t.kind === 'plug' && s.power_w != null ? tileOf('bolt', 'Công suất', `${nf.format(s.power_w)} W`) : ''}</div>`
        : `${big()}<div class="ptiles">${raw.last_motion ? tileOf('clock', 'Lần gần nhất', ago(num(raw.last_motion, 0))) : ''}${battery}</div>`;
  }
}

// Camera qua máy chủ (API §14): mở là xem trực tiếp, hỏi …/live khoảng 3 lần/giây (máy chủ nhờ hub đẩy khung hình); live false
// thì giữ ảnh mới nhất kèm "Đang kết nối…". Rời trang hay đóng tấm thì dừng; app chạy nền thì chờ; quá 5 phút thì dừng cho đỡ
// tốn dữ liệu. Máy chủ cũ chưa có /live (404/405): chỉ lấy ảnh chụp.
let camRun = 0;
const IMG_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
function loadSnapshot(t) {
  const box = document.getElementById('snap'), btn = document.getElementById('resnap');
  if (!box) return;
  const run = ++camRun, until = Date.now() + 5 * 60000;
  const show = (img, label) => {
    if (!box.querySelector('img')) {
      if (!img) return void (box.innerHTML = `${I.cam}<p>${esc(label)}</p>`);
      box.innerHTML = `<img alt="Camera ${esc(t.name)}"><span class="camtime"></span>`;
    }
    if (img) box.querySelector('img').src = img;
    box.querySelector('.camtime').textContent = label;
  };
  const stop = (label) => {
    if (run === camRun) camRun++;
    if (btn) btn.innerHTML = `${I.play} Xem trực tiếp`;
    if (label) show(null, label);
  };
  const at = (ts) => `ảnh lúc ${new Date(num(ts, Date.now())).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;
  // Camera ảo (cờ virtual của máy chủ): chỉ có ảnh mẫu, live luôn false. Lấy một lần, không hỏi tiếp.
  if (t.virtual) {
    if (btn) btn.hidden = true;
    api('GET', `/v1/homes/${S.home.id}/things/${t.id}/live`).then((r) => {
      if (box.isConnected) show(IMG_RE.test(r?.body?.image || '') ? r.body.image : null, r?.status === 200 && r.body?.image ? at(r.body.ts).replace('ảnh', 'Ảnh') : 'Camera chưa có ảnh.');
    }).catch(() => show(null, 'Không tải được hình.'));
    return;
  }
  if (btn) {
    btn.innerHTML = `${I.pause} Tạm dừng`;
    btn.onclick = () => { haptic('light'); if (run === camRun) stop('Đã tạm dừng'); else loadSnapshot(t); };
  }
  let waiting = Date.now(); // từ lúc nào chưa có khung hình trực tiếp
  (async () => {
    while (run === camRun && box.isConnected && showing(t)) {
      if (Date.now() > until) return stop('Đã dừng sau 5 phút');
      if (document.hidden) { await wait(1000); continue; }
      const t0 = Date.now();
      const r = await api('GET', `/v1/homes/${S.home.id}/things/${t.id}/live`).catch(() => null);
      if (run !== camRun || !box.isConnected) return;
      if (r?.status === 403) return stop('Bạn không có quyền xem camera này.');
      if ([404, 405].includes(r?.status)) {
        const s = await api('GET', `/v1/homes/${S.home.id}/things/${t.id}/snapshot`).catch(() => null);
        if (btn) btn.hidden = true;
        return show(IMG_RE.test(s?.body?.image || '') ? s.body.image : null, s?.status === 200 ? new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : 'Camera chưa có ảnh.');
      }
      if (r?.status === 409) show(null, 'Camera đang mất kết nối');
      else if (r?.status === 200) {
        if (r.body?.live) waiting = Date.now();
        const slow = !r.body?.live && Date.now() - waiting > 15000;
        const img = IMG_RE.test(r.body?.image || '') ? r.body.image : null;
        show(img, r.body?.live ? '● Trực tiếp' : slow ? `Chưa có hình trực tiếp${img ? ` · ${at(r.body.ts)}` : ''}` : 'Đang kết nối camera…');
        if (slow) await wait(700); // camera/bo chưa đẩy hình: hỏi thưa lại (khoảng 1 lần/giây)
      } else show(null, 'Không tải được hình, đang thử lại…');
      await wait(Math.max(0, 333 - (Date.now() - t0)));
    }
  })();
}

// Nút đã học của thiết bị hồng ngoại/RF: bấm; chủ nhà, quản trị, thợ lắp học thêm.
async function loadCodes(t) {
  const r = await api('GET', `/v1/homes/${S.home.id}/things/${t.id}/codes`).catch(() => null);
  const box = document.getElementById('codes');
  if (!box || !showing(t)) return;
  const codes = r?.status === 200 ? r.body.codes || [] : [];
  box.innerHTML = `<h2>Nút đã học</h2>
    ${codes.length ? `<div class="keys">${codes.map((c) => `<button data-press="${esc(c.button)}">${esc(buttonName(c.button))}</button>`).join('')}</div>` : '<p class="small muted">Chưa có nút nào.</p>'}
    ${can(MANAGE) ? `<div class="actions"><button class="wide" id="learn">${I.plus} Học nút mới</button></div><p class="result" data-result></p>` : ''}`;
  const learn = document.getElementById('learn');
  if (learn) learn.onclick = async () => {
    const name = await ask('Tên nút (chữ thường không dấu, số, dấu gạch dưới), ví dụ: power, vol_up, open', { input: true, ok: 'Bắt đầu học' });
    const button = (name || '').trim().toLowerCase();
    if (!button) return;
    if (!/^[a-z0-9_]{1,32}$/.test(button)) return toast('Tên nút chỉ gồm a–z, 0–9 và dấu gạch dưới.');
    const p = await api('POST', `/v1/homes/${S.home.id}/things/${t.id}/learn`, { button });
    if (![200, 202].includes(p.status)) return toast(setError(t, p));
    S.learningBtn = { thing: t.id, button, until: Date.now() + 30000 };
    haptic('medium');
    say(box.querySelector('[data-result]'), `Hướng remote về bộ điều khiển iNIX và bấm nút "${buttonName(button)}" trong 30 giây.`);
  };
}

// Sự kiện {type:"learned", thing, button}.
function onLearned(e) {
  const t = findThing(idNum(e.thing));
  if (!t) return;
  if (S.learningBtn?.thing === t.id) S.learningBtn = null;
  haptic('success');
  toast(`Đã học nút "${buttonName(String(e.button || ''))}" cho ${t.name}.`);
  if (showing(t)) loadCodes(t);
}

async function viewThingSettings(head, t) {
  const autos = await loadAutos();
  const n = autos ? autos.filter((a) => mentions(a, 'thing', t.id)).length : 0;
  $app.innerHTML = `${head}
  <div class="devhead"><div class="pic">${I[kindOf(t).icon]}</div><h2>${esc(t.name)}</h2><span class="tag">${esc(kindOf(t).label)}</span></div>
  ${can(MANAGE) ? `<form class="panel" id="tset">
    <label for="tname">Tên</label><input id="tname" required maxlength="64" value="${esc(t.name)}">
    <label for="troom">Phòng</label>${roomSelect('troom', t.room_id)}
    <div class="actions"><button class="primary wide">Lưu</button></div></form>` : ''}
  <ul class="list" style="margin-top:14px">
    <li><div class="grow"><h3>Yêu thích</h3><span class="tag">Hiện trên Trang chủ</span></div><button class="switch" role="switch" aria-checked="${isFav(`t:${t.id}`)}" id="fav" aria-label="Yêu thích"></button></li>
    <li class="go" data-swap="#/thing/${t.id}/schedule"><div class="grow"><h3>Tự động hoá liên quan</h3><span class="tag">${autos ? `${n} tự động hoá` : 'Sắp có'}</span></div><span class="chev">${I.chev}</span></li>
    <li ${t.via_device ? `class="go" data-go="#/dev/${esc(encodeURIComponent(t.via_device))}"` : ''}><div class="grow"><h3>Kết nối</h3><span class="tag">${esc(linkText(t))}${t.has_secret ? ' · có mật khẩu (lưu mã hoá)' : ''}</span></div>${t.via_device ? `<span class="chev">${I.chev}</span>` : ''}</li>
    <li><div class="grow"><h3>Chia sẻ thiết bị</h3><span class="tag">Cho người ngoài nhà dùng riêng thiết bị này</span></div><span class="soon">sắp có</span></li>
  </ul>
  ${can(MANAGE) ? '<div class="actions"><button class="danger wide" id="tdel">Xoá thiết bị</button></div>' : ''}`;
  document.getElementById('fav').onclick = (e) => { setFav(`t:${t.id}`, !isFav(`t:${t.id}`)); e.target.setAttribute('aria-checked', isFav(`t:${t.id}`)); };
  const f = document.getElementById('tset');
  if (f) f.onsubmit = async (ev) => {
    ev.preventDefault();
    const room = document.getElementById('troom').value;
    const r = await api('PATCH', `/v1/homes/${S.home.id}/things/${t.id}`, { name: document.getElementById('tname').value.trim(), room_id: room ? Number(room) : null });
    if (![200, 204].includes(r.status)) return toast(errOf(r));
    await ensureHome(S.home.id, true);
    haptic('success');
    toast('Đã lưu.');
    route();
  };
  const del = document.getElementById('tdel');
  if (del) del.onclick = async () => {
    if (!(await ask(`Xoá "${t.name}" khỏi nhà? Lịch và kịch bản có thiết bị này sẽ bỏ bước liên quan.`, { ok: 'Xoá thiết bị' }))) return;
    const r = await api('DELETE', `/v1/homes/${S.home.id}/things/${t.id}`);
    if (![200, 204].includes(r.status)) return toast(errOf(r));
    await ensureHome(S.home.id, true);
    toast('Đã xoá thiết bị.');
    nav('#/devices', { replace: true });
  };
}

const roomSelect = (id, cur) => `<select id="${id}"><option value="">Chưa xếp phòng</option>${S.home.rooms.map((r) => `<option value="${esc(r.id)}"${r.id === cur ? ' selected' : ''}>${esc(r.name)}</option>`).join('')}</select>`;

// ---------- bo iNIX: tab Điều khiển (app.js viewDevice) · Lịch · Cài đặt ----------

const DEV_TABS = [['control', 'Điều khiển'], ['schedule', 'Lịch'], ['settings', 'Cài đặt']];
// Phần điều khiển của bộ điều khiển: chỉ còn loa (bản đầy đủ). Âm lượng gửi lệnh `volume` khi thả tay (app.js).
function boardControl(d) {
  if (d.model === 'panel') return `<div class="stage"><span class="glow big">${I.tv}</span><p>Màn hình gắn tường hiển thị và điều khiển nhà qua máy chủ.</p></div><p class="small muted center">Đổi tên, xếp phòng hoặc gỡ màn hình ở tab Cài đặt. Gỡ khỏi nhà là màn đăng xuất ngay.</p>`;
  // Máy chủ có nhạc theo phòng: dùng thẻ nhạc của phòng (âm lượng, bài đang phát ở trình phát).
  const z = d.room_id != null && zoneOf(d.room_id);
  if (z) return `<div data-mslot="${esc(d.room_id)}">${musicCard(z)}</div>`;
  if (d.model !== 'full') return '<p class="empty">Bộ điều khiển này không có loa. Thiết bị nối qua nó xem ở tab Cài đặt; số đo không khí xem ở từng phòng.</p>';
  const vol = num(d.reported?.am_luong, 50);
  return `<div class="stage"><span class="glow big">${I.speaker}</span><p>Loa của bộ điều khiển</p></div>
  <div class="slider panel"><div class="row between"><span>Âm lượng</span><b data-volv>${vol}%</b></div>
    <div class="row">${I.speaker}<input type="range" min="0" max="100" value="${vol}" data-boardvol="${esc(d.id)}" aria-label="Âm lượng loa">${I.speaker}</div>
    <div class="result" data-result></div></div>
  <ul class="list"><li><span class="lead">${I.play}</span><div class="grow"><h3>Phát nhạc</h3><span class="tag">Phát nhạc ra loa của bộ điều khiển</span></div><span class="soon">sắp có</span></li></ul>`;
}
const devHead = (d, tab) => `${bar(devName(d), true, `${liveBadge()}<button class="iconbtn" data-swap="#/dev/${esc(encodeURIComponent(d.id))}/settings" aria-label="Cài đặt">${I.gear}</button>`, roomName(d.room_id))}${utabs(`#/dev/${encodeURIComponent(d.id)}`, DEV_TABS, tab)}`;

function viewDeviceSchedule(d) {
  return viewSchedule(devHead(d, 'schedule'), { device: d.id }, (a) => mentions(a, 'device', d.id));
}

function signal(rssi) {
  if (rssi == null) return '–';
  return `${rssi} dBm · ${rssi > -60 ? 'mạnh' : rssi > -72 ? 'khá' : 'yếu'}`;
}

async function viewDeviceSettings(d) {
  const autos = await loadAutos();
  const n = autos ? autos.filter((a) => mentions(a, 'device', d.id)).length : 0;
  const id = esc(d.id), enc = esc(encodeURIComponent(d.id));
  // Thiết bị đi qua bộ điều khiển này (hồng ngoại, RF, Wi-Fi, Bluetooth…): chỉ liệt kê ở đây.
  const linked = (S.things || []).filter((t) => String(t.via_device) === String(d.id));
  $app.innerHTML = `${devHead(d, 'settings')}
  <div class="devhead"><div class="pic">${I.chip}</div><h2>${esc(devName(d))}</h2><span class="tag"><span class="dot ${d.online ? 'on' : 'off'}"></span> ${d.online ? 'Đang kết nối' : esc(offline(d))}</span></div>
  <ul class="list kv">
    <li><span>Loại</span><b>${esc(MODELS[d.model] || d.model || '–')}</b></li>
    <li><span>Phiên bản phần mềm</span><b>${esc(d.fw || '–')}</b></li>
    <li><span>Sóng Wi-Fi</span><b>${esc(signal(d.reported?.rssi))}</b></li>
    <li><span>Mã thiết bị</span><button class="link" data-copy="${id}">${id} ${I.copy}</button></li>
  </ul>
  ${can(MANAGE) ? `<form class="panel" id="devset" style="margin-top:14px">
    <label for="dname">Tên</label><input id="dname" maxlength="64" value="${esc(d.name)}" placeholder="${esc(MODELS[d.model] || '')}">
    <label for="droom">Phòng</label>${roomSelect('droom', d.room_id)}
    <div class="actions"><button class="primary wide">Lưu</button></div></form>` : ''}
  <div class="row between"><h2>Thiết bị liên kết <span class="tag">${linked.length}</span></h2>${can(MANAGE) ? '<button class="link" data-go="#/devices/add">Thêm</button>' : ''}</div>
  ${linked.length ? `<ul class="list">${linked.map((t) => `<li class="go" data-go="#/thing/${esc(t.id)}"><span class="lead${t.online === false ? ' off' : ''}">${I[kindOf(t).icon]}</span>
    <div class="grow"><h3>${esc(t.name)}</h3><span class="tag">${esc(LINKS[t.link] || t.link || '')} · ${esc(roomName(t.room_id))}</span></div><span class="chev">${I.chev}</span></li>`).join('')}</ul>`
    : '<p class="empty">Chưa có thiết bị nào nối qua bộ điều khiển này.</p>'}
  <ul class="list" style="margin-top:14px">
    <li><div class="grow"><h3>Yêu thích</h3><span class="tag">Hiện trên Trang chủ</span></div><button class="switch" role="switch" aria-checked="${isFav(`d:${d.id}`)}" id="fav" aria-label="Yêu thích"></button></li>
    <li class="go" data-go="#/dev/${enc}/update"><span class="lead">${I.update}</span><div class="grow"><h3>Cập nhật phần mềm thiết bị</h3><span class="tag">Phiên bản ${esc(d.fw || '–')}</span></div><span class="chev">${I.chev}</span></li>
    <li class="go" data-swap="#/dev/${enc}/schedule"><span class="lead">${I.auto}</span><div class="grow"><h3>Tự động hoá liên quan</h3><span class="tag">${autos ? `${n} tự động hoá` : 'Sắp có'}</span></div><span class="chev">${I.chev}</span></li>
    <li><span class="lead">${I.share}</span><div class="grow"><h3>Chia sẻ thiết bị</h3><span class="tag">Cho người ngoài nhà dùng riêng thiết bị này</span></div><span class="soon">sắp có</span></li>
  </ul>
  ${can(PEOPLE) ? '<div class="actions"><button class="danger wide" data-release>Gỡ khỏi nhà</button></div>' : ''}`;
  document.getElementById('fav').onclick = (e) => { setFav(`d:${d.id}`, !isFav(`d:${d.id}`)); e.target.setAttribute('aria-checked', isFav(`d:${d.id}`)); };
  const set = document.getElementById('devset');
  if (set) set.onsubmit = async (ev) => {
    ev.preventDefault();
    const roomVal = document.getElementById('droom').value;
    const r = await api('PATCH', `/v1/homes/${S.home.id}/devices/${encodeURIComponent(d.id)}`, { name: document.getElementById('dname').value.trim(), room_id: roomVal ? Number(roomVal) : null });
    if (r.status !== 204) return toast(errOf(r));
    await ensureHome(S.home.id, true);
    haptic('success');
    toast('Đã lưu thiết bị.');
    route();
  };
  const rel = $app.querySelector('[data-release]');
  if (rel) rel.onclick = () => releaseDevice(d);
}

// Cập nhật phần mềm thiết bị (đề nghị mục 7): GET/POST/PATCH …/devices/{id}/update, tiến độ qua sự kiện "update".
async function viewUpdate(d) {
  const path = `/v1/homes/${S.home.id}/devices/${encodeURIComponent(d.id)}/update`;
  $app.innerHTML = `${bar('Cập nhật phần mềm', true, '', devName(d))}<p class="muted">Đang kiểm tra…</p>`;
  const r = await api('GET', path).catch(() => null);
  if (!r || r.status !== 200) {
    $app.innerHTML = `${bar('Cập nhật phần mềm', true, '', devName(d))}
    <div class="devhead"><div class="pic">${I.update}</div><h2>Phiên bản ${esc(d.fw || '–')}</h2></div>
    <p class="empty">${unsupported(r) ? 'Cập nhật từ xa sẽ có khi máy chủ hỗ trợ. Thiết bị vẫn chạy bình thường với phiên bản hiện tại.' : esc(errOf(r))}</p>`;
    return;
  }
  const u = r.body;
  const fresh = u.available != null ? !u.available : !u.latest || u.latest === u.current;
  $app.innerHTML = `${bar('Cập nhật phần mềm', true, '', devName(d))}
  <div class="devhead"><div class="pic">${I.update}</div><h2>${fresh ? 'Đã là bản mới nhất' : `Có bản mới ${esc(u.latest)}`}</h2><span class="tag">Đang dùng ${esc(u.current || d.fw || '–')}</span></div>
  ${fresh ? '' : `<div class="panel"><h3>Có gì mới</h3><ul class="notes">${(u.notes || []).map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
    ${u.size_bytes ? `<p class="small muted">Dung lượng ${nf.format(u.size_bytes / 1048576)} MB. Thiết bị khởi động lại khi cập nhật xong, mất khoảng 1–2 phút.</p>` : ''}
    <div class="progress" hidden><i style="width:0"></i></div><p class="result" data-result></p>
    <button class="primary wide" id="go" ${d.online ? '' : 'disabled'}>${d.online ? 'Cập nhật ngay' : 'Thiết bị đang mất kết nối'}</button></div>`}
  <ul class="list" style="margin-top:14px"><li><div class="grow"><h3>Tự động cập nhật</h3><span class="tag">Cập nhật vào ban đêm khi có bản mới</span></div>
    <button class="switch" role="switch" aria-checked="${!!u.auto}" id="auto" ${can(MANAGE) ? '' : 'disabled'} aria-label="Tự động cập nhật"></button></li></ul>`;
  document.getElementById('auto').onclick = async (e) => {
    const on = e.target.getAttribute('aria-checked') !== 'true';
    const p = await api('PATCH', path, { auto: on });
    if (![200, 204].includes(p.status)) return toast(errOf(p));
    e.target.setAttribute('aria-checked', on);
    haptic('select');
  };
  const btn = document.getElementById('go');
  if (btn) btn.onclick = async () => {
    if (!(await ask(`Cập nhật ${devName(d)} lên ${u.latest}? Trong lúc cập nhật thiết bị tạm ngưng đo.`, { ok: 'Cập nhật' }))) return;
    const p = await api('POST', path);
    if (![200, 202].includes(p.status)) return toast(errOf(p));
    btn.disabled = true;
    S.updating = d.id;
    $app.querySelector('.progress').hidden = false;
    say($app.querySelector('[data-result]'), 'Đang tải bản cập nhật vào thiết bị…');
  };
}

// Sự kiện {type:"update", device, percent | done | error}.
function onUpdate(e) {
  if (S.updating !== e.device) return;
  const bar_ = document.querySelector('.progress i');
  const out = document.querySelector('[data-result]');
  if (e.percent != null && bar_) bar_.style.width = `${e.percent}%`;
  if (e.done || e.version) { S.updating = null; haptic('success'); say(out, `Đã cập nhật xong${e.version ? ` lên ${e.version}` : ''}. Thiết bị đang khởi động lại.`, 'ok'); }
  if (e.error) { S.updating = null; haptic('error'); say(out, `Cập nhật không thành công: ${e.error}`, 'err'); }
}

// ---------- tấm chi tiết (chạm hai lần vào ô): trượt từ dưới lên, kéo xuống để đóng ----------

const showing = (t) => location.hash.startsWith(`#/thing/${t.id}`) || !!document.querySelector(`.dsheet[data-thing="${t.id}"]`);

// Khoá cuộn trang bên dưới khi tấm đang mở (iOS bỏ qua overflow:hidden của body nên ghim body tại chỗ).
let lockY = null;
function lockPage(on) {
  const b = document.body.style;
  if (on && lockY == null) { lockY = window.scrollY; Object.assign(b, { position: 'fixed', top: `${-lockY}px`, left: '0', right: '0' }); }
  else if (!on && lockY != null) { Object.assign(b, { position: '', top: '', left: '', right: '' }); window.scrollTo(0, lockY); lockY = null; }
}

function openSheet(key) {
  closeSheet(true);
  const t = key.startsWith('t:') ? findThing(Number(key.slice(2))) : null;
  const d = t ? null : findDev(key.slice(2));
  if (!t && !d) return;
  const href = t ? `#/thing/${t.id}` : `#/dev/${encodeURIComponent(d.id)}`;
  const name = t ? t.name : devName(d);
  mountSheet(`<section class="dsheet" role="dialog" aria-modal="true" aria-label="${esc(name)}" data-key="${esc(key)}"${t ? ` data-thing="${esc(t.id)}"` : ''}>
    <div class="grab" aria-hidden="true"></div>
    <header class="dhead"><div class="grow"><h2>${esc(name)}</h2><span class="tag">${esc(roomName(t ? t.room_id : d.room_id))}</span></div>
      <button class="iconbtn" data-full="${esc(href)}/settings" aria-label="Cài đặt">${I.gear}</button>
      <button class="iconbtn cancel" aria-label="Đóng">${I.x}</button></header>
    <div class="dbody"></div>
    <button class="wide" data-full="${esc(href)}">${t ? 'Lịch, điện năng, cài đặt' : 'Điều khiển, lịch sử, cài đặt'} ${I.chev}</button>
  </section>`);
  drawSheet();
}
// Gắn một tấm trượt từ dưới lên (chi tiết thiết bị, trình phát nhạc): khoá cuộn trang dưới, chạm nền/✕ hoặc kéo xuống để đóng.
function mountSheet(html) {
  closeSheet(true);
  const box = document.createElement('div');
  box.className = 'modal dwrap';
  box.innerHTML = html;
  document.body.append(box);
  lockPage(true);
  haptic('light');
  requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('open')));
  box.addEventListener('click', (e) => {
    if (e.target === box || e.target.closest('.cancel')) return closeSheet();
    const full = e.target.closest('[data-full]');
    if (full) { closeSheet(true); nav(full.dataset.full, { anim: 'in-left' }); }
  });
  // Kéo tấm xuống (khi nội dung đang ở đầu) để đóng.
  const sh = box.querySelector('.dsheet');
  let y0 = null, dy = 0;
  sh.addEventListener('touchstart', (e) => { y0 = sh.scrollTop <= 0 && !e.target.closest('input, .hscroll') ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
  sh.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    if (dy > 0) { e.preventDefault(); sh.style.transition = 'none'; sh.style.transform = `translate3d(0, ${dy}px, 0)`; }
  }, { passive: false });
  sh.addEventListener('touchend', () => {
    if (y0 == null) return;
    y0 = null;
    sh.style.transition = '';
    if (dy > 110) closeSheet(); else sh.style.transform = '';
  });
  return box;
}

function drawSheet() {
  const sh = document.querySelector('.dsheet');
  if (!sh) return;
  const key = sh.dataset.key;
  if (key === 'env' || key.startsWith('music:')) return;
  const body = sh.querySelector('.dbody');
  const t = key.startsWith('t:') ? findThing(Number(key.slice(2))) : null;
  if (t) {
    body.innerHTML = `${t.online === false ? '<p class="notice">Thiết bị đang mất kết nối; lệnh sẽ không tới được.</p>' : ''}${thingControl(t)}<div id="codes"></div>`;
    if (t.kind === 'camera') loadSnapshot(t);
    if (viaIr(t) && mayControl(t)) loadCodes(t);
    return;
  }
  const d = findDev(key.slice(2));
  if (!d) return closeSheet(true);
  body.innerHTML = `<p class="muted small"><span class="dot ${d.online ? 'on' : 'off'}"></span> ${esc(d.online ? 'Đang kết nối' : offline(d))}</p>
    ${smoke(d) ? '<div class="alarm">Phát hiện khói</div>' : ''}${boardControl(d)}`;
}

function closeSheet(now) {
  const box = document.querySelector('.dwrap');
  lockPage(false);
  if (!box) return;
  if (now) return box.remove();
  box.classList.remove('open');
  setTimeout(() => box.remove(), 240);
}

// Ảnh chụp mới nhất làm nền ô camera (giữ 60 giây, không tải lại mỗi lần vẽ trang).
const snaps = new Map();
async function camThumbs() {
  for (const el of document.querySelectorAll('[data-cam]:not(.shot)')) {
    const id = Number(el.dataset.cam);
    let hit = snaps.get(id);
    if (!hit || Date.now() - hit.at > 60000) {
      const r = await api('GET', `/v1/homes/${S.home.id}/things/${id}/snapshot`).catch(() => null);
      const img = r?.status === 200 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(r.body?.image || '') ? r.body.image : null;
      hit = { img, at: Date.now() };
      snaps.set(id, hit);
    }
    if (hit.img && el.isConnected) { el.style.backgroundImage = `url(${hit.img})`; el.classList.add('shot'); }
  }
}
