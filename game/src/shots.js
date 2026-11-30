// The screenshot scenes behind ?shot=title|gather|night|end. Each one
// plays the real rules forward from a fresh world for a fixed number of
// steps, steered by a small autopilot, so every frame is what a short
// game really looks like — and the same seed always gives the same frame.
import { DAY_SECONDS } from './config.js';
import { angleTo, distance } from './random.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const STEP = 1 / 60;
const TITLE_SECONDS = 6;
const GATHER_SECONDS = 40;
const NIGHT_SECONDS = 24;
const END_LIMIT_SECONDS = 600;

/** Steer the player toward the nearest tree or rock and swing at it,
 * so the gather scene ends mid-chop with a living tree in frame. */
function gatherPilot(game) {
  const player = game.player;
  const world = game.world;
  let target = null;
  let best = Infinity;
  for (const node of world.nodes) {
    if (node.hits >= node.maxHits) continue;
    if (node.kind !== 'tree' && node.kind !== 'rock') continue;
    const d = distance(player.x, player.y, node.x, node.y);
    if (d < best) {
      best = d;
      target = node;
    }
  }
  if (!target) return;
  if (best < player.reach * 0.9) {
    game.swingToward(angleTo(player.x, player.y, target.x, target.y), true);
    return;
  }
  const heading = angleTo(player.x, player.y, target.x, target.y);
  player.move(Math.cos(heading), Math.sin(heading), STEP);
}

/** Stand by the fire and swing at any wolf that gets too close. */
function nightPilot(game) {
  const player = game.player;
  const fire = game.world.fires.find((f) => f.lit);
  if (fire) {
    const d = distance(player.x, player.y, fire.x, fire.y);
    if (d > 60) {
      const heading = angleTo(player.x, player.y, fire.x, fire.y);
      player.move(Math.cos(heading), Math.sin(heading), STEP);
      return;
    }
  }
  const pack = game.wolves;
  let nearest = null;
  let best = Infinity;
  for (const wolf of pack.wolves) {
    const d = distance(player.x, player.y, wolf.x, wolf.y);
    if (d < best) {
      best = d;
      nearest = wolf;
    }
  }
  if (nearest && best < player.reach) {
    game.swingToward(angleTo(player.x, player.y, nearest.x, nearest.y), true);
  }
}

/** Run the game forward `seconds` of play, piloted or idle. */
function runFor(game, seconds, pilot) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (pilot) pilot(game);
    game.tick(STEP);
    if (!game.player.alive) break;
  }
}

/**
 * Set the game to the named scene and return the screen to draw.
 * Any other name is the title scene.
 */
export function stageShot(name, game) {
  game.reset(1);
  if (name === 'gather') {
    runFor(game, GATHER_SECONDS, gatherPilot);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'night') {
    // A stocked survivor: campfire lit, spear in hand, wolves closing in.
    game.player.addResource('wood', 12);
    game.player.addResource('stone', 8);
    game.crafting.build('campfire');
    game.player.addResource('wood', 3);
    game.player.addResource('stone', 2);
    game.crafting.build('spear');
    game.world.time = DAY_SECONDS - 2;
    runFor(game, NIGHT_SECONDS, nightPilot);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    // A careless survivor: no fire, no spear, standing still at night.
    game.world.time = DAY_SECONDS - 1;
    runFor(game, END_LIMIT_SECONDS, null);
    return { screen: game.player.alive ? SCREEN_PLAY : SCREEN_OVER };
  }
  runFor(game, TITLE_SECONDS, null);
  return { screen: SCREEN_TITLE };
}
