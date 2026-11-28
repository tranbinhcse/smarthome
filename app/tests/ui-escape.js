// Chạy: node tests/ui-escape.js ui
// Dữ liệu máy chủ độc không được thoát khỏi thuộc tính HTML: chạy app.js + things.js + screens.js với DOM giả.
const fs = require('fs'), vm = require('vm'), ui = process.argv[2];
const el = () => ({ innerHTML: '', textContent: '', hidden: false, classList: { add() {}, remove() {}, toggle() {} }, querySelectorAll: () => [], querySelector: () => null, addEventListener() {} });
global.window = { __TAURI__: { core: { invoke: async () => ({ status: 404, body: null }) } } };
global.document = { getElementById: el, addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, body: el(), documentElement: el() };
global.localStorage = { getItem: () => null, setItem() {} };
global.navigator = { userAgent: 'node' };
global.setInterval = () => 0; // music.js chạy đồng hồ tiến độ; trong phép thử không cần
const src = ['app.js', 'things.js', 'music.js', 'screens.js'].map((f) => fs.readFileSync(`${ui}/${f}`, 'utf8')).join('\n') + `
const I = new Proxy({}, { get: () => '<svg></svg>' });
// Ảnh phòng giữ trên máy (§12): phòng 7 có ảnh hợp lệ, phòng khác bị cài chuỗi độc vào localStorage.
const OK_PHOTO = 'data:image/png;base64,QUJD';
const pref = (k, d) => (k === 'photo:room:1:7' ? OK_PHOTO : k.startsWith('photo:') ? 'data:image/png;base64,AA)"><img src=x onerror=alert(1)>' : d), setPref = () => {};
const evil = 'x" onmouseover="alert(1)';
// giống ensureHome: chuẩn hoá rồi vẽ
const rooms = [{ id: evil, name: 'Phòng khách' }, { id: 7, name: 'Bếp', kind: 'x) ;}"><img src=x onerror=alert(1)>', photo: 'x" onmouseover="a' },
  { id: 8, name: 'Ngủ', photo: 5 }, { id: 9, name: 'Tắm', photo: '"><img src=x>' }]
  .map((r) => ({ ...r, id: idNum(r.id), floor: 1 })).filter((r) => r.id != null);
S.home = { id: 1, rooms, role: 'owner' };
S.devices = [{ id: evil, reported: {} }, { id: 'ixabc', name: 'Bộ phát nhạc', reported: { co2: 3000 }, online: true, room_id: 7 },
  { id: 'ixpnl', model: 'panel', name: 'Màn phòng khách', reported: {}, online: true, room_id: 7 }].filter((d) => DEV_ID.test(d.id));
S.things = [{ id: evil, kind: 'light', name: 'Đèn', state: { on: true } }, { id: 9, kind: '"><b>', name: 'Ổ', room_id: '3"x', state: {} },
  { id: 11, kind: 'gas_sensor', name: '"><img src=x>', room_id: 7, state: { gas: true } }]
  .map((t) => ({ ...t, id: idNum(t.id), room_id: idNum(t.room_id), kind: KINDS[t.kind] ? t.kind : 'switch' })).filter((t) => t.id != null);
const html = rooms.map(roomCard).join('') + items().map(tile).join('');
// Thẻ cảnh báo có <b> của chính nó nên kiểm riêng; phải thật sự vẽ ra thẻ gas (không thì phép thử rỗng).
const hz = hazCards(hazards());
// Nhạc: tên bài, ca sĩ, album, nguồn do máy chủ gửi; phải thật sự vẽ ra thẻ và trình phát.
S.music = { zones: [{ room_id: 7, state: 'playing', volume: 40, source: '"><img src=x>', position_s: 3, track: { id: '1"x', title: '"><img src=x>', artist: '<img src=x>', album: '"><img src=x>', duration_s: 200 } },
  { room_id: evil, state: 'playing' }].map(cleanZone).filter(Boolean) };
const mu = musicSlot(null) + musicSection(7) + playerHtml(S.music.zones[0], S.music.zones);
// Máy chủ chưa có API nhạc: vùng nhạc lấy từ loa trong nhà (tên loa do máy chủ gửi).
const saved = { things: S.things, music: S.music };
S.things = S.things.concat([{ id: 12, kind: 'speaker', name: '"><img src=x>', room_id: 7, state: { on: true, volume: 30, source: '"><img src=x>' } }]);
S.music = { local: true, get zones() { return localZones(); } };
const lo = musicSlot(null) + playerHtml(S.music.zones[0], S.music.zones);
// Thư viện Spotify qua máy chủ: tên bài, danh sách phát, phụ đề do máy chủ gửi; id lạ bị bỏ.
const evilItem = { kind: 'track', id: 'abc123', uri: 'spotify:track:abc123', title: '"><img src=x>', subtitle: '<img src=x>', duration_s: 200, has_art: true };
const mItems = [evilItem, { ...evilItem, kind: 'playlist' }, { ...evilItem, id: '"><img src=x>' }, { ...evilItem, kind: '"><b>' }].map(cleanItem).filter(Boolean);
const li = libHtml({ recent: mItems, playlists: mItems, liked: mItems });
Object.assign(S, saved);
const photoOk = html.includes(OK_PHOTO) && html.includes('data-photov="5"') && !PHOTO_RE.test('data:image/png;base64,AA)') && roomImg(rooms[2]) === 'img/bathroom.jpg';
// Màn hình treo tường (panel) không làm bo điều khiển, trang chi tiết là của màn chứ không phải thẻ nhạc của phòng.
const panelOk = hubs().every(isHub) && hubs().length === 1 && boardControl(S.devices.find((d) => d.model === 'panel')).includes('Màn hình gắn tường');
const bad = !panelOk || !photoOk || /onmouseover|onerror|<img|<b>/.test(html) || /onmouseover|onerror|<img/.test(hz) || !hz.includes('Rò rỉ khí gas')
  // Thẻ CO₂ của bo ghi loại cảm biến + số đo, không ghi tên bo.
  || !hz.includes('Cảm biến không khí · ') || hz.includes('Bộ phát nhạc')
  || /onmouseover|<img/.test(mu) || !mu.includes('&lt;img') || S.music.zones.length !== 1 || /onmouseover|<img/.test(lo) || !lo.includes('&lt;img') || /onmouseover|<img/.test(li) || !li.includes('&lt;img') || mItems.length !== 2;
console.log(bad ? 'ĐỎ: có chỗ chèn được mã' : 'XANH: không chèn được mã', '| phòng:', rooms.length, 'bo:', S.devices.length, 'thiết bị:', S.things.length, '| ảnh:', roomImg(rooms[0]));
process.exitCode = bad ? 1 : 0;
// Tên Wi-Fi thiết bị dò được là của bất kỳ ai phát sóng gần nhà: vẽ vào ô chọn mạng không được chèn mã.
const box = () => ({ innerHTML: '', textContent: '', hidden: false, value: '', isConnected: true });
const wEl = { ssidpick: box(), ssid: box(), netnote: box(), eye: box(), wpass: box() };
document.getElementById = (id) => wEl[id] || box();
bindWifi(async () => [{ ssid: '"><img src=x onerror=alert(1)>', secure: true }, { ssid: 'Nha <b>', secure: false }]).ready.then(() => {
  const h = wEl.ssidpick.innerHTML;
  const wbad = /<img|<b>|"&gt;/.test(h) || !h.includes('&lt;img') || !h.includes('không mật khẩu') || !h.includes('Mạng khác');
  console.log(wbad ? 'ĐỎ: tên Wi-Fi chèn được mã' : 'XANH: tên Wi-Fi dò được không chèn được mã');
  if (wbad) process.exitCode = 1;
});
`;
vm.runInThisContext(src);
