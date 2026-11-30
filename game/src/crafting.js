// Crafting: what the survivor can build from the vale, and what each
// build costs. Gathering leads to crafting, and crafting answers the
// night: fire holds the wolves off, a spear drives them off, a torch
// carries light away from the fire, and a stew spends food to buy health.
import {
  CAMPFIRE_LIGHT_RADIUS,
  RECIPE_CAMPFIRE,
  RECIPE_SPEAR,
  RECIPE_STEW,
  RECIPE_TORCH,
  TORCH_DURATION,
} from './config.js';
import { distance } from './random.js';

export const CRAFTS = [
  {
    key: '1', id: 'campfire', name: 'Campfire', recipe: RECIPE_CAMPFIRE,
    blurb: 'Wolves avoid its glow.',
  },
  {
    key: '2', id: 'torch', name: 'Torch', recipe: RECIPE_TORCH,
    blurb: 'Carry light for 60s.',
  },
  {
    key: '3', id: 'spear', name: 'Ember Spear', recipe: RECIPE_SPEAR,
    blurb: 'Longer reach, 2x damage.',
  },
  {
    key: '4', id: 'stew', name: 'Trail Stew', recipe: RECIPE_STEW,
    blurb: 'Fills hunger, heals 10.',
  },
];

export class Crafting {
  constructor(world, player) {
    this.world = world;
    this.player = player;
  }

  // Try to build the named craft at the player's feet. Returns a short
  // message for the toast line, or null when it cannot be built.
  build(id) {
    const craft = CRAFTS.find((c) => c.id === id);
    if (!craft) return null;
    const player = this.player;
    if (craft.id === 'spear' && player.hasSpear) return 'You already carry a spear.';
    if (!player.canAfford(craft.recipe)) {
      const missing = craft.recipe
        .filter(([kind, amount]) => (player.inventory[kind] || 0) < amount)
        .map(([kind, amount]) => `${amount - (player.inventory[kind] || 0)} more ${kind}`)
        .join(', ');
      return `Need ${missing} for a ${craft.name}.`;
    }
    player.spend(craft.recipe);
    if (craft.id === 'campfire') {
      const fire = this.nearestDeadFire(player.x, player.y);
      if (fire) {
        fire.lit = true;
        fire.fuel = 9999;
        return 'Campfire lit! Its glow holds the wolves off.';
      }
      this.world.fires.push({ x: player.x, y: player.y + 30, lit: true, fuel: 9999 });
      return 'Campfire built! Stay near its light at night.';
    }
    if (craft.id === 'torch') {
      player.torchTime = TORCH_DURATION;
      return 'Torch lit — 60 seconds of carried light.';
    }
    if (craft.id === 'spear') {
      player.hasSpear = true;
      return 'Ember Spear crafted! Longer reach, heavier hits.';
    }
    player.stews += 1;
    return 'Trail Stew cooked. Press Q to eat it.';
  }

  // An unlit fire ring close by is relit first, before a new fire is made.
  nearestDeadFire(x, y) {
    for (const fire of this.world.fires) {
      if (!fire.lit && distance(x, y, fire.x, fire.y) < CAMPFIRE_LIGHT_RADIUS) return fire;
    }
    return null;
  }
}
