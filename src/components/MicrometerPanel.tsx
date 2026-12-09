import React, { useRef, useState } from 'react';
import { ArrowLeftRight, BatteryCharging, Lock, Magnet, Play, RotateCcw, Shield, Zap } from 'lucide-react';
import { GameHUDSnapshot, MicrometerSnapshot } from '../types/game';

interface MicrometerPanelProps {
  hud: GameHUDSnapshot;
  onSelectMicrometer: (index: number) => void;
  onAdjust: (deltaMm: number, mode: 'fine' | 'coarse' | 'drag') => void;
  onRatchetStep: (direction?: -1 | 1) => void;
  onConfirmLock: () => void;
  onResetCalibration: () => void;
  onReleaseMarble: (slotIndex?: number) => void;
  onReleaseAll: () => void;
  onTogglePolarity: () => void;
  onCycleMagneticStrength: () => void;
  onToggleShield: (index?: number) => void;
  onTransferEnergy: () => void;
  onEmergencyRecovery: () => void;
  onDash: () => void;
}

function BarrelMicrometerVisual({
  mic,
  onAdjust,
}: {
  mic: MicrometerSnapshot;
  onAdjust: (deltaMm: number, mode: 'fine' | 'coarse' | 'drag') => void;
}) {
  const dragRef = useRef<{ active: boolean; lastY: number; lastX: number; accum: number }>({
    active: false,
    lastY: 0,
    lastX: 0,
    accum: 0,
  });
  const [dragging, setDragging] = useState(false);

  const sleeveStartX = 112;
  const pxPerMm = 7.0;
  const thimbleX = sleeveStartX + mic.valueMm * pxPerMm;
  // Target mechanical position on sleeve compensates for thermal expansion ΔL
  const compensatedTargetMm = Math.max(mic.minMm, Math.min(mic.maxMm, mic.targetMm - mic.thermalOffsetMm));
  const targetX = sleeveStartX + compensatedTargetMm * pxPerMm;
  const tolPx = Math.max(2, mic.toleranceMm * pxPerMm);

  const fracDiv = ((mic.valueMm % 0.5) / 0.5) * 50;
  const inTolerance = Math.abs(mic.errorMm) <= mic.toleranceMm + 0.0001;

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (mic.locked) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { active: true, lastY: e.clientY, lastX: e.clientX, accum: 0 };
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current.active || mic.locked) return;
    const dy = dragRef.current.lastY - e.clientY;
    const dx = e.clientX - dragRef.current.lastX;
    dragRef.current.lastY = e.clientY;
    dragRef.current.lastX = e.clientX;
    const deltaMm = dx * 0.045 + dy * 0.012;
    dragRef.current.accum += deltaMm;
    if (Math.abs(dragRef.current.accum) >= 0.01) {
      const step = Math.round(dragRef.current.accum * 100) / 100;
      dragRef.current.accum -= step;
      onAdjust(step, 'drag');
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragRef.current.active) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      dragRef.current.active = false;
      setDragging(false);
    }
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    if (mic.locked) return;
    e.preventDefault();
    const step = e.shiftKey ? 0.25 : e.altKey ? 0.01 : 0.05;
    onAdjust(e.deltaY < 0 ? step : -step, e.shiftKey ? 'coarse' : 'fine');
  };

  const sleeveTicks: React.ReactNode[] = [];
  for (let mm = 0; mm <= 25; mm += 0.5) {
    const x = sleeveStartX + mm * pxPerMm;
    const isWhole = mm % 1 === 0;
    const isMajor = mm % 5 === 0;
    if (x > thimbleX + 1) continue;
    sleeveTicks.push(
      <line
        key={`t-${mm}`}
        x1={x}
        y1={42}
        x2={x}
        y2={isMajor ? 24 : isWhole ? 31 : 50}
        stroke={isMajor ? '#E2E8F0' : '#94A3B8'}
        strokeWidth={isMajor ? 1.3 : 0.9}
      />
    );
    if (isMajor && x < thimbleX - 6) {
      sleeveTicks.push(
        <text
          key={`lbl-${mm}`}
          x={x}
          y={20}
          fill="#CBD5E1"
          fontSize="8.5"
          fontFamily="JetBrains Mono, monospace"
          textAnchor="middle"
        >
          {mm}
        </text>
      );
    }
  }

  const thimbleMarks: React.ReactNode[] = [];
  const centerDiv = Math.round(fracDiv);
  for (let offset = -7; offset <= 7; offset++) {
    const divVal = ((centerDiv + offset) % 50 + 50) % 50;
    const diff = centerDiv + offset - fracDiv;
    const y = 42 - diff * 3.8;
    if (y < 14 || y > 70) continue;
    const isFive = divVal % 5 === 0;
    thimbleMarks.push(
      <g key={`td-${offset}`}>
        <line
          x1={thimbleX + 1}
          y1={y}
          x2={thimbleX + (isFive ? 17 : 10)}
          y2={y}
          stroke={isFive ? '#F8FAFC' : '#94A3B8'}
          strokeWidth={isFive ? 1.2 : 0.8}
        />
        {isFive && (
          <text
            x={thimbleX + 21}
            y={y + 3}
            fill="#CBD5E1"
            fontSize="7.5"
            fontFamily="JetBrains Mono, monospace"
          >
            {divVal.toString().padStart(2, '0')}
          </text>
        )}
      </g>
    );
  }

  const knurlX = thimbleX + 36;
  const knurlLines: React.ReactNode[] = [];
  for (let kx = 0; kx < 44; kx += 5) {
    knurlLines.push(
      <line
        key={`k-${kx}`}
        x1={knurlX + kx}
        y1={14}
        x2={knurlX + kx}
        y2={70}
        stroke="rgba(15, 23, 42, 0.55)"
        strokeWidth="1.5"
      />
    );
  }

  // Normalized error bar indicator (-2 mm .. +2 mm window)
  const errClamped = Math.max(-2, Math.min(2, mic.errorMm));
  const errBarPct = 50 + (errClamped / 2) * 50;
  const tolHalfPct = Math.min(48, (mic.toleranceMm / 2) * 50);

  return (
    <div className="w-full max-w-[430px] flex flex-col gap-1">
      <svg
        viewBox="0 0 390 80"
        className={`w-full h-[68px] select-none touch-none rounded border transition-colors ${
          mic.locked
            ? 'border-emerald-500/45 bg-[#0D1614] cursor-default'
            : dragging
              ? 'border-cyan-400 bg-[#0D141D] cursor-grabbing'
              : 'border-[#263140] bg-[#0B1017] cursor-grab hover:border-slate-500'
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        role="slider"
        aria-label={`${mic.label} micrometer spindle`}
        aria-valuemin={mic.minMm}
        aria-valuemax={mic.maxMm}
        aria-valuenow={mic.valueMm}
      >
        <defs>
          <linearGradient id="metalSleeve" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#334155" />
            <stop offset="42%" stopColor="#475569" />
            <stop offset="100%" stopColor="#1E293B" />
          </linearGradient>
          <linearGradient id="metalThimble" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#475569" />
            <stop offset="38%" stopColor="#64748B" />
            <stop offset="100%" stopColor="#1E293B" />
          </linearGradient>
          <linearGradient id="spindleGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#94A3B8" />
            <stop offset="50%" stopColor="#E2E8F0" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
        </defs>

        <rect x="10" y="16" width="16" height="48" rx="2" fill="#1E293B" stroke="#64748B" strokeWidth="1.2" />
        <rect x="26" y="31" width="10" height="18" fill="#94A3B8" />

        <line x1="36" y1="40" x2={36 + mic.spindleRatio * 48} y2="40" stroke="#22D3EE" strokeWidth="1" strokeDasharray="2 2" />
        <rect
          x={36 + mic.spindleRatio * 48}
          y="32"
          width={62 - mic.spindleRatio * 48}
          height="16"
          fill="url(#spindleGrad)"
        />

        <rect
          x="96"
          y="20"
          width="16"
          height="40"
          rx="2"
          fill={mic.locked ? '#065F46' : '#263140'}
          stroke={mic.locked ? '#34D399' : '#64748B'}
          strokeWidth="1.2"
        />

        <rect x={sleeveStartX} y="21" width="180" height="38" fill="url(#metalSleeve)" stroke="#475569" strokeWidth="1" />

        {/* Compensated target tolerance band */}
        <rect
          x={targetX - tolPx}
          y="51"
          width={tolPx * 2}
          height="8"
          fill={mic.locked || inTolerance ? 'rgba(52, 211, 153, 0.55)' : 'rgba(245, 158, 11, 0.45)'}
        />
        <line
          x1={targetX}
          y1="49"
          x2={targetX}
          y2="62"
          stroke={mic.locked || inTolerance ? '#34D399' : '#F59E0B'}
          strokeWidth="1.6"
        />

        <line x1={sleeveStartX} y1="42" x2={292} y2="42" stroke="#E2E8F0" strokeWidth="1.2" />
        {sleeveTicks}

        <polygon
          points={`${thimbleX},20 ${thimbleX + 14},10 ${thimbleX + 82},10 ${thimbleX + 82},70 ${thimbleX + 14},70 ${thimbleX},60`}
          fill="url(#metalThimble)"
          stroke={mic.locked ? '#34D399' : inTolerance ? '#6EE7B7' : dragging ? '#22D3EE' : '#94A3B8'}
          strokeWidth="1.4"
        />
        <line x1={thimbleX + 35} y1="10" x2={thimbleX + 35} y2="70" stroke="#0F172A" strokeWidth="1.2" />
        {thimbleMarks}
        {knurlLines}

        {/* Torque-limited ratchet stop knob */}
        <rect
          x={thimbleX + 82}
          y="23"
          width="14"
          height="34"
          rx="2"
          fill={mic.ratchetSlipped ? '#065F46' : '#334155'}
          stroke={mic.ratchetSlipped ? '#34D399' : '#64748B'}
          strokeWidth="1.2"
        />

        <text x="14" y="74" fill="rgba(148,163,184,0.68)" fontSize="7.5" fontFamily="JetBrains Mono, monospace">
          SLEEVE {mic.mainScaleMm.toFixed(1)} + THIMBLE {mic.thimbleScaleMm.toFixed(2)}
        </text>
      </svg>

      {/* Precision measurement error bar (-2.0 .. +2.0 mm) */}
      <div className="relative h-1.5 bg-[#151D27] rounded-xs overflow-hidden border border-[#243041]">
        <div
          className="absolute top-0 bottom-0 bg-emerald-500/35"
          style={{ left: `${50 - tolHalfPct}%`, width: `${tolHalfPct * 2}%` }}
        />
        <div className="absolute top-0 bottom-0 left-1/2 w-[1px] bg-slate-400/60" />
        <div
          className={`absolute top-0 bottom-0 w-1.5 -translate-x-1/2 transition-all duration-75 ${
            mic.locked || inTolerance ? 'bg-emerald-400' : 'bg-amber-400'
          }`}
          style={{ left: `${errBarPct}%` }}
        />
      </div>
    </div>
  );
}

export const MicrometerPanel: React.FC<MicrometerPanelProps> = ({
  hud,
  onSelectMicrometer,
  onAdjust,
  onRatchetStep,
  onConfirmLock,
  onResetCalibration,
  onReleaseMarble,
  onReleaseAll,
  onTogglePolarity,
  onCycleMagneticStrength,
  onToggleShield,
  onTransferEnergy,
  onEmergencyRecovery,
  onDash,
}) => {
  const mic = hud.micrometers[hud.selectedMicrometerIndex] ?? hud.micrometers[0];
  if (!mic) return null;

  const inTolerance = Math.abs(mic.errorMm) <= mic.toleranceMm + 0.0001;
  const readyMarbles = hud.marbles.filter((m) => m.status === 'READY');
  const rollingCount = hud.marbles.filter((m) => m.status === 'ROLLING').length;
  const sign = mic.errorMm > 0 ? '+' : '';
  const hasThermal = Math.abs(mic.thermalOffsetMm) >= 0.01;
  const primaryShield = hud.shields[0];

  return (
    <div className="shrink-0 bg-[#10151D] border-t border-[#222C3A] px-3 sm:px-4 py-2">
      <div className="max-w-[1440px] mx-auto flex flex-wrap lg:flex-nowrap items-center justify-between gap-3">
        {/* Zone 1: Selector & Numerical Readout */}
        <div className="flex flex-col gap-1 min-w-[230px]">
          <div className="flex items-center gap-1.5">
            {hud.micrometers.map((m, idx) => {
              const active = idx === hud.selectedMicrometerIndex;
              return (
                <button
                  key={m.id}
                  onClick={() => onSelectMicrometer(idx)}
                  className={`px-2 py-0.5 text-[11px] font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#1D2735] border-cyan-400/70 text-slate-100'
                      : 'bg-[#0C1017] border-[#253041] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {idx + 1}. {m.label}
                  {m.locked ? ' ✓' : ''}
                </button>
              );
            })}
          </div>

          <div className="flex items-baseline gap-2.5 font-mono tabular-nums">
            <span
              className={`text-xl font-bold tracking-tight ${
                mic.locked ? 'text-emerald-400' : inTolerance ? 'text-emerald-300' : 'text-slate-100'
              }`}
            >
              {mic.effectiveMm.toFixed(2)}
              <span className="text-[11px] font-medium text-slate-400 ml-1">mm</span>
            </span>
            <span className="text-[11px] text-slate-400">
              Target <strong className="text-slate-200">{mic.targetMm.toFixed(2)}</strong> ±{mic.toleranceMm.toFixed(2)}
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-[10.5px] font-mono tabular-nums text-slate-400 whitespace-nowrap">
            {hasThermal && (
              <>
                <span className="text-amber-300" title="Thermal bridge expansion ΔL = L·α·ΔT">
                  Mech {mic.valueMm.toFixed(2)} + ΔT {mic.thermalOffsetMm.toFixed(2)}
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span
              className={
                mic.locked
                  ? 'text-emerald-400'
                  : inTolerance
                    ? 'text-emerald-300'
                    : mic.lastAttemptFailed
                      ? 'text-red-400'
                      : 'text-amber-400'
              }
            >
              {mic.locked
                ? `LOCKED ${mic.accuracyPct.toFixed(1)}%`
                : inTolerance
                  ? 'ALIGNED [Space]'
                  : `Δ ${sign}${mic.errorMm.toFixed(2)} mm`}
            </span>
          </div>
        </div>

        {/* Zone 2: Barrel Micrometer Visual + Error Bar */}
        <div className="flex-1 flex flex-col items-center justify-center min-w-[260px]">
          <BarrelMicrometerVisual mic={mic} onAdjust={onAdjust} />
          {mic.formulaHint && (
            <div className="text-[10px] text-slate-400 font-mono mt-0.5 truncate max-w-[430px]">
              {mic.formulaHint}
            </div>
          )}
        </div>

        {/* Zone 3: Coarse / Fine / Ratchet 0.01 mm Controls & Lock */}
        <div className="flex flex-col gap-1 shrink-0">
          <div className="flex items-center gap-1 font-mono tabular-nums">
            <button
              onClick={() => onAdjust(-0.5, 'coarse')}
              disabled={mic.locked}
              title="Coarse decrease (Q)"
              className="px-2 py-1 text-[11px] rounded bg-[#18202B] border border-[#2A3647] text-slate-200 hover:border-cyan-400/60 disabled:opacity-40 whitespace-nowrap"
            >
              −.5 <span className="text-[9px] text-slate-500">Q</span>
            </button>
            <button
              onClick={() => onAdjust(-0.05, 'fine')}
              disabled={mic.locked}
              title="Fine decrease (A)"
              className="px-2 py-1 text-[11px] rounded bg-[#18202B] border border-[#2A3647] text-slate-200 hover:border-cyan-400/60 disabled:opacity-40 whitespace-nowrap"
            >
              −.05 <span className="text-[9px] text-slate-500">A</span>
            </button>
            <button
              onClick={() => onRatchetStep(-1)}
              disabled={mic.locked}
              title="Ratchet micro-step −0.01 mm (Z)"
              className="px-1.5 py-1 text-[11px] rounded bg-[#121C27] border border-cyan-500/35 text-cyan-200 hover:border-cyan-400 disabled:opacity-40 whitespace-nowrap"
            >
              −.01 <span className="text-[9px] text-slate-500">Z</span>
            </button>
            <button
              onClick={() => onRatchetStep(1)}
              disabled={mic.locked}
              title="Ratchet micro-step +0.01 mm (C)"
              className="px-1.5 py-1 text-[11px] rounded bg-[#121C27] border border-cyan-500/35 text-cyan-200 hover:border-cyan-400 disabled:opacity-40 whitespace-nowrap"
            >
              +.01 <span className="text-[9px] text-slate-500">C</span>
            </button>
            <button
              onClick={() => onAdjust(0.05, 'fine')}
              disabled={mic.locked}
              title="Fine increase (D)"
              className="px-2 py-1 text-[11px] rounded bg-[#18202B] border border-[#2A3647] text-slate-200 hover:border-cyan-400/60 disabled:opacity-40 whitespace-nowrap"
            >
              +.05 <span className="text-[9px] text-slate-500">D</span>
            </button>
            <button
              onClick={() => onAdjust(0.5, 'coarse')}
              disabled={mic.locked}
              title="Coarse increase (E)"
              className="px-2 py-1 text-[11px] rounded bg-[#18202B] border border-[#2A3647] text-slate-200 hover:border-cyan-400/60 disabled:opacity-40 whitespace-nowrap"
            >
              +.5 <span className="text-[9px] text-slate-500">E</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={onConfirmLock}
              disabled={mic.locked}
              className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded border transition-colors whitespace-nowrap ${
                mic.locked
                  ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                  : inTolerance
                    ? 'bg-emerald-500 text-slate-950 border-emerald-400 hover:bg-emerald-400'
                    : 'bg-[#1D2735] border-[#334155] text-slate-100 hover:border-cyan-400'
              }`}
            >
              <Lock className="w-3.5 h-3.5" />
              {mic.locked ? 'Locked' : 'Lock [Space]'}
            </button>
            <button
              onClick={onResetCalibration}
              disabled={mic.locked}
              title="Reset current micrometer calibration (Shift+R)"
              className="px-2 py-1.5 text-xs rounded bg-[#141B25] border border-[#2A3647] text-slate-300 hover:text-white hover:border-slate-400 disabled:opacity-40"
              aria-label="Reset calibration"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Zone 4: Contextual Field Actuators & Release */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-2 border-l border-[#222C3A]">
          {hud.polarityEnabled && (
            <button
              onClick={onTogglePolarity}
              className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded border transition-colors whitespace-nowrap ${
                hud.polarity === 'positive'
                  ? 'bg-amber-500/15 border-amber-400/70 text-amber-300 hover:bg-amber-500/25'
                  : 'bg-cyan-500/15 border-cyan-400/70 text-cyan-300 hover:bg-cyan-500/25'
              }`}
              title="Switch magnetic polarity (F)"
            >
              <Magnet className="w-3.5 h-3.5" />
              {hud.polarity === 'positive' ? '(+) [F]' : '(−) [F]'}
            </button>
          )}

          {hud.magneticStrengthEnabled && (
            <button
              onClick={onCycleMagneticStrength}
              className="px-2 py-1.5 text-[11px] font-mono rounded border bg-[#141C28] border-[#2C3B4E] text-slate-200 hover:border-cyan-400 transition-colors whitespace-nowrap"
              title="Adjust magnetic coil field strength (V)"
            >
              {hud.magneticStrength === 'low'
                ? '0.7×'
                : hud.magneticStrength === 'high'
                  ? '1.4×'
                  : '1.0×'}{' '}
              <span className="text-slate-500">V</span>
            </button>
          )}

          {primaryShield && (
            <button
              onClick={() => onToggleShield(0)}
              disabled={!primaryShield.active && primaryShield.cooldownSec > 0}
              className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded border transition-colors whitespace-nowrap ${
                primaryShield.active
                  ? 'bg-cyan-500/25 border-cyan-300 text-cyan-100'
                  : 'bg-[#141C28] border-[#2C3B4E] text-slate-200 hover:border-cyan-400 disabled:opacity-40'
              }`}
              title="Deploy/retract Lead Radiation Shield (H)"
            >
              <Shield className="w-3.5 h-3.5" />
              {primaryShield.active
                ? `${primaryShield.remainingSec.toFixed(1)}s`
                : primaryShield.cooldownSec > 0
                  ? `${primaryShield.cooldownSec.toFixed(0)}s`
                  : 'Shield [H]'}
            </button>
          )}

          {hud.transferEnabled && (
            <button
              onClick={onTransferEnergy}
              className="p-1.5 rounded border bg-[#141C28] border-[#2C3B4E] text-slate-300 hover:text-cyan-200 hover:border-cyan-400 transition-colors"
              title="Transfer 18% energy between Battery A and B at 85% eff. (X)"
              aria-label="Transfer battery energy"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
            </button>
          )}

          {hud.batteryEnabled && hud.emergencyChargesLeft > 0 && (hud.batteryALow || hud.batteryA < 45) && (
            <button
              onClick={onEmergencyRecovery}
              disabled={hud.emergencyCooldownSec > 0}
              className="flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold rounded border bg-amber-500/15 border-amber-400/70 text-amber-200 hover:bg-amber-500/25 disabled:opacity-40 whitespace-nowrap"
              title="Emergency Capacitor Recovery +28% Bat A (G)"
            >
              <BatteryCharging className="w-3.5 h-3.5" />
              {hud.emergencyCooldownSec > 0 ? `${hud.emergencyCooldownSec.toFixed(0)}s` : `Cap (${hud.emergencyChargesLeft})`}
            </button>
          )}

          {hud.dashEnabled && (
            <button
              onClick={onDash}
              disabled={rollingCount === 0 || hud.dashCooldownRatio > 0}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded border bg-cyan-500/10 border-cyan-400/50 text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-35 transition-colors whitespace-nowrap"
              title="High-speed dash burst using Battery B (Shift)"
            >
              <Zap className="w-3.5 h-3.5" />
              Dash
            </button>
          )}

          {readyMarbles.length === 1 && (
            <button
              onClick={() => onReleaseMarble(readyMarbles[0].slotIndex)}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                hud.allBridgesLocked
                  ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                  : 'bg-[#1D2735] border border-[#334155] text-slate-200 hover:border-amber-400'
              }`}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Release {readyMarbles[0].label}
            </button>
          )}

          {readyMarbles.length > 1 && (
            <div className="flex items-center gap-1">
              {readyMarbles.map((m) => (
                <button
                  key={m.id}
                  onClick={() => onReleaseMarble(m.slotIndex)}
                  className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded border transition-colors whitespace-nowrap ${
                    m.polarity === 'positive'
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200 hover:bg-amber-500/30'
                      : m.polarity === 'negative'
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 hover:bg-cyan-500/30'
                        : hud.allBridgesLocked
                          ? 'bg-cyan-400 border-cyan-300 text-slate-950 hover:bg-cyan-300'
                          : 'bg-[#1D2735] border-[#334155] text-slate-200 hover:border-cyan-400'
                  }`}
                >
                  <Play className="w-3 h-3 fill-current" />
                  {m.label}
                </button>
              ))}
              {!hud.polarityEnabled && (
                <button
                  onClick={onReleaseAll}
                  className="px-2 py-1.5 text-xs font-medium rounded border border-[#2F3D50] bg-[#141B25] text-slate-200 hover:border-cyan-400 whitespace-nowrap"
                >
                  All
                </button>
              )}
            </div>
          )}

          {readyMarbles.length === 0 && (
            <span className="text-xs font-mono text-slate-400 whitespace-nowrap px-2">
              {hud.deliveredCount}/{hud.totalMarbles} Captured
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
