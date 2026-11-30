// Emberfall Vale — the game itself: state machine, frame loop, input
// wiring, and the rules that tie the world, the player and the wolves
// together. The screens are title → play → pause → game over, and a
// ?shot= query stages a fixed scene for screenshots instead of playing.
import {
  DAY_SECONDS,
  FIRST_DAY_BONUS,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  WOLF_BITE_DAMAGE,
} from './config.js';
import { SoundBank } from './audio.js';
import { Crafting, CRAFTS } from './crafting.js';
import { Input } from './input.js';
import { Player } from './player.js';
import { Particles, Renderer, SCREEN_OVER, SCREEN_PAUSE, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { Vale } from './world.js';
import { WolfPack } from './wolves.js';
import { angleTo, clamp, distance } from './random.js';

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    this.input = new Input(canvas);
    this.sound = new SoundBank();
    this.particles = new Particles();
    this.world = new Vale(1);
    this.player = new Player(this.world);
    this.wolves = new WolfPack(this.world);
    this.crafting = new Crafting(this.world, this.player);
    this.screen = SCREEN_TITLE;
    this.time = 0;
    this.toasts = [];
    this.best = { days: 0, gathered: 0 };
    this.daysSurvived = 0;
    this.deathCause = '';
    this.camera = { x: 0, y: 0 };
    this.crackleTimer = 0;
    this.leafTimer = 0;
    this.lastBiteAt = -10;
    this.shotMode = false;
    this.pausedBefore = false;
  }

  reset(seed) {
    this.world.reset(seed);
    this.world.time = 0;
    this.player.reset();
    this.wolves.reset(seed);
    this.particles = new Particles();
    this.toasts = [];
    this.daysSurvived = 0;
    this.deathCause = '';
    this.time = 0;
    this.screen = SCREEN_PLAY;
  }

  start() {
    this.reset((Date.now() % 100000) + 1);
    this.world.time = -FIRST_DAY_BONUS;
    this.screen = SCREEN_PLAY;
    this.toast('Day 1 — gather wood, stone and berries before dark.');
    this.toast('Press 1 near the fire ring to light your first campfire.');
  }

  toast(text) {
    this.toasts.unshift({ text, life: 4 });
    if (this.toasts.length > 3) this.toasts.pop();
  }

  // --- actions -----------------------------------------------------------

  swingToward(angle, silent) {
    const player = this.player;
    const game = this;
    player.swing(angle, (node) => {
      const got = game.world.strike(node);
      if (!got) return;
      player.addResource(got.resource, got.amount);
      game.particles.burst(node.x, node.y - 10, got.resource === 'wood' ? '#c98a4b' : got.resource === 'stone' ? '#9aa0a8' : got.resource === 'berry' ? '#e23b4e' : '#c9a94f', 8, 90);
      game.particles.floatText(node.x, node.y - 30, `+${got.amount} ${got.resource}`, '#ffe9b0');
      if (node.kind === 'tree') game.sound.chop();
      else if (node.kind === 'rock') game.sound.mine();
      else game.sound.pickup();
      if (node.hits >= node.maxHits && (node.kind === 'tree' || node.kind === 'rock')) {
        game.toast(node.kind === 'tree' ? 'Tree felled — the vale gives up its wood.' : 'Rock broken — stone for the fire.');
      }
    }, (hx, hy, reach) => {
      const damage = player.hasSpear ? 2 : 1;
      const wolf = game.wolves.hitAt(hx, hy, reach, damage);
      if (wolf) {
        game.sound.chop();
        game.particles.burst(wolf.x, wolf.y, '#c0392b', 10, 120);
        if (!game.wolves.wolves.includes(wolf)) {
          game.sound.wolfFlee();
          game.toast('Wolf driven off!');
        }
      }
    });
    if (!silent) this.sound.unlock();
  }

  gatherNearest() {
    const player = this.player;
    const node = this.world.nearestNode(player.x, player.y, player.reach * 1.6);
    if (!node) {
      this.toast('Nothing to gather in reach — walk closer.');
      return;
    }
    this.swingToward(angleTo(player.x, player.y, node.x, node.y));
  }

  tryCraft(id) {
    const message = this.crafting.build(id);
    if (message) {
      this.toast(message);
      if (!message.startsWith('Need') && !message.startsWith('You already')) this.sound.craft();
    }
  }

  // --- the frame -----------------------------------------------------------

  // One fixed step of the living game. Used by the live loop and by the
  // screenshot stager, so a staged scene plays by the same rules.
  tick(dt) {
    this.time += dt;
    const world = this.world;
    const player = this.player;

    const clockEvent = world.advanceClock(dt);
    if (clockEvent === 'dawn') {
      this.daysSurvived += 1;
      this.sound.dayChime();
      this.toast(`Dawn of day ${world.day} — you survived the night.`);
    } else if (clockEvent === 'dusk') {
      this.wolves.beginNight(world.day);
      this.sound.nightChime();
      this.sound.howl();
      this.toast('Night falls — the shadow wolves are coming.');
    }
    world.updateWeather(dt, this.wolves.rng);
    world.update(dt);

    const nearFire = world.fireNear(player.x, player.y, 200) !== null;
    player.update(dt, nearFire);

    this.wolves.update(dt, player, (wolf) => {
      player.takeDamage(WOLF_BITE_DAMAGE);
      this.sound.hurt();
      this.sound.growl();
      this.particles.burst(player.x, player.y, '#c0392b', 12, 130);
      this.lastBiteAt = this.time;
      if (!player.alive) this.deathCause = 'Torn down by the shadow wolves.';
    }, () => this.sound.howl());

    if (!player.alive && this.screen === SCREEN_PLAY) {
      if (!this.deathCause) this.deathCause = 'Hunger gnawed you hollow in the dark.';
      this.screen = SCREEN_OVER;
      this.sound.gameOver();
      if (this.daysSurvived > this.best.days) {
        this.best.days = this.daysSurvived;
        this.best.gathered = player.totalGathered();
      }
    }

    // Fire crackle and drifting leaves, kept quiet in shot mode.
    this.crackleTimer -= dt;
    if (this.crackleTimer <= 0) {
      this.crackleTimer = 0.35 + Math.random() * 0.3;
      if (world.litFireCount() > 0) this.sound.crackle();
    }
    this.leafTimer -= dt;
    if (this.leafTimer <= 0 && !world.raining) {
      this.leafTimer = 1.2 + Math.random() * 2;
      this.particles.leaf(this.camera.x + Math.random() * VIEW_WIDTH, this.camera.y - 10);
    }

    for (let i = this.toasts.length - 1; i >= 0; i -= 1) {
      this.toasts[i].life -= dt;
      if (this.toasts[i].life <= 0) this.toasts.splice(i, 1);
    }
    this.particles.update(dt);
  }

  handleInput() {
    const input = this.input;
    const player = this.player;

    if (input.wasPressed('KeyM')) {
      this.sound.setMuted(!this.sound.muted);
      this.toast(this.sound.muted ? 'Sound muted.' : 'Sound on.');
    }
    if (this.screen === SCREEN_TITLE) {
      if (input.wasPressed('Enter') || input.clicked) {
        this.sound.unlock();
        this.start();
      }
      return;
    }
    if (this.screen === SCREEN_OVER) {
      if (input.wasPressed('KeyR') || input.clicked) {
        this.sound.unlock();
        this.start();
      }
      return;
    }
    if (input.wasPressed('KeyP') || input.wasPressed('Escape')) {
      this.screen = this.screen === SCREEN_PAUSE ? SCREEN_PLAY : SCREEN_PAUSE;
      return;
    }
    if (this.screen === SCREEN_PAUSE) return;

    const move = input.moveVector();
    player.move(move.x, move.y, 1 / 60);
    if (move.x !== 0 || move.y !== 0) player.facing = Math.atan2(move.y, move.x);

    if (input.clicked) {
      const wx = this.camera.x + input.mouseX;
      const wy = this.camera.y + input.mouseY;
      player.facing = angleTo(player.x, player.y, wx, wy);
      this.swingToward(player.facing);
    }
    if (input.wasPressed('KeyE')) this.gatherNearest();
    if (input.wasPressed('Space')) {
      if (player.eatBerry()) {
        this.sound.eat();
        this.toast('Ate a berry. Hunger +22.');
      } else if (player.inventory.berry <= 0) {
        this.toast('No berries — pick some from the bushes.');
      }
    }
    if (input.wasPressed('KeyQ')) {
      if (player.eatStew()) {
        this.sound.eat();
        this.toast('Trail stew — warm, filling, mending.');
      } else {
        this.toast('No stew cooked yet — press 4 to cook one.');
      }
    }
    for (const craft of CRAFTS) {
      if (input.wasPressed(`Digit${craft.key}`)) this.tryCraft(craft.id);
    }
  }

  frame(dt) {
    if (this.screen === SCREEN_PLAY) {
      this.handleInput();
      this.tick(dt);
    } else if (this.screen === SCREEN_TITLE) {
      this.time += dt;
      this.world.advanceClock(dt);
      this.world.update(dt);
      this.particles.update(dt);
      this.handleInput();
    } else {
      this.handleInput();
      this.time += dt;
    }
    this.renderer.draw(this);
    this.input.endFrame();
  }

  run() {
    let last = performance.now();
    const loop = (now) => {
      const dt = clamp((now - last) / 1000, 0, 0.05);
      last = now;
      this.frame(dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}

// --- boot ------------------------------------------------------------------

window.addEventListener('error', (event) => {
  window.__shotErrors = window.__shotErrors || [];
  window.__shotErrors.push(String(event.message));
});

const params = new URLSearchParams(window.location.search);
const canvas = document.getElementById('game');
const game = new Game(canvas);
window.__game = game;

if (params.has('shot')) {
  const staged = stageShot(params.get('shot'), game);
  game.screen = staged.screen;
  game.shotMode = true;
  game.renderer.draw(game);
  document.title = 'shot-ready';
} else {
  game.run();
}
