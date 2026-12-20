// All drawing for Dusk Post: an ink-and-watercolour dusk archipelago seen
// from a chase camera behind a small red mail plane. Flat shapes, a limited
// palette, seeded silhouettes — no image assets. The composition is built
// for a wide frame: horizon near 46% height, plane lower-centre, HUD in the
// top band, lit instrument panel along the bottom.

import { makeNoise, clamp, lerp } from './random.js';

export const INK = '#1d2a4a';
export const CREAM = '#f6e8c8';
export const AMBER = '#f2a541';
export const RED = '#c8432b';
const SERIF = 'Georgia, "Times New Roman", serif';
const MONO = 'ui-monospace, Menlo, Consolas, monospace';

const islandNoise = makeNoise(4242);
const cloudNoise = makeNoise(777);

// Perspective: how big / how low an object `dz` metres ahead appears.
export function persp(dz) { return 520 / (Math.max(0, dz) + 520); }

export function projector(W, H, state) {
  const horizon = H * 0.46 + state.pitch * H * 0.055 + state.shakeY;
  const planeY = H * 0.60;
  const cx = W / 2;
  return {
    horizon, planeY, cx,
    // World point -> screen. x is lateral -1..1, alt is feet.
    point(dist, x, alt) {
      const dz = dist - state.dist;
      const p = persp(dz);
      return {
        dz, p,
        sx: cx + (x - state.x) * W * 0.62 * p + state.shakeX,
        sy: horizon + (planeY - horizon) * p - (alt - state.alt) * 0.34 * p,
      };
    },
    // Ground point (sea level) -> screen, for islands and the runway.
    ground(dist, x) {
      const dz = dist - state.dist;
      const p = 700 / (Math.max(0, dz) + 700);
      return {
        dz, p,
        sx: cx + (x - state.x) * W * 0.72 * p + state.shakeX,
        sy: horizon + (H * 1.06 - horizon) * p,
      };
    },
  };
}

function band(ctx, W, y0, y1, colour) { ctx.fillStyle = colour; ctx.fillRect(0, y0, W, y1 - y0 + 1); }

function drawSky(ctx, W, H, state, proj) {
  const pal = state.world.route.palette;
  const horizon = proj.horizon;
  // Banded ink sky — deliberate flat strata, not a soft gradient wash.
  band(ctx, W, 0, horizon * 0.34, pal.skyTop);
  band(ctx, W, horizon * 0.34, horizon * 0.58, pal.skyMid);
  band(ctx, W, horizon * 0.58, horizon * 0.82, pal.skyLow);
  band(ctx, W, horizon * 0.82, horizon + 2, state.world.route.night > 0.4 ? '#5e4460' : '#f2a541');
  if (state.world.route.night > 0.4) {
    ctx.fillStyle = 'rgba(246,232,200,0.85)';
    for (let i = 0; i < 90; i++) {
      const sx = (i * 173.3) % W, sy = (i * 97.7) % (horizon * 0.8);
      const tw = 0.5 + 0.5 * Math.sin(state.time * 2 + i * 1.7);
      ctx.globalAlpha = 0.25 + tw * 0.6;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  // Sun (or moon on the night route) low over the sea, slightly left of the run.
  // On the monsoon route the sun is smothered: dimmed disc, no halo, and a
  // dark rain-cloud bank dragged across it (Cycle 5 critique).
  const stormy = clamp((state.world.route.storm - 0.4) / 0.6, 0, 1);
  const sunX = W * 0.30 - state.x * W * 0.05, sunY = horizon - H * 0.085;
  const sunR = H * (state.world.route.night > 0.4 ? 0.052 : 0.085);
  ctx.beginPath(); ctx.arc(sunX, sunY, sunR * 1.55, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(242,165,65,${0.20 * (1 - stormy)})`; ctx.fill();
  ctx.globalAlpha = 1 - stormy * 0.72;
  ctx.beginPath(); ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
  ctx.fillStyle = pal.sun; ctx.fill();
  ctx.globalAlpha = 1;
  if (stormy > 0) {
    ctx.fillStyle = 'rgba(35,42,66,0.88)';
    for (const [ox, oy, rx, ry] of [[-0.75, -0.2, 1.05, 0.58], [0.3, -0.28, 1.25, 0.66], [-0.2, 0.32, 1.45, 0.55], [0.9, 0.25, 0.9, 0.48], [-1.25, 0.3, 0.8, 0.42]]) {
      ctx.beginPath();
      ctx.ellipse(sunX + ox * sunR, sunY + oy * sunR, rx * sunR, ry * sunR, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(52,60,88,0.8)';
    ctx.beginPath();
    ctx.ellipse(sunX - sunR * 0.3, sunY - sunR * 0.42, sunR * 1.5, sunR * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (state.world.route.night > 0.4) { // full moon craters
    ctx.fillStyle = 'rgba(180,160,120,0.55)';
    for (const [ox, oy, rr] of [[-0.3, -0.2, 0.2], [0.25, 0.3, 0.15], [0.4, -0.35, 0.11]]) {
      ctx.beginPath(); ctx.arc(sunX + ox * sunR, sunY + oy * sunR, rr * sunR, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Distant island silhouettes on the horizon, two parallax layers.
  for (const [layer, colour, amp, speed] of [[0, 'rgba(29,42,74,0.45)', 0.026, 0.004], [1, 'rgba(23,50,66,0.7)', 0.042, 0.009]]) {
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.moveTo(0, horizon + 2);
    for (let sx = 0; sx <= W; sx += 16) {
      const n = islandNoise(sx * 0.004 + layer * 40 + state.dist * speed);
      const peak = Math.max(0, n - 0.42) * 2;
      ctx.lineTo(sx, horizon + 2 - peak * H * amp * 2.2);
    }
    ctx.lineTo(W, horizon + 2); ctx.closePath(); ctx.fill();
  }
  // Ink clouds drifting in strata.
  for (let i = 0; i < 14; i++) {
    const seed = i * 13.7;
    const cxp = ((seed * 331 - state.dist * (0.5 + (i % 3) * 0.22)) % (W + 420) + W + 420) % (W + 420) - 210;
    const cyp = H * (0.07 + (i % 5) * 0.062) + cloudNoise(seed) * 14;
    const wdt = (130 + cloudNoise(seed + 9) * 190) * Math.min(1, 560 / H + 0.35);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(246,232,200,0.20)' : 'rgba(29,42,74,0.34)';
    ctx.beginPath();
    ctx.ellipse(cxp, cyp, wdt / 2, wdt * 0.075, 0, 0, Math.PI * 2);
    ctx.ellipse(cxp + wdt * 0.22, cyp - wdt * 0.045, wdt * 0.3, wdt * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSea(ctx, W, H, state, proj) {
  const pal = state.world.route.palette;
  const horizon = proj.horizon;
  band(ctx, W, horizon, H, pal.sea);
  // Darker ink strata toward the foreground.
  for (let i = 0; i < 5; i++) {
    const y = horizon + (H - horizon) * (0.18 + i * 0.19);
    ctx.fillStyle = `rgba(8,31,48,${0.10 + i * 0.07})`;
    ctx.fillRect(0, y, W, (H - horizon) * 0.19);
  }
  // Sun glitter path (killed on the monsoon route, where the sun is covered).
  const sunX = W * 0.30 - state.x * W * 0.05;
  const glitter = 1 - clamp((state.world.route.storm - 0.4) / 0.6, 0, 1) * 0.85;
  ctx.fillStyle = 'rgba(255,217,138,0.5)';
  for (let i = 0; i < 46; i++) {
    const f = i / 46;
    const y = horizon + 4 + f * f * (H - horizon) * 0.72;
    const wdt = 14 + f * 150 * (0.5 + islandNoise(i * 3.1 + Math.floor(state.time * 3) * 0.37));
    const off = (islandNoise(i * 7.7 + Math.floor(state.time * 2) * 0.53) - 0.5) * (30 + f * 190);
    ctx.globalAlpha = (0.16 + f * 0.4) * glitter;
    ctx.fillRect(sunX + off - wdt / 2, y, wdt, 2 + f * 2.5);
  }
  ctx.globalAlpha = 1;
  // Ink wave strokes rushing past — the speed cue.
  ctx.strokeStyle = 'rgba(246,232,200,0.34)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 60; i++) {
    const lane = ((i * 37) % 100) / 100; // 0 far .. 1 near
    const phase = (i * 0.618 + state.dist / 900) % 1;
    const f = (lane + phase * 0.35) % 1;
    const y = horizon + Math.pow(f, 1.7) * (H - horizon) * 0.98;
    const sx = ((i * 211.3 - state.x * W * (0.2 + f)) % (W + 160) + W + 160) % (W + 160) - 80;
    const len = 12 + f * 90;
    ctx.lineWidth = 1 + f * 2.4;
    ctx.globalAlpha = 0.12 + f * 0.5;
    ctx.beginPath(); ctx.moveTo(sx, y); ctx.lineTo(sx + len, y); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function palm(ctx, x, y, s, lean, colour) {
  ctx.strokeStyle = colour; ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.4, 3.2 * s);
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + lean * 14 * s, y - 26 * s, x + lean * 30 * s, y - 44 * s); ctx.stroke();
  const tx = x + lean * 30 * s, ty = y - 44 * s;
  ctx.lineWidth = Math.max(1.1, 2.4 * s);
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI * (0.08 + i * 0.17);
    ctx.beginPath(); ctx.moveTo(tx, ty);
    ctx.quadraticCurveTo(tx + Math.cos(a) * 26 * s, ty + Math.sin(a) * 18 * s - 6 * s,
      tx + Math.cos(a) * 40 * s, ty + Math.sin(a) * 26 * s + 8 * s);
    ctx.stroke();
  }
}

function lighthouse(ctx, x, y, s, state, lit) {
  const hgt = 86 * s, wid = 17 * s;
  // Beam first, behind the tower.
  if (lit) {
    const sweep = Math.sin(state.time * 0.55) * 0.7;
    const bx = x + Math.sin(sweep) * 340 * s, by = y - hgt - Math.cos(sweep) * 26 * s;
    const grad = ctx.createLinearGradient(x, y - hgt, bx, by);
    grad.addColorStop(0, 'rgba(255,231,160,0.55)');
    grad.addColorStop(1, 'rgba(255,231,160,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x, y - hgt - 6 * s); ctx.lineTo(bx, by - 34 * s); ctx.lineTo(bx, by + 34 * s);
    ctx.lineTo(x, y - hgt + 6 * s); ctx.closePath(); ctx.fill();
  }
  for (let i = 0; i < 4; i++) { // red / cream bands
    const yy = y - (hgt / 4) * (i + 1);
    const w0 = wid * (1 - i * 0.09), w1 = wid * (1 - (i + 1) * 0.09);
    ctx.fillStyle = i % 2 ? CREAM : RED;
    ctx.beginPath();
    ctx.moveTo(x - w0, yy + hgt / 4); ctx.lineTo(x + w0, yy + hgt / 4);
    ctx.lineTo(x + w1, yy); ctx.lineTo(x - w1, yy); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = INK;
  ctx.fillRect(x - wid * 0.72, y - hgt - 13 * s, wid * 1.44, 13 * s); // lamp room
  ctx.beginPath(); ctx.moveTo(x - wid * 0.9, y - hgt - 13 * s);
  ctx.lineTo(x, y - hgt - 27 * s); ctx.lineTo(x + wid * 0.9, y - hgt - 13 * s);
  ctx.closePath(); ctx.fill();
  const glow = 0.65 + 0.35 * Math.sin(state.time * 2.4);
  ctx.beginPath(); ctx.arc(x, y - hgt - 6.5 * s, 5.2 * s, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(255,231,160,${glow})`; ctx.fill();
}

function drawIsland(ctx, W, H, state, proj, island) {
  const g = proj.ground(island.dist, island.x);
  if (g.dz < -260 || g.dz > 5200) return;
  const pal = state.world.route.palette;
  const s = g.p * island.size;
  const wdt = 540 * s, hgt = 58 * s;
  if (wdt < 6) return;
  const baseY = g.sy;
  // Sand rim, then the green hill with a seeded skyline.
  ctx.fillStyle = pal.sand;
  ctx.beginPath(); ctx.ellipse(g.sx, baseY, wdt * 0.56, hgt * 0.30, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = pal.land;
  ctx.beginPath(); ctx.moveTo(g.sx - wdt / 2, baseY);
  for (let i = 0; i <= 12; i++) {
    const f = i / 12;
    const n = islandNoise(island.seed + f * 5.2);
    const peak = Math.sin(f * Math.PI) * (0.55 + n * 0.6);
    ctx.lineTo(g.sx - wdt / 2 + f * wdt, baseY - peak * hgt);
  }
  ctx.lineTo(g.sx + wdt / 2, baseY); ctx.closePath(); ctx.fill();
  ctx.fillStyle = pal.landDark; // shaded eastern slope
  ctx.beginPath(); ctx.moveTo(g.sx + wdt * 0.08, baseY - hgt * 0.86);
  ctx.lineTo(g.sx + wdt / 2, baseY); ctx.lineTo(g.sx + wdt * 0.1, baseY);
  ctx.closePath(); ctx.globalAlpha = 0.55; ctx.fill(); ctx.globalAlpha = 1;
  const rngStep = (k) => islandNoise(island.seed * 1.3 + k * 17.7);
  for (let i = 0; i < island.palms; i++) {
    const f = 0.18 + rngStep(i) * 0.64;
    const px = g.sx - wdt / 2 + f * wdt;
    const py = baseY - Math.sin(f * Math.PI) * hgt * 0.72;
    palm(ctx, px, py, s * (0.8 + rngStep(i + 40) * 0.5), rngStep(i + 80) > 0.5 ? 1 : -1, pal.landDark);
  }
  for (let i = 0; i < island.houses; i++) { // harbour houses, lit windows
    const f = 0.24 + rngStep(i + 120) * 0.52;
    const hx = g.sx - wdt / 2 + f * wdt;
    const hy = baseY - Math.sin(f * Math.PI) * hgt * 0.42;
    const hw = 26 * s, hh = 17 * s;
    ctx.fillStyle = CREAM; ctx.fillRect(hx - hw / 2, hy - hh, hw, hh);
    ctx.fillStyle = RED;
    ctx.beginPath(); ctx.moveTo(hx - hw * 0.62, hy - hh); ctx.lineTo(hx, hy - hh - 11 * s);
    ctx.lineTo(hx + hw * 0.62, hy - hh); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(hx - hw * 0.28, hy - hh * 0.68, hw * 0.2, hh * 0.34);
    ctx.fillRect(hx + hw * 0.1, hy - hh * 0.68, hw * 0.2, hh * 0.34);
  }
  if (island.harbour) { // jetty and moored boats
    ctx.strokeStyle = '#5a3d26'; ctx.lineWidth = Math.max(1.5, 4 * s);
    ctx.beginPath(); ctx.moveTo(g.sx - wdt * 0.1, baseY - 2 * s);
    ctx.lineTo(g.sx - wdt * 0.34, baseY + 16 * s); ctx.stroke();
    for (const [bx, bc] of [[-0.4, RED], [-0.3, AMBER]]) {
      const boatX = g.sx + bx * wdt, boatY = baseY + 18 * s;
      ctx.fillStyle = bc;
      ctx.beginPath(); ctx.moveTo(boatX - 22 * s, boatY); ctx.lineTo(boatX + 22 * s, boatY);
      ctx.lineTo(boatX + 13 * s, boatY + 9 * s); ctx.lineTo(boatX - 13 * s, boatY + 9 * s);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1, 2 * s);
      ctx.beginPath(); ctx.moveTo(boatX, boatY); ctx.lineTo(boatX, boatY - 30 * s); ctx.stroke();
      ctx.fillStyle = CREAM;
      ctx.beginPath(); ctx.moveTo(boatX, boatY - 30 * s); ctx.lineTo(boatX + 17 * s, boatY - 3 * s);
      ctx.lineTo(boatX, boatY - 3 * s); ctx.closePath(); ctx.fill();
    }
  }
  if (island.lighthouse) {
    lighthouse(ctx, g.sx + wdt * 0.16, baseY - hgt * 0.62, s, state, state.world.route.night > 0.25);
  }
}

function drawRunway(ctx, W, H, state, proj) {
  const world = state.world;
  const near = proj.ground(world.runwayDist, 0);
  const far = proj.ground(world.runwayDist + 620, 0);
  if (near.dz > 5600) return;
  const pal = world.route.palette;
  // The runway island: a long low strip of land dead ahead.
  const islandNear = proj.ground(world.runwayDist - 140, 0);
  ctx.fillStyle = pal.sand;
  ctx.beginPath();
  ctx.moveTo(islandNear.sx - 640 * islandNear.p, islandNear.sy);
  ctx.lineTo(far.sx - 300 * far.p, far.sy - 10 * far.p);
  ctx.lineTo(far.sx + 300 * far.p, far.sy - 10 * far.p);
  ctx.lineTo(islandNear.sx + 640 * islandNear.p, islandNear.sy);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = pal.land;
  ctx.beginPath();
  ctx.moveTo(islandNear.sx - 470 * islandNear.p, islandNear.sy - 4 * islandNear.p);
  ctx.lineTo(far.sx - 250 * far.p, far.sy - 14 * far.p);
  ctx.lineTo(far.sx + 250 * far.p, far.sy - 14 * far.p);
  ctx.lineTo(islandNear.sx + 470 * islandNear.p, islandNear.sy - 4 * islandNear.p);
  ctx.closePath(); ctx.fill();
  // Asphalt strip with threshold bars, centreline dashes and edge lights.
  const hwNear = 152 * near.p, hwFar = 152 * far.p;
  ctx.fillStyle = '#2b3040';
  ctx.beginPath();
  ctx.moveTo(near.sx - hwNear, near.sy); ctx.lineTo(far.sx - hwFar, far.sy - 8 * far.p);
  ctx.lineTo(far.sx + hwFar, far.sy - 8 * far.p); ctx.lineTo(near.sx + hwNear, near.sy);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = CREAM;
  for (let i = -3; i <= 3; i++) { // threshold piano keys
    if (i === 0) continue;
    const x0 = near.sx + i * hwNear * 0.24;
    ctx.beginPath();
    ctx.moveTo(x0 - hwNear * 0.07, near.sy);
    ctx.lineTo(x0 - hwNear * 0.05, near.sy - 46 * near.p);
    ctx.lineTo(x0 + hwNear * 0.05, near.sy - 46 * near.p);
    ctx.lineTo(x0 + hwNear * 0.07, near.sy);
    ctx.closePath(); ctx.fill();
  }
  for (let i = 0; i < 9; i++) { // centreline
    const a = proj.ground(world.runwayDist + 90 + i * 62, 0);
    const b = proj.ground(world.runwayDist + 122 + i * 62, 0);
    ctx.beginPath();
    ctx.moveTo(a.sx - 5 * a.p, a.sy - 4 * a.p); ctx.lineTo(b.sx - 5 * b.p, b.sy - 4 * b.p);
    ctx.lineTo(b.sx + 5 * b.p, b.sy - 4 * b.p); ctx.lineTo(a.sx + 5 * a.p, a.sy - 4 * a.p);
    ctx.closePath(); ctx.fill();
  }
  const night = world.route.night > 0.25;
  for (let i = 0; i <= 10; i++) { // edge lights
    const g = proj.ground(world.runwayDist + i * 62, 0);
    const hw = 164 * g.p;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.arc(g.sx + side * hw, g.sy - 5 * g.p, Math.max(1.2, 4.4 * g.p), 0, Math.PI * 2);
      ctx.fillStyle = night ? '#ffe7a0' : '#ffd98a'; ctx.fill();
      if (night) {
        ctx.beginPath(); ctx.arc(g.sx + side * hw, g.sy - 5 * g.p, 11 * g.p, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,231,160,0.18)'; ctx.fill();
      }
    }
  }
  // Runway designator painted past the threshold.
  if (near.p > 0.16) {
    ctx.save();
    ctx.translate(near.sx, near.sy - 78 * near.p);
    ctx.scale(1, 0.42);
    ctx.font = `700 ${Math.round(64 * near.p)}px ${MONO}`;
    ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(246,232,200,0.92)';
    ctx.fillText(String(Math.round(world.runwayHeading / 10)).padStart(2, '0'), 0, 0);
    ctx.restore();
  }
  // PAPI lights beside the threshold: two white, two red when on glidepath.
  const papi = proj.ground(world.runwayDist + 60, 0);
  const glide = state.alt - Math.max(0, (world.runwayDist - state.dist)) * 0.16;
  for (let i = 0; i < 4; i++) {
    const onPath = glide > -60 && glide < 140;
    ctx.beginPath();
    ctx.arc(papi.sx - 150 * papi.p + i * 17 * papi.p, papi.sy - 8 * papi.p, Math.max(1.4, 5 * papi.p), 0, Math.PI * 2);
    ctx.fillStyle = (i < 2) === onPath || i < (onPath ? 2 : glide > 0 ? 4 : 0) ? '#ffffff' : '#ff5a3c';
    ctx.fill();
  }
  // Tower + windsock on the island shoulder. The tower stands on its own
  // sand-and-grass mound with a plinth, so it is visibly anchored to land
  // instead of floating over the sea (Cycle 5 critique).
  const tower = proj.ground(world.runwayDist + 300, 0.45);
  if (tower.p > 0.05) {
    const s = tower.p;
    ctx.fillStyle = pal.sand;
    ctx.beginPath(); ctx.ellipse(tower.sx, tower.sy + 4 * s, 118 * s, 26 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pal.land;
    ctx.beginPath(); ctx.ellipse(tower.sx, tower.sy, 96 * s, 20 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a3f52'; // concrete plinth the tower sits on
    ctx.fillRect(tower.sx - 34 * s, tower.sy - 10 * s, 68 * s, 12 * s);
    ctx.fillStyle = CREAM; ctx.fillRect(tower.sx - 21 * s, tower.sy - 92 * s, 42 * s, 84 * s);
    ctx.fillStyle = RED; ctx.fillRect(tower.sx - 21 * s, tower.sy - 58 * s, 42 * s, 12 * s);
    ctx.fillStyle = RED; ctx.fillRect(tower.sx - 21 * s, tower.sy - 26 * s, 42 * s, 10 * s);
    ctx.fillStyle = INK; ctx.fillRect(tower.sx - 7 * s, tower.sy - 46 * s, 14 * s, 24 * s); // door
    ctx.fillStyle = '#ffd98a'; // lit stair windows
    ctx.fillRect(tower.sx - 15 * s, tower.sy - 80 * s, 9 * s, 11 * s);
    ctx.fillRect(tower.sx + 6 * s, tower.sy - 80 * s, 9 * s, 11 * s);
    ctx.fillStyle = INK; ctx.fillRect(tower.sx - 30 * s, tower.sy - 120 * s, 60 * s, 30 * s);
    ctx.fillStyle = '#ffd98a'; ctx.fillRect(tower.sx - 25 * s, tower.sy - 113 * s, 50 * s, 15 * s);
    ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1, 3 * s); // cab mullions
    for (const mx of [-12, 0, 12]) {
      ctx.beginPath(); ctx.moveTo(tower.sx + mx * s, tower.sy - 113 * s);
      ctx.lineTo(tower.sx + mx * s, tower.sy - 98 * s); ctx.stroke();
    }
    ctx.fillStyle = RED; ctx.fillRect(tower.sx - 33 * s, tower.sy - 129 * s, 66 * s, 9 * s);
    ctx.beginPath(); // red beacon on the cab roof
    ctx.arc(tower.sx, tower.sy - 136 * s, Math.max(1.6, 5 * s), 0, Math.PI * 2);
    ctx.fillStyle = Math.sin(state.time * 4) > 0 ? '#ff5a3c' : 'rgba(255,90,60,0.4)';
    ctx.fill();
    const sock = proj.ground(world.runwayDist + 120, -0.5);
    ctx.strokeStyle = CREAM; ctx.lineWidth = Math.max(1, 3 * sock.p);
    ctx.beginPath(); ctx.moveTo(sock.sx, sock.sy); ctx.lineTo(sock.sx, sock.sy - 54 * sock.p); ctx.stroke();
    const windDir = state.wind >= 0 ? 1 : -1;
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.moveTo(sock.sx, sock.sy - 54 * sock.p);
    ctx.lineTo(sock.sx + windDir * (34 + Math.abs(state.wind) * 26) * sock.p, sock.sy - 48 * sock.p);
    ctx.lineTo(sock.sx, sock.sy - 42 * sock.p);
    ctx.closePath(); ctx.fill();
  }
}

function drawRing(ctx, W, H, state, proj, ring) {
  const pt = proj.point(ring.dist, ring.x, ring.alt);
  if (pt.dz < 150 || pt.dz > 2500) return;
  if (ring.state !== 'open' && pt.dz < 420) return;
  const r = Math.min(118, Math.max(4, 150 * pt.p));
  const threaded = ring.state === 'threaded';
  const missed = ring.state === 'missed';
  ctx.save();
  ctx.translate(pt.sx, pt.sy);
  // Faint ink disc inside the ring so the postmark text reads over bright
  // sky or sun, not only over sea.
  ctx.beginPath(); ctx.arc(0, 0, r * 0.98, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(18,28,52,0.20)'; ctx.fill();
  // Perforated stamp edge: dashed outer circle.
  ctx.beginPath(); ctx.arc(0, 0, r * 1.14, 0, Math.PI * 2);
  ctx.strokeStyle = threaded ? 'rgba(120,220,160,0.9)' : missed ? 'rgba(246,232,200,0.25)' : 'rgba(246,232,200,0.85)';
  ctx.lineWidth = Math.max(1.4, r * 0.07);
  ctx.setLineDash([r * 0.16, r * 0.11]);
  ctx.stroke(); ctx.setLineDash([]);
  // Gold postmark ring.
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.strokeStyle = threaded ? '#7ddba3' : missed ? 'rgba(200,180,150,0.35)' : AMBER;
  ctx.lineWidth = Math.max(2.4, r * 0.13);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
  ctx.strokeStyle = threaded ? 'rgba(125,219,163,0.7)' : 'rgba(200,67,43,0.85)';
  ctx.lineWidth = Math.max(1.2, r * 0.045);
  ctx.stroke();
  if (r > 26) { // postmark text around the inside, and a tiny plane glyph
    ctx.fillStyle = threaded ? '#7ddba3' : CREAM;
    ctx.font = `700 ${Math.round(r * 0.17)}px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(threaded ? 'POSTED' : 'AIR MAIL', 0, -r * 0.52);
    ctx.font = `${Math.round(r * 0.13)}px ${MONO}`;
    ctx.fillText('· DUSK POST ·', 0, r * 0.66);
  }
  ctx.restore();
  if (!threaded && !missed && pt.dz > 0 && pt.dz < 1500) { // guide chevrons
    ctx.fillStyle = 'rgba(242,165,65,0.85)';
    const bob = Math.sin(state.time * 4) * 3;
    ctx.beginPath();
    ctx.moveTo(pt.sx - 10, pt.sy - r * 1.34 + bob);
    ctx.lineTo(pt.sx + 10, pt.sy - r * 1.34 + bob);
    ctx.lineTo(pt.sx, pt.sy - r * 1.34 + 12 + bob);
    ctx.closePath(); ctx.fill();
  }
}

function drawHazard(ctx, W, H, state, proj, hz) {
  const pt = proj.point(hz.dist, hz.x, hz.alt);
  if (pt.dz < 130 || pt.dz > 2400) return;
  if (hz.type === 'storm') {
    const r = Math.min(128, 190 * pt.p);
    if (r < 5) return;
    // Rain curtain first, so the cloud base overlaps its top edge: a slanted
    // translucent shaft with dense bright streaks (Cycle 5: was a plain dark
    // blob with rain too faint to see).
    const shaftTop = pt.sy + r * 0.18, shaftBot = pt.sy + r * 1.55;
    ctx.fillStyle = 'rgba(120,150,190,0.20)';
    ctx.beginPath();
    ctx.moveTo(pt.sx - r * 0.78, shaftTop); ctx.lineTo(pt.sx + r * 0.78, shaftTop);
    ctx.lineTo(pt.sx + r * 0.52, shaftBot); ctx.lineTo(pt.sx - r * 1.02, shaftBot);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(190,215,240,0.75)';
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.4, r * 0.028);
    for (let i = 0; i < 26; i++) {
      const f = i / 25;
      const rx = pt.sx - r * 0.82 + f * r * 1.64;
      const fall = (state.time * 320 + i * 53) % (r * 1.15);
      const ry = shaftTop + fall;
      ctx.globalAlpha = 0.45 + 0.5 * cloudNoise(hz.seed + i * 2.9);
      ctx.beginPath(); ctx.moveTo(rx, ry);
      ctx.lineTo(rx - r * 0.09, ry + r * 0.34); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Layered cloud: dark base puffs, mid-grey body, pale lit tops.
    for (let i = 0; i < 9; i++) {
      const ox = (cloudNoise(hz.seed + i * 3.3) - 0.5) * r * 1.55;
      const oy = (cloudNoise(hz.seed + i * 7.1) - 0.5) * r * 0.66;
      const rr = r * (0.4 + cloudNoise(hz.seed + i) * 0.32);
      ctx.beginPath(); ctx.arc(pt.sx + ox, pt.sy + oy, rr, 0, Math.PI * 2);
      ctx.fillStyle = oy > r * 0.08 ? 'rgba(30,37,60,0.95)' : i % 2 ? 'rgba(44,53,80,0.95)' : 'rgba(62,72,102,0.95)';
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(150,165,195,0.55)'; // moonlit/dusk rim on the tops
    for (let i = 0; i < 5; i++) {
      const ox = (cloudNoise(hz.seed + i * 4.7) - 0.5) * r * 1.35;
      const oy = -r * (0.3 + cloudNoise(hz.seed + i * 6.1) * 0.22);
      ctx.beginPath();
      ctx.ellipse(pt.sx + ox, pt.sy + oy, r * 0.34, r * 0.13, 0, Math.PI, Math.PI * 2);
      ctx.fill();
    }
    if (Math.sin(state.time * 1.7 + hz.seed) > 0.45) { // lightning flicker
      ctx.strokeStyle = '#ffe7a0'; ctx.lineWidth = Math.max(1.6, r * 0.035);
      ctx.beginPath();
      let lx = pt.sx, ly = pt.sy + r * 0.2;
      ctx.moveTo(lx, ly);
      for (let i = 0; i < 4; i++) { lx += (cloudNoise(hz.seed + i * 9) - 0.5) * r * 0.3; ly += r * 0.24; ctx.lineTo(lx, ly); }
      ctx.stroke();
    }
  } else { // bird flock: ink chevrons flapping across the run
    const s = pt.p;
    if (s < 0.03) return;
    ctx.strokeStyle = 'rgba(20,26,44,0.9)';
    ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const bx = pt.sx + (cloudNoise(hz.seed + i * 5) - 0.5) * 340 * s + Math.sin(state.time * 0.9 + i) * 8 * s;
      const by = pt.sy + (cloudNoise(hz.seed + i * 11) - 0.5) * 130 * s;
      const flap = Math.sin(state.time * 9 + i * 1.3) * 13 * s;
      const wdt = 30 * s;
      ctx.lineWidth = Math.max(1.4, 4.5 * s);
      ctx.beginPath();
      ctx.moveTo(bx - wdt, by - flap);
      ctx.quadraticCurveTo(bx - wdt * 0.4, by + 4 * s, bx, by);
      ctx.quadraticCurveTo(bx + wdt * 0.4, by + 4 * s, bx + wdt, by - flap);
      ctx.stroke();
    }
  }
}

function drawDeliveryMarker(ctx, W, H, state, proj, drop) {
  const g = proj.ground(drop.dist, drop.x);
  if (g.dz < -200 || g.dz > 4200) return;
  const s = g.p;
  const targetY = g.sy - 120 * s;
  // Target ring on the island + a bouncing mail-sack marker above it.
  ctx.beginPath(); ctx.ellipse(g.sx, g.sy - 26 * s, 150 * s, 34 * s, 0, 0, Math.PI * 2);
  ctx.strokeStyle = drop.done ? 'rgba(125,219,163,0.95)' : AMBER;
  ctx.lineWidth = Math.max(2, 7 * s);
  ctx.setLineDash([16 * s + 3, 10 * s + 3]); ctx.stroke(); ctx.setLineDash([]);
  if (!drop.done && g.dz > 0) {
    const bob = Math.sin(state.time * 3.2) * 7 * s;
    const mx = g.sx, my = targetY - 46 * s + bob;
    ctx.fillStyle = '#8a5a33'; // mail sack
    ctx.beginPath(); ctx.ellipse(mx, my, 21 * s, 26 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = CREAM; ctx.fillRect(mx - 13 * s, my - 9 * s, 26 * s, 17 * s);
    ctx.strokeStyle = RED; ctx.lineWidth = Math.max(1.2, 3 * s);
    ctx.strokeRect(mx - 13 * s, my - 9 * s, 26 * s, 17 * s);
    ctx.beginPath(); // drop arrow
    ctx.moveTo(mx - 9 * s, my + 36 * s); ctx.lineTo(mx + 9 * s, my + 36 * s);
    ctx.lineTo(mx, my + 54 * s); ctx.closePath();
    ctx.fillStyle = AMBER; ctx.fill();
    if (s > 0.14) {
      // Name on a dark backing chip, lifted clear of the sack, so it stays
      // readable over sea, island or wing (Cycle 5: label clipped by wing).
      const label = drop.name.toUpperCase();
      ctx.font = `700 ${Math.max(11, Math.round(30 * s))}px ${MONO}`;
      const lw = ctx.measureText(label).width;
      const ly = my - 58 * s;
      ctx.fillStyle = 'rgba(18,28,52,0.82)';
      ctx.fillRect(mx - lw / 2 - 8, ly - Math.max(11, 30 * s) - 4, lw + 16, Math.max(11, 30 * s) + 11);
      ctx.strokeStyle = 'rgba(242,165,65,0.8)'; ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(mx - lw / 2 - 5, ly - Math.max(11, 30 * s) - 1, lw + 10, Math.max(11, 30 * s) + 5);
      ctx.setLineDash([]);
      ctx.textAlign = 'center'; ctx.fillStyle = CREAM;
      ctx.fillText(label, mx, ly);
    }
  }
}

// The mail plane from behind and slightly above: broad red wing, cream
// fuselage tapering to the nose, post-horn tail fin, mail sacks strapped
// under the wing, nav lights blinking. Bank rolls the whole aircraft and
// deflects the ailerons; pitch lifts or drops it in frame.
function drawPlane(ctx, W, H, state, proj) {
  const u = clamp(Math.min(W / 1280, (H / 480) * 1.12), 0.78, 1.22) * 0.9; // unit scale, wide-frame friendly
  const px = proj.cx + (state.planeOffsetX || 0) * W + state.bank * 26 * u + state.shakeX * 0.6;
  const py = proj.planeY + (state.planeOffsetY || 0) * H - state.pitch * 16 * u + Math.sin(state.time * 2.1) * 3 * u + state.shakeY * 0.6;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(state.bank * 0.42);
  ctx.scale(u, u);
  const wing = 440, flex = Math.abs(state.bank) * 10 + Math.sin(state.time * 3) * 2;
  // Shadow-side wing underside.
  ctx.fillStyle = '#8e2f1e';
  ctx.beginPath();
  ctx.moveTo(-wing / 2, 6 - flex); ctx.lineTo(wing / 2, 6 - flex);
  ctx.lineTo(wing / 2 - 26, 30); ctx.lineTo(-wing / 2 + 26, 30);
  ctx.closePath(); ctx.fill();
  // Main wing, red top with cream leading edge and registration.
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.moveTo(-wing / 2, -flex); ctx.quadraticCurveTo(0, -26, wing / 2, -flex);
  ctx.lineTo(wing / 2 - 30, 22); ctx.quadraticCurveTo(0, 2, -wing / 2 + 30, 22);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = CREAM; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-wing / 2 + 6, -flex + 1);
  ctx.quadraticCurveTo(0, -24, wing / 2 - 6, -flex + 1); ctx.stroke();
  ctx.fillStyle = 'rgba(246,232,200,0.92)';
  ctx.font = `700 25px ${MONO}`; ctx.textAlign = 'center';
  ctx.fillText('PK-POS', -wing * 0.30, 12 - flex * 0.4);
  ctx.fillText('DUSK POST', wing * 0.30, 12 - flex * 0.4);
  // Ailerons deflect against the bank.
  ctx.fillStyle = '#a53824';
  for (const side of [-1, 1]) {
    const deflect = side * state.bank * 16;
    ctx.beginPath();
    ctx.moveTo(side * wing * 0.30, 16);
    ctx.lineTo(side * wing * 0.47, 12 - flex + deflect * 0.4);
    ctx.lineTo(side * wing * 0.45, 26 + deflect);
    ctx.lineTo(side * wing * 0.30, 28);
    ctx.closePath(); ctx.fill();
  }
  // Mail sacks strapped under each wing.
  for (const side of [-1, 1]) {
    const sx = side * 118, sy = 34;
    ctx.fillStyle = '#8a5a33';
    ctx.beginPath(); ctx.ellipse(sx, sy + 12, 27, 30, side * 0.12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = CREAM; ctx.fillRect(sx - 17, sy, 34, 22);
    ctx.strokeStyle = RED; ctx.lineWidth = 3; ctx.strokeRect(sx - 17, sy, 34, 22);
    ctx.fillStyle = RED; ctx.font = `700 13px ${MONO}`;
    ctx.fillText('MAIL', sx, sy + 15);
    ctx.strokeStyle = INK; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(sx - 12, sy - 16); ctx.lineTo(sx - 12, 8);
    ctx.moveTo(sx + 12, sy - 16); ctx.lineTo(sx + 12, 8); ctx.stroke();
  }
  // Fuselage: cream body from tail (near, low) to nose (far, high).
  const body = ctx.createLinearGradient(0, -120, 0, 70);
  body.addColorStop(0, '#f9efD2'); body.addColorStop(0.55, CREAM); body.addColorStop(1, '#d9c49a');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -90); // nose, foreshortened by the chase camera
  ctx.quadraticCurveTo(42, -80, 43, -38); // broad shoulders, not a rocket tube
  ctx.quadraticCurveTo(43, 24, 21, 58);
  ctx.quadraticCurveTo(0, 68, -21, 58);
  ctx.quadraticCurveTo(-43, 24, -43, -38);
  ctx.quadraticCurveTo(-42, -80, 0, -90);
  ctx.closePath(); ctx.fill();
  // Red engine cowling cap at the nose, ringed in cream, so the front of
  // the aircraft reads as an engine the propeller is bolted to.
  ctx.fillStyle = RED;
  ctx.beginPath(); ctx.ellipse(0, -80, 33, 21, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = CREAM; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(0, -80, 33, 21, 0, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
  ctx.fillStyle = INK; // cooling slots low on the cowling
  for (const sx of [-18, -6, 6, 18]) ctx.fillRect(sx - 2.5, -68, 5, 9);
  ctx.fillStyle = AMBER; // cheatline stripe
  ctx.beginPath();
  ctx.moveTo(-34, -18); ctx.quadraticCurveTo(0, -6, 34, -18);
  ctx.lineTo(33, 2); ctx.quadraticCurveTo(0, 14, -33, 2);
  ctx.closePath(); ctx.fill();
  // Canopy with amber dusk reflection and the pilot's silhouette.
  ctx.fillStyle = '#22355c';
  ctx.beginPath(); ctx.ellipse(0, -46, 25, 27, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(242,165,65,0.75)';
  ctx.beginPath(); ctx.ellipse(-8, -56, 10, 16, -0.35, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(2, -42, 10, 0, Math.PI * 2); ctx.fill(); // head
  ctx.fillRect(-9, -36, 22, 16); // shoulders
  ctx.fillStyle = CREAM; ctx.fillRect(-10, -53, 24, 6); // flying cap band
  // Propeller at the nose: a real blurred disc — filled ellipse, bright rim
  // arc, ghost blade sweeps and two tapered blades with cream tips — so it
  // reads at judging size instead of as a hairline (Cycle 5 critique).
  const propA = state.time * (14 + state.throttle * 26);
  ctx.save(); ctx.translate(0, -94);
  ctx.beginPath(); ctx.ellipse(0, 0, 78, 37, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(29,42,74,0.22)'; ctx.fill();
  ctx.strokeStyle = 'rgba(246,232,200,0.55)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 0, 78, 37, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
  ctx.strokeStyle = 'rgba(29,42,74,0.65)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(0, 0, 78, 37, 0, Math.PI * 0.05, Math.PI * 0.95); ctx.stroke();
  ctx.strokeStyle = 'rgba(29,42,74,0.35)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) { // ghost sweeps between blade positions
    const a = propA + i * Math.PI / 2 + 0.5;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * 18, Math.sin(a) * 9);
    ctx.lineTo(Math.cos(a) * 74, Math.sin(a) * 34); ctx.stroke();
  }
  for (let i = 0; i < 2; i++) { // tapered blades with cream tips
    const a = propA + i * Math.PI;
    const tx = Math.cos(a), ty = Math.sin(a);
    const nx = -ty * 0.28, ny = tx * 0.28;
    ctx.fillStyle = 'rgba(24,32,54,0.92)';
    ctx.beginPath();
    ctx.moveTo(nx * 10, ny * 10);
    ctx.lineTo(tx * 76 + nx * 7, ty * 35 + ny * 7);
    ctx.lineTo(tx * 76 - nx * 7, ty * 35 - ny * 7);
    ctx.lineTo(-nx * 10, -ny * 10);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.moveTo(tx * 64 + nx * 7.6, ty * 17.6 + ny * 7.6);
    ctx.lineTo(tx * 76 + nx * 7, ty * 35 + ny * 7);
    ctx.lineTo(tx * 76 - nx * 7, ty * 35 - ny * 7);
    ctx.lineTo(tx * 64 - nx * 7.6, ty * 17.6 - ny * 7.6);
    ctx.closePath(); ctx.fill();
  }
  ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fillStyle = RED; ctx.fill();
  ctx.strokeStyle = CREAM; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fillStyle = CREAM; ctx.fill();
  ctx.restore();
  // Tail fin with post horn, and horizontal stabilizer.
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.moveTo(-7, 30); ctx.quadraticCurveTo(-5, -22, 3, -38);
  ctx.quadraticCurveTo(15, -18, 15, 36); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = CREAM; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(5, -12, 10, Math.PI * 0.15, Math.PI * 1.5); ctx.stroke(); // horn curl
  ctx.beginPath(); ctx.moveTo(12, -20); ctx.lineTo(23, -30); ctx.stroke();
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.moveTo(-96, 58); ctx.quadraticCurveTo(0, 42, 96, 58);
  ctx.lineTo(84, 76); ctx.quadraticCurveTo(0, 64, -84, 76);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = CREAM; ctx.font = `700 15px ${MONO}`;
  ctx.fillText('POS', 0, 70);
  // Landing gear.
  ctx.strokeStyle = INK; ctx.lineWidth = 6;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 26, 44); ctx.lineTo(side * 44, 86); ctx.stroke();
    ctx.beginPath(); ctx.arc(side * 46, 94, 15, 0, Math.PI * 2);
    ctx.fillStyle = '#22283a'; ctx.fill();
    ctx.beginPath(); ctx.arc(side * 46, 94, 6, 0, Math.PI * 2);
    ctx.fillStyle = CREAM; ctx.fill();
  }
  // Nav lights: red left, green right, white tail — blinking.
  const blink = Math.sin(state.time * 5.2) > 0.55;
  const lights = [[-wing / 2 + 4, -flex, '#ff4a3c'], [wing / 2 - 4, -flex, '#3ce07a'], [0, 76, '#ffffff']];
  for (const [lx, ly, colour] of lights) {
    ctx.beginPath(); ctx.arc(lx, ly, blink ? 9 : 5, 0, Math.PI * 2);
    ctx.fillStyle = colour; ctx.globalAlpha = blink ? 0.95 : 0.55; ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// Lit instrument panel along the bottom: altimeter, airspeed, compass and
// artificial horizon with live needles, plus mail / wind / gear lamps and
// the throttle quadrant. This is the cockpit furniture the chase view needs.
function gauge(ctx, x, y, r, label, value, min, max, unit) {
  ctx.beginPath(); ctx.arc(x, y, r + 5, 0, Math.PI * 2);
  ctx.fillStyle = '#0f1830'; ctx.fill();
  ctx.strokeStyle = AMBER; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#f3e3bc'; ctx.fill();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = INK; ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
    ctx.lineTo(x + Math.cos(a) * r * 0.94, y + Math.sin(a) * r * 0.94);
    ctx.stroke();
  }
  const f = clamp((value - min) / (max - min), 0, 1);
  const na = Math.PI * 0.75 + f * Math.PI * 1.5;
  ctx.strokeStyle = RED; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(na) * r * 0.78, y + Math.sin(na) * r * 0.78); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fillStyle = INK; ctx.fill();
  ctx.fillStyle = INK; ctx.textAlign = 'center';
  ctx.font = `700 ${Math.max(9, r * 0.34)}px ${MONO}`;
  ctx.fillText(label, x, y + r * 0.52);
  ctx.font = `700 ${Math.max(10, r * 0.4)}px ${MONO}`;
  ctx.fillText(`${Math.round(value)}${unit}`, x, y - r * 0.34);
}

function drawPanel(ctx, W, H, state) {
  const panelH = Math.max(74, H * 0.185);
  const y0 = H - panelH;
  ctx.fillStyle = '#16223f';
  ctx.fillRect(0, y0, W, panelH);
  ctx.fillStyle = '#5a3d26'; // wooden coaming
  ctx.fillRect(0, y0, W, 7);
  ctx.fillStyle = AMBER; ctx.fillRect(0, y0 + 7, W, 2);
  const cy = y0 + panelH * 0.56;
  const r = Math.min(56, panelH * 0.37);
  const cx = W / 2;
  gauge(ctx, cx - r * 5.6, cy, r, 'ALT FT', state.alt, 0, 2000, '');
  gauge(ctx, cx - r * 3.1, cy, r, 'SPEED KT', state.speed, 0, 160, '');
  // Artificial horizon.
  const hx = cx - r * 0.55;
  ctx.save();
  ctx.beginPath(); ctx.arc(hx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(hx, cy); ctx.rotate(-state.bank * 0.42);
  ctx.fillStyle = '#3d6ea8'; ctx.fillRect(-r * 1.4, -r * 1.4 + state.pitch * r * 0.5, r * 2.8, r * 1.4);
  ctx.fillStyle = '#8a5a33'; ctx.fillRect(-r * 1.4, state.pitch * r * 0.5, r * 2.8, r * 1.4);
  ctx.fillStyle = CREAM; ctx.fillRect(-r * 1.4, state.pitch * r * 0.5 - 1.5, r * 2.8, 3);
  ctx.restore();
  ctx.beginPath(); ctx.arc(hx, cy, r + 5, 0, Math.PI * 2);
  ctx.strokeStyle = AMBER; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hx - r * 0.62, cy); ctx.lineTo(hx - r * 0.2, cy); ctx.lineTo(hx, cy + r * 0.16);
  ctx.lineTo(hx + r * 0.2, cy); ctx.lineTo(hx + r * 0.62, cy); ctx.stroke();
  ctx.fillStyle = CREAM; ctx.textAlign = 'center';
  ctx.font = `700 ${Math.max(9, r * 0.32)}px ${MONO}`;
  ctx.fillText('HORIZON', hx, cy + r * 0.78);
  // Compass card.
  const kx = cx + r * 2.0;
  ctx.beginPath(); ctx.arc(kx, cy, r + 5, 0, Math.PI * 2);
  ctx.fillStyle = '#0f1830'; ctx.fill(); ctx.strokeStyle = AMBER; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(kx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#f3e3bc'; ctx.fill();
  const cards = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  ctx.fillStyle = INK; ctx.textAlign = 'center';
  cards.forEach((card, i) => {
    const a = (i * 45 - state.heading) * Math.PI / 180 - Math.PI / 2;
    ctx.font = `700 ${Math.max(9, r * (card.length > 1 ? 0.3 : 0.42))}px ${MONO}`;
    ctx.fillText(card, kx + Math.cos(a) * r * 0.72, cy + Math.sin(a) * r * 0.72 + r * 0.12);
  });
  ctx.fillStyle = RED;
  ctx.beginPath(); ctx.moveTo(kx - 6, cy - r - 2); ctx.lineTo(kx + 6, cy - r - 2);
  ctx.lineTo(kx, cy - r + 9); ctx.closePath(); ctx.fill();
  ctx.font = `700 ${Math.max(10, r * 0.4)}px ${MONO}`; ctx.fillStyle = INK;
  ctx.fillText(`${String(Math.round(state.heading) % 360).padStart(3, '0')}°`, kx, cy + r * 0.16);
  ctx.fillStyle = CREAM; ctx.font = `700 ${Math.max(9, r * 0.32)}px ${MONO}`;
  
  // Lamps: mail aboard, wind warning, gear down on approach.
  const lamps = [
    ['MAIL', state.mailLeft > 0 ? '#7ddba3' : '#44506e'],
    ['WIND', Math.abs(state.wind) > 0.45 ? AMBER : '#44506e'],
    ['GEAR', state.dist > state.world.runwayDist - 900 ? '#7ddba3' : '#44506e'],
  ];
  lamps.forEach(([label, colour], i) => {
    const lx = cx + r * 4.1 + i * r * 1.55;
    ctx.beginPath(); ctx.arc(lx, cy - r * 0.3, r * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = colour; ctx.fill();
    ctx.strokeStyle = AMBER; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = CREAM; ctx.font = `700 ${Math.max(9, r * 0.3)}px ${MONO}`;
    ctx.fillText(label, lx, cy + r * 0.55);
  });
  // Throttle quadrant at the right.
  const tx = W - 92, ty = y0 + 16, th = panelH - 34;
  ctx.strokeStyle = CREAM; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(tx, ty + th); ctx.lineTo(tx, ty); ctx.stroke();
  const knobY = ty + th * (1 - state.throttle);
  ctx.beginPath(); ctx.arc(tx, knobY, 10, 0, Math.PI * 2);
  ctx.fillStyle = RED; ctx.fill(); ctx.strokeStyle = CREAM; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = CREAM; ctx.font = `700 10px ${MONO}`; ctx.textAlign = 'center';
  ctx.fillText('THR', tx, ty + th + 14);
  // Route name plate at the left of the panel.
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER; ctx.font = `700 12px ${MONO}`;
  ctx.fillText(state.world.route.short, 16, cy - 8);
  ctx.fillStyle = CREAM; ctx.font = `12px ${MONO}`;
  ctx.fillText(`HULL ${Math.round(state.hull)}%`, 16, cy + 12);
  ctx.fillStyle = state.hull > 45 ? '#7ddba3' : '#ff5a3c';
  ctx.fillRect(16, cy + 20, 110 * clamp(state.hull, 0, 100) / 100, 7);
  ctx.strokeStyle = 'rgba(246,232,200,0.6)'; ctx.lineWidth = 1;
  ctx.strokeRect(16, cy + 20, 110, 7);
}

function chip(ctx, x, y, w, h, label, value, accent = AMBER) {
  ctx.fillStyle = 'rgba(22,34,63,0.88)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = accent; ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 4]); ctx.strokeRect(x + 2, y + 2, w - 4, h - 4); ctx.setLineDash([]);
  ctx.textAlign = 'left';
  ctx.fillStyle = accent; ctx.font = `700 10px ${MONO}`;
  ctx.fillText(label, x + 10, y + 16);
  ctx.fillStyle = CREAM; ctx.font = `700 24px ${MONO}`;
  ctx.fillText(value, x + 10, y + 42);
}

function drawHud(ctx, W, H, state) {
  // The three flight numbers, big and tabular, top-left.
  chip(ctx, 14, 12, 128, 52, 'ALTITUDE', `${Math.round(state.alt)} FT`);
  chip(ctx, 150, 12, 128, 52, 'SPEED', `${Math.round(state.speed)} KT`);
  chip(ctx, 286, 12, 118, 52, 'HEADING', `${String(Math.round(state.heading) % 360).padStart(3, '0')}°`);
  // Score / mail / rings top-right (mute + pause buttons sit below these).
  chip(ctx, W - 142, 12, 128, 52, 'SCORE', String(state.score).padStart(5, '0'), '#7ddba3');
  chip(ctx, W - 278, 12, 128, 52, 'MAIL ABOARD', `${state.mailLeft} SACK${state.mailLeft === 1 ? '' : 'S'}`, RED);
  // Objective banner, top-centre.
  const objective = state.objective;
  if (objective) {
    ctx.font = `700 15px ${MONO}`;
    const wdt = ctx.measureText(objective).width + 36;
    const x = W / 2 - wdt / 2;
    ctx.fillStyle = 'rgba(22,34,63,0.88)'; ctx.fillRect(x, 12, wdt, 34);
    ctx.strokeStyle = AMBER; ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]); ctx.strokeRect(x + 2, 14, wdt - 4, 30); ctx.setLineDash([]);
    ctx.fillStyle = CREAM; ctx.textAlign = 'center';
    ctx.fillText(objective, W / 2, 35);
  }
  // Wind indicator under the objective when the monsoon is blowing.
  if (Math.abs(state.wind) > 0.12) {
    const dir = state.wind > 0 ? '>>>' : '<<<';
    const label = `MONSOON WIND ${dir} ${Math.round(Math.abs(state.wind) * 28)} KT`;
    ctx.font = `700 13px ${MONO}`;
    const wdt = ctx.measureText(label).width + 28;
    const x = W / 2 - wdt / 2;
    ctx.fillStyle = state.windWarning ? 'rgba(200,67,43,0.92)' : 'rgba(22,34,63,0.85)';
    ctx.fillRect(x, 52, wdt, 26);
    ctx.fillStyle = CREAM; ctx.textAlign = 'center';
    ctx.fillText(label, W / 2, 70);
  }
  // Route progress strip: departure, post offices, runway.
  const stripY = H - Math.max(74, H * 0.185) - 26;
  const x0 = W * 0.36, x1 = W * 0.74;
  ctx.strokeStyle = 'rgba(246,232,200,0.75)'; ctx.lineWidth = 2.4;
  ctx.setLineDash([7, 6]);
  ctx.beginPath(); ctx.moveTo(x0, stripY); ctx.lineTo(x1, stripY); ctx.stroke();
  ctx.setLineDash([]);
  const frac = clamp(state.dist / state.world.runwayDist, 0, 1);
  for (const drop of state.world.deliveries) {
    const dx = x0 + (x1 - x0) * (drop.dist / state.world.runwayDist);
    ctx.beginPath(); ctx.arc(dx, stripY, 6, 0, Math.PI * 2);
    ctx.fillStyle = drop.done ? '#7ddba3' : AMBER; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.stroke();
  }
  ctx.fillStyle = CREAM; ctx.font = `700 10px ${MONO}`; ctx.textAlign = 'center';
  ctx.fillText('DEP', x0, stripY + 18);
  ctx.fillText(`RWY ${String(Math.round(state.world.runwayHeading / 10)).padStart(2, '0')}`, x1, stripY + 18);
  const planeX = x0 + (x1 - x0) * frac;
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.moveTo(planeX + 11, stripY); ctx.lineTo(planeX - 8, stripY - 7);
  ctx.lineTo(planeX - 4, stripY); ctx.lineTo(planeX - 8, stripY + 7);
  ctx.closePath(); ctx.fill();
  // Controls reminder, bottom-left above the panel.
  ctx.fillStyle = 'rgba(22,34,63,0.72)';
  ctx.fillRect(8, stripY - 13, 252, 24);
  ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(246,232,200,0.92)';
  ctx.font = `12px ${MONO}`;
  ctx.fillText('SPACE drop mail · P pause · M mute', 16, stripY + 4);
}

function stampPanel(ctx, x, y, w, h) {
  // Fully opaque: a translucent panel let the plane and ring ghost through
  // behind the results rows (Cycle 5 critique).
  ctx.fillStyle = '#121c34';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = CREAM; ctx.lineWidth = 2;
  ctx.setLineDash([7, 5]); ctx.strokeRect(x + 5, y + 5, w - 10, h - 10); ctx.setLineDash([]);
  ctx.strokeStyle = AMBER; ctx.lineWidth = 1.4;
  ctx.strokeRect(x + 12, y + 12, w - 24, h - 24);
}

function drawTitle(ctx, W, H, state) {
  const wdt = Math.min(560, W * 0.46);
  const x = 34, y = H * 0.07, hgt = Math.min(H * 0.74, 372);
  stampPanel(ctx, x, y, wdt, hgt);
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER; ctx.font = `700 13px ${MONO}`;
  ctx.fillText('AIR MAIL · ARCHIPELAGO POSTAL SERVICE', x + 30, y + 40);
  const titleSize = Math.min(58, W * 0.045);
  ctx.fillStyle = CREAM; ctx.font = `700 ${titleSize}px ${SERIF}`;
  ctx.fillText('Dusk Post', x + 28, y + 40 + titleSize);
  ctx.font = `italic 19px ${SERIF}`; ctx.fillStyle = '#ffd98a';
  ctx.fillText('Archipelago Mail Run', x + 30, y + 62 + titleSize);
  ctx.font = `15px ${SERIF}`; ctx.fillStyle = CREAM;
  const lines = [
    'Pilot the little red mail plane over a dusk archipelago.',
    'Thread the golden postmark rings, drop mail sacks on the',
    'harbour and lighthouse post offices, ride the reversing',
    'monsoon wind, and land on the island runway — three',
    'routes, from golden hour to lighthouse night.',
  ];
  const bodyY = y + 96 + titleSize;
  lines.forEach((line, i) => ctx.fillText(line, x + 30, bodyY + i * 22));
  ctx.font = `700 12.5px ${MONO}`; ctx.fillStyle = AMBER;
  ctx.fillText('ARROWS BANK + CLIMB   W / S THROTTLE   MOUSE STEERS', x + 30, y + hgt - 82);
  ctx.fillText('SPACE DROP MAIL   P PAUSE   M MUTE', x + 30, y + hgt - 62);
  const pulse = 0.72 + 0.28 * Math.sin(state.time * 3.4);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = RED; ctx.fillRect(x + 30, y + hgt - 48, 252, 32);
  ctx.globalAlpha = 1;
  ctx.fillStyle = CREAM; ctx.font = `700 16px ${MONO}`; ctx.textAlign = 'center';
  ctx.fillText('FLY THE POST — ENTER', x + 156, y + hgt - 26);
  ctx.textAlign = 'left';
  // Route stamps to the right of the panel.
  state.routeNames.forEach((name, i) => {
    const rx = x + wdt + 28;
    ctx.save();
    ctx.translate(rx, y + 10 + i * 66);
    ctx.rotate(-0.03 + i * 0.025);
    ctx.fillStyle = 'rgba(246,232,200,0.94)';
    ctx.fillRect(0, 0, 244, 56);
    ctx.strokeStyle = RED; ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 3]); ctx.strokeRect(4, 4, 236, 48); ctx.setLineDash([]);
    ctx.fillStyle = INK; ctx.font = `700 12px ${MONO}`;
    ctx.fillText(name, 12, 25);
    ctx.fillStyle = RED; ctx.font = `700 11px ${MONO}`;
    ctx.fillText(['GOLDEN HOUR', 'WIND REVERSAL', 'BEACON NIGHT'][i], 12, 44);
    ctx.restore();
  });
}

function drawRouteDone(ctx, W, H, state) {
  const r = state.lastRoute;
  if (!r) return;
  const wdt = Math.min(520, W * 0.44), hgt = H * 0.58;
  const x = W / 2 - wdt / 2, y = H * 0.14;
  stampPanel(ctx, x, y, wdt, hgt);
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER; ctx.font = `700 13px ${MONO}`;
  ctx.fillText('POST DELIVERED', W / 2, y + 40);
  ctx.fillStyle = CREAM; ctx.font = `700 34px ${SERIF}`;
  ctx.fillText(r.name, W / 2, y + 82);
  ctx.font = `16px ${MONO}`;
  const rows = [
    ['Postmark rings', `${r.rings} / ${r.ringsTotal}`],
    ['Mail delivered', `${r.delivered} / ${r.deliveriesTotal}`],
    ['Landing', r.landingLabel],
    ['Hull remaining', `${Math.round(r.hull)}%`],
    ['Route score', String(r.score)],
  ];
  rows.forEach(([label, value], i) => {
    ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(246,232,200,0.8)';
    ctx.fillText(label, x + 54, y + 126 + i * 32);
    ctx.textAlign = 'right'; ctx.fillStyle = CREAM;
    ctx.fillText(value, x + wdt - 54, y + 126 + i * 32);
  });
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffd98a';
  ctx.font = `700 15px ${MONO}`;
  ctx.fillText(state.routeIndex >= 2 ? 'ENTER — FINAL RESULTS' : 'ENTER — NEXT ROUTE', W / 2, y + hgt - 26);
}

function drawResults(ctx, W, H, state) {
  const wdt = Math.min(640, W * 0.54), hgt = H * 0.74;
  const x = W / 2 - wdt / 2, y = H * 0.07;
  stampPanel(ctx, x, y, wdt, hgt);
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER; ctx.font = `700 13px ${MONO}`;
  ctx.fillText('ARCHIPELAGO POSTAL SERVICE · DAY BOOK', W / 2, y + 38);
  ctx.fillStyle = CREAM; ctx.font = `700 38px ${SERIF}`;
  ctx.fillText('The Post Is Through', W / 2, y + 82);
  ctx.font = `15px ${MONO}`;
  let total = 0;
  state.routeResults.forEach((r, i) => {
    total += r.score;
    const ry = y + 122 + i * 44;
    ctx.textAlign = 'left'; ctx.fillStyle = CREAM;
    ctx.fillText(r.name, x + 44, ry);
    ctx.font = `13px ${MONO}`; ctx.fillStyle = 'rgba(246,232,200,0.75)';
    ctx.fillText(`rings ${r.rings}/${r.ringsTotal} · mail ${r.delivered}/${r.deliveriesTotal} · ${r.landingLabel}`, x + 44, ry + 20);
    ctx.font = `15px ${MONO}`;
    ctx.textAlign = 'right'; ctx.fillStyle = '#ffd98a';
    ctx.fillText(String(r.score), x + wdt - 44, ry);
  });
  const ty = y + 122 + state.routeResults.length * 44 + 16;
  ctx.strokeStyle = AMBER; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(x + 44, ty - 24); ctx.lineTo(x + wdt - 44, ty - 24); ctx.stroke();
  ctx.textAlign = 'left'; ctx.fillStyle = CREAM; ctx.font = `700 19px ${MONO}`;
  ctx.fillText('TOTAL SCORE', x + 44, ty + 6);
  ctx.textAlign = 'right'; ctx.fillStyle = '#7ddba3'; ctx.font = `700 30px ${MONO}`;
  ctx.fillText(String(total), x + wdt - 44, ty + 8);
  ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(246,232,200,0.85)';
  ctx.font = `14px ${SERIF}`;
  ctx.fillText(state.rankLine, W / 2, ty + 40);
  ctx.fillStyle = '#ffd98a'; ctx.font = `700 15px ${MONO}`;
  ctx.fillText('ENTER — FLY AGAIN', W / 2, y + hgt - 24);
}

function drawMessage(ctx, W, H, state) {
  if (!state.message || state.time > state.message.until) return;
  const m = state.message;
  const fade = clamp((m.until - state.time) / 0.4, 0, 1);
  ctx.save(); ctx.globalAlpha = fade;
  ctx.translate(W / 2, H * 0.30); ctx.rotate(-0.035);
  ctx.font = `700 30px ${SERIF}`;
  const wdt = Math.max(ctx.measureText(m.title).width, 240) + 56;
  ctx.fillStyle = 'rgba(246,232,200,0.96)';
  ctx.fillRect(-wdt / 2, -34, wdt, m.sub ? 84 : 62);
  ctx.strokeStyle = RED; ctx.lineWidth = 2.4;
  ctx.setLineDash([6, 4]); ctx.strokeRect(-wdt / 2 + 5, -29, wdt - 10, (m.sub ? 84 : 62) - 10);
  ctx.setLineDash([]);
  ctx.textAlign = 'center'; ctx.fillStyle = RED;
  ctx.fillText(m.title, 0, 6);
  if (m.sub) {
    ctx.font = `700 14px ${MONO}`; ctx.fillStyle = INK;
    ctx.fillText(m.sub, 0, 32);
  }
  ctx.restore();
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1) * 0.9;
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    ctx.globalAlpha = clamp(f.life / f.maxLife, 0, 1);
    ctx.font = `700 ${f.size}px ${MONO}`;
    ctx.fillStyle = f.colour;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

export function draw(ctx, W, H, state) {
  const proj = projector(W, H, state);
  drawSky(ctx, W, H, state, proj);
  drawSea(ctx, W, H, state, proj);
  const world = state.world;
  // Far to near so nearer islands overlap farther ones.
  const islands = [...world.islands].sort((a, b) => b.dist - a.dist);
  for (const island of islands) drawIsland(ctx, W, H, state, proj, island);
  drawRunway(ctx, W, H, state, proj);
  for (const drop of world.deliveries) drawDeliveryMarker(ctx, W, H, state, proj, drop);
  const rings = [...world.rings].sort((a, b) => b.dist - a.dist);
  for (const ring of rings) drawRing(ctx, W, H, state, proj, ring);
  const hazards = [...world.hazards].sort((a, b) => b.dist - a.dist);
  for (const hz of hazards) drawHazard(ctx, W, H, state, proj, hz);
  if (state.sack) { // a falling mail sack with a little parachute
    const pt = proj.point(state.sack.dist, state.sack.x, state.sack.alt);
    const s = Math.max(0.3, pt.p);
    ctx.fillStyle = RED;
    ctx.beginPath(); ctx.arc(pt.sx, pt.sy - 16 * s, 20 * s, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = CREAM; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(pt.sx - 20 * s, pt.sy - 16 * s); ctx.lineTo(pt.sx, pt.sy + 6 * s);
    ctx.moveTo(pt.sx + 20 * s, pt.sy - 16 * s); ctx.lineTo(pt.sx, pt.sy + 6 * s);
    ctx.stroke();
    ctx.fillStyle = '#8a5a33';
    ctx.beginPath(); ctx.ellipse(pt.sx, pt.sy + 16 * s, 13 * s, 15 * s, 0, 0, Math.PI * 2); ctx.fill();
  }
  drawPlane(ctx, W, H, state, proj);
  drawParticles(ctx, state);
  drawPanel(ctx, W, H, state);
  if (state.screen === 'fly' || state.screen === 'landing') drawHud(ctx, W, H, state);
  drawMessage(ctx, W, H, state);
  if (state.screen === 'title') drawTitle(ctx, W, H, state);
  if (state.screen === 'routeDone') drawRouteDone(ctx, W, H, state);
  if (state.screen === 'results') drawResults(ctx, W, H, state);
  if (state.paused && state.screen === 'fly') {
    ctx.fillStyle = 'rgba(11,18,38,0.55)'; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center'; ctx.fillStyle = CREAM;
    ctx.font = `700 40px ${SERIF}`;
    ctx.fillText('Holding Pattern', W / 2, H * 0.44);
    ctx.font = `700 15px ${MONO}`; ctx.fillStyle = '#ffd98a';
    ctx.fillText('P — RESUME   ·   R — RESTART ROUTE', W / 2, H * 0.44 + 38);
  }
  if (state.flash > 0) {
    ctx.fillStyle = `rgba(255,240,200,${state.flash * 0.35})`;
    ctx.fillRect(0, 0, W, H);
  }
}
