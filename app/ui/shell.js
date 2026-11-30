// Khung app: biểu tượng, màu/chế độ, thanh tab, định tuyến, cử chỉ vuốt, rung, thông báo, khởi động.
// Nạp sau cùng (sau app.js, auth.js, scenes.js, screens.js).

// ---------- biểu tượng (nét 24×24) ----------

const PATHS = {
  back: '<path d="M15 18l-6-6 6-6"/>',
  chev: '<path d="M9 18l6-6-6-6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  dots: '<circle cx="12" cy="5" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="12" cy="19" r="1.3"/>',
  gear: '<path d="M12.2 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.7l-.4.3a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.7.7l-.2.4a2 2 0 0 0 .7 2.7l.2.1a2 2 0 0 1 1 1.7v.5a2 2 0 0 1-1 1.8l-.2.1a2 2 0 0 0-.7 2.7l.2.4a2 2 0 0 0 2.7.7l.2-.1a2 2 0 0 1 2 0l.4.3a2 2 0 0 1 1 1.7v.2a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.7l.4-.3a2 2 0 0 1 2 0l.2.1a2 2 0 0 0 2.7-.7l.2-.4a2 2 0 0 0-.7-2.7l-.2-.1a2 2 0 0 1-1-1.8v-.5a2 2 0 0 1 1-1.7l.2-.1a2 2 0 0 0 .7-2.7l-.2-.4a2 2 0 0 0-2.7-.7l-.2.1a2 2 0 0 1-2 0l-.4-.3a2 2 0 0 1-1-1.7V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  home: '<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  rooms: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  auto: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/><path d="M12 8v4l3 2"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 3.1a4 4 0 0 1 0 7.8M22 21a7 7 0 0 0-5-6.7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  power: '<path d="M18.4 6.6a9 9 0 1 1-12.8 0"/><path d="M12 2v10"/>',
  bulb: '<path d="M9 18h6M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V18h6v-1.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  snow: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 2 3-2M9 20l3-2 3 2"/>',
  fan: '<circle cx="12" cy="12" r="2"/><path d="M12 10c0-4 1-7 4-7 2 0 3 2 2 4l-4 4M14 12c4 0 7 1 7 4 0 2-2 3-4 2l-4-4M12 14c0 4-1 7-4 7-2 0-3-2-2-4l4-4M10 12c-4 0-7-1-7-4 0-2 2-3 4-2l4 4"/>',
  curtain: '<path d="M3 3h18M5 3v18M19 3v18M5 3c0 7 3 11 5 18M19 3c0 7-3 11-5 18"/>',
  tv: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 21h8M9 3l3 3 3-3"/>',
  speaker: '<rect x="5" y="2" width="14" height="20" rx="3"/><circle cx="12" cy="14" r="4"/><path d="M12 6h.01"/>',
  plug: '<path d="M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0z"/><path d="M12 18v4"/>',
  switch: '<rect x="6" y="2" width="12" height="20" rx="3"/><rect x="9" y="5" width="6" height="7" rx="1"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  unlock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.8-1.2"/>',
  gate: '<path d="M2 21h20M4 21V8l8-5 8 5v13M8 21v-9M12 21v-9M16 21v-9M4 12h16"/>',
  cam: '<path d="M15 10l5-3v10l-5-3"/><rect x="2" y="6" width="13" height="12" rx="2"/>',
  door: '<path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M3 21h18M14 12h.01"/>',
  motion: '<circle cx="13" cy="4" r="2"/><path d="M9 21l2-5 3 3v3M6 12l3-3h4l3 4M11 9l-1 6"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3.3.3 1.6 1.4 2.8 2.5 2.8z"/>',
  drop: '<path d="M12 2.7s7 7.3 7 12.3a7 7 0 0 1-14 0c0-5 7-12.3 7-12.3z"/>',
  bolt: '<path d="M13 2L3 14h9l-1 8 10-12h-9z"/>',
  sprout: '<path d="M12 22V12M12 12C12 7 8 4 3 4c0 5 4 8 9 8zM12 12c0-4 3-7 8-7 0 4-3 7-8 7z"/>',
  heater: '<rect x="6" y="2" width="12" height="20" rx="6"/><path d="M12 7v6M10 17h4"/>',
  chip: '<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 9h6v6H9zM9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
  thermo: '<path d="M14 14.8V4a2 2 0 0 0-4 0v10.8a4 4 0 1 0 4 0z"/>',
  wind: '<path d="M3 8h10a3 3 0 1 0-3-3M3 16h14a3 3 0 1 1-3 3M3 12h17"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  palette: '<path d="M12 22a10 10 0 1 1 10-10c0 3-2 4-4 4h-2a2 2 0 0 0-1.5 3.3A2 2 0 0 1 12 22z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="12" cy="7" r="1.2"/><circle cx="16.5" cy="11" r="1.2"/>',
  server: '<rect x="3" y="3" width="18" height="8" rx="2"/><rect x="3" y="13" width="18" height="8" rx="2"/><path d="M7 7h.01M7 17h.01"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  wifi: '<path d="M2 8.8a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 20h.01"/>',
  bt: '<path d="M7 7l10 10-5 5V2l5 5L7 17"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M17 20h4v-3"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  chart: '<path d="M3 3v18h18M7 15l4-4 3 3 6-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  update: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
  star: '<path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  leaf: '<path d="M11 20A7 7 0 0 1 4 13c0-6 6-10 16-10 0 10-4 16-9 17zM4 21c3-6 7-9 11-11"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  alert: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  sofa: '<path d="M4 18v2M20 18v2M2 11a2 2 0 0 1 4 0v3h12v-3a2 2 0 0 1 4 0v7H2z"/><path d="M5 9V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v2"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  rain: '<path d="M7 15.5a4.5 4.5 0 1 1 .8-8.9A6 6 0 0 1 19.2 8a3.8 3.8 0 0 1-.7 7.5z"/><path d="M8 18.5l-1 2.5M12 18.5l-1 2.5M16 18.5l-1 2.5"/>',
  storm: '<path d="M7 15.5a4.5 4.5 0 1 1 .8-8.9A6 6 0 0 1 19.2 8a3.8 3.8 0 0 1-.7 7.5"/><path d="M13 11.5l-3 5h4l-3 5"/>',
  partly: '<path d="M8 2.5V4M3.5 7.5H5M4.8 4.3l1 1M11.2 4.3l-1 1"/><path d="M5.2 10.4A3.5 3.5 0 0 1 11.4 6.9"/><path d="M8.5 20.5a4 4 0 1 1 .7-7.9A5 5 0 0 1 18.8 14.3a3 3 0 0 1-.8 6.2z"/>',
  fog: '<path d="M4 9h16M3 13h18M5 17h14"/>',
  cloud: '<path d="M7 18.5a4.5 4.5 0 1 1 .8-8.9A6 6 0 0 1 19.2 11 3.8 3.8 0 0 1 18.5 18.5z"/>',
  dust: '<circle cx="6" cy="7" r="1.6"/><circle cx="13" cy="5" r="1.1"/><circle cx="18.5" cy="9" r="1.7"/><circle cx="9.5" cy="12.5" r="1.3"/><circle cx="16" cy="15.5" r="1.1"/><circle cx="6.5" cy="18" r="1.1"/><circle cx="13" cy="19.5" r="1.6"/>',
  remote: '<rect x="7" y="2" width="10" height="20" rx="3"/><circle cx="12" cy="7" r="1.5"/><path d="M10 12h.01M14 12h.01M10 15h.01M14 15h.01M10 18h.01M14 18h.01"/>',
  garage: '<path d="M3 21V8l9-5 9 5v13"/><path d="M6 21V11h12v10M6 14h12M6 17h12"/>',
  battery: '<rect x="2" y="7" width="18" height="10" rx="2"/><path d="M22 11v2M6 10v4M10 10v4"/>',
  pin: '<path d="M12 22s7-6.1 7-12a7 7 0 1 0-14 0c0 5.9 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
  log: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 3v4M17 5h4M5 17v3M3.5 18.5h3"/>',
  send: '<path d="M22 2L11 13M22 2l-7 20-4-9-9-4z"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>',
  shuffle: '<path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
  repeat: '<path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  sd: '<path d="M9 2h9a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7z"/><path d="M10 6v3M13.5 6v3M17 6v3"/>',
  aux: '<path d="M12 2v3M10 5h4v6h-4zM9 11h6l-1 5h-4zM12 16v6"/>',
  next: '<path d="M5 4.5l10 7.5-10 7.5z"/><path d="M19 5v14"/>',
  prev: '<path d="M19 4.5L9 12l10 7.5z"/><path d="M5 5v14"/>',
  energy: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12.5 7L9 12.5h3l-.5 4.5 3.5-5.5h-3z"/>',
  grid: '<path d="M8 22l4-19 4 19M6 8h12M4 13h16M9 14l6 6M15 14l-6 6"/>',
  donut: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/><path d="M12 4v4.5M18.9 16l-3.9-2.2"/>',
  sankey: '<path d="M4 5v14M20 5v14M4 6c6 0 7 3 16 3M4 12c6 0 7-3 16-3M4 18c6 0 7-4 16-4"/>',
  filter: '<path d="M3 6h18M6 12h12M10 18h4"/>',
  coal: '<path d="M4 14h16l-2 6H6zM7 14l2-5 3 2 3-4 2 7"/>',
};
// I.tên → thẻ <svg>; tên lạ ra biểu tượng "i".
const I = new Proxy({}, { get: (_, k) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${PATHS[k] || PATHS.info}</svg>` });

// ---------- tuỳ chọn trên máy ----------

const pref = (k, def) => { try { return localStorage.getItem(k) ?? def; } catch { return def; } };
const setPref = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

// Màu nhấn người dùng chọn; chữ trên nền nhấn tự chọn đen/trắng theo độ sáng của màu.
const ACCENTS = [['#ff6b1a', 'Cam'], ['#22d36b', 'Xanh lá'], ['#14b8a6', 'Xanh ngọc'], ['#3b82f6', 'Xanh dương'], ['#a855f7', 'Tím'], ['#f43f5e', 'Hồng']];
const MODES = [['auto', 'Theo máy'], ['dark', 'Tối'], ['light', 'Sáng']];
// Hình nền. Màu (chỉ chế độ sáng, kiểu thư thái): nền dịu + vài quầng sáng mờ; "Trơn" là nền xám phẳng cũ.
// Ảnh (cả sáng và tối): phong cảnh, nhà cửa, phủ một lớp mờ để chữ vẫn rõ.
const LIGHT_BGS = [['sun', 'Nắng sớm'], ['sea', 'Biển'], ['leaf', 'Vườn'], ['dusk', 'Hoàng hôn'], ['plain', 'Trơn']];
const PHOTO_BGS = [['img-dalat', 'Đà Lạt'], ['img-beach', 'Biển chiều'], ['img-terrace', 'Ruộng bậc thang'], ['img-villa', 'Nhà bên hồ'], ['img-home', 'Nhà phố']];
function inkFor(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#0b0f0d' : '#ffffff';
}
function applyTheme() {
  const accent = pref('accent', ACCENTS[0][0]);
  const mode = pref('mode', 'dark');
  const root = document.documentElement;
  root.style.setProperty('--accent', accent);
  root.style.setProperty('--accent-ink', inkFor(accent));
  root.dataset.mode = mode;
  root.dataset.bg = pref('lightbg', 'sun');
  root.dataset.light = mode === 'light' || (mode === 'auto' && matchMedia('(prefers-color-scheme: light)').matches) ? '1' : '';
  // Thanh trạng thái (giờ, pin) theo chế độ của app chứ không theo máy.
  T.window?.getCurrentWindow?.().setTheme(mode === 'auto' ? null : mode).catch(() => {});
}

// ---------- tiện ích của hệ điều hành ----------

// Rung phản hồi (iOS Taptic, Android rung ngắn). Máy tính: bỏ qua.
function haptic(kind = 'light') {
  const [cmd, args] = kind === 'select' ? ['selection_feedback', {}]
    : ['success', 'warning', 'error'].includes(kind) ? ['notification_feedback', { type: kind }]
    : ['impact_feedback', { style: kind }];
  invoke(`plugin:haptics|${cmd}`, args).catch(() => {});
}

// Bảng chia sẻ của máy (Zalo, Messenger, tin nhắn…); không có thì chép vào bộ nhớ tạm.
async function share(text, title = 'iNIX') {
  if (navigator.share) {
    try { return await navigator.share({ title, text }); } catch (e) { if (e?.name === 'AbortError') return; }
  }
  await copy(text);
}
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    haptic('success');
    toast('Đã chép.');
  } catch {
    toast(text);
  }
}

// Xác nhận bằng Face ID / vân tay / mã máy; máy không có sinh trắc thì hỏi bằng hộp thoại.
async function confirmUser(reason) {
  try {
    await invoke('confirm', { reason });
    return true;
  } catch (e) {
    if (/huỷ|cancel/i.test(msgOf(e))) return false;
    return ask(`${reason}?`, { ok: 'Đồng ý' });
  }
}

// Cảnh báo: rung mạnh + thông báo trong app; app đang ẩn thì thêm thông báo của hệ điều hành.
const ALERTS = [['smoke', 'Khói'], ['leak', 'Rò nước'], ['door', 'Cửa mở khi đang bật an ninh'], ['offline', 'Thiết bị mất kết nối']];
const alertOn = (k) => pref(`alert:${k}`, k === 'offline' ? '0' : '1') === '1';
async function raiseAlert(kind, title, body) {
  if (!alertOn(kind)) return;
  haptic('error');
  toast(`${title}${body ? `: ${body}` : ''}`);
  if (document.visibilityState === 'visible') return;
  try {
    if (await invoke('plugin:notification|is_permission_granted')) await invoke('plugin:notification|notify', { options: { title, body } });
  } catch {}
}
// Thông báo đẩy (iOS, APNs): xin quyền, lấy mã thiết bị, gửi máy chủ; mã đổi thì gửi lại.
const pushReady = () => isApple() && isPhone() && !!T.core.addPluginListener;
async function registerPush(ask) {
  if (!pushReady() || !S.logged) return;
  try {
    if (ask) {
      const p = await invoke('plugin:mobile-push|request_permission');
      if (!p?.granted) return;
    } else if (!(await invoke('plugin:notification|is_permission_granted'))) return;
    const { token } = await invoke('plugin:mobile-push|get_token');
    if (!token || pref('push-token', '') === token) return;
    const r = await api('POST', '/v1/me/push-tokens', { platform: 'ios', token });
    if ([200, 201, 204].includes(r.status)) setPref('push-token', token);
  } catch {}
}
async function unregisterPush() {
  const token = pref('push-token', '');
  if (!token) return;
  await api('DELETE', '/v1/me/push-tokens', { platform: 'ios', token }).catch(() => {});
  setPref('push-token', '');
}
if (pushReady()) {
  T.core.addPluginListener('mobile-push', 'notification-tapped', () => { if (S.logged && !S.locked) nav('#/alerts'); }).catch(() => {});
  T.core.addPluginListener('mobile-push', 'token-received', () => registerPush(false)).catch(() => {});
}

async function notifyPermission() {
  try {
    if (pushReady()) { await registerPush(true); }
    if (await invoke('plugin:notification|is_permission_granted')) return 'granted';
    return await invoke('plugin:notification|request_permission');
  } catch {
    return 'unsupported';
  }
}

// Tấm chọn kiểu iOS (action sheet): trả khoá mục được chọn hoặc null.
function sheet(title, items) {
  return new Promise((resolve) => {
    const box = document.createElement('div');
    box.className = 'modal';
    box.innerHTML = `<div class="sheet actions-sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      ${title ? `<p class="small muted">${esc(title)}</p>` : ''}
      ${items.map((it, i) => `<button class="sheet-item${it.danger ? ' danger' : ''}${it.on ? ' on' : ''}" data-i="${i}">${it.icon ? I[it.icon] : ''}<span>${esc(it.label)}</span>${it.on ? I.check : ''}</button>`).join('')}
      <button class="sheet-item cancel" data-i="-1">Huỷ</button></div>`;
    const done = (v) => { box.remove(); resolve(v); };
    box.onclick = (e) => {
      if (e.target === box) return done(null);
      const b = e.target.closest('[data-i]');
      if (b) { haptic('select'); done(b.dataset.i === '-1' ? null : items[Number(b.dataset.i)].key); }
    };
    document.body.append(box);
  });
}

// ---------- thanh tab ----------

// Chủ nhà duyệt (hình "iNIX Smart — Tính năng đầy đủ"): Trang chủ · Phòng · Tự động · Thiết bị · Khác.
// Nút "+" (thêm thiết bị, kịch bản, lịch…) nằm ở đầu Trang chủ.
const TABS = [['#/', 'Trang chủ', 'home'], ['#/rooms', 'Phòng', 'rooms'], ['#/auto', 'Tự động', 'auto'], ['#/devices', 'Thiết bị', 'chip'], ['#/more', 'Khác', 'menu']];
const ROOTS = TABS.map((t) => t[0]);
const $tabbar = document.getElementById('tabbar');
// Thanh bên (iPad, máy tính): nút tài khoản ở góc dưới; điện thoại vào tài khoản qua tab Khác.
$tabbar.innerHTML = TABS.map(([h, l, ic]) => `<button data-tab="${h}">${I[ic]}<span>${l}</span></button>`).join('')
  + '<button class="tab-me" data-go="#/account" aria-label="Tài khoản"><span class="avatar"></span></button>';
$tabbar.onclick = (e) => {
  const b = e.target.closest('button');
  if (!b?.dataset.tab) return; // nút tài khoản đi qua bộ xử lý data-go chung
  haptic('select');
  if (location.hash === b.dataset.tab) { $app.scrollTo({ top: 0, behavior: 'smooth' }); return window.scrollTo({ top: 0, behavior: 'smooth' }); }
  nav(b.dataset.tab, { replace: true, anim: tabAnim(b.dataset.tab) });
};
function tabOf(hash) {
  const p = hash.replace(/^#\/?/, '').split('/')[0];
  return { '': '#/', ai: '#/', music: '#/', rooms: '#/rooms', auto: '#/auto', more: '#/more', account: '#/more', alerts: '#/' }[p] || (['devices', 'dev', 'thing'].includes(p) ? '#/devices' : null);
}
const tabAnim = (to) => (ROOTS.indexOf(to) > ROOTS.indexOf(tabOf(location.hash)) ? 'in-left' : 'in-right');
function shell(tabs) {
  $tabbar.hidden = !tabs;
  document.body.classList.toggle('bare', !tabs);
  const cur = tabOf(location.hash);
  $tabbar.querySelectorAll('[data-tab]').forEach((b) => (b.dataset.tab === cur ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  const me = $tabbar.querySelector('.tab-me');
  me.querySelector('.avatar').textContent = S.logged ? myName().slice(0, 1).toUpperCase() : '';
  location.hash.startsWith('#/account') ? me.setAttribute('aria-current', 'page') : me.removeAttribute('aria-current');
}

async function addMenu() {
  const k = await sheet('Thêm', [
    { key: '#/devices/add', label: 'Thêm thiết bị', icon: 'plus' },
    { key: '#/auto/scene/new', label: 'Tạo kịch bản', icon: 'play' },
    { key: '#/auto/rule/new/time', label: 'Tạo lịch tự động', icon: 'clock' },
    { key: '#/auto/rule/new/sensor', label: 'Tự động theo cảm biến', icon: 'auto' },
    can(MANAGE) && { key: '#/rooms/new', label: 'Thêm phòng', icon: 'rooms' },
    can(PEOPLE) && { key: '#/more/members', label: 'Mời thành viên', icon: 'users' },
  ].filter(Boolean));
  if (k) nav(k);
}

// ---------- định tuyến ----------

// Ngăn xếp trang tự giữ: nút "quay lại" biết có trang trước hay phải về trang gốc của tab.
const stack = [];
let replacing = false;
let nextAnim = '';
function nav(hash, { replace = false, anim = '' } = {}) {
  nextAnim = anim;
  if (hash === location.hash) return route();
  if (replace) { replacing = true; location.replace(hash); } else location.hash = hash;
}
function back() {
  haptic('light');
  nextAnim = 'in-right';
  if (stack.length > 1) history.back();
  else nav(tabOf(location.hash) || '#/', { replace: true, anim: 'in-right' });
}

const seg = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);

// Trang có số liệu sống: sự kiện mới thì vẽ lại cả trang (khi không có hộp thoại, không đang nhập).
function isLive() {
  const p = seg();
  // Đang vuốt: không dựng lại trang (gỡ phần tử dưới ngón tay làm iOS mất sự kiện chạm).
  if (touch || sliding || document.querySelector('.modal') || document.activeElement?.matches('input, select, textarea')) return false;
  return !p.length || (p[0] === 'rooms' && p[1] && !p[2]) || (p[0] === 'dev' && !p[2]) || p[0] === 'devices' && !p[1]
    || (p[0] === 'thing') || p[0] === 'panel' || (p[0] === 'more' && ['env', 'security'].includes(p[1]));
}

async function route() {
  const p = seg();
  S.swipe = null;
  S.pager = null;
  // Trang có ảnh đầu trang tràn lên tai thỏ: trang chủ, chi tiết phòng.
  document.body.classList.toggle('homepage', !p.length || (p[0] === 'rooms' && /^\d+$/.test(p[1] || '') && !p[2]));
  try {
    if (S.locked) { shell(false); return await viewLock(); }
    if (!S.logged || p[0] === 'login') { shell(false); return await viewLogin(); }
    if (p[0] === 'account') { shell(true); return await viewAccount(); }
    if (!(await ensureCurrent())) { shell(false); return await viewWelcome(); }
    // Nhạc theo phòng: tải một lần cho mỗi nhà (chờ tối đa 2,5 s), máy chủ chưa có thì bỏ qua.
    if (S.music === null) await Promise.race([loadMusic(), new Promise((ok) => setTimeout(ok, 2500))]);
    if (p[0] === 'panel') { shell(false); return await viewPanel(); }
    if (document.body.classList.contains('panelmode')) exitPanel();
    shell(true);
    const [a, b, c, d] = p;
    if (!a) return await viewHome();
    if (a === 'ai') return await viewAI();
    if (a === 'music') return await viewMusic();
    if (a === 'rooms') {
      if (b === 'new') return await viewRoom(null);
      if (b && c === 'edit') return await viewRoom(Number(b));
      return await (b ? viewRoomDetail(Number(b)) : viewRooms());
    }
    if (a === 'auto') {
      if (b === 'scene') return await viewSceneEdit(c);
      if (b === 'rule') return await viewRuleEdit(c, d);
      return await viewAuto(b || 'scenes');
    }
    if (a === 'alerts') return await viewAlerts();
    if (a === 'devices') {
      if (b === 'add') return await (c === 'qr' ? viewAddQR() : c ? viewAddThing(c) : viewAdd());
      return await viewDevices(b);
    }
    if (a === 'dev') {
      const dev = findDev(b);
      if (!dev) return nav('#/devices', { replace: true });
      if (c === 'h') return await viewHistory(dev, d);
      if (c === 'settings') return await viewDeviceSettings(dev);
      if (c === 'schedule') return await viewDeviceSchedule(dev);
      if (c === 'update') return await viewUpdate(dev);
      if (c === 'rs485') return await viewEnergySetup(dev);
      return await viewDevice(dev);
    }
    if (a === 'thing') {
      const t = findThing(Number(b));
      if (!t) return nav('#/devices', { replace: true });
      return await viewThing(t, c || 'control');
    }
    if (a === 'more') {
      const v = { members: viewMembers, homes: viewHomes, env: viewEnv, security: viewSecurity, energy: viewEnergy, theme: viewTheme, notify: viewNotify, tuya: viewTuya, activity: viewActivity, place: viewPlace }[b];
      return v ? await v() : await viewMore();
    }
    nav('#/', { replace: true });
  } catch (e) {
    toast(msgOf(e));
  } finally {
    // Nội dung cũ đã trượt ra khi vuốt đổi tab: tab mới dựng xong thì bỏ trạng thái kéo.
    $app.classList.remove('dragging', 'settle');
    $app.style.removeProperty('--dx');
    if (S.home) { camThumbs(); fillSparks(); fillPhotos(); }
    fabUpdate();
    if (nextAnim) {
      $app.classList.remove('in-left', 'in-right');
      void $app.offsetWidth;
      $app.classList.add(nextAnim);
      nextAnim = '';
    }
  }
}

// Nhà đang dùng: nhớ trên máy; lần đầu chọn nhà đầu tiên. Không có nhà nào → false.
async function ensureCurrent() {
  if (S.home) return true;
  if (!S.homes) {
    const r = await api('GET', '/v1/homes');
    S.homes = cleanHomes(r.body?.homes);
  }
  if (!S.me) api('GET', '/v1/me').then((r) => { if (r.status === 200) S.me = r.body; }).catch(() => {});
  if (!S.homes.length) return false;
  const saved = Number(pref('home', 0));
  await ensureHome((S.homes.find((h) => h.id === saved) || S.homes[0]).id);
  checkPresence();
  registerPush(false);
  return true;
}
async function switchHome(id) {
  if (S.home?.id === id) return;
  stopEvents();
  S.things = null;
  S.autos = null;
  setPref('home', id);
  await ensureHome(id);
  haptic('success');
  nav('#/', { replace: true });
}

// ---------- cử chỉ ----------

// Vuốt ngang chỉ đổi tab tính năng trong cùng một trang (Kịch bản/Lịch/Điều kiện; Điều khiển/Lịch/Sử dụng/Cài đặt) và
// nhóm thiết bị, phòng trên bảng điều khiển (lật tại chỗ, S.pager). Không lật cả trang. Trong lúc vuốt chỉ dịch nội dung
// theo ngón tay, không dựng lại gì: dựng lại sẽ gỡ phần tử dưới ngón tay, iOS ngừng gửi sự kiện chạm và trang kẹt giữa
// chừng. Thả tay qua ~1/4 màn (hoặc vuốt nhanh) thì nội dung trượt ra rồi mới dựng tab mới. Đầu trang đứng yên.
// Vuốt từ mép trái = quay lại. Kéo xuống ở đầu trang → tải lại dữ liệu nhà.
let touch = null;
let sliding = false;
const $ptr = document.getElementById('ptr');
// Vuốt từ mép trái: quay lại trang trước (back() tự về trang gốc của tab khi không có trang trước).
const swipeTo = (s, dx) => (s.x < 28 && dx > 0 && !ROOTS.includes(location.hash || '#/') ? 'back' : dx < 0 ? S.swipe?.left : S.swipe?.right);
async function goReplace(h) {
  history.replaceState(null, '', h);
  stack[stack.length - 1] = h;
  await route();
}
function dragTo(dx) {
  $app.classList.add('dragging');
  $app.style.setProperty('--dx', `${dx}px`);
}
// Thả tay: trượt nội dung về chỗ cũ (out = 0) hoặc ra hẳn một bên (route() dọn trạng thái kéo khi tab mới đã dựng).
function dragEnd(out) {
  $app.classList.add('settle');
  $app.style.setProperty('--dx', `${out}px`);
  return new Promise((ok) => setTimeout(() => {
    if (!out) { $app.classList.remove('dragging', 'settle'); $app.style.removeProperty('--dx'); }
    ok();
  }, 200));
}
// Lật trang tại chỗ (kiểu Smart Life): màn khai báo S.pager = {el, keys, cur(), html(key), commit(key)}; vuốt trên el thì
// trang kề (nhóm/phòng bên cạnh) được dựng sẵn sát cạnh, hai trang chạy theo ngón tay; thả qua ~1/4 thì sang hẳn.
const GAP = 16;
function ipStart(dir) {
  const p = S.pager;
  const j = p.keys.indexOf(p.cur()) + (dir < 0 ? 1 : -1);
  const key = j >= 0 && j < p.keys.length ? p.keys[j] : null;
  const st = { el: p.el, key, dir, nb: null };
  if (key != null) {
    st.nb = document.createElement('div');
    st.nb.className = 'pg-nb';
    st.nb.style.left = dir < 0 ? `calc(100% + ${GAP}px)` : `calc(-100% - ${GAP}px)`;
    st.nb.innerHTML = p.html(key);
    p.el.append(st.nb);
    camThumbs();
  }
  p.el.classList.add('pg-drag');
  return st;
}
function ipMove(st, dx) {
  const d = st.key == null ? dx * 0.2 : st.dir < 0 ? Math.min(0, dx) : Math.max(0, dx);
  st.el.style.transform = `translate3d(${d}px, 0, 0)`;
}
function ipEnd(st, commit) {
  const w = st.el.offsetWidth + GAP;
  st.el.classList.remove('pg-drag');
  st.el.classList.add('pg-settle');
  st.el.style.transform = commit ? `translate3d(${st.dir * w}px, 0, 0)` : '';
  setTimeout(() => {
    st.el.classList.remove('pg-settle');
    if (commit) {
      st.el.style.transform = '';
      st.el.innerHTML = S.pager.html(st.key);
      S.pager.commit(st.key);
      camThumbs();
    } else st.nb?.remove();
  }, 230);
}
document.addEventListener('touchstart', (e) => {
  // Ngón thứ hai chạm xuống giữa lúc vuốt: huỷ lượt vuốt, đưa nội dung về chỗ cũ.
  if (touch?.ip) ipEnd(touch.ip, false);
  else if (touch?.axis === 'x') dragEnd(0);
  const t = e.touches[0];
  if (sliding || e.touches.length !== 1 || scanning || document.querySelector('.modal')) return (touch = null);
  const free = !e.target.closest('input, select, textarea, .hscroll, .noswipe, [type="range"]');
  touch = { x: t.clientX, y: t.clientY, at: Date.now(), free, axis: null, dx: 0, dy: 0,
    inPager: !!(S.pager?.el?.isConnected && S.pager.el.contains(e.target)),
    top: window.scrollY <= 0 && $app.scrollTop <= 0 && !document.body.classList.contains('bare') };
}, { passive: true });
document.addEventListener('touchmove', (e) => {
  if (!touch) return;
  const t = e.touches[0];
  touch.dx = t.clientX - touch.x;
  touch.dy = t.clientY - touch.y;
  if (!touch.axis && Math.hypot(touch.dx, touch.dy) > 10) touch.axis = Math.abs(touch.dx) > Math.abs(touch.dy) * 1.2 ? 'x' : 'y';
  if (touch.axis === 'y') {
    if (touch.top && touch.dy > 12) {
      $ptr.hidden = false;
      $ptr.style.transform = `translate(-50%, ${Math.min(touch.dy * 0.5, 70)}px) rotate(${touch.dy * 2}deg)`;
      $ptr.classList.toggle('ready', touch.dy > 110);
    }
    return;
  }
  if (touch.axis !== 'x' || !touch.free) return;
  e.preventDefault(); // đã vuốt ngang: không cho trang cuộn dọc theo
  if (touch.inPager && !(touch.x < 28 && touch.dx > 0 && !ROOTS.includes(location.hash || '#/'))) {
    if (!touch.ip) touch.ip = ipStart(touch.dx < 0 ? -1 : 1);
    return ipMove(touch.ip, touch.dx);
  }
  if (!touch.to) { touch.to = swipeTo(touch, touch.dx) || 'none'; touch.dir = Math.sign(touch.dx); }
  // Không có tab kề: kéo co giãn nhẹ rồi bật về. Có: theo ngón tay, không cho kéo ngược quá chỗ cũ.
  dragTo(touch.to === 'none' ? touch.dx * 0.2 : touch.dir < 0 ? Math.min(0, touch.dx) : Math.max(0, touch.dx));
}, { passive: false });
document.addEventListener('touchend', async () => {
  if (!touch) return;
  const s = touch;
  touch = null;
  if (s.axis === 'y') {
    if (s.top && s.dy > 110) return refresh();
    $ptr.hidden = true;
    return;
  }
  if (s.axis !== 'x' || !s.free) return;
  if (s.ip) {
    const fast = Math.abs(s.dx) / Math.max(1, Date.now() - s.at) > 0.5;
    const commit = s.ip.key != null && Math.sign(s.dx) === s.ip.dir && (Math.abs(s.dx) > window.innerWidth * 0.25 || fast);
    if (commit) haptic('select');
    return ipEnd(s.ip, commit);
  }
  const fast = Math.abs(s.dx) / Math.max(1, Date.now() - s.at) > 0.5;
  const commit = s.to !== 'none' && Math.sign(s.dx) === s.dir && (Math.abs(s.dx) > window.innerWidth * 0.25 || fast);
  if (!commit) return dragEnd(0);
  haptic('select');
  // Chỉ chặn chạm trong 0,2 s nội dung trượt ra; không chờ tab mới tải dữ liệu (mạng chậm không làm app đơ).
  sliding = true;
  await dragEnd(s.dir * window.innerWidth);
  sliding = false;
  if (s.to === 'back') back(); else { nextAnim = s.dir < 0 ? 'in-left' : 'in-right'; goReplace(s.to); }
});
document.addEventListener('touchcancel', () => {
  if (touch?.ip) ipEnd(touch.ip, false);
  else if (touch?.axis === 'x') dragEnd(0);
  touch = null;
  $ptr.hidden = true;
});
async function refresh() {
  $ptr.classList.add('spin');
  haptic('medium');
  try {
    if (S.home) {
      S.things = null;
      S.autos = null;
      S.scenes = null;
      await ensureHome(S.home.id, true);
    }
    await route();
  } finally {
    $ptr.classList.remove('spin', 'ready');
    $ptr.hidden = true;
  }
}

// ---------- khởi động ----------

document.addEventListener('click', (ev) => {
  if (ev.target.closest('[data-back]')) return back();
  const sw = ev.target.closest('[data-swap]');
  if (sw) { haptic('select'); return nav(sw.dataset.swap, { replace: true, anim: sw.dataset.anim || '' }); }
  const hz = ev.target.closest('[data-sheet]');
  if (hz) return openSheet(hz.dataset.sheet);
  const el = ev.target.closest('[data-go]');
  if (!el) return;
  // Nút/ô nhập nằm trong một thẻ bấm được: để nút xử lý, không mở trang.
  const ctl = ev.target.closest('button, input, select, textarea, label, a');
  if (ctl && ctl !== el && el.contains(ctl)) return;
  if (el.closest('.dwrap')) closeSheet(true);
  haptic('light');
  nav(el.dataset.go, { anim: 'in-left' });
});

let lastRoute = Promise.resolve();
window.addEventListener('hashchange', () => {
  if (scanning) T.barcodeScanner.cancel(); // nút Back khi đang quét: tắt camera
  const h = location.hash;
  if (replacing) { stack[stack.length - 1] = h; replacing = false; }
  else if (stack[stack.length - 2] === h) stack.pop();
  else stack.push(h);
  lastRoute = route();
});

// Bàn phím (desktop, iPad có bàn phím): Esc đóng hộp thoại hoặc quay lại, Ctrl/⌘+R hoặc F5 tải lại dữ liệu,
// Alt+← hoặc ⌘+[ quay lại.
document.addEventListener('keydown', (e) => {
  const modal = document.querySelector('.modal');
  if (e.key === 'Escape') {
    if (modal) { (modal.querySelector('[data-no], .cancel') || modal).click(); return; }
    if (!document.activeElement?.matches('input, select, textarea') && !ROOTS.includes(location.hash || '#/')) back();
    return;
  }
  if (modal) return;
  if (e.key === 'F5' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r')) { e.preventDefault(); if (S.home) refresh(); return; }
  if ((e.altKey && e.key === 'ArrowLeft') || (e.metaKey && e.key === '[')) { e.preventDefault(); if (!ROOTS.includes(location.hash || '#/')) back(); }
});

// Bánh xe chuột dọc cuộn ngang các dải trượt (nhóm thiết bị, phòng) khi không có cảm ứng.
document.addEventListener('wheel', (e) => {
  const strip = e.target.closest('.hscroll');
  if (!strip || Math.abs(e.deltaX) > Math.abs(e.deltaY) || strip.scrollWidth <= strip.clientWidth) return;
  const end = e.deltaY > 0 ? strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 1 : strip.scrollLeft <= 0;
  if (end) return;
  e.preventDefault();
  strip.scrollLeft += e.deltaY;
}, { passive: false });

// Trang chủ: ảnh nhà phủ cả vùng thanh trạng thái; cuộn xuống thì vùng đó lấy lại nền để chữ không lẫn.
addEventListener('scroll', () => document.body.classList.toggle('scrolled', window.scrollY > 40), { passive: true });

// Quay lại app sau khi để nền: luồng sự kiện có thể đã đứt, số đo cũ → tải lại.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !S.home) return;
  if (document.body.classList.contains('panelmode')) invoke('keep_awake', { on: true }).catch(() => {});
  if (S.stream !== 'open') refresh();
  checkPresence();
});

applyTheme();
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

(async () => {
  const s = await invoke('session');
  S.logged = s.logged_in;
  S.locked = s.locked;
  S.config = s;
  S.server = s.server;
  await T.event.listen('cloud-event', (e) => onEvent(e.payload));
  const start = !location.hash || location.hash === '#/login' ? (S.logged ? (pref('panel', '0') === '1' ? '#/panel' : '#/') : '#/login') : location.hash;
  stack.push(start);
  if (start !== location.hash) { replacing = true; location.replace(start); } else route();
})();
