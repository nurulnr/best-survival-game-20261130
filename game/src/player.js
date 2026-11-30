// The survivor: movement, hunger and health, the axe swing, and the
// little inventory of wood, stone, berries and fibre that everything
// else in the game spends.
import {
  BERRY_HUNGER,
  HUNGER_DRAIN_PER_SECOND,
  PLAYER_MAX_HEALTH,
  PLAYER_MAX_HUNGER,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  STARVING_DAMAGE_PER_SECOND,
  STEW_HEAL,
  STEW_HUNGER,
  SWING_COOLDOWN,
  SWING_RANGE,
  SPEAR_RANGE_BONUS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './config.js';
import { clamp, distance } from './random.js';

export class Player {
  constructor(world) {
    this.world = world;
    this.reset();
  }

  reset() {
    this.x = this.world.clearing.x;
    this.y = this.world.clearing.y + 90;
    this.health = PLAYER_MAX_HEALTH;
    this.hunger = PLAYER_MAX_HUNGER;
    this.inventory = { wood: 0, stone: 0, berry: 0, fiber: 0 };
    this.gathered = { wood: 0, stone: 0, berry: 0, fiber: 0 };
    this.hasSpear = false;
    this.torchTime = 0;
    this.stews = 0;
    this.swingTimer = 0;
    this.swingAngle = -Math.PI / 2;
    this.facing = -Math.PI / 2;
    this.moving = false;
    this.hurtFlash = 0;
    this.stepTimer = 0;
    this.alive = true;
  }

  get reach() {
    return SWING_RANGE + (this.hasSpear ? SPEAR_RANGE_BONUS : 0);
  }

  get speed() {
    return PLAYER_SPEED;
  }

  // Walk with the keys; trees, rocks and ponds push back, the world edge
  // holds. Returns true while the player is actually moving.
  move(dx, dy, dt) {
    if (!this.alive) return false;
    this.moving = dx !== 0 || dy !== 0;
    if (!this.moving) return false;
    const nx = this.x + dx * this.speed * dt;
    const ny = this.y + dy * this.speed * dt;
    if (this.world.inBounds(nx, this.y, PLAYER_RADIUS) && !this.world.blocked(nx, this.y, PLAYER_RADIUS)) {
      this.x = nx;
    }
    if (this.world.inBounds(this.x, ny, PLAYER_RADIUS) && !this.world.blocked(this.x, ny, PLAYER_RADIUS)) {
      this.y = ny;
    }
    this.facing = Math.atan2(dy, dx);
    this.stepTimer -= dt;
    return true;
  }

  // One swing of the axe (or spear): whatever node or wolf lies in the
  // arc in front of the player takes the hit.
  swing(angle, onHitNode, onHitWolf) {
    if (!this.alive || this.swingTimer > 0) return false;
    this.swingTimer = SWING_COOLDOWN;
    this.swingAngle = angle;
    const reach = this.reach;
    const hx = this.x + Math.cos(angle) * reach * 0.6;
    const hy = this.y + Math.sin(angle) * reach * 0.6;
    const node = this.world.nearestNode(hx, hy, reach * 0.75);
    if (node) {
      onHitNode(node);
      return true;
    }
    if (onHitWolf) onHitWolf(hx, hy, reach * 0.75);
    return true;
  }

  eatBerry() {
    if (this.inventory.berry <= 0 || this.hunger >= PLAYER_MAX_HUNGER) return false;
    this.inventory.berry -= 1;
    this.hunger = clamp(this.hunger + BERRY_HUNGER, 0, PLAYER_MAX_HUNGER);
    return true;
  }

  eatStew() {
    if (this.stews <= 0) return false;
    this.stews -= 1;
    this.hunger = clamp(this.hunger + STEW_HUNGER, 0, PLAYER_MAX_HUNGER);
    this.health = clamp(this.health + STEW_HEAL, 0, PLAYER_MAX_HEALTH);
    return true;
  }

  addResource(kind, amount) {
    this.inventory[kind] = (this.inventory[kind] || 0) + amount;
    this.gathered[kind] = (this.gathered[kind] || 0) + amount;
  }

  canAfford(recipe) {
    return recipe.every(([kind, amount]) => (this.inventory[kind] || 0) >= amount);
  }

  spend(recipe) {
    if (!this.canAfford(recipe)) return false;
    for (const [kind, amount] of recipe) this.inventory[kind] -= amount;
    return true;
  }

  takeDamage(amount) {
    if (!this.alive) return;
    this.health -= amount;
    this.hurtFlash = 0.35;
    if (this.health <= 0) {
      this.health = 0;
      this.alive = false;
    }
  }

  heal(amount) {
    this.health = clamp(this.health + amount, 0, PLAYER_MAX_HEALTH);
  }

  // Hunger ticks down every frame; a starving survivor loses health.
  // Standing by a lit fire at night slowly warms them back up.
  update(dt, nearFire) {
    if (!this.alive) return;
    this.swingTimer = Math.max(0, this.swingTimer - dt);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    this.torchTime = Math.max(0, this.torchTime - dt);
    this.hunger = clamp(this.hunger - HUNGER_DRAIN_PER_SECOND * dt, 0, PLAYER_MAX_HUNGER);
    if (this.hunger <= 0) {
      this.health -= STARVING_DAMAGE_PER_SECOND * dt;
      if (this.health <= 0) {
        this.health = 0;
        this.alive = false;
      }
    } else if (nearFire && this.world.isNight) {
      this.heal(1.2 * dt);
    }
  }

  totalGathered() {
    return this.gathered.wood + this.gathered.stone + this.gathered.berry + this.gathered.fiber;
  }
}
