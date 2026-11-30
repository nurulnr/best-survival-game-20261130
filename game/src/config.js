// Emberfall Vale — tuning constants. One place for every number the
// game balances on, so a tweak here retunes the whole survival loop.
export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;

export const WORLD_WIDTH = 2600;
export const WORLD_HEIGHT = 1800;

export const DAY_SECONDS = 80;
export const NIGHT_SECONDS = 50;
export const DAY_LENGTH = DAY_SECONDS + NIGHT_SECONDS;

// How far the sky's clock runs before the first dusk: the opening day is
// a little longer so a new player can gather before the first night.
export const FIRST_DAY_BONUS = 20;

export const PLAYER_RADIUS = 16;
export const PLAYER_SPEED = 175;
export const PLAYER_MAX_HEALTH = 100;
export const PLAYER_MAX_HUNGER = 100;

// Hunger falls about one point every 2.4 seconds; an empty stomach
// starts eating health instead.
export const HUNGER_DRAIN_PER_SECOND = 0.42;
export const STARVING_DAMAGE_PER_SECOND = 2.5;

// A swing reaches this far and takes this long to wind up again.
export const SWING_RANGE = 78;
export const SWING_COOLDOWN = 0.38;
export const SPEAR_RANGE_BONUS = 26;

// What each thing in the world gives up, and how many hits it takes.
export const TREE_HITS = 3;
export const TREE_WOOD = 3;
export const ROCK_HITS = 3;
export const ROCK_STONE = 3;
export const BUSH_BERRIES = 2;
export const BUSH_REGROW_SECONDS = 45;
export const TUFT_FIBER = 2;

// Eating and healing.
export const BERRY_HUNGER = 22;
export const STEW_HUNGER = 55;
export const STEW_HEAL = 10;

// Crafting recipes: [resource, amount] pairs.
export const RECIPE_CAMPFIRE = [['wood', 6], ['stone', 4]];
export const RECIPE_TORCH = [['wood', 2], ['fiber', 1]];
export const RECIPE_SPEAR = [['wood', 3], ['stone', 2]];
export const RECIPE_STEW = [['berry', 3], ['wood', 2]];

export const CAMPFIRE_LIGHT_RADIUS = 270;
export const CAMPFIRE_WOLF_KEEPOUT = 225;
export const TORCH_LIGHT_RADIUS = 170;
export const TORCH_DURATION = 60;

export const WOLF_RADIUS = 15;
export const WOLF_SPEED = 138;
export const WOLF_HUNT_SPEED = 158;
export const WOLF_BITE_DAMAGE = 12;
export const WOLF_BITE_COOLDOWN = 1.0;
export const WOLF_MAX_HEALTH = 3;
export const WOLF_SPAWN_EDGE = 60;

// Wolves arrive in a pack that grows one stronger each night.
export function wolvesForNight(night) {
  return Math.min(2 + (night - 1), 7);
}

// World dressing counts, fixed by the world seed.
export const TREE_COUNT = 46;
export const ROCK_COUNT = 26;
export const BUSH_COUNT = 22;
export const TUFT_COUNT = 34;
export const FLOWER_COUNT = 60;
export const POND_COUNT = 3;

// The sky's colour stops, from noon to the dead of night.
export const SKY = {
  day: { top: '#7ec8e3', horizon: '#cfeecf' },
  dusk: { top: '#e08a5a', horizon: '#f2c98a' },
  night: { top: '#0b1026', horizon: '#1d2b4a' },
};

export const NIGHT_DARKNESS = 0.82;
export const DUSK_SPAN = 0.12;
