// Shadow wolves: the night's threat. They slip in from the dark at
// dusk, circle the survivor, and lunge when they are close. A lit
// campfire holds them off, a spear drives them off, and dawn sends
// whatever is left slinking back into the trees.
import {
  CAMPFIRE_WOLF_KEEPOUT,
  WOLF_BITE_COOLDOWN,
  WOLF_BITE_DAMAGE,
  WOLF_HUNT_SPEED,
  WOLF_MAX_HEALTH,
  WOLF_RADIUS,
  WOLF_SPEED,
  WOLF_SPAWN_EDGE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  wolvesForNight,
} from './config.js';
import { angleTo, clamp, distance, makeRng } from './random.js';

export class WolfPack {
  constructor(world) {
    this.world = world;
    this.wolves = [];
    this.repelled = 0;
    this.rng = makeRng(world.seed + 77);
    this.spawnedForNight = 0;
  }

  reset(seed) {
    this.wolves = [];
    this.repelled = 0;
    this.spawnedForNight = 0;
    this.rng = makeRng(seed + 77);
  }

  // At dusk the pack for this night is counted; wolves trickle in one
  // at a time from a random edge, away from the player's firelight.
  beginNight(night) {
    this.spawnedForNight = 0;
    this.packSize = wolvesForNight(night);
    this.spawnTimer = 1.5;
  }

  update(dt, player, onBite, onHowl) {
    if (!this.world.isNight) {
      // Dawn: every wolf still standing flees and counts as repelled.
      for (const wolf of this.wolves) this.repelled += 1;
      this.wolves = [];
      return;
    }
    if (this.spawnedForNight < this.packSize) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnWolf(player);
        this.spawnedForNight += 1;
        this.spawnTimer = 2.5 + this.rng() * 3;
        if (onHowl) onHowl();
      }
    }
    for (let i = this.wolves.length - 1; i >= 0; i -= 1) {
      const wolf = this.wolves[i];
      wolf.biteTimer = Math.max(0, wolf.biteTimer - dt);
      wolf.anim += dt;
      const d = distance(wolf.x, wolf.y, player.x, player.y);
      const fire = this.world.fireNear(wolf.x, wolf.y, CAMPFIRE_WOLF_KEEPOUT);
      if (fire) {
        // Held off by the firelight: pace around its edge, growling.
        const away = angleTo(fire.x, fire.y, wolf.x, wolf.y);
        const tx = fire.x + Math.cos(away) * (CAMPFIRE_WOLF_KEEPOUT + 12);
        const ty = fire.y + Math.sin(away) * (CAMPFIRE_WOLF_KEEPOUT + 12);
        wolf.x += (tx - wolf.x) * Math.min(1, dt * 1.5);
        wolf.y += (ty - wolf.y) * Math.min(1, dt * 1.5);
        wolf.facing = angleTo(wolf.x, wolf.y, player.x, player.y);
        continue;
      }
      const speed = d < 220 ? WOLF_HUNT_SPEED : WOLF_SPEED;
      // Circle a little before lunging: wolves strafe while they close in.
      const approach = angleTo(wolf.x, wolf.y, player.x, player.y);
      const strafe = wolf.strafe * 0.5;
      const heading = approach + strafe;
      wolf.x += Math.cos(heading) * speed * dt;
      wolf.y += Math.sin(heading) * speed * dt;
      wolf.facing = approach;
      wolf.x = clamp(wolf.x, WOLF_SPAWN_EDGE, WORLD_WIDTH - WOLF_SPAWN_EDGE);
      wolf.y = clamp(wolf.y, WOLF_SPAWN_EDGE, WORLD_HEIGHT - WOLF_SPAWN_EDGE);
      if (d < WOLF_RADIUS + 18 && wolf.biteTimer <= 0) {
        wolf.biteTimer = WOLF_BITE_COOLDOWN;
        wolf.lunge = 0.3;
        if (onBite) onBite(wolf);
      }
      wolf.lunge = Math.max(0, wolf.lunge - dt);
    }
  }

  spawnWolf(player) {
    const rng = this.rng;
    const side = Math.floor(rng() * 4);
    let x = 0;
    let y = 0;
    if (side === 0) { x = rng() * WORLD_WIDTH; y = WOLF_SPAWN_EDGE; }
    if (side === 1) { x = rng() * WORLD_WIDTH; y = WORLD_HEIGHT - WOLF_SPAWN_EDGE; }
    if (side === 2) { x = WOLF_SPAWN_EDGE; y = rng() * WORLD_HEIGHT; }
    if (side === 3) { x = WORLD_WIDTH - WOLF_SPAWN_EDGE; y = rng() * WORLD_HEIGHT; }
    // Never drop one on top of the player.
    if (distance(x, y, player.x, player.y) < 500) {
      x = WORLD_WIDTH - x;
      y = WORLD_HEIGHT - y;
    }
    this.wolves.push({
      x, y,
      health: WOLF_MAX_HEALTH,
      facing: angleTo(x, y, player.x, player.y),
      strafe: rng() < 0.5 ? -1 : 1,
      biteTimer: 0,
      lunge: 0,
      anim: rng() * 10,
      hurtFlash: 0,
    });
  }

  // A spear or axe swing landing on a wolf. A hurt wolf flees for good.
  hitAt(x, y, radius, damage) {
    let hit = null;
    for (let i = this.wolves.length - 1; i >= 0; i -= 1) {
      const wolf = this.wolves[i];
      if (distance(x, y, wolf.x, wolf.y) < radius + WOLF_RADIUS) {
        wolf.health -= damage;
        wolf.hurtFlash = 0.25;
        hit = wolf;
        if (wolf.health <= 0) {
          this.wolves.splice(i, 1);
          this.repelled += 1;
        }
        break;
      }
    }
    return hit;
  }

  // How close the nearest wolf is; the HUD uses it for the danger pulse.
  nearestDistance(player) {
    let best = Infinity;
    for (const wolf of this.wolves) {
      best = Math.min(best, distance(wolf.x, wolf.y, player.x, player.y));
    }
    return best;
  }
}
