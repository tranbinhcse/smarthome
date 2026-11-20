// ---------- Trợ lý giọng nói (nút AI nổi góc dưới phải) ----------
// Bấm nút: nghe một câu tiếng Việt (điện thoại: plugin stt = SFSpeechRecognizer / SpeechRecognizer; trình duyệt có Web Speech
// thì dùng; không có thì mở ô gõ chữ), chữ hiện dần khi đang nói, xong thì xử lý như màn Trợ lý (askAI: trợ lý máy chủ hoặc
// hiểu lệnh trên máy) và đọc câu trả lời bằng giọng Việt của máy (speechSynthesis).

let vstate = null; // {box, stop}

function speak(text) {
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'vi-VN';
    u.voice = speechSynthesis.getVoices().find((v) => v.lang?.toLowerCase().startsWith('vi')) || null;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  } catch {}
}

// Nghe một câu. onPart(chữ tạm) mỗi khi nhận dạng đổi; trả câu cuối (hoặc '' nếu không nghe được), null nếu máy không nghe được.
function listen(onPart) {
  const plugin = isPhone() && T.core?.addPluginListener;
  const Web = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!plugin && !Web) return null;
  return new Promise((resolve) => {
    let last = '', done = false, unsub = [];
    const finish = (text) => {
      if (done) return;
      done = true;
      unsub.forEach((u) => { try { u.unregister ? u.unregister() : u(); } catch {} });
      resolve((text ?? last).trim());
    };
    const timer = setTimeout(() => stop(), 12000);
    const stop = () => {
      clearTimeout(timer);
      if (plugin) invoke('plugin:stt|stop_listening').catch(() => {});
      else try { rec.stop(); } catch {}
      setTimeout(() => finish(), 600);
    };
    let rec;
    if (plugin) {
      Promise.all([
        T.core.addPluginListener('stt', 'result', (r) => { last = String(r?.transcript || ''); onPart(last); if (r?.isFinal) { clearTimeout(timer); finish(last); } }),
        T.core.addPluginListener('stt', 'error', () => { clearTimeout(timer); finish(); }),
      ]).then((u) => { unsub = u; return invoke('plugin:stt|start_listening', { config: { language: 'vi-VN', interimResults: true, continuous: false, maxDuration: 12 } }); })
        .catch((e) => { toast(/permission|quyền|denied/i.test(msgOf(e)) ? 'Cho phép iNIX dùng micro và nhận dạng giọng nói trong Cài đặt.' : msgOf(e)); clearTimeout(timer); finish(''); });
    } else {
      rec = new Web();
      rec.lang = 'vi-VN';
      rec.interimResults = true;
      rec.onresult = (e) => { last = [...e.results].map((x) => x[0].transcript).join(' '); onPart(last); if (e.results[e.results.length - 1].isFinal) { clearTimeout(timer); finish(last); } };
      rec.onerror = () => { clearTimeout(timer); finish(); };
      rec.onend = () => { clearTimeout(timer); finish(); };
      try { rec.start(); } catch { finish(''); }
    }
    vstate.stop = stop;
  });
}

async function voiceTurn() {
  const box = vstate?.box;
  if (!box) return;
  const say = box.querySelector('.v-said'), reply = box.querySelector('.v-reply'), status = box.querySelector('.v-status');
  box.classList.add('listening');
  box.classList.remove('thinking');
  status.textContent = 'Đang nghe…';
  say.textContent = '';
  reply.textContent = '';
  haptic('medium');
  const heard = listen((t) => { say.textContent = t; });
  if (heard == null) { closeVoice(); return nav('#/ai'); } // máy không nhận dạng được giọng nói: dùng màn chat
  const text = await heard;
  if (!vstate) return;
  box.classList.remove('listening');
  if (!text) { status.textContent = 'Chưa nghe rõ. Chạm để nói lại.'; return; }
  say.textContent = text;
  box.classList.add('thinking');
  status.textContent = 'Đang xử lý…';
  S.chat.push({ me: true, text });
  const answer = await askAI(text).catch((e) => msgOf(e));
  S.chat.push({ me: false, text: answer });
  if (!vstate) return;
  box.classList.remove('thinking');
  status.textContent = 'Chạm để nói tiếp';
  reply.textContent = answer;
  speak(answer);
}

function openVoice() {
  if (vstate) return;
  const box = document.createElement('div');
  box.className = 'voice';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', 'Trợ lý iNIX');
  box.innerHTML = `<button class="iconbtn v-close" aria-label="Đóng">${I.x}</button>
    <button class="v-orb" aria-label="Nói với trợ lý"><i class="v-ring"></i><i class="v-ring"></i><i class="v-ring"></i><span>${I.spark}</span></button>
    <p class="v-status"></p><p class="v-said"></p><p class="v-reply"></p>
    <button class="iconbtn v-keys" aria-label="Gõ chữ">${I.edit}</button>`;
  document.body.append(box);
  vstate = { box, stop: null };
  void box.offsetWidth; // vẽ trạng thái đầu rồi mới thêm "open" để có hiệu ứng hiện dần
  box.classList.add('open');
  box.querySelector('.v-close').onclick = closeVoice;
  box.querySelector('.v-keys').onclick = () => { closeVoice(); nav('#/ai'); };
  box.querySelector('.v-orb').onclick = () => (box.classList.contains('listening') ? vstate.stop?.() : voiceTurn());
  voiceTurn();
}
function closeVoice() {
  if (!vstate) return;
  vstate.stop?.();
  try { speechSynthesis.cancel(); } catch {}
  const box = vstate.box;
  vstate = null;
  box.classList.remove('open');
  setTimeout(() => box.remove(), 220);
}

// Nút nổi: hiện khi đã đăng nhập và có thanh tab (không ở màn đăng nhập, bảng điều khiển gắn tường, màn chat). Tạo lần đầu
// khi route() gọi (voice.js nạp trước shell.js, nơi có biểu tượng I và $tabbar).
let $fab = null;
function fabUpdate() {
  if (!$fab) {
    $fab = document.createElement('button');
    $fab.id = 'aifab';
    $fab.setAttribute('aria-label', 'Trợ lý iNIX: bấm để nói');
    $fab.innerHTML = `${I.spark}<i class="v-ring"></i>`;
    $fab.onclick = openVoice;
    document.body.append($fab);
  }
  $fab.hidden = !S.logged || S.locked || $tabbar.hidden || document.body.classList.contains('panelmode') || location.hash.startsWith('#/ai');
}
