/* 后端：只做一件事，收到请求后过 30 秒发一条 Web Push。
   没有电话、没有号码、没有语音连接。VAPID 钥匙第一次运行时自动生成，存在 Durable Object 里。 */
import { DurableObject } from 'cloudflare:workers';

const DELAY = 30_000;
const enc = new TextEncoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a){ o.set(x, i); i += x.length; } return o; };
const json = (o, status = 200) => Response.json(o, { status, headers: { 'cache-control': 'no-store' } });

/* 只往正规的推送服务发，防止别人拿它去请求任意网址 */
const HOSTS = [/(^|\.)push\.apple\.com$/, /^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/];
function validSub(s, env){
  try {
    const u = new URL(s.endpoint);
    const ok = (u.protocol === 'https:' && HOSTS.some(h => h.test(u.hostname))) || (env.DEV_PUSH_ORIGIN && u.origin === env.DEV_PUSH_ORIGIN);
    return ok && s.endpoint.length < 2000 && unb64(s.keys.p256dh).length === 65 && unb64(s.keys.auth).length === 16;
  } catch { return false; }
}

export default {
  async fetch(req, env){
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    const caller = env.CALLER.get(env.CALLER.idFromName('main'));
    if (url.pathname === '/api/key' && req.method === 'GET') return json({ key: await caller.publicKey() });
    if (url.pathname === '/api/call' && req.method === 'POST'){
      const sub = await req.json().catch(() => null);
      if (!sub || !validSub(sub, env)) return json({ error: 'bad subscription' }, 400);
      const delay = Math.min(600, Math.max(5, Number(sub.delay) || DELAY / 1000)) * 1000;   // 12/23：游戏里随机等多久，由前端决定
      await caller.schedule({ endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, site: url.origin }, delay);
      return json({ ok: true, delay: delay / 1000 });
    }
    return json({ error: 'not found' }, 404);
  }
};

export class Caller extends DurableObject {
  async vapid(){
    let k = await this.ctx.storage.get('vapid');
    if (!k){
      const p = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
      k = { pub: b64(await crypto.subtle.exportKey('raw', p.publicKey)), jwk: await crypto.subtle.exportKey('jwk', p.privateKey) };
      await this.ctx.storage.put('vapid', k);
    }
    return k;
  }
  async publicKey(){ return (await this.vapid()).pub; }

  /* 同一部手机再点一次，会重新计时，不会打两通 */
  async schedule(job, delay = DELAY){
    const id = b64(await crypto.subtle.digest('SHA-256', enc.encode(job.endpoint)));
    await this.ctx.storage.put('job:' + id, { ...job, due: Date.now() + delay });
    await this.arm();
  }
  async arm(){
    const jobs = await this.ctx.storage.list({ prefix: 'job:' });
    if (jobs.size) await this.ctx.storage.setAlarm(Math.min(...[...jobs.values()].map(j => j.due)));
  }
  async alarm(){
    const jobs = await this.ctx.storage.list({ prefix: 'job:' }), now = Date.now();
    for (const [id, job] of jobs){
      if (job.due > now) continue;
      await this.ctx.storage.delete(id);      // 先删再发，出错也不会重复打
      try { const r = await this.push(job); console.log('push', new URL(job.endpoint).hostname, r.status, r.ok ? '' : await r.text()); }
      catch (e){ console.log('push failed', e.message); }
    }
    await this.arm();
  }
  async push(job){
    const k = await this.vapid();
    const key = await crypto.subtle.importKey('jwk', k.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    const head = b64(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
    const body = b64(enc.encode(JSON.stringify({ aud: new URL(job.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 3600, sub: job.site })));
    const sig = b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(head + '.' + body)));
    return fetch(job.endpoint, { method: 'POST',
      headers: { authorization: `vapid t=${head}.${body}.${sig}, k=${k.pub}`, 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '120', urgency: 'high' },
      body: await encrypt(JSON.stringify({ type: 'call' }), unb64(job.p256dh), unb64(job.auth)) });
  }
}

/* 推送内容加密（RFC 8291，aes128gcm） */
async function encrypt(text, ua, auth){
  const hkdf = async (salt, ikm, info, n) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const as = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, pair.privateKey, 256));
  const ikm = await hkdf(auth, secret, cat(enc.encode('WebPush: info\0'), ua, as), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, cat(enc.encode(text), new Uint8Array([2]))));
  return cat(salt, new Uint8Array([0, 0, 16, 0, as.length]), as, data);
}
