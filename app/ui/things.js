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

const devIcon = (d) => (d?.model === 'full' ? 'speaker' : d?.model === 'panel' ? 'tv' : d?.model === 'energy' ? 'energy' : 'chip');
const itemOf = (t) => ({ key: `t:${t.id}`, name: t.name, room: t.room_id, online: t.online !== false, group: kindOf(t).group, icon: kindOf(t).icon, href: `#/thing/${t.id}`, t });
const itemOfDev = (d) => ({ key: `d:${d.id}`, name: devName(d), room: d.room_id, online: d.online, group: 'sensor', icon: devIcon(d), href: `#/dev/${encodeURIComponent(d.id)}`, d });
const items = () => S.things.map(itemOf).concat(S.devices.map(itemOfDev));

// Cấu hình RS485 cho bo năng lượng (mục 4.3 PROTOCOL.md, thiết kế bo năng lượng mục 6.3–6.4).
const INV_MODELS = [['deye_1p', 'Deye 1 pha'], ['deye_3p', 'Deye 3 pha']];
const GRID_CTS = [['internal', 'CT trong biến tần'], ['external', 'CT kẹp ngoài (tại công-tơ)']];
const RS485_KINDS = ['solar', 'energy_meter', 'battery'];
const invModelLabel = (m) => (INV_MODELS.find(([k]) => k === m) || [, m || '–'])[1];
const energyBoards = () => S.devices.filter((d) => d.model === 'energy').sort((a, b) => (b.online ? 1 : 0) - (a.online ? 1 : 0));
function rs485Summary(t) {
  const c = t?.config || {};
  if (c.protocol === 'jk_rs485') return 'JK BMS (RS485 nội bộ)';
  if (c.protocol === 'modbus') {
    const parts = ['Modbus', c.model ? invModelLabel(c.model) : '', c.addr != null ? `địa chỉ ${num(c.addr, 1)}` : '', c.grid_ct === 'external' ? 'CT ngoài' : ''];
    return parts.filter(Boolean).join(' · ');
  }
  return c.protocol || 'RS485';
}
function buildRs485Config(kind, proto, model, addr, gridCt) {
  if (proto === 'jk_rs485') return { protocol: 'jk_rs485' };
  const n = Math.max(1, Math.min(247, Math.round(num(addr, 1))));
  const cfg = { protocol: 'modbus', model: String(model || 'deye_1p').trim() || 'deye_1p', addr: n };
  if (kind !== 'battery' && gridCt === 'external') cfg.grid_ct = 'external';
  return cfg;
}
function rs485Error(r) {
  const msg = errOf(r);
  if (r?.status === 400 && /grid_ct/i.test(msg)) return `${msg} Máy chủ chưa hỗ trợ tuỳ chọn CT ngoài (grid_ct). Chọn CT trong biến tần hoặc cập nhật máy chủ.`;
  return msg;
}
function rs485ConfigHtml(kind, proto, cfg = {}, prefix = 'rs') {
  if (proto === 'jk_rs485') return '<p class="small muted">Bo chỉ nghe bus RS485 nội bộ giữa các pack pin JK-PB (115200 bps), tự gom mọi pack đang chạy.</p>';
  const curModel = cfg.model || 'deye_1p';
  const models = INV_MODELS.some(([k]) => k === curModel) ? INV_MODELS : INV_MODELS.concat([[curModel, curModel]]);
  const curCt = cfg.grid_ct === 'external' ? 'external' : 'internal';
  return `<label for="${prefix}-model">Model biến tần</label>
    <select id="${prefix}-model" data-rscfg="model">${models.map(([k, l]) => `<option value="${esc(k)}"${k === curModel ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>
    <label for="${prefix}-addr">Địa chỉ Modbus (1–247)</label>
    <input id="${prefix}-addr" data-rscfg="addr" type="number" min="1" max="247" inputmode="numeric" value="${esc(num(cfg.addr, 1))}">
    ${kind !== 'battery' ? `<label for="${prefix}-ct">Cảm biến dòng lưới (CT)</label>
      <select id="${prefix}-ct" data-rscfg="grid_ct">${GRID_CTS.map(([k, l]) => `<option value="${k}"${k === curCt ? ' selected' : ''}>${l}</option>`).join('')}</select>` : ''}`;
}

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
    case 'energy_meter': {
      const pw = num(s.power_w, 0);
      const solar = s.buy_today_kwh != null || s.sell_today_kwh != null || pw < 0;
      const dir = !solar ? '' : pw > 10 ? 'mua lưới' : pw < -10 ? 'bán lưới' : 'cân bằng';
      return `${nf.format(solar ? Math.abs(pw) : pw)} W${dir ? ` (${dir})` : ''}${s.voltage != null ? ` · ${nf.format(num(s.voltage, 0))} V` : ''}`;
    }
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
  if (t.kind === 'battery') {
    const pw = num(s.power_w, 0);
    return ring(Math.round(num(s.soc, 0)), '%', pw < -10 ? 'Đang sạc' : pw > 10 ? 'Đang cấp' : 'Nghỉ', num(s.soc, 0) / 100);
  }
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
  // Bộ điều khiển: ô là cái loa (bản đầy đủ), màn hình, bo năng lượng hoặc con chip; số đo nằm ở mục không khí của phòng.
  const art = `<span class="glow">${I[devIcon(d)]}</span>`;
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
  if (RS485_KINDS.includes(t.kind)) patchEnergyFlow();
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

const deltaLv = (mv) => (mv == null ? '' : mv <= 30 ? 'good' : mv <= 80 ? 'fair' : 'bad');
function jkPacks(raw = {}) {
  const map = new Map();
  for (const [k, v] of Object.entries(raw)) {
    const m = /^p(\d+)_(soc|v|w|delta_mv|temp|cycles)$/.exec(k);
    if (!m) continue;
    const id = Number(m[1]);
    const p = map.get(id) || { id };
    p[m[2]] = num(v);
    map.set(id, p);
  }
  return [...map.values()].sort((a, b) => a.id - b.id);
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
    case 'energy_meter': {
      const pw = num(raw.power_w, 0);
      const isSolar = raw.buy_today_kwh != null || raw.sell_today_kwh != null || pw < 0;
      const headText = !isSolar ? `${nf.format(pw)} W đang dùng`
        : pw < -10 ? `${nf.format(Math.abs(pw))} W đang bán lên lưới`
        : pw > 10 ? `${nf.format(pw)} W đang mua lưới` : '0 W · Cân bằng lưới';
      return `<div class="stage${Math.abs(pw) > 10 ? ' on' : ''}"><span class="glow big">${I[k.icon]}</span><p data-ts="${esc(t.id)}">${esc(t.online === false ? 'Mất kết nối' : headText)}</p></div>
        <div class="ptiles">
          ${raw.buy_today_kwh != null ? tileOf('bolt', 'Mua hôm nay', `${nf2.format(num(raw.buy_today_kwh, 0))} kWh`) : ''}
          ${raw.sell_today_kwh != null ? tileOf('sun', 'Bán hôm nay', `${nf2.format(num(raw.sell_today_kwh, 0))} kWh`) : ''}
          ${raw.voltage != null ? tileOf('bolt', 'Điện áp lưới', `${nf.format(num(raw.voltage, 0))} V`) : ''}
          ${raw.grid_hz != null ? tileOf('chart', 'Tần số lưới', `${nf2.format(num(raw.grid_hz, 0))} Hz`) : ''}
        </div>
        <button class="panel rowbtn" data-go="#/more/energy"><span>Điện năng tiêu thụ &amp; Chi phí EVN<b>Xem chi tiết</b></span>${I.chev}</button>`;
    }
    case 'solar': {
      const pv = num(raw.pv_w, 0);
      const headText = t.online === false ? 'Mất kết nối' : pv > 0 ? `${nf.format(pv)} W đang phát` : '0 W · Nghỉ';
      return `<div class="stage${pv > 0 ? ' on' : ''}"><span class="glow big">${I[k.icon]}</span><p data-ts="${esc(t.id)}">${esc(headText)}</p></div>
        <div class="ptiles">
          ${tileOf('sun', 'PV hôm nay', `${nf2.format(num(raw.today_kwh, 0))} kWh`)}
          ${raw.load_w != null ? tileOf('home', 'Tải nhà hiện tại', `${nf.format(num(raw.load_w, 0))} W`) : ''}
          ${raw.load_today_kwh != null ? tileOf('bolt', 'Tải hôm nay', `${nf2.format(num(raw.load_today_kwh, 0))} kWh`) : ''}
          ${raw.pv1_w != null ? tileOf('sun', 'Chuỗi PV 1', `${nf.format(num(raw.pv1_w, 0))} W`) : ''}
          ${raw.pv2_w != null ? tileOf('sun', 'Chuỗi PV 2', `${nf.format(num(raw.pv2_w, 0))} W`) : ''}
          ${raw.temp != null ? tileOf('thermo', 'Nhiệt độ biến tần', `${nf.format(num(raw.temp, 0))} °C`) : ''}
        </div>
        <button class="panel rowbtn" data-go="#/more/energy"><span>Luồng năng lượng nhà<b>Xem tổng quan</b></span>${I.chev}</button>`;
    }
    case 'battery': {
      const pw = num(raw.power_w, 0), soc = Math.round(num(raw.soc, 0));
      const word = t.online === false ? 'Mất kết nối' : pw < -10 ? 'Đang sạc' : pw > 10 ? 'Đang cấp điện' : 'Nghỉ';
      const packs = jkPacks(raw);
      const hasCells = raw.cell_min_mv != null || raw.cell_max_mv != null || raw.cell_delta_mv != null;
      const dmv = num(raw.cell_delta_mv);
      const dlv = deltaLv(dmv);
      const packWord = (w) => (w == null ? '–' : w < -10 ? `Sạc ${nf.format(Math.abs(w))} W` : w > 10 ? `Xả ${nf.format(w)} W` : '0 W');
      return `<div class="stage${Math.abs(pw) > 10 || soc > 0 ? ' on' : ''}">${ring(soc, '%', word, soc / 100)}</div>
        <div class="ptiles">
          ${tileOf('bolt', pw < -10 ? 'Công suất sạc' : pw > 10 ? 'Công suất cấp' : 'Công suất', `${nf.format(Math.abs(pw))} W`)}
          ${raw.voltage != null ? tileOf('bolt', 'Điện áp', `${nf2.format(num(raw.voltage, 0))} V`) : ''}
          ${raw.temp != null ? tileOf('thermo', 'Nhiệt độ cao nhất', `${nf.format(num(raw.temp, 0))} °C`) : ''}
          ${raw.packs != null ? tileOf('battery', 'Số pack hoạt động', `${nf0.format(num(raw.packs, 0))} pack`) : ''}
          ${raw.charge_today_kwh != null ? tileOf('bolt', 'Sạc hôm nay', `${nf2.format(num(raw.charge_today_kwh, 0))} kWh`) : ''}
          ${raw.discharge_today_kwh != null ? tileOf('bolt', 'Xả hôm nay', `${nf2.format(num(raw.discharge_today_kwh, 0))} kWh`) : ''}
        </div>
        ${hasCells ? `<div class="panel cellbox">
          <div class="row between"><h3>Điện áp cell</h3>${dmv != null ? `<span class="lv-pill ${dlv}">Lệch ${nf0.format(dmv)} mV</span>` : ''}</div>
          <div class="cell-cols">
            <div><span>Thấp nhất</span><b>${raw.cell_min_mv != null ? `${nf0.format(num(raw.cell_min_mv, 0))} mV` : '–'}</b></div>
            <div><span>Chênh lệch</span><b>${dmv != null ? `${nf0.format(dmv)} mV` : '–'}</b></div>
            <div><span>Cao nhất</span><b>${raw.cell_max_mv != null ? `${nf0.format(num(raw.cell_max_mv, 0))} mV` : '–'}</b></div>
          </div>
        </div>` : ''}
        ${packs.length ? `<div class="pack-sec"><h2>Chi tiết từng pack <span class="tag">${packs.length} pack</span></h2>
          <ul class="list packs">${packs.map((p) => `<li class="pack-row">
            <div class="pack-top">
              <strong>Pack ${p.id}</strong>
              <span class="pack-soc"><i><b style="width:${Math.max(0, Math.min(100, p.soc ?? 0))}%"></b></i>${p.soc != null ? `${nf0.format(p.soc)}%` : '–'}</span>
              <span class="pack-w${p.w < -10 ? ' chg' : p.w > 10 ? ' dis' : ''}">${esc(packWord(p.w))}</span>
            </div>
            <div class="pack-stats">
              <div><span>Áp</span><b>${p.v != null ? `${nf2.format(p.v)} V` : '–'}</b></div>
              <div><span>Lệch</span><b>${p.delta_mv != null ? `<i class="lv ${deltaLv(p.delta_mv)}"></i> ${nf0.format(p.delta_mv)} mV` : '–'}</b></div>
              <div><span>Nhiệt</span><b>${p.temp != null ? `${nf.format(p.temp)} °C` : '–'}</b></div>
              <div><span>Chu kỳ</span><b>${p.cycles != null ? nf0.format(p.cycles) : '–'}</b></div>
            </div>
          </li>`).join('')}</ul></div>` : ''}
        <button class="panel rowbtn" data-go="#/more/energy"><span>Luồng năng lượng nhà<b>Xem tổng quan</b></span>${I.chev}</button>`;
    }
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
  const isRs485 = t.link === 'rs485';
  const cfg = t.config || {};
  const hubsSorted = S.devices.filter(isHub).sort((a, b) => (b.model === 'energy' ? 1 : 0) - (a.model === 'energy' ? 1 : 0));
  const protos = t.kind === 'battery' ? [['jk_rs485', 'JK BMS (RS485 nội bộ)'], ['modbus', 'Modbus (qua biến tần)']] : [['modbus', 'Modbus (biến tần / đồng hồ)']];
  let curProto = cfg.protocol || protos[0][0];
  if (!protos.some(([p]) => p === curProto)) protos.push([curProto, curProto]);
  $app.innerHTML = `${head}
  <div class="devhead"><div class="pic">${I[kindOf(t).icon]}</div><h2>${esc(t.name)}</h2><span class="tag">${esc(kindOf(t).label)}</span></div>
  ${can(MANAGE) ? `<form class="panel" id="tset">
    <label for="tname">Tên</label><input id="tname" required maxlength="64" value="${esc(t.name)}">
    <label for="troom">Phòng</label>${roomSelect('troom', t.room_id)}
    ${isRs485 ? `<label for="tvia">Bo năng lượng (RS485)</label><select id="tvia">${hubsSorted.map((d) => `<option value="${esc(d.id)}"${d.id === t.via_device ? ' selected' : ''}>${esc(devName(d))}${d.online ? '' : ' (mất kết nối)'}</option>`).join('')}</select>
      <label for="tproto">Giao thức</label><select id="tproto">${protos.map(([p, l]) => `<option value="${esc(p)}"${p === curProto ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>
      <div id="trs485">${rs485ConfigHtml(t.kind, curProto, cfg, 'ts')}</div>` : ''}
    <div class="actions"><button class="primary wide">Lưu</button></div></form>` : ''}
  <ul class="list" style="margin-top:14px">
    <li><div class="grow"><h3>Yêu thích</h3><span class="tag">Hiện trên Trang chủ</span></div><button class="switch" role="switch" aria-checked="${isFav(`t:${t.id}`)}" id="fav" aria-label="Yêu thích"></button></li>
    <li class="go" data-swap="#/thing/${t.id}/schedule"><div class="grow"><h3>Tự động hoá liên quan</h3><span class="tag">${autos ? `${n} tự động hoá` : 'Sắp có'}</span></div><span class="chev">${I.chev}</span></li>
    <li ${t.via_device ? `class="go" data-go="#/dev/${esc(encodeURIComponent(t.via_device))}"` : ''}><div class="grow"><h3>Kết nối</h3><span class="tag">${esc(linkText(t))}${isRs485 ? ` · ${esc(rs485Summary(t))}` : ''}${t.has_secret ? ' · có mật khẩu (lưu mã hoá)' : ''}</span></div>${t.via_device ? `<span class="chev">${I.chev}</span>` : ''}</li>
    <li><div class="grow"><h3>Chia sẻ thiết bị</h3><span class="tag">Cho người ngoài nhà dùng riêng thiết bị này</span></div><span class="soon">sắp có</span></li>
  </ul>
  ${can(MANAGE) ? '<div class="actions"><button class="danger wide" id="tdel">Xoá thiết bị</button></div>' : ''}`;
  document.getElementById('fav').onclick = (e) => { setFav(`t:${t.id}`, !isFav(`t:${t.id}`)); e.target.setAttribute('aria-checked', isFav(`t:${t.id}`)); };
  const pSel = document.getElementById('tproto');
  if (pSel) pSel.onchange = () => {
    curProto = pSel.value;
    document.getElementById('trs485').innerHTML = rs485ConfigHtml(t.kind, curProto, cfg, 'ts');
  };
  const f = document.getElementById('tset');
  if (f) f.onsubmit = async (ev) => {
    ev.preventDefault();
    const room = document.getElementById('troom').value;
    const body = { name: document.getElementById('tname').value.trim(), room_id: room ? Number(room) : null };
    if (isRs485) {
      const via = document.getElementById('tvia')?.value;
      if (!via) return toast('Chọn bo năng lượng cho thiết bị RS485.');
      const proto = document.getElementById('tproto').value;
      const model = document.getElementById('ts-model')?.value;
      const addr = document.getElementById('ts-addr')?.value;
      const ct = document.getElementById('ts-ct')?.value;
      Object.assign(body, { via_device: via, link: 'rs485', config: buildRs485Config(t.kind, proto, model, addr, ct) });
    }
    const r = await api('PATCH', `/v1/homes/${S.home.id}/things/${t.id}`, body);
    if (![200, 204].includes(r.status)) return toast(isRs485 ? rs485Error(r) : errOf(r));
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

// ---------- luồng năng lượng & widget Deye (tổng quan công suất · lịch sử · phân phối · môi trường) ----------

function fmtW(w, signed = false) {
  if (w == null || Number.isNaN(Number(w))) return { v: '–', u: '', text: '–' };
  const x = Number(w), abs = Math.abs(x), sign = signed && x < 0 ? '-' : '';
  if (abs >= 1000) {
    const v = sign + nf2.format(abs / 1000);
    return { v, u: 'kW', text: `${v} kW` };
  }
  const v = sign + nf.format(abs);
  return { v, u: 'W', text: `${v} W` };
}

function energySystem(boardId = null) {
  const pool = (S.things || []).filter((t) => !boardId || String(t.via_device) === String(boardId));
  const ok = (t) => !!(t && t.online !== false && t.state?.reachable !== false && (!t.via_device || findDev(t.via_device)?.online !== false));
  const pick = (list, prefer) => list.find((t) => ok(t) && prefer(t)) || list.find(ok) || list.find(prefer) || list[0] || null;
  const solar = pick(pool.filter((t) => t.kind === 'solar'), (t) => t.link === 'rs485');
  const meter = pick(pool.filter((t) => t.kind === 'energy_meter'), (t) => t.link === 'rs485' || t.state?.buy_today_kwh != null || t.state?.sell_today_kwh != null);
  const batt = pick(pool.filter((t) => t.kind === 'battery'), (t) => t.config?.protocol === 'jk_rs485');
  const hasSystem = !!(solar || batt || (meter && (meter.link === 'rs485' || meter.state?.buy_today_kwh != null || meter.state?.sell_today_kwh != null)) || (!boardId && S.devices.some((d) => d.model === 'energy')));
  return { solar, meter, batt, ok, hasSystem };
}

function energyFlowHtml(boardId = null, { title = false, linkEnergy = false } = {}) {
  const sys = energySystem(boardId);
  if (!sys.hasSystem) return '';
  const { solar, meter, batt, ok } = sys;
  const sOk = ok(solar), mOk = ok(meter), bOk = ok(batt);
  const sSt = solar?.state || {}, mSt = meter?.state || {}, bSt = batt?.state || {};
  const pvW = sOk ? num(sSt.pv_w, 0) : 0;
  const loadW = sOk ? num(sSt.load_w, 0) : 0;
  const battW = bOk ? num(bSt.power_w, 0) : 0; // âm = sạc, dương = cấp điện
  const gridW = mOk ? num(mSt.power_w, 0) : 0; // dương = mua lưới, âm = bán lưới

  const pvVal = fmtW(pvW), loadVal = fmtW(loadW), battVal = fmtW(battW), gridVal = fmtW(gridW);

  const pvActive = sOk && pvW > 10;
  const loadActive = sOk && Math.abs(loadW) > 10;
  const battActive = bOk && Math.abs(battW) > 10;
  const gridActive = mOk && Math.abs(gridW) > 10;
  const anyActive = pvActive || loadActive || battActive || gridActive;

  const nodeAttr = (t, fallbackKind) => (t ? `class="ef-node ${fallbackKind}${ok(t) ? '' : ' lost'}" data-go="#/thing/${esc(t.id)}" role="button" tabindex="0"`
    : can(MANAGE) ? `class="ef-node ${fallbackKind} empty" data-go="${boardId ? `#/dev/${esc(encodeURIComponent(boardId))}/rs485` : `#/devices/add/${fallbackKind === 'load' ? 'solar' : fallbackKind === 'grid' ? 'energy_meter' : fallbackKind}`}" role="button" tabindex="0"`
    : `class="ef-node ${fallbackKind} empty"`);

  const pvSub = !solar ? 'Chưa có thiết bị' : !sOk ? 'Mất kết nối' : sSt.today_kwh != null ? `Hôm nay ${nf.format(num(sSt.today_kwh, 0))} kWh` : 'Điện mặt trời';
  const loadSub = !solar ? 'Chưa có số đo' : !sOk ? 'Mất kết nối' : sSt.load_today_kwh != null ? `Hôm nay ${nf.format(num(sSt.load_today_kwh, 0))} kWh` : 'Cổng tải nhà';

  const soc = Math.round(num(bSt.soc, 0));
  const bState = !batt ? 'Chưa gắn' : !bOk ? 'Mất kết nối' : battW < -10 ? 'Đang sạc' : battW > 10 ? 'Đang cấp' : 'Nghỉ';
  const bSub = !batt ? 'Thêm pin lưu trữ' : !bOk ? 'Kiểm tra kết nối'
    : [bSt.voltage != null ? `${nf.format(num(bSt.voltage, 0))} V` : '', bSt.packs != null ? `${nf0.format(num(bSt.packs, 0))} pack` : bSt.charge_today_kwh != null ? `Sạc ${nf.format(num(bSt.charge_today_kwh, 0))} kWh` : ''].filter(Boolean).join(' · ') || 'Pin lưu trữ';

  const gSell = mOk && gridW < -10;
  const gBuy = mOk && gridW > 10;
  const gState = !meter ? 'Chưa gắn' : !mOk ? 'Mất kết nối' : gSell ? 'Đang bán' : gBuy ? 'Đang mua' : 'Hòa lưới';
  const gSub = !meter ? 'Thêm công-tơ lưới' : !mOk ? 'Kiểm tra kết nối'
    : mSt.buy_today_kwh != null || mSt.sell_today_kwh != null
      ? `Mua ${nf.format(num(mSt.buy_today_kwh, 0))} · Bán ${nf.format(num(mSt.sell_today_kwh, 0))} kWh`
      : mSt.voltage != null ? `${nf.format(num(mSt.voltage, 0))} V` : 'Lưới điện';

  const pvBadge = solar && sOk && sSt.today_kwh != null ? `<span class="tag">PV ${nf.format(num(sSt.today_kwh, 0))} kWh</span>` : '';
  const line = (cls, d, active, rev) => `<path class="ef-track" d="${d}"/><path class="ef-line ${cls}${active ? ' active' : ''}${rev ? ' rev' : ''}" d="${d}"/>`;

  return `<div class="eflow panel">
    ${title ? `<div class="ef-head ecard-head"><h3>${I.energy} Tổng quan công suất</h3>${linkEnergy ? '<button class="link" data-go="#/more/energy">Chi tiết ›</button>' : pvBadge}</div>` : ''}
    <div class="ef-stage">
      <svg class="ef-svg" viewBox="0 0 200 120" preserveAspectRatio="none" aria-hidden="true">
        ${line('solar', 'M 48 48 Q 48 60 100 60', pvActive, false)}
        ${line('load', 'M 100 60 Q 152 60 152 48', loadActive, sOk && loadW < -10)}
        ${line('batt', 'M 100 60 Q 48 60 48 72', battActive, battW > 10)}
        ${line('grid', 'M 152 72 Q 152 60 100 60', gridActive, gSell)}
      </svg>
      <div class="ef-hub${anyActive ? ' active' : ''}" aria-hidden="true">${I.bolt}</div>
      <div class="ef-grid">
        <div ${nodeAttr(solar, 'solar')}>
          <div class="ef-top"><span class="ef-ic">${I.sun}</span><span class="ef-lbl">Mặt trời</span></div>
          <b class="ef-val">${solar && sOk ? `${pvVal.v} <small>${pvVal.u}</small>` : '–'}</b>
          <span class="ef-sub">${esc(pvSub)}</span>
        </div>
        <div ${nodeAttr(solar, 'load')}>
          <div class="ef-top"><span class="ef-ic">${I.home}</span><span class="ef-lbl">Tải nhà</span></div>
          <b class="ef-val">${solar && sOk && sSt.load_w != null ? `${loadVal.v} <small>${loadVal.u}</small>` : '–'}</b>
          <span class="ef-sub">${esc(loadSub)}</span>
        </div>
        <div ${nodeAttr(batt, 'battery')}>
          <div class="ef-top"><span class="ef-ic">${I.battery}</span><span class="ef-lbl">Pin</span>${batt && bOk ? `<span class="ef-pill">${nf0.format(soc)}%</span>` : ''}</div>
          <b class="ef-val">${batt && bOk ? `${battVal.v} <small>${battVal.u} · ${esc(bState)}</small>` : esc(bState)}</b>
          ${batt && bOk ? `<div class="ef-bar"><i style="width:${Math.max(0, Math.min(100, soc))}%"></i></div>` : ''}
          <span class="ef-sub">${esc(bSub)}</span>
        </div>
        <div ${nodeAttr(meter, gSell ? 'grid sell' : gBuy ? 'grid buy' : 'grid')}>
          <div class="ef-top"><span class="ef-ic">${I.grid}</span><span class="ef-lbl">Lưới</span>${meter && mOk ? `<span class="ef-pill">${esc(gState)}</span>` : ''}</div>
          <b class="ef-val">${meter && mOk ? `${gridVal.v} <small>${gridVal.u}</small>` : esc(gState)}</b>
          <span class="ef-sub">${esc(gSub)}</span>
        </div>
      </div>
    </div>
  </div>`;
}

function energySection() {
  if (!energySystem().hasSystem) return '';
  return `<div class="row between"><h2>Năng lượng</h2><button class="link" data-go="#/more/energy">Chi tiết</button></div>
    <div data-eflow="" data-ef-title="0" data-ef-link="0">${energyFlowHtml(null, { title: false, linkEnergy: false })}</div>`;
}

function patchEnergyFlow() {
  document.querySelectorAll('[data-eflow]').forEach((el) => {
    const html = energyFlowHtml(el.dataset.eflow || null, { title: el.dataset.efTitle === '1', linkEnergy: el.dataset.efLink === '1' });
    if (html) el.innerHTML = html;
  });
}

// ---------- Widget 2: Dữ liệu lịch sử đa chuỗi & SOC pin (kiểu Deye) ----------

const EH_META = [
  { key: 'pv', label: 'PV', color: '#22c55e', signed: false, unit: 'W' },
  { key: 'load', label: 'Tiêu thụ', color: '#f97316', signed: false, unit: 'W' },
  { key: 'grid', label: 'Lưới', color: '#8b5cf6', signed: true, unit: 'W' },
  { key: 'batt', label: 'Pin', color: '#38bdf8', signed: true, unit: 'W' },
  { key: 'soc', label: 'SOC', color: '#3b82f6', signed: false, unit: '%' },
];

function ehNiceStep(v) {
  if (v <= 500) return 500;
  if (v <= 1000) return 1000;
  if (v <= 2000) return 2000;
  if (v <= 4000) return 4000;
  if (v <= 6000) return 6000;
  if (v <= 8000) return 8000;
  return Math.ceil(v / 2000) * 2000;
}

function ehFmtTime(ts, range) {
  const d = new Date(ts * 1000);
  const hh = String(d.getHours()).padStart(2, '0'), mm = String(d.getMinutes()).padStart(2, '0');
  if (range === 'day') return `${hh}:${mm}`;
  const dd = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  if (range === 'week') return `${dd} ${hh}:${mm}`;
  return dd;
}

function energyHistData(hist) {
  const s = hist?.series || {};
  const range = hist?.range || 'day';
  const start = num(hist?.start, Math.floor(Date.now() / 1000) - 86400);
  const end = Math.max(start + 60, num(hist?.end, Math.floor(Date.now() / 1000)));
  const span = end - start;
  const powerKeys = ['pv', 'load', 'grid', 'batt'];
  const allPts = {};
  const timeSet = new Set();
  for (const m of EH_META) {
    const pts = (Array.isArray(s[m.key]) ? s[m.key] : [])
      .filter((p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(Number(p[0])) && Number.isFinite(Number(p[1])))
      .map((p) => [Number(p[0]), Number(p[1])])
      .sort((a, b) => a[0] - b[0]);
    allPts[m.key] = pts;
    for (const [t] of pts) timeSet.add(t);
  }
  const times = [...timeSet].sort((a, b) => a - b);
  const hidden = S.energyHidden instanceof Set ? S.energyHidden : new Set();

  let rawMin = 0, rawMax = 0;
  for (const k of powerKeys) {
    if (hidden.has(k)) continue;
    for (const [, v] of allPts[k]) {
      if (v < rawMin) rawMin = v;
      if (v > rawMax) rawMax = v;
    }
  }
  const yMax = ehNiceStep(Math.max(500, rawMax));
  const yMin = rawMin < -50 ? -ehNiceStep(Math.abs(rawMin)) : 0;
  const yUnit = Math.max(Math.abs(yMax), Math.abs(yMin)) >= 1000 ? 'kW' : 'W';
  const ySpan = Math.max(1, yMax - yMin);

  const W = 600, H = 190, P = { l: 42, r: 10, t: 12, b: 14 };
  const xOf = (t) => P.l + Math.max(0, Math.min(1, (t - start) / span)) * (W - P.l - P.r);
  const yOf = (v) => H - P.b - ((v - yMin) / ySpan) * (H - P.t - P.b);

  const tol = Math.max(900, span / 24);
  const findNearest = (pts, t) => {
    if (!pts.length) return null;
    let lo = 0, hi = pts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (pts[mid][0] < t) lo = mid + 1; else hi = mid;
    }
    const cand = [pts[lo], lo > 0 ? pts[lo - 1] : null].filter(Boolean);
    cand.sort((a, b) => Math.abs(a[0] - t) - Math.abs(b[0] - t));
    return Math.abs(cand[0][0] - t) <= tol ? cand[0][1] : null;
  };

  const frames = times.map((t) => {
    const vals = {};
    for (const m of EH_META) vals[m.key] = findNearest(allPts[m.key], t);
    return { t, x: xOf(t), vals };
  });

  // 12 ô pin SOC dọc đáy biểu đồ
  const slots = Array.from({ length: 12 }, (_, idx) => {
    const a = start + (span * idx) / 12, b = start + (span * (idx + 1)) / 12;
    const inSlot = allPts.soc.filter(([t]) => t >= a && (idx === 11 ? t <= b : t < b)).map(([, v]) => v);
    const val = inSlot.length ? inSlot.reduce((sum, v) => sum + v, 0) / inSlot.length : null;
    return { x: xOf((a + b) / 2), val: val == null ? null : Math.max(0, Math.min(100, val)) };
  });

  return { hist, range, start, end, span, allPts, times, frames, hidden, yMin, yMax, yUnit, W, H, P, xOf, yOf, slots };
}

function energyHistoryHtml(hist) {
  const d = energyHistData(hist);
  const activeCount = EH_META.filter((m) => !d.hidden.has(m.key) && d.allPts[m.key].length).length;
  const head = `<div class="ef-head ecard-head"><h3>Dữ liệu lịch sử</h3><span class="eh-badge">${I.filter} ${activeCount}/${EH_META.length}</span></div>`;
  if (!d.times.length) {
    return `<div class="panel eh-card" data-eh>${head}<p class="empty">Chưa có dữ liệu lịch sử trong khoảng này.</p></div>`;
  }
  const ticks = [d.yMax, 0].concat(d.yMin < 0 ? [d.yMin] : []);
  if (d.yMax >= 2000) ticks.push(d.yMax / 2);
  const uniqTicks = [...new Set(ticks)].sort((a, b) => b - a);
  const fmtTick = (v) => (d.yUnit === 'kW' ? nf.format(v / 1000) : nf0.format(v));

  const paths = ['pv', 'load', 'grid', 'batt'].map((k) => {
    const m = EH_META.find((x) => x.key === k);
    const pts = d.allPts[k];
    if (!pts.length) return '';
    const path = pts.map(([t, v], i) => `${i ? 'L' : 'M'}${d.xOf(t).toFixed(1)},${d.yOf(v).toFixed(1)}`).join(' ');
    return `<path class="eh-line${d.hidden.has(k) ? ' off' : ''}" data-eh-line="${k}" stroke="${m.color}" d="${path}"/>`;
  }).join('');

  const frame = d.frames[d.frames.length - 1];
  const dots = ['pv', 'load', 'grid', 'batt'].map((k) => {
    const m = EH_META.find((x) => x.key === k);
    const v = frame.vals[k];
    const show = v != null && !d.hidden.has(k);
    return `<circle class="eh-dot" data-eh-dot="${k}" cx="${frame.x.toFixed(1)}" cy="${(v != null ? d.yOf(v) : d.yOf(0)).toFixed(1)}" r="4" fill="${m.color}"${show ? '' : ' hidden'}/>`;
  }).join('');

  // 12 ô pin SOC
  const socSvg = d.allPts.soc.length && !d.hidden.has('soc')
    ? `<svg class="eh-soc" viewBox="0 0 ${d.W} 56" aria-hidden="true">
      <line class="eh-grid" x1="${d.P.l}" x2="${d.W - d.P.r}" y1="8" y2="8"/>
      <line class="eh-grid" x1="${d.P.l}" x2="${d.W - d.P.r}" y1="48" y2="48"/>
      <text class="eh-ax" x="${d.P.l - 6}" y="12" text-anchor="end">100</text>
      <text class="eh-ax" x="${d.P.l - 6}" y="50" text-anchor="end">0</text>
      ${d.slots.map((sl) => {
        const bw = 18, bh = 34, x = sl.x - bw / 2, y = 11;
        const fh = sl.val == null ? 0 : Math.max(sl.val > 0 ? 3 : 0, (sl.val / 100) * (bh - 4));
        return `<rect class="eh-cap" x="${(sl.x - 4).toFixed(1)}" y="7.5" width="8" height="3.5" rx="1"/>
          <rect class="eh-batt" x="${x.toFixed(1)}" y="${y}" width="${bw}" height="${bh}" rx="3.5"/>
          ${fh > 0 ? `<rect class="eh-fill" x="${(x + 2).toFixed(1)}" y="${(y + bh - 2 - fh).toFixed(1)}" width="${bw - 4}" height="${fh.toFixed(1)}" rx="2"/>` : ''}`;
      }).join('')}
    </svg>`
    : '';

  const xLabs = d.range === 'day'
    ? [0, 0.25, 0.5, 0.75, 1].map((f, i) => [d.start + f * d.span, `${String(i * 6).padStart(2, '0')}:00`])
    : [0, 0.25, 0.5, 0.75, 1].map((f) => {
      const ts = d.start + f * d.span;
      return [ts, ehFmtTime(ts, d.range)];
    });
  const pct = Math.max(8, Math.min(92, (frame.x / d.W) * 100));

  const legend = EH_META.filter((m) => d.allPts[m.key].length).map((m) => {
    const v = frame.vals[m.key];
    const txt = v == null ? '–' : m.unit === '%' ? `${nf.format(v)} %` : fmtW(v, m.signed).text;
    const isOff = d.hidden.has(m.key);
    return `<button type="button" class="eh-item${isOff ? ' off' : ''}" data-eh-toggle="${m.key}" aria-pressed="${!isOff}">
      <i style="background:${m.color}"></i><span>${esc(m.label)}</span><b data-eh-val="${m.key}">${esc(txt)}</b></button>`;
  }).join('');

  return `<div class="panel eh-card" data-eh>
    ${head}
    <div class="eh-plot">
      <div class="eh-unit">${esc(d.yUnit)}</div>
      <svg class="eh-svg" viewBox="0 0 ${d.W} ${d.H}" role="img" aria-label="Biểu đồ lịch sử công suất">
        ${uniqTicks.map((t) => `<line class="eh-grid${t === 0 ? ' zero' : ''}" x1="${d.P.l}" x2="${d.W - d.P.r}" y1="${d.yOf(t).toFixed(1)}" y2="${d.yOf(t).toFixed(1)}"/>
          <text class="eh-ax" x="${d.P.l - 6}" y="${(d.yOf(t) + 4).toFixed(1)}" text-anchor="end">${esc(fmtTick(t))}</text>`).join('')}
        ${paths}
        <line class="eh-cursor" data-eh-cursor x1="${frame.x.toFixed(1)}" x2="${frame.x.toFixed(1)}" y1="${d.P.t}" y2="${d.H - d.P.b}"/>
        ${dots}
      </svg>
      ${socSvg}
      <div class="eh-xaxis">
        ${xLabs.map(([, l]) => `<span>${esc(l)}</span>`).join('')}
        <span class="eh-timepill" data-eh-time style="left:${pct.toFixed(1)}%">${esc(ehFmtTime(frame.t, d.range))}</span>
      </div>
    </div>
    <div class="eh-legend">${legend}</div>
  </div>`;
}

function bindEnergyHistory(root, hist) {
  if (!root) return;
  const d = energyHistData(hist);
  if (!d.frames.length) return;
  const plot = root.querySelector('.eh-plot');
  const svg = root.querySelector('.eh-svg');
  const cursor = root.querySelector('[data-eh-cursor]');
  const timeEl = root.querySelector('[data-eh-time]');

  const showFrame = (frame) => {
    if (!frame) return;
    if (cursor) { cursor.setAttribute('x1', frame.x.toFixed(1)); cursor.setAttribute('x2', frame.x.toFixed(1)); }
    if (timeEl) {
      timeEl.textContent = ehFmtTime(frame.t, d.range);
      timeEl.style.left = `${Math.max(8, Math.min(92, (frame.x / d.W) * 100)).toFixed(1)}%`;
    }
    for (const m of EH_META) {
      const valEl = root.querySelector(`[data-eh-val="${m.key}"]`);
      const v = frame.vals[m.key];
      if (valEl) valEl.textContent = v == null ? '–' : m.unit === '%' ? `${nf.format(v)} %` : fmtW(v, m.signed).text;
      const dot = root.querySelector(`[data-eh-dot="${m.key}"]`);
      if (dot) {
        dot.setAttribute('cx', frame.x.toFixed(1));
        if (v != null) dot.setAttribute('cy', d.yOf(v).toFixed(1));
        dot.hidden = v == null || d.hidden.has(m.key);
      }
    }
  };

  const scrub = (clientX) => {
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    const sx = ((clientX - rect.left) / rect.width) * d.W;
    let best = d.frames[0], bestDist = Infinity;
    for (const f of d.frames) {
      const dist = Math.abs(f.x - sx);
      if (dist < bestDist) { bestDist = dist; best = f; }
    }
    showFrame(best);
  };

  if (plot) {
    let dragging = false;
    plot.addEventListener('pointerdown', (ev) => { dragging = true; scrub(ev.clientX); });
    plot.addEventListener('pointermove', (ev) => { if (dragging) scrub(ev.clientX); });
    window.addEventListener('pointerup', () => { dragging = false; }, { passive: true });
  }

  root.querySelectorAll('[data-eh-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!(S.energyHidden instanceof Set)) S.energyHidden = new Set();
      const k = btn.dataset.ehToggle;
      if (S.energyHidden.has(k)) S.energyHidden.delete(k); else S.energyHidden.add(k);
      const off = S.energyHidden.has(k);
      btn.classList.toggle('off', off);
      btn.setAttribute('aria-pressed', String(!off));
      const line = root.querySelector(`[data-eh-line="${k}"]`);
      if (line) line.classList.toggle('off', off);
      const dot = root.querySelector(`[data-eh-dot="${k}"]`);
      if (dot) dot.hidden = off;
      const socStrip = root.querySelector('.eh-soc');
      if (k === 'soc' && socStrip) socStrip.hidden = off;
      haptic('select');
    });
  });
}

// ---------- Widget 3: Phân phối năng lượng (Donut & Sankey) ----------

function integrateEnergy(points, startTs, endTs, maxGap = 3600) {
  const pts = (Array.isArray(points) ? points : [])
    .filter((p) => Array.isArray(p) && p.length >= 2 && Number(p[0]) >= startTs && Number(p[0]) <= endTs && Number.isFinite(Number(p[1])))
    .map((p) => [Number(p[0]), Number(p[1])])
    .sort((a, b) => a[0] - b[0]);
  if (pts.length < 2) return { posKwh: 0, negKwh: 0 };
  let pos = 0, neg = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const dt = Math.min(maxGap, Math.max(0, pts[i + 1][0] - pts[i][0]));
    if (!dt) continue;
    for (const v of [pts[i][1], pts[i + 1][1]]) {
      const kwh = (Math.abs(v) * (dt / 2)) / 3600000;
      if (v >= 0) pos += kwh; else neg += kwh;
    }
  }
  return { posKwh: pos, negKwh: neg };
}

function energyDistModel(sys, hist, e, range = 'day') {
  const sSt = sys?.solar?.state || {}, mSt = sys?.meter?.state || {}, bSt = sys?.batt?.state || {};
  const ser = hist?.series || {};
  const start = num(hist?.start, Math.floor(Date.now() / 1000) - 86400);
  const end = num(hist?.end, Math.floor(Date.now() / 1000));
  const gap = range === 'day' ? 3600 : 86400;

  const intPv = integrateEnergy(ser.pv, start, end, gap);
  const intLoad = integrateEnergy(ser.load, start, end, gap);
  const intGrid = integrateEnergy(ser.grid, start, end, gap);
  const intBatt = integrateEnergy(ser.batt, start, end, gap);

  const pv = range === 'day' && sSt.today_kwh != null ? Math.max(0, num(sSt.today_kwh, 0)) : intPv.posKwh;
  const load = range === 'day' && sSt.load_today_kwh != null ? Math.max(0, num(sSt.load_today_kwh, 0)) : intLoad.posKwh;
  const buy = range === 'day' && mSt.buy_today_kwh != null ? Math.max(0, num(mSt.buy_today_kwh, 0)) : Math.max(intGrid.posKwh, num(e?.range_kwh, 0));
  const sell = range === 'day' && mSt.sell_today_kwh != null ? Math.max(0, num(mSt.sell_today_kwh, 0)) : intGrid.negKwh;
  const charge = range === 'day' && bSt.charge_today_kwh != null ? Math.max(0, num(bSt.charge_today_kwh, 0)) : intBatt.negKwh;
  const discharge = range === 'day' && bSt.discharge_today_kwh != null ? Math.max(0, num(bSt.discharge_today_kwh, 0)) : intBatt.posKwh;

  const pvSell = Math.min(sell, pv);
  const pvCharge = Math.min(charge, Math.max(0, pv - pvSell));
  const pvLoad = Math.max(0, pv - pvSell - pvCharge);
  const disLoad = Math.min(discharge, Math.max(0, load - pvLoad));
  const buyLoad = Math.min(buy, Math.max(0, load - pvLoad - disLoad));
  const buyCharge = Math.min(Math.max(0, charge - pvCharge), Math.max(0, buy - buyLoad));

  return { pv, load, buy, sell, charge, discharge, pvSell, pvCharge, pvLoad, disLoad, buyLoad, buyCharge };
}

function edDonutBlock(title, centerIcon, totalKwh, leftItems, rightItems) {
  const all = [...leftItems, ...rightItems];
  const den = totalKwh > 0 ? totalKwh : all.reduce((a, b) => a + b.val, 0) || 1;
  let offset = 0;
  const arcs = all.filter((x) => x.val > 0.001).map((x) => {
    const pct = Math.min(100 - offset, (x.val / den) * 100);
    const seg = `<circle class="ed-seg-arc" cx="55" cy="55" r="42" pathLength="100" stroke="${x.color}" stroke-dasharray="${pct.toFixed(2)} 100" stroke-dashoffset="${(-offset).toFixed(2)}"/>`;
    offset += pct;
    return seg;
  }).join('');

  const pill = (x) => {
    const pct = den > 0 ? (x.val / den) * 100 : 0;
    return `<div class="ed-pill" style="--pc:${x.color}">
      <div class="ed-pnum"><b style="color:${x.color}">${nf2.format(x.val)}</b><span>${nf.format(pct)}%</span></div>
      <small>${esc(x.label)}</small>
    </div>`;
  };

  return `<div class="ed-block">
    <h4>${esc(title)}</h4>
    <div class="ed-donut-row">
      <div class="ed-col">${leftItems.map(pill).join('')}</div>
      <div class="ed-donut">
        <svg viewBox="0 0 110 110" aria-hidden="true">
          <circle class="ed-track" cx="55" cy="55" r="42" pathLength="100"/>
          ${arcs}
        </svg>
        <div class="ed-mid">${centerIcon}<b>${nf2.format(totalKwh)}</b><span>kWh</span></div>
      </div>
      <div class="ed-col">${rightItems.map(pill).join('')}</div>
    </div>
  </div>`;
}

function edSankeySvg(m) {
  const sources = [
    { key: 'pv', label: 'PV', val: m.pv, color: '#22c55e' },
    { key: 'buy', label: 'Mua vào', val: m.buy, color: '#6366f1' },
    { key: 'dis', label: 'Xả', val: m.discharge, color: '#3b82f6' },
  ].filter((x) => x.val > 0.005);

  const sinks = [
    { key: 'load', label: 'Tiêu thụ', val: m.load, color: '#f97316' },
    { key: 'sell', label: 'Bán ra', val: m.sell, color: '#6366f1' },
    { key: 'chg', label: 'Sạc', val: m.charge, color: '#2563eb' },
  ].filter((x) => x.val > 0.005);

  if (!sources.length || !sinks.length) return '<p class="empty">Chưa có dòng năng lượng trong khoảng này.</p>';

  const layoutCol = (list, H = 196, y0 = 12, gap = 8, minH = 34) => {
    const tot = list.reduce((a, b) => a + b.val, 0) || 1;
    const avail = H - gap * (list.length - 1);
    const raw = list.map((x) => Math.max(minH, (x.val / tot) * avail));
    const sumRaw = raw.reduce((a, b) => a + b, 0);
    const k = sumRaw > avail ? avail / sumRaw : 1;
    let y = y0;
    return list.map((x, i) => {
      const h = raw[i] * k;
      const out = { ...x, y, h, used: 0 };
      y += h + gap;
      return out;
    });
  };

  const L = layoutCol(sources), R = layoutCol(sinks);
  const byL = Object.fromEntries(L.map((x) => [x.key, x]));
  const byR = Object.fromEntries(R.map((x) => [x.key, x]));
  const flows = [
    ['pv', 'load', m.pvLoad],
    ['pv', 'sell', m.pvSell],
    ['pv', 'chg', m.pvCharge],
    ['buy', 'load', m.buyLoad],
    ['buy', 'chg', m.buyCharge],
    ['dis', 'load', m.disLoad],
  ].filter(([a, b, v]) => v > 0.005 && byL[a] && byR[b]);

  const lSum = Object.fromEntries(L.map((x) => [x.key, flows.filter(([a]) => a === x.key).reduce((s, [, , v]) => s + v, 0) || x.val]));
  const rSum = Object.fromEntries(R.map((x) => [x.key, flows.filter(([, b]) => b === x.key).reduce((s, [, , v]) => s + v, 0) || x.val]));

  const W = 360, lx = 6, lw = 8, rx = 346, rw = 8;
  const defs = flows.map(([a, b], i) => `<linearGradient id="edg${i}" x1="0%" x2="100%"><stop offset="0%" stop-color="${byL[a].color}" stop-opacity=".55"/><stop offset="100%" stop-color="${byR[b].color}" stop-opacity=".55"/></linearGradient>`).join('');
  const ribbons = flows.map(([a, b, v], i) => {
    const src = byL[a], dst = byR[b];
    const sh = (v / lSum[a]) * src.h, dh = (v / rSum[b]) * dst.h;
    const sy1 = src.y + src.used, sy2 = sy1 + sh; src.used += sh;
    const dy1 = dst.y + dst.used, dy2 = dy1 + dh; dst.used += dh;
    const x1 = lx + lw, x2 = rx, mx = (x1 + x2) / 2;
    return `<path fill="url(#edg${i})" d="M${x1} ${sy1.toFixed(1)} C${mx} ${sy1.toFixed(1)},${mx} ${dy1.toFixed(1)},${x2} ${dy1.toFixed(1)} L${x2} ${dy2.toFixed(1)} C${mx} ${dy2.toFixed(1)},${mx} ${sy2.toFixed(1)},${x1} ${sy2.toFixed(1)} Z"/>`;
  }).join('');

  return `<svg class="ed-sankey" viewBox="0 0 ${W} 220" role="img" aria-label="Sơ đồ phân phối năng lượng Sankey">
    <defs>${defs}</defs>
    ${ribbons}
    ${L.map((x) => `<rect x="${lx}" y="${x.y.toFixed(1)}" width="${lw}" height="${x.h.toFixed(1)}" rx="3" fill="${x.color}"/>
      <text class="ed-sk-v" x="${lx + lw + 8}" y="${(x.y + x.h / 2 - 2).toFixed(1)}">${esc(nf2.format(x.val))} <tspan class="ed-sk-u">kWh</tspan></text>
      <text class="ed-sk-l" x="${lx + lw + 8}" y="${(x.y + x.h / 2 + 13).toFixed(1)}">${esc(x.label)}</text>`).join('')}
    ${R.map((x) => `<rect x="${rx}" y="${x.y.toFixed(1)}" width="${rw}" height="${x.h.toFixed(1)}" rx="3" fill="${x.color}"/>
      <text class="ed-sk-v" x="${rx - 8}" y="${(x.y + x.h / 2 - 2).toFixed(1)}" text-anchor="end">${esc(nf2.format(x.val))} <tspan class="ed-sk-u">kWh</tspan></text>
      <text class="ed-sk-l" x="${rx - 8}" y="${(x.y + x.h / 2 + 13).toFixed(1)}" text-anchor="end">${esc(x.label)}</text>`).join('')}
  </svg>`;
}

function energyDistHtml(model, mode = 'donut') {
  const m = model || { pv: 0, load: 0, buy: 0, sell: 0, charge: 0, discharge: 0, pvSell: 0, pvCharge: 0, pvLoad: 0, disLoad: 0, buyLoad: 0, buyCharge: 0 };
  const hasAny = m.pv + m.load + m.buy + m.sell + m.charge + m.discharge > 0.005;
  const head = `<div class="ef-head ecard-head"><h3>Phân phối năng lượng</h3>
    <div class="ed-seg" role="group" aria-label="Kiểu hiển thị">
      <button type="button" data-dist-mode="donut" aria-pressed="${mode === 'donut'}" aria-label="Biểu đồ vòng">${I.donut}</button>
      <button type="button" data-dist-mode="sankey" aria-pressed="${mode === 'sankey'}" aria-label="Luồng Sankey">${I.sankey}</button>
    </div></div>`;
  if (!hasAny) {
    return `<div class="panel ed-card" data-edist>${head}<p class="empty">Chưa có số liệu phân phối trong khoảng này.</p></div>`;
  }
  const body = mode === 'sankey'
    ? edSankeySvg(m)
    : `${edDonutBlock('Sản lượng PV', I.sun, m.pv,
        [{ label: 'Sạc', val: m.pvCharge, color: '#d946ef' }, { label: 'Bán ra', val: m.pvSell, color: '#f97316' }],
        [{ label: 'Tiêu thụ', val: m.pvLoad, color: '#38bdf8' }])}
      ${edDonutBlock('Tiêu thụ nhà', I.home, m.load,
        [{ label: 'Mua vào', val: m.buyLoad, color: '#10b981' }],
        [{ label: 'PV', val: m.pvLoad, color: '#3b82f6' }, { label: 'Xả pin', val: m.disLoad, color: '#818cf8' }])}`;
  return `<div class="panel ed-card" data-edist>${head}${body}</div>`;
}

// ---------- Widget 4: Lợi ích môi trường ----------

function energyEcoHtml(pvKwh) {
  const kwh = Math.max(0, num(pvKwh, 0));
  const co2Kg = kwh * 0.997, coalKg = kwh * 0.4, trees = kwh * 0.0545;
  const fmtMass = (kg) => (kg >= 1000 ? [nf.format(kg / 1000), 't'] : [nf.format(kg), 'kg']);
  const [co2V, co2U] = fmtMass(co2Kg);
  const [coalV, coalU] = fmtMass(coalKg);
  const treeV = trees >= 10 ? nf.format(trees) : nf2.format(trees);
  const items = [
    { cls: 'co2', icon: I.cloud, val: co2V, unit: co2U, label: 'Giảm CO₂' },
    { cls: 'coal', icon: I.coal, val: coalV, unit: coalU, label: 'Tiết kiệm than' },
    { cls: 'tree', icon: I.sprout, val: treeV, unit: 'cây', label: 'Tương đương cây' },
  ];
  return `<div class="panel eco-card">
    <div class="ef-head ecard-head"><h3>Lợi ích môi trường</h3></div>
    <div class="eco-grid">${items.map((x) => `<div class="eco-item ${x.cls}">
      <div class="eco-ic">${x.icon}</div>
      <b>${esc(x.val)} <small>${esc(x.unit)}</small></b>
      <span>${esc(x.label)}</span>
    </div>`).join('')}</div>
  </div>`;
}

// ---------- bo iNIX: tab Điều khiển (app.js viewDevice) · Lịch · Cài đặt ----------

const DEV_TABS = [['control', 'Điều khiển'], ['schedule', 'Lịch'], ['settings', 'Cài đặt']];
function energyBoardControl(d) {
  const id = esc(d.id), enc = esc(encodeURIComponent(d.id));
  const linked = (S.things || []).filter((t) => String(t.via_device) === String(d.id));
  return `<div class="ptiles">
      <div class="ptile">${I.wifi}<span>Sóng Wi-Fi<b data-sig="${id}">${esc(signal(d.reported?.rssi))}</b></span></div>
      <div class="ptile">${I.clock}<span>Đã chạy<b data-r="${id}:uptime">${esc(fmt('uptime', d.reported?.uptime))}</b></span></div>
      <div class="ptile">${I.update}<span>Phần mềm<b>${esc(d.fw || '–')}</b></span></div>
      <div class="ptile">${I.energy}<span>Thiết bị RS485<b>${linked.length}</b></span></div>
    </div>
    ${linked.length ? `<div data-eflow="${id}" data-ef-title="1" data-ef-link="1">${energyFlowHtml(d.id, { title: true, linkEnergy: true })}</div>` : ''}
    <div class="row between"><h2>Thiết bị RS485 <span class="tag">${linked.length}</span></h2>${can(MANAGE) ? `<button class="link" data-go="#/dev/${enc}/rs485">${linked.length ? 'Thiết lập nhanh' : 'Thêm'}</button>` : ''}</div>
    ${linked.length ? `<ul class="list">${linked.map((t) => `<li class="go" data-go="#/thing/${esc(t.id)}">
      <span class="lead${t.online === false ? ' off' : ''}">${I[kindOf(t).icon]}</span>
      <div class="grow"><h3>${esc(t.name)}</h3><span class="tag">${esc(rs485Summary(t))} · <span data-ts="${esc(t.id)}">${esc(thingStatus(t))}</span></span></div>
      <span class="chev">${I.chev}</span></li>`).join('')}</ul>`
      : '<p class="empty">Chưa gắn thiết bị RS485 nào (biến tần, đồng hồ điện, pin lưu trữ).</p>'}
    <div class="actions stack">
      ${can(MANAGE) ? `<button class="primary wide" data-go="#/dev/${enc}/rs485">${I.plus} Thêm / cấu hình thiết bị RS485</button>` : ''}
      <button class="wide" data-go="#/dev/${enc}/update">${I.update} Cập nhật phần mềm (OTA · ${esc(d.fw || '–')})</button>
    </div>`;
}
// Phần điều khiển của bộ điều khiển: chỉ còn loa (bản đầy đủ). Âm lượng gửi lệnh `volume` khi thả tay (app.js).
function boardControl(d) {
  if (d.model === 'panel') return `<div class="stage"><span class="glow big">${I.tv}</span><p>Màn hình gắn tường hiển thị và điều khiển nhà qua máy chủ.</p></div><p class="small muted center">Đổi tên, xếp phòng hoặc gỡ màn hình ở tab Cài đặt. Gỡ khỏi nhà là màn đăng xuất ngay.</p>`;
  if (d.model === 'energy') return energyBoardControl(d);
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
  <div class="devhead"><div class="pic">${I[devIcon(d)]}</div><h2>${esc(devName(d))}</h2><span class="tag"><span class="dot ${d.online ? 'on' : 'off'}" data-online="${id}"></span> <span data-status="${id}">${d.online ? 'Đang kết nối' : esc(offline(d))}</span></span></div>
  <ul class="list kv">
    <li><span>Loại</span><b>${esc(MODELS[d.model] || d.model || '–')}</b></li>
    <li><span>Phiên bản phần mềm</span><b>${esc(d.fw || '–')}</b></li>
    <li><span>Sóng Wi-Fi</span><b data-sig="${id}">${esc(signal(d.reported?.rssi))}</b></li>
    <li><span>Đã chạy</span><b data-r="${id}:uptime">${esc(fmt('uptime', d.reported?.uptime))}</b></li>
    <li><span>Mã thiết bị</span><button class="link" data-copy="${id}">${id} ${I.copy}</button></li>
  </ul>
  ${can(MANAGE) ? `<form class="panel" id="devset" style="margin-top:14px">
    <label for="dname">Tên</label><input id="dname" maxlength="64" value="${esc(d.name)}" placeholder="${esc(MODELS[d.model] || '')}">
    <label for="droom">Phòng</label>${roomSelect('droom', d.room_id)}
    <div class="actions"><button class="primary wide">Lưu</button></div></form>` : ''}
  <div class="row between"><h2>Thiết bị liên kết <span class="tag">${linked.length}</span></h2>${can(MANAGE) ? `<button class="link" data-go="${d.model === 'energy' ? `#/dev/${enc}/rs485` : '#/devices/add'}">Thêm</button>` : ''}</div>
  ${linked.length ? `<ul class="list">${linked.map((t) => `<li class="go" data-go="#/thing/${esc(t.id)}"><span class="lead${t.online === false ? ' off' : ''}">${I[kindOf(t).icon]}</span>
    <div class="grow"><h3>${esc(t.name)}</h3><span class="tag">${esc(t.link === 'rs485' ? rs485Summary(t) : (LINKS[t.link] || t.link || ''))} · ${esc(roomName(t.room_id))}</span></div><span class="chev">${I.chev}</span></li>`).join('')}</ul>`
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
