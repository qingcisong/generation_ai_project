/* call.js：虚构的来电体验，单独一个模块。全部在本地播放，没有真实通话。 */
(() => {
const $ = s => document.querySelector(s);
const ui = $('#call'), say = t => { $('#callstatus').textContent = t; };
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
const ring = new Audio(), cry = new Audio(); ring.loop = cry.loop = true;
const load = f => fetch(f).then(r => { if (!r.ok) throw new Error(f); return r.blob(); }).then(b => URL.createObjectURL(b));
const files = { ring: load('ringtone.mp3').catch(() => 'ringtone.mp3'), cry: load('cry.mp3').catch(() => 'cry.mp3') };
files.cry.then(u => { cry.src = u; });

/* ---------- 预约 ---------- */
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
let key = fetch('api/key').then(r => r.ok ? r.json() : null).then(j => j?.key || null).catch(() => null);
const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
$('#schedule').onclick = async () => {
  if (iOS && !navigator.standalone) return say('请先把它添加到主屏幕，再从主屏幕上的图标打开。');
  if (!('Notification' in window) || !('PushManager' in window) || !('serviceWorker' in navigator)) return say('这台设备收不到网页通知。iPhone 需要 iOS 16.4 或更新。');
  const btn = $('#schedule'); btn.disabled = true;
  ring.src = SILENT; ring.play().catch(() => {});       // 趁这次点击，让铃声之后可以自动响
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return say('没有通知权限。请到 设置 → 通知，找到这个 app 打开通知。');
    say('正在安排……');
    const k = await key || (await (key = fetch('api/key').then(r => r.json()).then(j => j.key)));
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    const same = sub && sub.options.applicationServerKey && String(new Uint8Array(sub.options.applicationServerKey)) === String(bytes(k));
    if (sub && !same){ await sub.unsubscribe(); sub = null; }
    sub = sub || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(k) });
    const r = await fetch('api/call', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(sub) });
    if (!r.ok) throw new Error('服务器返回 ' + r.status);
    say('安排好了。现在可以退出或锁屏，大约 30 秒后会收到来电通知。');
  } catch (e){ say('没有安排成功：' + e.message); }
  finally { btn.disabled = false; }
};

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
};
const tick = () => { const s = Math.floor((Date.now() - t0) / 1000); $('#callline').textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
function end(){ if (state === 'idle') return; state = 'idle'; clearInterval(timer); ring.pause(); cry.pause(); ui.hidden = true; }
$('#decline').onclick = end; $('#hangup').onclick = end;

/* ---------- 点了通知以后进来 ---------- */
async function check(){
  const c = await caches.open('call-flag').catch(() => null), hit = await c?.match('tapped');
  if (hit){ await c.delete('tapped'); if (Date.now() - Number(await hit.text()) < 60000) incoming(); }
}
if (new URLSearchParams(location.search).has('call')){ history.replaceState(null, '', './'); caches.open('call-flag').then(c => c.delete('tapped')).catch(() => {}); incoming(); } else check();
navigator.serviceWorker?.addEventListener('message', e => { if (e.data === 'call') check(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
})();
