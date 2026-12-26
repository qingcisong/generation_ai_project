/* call.js：虚构的来电体验，单独一个模块。全部在本地播放，没有真实通话。 */
(() => {
const $ = s => document.querySelector(s);
const ui = $('#call'), say = t => { $('#callstatus').textContent = t; };
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
const ring = new Audio(), cry = new Audio(); ring.loop = cry.loop = true;
const load = f => fetch(f).then(r => { if (!r.ok) throw new Error(f); return r.blob(); }).then(b => URL.createObjectURL(b));
const files = { ring: load('ringtone.mp3').catch(() => 'ringtone.mp3'), cry: load('cry.mp3').catch(() => 'cry.mp3') };
files.cry.then(u => { cry.src = u; });

/* ---------- 预约（12/23：不再是测试按钮，由游戏在每次喂奶前安排） ---------- */
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
let key = fetch('api/key').then(r => r.ok ? r.json() : null).then(j => j?.key || null).catch(() => null);
const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
let sub = null;
/* 在玩家点「开始第一晚」的那一下调用：顺便要通知权限，让铃声之后能自己响 */
async function permit(){
  ring.src = SILENT; ring.play().catch(() => {});
  if (iOS && !navigator.standalone) return;            // 不在主屏幕 app 里：只能在 app 内来电
  if (!('Notification' in window) || !('PushManager' in window) || !('serviceWorker' in navigator)) return;
  try {
    if (await Notification.requestPermission() !== 'granted') return;
    const k = await key || (await (key = fetch('api/key').then(r => r.json()).then(j => j.key)));
    const reg = await navigator.serviceWorker.ready;
    let s = await reg.pushManager.getSubscription();
    const same = s && s.options.applicationServerKey && String(new Uint8Array(s.options.applicationServerKey)) === String(bytes(k));
    if (s && !same){ await s.unsubscribe(); s = null; }
    sub = s || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(k) });
  } catch {}
}
/* 安排一通来电：玩家留在 app 里就直接响；锁屏或离开了，就靠推送通知 */
let job = null;
function arm(sec, onAnswer){
  clearTimeout(job?.t);
  job = { due: Date.now() + sec * 1000, onAnswer };
  job.t = setTimeout(() => { if (!document.hidden) incoming(); }, sec * 1000);
  if (sub) fetch('api/call', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...sub.toJSON(), delay: sec }) }).catch(() => {});
}
function cancelJob(){ clearTimeout(job?.t); job = null; }
window.babyCall = { permit, arm, cancel: cancelJob };

/* ---------- 来电 ---------- */
let state = 'idle', timer = 0, t0 = 0;
async function incoming(){
  if (state !== 'idle') return;
  state = 'ringing';
  dispatchEvent(new Event('call-open'));
  ui.className = 'ringing'; ui.hidden = false; $('#callline').textContent = '来电'; $('#soundhint').hidden = true;
  say('');
  ui.focus({ preventScroll: true });
  ring.src = await files.ring;
  if (state === 'ringing') playRing();
}
/* 从通知冷启动时，iPhone 不准网页自己出声，要等手指碰一下屏幕 */
function playRing(){ ring.play().then(() => { $('#soundhint').hidden = true; if (state !== 'ringing') ring.pause(); }, () => { if (state === 'ringing') $('#soundhint').hidden = false; }); }
ui.addEventListener('click', e => { if (state === 'ringing' && ring.paused && !e.target.closest('button')) playRing(); });
$('#answer').onclick = () => {
  if (state !== 'ringing') return;
  state = 'talking'; ring.pause(); ui.className = 'talking'; $('#soundhint').hidden = true;
  cry.currentTime = 0; cry.play().catch(() => {});
  t0 = Date.now(); tick(); timer = setInterval(tick, 250);
  if (job){                                            // 游戏里的来电：接起来听两秒哭声，就回到房间
    const j = job; job = null;
    setTimeout(() => { end(); j.onAnswer?.(); }, 2200);
  }
};
const tick = () => { const s = Math.floor((Date.now() - t0) / 1000); $('#callline').textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
function end(){ if (state === 'idle') return; state = 'idle'; clearInterval(timer); ring.pause(); cry.pause(); ui.hidden = true; }
$('#decline').onclick = () => {                      // 拒绝：孩子还在哭，过一会儿再打来
  const j = job; end();
  if (j){ job = j; j.due = Date.now() + 20000; clearTimeout(j.t); j.t = setTimeout(() => { if (!document.hidden) incoming(); }, 20000); }
};
$('#hangup').onclick = end;

/* ---------- 点了通知以后进来 ---------- */
async function check(){
  const c = await caches.open('call-flag').catch(() => null), hit = await c?.match('tapped');
  if (hit){ await c.delete('tapped'); if (Date.now() - Number(await hit.text()) < 60000) incoming(); }
}
if (new URLSearchParams(location.search).has('call')){ history.replaceState(null, '', './'); caches.open('call-flag').then(c => c.delete('tapped')).catch(() => {}); incoming(); } else check();
navigator.serviceWorker?.addEventListener('message', e => { if (e.data === 'call') check(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) return; check(); if (job && Date.now() >= job.due) incoming(); });
})();
