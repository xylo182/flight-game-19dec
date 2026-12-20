// Route definitions and seeded world generation for Dusk Post.
// A route is a straight mail run over the archipelago: postmark rings to
// thread, island post offices to drop mail on, storm cells and bird flocks
// to avoid, and a runway island at the end to land on. Everything is plain
// data generated from the seed, then validated, before anything is drawn.

import { makeRng } from './random.js';

export const ROUTES = [
  {
    name: 'Route 1 · Senja Harbour',
    short: 'SENJA HARBOUR',
    brief: 'Golden hour over the harbour islands. Thread the postmark rings, drop mail at the two post offices, land on Runway 27.',
    length: 3400, heading: 270, wind: 0, night: 0, storm: 0.25,
    palette: { skyTop: '#27355e', skyMid: '#7a4a63', skyLow: '#e8834f', sun: '#ffd98a', sea: '#17616b', seaDark: '#0f4650', land: '#2e6b4f', landDark: '#1f4d38', sand: '#e8c98a' },
  },
  {
    name: 'Route 2 · Monsoon Crossing',
    short: 'MONSOON CROSSING',
    brief: 'The monsoon wind reverses without asking. Watch the wind arrow, crab into the gusts, and keep the mail dry between storm cells.',
    length: 3800, heading: 315, wind: 1, night: 0.35, storm: 1,
    palette: { skyTop: '#1d2a4a', skyMid: '#3d4a68', skyLow: '#b06a52', sun: '#f2b26b', sea: '#14505c', seaDark: '#0c3842', land: '#275c46', landDark: '#183f30', sand: '#d9b87c' },
  },
  {
    name: 'Route 3 · Lighthouse Night',
    short: 'LIGHTHOUSE NIGHT',
    brief: 'Last post of the day. Fly by lighthouse beam and runway lights, deliver to the beacon island, and grease the night landing.',
    length: 3600, heading: 90, wind: 0.35, night: 1, storm: 0.15,
    palette: { skyTop: '#0b1226', skyMid: '#16224a', skyLow: '#4a3a5e', sun: '#f6e8c8', sea: '#0d2f45', seaDark: '#081f30', land: '#173d33', landDark: '#0f2b24', sand: '#a98f62' },
  },
];

const ISLAND_NAMES = ['Pulau Senja', 'Karang Post', 'Teluk Amber', 'Pulau Mercu', 'Batu Surat', 'Kuala Indigo', 'Pulau Cap', 'Tanjung Kertas'];

// Build one route's world. Distances are metres along the run; lateral x is
// -1 (far left) .. 1 (far right); altitude is feet. The runway sits at the
// route length, centred on x = 0.
export function buildRoute(routeIndex, seed) {
  const route = ROUTES[routeIndex];
  const rng = makeRng(seed * 7919 + routeIndex * 104729 + 17);
  const deco = rng.child('islands');
  const play = rng.child('gameplay');

  const islands = [];
  for (let d = 260; d < route.length - 500; d += deco.range(300, 520)) {
    const side = deco.chance(0.5) ? -1 : 1;
    islands.push({
      dist: d, x: side * deco.range(0.85, 1.9), size: deco.range(0.7, 1.5),
      seed: deco.int(1, 99999), palms: deco.int(2, 6), houses: deco.int(0, 5),
      lighthouse: deco.chance(0.22), kind: 'deco',
    });
  }

  // Two delivery post offices per route, on islands near the flight line.
  const deliveries = [];
  const dropFractions = [0.34, 0.68];
  dropFractions.forEach((frac, i) => {
    const dist = Math.round(route.length * frac);
    const x = play.range(-0.45, 0.45);
    const kind = (routeIndex === 2 || i === 1) ? 'lighthouse' : 'harbour';
    deliveries.push({
      dist, x, kind, name: ISLAND_NAMES[(routeIndex * 2 + i) % ISLAND_NAMES.length],
      done: false, accuracy: 0,
    });
    islands.push({
      dist, x, size: 1.25, seed: play.int(1, 99999), palms: 5, houses: 6,
      lighthouse: kind === 'lighthouse', harbour: kind === 'harbour', kind: 'post',
    });
  });

  // Postmark rings: the signature collectible. A stamped gold ring with a
  // perforated edge; threading its centre pays best.
  const rings = [];
  const ringCount = 7;
  for (let i = 0; i < ringCount; i++) {
    const dist = Math.round(420 + (route.length - 1100) * (i / (ringCount - 1)) + play.range(-60, 60));
    rings.push({
      dist, x: play.range(-0.62, 0.62), alt: play.range(520, 1250),
      radius: 0.34, state: 'open', // open | threaded | missed
    });
  }

  // Storm cells and bird flocks: hazards that cost hull and shake the plane.
  const hazards = [];
  const stormCount = Math.round(2 + route.storm * 5);
  for (let i = 0; i < stormCount; i++) {
    hazards.push({
      type: 'storm', dist: play.range(700, route.length - 800),
      x: play.range(-0.8, 0.8), alt: play.range(600, 1300), radius: 0.42, hit: false, seed: play.int(1, 9999),
    });
  }
  for (let i = 0; i < 3; i++) {
    hazards.push({
      type: 'birds', dist: play.range(600, route.length - 700),
      x: play.range(-0.7, 0.7), alt: play.range(500, 1100), radius: 0.3, hit: false, seed: play.int(1, 9999),
    });
  }

  islands.sort((a, b) => a.dist - b.dist);
  const world = {
    route, routeIndex, seed, islands, deliveries, rings, hazards,
    runwayDist: route.length, runwayHeading: route.heading,
  };
  validate(world);
  return world;
}

// A generated route must be flyable: rings reachable, deliveries clear of
// storm cells, runway approach unobstructed. Throwing here fails loudly in
// QA instead of shipping an impossible route.
function validate(world) {
  const { route, rings, deliveries, hazards } = world;
  if (rings.length < 5) throw new Error('route has too few rings');
  for (const ring of rings) {
    if (ring.dist < 300 || ring.dist > route.length - 600) throw new Error('ring outside flyable band');
    if (Math.abs(ring.x) > 0.75 || ring.alt < 420 || ring.alt > 1400) throw new Error('ring unreachable');
  }
  for (const drop of deliveries) {
    for (const hz of hazards) {
      if (Math.abs(hz.dist - drop.dist) < 260 && Math.abs(hz.x - drop.x) < 0.6) {
        hz.x = hz.x < drop.x ? drop.x - 0.85 : drop.x + 0.85; // nudge the storm off the post office
      }
    }
  }
  for (const hz of hazards) {
    if (hz.dist > route.length - 650) hz.dist = route.length - 750; // keep the final approach clear
  }
}

export const SCORE = {
  ringCentre: 200, ringEdge: 120, delivery: 400, deliveryBonus: 200,
  landingMax: 1000, hullPerPoint: 4, timeBonusMax: 300,
};
