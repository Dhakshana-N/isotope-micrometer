import { BatteryConfig } from '../types/game';

export const LOW_BATTERY_THRESHOLD = 25;
export const EMERGENCY_RECOVERY_AMOUNT = 28;
export const EMERGENCY_COOLDOWN_SEC = 10;
export const TRANSFER_EFFICIENCY = 0.85;

export class BatterySystem {
  public config: BatteryConfig;
  public batteryA: number;
  public batteryB: number;
  public totalSpentA = 0;
  public totalSpentB = 0;
  public idleTimerA = 0;
  public idleTimerB = 0;
  public emergencyChargesLeft = 2;
  public emergencyCooldownSec = 0;
  public transfersUsed = 0;

  constructor(config: BatteryConfig) {
    this.config = { ...config };
    this.batteryA = config.batteryAStart;
    this.batteryB = config.batteryBStart;
    this.emergencyChargesLeft = config.emergencyCharges ?? 2;
  }

  public reset(newConfig?: BatteryConfig): void {
    if (newConfig) this.config = { ...newConfig };
    this.batteryA = this.config.batteryAStart;
    this.batteryB = this.config.batteryBStart;
    this.totalSpentA = 0;
    this.totalSpentB = 0;
    this.idleTimerA = 0;
    this.idleTimerB = 0;
    this.emergencyChargesLeft = this.config.emergencyCharges ?? 2;
    this.emergencyCooldownSec = 0;
    this.transfersUsed = 0;
  }

  public consumeA(amount: number): boolean {
    if (!this.config.enabled || amount <= 0) return true;
    if (this.batteryA < amount - 0.01) return false;
    this.batteryA = Math.max(0, this.batteryA - amount);
    this.totalSpentA += amount;
    this.idleTimerA = 0;
    return true;
  }

  public consumeB(amount: number): boolean {
    if (!this.config.enabled || !this.config.dashEnabled) return false;
    if (this.batteryB < amount - 0.01) return false;
    this.batteryB = Math.max(0, this.batteryB - amount);
    this.totalSpentB += amount;
    this.idleTimerB = 0;
    return true;
  }

  /** Strategic energy allocation: transfer charge between Battery B -> A or A -> B at 85% efficiency */
  public transfer(from: 'A' | 'B', amount = 18): boolean {
    if (!this.config.enabled || !this.config.transferEnabled) return false;
    if (from === 'B') {
      if (this.batteryB < amount || this.batteryA >= 99) return false;
      this.batteryB = Math.max(0, this.batteryB - amount);
      this.batteryA = Math.min(100, this.batteryA + amount * TRANSFER_EFFICIENCY);
      this.idleTimerB = 0;
      this.transfersUsed += 1;
      return true;
    }
    if (this.batteryA < amount || this.batteryB >= 99) return false;
    this.batteryA = Math.max(0, this.batteryA - amount);
    this.batteryB = Math.min(100, this.batteryB + amount * TRANSFER_EFFICIENCY);
    this.idleTimerA = 0;
    this.transfersUsed += 1;
    return true;
  }

  /** Emergency recovery capacitor burst when reserves run low */
  public triggerEmergencyRecovery(): { ok: boolean; reason?: string } {
    if (!this.config.enabled) return { ok: false, reason: 'Disabled' };
    if (this.emergencyChargesLeft <= 0) return { ok: false, reason: 'No emergency capacitor charges remaining' };
    if (this.emergencyCooldownSec > 0) {
      return { ok: false, reason: `Capacitor recharging (${this.emergencyCooldownSec.toFixed(1)}s)` };
    }
    if (this.batteryA >= 75 && this.batteryB >= 75) {
      return { ok: false, reason: 'Reserves are already healthy' };
    }
    this.emergencyChargesLeft -= 1;
    this.emergencyCooldownSec = EMERGENCY_COOLDOWN_SEC;
    this.batteryA = Math.min(100, this.batteryA + EMERGENCY_RECOVERY_AMOUNT);
    if (this.config.dashEnabled) {
      this.batteryB = Math.min(100, this.batteryB + EMERGENCY_RECOVERY_AMOUNT * 0.65);
    }
    return { ok: true };
  }

  public refundReward(amountA: number, amountB: number): void {
    this.batteryA = Math.min(100, this.batteryA + amountA);
    this.batteryB = Math.min(100, this.batteryB + amountB);
  }

  public update(dt: number): void {
    if (!this.config.enabled) return;
    this.idleTimerA += dt;
    this.idleTimerB += dt;
    if (this.emergencyCooldownSec > 0) {
      this.emergencyCooldownSec = Math.max(0, this.emergencyCooldownSec - dt);
    }

    // Battery A recharges after a short idle pause so strategic pauses matter
    if (this.idleTimerA >= 0.85 && this.config.rechargeARatePerSec > 0) {
      this.batteryA = Math.min(100, this.batteryA + this.config.rechargeARatePerSec * dt);
    }
    // Battery B recharges independently
    if (this.idleTimerB >= 0.5 && this.config.rechargeBRatePerSec > 0) {
      this.batteryB = Math.min(100, this.batteryB + this.config.rechargeBRatePerSec * dt);
    }
  }

  public isALow(): boolean {
    return this.config.enabled && this.batteryA <= LOW_BATTERY_THRESHOLD;
  }

  public isBLow(): boolean {
    return this.config.enabled && this.config.dashEnabled && this.batteryB <= LOW_BATTERY_THRESHOLD;
  }

  /** Computes 0..100 efficiency score rewarding remaining reserves & restrained expenditure */
  public getEfficiencyPct(): number {
    if (!this.config.enabled) return 100;
    const reserveAvg = this.config.dashEnabled ? (this.batteryA + this.batteryB) * 0.5 : this.batteryA;
    const spendPenalty = Math.min(40, this.totalSpentA * 0.14 + this.totalSpentB * 0.11);
    const emergencyPenalty = ((this.config.emergencyCharges ?? 2) - this.emergencyChargesLeft) * 3.5;
    return (
      Math.round(
        Math.max(40, Math.min(100, 64 + reserveAvg * 0.36 - spendPenalty * 0.32 - emergencyPenalty)) * 10
      ) / 10
    );
  }
}
