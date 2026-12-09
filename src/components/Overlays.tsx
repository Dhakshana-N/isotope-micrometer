import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  Home,
  Lock,
  Play,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { FailureInfo, LevelResult, PlayerSettings, SaveData } from '../types/game';
import { ACHIEVEMENTS, saveManager } from '../core/SaveManager';
import { LEVELS } from '../levels/levelsData';

function formatDuration(sec: number | null): string {
  if (sec === null) return '—';
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1).padStart(4, '0');
  return `${m}:${s}`;
}

export const PauseOverlay: React.FC<{
  levelName: string;
  levelId: number;
  onResume: () => void;
  onRestart: () => void;
  onOpenLevels: () => void;
  onOpenSettings: () => void;
  onMainMenu: () => void;
}> = ({ levelName, levelId, onResume, onRestart, onOpenLevels, onOpenSettings, onMainMenu }) => (
  <div className="fixed inset-0 z-40 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4">
    <div className="w-full max-w-sm bg-[#111720] border border-[#2A3647] rounded p-6">
      <p className="font-mono text-xs text-cyan-400 mb-1">Level {levelId} · Paused</p>
      <h2 className="font-display text-2xl font-bold text-slate-50 mb-6">{levelName}</h2>
      <div className="flex flex-col gap-2.5">
        <button
          onClick={onResume}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-cyan-400 text-slate-950 font-semibold text-sm hover:bg-cyan-300 transition-colors"
        >
          <Play className="w-4 h-4 fill-current" />
          Resume
        </button>
        <button
          onClick={onRestart}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-[#18212E] border border-[#2C3A4D] text-slate-100 font-medium text-sm hover:border-slate-400 transition-colors"
        >
          <RotateCcw className="w-4 h-4" />
          Restart Level
        </button>
        <button
          onClick={onOpenSettings}
          className="w-full px-4 py-2.5 rounded bg-[#141B25] border border-[#253041] text-slate-200 text-sm hover:border-slate-500 transition-colors"
        >
          Settings
        </button>
        <button
          onClick={onOpenLevels}
          className="w-full px-4 py-2.5 rounded bg-[#141B25] border border-[#253041] text-slate-200 text-sm hover:border-slate-500 transition-colors"
        >
          Level Selection
        </button>
        <button
          onClick={onMainMenu}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded text-slate-400 text-sm hover:text-slate-100 transition-colors"
        >
          <Home className="w-4 h-4" />
          Main Menu
        </button>
      </div>
    </div>
  </div>
);

export const VictoryOverlay: React.FC<{
  result: LevelResult;
  onNextLevel: () => void;
  onReplay: () => void;
  onLevelSelect: () => void;
  onMainMenu: () => void;
}> = ({ result, onNextLevel, onReplay, onLevelSelect, onMainMenu }) => {
  const unlocked = (result.unlockedAchievements ?? [])
    .map((id) => ACHIEVEMENTS.find((a) => a.id === id))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));

  return (
    <div className="fixed inset-0 z-40 bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#10181D] border border-emerald-500/45 rounded p-7">
        <div className="flex items-center gap-2 text-emerald-400 font-mono text-xs mb-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>Experiment {result.levelId} Complete</span>
          {result.isNewBest && <span>· New Record</span>}
        </div>
        <h2 className="font-display text-2xl font-bold text-slate-50 mb-5">{result.levelName}</h2>

        <div className="grid grid-cols-2 gap-y-4 gap-x-6 py-4 border-y border-[#1F2D36] font-mono tabular-nums mb-5">
          <div>
            <div className="text-[11px] text-slate-400">Completion Time</div>
            <div className="text-lg font-bold text-slate-100">{formatDuration(result.timeSec)}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Performance Grade</div>
            <div className="text-lg font-bold text-emerald-400">
              {result.grade}{' '}
              <span className="text-xs text-slate-400 font-normal">({result.score} pts)</span>
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Calibration Accuracy</div>
            <div className="text-lg font-bold text-cyan-300">{result.accuracyPct.toFixed(1)}%</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Energy Efficiency</div>
            <div className="text-lg font-bold text-slate-100">{result.energyEfficiencyPct.toFixed(1)}%</div>
          </div>
        </div>

        {unlocked.length > 0 && (
          <div className="mb-5 pb-4 border-b border-[#1F2D36]">
            <div className="font-mono text-[11px] text-amber-300 mb-1.5">
              Achievements Unlocked
            </div>
            <div className="space-y-1 text-xs text-slate-200">
              {unlocked.map((a) => (
                <div key={a.id} className="flex items-center gap-2">
                  <Award className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="font-medium">{a.title}</span>
                  <span className="text-slate-400 truncate">— {a.description}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          {result.levelId < 7 && (
            <button
              onClick={onNextLevel}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded bg-emerald-400 text-slate-950 font-semibold text-sm hover:bg-emerald-300 transition-colors"
            >
              Next Level ({result.levelId + 1}/7)
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={onReplay}
              className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded bg-[#18222C] border border-[#2A3A4A] text-slate-100 text-sm hover:border-slate-400 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Replay
            </button>
            <button
              onClick={onLevelSelect}
              className="px-4 py-2.5 rounded bg-[#18222C] border border-[#2A3A4A] text-slate-100 text-sm hover:border-slate-400 transition-colors"
            >
              Levels
            </button>
          </div>
          <button
            onClick={onMainMenu}
            className="w-full py-2 text-xs text-slate-400 hover:text-slate-100 transition-colors"
          >
            Return to Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};

export const FinalVictoryOverlay: React.FC<{
  result: LevelResult;
  onReplayFinal: () => void;
  onLevelSelect: () => void;
  onMainMenu: () => void;
}> = ({ result, onReplayFinal, onLevelSelect, onMainMenu }) => (
  <div className="fixed inset-0 z-50 bg-[#070B10]/95 flex items-center justify-center p-6 overflow-y-auto">
    <div className="w-full max-w-xl bg-[#0E161C] border border-emerald-400/50 rounded p-8 sm:p-10 text-center">
      <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-emerald-500/15 border border-emerald-400/50 text-emerald-300 mb-5">
        <Award className="w-7 h-7" />
      </div>

      <p className="font-mono text-xs tracking-[0.22em] text-emerald-400 mb-2">
        ALL SEVEN EXPERIMENTS COMPLETED
      </p>
      <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-50 tracking-tight mb-3">
        FINAL CONTAINMENT SUCCESSFUL
      </h1>
      <p className="text-sm text-slate-300 max-w-md mx-auto mb-8 leading-relaxed">
        The Final Isotope is locked inside the central cyclotron core. All seven mechanical calibration, thermal compensation, decay, shielding, magnetic polarity, and dual-battery containment protocols are complete.
      </p>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-5 border-y border-[#1F3038] font-mono tabular-nums mb-6 text-left">
        <div>
          <div className="text-[11px] text-slate-400">Total Time</div>
          <div className="text-lg font-bold text-slate-100">
            {formatDuration(result.totalCampaignTimeSec ?? result.timeSec)}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-400">Total Attempts</div>
          <div className="text-lg font-bold text-slate-100">
            {result.totalCampaignAttempts ?? result.attempts}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-400">Avg Accuracy</div>
          <div className="text-lg font-bold text-cyan-300">
            {(result.avgCampaignAccuracy ?? result.accuracyPct).toFixed(1)}%
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-400">Energy Eff.</div>
          <div className="text-lg font-bold text-emerald-300">
            {(result.avgCampaignEfficiency ?? result.energyEfficiencyPct).toFixed(1)}%
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center gap-4 font-mono mb-8">
        <span className="text-xs text-slate-400">Overall Performance Grade</span>
        <span className="text-4xl font-bold text-emerald-400">
          {result.overallGrade ?? result.grade}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          onClick={onLevelSelect}
          className="px-6 py-3 rounded bg-emerald-400 text-slate-950 font-semibold text-sm hover:bg-emerald-300 transition-colors"
        >
          Level Selection
        </button>
        <button
          onClick={onReplayFinal}
          className="flex items-center gap-1.5 px-5 py-3 rounded bg-[#18222C] border border-[#2A3A4A] text-slate-100 text-sm hover:border-slate-400 transition-colors"
        >
          <RotateCcw className="w-4 h-4" />
          Replay Level 7
        </button>
        <button
          onClick={onMainMenu}
          className="px-5 py-3 rounded bg-[#121922] border border-[#24303E] text-slate-300 text-sm hover:text-white transition-colors"
        >
          Main Menu
        </button>
      </div>
    </div>
  </div>
);

export const FailureOverlay: React.FC<{
  info: FailureInfo;
  onRetryCheckpoint: () => void;
  onRestartFull: () => void;
  onLevelSelect: () => void;
}> = ({ info, onRetryCheckpoint, onRestartFull, onLevelSelect }) => (
  <div className="fixed inset-0 z-40 bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-4">
    <div className="w-full max-w-md bg-[#161215] border border-red-500/45 rounded p-7">
      <div className="flex items-center gap-2 text-red-400 font-mono text-xs mb-2">
        <AlertTriangle className="w-4 h-4" />
        <span>Containment Breach · Level {info.levelId}</span>
      </div>
      <h2 className="font-display text-2xl font-bold text-slate-50 mb-2">{info.reasonTitle}</h2>
      <p className="text-sm text-slate-300 leading-relaxed mb-6">{info.reasonDetail}</p>

      <div className="flex flex-col gap-2.5">
        {info.canResumeCheckpoint ? (
          <>
            <button
              onClick={onRetryCheckpoint}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded bg-cyan-400 text-slate-950 font-semibold text-sm hover:bg-cyan-300 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Retry Checkpoint (Stage {info.checkpointStageNumber})
            </button>
            <button
              onClick={onRestartFull}
              className="w-full px-4 py-2.5 rounded bg-[#1D222B] border border-[#303949] text-slate-200 text-sm hover:border-slate-400 transition-colors"
            >
              Restart Entire Level
            </button>
          </>
        ) : (
          <button
            onClick={onRestartFull}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded bg-cyan-400 text-slate-950 font-semibold text-sm hover:bg-cyan-300 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Retry Level [R]
          </button>
        )}
        <button
          onClick={onLevelSelect}
          className="w-full py-2 text-xs text-slate-400 hover:text-slate-100 transition-colors"
        >
          Back to Level Selection
        </button>
      </div>
    </div>
  </div>
);

export const ResultsDashboardModal: React.FC<{
  saveData: SaveData;
  onReplayLevel: (levelId: number) => void;
  onClose: () => void;
}> = ({ saveData, onReplayLevel, onClose }) => {
  const summary = saveManager.getCampaignSummary();

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[88vh] overflow-y-auto bg-[#10161F] border border-[#2A3647] rounded p-7">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#222C3A] mb-6">
          <div>
            <p className="font-mono text-xs text-cyan-400 mb-0.5">Laboratory Performance Log</p>
            <h2 className="font-display text-2xl font-bold text-slate-50">
              Results, Mastery & Achievements
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-[#1B2432]"
            aria-label="Close results dashboard"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pb-6 border-b border-[#1E2836] font-mono tabular-nums mb-6">
          <div>
            <div className="text-[11px] text-slate-400">Mastery</div>
            <div className="text-xl font-bold text-emerald-400">{summary.masteryPct}%</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Completed</div>
            <div className="text-xl font-bold text-slate-100">{summary.completedCount}/7</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Total Score</div>
            <div className="text-xl font-bold text-cyan-300">{summary.totalScore}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Avg Accuracy</div>
            <div className="text-xl font-bold text-slate-100">
              {summary.completedCount > 0 ? `${summary.avgAccuracy.toFixed(1)}%` : '—'}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Total Time</div>
            <div className="text-xl font-bold text-slate-100">
              {summary.completedCount > 0 ? formatDuration(summary.totalTimeSec) : '—'}
            </div>
          </div>
        </div>

        {/* Per-Level Records Table */}
        <h3 className="font-display text-sm font-semibold text-slate-200 mb-3">
          Experiment Records
        </h3>
        <div className="overflow-x-auto mb-7">
          <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
            <thead>
              <tr className="border-b border-[#222C3A] text-slate-400">
                <th className="py-2 pr-3 font-medium">Experiment</th>
                <th className="py-2 px-3 font-medium">Grade</th>
                <th className="py-2 px-3 font-medium">Best Time</th>
                <th className="py-2 px-3 font-medium">Accuracy</th>
                <th className="py-2 px-3 font-medium">Efficiency</th>
                <th className="py-2 px-3 font-medium">Score</th>
                <th className="py-2 pl-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {LEVELS.map((lvl) => {
                const rec = saveData.records[lvl.id];
                const unlocked = lvl.id <= saveData.unlockedLevel;
                return (
                  <tr key={lvl.id} className="border-b border-[#1A222E] text-slate-200">
                    <td className="py-2.5 pr-3 font-sans font-medium">
                      <span className="font-mono text-slate-500 mr-2">0{lvl.id}.</span>
                      {lvl.name}
                    </td>
                    <td className="py-2.5 px-3">
                      {rec?.grade ? (
                        <span
                          className={
                            rec.grade === 'S'
                              ? 'text-emerald-400 font-bold'
                              : rec.grade === 'A'
                                ? 'text-cyan-300 font-bold'
                                : 'text-slate-200'
                          }
                        >
                          {rec.grade}
                        </span>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-300">
                      {rec?.completed ? formatDuration(rec.bestTimeSec) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-slate-300">
                      {rec?.completed ? `${rec.bestAccuracyPct.toFixed(1)}%` : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-slate-300">
                      {rec?.completed ? `${rec.bestEfficiencyPct.toFixed(1)}%` : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-slate-300">
                      {rec?.completed ? rec.bestScore : '—'}
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      {unlocked ? (
                        <button
                          onClick={() => onReplayLevel(lvl.id)}
                          className="text-cyan-400 hover:text-cyan-200 transition-colors"
                        >
                          {rec?.completed ? 'Replay' : 'Play'}
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-600">
                          <Lock className="w-3 h-3" />
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Achievements Grid */}
        <h3 className="font-display text-sm font-semibold text-slate-200 mb-3">
          Achievements ({saveData.achievements.length}/{ACHIEVEMENTS.length})
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
          {ACHIEVEMENTS.map((ach) => {
            const earned = saveData.achievements.includes(ach.id);
            return (
              <div
                key={ach.id}
                className={`flex items-start gap-3 p-3 rounded border ${
                  earned
                    ? 'bg-[#122021] border-emerald-500/40 text-slate-100'
                    : 'bg-[#0D121A] border-[#1D2633] text-slate-500'
                }`}
              >
                <Award
                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                    earned ? 'text-emerald-400' : 'text-slate-600'
                  }`}
                />
                <div>
                  <div className="text-xs font-semibold">{ach.title}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{ach.description}</div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded bg-cyan-400 text-slate-950 font-semibold text-sm hover:bg-cyan-300 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export const InstructionsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-4">
    <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto bg-[#111720] border border-[#2A3647] rounded p-7">
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#222C3A] mb-5">
        <h2 className="font-display text-xl font-bold text-slate-50">
          Instructions & Controls Guide
        </h2>
        <button
          onClick={onClose}
          className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-[#1B2432]"
          aria-label="Close instructions"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="space-y-4 text-sm text-slate-300 leading-relaxed">
        <div>
          <h3 className="font-display font-semibold text-slate-100 mb-1">
            1. Precision Micrometer & Thermal Expansion
          </h3>
          <p>
            Bridges telescope directly with your micrometer reading (<strong>0.50 mm</strong> pitch sleeve + <strong>0.01 mm</strong> thimble drum). In heated chambers (&gt; 20 °C), metallic bridges expand via{' '}
            <code className="font-mono text-amber-300">ΔL = L₀ · α · ΔT</code>. Dial your mechanical spindle below target so <strong>Effective = Mech + ΔT</strong> matches the target! Use the torque-limited <strong>Ratchet Stop (Z/C)</strong> for 0.01 mm micro-steps.
          </p>
        </div>

        <div>
          <h3 className="font-display font-semibold text-slate-100 mb-1">
            2. Exponential Isotope Decay & Lead Shielding
          </h3>
          <p>
            Radioactive emitters obey{' '}
            <code className="font-mono text-emerald-300">I(t) = I₀ · (0.5)^(t / T½)</code> with distinct reactivation ramps. Cross during the <strong>SAFE</strong> window, or press <strong>H</strong> (or click the shutter) to temporarily deploy a <strong>Lead Radiation Shield</strong> that clips the beam using Battery A.
          </p>
        </div>

        <div>
          <h3 className="font-display font-semibold text-slate-100 mb-1">
            3. Magnetic Polarity, Field Strength & Dual Batteries
          </h3>
          <p>
            Press <strong>F</strong> to switch between <strong>Positive (+)</strong> amber and <strong>Negative (−)</strong> cyan routes, and <strong>V</strong> to adjust coil field strength (<strong>0.7× / 1.0× / 1.4×</strong>). Roll through cyan inductive rings to recharge. Press <strong>X</strong> to transfer energy between Battery A &amp; B (85% eff.), or <strong>G</strong> for Emergency Capacitor recovery.
          </p>
        </div>

        <div className="pt-4 border-t border-[#222C3A]">
          <h3 className="font-display font-semibold text-slate-100 mb-3">Keyboard & Mouse Controls</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-2 gap-x-6 font-mono text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Drag / Scroll Thimble</span>
              <span className="text-slate-100">Rotate Micrometer</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Q / E</span>
              <span className="text-slate-100">Coarse (±0.50 mm)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">A / D or ← / →</span>
              <span className="text-slate-100">Fine (±0.05 mm)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Z / C</span>
              <span className="text-slate-100">Ratchet (±0.01 mm)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Space</span>
              <span className="text-slate-100">Lock / Next / Release</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Enter / Click Marble</span>
              <span className="text-slate-100">Release Marble</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Tab or 1 / 2</span>
              <span className="text-slate-100">Switch Micrometer</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">F / V</span>
              <span className="text-slate-100">Polarity / Field Strength</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">H / Shift</span>
              <span className="text-slate-100">Lead Shield / Dash</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">X / G</span>
              <span className="text-slate-100">Transfer / Capacitor</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">R / Shift+R</span>
              <span className="text-slate-100">Restart / Reset Spindle</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">P / Esc</span>
              <span className="text-slate-100">Pause Game</span>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6 flex justify-end">
        <button
          onClick={onClose}
          className="px-5 py-2 rounded bg-cyan-400 text-slate-950 font-semibold text-sm hover:bg-cyan-300 transition-colors"
        >
          Got It
        </button>
      </div>
    </div>
  </div>
);

export const SettingsModal: React.FC<{
  settings: PlayerSettings;
  onUpdate: (partial: Partial<PlayerSettings>) => void;
  onResetSave: () => void;
  onClose: () => void;
}> = ({ settings, onUpdate, onResetSave, onClose }) => {
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#111720] border border-[#2A3647] rounded p-6 max-h-[88vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-4 border-b border-[#222C3A] mb-5">
          <h2 className="font-display text-xl font-bold text-slate-50">Settings</h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-[#1B2432]"
            aria-label="Close settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4 text-sm">
          <div>
            <div className="flex justify-between text-xs font-mono mb-1.5">
              <span className="text-slate-300">Master Volume</span>
              <span className="text-slate-400 tabular-nums">{Math.round(settings.masterVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.masterVolume}
              onChange={(e) => onUpdate({ masterVolume: parseFloat(e.target.value) })}
              className="w-full lab-slider"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-mono mb-1.5">
              <span className="text-slate-300">Mechanical SFX</span>
              <span className="text-slate-400 tabular-nums">{Math.round(settings.sfxVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.sfxVolume}
              onChange={(e) => onUpdate({ sfxVolume: parseFloat(e.target.value) })}
              className="w-full lab-slider"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-mono mb-1.5">
              <span className="text-slate-300">Reactor Ambience</span>
              <span className="text-slate-400 tabular-nums">{Math.round(settings.ambienceVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.ambienceVolume}
              onChange={(e) => onUpdate({ ambienceVolume: parseFloat(e.target.value) })}
              className="w-full lab-slider"
            />
          </div>

          <div className="pt-2 space-y-2.5 border-t border-[#1E2735]">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-slate-300">Mute All Audio</span>
              <input
                type="checkbox"
                checked={settings.muted}
                onChange={(e) => onUpdate({ muted: e.target.checked })}
                className="w-4 h-4 accent-cyan-400"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-slate-300">Bridge Alignment Guides</span>
              <input
                type="checkbox"
                checked={settings.showTrajectoryGuides}
                onChange={(e) => onUpdate({ showTrajectoryGuides: e.target.checked })}
                className="w-4 h-4 accent-cyan-400"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-slate-300">Previous Attempt Ghost Trail</span>
              <input
                type="checkbox"
                checked={settings.showGhostReplay}
                onChange={(e) => onUpdate({ showGhostReplay: e.target.checked })}
                className="w-4 h-4 accent-cyan-400"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-slate-300">Subtle Camera Tracking</span>
              <input
                type="checkbox"
                checked={settings.cameraTracking}
                onChange={(e) => onUpdate({ cameraTracking: e.target.checked })}
                className="w-4 h-4 accent-cyan-400"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-slate-300">Controlled Camera Shake</span>
              <input
                type="checkbox"
                checked={settings.cameraShake}
                onChange={(e) => onUpdate({ cameraShake: e.target.checked })}
                className="w-4 h-4 accent-cyan-400"
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-slate-300">Reduced Background Motion</span>
              <input
                type="checkbox"
                checked={settings.reducedMotion}
                onChange={(e) => onUpdate({ reducedMotion: e.target.checked })}
                className="w-4 h-4 accent-cyan-400"
              />
            </label>
          </div>

          <div className="pt-4 border-t border-[#1E2735]">
            {!confirmReset ? (
              <button
                onClick={() => setConfirmReset(true)}
                className="flex items-center gap-1.5 text-xs text-red-400 hover:text-red-300 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Reset Saved Progress
              </button>
            ) : (
              <div className="flex items-center justify-between gap-2 bg-red-950/35 border border-red-500/40 rounded px-3 py-2">
                <span className="text-xs text-red-200">Erase all unlocked levels & records?</span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => {
                      onResetSave();
                      setConfirmReset(false);
                    }}
                    className="px-2.5 py-1 text-xs font-semibold rounded bg-red-500 text-white hover:bg-red-400"
                  >
                    Erase
                  </button>
                  <button
                    onClick={() => setConfirmReset(false)}
                    className="px-2 py-1 text-xs text-slate-300 hover:text-white"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded bg-cyan-400 text-slate-950 font-semibold text-sm hover:bg-cyan-300 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

export const CreditsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-4">
    <div className="w-full max-w-md bg-[#111720] border border-[#2A3647] rounded p-6">
      <div className="flex items-center justify-between pb-4 border-b border-[#222C3A] mb-5">
        <h2 className="font-display text-xl font-bold text-slate-50">Credits</h2>
        <button
          onClick={onClose}
          className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-[#1B2432]"
          aria-label="Close credits"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
      <div className="space-y-4 text-sm text-slate-300 leading-relaxed">
        <div>
          <p className="font-display font-bold text-base text-slate-100">ISOTOPE MICROMETER</p>
          <p className="font-mono text-xs text-cyan-400">The Precision Decay Protocol</p>
        </div>
        <p>
          A competition-grade seven-level 2D physics and mechanical engineering puzzle game combining metric micrometer spindle geometry, linear thermal expansion, exponential radioactive decay mathematics, lead radiation shielding, CCD rigid-body kinematics, magnetic field tuning, and dual-battery resource strategy.
        </p>
        <div className="pt-3 border-t border-[#1E2735] space-y-1.5 text-xs font-mono text-slate-400">
          <div>Physics · 120 Hz Fixed-Timestep + Adaptive CCD Sub-Stepping</div>
          <div>Rendering · Parallax HTML5 Canvas 2D & Zero-Allocation Particle Pool</div>
          <div>Audio · Synthesized Web Audio API Laboratory Suite</div>
          <div>Typography · Archivo · DM Sans · JetBrains Mono</div>
        </div>
      </div>
      <div className="mt-6 flex justify-end">
        <button
          onClick={onClose}
          className="px-5 py-2 rounded bg-[#1A2433] border border-[#2F3F54] text-slate-100 text-sm hover:border-cyan-400 transition-colors"
        >
          Close
        </button>
      </div>
    </div>
  </div>
);
