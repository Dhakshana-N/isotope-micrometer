import {
  BridgeMaterial,
  ChamberDef,
  DashPadDef,
  EnergyStationDef,
  LauncherDef,
  MagneticStrengthLevel,
  MagneticZoneDef,
  MovingPlatformDef,
  PlatformDef,
  Polarity,
  PolarityGateDef,
} from '../types/game';
import { MicrometerBridge } from '../mechanics/Micrometer';
import { IsotopeEmitter } from '../mechanics/IsotopeDecay';

export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 600;
export const GRAVITY = 540;
export const FIXED_DT = 1 / 120;

export const MAGNETIC_STRENGTH_MULTIPLIER: Record<MagneticStrengthLevel, number> = {
  low: 0.7,
  nominal: 1.0,
  high: 1.4,
};

/** Material-specific rolling friction & bounce restitution constants */
export const BRIDGE_MATERIAL_PHYSICS: Record<BridgeMaterial, { friction: number; restitution: number }> = {
  titanium: { friction: 0.008, restitution: 0.16 },
  tungsten: { friction: 0.011, restitution: 0.12 },
  magnetic: { friction: 0.005, restitution: 0.2 },
  quantum: { friction: 0.004, restitution: 0.22 },
  core: { friction: 0.006, restitution: 0.18 },
};

export const PLATFORM_MATERIAL_PHYSICS: Record<string, { friction: number; restitution: number }> = {
  steel: { friction: 0.013, restitution: 0.26 },
  reinforced: { friction: 0.011, restitution: 0.21 },
  guide: { friction: 0.008, restitution: 0.18 },
  bumper: { friction: 0.004, restitution: 0.85 },
  hazard: { friction: 0.02, restitution: 0.3 },
};

export interface SegmentCollider {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  halfThickness: number;
  friction: number;
  restitution: number;
  isHazard: boolean;
  isUnstableBridge?: boolean;
  vx?: number;
  vy?: number;
}

export interface MarbleBody {
  id: string;
  label: string;
  slotIndex: number;
  polarity: Polarity;
  isFinalIsotope: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  mass: number;
  angle: number;
  omega: number;
  status: 'READY' | 'ROLLING' | 'CAPTURED' | 'LOST';
  grounded: boolean;
  dashTimer: number;
  trail: Array<{ x: number; y: number }>;
  capturedChamberId?: string;
  stuckTimer: number;
  lastDashPadId?: string;
  dashPadCooldown: number;
}

export interface PhysicsCallbacks {
  onBounce: (marble: MarbleBody, impactSpeed: number) => void;
  onCapture: (marble: MarbleBody, chamber: ChamberDef) => void;
  onWrongPolarityChamber: (marble: MarbleBody, chamber: ChamberDef) => void;
  onHazardHit: (marble: MarbleBody, reason: 'hazard' | 'radiation' | 'fall' | 'bridge_unstable') => void;
  onDashPad: (marble: MarbleBody, pad: DashPadDef) => void;
  onEnergyStation?: (marble: MarbleBody, station: EnergyStationDef) => void;
}

export interface PhysicsEnvOptions {
  magneticZones?: MagneticZoneDef[];
  polarity?: 'positive' | 'negative';
  magneticStrength?: MagneticStrengthLevel;
  energyStations?: EnergyStationDef[];
  stationCooldowns?: Map<string, number>;
}

export function createMarbleFromLauncher(l: LauncherDef): MarbleBody {
  const radius = l.radius ?? 13;
  return {
    id: l.id,
    label: l.label,
    slotIndex: l.slotIndex,
    polarity: l.polarity,
    isFinalIsotope: Boolean(l.isFinalIsotope),
    x: l.x,
    y: l.y,
    vx: 0,
    vy: 0,
    radius,
    mass: l.isFinalIsotope ? 1.35 : 1.0,
    angle: 0,
    omega: 0,
    status: 'READY',
    grounded: false,
    dashTimer: 0,
    trail: [],
    stuckTimer: 0,
    dashPadCooldown: 0,
  };
}

export function getMovingPlatformSegment(
  mp: MovingPlatformDef,
  elapsedSec: number
): SegmentCollider {
  const omega = (Math.PI * 2) / mp.periodSec;
  const phase = elapsedSec * omega + mp.phaseOffset;
  const offset = Math.sin(phase) * mp.amplitude;
  const vel = Math.cos(phase) * mp.amplitude * omega;
  const cx = mp.baseX + (mp.axis === 'x' ? offset : 0);
  const cy = mp.baseY + (mp.axis === 'y' ? offset : 0);
  const angle = mp.angleRad ?? 0;
  const halfW = mp.width * 0.5;
  return {
    id: mp.id,
    x1: cx - Math.cos(angle) * halfW,
    y1: cy - Math.sin(angle) * halfW,
    x2: cx + Math.cos(angle) * halfW,
    y2: cy + Math.sin(angle) * halfW,
    halfThickness: mp.thickness * 0.5,
    friction: 0.014,
    restitution: 0.18,
    isHazard: Boolean(mp.isHazard),
    vx: mp.axis === 'x' ? vel : 0,
    vy: mp.axis === 'y' ? vel : 0,
  };
}

export function getPolarityGateSegment(
  gate: PolarityGateDef,
  polarity: 'positive' | 'negative',
  interpProgress?: number
): SegmentCollider {
  const t = interpProgress !== undefined ? interpProgress : polarity === 'positive' ? 1 : 0;
  return {
    id: gate.id,
    x1: gate.x1,
    y1: gate.y1,
    x2: gate.negX2 + (gate.posX2 - gate.negX2) * t,
    y2: gate.negY2 + (gate.posY2 - gate.negY2) * t,
    halfThickness: (gate.thickness ?? 10) * 0.5,
    friction: 0.008,
    restitution: 0.18,
    isHazard: false,
  };
}

export function buildColliders(
  platforms: PlatformDef[],
  bridges: MicrometerBridge[],
  movingPlatforms: MovingPlatformDef[],
  polarityGates: PolarityGateDef[],
  polarity: 'positive' | 'negative',
  gateLerp: number,
  elapsedSec: number,
  out?: SegmentCollider[]
): SegmentCollider[] {
  const result = out ?? [];
  result.length = 0;

  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];
    if (p.activeOnPolarity && p.activeOnPolarity !== polarity) continue;
    const matPhys = PLATFORM_MATERIAL_PHYSICS[p.material ?? 'steel'] ?? PLATFORM_MATERIAL_PHYSICS.steel;
    result.push({
      id: p.id,
      x1: p.x1,
      y1: p.y1,
      x2: p.x2,
      y2: p.y2,
      halfThickness: (p.thickness ?? 14) * 0.5,
      friction: p.friction ?? matPhys.friction,
      restitution: p.restitution ?? matPhys.restitution,
      isHazard: Boolean(p.isHazard || p.material === 'hazard'),
    });
  }

  for (let i = 0; i < bridges.length; i++) {
    const b = bridges[i];
    if (b.def.activeOnPolarity && b.def.activeOnPolarity !== polarity) continue;
    const ep = b.getEndpoints();
    const matPhys = BRIDGE_MATERIAL_PHYSICS[b.def.material];
    const bridgeVelX =
      b.def.motion && b.def.motion.axis === 'x'
        ? Math.cos(elapsedSec * ((Math.PI * 2) / b.def.motion.periodSec) + b.def.motion.phaseOffset) *
          b.def.motion.amplitude *
          ((Math.PI * 2) / b.def.motion.periodSec)
        : 0;
    const bridgeVelY =
      b.def.motion && b.def.motion.axis === 'y'
        ? Math.cos(elapsedSec * ((Math.PI * 2) / b.def.motion.periodSec) + b.def.motion.phaseOffset) *
          b.def.motion.amplitude *
          ((Math.PI * 2) / b.def.motion.periodSec)
        : 0;

    result.push({
      id: b.def.id,
      x1: ep.x1,
      y1: ep.y1,
      x2: ep.x2,
      y2: ep.y2,
      halfThickness: (b.def.thickness ?? 12) * 0.5,
      friction: b.locked ? matPhys.friction : 0.085,
      restitution: b.locked ? matPhys.restitution : 0.34,
      isHazard: false,
      isUnstableBridge: !b.locked && !b.isWithinTolerance(),
      vx: bridgeVelX,
      vy: bridgeVelY,
    });
  }

  for (let i = 0; i < movingPlatforms.length; i++) {
    result.push(getMovingPlatformSegment(movingPlatforms[i], elapsedSec));
  }

  for (let i = 0; i < polarityGates.length; i++) {
    result.push(getPolarityGateSegment(polarityGates[i], polarity, gateLerp));
  }

  return result;
}

/** Realistic 2D elastic marble-to-marble collision & momentum transfer */
export function resolveMarblePairCollisions(
  marbles: MarbleBody[],
  onImpact?: (a: MarbleBody, b: MarbleBody, relSpeed: number) => void
): void {
  const n = marbles.length;
  for (let i = 0; i < n; i++) {
    const a = marbles[i];
    if (a.status !== 'ROLLING') continue;
    for (let j = i + 1; j < n; j++) {
      const b = marbles[j];
      if (b.status !== 'ROLLING') continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minDist = a.radius + b.radius;
      const distSq = dx * dx + dy * dy;
      if (distSq >= minDist * minDist || distSq < 0.0001) continue;

      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = minDist - dist;
      const totalInvMass = 1 / a.mass + 1 / b.mass;

      // Separate marbles proportionally to inverse mass
      a.x -= nx * overlap * (1 / a.mass / totalInvMass);
      a.y -= ny * overlap * (1 / a.mass / totalInvMass);
      b.x += nx * overlap * (1 / b.mass / totalInvMass);
      b.y += ny * overlap * (1 / b.mass / totalInvMass);

      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const vn = rvx * nx + rvy * ny;
      if (vn < 0) {
        const restitution = 0.86;
        const impulse = (-(1 + restitution) * vn) / totalInvMass;
        a.vx -= (impulse / a.mass) * nx;
        a.vy -= (impulse / a.mass) * ny;
        b.vx += (impulse / b.mass) * nx;
        b.vy += (impulse / b.mass) * ny;
        if (onImpact && -vn > 45) onImpact(a, b, -vn);
      }
    }
  }
}

export function stepMarblePhysics(
  marble: MarbleBody,
  dt: number,
  colliders: SegmentCollider[],
  emitters: IsotopeEmitter[],
  chambers: ChamberDef[],
  dashPads: DashPadDef[],
  callbacks: PhysicsCallbacks,
  env?: PhysicsEnvOptions
): void {
  if (marble.status !== 'ROLLING') return;

  if (marble.dashTimer > 0) {
    marble.dashTimer = Math.max(0, marble.dashTimer - dt);
  }
  if (marble.dashPadCooldown > 0) {
    marble.dashPadCooldown = Math.max(0, marble.dashPadCooldown - dt);
  }

  // Velocity-adaptive Continuous Collision Detection (CCD) sub-stepping
  const speed = Math.hypot(marble.vx, marble.vy);
  const maxStepDisp = marble.radius * 0.34;
  const subSteps = Math.min(4, Math.max(1, Math.ceil((speed * dt) / maxStepDisp)));
  const subDt = dt / subSteps;

  const strengthMult = env?.magneticStrength
    ? MAGNETIC_STRENGTH_MULTIPLIER[env.magneticStrength]
    : 1.0;

  for (let s = 0; s < subSteps; s++) {
    const prevX = marble.x;
    const prevY = marble.y;

    // Gravity
    marble.vy += GRAVITY * subDt;

    // Magnetic field zone force acting on charged ions (scaled by user-selected coil strength)
    if (env?.magneticZones && marble.polarity !== 'neutral') {
      for (let zi = 0; zi < env.magneticZones.length; zi++) {
        const z = env.magneticZones[zi];
        if (
          marble.x >= z.x &&
          marble.x <= z.x + z.width &&
          marble.y >= z.y &&
          marble.y <= z.y + z.height
        ) {
          const matchesField = !env.polarity || env.polarity === marble.polarity;
          const sign = matchesField ? 1 : -0.6;
          marble.vx += z.forceX * strengthMult * sign * subDt;
          marble.vy += z.forceY * strengthMult * sign * subDt;
        }
      }
    }

    // Air drag (dashing marbles cut cleanly with lower drag)
    const airDrag = marble.dashTimer > 0 ? Math.pow(0.999, 1 / subSteps) : Math.pow(0.9994, 1 / subSteps);
    marble.vx *= airDrag;
    marble.vy *= airDrag;

    // Integrate
    marble.x += marble.vx * subDt;
    marble.y += marble.vy * subDt;
    marble.grounded = false;

    // Resolve segment collisions (2 solver iterations for joints)
    for (let iter = 0; iter < 2; iter++) {
      for (let ci = 0; ci < colliders.length; ci++) {
        const seg = colliders[ci];
        const minDist = marble.radius + seg.halfThickness;

        // Fast AABB broad-phase rejection
        const minX = seg.x1 < seg.x2 ? seg.x1 : seg.x2;
        const maxX = seg.x1 > seg.x2 ? seg.x1 : seg.x2;
        if (marble.x + minDist < minX || marble.x - minDist > maxX) continue;
        const minY = seg.y1 < seg.y2 ? seg.y1 : seg.y2;
        const maxY = seg.y1 > seg.y2 ? seg.y1 : seg.y2;
        if (marble.y + minDist < minY || marble.y - minDist > maxY) continue;

        const dx = seg.x2 - seg.x1;
        const dy = seg.y2 - seg.y1;
        const lenSq = dx * dx + dy * dy;
        if (lenSq < 0.01) continue;

        const t = Math.max(0, Math.min(1, ((marble.x - seg.x1) * dx + (marble.y - seg.y1) * dy) / lenSq));
        const cx = seg.x1 + t * dx;
        const cy = seg.y1 + t * dy;

        const diffX = marble.x - cx;
        const diffY = marble.y - cy;
        const distSq = diffX * diffX + diffY * diffY;

        if (distSq < minDist * minDist) {
          if (seg.isHazard) {
            marble.status = 'LOST';
            callbacks.onHazardHit(marble, 'hazard');
            return;
          }

          const dist = Math.sqrt(distSq);
          let nx = 0;
          let ny = -1;
          if (dist > 0.0001) {
            nx = diffX / dist;
            ny = diffY / dist;
          } else {
            const invLen = 1 / Math.sqrt(lenSq);
            nx = dy * invLen;
            ny = -dx * invLen;
          }

          const penetration = minDist - dist;
          marble.x += nx * penetration;
          marble.y += ny * penetration;

          const segVx = seg.vx ?? 0;
          const segVy = seg.vy ?? 0;
          const relVx = marble.vx - segVx;
          const relVy = marble.vy - segVy;
          const vn = relVx * nx + relVy * ny;

          if (vn < 0) {
            const impact = -vn;
            const restitution = impact > 68 ? seg.restitution : 0;
            marble.vx -= (1 + restitution) * vn * nx;
            marble.vy -= (1 + restitution) * vn * ny;

            if (iter === 0 && s === 0 && impact > 90) {
              callbacks.onBounce(marble, impact);
            }

            // Rolling tangent dynamics with moving-platform coupling
            if (ny < -0.35) {
              marble.grounded = true;
              const tx = -ny;
              const ty = nx;
              const vt = (marble.vx - segVx) * tx + (marble.vy - segVy) * ty;

              const rollDamp = Math.max(0, 1 - seg.friction * subDt * 12);
              const newVt = vt * rollDamp;
              const deltaVt = newVt - vt;
              marble.vx += tx * deltaVt;
              marble.vy += ty * deltaVt;

              // Gently match downward vertical deck motion so marble stays seated smoothly
              if (segVy > 0 && marble.vy < segVy && impact < 45) {
                marble.vy += (segVy - marble.vy) * 0.4;
              }

              marble.omega = newVt / marble.radius;

              if (seg.isUnstableBridge && t > 0.25) {
                marble.vy -= 18 * subDt;
              }
            }
          }
        }
      }
    }

    // Swept CCD radiation beam check (impossible to tunnel even during dash!)
    for (let ei = 0; ei < emitters.length; ei++) {
      if (emitters[ei].hitsSweptCircle(prevX, prevY, marble.x, marble.y, marble.radius * 0.84)) {
        marble.status = 'LOST';
        callbacks.onHazardHit(marble, 'radiation');
        return;
      }
    }

    // Containment chamber capture (checked every CCD sub-step for crisp high-speed dash capture)
    for (let chi = 0; chi < chambers.length; chi++) {
      const ch = chambers[chi];
      const dx = ch.x - marble.x;
      const dy = ch.y - marble.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < ch.radius + marble.radius * 1.5) {
        const pull = 310 * subDt;
        marble.vx += (dx / Math.max(1, dist)) * pull;
        marble.vy += (dy / Math.max(1, dist)) * pull;
      }
      if (dist <= ch.radius + marble.radius * 0.48) {
        const matches =
          ch.acceptedPolarity === 'neutral' ||
          marble.polarity === 'neutral' ||
          ch.acceptedPolarity === marble.polarity;
        if (matches) {
          marble.status = 'CAPTURED';
          marble.capturedChamberId = ch.id;
          marble.x = ch.x;
          marble.y = ch.y;
          marble.vx = 0;
          marble.vy = 0;
          marble.omega = 0;
          callbacks.onCapture(marble, ch);
        } else {
          marble.status = 'LOST';
          callbacks.onWrongPolarityChamber(marble, ch);
        }
        return;
      }
    }
  }

  // Soft boundary walls on left/right of arena
  if (marble.x < marble.radius + 8) {
    marble.x = marble.radius + 8;
    marble.vx = Math.abs(marble.vx) * 0.5;
  } else if (marble.x > WORLD_WIDTH - marble.radius - 8) {
    marble.x = WORLD_WIDTH - marble.radius - 8;
    marble.vx = -Math.abs(marble.vx) * 0.5;
  }

  // Update visual spin
  marble.angle += marble.omega * dt;

  // Dash pads (scaled modestly by magnetic coil strength on polarity levels)
  if (marble.dashPadCooldown <= 0) {
    for (let pi = 0; pi < dashPads.length; pi++) {
      const pad = dashPads[pi];
      if (
        marble.x >= pad.x - pad.width * 0.5 &&
        marble.x <= pad.x + pad.width * 0.5 &&
        Math.abs(marble.y - (pad.y - marble.radius)) < 24
      ) {
        const boostMag = Math.abs(pad.boostVx) * (marble.polarity !== 'neutral' ? 0.85 + strengthMult * 0.15 : 1);
        marble.vx = Math.sign(pad.boostVx) * Math.max(Math.abs(marble.vx), boostMag);
        if (pad.boostVy) marble.vy += pad.boostVy;
        marble.dashTimer = 0.45;
        marble.dashPadCooldown = 0.6;
        callbacks.onDashPad(marble, pad);
        break;
      }
    }
  }

  // Inductive Energy Transfer Stations
  if (env?.energyStations && env.stationCooldowns && callbacks.onEnergyStation) {
    for (let si = 0; si < env.energyStations.length; si++) {
      const st = env.energyStations[si];
      const key = `${st.id}:${marble.id}`;
      if ((env.stationCooldowns.get(key) ?? 0) > 0) continue;
      const dist = Math.hypot(marble.x - st.x, marble.y - st.y);
      if (dist <= st.radius + marble.radius) {
        env.stationCooldowns.set(key, st.cooldownSec ?? 6.0);
        callbacks.onEnergyStation(marble, st);
      }
    }
  }

  // Out-of-bounds chasm fall
  if (marble.y > WORLD_HEIGHT + 45) {
    marble.status = 'LOST';
    callbacks.onHazardHit(marble, 'fall');
    return;
  }

  // Maintain motion trail
  const last = marble.trail[marble.trail.length - 1];
  if (!last || (marble.x - last.x) ** 2 + (marble.y - last.y) ** 2 > 16) {
    marble.trail.push({ x: marble.x, y: marble.y });
    if (marble.trail.length > 30) marble.trail.shift();
  }
}
