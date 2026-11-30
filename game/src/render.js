// All drawing: the vale, its creatures and fires, the day-night light,
// the HUD, and the title, pause and game-over screens. Everything is
// canvas 2D shapes — no image files, no fonts from the network.
import {
  CAMPFIRE_LIGHT_RADIUS,
  NIGHT_DARKNESS,
  PLAYER_MAX_HEALTH,
  PLAYER_MAX_HUNGER,
  TORCH_LIGHT_RADIUS,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './config.js';
import { clamp, distance, lerp } from './random.js';
import { CRAFTS } from './crafting.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_OVER = 'over';

// --- particles ---------------------------------------------------------

export class Particles {
  constructor() {
    this.list = [];
  }

  burst(x, y, colour, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      this.list.push({
        x, y,
        vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 30,
        life: 0.5 + Math.random() * 0.4, age: 0,
        size: 2 + Math.random() * 3, colour, gravity: 220,
      });
    }
  }

  floatText(x, y, text, colour) {
    this.list.push({
      x, y, vx: 0, vy: -34, life: 1.1, age: 0,
      size: 15, colour, text, gravity: 0,
    });
  }

  ember(x, y) {
    this.list.push({
      x: x + (Math.random() - 0.5) * 22, y,
      vx: (Math.random() - 0.5) * 12, vy: -40 - Math.random() * 40,
      life: 0.9 + Math.random() * 0.7, age: 0,
      size: 1.5 + Math.random() * 2, colour: '#ffb347', gravity: -30,
    });
  }

  leaf(x, y) {
    this.list.push({
      x, y, vx: 20 + Math.random() * 30, vy: 12 + Math.random() * 18,
      life: 3.5, age: 0, size: 3 + Math.random() * 3,
      colour: ['#d8a24a', '#c97b2e', '#e8c268'][Math.floor(Math.random() * 3)],
      gravity: 0, sway: Math.random() * Math.PI * 2,
    });
  }

  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i -= 1) {
      const p = this.list[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.list.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      if (p.sway !== undefined) p.x += Math.sin(p.age * 3 + p.sway) * 14 * dt;
    }
    if (this.list.length > 400) this.list.splice(0, this.list.length - 400);
  }

  draw(ctx, camX, camY) {
    for (const p of this.list) {
      const alpha = 1 - p.age / p.life;
      ctx.globalAlpha = alpha;
      if (p.text) {
        ctx.font = 'bold 15px Georgia, serif';
        ctx.fillStyle = p.colour;
        ctx.fillText(p.text, p.x - camX, p.y - camY);
      } else {
        ctx.fillStyle = p.colour;
        ctx.beginPath();
        ctx.arc(p.x - camX, p.y - camY, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}

// --- the renderer ------------------------------------------------------

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dark = document.createElement('canvas');
    this.dark.width = VIEW_WIDTH;
    this.dark.height = VIEW_HEIGHT;
    this.rainDrops = [];
    for (let i = 0; i < 90; i += 1) {
      this.rainDrops.push({ x: Math.random() * VIEW_WIDTH, y: Math.random() * VIEW_HEIGHT, speed: 520 + Math.random() * 180 });
    }
  }

  draw(game) {
    const ctx = this.ctx;
    const world = game.world;
    const player = game.player;
    const camX = clamp(player.x - VIEW_WIDTH / 2, 0, WORLD_WIDTH - VIEW_WIDTH);
    const camY = clamp(player.y - VIEW_HEIGHT / 2, 0, WORLD_HEIGHT - VIEW_HEIGHT);
    game.camera = { x: camX, y: camY };

    this.drawGround(ctx, world, camX, camY, game.time);
    this.drawPonds(ctx, world, camX, camY);
    this.drawFires(ctx, world, camX, camY, game.time, false);
    this.drawNodes(ctx, world, camX, camY, game.time);
    this.drawFires(ctx, world, camX, camY, game.time, true);
    this.drawWolves(ctx, game.wolves, camX, camY, game.time);
    this.drawPlayer(ctx, player, camX, camY, game.time);
    game.particles.draw(ctx, camX, camY);
    this.drawNight(ctx, game, camX, camY);
    if (world.raining) this.drawRain(ctx, game.time);
    this.drawHud(ctx, game);
    if (game.screen === SCREEN_TITLE) this.drawTitle(ctx, game);
    if (game.screen === SCREEN_PAUSE) this.drawPause(ctx);
    if (game.screen === SCREEN_OVER) this.drawGameOver(ctx, game);
    if (player.hurtFlash > 0) {
      ctx.fillStyle = `rgba(200, 30, 30, ${player.hurtFlash * 0.45})`;
      ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    }
  }

  // The ground: rolling grass tones, worn dirt at the clearing, and a
  // faint grid of darker blades so the world reads as a place, not a fill.
  drawGround(ctx, world, camX, camY, time) {
    const light = world.daylight();
    const grass = this.mixColour('#6da34f', '#4d7a3a', 1 - light);
    ctx.fillStyle = grass;
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    const tile = 130;
    const x0 = Math.floor(camX / tile) * tile;
    const y0 = Math.floor(camY / tile) * tile;
    for (let y = y0; y < camY + VIEW_HEIGHT + tile; y += tile) {
      for (let x = x0; x < camX + VIEW_WIDTH + tile; x += tile) {
        const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        const shade = hash - Math.floor(hash);
        if (shade < 0.5) {
          ctx.fillStyle = shade < 0.25 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.045)';
          ctx.fillRect(x - camX, y - camY, tile, tile);
        }
      }
    }
    // The worn clearing at the vale's heart.
    const c = world.clearing;
    ctx.fillStyle = 'rgba(150, 120, 70, 0.35)';
    ctx.beginPath();
    ctx.ellipse(c.x - camX, c.y - camY, c.radius, c.radius * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const f of world.flowers) {
      const sx = f.x - camX;
      const sy = f.y - camY;
      if (sx < -10 || sx > VIEW_WIDTH + 10 || sy < -10 || sy > VIEW_HEIGHT + 10) continue;
      ctx.fillStyle = f.colour;
      ctx.beginPath();
      ctx.arc(sx, sy, f.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawPonds(ctx, world, camX, camY) {
    for (const pond of world.ponds) {
      ctx.fillStyle = '#3f7d9e';
      ctx.beginPath();
      ctx.ellipse(pond.x - camX, pond.y - camY, pond.rx, pond.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.ellipse(pond.x - camX - pond.rx * 0.25, pond.y - camY - pond.ry * 0.3, pond.rx * 0.5, pond.ry * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawNodes(ctx, world, camX, camY, time) {
    const sorted = [...world.nodes].sort((a, b) => a.y - b.y);
    for (const node of sorted) {
      const sx = node.x - camX;
      const sy = node.y - camY;
      if (sx < -90 || sx > VIEW_WIDTH + 90 || sy < -110 || sy > VIEW_HEIGHT + 110) continue;
      if (node.kind === 'tree') this.drawTree(ctx, node, sx, sy, time);
      else if (node.kind === 'rock') this.drawRock(ctx, node, sx, sy);
      else if (node.kind === 'bush') this.drawBush(ctx, node, sx, sy);
      else this.drawTuft(ctx, node, sx, sy, time);
    }
  }

  drawTree(ctx, node, sx, sy, time) {
    const s = node.size;
    const sway = Math.sin(time * 0.9 + node.sway) * 2;
    const dead = node.hits >= node.maxHits;
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 8, 26 * s, 9 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6b4a2b';
    ctx.fillRect(sx - 5 * s, sy - 26 * s, 10 * s, 34 * s);
    if (dead) {
      ctx.fillStyle = '#7a5a35';
      ctx.beginPath();
      ctx.moveTo(sx - 5 * s, sy - 26 * s);
      ctx.lineTo(sx + 4 * s, sy - 52 * s);
      ctx.lineTo(sx + 12 * s, sy - 26 * s);
      ctx.closePath();
      ctx.fill();
      return;
    }
    const greens = ['#2f6b2a', '#357a2e', '#2a5e26'];
    const layers = [
      { r: 30 * s, y: -34 * s },
      { r: 24 * s, y: -52 * s },
      { r: 16 * s, y: -68 * s },
    ];
    layers.forEach((layer, i) => {
      ctx.fillStyle = greens[(node.tint + i) % 3];
      ctx.beginPath();
      ctx.arc(sx + sway * (i + 1) * 0.4, sy + layer.y, layer.r, 0, Math.PI * 2);
      ctx.fill();
    });
    if (node.hits > 0) {
      ctx.fillStyle = '#ffd76b';
      ctx.font = 'bold 13px Georgia, serif';
      ctx.fillText(`${node.maxHits - node.hits} chops left`, sx - 32, sy - 84 * s);
    }
  }

  drawRock(ctx, node, sx, sy) {
    const s = node.size;
    if (node.hits >= node.maxHits) return;
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 8, 24 * s, 8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    const grays = ['#8a8f96', '#7d838c', '#959aa1'];
    ctx.fillStyle = grays[node.tint];
    ctx.beginPath();
    ctx.moveTo(sx - 22 * s, sy + 6);
    ctx.lineTo(sx - 12 * s, sy - 20 * s);
    ctx.lineTo(sx + 6 * s, sy - 26 * s);
    ctx.lineTo(sx + 22 * s, sy + 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(sx - 12 * s, sy - 20 * s);
    ctx.lineTo(sx + 6 * s, sy - 26 * s);
    ctx.lineTo(sx + 2 * s, sy - 8 * s);
    ctx.closePath();
    ctx.fill();
  }

  drawBush(ctx, node, sx, sy) {
    const s = node.size;
    ctx.fillStyle = '#2c5e28';
    ctx.beginPath();
    ctx.arc(sx - 10 * s, sy - 4, 12 * s, 0, Math.PI * 2);
    ctx.arc(sx + 10 * s, sy - 4, 12 * s, 0, Math.PI * 2);
    ctx.arc(sx, sy - 12, 14 * s, 0, Math.PI * 2);
    ctx.fill();
    if (node.berries > 0) {
      ctx.fillStyle = '#e23b4e';
      for (const [bx, by] of [[-8, -8], [6, -14], [12, -2], [-2, -18]]) {
        ctx.beginPath();
        ctx.arc(sx + bx * s, sy + by * s, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawTuft(ctx, node, sx, sy, time) {
    const s = node.size;
    const sway = Math.sin(time * 1.4 + node.x) * 2;
    ctx.strokeStyle = '#c9a94f';
    ctx.lineWidth = 2;
    for (const off of [-8, -3, 2, 7]) {
      ctx.beginPath();
      ctx.moveTo(sx + off * s, sy);
      ctx.quadraticCurveTo(sx + off * s + sway, sy - 12 * s, sx + off * s + sway * 2, sy - 18 * s);
      ctx.stroke();
    }
  }

  // Fires are drawn twice: the stone ring under everything, the flame
  // above it, so the player and wolves can stand in front of the glow.
  drawFires(ctx, world, camX, camY, time, flame) {
    for (const fire of world.fires) {
      const sx = fire.x - camX;
      const sy = fire.y - camY;
      if (sx < -300 || sx > VIEW_WIDTH + 300 || sy < -300 || sy > VIEW_HEIGHT + 300) continue;
      if (!flame) {
        ctx.fillStyle = '#7d838c';
        for (let i = 0; i < 7; i += 1) {
          const a = (i / 7) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(sx + Math.cos(a) * 20, sy + Math.sin(a) * 14, 6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#4a3524';
        ctx.beginPath();
        ctx.ellipse(sx, sy, 16, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        if (!fire.lit) {
          ctx.strokeStyle = '#3a2a1a';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(sx - 8, sy - 4);
          ctx.lineTo(sx + 8, sy + 2);
          ctx.moveTo(sx + 8, sy - 4);
          ctx.lineTo(sx - 8, sy + 2);
          ctx.stroke();
        }
        continue;
      }
      if (!fire.lit) continue;
      const flicker = 1 + Math.sin(time * 11 + fire.x) * 0.12 + Math.sin(time * 23) * 0.06;
      const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 90 * flicker);
      glow.addColorStop(0, 'rgba(255, 190, 80, 0.55)');
      glow.addColorStop(1, 'rgba(255, 120, 20, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx, sy, 90 * flicker, 0, Math.PI * 2);
      ctx.fill();
      const flameH = 26 * flicker;
      ctx.fillStyle = '#ff7a1e';
      ctx.beginPath();
      ctx.moveTo(sx - 9, sy);
      ctx.quadraticCurveTo(sx - 12, sy - flameH * 0.7, sx, sy - flameH);
      ctx.quadraticCurveTo(sx + 12, sy - flameH * 0.7, sx + 9, sy);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd76b';
      ctx.beginPath();
      ctx.moveTo(sx - 5, sy);
      ctx.quadraticCurveTo(sx - 6, sy - flameH * 0.45, sx, sy - flameH * 0.62);
      ctx.quadraticCurveTo(sx + 6, sy - flameH * 0.45, sx + 5, sy);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawPlayer(ctx, player, camX, camY, time) {
    const sx = player.x - camX;
    const sy = player.y - camY;
    const bob = player.moving ? Math.sin(time * 12) * 2 : Math.sin(time * 2) * 1;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 14, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Hooded cloak, facing the mouse: the hood turns with the aim.
    ctx.save();
    ctx.translate(sx, sy + bob * 0.4);
    ctx.rotate(player.facing + Math.PI / 2);
    ctx.fillStyle = '#7a4a2e';
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.quadraticCurveTo(14, -8, 12, 10);
    ctx.lineTo(-12, 10);
    ctx.quadraticCurveTo(-14, -8, 0, -20);
    ctx.fill();
    ctx.fillStyle = '#5d3620';
    ctx.beginPath();
    ctx.arc(0, -12, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2c9a0';
    ctx.beginPath();
    ctx.arc(0, -10, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // The axe or spear in hand, mid-swing when swinging.
    const swing = player.swingTimer > 0 ? Math.sin((1 - player.swingTimer / 0.38) * Math.PI) * 1.1 : 0;
    const toolAngle = player.swingAngle + swing;
    const hx = sx + Math.cos(toolAngle) * 22;
    const hy = sy + Math.sin(toolAngle) * 22;
    ctx.strokeStyle = '#8a6a3a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx + Math.cos(toolAngle) * 6, sy + Math.sin(toolAngle) * 6);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    if (player.hasSpear) {
      ctx.fillStyle = '#c8ccd2';
      ctx.beginPath();
      ctx.moveTo(hx + Math.cos(toolAngle) * 12, hy + Math.sin(toolAngle) * 12);
      ctx.lineTo(hx + Math.cos(toolAngle + 2.5) * 6, hy + Math.sin(toolAngle + 2.5) * 6);
      ctx.lineTo(hx + Math.cos(toolAngle - 2.5) * 6, hy + Math.sin(toolAngle - 2.5) * 6);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = '#9aa0a8';
      ctx.beginPath();
      ctx.arc(hx, hy, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Torch glow follows the player while it burns.
    if (player.torchTime > 0) {
      const glow = ctx.createRadialGradient(sx, sy, 6, sx, sy, 70);
      glow.addColorStop(0, 'rgba(255, 200, 100, 0.35)');
      glow.addColorStop(1, 'rgba(255, 160, 40, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx, sy, 70, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawWolves(ctx, pack, camX, camY, time) {
    for (const wolf of pack.wolves) {
      const sx = wolf.x - camX;
      const sy = wolf.y - camY;
      if (sx < -60 || sx > VIEW_WIDTH + 60 || sy < -60 || sy > VIEW_HEIGHT + 60) continue;
      const run = Math.sin(wolf.anim * 10) * 3;
      const lunge = wolf.lunge > 0 ? 6 : 0;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.ellipse(sx, sy + 10, 18, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(wolf.facing);
      ctx.fillStyle = wolf.hurtFlash > 0 ? '#8a8f96' : '#3a3f4a';
      // Body, head, ears, tail — a low dark shape with glowing eyes.
      ctx.beginPath();
      ctx.ellipse(0, 0, 20, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-18, -4);
      ctx.lineTo(-30, -10 - run * 0.5);
      ctx.lineTo(-28, 2);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(18, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(14, -7);
      ctx.lineTo(17, -14);
      ctx.lineTo(20, -7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd76b';
      ctx.beginPath();
      ctx.arc(21, -3, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2c2f38';
      for (const [lx, ly] of [[-10, -8], [10, -8], [-10, 8], [10, 8]]) {
        ctx.fillRect(lx - 2, ly - 4 + (lx > 0 ? run : -run) * 0.4, 4, 10);
      }
      ctx.restore();
      if (wolf.health < 3) {
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(sx - 16, sy - 26 - lunge, 32, 5);
        ctx.fillStyle = '#e23b4e';
        ctx.fillRect(sx - 16, sy - 26 - lunge, 32 * (wolf.health / 3), 5);
      }
    }
  }

  // Night falls as a dark sheet with holes cut where the light is:
  // the player, each fire, the torch, and a little moonlight.
  drawNight(ctx, game, camX, camY) {
    const world = game.world;
    const darkness = (1 - world.daylight()) * NIGHT_DARKNESS;
    if (darkness < 0.03) return;
    const dark = this.dark.getContext('2d');
    dark.clearRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    dark.globalCompositeOperation = 'source-over';
    dark.fillStyle = `rgba(8, 12, 34, ${darkness})`;
    dark.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    dark.globalCompositeOperation = 'destination-out';
    const cut = (x, y, radius) => {
      const g = dark.createRadialGradient(x, y, radius * 0.15, x, y, radius);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.75, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      dark.fillStyle = g;
      dark.beginPath();
      dark.arc(x, y, radius, 0, Math.PI * 2);
      dark.fill();
    };
    const player = game.player;
    cut(player.x - camX, player.y - camY, player.torchTime > 0 ? TORCH_LIGHT_RADIUS : 120);
    for (const fire of world.fires) {
      if (fire.lit) cut(fire.x - camX, fire.y - camY, CAMPFIRE_LIGHT_RADIUS);
    }
    ctx.drawImage(this.dark, 0, 0);
  }

  drawRain(ctx, time) {
    ctx.strokeStyle = 'rgba(180, 200, 230, 0.35)';
    ctx.lineWidth = 1.5;
    for (const drop of this.rainDrops) {
      const y = (drop.y + time * drop.speed) % (VIEW_HEIGHT + 20);
      ctx.beginPath();
      ctx.moveTo(drop.x, y);
      ctx.lineTo(drop.x - 6, y + 14);
      ctx.stroke();
    }
  }

  // --- HUD -------------------------------------------------------------

  mixColour(a, b, t) {
    const pa = [parseInt(a.slice(1, 3), 16), parseInt(a.slice(3, 5), 16), parseInt(a.slice(5, 7), 16)];
    const pb = [parseInt(b.slice(1, 3), 16), parseInt(b.slice(3, 5), 16), parseInt(b.slice(5, 7), 16)];
    const mixed = pa.map((v, i) => Math.round(lerp(v, pb[i], clamp(t, 0, 1))));
    return `rgb(${mixed[0]}, ${mixed[1]}, ${mixed[2]})`;
  }

  bar(ctx, x, y, width, height, fraction, fill, label, valueText) {
    ctx.fillStyle = 'rgba(10, 14, 20, 0.62)';
    ctx.fillRect(x - 2, y - 2, width + 4, height + 4);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, width * clamp(fraction, 0, 1), height);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 6, y + height - 4);
    if (valueText) {
      ctx.textAlign = 'right';
      ctx.fillText(valueText, x + width - 6, y + height - 4);
    }
    ctx.textAlign = 'left';
  }

  drawHud(ctx, game) {
    const player = game.player;
    const world = game.world;
    ctx.save();
    // Top-left: health and hunger.
    this.bar(ctx, 16, 16, 240, 20, player.health / PLAYER_MAX_HEALTH, '#c0392b', '♥ Health', `${Math.ceil(player.health)}`);
    this.bar(ctx, 16, 42, 240, 20, player.hunger / PLAYER_MAX_HUNGER, '#d98a1e', '🍖 Hunger', `${Math.ceil(player.hunger)}`);
    if (player.torchTime > 0) {
      ctx.fillStyle = 'rgba(10,14,20,0.62)';
      ctx.fillRect(16, 68, 120, 20);
      ctx.fillStyle = '#ffd76b';
      ctx.font = 'bold 12px Georgia, serif';
      ctx.fillText(`🔥 Torch ${Math.ceil(player.torchTime)}s`, 22, 82);
    }

    // Top-centre: the day dial — sun by day, moon by night.
    const dialX = VIEW_WIDTH / 2;
    const dialY = 34;
    ctx.fillStyle = 'rgba(10,14,20,0.62)';
    ctx.beginPath();
    ctx.arc(dialX, dialY, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(dialX, dialY, 26, Math.PI, 0);
    ctx.stroke();
    const angle = Math.PI + world.dialAngle();
    const ox = dialX + Math.cos(angle) * 20;
    const oy = dialY - Math.sin(world.dialAngle()) * 20;
    ctx.fillStyle = world.isNight ? '#e8e4d0' : '#ffd76b';
    ctx.beginPath();
    ctx.arc(ox, oy, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Day ${world.day} — ${world.isNight ? 'Night' : 'Daylight'}`, dialX, dialY + 44);
    if (world.raining) ctx.fillText('🌧 Rain', dialX, dialY + 62);
    ctx.textAlign = 'left';

    // Top-right: the score that matters — days, gatherings, wolves.
    ctx.fillStyle = 'rgba(10,14,20,0.62)';
    ctx.fillRect(VIEW_WIDTH - 236, 16, 220, 64);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px Georgia, serif';
    ctx.fillText(`Days survived: ${game.daysSurvived}`, VIEW_WIDTH - 226, 34);
    ctx.fillText(`Gathered: ${player.totalGathered()}`, VIEW_WIDTH - 226, 52);
    ctx.fillText(`Wolves driven off: ${game.wolves.repelled}`, VIEW_WIDTH - 226, 70);
    if (game.wolves.wolves.length > 0) {
      const nearest = game.wolves.nearestDistance(player);
      ctx.fillStyle = nearest < 260 ? '#ff6b5e' : '#ffd76b';
      ctx.font = 'bold 13px Georgia, serif';
      ctx.fillText(`⚠ Wolves near! (${Math.round(nearest)}m)`, VIEW_WIDTH - 226, 96);
    }

    // Bottom: inventory and crafting — the survival loop at a glance.
    const inv = player.inventory;
    const items = [
      ['🪵', 'Wood', inv.wood],
      ['🪨', 'Stone', inv.stone],
      ['🫐', 'Berries', inv.berry],
      ['🌾', 'Fibre', inv.fiber],
      ['🍲', 'Stew', player.stews],
    ];
    let x = 16;
    const y = VIEW_HEIGHT - 66;
    ctx.fillStyle = 'rgba(10,14,20,0.62)';
    ctx.fillRect(12, y - 6, 300, 60);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px Georgia, serif';
    items.forEach(([icon, name, count]) => {
      ctx.fillText(`${icon} ${name}`, x, y + 12);
      ctx.font = 'bold 16px Georgia, serif';
      ctx.fillText(`${count}`, x, y + 34);
      ctx.font = 'bold 13px Georgia, serif';
      x += 58;
    });

    // Crafting bar: hotkey, name, cost, and whether it can be afforded.
    let cx = 340;
    ctx.fillStyle = 'rgba(10,14,20,0.62)';
    ctx.fillRect(336, y - 6, VIEW_WIDTH - 352, 60);
    for (const craft of CRAFTS) {
      const afford = player.canAfford(craft.recipe) && !(craft.id === 'spear' && player.hasSpear);
      ctx.fillStyle = afford ? '#ffd76b' : 'rgba(255,255,255,0.55)';
      ctx.font = 'bold 13px Georgia, serif';
      ctx.fillText(`[${craft.key}] ${craft.name}`, cx, y + 12);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = '12px Georgia, serif';
      const cost = craft.recipe.map(([k, n]) => `${n} ${k}`).join(' + ');
      ctx.fillText(cost, cx, y + 30);
      ctx.fillText(craft.id === 'spear' && player.hasSpear ? 'Owned ✓' : craft.blurb, cx, y + 46);
      cx += 228;
    }

    // Toasts: the game's running commentary, newest on top.
    ctx.textAlign = 'center';
    game.toasts.forEach((toast, i) => {
      ctx.globalAlpha = clamp(toast.life / 1.2, 0, 1);
      ctx.fillStyle = 'rgba(10,14,20,0.7)';
      const tw = ctx.measureText(toast.text).width + 24;
      ctx.fillRect(VIEW_WIDTH / 2 - tw / 2, VIEW_HEIGHT - 150 - i * 26, tw, 22);
      ctx.fillStyle = '#ffe9b0';
      ctx.font = 'bold 13px Georgia, serif';
      ctx.fillText(toast.text, VIEW_WIDTH / 2, VIEW_HEIGHT - 134 - i * 26);
    });
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
    ctx.restore();
  }

  // --- screens -----------------------------------------------------------

  drawTitle(ctx, game) {
    ctx.fillStyle = 'rgba(8, 12, 24, 0.55)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd76b';
    ctx.font = 'bold 64px Georgia, serif';
    ctx.fillText('EMBERFALL VALE', VIEW_WIDTH / 2, 190);
    ctx.fillStyle = '#fff';
    ctx.font = 'italic 22px Georgia, serif';
    ctx.fillText('Gather by day. Build by dusk. Survive the night.', VIEW_WIDTH / 2, 228);
    ctx.font = '16px Georgia, serif';
    ctx.fillStyle = '#ffe9b0';
    const lines = [
      'WASD / Arrows — move      Mouse — aim, click to chop, mine & fight',
      'E — gather near you      Space — eat a berry      Q — eat trail stew',
      '1 Campfire   2 Torch   3 Ember Spear   4 Trail Stew      P — pause      M — mute',
      'Wolves hunt after dark. Firelight holds them off. Hunger never sleeps.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW_WIDTH / 2, 300 + i * 28));
    const pulse = 0.6 + Math.sin(game.time * 3) * 0.4;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ffd76b';
    ctx.font = 'bold 24px Georgia, serif';
    ctx.fillText('— Press Enter or click to begin —', VIEW_WIDTH / 2, 470);
    ctx.globalAlpha = 1;
    if (game.best.days > 0) {
      ctx.fillStyle = '#fff';
      ctx.font = '15px Georgia, serif';
      ctx.fillText(`Best so far: ${game.best.days} day${game.best.days === 1 ? '' : 's'} survived, ${game.best.gathered} gathered`, VIEW_WIDTH / 2, 510);
    }
    ctx.textAlign = 'left';
  }

  drawPause(ctx) {
    ctx.fillStyle = 'rgba(8, 12, 24, 0.6)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd76b';
    ctx.font = 'bold 48px Georgia, serif';
    ctx.fillText('PAUSED', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 - 10);
    ctx.fillStyle = '#fff';
    ctx.font = '18px Georgia, serif';
    ctx.fillText('Press P to carry on', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 30);
    ctx.textAlign = 'left';
  }

  drawGameOver(ctx, game) {
    ctx.fillStyle = 'rgba(10, 6, 10, 0.72)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff6b5e';
    ctx.font = 'bold 54px Georgia, serif';
    ctx.fillText('THE VALE CLAIMS YOU', VIEW_WIDTH / 2, 220);
    ctx.fillStyle = '#fff';
    ctx.font = '20px Georgia, serif';
    const cause = game.deathCause || 'The night was too much.';
    ctx.fillText(cause, VIEW_WIDTH / 2, 260);
    ctx.font = '18px Georgia, serif';
    ctx.fillText(`You survived ${game.daysSurvived} day${game.daysSurvived === 1 ? '' : 's'} in Emberfall Vale.`, VIEW_WIDTH / 2, 320);
    ctx.fillText(`Gathered ${game.player.totalGathered()} resources · Drove off ${game.wolves.repelled} wolves · Built ${game.world.litFireCount()} campfires`, VIEW_WIDTH / 2, 350);
    const pulse = 0.6 + Math.sin(game.time * 3) * 0.4;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ffd76b';
    ctx.font = 'bold 22px Georgia, serif';
    ctx.fillText('— Press R to try again —', VIEW_WIDTH / 2, 420);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }
}
