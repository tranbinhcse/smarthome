// Chạy: node tests/ai-intent.js ui
// Bộ hiểu lệnh của Trợ lý (parseAsk, chạy trên máy khi máy chủ chưa có AI): quét mọi từ chỉ loại trong AI_TYPES, rồi các câu
// thường gặp (phòng trùng tiền tố, tên thiết bị cụ thể, nhiệt độ máy lạnh, kịch bản trùng tên phòng, khoá cửa).
const fs = require('fs'), vm = require('vm'), ui = process.argv[2];
const el = () => ({ innerHTML: '', textContent: '', hidden: false, classList: { add() {}, remove() {}, toggle() {} }, querySelectorAll: () => [], querySelector: () => null, addEventListener() {} });
global.window = { __TAURI__: { core: { invoke: async () => ({ status: 404, body: null }) } } };
global.document = { getElementById: el, addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, body: el(), documentElement: el() };
global.localStorage = { getItem: () => null, setItem() {} };
global.navigator = { userAgent: 'node' };
global.setInterval = () => 0;
const src = ['app.js', 'things.js', 'ai.js'].map((f) => fs.readFileSync(`${ui}/${f}`, 'utf8')).join('\n') + `
const fails = [];
const check = (name, ok) => { if (!ok) fails.push(name); };
const rooms = [{ id: 1, name: 'Phòng khách' }, { id: 2, name: 'Bếp' }, { id: 3, name: 'Phòng ngủ 1' }, { id: 4, name: 'Phòng ngủ 2' }];
// Quét: mỗi kind trong AI_TYPES một thiết bị tên trung tính (không chứa từ chỉ loại) ở phòng 1.
const kinds = [...new Set(AI_TYPES.flatMap(([, k]) => k))];
const neutral = kinds.map((k, i) => ({ id: 100 + i, name: 'Thiết bị số ' + i, kind: k, room_id: 1, state: {} }));
let swept = 0;
for (const [word, ks] of AI_TYPES) {
  const p = parseAsk('bật ' + word, { things: neutral, rooms, scenes: [] });
  const want = neutral.filter((t) => ks.includes(t.kind)).length;
  check('loại "' + word + '"', p.kind === 'set' && p.targets.length === want && p.targets.every((t) => ks.includes(t.kind)));
  swept++;
}
const things = [
  { id: 1, name: 'Đèn trần phòng khách', kind: 'light', room_id: 1, state: { on: true } },
  { id: 2, name: 'Đèn LED hắt trần', kind: 'dimmer', room_id: 1, state: {} },
  { id: 3, name: 'Đèn bếp', kind: 'light', room_id: 2, state: {} },
  { id: 4, name: 'Máy lạnh phòng ngủ 1', kind: 'ac', room_id: 3, state: {} },
  { id: 5, name: 'Máy lạnh phòng ngủ 2', kind: 'ac', room_id: 4, state: {} },
  { id: 6, name: 'Rèm phòng khách', kind: 'curtain', room_id: 1, state: {} },
  { id: 7, name: 'Khoá cửa chính', kind: 'door_lock', room_id: 1, state: {} },
  { id: 8, name: 'Công tắc sân', kind: 'switch', room_id: 2, state: {} },
  { id: 9, name: 'Cổng chính', kind: 'gate', room_id: 2, state: {} },
];
const scenes = [{ id: 11, name: 'Ngủ' }, { id: 12, name: 'Về nhà' }];
const P = (t) => parseAsk(t, { things, rooms, scenes });
const ids = (p) => (p.targets || []).map((t) => t.id).sort((a, b) => a - b).join(',');
let p;
p = P('Tắt hết đèn'); check('tắt hết đèn', p.kind === 'set' && p.on === false && ids(p) === '1,2,3');
p = P('bật đèn phòng khách'); check('bật đèn phòng khách', p.kind === 'set' && p.on === true && ids(p) === '1,2');
p = P('tắt Đèn bếp'); check('tên thiết bị cụ thể', p.kind === 'set' && p.on === false && ids(p) === '3');
p = P('Bật máy lạnh phòng ngủ 1 26 độ'); check('máy lạnh 26 độ, đúng phòng 1 không lẫn phòng 2', p.kind === 'set' && ids(p) === '4' && p.patch?.temp === 26);
p = P('đặt máy lạnh phòng ngủ 2 xuống 40 độ'); check('nhiệt độ kẹp 16–30', p.kind === 'set' && ids(p) === '5' && p.patch?.temp === 30);
p = P('nhiệt độ phòng ngủ 1'); check('hỏi nhiệt độ phòng', p.kind === 'ask' && p.what === 'temp' && p.room?.id === 3);
p = P('Độ ẩm trong nhà'); check('hỏi độ ẩm', p.kind === 'ask' && p.what === 'humidity' && !p.room);
p = P('không khí bếp thế nào'); check('hỏi không khí', p.kind === 'ask' && p.what === 'air' && p.room?.id === 2);
p = P('đèn nào đang bật'); check('đang bật gì', p.kind === 'status' && p.kinds?.includes('light'));
p = P('chạy kịch bản Ngủ'); check('chạy kịch bản', p.kind === 'scene' && p.scene.id === 11);
p = P('Về nhà'); check('cả câu là tên kịch bản', p.kind === 'scene' && p.scene.id === 12);
p = P('tắt đèn phòng ngủ 1'); check('"ngủ" trong tên phòng không chạy kịch bản Ngủ; phòng không có đèn thì báo không có', p.kind === 'empty' && p.room?.id === 3);
p = P('mở rèm phòng khách'); check('mở rèm', p.kind === 'set' && p.on === true && ids(p) === '6');
p = P('đóng rèm'); check('đóng rèm', p.kind === 'set' && p.on === false && ids(p) === '6');
p = P('mở khoá cửa chính'); check('mở khoá', p.kind === 'set' && ids(p) === '7' && p.patch?.locked === false);
p = P('khoá cửa chính'); check('khoá', p.kind === 'set' && ids(p) === '7' && p.patch?.locked === true);
p = P('bật công tắc'); check('công tắc không lẫn cổng', p.kind === 'set' && ids(p) === '8');
p = P('mở cổng'); check('mở cổng', p.kind === 'set' && ids(p) === '9' && p.on === true);
p = P('xin chào'); check('câu lạ', p.kind === 'unknown');
check('onPatch rèm', JSON.stringify(onPatch(things[5], true)) === '{"position":100}');
console.log(fails.length ? 'ĐỎ: ' + fails.join(' | ') : 'XANH', '| quét', swept, '/', AI_TYPES.length, 'từ chỉ loại');
process.exitCode = fails.length ? 1 : 0;
`;
vm.runInThisContext(src);
