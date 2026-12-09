import { BridgeDef, BridgeMaterial, MicrometerSnapshot } from '../types/game';

/** Standard metric micrometer pitch: 0.50 mm spindle advance per full thimble revolution */
export const MICROMETER_PITCH_MM = 0.5;
/** Reference calibration laboratory temperature (°C) where thermal expansion ΔL = 0 */
export const REFERENCE_TEMP_C = 20.0;

/**
 * Scaled linear thermal expansion coefficients (mm / (mm · °C)) by bridge alloy.
 * Real physics form ΔL = L₀ · α · ΔT, scaled so 20–46 °C laboratory shifts produce
 * readable 0.08–0.90 mm calibration offsets that players actively compensate for.
 */
export const DEFAULT_THERMAL_ALPHA: Record<BridgeMaterial, number> = {
  titanium: 0.0012,
  tungsten: 0.0009,
  magnetic: 0.0014,
  quantum: 0.0011,
  core: 0.0015,
};

export class MicrometerBridge {
  public readonly def: BridgeDef;
  /** Mechanical screw spindle setting (sleeve + thimble reading) in mm */
  public valueMm: number;
  /** Current chamber temperature in °C */
  public temperatureC = REFERENCE_TEMP_C;
  public displayLengthPx: number;
  public locked = false;
  public lockedAccuracyPct = 0;
  public lockedEffectiveMm = 0;
  public lastAttemptFailed = false;
  public failFlashTimer = 0;
  public lockAnimProgress = 0;
  public ratchetSlipTimer = 0;
  public currentOffsetX = 0;
  public currentOffsetY = 0;

  constructor(def: BridgeDef, initialTempC = REFERENCE_TEMP_C) {
    this.def = def;
    this.temperatureC = initialTempC;
    this.valueMm = this.clampMm(def.initialMm);
    this.displayLengthPx = this.computeLengthPx(this.getEffectiveMm());
  }

  public clampMm(mm: number): number {
    const rounded = Math.round(mm * 100) / 100;
    return Math.min(this.def.maxMm, Math.max(this.def.minMm, rounded));
  }

  public setTemperature(tempC: number): void {
    this.temperatureC = Math.round(tempC * 10) / 10;
  }

  /**
   * Computes thermal bridge expansion ΔL = L_target · α · (T - 20°C) in mm.
   * Zero at standard 20.0 °C laboratory reference temperature.
   */
  public getThermalOffsetMm(): number {
    const deltaT = this.temperatureC - REFERENCE_TEMP_C;
    if (Math.abs(deltaT) < 0.05) return 0;
    const alpha = this.def.thermalAlphaPerC ?? DEFAULT_THERMAL_ALPHA[this.def.material];
    return Math.round(this.def.targetMm * alpha * deltaT * 100) / 100;
  }

  /** Effective physical bridge reading including thermal expansion */
  public getEffectiveMm(): number {
    if (this.locked) return this.lockedEffectiveMm;
    return Math.round((this.valueMm + this.getThermalOffsetMm()) * 100) / 100;
  }

  /** Ideal mechanical spindle setting needed to cancel current thermal expansion */
  public getCompensatedMechanicalTargetMm(): number {
    return this.clampMm(this.def.targetMm - this.getThermalOffsetMm());
  }

  /** Main sleeve scale reading (multiples of 0.50 mm pitch) */
  public getMainScaleMm(): number {
    return Math.floor(this.valueMm / MICROMETER_PITCH_MM + 1e-9) * MICROMETER_PITCH_MM;
  }

  /** Thimble drum fine reading (0.00 .. 0.49 mm in 0.01 mm divisions) */
  public getThimbleScaleMm(): number {
    const rem = this.valueMm - this.getMainScaleMm();
    return Math.max(0, Math.round(rem * 100) / 100);
  }

  /**
   * Consistent linear mathematical mapping between effective reading (mm),
   * spindle displacement ratio (0..1), and dynamic bridge extension (px).
   */
  public computeLengthPx(mm: number): number {
    const spanMm = this.def.maxMm - this.def.minMm;
    const ratio = spanMm > 0 ? (mm - this.def.minMm) / spanMm : 0;
    return this.def.minLengthPx + ratio * (this.def.maxLengthPx - this.def.minLengthPx);
  }

  public getTargetLengthPx(): number {
    return this.computeLengthPx(this.def.targetMm);
  }

  /** Signed calibration error (effectiveMm - targetMm) */
  public getErrorMm(): number {
    return Math.round((this.getEffectiveMm() - this.def.targetMm) * 100) / 100;
  }

  public getThimbleAngleRad(): number {
    return (this.valueMm / MICROMETER_PITCH_MM) * Math.PI * 2;
  }

  public getSpindleRatio(): number {
    const span = this.def.maxMm - this.def.minMm;
    return span > 0 ? (this.valueMm - this.def.minMm) / span : 0;
  }

  public isWithinTolerance(): boolean {
    return Math.abs(this.getEffectiveMm() - this.def.targetMm) <= this.def.toleranceMm + 0.0001;
  }

  public computeLiveAccuracy(): number {
    if (this.locked) return this.lockedAccuracyPct;
    const absErr = Math.abs(this.getEffectiveMm() - this.def.targetMm);
    if (absErr <= this.def.toleranceMm) {
      // 85% at tolerance edge, 100% at exact dead center
      const frac = 1 - absErr / Math.max(0.001, this.def.toleranceMm);
      return Math.round((85 + frac * 15) * 10) / 10;
    }
    const span = Math.max(1, (this.def.maxMm - this.def.minMm) * 0.4);
    const far = Math.max(0, 1 - (absErr - this.def.toleranceMm) / span);
    return Math.round(far * 84 * 10) / 10;
  }

  /**
   * Adjusts mechanical spindle setting. Returns `{ changed, ratchetSlipped }`.
   * Ratchet slips at hard mechanical stops (`minMm` / `maxMm`).
   */
  public adjust(deltaMm: number): boolean {
    if (this.locked) return false;
    const raw = Math.round((this.valueMm + deltaMm) * 100) / 100;
    const next = this.clampMm(raw);
    if (raw !== next) {
      this.ratchetSlipTimer = 0.25;
    }
    if (next === this.valueMm) return false;
    this.valueMm = next;
    this.lastAttemptFailed = false;
    return true;
  }

  /**
   * Torque-limited ratchet fine-stop: steps by ±0.01 mm toward target
   * and slips cleanly (emits ratchet click) once exact zero-error is reached.
   */
  public ratchetMicroStep(direction?: -1 | 1): { moved: boolean; slipped: boolean } {
    if (this.locked) return { moved: false, slipped: true };
    const err = this.getErrorMm();
    if (direction === undefined) {
      if (Math.abs(err) < 0.009) {
        this.ratchetSlipTimer = 0.35;
        return { moved: false, slipped: true };
      }
      const step = err < 0 ? 0.01 : -0.01;
      const moved = this.adjust(step);
      return { moved, slipped: !moved };
    }
    const nextErr = Math.round((err + direction * 0.01) * 100) / 100;
    // Prevent over-torquing past exact target when using the torque-limited ratchet knob
    if (Math.abs(err) < 0.009 && Math.abs(nextErr) > 0.009) {
      this.ratchetSlipTimer = 0.35;
      return { moved: false, slipped: true };
    }
    const moved = this.adjust(direction * 0.01);
    return { moved, slipped: !moved };
  }

  public setValue(mm: number): boolean {
    if (this.locked) return false;
    const next = this.clampMm(mm);
    if (next === this.valueMm) return false;
    this.valueMm = next;
    this.lastAttemptFailed = false;
    return true;
  }

  public attemptLock(): { success: boolean; accuracyPct: number; errorMm: number } {
    if (this.locked) {
      return { success: true, accuracyPct: this.lockedAccuracyPct, errorMm: this.getErrorMm() };
    }
    const err = this.getErrorMm();
    if (this.isWithinTolerance()) {
      this.lockedAccuracyPct = this.computeLiveAccuracy();
      this.lockedEffectiveMm = this.getEffectiveMm();
      this.locked = true;
      this.lastAttemptFailed = false;
      this.failFlashTimer = 0;
      return { success: true, accuracyPct: this.lockedAccuracyPct, errorMm: err };
    }
    this.lastAttemptFailed = true;
    this.failFlashTimer = 0.6;
    return { success: false, accuracyPct: this.computeLiveAccuracy(), errorMm: err };
  }

  public reset(): void {
    this.valueMm = this.clampMm(this.def.initialMm);
    this.locked = false;
    this.lockedAccuracyPct = 0;
    this.lockedEffectiveMm = this.valueMm + this.getThermalOffsetMm();
    this.lastAttemptFailed = false;
    this.failFlashTimer = 0;
    this.lockAnimProgress = 0;
    this.ratchetSlipTimer = 0;
  }

  public update(dt: number, elapsedSec: number): void {
    const effMm = this.getEffectiveMm();
    const targetPx = this.locked
      ? this.getTargetLengthPx() + (this.computeLengthPx(effMm) - this.getTargetLengthPx()) * 0.35
      : this.computeLengthPx(effMm);
    const lerpRate = Math.min(1, dt * 16);
    this.displayLengthPx += (targetPx - this.displayLengthPx) * lerpRate;

    if (this.locked) {
      this.lockAnimProgress = Math.min(1, this.lockAnimProgress + dt * 4.5);
    } else {
      this.lockAnimProgress = Math.max(0, this.lockAnimProgress - dt * 6);
    }

    if (this.failFlashTimer > 0) {
      this.failFlashTimer = Math.max(0, this.failFlashTimer - dt);
    }
    if (this.ratchetSlipTimer > 0) {
      this.ratchetSlipTimer = Math.max(0, this.ratchetSlipTimer - dt);
    }

    if (this.def.motion) {
      const omega = (Math.PI * 2) / this.def.motion.periodSec;
      const offset = Math.sin(elapsedSec * omega + this.def.motion.phaseOffset) * this.def.motion.amplitude;
      this.currentOffsetX = this.def.motion.axis === 'x' ? offset : 0;
      this.currentOffsetY = this.def.motion.axis === 'y' ? offset : 0;
    } else {
      this.currentOffsetX = 0;
      this.currentOffsetY = 0;
    }
  }

  public getEndpoints(): { x1: number; y1: number; x2: number; y2: number; isJammed: boolean } {
    const x1 = this.def.anchorX + this.currentOffsetX;
    const y1 = this.def.anchorY + this.currentOffsetY;
    const len = this.displayLengthPx;
    const targetLen = this.getTargetLengthPx();
    const isOver = !this.locked && len > targetLen + 8;
    const jamAngle = isOver ? -0.18 : 0;
    const angle = this.def.angleRad + jamAngle;
    return {
      x1,
      y1,
      x2: x1 + Math.cos(angle) * len,
      y2: y1 + Math.sin(angle) * len,
      isJammed: isOver,
    };
  }

  public getTargetEndpoint(): { x: number; y: number } {
    const x1 = this.def.anchorX + this.currentOffsetX;
    const y1 = this.def.anchorY + this.currentOffsetY;
    const targetLen = this.getTargetLengthPx();
    return {
      x: x1 + Math.cos(this.def.angleRad) * targetLen,
      y: y1 + Math.sin(this.def.angleRad) * targetLen,
    };
  }

  public toSnapshot(): MicrometerSnapshot {
    return {
      id: this.def.id,
      label: this.def.label,
      valueMm: this.valueMm,
      mainScaleMm: this.getMainScaleMm(),
      thimbleScaleMm: this.getThimbleScaleMm(),
      thermalOffsetMm: this.getThermalOffsetMm(),
      effectiveMm: this.getEffectiveMm(),
      temperatureC: this.temperatureC,
      minMm: this.def.minMm,
      maxMm: this.def.maxMm,
      targetMm: this.def.targetMm,
      toleranceMm: this.def.toleranceMm,
      locked: this.locked,
      accuracyPct: this.computeLiveAccuracy(),
      errorMm: this.getErrorMm(),
      spindleRatio: this.getSpindleRatio(),
      thimbleAngleRad: this.getThimbleAngleRad(),
      bridgeLengthPx: Math.round(this.displayLengthPx),
      targetLengthPx: Math.round(this.getTargetLengthPx()),
      material: this.def.material,
      formulaHint: this.def.formulaHint,
      activeOnPolarity: this.def.activeOnPolarity,
      lastAttemptFailed: this.lastAttemptFailed,
      ratchetSlipped: this.ratchetSlipTimer > 0,
    };
  }
}
