import React, { useEffect, useRef } from 'react';
import { Award, BookOpen, Grid2X2, Info, Play, RotateCw, Settings } from 'lucide-react';
import { SaveData } from '../types/game';
import { ACHIEVEMENTS } from '../core/SaveManager';

interface MainMenuProps {
  saveData: SaveData;
  hasProgress: boolean;
  onStartNew: () => void;
  onContinue: () => void;
  onOpenLevels: () => void;
  onOpenDashboard: () => void;
  onOpenInstructions: () => void;
  onOpenSettings: () => void;
  onOpenCredits: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  saveData,
  hasProgress,
  onStartNew,
  onContinue,
  onOpenLevels,
  onOpenDashboard,
  onOpenInstructions,
  onOpenSettings,
  onOpenCredits,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const start = performance.now();

    const draw = (now: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      const t = saveData.settings.reducedMotion ? 0 : (now - start) / 1000;

      // Dark graphite background
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#090C11');
      grad.addColorStop(0.55, '#0F151E');
      grad.addColorStop(1, '#0A1016');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle drafting grid
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.045)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x < w; x += 48) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = 0; y < h; y += 48) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();

      // Animated cyclotron core positioned right of center
      const cx = w > 900 ? w * 0.68 : w * 0.5;
      const cy = h * 0.5;
      const baseR = Math.min(w, h) * 0.34;

      const glow = ctx.createRadialGradient(cx, cy, 12, cx, cy, baseR * 1.45);
      glow.addColorStop(0, 'rgba(34, 211, 238, 0.14)');
      glow.addColorStop(0.45, 'rgba(52, 211, 153, 0.06)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 1.45, 0, Math.PI * 2);
      ctx.fill();

      const rings = [
        { r: baseR * 1.18, speed: 0.08, dash: [42, 18], width: 2, color: 'rgba(148, 163, 184, 0.18)' },
        { r: baseR * 0.94, speed: -0.14, dash: [24, 14], width: 2.5, color: 'rgba(34, 211, 238, 0.28)' },
        { r: baseR * 0.72, speed: 0.22, dash: [8, 12], width: 1.5, color: 'rgba(52, 211, 153, 0.3)' },
        { r: baseR * 0.46, speed: -0.32, dash: [18, 10], width: 2, color: 'rgba(245, 158, 11, 0.24)' },
      ];

      for (const ring of rings) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(t * ring.speed);
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = ring.width;
        ctx.setLineDash(ring.dash);
        ctx.beginPath();
        ctx.arc(0, 0, ring.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Degree caliper ticks around outer cyclotron ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.22)';
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * Math.PI * 2 + t * 0.02;
        const inner = baseR * (i % 5 === 0 ? 1.02 : 1.06);
        const outer = baseR * 1.1;
        ctx.lineWidth = i % 5 === 0 ? 1.5 : 0.8;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
        ctx.stroke();
      }

      // Orbiting metallic isotope spheres
      const orbits = [
        { r: baseR * 0.94, a: t * 0.65, size: 7, color: '#22D3EE' },
        { r: baseR * 0.72, a: -t * 0.9 + 1.8, size: 6, color: '#34D399' },
        { r: baseR * 0.46, a: t * 1.25 + 3.6, size: 5.5, color: '#F59E0B' },
      ];
      for (const o of orbits) {
        const ox = Math.cos(o.a) * o.r;
        const oy = Math.sin(o.a) * o.r;
        ctx.fillStyle = o.color;
        ctx.beginPath();
        ctx.arc(ox, oy, o.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // Central schematic micrometer crosshairs
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-baseR * 1.32, 0);
      ctx.lineTo(baseR * 1.32, 0);
      ctx.moveTo(0, -baseR * 1.32);
      ctx.lineTo(0, baseR * 1.32);
      ctx.stroke();
      ctx.restore();

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [saveData.settings.reducedMotion]);

  const completedCount = Object.values(saveData.records).filter((r) => r.completed).length;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#090C11] text-slate-100">
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      <div className="relative z-10 h-full max-w-[1320px] mx-auto px-8 sm:px-14 flex flex-col justify-between py-10">
        {/* Top quiet metadata line */}
        <div className="flex items-center justify-between text-xs font-mono text-slate-400">
          <span>Physics & Mechanical Logic Puzzle</span>
          <span className="tabular-nums">
            {completedCount}/7 Experiments · {saveData.achievements.length}/{ACHIEVEMENTS.length} Achievements
          </span>
        </div>

        {/* Hero Title & Primary Controls */}
        <div className="max-w-xl my-auto">
          <p className="font-mono text-xs tracking-[0.22em] text-cyan-400 mb-3">
            THE PRECISION DECAY PROTOCOL
          </p>
          <h1
            className="font-display font-bold text-slate-50 leading-[1.02] tracking-tight mb-5"
            style={{ fontSize: 'clamp(2.6rem, 5.2vw, 4.4rem)', textWrap: 'balance' }}
          >
            ISOTOPE MICROMETER
          </h1>
          <p className="text-slate-300 text-base leading-relaxed max-w-lg mb-8">
            Calibrate mechanical spans to 0.01 mm with thermal expansion compensation, predict exponential radioactive decay windows, deploy lead shields, tune magnetic field strength, and stabilize the central cyclotron core.
          </p>

          {/* Primary Action Stack */}
          <div className="flex flex-wrap items-center gap-3 mb-7">
            {hasProgress ? (
              <>
                <button
                  onClick={onContinue}
                  className="flex items-center gap-2 px-6 py-3 rounded bg-cyan-400 text-slate-950 font-semibold text-sm hover:bg-cyan-300 transition-colors whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Continue (Level {saveData.lastPlayedLevel})
                </button>
                <button
                  onClick={onStartNew}
                  className="flex items-center gap-2 px-5 py-3 rounded bg-[#141B25] border border-[#2C394B] text-slate-100 font-medium text-sm hover:border-cyan-400/70 transition-colors whitespace-nowrap"
                >
                  <RotateCw className="w-4 h-4" />
                  Start Level 1
                </button>
              </>
            ) : (
              <button
                onClick={onStartNew}
                className="flex items-center gap-2 px-7 py-3 rounded bg-cyan-400 text-slate-950 font-semibold text-sm hover:bg-cyan-300 transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                Start Game
              </button>
            )}

            <button
              onClick={onOpenLevels}
              className="flex items-center gap-2 px-5 py-3 rounded bg-[#141B25] border border-[#2C394B] text-slate-100 font-medium text-sm hover:border-slate-400 transition-colors whitespace-nowrap"
            >
              <Grid2X2 className="w-4 h-4" />
              Level Selection
            </button>
          </div>

          {/* Secondary Utility Links */}
          <div className="flex flex-wrap items-center gap-6 text-sm text-slate-400">
            <button
              onClick={onOpenDashboard}
              className="flex items-center gap-1.5 hover:text-slate-100 transition-colors whitespace-nowrap"
            >
              <Award className="w-4 h-4" />
              Results & Mastery
            </button>
            <button
              onClick={onOpenInstructions}
              className="flex items-center gap-1.5 hover:text-slate-100 transition-colors whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4" />
              Instructions
            </button>
            <button
              onClick={onOpenSettings}
              className="flex items-center gap-1.5 hover:text-slate-100 transition-colors whitespace-nowrap"
            >
              <Settings className="w-4 h-4" />
              Settings
            </button>
            <button
              onClick={onOpenCredits}
              className="flex items-center gap-1.5 hover:text-slate-100 transition-colors whitespace-nowrap"
            >
              <Info className="w-4 h-4" />
              Credits
            </button>
          </div>
        </div>

        {/* Clean minimal footer */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-5 border-t border-[#1D2633] text-xs text-slate-500 font-mono">
          <span>Controls · Q/E Coarse · A/D Fine · Z/C Ratchet · Space Lock · H Shield · F/V Magnetic · X/G Energy</span>
          <span>Progress saved locally</span>
        </div>
      </div>
    </div>
  );
};
