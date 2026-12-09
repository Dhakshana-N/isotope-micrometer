export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  gravity: number;
}

/**
 * Zero-allocation pre-allocated particle pool to eliminate per-frame GC churn.
 */
export class ParticleSystem {
  public readonly pool: Particle[];
  private cursor = 0;
  private readonly capacity: number;

  constructor(capacity = 480) {
    this.capacity = capacity;
    this.pool = new Array<Particle>(capacity);
    for (let i = 0; i < capacity; i++) {
      this.pool[i] = {
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 2,
        alpha: 0,
        life: 0,
        maxLife: 1,
        color: '#ffffff',
        gravity: 0,
      };
    }
  }

  private acquire(): Particle {
    for (let i = 0; i < this.capacity; i++) {
      const idx = (this.cursor + i) % this.capacity;
      if (!this.pool[idx].active) {
        this.cursor = (idx + 1) % this.capacity;
        return this.pool[idx];
      }
    }
    // Pool saturated: recycle oldest slot at cursor
    const p = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % this.capacity;
    return p;
  }

  public clear(): void {
    for (let i = 0; i < this.capacity; i++) {
      this.pool[i].active = false;
    }
    this.cursor = 0;
  }

  public emitBurst(
    x: number,
    y: number,
    count: number,
    color: string,
    speedMin = 40,
    speedMax = 170,
    sizeMin = 1.6,
    sizeMax = 3.6,
    lifeSec = 0.55,
    gravity = 160
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.acquire();
      const angle = Math.random() * Math.PI * 2;
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      const maxLife = lifeSec * (0.65 + Math.random() * 0.55);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.size = sizeMin + Math.random() * (sizeMax - sizeMin);
      p.alpha = 1;
      p.life = maxLife;
      p.maxLife = maxLife;
      p.color = color;
      p.gravity = gravity;
    }
  }

  public emitStreamMote(
    x: number,
    y: number,
    vx: number,
    vy: number,
    color: string,
    size = 2.2,
    lifeSec = 0.45
  ): void {
    const p = this.acquire();
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.alpha = 0.9;
    p.life = lifeSec;
    p.maxLife = lifeSec;
    p.color = color;
    p.gravity = 0;
  }

  public update(dt: number): void {
    for (let i = 0; i < this.capacity; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.alpha = 0;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.alpha = p.life / p.maxLife;
    }
  }
}
