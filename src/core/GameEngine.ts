import {
  BatteryConfig,
  FailureInfo,
  FeedbackToast,
  GameHUDSnapshot,
  LevelDef,
  LevelResult,
  MagneticStrengthLevel,
  PlayerSettings,
  RadiationShieldDef,
  ShieldSnapshot,
  StageConfig,
  Vec2,
} from '../types/game';
import { getLevelById } from '../levels/levelsData';
import { MicrometerBridge, REFERENCE_TEMP_C } from '../mechanics/Micrometer';
import { IsotopeEmitter } from '../mechanics/IsotopeDecay';
import { BatterySystem } from '../mechanics/BatterySystem';
import { ParticleSystem } from '../mechanics/ParticleSystem';
import {
  buildColliders,
  createMarbleFromLauncher,
  FIXED_DT,
  MarbleBody,
  resolveMarblePairCollisions,
  SegmentCollider,
  stepMarblePhysics,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../physics/PhysicsEngine';
import { Renderer } from './Renderer';
import { audioManager } from './AudioManager';
import { computeGrade, saveManager } from './SaveManager';

interface ShieldRuntime {
  def: RadiationShieldDef;
  active: boolean;
  remainingSec: number;
  cooldownSec: number;
}

export interface GameEngineHooks {
  onHUDUpdate: (snapshot: GameHUDSnapshot) => void;
  onLevelComplete: (result: LevelResult) => void;
  onLevelFail: (info: FailureInfo) => void;
}

const STRENGTH_ORDER: MagneticStrengthLevel[] = ['low', 'nominal', 'high'];

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer = new Renderer();
  private particles = new ParticleSystem(480);
  private hooks: GameEngineHooks;
  private settings: PlayerSettings;

  private rafId: number | null = null;
  private lastFrameMs = 0;
  private accumulator = 0;
  private lastHudPushMs = 0;
  private paused = false;
  private ended = false;

  private level: LevelDef = getLevelById(1);
  private stageIndex = 0;
  private checkpointStageIndex = 0;
  private levelAttempts = 1;
  private levelElapsedSec = 0;
  private stageElapsedSec = 0;
  private currentTempC = REFERENCE_TEMP_C;
  private timeRemainingSec: number | null = null;

  private bridges: MicrometerBridge[] = [];
  private selectedBridgeIndex = 0;
  private emitters: IsotopeEmitter[] = [];
  private shields: ShieldRuntime[] = [];
  private marbles: MarbleBody[] = [];
  private battery: BatterySystem;
  private polarity: 'positive' | 'negative' = 'positive';
  private magneticStrength: MagneticStrengthLevel = 'nominal';
  private gateLerp = 1;

  // Reusable collider buffer to avoid per-substep GC allocations
  private colliderBuffer: SegmentCollider[] = [];
  private stationCooldowns = new Map<string, number>();

  // Camera tracking & controlled shake
  private camOffsetX = 0;
  private camOffsetY = 0;
  private camZoom = 1;
  private shakeIntensity = 0;
  private shakeX = 0;
  private shakeY = 0;

  // Previous-attempt Ghost Replay trajectory map keyed by "levelId:stageIndex"
  private ghostTrails = new Map<string, Vec2[]>();
  private currentAttemptTrail: Vec2[] = [];

  private dashCooldown = 0;
  private readonly dashCooldownMax = 0.65;

  private accuracySamples: number[] = [];
  private efficiencySamples: number[] = [];

  private toasts: FeedbackToast[] = [];
  private nextToastId = 1;
  private activeBanner: { text: string; tone: 'success' | 'warning' | 'danger' | 'info'; expiresAt: number } | null =
    null;

  private stageTransitionTimer = 0;
  private stageTransitionLabel = '';
  private pendingNextStage = false;
  private prevBatteryALow = false;
  private prevBatteryBLow = false;

  private heldKeys = new Set<string>();
  private keyAdjustCooldown = 0;

  constructor(canvas: HTMLCanvasElement, hooks: GameEngineHooks, settings: PlayerSettings) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not acquire 2D canvas context');
    this.ctx = ctx;
    this.hooks = hooks;
    this.settings = settings;
    this.battery = new BatterySystem(this.level.battery);
  }

  public updateSettings(settings: PlayerSettings): void {
    this.settings = settings;
  }

  public startLevel(levelId: number, resetAttempts = true, startStageIndex = 0): void {
    this.level = getLevelById(levelId);
    if (resetAttempts) {
      this.levelAttempts = 1;
      this.checkpointStageIndex = startStageIndex;
      this.accuracySamples = [];
      this.efficiencySamples = [];
      this.levelElapsedSec = 0;
      this.timeRemainingSec = this.level.timeLimitSec;
    } else {
      this.levelAttempts += 1;
      if (this.timeRemainingSec !== null && this.timeRemainingSec < 35) {
        this.timeRemainingSec = Math.max(45, this.level.timeLimitSec ?? 60);
      }
    }
    saveManager.recordAttempt(levelId);
    this.loadStage(startStageIndex, false);
    this.paused = false;
    this.ended = false;
    this.pendingNextStage = false;
    this.startLoop();
    audioManager.startAmbience();
    this.pushHUD(true);
  }

  public restartLevel(fromCheckpoint = false): void {
    this.saveCurrentGhostTrail();
    const targetStage = fromCheckpoint ? this.checkpointStageIndex : 0;
    if (!fromCheckpoint) {
      this.checkpointStageIndex = 0;
      this.accuracySamples = [];
      this.efficiencySamples = [];
      this.levelElapsedSec = 0;
      this.timeRemainingSec = this.level.timeLimitSec;
    }
    this.startLevel(this.level.id, false, targetStage);
  }

  private getStageKey(): string {
    return `${this.level.id}:${this.stageIndex}`;
  }

  private saveCurrentGhostTrail(): void {
    if (this.currentAttemptTrail.length >= 6) {
      this.ghostTrails.set(this.getStageKey(), [...this.currentAttemptTrail]);
    }
  }

  private getCurrentStage(): StageConfig {
    return this.level.stages[this.stageIndex] ?? this.level.stages[0];
  }

  private loadStage(index: number, showTransition: boolean): void {
    this.stageIndex = index;
    const stage = this.getCurrentStage();
    this.stageElapsedSec = 0;
    this.currentTempC = stage.ambientTempC ?? REFERENCE_TEMP_C;
    this.bridges = stage.bridges.map((b) => new MicrometerBridge(b, this.currentTempC));
    this.selectedBridgeIndex = 0;
    this.emitters = (stage.emitters ?? []).map((e) => new IsotopeEmitter(e));
    this.shields = (stage.shields ?? []).map((def) => ({
      def,
      active: false,
      remainingSec: 0,
      cooldownSec: 0,
    }));
    this.marbles = stage.launchers.map((l) => createMarbleFromLauncher(l));
    this.polarity = stage.initialPolarity ?? 'positive';
    this.magneticStrength = 'nominal';
    this.gateLerp = this.polarity === 'positive' ? 1 : 0;
    this.dashCooldown = 0;
    this.stationCooldowns.clear();
    this.currentAttemptTrail = [];
    this.particles.clear();
    this.toasts = [];
    this.camOffsetX = 0;
    this.camOffsetY = 0;
    this.camZoom = 1;
    this.shakeIntensity = 0;
    this.prevBatteryALow = false;
    this.prevBatteryBLow = false;

    const mergedBattery: BatteryConfig = {
      ...this.level.battery,
      ...(stage.batteryOverride ?? {}),
    };
    this.battery.reset(mergedBattery);

    if (showTransition) {
      this.stageTransitionTimer = 1.45;
      this.stageTransitionLabel = stage.title.toUpperCase();
    } else {
      this.stageTransitionTimer = 0;
      this.stageTransitionLabel = '';
    }
  }

  private addCameraShake(amount: number): void {
    if (!this.settings.cameraShake || this.settings.reducedMotion) return;
    this.shakeIntensity = Math.min(9, Math.max(this.shakeIntensity, amount));
  }

  public setPaused(pause: boolean): void {
    this.paused = pause;
    if (pause) {
      this.heldKeys.clear();
      audioManager.updateMarbleRoll(0);
    } else {
      this.lastFrameMs = performance.now();
    }
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.heldKeys.clear();
    audioManager.updateMarbleRoll(0);
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(300, Math.floor(parent.clientWidth));
    const h = Math.max(200, Math.floor(parent.clientHeight));
    if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      this.canvas.style.width = `${w}px`;
      this.canvas.style.height = `${h}px`;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  // ---- Interactive Controls ----

  public selectMicrometer(index: number): void {
    if (index >= 0 && index < this.bridges.length) {
      this.selectedBridgeIndex = index;
      audioManager.playUIClick();
      this.pushHUD(true);
    }
  }

  public cycleMicrometer(): void {
    if (this.bridges.length <= 1) return;
    this.selectedBridgeIndex = (this.selectedBridgeIndex + 1) % this.bridges.length;
    audioManager.playUIClick();
    this.pushHUD(true);
  }

  public adjustSelectedMicrometer(deltaMm: number, mode: 'fine' | 'coarse' | 'drag' = 'fine'): void {
    if (this.paused || this.ended) return;
    const bridge = this.bridges[this.selectedBridgeIndex];
    if (!bridge || bridge.locked) return;

    const cost =
      mode === 'coarse'
        ? this.battery.config.costPerCoarseAdjust
        : mode === 'drag'
          ? Math.min(
              this.battery.config.costPerCoarseAdjust,
              Math.abs(deltaMm) * this.battery.config.costPerFineAdjust * 4
            )
          : this.battery.config.costPerFineAdjust;

    if (!this.battery.consumeA(cost)) {
      this.showBanner('Battery A depleted — pause, transfer [X], or use Capacitor [G]', 'warning', 2000);
      audioManager.playWarning('energy');
      this.pushHUD(true);
      return;
    }

    const prevSlip = bridge.ratchetSlipTimer;
    if (bridge.adjust(deltaMm)) {
      audioManager.playMicrometerTick(mode === 'coarse');
      this.pushHUD(true);
    } else if (bridge.ratchetSlipTimer > prevSlip) {
      audioManager.playRatchetSlip();
      this.pushHUD(true);
    }
  }

  public ratchetStepSelected(direction?: -1 | 1): void {
    if (this.paused || this.ended) return;
    const bridge = this.bridges[this.selectedBridgeIndex];
    if (!bridge || bridge.locked) return;
    if (!this.battery.consumeA(this.battery.config.costPerFineAdjust * 0.45)) {
      audioManager.playWarning('energy');
      this.showBanner('Battery A low — wait to recharge or transfer [X]', 'warning', 1600);
      return;
    }
    const res = bridge.ratchetMicroStep(direction);
    if (res.slipped) {
      audioManager.playRatchetSlip();
      this.showBanner('Ratchet stop clicked — exact zero error reached', 'success', 1300);
    } else if (res.moved) {
      audioManager.playMicrometerTick(false);
    }
    this.pushHUD(true);
  }

  public resetSelectedCalibration(): void {
    if (this.paused || this.ended) return;
    const bridge = this.bridges[this.selectedBridgeIndex];
    if (!bridge) return;
    if (bridge.locked) {
      this.showBanner(`${bridge.def.label} is already locked`, 'info', 1400);
      return;
    }
    bridge.reset();
    audioManager.playUIClick();
    this.showBanner(`${bridge.def.label} calibration reset`, 'info', 1400);
    this.pushHUD(true);
  }

  public confirmCalibration(): void {
    if (this.paused || this.ended) return;
    const bridge = this.bridges[this.selectedBridgeIndex];
    if (!bridge) return;

    if (bridge.locked) {
      const nextUnlocked = this.bridges.findIndex((b) => !b.locked);
      if (nextUnlocked !== -1) {
        this.selectedBridgeIndex = nextUnlocked;
        audioManager.playUIClick();
        this.pushHUD(true);
      } else {
        this.releaseNextMarble();
      }
      return;
    }

    if (!this.battery.consumeA(this.battery.config.costPerLockAttempt)) {
      this.showBanner('Insufficient Battery A to lock spindle', 'warning', 1800);
      audioManager.playWarning('energy');
      this.pushHUD(true);
      return;
    }

    const res = bridge.attemptLock();
    const ep = bridge.getTargetEndpoint();
    if (res.success) {
      this.accuracySamples.push(res.accuracyPct);
      audioManager.playCalibrationSuccess();
      audioManager.playBridgeActivate();
      this.addCameraShake(2.6);
      this.particles.emitBurst(ep.x, ep.y, 20, '#34D399', 45, 165, 2, 3.8, 0.55, 120);
      this.addToast(`LOCKED · ${res.accuracyPct.toFixed(1)}%`, 'success', ep.x, ep.y - 26, 1500);
      this.showBanner(`${bridge.def.label} locked (${res.accuracyPct.toFixed(1)}% accuracy)`, 'success', 2000);

      const nextUnlocked = this.bridges.findIndex((b) => !b.locked);
      if (nextUnlocked !== -1) {
        this.selectedBridgeIndex = nextUnlocked;
      }
    } else {
      audioManager.playCalibrationError();
      this.addCameraShake(3.2);
      const dir = res.errorMm < 0 ? 'SHORT' : 'OVER';
      const sign = res.errorMm > 0 ? '+' : '';
      this.particles.emitBurst(ep.x, ep.y, 10, '#F87171', 35, 110, 1.8, 3, 0.4, 150);
      this.addToast(`${dir} (${sign}${res.errorMm.toFixed(2)} mm)`, 'danger', ep.x, ep.y - 26, 1400);
      this.showBanner(
        `Effective span off by ${sign}${res.errorMm.toFixed(2)} mm (tolerance ±${bridge.def.toleranceMm.toFixed(2)} mm)`,
        'danger',
        2200
      );
    }
    this.pushHUD(true);
  }

  public releaseMarble(slotIndex?: number): void {
    if (this.paused || this.ended) return;
    const stage = this.getCurrentStage();
    const targetMarble =
      slotIndex !== undefined
        ? this.marbles.find((m) => m.slotIndex === slotIndex && m.status === 'READY')
        : this.marbles.find((m) => m.status === 'READY');

    if (!targetMarble) return;
    const launcher = stage.launchers.find((l) => l.id === targetMarble.id);
    if (!launcher) return;

    targetMarble.status = 'ROLLING';
    targetMarble.vx = launcher.initialVx;
    targetMarble.vy = launcher.initialVy;
    targetMarble.trail = [{ x: targetMarble.x, y: targetMarble.y }];
    audioManager.playMarbleRelease();
    this.addCameraShake(1.4);
    this.particles.emitBurst(launcher.x + 8, launcher.y, 10, '#CBD5E1', 30, 95, 1.5, 2.8, 0.35, 40);

    const anyUnlocked = this.bridges.some((b) => !b.locked);
    if (anyUnlocked) {
      this.showBanner('Warning: Released with uncalibrated bridge!', 'warning', 1800);
    }
    this.pushHUD(true);
  }

  public releaseNextMarble(): void {
    this.releaseMarble(undefined);
  }

  public releaseAllMarbles(): void {
    if (this.paused || this.ended) return;
    for (const m of this.marbles) {
      if (m.status === 'READY') {
        this.releaseMarble(m.slotIndex);
      }
    }
  }

  public togglePolarity(): void {
    if (this.paused || this.ended) return;
    const stage = this.getCurrentStage();
    if (!stage.polarityEnabled) return;
    if (!this.battery.consumeA(this.battery.config.costPerPolaritySwitch)) {
      this.showBanner('Insufficient Battery A to switch polarity', 'warning', 1600);
      audioManager.playWarning('energy');
      return;
    }
    this.polarity = this.polarity === 'positive' ? 'negative' : 'positive';
    const isPos = this.polarity === 'positive';
    audioManager.playPolaritySwitch(isPos);
    this.addCameraShake(1.6);
    for (const g of stage.polarityGates ?? []) {
      this.particles.emitBurst(g.x1, g.y1, 14, isPos ? '#F59E0B' : '#22D3EE', 40, 130, 1.8, 3.2, 0.4, 20);
    }
    this.showBanner(
      isPos ? 'Magnetic polarity set to POSITIVE (+)' : 'Magnetic polarity set to NEGATIVE (−)',
      'info',
      1500
    );
    this.pushHUD(true);
  }

  public cycleMagneticStrength(): void {
    if (this.paused || this.ended) return;
    const stage = this.getCurrentStage();
    if (!stage.magneticStrengthEnabled) return;
    const idx = STRENGTH_ORDER.indexOf(this.magneticStrength);
    this.magneticStrength = STRENGTH_ORDER[(idx + 1) % STRENGTH_ORDER.length];
    audioManager.playUIClick();
    const label =
      this.magneticStrength === 'low'
        ? 'LOW (0.7×)'
        : this.magneticStrength === 'high'
          ? 'HIGH (1.4×)'
          : 'NOMINAL (1.0×)';
    this.showBanner(`Magnetic coil field set to ${label}`, 'info', 1400);
    this.pushHUD(true);
  }

  public toggleShield(index = 0): void {
    if (this.paused || this.ended) return;
    const sh = this.shields[index];
    if (!sh) return;

    if (sh.active) {
      sh.active = false;
      sh.cooldownSec = Math.max(1.5, sh.def.cooldownSec * 0.45);
      audioManager.playShieldToggle(false);
      this.showBanner(`${sh.def.label} retracted`, 'info', 1200);
      this.pushHUD(true);
      return;
    }

    if (sh.cooldownSec > 0) {
      this.showBanner(`${sh.def.label} cooling (${sh.cooldownSec.toFixed(1)}s)`, 'warning', 1400);
      return;
    }

    if (!this.battery.consumeA(sh.def.deployCostA)) {
      audioManager.playWarning('energy');
      this.showBanner(`Need ${sh.def.deployCostA}% Battery A to deploy ${sh.def.label}`, 'warning', 1600);
      return;
    }

    sh.active = true;
    sh.remainingSec = sh.def.maxDurationSec;
    audioManager.playShieldToggle(true);
    this.addCameraShake(2.0);
    this.particles.emitBurst(sh.def.x, sh.def.y, 12, '#22D3EE', 30, 110, 1.5, 2.8, 0.35, 30);
    this.addToast('SHIELD DEPLOYED', 'info', sh.def.x, sh.def.y - 16, 1100);
    this.pushHUD(true);
  }

  public transferEnergy(from: 'A' | 'B' = 'B'): void {
    if (this.paused || this.ended) return;
    if (!this.battery.config.transferEnabled) return;
    if (this.battery.transfer(from, 18)) {
      audioManager.playEnergyStation();
      this.showBanner(
        from === 'B' ? 'Transferred 18% Battery B → A (85% eff.)' : 'Transferred 18% Battery A → B (85% eff.)',
        'info',
        1500
      );
      this.pushHUD(true);
    } else {
      this.showBanner(`Cannot transfer from Battery ${from} right now`, 'warning', 1400);
    }
  }

  public triggerEmergencyRecovery(): void {
    if (this.paused || this.ended) return;
    const res = this.battery.triggerEmergencyRecovery();
    if (res.ok) {
      audioManager.playEmergencyRecovery();
      this.addCameraShake(2.4);
      this.showBanner(
        `Emergency Capacitor discharged (+28% Bat A · ${this.battery.emergencyChargesLeft} left)`,
        'success',
        2000
      );
      this.pushHUD(true);
    } else if (res.reason) {
      this.showBanner(res.reason, 'warning', 1500);
    }
  }

  public triggerDash(): void {
    if (this.paused || this.ended) return;
    if (!this.battery.config.dashEnabled) return;
    if (this.dashCooldown > 0) return;

    const rolling = this.marbles.filter((m) => m.status === 'ROLLING');
    if (rolling.length === 0) {
      this.showBanner('Release a marble before engaging high-speed dash', 'info', 1400);
      return;
    }

    if (!this.battery.consumeB(this.battery.config.costPerDash)) {
      this.showBanner('Battery B too low for high-speed dash', 'warning', 1600);
      audioManager.playWarning('energy');
      return;
    }

    this.dashCooldown = this.dashCooldownMax;
    audioManager.playDash();
    this.addCameraShake(3.2);
    for (const m of rolling) {
      const dir = m.vx >= -5 ? 1 : -1;
      m.vx = dir * Math.min(545, Math.abs(m.vx) + 185);
      m.dashTimer = 0.45;
      this.particles.emitBurst(m.x - dir * 10, m.y, 18, '#22D3EE', 50, 175, 1.8, 3.6, 0.42, 30);
      this.addToast('SURGE', 'info', m.x, m.y - 24, 900);
    }
    this.pushHUD(true);
  }

  public handleCanvasClick(clientX: number, clientY: number): void {
    if (this.paused || this.ended) return;
    const rect = this.canvas.getBoundingClientRect();
    const pt = Renderer.clientToWorld(clientX, clientY, rect, this.camOffsetX, this.camOffsetY, this.camZoom);
    const stage = this.getCurrentStage();

    // 1. Click a deployable lead radiation shield shutter
    for (let i = 0; i < this.shields.length; i++) {
      const sh = this.shields[i].def;
      if (Math.abs(pt.x - sh.x) <= sh.width * 0.7 + 16 && Math.abs(pt.y - sh.y) <= 24) {
        this.toggleShield(i);
        return;
      }
    }

    // 2. Click polarity gate pivot
    if (stage.polarityEnabled && stage.polarityGates) {
      for (const g of stage.polarityGates) {
        if (Math.hypot(pt.x - g.x1, pt.y - g.y1) <= 32) {
          this.togglePolarity();
          return;
        }
      }
    }

    // 3. Click READY marble/launcher
    for (const m of this.marbles) {
      if (m.status === 'READY' && Math.hypot(pt.x - m.x, pt.y - m.y) <= 28) {
        this.releaseMarble(m.slotIndex);
        return;
      }
    }

    // 4. Click bridge to select its micrometer
    for (let i = 0; i < this.bridges.length; i++) {
      const b = this.bridges[i];
      const ep = b.getEndpoints();
      const target = b.getTargetEndpoint();
      const midX = (ep.x1 + target.x) * 0.5;
      const midY = (ep.y1 + target.y) * 0.5;
      if (Math.hypot(pt.x - midX, pt.y - midY) <= 75 || Math.hypot(pt.x - ep.x1, pt.y - ep.y1) <= 36) {
        this.selectMicrometer(i);
        return;
      }
    }
  }

  public handleKeyDown(e: KeyboardEvent): void {
    if (this.paused || this.ended) return;
    const key = e.key.toLowerCase();

    if (['a', 'd', 'q', 'e', 'arrowleft', 'arrowright'].includes(key)) {
      e.preventDefault();
      if (!this.heldKeys.has(key)) {
        this.heldKeys.add(key);
        this.applyKeyStep(key);
        this.keyAdjustCooldown = 0.16;
      }
      return;
    }

    if (key === 'z') {
      e.preventDefault();
      this.ratchetStepSelected(-1);
    } else if (key === 'c') {
      e.preventDefault();
      this.ratchetStepSelected(1);
    } else if (e.code === 'Space') {
      e.preventDefault();
      this.confirmCalibration();
    } else if (key === 'enter') {
      e.preventDefault();
      this.releaseNextMarble();
    } else if (key === 'shift') {
      e.preventDefault();
      this.triggerDash();
    } else if (key === 'f') {
      e.preventDefault();
      this.togglePolarity();
    } else if (key === 'v') {
      e.preventDefault();
      this.cycleMagneticStrength();
    } else if (key === 'h') {
      e.preventDefault();
      this.toggleShield(0);
    } else if (key === 'x') {
      e.preventDefault();
      this.transferEnergy(this.battery.batteryA <= this.battery.batteryB ? 'B' : 'A');
    } else if (key === 'g') {
      e.preventDefault();
      this.triggerEmergencyRecovery();
    } else if (key === 'tab') {
      e.preventDefault();
      this.cycleMicrometer();
    } else if (key === '1' && this.bridges.length >= 1) {
      this.selectMicrometer(0);
    } else if (key === '2' && this.bridges.length >= 2) {
      this.selectMicrometer(1);
    } else if (key === 'r') {
      e.preventDefault();
      if (e.shiftKey) {
        this.resetSelectedCalibration();
      } else {
        this.restartLevel(this.checkpointStageIndex > 0);
      }
    }
  }

  public handleKeyUp(e: KeyboardEvent): void {
    this.heldKeys.delete(e.key.toLowerCase());
  }

  private applyKeyStep(key: string): void {
    if (key === 'a' || key === 'arrowleft') this.adjustSelectedMicrometer(-0.05, 'fine');
    else if (key === 'd' || key === 'arrowright') this.adjustSelectedMicrometer(0.05, 'fine');
    else if (key === 'q') this.adjustSelectedMicrometer(-0.5, 'coarse');
    else if (key === 'e') this.adjustSelectedMicrometer(0.5, 'coarse');
  }

  // ---- Main Loop ----

  private startLoop(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.lastFrameMs = performance.now();
    this.accumulator = 0;
    const tick = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0, (now - this.lastFrameMs) / 1000));
      this.lastFrameMs = now;

      this.resize();

      if (!this.paused && !this.ended) {
        this.update(rawDt, now);
      }
      this.render();

      if (now - this.lastHudPushMs >= 65) {
        this.pushHUD(false);
        this.lastHudPushMs = now;
      }

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private update(dt: number, nowMs: number): void {
    if (this.heldKeys.size > 0) {
      this.keyAdjustCooldown -= dt;
      if (this.keyAdjustCooldown <= 0) {
        for (const k of this.heldKeys) {
          this.applyKeyStep(k);
        }
        this.keyAdjustCooldown = 0.045;
      }
    }

    if (this.stageTransitionTimer > 0) {
      this.stageTransitionTimer = Math.max(0, this.stageTransitionTimer - dt);
    }

    this.levelElapsedSec += dt;
    this.stageElapsedSec += dt;

    const stage = this.getCurrentStage();
    const baseTemp = stage.ambientTempC ?? REFERENCE_TEMP_C;
    const drift = stage.tempDriftAmpC ? Math.sin(this.stageElapsedSec * 0.25) * stage.tempDriftAmpC : 0;
    this.currentTempC = Math.round((baseTemp + drift) * 10) / 10;

    if (this.timeRemainingSec !== null && !this.pendingNextStage) {
      this.timeRemainingSec = Math.max(0, this.timeRemainingSec - dt);
      if (this.timeRemainingSec <= 0) {
        this.triggerFailure(
          'Containment Timeout',
          'The experiment countdown expired before all isotope marbles were secured.'
        );
        return;
      }
    }

    if (this.dashCooldown > 0) {
      this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    }

    // Decay energy station cooldowns
    for (const [key, val] of this.stationCooldowns.entries()) {
      if (val <= dt) this.stationCooldowns.delete(key);
      else this.stationCooldowns.set(key, val - dt);
    }

    // Update deployable radiation shields & clip emitter beams
    for (const em of this.emitters) {
      em.setShieldClipY(null);
    }
    for (const sh of this.shields) {
      if (sh.active) {
        sh.remainingSec -= dt;
        const drained = this.battery.consumeA(sh.def.drainAPerSec * dt);
        if (sh.remainingSec <= 0 || !drained) {
          sh.active = false;
          sh.remainingSec = 0;
          sh.cooldownSec = sh.def.cooldownSec;
          audioManager.playShieldToggle(false);
          this.showBanner(`${sh.def.label} retracted to cool`, 'info', 1300);
        } else {
          const em = this.emitters.find((e) => e.def.id === sh.def.emitterId);
          if (em) {
            em.setShieldClipY(sh.def.y);
            if (em.isHazardous() && Math.random() < 0.35) {
              this.particles.emitStreamMote(
                sh.def.x + (Math.random() - 0.5) * sh.def.width * 0.7,
                sh.def.y - 6,
                (Math.random() - 0.5) * 90,
                -35 - Math.random() * 45,
                '#6EE7B7',
                1.8,
                0.28
              );
            }
          }
        }
      } else if (sh.cooldownSec > 0) {
        sh.cooldownSec = Math.max(0, sh.cooldownSec - dt);
      }
    }

    this.battery.update(dt);
    const aLow = this.battery.isALow();
    const bLow = this.battery.isBLow();
    if ((aLow && !this.prevBatteryALow) || (bLow && !this.prevBatteryBLow)) {
      audioManager.playWarning('energy');
      this.showBanner(
        aLow ? 'Battery A low — transfer [X] or Capacitor [G]' : 'Battery B critically low',
        'warning',
        1800
      );
    }
    this.prevBatteryALow = aLow;
    this.prevBatteryBLow = bLow;

    const targetLerp = this.polarity === 'positive' ? 1 : 0;
    this.gateLerp += (targetLerp - this.gateLerp) * Math.min(1, dt * 14);

    for (const b of this.bridges) {
      b.setTemperature(this.currentTempC);
      b.update(dt, this.stageElapsedSec);
    }
    for (const em of this.emitters) {
      em.update(this.stageElapsedSec);
      if (em.isHazardous() && Math.random() < em.intensity * 0.4) {
        const end = em.getActiveEnd();
        const rx = em.def.x + (Math.random() - 0.5) * em.def.beamWidth * 0.65;
        const ry = em.def.y + Math.random() * Math.max(10, (end.y - em.def.y) * 0.35);
        this.particles.emitStreamMote(rx, ry, (Math.random() - 0.5) * 14, 140 + Math.random() * 110, '#6EE7B7', 2, 0.45);
      }
    }

    // Fixed-timestep CCD physics loop
    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < 8 && !this.ended && !this.pendingNextStage) {
      const colliders = buildColliders(
        stage.platforms,
        this.bridges,
        stage.movingPlatforms ?? [],
        stage.polarityGates ?? [],
        this.polarity,
        this.gateLerp,
        this.stageElapsedSec,
        this.colliderBuffer
      );

      for (let i = 0; i < this.marbles.length; i++) {
        const m = this.marbles[i];
        if (m.status !== 'ROLLING') continue;
        stepMarblePhysics(
          m,
          FIXED_DT,
          colliders,
          this.emitters,
          stage.chambers,
          stage.dashPads ?? [],
          {
            onBounce: (mb, speed) => {
              audioManager.playMarbleBounce(Math.min(1, speed / 340));
              if (speed > 180) this.addCameraShake(Math.min(2.5, speed / 140));
              this.particles.emitBurst(mb.x, mb.y + mb.radius * 0.7, 5, '#94A3B8', 25, 75, 1.2, 2.2, 0.28, 180);
            },
            onCapture: (mb, ch) => {
              audioManager.playChamberCapture();
              this.addCameraShake(2.8);
              this.battery.refundReward(12, 25);
              this.particles.emitBurst(ch.x, ch.y, 28, '#34D399', 55, 205, 2, 4.2, 0.75, 60);
              this.addToast('CAPTURED', 'success', ch.x, ch.y - ch.radius - 12, 1400);
              this.checkStageComplete();
            },
            onWrongPolarityChamber: (mb, ch) => {
              this.addCameraShake(6.5);
              this.particles.emitBurst(mb.x, mb.y, 24, '#F87171', 60, 195, 2, 4, 0.65, 100);
              this.triggerFailure(
                'Magnetic Polarity Mismatch',
                `${mb.label} entered ${ch.label}. Switch magnetic polarity [F] before releasing opposing ions.`
              );
            },
            onHazardHit: (mb, reason) => {
              this.addCameraShake(7.0);
              this.particles.emitBurst(
                mb.x,
                Math.min(585, mb.y),
                26,
                reason === 'radiation' ? '#34D399' : '#F87171',
                60,
                205,
                2,
                4,
                0.65,
                110
              );
              if (reason === 'radiation') {
                this.triggerFailure(
                  'Isotope Radiation Strike',
                  `${mb.label} crossed an active radioactive beam. Wait for the SAFE exponential decay window or deploy a Lead Shield [H].`
                );
              } else if (reason === 'hazard') {
                this.triggerFailure(
                  'Containment Hazard Impact',
                  `${mb.label} collided with a thermal grid or oscillating containment piston.`
                );
              } else {
                this.triggerFailure(
                  'Marble Lost in Chasm',
                  `${mb.label} dropped off the track. Ensure every bridge is calibrated & locked within tolerance (accounting for thermal ΔT) and synced with moving decks.`
                );
              }
            },
            onDashPad: (mb) => {
              audioManager.playDash();
              this.addCameraShake(1.8);
              this.particles.emitBurst(mb.x, mb.y, 12, '#22D3EE', 40, 130, 1.6, 3, 0.35, 20);
            },
            onEnergyStation: (_mb, st) => {
              this.battery.refundReward(st.rechargeA, st.rechargeB);
              audioManager.playEnergyStation();
              this.particles.emitBurst(st.x, st.y, 14, '#67E8F9', 35, 125, 1.6, 3.0, 0.4, 20);
              this.addToast(`+${st.rechargeA}% A / +${st.rechargeB}% B`, 'info', st.x, st.y - 24, 1200);
            },
          },
          {
            magneticZones: stage.magneticZones,
            polarity: this.polarity,
            magneticStrength: this.magneticStrength,
            energyStations: stage.energyStations,
            stationCooldowns: this.stationCooldowns,
          }
        );
      }

      // Realistic marble-to-marble elastic momentum transfer
      resolveMarblePairCollisions(this.marbles, (a, b, relSpeed) => {
        audioManager.playMarbleBounce(Math.min(1, relSpeed / 260));
        this.particles.emitBurst((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, 6, '#E2E8F0', 30, 90, 1.4, 2.4, 0.25, 80);
      });

      this.accumulator -= FIXED_DT;
      steps += 1;
    }

    // Record primary rolling marble into ghost trail & compute subtle camera tracking
    const activeMarble = this.marbles.find((m) => m.status === 'ROLLING');
    if (activeMarble) {
      const last = this.currentAttemptTrail[this.currentAttemptTrail.length - 1];
      if (!last || Math.hypot(activeMarble.x - last.x, activeMarble.y - last.y) > 18) {
        this.currentAttemptTrail.push({ x: activeMarble.x, y: activeMarble.y });
        if (this.currentAttemptTrail.length > 220) this.currentAttemptTrail.shift();
      }
    }

    if (this.settings.cameraTracking && !this.settings.reducedMotion && activeMarble) {
      const targetX = Math.max(-28, Math.min(28, (activeMarble.x - WORLD_WIDTH * 0.5) * 0.055));
      const targetY = Math.max(-14, Math.min(14, (activeMarble.y - WORLD_HEIGHT * 0.5) * 0.045));
      const lerp = Math.min(1, dt * 3.5);
      this.camOffsetX += (targetX - this.camOffsetX) * lerp;
      this.camOffsetY += (targetY - this.camOffsetY) * lerp;
      this.camZoom += (1.028 - this.camZoom) * lerp;
    } else {
      const lerp = Math.min(1, dt * 4.5);
      this.camOffsetX += (0 - this.camOffsetX) * lerp;
      this.camOffsetY += (0 - this.camOffsetY) * lerp;
      this.camZoom += (1.0 - this.camZoom) * lerp;
    }

    // Damped camera shake
    if (this.shakeIntensity > 0.05) {
      this.shakeX = (Math.random() - 0.5) * 2 * this.shakeIntensity;
      this.shakeY = (Math.random() - 0.5) * 2 * this.shakeIntensity;
      this.shakeIntensity *= Math.pow(0.001, dt);
    } else {
      this.shakeIntensity = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }

    // Rolling audio resonance
    let maxRollSpeed = 0;
    for (const m of this.marbles) {
      if (m.status === 'ROLLING' && m.grounded) {
        maxRollSpeed = Math.max(maxRollSpeed, Math.hypot(m.vx, m.vy));
      }
    }
    audioManager.updateMarbleRoll(maxRollSpeed / 360);

    this.particles.update(dt);
    this.toasts = this.toasts.filter((t) => nowMs - t.createdAt < t.durationMs);
    if (this.activeBanner && nowMs > this.activeBanner.expiresAt) {
      this.activeBanner = null;
    }
  }

  private checkStageComplete(): void {
    const allCaptured = this.marbles.every((m) => m.status === 'CAPTURED');
    if (!allCaptured || this.pendingNextStage || this.ended) return;

    this.saveCurrentGhostTrail();
    this.efficiencySamples.push(this.battery.getEfficiencyPct());

    if (this.stageIndex + 1 < this.level.stages.length) {
      this.pendingNextStage = true;
      const nextIdx = this.stageIndex + 1;
      this.checkpointStageIndex = nextIdx;
      audioManager.playLevelComplete();
      this.showBanner(`Stage ${this.stageIndex + 1} stabilized — advancing to Stage ${nextIdx + 1}`, 'success', 2000);
      this.pushHUD(true);
      window.setTimeout(() => {
        if (this.ended) return;
        this.pendingNextStage = false;
        this.loadStage(nextIdx, true);
        this.pushHUD(true);
      }, 950);
      return;
    }

    this.ended = true;
    audioManager.updateMarbleRoll(0);
    const isFinalLevel = this.level.id === 7;
    if (isFinalLevel) {
      audioManager.playFinalVictoryFanfare();
    } else {
      audioManager.playLevelComplete();
    }

    const avgAcc =
      this.accuracySamples.length > 0
        ? Math.round((this.accuracySamples.reduce((a, b) => a + b, 0) / this.accuracySamples.length) * 10) / 10
        : 95;
    const avgEff =
      this.efficiencySamples.length > 0
        ? Math.round((this.efficiencySamples.reduce((a, b) => a + b, 0) / this.efficiencySamples.length) * 10) / 10
        : this.battery.getEfficiencyPct();

    const timeBonus = Math.max(0, Math.round(450 - this.levelElapsedSec * (isFinalLevel ? 0.75 : 2.1)));
    const attemptPenalty = Math.min(250, (this.levelAttempts - 1) * 45);
    const score = Math.max(250, Math.round(avgAcc * 6.5 + avgEff * 3.5 + timeBonus - attemptPenalty));
    const grade = computeGrade(score, avgAcc, avgEff);

    const savedResult = saveManager.recordLevelCompletion({
      levelId: this.level.id,
      levelName: this.level.name,
      timeSec: Math.round(this.levelElapsedSec * 10) / 10,
      attempts: this.levelAttempts,
      accuracyPct: avgAcc,
      energyEfficiencyPct: avgEff,
      score,
      grade,
      isFinalLevel,
    });

    this.pushHUD(true);
    this.hooks.onLevelComplete(savedResult);
  }

  private triggerFailure(reasonTitle: string, reasonDetail: string): void {
    if (this.ended) return;
    this.saveCurrentGhostTrail();
    this.ended = true;
    audioManager.updateMarbleRoll(0);
    audioManager.playFailure();
    this.pushHUD(true);
    this.hooks.onLevelFail({
      levelId: this.level.id,
      levelName: this.level.name,
      reasonTitle,
      reasonDetail,
      canResumeCheckpoint: this.checkpointStageIndex > 0,
      checkpointStageNumber: this.checkpointStageIndex + 1,
    });
  }

  private getShieldSnapshots(): ShieldSnapshot[] {
    return this.shields.map((s) => ({
      id: s.def.id,
      label: s.def.label,
      active: s.active,
      remainingSec: Math.round(s.remainingSec * 10) / 10,
      maxDurationSec: s.def.maxDurationSec,
      cooldownSec: Math.round(s.cooldownSec * 10) / 10,
    }));
  }

  private render(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const stage = this.getCurrentStage();
    this.renderer.draw(this.ctx, parent.clientWidth, parent.clientHeight, {
      theme: this.level.theme,
      elapsedSec: this.stageElapsedSec,
      ambientTempC: this.currentTempC,
      emergencyProtocol: Boolean(stage.emergencyProtocol),
      platforms: stage.platforms,
      bridges: this.bridges,
      selectedBridgeIndex: this.selectedBridgeIndex,
      movingPlatforms: stage.movingPlatforms ?? [],
      gears: stage.gears ?? [],
      emitters: this.emitters,
      shields: stage.shields ?? [],
      shieldStates: this.getShieldSnapshots(),
      energyStations: stage.energyStations ?? [],
      magneticZones: stage.magneticZones ?? [],
      magneticStrength: this.magneticStrength,
      polarityGates: stage.polarityGates ?? [],
      dashPads: stage.dashPads ?? [],
      launchers: stage.launchers,
      chambers: stage.chambers,
      marbles: this.marbles,
      particles: this.particles,
      polarity: this.polarity,
      gateLerp: this.gateLerp,
      toasts: this.toasts,
      showTrajectoryGuides: this.settings.showTrajectoryGuides,
      reducedMotion: this.settings.reducedMotion,
      stageTransitionAlpha: this.stageTransitionTimer > 0 ? Math.min(1, this.stageTransitionTimer / 0.55) : 0,
      stageTransitionLabel: this.stageTransitionLabel,
      camOffsetX: this.camOffsetX,
      camOffsetY: this.camOffsetY,
      camZoom: this.camZoom,
      shakeX: this.shakeX,
      shakeY: this.shakeY,
      ghostTrail: this.ghostTrails.get(this.getStageKey()) ?? [],
      showGhostReplay: this.settings.showGhostReplay,
    });
  }

  private addToast(
    text: string,
    tone: 'success' | 'warning' | 'danger' | 'info',
    x: number,
    y: number,
    durationMs = 1300
  ): void {
    this.toasts.push({
      id: this.nextToastId++,
      text,
      tone,
      x,
      y,
      createdAt: performance.now(),
      durationMs,
    });
  }

  private showBanner(text: string, tone: 'success' | 'warning' | 'danger' | 'info', durationMs = 1800): void {
    this.activeBanner = {
      text,
      tone,
      expiresAt: performance.now() + durationMs,
    };
  }

  private pushHUD(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastHudPushMs < 55) return;
    const stage = this.getCurrentStage();
    const avgAcc =
      this.accuracySamples.length > 0
        ? Math.round((this.accuracySamples.reduce((a, b) => a + b, 0) / this.accuracySamples.length) * 10) / 10
        : this.bridges.length > 0
          ? Math.round(
              (this.bridges.reduce((acc, b) => acc + b.computeLiveAccuracy(), 0) / this.bridges.length) * 10
            ) / 10
          : 100;

    this.hooks.onHUDUpdate({
      levelId: this.level.id,
      levelCode: this.level.code,
      levelName: this.level.name,
      stageIndex: this.stageIndex,
      stageCount: this.level.stages.length,
      stageTitle: stage.title,
      objective: stage.objective,
      tip: stage.tip ?? '',
      ambientTempC: this.currentTempC,
      emergencyProtocol: Boolean(stage.emergencyProtocol),
      elapsedSec: Math.round(this.levelElapsedSec * 10) / 10,
      timeRemainingSec: this.timeRemainingSec !== null ? Math.ceil(this.timeRemainingSec) : null,
      attempts: this.levelAttempts,
      micrometers: this.bridges.map((b) => b.toSnapshot()),
      selectedMicrometerIndex: this.selectedBridgeIndex,
      emitters: this.emitters.map((e) => e.toSnapshot()),
      shields: this.getShieldSnapshots(),
      marbles: this.marbles.map((m) => ({
        id: m.id,
        label: m.label,
        polarity: m.polarity,
        status: m.status,
        slotIndex: m.slotIndex,
        isFinalIsotope: m.isFinalIsotope,
      })),
      deliveredCount: this.marbles.filter((m) => m.status === 'CAPTURED').length,
      totalMarbles: this.marbles.length,
      allBridgesLocked: this.bridges.every((b) => b.locked),
      batteryA: Math.round(this.battery.batteryA),
      batteryB: Math.round(this.battery.batteryB),
      batteryALow: this.battery.isALow(),
      batteryBLow: this.battery.isBLow(),
      batteryEnabled: this.battery.config.enabled,
      dashEnabled: this.battery.config.dashEnabled,
      transferEnabled: Boolean(this.battery.config.transferEnabled),
      emergencyChargesLeft: this.battery.emergencyChargesLeft,
      emergencyCooldownSec: Math.round(this.battery.emergencyCooldownSec * 10) / 10,
      dashCooldownRatio: this.dashCooldown / this.dashCooldownMax,
      polarityEnabled: Boolean(stage.polarityEnabled),
      polarity: this.polarity,
      magneticStrengthEnabled: Boolean(stage.magneticStrengthEnabled),
      magneticStrength: this.magneticStrength,
      avgCalibrationAccuracy: avgAcc,
      energyEfficiency: this.battery.getEfficiencyPct(),
      activeBanner: this.activeBanner ? { text: this.activeBanner.text, tone: this.activeBanner.tone } : null,
      checkpointStageIndex: this.checkpointStageIndex,
      hasGhostReplay: (this.ghostTrails.get(this.getStageKey())?.length ?? 0) >= 6,
    });
  }
}
