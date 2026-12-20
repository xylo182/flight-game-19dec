// Dusk Post — Archipelago Mail Run. Chase-view flight game: bank and climb
// with the arrow keys or mouse, set throttle with W/S, drop mail sacks with
// Space. Three seeded routes (golden hour, reversing monsoon, lighthouse
// night), postmark rings, island deliveries, storm cells, bird flocks, and
// a scored runway landing at the end of every route. Offline, no assets.

import { buildRoute, ROUTES, SCORE } from './world.js';
import { draw, projector } from './render.js';
import { PostAudio } from './audio.js';
import { clamp, lerp } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const muteBtn = document.getElementById('muteBtn');
const pauseBtn = document.getElementById('pauseBtn');
const audio = new PostAudio();

const params = new URLSearchParams(location.search);
const SEED = Number(params.get('seed') || 20261219);
const SHOT = params.get('shot'); // deterministic screenshot presets

let W = 1280, H = 480, DPR = 1;
function resize() {
  DPR = Math.min(1.6, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
}
window.addEventListener('resize', resize);
resize();

const state = {
  screen: 'title', // title | fly | routeDone | results
  paused: false,
  planeOffsetX: 0, planeOffsetY: 0,
  time: 0,
  routeIndex: 0,
  world: buildRoute(0, SEED),
  routeNames: ROUTES.map((r) => r.name.toUpperCase()),
  dist: 0, x: 0, alt: 900, speed: 92, heading: ROUTES[0].heading,
  bank: 0, pitch: 0, throttle: 0.62,
  wind: 0, windTarget: 0, windTimer: 8, windWarning: false,
  hull: 100, score: 0, routeScoreStart: 0,
  mailLeft: 2, delivered: 0, ringsHit: 0,
  routeResults: [], lastRoute: null, rankLine: '',
  objective: '', message: null, sack: null,
  particles: [], floaters: [],
  shakeX: 0, shakeY: 0, shake: 0, flash: 0,
  routeTime: 0, landed: false, landingLabel: '',
  keys: new Set(), mouse: null,
};

function announce(text) { statusEl.textContent = text; }

function showMessage(title, sub = '', seconds = 2.2) {
  state.message = { title, sub, until: state.time + seconds };
}

function burst(sx, sy, colour, count = 18, speed = 130) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + state.time;
    state.particles.push({
      x: sx, y: sy, vx: Math.cos(a) * speed * (0.4 + (i % 5) / 6),
      vy: Math.sin(a) * speed * 0.7 - 40, size: 2.4 + (i % 4),
      life: 0.8, maxLife: 0.8, colour,
    });
  }
}

function floater(sx, sy, text, colour = '#ffd98a', size = 21) {
  state.floaters.push({ x: sx, y: sy, text, colour, size, life: 1.5, maxLife: 1.5 });
}

function startRoute(index) {
  state.routeIndex = index;
  state.world = buildRoute(index, SEED);
  state.dist = 0; state.x = 0; state.alt = 900; state.speed = 92;
  state.heading = state.world.route.heading;
  state.bank = 0; state.pitch = 0; state.throttle = 0.62;
  state.wind = 0; state.windTarget = index === 1 ? 0.7 : 0; state.windTimer = 9;
  state.windWarning = false;
  state.hull = 100; state.mailLeft = 2; state.delivered = 0; state.ringsHit = 0;
  state.routeScoreStart = state.score;
  state.sack = null; state.landed = false; state.routeTime = 0;
  state.screen = 'fly'; state.paused = false; state.planeOffsetX = 0; state.planeOffsetY = 0;
  audio.intensity = 1;
  showMessage(state.world.route.name, state.world.route.brief.slice(0, 64).toUpperCase(), 3);
  announce(`${state.world.route.name}. ${state.world.route.brief}`);
}

function startGame() {
  state.score = 0;
  state.routeResults = [];
  startRoute(0);
}

function finishRoute(landingScore, landingLabel) {
  const routeScore = state.score - state.routeScoreStart;
  const result = {
    name: state.world.route.name,
    rings: state.ringsHit, ringsTotal: state.world.rings.length,
    delivered: state.delivered, deliveriesTotal: state.world.deliveries.length,
    landingLabel, hull: state.hull, score: routeScore,
  };
  state.routeResults.push(result);
  state.lastRoute = result;
  state.screen = 'routeDone';
  audio.intensity = 0;
  audio.routeDone();
  announce(`${result.name} complete. Score ${routeScore}.`);
}

function showResults() {
  const total = state.routeResults.reduce((sum, r) => sum + r.score, 0);
  const mail = state.routeResults.reduce((sum, r) => sum + r.delivered, 0);
  state.rankLine = total >= 5200
    ? 'Postmaster’s commendation — every island got its letters before dark.'
    : total >= 3800
      ? 'A fine day’s flying. The harbour master tips his cap.'
      : mail >= 4
        ? 'The mail got through, bumps and all. The islands thank you.'
        : 'Some letters will be late — the archipelago forgives, mostly.';
  state.screen = 'results';
  announce(`All routes complete. Total score ${total}.`);
}

// ---- flight model ---------------------------------------------------------
// Simple lift-and-wind physics: bank turns and slides the plane sideways,
// pitch trades speed for altitude, throttle sets the engine's push, and the
// monsoon wind shoves the whole aircraft until it reverses.
function updateFlight(dt) {
  const keys = state.keys;
  let bankTarget = 0, pitchTarget = 0;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) bankTarget -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) bankTarget += 1;
  if (keys.has('ArrowUp')) pitchTarget += 1;
  if (keys.has('ArrowDown')) pitchTarget -= 1;
  if (state.mouse && bankTarget === 0 && pitchTarget === 0) {
    bankTarget = clamp((state.mouse.x / W - 0.5) * 2.4, -1, 1);
    pitchTarget = clamp((0.52 - state.mouse.y / H) * 2.2, -1, 1);
    if (Math.abs(bankTarget) < 0.08) bankTarget = 0;
    if (Math.abs(pitchTarget) < 0.08) pitchTarget = 0;
  }
  state.bank = lerp(state.bank, bankTarget, 1 - Math.pow(0.0018, dt));
  state.pitch = lerp(state.pitch, pitchTarget, 1 - Math.pow(0.004, dt));
  if (keys.has('KeyW')) state.throttle = clamp(state.throttle + dt * 0.55, 0.15, 1);
  if (keys.has('KeyS')) state.throttle = clamp(state.throttle - dt * 0.55, 0.15, 1);

  // Monsoon wind: holds, warns, then reverses.
  const route = state.world.route;
  if (route.wind > 0) {
    state.windTimer -= dt;
    if (state.windTimer < 2.2 && !state.windWarning) {
      state.windWarning = true;
      showMessage('WIND SHIFTING', 'THE MONSOON IS ABOUT TO REVERSE', 2);
      audio.windShift();
    }
    if (state.windTimer <= 0) {
      state.windTarget = -state.windTarget || (state.wind >= 0 ? -0.8 : 0.8);
      state.windTimer = 11 + (state.routeIndex * 2);
      state.windWarning = false;
    }
    state.wind = lerp(state.wind, state.windTarget * route.wind, dt * 0.35);
  } else {
    state.wind = lerp(state.wind, 0, dt);
  }

  const targetSpeed = 58 + state.throttle * 72 - state.pitch * 16;
  state.speed = lerp(state.speed, targetSpeed, dt * 0.7);
  state.alt = clamp(state.alt + state.pitch * 330 * dt + (state.speed - 86) * 0.55 * dt, 60, 1750);
  state.x = clamp(state.x + (state.bank * 0.52 + state.wind * 0.30) * dt, -1.25, 1.25);
  state.heading = (route.heading + state.bank * 26 + state.wind * 9 + 360) % 360;
  const prevDist = state.dist;
  state.dist += state.speed * 0.62 * dt; // knots -> route metres, tuned for ~60 s routes
  state.routeTime += dt;

  checkEvents(prevDist);
  updateObjective();
}

function screenPoint(dist, x, alt) {
  return projector(W, H, state).point(dist, x, alt);
}

function checkEvents(prevDist) {
  const world = state.world;
  // Postmark rings.
  for (const ring of world.rings) {
    if (ring.state !== 'open' || prevDist >= ring.dist || state.dist < ring.dist) continue;
    const dx = Math.abs(state.x - ring.x);
    const dAlt = Math.abs(state.alt - ring.alt) / 1150;
    const miss = Math.hypot(dx, dAlt);
    const pt = screenPoint(ring.dist, ring.x, ring.alt);
    if (miss < ring.radius) {
      const centre = miss < ring.radius * 0.45;
      const points = centre ? SCORE.ringCentre : SCORE.ringEdge;
      ring.state = 'threaded';
      state.ringsHit++;
      state.score += points;
      audio.ring(centre);
      burst(pt.sx, pt.sy, centre ? '#ffd98a' : '#f2a541', centre ? 26 : 16);
      floater(pt.sx, pt.sy - 30, centre ? `POSTMARK +${points}` : `+${points}`);
      state.flash = Math.max(state.flash, 0.35);
    } else {
      ring.state = 'missed';
    }
  }
  // Storm cells and bird flocks.
  for (const hz of world.hazards) {
    if (hz.hit || prevDist >= hz.dist || state.dist < hz.dist) continue;
    const miss = Math.hypot(state.x - hz.x, (state.alt - hz.alt) / 1150);
    if (miss < hz.radius) {
      hz.hit = true;
      const damage = hz.type === 'storm' ? 14 : 8;
      state.hull = clamp(state.hull - damage, 5, 100);
      state.shake = hz.type === 'storm' ? 1 : 0.6;
      if (hz.type === 'storm') { audio.stormHit(); showMessage('STORM CELL!', `HULL ${Math.round(state.hull)}% — CLIMB OR DIVE CLEAR`, 1.8); }
      else { audio.birdHit(); showMessage('BIRD STRIKE!', `HULL ${Math.round(state.hull)}%`, 1.6); }
      burst(W / 2, H * 0.58, hz.type === 'storm' ? '#aebfe0' : '#f6e8c8', 22, 170);
    }
  }
  // A falling sack lands: score by distance to the post office.
  if (state.sack) {
    const sack = state.sack;
    sack.alt -= 620 * dtGlobal;
    sack.dist += state.speed * 0.30 * dtGlobal;
    sack.x += state.wind * 0.05 * dtGlobal;
    if (sack.alt <= 40) {
      const drop = sack.target;
      const err = Math.hypot((sack.dist - drop.dist) / 420, sack.x - drop.x);
      const pt = projector(W, H, state).ground(drop.dist, drop.x);
      if (err < 0.62) {
        drop.done = true;
        drop.accuracy = clamp(1 - err / 0.62, 0, 1);
        const points = SCORE.delivery + Math.round(SCORE.deliveryBonus * drop.accuracy);
        state.delivered++;
        state.score += points;
        audio.delivered();
        burst(pt.sx, pt.sy - 40, '#7ddba3', 30, 150);
        floater(pt.sx, pt.sy - 90, `DELIVERED +${points}`, '#7ddba3', 24);
        showMessage('MAIL DELIVERED', `${drop.name.toUpperCase()} · +${points}`, 2);
      } else {
        audio.missed();
        floater(pt.sx, pt.sy - 70, 'SPLASH — MISSED', '#ff9a7a', 20);
        showMessage('SACK IN THE SEA', 'LEAD THE TARGET — DROP EARLIER', 2);
      }
      state.sack = null;
    }
  }
  // Runway: crossing the threshold ends the route with a landing score.
  if (!state.landed && state.dist >= world.runwayDist) {
    state.landed = true;
    const lateral = Math.abs(state.x);
    const heightErr = Math.abs(state.alt - 140);
    const speedErr = Math.max(0, state.speed - 92);
    let landing = SCORE.landingMax
      - lateral * 620 - heightErr * 0.85 - speedErr * 7;
    landing = Math.round(clamp(landing, 60, SCORE.landingMax));
    const grade = landing >= 820 ? 3 : landing >= 600 ? 2 : landing >= 380 ? 1 : 0;
    const label = ['Bounced in — the post survived', 'Firm arrival', 'Smooth touchdown', 'Greaser — postmaster grade'][grade];
    const hullBonus = Math.round(state.hull * SCORE.hullPerPoint);
    const timeBonus = Math.round(clamp(SCORE.timeBonusMax - Math.max(0, state.routeTime - 62) * 6, 0, SCORE.timeBonusMax));
    state.score += landing + hullBonus + timeBonus;
    audio.touchdown(grade);
    state.shake = grade === 0 ? 0.9 : 0.35;
    burst(W / 2, H * 0.66, '#f6e8c8', 26, 120);
    showMessage(label.toUpperCase(), `LANDING +${landing} · HULL +${hullBonus} · TIME +${timeBonus}`, 3);
    setTimeout(() => finishRoute(landing, `${label} (+${landing})`), SHOT ? 0 : 1600);
    state.screen = 'landing';
  }
}

function updateObjective() {
  const world = state.world;
  const nextDrop = world.deliveries.find((d) => !d.done && d.dist > state.dist - 500);
  const toRunway = Math.max(0, Math.round(world.runwayDist - state.dist));
  if (state.dist > world.runwayDist - 950) {
    state.objective = `FINAL APPROACH · RWY ${String(Math.round(world.runwayHeading / 10)).padStart(2, '0')} · ${toRunway} M · SLOW + CENTRE`;
  } else if (nextDrop && nextDrop.dist - state.dist < 1150) {
    const range = Math.max(0, Math.round(nextDrop.dist - state.dist));
    state.objective = state.mailLeft > 0
      ? `DROP MAIL AT ${nextDrop.name.toUpperCase()} · ${range} M · SPACE`
      : `NO MAIL ABOARD · ${nextDrop.name.toUpperCase()} AHEAD`;
  } else {
    const nextRing = world.rings.find((r) => r.state === 'open' && r.dist > state.dist);
    state.objective = nextRing
      ? `THREAD THE POSTMARK RING · ${Math.max(0, Math.round(nextRing.dist - state.dist))} M`
      : `RUNWAY ${toRunway} M AHEAD`;
  }
}

function dropMail() {
  if (state.screen !== 'fly' || state.sack) return;
  if (state.mailLeft <= 0) { showMessage('NO MAIL ABOARD', 'BOTH SACKS ARE AWAY', 1.6); audio.missed(); return; }
  const target = state.world.deliveries.find((d) => !d.done && d.dist > state.dist - 300)
    || state.world.deliveries[state.world.deliveries.length - 1];
  state.mailLeft--;
  state.sack = { dist: state.dist + 30, x: state.x, alt: state.alt, target };
  audio.drop();
  announce('Mail sack away.');
}

// ---- input ----------------------------------------------------------------
window.addEventListener('keydown', (event) => {
  audio.unlock();
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(event.code)) event.preventDefault();
  if (event.repeat) return;
  state.keys.add(event.code);
  if (event.code === 'KeyM') toggleMute();
  if (event.code === 'KeyP' && state.screen === 'fly') togglePause();
  if (event.code === 'KeyR' && state.paused) { state.score = state.routeScoreStart; startRoute(state.routeIndex); }
  if (event.code === 'Space') dropMail();
  if (event.code === 'Enter') {
    audio.click();
    if (state.screen === 'title') startGame();
    else if (state.screen === 'routeDone') {
      if (state.routeIndex >= 2) showResults();
      else startRoute(state.routeIndex + 1);
    } else if (state.screen === 'results') startGame();
  }
});
window.addEventListener('keyup', (event) => state.keys.delete(event.code));
canvas.addEventListener('pointermove', (event) => {
  state.mouse = { x: event.clientX, y: event.clientY };
});
canvas.addEventListener('pointerdown', (event) => {
  audio.unlock();
  state.mouse = { x: event.clientX, y: event.clientY };
  if (state.screen === 'title') startGame();
  else if (state.screen === 'routeDone') {
    if (state.routeIndex >= 2) showResults(); else startRoute(state.routeIndex + 1);
  } else if (state.screen === 'results') startGame();
  else dropMail();
});
canvas.addEventListener('pointerleave', () => { state.mouse = null; });

function toggleMute() {
  audio.unlock();
  audio.setMuted(!audio.muted);
  muteBtn.textContent = audio.muted ? 'SOUND OFF' : 'SOUND ON';
  announce(audio.muted ? 'Sound off.' : 'Sound on.');
}
function togglePause() {
  state.paused = !state.paused;
  pauseBtn.textContent = state.paused ? '▶ RESUME' : 'II PAUSE';
}
muteBtn.addEventListener('click', toggleMute);
pauseBtn.addEventListener('click', () => { audio.unlock(); if (state.screen === 'fly') togglePause(); });

// ---- screenshot presets: exact, deterministic frames for the dossier -----
function applyShot(name) {
  const presets = {
    title: () => { state.screen = 'title'; state.dist = 1500; state.x = -0.1; state.alt = 920; state.bank = 0.18; state.planeOffsetX = 0.17; },
    cover: () => {
      state.screen = 'fly'; state.dist = 980; state.x = 0.12; state.alt = 880;
      state.bank = 0.32; state.pitch = 0.12; state.score = 1240; state.ringsHit = 3;
      state.mailLeft = 1; state.delivered = 1;
      state.world.deliveries[0].done = true;
      state.world.rings.forEach((r, i) => { if (i < 3) { r.state = 'threaded'; r.dist = 240 + i * 60; } });
      const ring = state.world.rings.find((r) => r.state === 'open');
      // Ring clear of the wing so the whole postmark reads (Cycle 5 fix).
      if (ring) { ring.dist = state.dist + 760; ring.x = -0.68; ring.alt = 1150; }
      state.world.hazards.forEach((hz) => { hz.dist = state.dist + 3400; });
      state.world.rings.forEach((r) => { if (r !== ring) { r.state = 'threaded'; r.dist = 200; } });
      const drop = state.world.deliveries[1];
      drop.dist = state.dist + 820; drop.x = 0.58;
      const post = state.world.islands.filter((i) => i.kind === 'post')[1];
      if (post) { post.dist = drop.dist; post.x = drop.x; }
      showMessage('', '', 0); state.message = null;
    },
    monsoon: () => {
      startRoute(1); state.screen = 'fly';
      state.dist = 1650; state.x = -0.28; state.alt = 1040; state.bank = -0.55;
      state.pitch = 0.2; state.wind = -0.85; state.windTarget = -0.85;
      state.score = 2680; state.ringsHit = 4; state.mailLeft = 1; state.delivered = 1;
      state.world.deliveries[0].done = true;
      state.world.hazards.forEach((hz) => { hz.dist = state.dist + 3400; });
      const storm = state.world.hazards.find((h) => h.type === 'storm');
      if (storm) { storm.dist = state.dist + 780; storm.x = 0.58; storm.alt = 1100; }
      const birds = state.world.hazards.find((h) => h.type === 'birds');
      if (birds) { birds.dist = state.dist + 520; birds.x = -0.55; birds.alt = 1180; }
      state.world.rings.forEach((r, i) => { if (i < 4) { r.state = 'threaded'; r.dist = 300 + i * 60; } });
      const ring = state.world.rings.find((r) => r.state === 'open');
      if (ring) { ring.dist = state.dist + 1150; ring.x = -0.02; ring.alt = 1160; }
      state.world.rings.forEach((r) => { if (r !== ring) { r.state = 'threaded'; r.dist = 200; } });
      const drop = state.world.deliveries[1];
      // Island + name label clear of the banked wing (Cycle 5 fix).
      drop.dist = state.dist + 934; drop.x = -1.05;
      const post = state.world.islands.filter((i) => i.kind === 'post')[1];
      if (post) { post.x = drop.x; post.dist = drop.dist; }
      state.message = null;
    },
    night: () => {
      startRoute(2); state.screen = 'fly';
      state.dist = state.world.runwayDist - 540; state.x = 0.05; state.alt = 255;
      // Plane raised in frame: at 255 FT the wheels must clear the runway
      // threshold visibly, not graze it (Cycle 5 fix).
      state.planeOffsetY = -0.09;
      state.bank = 0.14; state.pitch = -0.3; state.speed = 84; state.throttle = 0.42;
      state.score = 4310; state.ringsHit = 6; state.mailLeft = 0; state.delivered = 2;
      state.world.deliveries.forEach((d) => { d.done = true; });
      state.world.rings.forEach((r, i) => { r.state = 'threaded'; r.dist = 300 + i * 60; });
      state.world.hazards.forEach((hz) => { hz.dist = state.dist + 2600; });
      state.message = null;
    },
    results: () => {
      state.routeResults = [
        { name: ROUTES[0].name, rings: 6, ringsTotal: 7, delivered: 2, deliveriesTotal: 2, landingLabel: 'Smooth touchdown (+742)', hull: 92, score: 2894 },
        { name: ROUTES[1].name, rings: 5, ringsTotal: 7, delivered: 2, deliveriesTotal: 2, landingLabel: 'Firm arrival (+518)', hull: 74, score: 2476 },
        { name: ROUTES[2].name, rings: 6, ringsTotal: 7, delivered: 2, deliveriesTotal: 2, landingLabel: 'Greaser — postmaster grade (+861)', hull: 88, score: 2903 },
      ];
      state.score = 8273;
      startRoute(2); state.screen = 'fly';
      state.dist = state.world.runwayDist - 1500; state.alt = 760; state.bank = 0.2;
      state.mailLeft = 0; state.delivered = 2;
      state.world.deliveries.forEach((d) => { d.done = true; });
      showResults();
      state.message = null;
    },
  };
  if (presets[name]) {
    presets[name]();
    state.time = 12.4; // fixed phase: prop, beams and lamps identical every capture
    updateObjective();
    if (name === 'title') state.objective = '';
  }
}
if (SHOT) applyShot(SHOT);
else updateObjective();

// ---- main loop -------------------------------------------------------------
let dtGlobal = 0;
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  dtGlobal = dt;
  if (SHOT) dt = 0; // frozen deterministic frame for screenshots
  state.time += dt;
  if (!state.paused && dt > 0) {
    if (state.screen === 'fly' || state.screen === 'landing') updateFlight(dt);
    else if (state.screen === 'title') {
      // Attract mode: the plane cruises the harbour route behind the title.
      state.dist += 34 * dt;
      if (state.dist > 2600) state.dist = 200;
      state.bank = Math.sin(state.time * 0.5) * 0.22;
      state.alt = 920 + Math.sin(state.time * 0.7) * 60;
      state.speed = 94;
      state.heading = ROUTES[0].heading + state.bank * 20;
    }
    for (const p of state.particles) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 190 * dt; p.life -= dt;
    }
    state.particles = state.particles.filter((p) => p.life > 0);
    for (const f of state.floaters) { f.y -= 42 * dt; f.life -= dt; }
    state.floaters = state.floaters.filter((f) => f.life > 0);
    state.shake = Math.max(0, state.shake - dt * 1.8);
    state.flash = Math.max(0, state.flash - dt * 2.4);
  }
  const sh = state.shake * state.shake;
  state.shakeX = Math.sin(state.time * 47) * 9 * sh;
  state.shakeY = Math.cos(state.time * 39) * 7 * sh;
  audio.update(dt, {
    throttle: state.throttle, speed: state.speed,
    flying: state.screen === 'fly' || state.screen === 'landing',
  });
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  draw(ctx, W, H, state);
}
requestAnimationFrame(frame);

// QA hook: lets the automated playtest read exact game state.
window.__duskPost = {
  state, audio,
  start: startGame,
  drop: dropMail,
  summary() {
    return {
      screen: state.screen, route: state.routeIndex, dist: Math.round(state.dist),
      alt: Math.round(state.alt), speed: Math.round(state.speed),
      heading: Math.round(state.heading), score: state.score,
      mailLeft: state.mailLeft, delivered: state.delivered,
      ringsHit: state.ringsHit, hull: Math.round(state.hull),
      wind: Number(state.wind.toFixed(2)),
      results: state.routeResults.map((r) => ({ ...r })),
    };
  },
};
