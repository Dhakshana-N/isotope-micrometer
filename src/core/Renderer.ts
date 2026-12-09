import {
  BridgeMaterial,
  ChamberDef,
  DashPadDef,
  EnergyStationDef,
  EnvironmentTheme,
  FeedbackToast,
  GearDef,
  LauncherDef,
  MagneticStrengthLevel,
  MagneticZoneDef,
  MovingPlatformDef,
  PlatformDef,
  PolarityGateDef,
  RadiationShieldDef,
  ShieldSnapshot,
  Vec2,
} from '../types/game';
import { MicrometerBridge } from '../mechanics/Micrometer';
import { IsotopeEmitter } from '../mechanics/IsotopeDecay';
import { ParticleSystem } from '../mechanics/ParticleSystem';
import {
  getMovingPlatformSegment,
  getPolarityGateSegment,
  MAGNETIC_STRENGTH_MULTIPLIER,
  MarbleBody,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../physics/PhysicsEngine';

export interface RenderSceneInput {
  theme: EnvironmentTheme;
  elapsedSec: number;
  ambientTempC: number;
  emergencyProtocol: boolean;
  platforms: PlatformDef[];
  bridges: MicrometerBridge[];
  selectedBridgeIndex: number;
  movingPlatforms: MovingPlatformDef[];
  gears: GearDef[];
  emitters: IsotopeEmitter[];
  shields: RadiationShieldDef[];
  shieldStates: ShieldSnapshot[];
  energyStations: EnergyStationDef[];
  magneticZones: MagneticZoneDef[];
  magneticStrength: MagneticStrengthLevel;
  polarityGates: PolarityGateDef[];
  dashPads: DashPadDef[];
  launchers: LauncherDef[];
  chambers: ChamberDef[];
  marbles: MarbleBody[];
  particles: ParticleSystem;
  polarity: 'positive' | 'negative';
  gateLerp: number;
  toasts: FeedbackToast[];
  showTrajectoryGuides: boolean;
  reducedMotion: boolean;
  stageTransitionAlpha: number;
  stageTransitionLabel: string;
  camOffsetX: number;
  camOffsetY: number;
  camZoom: number;
  shakeX: number;
  shakeY: number;
  ghostTrail: Vec2[];
  showGhostReplay: boolean;
}

const THEME_PALETTES: Record<
  EnvironmentTheme,
  { bgTop: string; bgBot: string; grid: string; accent: string; ring: string; glow: string }
> = {
  calibration: {
    bgTop: '#0B0F15',
    bgBot: '#111822',
    grid: 'rgba(148, 163, 184, 0.06)',
    accent: '#22D3EE',
    ring: 'rgba(148, 163, 184, 0.09)',
    glow: 'rgba(34, 211, 238, 0.08)',
  },
  dual_lane: {
    bgTop: '#0B0F17',
    bgBot: '#121926',
    grid: 'rgba(56, 189, 248, 0.055)',
    accent: '#38BDF8',
    ring: 'rgba(56, 189, 248, 0.11)',
    glow: 'rgba(56, 189, 248, 0.08)',
  },
  isotope_lab: {
    bgTop: '#09100F',
    bgBot: '#0F1A18',
    grid: 'rgba(52, 211, 153, 0.055)',
    accent: '#34D399',
    ring: 'rgba(52, 211, 153, 0.1)',
    glow: 'rgba(52, 211, 153, 0.085)',
  },
  magnetic: {
    bgTop: '#0C0F16',
    bgBot: '#141824',
    grid: 'rgba(148, 163, 184, 0.055)',
    accent: '#F59E0B',
    ring: 'rgba(245, 158, 11, 0.09)',
    glow: 'rgba(34, 211, 238, 0.075)',
  },
  quantum_drift: {
    bgTop: '#090D16',
    bgBot: '#101929',
    grid: 'rgba(34, 211, 238, 0.06)',
    accent: '#22D3EE',
    ring: 'rgba(34, 211, 238, 0.14)',
    glow: 'rgba(34, 211, 238, 0.095)',
  },
  reactor_overload: {
    bgTop: '#130D0C',
    bgBot: '#1B1311',
    grid: 'rgba(245, 158, 11, 0.055)',
    accent: '#F59E0B',
    ring: 'rgba(245, 158, 11, 0.14)',
    glow: 'rgba(245, 158, 11, 0.11)',
  },
  central_core: {
    bgTop: '#080C12',
    bgBot: '#0E1721',
    grid: 'rgba(52, 211, 153, 0.06)',
    accent: '#34D399',
    ring: 'rgba(34, 211, 238, 0.16)',
    glow: 'rgba(52, 211, 153, 0.12)',
  },
};

const BRIDGE_COLORS: Record<BridgeMaterial, { body: string; edge: string; accent: string }> = {
  titanium: { body: '#64748B', edge: '#CBD5E1', accent: '#22D3EE' },
  tungsten: { body: '#52525B', edge: '#A1A1AA', accent: '#F59E0B' },
  magnetic: { body: '#475569', edge: '#94A3B8', accent: '#38BDF8' },
  quantum: { body: '#334155', edge: '#7DD3FC', accent: '#22D3EE' },
  core: { body: '#2D4249', edge: '#6EE7B7', accent: '#34D399' },
};

export class Renderer {
  public draw(ctx: CanvasRenderingContext2D, width: number, height: number, scene: RenderSceneInput): void {
    const scale = Math.min(width / WORLD_WIDTH, height / WORLD_HEIGHT);
    const offsetX = (width - WORLD_WIDTH * scale) * 0.5;
    const offsetY = (height - WORLD_HEIGHT * scale) * 0.5;

    ctx.fillStyle = '#070A0E';
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    ctx.beginPath();
    ctx.rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    ctx.clip();

    // Layer 1: Parallax far laboratory backdrop
    this.drawBackground(ctx, scene);

    // Apply subtle camera tracking & controlled micro-shake to active world layer
    ctx.save();
    ctx.translate(WORLD_WIDTH * 0.5 + scene.shakeX, WORLD_HEIGHT * 0.5 + scene.shakeY);
    ctx.scale(scene.camZoom, scene.camZoom);
    ctx.translate(-WORLD_WIDTH * 0.5 - scene.camOffsetX, -WORLD_HEIGHT * 0.5 - scene.camOffsetY);

    this.drawChasmDangerFloor(ctx, scene.theme, scene.emergencyProtocol);
    this.drawGears(ctx, scene.gears, scene.movingPlatforms, scene.elapsedSec, scene.reducedMotion);
    this.drawMagneticZones(ctx, scene.magneticZones, scene.polarity, scene.magneticStrength, scene.elapsedSec);
    this.drawGhostTrail(ctx, scene.ghostTrail, scene.showGhostReplay);
    this.drawEmitters(ctx, scene.emitters, scene.elapsedSec);
    this.drawShields(ctx, scene.shields, scene.shieldStates);
    this.drawEnergyStations(ctx, scene.energyStations, scene.elapsedSec);
    this.drawDashPads(ctx, scene.dashPads, scene.elapsedSec);
    this.drawPlatforms(ctx, scene.platforms, scene.polarity);
    this.drawMovingPlatforms(ctx, scene.movingPlatforms, scene.elapsedSec);
    this.drawPolarityGates(ctx, scene.polarityGates, scene.polarity, scene.gateLerp, scene.elapsedSec);
    this.drawBridges(
      ctx,
      scene.bridges,
      scene.selectedBridgeIndex,
      scene.polarity,
      scene.showTrajectoryGuides,
      scene.ambientTempC
    );
    this.drawChambers(ctx, scene.chambers, scene.marbles, scene.elapsedSec);
    this.drawLaunchers(ctx, scene.launchers, scene.marbles, scene.elapsedSec);
    this.drawMarbles(ctx, scene.marbles);
    this.drawParticles(ctx, scene.particles);
    this.drawToasts(ctx, scene.toasts);

    ctx.restore();

    // Subtle atmospheric vignette & emergency containment edge lighting
    this.drawLightingOverlay(ctx, scene);

    // Crisp outer containment frame
    ctx.strokeStyle = scene.emergencyProtocol
      ? 'rgba(245, 158, 11, 0.36)'
      : 'rgba(148, 163, 184, 0.15)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(0.75, 0.75, WORLD_WIDTH - 1.5, WORLD_HEIGHT - 1.5);

    // Stage transition veil
    if (scene.stageTransitionAlpha > 0.01) {
      ctx.fillStyle = `rgba(8, 12, 18, ${scene.stageTransitionAlpha * 0.78})`;
      ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
      ctx.fillStyle = `rgba(230, 236, 242, ${scene.stageTransitionAlpha})`;
      ctx.font = '700 28px "Archivo", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(scene.stageTransitionLabel, WORLD_WIDTH * 0.5, WORLD_HEIGHT * 0.48);
      ctx.fillStyle = `rgba(52, 211, 153, ${scene.stageTransitionAlpha})`;
      ctx.font = '500 13px "JetBrains Mono", monospace';
      ctx.fillText('CHECKPOINT SECURED', WORLD_WIDTH * 0.5, WORLD_HEIGHT * 0.54);
    }

    ctx.restore();
  }

  public static clientToWorld(
    clientX: number,
    clientY: number,
    rect: DOMRect,
    camOffsetX = 0,
    camOffsetY = 0,
    camZoom = 1
  ): { x: number; y: number } {
    const scale = Math.min(rect.width / WORLD_WIDTH, rect.height / WORLD_HEIGHT);
    const offsetX = (rect.width - WORLD_WIDTH * scale) * 0.5;
    const offsetY = (rect.height - WORLD_HEIGHT * scale) * 0.5;
    const sx = (clientX - rect.left - offsetX) / scale;
    const sy = (clientY - rect.top - offsetY) / scale;
    return {
      x: (sx - WORLD_WIDTH * 0.5) / camZoom + WORLD_WIDTH * 0.5 + camOffsetX,
      y: (sy - WORLD_HEIGHT * 0.5) / camZoom + WORLD_HEIGHT * 0.5 + camOffsetY,
    };
  }

  private drawBackground(ctx: CanvasRenderingContext2D, scene: RenderSceneInput): void {
    const pal = THEME_PALETTES[scene.theme];
    const grad = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
    grad.addColorStop(0, pal.bgTop);
    grad.addColorStop(1, pal.bgBot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Parallax layer offset (subtle 22% / 45% depth separation)
    const pxFar = -scene.camOffsetX * 0.22;
    const pyFar = -scene.camOffsetY * 0.22;
    const pxMid = -scene.camOffsetX * 0.45;
    const pyMid = -scene.camOffsetY * 0.45;

    // Subtle radial spotlight
    const cx = (scene.theme === 'central_core' ? WORLD_WIDTH * 0.56 : WORLD_WIDTH * 0.5) + pxFar;
    const cy = WORLD_HEIGHT * 0.46 + pyFar;
    const rad = ctx.createRadialGradient(cx, cy, 30, cx, cy, 580);
    rad.addColorStop(0, pal.glow);
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Far parallax drafting grid
    ctx.save();
    ctx.translate(pxFar % 40, pyFar % 40);
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = -40; x <= WORLD_WIDTH + 40; x += 40) {
      ctx.moveTo(x, -40);
      ctx.lineTo(x, WORLD_HEIGHT + 40);
    }
    for (let y = -40; y <= WORLD_HEIGHT + 40; y += 40) {
      ctx.moveTo(-40, y);
      ctx.lineTo(WORLD_WIDTH + 40, y);
    }
    ctx.stroke();
    ctx.restore();

    // Far structural diagonal truss silhouettes
    ctx.save();
    ctx.translate(pxFar, pyFar);
    ctx.fillStyle = 'rgba(255,255,255,0.018)';
    for (let x = 160; x < WORLD_WIDTH + 160; x += 320) {
      ctx.fillRect(x - 12, -40, 24, WORLD_HEIGHT + 80);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.035)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x - 12, -40, 24, WORLD_HEIGHT + 80);
    }
    ctx.restore();

    const spin = scene.reducedMotion ? 0 : scene.elapsedSec;

    // Mid-depth parallax facility architecture
    ctx.save();
    ctx.translate(pxMid, pyMid);
    if (scene.theme === 'calibration') {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      for (let x = 80; x <= 1200; x += 20) {
        const h = x % 100 === 0 ? 14 : 6;
        ctx.beginPath();
        ctx.moveTo(x, 12);
        ctx.lineTo(x, 12 + h);
        ctx.stroke();
      }
      this.drawRing(ctx, 640, 300, 225, pal.ring, 1.2, [8, 12], spin * 0.04);
      this.drawRing(ctx, 640, 300, 285, 'rgba(34, 211, 238, 0.05)', 1, [30, 18], -spin * 0.02);
    } else if (scene.theme === 'dual_lane') {
      this.drawRing(ctx, 640, 300, 245, pal.ring, 2, [28, 14], spin * 0.08);
      this.drawRing(ctx, 640, 300, 175, pal.ring, 1.5, [10, 10], -spin * 0.12);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.moveTo(40, 300);
      ctx.lineTo(1240, 300);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (scene.theme === 'isotope_lab') {
      this.drawRing(ctx, 445, 290, 155, pal.ring, 1.5, [16, 16], spin * 0.06);
      this.drawRing(ctx, 855, 290, 155, pal.ring, 1.5, [16, 16], -spin * 0.06);
      ctx.fillStyle = '#14201E';
      ctx.fillRect(-40, 34, WORLD_WIDTH + 80, 16);
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.24)';
      ctx.beginPath();
      ctx.moveTo(-40, 50);
      ctx.lineTo(WORLD_WIDTH + 40, 50);
      ctx.stroke();
    } else if (scene.theme === 'magnetic') {
      const posActive = scene.polarity === 'positive';
      const mult = MAGNETIC_STRENGTH_MULTIPLIER[scene.magneticStrength];
      ctx.strokeStyle = posActive
        ? `rgba(245, 158, 11, ${0.07 * mult})`
        : `rgba(34, 211, 238, ${0.07 * mult})`;
      ctx.lineWidth = 1.4;
      for (let r = 100; r <= 310; r += 52) {
        ctx.beginPath();
        ctx.ellipse(640, 290, r * 1.42, r * 0.72, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (scene.theme === 'quantum_drift') {
      this.drawRing(ctx, 600, 285, 270, pal.ring, 2.5, [36, 18], spin * 0.18);
      this.drawRing(ctx, 600, 285, 210, pal.ring, 1.5, [14, 14], -spin * 0.25);
      this.drawRing(ctx, 600, 285, 145, pal.ring, 1, [6, 10], spin * 0.32);
    } else if (scene.theme === 'reactor_overload') {
      const pulse = scene.reducedMotion ? 0.05 : 0.04 + 0.03 * Math.sin(spin * 2.4);
      ctx.fillStyle = `rgba(245, 158, 11, ${pulse})`;
      ctx.fillRect(-40, -40, WORLD_WIDTH + 80, WORLD_HEIGHT + 80);
      this.drawRing(ctx, 640, 300, 275, 'rgba(245, 158, 11, 0.18)', 3, [40, 22], spin * 0.14);
      this.drawRing(ctx, 640, 300, 195, 'rgba(248, 113, 113, 0.13)', 1.5, [14, 14], -spin * 0.2);
    } else if (scene.theme === 'central_core') {
      const coreX = 640;
      const coreY = 290;
      this.drawRing(ctx, coreX, coreY, 345, 'rgba(34, 211, 238, 0.15)', 4, [55, 20], spin * 0.09);
      this.drawRing(ctx, coreX, coreY, 275, 'rgba(52, 211, 153, 0.17)', 2.5, [30, 14], -spin * 0.15);
      this.drawRing(ctx, coreX, coreY, 210, 'rgba(148, 163, 184, 0.13)', 2, [12, 12], spin * 0.22);
      this.drawRing(ctx, coreX, coreY, 130, 'rgba(52, 211, 153, 0.2)', 2, [22, 10], -spin * 0.3);

      ctx.strokeStyle = 'rgba(34, 211, 238, 0.09)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + spin * 0.03;
        ctx.beginPath();
        ctx.moveTo(coreX + Math.cos(a) * 85, coreY + Math.sin(a) * 85);
        ctx.lineTo(coreX + Math.cos(a) * 345, coreY + Math.sin(a) * 345);
        ctx.stroke();
      }

      const heart = ctx.createRadialGradient(coreX, coreY, 8, coreX, coreY, 102);
      heart.addColorStop(0, scene.emergencyProtocol ? 'rgba(245, 158, 11, 0.22)' : 'rgba(52, 211, 153, 0.24)');
      heart.addColorStop(0.5, 'rgba(34, 211, 238, 0.08)');
      heart.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = heart;
      ctx.beginPath();
      ctx.arc(coreX, coreY, 102, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawLightingOverlay(ctx: CanvasRenderingContext2D, scene: RenderSceneInput): void {
    // Soft architectural edge vignette
    const vig = ctx.createRadialGradient(
      WORLD_WIDTH * 0.5,
      WORLD_HEIGHT * 0.5,
      WORLD_WIDTH * 0.34,
      WORLD_WIDTH * 0.5,
      WORLD_HEIGHT * 0.5,
      WORLD_WIDTH * 0.68
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(4, 7, 11, 0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Subtle top ambient emergency bar when emergency containment protocol is active
    if (scene.emergencyProtocol) {
      const a = scene.reducedMotion ? 0.14 : 0.1 + 0.08 * Math.sin(scene.elapsedSec * 4.2);
      ctx.fillStyle = `rgba(245, 158, 11, ${a})`;
      ctx.fillRect(0, 0, WORLD_WIDTH, 3);
    }
  }

  private drawRing(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    color: string,
    lineWidth: number,
    dash: number[],
    rotation: number
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotation);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawGears(
    ctx: CanvasRenderingContext2D,
    gears: GearDef[],
    movingPlatforms: MovingPlatformDef[],
    elapsedSec: number,
    reducedMotion: boolean
  ): void {
    for (const g of gears) {
      const rot = (reducedMotion ? 0 : elapsedSec * g.speedRadPerSec) + (g.phaseOffset ?? 0);

      // Draw mechanical linkage rod if coupled to a moving platform
      if (g.coupledPlatformId) {
        const mp = movingPlatforms.find((p) => p.id === g.coupledPlatformId);
        if (mp) {
          const seg = getMovingPlatformSegment(mp, elapsedSec);
          const midX = (seg.x1 + seg.x2) * 0.5;
          const midY = (seg.y1 + seg.y2) * 0.5;
          const crankX = g.x + Math.cos(rot) * (g.radius * 0.48);
          const crankY = g.y + Math.sin(rot) * (g.radius * 0.48);
          ctx.save();
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(crankX, crankY);
          ctx.lineTo(midX, midY);
          ctx.stroke();
          ctx.fillStyle = '#22D3EE';
          ctx.beginPath();
          ctx.arc(crankX, crankY, 3.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(rot);

      const outerR = g.radius + 5;
      const innerR = g.radius - 2;
      ctx.beginPath();
      for (let i = 0; i < g.teeth; i++) {
        const a0 = (i / g.teeth) * Math.PI * 2;
        const a1 = ((i + 0.35) / g.teeth) * Math.PI * 2;
        const a2 = ((i + 0.5) / g.teeth) * Math.PI * 2;
        const a3 = ((i + 0.85) / g.teeth) * Math.PI * 2;
        if (i === 0) ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
        else ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
        ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
        ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
        ctx.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.36)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Inner spokes & axle hub
      ctx.beginPath();
      ctx.arc(0, 0, g.radius * 0.52, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.4)';
      ctx.stroke();
      for (let s = 0; s < 4; s++) {
        const sa = (s * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(sa) * g.radius * 0.82, Math.sin(sa) * g.radius * 0.82);
        ctx.stroke();
      }
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#64748B';
      ctx.stroke();

      ctx.restore();
    }
  }

  private drawMagneticZones(
    ctx: CanvasRenderingContext2D,
    zones: MagneticZoneDef[],
    polarity: 'positive' | 'negative',
    strength: MagneticStrengthLevel,
    elapsedSec: number
  ): void {
    const mult = MAGNETIC_STRENGTH_MULTIPLIER[strength];
    const isPos = polarity === 'positive';
    const color = isPos ? '245, 158, 11' : '34, 211, 238';

    for (const z of zones) {
      ctx.save();
      ctx.fillStyle = `rgba(${color}, ${0.055 * mult})`;
      ctx.fillRect(z.x, z.y, z.width, z.height);
      ctx.strokeStyle = `rgba(${color}, ${0.26 * mult})`;
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 5]);
      ctx.strokeRect(z.x, z.y, z.width, z.height);
      ctx.setLineDash([]);

      // Animated flux stream arrows
      const speed = 38 * mult;
      const shift = (elapsedSec * speed) % 28;
      ctx.strokeStyle = `rgba(${color}, ${0.38 * mult})`;
      ctx.lineWidth = 1.4;
      for (let row = z.y + 18; row < z.y + z.height - 10; row += 22) {
        for (let col = z.x + shift; col < z.x + z.width - 10; col += 28) {
          ctx.beginPath();
          ctx.moveTo(col, row);
          ctx.lineTo(col + 10, row);
          ctx.lineTo(col + 6, row - 3);
          ctx.stroke();
        }
      }

      if (z.label) {
        ctx.fillStyle = `rgba(${color}, 0.8)`;
        ctx.font = '600 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`${z.label} ${mult.toFixed(1)}×`, z.x + 6, z.y + 12);
      }
      ctx.restore();
    }
  }

  private drawGhostTrail(ctx: CanvasRenderingContext2D, trail: Vec2[], enabled: boolean): void {
    if (!enabled || trail.length < 2) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(trail[0].x, trail[0].y);
    for (let i = 1; i < trail.length; i++) {
      ctx.lineTo(trail[i].x, trail[i].y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  private drawEnergyStations(
    ctx: CanvasRenderingContext2D,
    stations: EnergyStationDef[],
    elapsedSec: number
  ): void {
    for (const st of stations) {
      const pulse = 0.65 + 0.35 * Math.sin(elapsedSec * 4);
      ctx.save();
      ctx.translate(st.x, st.y);

      const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, st.radius * 1.45);
      glow.addColorStop(0, `rgba(34, 211, 238, ${0.24 * pulse})`);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, st.radius * 1.45, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(34, 211, 238, ${0.7 * pulse})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, st.radius * 0.78, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Small bolt mark
      ctx.fillStyle = '#67E8F9';
      ctx.font = '700 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⚡', 0, 0.5);

      ctx.font = '600 8.5px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(103, 232, 249, 0.85)';
      ctx.fillText(st.label, 0, -st.radius - 4);
      ctx.restore();
    }
  }

  private drawShields(
    ctx: CanvasRenderingContext2D,
    shields: RadiationShieldDef[],
    states: ShieldSnapshot[]
  ): void {
    for (let i = 0; i < shields.length; i++) {
      const sh = shields[i];
      const st = states[i];
      const active = Boolean(st?.active);
      const cooling = (st?.cooldownSec ?? 0) > 0;
      const halfW = sh.width * 0.5;

      ctx.save();
      // Left & right armored track housings
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = active ? '#22D3EE' : cooling ? '#F59E0B' : '#64748B';
      ctx.lineWidth = 1.6;
      ctx.fillRect(sh.x - halfW - 10, sh.y - 8, 10, 16);
      ctx.strokeRect(sh.x - halfW - 10, sh.y - 8, 10, 16);
      ctx.fillRect(sh.x + halfW, sh.y - 8, 10, 16);
      ctx.strokeRect(sh.x + halfW, sh.y - 8, 10, 16);

      if (active) {
        // Deployed lead shutter physically blocking the radiation beam
        const g = ctx.createLinearGradient(0, sh.y - 6, 0, sh.y + 6);
        g.addColorStop(0, '#64748B');
        g.addColorStop(0.5, '#334155');
        g.addColorStop(1, '#0F172A');
        ctx.fillStyle = g;
        ctx.fillRect(sh.x - halfW, sh.y - 6, sh.width, 12);
        ctx.strokeStyle = '#22D3EE';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(sh.x - halfW, sh.y - 6, sh.width, 12);

        // Top duration drain bar
        const frac = st.maxDurationSec > 0 ? st.remainingSec / st.maxDurationSec : 0;
        ctx.fillStyle = '#22D3EE';
        ctx.fillRect(sh.x - halfW + 2, sh.y - 2, (sh.width - 4) * Math.max(0, frac), 4);
      } else {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.moveTo(sh.x - halfW, sh.y);
        ctx.lineTo(sh.x + halfW, sh.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.font = '600 8.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = active ? '#22D3EE' : cooling ? '#F59E0B' : '#94A3B8';
      const label = active
        ? `SHIELD ${st.remainingSec.toFixed(1)}s`
        : cooling
          ? `COOL ${st.cooldownSec.toFixed(1)}s`
          : `${sh.label} [H]`;
      ctx.fillText(label, sh.x + halfW + 14, sh.y + 3);
      ctx.restore();
    }
  }

  private drawChasmDangerFloor(
    ctx: CanvasRenderingContext2D,
    theme: EnvironmentTheme,
    emergency: boolean
  ): void {
    const y = WORLD_HEIGHT - 16;
    const grad = ctx.createLinearGradient(0, WORLD_HEIGHT - 64, 0, WORLD_HEIGHT);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(
      1,
      emergency || theme === 'reactor_overload'
        ? 'rgba(248, 113, 113, 0.18)'
        : 'rgba(15, 23, 42, 0.65)'
    );
    ctx.fillStyle = grad;
    ctx.fillRect(0, WORLD_HEIGHT - 64, WORLD_WIDTH, 64);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, y, WORLD_WIDTH, 16);
    ctx.clip();
    ctx.fillStyle = '#0D1117';
    ctx.fillRect(0, y, WORLD_WIDTH, 16);
    ctx.strokeStyle = emergency ? 'rgba(248, 113, 113, 0.28)' : 'rgba(245, 158, 11, 0.2)';
    ctx.lineWidth = 6;
    for (let x = -20; x < WORLD_WIDTH + 20; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, y + 18);
      ctx.lineTo(x + 14, y - 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawPlatforms(
    ctx: CanvasRenderingContext2D,
    platforms: PlatformDef[],
    polarity: 'positive' | 'negative'
  ): void {
    for (const p of platforms) {
      const inactive = p.activeOnPolarity && p.activeOnPolarity !== polarity;
      const dx = p.x2 - p.x1;
      const dy = p.y2 - p.y1;
      const len = Math.sqrt(dx * dx + dy * dy);
      const angle = Math.atan2(dy, dx);
      const thick = p.thickness ?? 14;

      ctx.save();
      ctx.translate(p.x1, p.y1);
      ctx.rotate(angle);

      if (inactive) {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.setLineDash([6, 6]);
        ctx.strokeRect(0, -thick * 0.5, len, thick);
        ctx.restore();
        continue;
      }

      if (p.isHazard || p.material === 'hazard') {
        ctx.fillStyle = '#3B1518';
        ctx.fillRect(0, -thick * 0.5, len, thick);
        ctx.strokeStyle = '#F87171';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(0, -thick * 0.5, len, thick);
        ctx.fillStyle = 'rgba(248, 113, 113, 0.45)';
        for (let sx = 8; sx < len - 10; sx += 18) {
          ctx.fillRect(sx, -thick * 0.28, 8, thick * 0.56);
        }
      } else {
        const g = ctx.createLinearGradient(0, -thick * 0.5, 0, thick * 0.5);
        g.addColorStop(0, '#475569');
        g.addColorStop(0.32, '#273241');
        g.addColorStop(1, '#141A23');
        ctx.fillStyle = g;
        ctx.fillRect(0, -thick * 0.5, len, thick);

        ctx.fillStyle = '#CBD5E1';
        ctx.fillRect(0, -thick * 0.5, len, 2);

        ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.lineWidth = 1;
        ctx.strokeRect(0, -thick * 0.5, len, thick);

        ctx.fillStyle = 'rgba(203, 213, 225, 0.32)';
        for (let bx = 18; bx < len - 14; bx += 56) {
          ctx.beginPath();
          ctx.arc(bx, 1, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (p.label) {
        ctx.fillStyle = p.isHazard ? 'rgba(248, 113, 113, 0.85)' : 'rgba(148, 163, 184, 0.65)';
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(p.label, 8, thick * 0.5 + 14);
      }

      ctx.restore();
    }
  }

  private drawMovingPlatforms(
    ctx: CanvasRenderingContext2D,
    movingPlatforms: MovingPlatformDef[],
    elapsedSec: number
  ): void {
    for (const mp of movingPlatforms) {
      ctx.save();
      ctx.strokeStyle = mp.isHazard ? 'rgba(248, 113, 113, 0.24)' : 'rgba(34, 211, 238, 0.22)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      if (mp.axis === 'y') {
        ctx.moveTo(mp.baseX, mp.baseY - mp.amplitude);
        ctx.lineTo(mp.baseX, mp.baseY + mp.amplitude);
      } else {
        ctx.moveTo(mp.baseX - mp.amplitude, mp.baseY);
        ctx.lineTo(mp.baseX + mp.amplitude, mp.baseY);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = mp.isHazard ? 'rgba(248, 113, 113, 0.45)' : 'rgba(34, 211, 238, 0.6)';
      ctx.beginPath();
      ctx.arc(mp.baseX, mp.baseY, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const seg = getMovingPlatformSegment(mp, elapsedSec);
      const dx = seg.x2 - seg.x1;
      const dy = seg.y2 - seg.y1;
      const len = Math.sqrt(dx * dx + dy * dy);
      const angle = Math.atan2(dy, dx);
      const thick = seg.halfThickness * 2;

      ctx.save();
      ctx.translate(seg.x1, seg.y1);
      ctx.rotate(angle);

      if (mp.isHazard) {
        ctx.fillStyle = '#451216';
        ctx.fillRect(0, -thick * 0.5, len, thick);
        ctx.strokeStyle = '#F87171';
        ctx.lineWidth = 2;
        ctx.strokeRect(0, -thick * 0.5, len, thick);
        ctx.fillStyle = '#FCA5A5';
        ctx.font = '700 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('!', len * 0.5, 3);
      } else {
        const g = ctx.createLinearGradient(0, -thick * 0.5, 0, thick * 0.5);
        g.addColorStop(0, '#1E3A4C');
        g.addColorStop(1, '#12222E');
        ctx.fillStyle = g;
        ctx.fillRect(0, -thick * 0.5, len, thick);

        ctx.fillStyle = '#22D3EE';
        ctx.fillRect(0, -thick * 0.5, len, 2.5);
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.58)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(0, -thick * 0.5, len, thick);

        if (mp.label) {
          ctx.fillStyle = 'rgba(125, 211, 252, 0.85)';
          ctx.font = '600 9px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(mp.label, len * 0.5, thick * 0.5 + 13);
        }
      }

      ctx.restore();
    }
  }

  private drawPolarityGates(
    ctx: CanvasRenderingContext2D,
    gates: PolarityGateDef[],
    polarity: 'positive' | 'negative',
    gateLerp: number,
    elapsedSec: number
  ): void {
    const isPos = polarity === 'positive';
    const color = isPos ? '#F59E0B' : '#22D3EE';

    for (const g of gates) {
      ctx.save();
      ctx.strokeStyle = isPos ? 'rgba(34, 211, 238, 0.2)' : 'rgba(245, 158, 11, 0.2)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(g.x1, g.y1);
      ctx.lineTo(isPos ? g.negX2 : g.posX2, isPos ? g.negY2 : g.posY2);
      ctx.stroke();
      ctx.setLineDash([]);

      const seg = getPolarityGateSegment(g, polarity, gateLerp);
      const dx = seg.x2 - seg.x1;
      const dy = seg.y2 - seg.y1;
      const len = Math.sqrt(dx * dx + dy * dy);
      const angle = Math.atan2(dy, dx);
      const thick = seg.halfThickness * 2;

      ctx.translate(seg.x1, seg.y1);
      ctx.rotate(angle);
      ctx.fillStyle = isPos ? '#3B280D' : '#0E2E38';
      ctx.fillRect(0, -thick * 0.5, len, thick);
      ctx.fillStyle = color;
      ctx.fillRect(0, -thick * 0.5, len, 2.5);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(0, -thick * 0.5, len, thick);

      const shift = (elapsedSec * 40) % 24;
      ctx.fillStyle = color;
      for (let x = shift; x < len - 10; x += 24) {
        ctx.fillRect(x, -1, 7, 2);
      }
      ctx.restore();

      ctx.save();
      ctx.fillStyle = '#141B24';
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(g.x1, g.y1, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = '700 15px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isPos ? '+' : '−', g.x1, g.y1 + 0.5);

      ctx.font = '600 9px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(226, 232, 240, 0.75)';
      ctx.fillText(`${g.label} [F]`, g.x1, g.y1 + 26);
      ctx.restore();
    }
  }

  private drawBridges(
    ctx: CanvasRenderingContext2D,
    bridges: MicrometerBridge[],
    selectedIndex: number,
    polarity: 'positive' | 'negative',
    showGuides: boolean,
    ambientTempC: number
  ): void {
    const heatFactor = Math.max(0, Math.min(1, (ambientTempC - 26) / 20));

    bridges.forEach((b, idx) => {
      const selected = idx === selectedIndex;
      const ep = b.getEndpoints();
      const targetEp = b.getTargetEndpoint();
      const inactiveByPolarity = b.def.activeOnPolarity && b.def.activeOnPolarity !== polarity;
      const mat = BRIDGE_COLORS[b.def.material];
      const thick = b.def.thickness ?? 12;

      if (showGuides) {
        ctx.save();
        ctx.strokeStyle = b.locked
          ? 'rgba(52, 211, 153, 0.25)'
          : selected
            ? 'rgba(34, 211, 238, 0.35)'
            : 'rgba(148, 163, 184, 0.18)';
        ctx.lineWidth = 1.25;
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.moveTo(ep.x1, ep.y1);
        ctx.lineTo(targetEp.x, targetEp.y);
        ctx.stroke();
        ctx.setLineDash([]);

        const bracketColor = b.locked ? '#34D399' : b.isWithinTolerance() ? '#34D399' : '#F59E0B';
        ctx.strokeStyle = bracketColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(targetEp.x, targetEp.y - 14);
        ctx.lineTo(targetEp.x, targetEp.y + 14);
        ctx.stroke();
        ctx.restore();
      }

      const dx = ep.x2 - ep.x1;
      const dy = ep.y2 - ep.y1;
      const len = Math.sqrt(dx * dx + dy * dy);
      const angle = Math.atan2(dy, dx);

      ctx.save();
      ctx.translate(ep.x1, ep.y1);
      ctx.rotate(angle);

      if (inactiveByPolarity) {
        const polColor = b.def.activeOnPolarity === 'positive' ? '#F59E0B' : '#22D3EE';
        ctx.strokeStyle = `${polColor}55`;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 6]);
        ctx.strokeRect(0, -thick * 0.5, len, thick);
        ctx.setLineDash([]);
        ctx.fillStyle = polColor;
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(
          b.def.activeOnPolarity === 'positive' ? 'NEEDS (+) POLARITY' : 'NEEDS (−) POLARITY',
          len * 0.5,
          -14
        );
        ctx.restore();
        return;
      }

      ctx.fillStyle = b.failFlashTimer > 0 ? '#7F1D1D' : mat.body;
      ctx.fillRect(0, -thick * 0.5, len, thick);

      // Subtle warm thermal expansion sheen on hot bridges (> 26 °C)
      if (heatFactor > 0.05) {
        ctx.fillStyle = `rgba(245, 158, 11, ${heatFactor * 0.24})`;
        ctx.fillRect(0, -thick * 0.5, len, thick);
      }

      // Machined internal truss segments
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.lineWidth = 1.5;
      for (let sx = 16; sx < len - 8; sx += 22) {
        ctx.beginPath();
        ctx.moveTo(sx, -thick * 0.5);
        ctx.lineTo(sx + 10, thick * 0.5);
        ctx.stroke();
      }

      const railColor = b.locked
        ? '#34D399'
        : b.failFlashTimer > 0
          ? '#F87171'
          : b.isWithinTolerance()
            ? '#6EE7B7'
            : selected
              ? '#22D3EE'
              : mat.edge;
      ctx.fillStyle = railColor;
      ctx.fillRect(0, -thick * 0.5, len, 3);

      ctx.strokeStyle = selected && !b.locked ? '#22D3EE' : b.locked ? '#34D399' : mat.edge;
      ctx.lineWidth = selected ? 1.8 : 1.1;
      ctx.strokeRect(0, -thick * 0.5, len, thick);

      ctx.fillStyle = b.locked ? '#34D399' : ep.isJammed ? '#F87171' : '#E2E8F0';
      ctx.fillRect(len - 5, -thick * 0.5 - 2, 6, thick + 4);
      ctx.restore();

      // Anchor collar
      ctx.save();
      ctx.fillStyle = '#161E29';
      ctx.strokeStyle = b.locked ? '#34D399' : selected ? '#22D3EE' : '#64748B';
      ctx.lineWidth = 2;
      ctx.fillRect(ep.x1 - 10, ep.y1 - 11, 18, 22);
      ctx.strokeRect(ep.x1 - 10, ep.y1 - 11, 18, 22);

      // Compact readout above bridge midpoint
      const midX = (ep.x1 + targetEp.x) * 0.5;
      const midY = (ep.y1 + targetEp.y) * 0.5 - 24;
      const eff = b.getEffectiveMm();
      const th = b.getThermalOffsetMm();
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      const statusText = b.locked
        ? `${b.def.label} · LOCKED ${eff.toFixed(2)} mm`
        : th > 0.01
          ? `${b.def.label} · ${eff.toFixed(2)} / ${b.def.targetMm.toFixed(2)} mm (ΔT +${th.toFixed(2)})`
          : `${b.def.label} · ${eff.toFixed(2)} / ${b.def.targetMm.toFixed(2)} mm`;
      ctx.fillStyle = b.locked ? '#34D399' : selected ? '#E2E8F0' : 'rgba(148, 163, 184, 0.78)';
      ctx.fillText(statusText, midX, midY);

      if (ep.isJammed) {
        ctx.fillStyle = '#F87171';
        ctx.font = '600 9px "JetBrains Mono", monospace';
        ctx.fillText('OVER-EXTENDED', midX, midY - 12);
      }
      ctx.restore();
    });
  }

  private drawEmitters(
    ctx: CanvasRenderingContext2D,
    emitters: IsotopeEmitter[],
    elapsedSec: number
  ): void {
    for (const em of emitters) {
      const { x, y, beamWidth, isotopeName, safeThreshold } = em.def;
      const end = em.getActiveEnd();
      const intensity = em.intensity;
      const isHazard = em.state === 'HAZARD';
      const isCharging = em.state === 'CHARGING';

      ctx.save();
      if (isHazard) {
        const outerAlpha = 0.1 + intensity * 0.24;
        const coreAlpha = 0.22 + intensity * 0.54;
        ctx.strokeStyle = `rgba(52, 211, 153, ${outerAlpha})`;
        ctx.lineWidth = beamWidth * (0.9 + intensity * 0.45);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();

        ctx.strokeStyle = `rgba(110, 231, 183, ${coreAlpha})`;
        ctx.lineWidth = Math.max(4, beamWidth * 0.36 * intensity);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();

        const bandShift = (elapsedSec * 165) % 44;
        ctx.strokeStyle = `rgba(167, 243, 208, ${0.45 * intensity})`;
        ctx.lineWidth = 2;
        for (let by = y + bandShift; by < end.y; by += 44) {
          ctx.beginPath();
          ctx.moveTo(x - beamWidth * 0.42, by);
          ctx.lineTo(x + beamWidth * 0.42, by);
          ctx.stroke();
        }
      } else if (isCharging) {
        const blink = 0.22 + 0.16 * Math.sin(elapsedSec * 16);
        ctx.strokeStyle = `rgba(245, 158, 11, ${blink})`;
        ctx.lineWidth = beamWidth * 0.72;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.14)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 9]);
        ctx.beginPath();
        ctx.moveTo(x - beamWidth * 0.35, y);
        ctx.lineTo(end.x - beamWidth * 0.35, end.y);
        ctx.moveTo(x + beamWidth * 0.35, y);
        ctx.lineTo(end.x + beamWidth * 0.35, end.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();

      // Nozzle housing with mini intensity bar + threshold tick
      ctx.save();
      ctx.fillStyle = '#151D26';
      ctx.strokeStyle = em.shieldClipY !== null ? '#22D3EE' : isHazard ? '#34D399' : isCharging ? '#F59E0B' : '#475569';
      ctx.lineWidth = 1.8;
      ctx.fillRect(x - 38, y - 34, 76, 38);
      ctx.strokeRect(x - 38, y - 34, 76, 38);

      const barW = 60;
      const barX = x - barW * 0.5;
      const barY = y - 10;
      ctx.fillStyle = '#0B0E13';
      ctx.fillRect(barX, barY, barW, 5);
      ctx.fillStyle = isHazard ? '#34D399' : isCharging ? '#F59E0B' : '#64748B';
      ctx.fillRect(barX, barY, barW * Math.min(1, intensity), 5);
      const threshX = barX + barW * safeThreshold;
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(threshX - 0.5, barY - 1.5, 1.5, 8);

      ctx.fillStyle = '#E2E8F0';
      ctx.font = '600 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${isotopeName}`, x, y - 22);

      const stateText =
        em.shieldClipY !== null
          ? 'SHIELDED'
          : isHazard
            ? `RAD ${Math.round(intensity * 100)}%`
            : isCharging
              ? `REACT ${em.secondsToStateChange.toFixed(1)}s`
              : `SAFE ${em.secondsToStateChange.toFixed(1)}s`;
      ctx.fillStyle =
        em.shieldClipY !== null ? '#22D3EE' : isHazard ? '#F87171' : isCharging ? '#F59E0B' : '#34D399';
      ctx.font = '700 9px "JetBrains Mono", monospace';
      ctx.fillText(stateText, x, y + 14);
      ctx.restore();
    }
  }

  private drawDashPads(ctx: CanvasRenderingContext2D, pads: DashPadDef[], elapsedSec: number): void {
    for (const pad of pads) {
      ctx.save();
      const left = pad.x - pad.width * 0.5;
      ctx.fillStyle = 'rgba(34, 211, 238, 0.22)';
      ctx.fillRect(left, pad.y - 10, pad.width, 5);

      const offset = (elapsedSec * 65) % 16;
      ctx.strokeStyle = '#22D3EE';
      ctx.lineWidth = 2;
      for (let cx = left + 6 + offset; cx < left + pad.width - 4; cx += 16) {
        ctx.beginPath();
        ctx.moveTo(cx - 4, pad.y - 14);
        ctx.lineTo(cx, pad.y - 10);
        ctx.lineTo(cx - 4, pad.y - 6);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawChambers(
    ctx: CanvasRenderingContext2D,
    chambers: ChamberDef[],
    marbles: MarbleBody[],
    elapsedSec: number
  ): void {
    for (const ch of chambers) {
      const hasCaptured = marbles.some((m) => m.capturedChamberId === ch.id);
      const color = ch.isCentralCore
        ? '#34D399'
        : ch.acceptedPolarity === 'positive'
          ? '#F59E0B'
          : ch.acceptedPolarity === 'negative'
            ? '#22D3EE'
            : '#34D399';

      ctx.save();
      ctx.translate(ch.x, ch.y);

      const glow = ctx.createRadialGradient(0, 0, ch.radius * 0.3, 0, 0, ch.radius * 1.85);
      glow.addColorStop(0, hasCaptured ? `${color}4D` : `${color}24`);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, ch.radius * 1.85, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0D141C';
      ctx.strokeStyle = color;
      ctx.lineWidth = ch.isCentralCore ? 3 : 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, ch.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.save();
      ctx.rotate(elapsedSec * (hasCaptured ? 1.8 : 0.65));
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, ch.radius - 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      if (!hasCaptured) {
        ctx.fillStyle = color;
        ctx.font = '700 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const glyph = ch.isCentralCore
          ? 'CORE'
          : ch.acceptedPolarity === 'positive'
            ? '+'
            : ch.acceptedPolarity === 'negative'
              ? '−'
              : '◎';
        ctx.fillText(glyph, 0, 1);
      }

      ctx.fillStyle = hasCaptured ? '#34D399' : '#CBD5E1';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(hasCaptured ? 'CONTAINED' : ch.label, 0, -ch.radius - 10);
      ctx.restore();
    }
  }

  private drawLaunchers(
    ctx: CanvasRenderingContext2D,
    launchers: LauncherDef[],
    marbles: MarbleBody[],
    elapsedSec: number
  ): void {
    for (const l of launchers) {
      const m = marbles.find((mb) => mb.id === l.id);
      const isReady = m?.status === 'READY';
      const ringColor =
        l.polarity === 'positive' ? '#F59E0B' : l.polarity === 'negative' ? '#22D3EE' : '#94A3B8';

      ctx.save();
      ctx.strokeStyle = isReady ? ringColor : 'rgba(100, 116, 139, 0.35)';
      ctx.lineWidth = isReady ? 1.8 : 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(l.x, l.y, (l.radius ?? 13) + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      if (isReady) {
        const pulse = 3 * Math.sin(elapsedSec * 4);
        ctx.strokeStyle = `${ringColor}88`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(l.x + 22, l.y);
        ctx.lineTo(l.x + 38 + pulse, l.y);
        ctx.moveTo(l.x + 33 + pulse, l.y - 4);
        ctx.lineTo(l.x + 38 + pulse, l.y);
        ctx.lineTo(l.x + 33 + pulse, l.y + 4);
        ctx.stroke();

        ctx.fillStyle = '#CBD5E1';
        ctx.font = '600 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(l.label, l.x, l.y - 26);
      }
      ctx.restore();
    }
  }

  private drawMarbles(ctx: CanvasRenderingContext2D, marbles: MarbleBody[]): void {
    for (const m of marbles) {
      if (m.status === 'LOST') continue;

      const baseColor = m.isFinalIsotope
        ? '#34D399'
        : m.polarity === 'positive'
          ? '#F59E0B'
          : m.polarity === 'negative'
            ? '#22D3EE'
            : '#CBD5E1';

      if (m.trail.length > 1 && m.status === 'ROLLING') {
        for (let i = 1; i < m.trail.length; i++) {
          const frac = i / m.trail.length;
          ctx.strokeStyle =
            m.dashTimer > 0
              ? `rgba(34, 211, 238, ${frac * 0.72})`
              : m.isFinalIsotope
                ? `rgba(52, 211, 153, ${frac * 0.58})`
                : m.polarity === 'positive'
                  ? `rgba(245, 158, 11, ${frac * 0.45})`
                  : m.polarity === 'negative'
                    ? `rgba(34, 211, 238, ${frac * 0.45})`
                    : `rgba(203, 213, 225, ${frac * 0.35})`;
          ctx.lineWidth = m.radius * 0.85 * frac;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(m.trail[i - 1].x, m.trail[i - 1].y);
          ctx.lineTo(m.trail[i].x, m.trail[i].y);
          ctx.stroke();
        }
      }

      ctx.save();
      ctx.translate(m.x, m.y);

      if (m.isFinalIsotope || m.dashTimer > 0) {
        const g = ctx.createRadialGradient(0, 0, m.radius * 0.4, 0, 0, m.radius * 2.15);
        g.addColorStop(0, m.isFinalIsotope ? 'rgba(52, 211, 153, 0.45)' : 'rgba(34, 211, 238, 0.45)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, m.radius * 2.15, 0, Math.PI * 2);
        ctx.fill();
      }

      const sphere = ctx.createRadialGradient(-m.radius * 0.32, -m.radius * 0.35, 1, 0, 0, m.radius);
      sphere.addColorStop(0, '#F8FAFC');
      sphere.addColorStop(0.45, baseColor);
      sphere.addColorStop(1, '#1E293B');
      ctx.fillStyle = sphere;
      ctx.beginPath();
      ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(m.angle);
      ctx.strokeStyle = 'rgba(11, 14, 19, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, m.radius * 0.62, 0, Math.PI * 1.15);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-m.radius * 0.42, 0);
      ctx.lineTo(m.radius * 0.42, 0);
      ctx.stroke();
      ctx.restore();

      if (m.polarity !== 'neutral') {
        ctx.fillStyle = '#0B0E13';
        ctx.font = '700 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(m.polarity === 'positive' ? '+' : '−', 0, 0.5);
      }

      ctx.strokeStyle = 'rgba(248, 250, 252, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, ps: ParticleSystem): void {
    const pool = ps.pool;
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.active) continue;
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawToasts(ctx: CanvasRenderingContext2D, toasts: FeedbackToast[]): void {
    const now = performance.now();
    for (const t of toasts) {
      if (t.x === undefined || t.y === undefined) continue;
      const age = now - t.createdAt;
      const frac = Math.min(1, age / t.durationMs);
      const alpha = frac < 0.15 ? frac / 0.15 : 1 - (frac - 0.15) / 0.85;
      const rise = frac * 26;
      const color =
        t.tone === 'success'
          ? '#34D399'
          : t.tone === 'warning'
            ? '#F59E0B'
            : t.tone === 'danger'
              ? '#F87171'
              : '#38BDF8';
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0B0E13';
      ctx.fillText(t.text, t.x + 1, t.y - rise + 1);
      ctx.fillStyle = color;
      ctx.fillText(t.text, t.x, t.y - rise);
      ctx.restore();
    }
  }
}
