// Pixel particle effects for Emberfall Expedition — original code written for
// this game. Everything renders into a low-resolution "pixel frame"
// (320x180, one pixel = 4 logical pixels) that the renderer scales up with
// smoothing off, so effects share the chunky pixel look of the scene.
//
// Two passes: ordinary particles, then glow particles composited additively
// ('lighter'), which is what makes fire and magic look hot against the dark.
// A seeded RNG keeps screenshots reproducible: the same spawns at the same
// fixed time steps always paint the same frame.

export const PIXEL_W = 320;
export const PIXEL_H = 180;
export const PIXEL_SCALE = 4; // logical pixels per frame pixel

// Colour ramps, dark to bright. Effects pick a ramp and particles walk down
// it as they cool and die.
export const RAMPS = {
  ember: ['#571f08', '#8a3413', '#c24e14', '#e86a2c', '#ff9a3c', '#ffb347', '#ffe2ae'],
  gale: ['#0f3532', '#1f5f58', '#2e8a7d', '#4fb3a9', '#8fe3d8', '#d8fff6'],
  stone: ['#3a342a', '#5c5344', '#7d7260', '#9a8f7d', '#c9bda6', '#efe6d4'],
  blood: ['#3d0d10', '#6e1d1d', '#a02c2c', '#e5484d', '#ff8a7a'],
  heal: ['#173d1e', '#2e6e35', '#4a9e4f', '#7fc97f', '#c8f2c0'],
  arcane: ['#2c1e42', '#463064', '#6a4a9a', '#9a6ac9', '#c9a8e8', '#f0e2ff'],
  gold: ['#574208', '#8a6a10', '#c29a1e', '#e8c85a', '#ffe9a8'],
  ash: ['#241a14', '#3a2c22', '#57463a', '#7d6a58', '#a89480'],
  frost: ['#16303d', '#245a73', '#3d8ab0', '#7fc4e0', '#d8f4ff'],
  tide: ['#122c3d', '#1d4257', '#2a6484', '#3d8ab0', '#7fc4e0', '#d8f4ff'],
  volt: ['#241238', '#3d2a5c', '#5c3d8a', '#9a6ac9', '#c9a8e8', '#ffe9a8'],
  steam: ['#5a6468', '#8a9498', '#b8c4c8', '#e4eef2', '#ffffff'],
};

function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MAX_PARTICLES = 1400;

export function createFx(seed = 1234567) {
  const rand = makeRng(seed);
  const particles = [];
  const rings = [];
  const projectiles = [];
  const shields = [];
  let flash = null; // {x, y, r, life, maxLife, ramp}
  let time = 0;

  const px = (logical) => logical / PIXEL_SCALE;

  function add(p) {
    if (particles.length >= MAX_PARTICLES) particles.splice(0, particles.length - MAX_PARTICLES + 1);
    particles.push(p);
  }

  function spawnParticle(x, y, vx, vy, life, size, ramp, opts = {}) {
    add({
      x, y, vx, vy,
      life, maxLife: life,
      size,
      ramp: RAMPS[ramp] || RAMPS.ember,
      grav: opts.grav ?? 0,
      drag: opts.drag ?? 0,
      glow: !!opts.glow,
      shrink: opts.shrink ?? true,
      flicker: opts.flicker ?? 0,
      sway: opts.sway ?? 0,
      phase: rand() * 6.283,
    });
  }

  /** A burst of sparks from a point (logical coords). */
  function burst(lx, ly, opts = {}) {
    const x = px(lx); const y = px(ly);
    const n = opts.count ?? 18;
    const speed = opts.speed ?? 26;
    const ramp = opts.ramp ?? 'ember';
    for (let i = 0; i < n; i += 1) {
      const a = rand() * Math.PI * 2;
      const v = speed * (0.25 + rand() * 0.95);
      spawnParticle(
        x, y,
        Math.cos(a) * v, Math.sin(a) * v - (opts.lift ?? 6),
        (opts.life ?? 0.55) * (0.5 + rand() * 0.9),
        rand() < 0.22 ? 2 : 1,
        ramp,
        { grav: opts.grav ?? 46, drag: 1.6, glow: rand() < 0.75 },
      );
    }
  }

  /** The detonation: white-hot flash, shockwave ring, sparks, rolling smoke. */
  function explosion(lx, ly, opts = {}) {
    const x = px(lx); const y = px(ly);
    const power = opts.power ?? 1;
    flash = { x, y, r: 19 * power, life: 0.2, maxLife: 0.2, ramp: RAMPS[opts.ramp ?? 'ember'] };
    rings.push({ x, y, r: 3, vr: 95 * power, life: 0.42, maxLife: 0.42, ramp: RAMPS[opts.ramp ?? 'ember'], width: 2 });
    rings.push({ x, y, r: 1, vr: 58 * power, life: 0.55, maxLife: 0.55, ramp: RAMPS.gold, width: 1 });
    burst(lx, ly, { count: Math.round(46 * power), speed: 44 * power, life: 0.8, ramp: opts.ramp ?? 'ember', lift: 12 });
    burst(lx, ly, { count: Math.round(16 * power), speed: 20 * power, life: 1.1, ramp: 'ash', grav: -7, lift: 10 });
    // Ember chunks that arc and bounce along the ground line.
    for (let i = 0; i < Math.round(12 * power); i += 1) {
      const a = -Math.PI * (0.15 + rand() * 0.7);
      const v = 26 + rand() * 30;
      spawnParticle(x, y, Math.cos(a) * v, Math.sin(a) * v, 0.9 + rand() * 0.5, 2,
        opts.ramp ?? 'ember', { grav: 88, drag: 0.4, glow: true });
    }
  }

  /** A claw/slash arc: a crescent of bright pixels sweeping across a foe. */
  function slash(lx, ly, opts = {}) {
    const x = px(lx); const y = px(ly);
    const dir = opts.dir ?? 1;
    const ramp = opts.ramp ?? 'gale';
    const radius = (opts.radius ?? 13);
    for (let i = 0; i < 30; i += 1) {
      const a = -1.15 + (i / 29) * 2.3;
      const r = radius * (0.72 + rand() * 0.4);
      spawnParticle(
        x + Math.sin(a) * r * dir, y - Math.cos(a) * r * 0.9,
        Math.cos(a) * 15 * dir, Math.sin(a) * 9,
        0.3 + rand() * 0.22, rand() < 0.3 ? 2 : 1, ramp,
        { drag: 3.2, glow: true, grav: 0 },
      );
    }
    burst(lx, ly, { count: 8, speed: 17, life: 0.4, ramp });
  }

  /** A travelling bolt with a trail; purely visual, lands where aimed. */
  function projectile(fromX, fromY, toX, toY, opts = {}) {
    projectiles.push({
      x: px(fromX), y: px(fromY),
      tx: px(toX), ty: px(toY),
      t: 0, dur: opts.dur ?? 0.3,
      ramp: opts.ramp ?? 'ember',
      arc: opts.arc ?? 16,
      onArrive: opts.onArrive || null,
      sx: px(fromX), sy: px(fromY),
    });
  }

  /** A shimmering guard bubble around a figure for a short while. */
  function shield(lx, ly, opts = {}) {
    shields.push({
      x: px(lx), y: px(ly), r: px(opts.radius ?? 84),
      life: opts.life ?? 0.65, maxLife: opts.life ?? 0.65,
      ramp: RAMPS[opts.ramp ?? 'frost'],
    });
  }

  /** Rising motes for healing and buffs. */
  function motes(lx, ly, opts = {}) {
    const x = px(lx); const y = px(ly);
    const n = opts.count ?? 22;
    for (let i = 0; i < n; i += 1) {
      spawnParticle(
        x + (rand() - 0.5) * px(opts.spread ?? 90),
        y + (rand() - 0.5) * px(50),
        (rand() - 0.5) * 5, -(9 + rand() * 13),
        0.8 + rand() * 0.7, rand() < 0.25 ? 2 : 1,
        opts.ramp ?? 'heal',
        { grav: -4, drag: 0.6, glow: true, sway: 7 },
      );
    }
  }

  /** A foe comes apart into coloured pixels that drift and cool. */
  function dissolve(lx, ly, opts = {}) {
    const x = px(lx); const y = px(ly);
    const colors = opts.colors && opts.colors.length ? opts.colors : ['#8a6a42', '#57463a'];
    const w = px(opts.w ?? 130); const h = px(opts.h ?? 150);
    for (let i = 0; i < 90; i += 1) {
      const gx = x + (rand() - 0.5) * w;
      const gy = y + (rand() - 0.5) * h;
      add({
        x: gx, y: gy,
        vx: (rand() - 0.5) * 13, vy: -(4 + rand() * 17),
        life: 0.7 + rand() * 0.9, maxLife: 1.6,
        size: rand() < 0.3 ? 2 : 1,
        ramp: null, color: colors[Math.floor(rand() * colors.length)],
        grav: 13, drag: 1.1, glow: rand() < 0.3, shrink: true,
        flicker: 0, sway: 5, phase: rand() * 6.283,
      });
    }
    burst(lx, ly, { count: 20, speed: 24, life: 0.7, ramp: opts.ramp ?? 'ember' });
  }

  /** Flames licking up a burning foe; call every frame, rate scales with Burn. */
  function burnAura(lx, ly, burn, dt) {
    const rate = Math.min(46, 9 + burn * 4.5);
    let n = rate * dt;
    while (n > 0) {
      if (n < 1 && rand() > n) break;
      n -= 1;
      const x = px(lx) + (rand() - 0.5) * 25;
      const y = px(ly) + 13 + rand() * 5;
      spawnParticle(x, y, (rand() - 0.5) * 4, -(15 + rand() * 17),
        0.42 + rand() * 0.4, rand() < 0.35 ? 2 : 1, 'ember',
        { grav: -22, drag: 0.8, glow: true, sway: 9 });
    }
  }

  /** A Vaporize steam burst: white vapour billowing up and out. */
  function steam(lx, ly, scale = 1) {
    const x = px(lx); const y = px(ly);
    for (let i = 0; i < Math.round(42 * scale); i += 1) {
      const a = rand() * Math.PI * 2;
      const v = (8 + rand() * 20) * scale;
      spawnParticle(
        x + (rand() - 0.5) * 16 * scale, y + (rand() - 0.5) * 18 * scale,
        Math.cos(a) * v, Math.sin(a) * v - 16 * scale,
        0.7 + rand() * 0.8, rand() < 0.4 ? 3 : 2, 'steam',
        { grav: -26, drag: 1.8, glow: rand() < 0.3, sway: 8 },
      );
    }
    burst(lx, ly, { count: Math.round(16 * scale), speed: 26 * scale, life: 0.5, ramp: 'tide' });
    rings.push({ x, y, r: 3, vr: 62 * scale, life: 0.45, maxLife: 0.45, ramp: RAMPS.steam, width: 2 });
  }

  /** Crystallize: aura-coloured shards fly from foe to keeper. */
  function crystal(lx, ly, opts = {}) {
    const x = px(lx); const y = px(ly);
    for (let i = 0; i < 36; i += 1) {
      spawnParticle(
        x + (rand() - 0.5) * 26, y + (rand() - 0.5) * 30,
        -26 - rand() * 26, -14 - rand() * 18,
        0.55 + rand() * 0.4, rand() < 0.45 ? 2 : 1, opts.ramp ?? 'stone',
        { grav: 30, drag: 0.7, glow: true },
      );
    }
    rings.push({ x, y, r: 2, vr: 56, life: 0.5, maxLife: 0.5, ramp: RAMPS[opts.ramp ?? 'stone'], width: 2 });
  }

  /** Drips and mist around a Wet foe; call every frame. */
  function wetAura(lx, ly, stacks, dt) {
    let n = Math.min(30, 6 + stacks * 3.5) * dt;
    while (n > 0) {
      if (n < 1 && rand() > n) break;
      n -= 1;
      spawnParticle(
        px(lx) + (rand() - 0.5) * 26, px(ly) - 12 + rand() * 8,
        (rand() - 0.5) * 3, 12 + rand() * 16,
        0.5 + rand() * 0.5, 1, 'tide',
        { grav: 55, drag: 0.4, glow: rand() < 0.4 },
      );
    }
  }

  /** Crackling sparks around a Shocked foe; call every frame. */
  function shockAura(lx, ly, stacks, dt) {
    let n = Math.min(38, 8 + stacks * 4) * dt;
    while (n > 0) {
      if (n < 1 && rand() > n) break;
      n -= 1;
      const a = rand() * Math.PI * 2;
      spawnParticle(
        px(lx) + Math.cos(a) * (8 + rand() * 10), px(ly) + Math.sin(a) * (10 + rand() * 12),
        (rand() - 0.5) * 34, (rand() - 0.5) * 34,
        0.14 + rand() * 0.22, 1, 'volt',
        { grav: 0, drag: 2.4, glow: true, flicker: 0.7 },
      );
    }
  }

  /** Drifting ambient embers across the whole frame; call every frame. */
  function ambient(dt, opts = {}) {
    let n = (opts.rate ?? 7) * dt;
    while (n > 0) {
      if (n < 1 && rand() > n) break;
      n -= 1;
      spawnParticle(rand() * PIXEL_W, PIXEL_H + 2,
        (rand() - 0.5) * 4 - 2.2, -(5 + rand() * 9),
        3.5 + rand() * 3.5, 1, opts.ramp ?? 'ember',
        { grav: 0, drag: 0, glow: true, sway: 6, flicker: 0.55, shrink: false });
    }
  }

  /** A ground ring, for summons, buffs and landings. */
  function ring(lx, ly, opts = {}) {
    rings.push({
      x: px(lx), y: px(ly), r: 2, vr: opts.speed ?? 46,
      life: opts.life ?? 0.5, maxLife: opts.life ?? 0.5,
      ramp: RAMPS[opts.ramp ?? 'arcane'], width: opts.width ?? 1, flat: !!opts.flat,
    });
  }

  function update(dt) {
    time += dt;
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      const dragF = Math.max(0, 1 - p.drag * dt);
      p.vx *= dragF;
      p.vy = p.vy * dragF + p.grav * dt;
      p.x += p.vx * dt + (p.sway ? Math.sin(time * 5 + p.phase) * p.sway * dt : 0);
      p.y += p.vy * dt;
      // Ember chunks bounce once off the ground line.
      const groundY = 113;
      if (p.grav > 60 && p.y > groundY && p.vy > 0) {
        p.y = groundY;
        p.vy = -p.vy * 0.42;
        p.vx *= 0.7;
      }
    }
    for (let i = rings.length - 1; i >= 0; i -= 1) {
      const r = rings[i];
      r.life -= dt;
      r.r += r.vr * dt;
      if (r.life <= 0) rings.splice(i, 1);
    }
    for (let i = shields.length - 1; i >= 0; i -= 1) {
      shields[i].life -= dt;
      if (shields[i].life <= 0) shields.splice(i, 1);
    }
    if (flash) {
      flash.life -= dt;
      if (flash.life <= 0) flash = null;
    }
    for (let i = projectiles.length - 1; i >= 0; i -= 1) {
      const pr = projectiles[i];
      pr.t += dt;
      const k = Math.min(1, pr.t / pr.dur);
      const nx = pr.sx + (pr.tx - pr.sx) * k;
      const ny = pr.sy + (pr.ty - pr.sy) * k - Math.sin(k * Math.PI) * pr.arc;
      // Trail.
      for (let j = 0; j < 3; j += 1) {
        spawnParticle(nx + (rand() - 0.5) * 2, ny + (rand() - 0.5) * 2,
          (rand() - 0.5) * 5, (rand() - 0.5) * 5 + 3,
          0.3 + rand() * 0.25, 1, pr.ramp, { drag: 1.4, glow: true, grav: 6 });
      }
      pr.x = nx; pr.y = ny;
      if (k >= 1) {
        projectiles.splice(i, 1);
        if (pr.onArrive) pr.onArrive();
      }
    }
  }

  function particleColor(p) {
    if (p.color) return p.color;
    const ramp = p.ramp;
    const frac = Math.max(0, Math.min(1, p.life / p.maxLife));
    // Young particles burn at the bright end and cool as they age.
    const idx = Math.min(ramp.length - 1, Math.floor(frac * ramp.length));
    return ramp[idx];
  }

  /** Draw into the pixel frame context (320x180). */
  function draw(pctx) {
    // Flash disc first, additive.
    if (flash) {
      const k = flash.life / flash.maxLife;
      pctx.save();
      pctx.globalCompositeOperation = 'lighter';
      pctx.globalAlpha = 0.85 * k;
      pctx.fillStyle = flash.ramp[flash.ramp.length - 1];
      pctx.beginPath();
      pctx.arc(flash.x, flash.y, flash.r * (1.25 - 0.25 * k), 0, Math.PI * 2);
      pctx.fill();
      pctx.globalAlpha = 0.5 * k;
      pctx.fillStyle = flash.ramp[flash.ramp.length - 3];
      pctx.beginPath();
      pctx.arc(flash.x, flash.y, flash.r * 1.5 * (1.25 - 0.25 * k), 0, Math.PI * 2);
      pctx.fill();
      pctx.restore();
    }
    // Ordinary particles.
    for (const p of particles) {
      if (p.glow) continue;
      drawParticle(pctx, p);
    }
    // Glow pass, additive.
    pctx.save();
    pctx.globalCompositeOperation = 'lighter';
    for (const p of particles) {
      if (!p.glow) continue;
      drawParticle(pctx, p);
    }
    // Rings.
    for (const r of rings) {
      const k = Math.max(0, r.life / r.maxLife);
      pctx.globalAlpha = 0.9 * k;
      pctx.strokeStyle = r.ramp[Math.min(r.ramp.length - 1, 2 + Math.floor(k * 3))];
      pctx.lineWidth = r.width;
      pctx.beginPath();
      if (r.flat) pctx.ellipse(r.x, r.y, r.r, r.r * 0.32, 0, 0, Math.PI * 2);
      else pctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      pctx.stroke();
    }
    // Shields: a hex-ish shimmering bubble.
    for (const s of shields) {
      const k = Math.max(0, s.life / s.maxLife);
      pctx.globalAlpha = 0.55 * k;
      pctx.strokeStyle = s.ramp[s.ramp.length - 2];
      pctx.lineWidth = 1;
      pctx.beginPath();
      for (let i = 0; i <= 6; i += 1) {
        const a = (i / 6) * Math.PI * 2 + time * 0.9;
        const hx = s.x + Math.cos(a) * s.r;
        const hy = s.y + Math.sin(a) * s.r * 1.12;
        if (i === 0) pctx.moveTo(hx, hy); else pctx.lineTo(hx, hy);
      }
      pctx.stroke();
      pctx.globalAlpha = 0.16 * k;
      pctx.fillStyle = s.ramp[2];
      pctx.beginPath();
      pctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      pctx.fill();
    }
    // Projectile heads.
    for (const pr of projectiles) {
      const ramp = RAMPS[pr.ramp] || RAMPS.ember;
      pctx.globalAlpha = 1;
      pctx.fillStyle = ramp[ramp.length - 1];
      pctx.fillRect(Math.round(pr.x) - 1, Math.round(pr.y) - 1, 3, 3);
      pctx.fillStyle = ramp[ramp.length - 3];
      pctx.fillRect(Math.round(pr.x) - 2, Math.round(pr.y) - 2, 5, 5);
    }
    pctx.restore();
    pctx.globalAlpha = 1;
  }

  function drawParticle(pctx, p) {
    let alpha = Math.max(0, Math.min(1, p.life / (p.maxLife * 0.55)));
    if (p.flicker) alpha *= 1 - p.flicker + p.flicker * (0.5 + 0.5 * Math.sin(time * 7 + p.phase * 3));
    pctx.globalAlpha = alpha;
    pctx.fillStyle = particleColor(p);
    const size = p.shrink && p.life < p.maxLife * 0.3 ? 1 : p.size;
    pctx.fillRect(Math.round(p.x), Math.round(p.y), size, size);
  }

  function clear() {
    particles.length = 0;
    rings.length = 0;
    projectiles.length = 0;
    shields.length = 0;
    flash = null;
  }

  return {
    burst, explosion, slash, projectile, shield, motes, dissolve,
    burnAura, wetAura, shockAura, steam, crystal, ambient, ring,
    update, draw, clear,
    get count() { return particles.length; },
  };
}
