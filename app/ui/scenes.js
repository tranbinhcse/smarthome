// Kịch bản: một nút gửi nhiều lệnh tới các bo trong nhà (cloud/README.md: …/scenes, …/scenes/{scene}/run).
// Mọi thành viên chạy được; chủ nhà, quản trị, thợ lắp tạo/sửa/xoá.

const SCENE_ICONS = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  door: '<path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M3 21h18M14 12h.01"/>',
  snow: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7"/>',
  tv: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 21h8M9 3l3 3 3-3"/>',
  film: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M7 4v16M17 4v16M2 9h5M2 15h5M17 9h5M17 15h5"/>',
  leaf: '<path d="M11 20A7 7 0 0 1 4 13c0-6 6-10 16-10 0 10-4 16-9 17zM4 21c3-6 7-9 11-11"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
};
const icon = (name) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${SCENE_ICONS[name] || SCENE_ICONS.home}</svg>`;

// Mã hồng ngoại của một bo, nạp một lần (không vẽ lại trang).
async function fetchIr(id) {
  if (S.ir[id]) return S.ir[id];
  const r = await api('GET', `/v1/homes/${S.home.id}/devices/${encodeURIComponent(id)}/ir-codes`).catch(() => null);
  return (S.ir[id] = r?.status === 200 ? r.body.codes || [] : []);
}

const irName = (device, pronto) => (S.ir[device] || []).find((c) => c.pronto === pronto)?.name || 'mã đã gỡ';
const nameOf = (device) => (findDev(device) ? devName(findDev(device)) : 'Thiết bị đã gỡ');

function stepText(st) {
  const a = st.args || {};
  const what = {
    ac: () => `Máy lạnh: ${acLabel(a.code)}`,
    buzzer: () => (a.on ? `Còi kêu ${a.seconds || 5} giây` : 'Tắt còi'),
    volume: () => `Âm lượng ${a.level}%`,
    ir_send: () => `Hồng ngoại: ${irName(st.device, a.pronto)}`,
  }[st.do];
  return `${nameOf(st.device)} · ${what ? what() : st.do}`;
}

async function loadScenes() {
  const r = await api('GET', `/v1/homes/${S.home.id}/scenes`);
  if (r.status !== 200) throw new Error(errOf(r));
  S.scenes = r.body.scenes || [];
  const irDevices = new Set(S.scenes.flatMap((sc) => sc.steps.filter((st) => st.do === 'ir_send').map((st) => st.device)));
  await Promise.all([...irDevices].map(fetchIr));
  return S.scenes;
}

// Nhóm kịch bản (máy chủ gửi `category` khi có; đề nghị mục 1).
const SCENE_CATS = { sinh_hoat: 'Sinh hoạt', giai_tri: 'Giải trí', an_ninh: 'An ninh', tiet_kiem: 'Tiết kiệm' };

// Phần thân tab "Kịch bản" trong màn Tự động.
function scenesBody(scenes, cat) {
  const cats = [...new Set(scenes.map((sc) => sc.category).filter(Boolean))];
  const shown = cat ? scenes.filter((sc) => sc.category === cat) : scenes;
  return `${cats.length ? `<div class="hscroll">${[['', 'Tất cả']].concat(cats.map((c) => [c, SCENE_CATS[c] || c])).map(([c, l]) => `<button class="chip" aria-pressed="${(cat || '') === c}" data-scat="${esc(c)}">${esc(l)}</button>`).join('')}</div>` : ''}
  ${shown.length
    ? `<div class="grid">${shown.map((sc) => `
      <div class="panel scene">
        <div class="head"><span class="lead">${icon(sc.icon)}</span><h3>${esc(sc.name)}</h3>${can(MANAGE) ? `<button class="iconbtn" data-go="#/auto/scene/${esc(sc.id)}" aria-label="Sửa ${esc(sc.name)}">${I.edit}</button>` : ''}</div>
        <ul>${sc.steps.slice(0, 4).map((st) => `<li>${esc(stepText(st))}</li>`).join('')}${sc.steps.length > 4 ? `<li>và ${sc.steps.length - 4} bước nữa</li>` : ''}</ul>
        <button class="soft wide" data-run="${esc(sc.id)}">${I.play} Chạy</button>
        <div class="result" data-result></div>
      </div>`).join('')}</div>`
    : `<p class="empty">Chưa có kịch bản. Một kịch bản gửi nhiều lệnh cùng lúc, ví dụ "Đi ngủ": tắt máy lạnh phòng khách, đặt phòng ngủ 27°C.</p>`}
  ${can(MANAGE) ? `<div class="actions"><button class="primary wide" data-go="#/auto/scene/new">${I.plus} Tạo kịch bản</button></div>` : ''}`;
}

function bindScenes(scenes, rerender) {
  $app.querySelectorAll('[data-run]').forEach((b) => (b.onclick = () => {
    const sc = scenes.find((x) => String(x.id) === b.dataset.run);
    runScene(sc, b.closest('.panel').querySelector('[data-result]'), b);
  }));
  $app.querySelectorAll('[data-scat]').forEach((b) => (b.onclick = () => { haptic('select'); rerender(b.dataset.scat); }));
}

// Chạy rồi chờ từng bo xác nhận; bước lỗi (bo mất kết nối…) không chặn bước khác.
async function runScene(sc, out, btn) {
  btn.disabled = true;
  haptic('medium');
  say(out, 'Đang chạy…');
  try {
    const r = await api('POST', `/v1/homes/${S.home.id}/scenes/${sc.id}/run`);
    if (r.status !== 200) return say(out, errOf(r), 'err');
    const res = r.body.results || [];
    const sent = res.filter((x) => x.command);
    const acks = await Promise.all(sent.map((x) => waitAck(x.command)));
    const problems = res.filter((x) => x.error).map((x) => `${nameOf(x.device)}: ${x.error}`)
      .concat(acks.flatMap((a, i) => (a && !a.ok ? [`${nameOf(sent[i].device)}: ${ackErr(a.err)}`] : [])));
    const ok = acks.filter((a) => a?.ok).length;
    const waiting = acks.filter((a) => !a).length;
    haptic(problems.length ? 'error' : 'success');
    say(out, `Xong ${ok}/${res.length} bước.${waiting ? ` ${waiting} bước chưa được xác nhận.` : ''}${problems.length ? ` ${problems.join('; ')}.` : ''}`, problems.length ? 'err' : 'ok');
  } finally {
    btn.disabled = false;
  }
}

// ---------- tạo / sửa ----------

// Lệnh một bo làm được: còi và hồng ngoại có ở mọi bo, âm lượng chỉ ở bo đầy đủ.
function actionsFor(d) {
  const list = [['ac', 'Máy lạnh'], ['buzzer', 'Còi'], ['ir_send', 'Phát mã hồng ngoại']];
  if (d?.model === 'full') list.push(['volume', 'Âm lượng loa']);
  return list;
}

function defaultArgs(action, device) {
  return {
    ac: { code: 'on' },
    buzzer: { on: true, seconds: 5 },
    volume: { level: 50 },
    ir_send: { pronto: (S.ir[device] || [])[0]?.pronto || '' },
  }[action] || {};
}

async function viewSceneEdit(id) {
  const h = S.home;
  if (!can(MANAGE)) return nav('#/auto', { replace: true });
  if (!S.scenes) await loadScenes();
  const base = id === 'new' ? { name: '', icon: 'home', steps: [] } : S.scenes.find((x) => String(x.id) === id);
  if (!base) return nav('#/auto', { replace: true });
  await Promise.all(S.devices.map((d) => fetchIr(d.id)));
  const draft = { name: base.name, icon: base.icon || 'home', category: base.category, steps: base.steps.map((st) => ({ ...st, args: { ...st.args } })) };
  const opt = (v, label, cur) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(label)}</option>`;

  function argControl(st, i) {
    const a = st.args;
    if (st.do === 'ac') return `<select data-arg="${i}" data-key="code" aria-label="Lệnh máy lạnh">${AC_CODES.map(([c, l]) => opt(c, l, a.code)).join('')}</select>`;
    if (st.do === 'buzzer') return `<select data-arg="${i}" data-key="on" aria-label="Còi">${opt('1', 'Kêu 5 giây', a.on ? '1' : '0')}${opt('0', 'Tắt', a.on ? '1' : '0')}</select>`;
    if (st.do === 'volume') return `<input type="number" min="0" max="100" data-arg="${i}" data-key="level" value="${esc(a.level)}" aria-label="Âm lượng (%)">`;
    const codes = S.ir[st.device] || [];
    return codes.length
      ? `<select data-arg="${i}" data-key="pronto" aria-label="Mã hồng ngoại">${codes.map((c) => opt(c.pronto, c.name, a.pronto)).join('')}</select>`
      : '<p class="small muted">Thiết bị này chưa có mã hồng ngoại đã lưu.</p>';
  }

  function render() {
    $app.innerHTML = `
    ${bar(id === 'new' ? 'Tạo kịch bản' : 'Sửa kịch bản', true)}
    <form id="scene" class="stack">
      <div class="panel">
        <label for="sname">Tên</label><input id="sname" required maxlength="64" placeholder="Ví dụ: Đi ngủ" value="${esc(draft.name)}">
        <label>Biểu tượng</label>
        <div class="chips">${Object.keys(SCENE_ICONS).map((k) => `<button type="button" class="iconpick" data-icon="${k}" aria-pressed="${k === draft.icon}" aria-label="${k}">${icon(k)}</button>`).join('')}</div>
      </div>
      <h2>Các bước</h2>
      ${draft.steps.length ? '' : '<p class="small muted">Chưa có bước nào.</p>'}
      ${draft.steps.map((st, i) => `
      <div class="panel step">
        <div class="row"><span class="tag">Bước ${i + 1}</span><button type="button" class="link danger" data-del="${i}">Bỏ bước</button></div>
        <label>Thiết bị</label><select data-dev="${i}">${S.devices.map((d) => opt(d.id, devName(d), st.device)).join('')}</select>
        <label>Việc</label><select data-do="${i}">${actionsFor(findDev(st.device)).map(([k, l]) => opt(k, l, st.do)).join('')}</select>
        <div style="margin-top:8px">${argControl(st, i)}</div>
      </div>`).join('')}
      ${S.devices.length ? '<button type="button" id="addstep">Thêm bước</button>' : '<p class="small muted">Nhà chưa có thiết bị để thêm bước.</p>'}
      <div class="actions row"><button class="primary">Lưu kịch bản</button>${id === 'new' ? '' : '<button type="button" class="danger" id="sdel">Xoá kịch bản</button>'}</div>
    </form>`;
    const $ = (q) => $app.querySelector(q);
    $('#sname').oninput = (e) => (draft.name = e.target.value);
    $app.querySelectorAll('[data-icon]').forEach((b) => (b.onclick = () => { draft.icon = b.dataset.icon; render(); }));
    $app.querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => { draft.steps.splice(Number(b.dataset.del), 1); render(); }));
    $app.querySelectorAll('[data-dev]').forEach((sel) => (sel.onchange = () => {
      const st = draft.steps[sel.dataset.dev];
      st.device = sel.value;
      if (!actionsFor(findDev(st.device)).some(([k]) => k === st.do)) st.do = 'ac';
      st.args = defaultArgs(st.do, st.device);
      render();
    }));
    $app.querySelectorAll('[data-do]').forEach((sel) => (sel.onchange = () => {
      const st = draft.steps[sel.dataset.do];
      st.do = sel.value;
      st.args = defaultArgs(st.do, st.device);
      render();
    }));
    $app.querySelectorAll('[data-arg]').forEach((el) => (el.onchange = () => {
      const st = draft.steps[el.dataset.arg];
      const k = el.dataset.key;
      if (k === 'on') st.args = el.value === '1' ? { on: true, seconds: 5 } : { on: false };
      else if (k === 'level') st.args = { level: Math.min(100, Math.max(0, Number(el.value) || 0)) };
      else st.args = { [k]: el.value };
    }));
    const add = $('#addstep');
    if (add) add.onclick = () => {
      const dev = S.devices[0].id;
      draft.steps.push({ device: dev, do: 'ac', args: defaultArgs('ac', dev) });
      render();
    };
    $('#scene').onsubmit = async (ev) => {
      ev.preventDefault();
      if (!draft.steps.length) return toast('Kịch bản cần ít nhất một bước.');
      if (draft.steps.some((st) => st.do === 'ir_send' && !st.args.pronto)) return toast('Có bước phát hồng ngoại chưa chọn mã.');
      const body = { name: draft.name.trim(), icon: draft.icon, ...(draft.category ? { category: draft.category } : {}), steps: draft.steps.map(({ device, do: action, args }) => ({ device, do: action, args })) };
      const r = id === 'new' ? await api('POST', `/v1/homes/${h.id}/scenes`, body) : await api('PATCH', `/v1/homes/${h.id}/scenes/${id}`, body);
      if (![201, 204].includes(r.status)) return toast(errOf(r));
      S.scenes = null;
      toast('Đã lưu kịch bản.');
      haptic('success');
      back();
    };
    const del = $('#sdel');
    if (del) del.onclick = async () => {
      if (!(await ask(`Xoá kịch bản "${base.name}"?`, { ok: 'Xoá' }))) return;
      const r = await api('DELETE', `/v1/homes/${h.id}/scenes/${id}`);
      if (r.status !== 204) return toast(errOf(r));
      S.scenes = null;
      toast('Đã xoá kịch bản.');
      haptic('success');
      back();
    };
  }
  render();
}
