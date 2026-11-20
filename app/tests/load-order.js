// Chạy: node tests/load-order.js ui
// Các tệp nạp trước shell.js (theo đúng thứ tự <script> trong index.html) không được dùng ngay lúc nạp biến của tệp nạp sau,
// như biểu tượng `I` hay `$tabbar`: trên app thật trình duyệt báo ReferenceError và hỏng cả tệp. Lỗi này đã gặp hai lần
// (voice.js, screens.js). Phép thử nạp lần lượt từng tệp trong cùng một phạm vi toàn cục với DOM giả.
const fs = require('fs'), vm = require('vm'), ui = process.argv[2];
const order = [...fs.readFileSync(`${ui}/index.html`, 'utf8').matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
const stop = order.indexOf('shell.js');
if (stop < 1) { console.log('ĐỎ: không thấy shell.js trong index.html'); process.exit(1); }
const el = () => ({ innerHTML: '', textContent: '', hidden: false, style: { setProperty() {} }, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
  querySelectorAll: () => [], querySelector: () => null, addEventListener() {}, append() {}, setAttribute() {} });
global.window = { __TAURI__: { core: { invoke: async () => ({ status: 404, body: null }) } }, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) };
global.document = { getElementById: el, createElement: el, addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, body: el(), documentElement: el() };
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
global.navigator = { userAgent: 'node' };
global.location = { hash: '' };
global.matchMedia = window.matchMedia;
global.setInterval = () => 0;
let bad = 0;
for (const f of order.slice(0, stop)) {
  try { vm.runInThisContext(fs.readFileSync(`${ui}/${f}`, 'utf8'), { filename: f }); } catch (e) { bad++; console.log(`ĐỎ ${f}: ${e.message}`); }
}
console.log(bad ? `ĐỎ: ${bad} tệp lỗi khi nạp` : `XANH | nạp ${stop}/${stop} tệp trước shell.js không dùng biến của tệp sau`);
process.exitCode = bad ? 1 : 0;
