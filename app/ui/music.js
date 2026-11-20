// ---------- nhạc theo phòng (Spotify qua máy chủ) ----------
// Hợp đồng (ghi chú chung §9b): máy chủ giữ tài khoản Spotify của nhà, bo ESP32 có loa là loa Spotify Connect của phòng; app chỉ
// gọi API iNIX: GET …/music {provider, linked, zones}, POST …/music/{phòng} {do…}, GET …/music/library|search|queue,
// GET …/music/art/{kind}/{id} (lõi đổi ảnh thành data:), SSE {type:"music", zone}.
// Máy chủ chưa có (404): mỗi phòng có loa (thiết bị `speaker`) là một vùng, chỉ phát/tạm dừng/âm lượng qua API thiết bị.
// Giao diện theo hai hình mẫu chủ nhà gửi: trang Nhạc (nghe gần đây, danh sách phát, bài đã thích, thanh đang phát) và màn
// Đang phát (bìa tròn, thanh sóng, trộn/lặp, thích).

const M_STATES = ['playing', 'paused', 'stopped'];
const M_REPEAT = ['off', 'context', 'track'];
const M_KINDS = ['track', 'playlist', 'album'];
const mstr = (v, n = 200) => (typeof v === 'string' ? v.slice(0, n) : '');
const mid = (v) => (typeof v === 'string' && /^[A-Za-z0-9:_-]{1,120}$/.test(v) ? v : '');

function cleanZone(z) {
  const room = idNum(z?.room_id);
  if (room == null) return null;
  const t = z.track && typeof z.track === 'object' ? z.track : null;
  return {
    room, state: M_STATES.includes(z.state) ? z.state : 'stopped',
    volume: Math.max(0, Math.min(100, Math.round(num(z.volume, 0)))),
    source: mstr(z.source), device: mstr(z.device_name, 80),
    shuffle: z.shuffle === true, repeat: M_REPEAT.includes(z.repeat) ? z.repeat : 'off',
    track: t && { id: mid(String(t.id ?? '')), uri: mid(t.uri), title: mstr(t.title), artist: mstr(t.artist), album: mstr(t.album),
      duration: num(t.duration_s), art: t.has_art === true, liked: t.liked === true },
    position: num(z.position_s, 0), at: num(z.at, Date.now() / 1000),
    // Loa trong phòng (máy chủ gửi `things`): dùng cho mục chọn nguồn phát.
    thing: idNum(Array.isArray(z.things) ? (typeof z.things[0] === 'object' ? z.things[0]?.id : z.things[0]) : null),
  };
}
const cleanItem = (it) => (it && M_KINDS.includes(it.kind) && mid(it.id) ? { kind: it.kind, id: mid(it.id), uri: mid(it.uri),
  title: mstr(it.title), subtitle: mstr(it.subtitle), duration: num(it.duration_s), art: it.has_art === true } : null);

function localZones() {
  const seen = new Set();
  return (S.things || []).filter((t) => t.kind === 'speaker' && t.room_id != null && !seen.has(t.room_id) && seen.add(t.room_id)).map((t) => ({
    room: t.room_id, thing: t.id, local: true, state: t.online === false ? 'stopped' : isOn(t) ? 'playing' : 'paused',
    volume: Math.max(0, Math.min(100, Math.round(num(t.state?.volume, 0)))), source: mstr(t.state?.source), device: t.name,
    shuffle: false, repeat: 'off',
    track: { id: `t${t.id}`, uri: '', title: t.name, artist: '', album: '', duration: null, art: false, liked: false },
    position: 0, at: Date.now() / 1000,
  }));
}
async function loadMusic() {
  if (!S.home) return S.music;
  const r = await api('GET', `/v1/homes/${S.home.id}/music`).catch(() => null);
  // Getter: luôn tính lại từ trạng thái loa hiện tại (sự kiện thiết bị cập nhật S.things).
  if (unsupported(r)) return (S.music = { local: true, get zones() { return localZones(); } });
  if (r.status === 200) {
    S.music = { provider: mstr(r.body?.provider), linked: r.body?.linked === true, account: mstr(r.body?.account?.name),
      zones: (Array.isArray(r.body?.zones) ? r.body.zones : []).map(cleanZone).filter(Boolean) };
  }
  return S.music;
}
const zoneOf = (room) => (S.music?.zones || []).find((z) => z.room === room);
const spotify = () => S.music && !S.music.local && S.music.provider === 'spotify';
function mpos(z) {
  const p = z.state === 'playing' ? z.position + (Date.now() / 1000 - z.at) : z.position;
  return Math.max(0, z.track?.duration ? Math.min(p, z.track.duration) : p);
}
const mtime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const mfrac = (z) => (z.track?.duration ? Math.min(100, (mpos(z) / z.track.duration) * 100) : 0);
const playBtn = (z, cls = 'mbtn') => `<button class="${cls}" data-mdo="${z.state === 'playing' ? 'pause' : 'play'}" data-mroom="${z.room}" aria-label="${z.state === 'playing' ? 'Tạm dừng' : 'Phát'} ${esc(roomName(z.room))}">${I[z.state === 'playing' ? 'pause' : 'play']}</button>`;
const heart = (z, cls = 'mbtn mheart') => (z.local || !linked() || !z.track?.id ? '' : `<button class="${cls}${z.track.liked ? ' on' : ''}" data-mdo="${z.track.liked ? 'unlike' : 'like'}" data-mroom="${z.room}" aria-pressed="${z.track.liked}" aria-label="${z.track.liked ? 'Bỏ thích' : 'Thích'} bài này">${I.heart}</button>`);
const artAttr = (kind, id) => (id ? ` data-art="${esc(kind)}:${esc(id)}"` : '');
// Bìa bài đang phát ở phòng: …/music/art/room/{phòng}; đổi bài thì đổi khoá nhớ (data-artv).
const zoneArt = (z) => (z.track?.art && !z.local ? ` data-art="room:${esc(z.room)}" data-artv="${esc(z.track.id)}"` : '');
const linked = () => spotify() && S.music.linked;
// Tên hiện ở thẻ/trình phát: bài đang phát, không có thì tên loa của phòng (máy chủ chưa nối Spotify vẫn điều khiển loa).
const zoneTitle = (z) => z.track?.title || findThing(z.thing)?.name || z.device || `Loa ${roomName(z.room)}`;
const eq = '<i class="eq"><i></i><i></i><i></i></i>';

// Thanh đang phát (Trang chủ, phòng, trang Nhạc): bìa, tên bài, phòng, thích, phát/tạm dừng, tiến độ mảnh.
function musicCard(z, others = []) {
  const t = z.track;
  return `<div class="mcard ${z.state}" data-mopen="${z.room}">
    <span class="mart"${zoneArt(z)}>${I.music}${z.state === 'playing' ? eq : ''}</span>
    <span class="mtxt"><b>${esc(zoneTitle(z))}</b><span>${esc([t?.artist, roomName(z.room)].filter(Boolean).join(' · '))}</span></span>
    ${heart(z)}${playBtn(z, 'mbtn mmain')}
    <i class="mbar"><i data-mprog="${z.room}" style="width:${mfrac(z).toFixed(1)}%"></i></i>
  </div>${others.length ? `<div class="hscroll mothers">${others.map((o) => `<button class="chip" data-mopen="${o.room}">${I.music}${esc(roomName(o.room))}</button>`).join('')}</div>` : ''}`;
}
// Trang chủ (room = null): phòng đang phát trước, kèm chip các phòng khác đang phát. Chi tiết phòng: đúng phòng đó.
function musicSlot(room) {
  const zones = S.music?.zones || [];
  if (room != null) { const z = zoneOf(room); return z ? musicCard(z) : ''; }
  const live = zones.filter((z) => z.state === 'playing');
  const z = live[0] || zones.find((x) => x.track?.title) || zones[0];
  return z ? musicCard(z, live.filter((x) => x !== z)) : '';
}
function musicSection(room = null) {
  const html = musicSlot(room);
  if (!html && !(spotify() && room == null)) return '';
  return `<div class="row between"><h2>Nhạc</h2>${spotify() ? '<button class="link" data-go="#/music">Thư viện</button>' : ''}</div>
    <div data-mslot="${esc(room ?? '')}">${html || '<p class="empty">Chưa có loa trong nhà.</p>'}</div>`;
}

// ---------- trang Nhạc ----------

const mTile = (it) => `<button class="mtile" data-mplay="${esc(it.kind)}:${esc(it.uri || it.id)}" aria-label="Phát ${esc(it.title)}">
  <span class="mcover"${it.art ? artAttr(it.kind, it.id) : ''}>${I.music}<i class="mplay">${I.play}</i></span><b>${esc(it.title)}</b><span>${esc(it.subtitle)}</span></button>`;
const mRow = (it, i) => `<li class="mrow-item"><span class="mnum">${i + 1}</span><span class="mart sm"${it.art ? artAttr(it.kind, it.id) : ''}>${I.music}</span>
  <div class="grow"><h3>${esc(it.title)}</h3><span class="tag">${esc(it.subtitle)}</span></div>${it.duration ? `<span class="mdur">${mtime(it.duration)}</span>` : ''}
  <button class="mbtn mmain" data-mplay="${esc(it.kind)}:${esc(it.uri || it.id)}" aria-label="Phát ${esc(it.title)}">${I.play}</button></li>`;
function libHtml(lib) {
  const row = (title, items) => (items?.length ? `<div class="row between"><h2>${title}</h2></div><div class="hscroll mtiles">${items.map(mTile).join('')}</div>` : '');
  return `${row('Nghe gần đây', lib.recent)}${row('Danh sách phát', lib.playlists)}
  ${lib.liked?.length ? `<div class="row between"><h2>Bài hát đã thích</h2></div><ul class="list mlist">${lib.liked.map(mRow).join('')}</ul>` : ''}`;
}
const roomsHtml = () => `<div class="hscroll mrooms">${(S.music?.zones || []).map((z) => `<button class="chip" aria-pressed="${z.room === S.mroom}" data-mpick="${z.room}">${z.state === 'playing' ? eq : I.speaker}${esc(roomName(z.room))}</button>`).join('')}</div>`;

async function viewMusic() {
  if (S.music == null) await loadMusic();
  const zones = S.music?.zones || [];
  if (!zones.some((z) => z.room === S.mroom)) S.mroom = (zones.find((z) => z.state === 'playing') || zones[0])?.room ?? null;
  const owner = can(PEOPLE);
  $app.innerHTML = `${bar('Nhạc', true, '', spotify() && S.music.account ? `Spotify · ${S.music.account}` : '')}
  ${spotify() && S.music.linked ? `<label class="search">${I.search}<input type="search" id="mq" placeholder="Tìm bài hát, nghệ sĩ, danh sách phát" enterkeyhint="search" autocomplete="off" aria-label="Tìm nhạc"></label>` : ''}
  <div class="row between"><h2>Phát ở</h2></div><div data-mrooms>${zones.length ? roomsHtml() : '<p class="empty">Chưa có loa trong nhà.</p>'}</div>
  <div id="mbody">${spotify()
    ? (S.music.linked ? '<p class="muted small">Đang tải thư viện…</p>'
      : `<div class="panel mlink"><span class="mart">${I.music}</span><div class="grow"><h3>Liên kết Spotify</h3><span class="tag">Nghe Spotify trên loa các phòng, điều khiển từ app.</span></div>
        ${owner ? '<button class="primary" id="mlinkbtn">Liên kết</button>' : '<span class="tag">Nhờ chủ nhà liên kết</span>'}</div>`)
    : '<p class="muted small">Danh sách phát, tìm kiếm và bài đã thích có khi máy chủ nối Spotify. Hiện điều khiển được phát/tạm dừng và âm lượng của loa.</p>'}</div>
  <div class="mmini" data-mslot="${esc(S.mroom ?? '')}">${S.mroom != null && zoneOf(S.mroom) ? musicCard(zoneOf(S.mroom)) : ''}</div>`;
  musicArt();
  const link = document.getElementById('mlinkbtn');
  if (link) link.onclick = async () => {
    const r = await api('POST', `/v1/homes/${S.home.id}/music/spotify/link`).catch(() => null);
    if (r?.status !== 200 || !r.body?.url) return toast(r ? errOf(r) : 'Không mở được trang liên kết Spotify.');
    try { await native.authSession(r.body.url, 'inix'); } catch (e) { if (!/cancel|huỷ/i.test(msgOf(e))) toast(msgOf(e)); }
    S.music = null;
    route();
  };
  if (!spotify() || !S.music.linked) return;
  const lib = {};
  await Promise.all(['recent', 'playlists', 'liked'].map(async (s) => {
    const r = await api('GET', `/v1/homes/${S.home.id}/music/library?section=${s}&limit=20`).catch(() => null);
    lib[s] = r?.status === 200 && Array.isArray(r.body?.items) ? r.body.items.map(cleanItem).filter(Boolean) : [];
  }));
  const body = document.getElementById('mbody');
  if (!body) return;
  const showLib = () => { body.innerHTML = libHtml(lib) || '<p class="empty">Thư viện Spotify trống.</p>'; musicArt(); };
  showLib();
  let timer;
  document.getElementById('mq').oninput = (e) => {
    clearTimeout(timer);
    const q = e.target.value.trim();
    if (!q) return showLib();
    timer = setTimeout(async () => {
      const r = await api('GET', `/v1/homes/${S.home.id}/music/search?q=${encodeURIComponent(q.slice(0, 100))}`).catch(() => null);
      if (document.getElementById('mq')?.value.trim() !== q) return;
      const tracks = (r?.body?.tracks || []).map(cleanItem).filter(Boolean), lists = (r?.body?.playlists || []).map(cleanItem).filter(Boolean);
      body.innerHTML = tracks.length || lists.length ? `${lists.length ? `<div class="row between"><h2>Danh sách phát</h2></div><div class="hscroll mtiles">${lists.map(mTile).join('')}</div>` : ''}
        ${tracks.length ? `<div class="row between"><h2>Bài hát</h2></div><ul class="list mlist">${tracks.map(mRow).join('')}</ul>` : ''}` : '<p class="empty">Không tìm thấy.</p>';
      musicArt();
    }, 350);
  };
}

// ---------- màn Đang phát (tấm trượt lên) ----------

// Thanh sóng: chiều cao cố định theo bài (băm id), phần đã phát tô màu nhấn; kéo/chạm để tua.
const WAVE = 48;
function waveHtml(z) {
  let h = 2166136261;
  for (const c of z.track?.id || 'x') h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const on = Math.round((mfrac(z) / 100) * WAVE);
  return `<div class="np-wave" data-mwave="${z.room}">${Array.from({ length: WAVE }, (_, i) => {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const v = 28 + ((h >>> 0) % 72);
    return `<i style="height:${v}%"${i < on ? ' class="on"' : ''}></i>`;
  }).join('')}${z.track?.duration ? `<input type="range" min="0" max="${Math.round(z.track.duration)}" value="${Math.round(mpos(z))}" data-mseek="${z.room}" aria-label="Vị trí trong bài">` : ''}</div>`;
}
function playerHtml(z, zones) {
  // sp: máy chủ lo nhạc (chuyển bài được qua bo/loa); ls: đã liên kết Spotify (trộn, lặp, thích, tua, chuyển phòng, Tiếp theo).
  const t = z.track, playing = z.state === 'playing', sp = !z.local, ls = sp && linked();
  const nextRepeat = { off: 'context', context: 'track', track: 'off' }[z.repeat];
  return `<header class="np-head"><button class="iconbtn cancel" aria-label="Đóng">${I.down}</button><b>Đang phát</b>
    <button class="iconbtn" data-mpickopen aria-label="Chọn phòng phát">${I.speaker}</button></header>
  <div class="np-disc${playing && t?.art ? ' spin' : ''}"><span class="np-art"${zoneArt(z)}>${I.music}</span></div>
  <div class="np-title"><div class="grow"><b>${esc(zoneTitle(z))}</b><span>${esc([t?.artist, roomName(z.room)].filter(Boolean).join(' · '))}</span></div>${heart(z, 'iconbtn mheart')}</div>
  ${t?.duration && ls ? `${waveHtml(z)}<div class="ptimes"><span data-mel="${z.room}">${mtime(mpos(z))}</span><span>${mtime(t.duration)}</span></div>` : ''}
  ${z.thing != null ? localExtras(z) : ''}
  <div class="pctl">${z.local ? localSkip(z, 'prev') : ''}${ls ? `<button class="${z.shuffle ? 'on' : ''}" data-mdo="shuffle" data-mval="${!z.shuffle}" data-mroom="${z.room}" aria-pressed="${z.shuffle}" aria-label="Trộn bài">${I.shuffle}</button>` : ''}${sp ? `
    <button data-mdo="prev" data-mroom="${z.room}" aria-label="Bài trước">${I.prev}</button>` : ''}${playBtn(z, 'pmain')}${sp ? `<button data-mdo="next" data-mroom="${z.room}" aria-label="Bài tiếp">${I.next}</button>` : ''}${ls ? `
    <button class="${z.repeat !== 'off' ? 'on' : ''}${z.repeat === 'track' ? ' one' : ''}" data-mdo="repeat" data-mval="${nextRepeat}" data-mroom="${z.room}" aria-label="Lặp lại: ${{ off: 'tắt', context: 'cả danh sách', track: 'một bài' }[z.repeat]}">${I.repeat}</button>` : ''}${z.local ? localSkip(z, 'next') : ''}</div>

  <div class="pvol"><span>${I.speaker}</span><input type="range" min="0" max="100" value="${z.volume}" data-mvol="${z.room}" aria-label="Âm lượng ${esc(roomName(z.room))}"><b data-mvolv="${z.room}">${z.volume}%</b></div>
  <div class="np-rooms" hidden>${zones.length > 1 ? `<h3 class="psub">Phát ở phòng khác</h3><ul class="list pzones">${zones.filter((x) => x.room !== z.room).map((x) => `<li>
    <div class="grow"><div class="row between"><h3>${esc(roomName(x.room))}</h3><span class="tag">${esc(x.state === 'playing' ? x.track?.title || 'Đang phát' : 'Không phát')}</span></div>
    <div class="pvol"><span>${I.speaker}</span><input type="range" min="0" max="100" value="${x.volume}" data-mvol="${x.room}" aria-label="Âm lượng ${esc(roomName(x.room))}"><b data-mvolv="${x.room}">${x.volume}%</b></div></div>
    ${ls ? `<button class="mbtn" data-mdo="transfer" data-mroom="${x.room}" aria-label="Chuyển nhạc sang ${esc(roomName(x.room))}">${I.next}</button>` : ''}${playBtn(x)}</li>`).join('')}</ul>` : '<p class="muted small">Chỉ có một phòng có loa.</p>'}</div>
  ${ls ? '<div class="np-queue" data-mqueue></div>' : ''}`;
}
// Loa trong nhà (chưa có Spotify qua máy chủ): nguồn phát, và với loa hồng ngoại thì bài trước/tiếp, tắt tiếng bằng nút đã
// học. Nút dùng chung bộ xử lý data-set / data-press của thiết bị (cha có data-thing).
function localExtras(z) {
  const t = findThing(z.thing);
  if (!t) return '';
  const src = t.state?.source;
  return `<div class="np-local" data-thing="${esc(t.id)}"><div class="seg np-src">${Object.entries(SOURCES).map(([v, l]) => `<button aria-selected="${src === v}" data-set="${esc(JSON.stringify({ source: v, on: true }))}">${l}</button>`).join('')}</div>
    ${viaIr(t) ? `<button class="iconbtn np-mute" data-press="mute" aria-label="Tắt tiếng">${I.speaker}</button>` : ''}</div>`;
}
const localSkip = (z, dir) => {
  const t = findThing(z.thing);
  return t && viaIr(t) ? `<span data-thing="${esc(t.id)}"><button data-press="${dir}" aria-label="${dir === 'next' ? 'Bài tiếp' : 'Bài trước'}">${I[dir]}</button></span>` : '';
};
function openPlayer(room) {
  if (!zoneOf(room)) return;
  mountSheet(`<section class="dsheet player" role="dialog" aria-modal="true" aria-label="Đang phát" data-key="music:${room}">
    <div class="grab" aria-hidden="true"></div><div class="pbody"></div></section>`);
  drawPlayer();
  loadQueue(room);
}
function drawPlayer() {
  const sh = document.querySelector('.dsheet[data-key^="music:"]');
  if (!sh) return;
  const zones = S.music?.zones || [];
  const z = zoneOf(Number(sh.dataset.key.slice(6))) || zones[0];
  if (!z) return closeSheet();
  const open = sh.querySelector('.np-rooms') && !sh.querySelector('.np-rooms').hidden;
  const queue = sh.querySelector('[data-mqueue]')?.innerHTML || '';
  sh.querySelector('.pbody').innerHTML = playerHtml(z, zones);
  if (open) sh.querySelector('.np-rooms').hidden = false;
  if (queue && sh.querySelector('[data-mqueue]')) sh.querySelector('[data-mqueue]').innerHTML = queue;
  musicArt();
}
async function loadQueue(room) {
  if (!linked()) return;
  const r = await api('GET', `/v1/homes/${S.home.id}/music/queue?room_id=${room}`).catch(() => null);
  const items = r?.status === 200 && Array.isArray(r.body?.items) ? r.body.items.map(cleanItem).filter(Boolean).slice(0, 10) : [];
  const el = document.querySelector('[data-mqueue]');
  if (el && items.length) { el.innerHTML = `<h3 class="psub">Tiếp theo</h3><ul class="list mlist">${items.map(mRow).join('')}</ul>`; musicArt(); }
}
// Vẽ lại mọi chỗ có nhạc (thẻ trong trang, chip phòng, tấm Đang phát) sau lệnh hoặc sự kiện.
function musicChanged() {
  document.querySelectorAll('[data-mslot]').forEach((el) => { el.innerHTML = musicSlot(el.dataset.mslot === '' ? null : Number(el.dataset.mslot)); });
  document.querySelectorAll('[data-mrooms]').forEach((el) => { el.innerHTML = roomsHtml(); });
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
  const before = JSON.parse(JSON.stringify(z)), now = Date.now() / 1000;
  if (what === 'play') Object.assign(z, { state: 'playing', at: now });
  if (what === 'pause') Object.assign(z, { position: mpos(z), state: 'paused', at: now });
  if (what === 'volume') z.volume = extra.level;
  if (what === 'seek') Object.assign(z, { position: extra.position_s, at: now });
  if (what === 'shuffle') z.shuffle = extra.state;
  if (what === 'repeat') z.repeat = extra.state;
  if ((what === 'like' || what === 'unlike') && z.track) z.track.liked = what === 'like';
  haptic(['volume', 'seek'].includes(what) ? 'select' : what === 'like' ? 'success' : 'light');
  musicChanged();
  const r = await api('POST', `/v1/homes/${S.home.id}/music/${room}`, { do: what, ...extra }).catch((e) => ({ status: 0, body: { error: msgOf(e) } }));
  if ([200, 202, 204].includes(r.status)) {
    const nz = r.body?.zone && cleanZone(r.body.zone);
    if (nz?.room === room) Object.assign(z, nz);
    if (['next', 'prev', 'play', 'transfer'].includes(what)) setTimeout(() => loadQueue(room), 800);
  } else {
    Object.assign(z, before);
    haptic('error');
    toast(r.status === 409 ? `Loa ở ${roomName(room)} đang mất kết nối.` : r.status === 412 ? 'Nhà chưa liên kết Spotify.' : errOf(r));
  }
  musicChanged();
}
function onMusic(e) {
  const z = cleanZone(e.zone);
  if (!z || !S.music || S.music.local) return;
  const i = S.music.zones.findIndex((x) => x.room === z.room);
  if (i < 0) S.music.zones.push(z); else S.music.zones[i] = z;
  musicChanged();
}

// Ảnh bìa: máy chủ trả ảnh, lõi đổi thành data:; nhớ theo bài/danh sách. Màn Đang phát lấy màu nền từ bìa.
const arts = new Map();
async function musicArt() {
  for (const el of document.querySelectorAll('[data-art]')) {
    const key = el.dataset.art;
    const [kind, id] = key.split(':');
    if (!(M_KINDS.includes(kind) || kind === 'room') || !mid(id)) continue;
    const ck = `${key}:${el.dataset.artv || ''}`;
    if (!arts.has(ck)) {
      arts.set(ck, null);
      const r = await api('GET', `/v1/homes/${S.home.id}/music/art/${kind}/${id}`).catch(() => null);
      arts.set(ck, r?.status === 200 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(r.body?.image || '') ? r.body.image : null);
    }
    const img = arts.get(ck);
    if (!img || !el.isConnected) continue;
    el.style.backgroundImage = `url(${img})`;
    el.classList.add('shot');
    if (el.classList.contains('np-art')) tint(img);
  }
}
function tint(src) {
  const im = new Image();
  im.onload = () => {
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 1;
      const g = c.getContext('2d');
      g.drawImage(im, 0, 0, 1, 1);
      const [r, gr, b] = g.getImageData(0, 0, 1, 1).data;
      document.querySelector('.dsheet.player')?.style.setProperty('--np', `rgb(${r} ${gr} ${b})`);
    } catch {}
  };
  im.src = src;
}

// Một bộ xử lý cho mọi nút nhạc; kéo thanh thì chỉ đổi số, thả tay mới gửi lệnh.
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-mdo]');
  if (b) {
    e.stopPropagation();
    const v = b.dataset.mval;
    const extra = b.dataset.mdo === 'shuffle' ? { state: v === 'true' } : b.dataset.mdo === 'repeat' ? { state: v } : {};
    return musicCmd(Number(b.dataset.mroom), b.dataset.mdo, extra);
  }
  const pl = e.target.closest?.('[data-mplay]');
  if (pl) {
    e.stopPropagation();
    const [kind, ...rest] = pl.dataset.mplay.split(':');
    const uri = rest.join(':');
    const room = S.mroom ?? (S.music?.zones || []).find((z) => z.state === 'playing')?.room ?? S.music?.zones?.[0]?.room;
    if (room == null) return toast('Chưa có loa trong nhà để phát.');
    return musicCmd(room, 'play', kind === 'track' ? { uri } : { context_uri: uri });
  }
  const pick = e.target.closest?.('[data-mpick]');
  if (pick) { S.mroom = Number(pick.dataset.mpick); haptic('select'); document.querySelectorAll('.mmini[data-mslot]').forEach((el) => (el.dataset.mslot = S.mroom)); return musicChanged(); }
  if (e.target.closest?.('[data-mpickopen]')) { const r = document.querySelector('.np-rooms'); if (r) r.hidden = !r.hidden; return; }
  const o = e.target.closest?.('[data-mopen]');
  if (o && !e.target.closest('input')) openPlayer(Number(o.dataset.mopen));
}, true);
document.addEventListener('input', (e) => {
  const v = e.target.closest?.('[data-mvol]');
  if (v) document.querySelectorAll(`[data-mvolv="${v.dataset.mvol}"]`).forEach((x) => (x.textContent = `${v.value}%`));
  const s = e.target.closest?.('[data-mseek]');
  if (s) {
    s.dataset.drag = '1';
    document.querySelectorAll(`[data-mel="${s.dataset.mseek}"]`).forEach((x) => (x.textContent = mtime(Number(s.value))));
    const bars = s.parentElement.querySelectorAll('i'), on = Math.round((Number(s.value) / Number(s.max)) * bars.length);
    bars.forEach((b, i) => b.classList.toggle('on', i < on));
  }
});
document.addEventListener('change', (e) => {
  const v = e.target.closest?.('[data-mvol]');
  if (v) musicCmd(Number(v.dataset.mvol), 'volume', { level: Number(v.value) });
  const s = e.target.closest?.('[data-mseek]');
  if (s) { delete s.dataset.drag; musicCmd(Number(s.dataset.mseek), 'seek', { position_s: Number(s.value) }); }
});
// Tiến độ chạy theo giây khi có phòng đang phát.
setInterval(() => {
  if (!S.music?.zones?.some((z) => z.state === 'playing')) return;
  document.querySelectorAll('[data-mprog]').forEach((el) => { const z = zoneOf(Number(el.dataset.mprog)); if (z) el.style.width = `${mfrac(z).toFixed(1)}%`; });
  document.querySelectorAll('[data-mel]').forEach((el) => { const z = zoneOf(Number(el.dataset.mel)); if (z && !document.querySelector(`[data-mseek="${z.room}"][data-drag]`)) el.textContent = mtime(mpos(z)); });
  document.querySelectorAll('[data-mwave]').forEach((el) => {
    const z = zoneOf(Number(el.dataset.mwave));
    if (!z || el.querySelector('[data-drag]')) return;
    const bars = el.querySelectorAll('i'), on = Math.round((mfrac(z) / 100) * bars.length);
    bars.forEach((b, i) => b.classList.toggle('on', i < on));
    const s = el.querySelector('[data-mseek]');
    if (s) s.value = Math.round(mpos(z));
  });
}, 1000);
