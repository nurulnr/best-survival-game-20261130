// The vale itself: a seeded patch of wild land with trees to chop,
// rocks to mine, berry bushes and fibre tufts to pick, ponds to walk
// around, and the campfires the player builds. It also owns the clock:
// a day is a full loop of daylight, dusk, night and dawn.
import {
  BUSH_COUNT,
  BUSH_REGROW_SECONDS,
  DAY_LENGTH,
  DAY_SECONDS,
  FLOWER_COUNT,
  NIGHT_SECONDS,
  POND_COUNT,
  ROCK_COUNT,
  TREE_COUNT,
  TUFT_COUNT,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './config.js';
import { clamp, distance, makeRng, pickInRange, pickInt, smoothstep } from './random.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';
export const KIND_TUFT = 'tuft';

export class Vale {
  constructor(seed) {
    this.seed = seed;
    this.rng = makeRng(seed);
    this.time = 0; // seconds into the current day (0 = dawn)
    this.day = 1;
    this.raining = false;
    this.rainTimer = 0;
    this.nodes = [];
    this.fires = [];
    this.flowers = [];
    this.ponds = [];
    this.clearing = { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2, radius: 190 };
    this.build();
  }

  build() {
    const rng = this.rng;
    const margin = 70;
    const scatter = (count, minGap, make) => {
      let placed = 0;
      let tries = 0;
      while (placed < count && tries < count * 40) {
        tries += 1;
        const x = pickInRange(rng, margin, WORLD_WIDTH - margin);
        const y = pickInRange(rng, margin, WORLD_HEIGHT - margin);
        if (distance(x, y, this.clearing.x, this.clearing.y) < this.clearing.radius) continue;
        if (this.nodes.some((n) => distance(x, y, n.x, n.y) < minGap)) continue;
        this.nodes.push(make(x, y));
        placed += 1;
      }
    };

    scatter(TREE_COUNT, 90, (x, y) => ({
      kind: KIND_TREE, x, y, hits: 0, maxHits: 3, size: pickInRange(rng, 0.85, 1.25),
      sway: rng() * Math.PI * 2, tint: pickInt(rng, 0, 2),
    }));
    scatter(ROCK_COUNT, 80, (x, y) => ({
      kind: KIND_ROCK, x, y, hits: 0, maxHits: 3, size: pickInRange(rng, 0.8, 1.3),
      tint: pickInt(rng, 0, 2),
    }));
    scatter(BUSH_COUNT, 80, (x, y) => ({
      kind: KIND_BUSH, x, y, hits: 0, maxHits: 1, berries: 2,
      regrow: 0, size: pickInRange(rng, 0.9, 1.2),
    }));
    scatter(TUFT_COUNT, 60, (x, y) => ({
      kind: KIND_TUFT, x, y, hits: 0, maxHits: 1, size: pickInRange(rng, 0.8, 1.2),
    }));

    for (let i = 0; i < FLOWER_COUNT; i += 1) {
      this.flowers.push({
        x: pickInRange(rng, margin, WORLD_WIDTH - margin),
        y: pickInRange(rng, margin, WORLD_HEIGHT - margin),
        colour: ['#e86a8a', '#f2d06b', '#ffffff', '#c98bf0'][pickInt(rng, 0, 3)],
        size: pickInRange(rng, 2, 4),
      });
    }
    for (let i = 0; i < POND_COUNT; i += 1) {
      this.ponds.push({
        x: pickInRange(rng, 300, WORLD_WIDTH - 300),
        y: pickInRange(rng, 300, WORLD_HEIGHT - 300),
        rx: pickInRange(rng, 90, 160),
        ry: pickInRange(rng, 60, 100),
      });
    }
    // The opening campfire: a dead fire ring at the clearing's heart,
    // so the first night has a place to come home to.
    this.fires.push({ x: this.clearing.x, y: this.clearing.y, lit: false, fuel: 0 });
  }

  // --- the clock -------------------------------------------------------

  get isNight() {
    return this.time >= DAY_SECONDS;
  }

  get nightNumber() {
    return this.isNight ? this.day : this.day - 1;
  }

  // 0 at dawn, 1 at dusk, back toward 0 through the night.
  daylight() {
    if (this.time < DAY_SECONDS) {
      const t = this.time / DAY_SECONDS;
      return 1 - 0.35 * smoothstep(0.75, 1, t);
    }
    const t = (this.time - DAY_SECONDS) / NIGHT_SECONDS;
    return 0.65 * smoothstep(0.85, 1, t);
  }

  // The sun/moon dial position, 0..1 around a half circle.
  dialAngle() {
    return (this.time / DAY_LENGTH) * Math.PI;
  }

  advanceClock(dt) {
    this.time += dt;
    if (this.time >= DAY_LENGTH) {
      this.time -= DAY_LENGTH;
      this.day += 1;
      return 'dawn';
    }
    if (this.isNight && this.time - dt < DAY_SECONDS) return 'dusk';
    return null;
  }

  // --- weather ---------------------------------------------------------

  updateWeather(dt, rng) {
    this.rainTimer -= dt;
    if (this.rainTimer <= 0) {
      this.raining = !this.raining && rng() < 0.3;
      this.rainTimer = this.raining ? pickInRange(rng, 12, 25) : pickInRange(rng, 40, 90);
    }
  }

  // --- nodes -----------------------------------------------------------

  // The nearest living node of any kind within reach of a point.
  nearestNode(x, y, reach) {
    let best = null;
    let bestDist = reach;
    for (const node of this.nodes) {
      if (node.hits >= node.maxHits) continue;
      if (node.kind === KIND_BUSH && node.berries <= 0) continue;
      const d = distance(x, y, node.x, node.y);
      if (d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
    return best;
  }

  // Strike a node once; returns what fell off, or null when it is spent.
  strike(node) {
    node.hits += 1;
    if (node.kind === KIND_TREE) {
      if (node.hits >= node.maxHits) return { resource: 'wood', amount: 3 };
      return { resource: 'wood', amount: 1 };
    }
    if (node.kind === KIND_ROCK) {
      if (node.hits >= node.maxHits) return { resource: 'stone', amount: 3 };
      return { resource: 'stone', amount: 1 };
    }
    if (node.kind === KIND_BUSH) {
      node.berries = 0;
      node.regrow = BUSH_REGROW_SECONDS;
      return { resource: 'berry', amount: 2 };
    }
    return { resource: 'fiber', amount: 2 };
  }

  update(dt) {
    for (const node of this.nodes) {
      if (node.kind === KIND_BUSH && node.berries <= 0) {
        node.regrow -= dt;
        if (node.regrow <= 0) {
          node.berries = 2;
          node.hits = 0;
        }
      }
    }
    for (const fire of this.fires) {
      if (fire.lit) fire.fuel = Math.max(0, fire.fuel - dt);
      if (fire.fuel <= 0) fire.lit = false;
    }
  }

  // A point is blocked when it sits inside a pond or a solid node.
  blocked(x, y, radius) {
    for (const pond of this.ponds) {
      const dx = (x - pond.x) / (pond.rx + radius * 0.4);
      const dy = (y - pond.y) / (pond.ry + radius * 0.4);
      if (dx * dx + dy * dy < 1) return true;
    }
    for (const node of this.nodes) {
      if (node.hits >= node.maxHits) continue;
      if (node.kind === KIND_TREE || node.kind === KIND_ROCK) {
        if (distance(x, y, node.x, node.y) < 26 * node.size + radius * 0.5) return true;
      }
    }
    return false;
  }

  inBounds(x, y, margin) {
    return x > margin && x < WORLD_WIDTH - margin && y > margin && y < WORLD_HEIGHT - margin;
  }

  // The campfire nearest a point, within its light radius.
  fireNear(x, y, radius) {
    for (const fire of this.fires) {
      if (fire.lit && distance(x, y, fire.x, fire.y) < radius) return fire;
    }
    return null;
  }

  litFireCount() {
    return this.fires.filter((f) => f.lit).length;
  }

  reset(seed) {
    this.seed = seed;
    this.rng = makeRng(seed);
    this.time = 0;
    this.day = 1;
    this.raining = false;
    this.rainTimer = 0;
    this.nodes = [];
    this.fires = [];
    this.flowers = [];
    this.ponds = [];
    this.build();
  }
}
