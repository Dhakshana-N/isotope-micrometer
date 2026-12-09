import React from 'react';
import { ArrowLeft, Award, CheckCircle2, Lock, Play, RotateCcw } from 'lucide-react';
import { LEVELS } from '../levels/levelsData';
import { EnvironmentTheme, SaveData } from '../types/game';
import { saveManager } from '../core/SaveManager';

interface LevelSelectorProps {
  saveData: SaveData;
  onSelectLevel: (levelId: number) => void;
  onOpenDashboard: () => void;
  onBack: () => void;
}

function LevelSchematicIcon({ theme, locked }: { theme: EnvironmentTheme; locked: boolean }) {
  const stroke = locked ? '#475569' : '#22D3EE';
  const secondary = locked ? '#334155' : '#34D399';
  const warn = locked ? '#334155' : '#F59E0B';

  return (
    <svg viewBox="0 0 120 44" className="w-full h-10 mb-3 opacity-90" aria-hidden="true">
      {theme === 'calibration' && (
        <>
          <line x1="6" y1="22" x2="40" y2="26" stroke="#64748B" strokeWidth="3" />
          <line x1="40" y1="26" x2="78" y2="30" stroke={stroke} strokeWidth="3" strokeDasharray="4 2" />
          <line x1="78" y1="30" x2="114" y2="34" stroke="#64748B" strokeWidth="3" />
          <circle cx="18" cy="18" r="4" fill={secondary} />
          <circle cx="104" cy="27" r="6" fill="none" stroke={secondary} strokeWidth="1.5" />
        </>
      )}
      {theme === 'dual_lane' && (
        <>
          <line x1="6" y1="12" x2="42" y2="14" stroke="#64748B" strokeWidth="2.5" />
          <line x1="42" y1="14" x2="72" y2="16" stroke={stroke} strokeWidth="2.5" />
          <line x1="72" y1="16" x2="114" y2="18" stroke="#64748B" strokeWidth="2.5" />
          <line x1="6" y1="32" x2="36" y2="34" stroke="#64748B" strokeWidth="2.5" />
          <line x1="36" y1="34" x2="82" y2="36" stroke={warn} strokeWidth="2.5" />
          <line x1="82" y1="36" x2="114" y2="38" stroke="#64748B" strokeWidth="2.5" />
        </>
      )}
      {theme === 'isotope_lab' && (
        <>
          <line x1="6" y1="28" x2="114" y2="34" stroke="#64748B" strokeWidth="2.5" />
          <line x1="42" y1="4" x2="42" y2="40" stroke={secondary} strokeWidth="5" strokeOpacity="0.45" />
          <line x1="80" y1="4" x2="80" y2="40" stroke={secondary} strokeWidth="3" strokeDasharray="3 3" />
          <path d="M 10 18 Q 22 6 34 18" fill="none" stroke={secondary} strokeWidth="1.2" />
        </>
      )}
      {theme === 'magnetic' && (
        <>
          <line x1="6" y1="22" x2="42" y2="22" stroke="#64748B" strokeWidth="2.5" />
          <line x1="42" y1="22" x2="66" y2="10" stroke={warn} strokeWidth="2.5" />
          <line x1="66" y1="10" x2="114" y2="12" stroke="#64748B" strokeWidth="2" />
          <line x1="42" y1="22" x2="66" y2="34" stroke={stroke} strokeWidth="2" strokeDasharray="3 3" />
          <line x1="66" y1="34" x2="114" y2="36" stroke="#64748B" strokeWidth="2" />
          <circle cx="42" cy="22" r="4" fill={warn} />
        </>
      )}
      {theme === 'quantum_drift' && (
        <>
          <circle cx="60" cy="22" r="18" fill="none" stroke={stroke} strokeOpacity="0.3" strokeDasharray="5 4" />
          <line x1="8" y1="22" x2="36" y2="24" stroke="#64748B" strokeWidth="2.5" />
          <line x1="44" y1="18" x2="76" y2="21" stroke={stroke} strokeWidth="3" />
          <line x1="60" y1="8" x2="60" y2="36" stroke={stroke} strokeWidth="1" strokeDasharray="2 2" />
          <line x1="84" y1="26" x2="112" y2="28" stroke="#64748B" strokeWidth="2.5" />
        </>
      )}
      {theme === 'reactor_overload' && (
        <>
          <line x1="6" y1="24" x2="114" y2="24" stroke={warn} strokeWidth="2.5" strokeOpacity="0.6" />
          <rect x="20" y="10" width="18" height="24" fill="none" stroke={warn} strokeWidth="1.5" />
          <rect x="23" y="20" width="12" height="11" fill={warn} fillOpacity="0.55" />
          <polygon points="74,8 66,22 73,22 69,36 82,19 74,19" fill={stroke} />
        </>
      )}
      {theme === 'central_core' && (
        <>
          <circle cx="60" cy="22" r="19" fill="none" stroke={stroke} strokeWidth="1.8" strokeDasharray="10 5" />
          <circle cx="60" cy="22" r="12" fill="none" stroke={secondary} strokeWidth="1.5" strokeDasharray="6 4" />
          <circle cx="60" cy="22" r="5" fill={secondary} />
          <line x1="6" y1="22" x2="38" y2="22" stroke="#64748B" strokeWidth="2" />
          <line x1="82" y1="22" x2="114" y2="22" stroke="#64748B" strokeWidth="2" />
        </>
      )}
    </svg>
  );
}

function formatTime(sec: number | null): string {
  if (sec === null) return '—';
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1).padStart(4, '0');
  return `${m}:${s}`;
}

export const LevelSelector: React.FC<LevelSelectorProps> = ({
  saveData,
  onSelectLevel,
  onOpenDashboard,
  onBack,
}) => {
  const summary = saveManager.getCampaignSummary();

  return (
    <div className="w-full h-full overflow-y-auto bg-[#0A0E14] text-slate-100 px-6 sm:px-12 py-8">
      <div className="max-w-[1320px] mx-auto">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#1F2937] mb-8">
          <div>
            <p className="font-mono text-xs text-cyan-400 mb-1 tabular-nums">
              Experiment Progression · {summary.completedCount}/7 Completed · {summary.masteryPct}% Mastery
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-50">
              Select Containment Chamber
            </h1>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={onOpenDashboard}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded bg-[#141B25] border border-[#2A3647] text-slate-200 hover:border-cyan-400 transition-colors whitespace-nowrap"
            >
              <Award className="w-4 h-4 text-emerald-400" />
              Results &amp; Mastery
            </button>
            <button
              onClick={onBack}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium rounded bg-[#141B25] border border-[#2A3647] text-slate-200 hover:border-slate-400 transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              Main Menu
            </button>
          </div>
        </div>

        {/* 7-Level Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {LEVELS.map((lvl) => {
            const isUnlocked = lvl.id <= saveData.unlockedLevel;
            const rec = saveData.records[lvl.id];
            const isCompleted = Boolean(rec?.completed);
            const isFinal = lvl.id === 7;

            return (
              <div
                key={lvl.id}
                className={`flex flex-col justify-between p-5 rounded border transition-colors ${
                  isFinal && isUnlocked
                    ? 'bg-[#0E181A] border-emerald-500/45 xl:col-span-2'
                    : isUnlocked
                      ? 'bg-[#111720] border-[#253041] hover:border-cyan-400/60'
                      : 'bg-[#0D1118] border-[#1A222E] opacity-65'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs font-mono mb-2">
                    <span className={isUnlocked ? 'text-cyan-400' : 'text-slate-500'}>
                      0{lvl.id}. {lvl.difficultyLabel}
                    </span>
                    {isCompleted ? (
                      <span className="flex items-center gap-1 text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Grade {rec.grade ?? 'A'}
                      </span>
                    ) : !isUnlocked ? (
                      <span className="flex items-center gap-1 text-slate-500">
                        <Lock className="w-3.5 h-3.5" />
                        Locked
                      </span>
                    ) : (
                      <span className="text-slate-400">Unlocked</span>
                    )}
                  </div>

                  <LevelSchematicIcon theme={lvl.theme} locked={!isUnlocked} />

                  <h2 className="font-display text-lg font-bold text-slate-100 leading-snug">
                    {lvl.name}
                  </h2>
                  <p className="text-xs text-slate-400 mt-1 mb-3 leading-relaxed">
                    {lvl.description}
                  </p>

                  {/* Zero-pill inline metadata */}
                  <div className="text-[11px] font-mono text-slate-500 mb-4">
                    {lvl.mechanicsTags.join(' · ')}
                  </div>
                </div>

                <div>
                  {isCompleted && rec && (
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400 pt-3 border-t border-[#1E2735] mb-3">
                      <span>Best {formatTime(rec.bestTimeSec)}</span>
                      <span>Score {rec.bestScore}</span>
                      <span>{rec.bestAccuracyPct.toFixed(0)}% Acc</span>
                    </div>
                  )}

                  <button
                    onClick={() => isUnlocked && onSelectLevel(lvl.id)}
                    disabled={!isUnlocked}
                    className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                      !isUnlocked
                        ? 'bg-[#141A23] text-slate-500 cursor-not-allowed'
                        : isCompleted
                          ? 'bg-[#192331] border border-[#2F3F54] text-slate-100 hover:border-cyan-400'
                          : isFinal
                            ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                            : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                    }`}
                  >
                    {!isUnlocked ? (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        Complete Level {lvl.id - 1}
                      </>
                    ) : isCompleted ? (
                      <>
                        <RotateCcw className="w-3.5 h-3.5" />
                        Replay Experiment
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Enter Chamber
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
