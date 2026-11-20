// Chạy: node tests/ui-escape.js ui
// Dữ liệu máy chủ độc không được thoát khỏi thuộc tính HTML: chạy app.js + things.js + screens.js với DOM giả.
const fs = require('fs'), vm = require('vm'), ui = process.argv[2];
const el = () => ({ innerHTML: '', textContent: '', hidden: false, classList: { add() {}, remove() {}, toggle() {} }, querySelectorAll: () => [], querySelector: () => null, addEventListener() {} });
global.window = { __TAURI__: { core: { invoke: async () => ({ status: 404, body: null }) } } };
global.document = { getElementById: el, addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, body: el(), documentElement: el() };
global.localStorage = { getItem: () => null, setItem() {} };
global.navigator = { userAgent: 'node' };
const src = ['app.js', 'things.js', 'screens.js'].map((f) => fs.readFileSync(`${ui}/${f}`, 'utf8')).join('\n') + `
const I = new Proxy({}, { get: () => '<svg></svg>' });
const pref = (k, d) => d, setPref = () => {};
const evil = 'x" onmouseover="alert(1)';
// giống ensureHome: chuẩn hoá rồi vẽ
const rooms = [{ id: evil, name: 'Phòng khách' }, { id: 7, name: 'Bếp', kind: 'x) ;}"><img src=x onerror=alert(1)>' }]
  .map((r) => ({ ...r, id: idNum(r.id), floor: 1 })).filter((r) => r.id != null);
S.home = { id: 1, rooms, role: 'owner' };
S.devices = [{ id: evil, reported: {} }, { id: 'ixabc', name: 'Bo', reported: {}, online: true }].filter((d) => DEV_ID.test(d.id));
S.things = [{ id: evil, kind: 'light', name: 'Đèn', state: { on: true } }, { id: 9, kind: '"><b>', name: 'Ổ', room_id: '3"x', state: {} }]
  .map((t) => ({ ...t, id: idNum(t.id), room_id: idNum(t.room_id), kind: KINDS[t.kind] ? t.kind : 'switch' })).filter((t) => t.id != null);
const html = rooms.map(roomCard).join('') + items().map(tile).join('');
const bad = /onmouseover|onerror|<img|<b>/.test(html);
console.log(bad ? 'ĐỎ: có chỗ chèn được mã' : 'XANH: không chèn được mã', '| phòng:', rooms.length, 'bo:', S.devices.length, 'thiết bị:', S.things.length, '| ảnh:', roomImg(rooms[0]));
process.exitCode = bad ? 1 : 0;
`;
vm.runInThisContext(src);
