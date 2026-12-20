/* room.js: the 3D bedroom, as a module of its own.
   The game only talks to it through the functions returned by createRoom(). */
window.createRoom = function (canvas) {
const T = THREE;
const renderer = new T.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputEncoding = T.sRGBEncoding;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;

const scene = new T.Scene();
scene.background = new T.Color('#07060a');
const cam = new T.PerspectiveCamera(70, 1, 0.05, 30);
cam.rotation.order = 'YXZ';
const EYE = new T.Vector3(0, 1.22, 1.62), LIE = new T.Vector3(-.12, .84, 2.12);
cam.position.copy(EYE);

/* ---------- helpers ---------- */
const mat = (c, o = {}) => new T.MeshStandardMaterial(Object.assign({ color: c, roughness: .85, metalness: 0 }, o));
function box(w, h, d, m, x, y, z, parent = scene){ const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; parent.add(b); return b; }
function cyl(rt, rb, h, m, x, y, z, seg = 24, parent = scene){ const c = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg), m); c.position.set(x, y, z); c.castShadow = c.receiveShadow = true; parent.add(c); return c; }
function ball(r, m, x, y, z, s = [1, 1, 1], parent = scene){ const b = new T.Mesh(new T.SphereGeometry(r, 32, 20), m); b.position.set(x, y, z); b.scale.set(...s); b.castShadow = b.receiveShadow = true; parent.add(b); return b; }
function canvasTex(w, h, draw){ const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t; }
const V = (x, y, z) => new T.Vector3(x, y, z);
function limb(a, b, r, m, parent){
  const v = new T.Vector3().subVectors(b, a), len = v.length();
  const c = new T.Mesh(new T.CylinderGeometry(r, r * 1.1, len, 20), m);
  c.position.copy(a).addScaledVector(v, .5);
  c.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize());
  c.castShadow = c.receiveShadow = true; parent.add(c); return c;
}

/* ---------- room shell: 4.2 wide, 2.8 tall, 5 deep ---------- */
const W = 4.2, H = 2.8, D = 5, zF = -2.5, zB = 2.5;
const wallM = mat('#6f6478');
const floorTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#5a4436'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 8; i++){ g.fillStyle = i % 2 ? '#614a3b' : '#563f32'; g.fillRect(0, i * h / 8, w, h / 8 - 2); g.fillStyle = '#3d2c22'; g.fillRect(0, (i + 1) * h / 8 - 2, w, 2); g.fillRect((i * 197) % w, i * h / 8, 2, h / 8); }
});
floorTex.wrapS = floorTex.wrapT = T.RepeatWrapping; floorTex.repeat.set(2, 2.4);
const floor = new T.Mesh(new T.PlaneGeometry(W, D), mat('#ffffff', { map: floorTex, roughness: .7 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const ceil = new T.Mesh(new T.PlaneGeometry(W, D), mat('#4d4554')); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; scene.add(ceil);
function wall(w, h, x, y, z, ry){ const p = new T.Mesh(new T.PlaneGeometry(w, h), wallM); p.position.set(x, y, z); p.rotation.y = ry; p.receiveShadow = true; scene.add(p); return p; }
wall(W, H, 0, H / 2, zF, 0); wall(W, H, 0, H / 2, zB, Math.PI);
const rightWall = wall(D, H, W / 2, H / 2, 0, -Math.PI / 2); const rwNight = new T.Color('#3b3446').convertSRGBToLinear(), rwDay = new T.Color('#8f879c').convertSRGBToLinear(), rwLamp = new T.Color('#4b3f45').convertSRGBToLinear();
const rightM = new T.MeshBasicMaterial({ color: rwNight.clone(), toneMapped: false }); rightWall.material = rightM; rightWall.receiveShadow = false;
const wz = -0.4, ww = 1.3, wy0 = 0.95, wy1 = 2.2;
wall(zB - (wz + ww / 2), H, -W / 2, H / 2, (zB + wz + ww / 2) / 2, Math.PI / 2);
wall((wz - ww / 2) - zF, H, -W / 2, H / 2, (zF + wz - ww / 2) / 2, Math.PI / 2);
wall(ww, wy0, -W / 2, wy0 / 2, wz, Math.PI / 2);
wall(ww, H - wy1, -W / 2, (H + wy1) / 2, wz, Math.PI / 2);
const skirt = mat('#4a4150');
box(W, .1, .02, skirt, 0, .05, zF + .01); box(.02, .1, D, skirt, W / 2 - .01, .05, 0); box(W, .1, .02, skirt, 0, .05, zB - .01);

/* ---------- window: night and day skies ---------- */
const nightSky = canvasTex(512, 512, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0b1026'); gr.addColorStop(1, '#2a3156'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = '#dfe4ef';
  for (let i = 0; i < 70; i++){ g.globalAlpha = .3 + (i % 5) / 8; g.fillRect((i * 137) % w, (i * 263) % (h * .7), 1.6, 1.6); }
  g.globalAlpha = 1; g.beginPath(); g.arc(w * .62, h * .28, 34, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#121633'; g.beginPath(); g.arc(w * .62 + 14, h * .28 - 8, 30, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#0d0b18'; g.beginPath(); g.moveTo(0, h * .82); for (let x = 0; x <= w; x += 32) g.lineTo(x, h * (.78 + .05 * Math.sin(x / 40))); g.lineTo(w, h); g.lineTo(0, h); g.fill();
});
const daySky = canvasTex(512, 512, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#9fc0e2'); gr.addColorStop(1, '#f1dcc6'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = '#6f7f74'; g.beginPath(); g.moveTo(0, h * .82); for (let x = 0; x <= w; x += 32) g.lineTo(x, h * (.78 + .05 * Math.sin(x / 40))); g.lineTo(w, h); g.lineTo(0, h); g.fill();
});
const dawnSky = canvasTex(512, 512, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#6d6f9c'); gr.addColorStop(1, '#f0b99a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = '#2e2838'; g.beginPath(); g.moveTo(0, h * .82); for (let x = 0; x <= w; x += 32) g.lineTo(x, h * (.78 + .05 * Math.sin(x / 40))); g.lineTo(w, h); g.lineTo(0, h); g.fill();
});
function skyPlane(tex, dx, transparent){ const m = new T.MeshBasicMaterial({ map: tex, transparent, opacity: transparent ? 0 : 1, depthWrite: !transparent }); const p = new T.Mesh(new T.PlaneGeometry(3, 2.4), m); p.position.set(-W / 2 - 1.2 + dx, 1.55, wz); p.rotation.y = Math.PI / 2; scene.add(p); return m; }
skyPlane(nightSky, 0, false);
const dawnM = skyPlane(dawnSky, .01, true), dayM = skyPlane(daySky, .02, true);
const frameM = mat('#d9d2c8', { roughness: .6 });
box(.08, .06, ww + .12, frameM, -W / 2 + .02, wy0, wz); box(.08, .06, ww + .12, frameM, -W / 2 + .02, wy1, wz);
box(.08, wy1 - wy0, .06, frameM, -W / 2 + .02, (wy0 + wy1) / 2, wz - ww / 2); box(.08, wy1 - wy0, .06, frameM, -W / 2 + .02, (wy0 + wy1) / 2, wz + ww / 2);
box(.05, wy1 - wy0, .04, frameM, -W / 2 + .02, (wy0 + wy1) / 2, wz); box(.05, .04, ww, frameM, -W / 2 + .02, (wy0 + wy1) / 2 + .1, wz);
box(.22, .04, ww + .3, frameM, -W / 2 + .1, wy0 - .03, wz);
const curtM = mat('#3b4160', { roughness: 1, side: T.DoubleSide });
function curtain(z){ const g = new T.PlaneGeometry(.55, 2.35, 20, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 22) * .035); g.computeVertexNormals(); const m = new T.Mesh(g, curtM); m.position.set(-W / 2 + .12, 1.42, z); m.rotation.y = Math.PI / 2; m.castShadow = true; scene.add(m); }
curtain(wz - ww / 2 - .2); curtain(wz + ww / 2 + .2);
cyl(.015, .015, ww + 1.1, mat('#2b2633', { metalness: .4 }), -W / 2 + .14, 2.55, wz, 8).rotation.x = Math.PI / 2;

/* ---------- door, front-right; it can stand ajar ---------- */
const dx = 1.25, dW = .9, dH = 2.05;
const doorPivot = new T.Group(); doorPivot.position.set(dx + dW / 2, 0, zF + .03); scene.add(doorPivot);
const doorM = mat('#d6cfc4', { roughness: .55 }), panelM = mat('#cbc3b7', { roughness: .55 });
const doorG = new T.Group(); doorG.position.set(-dW / 2, 0, 0); doorPivot.add(doorG);
box(dW, dH, .05, doorM, 0, dH / 2 + .01, 0, doorG);
box(dW - .2, .8, .012, panelM, 0, 1.45, .03, doorG); box(dW - .2, .8, .012, panelM, 0, .55, .03, doorG);
ball(.035, mat('#b9a07a', { metalness: .8, roughness: .3 }), -dW / 2 + .1, 1.0, .06, [1, 1, 1], doorG);
const hallGlow = new T.Mesh(new T.PlaneGeometry(dW, dH), new T.MeshBasicMaterial({ color: '#f3c99a' }));
hallGlow.position.set(dx, dH / 2, zF - .005); scene.add(hallGlow);
const trimM = mat('#e2dbd1', { roughness: .5 });
box(.08, dH + .08, .06, trimM, dx - dW / 2 - .04, (dH + .08) / 2, zF + .03); box(.08, dH + .08, .06, trimM, dx + dW / 2 + .04, (dH + .08) / 2, zF + .03); box(dW + .16, .08, .06, trimM, dx, dH + .04, zF + .03);
const slit = new T.Mesh(new T.PlaneGeometry(dW - .04, .012), new T.MeshBasicMaterial({ color: '#f3c99a' })); slit.position.set(dx, .006, zF + .061); scene.add(slit);
const hall = new T.SpotLight('#f3c99a', .5, 4, .9, 1, 2); hall.position.set(dx, .9, zF - .3); hall.target.position.set(dx - .3, 0, zF + 1.5); scene.add(hall, hall.target);
const doorAnchor = new T.Vector3(dx, 1.5, zF + .05);
/* a soft ring on the door when someone is talking behind it */
const ringM = new T.MeshBasicMaterial({ color: '#f2b48f', transparent: true, opacity: 0 });
const ring = new T.Mesh(new T.RingGeometry(.2, .23, 48), ringM); ring.position.set(dx, 1.5, zF + .1); scene.add(ring);

/* ---------- bed ---------- */
const bedM = mat('#3b3243'), sheetM = mat('#d8d3dc', { roughness: .95 }), duvetM = mat('#8c8fb2', { roughness: 1 });
box(1.7, .32, 2.2, bedM, 0, .2, 1.35); box(1.6, .2, 2.1, sheetM, 0, .45, 1.35); box(1.8, 1.1, .08, bedM, 0, .6, 2.46);
const duvG = new T.BoxGeometry(1.66, .16, 1.5, 24, 4, 24), dp = duvG.attributes.position;
for (let i = 0; i < dp.count; i++){ const x = dp.getX(i), z = dp.getZ(i), y = dp.getY(i); const legs = Math.exp(-((x + .2) ** 2) * 18) + Math.exp(-((x - .2) ** 2) * 18); if (y > 0) dp.setY(i, y + .09 * legs * (1 - Math.abs(z) / .9) + .02 * Math.sin(x * 9 + z * 7)); }
duvG.computeVertexNormals();
const duv = new T.Mesh(duvG, duvetM); duv.position.set(0, .6, .72); duv.castShadow = duv.receiveShadow = true; scene.add(duv);
ball(.32, mat('#efeaf1', { roughness: 1 }), -.42, .72, 2.28, [1, .45, .55]); ball(.32, mat('#efeaf1', { roughness: 1 }), .42, .72, 2.28, [1, .45, .55]);
/* the partner, asleep under the duvet on the right */
const partner = new T.Group(); scene.add(partner);
ball(.3, duvetM, .62, .66, 1.25, [.55, .5, 2.6], partner);
ball(.11, mat('#3a2f2c', { roughness: 1 }), .62, .78, 2.12, [1, .9, 1.1], partner);
/* the partner sitting up against the headboard, feeding the baby with a bottle */
const pUp = new T.Group(); scene.add(pUp); pUp.visible = false;
const pM = mat('#56607a', { roughness: 1 });
ball(.2, pM, .62, 1.0, 1.95, [1.05, 1.5, .8], pUp);
ball(.1, mat('#c8a08a', { roughness: .8 }), .62, 1.42, 1.93, [1, 1.1, 1], pUp);
ball(.105, mat('#2b2422', { roughness: 1 }), .62, 1.47, 1.97, [1.03, .9, 1], pUp);
const pBaby = ball(.1, mat('#f3d9e2', { roughness: 1 }), .55, .86, 1.62, [1.6, .8, 1], pUp); pBaby.rotation.y = .5;
ball(.06, mat('#e9bfa3', { roughness: .8 }), .42, .9, 1.66, [1, 1, 1], pUp);
const pBottle = new T.Group(); pUp.add(pBottle); pBottle.position.set(.47, 1.0, 1.6); pBottle.rotation.set(0, 0, -1.1);
cyl(.026, .026, .13, new T.MeshStandardMaterial({ color: '#f4f1ea', transparent: true, opacity: .75, roughness: .2 }), 0, 0, 0, 16, pBottle);
cyl(.019, .027, .03, mat('#cfe0e8'), 0, .08, 0, 16, pBottle);

/* ---------- nightstand, lamp, clock (viewer's left) ---------- */
const nsM = mat('#5b4a5e');
box(.5, .55, .45, nsM, -1.2, .275, 1.75); box(.52, .03, .47, mat('#6b5870'), -1.2, .565, 1.75); box(.4, .015, .02, mat('#3e3342'), -1.2, .4, 1.52);
const lamp = new T.Group(); lamp.position.set(-1.25, .58, 1.82); scene.add(lamp);
cyl(.07, .09, .05, mat('#c9b9a6', { roughness: .4 }), 0, .025, 0, 24, lamp);
cyl(.012, .012, .3, mat('#a89276', { metalness: .6, roughness: .35 }), 0, .2, 0, 12, lamp);
const shadeOff = new T.Color('#b9ab9c'), shadeOn = new T.Color('#ffd3ad');
const shadeM = new T.MeshStandardMaterial({ color: '#d8cbbd', emissive: '#000000', roughness: .9, side: T.DoubleSide });
const shade = new T.Mesh(new T.CylinderGeometry(.1, .16, .19, 32, 1, true), shadeM); shade.position.y = .4; shade.castShadow = true; lamp.add(shade);
const bulb = new T.PointLight('#ffc999', 0, 5, 2); bulb.position.y = .38; bulb.castShadow = true; bulb.shadow.mapSize.set(1024, 1024); bulb.shadow.bias = -.004; bulb.shadow.radius = 4; lamp.add(bulb);
const clockTex = canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#16121c'; g.fillRect(0, 0, w, h); });
let clockText = '';
function drawClock(t){
  if (t === clockText) return; clockText = t;
  const c = clockTex.image, g = c.getContext('2d');
  g.fillStyle = '#16121c'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#ff7a5c'; g.font = '600 72px ui-monospace,Menlo,monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(t, c.width / 2, c.height / 2 + 4); clockTex.needsUpdate = true;
}
drawClock('0:00');
const clockBody = box(.14, .08, .06, mat('#2a2430'), -1.08, .62, 1.66); clockBody.rotation.y = 1.45;
const face = new T.Mesh(new T.PlaneGeometry(.12, .06), new T.MeshBasicMaterial({ map: clockTex })); face.position.set(0, 0, .031); clockBody.add(face);
const clockGlow = new T.PointLight('#ff7a5c', .06, .6, 2); clockGlow.position.set(-1.0, .63, 1.66); scene.add(clockGlow);
cyl(.03, .026, .1, new T.MeshStandardMaterial({ color: '#cfe0f0', transparent: true, opacity: .35, roughness: .05 }), -1.36, .63, 1.62, 20);

/* ---------- rest of the room ---------- */
const cribM = mat('#e7e1d8', { roughness: .6 });
const crib = new T.Group(); crib.position.set(1.45, 0, .2); scene.add(crib);
[[-.32, -.6], [.32, -.6], [-.32, .6], [.32, .6]].forEach(([x, z]) => box(.05, .95, .05, cribM, x, .475, z, crib));
for (const z of [-.6, .6]) box(.64, .04, .04, cribM, 0, .93, z, crib);
for (const x of [-.32, .32]) box(.04, .04, 1.2, cribM, x, .93, 0, crib);
for (const x of [-.32, .32]) for (let i = -5; i <= 5; i++) box(.02, .55, .02, cribM, x, .62, i * .1, crib);
box(.6, .1, 1.16, mat('#cdd6e2'), 0, .4, 0, crib);
const wardM = mat('#4f4358');
box(1.1, 2.1, .58, wardM, -1.45, 1.05, -2.18); box(.01, 1.9, .01, mat('#2e2734'), -1.45, 1.1, -1.88);
ball(.02, mat('#b9a07a', { metalness: .8 }), -1.5, 1.1, -1.87); ball(.02, mat('#b9a07a', { metalness: .8 }), -1.4, 1.1, -1.87);
const chair = new T.Group(); chair.position.set(-1.6, 0, .55); chair.rotation.y = .5; scene.add(chair);
const chM = mat('#5d5060', { roughness: 1 });
box(.7, .42, .7, chM, 0, .21, 0, chair); box(.7, .5, .14, chM, 0, .67, .3, chair); box(.12, .2, .7, chM, -.35, .52, 0, chair); box(.12, .2, .7, chM, .35, .52, 0, chair);
box(.4, .06, .3, mat('#c88d7c', { roughness: 1 }), .05, .45, -.05, chair);
const rug = new T.Mesh(new T.CircleGeometry(1, 48), mat('#5b5f7f', { roughness: 1 })); rug.rotation.x = -Math.PI / 2; rug.scale.set(1.2, .8, 1); rug.position.set(0, .005, -.6); rug.receiveShadow = true; scene.add(rug);
box(.6, .45, .03, mat('#d2c7b6'), -.4, 1.6, zF + .02);
const art = new T.Mesh(new T.PlaneGeometry(.5, .35), mat('#7d8fa8')); art.position.set(-.4, 1.6, zF + .04); scene.add(art);
box(1, .9, .5, mat('#ddd6cc', { roughness: .6 }), 1.82, .45, -.9).rotation.y = Math.PI / 2;
box(.5, .1, .8, mat('#b9cbd9', { roughness: 1 }), 1.82, .95, -.9);

/* the aunt: a quiet, faceless figure in a chair at the bedside (right) */
const aunt = new T.Group(); aunt.position.set(1.15, 0, 1.45); aunt.rotation.y = Math.PI / 2 + .25; scene.add(aunt);
const woodM = mat('#6a5446', { roughness: .7 }), auntM = mat('#7c6a7f', { roughness: 1 });
box(.44, .04, .42, woodM, 0, .45, 0, aunt); box(.44, .5, .04, woodM, 0, .72, .2, aunt);
[[-.2, -.18], [.2, -.18], [-.2, .18], [.2, .18]].forEach(([x, z]) => box(.03, .45, .03, woodM, x, .225, z, aunt));
ball(.2, auntM, 0, .76, .05, [1, 1.45, .8], aunt);
ball(.15, auntM, 0, .52, -.12, [1.1, .5, 1.4], aunt);
ball(.1, mat('#c8a08a', { roughness: .8 }), 0, 1.13, .02, [1, 1.1, 1], aunt);
ball(.105, mat('#2e2628', { roughness: 1 }), 0, 1.17, .05, [1.03, 1, 1], aunt);

/* ---------- the viewer's forearms and the baby ---------- */
const skin = mat('#d9a98c', { roughness: .7 }), sleeve = mat('#a7b1c7', { roughness: 1 });
const arms = new T.Group(); scene.add(arms);
limb(V(-.28, .98, 1.78), V(-.34, .74, 1.22), .05, sleeve, arms);
limb(V(-.34, .74, 1.22), V(.16, .73, 1.12), .042, sleeve, arms);
ball(.045, skin, .2, .74, 1.11, [1.3, .7, 1], arms);
limb(V(.3, .98, 1.8), V(.3, .75, 1.32), .05, sleeve, arms);
limb(V(.3, .75, 1.32), V(.06, .9, 1.2), .042, sleeve, arms);
const rhand = ball(.048, skin, .03, .93, 1.18, [1.2, .6, 1.1], arms);
/* a spit-up spot on the left sleeve, hidden until it happens */
const spot = ball(.04, mat('#f6f1e6', { roughness: .4 }), -.24, .79, 1.17, [1.4, .4, 1], arms); spot.visible = false;

const baby = new T.Group(); baby.position.set(-.02, .84, 1.16); baby.rotation.y = 1.35; scene.add(baby);
const swaddle = ball(.12, mat('#f3d9e2', { roughness: 1 }), 0, 0, 0, [1, .85, 2.1], baby);
const fold = ball(.1, mat('#ead0da', { roughness: 1 }), .02, .05, -.05, [1, .5, 1.6], baby);
const headG = new T.Group(); headG.position.set(-.01, .04, -.27); baby.add(headG);
ball(.075, mat('#e9bfa3', { roughness: .8 }), 0, 0, 0, [1, .95, 1.05], headG);
ball(.078, mat('#cfe0e8', { roughness: 1 }), 0, .01, -.055, [1.03, .95, .7], headG);
const eyeM = new T.MeshBasicMaterial({ color: '#5a3b34' });
for (const x of [-.024, .024]){ const e = new T.Mesh(new T.TorusGeometry(.01, .0025, 6, 12, Math.PI), eyeM); e.position.set(x, .068, .005); e.rotation.set(-Math.PI / 2, 0, Math.PI); headG.add(e); }
ball(.008, mat('#d39c8a'), 0, .073, .03, [1.3, .7, 1], headG);
const mouth = ball(.01, mat('#c98b84', { roughness: .6 }), 0, .066, .05, [1, .35, .6], headG);
const babyHand = ball(.022, mat('#e9bfa3'), .06, .07, -.1, [1, .8, 1], baby); babyHand.visible = false;
/* bottle (for formula) */
const bottle = new T.Group(); scene.add(bottle);
cyl(.028, .028, .14, new T.MeshStandardMaterial({ color: '#f4f1ea', transparent: true, opacity: .75, roughness: .2 }), 0, 0, 0, 20, bottle);
cyl(.02, .029, .03, mat('#cfe0e8'), 0, .085, 0, 20, bottle);
ball(.012, mat('#e8c9a6', { roughness: .5 }), 0, .11, 0, [1, 1.4, 1], bottle);
bottle.position.set(-.1, .96, 1.08); bottle.rotation.set(0, 0, 1.0); bottle.visible = false;
/* the crib baby, for when the baby sleeps in its own bed */
const cribBaby = ball(.18, mat('#f0e6dc', { roughness: 1 }), .05, .5, .25, [1, .35, 1.4], crib);

/* ---------- light ---------- */
const amb = new T.HemisphereLight('#5866a0', '#1a1420', .3); scene.add(amb);
const moon = new T.DirectionalLight('#9fb2e8', .45);
moon.position.set(-W / 2 - 2.5, 3.2, wz - .6); moon.target.position.set(.2, 0, .3);
moon.castShadow = true; moon.shadow.mapSize.set(1024, 1024);
Object.assign(moon.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: .5, far: 10 });
scene.add(moon, moon.target);
/* daylight from the clock: dark until 5:30, dawn to 7:30, full day by 9:00 */
const NIGHT = { amb: .3, ambC: new T.Color('#5866a0'), sun: .45, sunC: new T.Color('#9fb2e8') };
const DAY = { amb: .62, ambC: new T.Color('#cfc8dc'), sun: .95, sunC: new T.Color('#ffeeda') };
const DAWN_C = new T.Color('#f2c2a0');
function daylight(time){
  const m = /^(\d+):(\d+)/.exec(time || ''); if (!m) return 0;
  const h = +m[1] + m[2] / 60;
  if (h < 5.5 || h >= 20) return 0;
  if (h < 7.5) return (h - 5.5) / 2 * .5;
  if (h < 9) return .5 + (h - 7.5) / 1.5 * .5;
  return 1;
}

/* ---------- state ---------- */
const st = { lamp: false, lampT: 0, day: 0, dayT: 0, voices: null, voiceI: 0, voicePing: 0,
  baby: 'arms', mood: 'sleep', moodT: 0, feed: null, cry: 0, bounce: 0, lie: false, lieT: 0, partner: 'none', aunt: 'none' };
let onLampCb = () => {}, onVoiceCb = () => {}, onFrameCb = () => {}, onPersonCb = () => {};
function setLamp(on){ st.lamp = !!on; }
function set(s){
  if (s.time){ drawClock(s.time); st.day = daylight(s.time); }
  if ('lamp' in s) setLamp(s.lamp);
  if (s.baby) st.baby = s.baby;
  if (s.pose) setPose(s.pose);
  if (s.partner){ st.partner = s.partner; partner.visible = s.partner === 'asleep'; pUp.visible = s.partner === 'feeding'; }
  if (s.aunt){ st.aunt = s.aunt; aunt.visible = s.aunt === 'here'; }
  showBaby();
  if (s.door) st.doorTarget = s.door === 'ajar' ? -.55 : 0;
}
st.doorTarget = 0;
/* lying down puts the baby in the crib; the arms only show while she sits and holds it */
function showBaby(){
  const held = st.baby === 'arms' && !st.lie;
  baby.visible = arms.visible = held;
  cribBaby.visible = st.baby === 'crib' || (st.baby === 'arms' && st.lie);
  if (!held){ bottle.visible = false; if (st.feed){ const r = st.feed.res; st.feed = null; r(); } }
}
/* soothing from outside: level 1 = crying hard, 0 = asleep; sway = how much she is rocking */
function cry(level, sway = 0){
  st.held = level > 0; st.sway = sway;
  if (level > 0){ st.mood = 'cry'; st.cry = level; } else { st.mood = 'sleep'; st.cry = 0; }
}
function setPose(p){
  const lie = p === 'lie';
  if (lie === st.lie) return;
  st.lie = lie;
  if (lie){ ty = .15; tp = .32; } else { ty = 0; tp = -.12; }
  showBaby();
}

/* feeding: sucking slows down, then stops; resolves when the baby is full */
function feed(kind = 'hold', ms = 7000){
  setPose('sit'); st.baby = 'arms'; showBaby();
  st.mood = 'feed'; spot.visible = false; babyHand.visible = false;
  bottle.visible = kind === 'bottle';
  return new Promise(res => { st.feed = { t0: performance.now(), ms, res }; });
}
function reset(){
  if (st.feed){ const r = st.feed.res; st.feed = null; r(); }
  st.mood = 'sleep'; st.cry = 0; st.bounce = 0; st.held = false; st.sway = 0;
  spot.visible = false; babyHand.visible = false; bottle.visible = false;
  setVoices(null); look('front');
}
function react(id){
  st.mood = 'sleep'; st.cry = 0;
  if (id === 'crying'){ st.mood = 'cry'; st.cry = 1; }
  if (id === 'burp') st.bounce = 1;
  if (id === 'spit') spot.visible = true;
  if (id === 'grip') babyHand.visible = true;
}

/* ---------- looking around ---------- */
let yaw = 0, pitch = -.12, ty = 0, tp = -.12;
const clampY = v => Math.max(-2.6, Math.min(2.6, v)), clampP = v => st.lie ? Math.max(-.35, Math.min(1.3, v)) : Math.max(-1.25, Math.min(.75, v));
const LOOK = { up: [.15, .32], front: [0, -.12], baby: [.1, -.82], door: [-.29, -.05], lamp: [1.6, -.35], window: [1.25, .05] };
function look(name){ const l = LOOK[name]; if (l){ ty = l[0]; tp = l[1]; } }
let drag = null, moved = 0;
canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; moved = 0; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => {
  if (!drag) return;
  const k = 2.6 / canvas.clientHeight;
  ty = clampY(ty + (e.clientX - drag.x) * k); tp = clampP(tp + (e.clientY - drag.y) * k);
  moved += Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y);
  drag = { x: e.clientX, y: e.clientY };
});
const ray = new T.Raycaster(), ndc = new T.Vector2();
const doorHits = [doorG, hallGlow, ring];
canvas.addEventListener('pointerup', e => {
  if (drag && moved < 6){
    const r = canvas.getBoundingClientRect();
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(ndc, cam);
    if (ray.intersectObject(lamp, true).length){ setLamp(!st.lamp); onLampCb(st.lamp); }
    else if (voicesLeft() && ray.intersectObjects(doorHits, true).length) speak();
    else if (aunt.visible && ray.intersectObject(aunt, true).length) onPersonCb('aunt', st.aunt);
    else if ((partner.visible || pUp.visible) && ray.intersectObjects([partner, pUp], true).length) onPersonCb('partner', st.partner);
  }
  drag = null;
});
canvas.addEventListener('keydown', e => {
  const s = .12;
  if (e.key === 'ArrowLeft') ty = clampY(ty + s); else if (e.key === 'ArrowRight') ty = clampY(ty - s);
  else if (e.key === 'ArrowUp') tp = clampP(tp + s); else if (e.key === 'ArrowDown') tp = clampP(tp - s); else return;
  e.preventDefault();
});
function speak(){
  if (!voicesLeft()) return;
  const v = st.voices[st.voiceI]; st.voiceI++;
  if (v.kind === 'speech') st.voicePing = 1;
  onVoiceCb(v, st.voiceI);
}
function setVoices(list, from = 0){ st.voices = list && list.length ? list : null; st.voiceI = from; }
const voicesLeft = () => !!st.voices && st.voiceI < st.voices.length;

/* where the door is on screen, for speech bubbles and the "sound over there" sign */
const tmp = new T.Vector3();
const ANCHOR = { door: doorAnchor, aunt: new T.Vector3(1.1, 1.4, 1.45), partner: new T.Vector3(.62, 1.15, 1.95) };
function screenOf(name = 'door'){
  const a = ANCHOR[name] || doorAnchor;
  if (name === 'partner') a.set(.62, partner.visible ? .95 : 1.65, partner.visible ? 2.05 : 1.93);
  tmp.copy(a).project(cam);
  const toA = Math.atan2(-(a.x - cam.position.x), -(a.z - cam.position.z));
  let d = toA - yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
  const on = tmp.z < 1 && Math.abs(tmp.x) < .92 && Math.abs(tmp.y) < .92, front = tmp.z < 1 && Math.abs(tmp.x) < .95;
  return { x: (tmp.x + 1) / 2 * canvas.clientWidth, y: (1 - tmp.y) / 2 * canvas.clientHeight, on, front, side: d > 0 ? 'left' : 'right' };
}
const doorScreen = () => screenOf('door');

/* ---------- size + loop ---------- */
function resize(){ const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w / h < .8 ? 82 : 70; cam.updateProjectionMatrix(); }
const roomRO = new ResizeObserver(resize); roomRO.observe(canvas);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clk = new T.Clock();
let breath = 0, suckPhase = 0;
function frame(){
  const dt = Math.min(clk.getDelta(), .05), t = clk.elapsedTime;
  yaw += (ty - yaw) * Math.min(1, dt * 8); pitch += (tp - pitch) * Math.min(1, dt * 8);
  cam.rotation.set(pitch, yaw, 0);
  st.lieT += ((st.lie ? 1 : 0) - st.lieT) * Math.min(1, dt * 2.5);
  const L = st.lieT * st.lieT * (3 - 2 * st.lieT);
  if (still) cam.position.set(EYE.x + (LIE.x - EYE.x) * L, EYE.y + (LIE.y - EYE.y) * L, EYE.z + (LIE.z - EYE.z) * L);
  let rock = 0;
  /* feeding */
  let suck = 0;
  if (st.feed){
    const k = Math.min(1, (performance.now() - st.feed.t0) / st.feed.ms);
    const rate = 2.6 - 1.9 * k, amp = 1 - k * .85;
    suckPhase += dt * rate * Math.PI * 2;
    suck = Math.max(0, Math.sin(suckPhase)) * amp;
    if (k >= 1){ const r = st.feed.res; st.feed = null; bottle.visible = false; st.mood = 'full'; r(); }
  }
  if (st.mood === 'cry'){ if (!st.held) st.cry = Math.max(0, st.cry - dt * .09); rock = st.cry; if (st.cry === 0) st.mood = 'sleep'; }
  const breathRate = st.mood === 'feed' ? 2.6 : st.mood === 'cry' ? 3.4 : st.mood === 'full' ? 1.7 : 2.1;
  breath += dt * breathRate;
  if (!still){
    cam.position.set(EYE.x + (LIE.x - EYE.x) * L + Math.sin(t * .5) * .004 + Math.sin(t * 2.2) * .03 * rock, EYE.y + (LIE.y - EYE.y) * L + Math.sin(t * .9) * .003, EYE.z + (LIE.z - EYE.z) * L);
    swaddle.scale.y = .85 * (1 + Math.sin(breath) * .035);
    fold.scale.y = .5 * (1 + Math.sin(breath) * .05);
    headG.rotation.x = suck * .08 + (st.mood === 'cry' ? Math.sin(t * 9) * .05 * rock : 0);
    headG.rotation.z = st.mood === 'cry' ? Math.sin(t * 6) * .12 * rock : 0;
    st.swayT = (st.swayT || 0) + ((st.sway || 0) - (st.swayT || 0)) * Math.min(1, dt * 3);
    baby.rotation.z = Math.sin(t * 2.4) * .16 * st.swayT; baby.position.x = -.02 + Math.sin(t * 2.4) * .03 * st.swayT;
    mouth.scale.set(1 + (st.mood === 'cry' ? 1.2 * rock : 0), .35 + suck * .5 + (st.mood === 'cry' ? 1.8 * rock : 0), .6);
    if (st.bounce > 0){ st.bounce = Math.max(0, st.bounce - dt * 2.2); baby.position.y = .84 + Math.sin((1 - st.bounce) * Math.PI) * .02; }
    if (bottle.visible) bottle.position.y = .96 + suck * .006;
  }
  doorPivot.rotation.y += (st.doorTarget - doorPivot.rotation.y) * Math.min(1, dt * 3);
  st.lampT += ((st.lamp ? 1 : 0) - st.lampT) * Math.min(1, dt * 6);
  st.dayT += (st.day - st.dayT) * Math.min(1, dt * .6);
  const f = st.dayT;
  dawnM.opacity = Math.min(1, f * 2); dayM.opacity = Math.max(0, f * 2 - 1);
  amb.color.copy(NIGHT.ambC).lerp(DAY.ambC, f);
  moon.color.copy(NIGHT.sunC).lerp(f < .5 ? DAWN_C : DAY.sunC, f < .5 ? f * 2 : 1).lerp(DAY.sunC, Math.max(0, f * 2 - 1));
  bulb.intensity = st.lampT * 1.25;
  shadeM.emissive.setRGB(1, .72, .5).multiplyScalar(st.lampT * .9);
  shadeM.color.copy(shadeOff).lerp(shadeOn, st.lampT);
  amb.intensity = NIGHT.amb + (DAY.amb - NIGHT.amb) * f + st.lampT * .06;
  moon.intensity = NIGHT.sun + (DAY.sun - NIGHT.sun) * f - (1 - f) * st.lampT * .12;
  clockGlow.intensity = .06 * (1 - f);
  rightM.color.copy(rwNight).lerp(rwLamp, st.lampT * (1 - f) * .6).lerp(rwDay, f);
  /* door ring pulses while voices wait behind it */
  st.voicePing = Math.max(0, st.voicePing - dt);
  ringM.opacity = voicesLeft() ? .25 + .25 * Math.sin(t * 3) + st.voicePing * .4 : st.voicePing * .5;
  ring.scale.setScalar(1 + st.voicePing * .5);
  renderer.render(scene, cam);
  onFrameCb();
  requestAnimationFrame(frame);
}
resize();
requestAnimationFrame(frame);

return {
  set, feed, react, cry, reset, look, setVoices, voicesLeft, doorScreen, screenOf, setPose,
  isLying: () => st.lie,
  state: () => ({ baby: st.baby, lie: st.lie, partner: st.partner, aunt: st.aunt, held: baby.visible, crib: cribBaby.visible }),
  onPerson: f => { onPersonCb = f; },
  setLamp: on => setLamp(on),
  onLamp: f => { onLampCb = f; },
  onVoice: f => { onVoiceCb = f; },
  onFrame: f => { onFrameCb = f; }
};
};
