import { DecayEmitterDef, EmitterSnapshot } from '../types/game';

/**
 * Genuine exponential radioactive decay model:
 *   I(t) = I0 * e^(-lambda * t) = I0 * (0.5)^(t / T_half)
 *   where lambda = ln(2) / T_half
 * Separates natural exponential decay (DECAYING/SAFE) from controlled pulse
 * reactivation (CHARGING) and supports physical lead radiation shield clipping.
 */
export class IsotopeEmitter {
  public readonly def: DecayEmitterDef;
  public readonly decayConstantLambda: number;
  public intensity = 1;
  public state: 'HAZARD' | 'SAFE' | 'CHARGING' = 'HAZARD';
  public cycleTime = 0;
  public secondsToStateChange = 0;
  public readonly timeToSafeInCycle: number;
  public readonly rechargeWarnSec: number;
  /** Active shield Y cutoff (null if unshielded) */
  public shieldClipY: number | null = null;

  constructor(def: DecayEmitterDef) {
    this.def = def;
    this.decayConstantLambda = Math.LN2 / Math.max(0.05, def.halfLifeSec);
    this.rechargeWarnSec = def.rechargeWarnSec ?? 1.1;
    // Exact analytical time when 0.5^(t / T_half) == safeThreshold
    this.timeToSafeInCycle = Math.min(
      def.cyclePeriodSec - this.rechargeWarnSec - 0.5,
      -def.halfLifeSec * Math.log2(Math.max(0.01, def.safeThreshold))
    );
    this.update(0);
  }

  public setShieldClipY(y: number | null): void {
    this.shieldClipY = y;
  }

  /** Effective beam endpoint accounting for any deployed lead radiation shield */
  public getActiveEnd(): { x: number; y: number } {
    if (this.shieldClipY === null) {
      return { x: this.def.endX, y: this.def.endY };
    }
    const { x, y, endX, endY } = this.def;
    const dy = endY - y;
    if (Math.abs(dy) < 0.01) return { x: endX, y: endY };
    const t = Math.max(0, Math.min(1, (this.shieldClipY - y) / dy));
    return {
      x: x + (endX - x) * t,
      y: y + dy * t,
    };
  }

  /** Pure natural exponential decay evaluation at time t (seconds) */
  public evaluateNaturalDecay(tSec: number): number {
    return Math.pow(0.5, Math.max(0, tSec) / this.def.halfLifeSec);
  }

  public update(elapsedSec: number): void {
    const period = this.def.cyclePeriodSec;
    const t = ((elapsedSec + this.def.phaseOffsetSec) % period + period) % period;
    this.cycleTime = t;

    const rawDecay = this.evaluateNaturalDecay(t);
    const warnStart = period - this.rechargeWarnSec;

    if (t < this.timeToSafeInCycle) {
      // Natural decay phase (above threshold -> hazardous)
      this.intensity = rawDecay;
      this.state = 'HAZARD';
      this.secondsToStateChange = Math.max(0, this.timeToSafeInCycle - t);
    } else if (t < warnStart) {
      // Natural decay phase (below threshold -> safe transit window)
      this.intensity = rawDecay;
      this.state = 'SAFE';
      this.secondsToStateChange = Math.max(0, warnStart - t);
    } else {
      // Separate controlled isotope reactivation ramp before next pulse
      const ramp = (t - warnStart) / this.rechargeWarnSec;
      const eased = ramp * ramp;
      this.intensity = rawDecay + (this.def.safeThreshold * 0.92 - rawDecay) * eased;
      this.state = 'CHARGING';
      this.secondsToStateChange = Math.max(0, period - t);
    }
  }

  public isHazardous(): boolean {
    return this.state === 'HAZARD' && this.intensity >= this.def.safeThreshold;
  }

  /** Point-to-segment distance check against active (and possibly shielded) decay beam */
  public hitsCircle(cx: number, cy: number, radius: number): boolean {
    if (!this.isHazardous()) return false;
    const { x, y, beamWidth } = this.def;
    const end = this.getActiveEnd();
    const dx = end.x - x;
    const dy = end.y - y;
    const lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 0.0001) {
      t = Math.max(0, Math.min(1, ((cx - x) * dx + (cy - y) * dy) / lenSq));
    }
    const closestX = x + t * dx;
    const closestY = y + t * dy;
    const distSq = (cx - closestX) ** 2 + (cy - closestY) ** 2;
    const hitRadius = radius + beamWidth * 0.42;
    return distSq <= hitRadius * hitRadius;
  }

  /** Continuous swept check between prev and curr positions to prevent high-speed dash tunneling */
  public hitsSweptCircle(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    radius: number
  ): boolean {
    if (!this.isHazardous()) return false;
    const moveDist = Math.hypot(x1 - x0, y1 - y0);
    const samples = Math.max(1, Math.ceil(moveDist / Math.max(4, radius * 0.5)));
    for (let i = 0; i <= samples; i++) {
      const f = i / samples;
      if (this.hitsCircle(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, radius)) {
        return true;
      }
    }
    return false;
  }

  public toSnapshot(): EmitterSnapshot {
    return {
      id: this.def.id,
      isotopeName: this.def.isotopeName,
      intensity: Math.round(this.intensity * 1000) / 1000,
      halfLifeSec: this.def.halfLifeSec,
      decayConstantLambda: Math.round(this.decayConstantLambda * 1000) / 1000,
      safeThreshold: this.def.safeThreshold,
      state: this.state,
      secondsToStateChange: Math.round(this.secondsToStateChange * 10) / 10,
      shielded: this.shieldClipY !== null,
    };
  }
}
