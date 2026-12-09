import React from 'react';
import { Pause, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { GameHUDSnapshot } from '../types/game';

interface GameHUDProps {
  hud: GameHUDSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onRestart: () => void;
  onPause: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  muted,
  onToggleMute,
  onRestart,
  onPause,
}) => {
  const timerUrgent = hud.timeRemainingSec !== null && hud.timeRemainingSec <= 20;
  const isHot = hud.ambientTempC >= 25.0;

  return (
    <header className="shrink-0 bg-[#0E131B] border-b border-[#222C3A] px-4 py-2 select-none">
      <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4">
        {/* Left: Level Identity, Stage Progress & Emergency/Temp Metadata */}
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-mono text-xs font-semibold text-cyan-400 whitespace-nowrap shrink-0">
            Level {hud.levelId}/7
          </span>
          <span className="text-slate-600" aria-hidden="true">
            ·
          </span>
          <h1 className="font-display text-sm sm:text-base font-bold text-slate-100 truncate">
            {hud.levelName}
          </h1>
          {hud.stageCount > 1 && (
            <>
              <span className="text-slate-600 hidden md:inline" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-xs text-emerald-400 whitespace-nowrap shrink-0 hidden md:inline">
                Stage {hud.stageIndex + 1}/{hud.stageCount}
              </span>
            </>
          )}
          {isHot && (
            <>
              <span className="text-slate-600 hidden xl:inline" aria-hidden="true">
                ·
              </span>
              <span
                className={`font-mono text-xs tabular-nums whitespace-nowrap shrink-0 hidden xl:inline ${
                  hud.ambientTempC >= 38 ? 'text-amber-400 font-semibold' : 'text-amber-300/80'
                }`}
                title="Chamber temperature causing linear thermal bridge expansion ΔL = L·α·(T−20°C)"
              >
                {hud.ambientTempC.toFixed(1)} °C
              </span>
            </>
          )}
          {hud.emergencyProtocol && (
            <span className="font-mono text-[11px] font-semibold text-amber-400 whitespace-nowrap shrink-0 hidden 2xl:inline">
              · EMERGENCY
            </span>
          )}
        </div>

        {/* Center: Dual Batteries, Decay Status, Timer, Marbles */}
        <div className="hidden lg:flex items-center gap-4 font-mono tabular-nums text-xs">
          {hud.batteryEnabled && (
            <div className="flex items-center gap-2" title="Battery A: Mechanical calibration, polarity & shield energy">
              <span className={hud.batteryALow ? 'text-amber-400 font-semibold' : 'text-slate-400'}>
                Bat A
              </span>
              <div className="w-16 h-2 bg-[#1B2330] rounded-xs overflow-hidden border border-[#2A3647]">
                <div
                  className={`h-full transition-all duration-150 ${
                    hud.batteryALow ? 'bg-amber-400' : 'bg-cyan-400'
                  }`}
                  style={{ width: `${Math.max(0, Math.min(100, hud.batteryA))}%` }}
                />
              </div>
              <span className={`w-8 text-right ${hud.batteryALow ? 'text-amber-400 font-bold' : 'text-slate-200'}`}>
                {hud.batteryA}%
              </span>
            </div>
          )}

          {hud.batteryEnabled && hud.dashEnabled && (
            <div className="flex items-center gap-2" title="Battery B: High-speed marble dash energy">
              <span className={hud.batteryBLow ? 'text-amber-400 font-semibold' : 'text-slate-400'}>
                Bat B
              </span>
              <div className="w-14 h-2 bg-[#1B2330] rounded-xs overflow-hidden border border-[#2A3647]">
                <div
                  className={`h-full transition-all duration-150 ${
                    hud.batteryBLow ? 'bg-amber-400' : 'bg-emerald-400'
                  }`}
                  style={{ width: `${Math.max(0, Math.min(100, hud.batteryB))}%` }}
                />
              </div>
              <span className={`w-8 text-right ${hud.batteryBLow ? 'text-amber-400 font-bold' : 'text-slate-200'}`}>
                {hud.batteryB}%
              </span>
            </div>
          )}

          {hud.emitters.length > 0 && (
            <div className="flex items-center gap-2.5 text-slate-300 border-l border-[#222C3A] pl-3.5">
              {hud.emitters.map((em) => (
                <span
                  key={em.id}
                  className="whitespace-nowrap"
                  title={`${em.isotopeName}: T½ = ${em.halfLifeSec}s, λ = ${em.decayConstantLambda}/s`}
                >
                  <span className="text-slate-400">{em.isotopeName}</span>{' '}
                  <strong
                    className={
                      em.shielded
                        ? 'text-cyan-300'
                        : em.state === 'SAFE'
                          ? 'text-emerald-400'
                          : em.state === 'CHARGING'
                            ? 'text-amber-400'
                            : 'text-red-400'
                    }
                  >
                    {em.shielded
                      ? 'SHLD'
                      : em.state === 'SAFE'
                        ? `SAFE ${em.secondsToStateChange.toFixed(1)}s`
                        : em.state === 'CHARGING'
                          ? `REACT ${em.secondsToStateChange.toFixed(1)}s`
                          : `${Math.round(em.intensity * 100)}%`}
                  </strong>
                </span>
              ))}
            </div>
          )}

          <div className="text-slate-300 border-l border-[#222C3A] pl-3.5 whitespace-nowrap">
            Marbles{' '}
            <strong className="text-slate-100">
              {hud.deliveredCount}/{hud.totalMarbles}
            </strong>
          </div>

          <div className="border-l border-[#222C3A] pl-3.5 whitespace-nowrap">
            {hud.timeRemainingSec !== null ? (
              <span className={timerUrgent ? 'text-red-400 font-bold' : 'text-slate-200'}>
                {formatTime(hud.timeRemainingSec)}
              </span>
            ) : (
              <span className="text-slate-400">{formatTime(hud.elapsedSec)}</span>
            )}
          </div>
        </div>

        {/* Right: Quick Action Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={onToggleMute}
            className="p-1.5 rounded bg-[#141B25] border border-[#263140] text-slate-300 hover:text-white hover:border-slate-500 transition-colors"
            title={muted ? 'Unmute audio' : 'Mute audio'}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            onClick={onRestart}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded bg-[#141B25] border border-[#263140] text-slate-200 hover:border-slate-500 transition-colors whitespace-nowrap"
            title="Restart (R)"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Restart</span>
          </button>
          <button
            onClick={onPause}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded bg-[#1A2433] border border-[#304055] text-slate-100 hover:border-cyan-400 transition-colors whitespace-nowrap"
            title="Pause (P / Esc)"
          >
            <Pause className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Pause</span>
          </button>
        </div>
      </div>

      {/* Single-line objective & transient banner */}
      <div className="max-w-[1440px] mx-auto mt-1.5 pt-1.5 border-t border-[#1A222E] flex items-center justify-between gap-4 text-xs">
        <p className="text-slate-300 truncate">
          <span className="text-slate-500 font-medium mr-2">Objective</span>
          {hud.objective}
        </p>
        {hud.activeBanner ? (
          <span
            className={`font-mono text-[11px] font-semibold whitespace-nowrap shrink-0 ${
              hud.activeBanner.tone === 'success'
                ? 'text-emerald-400'
                : hud.activeBanner.tone === 'warning'
                  ? 'text-amber-400'
                  : hud.activeBanner.tone === 'danger'
                    ? 'text-red-400'
                    : 'text-cyan-300'
            }`}
          >
            {hud.activeBanner.text}
          </span>
        ) : hud.tip ? (
          <span className="text-slate-500 text-[11px] truncate hidden xl:inline">{hud.tip}</span>
        ) : null}
      </div>
    </header>
  );
};
