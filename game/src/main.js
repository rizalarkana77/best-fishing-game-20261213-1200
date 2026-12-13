'use strict';
/* =====================================================================
   DAWNLIGHT ANGLER — The Gilded Catch
   An original fishing game. Vanilla JS + canvas, no libraries, no
   assets, no network requests. Cast from the dock at dawn, read the
   water, hook what bites, fight it on the line without snapping it,
   log every catch, sell the basket at the dock shop and upgrade your
   gear before the sun goes down.
   ===================================================================== */
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const W = 1280, H = 720, WATER_Y = 338, FLOOR_Y = 692;
const AU = window.AnglerAudio;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

/* Deterministic RNG so screenshot scenes stage identically every load. */
let seed = 20261213;
function rnd() { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
const rr = (a, b) => a + rnd() * (b - a);
const pick = arr => arr[Math.floor(rnd() * arr.length)];

/* ---------------- Species (all names invented for this game) ------- */
const SPECIES = [
  { name: 'Sunscale Darter',  rarity: 0, wMin: 0.2, wMax: 0.9,  perKg: 14,  size: 34,  strength: 0.35, body: '#f2c14e', belly: '#ffe9b0', fin: '#d98a2b', pattern: 'stripe' },
  { name: 'Mistfin Perch',    rarity: 0, wMin: 0.4, wMax: 1.6,  perKg: 18,  size: 44,  strength: 0.45, body: '#7fb3a8', belly: '#dff3ec', fin: '#3f7d72', pattern: 'bars' },
  { name: 'Amber Trout',      rarity: 1, wMin: 0.8, wMax: 3.2,  perKg: 30,  size: 58,  strength: 0.62, body: '#c97b3d', belly: '#f6ddba', fin: '#8a4d20', pattern: 'spots' },
  { name: 'Jade Catfish',     rarity: 1, wMin: 1.5, wMax: 5.5,  perKg: 26,  size: 72,  strength: 0.72, body: '#4e7d5a', belly: '#cfe3c8', fin: '#2e5238', pattern: 'plain', whiskers: true },
  { name: 'Scarlet Snapper',  rarity: 2, wMin: 1.2, wMax: 4.6,  perKg: 52,  size: 66,  strength: 0.85, body: '#c93b3b', belly: '#ffd9c9', fin: '#7e1f24', pattern: 'stripe' },
  { name: 'Moonveil Eel',     rarity: 2, wMin: 0.9, wMax: 3.8,  perKg: 64,  size: 88,  strength: 0.9,  body: '#5a6fb8', belly: '#d7def8', fin: '#35457e', pattern: 'plain', eel: true },
  { name: 'Gilded Sturgeon',  rarity: 3, wMin: 4.0, wMax: 11.0, perKg: 95,  size: 104, strength: 1.15, body: '#d9a441', belly: '#fff0c4', fin: '#9a6a1c', pattern: 'scutes' },
  { name: 'Aurora Leviathan', rarity: 4, wMin: 8.0, wMax: 18.0, perKg: 160, size: 128, strength: 1.4,  body: '#3fa7a0', belly: '#e6fff6', fin: '#7a4fb0', pattern: 'aurora' },
];
const RARITY = ['Common', 'Fine', 'Rare', 'Epic', 'Legendary'];
const RARITY_COL = ['#cfd8dc', '#8fd18b', '#6ec3ff', '#d39bff', '#ffd54f'];

const UPGRADES = [
  { id: 'rod',  name: 'Willow Rod',    icon: '🎣', desc: 'Reel faster, tire fish sooner', base: 90 },
  { id: 'line', name: 'Braided Line',  icon: '🧵', desc: 'Tension red-line lasts longer', base: 80 },
  { id: 'bait', name: 'Honey Bait',    icon: '🍯', desc: 'Fish bite sooner, rarer visits', base: 70 },
  { id: 'luck', name: 'Dawn Charm',    icon: '🌅', desc: '+12% catch value per level',    base: 110 },
];

/* ---------------- Game state --------------------------------------- */
const DAY_LEN = 240; // seconds of daylight
const G = {
  mode: 'menu',           // menu | play | dayEnd
  phase: 'aim',           // aim | charge | fly | wait | bite | fight | caught
  overlay: null,          // null | 'log' | 'shop' | 'pause'
  scene: null,            // screenshot staging
  t: 0, dayT: 0.06,       // dayT 0=dawn 1=dusk
  anglerX: 300, face: 1, castAnim: 0, reelAnim: 0,
  mouse: { x: 820, y: 300, down: false },
  keys: {},
  power: 0, powerDir: 1,
  bait: null,             // {x,y,vx,vy,inWater,depth}
  hooked: null,           // fish object while fighting
  tension: 0, redTime: 0, slackTime: 0, fishDist: 0, fishStamina: 1,
  biteTimer: 0, waitTimer: 0, nibbleAt: 0, suitor: null,
  coins: 120, score: 0, catchCount: 0, log: [], soldValue: 0,
  upgrades: { rod: 0, line: 0, bait: 0, luck: 0 },
  quest: { text: 'Catch 6 fish today', kind: 'catch', target: 6, done: false, bonus: 150 },
  wind: 0.3, weather: 'Calm dawn', weatherT: 18, rain: 0,
  banner: '', bannerT: 0, toast: '', toastT: 0,
  lastCatch: null, caughtT: 0,
  particles: [], ripples: [], floaters: [], bubbles: [],
  buttons: [],
  stats: { casts: 0, hookedCount: 0, escaped: 0, snapped: 0, best: 0 },
};
let fish = [];
function spawnFish(n) {
  fish = [];
  for (let i = 0; i < n; i++) {
    const roll = rnd();
    const sp = roll < 0.34 ? SPECIES[0] : roll < 0.58 ? SPECIES[1] : roll < 0.74 ? SPECIES[2]
      : roll < 0.85 ? SPECIES[3] : roll < 0.93 ? SPECIES[4] : roll < 0.975 ? SPECIES[5] : SPECIES[6];
    fish.push(makeFish(sp, rr(430, 1240), rr(WATER_Y + 46, FLOOR_Y - 60)));
  }
}
function makeFish(sp, x, y) {
  return {
    sp, x, y, homeY: y, dir: rnd() < 0.5 ? -1 : 1,
    speed: rr(14, 34) * (sp.eel ? 1.25 : 1), wag: rr(0, TAU),
    scale: rr(0.8, 1.2), state: 'swim', fleeT: 0, jumpT: 0, vy: 0,
  };
}
spawnFish(15);
for (let i = 0; i < 42; i++) G.bubbles.push({ x: rr(360, 1270), y: rr(WATER_Y + 20, FLOOR_Y), r: rr(1, 3.4), s: rr(6, 20) });

const rodTip = () => {
  const bend = G.phase === 'fight' ? clamp(G.tension / 100, 0, 1) * 46
    : G.phase === 'charge' ? G.power * 0.22 : 6;
  const swing = G.castAnim > 0 ? Math.sin(G.castAnim * Math.PI) * -54 : 0;
  return { x: G.anglerX + 152 - bend * 0.55, y: 176 + bend + swing };
};
const basketValue = () => G.log.filter(e => !e.sold).reduce((s, e) => s + e.value, 0);
const dayValue = () => G.log.reduce((s, e) => s + e.value, 0);
function banner(txt, dur = 2.6) { G.banner = txt; G.bannerT = dur; }
function toast(txt, dur = 2.6) { G.toast = txt; G.toastT = dur; }
function floater(x, y, txt, col = '#ffe082', size = 22) {
  G.floaters.push({ x, y, txt, col, size, t: 0 });
}
function splash(x, y, n = 26, power = 1) {
  for (let i = 0; i < n; i++) G.particles.push({
    x, y, vx: rr(-90, 90) * power, vy: rr(-230, -50) * power,
    r: rr(1.4, 3.6), t: 0, life: rr(0.4, 0.9),
  });
  G.ripples.push({ x, y: WATER_Y + 3, r: 6, t: 0 });
  G.ripples.push({ x, y: WATER_Y + 3, r: 2, t: -0.18 });
}

/* ---------------- Catch / economy ---------------------------------- */
function landFish(f) {
  const sp = f.sp;
  const weight = +(rr(sp.wMin, sp.wMax) * f.scale).toFixed(1);
  const value = Math.max(3, Math.round(weight * sp.perKg * (1 + G.upgrades.luck * 0.12)));
  const entry = { name: sp.name, rarity: sp.rarity, weight, value, sold: false, clock: clockText() };
  G.log.push(entry); G.catchCount++; G.lastCatch = entry;
  G.score += value * 10 + sp.rarity * 250;
  G.stats.best = Math.max(G.stats.best, value);
  G.phase = 'caught'; G.caughtT = 2.6; G.hooked = null; G.bait = null; G.tension = 0;
  splash(f.x, WATER_Y, 34, 1.15);
  floater(clamp(f.x, 420, 980), WATER_Y - 92, `+${value} coins of fish!`, RARITY_COL[sp.rarity], 26);
  AU.caught(sp.rarity);
  checkQuest();
}
function checkQuest() {
  const q = G.quest; if (q.done) return;
  const prog = q.kind === 'catch' ? G.catchCount : dayValue();
  if (prog >= q.target) {
    q.done = true; G.coins += q.bonus; G.score += 1000;
    banner(`★ QUEST COMPLETE  +${q.bonus} coins ★`, 3.4); AU.quest();
  }
}
function clockText() {
  const mins = 360 + G.dayT * 780; // 06:00 -> 19:00
  const h = Math.floor(mins / 60), m = Math.floor(mins % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
function sellBasket() {
  const v = basketValue();
  if (v <= 0) { AU.deny(); toast('The basket is empty — catch something first!'); return; }
  G.log.forEach(e => { e.sold = true; });
  G.coins += v; G.soldValue += v; AU.coin();
  toast(`Sold the basket for ${v} coins. The shopkeeper nods approvingly.`);
  floater(640, 250, `+${v} coins`, '#ffd54f', 30);
}
function buyUpgrade(u) {
  const lvl = G.upgrades[u.id];
  if (lvl >= 5) { AU.deny(); toast(`${u.name} is already masterwork (Lv 5).`); return; }
  const cost = Math.round(u.base * Math.pow(1.65, lvl));
  if (G.coins < cost) { AU.deny(); toast(`Need ${cost} coins for ${u.name} Lv ${lvl + 1}. Sell some fish!`); return; }
  G.coins -= cost; G.upgrades[u.id]++; AU.buy();
  toast(`${u.name} upgraded to Lv ${G.upgrades[u.id]}!`);
}

/* ---------------- Simulation --------------------------------------- */
function startDay() {
  G.mode = 'play'; G.phase = 'aim'; G.overlay = null; G.dayT = 0.02;
  G.coins = 120; G.score = 0; G.catchCount = 0; G.log = []; G.soldValue = 0;
  G.upgrades = { rod: 0, line: 0, bait: 0, luck: 0 };
  G.quest = { text: 'Catch 6 fish today', kind: 'catch', target: 6, done: false, bonus: 150 };
  G.stats = { casts: 0, hookedCount: 0, escaped: 0, snapped: 0, best: 0 };
  G.bait = null; G.hooked = null; G.tension = 0; G.anglerX = 300;
  spawnFish(15);
  banner('☀ DAWN — the lake is waking. Cast your line! ☀', 3.2);
}
function castLine() {
  const tip = rodTip();
  const ang = Math.atan2(G.mouse.y - tip.y, G.mouse.x - tip.x);
  const clampedAng = clamp(ang, -1.25, -0.08);
  const speed = 360 + G.power * 6.4;
  G.bait = { x: tip.x, y: tip.y, vx: Math.cos(clampedAng) * speed + G.wind * 26,
             vy: Math.sin(clampedAng) * speed, inWater: false, depth: 0 };
  G.phase = 'fly'; G.castAnim = 1; G.stats.casts++; AU.cast();
}
function reelInEmpty() {
  G.bait = null; G.suitor = null; G.phase = 'aim'; G.tension = 0;
  toast('Reeled in. Aim with the mouse, hold to charge, release to cast.');
}
function hookFish(f) {
  G.hooked = f; f.state = 'hooked'; G.phase = 'fight'; G.stats.hookedCount++;
  G.fishDist = Math.hypot(f.x - G.anglerX, f.y - WATER_Y) * 0.72;
  G.fishStamina = 1; G.tension = 34; G.redTime = 0; G.slackTime = 0;
  G.bait = null; G.suitor = null;
  banner(`⚡ HOOKED: ${f.sp.name.toUpperCase()}! ⚡`, 2.2); AU.hook();
}
function loseFish(why) {
  const f = G.hooked;
  if (f) { f.state = 'swim'; f.fleeT = 2.4; f.dir = 1; }
  if (why === 'snap') { G.stats.snapped++; banner('💥 THE LINE SNAPPED! Ease off in the red! 💥', 2.8); AU.snap(); }
  else { G.stats.escaped++; banner('🌊 It slipped the hook — keep gentle tension! 🌊', 2.8); AU.escape(); }
  G.hooked = null; G.bait = null; G.phase = 'aim'; G.tension = 0;
}
const holding = () => G.mouse.down || !!G.keys[' '];

function update(dt) {
  G.t += dt;
  if (G.bannerT > 0) G.bannerT -= dt;
  if (G.toastT > 0) G.toastT -= dt;
  if (G.castAnim > 0) G.castAnim = Math.max(0, G.castAnim - dt * 2.4);
  // particles / ripples / floaters / bubbles always drift
  for (const p of G.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 640 * dt; }
  G.particles = G.particles.filter(p => p.t < p.life);
  for (const r of G.ripples) { r.t += dt; r.r += 46 * dt; }
  G.ripples = G.ripples.filter(r => r.t < 1.15);
  for (const f of G.floaters) { f.t += dt; f.y -= 34 * dt; }
  G.floaters = G.floaters.filter(f => f.t < 1.9);
  for (const b of G.bubbles) { b.y -= b.s * dt; if (b.y < WATER_Y + 8) { b.y = FLOOR_Y - 6; b.x = rr(380, 1265); } }

  // ambient fish
  for (const f of fish) {
    f.wag += dt * (f.state === 'hooked' ? 16 : 6);
    if (f.state === 'hooked' || G.scene) continue;
    if (f.fleeT > 0) { f.fleeT -= dt; f.x += f.dir * 150 * dt; }
    else if (f === G.suitor && G.bait && G.bait.inWater) {
      const dx = G.bait.x - f.x, dy = G.bait.y - f.y, d = Math.hypot(dx, dy) || 1;
      const sp = G.phase === 'bite' ? 0 : 62;
      f.x += dx / d * sp * dt; f.y += dy / d * sp * dt; f.dir = dx >= 0 ? 1 : -1;
    } else {
      f.x += f.dir * f.speed * dt;
      f.y += Math.sin(G.t * 0.9 + f.wag) * 7 * dt;
      f.y = clamp(f.y, WATER_Y + 34, FLOOR_Y - 44);
      if (f.x > 1252) f.dir = -1;
      if (f.x < 408) f.dir = 1;
    }
  }
  if (G.mode !== 'play' || G.overlay || G.scene) return;

  // daylight + weather
  G.dayT += dt / DAY_LEN;
  if (G.dayT >= 1) { G.dayT = 1; G.mode = 'dayEnd'; AU.dayEnd(); return; }
  G.weatherT -= dt;
  if (G.weatherT <= 0) {
    G.weatherT = rr(16, 30);
    const w = pick([['Calm', 0.1, 0], ['Soft breeze', 0.55, 0], ['Gusty wind', 1.15, 0],
                    ['Light rain — fish are bold!', 0.3, 1], ['Golden stillness', 0.02, 0]]);
    G.weather = w[0]; G.wind = w[1] * (rnd() < 0.5 ? -1 : 1); G.rain = w[2];
    if (G.rain) toast('🌧 Light rain dimples the lake — bites come faster.');
  }
  if (G.rain && rnd() < 0.5) G.ripples.push({ x: rr(400, 1260), y: WATER_Y + rr(2, 16), r: 2, t: 0 });

  // walk the dock
  const walk = (G.keys['a'] || G.keys['arrowleft'] ? -1 : 0) + (G.keys['d'] || G.keys['arrowright'] ? 1 : 0);
  if (walk && (G.phase === 'aim' || G.phase === 'charge')) {
    G.anglerX = clamp(G.anglerX + walk * 150 * dt, 196, 372); G.face = 1;
  }

  const tip = rodTip();
  switch (G.phase) {
    case 'aim':
      if (holding()) { G.phase = 'charge'; G.power = 0; G.powerDir = 1; }
      break;
    case 'charge':
      G.power += G.powerDir * 118 * dt;
      if (G.power >= 100) { G.power = 100; G.powerDir = -1; }
      if (G.power <= 0) { G.power = 0; G.powerDir = 1; }
      if (!holding()) castLine();
      break;
    case 'fly': {
      const b = G.bait;
      b.vy += 560 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.y >= WATER_Y && b.vy > 0) {
        b.y = WATER_Y + 4; b.inWater = true; G.phase = 'wait';
        G.waitTimer = rr(2.2, 5.2) * (1 - G.upgrades.bait * 0.11) * (G.rain ? 0.62 : 1);
        G.nibbleAt = G.waitTimer * rr(0.35, 0.6);
        splash(b.x, WATER_Y, 20, 0.8); AU.splash();
        // a curious fish is chosen; better bait draws rarer suitors
        const pool = fish.filter(f => f.state === 'swim');
        pool.sort((a, c) => Math.abs(a.x - b.x) - Math.abs(c.x - b.x));
        G.suitor = pool[Math.floor(rnd() * Math.min(pool.length, 4 + G.upgrades.bait))] || null;
      }
      if (b.x > 1274 || b.x < 30) reelInEmpty();
      break;
    }
    case 'wait': {
      const b = G.bait;
      b.depth = Math.min(1, b.depth + dt * 0.35);
      b.y = Math.min(FLOOR_Y - 30, b.y + 26 * dt);
      b.x += Math.sin(G.t * 1.7) * 4 * dt + G.wind * 2.2 * dt;
      G.waitTimer -= dt;
      if (G.nibbleAt > 0 && G.waitTimer < G.nibbleAt) {
        G.nibbleAt = -1; AU.nibble(); G.ripples.push({ x: b.x, y: WATER_Y + 3, r: 3, t: 0 });
        floater(b.x, WATER_Y - 34, '…nibble…', '#bfe9ff', 17);
      }
      if (G.waitTimer <= 0 && G.suitor) {
        G.phase = 'bite'; G.biteTimer = 1.05; AU.bite();
        splash(b.x, WATER_Y, 16, 0.7);
      } else if (G.waitTimer <= 0) reelInEmpty();
      if (holding()) reelInEmpty();
      break;
    }
    case 'bite':
      G.biteTimer -= dt;
      if (holding()) { hookFish(G.suitor); break; }
      if (G.biteTimer <= 0) {
        if (G.suitor) { G.suitor.fleeT = 1.6; G.suitor.dir = G.suitor.x > 700 ? 1 : -1; }
        banner('Too slow — it stole the bait! Press the instant you see ❗', 2.4);
        AU.escape(); reelInEmpty();
      }
      break;
    case 'fight': {
      const f = G.hooked, sp = f.sp;
      const reel = holding();
      const slack = G.keys['s'] || G.keys['arrowdown'];
      const pull = sp.strength * (0.55 + G.fishStamina * 0.75) * (1 + Math.sin(G.t * 2.3) * 0.35);
      if (reel) {
        G.reelAnim += dt * 14;
        if (rnd() < 0.5) AU.reel();
        G.tension += (12 + pull * 19) * dt;
        G.fishDist -= (84 + G.upgrades.rod * 16) * dt * (G.tension > 95 ? 0.4 : 1);
        if (G.tension > 30 && G.tension < 94) G.fishStamina -= dt * (0.1 + G.upgrades.rod * 0.016);
      } else if (slack) {
        G.tension -= 115 * dt; G.fishDist += 16 * dt;
      } else {
        G.tension += (pull * 14 - 27) * dt;
        G.fishDist += pull * 13 * dt;
        G.fishStamina = Math.min(1, G.fishStamina + dt * 0.016);
      }
      G.tension = clamp(G.tension, 0, 112);
      G.fishDist = clamp(G.fishDist, 60, 980);
      // fish position rides the end of the line, thrashing
      const ang = 0.32 + Math.sin(G.t * 1.9) * 0.16;
      const tx = G.anglerX + 40 + Math.cos(ang) * G.fishDist * 0.92;
      const ty = clamp(WATER_Y + 26 + Math.sin(ang) * G.fishDist * 0.52 + Math.sin(G.t * 3.1) * 20,
                       WATER_Y + 22, FLOOR_Y - 40);
      f.x = lerp(f.x, clamp(tx, 400, 1246), Math.min(1, dt * 3.2));
      f.y = lerp(f.y, ty, Math.min(1, dt * 3.2));
      f.dir = f.x > G.anglerX + 260 ? -1 : 1;
      // dramatic leap when close & strong
      f.jumpT -= dt;
      if (f.jumpT <= 0 && G.fishDist < 430 && G.fishStamina > 0.25 && rnd() < 0.008) {
        f.jumpT = rr(2.4, 4.5); f.vy = -330; splash(f.x, WATER_Y, 26, 1); AU.splash(true);
      }
      if (f.vy < 0 || f.y < WATER_Y + 20) {
        f.y += f.vy * dt; f.vy += 620 * dt;
        if (f.y >= WATER_Y + 24 && f.vy > 0) { f.vy = 0; splash(f.x, WATER_Y, 22, 0.9); AU.splash(); }
      }
      if (G.tension >= 100) { G.redTime += dt; if (rnd() < 0.3) AU.strain(); } else G.redTime = Math.max(0, G.redTime - dt * 1.6);
      if (G.tension <= 4) G.slackTime += dt; else G.slackTime = Math.max(0, G.slackTime - dt * 2);
      const redLimit = 0.85 + G.upgrades.line * 0.35;
      if (G.redTime > redLimit) { loseFish('snap'); break; }
      if (G.slackTime > 1.15) { loseFish('escape'); break; }
      if (G.fishDist <= 118 || (G.fishStamina <= 0 && G.fishDist < 300)) {
        f.x = clamp(f.x, 410, 900); landFish(f);
        // a fresh fish drifts in to replace the caught one
        const nf = makeFish(pick(SPECIES.slice(0, 6)), rr(900, 1240), rr(WATER_Y + 60, FLOOR_Y - 70));
        fish[fish.indexOf(f)] = nf;
      }
      break;
    }
    case 'caught':
      G.caughtT -= dt;
      if (G.caughtT <= 0 || holding()) G.phase = 'aim';
      break;
  }
}

/* ---------------- Input -------------------------------------------- */
function toGame(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
cv.addEventListener('pointermove', e => { const p = toGame(e); G.mouse.x = p.x; G.mouse.y = p.y; });
cv.addEventListener('pointerdown', e => {
  AU.unlock(); const p = toGame(e); G.mouse.x = p.x; G.mouse.y = p.y;
  for (const b of G.buttons) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { b.action(); return; }
  }
  G.mouse.down = true;
});
window.addEventListener('pointerup', () => { G.mouse.down = false; });
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  AU.unlock();
  if (k === 'm') { toast(AU.toggleMute() ? '🔇 Sound off' : '🔊 Sound on'); return; }
  if (G.mode === 'menu' && (k === ' ' || k === 'enter')) { startDay(); return; }
  if (G.mode === 'dayEnd' && (k === ' ' || k === 'enter')) { startDay(); return; }
  if (k === 'p' || k === 'escape') {
    G.overlay = G.overlay === 'pause' ? null : (G.overlay ? null : 'pause'); return;
  }
  if (k === 'l') { G.overlay = G.overlay === 'log' ? null : 'log'; AU.click(); return; }
  if (k === 'b') { G.overlay = G.overlay === 'shop' ? null : 'shop'; AU.click(); return; }
  if (G.overlay === 'shop' && ['1', '2', '3', '4'].includes(k)) { buyUpgrade(UPGRADES[+k - 1]); return; }
  if (G.overlay === 'shop' && k === 'enter') { sellBasket(); return; }
  G.keys[k] = true;
});
window.addEventListener('keyup', e => { G.keys[e.key.toLowerCase()] = false; });

/* ---------------- Drawing helpers ---------------------------------- */
function rrPath(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function panel(x, y, w, h, fill = 'rgba(16,28,44,0.88)', stroke = '#c9973f') {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
  rrPath(x, y, w, h, 14); ctx.fillStyle = fill; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,230,170,.35)'; ctx.lineWidth = 1;
  rrPath(x + 5, y + 5, w - 10, h - 10, 10); ctx.stroke();
  ctx.restore();
}
function text(str, x, y, size = 18, col = '#fff7e0', align = 'left', bold = false, font = 'Georgia,serif') {
  ctx.fillStyle = col; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.font = `${bold ? 'bold ' : ''}${size}px ${font}`;
  ctx.fillText(str, x, y);
}
function button(x, y, w, h, label, action, opts = {}) {
  const hot = G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  ctx.save();
  rrPath(x, y, w, h, 9);
  const g = ctx.createLinearGradient(x, y, x, y + h);
  if (opts.disabled) { g.addColorStop(0, '#4a4238'); g.addColorStop(1, '#332c24'); }
  else if (hot) { g.addColorStop(0, '#e8b34b'); g.addColorStop(1, '#b97a1e'); }
  else { g.addColorStop(0, '#8a5a2b'); g.addColorStop(1, '#65401c'); }
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = opts.disabled ? '#6b5f4c' : '#ffe1a0'; ctx.lineWidth = 1.6; ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, opts.size || 16, opts.disabled ? '#a99f8d' : '#fff8e6', 'center', true);
  ctx.restore();
  if (!opts.disabled && !G.scene) G.buttons.push({ x, y, w, h, action });
}
function mix(c1, c2, t) {
  const p = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const a = p(c1), b = p(c2);
  return `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join(',')})`;
}

/* ---------------- World drawing ------------------------------------ */
function drawSky() {
  const d = G.dayT;
  // dawn -> noon -> dusk keyframes
  const stops = d < 0.5
    ? [['#2b3a67', '#7ec8e3', d * 2], ['#e8836b', '#cfeef7', d * 2], ['#ffd9a0', '#eaf9ff', d * 2]]
    : [['#7ec8e3', '#3a3566', (d - 0.5) * 2], ['#cfeef7', '#b85c5c', (d - 0.5) * 2], ['#eaf9ff', '#ffb37a', (d - 0.5) * 2]];
  const g = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  g.addColorStop(0, mix(stops[0][0], stops[0][1], stops[0][2]));
  g.addColorStop(0.62, mix(stops[1][0], stops[1][1], stops[1][2]));
  g.addColorStop(1, mix(stops[2][0], stops[2][1], stops[2][2]));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, WATER_Y);
  // sun on its arc
  const sx = lerp(150, 1130, d), sy = 268 - Math.sin(d * Math.PI) * 196;
  const glow = ctx.createRadialGradient(sx, sy, 6, sx, sy, 130);
  glow.addColorStop(0, 'rgba(255,236,170,.95)'); glow.addColorStop(0.25, 'rgba(255,205,110,.55)');
  glow.addColorStop(1, 'rgba(255,190,90,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sx, sy, 130, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(sx, sy, 27, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffd76e'; ctx.beginPath(); ctx.arc(sx, sy, 22, 0, TAU); ctx.fill();
  // clouds
  ctx.fillStyle = 'rgba(255,250,240,.82)';
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 263 + G.t * (4 + Math.abs(G.wind) * 9)) % 1420) - 70;
    const cy = 52 + (i % 3) * 44, s = 0.8 + (i % 3) * 0.28;
    for (const [ox, oy, r] of [[0, 0, 30], [30, 6, 22], [-32, 8, 20], [8, -12, 20]]) {
      ctx.beginPath(); ctx.ellipse(cx + ox * s, cy + oy * s, r * s * 1.5, r * s * 0.62, 0, 0, TAU); ctx.fill();
    }
  }
  // birds
  ctx.strokeStyle = 'rgba(40,50,80,.75)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const bx = ((i * 310 + G.t * 17) % 1380) - 50, by = 84 + (i % 3) * 30 + Math.sin(G.t * 2 + i) * 5;
    const flap = Math.sin(G.t * 9 + i * 1.7) * 6;
    ctx.beginPath();
    ctx.moveTo(bx - 13, by + flap); ctx.quadraticCurveTo(bx - 4, by - 5, bx, by);
    ctx.quadraticCurveTo(bx + 4, by - 5, bx + 13, by + flap); ctx.stroke();
  }
  // far mountains + pine shore
  ctx.fillStyle = 'rgba(84,102,150,.55)';
  ctx.beginPath(); ctx.moveTo(330, WATER_Y);
  for (const [x, y] of [[470, 190], [580, 262], [700, 168], [820, 258], [950, 196], [1070, 272], [1180, 214], [1280, 268]])
    ctx.lineTo(x, y);
  ctx.lineTo(1280, WATER_Y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.8)';
  for (const [x, y] of [[700, 168], [470, 190], [950, 196]]) {
    ctx.beginPath(); ctx.moveTo(x - 22, y + 26); ctx.lineTo(x, y); ctx.lineTo(x + 22, y + 26);
    ctx.lineTo(x + 8, y + 18); ctx.lineTo(x, y + 27); ctx.lineTo(x - 9, y + 17); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#2e5d4b';
  ctx.beginPath(); ctx.moveTo(330, WATER_Y);
  for (let x = 330; x <= 1280; x += 38) ctx.lineTo(x + 19, WATER_Y - 34 - ((x * 7) % 29));
  ctx.lineTo(1280, WATER_Y); ctx.closePath(); ctx.fill();
  // pines on the far shore
  for (let i = 0; i < 16; i++) {
    const x = 400 + i * 56 + (i % 3) * 9, hgt = 40 + (i * 13) % 30;
    ctx.fillStyle = '#1e4636';
    for (let k = 0; k < 3; k++) {
      const wdt = 17 - k * 4, yy = WATER_Y - 6 - k * hgt * 0.3;
      ctx.beginPath(); ctx.moveTo(x - wdt, yy); ctx.lineTo(x, yy - hgt * 0.42); ctx.lineTo(x + wdt, yy); ctx.closePath(); ctx.fill();
    }
  }
}
function drawWater() {
  const g = ctx.createLinearGradient(0, WATER_Y, 0, H);
  g.addColorStop(0, '#2e8fa8'); g.addColorStop(0.25, '#1d6f8e');
  g.addColorStop(0.65, '#144e6e'); g.addColorStop(1, '#0a2f4a');
  ctx.fillStyle = g; ctx.fillRect(0, WATER_Y, W, H - WATER_Y);
  // sun glitter path
  const sx = lerp(150, 1130, G.dayT);
  ctx.save(); ctx.globalAlpha = 0.2; ctx.fillStyle = '#ffe9a8';
  for (let i = 0; i < 34; i++) {
    const y = WATER_Y + 6 + i * 7.6;
    const wdt = 10 + i * 1.7 + Math.sin(G.t * 3 + i * 1.9) * 11;
    const x = sx + Math.sin(i * 2.7 + G.t * 1.4) * (10 + i * 1.5);
    ctx.fillRect(x - wdt / 2, y, wdt, 2.4);
  }
  ctx.restore();
  // light rays underwater
  ctx.save(); ctx.globalAlpha = 0.10; ctx.fillStyle = '#bff1ff';
  for (let i = 0; i < 5; i++) {
    const x = 470 + i * 175 + Math.sin(G.t * 0.4 + i) * 18;
    ctx.beginPath(); ctx.moveTo(x, WATER_Y); ctx.lineTo(x + 52, WATER_Y);
    ctx.lineTo(x + 130, FLOOR_Y); ctx.lineTo(x + 30, FLOOR_Y); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // lake floor: sand, rocks, plants, a sunken rowboat silhouette
  ctx.fillStyle = '#8a7a52';
  ctx.beginPath(); ctx.moveTo(0, FLOOR_Y + 8);
  for (let x = 0; x <= W; x += 90) ctx.quadraticCurveTo(x + 45, FLOOR_Y - 8 - (x % 3) * 4, x + 90, FLOOR_Y + 6);
  ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5d6b72';
  for (const [x, wdt, hgt] of [[520, 90, 30], [860, 120, 38], [1150, 80, 26], [660, 54, 20]]) {
    ctx.beginPath(); ctx.ellipse(x, FLOOR_Y + 4, wdt / 2, hgt / 2, 0, Math.PI, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.16)';
    ctx.beginPath(); ctx.ellipse(x - wdt * 0.14, FLOOR_Y - hgt * 0.28, wdt * 0.24, hgt * 0.2, -0.3, 0, TAU); ctx.fill();
    ctx.fillStyle = '#5d6b72';
  }
  for (let i = 0; i < 26; i++) {
    const x = 390 + i * 35 + (i % 4) * 6, hgt = 44 + (i * 17) % 62;
    ctx.strokeStyle = i % 3 ? '#2f8f6a' : '#57b47e'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, FLOOR_Y + 4);
    ctx.quadraticCurveTo(x + Math.sin(G.t * 1.3 + i) * 9, FLOOR_Y - hgt * 0.55,
                         x + Math.sin(G.t * 1.3 + i + 0.8) * 15, FLOOR_Y - hgt);
    ctx.stroke();
  }
  // bubbles
  ctx.strokeStyle = 'rgba(210,245,255,.55)'; ctx.lineWidth = 1.2;
  for (const b of G.bubbles) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.stroke(); }
}
function drawSurface() {
  // animated surface line + wavelets
  ctx.strokeStyle = 'rgba(235,252,255,.9)'; ctx.lineWidth = 2.6; ctx.beginPath();
  for (let x = 0; x <= W; x += 14) {
    const y = WATER_Y + Math.sin(x * 0.045 + G.t * 2.6) * 2.4;
    x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(190,235,250,.4)'; ctx.lineWidth = 2;
  for (let i = 0; i < 22; i++) {
    const x = 360 + ((i * 137 + G.t * 22) % 900), y = WATER_Y + 12 + (i % 5) * 15;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 16, y - 4, x + 34, y); ctx.stroke();
  }
  // ripples
  for (const r of G.ripples) {
    if (r.t < 0) continue;
    ctx.strokeStyle = `rgba(230,250,255,${0.75 * (1 - r.t / 1.15)})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.26, 0, 0, TAU); ctx.stroke();
  }
  // rain streaks
  if (G.rain) {
    ctx.strokeStyle = 'rgba(200,230,255,.5)'; ctx.lineWidth = 1.6; ctx.beginPath();
    for (let i = 0; i < 70; i++) {
      const x = (i * 173 + G.t * 260) % 1320 - 20, y = (i * 97 + G.t * 560) % 720;
      ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 17);
    }
    ctx.stroke();
  }
  // splash particles
  ctx.fillStyle = 'rgba(235,250,255,.92)';
  for (const p of G.particles) {
    ctx.globalAlpha = 1 - p.t / p.life;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFish(f, alpha = 1) {
  const sp = f.sp, L = sp.size * f.scale, Hh = L * (sp.eel ? 0.2 : 0.42);
  ctx.save(); ctx.translate(f.x, f.y); ctx.scale(f.dir, 1);
  ctx.globalAlpha = alpha;
  if (f.state === 'hooked') ctx.rotate(Math.sin(G.t * 7) * 0.14 - 0.1);
  const wag = Math.sin(f.wag) * L * 0.14;
  // tail
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  ctx.moveTo(-L * 0.42, 0);
  ctx.quadraticCurveTo(-L * 0.72, -Hh * 0.72 + wag, -L * 0.78, -Hh * 0.78 + wag);
  ctx.quadraticCurveTo(-L * 0.62, wag * 0.6, -L * 0.78, Hh * 0.78 + wag);
  ctx.quadraticCurveTo(-L * 0.72, Hh * 0.72 + wag, -L * 0.42, 0);
  ctx.fill();
  // body
  const g = ctx.createLinearGradient(0, -Hh / 2, 0, Hh / 2);
  g.addColorStop(0, sp.body); g.addColorStop(0.55, sp.body); g.addColorStop(1, sp.belly);
  ctx.fillStyle = g; ctx.beginPath();
  ctx.moveTo(-L * 0.48, 0);
  ctx.quadraticCurveTo(-L * 0.1, -Hh * 0.62, L * 0.3, -Hh * 0.34);
  ctx.quadraticCurveTo(L * 0.52, -Hh * 0.08, L * 0.52, 0);
  ctx.quadraticCurveTo(L * 0.52, Hh * 0.12, L * 0.3, Hh * 0.36);
  ctx.quadraticCurveTo(-L * 0.1, Hh * 0.62, -L * 0.48, 0);
  ctx.fill();
  // patterns, clipped to the body
  ctx.save(); ctx.clip();
  if (sp.pattern === 'stripe') {
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.fillRect(-L * 0.5, -Hh * 0.1, L, Hh * 0.2);
    ctx.fillStyle = sp.fin; ctx.fillRect(-L * 0.5, Hh * 0.12, L, Hh * 0.09);
  } else if (sp.pattern === 'bars') {
    ctx.fillStyle = 'rgba(20,60,55,.4)';
    for (let i = 0; i < 4; i++) ctx.fillRect(-L * 0.32 + i * L * 0.2, -Hh / 2, L * 0.09, Hh);
  } else if (sp.pattern === 'spots') {
    ctx.fillStyle = 'rgba(90,40,10,.55)';
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.arc(-L * 0.36 + (i % 5) * L * 0.18, -Hh * 0.26 + Math.floor(i / 5) * Hh * 0.42, 3.2, 0, TAU);
      ctx.fill();
    }
  } else if (sp.pattern === 'scutes') {
    ctx.fillStyle = 'rgba(255,246,200,.85)';
    for (let i = 0; i < 6; i++) {
      const x = -L * 0.36 + i * L * 0.15;
      ctx.beginPath(); ctx.moveTo(x, -Hh * 0.3); ctx.lineTo(x + 7, 0); ctx.lineTo(x, Hh * 0.3); ctx.lineTo(x - 7, 0);
      ctx.closePath(); ctx.fill();
    }
  } else if (sp.pattern === 'aurora') {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = ['rgba(90,255,190,.4)', 'rgba(120,180,255,.4)', 'rgba(210,120,255,.4)', 'rgba(255,220,120,.35)'][i];
      ctx.beginPath();
      ctx.ellipse(-L * 0.2 + i * L * 0.16, Math.sin(i * 2.1) * Hh * 0.18, L * 0.2, Hh * 0.3, 0.4, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
  // dorsal + pectoral fins
  ctx.fillStyle = sp.fin;
  ctx.beginPath(); ctx.moveTo(-L * 0.14, -Hh * 0.42);
  ctx.quadraticCurveTo(L * 0.02, -Hh * 0.86, L * 0.2, -Hh * 0.4);
  ctx.quadraticCurveTo(L * 0.02, -Hh * 0.3, -L * 0.14, -Hh * 0.42); ctx.fill();
  ctx.save(); ctx.translate(L * 0.16, Hh * 0.22); ctx.rotate(0.7 + Math.sin(f.wag * 1.4) * 0.35);
  ctx.beginPath(); ctx.ellipse(0, Hh * 0.2, L * 0.07, Hh * 0.26, 0, 0, TAU); ctx.fill(); ctx.restore();
  // gill + eye + mouth
  ctx.strokeStyle = 'rgba(0,0,0,.28)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(L * 0.3, 0, Hh * 0.34, -1.1, 1.1); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(L * 0.4, -Hh * 0.14, Math.max(3, L * 0.055), 0, TAU); ctx.fill();
  ctx.fillStyle = '#14202e'; ctx.beginPath(); ctx.arc(L * 0.42, -Hh * 0.14, Math.max(1.8, L * 0.03), 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(L * 0.5, Hh * 0.06, L * 0.05, 0.4, 2.4); ctx.stroke();
  if (sp.whiskers) {
    ctx.strokeStyle = sp.belly; ctx.lineWidth = 2;
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(L * 0.48, Hh * 0.08);
      ctx.quadraticCurveTo(L * 0.66, Hh * 0.08 + s * Hh * 0.22, L * 0.78, s * Hh * 0.34); ctx.stroke();
    }
  }
  ctx.restore();
}
function drawDock() {
  // shop hut on the left shore
  ctx.fillStyle = '#6d4a2a'; ctx.fillRect(18, 196, 168, 118);
  ctx.fillStyle = '#7d5732';
  for (let i = 0; i < 6; i++) ctx.fillRect(18, 196 + i * 20, 168, 3);
  ctx.fillStyle = '#4a2f1a';
  ctx.beginPath(); ctx.moveTo(2, 200); ctx.lineTo(102, 138); ctx.lineTo(202, 200); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5d3c20';
  ctx.beginPath(); ctx.moveTo(14, 198); ctx.lineTo(102, 148); ctx.lineTo(190, 198); ctx.closePath(); ctx.fill();
  // window glow + door + sign
  ctx.fillStyle = '#ffd98a'; ctx.fillRect(38, 228, 42, 42);
  ctx.strokeStyle = '#4a2f1a'; ctx.lineWidth = 4; ctx.strokeRect(38, 228, 42, 42);
  ctx.beginPath(); ctx.moveTo(59, 228); ctx.lineTo(59, 270); ctx.moveTo(38, 249); ctx.lineTo(80, 249); ctx.stroke();
  ctx.fillStyle = '#54371f'; ctx.fillRect(118, 234, 44, 80);
  ctx.fillStyle = '#e8b34b'; ctx.beginPath(); ctx.arc(152, 276, 3.4, 0, TAU); ctx.fill();
  rrPath(30, 176, 144, 30, 6); ctx.fillStyle = '#3a2812'; ctx.fill();
  ctx.strokeStyle = '#e8b34b'; ctx.lineWidth = 2; ctx.stroke();
  text('🛒  DOCK SHOP', 102, 192, 18, '#ffd98a', 'center', true);
  // crates, barrel, lantern
  ctx.fillStyle = '#8a5a2b'; ctx.fillRect(196, 282, 34, 30); ctx.fillRect(202, 254, 28, 28);
  ctx.strokeStyle = '#5d3c20'; ctx.lineWidth = 2;
  ctx.strokeRect(196, 282, 34, 30); ctx.strokeRect(202, 254, 28, 28);
  ctx.fillStyle = '#7a4a22'; ctx.beginPath(); ctx.ellipse(248, 296, 15, 19, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#4a2f1a'; ctx.beginPath(); ctx.ellipse(248, 296, 15, 19, 0, 0, TAU); ctx.stroke();
  const lg = ctx.createRadialGradient(214, 214, 2, 214, 214, 46);
  lg.addColorStop(0, 'rgba(255,220,140,.9)'); lg.addColorStop(1, 'rgba(255,200,100,0)');
  ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(214, 214, 46, 0, TAU); ctx.fill();
  ctx.fillStyle = '#2c1c10'; ctx.fillRect(206, 200, 16, 24);
  ctx.fillStyle = '#ffdf94'; ctx.fillRect(209, 204, 10, 14);
  // shore + pier planks
  ctx.fillStyle = '#7c6a45'; ctx.beginPath();
  ctx.moveTo(0, 314); ctx.lineTo(300, 314); ctx.lineTo(360, WATER_Y + 26); ctx.lineTo(0, WATER_Y + 40);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5d7d43'; ctx.fillRect(0, 306, 292, 12);
  const deckY = 314;
  for (let x = 150; x < 442; x += 36) {
    ctx.fillStyle = (x / 36) % 2 ? '#96683a' : '#85592f';
    ctx.fillRect(x, deckY, 34, 13);
    ctx.strokeStyle = 'rgba(60,38,16,.6)'; ctx.lineWidth = 1.4; ctx.strokeRect(x, deckY, 34, 13);
  }
  ctx.fillStyle = '#6d4a2a';
  for (const px of [196, 292, 388, 432]) ctx.fillRect(px, deckY + 10, 13, 66);
  ctx.fillStyle = 'rgba(255,255,255,.25)';
  for (const px of [196, 292, 388, 432]) ctx.fillRect(px - 4, WATER_Y + 34, 21, 3);
  // moored rowboat bobbing by the pier
  const bob = Math.sin(G.t * 1.6) * 3, bx = 452, by = WATER_Y + 16 + bob;
  ctx.save(); ctx.translate(bx, by); ctx.rotate(Math.sin(G.t * 1.6 + 0.6) * 0.03);
  ctx.fillStyle = '#7a3b2e';
  ctx.beginPath(); ctx.moveTo(-58, -8); ctx.lineTo(58, -8); ctx.lineTo(40, 16); ctx.lineTo(-40, 16); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a4553f'; ctx.fillRect(-58, -13, 116, 7);
  ctx.fillStyle = '#e8dcc0'; ctx.fillRect(-30, -6, 60, 5);
  ctx.strokeStyle = '#5d3c20'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(16, -10); ctx.lineTo(52, 12); ctx.stroke();
  ctx.restore();
}
function drawAngler() {
  const x = G.anglerX, feetY = 314;
  const lean = G.phase === 'fight' ? -0.13 - G.tension / 900
    : G.phase === 'charge' ? -0.08 : G.castAnim > 0 ? Math.sin(G.castAnim * Math.PI) * 0.22 : 0.02;
  ctx.save(); ctx.translate(x, feetY); ctx.rotate(lean);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath();
  ctx.ellipse(4, 3, 30, 6, 0, 0, TAU); ctx.fill();
  // legs + boots
  ctx.strokeStyle = '#3d4a63'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-3, -52); ctx.lineTo(-13, -4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(5, -52); ctx.lineTo(17, -4); ctx.stroke();
  ctx.fillStyle = '#2c1c10';
  ctx.fillRect(-24, -8, 22, 8); ctx.fillRect(8, -8, 24, 8);
  // coat body
  const cg = ctx.createLinearGradient(0, -118, 0, -46);
  cg.addColorStop(0, '#c2572f'); cg.addColorStop(1, '#96401f');
  ctx.fillStyle = cg; ctx.beginPath();
  ctx.moveTo(-17, -46); ctx.quadraticCurveTo(-21, -96, -11, -114);
  ctx.quadraticCurveTo(2, -124, 15, -114); ctx.quadraticCurveTo(23, -92, 19, -46);
  ctx.quadraticCurveTo(0, -38, -17, -46); ctx.fill();
  ctx.fillStyle = '#e8b34b'; ctx.fillRect(-3, -112, 6, 62);
  ctx.fillStyle = '#5d3c20'; ctx.fillRect(-17, -56, 36, 8);
  // head + straw hat + scarf
  ctx.fillStyle = '#f0c08a'; ctx.beginPath(); ctx.arc(4, -130, 15, 0, TAU); ctx.fill();
  ctx.fillStyle = '#2c1c10'; ctx.beginPath(); ctx.arc(13, -132, 2.4, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#8a5a3a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(11, -122, 5, 0.3, 2.2); ctx.stroke();
  ctx.fillStyle = '#e3b959'; ctx.beginPath(); ctx.ellipse(3, -142, 27, 7, -0.06, 0, TAU); ctx.fill();
  ctx.fillStyle = '#d9a441'; ctx.beginPath(); ctx.ellipse(3, -148, 15, 10, 0, Math.PI, TAU); ctx.fill();
  ctx.fillStyle = '#7a3b2e'; ctx.fillRect(-12, -146, 30, 5);
  ctx.fillStyle = '#2e7d72'; ctx.beginPath();
  ctx.moveTo(-10, -116); ctx.lineTo(18, -116); ctx.lineTo(14, -104); ctx.lineTo(-6, -104); ctx.closePath(); ctx.fill();
  // arms to the rod grip
  const gripX = 34, gripY = -88 + (G.phase === 'fight' ? Math.sin(G.t * 9) * 2.4 : 0);
  ctx.strokeStyle = '#a34a26'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(10, -106); ctx.quadraticCurveTo(26, -100, gripX, gripY); ctx.stroke();
  ctx.strokeStyle = '#8f3f1f';
  ctx.beginPath(); ctx.moveTo(6, -100); ctx.quadraticCurveTo(20, -86, gripX - 12, gripY + 12); ctx.stroke();
  ctx.fillStyle = '#f0c08a';
  ctx.beginPath(); ctx.arc(gripX, gripY, 6, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(gripX - 12, gripY + 12, 5.4, 0, TAU); ctx.fill();
  ctx.restore();
  // rod (drawn in world space so the tip math matches the line)
  const tip = rodTip(), grip = { x: x + 34, y: feetY - 88 };
  ctx.strokeStyle = '#4a2f1a'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x + 14, feetY - 72);
  ctx.quadraticCurveTo(lerp(grip.x, tip.x, 0.55), lerp(grip.y, tip.y, 0.55) - 14, tip.x, tip.y);
  ctx.stroke();
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(grip.x, grip.y);
  ctx.quadraticCurveTo(lerp(grip.x, tip.x, 0.55), lerp(grip.y, tip.y, 0.55) - 14, tip.x, tip.y);
  ctx.stroke();
  // reel spool
  ctx.fillStyle = '#c9973f'; ctx.beginPath(); ctx.arc(grip.x - 8, grip.y + 14, 9, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#6d4a1a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(grip.x - 8, grip.y + 14, 9, 0, TAU); ctx.stroke();
  const ra = G.reelAnim;
  ctx.beginPath(); ctx.moveTo(grip.x - 8, grip.y + 14);
  ctx.lineTo(grip.x - 8 + Math.cos(ra) * 13, grip.y + 14 + Math.sin(ra) * 13); ctx.stroke();
}
function lineEnd() {
  if (G.hooked) return { x: G.hooked.x + G.hooked.dir * G.hooked.sp.size * G.hooked.scale * 0.5, y: G.hooked.y };
  if (G.bait) return { x: G.bait.x, y: G.bait.y };
  return null;
}
function drawLine() {
  const end = lineEnd(); if (!end) return;
  const tip = rodTip();
  const taut = G.phase === 'fight' ? clamp(G.tension / 100, 0, 1) : 0;
  const sag = lerp(64, 4, taut) + (G.phase === 'wait' ? 26 : 0);
  ctx.strokeStyle = taut > 0.86 ? 'rgba(255,120,110,.95)' : 'rgba(250,252,255,.92)';
  ctx.lineWidth = taut > 0.5 ? 2.4 : 1.8;
  ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo((tip.x + end.x) / 2, Math.max(tip.y, end.y) + sag * 0.4, end.x, end.y);
  ctx.stroke();
  if (G.bait && !G.hooked) {
    // bobber + hook + worm
    if (G.bait.inWater) {
      ctx.fillStyle = '#e23b3b'; ctx.beginPath(); ctx.arc(end.x, WATER_Y - 2, 7, Math.PI, TAU); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(end.x, WATER_Y - 2, 7, 0, Math.PI); ctx.fill();
    }
    ctx.strokeStyle = '#dfe7ee'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(end.x, end.y + 4, 6, 0.4, 4.4); ctx.stroke();
    ctx.strokeStyle = '#e58bb1'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(end.x - 5, end.y - 2);
    ctx.quadraticCurveTo(end.x + 6, end.y + 3, end.x - 2, end.y + 9); ctx.stroke();
  }
  if (G.phase === 'bite') {
    const bx = end.x, by = WATER_Y - 58 + Math.sin(G.t * 16) * 5;
    ctx.fillStyle = '#ffcf3f'; ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(bx, by, 21, 0, TAU); ctx.fill(); ctx.stroke();
    text('!', bx, by + 2, 34, '#7a3b00', 'center', true);
    text('PRESS SPACE / CLICK!', bx, by - 40, 20, '#ffffff', 'center', true);
  }
}

/* ---------------- HUD ---------------------------------------------- */
function drawHUD() {
  panel(12, 10, 842, 58, 'rgba(13,26,42,0.86)');
  text('🌅 Dawnlight Angler', 28, 30, 21, '#ffd98a', 'left', true);
  text(`${clockText()} · ${G.weather}`, 28, 54, 14.5, '#bfe0f2');
  // day progress sun bar
  rrPath(238, 22, 150, 12, 6); ctx.fillStyle = '#24344c'; ctx.fill();
  const dg = ctx.createLinearGradient(238, 0, 388, 0);
  dg.addColorStop(0, '#ffb37a'); dg.addColorStop(0.5, '#ffe082'); dg.addColorStop(1, '#ff8a65');
  rrPath(238, 22, Math.max(12, 150 * G.dayT), 12, 6); ctx.fillStyle = dg; ctx.fill();
  text('☀', 238 + 150 * G.dayT, 28, 15, '#fff3c4', 'center');
  text('day', 313, 52, 13, '#9fc6dd', 'center');
  // catch counted + coins + score
  text(`🐟 CATCH  ${G.catchCount}`, 452, 30, 23, '#ffffff', 'left', true);
  text(`basket ${basketValue()}c · day ${dayValue()}c`, 452, 54, 14.5, '#a8e6b0');
  text(`🪙 ${G.coins}`, 640, 30, 23, '#ffd54f', 'left', true);
  text(`score ${G.score}`, 640, 54, 14.5, '#bfe0f2');
  text(G.quest.kind === 'catch' ? `★ Quest: ${G.quest.target} fish` : `★ ${G.quest.text}`, 748, 30, 15.5, G.quest.done ? '#8fd18b' : '#ffe9b0', 'left', true);
  const qp = G.quest.kind === 'catch' ? G.catchCount : dayValue();
  text(G.quest.done ? 'quest complete ✓' : `${Math.min(qp, G.quest.target)}/${G.quest.target} · +${G.quest.bonus}c bonus`,
       748, 54, 14, '#bfe0f2');
  // buttons top-right of HUD bar
  button(872, 14, 92, 50, '📒 Log [L]', () => { G.overlay = G.overlay === 'log' ? null : 'log'; AU.click(); }, { size: 15 });
  button(972, 14, 104, 50, '🛒 Shop [B]', () => { G.overlay = G.overlay === 'shop' ? null : 'shop'; AU.click(); }, { size: 15 });
  button(1084, 14, 84, 50, '⏸ [P]', () => { G.overlay = G.overlay === 'pause' ? null : 'pause'; }, { size: 15 });
  button(1176, 14, 92, 50, AU.isMuted() ? '🔇 [M]' : '🔊 [M]', () => { AU.toggleMute(); }, { size: 15 });

  drawMiniLog();
  // bottom hint / meters bar
  panel(12, 664, 1256, 48, 'rgba(13,26,42,0.82)');
  let hint = 'Aim with mouse · HOLD mouse/Space to charge · release to cast · A/D walk the dock · L log · B shop';
  if (G.phase === 'wait') hint = 'The bait is sinking… watch for the ❗ then press Space / click instantly! (hold to reel in empty)';
  if (G.phase === 'bite') hint = '❗ IT BITES — PRESS SPACE / CLICK NOW! ❗';
  if (G.phase === 'fight') hint = 'FIGHT! HOLD mouse/Space to reel · release or S/↓ to ease tension · red = snap risk · slack = escape risk';
  if (G.phase === 'caught' && G.lastCatch)
    hint = `Landed a ${G.lastCatch.name} — ${G.lastCatch.weight} kg, worth ${G.lastCatch.value} coins. It is in today's log!`;
  text(hint, 28, 688, 16.5, '#eaf6ff', 'left', G.phase === 'bite' || G.phase === 'fight');
  if (G.phase === 'charge') {
    rrPath(880, 676, 330, 24, 8); ctx.fillStyle = '#24344c'; ctx.fill();
    const pg = ctx.createLinearGradient(880, 0, 1210, 0);
    pg.addColorStop(0, '#57b47e'); pg.addColorStop(0.65, '#ffd54f'); pg.addColorStop(1, '#e23b3b');
    rrPath(880, 676, 330 * G.power / 100, 24, 8); ctx.fillStyle = pg; ctx.fill();
    text(`CAST POWER ${Math.round(G.power)}%`, 1045, 688, 16, '#14202e', 'center', true);
  }
  if (G.phase === 'fight' && G.hooked) drawTension();
  if (G.bannerT > 0) {
    ctx.save(); ctx.globalAlpha = clamp(G.bannerT, 0, 1);
    panel(290, 84, 700, 52, 'rgba(58,36,10,0.9)', '#ffd54f');
    text(G.banner, 640, 111, 24, '#fff3c4', 'center', true);
    ctx.restore();
  }
  if (G.toastT > 0) {
    ctx.save(); ctx.globalAlpha = clamp(G.toastT, 0, 1);
    panel(340, 618, 600, 40, 'rgba(13,26,42,0.92)', '#6ec3ff');
    text(G.toast, 640, 639, 16.5, '#eaf6ff', 'center');
    ctx.restore();
  }
  for (const f of G.floaters) {
    ctx.save(); ctx.globalAlpha = clamp(1.9 - f.t, 0, 1);
    ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = 6;
    text(f.txt, f.x, f.y, f.size, f.col, 'center', true);
    ctx.restore();
  }
}
function drawTension() {
  const x = 806, y = 596, w = 420;
  panel(x - 14, y - 44, w + 28, 100, 'rgba(13,26,42,0.9)', G.tension >= 88 ? '#ff5252' : '#c9973f');
  if (G.tension < 88 && G.tension > 8)
    text(`🎣 LINE TENSION — ${G.hooked.sp.name}`, x, y - 24, 16.5, '#ffe9b0', 'left', true);
  rrPath(x, y - 8, w, 22, 8); ctx.fillStyle = '#24344c'; ctx.fill();
  // sweet zone
  ctx.fillStyle = 'rgba(87,180,126,.55)'; ctx.fillRect(x + w * 0.3, y - 8, w * 0.58, 22);
  ctx.fillStyle = 'rgba(226,59,59,.6)'; ctx.fillRect(x + w * 0.88, y - 8, w * 0.12, 22);
  const tg = ctx.createLinearGradient(x, 0, x + w, 0);
  tg.addColorStop(0, '#57b47e'); tg.addColorStop(0.7, '#ffd54f'); tg.addColorStop(1, '#ff5252');
  rrPath(x, y - 8, Math.max(10, w * clamp(G.tension, 0, 100) / 100), 22, 8);
  ctx.fillStyle = tg; ctx.fill();
  text(`${Math.round(G.tension)}%`, x + w / 2, y + 3, 16, '#14202e', 'center', true);
  // fish stamina
  text('fish stamina', x, y + 30, 14, '#bfe0f2');
  rrPath(x + 108, y + 21, w - 108, 15, 7); ctx.fillStyle = '#24344c'; ctx.fill();
  rrPath(x + 108, y + 21, Math.max(8, (w - 108) * G.fishStamina), 15, 7);
  ctx.fillStyle = '#6ec3ff'; ctx.fill();
  if (G.tension >= 88) text('⚠ EASE OFF — LINE ABOUT TO SNAP!', x + w / 2, y - 24, 17, '#ff8a80', 'center', true);
  else if (G.tension <= 8) text('⚠ TOO SLACK — IT WILL SHAKE FREE!', x + w / 2, y - 24, 17, '#ffd54f', 'center', true);
}
function drawMiniLog() {
  const x = 1012, y = 76, w = 256;
  const rows = G.log.slice(-4).reverse();
  const h = 66 + Math.max(1, rows.length) * 25;
  panel(x, y, w, h, 'rgba(20,32,24,0.88)', '#8fd18b');
  text("📒 TODAY'S LOG", x + 14, y + 20, 16, '#c8f2c0', 'left', true);
  text(`${G.catchCount} caught`, x + w - 14, y + 20, 15, '#ffe9b0', 'right', true);
  if (!rows.length) text('No fish yet — cast a line!', x + 14, y + 50, 15, '#bfe0f2');
  rows.forEach((e, i) => {
    const ry = y + 48 + i * 25;
    text(`🐟 ${e.name}`, x + 14, ry, 14.5, RARITY_COL[e.rarity], 'left', e.rarity >= 2);
    text(`${e.weight}kg · ${e.value}c${e.sold ? ' ✓' : ''}`, x + w - 14, ry, 14.5, '#fff7e0', 'right');
  });
  text(`Day's catch value: ${dayValue()} coins`, x + 14, y + h - 16, 15, '#ffd54f', 'left', true);
}

/* ---------------- Overlays ----------------------------------------- */
function dim() { ctx.fillStyle = 'rgba(6,14,24,0.55)'; ctx.fillRect(0, 0, W, H); }
function drawLogOverlay() {
  dim();
  const x = 300, y = 92, w = 680, h = 528;
  panel(x, y, w, h, 'rgba(18,34,28,0.96)', '#8fd18b');
  text("📒 THE DAY'S CATCH LOG", x + w / 2, y + 38, 30, '#c8f2c0', 'center', true);
  text(`${G.catchCount} fish counted today · total value ${dayValue()} coins · basket unsold ${basketValue()} coins`,
       x + w / 2, y + 72, 17, '#ffe9b0', 'center');
  ctx.strokeStyle = 'rgba(200,242,192,.4)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(x + 36, y + 92); ctx.lineTo(x + w - 36, y + 92); ctx.stroke();
  text('#', x + 48, y + 112, 15, '#9fc6dd', 'left', true);
  text('Species', x + 84, y + 112, 15, '#9fc6dd', 'left', true);
  text('Rarity', x + 330, y + 112, 15, '#9fc6dd', 'left', true);
  text('Weight', x + 452, y + 112, 15, '#9fc6dd', 'right', true);
  text('Value', x + 552, y + 112, 15, '#9fc6dd', 'right', true);
  text('Time', x + w - 44, y + 112, 15, '#9fc6dd', 'right', true);
  const rows = G.log.slice(-11);
  if (!rows.length) text('Nothing logged yet. The lake is full of promise — cast!', x + w / 2, y + 220, 19, '#bfe0f2', 'center');
  rows.forEach((e, i) => {
    const ry = y + 142 + i * 31;
    if (i % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fillRect(x + 30, ry - 14, w - 60, 28); }
    text(String(G.log.length - rows.length + i + 1), x + 48, ry, 16, '#bfe0f2');
    text(`🐟 ${e.name}`, x + 84, ry, 17, RARITY_COL[e.rarity], 'left', e.rarity >= 2);
    text(RARITY[e.rarity], x + 330, ry, 15.5, RARITY_COL[e.rarity]);
    text(`${e.weight} kg`, x + 452, ry, 16, '#fff7e0', 'right');
    text(`${e.value}c${e.sold ? ' ✓sold' : ''}`, x + 552, ry, 16, '#ffd54f', 'right');
    text(e.clock, x + w - 44, ry, 15, '#bfe0f2', 'right');
  });
  const best = G.log.reduce((a, e) => (!a || e.value > a.value ? e : a), null);
  text(best ? `Best of the day: ${best.name} — ${best.weight} kg for ${best.value} coins`
            : 'Sell the basket at the dock shop [B] to turn fish into coins.',
       x + w / 2, y + h - 58, 16.5, '#ffe9b0', 'center');
  button(x + w / 2 - 110, y + h - 44, 220, 36, 'Close log [L]', () => { G.overlay = null; AU.click(); });
}
function drawShopOverlay() {
  dim();
  const x = 262, y = 84, w = 756, h = 552;
  panel(x, y, w, h, 'rgba(42,28,14,0.97)', '#e8b34b');
  text('🛒 THE DOCK SHOP', x + w / 2, y + 38, 31, '#ffd98a', 'center', true);
  text(`"Fine catch you've got there, angler."   ·   You hold 🪙 ${G.coins} coins`,
       x + w / 2, y + 72, 17, '#ffe9b0', 'center');
  // sell basket card
  panel(x + 36, y + 92, w - 72, 78, 'rgba(20,40,30,0.92)', '#8fd18b');
  const unsold = G.log.filter(e => !e.sold);
  text(`🧺 Basket: ${unsold.length} fish worth ${basketValue()} coins`, x + 58, y + 118, 20, '#c8f2c0', 'left', true);
  text(unsold.length ? unsold.slice(-3).map(e => `${e.name} ${e.value}c`).join('  ·  ')
                     : 'Empty — go catch something worth selling!',
       x + 58, y + 148, 15, '#bfe0f2');
  button(x + w - 276, y + 106, 204, 50, `SELL ALL  +${basketValue()}c`, sellBasket,
         { size: 18, disabled: basketValue() <= 0 });
  // upgrades
  UPGRADES.forEach((u, i) => {
    const ux = x + 36 + (i % 2) * ((w - 72) / 2 + 8), uy = y + 188 + Math.floor(i / 2) * 128;
    const uw = (w - 72) / 2 - 8, lvl = G.upgrades[u.id];
    const cost = Math.round(u.base * Math.pow(1.65, lvl));
    panel(ux, uy, uw, 116, 'rgba(24,34,50,0.94)', '#6ec3ff');
    text(`${u.icon} ${u.name}`, ux + 18, uy + 26, 20, '#fff7e0', 'left', true);
    text('●'.repeat(lvl) + '○'.repeat(5 - lvl), ux + uw - 18, uy + 26, 17, '#ffd54f', 'right');
    text(u.desc, ux + 18, uy + 54, 15, '#bfe0f2');
    text(`Level ${lvl}/5`, ux + 18, uy + 82, 15, '#9fc6dd');
    button(ux + uw - 168, uy + 64, 150, 40,
           lvl >= 5 ? 'MAX ✓' : `Buy Lv ${lvl + 1} · ${cost}c [${i + 1}]`,
           () => buyUpgrade(u), { size: 15, disabled: lvl >= 5 || G.coins < cost });
  });
  text('Keys 1–4 buy · Enter sells the basket · B closes the shop', x + w / 2, y + h - 56, 15.5, '#bfe0f2', 'center');
  button(x + w / 2 - 120, y + h - 44, 240, 36, 'Back to fishing [B]', () => { G.overlay = null; AU.click(); });
}
function drawPause() {
  dim(); panel(440, 196, 400, 300);
  text('⏸ PAUSED', 640, 248, 34, '#ffd98a', 'center', true);
  text('The lake waits for no one —', 640, 292, 17, '#eaf6ff', 'center');
  text('but it will wait for you.', 640, 318, 17, '#eaf6ff', 'center');
  button(520, 348, 240, 48, 'Resume [P]', () => { G.overlay = null; }, { size: 18 });
  button(520, 408, 240, 48, 'Restart the day', () => { startDay(); }, { size: 18 });
}
function drawMenu() {
  dim();
  panel(316, 66, 648, 568, 'rgba(13,26,42,0.94)', '#ffd54f');
  text('🌅 DAWNLIGHT ANGLER 🌅', 640, 122, 40, '#ffd98a', 'center', true);
  text('— The Gilded Catch —', 640, 162, 21, '#bfe0f2', 'center', false);
  const lines = [
    'One dawn, one dock, one very patient lake.',
    'Aim with the mouse, hold to charge, release to cast.',
    'When the ❗ flashes, strike instantly — then fight the fish:',
    'reel hard in the green, ease off in the red, never let it slack.',
    'Every catch is counted and logged. Sell the basket at the',
    'dock shop, upgrade rod, line, bait and charm, and chase',
    'the legendary Aurora Leviathan before dusk.',
  ];
  lines.forEach((s, i) => text(s, 640, 208 + i * 27, 17.5, '#eaf6ff', 'center'));
  text('🖱 Mouse aim + hold/release cast & reel      ⌨ A/D walk · Space cast/reel · S ease', 640, 424, 15.5, '#ffe9b0', 'center', true);
  text('L catch log · B dock shop · P pause · M mute', 640, 450, 15.5, '#ffe9b0', 'center', true);
  button(490, 482, 300, 60, '🎣  START FISHING', () => { AU.unlock(); startDay(); }, { size: 22 });
  text('A complete day lasts about four minutes. Tight lines!', 640, 578, 15, '#9fc6dd', 'center');
}
function drawDayEnd() {
  dim();
  panel(336, 84, 608, 540, 'rgba(26,20,38,0.96)', '#ffb37a');
  text('🌇 DUSK — THE DAY IS DONE', 640, 140, 32, '#ffb37a', 'center', true);
  const best = G.log.reduce((a, e) => (!a || e.value > a.value ? e : a), null);
  const rows = [
    ['Fish caught & counted', String(G.catchCount)],
    ["Day's catch value", `${dayValue()} coins`],
    ['Coins in pocket', `🪙 ${G.coins}`],
    ['Final score', String(G.score)],
    ['Casts / hooked', `${G.stats.casts} / ${G.stats.hookedCount}`],
    ['Escaped / lines snapped', `${G.stats.escaped} / ${G.stats.snapped}`],
    ['Quest', G.quest.done ? 'Complete ★' : 'Unfinished'],
    ['Best fish', best ? `${best.name}, ${best.weight} kg (${best.value}c)` : '—'],
  ];
  rows.forEach(([k, v], i) => {
    const y = 196 + i * 38;
    if (i % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fillRect(386, y - 16, 508, 33); }
    text(k, 404, y, 18, '#bfe0f2');
    text(v, 876, y, 18, '#fff7e0', 'right', true);
  });
  const verdict = G.catchCount >= 10 ? '🏆 A legendary day on the dock!'
    : G.catchCount >= 6 ? '🎣 A fine day’s fishing, angler.'
    : G.catchCount >= 3 ? '🐟 A respectable basket. The lake approves.'
    : '🌊 The fish tell stories about you now. Tomorrow, revenge.';
  text(verdict, 640, 524, 19, '#ffe9b0', 'center', true);
  button(490, 548, 300, 54, '🌅 FISH ANOTHER DAWN', () => startDay(), { size: 19 });
}
function drawCaughtCard() {
  if (G.phase !== 'caught' || !G.lastCatch) return;
  const e = G.lastCatch, x = 452, y = 150, w = 376, h = 128;
  panel(x, y, w, h, 'rgba(16,36,28,0.95)', RARITY_COL[e.rarity]);
  text('🎉 CAUGHT & COUNTED!', x + w / 2, y + 28, 20, '#c8f2c0', 'center', true);
  text(e.name, x + w / 2, y + 60, 27, RARITY_COL[e.rarity], 'center', true);
  text(`${RARITY[e.rarity]} · ${e.weight} kg · worth ${e.value} coins`, x + w / 2, y + 92, 17, '#fff7e0', 'center');
  text(`Catch #${G.catchCount} in today's log`, x + w / 2, y + 114, 14.5, '#bfe0f2', 'center');
}

/* ---------------- Render ------------------------------------------- */
function drawAimGuide() {
  if (G.mode !== 'play' || G.overlay) return;
  if (G.phase !== 'aim' && G.phase !== 'charge') return;
  const tip = rodTip();
  const ang = clamp(Math.atan2(G.mouse.y - tip.y, G.mouse.x - tip.x), -1.25, -0.08);
  const power = G.phase === 'charge' ? G.power : 55;
  const speed = 360 + power * 6.4;
  let x = tip.x, y = tip.y, vx = Math.cos(ang) * speed, vy = Math.sin(ang) * speed;
  ctx.fillStyle = 'rgba(255,243,196,.85)';
  for (let i = 0; i < 42; i++) {
    vy += 560 * 0.055; x += vx * 0.055; y += vy * 0.055;
    if (y > WATER_Y) break;
    if (i % 2 === 0) { ctx.beginPath(); ctx.arc(x, y, 3.2, 0, TAU); ctx.fill(); }
  }
  if (y <= WATER_Y + 30) {
    ctx.strokeStyle = 'rgba(255,213,79,.9)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(x, WATER_Y + 3, 20, 6, 0, 0, TAU); ctx.stroke();
    text('cast lands here', x, WATER_Y - 18, 14, '#fff3c4', 'center', true);
  }
}
function render() {
  G.buttons = [];
  drawSky();
  drawWater();
  for (const f of fish) if (f !== G.hooked) drawFish(f, 0.96);
  if (G.hooked && G.hooked.y >= WATER_Y - 6) drawFish(G.hooked);
  drawDock();
  drawSurface();
  if (G.hooked && G.hooked.y < WATER_Y - 6) {
    // leaping fish: bright, arcing, droplets flying
    ctx.save();
    ctx.translate(G.hooked.x, G.hooked.y); ctx.rotate(-0.32);
    ctx.translate(-G.hooked.x, -G.hooked.y);
    drawFish(G.hooked);
    ctx.restore();
  }
  drawAngler();
  drawLine();
  drawAimGuide();
  if (G.mode === 'menu') { drawMenu(); return; }
  drawHUD();
  drawCaughtCard();
  if (G.overlay === 'log') drawLogOverlay();
  if (G.overlay === 'shop') drawShopOverlay();
  if (G.overlay === 'pause') drawPause();
  if (G.mode === 'dayEnd') drawDayEnd();
}

/* ---------------- Deterministic screenshot scenes ------------------ */
/* Real game states staged through the same state the player reaches:
   ?scene=cover|fight|log|shop                                       */
function stageScene(name) {
  seed = 20261213; spawnFish(15);
  G.scene = name; G.mode = 'play'; G.overlay = null; G.t = 4.2;
  const entry = (sp, weight, clock, sold = false) => ({
    name: sp.name, rarity: sp.rarity, weight,
    value: Math.round(weight * sp.perKg * 1.12), sold, clock,
  });
  const place = (i, spIdx, x, y, dir = 1, scale = 1) => {
    fish[i] = makeFish(SPECIES[spIdx], x, y);
    fish[i].dir = dir; fish[i].scale = scale; fish[i].wag = i * 1.3;
    return fish[i];
  };
  place(0, 2, 620, 520, 1, 1.05); place(1, 4, 1010, 428, -1, 0.9);
  place(2, 0, 520, 430, 1, 1); place(3, 5, 1080, 590, -1, 1);
  place(4, 1, 760, 620, 1, 1.1); place(5, 3, 1120, 430, -1, 0.95);
  if (name === 'cover') {
    G.dayT = 0.1; G.coins = 486; G.score = 8420; G.weather = 'Calm dawn';
    G.log = [entry(SPECIES[0], 0.7, '06:24', true), entry(SPECIES[1], 1.3, '06:41', true),
             entry(SPECIES[2], 2.4, '07:05'), entry(SPECIES[4], 2.9, '07:32'),
             entry(SPECIES[3], 3.8, '07:58'), entry(SPECIES[5], 2.2, '08:21')];
    G.catchCount = 6; G.quest.done = true;
    G.phase = 'fight'; G.tension = 72; G.fishStamina = 0.45; G.fishDist = 470;
    G.hooked = place(6, 6, 792, 246, -1, 1.18); G.hooked.state = 'hooked';
    splash(792, WATER_Y, 40, 1.25);
    G.particles.forEach(p => { p.t = 0.22; });
    banner('⚡ GILDED STURGEON ON THE LINE! ⚡', 999);
  } else if (name === 'fight') {
    G.dayT = 0.38; G.coins = 214; G.score = 3960; G.weather = 'Soft breeze'; G.wind = 0.55;
    G.log = [entry(SPECIES[1], 1.1, '08:02'), entry(SPECIES[2], 1.9, '08:37'),
             entry(SPECIES[0], 0.8, '09:04')];
    G.catchCount = 3;
    G.phase = 'fight'; G.tension = 91; G.fishStamina = 0.38; G.fishDist = 560;
    G.hooked = place(6, 4, 828, 472, -1, 1.22); G.hooked.state = 'hooked';
    splash(828, WATER_Y, 18, 0.8);
  } else if (name === 'log') {
    G.dayT = 0.55; G.coins = 392; G.score = 11240; G.weather = 'Golden stillness';
    G.log = [entry(SPECIES[0], 0.6, '06:18', true), entry(SPECIES[1], 1.4, '06:47', true),
             entry(SPECIES[2], 2.7, '07:26'), entry(SPECIES[3], 4.4, '08:03'),
             entry(SPECIES[4], 3.3, '08:49'), entry(SPECIES[5], 2.6, '09:31'),
             entry(SPECIES[2], 3.0, '10:12'), entry(SPECIES[6], 7.8, '11:04')];
    G.catchCount = 8; G.quest.done = true; G.phase = 'aim'; G.overlay = 'log';
  } else if (name === 'shop') {
    G.dayT = 0.3; G.coins = 318; G.score = 5870; G.weather = 'Soft breeze';
    G.log = [entry(SPECIES[0], 0.8, '06:31', true), entry(SPECIES[2], 2.2, '07:14', true),
             entry(SPECIES[4], 2.8, '08:02'), entry(SPECIES[3], 3.6, '08:40'),
             entry(SPECIES[5], 1.9, '09:17')];
    G.catchCount = 5;
    G.upgrades = { rod: 1, line: 1, bait: 2, luck: 0 };
    G.phase = 'aim'; G.overlay = 'shop';
  }
}
const sceneParam = new URLSearchParams(location.search).get('scene');
if (sceneParam && ['cover', 'fight', 'log', 'shop'].includes(sceneParam)) stageScene(sceneParam);

let lastTs = performance.now();
function frame(ts) {
  const dt = clamp((ts - lastTs) / 1000, 0, 0.05);
  lastTs = ts;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
