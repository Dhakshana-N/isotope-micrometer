export type ScreenState =
  | 'MAIN_MENU'
  | 'LEVEL_SELECT'
  | 'PLAYING'
  | 'PAUSED'
  | 'VICTORY'
  | 'FINAL_VICTORY'
  | 'FAILURE';

export type Polarity = 'neutral' | 'positive' | 'negative';

export type BridgeMaterial = 'titanium' | 'tungsten' | 'magnetic' | 'quantum' | 'core';

export type MagneticStrengthLevel = 'low' | 'nominal' | 'high';

export type EnvironmentTheme =
  | 'calibration'
  | 'dual_lane'
  | 'isotope_lab'
  | 'magnetic'
  | 'quantum_drift'
  | 'reactor_overload'
  | 'central_core';

export interface Vec2 {
  x: number;
  y: number;
}

export interface PlatformDef {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness?: number;
  material?: 'steel' | 'reinforced' | 'hazard' | 'guide' | 'bumper';
  friction?: number;
  restitution?: number;
  /** Optional polarity filter: if set, platform only acts solid when global polarity matches */
  activeOnPolarity?: 'positive' | 'negative';
  /** If true, touching kills the marble */
  isHazard?: boolean;
  label?: string;
}

export interface BridgeDef {
  id: string;
  label: string;
  /** Anchor point where bridge telescopes from */
  anchorX: number;
  anchorY: number;
  /** Target end angle in radians (0 = horizontal right, positive = downward slope right) */
  angleRad: number;
  /** Exact gap span in px that the target micrometer reading produces */
  minLengthPx: number;
  maxLengthPx: number;
  thickness?: number;
  material: BridgeMaterial;
  /** Micrometer configuration */
  minMm: number;
  maxMm: number;
  initialMm: number;
  targetMm: number;
  toleranceMm: number;
  /** Optional hint note shown on micrometer readout */
  formulaHint?: string;
  /** Thermal expansion coefficient (mm expansion per mm per °C above 20°C baseline) */
  thermalAlphaPerC?: number;
  /** If true, this bridge also shifts sinusoidally in space */
  motion?: {
    axis: 'x' | 'y';
    amplitude: number;
    periodSec: number;
    phaseOffset: number;
  };
  /** Optional polarity requirement to stay energized */
  activeOnPolarity?: 'positive' | 'negative';
}

export interface MovingPlatformDef {
  id: string;
  width: number;
  thickness: number;
  baseX: number;
  baseY: number;
  angleRad?: number;
  axis: 'x' | 'y';
  amplitude: number;
  periodSec: number;
  phaseOffset: number;
  isHazard?: boolean;
  label?: string;
}

export interface GearDef {
  id: string;
  x: number;
  y: number;
  radius: number;
  teeth: number;
  /** Angular speed in rad/s (negative = counter-clockwise) */
  speedRadPerSec: number;
  phaseOffset?: number;
  /** Optional ID of moving platform whose oscillation is visibly coupled */
  coupledPlatformId?: string;
}

export interface DecayEmitterDef {
  id: string;
  isotopeName: string;
  /** Nozzle position */
  x: number;
  y: number;
  /** Beam endpoint */
  endX: number;
  endY: number;
  beamWidth: number;
  /** True half-life in seconds: I(t) = I0 * 0.5^(t / halfLifeSec) */
  halfLifeSec: number;
  /** Below this intensity (0..1) the beam is safe to cross */
  safeThreshold: number;
  /** Full pulse cycle period in seconds before next controlled injection */
  cyclePeriodSec: number;
  /** Initial elapsed phase offset in seconds */
  phaseOffsetSec: number;
  /** Warning lead time before re-injection pulse (controlled reactivation process) */
  rechargeWarnSec?: number;
}

export interface RadiationShieldDef {
  id: string;
  label: string;
  /** ID of emitter blocked when this lead shutter is deployed */
  emitterId: string;
  x: number;
  y: number;
  width: number;
  /** Energy cost from Battery A to deploy, plus sustained drain per sec */
  deployCostA: number;
  drainAPerSec: number;
  /** Maximum continuous active duration before auto-retracting to cool */
  maxDurationSec: number;
  cooldownSec: number;
}

export interface EnergyStationDef {
  id: string;
  label: string;
  x: number;
  y: number;
  radius: number;
  rechargeA: number;
  rechargeB: number;
  /** One-shot per marble pass with brief cooldown */
  cooldownSec?: number;
}

export interface MagneticZoneDef {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Base horizontal/vertical acceleration applied to charged marbles scaled by strength */
  forceX: number;
  forceY: number;
  label?: string;
}

export interface PolarityGateDef {
  id: string;
  label: string;
  x1: number;
  y1: number;
  /** Endpoint when global polarity is POSITIVE */
  posX2: number;
  posY2: number;
  /** Endpoint when global polarity is NEGATIVE */
  negX2: number;
  negY2: number;
  thickness?: number;
}

export interface DashPadDef {
  id: string;
  x: number;
  y: number;
  width: number;
  boostVx: number;
  boostVy?: number;
  label?: string;
}

export interface LauncherDef {
  id: string;
  label: string;
  x: number;
  y: number;
  initialVx: number;
  initialVy: number;
  polarity: Polarity;
  radius?: number;
  /** Slot index 0/1/2 */
  slotIndex: number;
  isFinalIsotope?: boolean;
}

export interface ChamberDef {
  id: string;
  label: string;
  x: number;
  y: number;
  radius: number;
  acceptedPolarity: Polarity;
  isCentralCore?: boolean;
}

export interface BatteryConfig {
  enabled: boolean;
  batteryAStart: number; // 0..100 (mechanical calibration)
  batteryBStart: number; // 0..100 (high-speed dash)
  costPerFineAdjust: number;
  costPerCoarseAdjust: number;
  costPerLockAttempt: number;
  costPerPolaritySwitch: number;
  costPerDash: number;
  rechargeARatePerSec: number;
  rechargeBRatePerSec: number;
  dashEnabled: boolean;
  /** Allow A <-> B energy reallocation transfer */
  transferEnabled?: boolean;
  /** Emergency recovery crank charges available per stage */
  emergencyCharges?: number;
}

export interface StageConfig {
  stageNumber: number;
  title: string;
  objective: string;
  tip?: string;
  /** Ambient chamber temperature in °C (baseline 20.0 °C = zero thermal expansion) */
  ambientTempC?: number;
  /** Optional slow thermal oscillation amplitude in °C */
  tempDriftAmpC?: number;
  /** If true, renders emergency containment countdown atmosphere */
  emergencyProtocol?: boolean;
  platforms: PlatformDef[];
  bridges: BridgeDef[];
  movingPlatforms?: MovingPlatformDef[];
  gears?: GearDef[];
  emitters?: DecayEmitterDef[];
  shields?: RadiationShieldDef[];
  energyStations?: EnergyStationDef[];
  magneticZones?: MagneticZoneDef[];
  polarityGates?: PolarityGateDef[];
  dashPads?: DashPadDef[];
  launchers: LauncherDef[];
  chambers: ChamberDef[];
  polarityEnabled?: boolean;
  magneticStrengthEnabled?: boolean;
  initialPolarity?: 'positive' | 'negative';
  batteryOverride?: Partial<BatteryConfig>;
  timeLimitSec?: number | null;
}

export interface LevelDef {
  id: number;
  code: string;
  name: string;
  subtitle: string;
  description: string;
  theme: EnvironmentTheme;
  difficultyLabel: string;
  mechanicsTags: string[];
  timeLimitSec: number | null;
  battery: BatteryConfig;
  stages: StageConfig[];
}

export interface FeedbackToast {
  id: number;
  text: string;
  tone: 'success' | 'warning' | 'danger' | 'info';
  x?: number;
  y?: number;
  createdAt: number;
  durationMs: number;
}

export interface MicrometerSnapshot {
  id: string;
  label: string;
  /** Mechanical spindle setting (mm) read directly from sleeve + thimble */
  valueMm: number;
  /** Sleeve whole/half millimeter reading */
  mainScaleMm: number;
  /** Thimble fine reading (0.00 .. 0.49 mm) */
  thimbleScaleMm: number;
  /** Thermal expansion contribution ΔL in mm */
  thermalOffsetMm: number;
  /** Effective span reading = valueMm + thermalOffsetMm */
  effectiveMm: number;
  /** Current chamber temperature °C */
  temperatureC: number;
  minMm: number;
  maxMm: number;
  targetMm: number;
  toleranceMm: number;
  locked: boolean;
  accuracyPct: number;
  errorMm: number;
  spindleRatio: number;
  thimbleAngleRad: number;
  bridgeLengthPx: number;
  targetLengthPx: number;
  material: BridgeMaterial;
  formulaHint?: string;
  activeOnPolarity?: 'positive' | 'negative';
  lastAttemptFailed: boolean;
  ratchetSlipped: boolean;
}

export interface EmitterSnapshot {
  id: string;
  isotopeName: string;
  intensity: number; // 0..1
  halfLifeSec: number;
  decayConstantLambda: number;
  safeThreshold: number;
  state: 'HAZARD' | 'SAFE' | 'CHARGING';
  secondsToStateChange: number;
  shielded: boolean;
}

export interface ShieldSnapshot {
  id: string;
  label: string;
  active: boolean;
  remainingSec: number;
  maxDurationSec: number;
  cooldownSec: number;
}

export interface MarbleSnapshot {
  id: string;
  label: string;
  polarity: Polarity;
  status: 'READY' | 'ROLLING' | 'CAPTURED' | 'LOST';
  slotIndex: number;
  isFinalIsotope?: boolean;
}

export interface GameHUDSnapshot {
  levelId: number;
  levelCode: string;
  levelName: string;
  stageIndex: number;
  stageCount: number;
  stageTitle: string;
  objective: string;
  tip: string;
  ambientTempC: number;
  emergencyProtocol: boolean;
  elapsedSec: number;
  timeRemainingSec: number | null;
  attempts: number;
  micrometers: MicrometerSnapshot[];
  selectedMicrometerIndex: number;
  emitters: EmitterSnapshot[];
  shields: ShieldSnapshot[];
  marbles: MarbleSnapshot[];
  deliveredCount: number;
  totalMarbles: number;
  allBridgesLocked: boolean;
  batteryA: number;
  batteryB: number;
  batteryALow: boolean;
  batteryBLow: boolean;
  batteryEnabled: boolean;
  dashEnabled: boolean;
  transferEnabled: boolean;
  emergencyChargesLeft: number;
  emergencyCooldownSec: number;
  dashCooldownRatio: number;
  polarityEnabled: boolean;
  polarity: 'positive' | 'negative';
  magneticStrengthEnabled: boolean;
  magneticStrength: MagneticStrengthLevel;
  avgCalibrationAccuracy: number;
  energyEfficiency: number;
  activeBanner: { text: string; tone: 'success' | 'warning' | 'danger' | 'info' } | null;
  checkpointStageIndex: number;
  hasGhostReplay: boolean;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
}

export interface LevelResult {
  levelId: number;
  levelName: string;
  timeSec: number;
  attempts: number;
  accuracyPct: number;
  energyEfficiencyPct: number;
  score: number;
  grade: 'S' | 'A' | 'B' | 'C';
  isNewBest: boolean;
  isFinalLevel: boolean;
  unlockedAchievements?: string[];
  totalCampaignTimeSec?: number;
  totalCampaignAttempts?: number;
  avgCampaignAccuracy?: number;
  avgCampaignEfficiency?: number;
  overallGrade?: 'S' | 'A' | 'B' | 'C';
}

export interface FailureInfo {
  levelId: number;
  levelName: string;
  reasonTitle: string;
  reasonDetail: string;
  canResumeCheckpoint: boolean;
  checkpointStageNumber: number;
}

export interface LevelRecord {
  completed: boolean;
  bestTimeSec: number | null;
  bestScore: number;
  bestAccuracyPct: number;
  bestEfficiencyPct: number;
  attempts: number;
  completions: number;
  grade: 'S' | 'A' | 'B' | 'C' | null;
}

export interface PlayerSettings {
  masterVolume: number; // 0..1
  sfxVolume: number; // 0..1
  ambienceVolume: number; // 0..1
  muted: boolean;
  reducedMotion: boolean;
  showTrajectoryGuides: boolean;
  cameraTracking: boolean;
  cameraShake: boolean;
  showGhostReplay: boolean;
}

export interface SaveData {
  version: number;
  unlockedLevel: number; // 1..7
  lastPlayedLevel: number; // 1..7
  records: Record<number, LevelRecord>;
  achievements: string[];
  totalAttempts: number;
  settings: PlayerSettings;
}
