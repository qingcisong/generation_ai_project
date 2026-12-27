/*
 第一年 · 引擎 v1
 只做判断，不碰画面。游戏页面和测试页面都调用它。

 规则（2026/12/26 和沈老师确认）：
 1. 事件会不会发生
    - on：处境对不上就不发生
    - 命运事件按频率抽：概率 = 经历过的人数 / 受访总人数（不按处境分开算）
      开局时用种子一次抽完，同一个种子 → 同样的结果
    - skipIf / onlyIf：只看玩家之前选了什么（不用睡眠之类的隐藏数值）
 2. 选项：处境下合理就能选；不合理的不藏，划掉并写原因
 3. 感受：整句成立 → 整句；部分成立 → 节选；都不成立 → 不出现
 4. 记录：一局的行动、感受、自己写的话都记下来，结尾的镜子从记录里读
*/
(function (root) {
  // 小而稳定的随机数：同一个种子永远给出同一串数
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function create(data) {
    const allEvents = [];
    data.scenes.forEach((sc, si) => (sc.events || []).forEach(e => allEvents.push({ sc, si, e })));
    const byId = {};
    allEvents.forEach(x => (byId[x.e.id] = x));

    let S = blank();
    function blank() { return { cond: null, seed: null, roll: {}, chosen: {}, log: [] }; }

    // ---------- 开局 ----------
    function start(cond, seed) {
      if (!data.conds.some(c => c.id === cond)) throw new Error('没有这个处境：' + cond);
      if (seed == null) seed = Math.floor(Math.random() * 1e9);
      S = blank();
      S.cond = cond;
      S.seed = seed >>> 0;
      // 所有命运事件按固定顺序一次抽完：和处境无关，换处境也是同一串数
      const r = rng(S.seed);
      allEvents.forEach(({ e }) => {
        if (e.kind !== 'fate') return;
        const p = e.freq.n / data.total, x = r();
        S.roll[e.id] = { p, x, hit: x < p };
      });
      record('start', { cond, seed: S.seed });
      return S.seed;
    }

    // ---------- 1. 事件会不会发生 ----------
    // 返回 {on:true} 或 {on:false, why:'原因'}
    function status(e) {
      if (e.on && !e.on.includes(S.cond)) return { on: false, why: '这个处境下不会发生' };
      if (e.kind === 'fate') {
        const R = S.roll[e.id];
        if (!R.hit) return { on: false, why: `这次没抽到（${e.freq.n}/${data.total}，抽到 ${R.x.toFixed(2)}）` };
      }
      for (const k in e.skipIf || {})
        if (e.skipIf[k].includes(S.chosen[k])) return { on: false, why: `因为前面选了「${optText(k, S.chosen[k])}」` };
      for (const k in e.onlyIf || {})
        if (!e.onlyIf[k].includes(S.chosen[k])) return { on: false, why: '前面没有选到对应的选项' };
      return { on: true };
    }
    function events(si) {
      return (data.scenes[si].events || []).filter(e => status(e).on);
    }
    function sceneReport(si) {
      return (data.scenes[si].events || []).map(e => ({ e, ...status(e) }));
    }

    // ---------- 2. 选项 ----------
    function options(e) {
      if (!e.choose) return [];
      return e.choose.opts.map(o => {
        const ok = !o.on || o.on.includes(S.cond);
        return { id: o.id, t: o.t, r: o.r, ok, no: ok ? null : ((o.no && o.no[S.cond]) || '这个处境下不太可能。') };
      });
    }
    function choose(e, optId) {
      const o = options(e).find(x => x.id === optId);
      if (!o) throw new Error('没有这个选项：' + optId);
      if (!o.ok) throw new Error('这个选项被划掉了：' + optId);
      S.chosen[e.id] = optId;
      record('choice', { ev: e.id, opt: optId, t: o.t });
      return o;
    }
    function optText(evId, optId) {
      const x = byId[evId];
      const o = x && x.e.choose && x.e.choose.opts.find(o => o.id === optId);
      return o ? o.t : optId;
    }

    // ---------- 3. 感受 ----------
    function shown(f) {
      if (!f.fit || f.fit.includes(S.cond)) return { q: f.q, part: false };
      if (f.part && f.part[S.cond]) return { q: f.part[S.cond], part: true };
      return null;
    }
    function feelings(e) {
      return (e.feel || []).map(f => { const s = shown(f); return s ? { w: f.w, ...s } : null; }).filter(Boolean);
    }
    function hiddenFeelings(e) {
      return (e.feel || []).filter(f => !shown(f));
    }

    // ---------- 4. 记录 ----------
    function record(type, payload) {
      S.log.push({ type, ...payload });
    }
    function did(e) { record('care', { ev: e.id }); }
    // 每次确认都覆盖这件事之前的感受
    function feel(e, idxs, own) {
      const L = feelings(e);
      S.log = S.log.filter(x => !(x.type === 'feel' && x.ev === e.id));
      record('feel', { ev: e.id, picked: idxs.map(i => L[i]).filter(Boolean), own: (own || '').trim() });
    }
    function mirror() {
      const out = [];
      S.log.filter(x => x.type === 'feel').forEach(x => {
        const sc = byId[x.ev].sc.title;
        x.picked.forEach(p => out.push({ scene: sc, w: p.w, q: p.q, part: p.part }));
        if (x.own) out.push({ scene: sc, w: '你自己', q: x.own, part: false });
      });
      return out;
    }

    return {
      data, start, status, events, sceneReport, options, choose, feelings, hiddenFeelings,
      did, feel, mirror,
      get state() { return S; },
      load(saved) { if (saved && saved.cond) S = saved; },
      byId: id => byId[id] && byId[id].e
    };
  }

  root.Engine = { create, rng };
  if (typeof module !== 'undefined') module.exports = root.Engine;
})(typeof window !== 'undefined' ? window : globalThis);
