/* soothe.js：摇手机哄宝宝，单独一个模块。想调手感，只改下面 FEEL 里的数字。 */
window.createSoothe = function (room, ui) {
const FEEL = {
  min: .15,       // 比这还轻，算没在晃（米/秒²）。12/23 从 0.5 调低：轻轻晃常被算成没在晃
  hard: 11,       // 比这还猛，算太用力：宝宝会哭得更厉害
  calm: 10,       // 一直轻轻晃，大约多少秒安静下来（12/23 从 14 调到 10）
  grace: .8,      // 晃到一半有一下很轻，0.8 秒内还算在晃（12/23 新加）
  stopRise: .025, // 停下不摇，每秒哭声回升多少
  hardRise: .12,  // 太用力，每秒哭声增加多少
  giveUp: 75,     // 最久多少秒，宝宝自己也会停，不会卡住
  pat: .09        // 没有传感器时，轻拍一下减多少
};
/* ---------- 传感器 ---------- */
let energy = 0, lastMotion = 0, listening = false, grav = null;
function onMotion(e){
  let a = e.acceleration;
  if (!a || a.x == null){            // 有的手机只给带重力的数据，自己减掉重力
    const g = e.accelerationIncludingGravity; if (!g || g.x == null) return;
    grav = grav || { x: g.x, y: g.y, z: g.z };
    for (const k of ['x', 'y', 'z']) grav[k] += (g[k] - grav[k]) * .04;
    a = { x: g.x - grav.x, y: g.y - grav.y, z: g.z - grav.z };
  }
  const m = Math.hypot(a.x, a.y, a.z);
  const now = performance.now(), dt = Math.min(.2, (now - lastMotion) / 1000);
  energy += (m - energy) * (1 - Math.exp(-dt / .3));   // 0.3 秒左右的平均力度，快慢手机一样
  lastMotion = now;
}
/* iPhone 只允许在玩家点按钮的那一刻问权限 */
async function ask(){
  sound.unlock();
  const D = window.DeviceMotionEvent; if (!D) return false;
  if (listening) return true;
  try { if (typeof D.requestPermission === 'function' && await D.requestPermission() !== 'granted') return false; } catch { return false; }
  if (!listening){ listening = true; addEventListener('devicemotion', onMotion); }
  return true;
}
/* ---------- 哭声：用代码合成，没有录音 ---------- */
const sound = (() => {
  let ctx = null, timer = 0, on = false, level = 1, master = null;
  function unlock(){ const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ctx = ctx || new A(); if (ctx.state !== 'running') ctx.resume().catch(() => {}); }
  function burst(){
    if (!on) return;
    const len = .35 + .75 * level + Math.random() * .2;
    if (ctx && ctx.state === 'running' && !document.hidden){
      const t = ctx.currentTime + .02, f = 340 + 110 * level + Math.random() * 30;
      const o = ctx.createOscillator(), g = ctx.createGain(), vib = ctx.createOscillator(), vg = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f * .8, t); o.frequency.linearRampToValueAtTime(f * 1.15, t + len * .25); o.frequency.linearRampToValueAtTime(f * .75, t + len);
      vib.frequency.value = 7; vg.gain.value = 9; vib.connect(vg).connect(o.frequency);
      const peak = .03 + .2 * level;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + .08); g.gain.setValueAtTime(peak, t + len * .6); g.gain.linearRampToValueAtTime(0, t + len);
      for (const [hz, q, v] of [[1050, 4, 1], [2900, 5, .5], [480, 2, .5]]){
        const b = ctx.createBiquadFilter(), bg = ctx.createGain(); b.type = 'bandpass'; b.frequency.value = hz; b.Q.value = q; bg.gain.value = v;
        o.connect(b).connect(bg).connect(g);
      }
      g.connect(master); o.start(t); vib.start(t); o.stop(t + len + .05); vib.stop(t + len + .05);
    }
    timer = setTimeout(burst, (len + .25 + (1 - level) * 1.4) * 1000);
  }
  return { unlock, set: v => { level = v; },
    start(){ if (on) return; on = true; if (ctx){ master = ctx.createGain(); master.connect(ctx.destination); } burst(); },
    stop(){ on = false; clearTimeout(timer); if (master){ master.gain.setTargetAtTime(0, ctx.currentTime, .1); master = null; } } };
})();
/* ---------- 一次哄睡 ---------- */
let run = null;
function start(from = 1){
  stop(false);
  return new Promise(res => {
    const t0 = performance.now();
    run = { res, level: from, t0, last: t0, hardT: 0, patT: 0, goodT: 0 };
    energy = 0;
    ui.show(); ui.patable(false); room?.look('baby'); room?.cry(from, 0); sound.set(from); sound.start();
    requestAnimationFrame(tick);
  });
}
function tick(now){
  if (!run) return;
  const dt = Math.min(.1, Math.max(0, (now - run.last) / 1000)); run.last = now;
  const live = now - lastMotion < 1500, patting = now - run.patT < 900;
  if (!live) energy = 0;
  const hard = energy > FEEL.hard;
  if (live && energy > FEEL.min && !hard) run.goodT = now;
  const good = !hard && live && now - run.goodT < FEEL.grace * 1000;
  run.hardT = hard ? now : run.hardT;
  if (hard) run.level += FEEL.hardRise * dt;
  else if (good) run.level -= dt / FEEL.calm;
  else if (!patting) run.level += FEEL.stopRise * dt;
  run.level = Math.min(1, run.level);
  if (now - run.t0 > FEEL.giveUp * 1000) run.level -= dt / 4;
  ui.patable(!live && now - run.t0 > 1500);
  ui.say(run.hardT && now - run.hardT < 1800 ? '太用力了，轻一点' : !live ? '孩子在哭，轻轻拍拍' : run.level < .35 && (good || patting) ? '快睡着了，再晃一会儿' : good ? '就这样，慢慢晃' : '抱稳手机，像抱着孩子那样轻轻晃');
  if (run.level <= 0) return stop(true);
  room?.cry(run.level, good ? Math.min(1, energy / 3) : patting ? .35 : 0);
  sound.set(run.level);
  requestAnimationFrame(tick);
}
function stop(done){
  if (!run) return;
  const r = run; run = null;
  sound.stop(); room?.cry(0, 0); ui.hide(); r.res(done);
}
return { ask, start, cancel: () => stop(false), active: () => !!run,
  pat(){ if (!run) return; run.level -= FEEL.pat; run.patT = performance.now(); },
  level: () => run ? run.level : 0 };
};
