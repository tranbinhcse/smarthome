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

// "Bật", "Đóng", "25°C · Làm mát"… cho một lệnh đặt trạng thái thiết bị trong nhà.
function setText(set = {}) {
  const parts = [];
  if ('on' in set) parts.push(set.on ? 'Bật' : 'Tắt');
  if ('locked' in set) parts.push(set.locked ? 'Khoá' : 'Mở khoá');
  if ('open' in set) parts.push(set.open ? 'Mở' : 'Đóng');
  if ('position' in set) parts.push(num(set.position, 0) >= 100 ? 'Mở' : num(set.position, 0) <= 0 ? 'Đóng' : `Mở ${num(set.position)}%`);
  if ('temp' in set) parts.push(`${num(set.temp)}°C`);
  if ('mode' in set) parts.push((T_AC_MODES.find((m) => m[0] === set.mode) || [, set.mode])[1]);
  if ('brightness' in set) parts.push(`Sáng ${num(set.brightness)}%`);
  if ('volume' in set) parts.push(`Âm lượng ${num(set.volume)}%`);
  if ('speed' in set) parts.push(`Tốc độ ${set.speed}`);
  if ('source' in set) parts.push(SOURCES[set.source] || set.source);
  return parts.join(' · ') || 'Đặt trạng thái';
}

function stepText(st) {
  if (st.thing != null) return `${findThing(idNum(st.thing))?.name || 'Thiết bị đã xoá'}: ${setText(st.set)}`;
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

// Nhóm kịch bản (cloud: sinh_hoat, giai_tri, an_ninh, tiet_kiem, khac).
const SCENE_CATS = { sinh_hoat: 'Sinh hoạt', giai_tri: 'Giải trí', an_ninh: 'An ninh', tiet_kiem: 'Tiết kiệm', khac: 'Khác' };

// Tab "Kịch bản": thẻ gọn (biểu tượng, tên, số việc). Chạm thẻ để chạy; bút chì để sửa.
function scenesBody(scenes, cat) {
  const cats = [...new Set(scenes.map((sc) => sc.category).filter(Boolean))];
  const shown = cat ? scenes.filter((sc) => sc.category === cat) : scenes;
  return `${cats.length ? `<div class="hscroll">${[['', 'Tất cả']].concat(cats.map((c) => [c, SCENE_CATS[c] || c])).map(([c, l]) => `<button class="chip" aria-pressed="${(cat || '') === c}" data-scat="${esc(c)}">${esc(l)}</button>`).join('')}</div>` : ''}
  ${shown.length
    ? `<div class="scenes">${shown.map((sc) => `
      <div class="scene-card" data-run="${esc(sc.id)}" role="button" tabindex="0" aria-label="Chạy ${esc(sc.name)}">
        <span class="lead">${icon(sc.icon)}</span>
        ${can(MANAGE) ? `<button class="kebab" data-go="#/auto/scene/${esc(sc.id)}" aria-label="Sửa ${esc(sc.name)}">${I.edit}</button>` : ''}
        <h3>${esc(sc.name)}</h3><span class="tag">${sc.steps.length} việc</span>
        <span class="play">${I.play}</span>
      </div>`).join('')}</div>`
    : '<p class="empty">Chưa có kịch bản.</p>'}
  ${can(MANAGE) ? `<div class="actions"><button class="wide" data-go="#/auto/scene/new">${I.plus} Tạo kịch bản</button></div>` : ''}`;
}

function bindScenes(scenes, rerender) {
  $app.querySelectorAll('.scene-card[data-run]').forEach((card) => (card.onclick = (ev) => {
    if (ev.target.closest('.kebab')) return;
    runScene(scenes.find((x) => String(x.id) === card.dataset.run), null, card);
  }));
  $app.querySelectorAll('[data-scat]').forEach((b) => (b.onclick = () => { haptic('select'); rerender(b.dataset.scat); }));
}

// Chạy rồi chờ từng bo xác nhận; bước lỗi (bo mất kết nối…) không chặn bước khác.
async function runScene(sc, out, btn) {
  if (btn.classList.contains('running')) return;
  btn.disabled = true;
  btn.classList.remove('ok', 'err');
  btn.classList.add('running'); // vòng quay quanh biểu tượng tới khi các bo xác nhận
  btn.setAttribute('aria-busy', 'true');
  // Nền dâng từ dưới lên theo tỉ lệ việc đã xong (bước không cần chờ + bước bo đã xác nhận); góc thẻ hiện %.
  const prog = (p) => { btn.style.setProperty('--p', Math.max(0.06, Math.min(1, p)).toFixed(3)); btn.dataset.pct = `${Math.round(p * 100)}%`; };
  prog(0);
  haptic('medium');
  if (out) say(out, 'Đang chạy…');
  let fine = false;
  try {
    const r = await api('POST', `/v1/homes/${S.home.id}/scenes/${sc.id}/run`);
    if (r.status !== 200) return say(out, errOf(r), 'err');
    const res = r.body.results || [];
    const sent = res.filter((x) => x.command);
    let done = res.length - sent.length;
    const total = res.length || 1;
    prog(res.length ? done / total : 1);
    const acks = await Promise.all(sent.map((x) => waitAck(x.command).then((a) => { prog(++done / total); return a; })));
    const who = (x) => (x.thing != null ? findThing(idNum(x.thing))?.name || 'Thiết bị' : nameOf(x.device));
    const problems = res.filter((x) => x.error).map((x) => `${who(x)}: ${x.error}`)
      .concat(acks.flatMap((a, i) => (a && !a.ok ? [`${who(sent[i])}: ${ackErr(a.err)}`] : [])));
    const ok = acks.filter((a) => a?.ok).length + res.filter((x) => !x.command && !x.error).length;
    const waiting = acks.filter((a) => !a).length;
    fine = !problems.length;
    haptic(fine ? 'success' : 'error');
    say(out, problems.length ? `${sc.name}: ${problems.join('; ')}.` : `Đã chạy "${sc.name}"${waiting ? `, ${waiting} việc chưa được xác nhận` : ''}.`, problems.length ? 'err' : 'ok');
  } finally {
    btn.disabled = false;
    btn.classList.remove('running');
    btn.removeAttribute('aria-busy');
    btn.classList.add(fine ? 'ok' : 'err'); // xong: loé màu nhấn; lỗi: viền đỏ
    setTimeout(() => { btn.classList.remove('ok', 'err'); btn.style.removeProperty('--p'); delete btn.dataset.pct; }, 1400);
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
  await Promise.all(S.devices.filter(hasAir).map((d) => fetchIr(d.id)));
  const draft = { name: base.name, icon: base.icon || 'home', category: base.category, steps: base.steps.map((st) => JSON.parse(JSON.stringify(st))) };
  const targets = ctlThings().map((t) => [`t:${t.id}`, t.name]).concat(S.devices.filter(hasAir).map((d) => [`d:${d.id}`, `${devName(d)} (bộ điều khiển)`]));
  const targetOf = (st) => (st.thing != null ? `t:${st.thing}` : `d:${st.device}`);
  const thingStep = (t) => ({ thing: t.id, set: JSON.parse(setOptions(t)[0][0]) });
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
      <div class="panel"><label for="scat">Nhóm</label><select id="scat">${opt('', 'Không nhóm', draft.category || '')}${Object.entries(SCENE_CATS).map(([k, l]) => opt(k, l, draft.category)).join('')}</select></div>
      <h2>Các việc</h2>
      ${draft.steps.length ? '' : '<p class="small muted">Chưa có việc nào.</p>'}
      ${draft.steps.map((st, i) => {
        const t = st.thing != null ? findThing(idNum(st.thing)) : null;
        const opts = st.thing != null ? setOptions(t) : [];
        const cur = JSON.stringify(st.set || {});
        return `
      <div class="panel step">
        <div class="row between"><select data-target="${i}" aria-label="Thiết bị">${targets.map(([v, l]) => opt(v, l, targetOf(st))).concat(t || st.thing == null ? [] : [opt(targetOf(st), 'Thiết bị đã xoá', targetOf(st))]).join('')}</select>
          <button type="button" class="link danger" data-del="${i}" aria-label="Bỏ việc ${i + 1}">${I.trash}</button></div>
        ${st.thing != null
          ? `<select data-set="${i}" aria-label="Việc">${opts.map(([v, l]) => opt(v, l, cur)).join('')}${opts.some(([v]) => v === cur) ? '' : opt(cur, setText(st.set), cur)}</select>`
          : `<select data-do="${i}" aria-label="Việc">${actionsFor(findDev(st.device)).map(([k, l]) => opt(k, l, st.do)).join('')}</select><div style="margin-top:8px">${argControl(st, i)}</div>`}
      </div>`;
      }).join('')}
      ${targets.length ? `<button type="button" id="addstep">${I.plus} Thêm việc</button>` : '<p class="small muted">Nhà chưa có thiết bị để thêm việc.</p>'}
      <div class="actions row"><button class="primary">Lưu kịch bản</button>${id === 'new' ? '' : '<button type="button" class="danger" id="sdel">Xoá kịch bản</button>'}</div>
    </form>`;
    const $ = (q) => $app.querySelector(q);
    $('#sname').oninput = (e) => (draft.name = e.target.value);
    $app.querySelectorAll('[data-icon]').forEach((b) => (b.onclick = () => { draft.icon = b.dataset.icon; render(); }));
    $app.querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => { draft.steps.splice(Number(b.dataset.del), 1); render(); }));
    $('#scat').onchange = (e) => (draft.category = e.target.value || null);
    $app.querySelectorAll('[data-target]').forEach((sel) => (sel.onchange = () => {
      const i = Number(sel.dataset.target);
      const [kind, ref] = [sel.value.slice(0, 1), sel.value.slice(2)];
      if (kind === 't') draft.steps[i] = thingStep(findThing(Number(ref)));
      else draft.steps[i] = { device: ref, do: 'ac', args: defaultArgs('ac', ref) };
      render();
    }));
    $app.querySelectorAll('[data-set]').forEach((sel) => (sel.onchange = () => (draft.steps[sel.dataset.set].set = JSON.parse(sel.value))));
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
      const t = ctlThings()[0];
      draft.steps.push(t ? thingStep(t) : { device: S.devices[0].id, do: 'ac', args: defaultArgs('ac', S.devices[0].id) });
      render();
    };
    $('#scene').onsubmit = async (ev) => {
      ev.preventDefault();
      if (!draft.steps.length) return toast('Kịch bản cần ít nhất một việc.');
      if (draft.steps.some((st) => st.do === 'ir_send' && !st.args.pronto)) return toast('Có việc phát hồng ngoại chưa chọn mã.');
      const body = { name: draft.name.trim(), icon: draft.icon, ...(draft.category ? { category: draft.category } : {}),
        steps: draft.steps.map((st) => (st.thing != null ? { thing: st.thing, set: st.set } : { device: st.device, do: st.do, args: st.args })) };
      const r = id === 'new' ? await api('POST', `/v1/homes/${h.id}/scenes`, body) : await api('PATCH', `/v1/homes/${h.id}/scenes/${id}`, body);
      if (![200, 201, 204].includes(r.status)) return toast(r.status === 403 ? 'Khách và thợ lắp không đặt khoá cửa, cổng, cửa cuốn vào kịch bản.' : errOf(r));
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
