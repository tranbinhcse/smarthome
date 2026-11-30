// Chạy: node tests/energy.js ui
// Kiểm thử phần quản lý bo năng lượng (model: "energy"), thêm/sửa thiết bị RS485, widget luồng năng lượng,
// màn chi tiết solar / energy_meter / battery (JK BMS nhiều pack) và chống chèn mã XSS.
const fs = require('fs'), vm = require('vm'), ui = process.argv[2] || 'ui';

const makeEl = (tag = 'div') => {
  const attrs = {};
  const cls = new Set();
  const el = {
    tagName: tag.toUpperCase(),
    _html: '',
    textContent: '',
    value: '',
    checked: false,
    hidden: false,
    disabled: false,
    dataset: {},
    style: { setProperty() {}, removeProperty() {} },
    children: [],
    isConnected: true,
    classList: {
      add: (...a) => a.forEach((x) => cls.add(x)),
      remove: (...a) => a.forEach((x) => cls.delete(x)),
      toggle: (x, f) => (f === undefined ? (cls.has(x) ? cls.delete(x) : cls.add(x)) : f ? cls.add(x) : cls.delete(x)),
      contains: (x) => cls.has(x),
    },
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return attrs[k] ?? null; },
    querySelectorAll: () => [],
    querySelector: () => null,
    closest: () => null,
    addEventListener() {},
    append() {},
    remove() {},
    focus() {},
    scrollIntoView() {},
    get innerHTML() { return this._html; },
    set innerHTML(v) { this._html = String(v); },
  };
  return el;
};

const apiCalls = (global.__API_CALLS = []);
let mockPostResult = { status: 201, body: { id: 99 } };
let mockPatchResult = { status: 204, body: null };

const $appEl = (global.__APP_EL = makeEl('main'));
const elements = (global.__ELEMENTS = new Map());
global.__MAKE_EL = makeEl;
global.__REG = (id, init = {}) => {
  const el = Object.assign(makeEl(id.includes('sel') || id.includes('proto') || id.includes('ct') || id.includes('model') || id.includes('room') || id.includes('via') ? 'select' : 'input'), init);
  elements.set(id, el);
  return el;
};

global.window = {
  __TAURI__: {
    core: {
      invoke: async (cmd, args) => {
        if (cmd === 'api') {
          apiCalls.push(args);
          if (args.method === 'POST' && args.path.endsWith('/things')) return mockPostResult;
          if (args.method === 'PATCH' && /\/things\/\d+$/.test(args.path)) return mockPatchResult;
          if (args.method === 'GET' && /\/automations$/.test(args.path)) return { status: 200, body: { automations: [] } };
          if (args.method === 'GET' && /\/homes\/\d+$/.test(args.path)) return { status: 200, body: { id: 3, name: 'Nhà mẫu iNIX', role: 'owner', rooms: [{ id: 10, name: 'Phòng kỹ thuật', floor: 1 }] } };
          if (args.method === 'GET' && /\/homes\/\d+\/state$/.test(args.path)) return { status: 200, body: { devices: global.__TEST_DEVICES || [] } };
          if (args.method === 'GET' && /\/homes\/\d+\/things$/.test(args.path)) return { status: 200, body: { things: global.__TEST_THINGS || [] } };
          return { status: 200, body: {} };
        }
        if (cmd === 'session') return { logged_in: true, locked: false, server: 'https://api.inix.vn' };
        return {};
      },
    },
    event: { listen: async () => {} },
  },
  addEventListener() {},
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  scrollTo() {},
};
global.document = {
  getElementById: (id) => (id === 'app' ? $appEl : elements.get(id) || makeEl()),
  createElement: makeEl,
  addEventListener() {},
  querySelectorAll: () => [],
  querySelector: () => null,
  body: makeEl('body'),
  documentElement: makeEl('html'),
};
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
global.navigator = { userAgent: 'node' };
global.location = { hash: '#/' };
global.matchMedia = window.matchMedia;
global.setInterval = () => 0;
global.CSS = { escape: (s) => String(s) };

const src = ['app.js', 'auth.js', 'scenes.js', 'things.js', 'music.js', 'ai.js', 'voice.js', 'screens.js']
  .map((f) => fs.readFileSync(`${ui}/${f}`, 'utf8'))
  .join('\n') + `
const I = new Proxy({}, { get: (_, k) => '<svg data-i="' + k + '"></svg>' });
const pref = (_k, d) => d, setPref = () => {};
const haptic = () => {}, nav = (h) => { location.hash = h; }, route = () => {};
const $tabbar = { hidden: false };
const fails = [];
const check = (name, ok) => { if (!ok) fails.push(name); };

// ---------- 1. Bo năng lượng (model: "energy") ----------
const energyDev = {
  id: 'ix5bp7tudc642b',
  model: 'energy',
  name: 'Bo năng lượng Deye',
  fw: '0.2.1',
  online: true,
  room_id: 10,
  reported: { rssi: -54, uptime: 90061 },
};
const sensorDev = { id: 'ixsensor000001', model: 'sensor', name: 'Cảm biến khách', fw: '0.3.0', online: true, room_id: 10, reported: { co2: 500, rssi: -60 } };
const panelDev = { id: 'ixpanel0000001', model: 'panel', name: 'Màn hình', fw: '0.1.0', online: true, room_id: 10, reported: {} };

S.home = { id: 3, name: 'Nhà mẫu iNIX', role: 'owner', rooms: [{ id: 10, name: 'Phòng kỹ thuật', floor: 1 }] };
S.devices = [sensorDev, panelDev, energyDev];
global.__TEST_DEVICES = S.devices;

const solarThing = {
  id: 35, kind: 'solar', name: 'Điện mặt trời', room_id: 10, via_device: 'ix5bp7tudc642b', link: 'rs485', online: true,
  config: { protocol: 'modbus', model: 'deye_1p', addr: 1 },
  state: { pv_w: 3200, pv1_w: 2100, pv2_w: 1100, today_kwh: 43.6, load_w: 1850, load_today_kwh: 35.6, temp: 45.2, reachable: true },
};
const meterThing = {
  id: 36, kind: 'energy_meter', name: 'Đồng hồ điện Deye', room_id: 10, via_device: 'ix5bp7tudc642b', link: 'rs485', online: true,
  config: { protocol: 'modbus', model: 'deye_1p', addr: 1 },
  state: { power_w: -350, voltage: 231.2, grid_hz: 50.01, buy_today_kwh: 0.5, sell_today_kwh: 0.4, reachable: true },
};
const batteryThing = {
  id: 37, kind: 'battery', name: 'Pin lưu trữ JK', room_id: 10, via_device: 'ix5bp7tudc642b', link: 'rs485', online: true,
  config: { protocol: 'jk_rs485' },
  state: {
    soc: 86, voltage: 53.2, power_w: -1000, temp: 34.5, packs: 3, cell_min_mv: 3290, cell_max_mv: 3310, cell_delta_mv: 20, reachable: true,
    p0_soc: 85, p0_v: 53.15, p0_w: -330, p0_delta_mv: 15, p0_temp: 32.1, p0_cycles: 40,
    p1_soc: 86, p1_v: 53.20, p1_w: -340, p1_delta_mv: 20, p1_temp: 34.5, p1_cycles: 41,
    p2_soc: 87, p2_v: 53.25, p2_w: -330, p2_delta_mv: 12, p2_temp: 31.8, p2_cycles: 39,
  },
};
S.things = [solarThing, meterThing, batteryThing];
global.__TEST_THINGS = S.things;

check('MODELS.energy', MODELS.energy === 'Bo năng lượng');
check('devIcon energy', devIcon(energyDev) === 'energy' && devIcon(sensorDev) === 'chip' && devIcon(panelDev) === 'tv');
check('isHub/hasAir', isHub(energyDev) === true && hasAir(energyDev) === false && hasAir(sensorDev) === true && isHub(panelDev) === false);
check('fmt uptime đa mức', fmt('uptime', 90061) === '1 ngày 1 giờ' && fmt('uptime', 45) === '45 giây');

const energyTile = tile(itemOfDev(energyDev));
check('tile bo energy dùng icon energy', energyTile.includes('data-i="energy"') && energyTile.includes('Bo năng lượng Deye'));

const bcOnline = boardControl(energyDev);
check('boardControl energy online hiện rssi, uptime, fw, OTA, RS485',
  bcOnline.includes('-54 dBm') && bcOnline.includes('1 ngày 1 giờ') && bcOnline.includes('0.2.1')
  && bcOnline.includes('#/dev/ix5bp7tudc642b/update') && bcOnline.includes('Điện mặt trời')
  && bcOnline.includes('Đồng hồ điện Deye') && bcOnline.includes('Pin lưu trữ JK')
  && !bcOnline.includes('không có loa'));

const offlineEnergy = { ...energyDev, online: false, last_seen: Date.now() / 1000 - 180 };
check('tile bo energy offline', tile(itemOfDev(offlineEnergy)).includes('Mất kết nối'));

// ---------- 2. Cấu hình RS485 & thay cho add_things.py ----------
check('buildRs485Config internal bỏ grid_ct', JSON.stringify(buildRs485Config('energy_meter', 'modbus', 'deye_1p', 1, 'internal')) === '{"protocol":"modbus","model":"deye_1p","addr":1}');
check('buildRs485Config external giữ grid_ct', JSON.stringify(buildRs485Config('energy_meter', 'modbus', 'deye_3p', 2, 'external')) === '{"protocol":"modbus","model":"deye_3p","addr":2,"grid_ct":"external"}');
check('buildRs485Config clamp addr', buildRs485Config('solar', 'modbus', 'deye_1p', 300, 'internal').addr === 247 && buildRs485Config('solar', 'modbus', 'deye_1p', 0, 'internal').addr === 1);
check('buildRs485Config jk_rs485 gọn', JSON.stringify(buildRs485Config('battery', 'jk_rs485', 'deye_1p', 1, 'external')) === '{"protocol":"jk_rs485"}');
check('rs485Summary modbus & jk', rs485Summary({ config: { protocol: 'modbus', model: 'deye_3p', addr: 2, grid_ct: 'external' } }) === 'Modbus · Deye 3 pha · địa chỉ 2 · CT ngoài'
  && rs485Summary({ config: { protocol: 'jk_rs485' } }) === 'JK BMS (RS485 nội bộ)');

// ---------- 3. Widget luồng năng lượng & định dạng W/kW ----------
check('fmtW W và kW có dấu và không dấu',
  fmtW(924).text === '924 W'
  && fmtW(1020).text === '1,02 kW'
  && fmtW(-513, true).text === '-513 W'
  && fmtW(-1500, true).text === '-1,5 kW'
  && fmtW(-1500, false).text === '1,5 kW');

const flowChargingSelling = energyFlowHtml();
check('flow sạc pin & bán lưới',
  flowChargingSelling.includes('3,2') && flowChargingSelling.includes('kW') && flowChargingSelling.includes('43,6 kWh')
  && flowChargingSelling.includes('1,85') && flowChargingSelling.includes('35,6 kWh')
  && flowChargingSelling.includes('86%') && flowChargingSelling.includes('Đang sạc')
  && flowChargingSelling.includes('1 <small>kW') && flowChargingSelling.includes('53,2 V · 3 pack')
  && flowChargingSelling.includes('350') && flowChargingSelling.includes('Đang bán')
  && flowChargingSelling.includes('>Lưới<') && !flowChargingSelling.includes('>Lưới điện<')
  && flowChargingSelling.includes('Mua 0,5 · Bán 0,4 kWh')
  && flowChargingSelling.includes('ef-line solar active')
  && flowChargingSelling.includes('ef-line batt active"') // sạc: không .rev
  && flowChargingSelling.includes('ef-line grid active rev')); // bán: có .rev

// Pin xả (+1200 W) & mua lưới (+800 W)
batteryThing.state.power_w = 1200;
meterThing.state.power_w = 800;
const flowDischargingBuying = energyFlowHtml();
check('flow xả pin & mua lưới',
  flowDischargingBuying.includes('Đang cấp') && flowDischargingBuying.includes('1,2')
  && flowDischargingBuying.includes('Đang mua') && flowDischargingBuying.includes('800')
  && flowDischargingBuying.includes('ef-line batt active rev') // xả: có .rev
  && flowDischargingBuying.includes('ef-line grid active"')); // mua: không .rev

// Cân bằng lưới (|gridW| <= 10) -> Hòa lưới
meterThing.state.power_w = 0;
check('flow cân bằng lưới hiện Hòa lưới', energyFlowHtml().includes('Hòa lưới'));

batteryThing.state.power_w = -1000;
meterThing.state.power_w = -350;

// Mất liên lạc reachable=false
const savedReach = batteryThing.state.reachable;
batteryThing.state.reachable = false;
const flowLost = energyFlowHtml();
check('flow khi pin reachable=false', flowLost.includes('ef-node battery lost') && flowLost.includes('Mất kết nối') && !flowLost.includes('ef-line batt active'));
batteryThing.state.reachable = savedReach;

// Nhà thường không có bo/thiết bị năng lượng -> energySection rỗng
const savedThings = S.things, savedDevs = S.devices;
S.things = [{ id: 1, kind: 'light', name: 'Đèn', state: { on: true } }];
S.devices = [sensorDev];
check('nhà thường không hiện widget năng lượng', energySection() === '');
S.things = savedThings; S.devices = savedDevs;

// ---------- 4. Chi tiết solar, energy_meter, battery ----------
const solarHtml = thingControl(solarThing);
check('chi tiết solar đủ chỉ số',
  solarHtml.includes('3.200 W đang phát') && solarHtml.includes('43,6 kWh')
  && solarHtml.includes('1.850 W') && solarHtml.includes('35,6 kWh')
  && solarHtml.includes('2.100 W') && solarHtml.includes('1.100 W') && solarHtml.includes('45,2 °C'));

const meterSellHtml = thingControl(meterThing);
check('chi tiết energy_meter khi bán lưới',
  meterSellHtml.includes('350 W đang bán lên lưới') && meterSellHtml.includes('0,5 kWh')
  && meterSellHtml.includes('0,4 kWh') && meterSellHtml.includes('231,2 V') && meterSellHtml.includes('50,01 Hz'));

meterThing.state.power_w = 640;
check('chi tiết energy_meter khi mua lưới', thingControl(meterThing).includes('640 W đang mua lưới'));
meterThing.state.power_w = -350;

const battJkHtml = thingControl(batteryThing);
check('chi tiết battery JK đủ pack và cell mV',
  battJkHtml.includes('86') && battJkHtml.includes('Đang sạc') && battJkHtml.includes('1.000 W')
  && battJkHtml.includes('53,2 V') && battJkHtml.includes('34,5 °C') && battJkHtml.includes('3 pack')
  && battJkHtml.includes('3.290 mV') && battJkHtml.includes('3.310 mV') && battJkHtml.includes('20 mV')
  && battJkHtml.includes('Pack 0') && battJkHtml.includes('Pack 1') && battJkHtml.includes('Pack 2')
  && battJkHtml.includes('Sạc 330 W') && battJkHtml.includes('53,15 V') && battJkHtml.includes('15 mV') && battJkHtml.includes('40'));

// Thứ tự pack p0..p10 sắp theo số (p10 sau p2)
const battMany = {
  ...batteryThing,
  state: { ...batteryThing.state, p10_soc: 90, p10_v: 53.3, p10_w: 150, p10_delta_mv: 10, p10_temp: 30, p10_cycles: 5 },
};
const manyHtml = thingControl(battMany);
check('pack sắp xếp theo số (Pack 2 trước Pack 10)', manyHtml.indexOf('Pack 2') < manyHtml.indexOf('Pack 10') && manyHtml.includes('Xả 150 W'));

const battModbus = {
  id: 38, kind: 'battery', name: 'Pin Deye Modbus', via_device: 'ix5bp7tudc642b', link: 'rs485', online: true,
  config: { protocol: 'modbus', model: 'deye_1p', addr: 1 },
  state: { soc: 75, voltage: 52.4, power_w: 500, charge_today_kwh: 12.4, discharge_today_kwh: 8.2 },
};
const battMbHtml = thingControl(battModbus);
check('chi tiết battery Modbus hiện sạc/xả hôm nay',
  battMbHtml.includes('Đang cấp điện') && battMbHtml.includes('500 W') && battMbHtml.includes('52,4 V')
  && battMbHtml.includes('12,4 kWh') && battMbHtml.includes('8,2 kWh') && !battMbHtml.includes('Chi tiết từng pack'));

// ---------- 5. Luồng viewEnergySetup (thay add_things.py), viewAddThing & viewThingSettings ----------
async function testFlows() {
  const reg = global.__REG, apiCalls = global.__API_CALLS, elements = global.__ELEMENTS, $appEl = global.__APP_EL, makeEl = global.__MAKE_EL;
  // Bo đã có solar (modbus) -> bỏ qua khi submit trùng, chỉ tạo meter + battery.
  const newEnergy = { ...energyDev, id: 'ixnewenergy001' };
  S.devices = [newEnergy];
  S.things = [{ id: 50, kind: 'solar', name: 'Điện mặt trời', via_device: 'ixnewenergy001', link: 'rs485', config: { protocol: 'modbus', model: 'deye_1p', addr: 1 }, state: {} }];

  reg('rs-model', { value: 'deye_3p' });
  reg('rs-addr', { value: '2' });
  reg('rs-ct', { value: 'external' });
  reg('rs-room', { value: '10' });
  reg('rs-en-solar', { checked: true }); // đã có -> phải bỏ qua
  reg('rs-n-solar', { value: 'Điện mặt trời' });
  reg('rs-en-meter', { checked: true });
  reg('rs-n-meter', { value: 'Đồng hồ Deye' });
  reg('rs-bat-proto', { value: 'jk_rs485' });
  reg('rs-n-bat', { value: 'Pin JK' });
  const resEl = makeEl('p');
  const btnEl = makeEl('button');
  let quickForm;
  $appEl.querySelectorAll = (sel) => {
    if (sel === '[data-rstab]') return [];
    if (sel === '[data-rsadd]') return [];
    return [];
  };
  document.getElementById = (id) => {
    if (id === 'app') return $appEl;
    if (id === 'rsquick') return (quickForm ||= Object.assign(makeEl('form'), {
      querySelector: (q) => (q === '[data-result]' ? resEl : btnEl),
    }));
    return elements.get(id) || makeEl();
  };
  apiCalls.length = 0;
  viewEnergySetup(newEnergy);
  await quickForm.onsubmit({ preventDefault() {} });
  const posts = apiCalls.filter((c) => c.method === 'POST' && c.path === '/v1/homes/3/things');
  check('viewEnergySetup bỏ qua solar đã có và tạo meter + battery',
    posts.length === 2
    && posts[0].body.kind === 'energy_meter' && posts[0].body.link === 'rs485' && posts[0].body.via_device === 'ixnewenergy001'
    && posts[0].body.config.model === 'deye_3p' && posts[0].body.config.addr === 2 && posts[0].body.config.grid_ct === 'external'
    && posts[1].body.kind === 'battery' && posts[1].body.config.protocol === 'jk_rs485');

  // viewAddThing cho solar qua RS485
  elements.clear();
  reg('tname', { value: 'Mặt trời mái' });
  reg('troom', { value: '10' });
  reg('tlink', { value: 'rs485' });
  reg('tvia', { value: 'ix5bp7tudc642b' });
  reg('tproto', { value: 'modbus' });
  reg('c-model', { value: 'deye_1p' });
  reg('c-addr', { value: '1' });
  reg('c-ct', { value: 'internal' });
  let addForm;
  $appEl.querySelector = (q) => (q === '[data-result]' ? resEl : null);
  $appEl.querySelectorAll = () => [];
  document.getElementById = (id) => {
    if (id === 'app') return $appEl;
    if (id === 'thing') return (addForm ||= makeEl('form'));
    return elements.get(id) || makeEl();
  };
  S.devices = [energyDev];
  S.things = [];
  apiCalls.length = 0;
  viewAddThing('solar');
  await addForm.onsubmit({ preventDefault() {} });
  const addPost = apiCalls.find((c) => c.method === 'POST' && c.path === '/v1/homes/3/things');
  check('viewAddThing solar RS485 gửi config chuẩn',
    addPost && addPost.body.kind === 'solar' && addPost.body.link === 'rs485'
    && addPost.body.via_device === 'ix5bp7tudc642b'
    && JSON.stringify(addPost.body.config) === '{"protocol":"modbus","model":"deye_1p","addr":1}');

  // viewThingSettings PATCH RS485
  elements.clear();
  S.devices = [energyDev];
  S.things = [solarThing, meterThing, batteryThing];
  reg('tname', { value: 'Đồng hồ Deye mới' });
  reg('troom', { value: '10' });
  reg('tvia', { value: 'ix5bp7tudc642b' });
  reg('tproto', { value: 'modbus' });
  reg('ts-model', { value: 'deye_3p' });
  reg('ts-addr', { value: '3' });
  reg('ts-ct', { value: 'external' });
  reg('fav', {});
  reg('tdel', {});
  const tSet = Object.assign(makeEl('form'), {});
  elements.set('tset', tSet);
  elements.set('trs485', makeEl('div'));
  document.getElementById = (id) => (id === 'app' ? $appEl : elements.get(id) || makeEl());
  apiCalls.length = 0;
  await viewThingSettings('<h1>Cài đặt</h1>', meterThing);
  await tSet.onsubmit({ preventDefault() {} });
  const patch = apiCalls.find((c) => c.method === 'PATCH' && c.path === '/v1/homes/3/things/36');
  check('viewThingSettings PATCH đúng config RS485',
    patch && patch.body.name === 'Đồng hồ Deye mới' && patch.body.link === 'rs485'
    && patch.body.via_device === 'ix5bp7tudc642b'
    && patch.body.config.model === 'deye_3p' && patch.body.config.addr === 3 && patch.body.config.grid_ct === 'external');

  // ---------- 6. Widget Deye: lịch sử, phân phối (Donut/Sankey), môi trường & viewEnergy ----------
  const t0 = 1796000000;
  const hist = {
    range: 'day', start: t0, end: t0 + 86400,
    series: {
      pv: [[t0 + 21600, 500], [t0 + 43200, 3200], [t0 + 50400, 1520]],
      load: [[t0 + 21600, 600], [t0 + 43200, 1850], [t0 + 50400, 1310]],
      grid: [[t0 + 21600, 200], [t0 + 43200, -350], [t0 + 50400, 16]],
      batt: [[t0 + 21600, 400], [t0 + 43200, -1000], [t0 + 50400, -513]],
      soc: [[t0 + 21600, 30], [t0 + 43200, 75], [t0 + 50400, 35]],
    },
  };
  const ehHtml = energyHistoryHtml(hist);
  check('energyHistoryHtml đa chuỗi + pin SOC + âm trục Y',
    ehHtml.includes('data-eh-line="pv"') && ehHtml.includes('data-eh-line="batt"')
    && ehHtml.includes('eh-batt') && ehHtml.includes('eh-fill')
    && ehHtml.includes('1,52 kW') && ehHtml.includes('-513 W') && ehHtml.includes('35 %'));
  check('energyHistoryHtml rỗng', energyHistoryHtml({ range: 'day', start: t0, end: t0 + 86400, series: {} }).includes('Chưa có dữ liệu lịch sử'));

  // energyDistModel với JK BMS (tính sạc/xả từ lịch sử vì JK không có charge_today_kwh)
  const jkDist = energyDistModel({
    solar: { state: { today_kwh: 17.7, load_today_kwh: 32.6 } },
    meter: { state: { buy_today_kwh: 15.9, sell_today_kwh: 0.1 } },
    batt: { state: { soc: 35, power_w: -513 } },
  }, {
    start: t0, end: t0 + 86400,
    series: { batt: [[t0 + 36000, -3500], [t0 + 39600, -3500], [t0 + 43200, -3500], [t0 + 64800, 3050], [t0 + 68400, 3050], [t0 + 72000, 3050]] },
  }, null, 'day');
  check('energyDistModel bảo toàn không âm và tích phân JK BMS',
    jkDist.pv === 17.7 && jkDist.charge > 6.5 && jkDist.discharge > 5.5
    && jkDist.pvLoad >= 0 && jkDist.pvCharge >= 0 && jkDist.buyLoad >= 0 && jkDist.disLoad >= 0);

  const donutHtml = energyDistHtml(jkDist, 'donut');
  check('energyDistHtml donut đủ 2 vòng PV & tiêu thụ',
    donutHtml.includes('Sản lượng PV') && donutHtml.includes('Tiêu thụ nhà') && donutHtml.includes('ed-seg-arc'));
  const sankeyHtml = energyDistHtml(jkDist, 'sankey');
  check('energyDistHtml sankey đủ đường luồng',
    sankeyHtml.includes('ed-sankey') && sankeyHtml.includes('Mua vào') && sankeyHtml.includes('Tiêu thụ') && sankeyHtml.includes('Bán ra'));

  const ecoKg = energyEcoHtml(17.7);
  const ecoTon = energyEcoHtml(12600);
  check('energyEcoHtml kg và tấn',
    ecoKg.includes('17,6') && ecoKg.includes('kg') && ecoKg.includes('7,1')
    && ecoTon.includes('12,6') && ecoTon.includes('t'));

  // viewEnergy phải truyền &thing=36 khi trong nhà có đồng hồ mẫu cũ (id < 36) và đồng hồ RS485 thật (id = 36)
  elements.clear();
  $appEl.querySelector = () => null;
  $appEl.querySelectorAll = () => [];
  const legacyMeter = { id: 4, kind: 'energy_meter', name: 'Đồng hồ mẫu', room_id: 10, link: 'wifi', online: true, state: { power_w: 157 } };
  S.devices = [energyDev];
  S.things = [legacyMeter, solarThing, meterThing, batteryThing];
  S.energyRange = 'day';
  apiCalls.length = 0;
  await viewEnergy();
  const energyReq = apiCalls.find((c) => c.method === 'GET' && c.path.includes('/energy?'));
  check('viewEnergy truyền &thing=36 để bỏ qua đồng hồ ảo mẫu cũ',
    energyReq && energyReq.path.includes('range=day') && energyReq.path.includes('thing=36'));

  // ---------- 7. Chống chèn mã (XSS) ----------
  const xss = '"><img src=x>';
  const evilDev = { id: 'ixevil00000001', model: 'energy', name: xss, fw: xss, online: true, room_id: 10, reported: { rssi: -50, uptime: 120 } };
  const evilThing = { id: 88, kind: 'solar', name: xss, room_id: 10, via_device: 'ixevil00000001', link: 'rs485', online: true,
    config: { protocol: xss, model: xss, addr: 1 }, state: { pv_w: 100, today_kwh: 1 } };
  S.devices = [evilDev];
  S.things = [evilThing];
  const xHtml = boardControl(evilDev) + energyFlowHtml('ixevil00000001', { title: true }) + thingControl(evilThing)
    + rs485ConfigHtml('solar', 'modbus', { model: xss, addr: 1 }, 'xs') + energyHistoryHtml(hist) + donutHtml + sankeyHtml + ecoKg;
  check('không chèn được mã XSS qua fw/model/config/tên', !/<img/.test(xHtml) && xHtml.includes('&lt;img'));

  console.log(fails.length ? 'ĐỎ: ' + fails.join(' | ') : 'XANH | bo năng lượng, RS485, luồng năng lượng, JK BMS, XSS đều đạt');
  process.exitCode = fails.length ? 1 : 0;
}
testFlows();
`;
vm.runInThisContext(src);
