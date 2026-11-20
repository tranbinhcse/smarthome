// ---------- Trợ lý iNIX (AI) ----------
// Máy chủ có `POST /v1/homes/{home}/assistant {text, history}` → {reply, actions?} (đề xuất, ghi chú chung §10) thì dùng
// trợ lý của máy chủ (mô hình AI). Chưa có (404/405): app tự hiểu các câu lệnh thường gặp ngay trên máy (parseAsk).

// Bỏ dấu, chữ thường, chỉ còn chữ/số/khoảng trắng: "Tắt đèn Phòng khách!" → "tat den phong khach".
const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd')
  .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const has = (text, word) => ` ${text} `.includes(` ${word} `);

// Từ chỉ loại thiết bị (đã bỏ dấu) → các kind; xét theo thứ tự (cụm dài trước cụm ngắn).
const AI_TYPES = [
  ['cong tac', ['switch'], 'công tắc'], ['cua cuon', ['rolling_door'], 'cửa cuốn'], ['may lanh', ['ac'], 'máy lạnh'], ['dieu hoa', ['ac'], 'máy lạnh'],
  ['may loc', ['air_purifier'], 'máy lọc không khí'], ['binh nong lanh', ['water_heater'], 'bình nóng lạnh'], ['nong lanh', ['water_heater'], 'bình nóng lạnh'],
  ['may bom', ['pump'], 'máy bơm'], ['o cam', ['plug'], 'ổ cắm'], ['khoa cua', ['door_lock'], 'khoá cửa'], ['tivi', ['tv'], 'TV'], ['tv', ['tv'], 'TV'],
  ['den', ['light', 'dimmer', 'rgb'], 'đèn'], ['quat', ['fan'], 'quạt'], ['rem', ['curtain'], 'rèm'], ['loa', ['speaker'], 'loa'],
  ['van', ['valve'], 'van nước'], ['cong', ['gate'], 'cổng'], ['camera', ['camera'], 'camera'],
];
const AI_ALL = ['tat ca', 'het', 'toan bo', 'moi', 'ca nha'];

// Hiểu một câu: trả {kind, …} thuần dữ liệu (dễ kiểm), chưa gửi lệnh nào.
// ctx = {things, rooms, scenes}: things {id, name, kind, room_id, state}, rooms {id, name}, scenes {id, name}.
function parseAsk(raw, ctx) {
  const text = fold(raw);
  if (!text) return { kind: 'none' };
  const byLen = (a, b) => b.n.length - a.n.length;
  const room = ctx.rooms.map((r) => ({ r, n: fold(r.name) })).filter((x) => x.n && has(text, x.n)).sort(byLen)[0]?.r || null;
  const named = ctx.things.map((t) => ({ t, n: fold(t.name) })).filter((x) => x.n && has(text, x.n)).sort(byLen);
  const type = AI_TYPES.find(([w]) => has(text, w));
  const all = AI_ALL.some((w) => has(text, w));
  const deg = /\b(\d{2}) ?(do|c)\b/.exec(text);
  const on = /^(bat|mo|bam bat)\b/.test(text) || has(text, 'bat') || (has(text, 'mo') && !has(text, 'mo khoa'));
  const off = /^(tat|dong)\b/.test(text) || has(text, 'tat') || has(text, 'dong');
  const scene = ctx.scenes.map((s) => ({ s, n: fold(s.name) })).filter((x) => x.n && has(text, x.n)).sort(byLen)[0]?.s || null;

  // Hỏi số đo: nhiệt độ, độ ẩm, không khí (của phòng nếu nhắc tên phòng).
  if (/\b(nhiet do|bao nhieu do|nong khong|lanh khong)\b/.test(text) && !deg) return { kind: 'ask', what: 'temp', room };
  if (has(text, 'do am')) return { kind: 'ask', what: 'humidity', room };
  if (/\b(khong khi|co2|bui|pm2 5|pm25)\b/.test(text)) return { kind: 'ask', what: 'air', room };
  // Hỏi đang bật gì.
  if (/\b(dang bat|dang mo|con bat|quen tat|nao dang)\b/.test(text)) return { kind: 'status', room, kinds: type?.[1] || null };
  // Kịch bản: nói rõ "chạy/kịch bản/chế độ", hoặc cả câu đúng tên kịch bản.
  if (scene && (/\b(chay|kich ban|che do|kich hoat)\b/.test(text) || text === fold(scene.name))) return { kind: 'scene', scene };

  // Bật/tắt, mở/đóng, đặt nhiệt độ: tên thiết bị cụ thể trước, không thì theo loại (+ phòng, + "tất cả").
  let targets = [];
  if (named.length) targets = named.filter((x) => x.n === named[0].n).map((x) => x.t);
  else if (type) targets = ctx.things.filter((t) => type[1].includes(t.kind) && (!room || t.room_id === room.id));
  else if (room && (all || on || off)) targets = ctx.things.filter((t) => t.room_id === room.id && KINDS[t.kind]?.on);
  // Nói rõ loại/phòng mà không có thiết bị nào: báo không có (không đoán sang kịch bản trùng chữ như "ngủ").
  if (!targets.length) return type || named.length ? { kind: 'empty', type, room } : scene && !room ? { kind: 'scene', scene } : { kind: 'unknown' };
  if (!named.length && !all && !room && targets.length > 1 && !type) return { kind: 'unknown' };
  if (deg && targets.some((t) => t.kind === 'ac')) {
    const temp = Math.max(16, Math.min(30, Number(deg[1])));
    return { kind: 'set', targets: targets.filter((t) => t.kind === 'ac'), patch: { on: true, temp }, label: `${temp}°C`, room, type };
  }
  if (has(text, 'mo khoa')) return { kind: 'set', targets: targets.filter((t) => t.kind === 'door_lock'), patch: { locked: false }, label: 'mở khoá', room, type };
  if (/^khoa\b/.test(text)) return { kind: 'set', targets: targets.filter((t) => t.kind === 'door_lock'), patch: { locked: true }, label: 'khoá', room, type };
  if (!on && !off) return { kind: 'unknown' };
  const want = off && !/^(bat|mo)\b/.test(text) ? false : on;
  return { kind: 'set', targets, on: want, room, type };
}
// Trạng thái cần đặt cho bật/tắt theo loại (rèm, cổng, cửa cuốn là mở/đóng).
function onPatch(t, on) {
  if (t.kind === 'curtain') return { position: on ? 100 : 0 };
  if (t.kind === 'gate' || t.kind === 'rolling_door') return { open: on };
  return { on };
}

// Làm theo kết quả parseAsk, trả câu trả lời.
async function runAsk(p) {
  const where = (r) => (r ? ` ở ${r.name}` : '');
  if (p.kind === 'ask') {
    const env = envOf(p.room ? S.devices.filter((d) => d.room_id === p.room.id) : S.devices);
    if (p.what === 'temp') return env.nhiet_do == null ? `Chưa có số đo nhiệt độ${where(p.room)}.` : `Nhiệt độ${where(p.room) || ' trong nhà'} là ${deg(env.nhiet_do)}${S.weather?.temp != null && !p.room ? `, ngoài trời ${deg(S.weather.temp)}` : ''}.`;
    if (p.what === 'humidity') return env.do_am == null ? `Chưa có số đo độ ẩm${where(p.room)}.` : `Độ ẩm${where(p.room) || ' trong nhà'} là ${nf.format(Math.round(env.do_am))}%.`;
    const lv = airLevel(env);
    return lv ? `Không khí${where(p.room) || ' trong nhà'}: ${AIR[lv].replace('Không khí ', '')}${env.co2 != null ? `, CO₂ ${nf.format(Math.round(env.co2))} ppm` : ''}${env.pm25 != null ? `, bụi mịn PM2.5 ${nf.format(Math.round(env.pm25))} µg/m³` : ''}.` : `Chưa có số đo không khí${where(p.room)}.`;
  }
  if (p.kind === 'status') {
    const list = (S.things || []).filter((t) => isOn(t) && KINDS[t.kind]?.on && (!p.room || t.room_id === p.room.id) && (!p.kinds || p.kinds.includes(t.kind)));
    return list.length ? `Đang bật ${list.length} thiết bị${where(p.room)}: ${list.slice(0, 8).map((t) => t.name).join(', ')}${list.length > 8 ? '…' : '.'}` : `Không có thiết bị nào đang bật${where(p.room)}.`;
  }
  if (p.kind === 'empty') return `Không có ${p.type?.[2] || 'thiết bị'} nào${where(p.room)}.`;
  if (p.kind === 'scene') {
    const r = await api('POST', `/v1/homes/${S.home.id}/scenes/${p.scene.id}/run`).catch(() => null);
    return r?.status === 200 ? `Đã chạy kịch bản "${p.scene.name}".` : `Chưa chạy được kịch bản "${p.scene.name}"${r ? `: ${errOf(r)}` : ''}.`;
  }
  if (p.kind === 'set') {
    const ts = p.targets.filter((t) => t.online !== false && mayControl(t));
    if (!ts.length) return 'Các thiết bị đó đang mất kết nối hoặc bạn không có quyền điều khiển.';
    for (const t of ts) await setThing(t, p.patch || onPatch(t, p.on));
    const what = p.patch?.temp ? `Đã đặt ${ts.length > 1 ? `${ts.length} máy lạnh` : ts[0].name} ${p.label}` : p.patch
      ? `Đã ${p.label} ${ts.map((t) => t.name).join(', ')}` : `Đã ${p.on ? 'bật' : 'tắt'} ${ts.length > 1 ? `${ts.length} ${p.type?.[2] || 'thiết bị'}` : ts[0].name}`;
    return `${what}${where(p.room)}.${ts.length > 1 && ts.length <= 6 ? ` (${ts.map((t) => t.name).join(', ')})` : ''}`;
  }
  return 'Mình chưa hiểu câu này. Bạn thử: "tắt hết đèn", "bật máy lạnh phòng ngủ 26 độ", "nhiệt độ phòng khách", "chạy kịch bản Về nhà".';
}

// Gửi một câu: trợ lý máy chủ trước, không có thì hiểu trên máy.
async function askAI(text) {
  const history = S.chat.slice(-8).map((m) => ({ role: m.me ? 'user' : 'assistant', text: m.text }));
  if (S.aiServer !== false) {
    const r = await api('POST', `/v1/homes/${S.home.id}/assistant`, { text, history }).catch(() => null);
    if (r?.status === 200 && typeof r.body?.reply === 'string') { S.aiServer = true; return r.body.reply.slice(0, 2000); }
    // 404/405: máy chủ chưa có trợ lý (thôi hỏi); 503 chưa có khoá AI, 429 hỏi quá nhiều, mất mạng: lần này hiểu lệnh trên máy.
    if (unsupported(r)) S.aiServer = false;
    else if (r && ![503, 429].includes(r.status)) return errOf(r);
  }
  const scenes = await Promise.resolve(S.scenes || loadScenes()).catch(() => []);
  return runAsk(parseAsk(text, { things: S.things || [], rooms: S.home.rooms, scenes }));
}

function aiSuggestions() {
  const room = S.home.rooms[0]?.name, ac = (S.things || []).find((t) => t.kind === 'ac');
  const sc = (S.scenes || [])[0]?.name;
  return ['Tắt hết đèn', 'Thiết bị nào đang bật?', room && `Nhiệt độ ${room}`, ac && `Bật ${ac.name} 26 độ`, sc && `Chạy kịch bản ${sc}`, 'Không khí trong nhà thế nào?'].filter(Boolean);
}
const bubble = (m) => `<div class="msg ${m.me ? 'me' : 'ai'}">${m.me ? '' : `<span class="ai-ic">${I.spark}</span>`}<p>${esc(m.text)}</p></div>`;

function viewAI() {
  $app.innerHTML = `${bar('Trợ lý iNIX', true, '', S.aiServer === false ? 'Hiểu lệnh cơ bản ngay trên máy' : 'Điều khiển nhà bằng lời')}
  <div class="chat" id="chat" aria-live="polite">${S.chat.length ? S.chat.map(bubble).join('')
    : `<div class="ai-hello"><span class="ai-ic big">${I.spark}</span><h2>Bạn cần gì?</h2><p class="muted">Nhắn như nói chuyện, hoặc bấm mic trên bàn phím để nói.</p></div>`}</div>
  <div class="hscroll ai-sug">${aiSuggestions().map((s) => `<button class="chip" data-say="${esc(s)}">${esc(s)}</button>`).join('')}</div>
  <form class="ai-ask" id="aif"><input id="aiq" placeholder="Ví dụ: tắt đèn phòng khách" enterkeyhint="send" autocomplete="off" aria-label="Câu hỏi cho trợ lý">
    <button class="primary" aria-label="Gửi">${I.send}</button></form>`;
  const chat = document.getElementById('chat');
  const send = async (text) => {
    text = text.trim().slice(0, 500);
    if (!text) return;
    if (!S.chat.length) chat.innerHTML = '';
    S.chat.push({ me: true, text });
    chat.insertAdjacentHTML('beforeend', `${bubble({ me: true, text })}<div class="msg ai typing"><span class="ai-ic">${I.spark}</span><p><i></i><i></i><i></i></p></div>`);
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
    haptic('light');
    const reply = await askAI(text).catch((e) => msgOf(e));
    S.chat.push({ me: false, text: reply });
    if (!chat.isConnected) return;
    chat.querySelector('.typing')?.remove();
    chat.insertAdjacentHTML('beforeend', bubble({ me: false, text: reply }));
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  };
  document.getElementById('aif').onsubmit = (e) => { e.preventDefault(); const q = document.getElementById('aiq'); send(q.value); q.value = ''; };
  $app.querySelectorAll('[data-say]').forEach((b) => (b.onclick = () => send(b.dataset.say)));
}
