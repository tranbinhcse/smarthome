// ---------- nhạc theo phòng ----------
// Hợp đồng đề xuất cho máy chủ (ghi chú chung §9): GET …/music → {zones}, POST …/music/{room} {do, level?, position_s?},
// GET …/music/{room}/art (ảnh bìa, lõi đổi thành data:), SSE {type:"music", zone}. Một vùng = một phòng có loa.
// S.music: null chưa tải, {zones} từ máy chủ, hoặc {local:true} khi máy chủ chưa có API nhạc: mỗi phòng có loa (thiết bị loại
// speaker) là một vùng, phát/tạm dừng và âm lượng gửi qua API thiết bị (không có tên bài, không chuyển bài).

const M_STATES = ['playing', 'paused', 'stopped'];
const M_SOURCES = { library: 'Thư viện nhạc', spotify: 'Spotify', radio: 'Radio', bluetooth: 'Bluetooth' };
const mstr = (v) => (typeof v === 'string' ? v.slice(0, 200) : '');
function cleanZone(z) {
  const room = idNum(z?.room_id);
  if (room == null) return null;
  const t = z.track && typeof z.track === 'object' ? z.track : null;
  return {
    room, state: M_STATES.includes(z.state) ? z.state : 'stopped',
    volume: Math.max(0, Math.min(100, Math.round(num(z.volume, 0)))),
    source: mstr(z.source),
    track: t && { id: mstr(String(t.id ?? '')), title: mstr(t.title), artist: mstr(t.artist), album: mstr(t.album), duration: num(t.duration_s), art: t.has_art === true },
    position: num(z.position_s, 0), at: num(z.at, Date.now() / 1000),
  };
}
function localZones() {
  const seen = new Set();
  return (S.things || []).filter((t) => t.kind === 'speaker' && t.room_id != null && !seen.has(t.room_id) && seen.add(t.room_id)).map((t) => ({
    room: t.room_id, thing: t.id, local: true, state: t.online === false ? 'stopped' : isOn(t) ? 'playing' : 'paused',
    volume: Math.max(0, Math.min(100, Math.round(num(t.state?.volume, 0)))), source: mstr(t.state?.source),
    track: { id: `t${t.id}`, title: t.name, artist: SOURCES[t.state?.source] || '', album: '', duration: null, art: false }, position: 0, at: Date.now() / 1000,
  }));
}
async function loadMusic() {
  if (!S.home) return S.music;
  const r = await api('GET', `/v1/homes/${S.home.id}/music`).catch(() => null);
  // Getter: luôn tính lại từ trạng thái loa hiện tại (sự kiện thiết bị cập nhật S.things).
  if (unsupported(r)) return (S.music = { local: true, get zones() { return localZones(); } });
  if (r.status === 200) S.music = { zones: (Array.isArray(r.body?.zones) ? r.body.zones : []).map(cleanZone).filter(Boolean) };
  return S.music;
}
const zoneOf = (room) => (S.music?.zones || []).find((z) => z.room === room);
// Vị trí đang phát (giây): máy chủ gửi vị trí lúc `at`, app tự cộng thời gian đã trôi khi đang phát.
function mpos(z) {
  const p = z.state === 'playing' ? z.position + (Date.now() / 1000 - z.at) : z.position;
  return Math.max(0, z.track?.duration ? Math.min(p, z.track.duration) : p);
}
const mtime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const mfrac = (z) => (z.track?.duration ? Math.min(100, (mpos(z) / z.track.duration) * 100) : 0);
const playBtn = (z, cls = 'mbtn') => `<button class="${cls}" data-mdo="${z.state === 'playing' ? 'pause' : 'play'}" data-mroom="${z.room}" aria-label="${z.state === 'playing' ? 'Tạm dừng' : 'Phát'} ${esc(roomName(z.room))}">${I[z.state === 'playing' ? 'pause' : 'play']}</button>`;

// Thẻ nhạc trong trang (Trang chủ, chi tiết phòng, bộ điều khiển): bìa, tên bài, phòng, nút, thanh tiến độ.
function musicCard(z, others = []) {
  const t = z.track;
  return `<div class="mcard ${z.state}" data-mopen="${z.room}">
    <span class="mart" data-art="${z.room}">${I.music}${z.state === 'playing' ? '<i class="eq"><i></i><i></i><i></i></i>' : ''}</span>
    <span class="mtxt"><b>${esc(t?.title || 'Chưa phát nhạc')}</b><span>${esc([t?.artist, roomName(z.room)].filter(Boolean).join(' · '))}</span></span>
    ${z.local ? '' : `<button class="mbtn" data-mdo="prev" data-mroom="${z.room}" aria-label="Bài trước">${I.prev}</button>`}${playBtn(z, 'mbtn mmain')}
    ${z.local ? '' : `<button class="mbtn" data-mdo="next" data-mroom="${z.room}" aria-label="Bài tiếp">${I.next}</button>`}
    <i class="mbar"><i data-mprog="${z.room}" style="width:${mfrac(z).toFixed(1)}%"></i></i>
  </div>${others.length ? `<div class="hscroll mothers">${others.map((o) => `<button class="chip" data-mopen="${o.room}">${I.music}${esc(roomName(o.room))}</button>`).join('')}</div>` : ''}`;
}
// Trang chủ (room = null): phòng đang phát trước, kèm chip các phòng khác đang phát. Chi tiết phòng: đúng phòng đó.
function musicSlot(room) {
  const zones = S.music?.zones || [];
  if (room != null) { const z = zoneOf(room); return z ? musicCard(z) : ''; }
  const live = zones.filter((z) => z.state === 'playing');
  const z = live[0] || zones.find((x) => x.track) || zones[0];
  return z ? musicCard(z, live.filter((x) => x !== z)) : '';
}
function musicSection(room = null) {
  const html = musicSlot(room);
  return html ? `<div class="row between"><h2>Nhạc</h2><button class="link" data-mopen="${esc(room ?? (S.music.zones.find((z) => z.state === 'playing') || S.music.zones[0]).room)}">Trình phát</button></div>
    <div data-mslot="${esc(room ?? '')}">${html}</div>` : '';
}

// Trình phát đầy đủ (tấm trượt lên, kiểu app nghe nhạc): bìa lớn, tiến độ, nút, âm lượng phòng, các phòng khác.
function playerHtml(z, zones) {
  const t = z.track, playing = z.state === 'playing';
  return `<header class="dhead"><div class="grow"><h2>${esc(roomName(z.room))}</h2><span class="tag">${esc(z.local ? SOURCES[z.source] || 'Loa' : M_SOURCES[z.source] || 'Nhạc')}</span></div>
    <button class="iconbtn cancel" aria-label="Đóng">${I.x}</button></header>
  ${zones.length > 1 ? `<div class="hscroll">${zones.map((x) => `<button class="chip" aria-pressed="${x.room === z.room}" data-mzone="${x.room}">${x.state === 'playing' ? I.music : ''}${esc(roomName(x.room))}</button>`).join('')}</div>` : ''}
  <div class="pcover${playing ? ' on' : ''}" data-art="${z.room}">${I.music}</div>
  <div class="ptitle"><b>${esc(t?.title || 'Chưa phát nhạc')}</b><span>${esc([t?.artist, t?.album].filter(Boolean).join(' · ') || 'Chọn nhạc trên loa hoặc ứng dụng nghe nhạc')}</span></div>
  ${t?.duration ? `<input type="range" class="pseek" min="0" max="${Math.round(t.duration)}" value="${Math.round(mpos(z))}" data-mseek="${z.room}" aria-label="Vị trí trong bài">
  <div class="ptimes"><span data-mel="${z.room}">${mtime(mpos(z))}</span><span>${mtime(t.duration)}</span></div>` : ''}
  <div class="pctl">${z.local ? playBtn(z, 'pmain') : `<button data-mdo="prev" data-mroom="${z.room}" aria-label="Bài trước">${I.prev}</button>${playBtn(z, 'pmain')}<button data-mdo="next" data-mroom="${z.room}" aria-label="Bài tiếp">${I.next}</button>`}</div>
  <div class="pvol"><span>${I.speaker}</span><input type="range" min="0" max="100" value="${z.volume}" data-mvol="${z.room}" aria-label="Âm lượng ${esc(roomName(z.room))}"><b data-mvolv="${z.room}">${z.volume}%</b></div>
  ${zones.length > 1 ? `<h3 class="psub">Âm lượng từng phòng</h3><ul class="list pzones">${zones.filter((x) => x.room !== z.room).map((x) => `<li>
    <div class="grow"><div class="row between"><h3>${esc(roomName(x.room))}</h3><span class="tag">${esc(x.state === 'playing' ? x.track?.title || 'Đang phát' : 'Không phát')}</span></div>
    <div class="pvol"><span>${I.speaker}</span><input type="range" min="0" max="100" value="${x.volume}" data-mvol="${x.room}" aria-label="Âm lượng ${esc(roomName(x.room))}"><b data-mvolv="${x.room}">${x.volume}%</b></div></div>
    ${playBtn(x)}</li>`).join('')}</ul>` : ''}`;
}
function openPlayer(room) {
  if (!zoneOf(room)) return;
  mountSheet(`<section class="dsheet player" role="dialog" aria-modal="true" aria-label="Trình phát nhạc" data-key="music:${room}">
    <div class="grab" aria-hidden="true"></div><div class="pbody"></div></section>`);
  drawPlayer();
}
function drawPlayer() {
  const sh = document.querySelector('.dsheet[data-key^="music:"]');
  if (!sh) return;
  const zones = S.music?.zones || [];
  const z = zoneOf(Number(sh.dataset.key.slice(6))) || zones[0];
  if (!z) return closeSheet();
  sh.querySelector('.pbody').innerHTML = playerHtml(z, zones);
  musicArt();
}
// Vẽ lại mọi chỗ có nhạc (thẻ trong trang, tấm trình phát) sau lệnh hoặc sự kiện.
function musicChanged() {
  document.querySelectorAll('[data-mslot]').forEach((el) => { el.innerHTML = musicSlot(el.dataset.mslot === '' ? null : Number(el.dataset.mslot)); });
  drawPlayer();
  musicArt();
}

// Lệnh: đoán trạng thái mới ngay (nút phản hồi tức thì), máy chủ trả {zone} thì lấy bản của máy chủ, lỗi thì trả về cũ.
async function musicCmd(room, what, extra = {}) {
  const z = zoneOf(room);
  if (!z) return;
  if (z.local) {
    // Loa trong nhà: bật/tắt và âm lượng qua API thiết bị (loa hồng ngoại không đặt được số, bấm nút +/−).
    const t = findThing(z.thing);
    if (!t) return;
    if (what === 'play' || what === 'pause') await setThing(t, { on: what === 'play' });
    else if (what === 'volume') await (viaIr(t) ? press(t, extra.level > z.volume ? 'vol_up' : 'vol_down') : setThing(t, { volume: extra.level }));
    return musicChanged();
  }
  const before = { ...z }, now = Date.now() / 1000;
  if (what === 'play') Object.assign(z, { state: 'playing', at: now });
  if (what === 'pause') Object.assign(z, { position: mpos(z), state: 'paused', at: now });
  if (what === 'volume') z.volume = extra.level;
  if (what === 'seek') Object.assign(z, { position: extra.position_s, at: now });
  haptic(what === 'volume' || what === 'seek' ? 'select' : 'light');
  musicChanged();
  const r = await api('POST', `/v1/homes/${S.home.id}/music/${room}`, { do: what, ...extra }).catch((e) => ({ status: 0, body: { error: msgOf(e) } }));
  if ([200, 202, 204].includes(r.status)) {
    const nz = r.body?.zone && cleanZone(r.body.zone);
    if (nz?.room === room) Object.assign(z, nz);
  } else {
    Object.assign(z, before);
    haptic('error');
    toast(r.status === 409 ? `Loa ở ${roomName(room)} đang mất kết nối.` : errOf(r));
  }
  musicChanged();
}
function onMusic(e) {
  const z = cleanZone(e.zone);
  if (!z || !S.music) return;
  const i = S.music.zones.findIndex((x) => x.room === z.room);
  if (i < 0) S.music.zones.push(z); else S.music.zones[i] = z;
  musicChanged();
}

// Ảnh bìa: máy chủ trả ảnh, lõi đổi thành data:; nhớ theo bài.
const arts = new Map();
async function musicArt() {
  for (const el of document.querySelectorAll('[data-art]')) {
    const z = zoneOf(Number(el.dataset.art));
    if (!z?.track?.art) continue;
    const key = `${z.room}:${z.track.id}`;
    if (!arts.has(key)) {
      arts.set(key, null);
      const r = await api('GET', `/v1/homes/${S.home.id}/music/${z.room}/art`).catch(() => null);
      arts.set(key, r?.status === 200 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(r.body?.image || '') ? r.body.image : null);
    }
    const img = arts.get(key);
    if (img && el.isConnected) { el.style.backgroundImage = `url(${img})`; el.classList.add('shot'); }
  }
}

// Một bộ xử lý cho mọi nút nhạc (thẻ, tấm, bộ điều khiển); kéo thanh thì chỉ đổi số, thả tay mới gửi lệnh.
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-mdo]');
  if (b) { e.stopPropagation(); return musicCmd(Number(b.dataset.mroom), b.dataset.mdo); }
  const zb = e.target.closest?.('[data-mzone]');
  if (zb) { document.querySelector('.dsheet[data-key^="music:"]').dataset.key = `music:${zb.dataset.mzone}`; haptic('select'); return drawPlayer(); }
  const o = e.target.closest?.('[data-mopen]');
  if (o && !e.target.closest('input')) openPlayer(Number(o.dataset.mopen));
}, true);
document.addEventListener('input', (e) => {
  const v = e.target.closest?.('[data-mvol]');
  if (v) document.querySelectorAll(`[data-mvolv="${v.dataset.mvol}"]`).forEach((x) => (x.textContent = `${v.value}%`));
  const s = e.target.closest?.('[data-mseek]');
  if (s) { s.dataset.drag = '1'; document.querySelectorAll(`[data-mel="${s.dataset.mseek}"]`).forEach((x) => (x.textContent = mtime(Number(s.value)))); }
});
document.addEventListener('change', (e) => {
  const v = e.target.closest?.('[data-mvol]');
  if (v) musicCmd(Number(v.dataset.mvol), 'volume', { level: Number(v.value) });
  const s = e.target.closest?.('[data-mseek]');
  if (s) { delete s.dataset.drag; musicCmd(Number(s.dataset.mseek), 'seek', { position_s: Number(s.value) }); }
});
// Thanh tiến độ chạy theo giây khi có phòng đang phát.
setInterval(() => {
  if (!S.music?.zones?.some((z) => z.state === 'playing')) return;
  document.querySelectorAll('[data-mprog]').forEach((el) => { const z = zoneOf(Number(el.dataset.mprog)); if (z) el.style.width = `${mfrac(z).toFixed(1)}%`; });
  document.querySelectorAll('[data-mel]').forEach((el) => { const z = zoneOf(Number(el.dataset.mel)); if (z && !document.querySelector(`[data-mseek="${z.room}"][data-drag]`)) el.textContent = mtime(mpos(z)); });
  document.querySelectorAll('[data-mseek]:not([data-drag])').forEach((el) => { const z = zoneOf(Number(el.dataset.mseek)); if (z) el.value = Math.round(mpos(z)); });
}, 1000);
