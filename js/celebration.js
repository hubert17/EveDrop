export class CelebrationCanvas {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.running = false;
    this.continuous = false;
    this.mode = 'fireworks';
    this.rafId = null;
    this.lastFrameTime = 0;
    this.nextLaunchAt = 0;
    this.particles = [];
    this.rockets = [];
    this.confetti = [];
    this.palette = ['#f5c451', '#fde68a', '#ffffff', '#fb923c', '#38bdf8'];
    this.width = 0;
    this.height = 0;
    this.reducedMotion = false;
    this.onResizeBound = () => this.resize();
    this.resize();
    window.addEventListener('resize', this.onResizeBound);
  }

  setPalette(palette) {
    if (Array.isArray(palette) && palette.length > 0) {
      this.palette = palette;
    }
  }

  checkReducedMotion() {
    try {
      this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      this.reducedMotion = false;
    }
    return this.reducedMotion;
  }

  resize() {
    if (!this.canvas || !this.ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.max(1, Math.floor(this.width * dpr));
    this.canvas.height = Math.max(1, Math.floor(this.height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  randomColor() {
    return this.palette[Math.floor(Math.random() * this.palette.length)];
  }

  spawnBurst(x, y, count = 64) {
    const baseColor = this.randomColor();
    const altColor = this.randomColor();
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
      const speed = 1.6 + Math.random() * 4.8;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        alpha: 1,
        decay: 0.01 + Math.random() * 0.016,
        size: 1.8 + Math.random() * 2.6,
        color: i % 3 === 0 ? altColor : baseColor,
        gravity: 0.045,
      });
    }
  }

  spawnRocket() {
    const x = this.width * (0.14 + Math.random() * 0.72);
    const targetY = this.height * (0.14 + Math.random() * 0.36);
    this.rockets.push({
      x,
      y: this.height + 10,
      vx: (Math.random() - 0.5) * 1.4,
      vy: -(9.5 + Math.random() * 3.5),
      targetY,
      color: this.randomColor(),
    });
  }

  seedConfetti(count = 72, slowGold = false) {
    this.confetti = [];
    const goldPalette = ['#fde68a', '#f5c451', '#fef3c7', '#fbbf24', '#ffffff'];
    for (let i = 0; i < count; i++) {
      this.confetti.push({
        x: Math.random() * this.width,
        y: -Math.random() * this.height * 0.9,
        w: slowGold ? (4 + Math.random() * 6) : (6 + Math.random() * 8),
        h: slowGold ? (3 + Math.random() * 4) : (4 + Math.random() * 6),
        vy: slowGold ? (0.65 + Math.random() * 1.15) : (1.5 + Math.random() * 2.8),
        vx: slowGold ? ((Math.random() - 0.5) * 0.7) : ((Math.random() - 0.5) * 1.8),
        rot: Math.random() * Math.PI * 2,
        vrot: slowGold ? ((Math.random() - 0.5) * 0.06) : ((Math.random() - 0.5) * 0.16),
        color: slowGold ? goldPalette[Math.floor(Math.random() * goldPalette.length)] : this.randomColor(),
        alpha: slowGold ? (0.55 + Math.random() * 0.35) : 0.92,
      });
    }
  }

  seedConfettiCannon() {
    this.seedConfetti(125, false);
    // Launch angled celebratory ribbons from lower left & right corners
    for (let i = 0; i < 42; i++) {
      const fromLeft = i % 2 === 0;
      const angle = fromLeft
        ? (-Math.PI / 3 + (Math.random() - 0.5) * 0.55)
        : (-2 * Math.PI / 3 + (Math.random() - 0.5) * 0.55);
      const speed = 7 + Math.random() * 7;
      this.particles.push({
        x: fromLeft ? 20 : this.width - 20,
        y: this.height - 20,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        alpha: 1,
        decay: 0.007 + Math.random() * 0.008,
        size: 3 + Math.random() * 3.5,
        color: this.randomColor(),
        gravity: 0.12,
      });
    }
  }

  drawStaticReducedFrame() {
    if (!this.ctx) return;
    this.ctx.clearRect(0, 0, this.width, this.height);
    for (let i = 0; i < 42; i++) {
      const x = Math.random() * this.width;
      const y = Math.random() * this.height;
      const r = 2 + Math.random() * 4;
      this.ctx.globalAlpha = 0.25 + Math.random() * 0.55;
      this.ctx.fillStyle = this.randomColor();
      this.ctx.beginPath();
      this.ctx.arc(x, y, r, 0, Math.PI * 2);
      this.ctx.fill();
    }
    this.ctx.globalAlpha = 1;
  }

  burst() {
    this.resize();
    if (this.checkReducedMotion()) {
      this.drawStaticReducedFrame();
      return;
    }
    this.spawnBurst(this.width * 0.28, this.height * 0.3, 58);
    this.spawnBurst(this.width * 0.72, this.height * 0.28, 58);
    this.spawnBurst(this.width * 0.5, this.height * 0.22, 72);
    if (!this.running) {
      this.start(false, 'fireworks');
    }
  }

  start(continuous = true, mode = 'fireworks') {
    if (!this.ctx) return;
    this.resize();
    this.continuous = continuous;
    this.mode = mode || 'fireworks';
    this.particles = [];
    this.rockets = [];
    this.confetti = [];

    if (this.checkReducedMotion() || this.mode === 'minimal') {
      this.running = false;
      this.drawStaticReducedFrame();
      return;
    }

    if (continuous) {
      if (this.mode === 'confetti') {
        this.seedConfettiCannon();
        this.nextLaunchAt = performance.now() + 2400;
      } else if (this.mode === 'gold-confetti') {
        this.seedConfetti(78, true);
        this.nextLaunchAt = Infinity;
      } else {
        this.seedConfetti(85, false);
        this.spawnBurst(this.width * 0.28, this.height * 0.32, 60);
        this.spawnBurst(this.width * 0.72, this.height * 0.26, 60);
        this.spawnBurst(this.width * 0.5, this.height * 0.2, 76);
        this.nextLaunchAt = performance.now() + 600;
      }
    }

    if (this.running) return;
    this.running = true;
    this.lastFrameTime = performance.now();
    const tick = (now) => {
      if (!this.running) return;
      const dt = Math.min(2, (now - this.lastFrameTime) / 16.667);
      this.lastFrameTime = now;
      this.render(now, dt);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  render(now, dt) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    if (this.continuous && now >= this.nextLaunchAt) {
      if (this.mode === 'confetti') {
        this.seedConfettiCannon();
        this.nextLaunchAt = now + 3200 + Math.random() * 1400;
      } else if (this.mode === 'fireworks') {
        this.spawnRocket();
        if (Math.random() > 0.55) this.spawnRocket();
        this.nextLaunchAt = now + 750 + Math.random() * 1100;
      }
    }

    // Rockets
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.vy += 0.08 * dt;
      ctx.fillStyle = r.color;
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
      if (r.y <= r.targetY || r.vy >= -0.5) {
        this.spawnBurst(r.x, r.y, 56 + Math.floor(Math.random() * 24));
        this.rockets.splice(i, 1);
      }
    }

    // Firework sparks
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.985, dt);
      p.vy = p.vy * Math.pow(0.985, dt) + p.gravity * dt;
      p.alpha -= p.decay * dt;
      if (p.alpha <= 0.02) {
        this.particles.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Confetti ribbons
    for (let i = 0; i < this.confetti.length; i++) {
      const c = this.confetti[i];
      c.x += (c.vx + Math.sin(now * 0.002 + i) * 0.35) * dt;
      c.y += c.vy * dt;
      c.rot += c.vrot * dt;
      if (c.y > this.height + 20) {
        if (this.continuous) {
          c.y = -15;
          c.x = Math.random() * this.width;
        }
      }
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.globalAlpha = c.alpha;
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }

    ctx.globalAlpha = 1;

    if (!this.continuous && this.rockets.length === 0 && this.particles.length === 0) {
      this.stop();
    }
  }

  stop() {
    this.running = false;
    this.continuous = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.particles = [];
    this.rockets = [];
    this.confetti = [];
    if (this.ctx) {
      this.ctx.clearRect(0, 0, this.width, this.height);
    }
  }

  destroy() {
    this.stop();
    window.removeEventListener('resize', this.onResizeBound);
  }
}
