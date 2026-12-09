import { AchievementDef, LevelRecord, LevelResult, PlayerSettings, SaveData } from '../types/game';

export const SAVE_STORAGE_KEY = 'isotope_micrometer_save_v1';
const TOTAL_LEVELS = 7;

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_containment',
    title: 'First Containment',
    description: 'Complete Experiment 01 (Calibration Chamber).',
  },
  {
    id: 'sub_micron_master',
    title: 'Sub-Micron Master',
    description: 'Finish any experiment with ≥ 99.0% calibration accuracy.',
  },
  {
    id: 'half_life_tactician',
    title: 'Half-Life Tactician',
    description: 'Complete Level 3 (Half-Life Countdown) safely.',
  },
  {
    id: 'bipolar_router',
    title: 'Bipolar Router',
    description: 'Complete Level 4 (Polarity Separation) routing all charged ions.',
  },
  {
    id: 'thermal_engineer',
    title: 'Thermal Engineer',
    description: 'Compensate for thermal bridge expansion and clear Level 6.',
  },
  {
    id: 'energy_economist',
    title: 'Energy Economist',
    description: 'Finish any experiment with ≥ 90.0% dual-battery efficiency.',
  },
  {
    id: 'first_try_ace',
    title: 'Zero-Breach Run',
    description: 'Complete any experiment of Level 3 or higher on the first attempt.',
  },
  {
    id: 'core_stabilizer',
    title: 'Core Stabilizer',
    description: 'Secure the Final Isotope and complete all seven experiments.',
  },
];

export function createDefaultSettings(): PlayerSettings {
  return {
    masterVolume: 0.75,
    sfxVolume: 0.85,
    ambienceVolume: 0.4,
    muted: false,
    reducedMotion: false,
    showTrajectoryGuides: true,
    cameraTracking: true,
    cameraShake: true,
    showGhostReplay: true,
  };
}

function createEmptyRecord(): LevelRecord {
  return {
    completed: false,
    bestTimeSec: null,
    bestScore: 0,
    bestAccuracyPct: 0,
    bestEfficiencyPct: 0,
    attempts: 0,
    completions: 0,
    grade: null,
  };
}

export function createDefaultSaveData(): SaveData {
  const records: Record<number, LevelRecord> = {};
  for (let i = 1; i <= TOTAL_LEVELS; i++) {
    records[i] = createEmptyRecord();
  }
  return {
    version: 2,
    unlockedLevel: 1,
    lastPlayedLevel: 1,
    records,
    achievements: [],
    totalAttempts: 0,
    settings: createDefaultSettings(),
  };
}

export function computeGrade(score: number, accuracyPct: number, efficiencyPct: number): 'S' | 'A' | 'B' | 'C' {
  const composite = score * 0.04 + accuracyPct * 0.45 + efficiencyPct * 0.35;
  if (accuracyPct >= 95 && composite >= 105) return 'S';
  if (accuracyPct >= 86 && composite >= 88) return 'A';
  if (accuracyPct >= 72 && composite >= 70) return 'B';
  return 'C';
}

function clamp01(val: unknown, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.min(1, Math.max(0, val));
}

function safeNonNeg(val: unknown, fallback = 0): number {
  if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) return fallback;
  return val;
}

export class SaveManager {
  private data: SaveData;

  constructor() {
    this.data = this.load();
  }

  public load(): SaveData {
    const defaults = createDefaultSaveData();
    try {
      if (typeof window === 'undefined' || !window.localStorage) return defaults;
      const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      if (!parsed || typeof parsed !== 'object') return defaults;

      const mergedRecords: Record<number, LevelRecord> = { ...defaults.records };
      if (parsed.records && typeof parsed.records === 'object') {
        for (let i = 1; i <= TOTAL_LEVELS; i++) {
          const rec = parsed.records[i];
          if (rec && typeof rec === 'object') {
            mergedRecords[i] = {
              completed: Boolean(rec.completed),
              bestTimeSec:
                typeof rec.bestTimeSec === 'number' && Number.isFinite(rec.bestTimeSec) && rec.bestTimeSec >= 0
                  ? rec.bestTimeSec
                  : null,
              bestScore: safeNonNeg(rec.bestScore),
              bestAccuracyPct: Math.min(100, safeNonNeg(rec.bestAccuracyPct)),
              bestEfficiencyPct: Math.min(100, safeNonNeg(rec.bestEfficiencyPct)),
              attempts: Math.floor(safeNonNeg(rec.attempts)),
              completions: Math.floor(safeNonNeg(rec.completions, rec.completed ? 1 : 0)),
              grade:
                rec.grade === 'S' || rec.grade === 'A' || rec.grade === 'B' || rec.grade === 'C'
                  ? rec.grade
                  : null,
            };
          }
        }
      }

      const unlocked = Math.min(
        TOTAL_LEVELS,
        Math.max(1, typeof parsed.unlockedLevel === 'number' && Number.isFinite(parsed.unlockedLevel)
          ? Math.floor(parsed.unlockedLevel)
          : 1)
      );
      const lastPlayed = Math.min(
        unlocked,
        Math.max(1, typeof parsed.lastPlayedLevel === 'number' && Number.isFinite(parsed.lastPlayedLevel)
          ? Math.floor(parsed.lastPlayedLevel)
          : unlocked)
      );

      const validAchievementIds = new Set(ACHIEVEMENTS.map((a) => a.id));
      const achievements = Array.isArray(parsed.achievements)
        ? Array.from(new Set(parsed.achievements.filter((id): id is string => typeof id === 'string' && validAchievementIds.has(id))))
        : [];

      const ps = (parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {}) as Partial<PlayerSettings>;
      const defSet = defaults.settings;

      return {
        version: 2,
        unlockedLevel: unlocked,
        lastPlayedLevel: lastPlayed,
        records: mergedRecords,
        achievements,
        totalAttempts: Math.floor(safeNonNeg(parsed.totalAttempts)),
        settings: {
          masterVolume: clamp01(ps.masterVolume, defSet.masterVolume),
          sfxVolume: clamp01(ps.sfxVolume, defSet.sfxVolume),
          ambienceVolume: clamp01(ps.ambienceVolume, defSet.ambienceVolume),
          muted: typeof ps.muted === 'boolean' ? ps.muted : defSet.muted,
          reducedMotion: typeof ps.reducedMotion === 'boolean' ? ps.reducedMotion : defSet.reducedMotion,
          showTrajectoryGuides:
            typeof ps.showTrajectoryGuides === 'boolean' ? ps.showTrajectoryGuides : defSet.showTrajectoryGuides,
          cameraTracking: typeof ps.cameraTracking === 'boolean' ? ps.cameraTracking : defSet.cameraTracking,
          cameraShake: typeof ps.cameraShake === 'boolean' ? ps.cameraShake : defSet.cameraShake,
          showGhostReplay: typeof ps.showGhostReplay === 'boolean' ? ps.showGhostReplay : defSet.showGhostReplay,
        },
      };
    } catch {
      return defaults;
    }
  }

  public save(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore quota or privacy mode errors gracefully
    }
  }

  public getData(): SaveData {
    return {
      ...this.data,
      records: { ...this.data.records },
      achievements: [...this.data.achievements],
      settings: { ...this.data.settings },
    };
  }

  public getSettings(): PlayerSettings {
    return { ...this.data.settings };
  }

  public updateSettings(partial: Partial<PlayerSettings>): PlayerSettings {
    this.data.settings = {
      ...this.data.settings,
      ...partial,
    };
    this.save();
    return this.getSettings();
  }

  public recordAttempt(levelId: number): void {
    this.data.totalAttempts += 1;
    this.data.lastPlayedLevel = levelId;
    const rec = this.data.records[levelId] ?? createEmptyRecord();
    rec.attempts += 1;
    this.data.records[levelId] = rec;
    this.save();
  }

  private evaluateAchievements(result: Omit<LevelResult, 'isNewBest'>): string[] {
    const newlyUnlocked: string[] = [];
    const unlock = (id: string, condition: boolean) => {
      if (condition && !this.data.achievements.includes(id)) {
        this.data.achievements.push(id);
        newlyUnlocked.push(id);
      }
    };

    unlock('first_containment', result.levelId === 1);
    unlock('sub_micron_master', result.accuracyPct >= 99.0);
    unlock('half_life_tactician', result.levelId === 3);
    unlock('bipolar_router', result.levelId === 4);
    unlock('thermal_engineer', result.levelId === 6);
    unlock('energy_economist', result.energyEfficiencyPct >= 90.0);
    unlock('first_try_ace', result.levelId >= 3 && result.attempts === 1);
    unlock('core_stabilizer', result.levelId === 7);

    return newlyUnlocked;
  }

  public recordLevelCompletion(result: Omit<LevelResult, 'isNewBest'>): LevelResult {
    const rec = this.data.records[result.levelId] ?? createEmptyRecord();
    const isNewBest = !rec.completed || result.score > rec.bestScore;
    rec.completed = true;
    rec.completions = (rec.completions ?? 0) + 1;
    rec.bestScore = Math.max(rec.bestScore, result.score);
    rec.bestAccuracyPct = Math.max(rec.bestAccuracyPct, result.accuracyPct);
    rec.bestEfficiencyPct = Math.max(rec.bestEfficiencyPct, result.energyEfficiencyPct);
    rec.bestTimeSec = rec.bestTimeSec === null ? result.timeSec : Math.min(rec.bestTimeSec, result.timeSec);
    const gradeOrder: Record<string, number> = { S: 4, A: 3, B: 2, C: 1 };
    if (!rec.grade || gradeOrder[result.grade] > gradeOrder[rec.grade]) {
      rec.grade = result.grade;
    }
    this.data.records[result.levelId] = rec;
    if (result.levelId < TOTAL_LEVELS && this.data.unlockedLevel <= result.levelId) {
      this.data.unlockedLevel = result.levelId + 1;
    }
    this.data.lastPlayedLevel = Math.min(TOTAL_LEVELS, result.levelId + 1);

    const unlockedAchievements = this.evaluateAchievements(result);
    this.save();

    const completed: LevelResult = {
      ...result,
      isNewBest,
      unlockedAchievements,
    };

    if (result.isFinalLevel) {
      const summary = this.getCampaignSummary();
      completed.totalCampaignTimeSec = summary.totalTimeSec;
      completed.totalCampaignAttempts = summary.totalAttempts;
      completed.avgCampaignAccuracy = summary.avgAccuracy;
      completed.avgCampaignEfficiency = summary.avgEfficiency;
      completed.overallGrade = summary.overallGrade;
    }

    return completed;
  }

  public getCampaignSummary() {
    let totalTimeSec = 0;
    let accSum = 0;
    let effSum = 0;
    let scoreSum = 0;
    let completedCount = 0;
    let masteryPoints = 0;
    const gradePoints: Record<string, number> = { S: 100, A: 85, B: 68, C: 50 };

    for (let i = 1; i <= TOTAL_LEVELS; i++) {
      const r = this.data.records[i];
      if (r && r.completed) {
        completedCount += 1;
        totalTimeSec += r.bestTimeSec ?? 0;
        accSum += r.bestAccuracyPct;
        effSum += r.bestEfficiencyPct;
        scoreSum += r.bestScore;
        masteryPoints += r.grade ? gradePoints[r.grade] : 50;
      }
    }

    const avgAccuracy = completedCount > 0 ? Math.round((accSum / completedCount) * 10) / 10 : 0;
    const avgEfficiency = completedCount > 0 ? Math.round((effSum / completedCount) * 10) / 10 : 0;
    const avgScore = completedCount > 0 ? scoreSum / completedCount : 0;
    const masteryPct = Math.round(masteryPoints / TOTAL_LEVELS);
    return {
      completedCount,
      totalScore: scoreSum,
      masteryPct,
      totalTimeSec: Math.round(totalTimeSec * 10) / 10,
      totalAttempts: this.data.totalAttempts,
      avgAccuracy,
      avgEfficiency,
      overallGrade: computeGrade(avgScore, avgAccuracy, avgEfficiency),
    };
  }

  public hasProgress(): boolean {
    return this.data.unlockedLevel > 1 || this.data.records[1]?.completed || this.data.totalAttempts > 0;
  }

  public resetProgress(): SaveData {
    const keepSettings = { ...this.data.settings };
    this.data = createDefaultSaveData();
    this.data.settings = keepSettings;
    this.save();
    return this.getData();
  }
}

export const saveManager = new SaveManager();
