(function () {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const audio = new AudioEngine();

  const W = canvas.width;
  const H = canvas.height;

  // UI elements
  const stageBtns = Array.from(document.querySelectorAll(".stage-btn"));
  const audioToggle = document.getElementById("audioToggle");
  const audioIcon = document.getElementById("audioIcon");
  const stageTitle = document.getElementById("stageTitle");
  const stageObjective = document.getElementById("stageObjective");
  const stageHint = document.getElementById("stageHint");
  const integrityReadout = document.getElementById("integrityReadout");
  const targetWindowBand = document.getElementById("targetWindowBand");
  const integrityFill = document.getElementById("integrityFill");
  const integrityMarker = document.getElementById("integrityMarker");
  const windowLabel = document.getElementById("windowLabel");
  const teleSpeed = document.getElementById("teleSpeed");
  const teleBounces = document.getElementById("teleBounces");
  const teleTime = document.getElementById("teleTime");
  const teleTemp = document.getElementById("teleTemp");
  const teleExpansion = document.getElementById("teleExpansion");
  const teleCountdown = document.getElementById("teleCountdown");
  const teleSelected = document.getElementById("teleSelected");
  const angleSlider = document.getElementById("angleSlider");
  const angleValue = document.getElementById("angleValue");
  const micrometerInstrument = document.getElementById("micrometerInstrument");
  const micSpindle = document.getElementById("micSpindle");
  const micThimbleScale = document.getElementById("micThimbleScale");
  const micMmValue = document.getElementById("micMmValue");
  const micErrValue = document.getElementById("micErrValue");
  const micExpValue = document.getElementById("micExpValue");
  const micToleranceBadge = document.getElementById("micToleranceBadge");
  const lockCalBtn = document.getElementById("lockCalBtn");
  const modeBtns = Array.from(document.querySelectorAll(".mode-btn"));
  const cellAFill = document.getElementById("cellAFill");
  const cellBFill = document.getElementById("cellBFill");
  const cellAPct = document.getElementById("cellAPct");
  const cellBPct = document.getElementById("cellBPct");
  const transferBtn = document.getElementById("transferBtn");
  const inductiveBtn = document.getElementById("inductiveBtn");
  const shieldBtn = document.getElementById("shieldBtn");
  const recoverBtn = document.getElementById("recoverBtn");
  const radStateLabel = document.getElementById("radStateLabel");
  const nudgeLeft = document.getElementById("nudgeLeft");
  const nudgeRight = document.getElementById("nudgeRight");
  const fireBtn = document.getElementById("fireBtn");
  const resetBtn = document.getElementById("resetBtn");
  const clearTrailBtn = document.getElementById("clearTrailBtn");

  const statusOverlay = document.getElementById("statusOverlay");
  const overlayBadge = document.getElementById("overlayBadge");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlayDesc = document.getElementById("overlayDesc");
  const metricArrival = document.getElementById("metricArrival");
  const metricTarget = document.getElementById("metricTarget");
  const metricTime = document.getElementById("metricTime");
  const overlayRetryBtn = document.getElementById("overlayRetryBtn");
  const overlayNextBtn = document.getElementById("overlayNextBtn");

  // Main menu elements
  const mainMenu = document.getElementById("mainMenu");
  const appShell = document.getElementById("appShell");
  const backToMenuBtn = document.getElementById("backToMenuBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const menuStartBtn = document.getElementById("menuStartBtn");
  const menuContinueBtn = document.getElementById("menuContinueBtn");
  const continueHint = document.getElementById("continueHint");
  const resultsCountMeta = document.getElementById("resultsCountMeta");
  const menuLevelsBtn = document.getElementById("menuLevelsBtn");
  const menuResultsBtn = document.getElementById("menuResultsBtn");
  const menuInstructionsBtn = document.getElementById("menuInstructionsBtn");
  const menuSettingsBtn = document.getElementById("menuSettingsBtn");
  const menuCreditsBtn = document.getElementById("menuCreditsBtn");
  const menuModal = document.getElementById("menuModal");
  const menuModalTitle = document.getElementById("menuModalTitle");
  const menuModalBody = document.getElementById("menuModalBody");
  const menuModalClose = document.getElementById("menuModalClose");

  const SAVE_KEY = "isotope_micrometer_save_v1";
  let stageIndex = 0;
  let lastStageIndex = 0;
  let clearedStages = new Set();
  let bestResults = {}; // stageIndex -> arrivalPct
  let bestTimes = {}; // stageIndex -> seconds
  let achievements = new Set();
  let previewEnabled = true;

  const ACHIEVEMENT_DEFS = [
    { id: "first_cal", title: "First Calibration", desc: "Complete Level 1 · Calibration Chamber" },
    { id: "sub_mm", title: "Sub-Millimeter Precision", desc: "Achieve an S Grade on any stage" },
    { id: "dual_lane", title: "Dual Lane Operation", desc: "Complete Level 2 · Dual Lane Containment" },
    { id: "rad_survival", title: "Radiation Survival", desc: "Complete Level 3 · Half-Life Countdown" }
  ];

  function loadProgress() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (Array.isArray(data.clearedStages)) clearedStages = new Set(data.clearedStages);
      if (data.bestResults) bestResults = data.bestResults;
      if (data.bestTimes) bestTimes = data.bestTimes;
      if (Array.isArray(data.achievements)) achievements = new Set(data.achievements);
      if (typeof data.previewEnabled === "boolean") previewEnabled = data.previewEnabled;
      if (typeof data.audioEnabled === "boolean") {
        audio.enabled = data.audioEnabled;
        audioIcon.textContent = audio.enabled ? "SFX ON" : "SFX OFF";
        audioToggle.classList.toggle("muted", !audio.enabled);
      }
    } catch (_) {}
  }

  function saveProgress() {
    try {
      localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({
          clearedStages: Array.from(clearedStages),
          bestResults,
          bestTimes,
          achievements: Array.from(achievements),
          previewEnabled,
          audioEnabled: audio.enabled
        })
      );
    } catch (_) {}
  }

  loadProgress();
  let calMode = "fine"; // coarse | fine | ratchet
  let calLocked = false;
  let cellA = 100; // mechanical & lead shields
  let cellB = 100; // marble acceleration
  let recharging = false;
  let paused = false;
  let shieldDeployed = false;
  let emitterIntensity = 1.0; // exponential decay I(t) = e^(-λt)
  const EMITTER_LAMBDA = 0.046; // reaches 0.50 around ~15s
  const MODE_STEPS = { coarse: 2.0, fine: 0.5, ratchet: 0.1 };
  const MODE_DRAG_SCALE = { coarse: 0.85, fine: 0.4, ratchet: 0.12 };
  let state = null;
  let selectedTarget = null; // { kind: 'emitter' | 'mirror', ref }
  let dragMode = null; // 'move' | 'rotate'
  let dragOffset = { x: 0, y: 0 };
  let lastFrameTime = performance.now();
  let lastTrace = [];
  let sparks = [];
  let geigerAccum = 0;

  function cloneLevel(idx) {
    const src = LEVELS[idx];
    return {
      ...src,
      emitter: { ...src.emitter },
      detector: { ...src.detector },
      mirrors: src.mirrors.map((m) => ({ ...m })),
      fields: src.fields.map((f) => ({ ...f })),
      shields: src.shields.map((s) => ({ ...s }))
    };
  }

  const STAGE_COUNTDOWN = 45.0;

  function loadStage(idx) {
    stageIndex = idx;
    lastStageIndex = idx;
    const level = cloneLevel(idx);
    state = {
      level,
      particle: null,
      trail: [],
      elapsed: 0,
      bounces: 0,
      countdown: STAGE_COUNTDOWN,
      temperature: 293.0,
      currentIntegrity: 1,
      status: "ready" // ready | running | win | fail
    };
    lastTrace = [];
    sparks = [];
    calLocked = false;
    shieldDeployed = false;
    emitterIntensity = 1.0;
    paused = false;
    if (pauseBtn) pauseBtn.textContent = "PAUSE";
    if (shieldBtn) shieldBtn.classList.remove("active");
    selectedTarget = { kind: "emitter", ref: level.emitter };
    hideOverlay();
    syncStageUI();
    syncAngleControl();
    syncBatteryUI();
    updateTelemetry(0);
  }

  function isStageUnlocked(idx) {
    if (idx === 0) return true;
    return clearedStages.has(idx - 1);
  }

  function computeGrade(arrival, minV, maxV) {
    if (arrival === undefined) return "--";
    const center = (minV + maxV) / 2;
    const half = (maxV - minV) / 2 || 1;
    const ratio = Math.abs(arrival - center) / half;
    if (ratio <= 0.35) return "S";
    if (ratio <= 0.7) return "A";
    return "B";
  }

  function syncStageUI() {
    const lv = state.level;
    stageBtns.forEach((btn, i) => {
      const unlocked = isStageUnlocked(i);
      btn.disabled = !unlocked;
      btn.title = unlocked ? lv.name : `Complete Level ${i} to unlock`;
      btn.classList.toggle("active", i === stageIndex);
      btn.classList.toggle("cleared", clearedStages.has(i));
    });
    stageTitle.textContent = lv.name;
    stageObjective.textContent = lv.description;
    stageHint.textContent = lv.hint;

    const minPct = lv.targetMin * 100;
    const maxPct = lv.targetMax * 100;
    targetWindowBand.style.left = `${minPct}%`;
    targetWindowBand.style.width = `${maxPct - minPct}%`;
    windowLabel.textContent = `${Math.round(minPct)}%–${Math.round(maxPct)}%`;

    updateDecayMeter(state.currentIntegrity);
  }

  function getCalError(ang) {
    if (!state || !selectedTarget) return 0;
    const lv = state.level;
    const targetRef = selectedTarget.kind === "emitter" ? lv.emitter.angle : lv.mirrors[0].angle;
    return ang - targetRef;
  }

  function updateMicrometerUI(ang) {
    if (!micSpindle) return;
    const norm = (ang + 180) / 360; // 0..1
    micSpindle.style.width = `${15 + norm * 80}%`;
    micThimbleScale.style.backgroundPosition = `0 ${(ang * 1.4).toFixed(1)}px`;
    const expansion = state ? (state.temperature - 293.0) * 0.42 : 0;
    const mmVal = 12.5 + norm * 25.0 + expansion * 0.001;
    micMmValue.textContent = `${mmVal.toFixed(2)} mm`;
    micrometerInstrument.setAttribute("aria-valuenow", `${ang}`);

    const errDeg = getCalError(ang);
    if (micErrValue) {
      micErrValue.textContent = `${errDeg >= 0 ? "+" : ""}${errDeg.toFixed(1)}°`;
    }
    if (micExpValue) {
      micExpValue.textContent = `${expansion >= 0 ? "+" : ""}${expansion.toFixed(2)} μm`;
    }

    const inTolerance = Math.abs(errDeg) <= 12.0;
    if (lockCalBtn) {
      lockCalBtn.disabled = !inTolerance && !calLocked;
      lockCalBtn.classList.toggle("locked", calLocked);
      lockCalBtn.textContent = calLocked ? "LOCKED" : "LOCK";
    }

    if (micToleranceBadge && state) {
      if (calLocked || state.status === "win") {
        micToleranceBadge.textContent = "LOCKED";
        micToleranceBadge.className = "tol-badge ok";
      } else if (inTolerance) {
        micToleranceBadge.textContent = "IN SPEC";
        micToleranceBadge.className = "tol-badge ok";
      } else if (state.status === "fail") {
        micToleranceBadge.textContent = "OUT";
        micToleranceBadge.className = "tol-badge warn";
      } else {
        micToleranceBadge.textContent = "ERR";
        micToleranceBadge.className = "tol-badge warn";
      }
    }
  }

  function syncAngleControl() {
    if (!selectedTarget) return;
    const ang = normalizeAngle(selectedTarget.ref.angle);
    angleSlider.value = ang;
    angleValue.textContent = `${ang.toFixed(1)}°`;
    teleSelected.textContent =
      selectedTarget.kind === "emitter" ? "Emitter" : `Mirror ${selectedTarget.ref.id}`;
    updateMicrometerUI(ang);
  }

  function normalizeAngle(deg) {
    let a = ((deg + 180) % 360 + 360) % 360 - 180;
    return Math.round(a * 2) / 2;
  }

  function updateDecayMeter(val) {
    const clamped = Math.max(0, Math.min(1, val));
    const pct = (clamped * 100).toFixed(1);
    integrityReadout.textContent = `${pct}%`;
    integrityFill.style.width = `${pct}%`;
    integrityMarker.style.left = `${pct}%`;
  }

  function updateTelemetry(speed) {
    teleSpeed.textContent = `${Math.round(speed)} px/s`;
    teleBounces.textContent = `${state.bounces}`;
    teleTime.textContent = `${state.elapsed.toFixed(2)}s`;
    if (teleTemp) {
      const expansion = (state.temperature - 293.0) * 0.42;
      teleTemp.textContent = `${state.temperature.toFixed(1)} K`;
      teleExpansion.textContent = `${expansion >= 0 ? "+" : ""}${expansion.toFixed(2)} μm`;
    }
    if (teleCountdown) {
      teleCountdown.textContent = `${Math.max(0, state.countdown).toFixed(1)}s`;
    }
  }

  function hideOverlay() {
    statusOverlay.classList.add("hidden");
  }

  function showOverlay(win, badge, title, desc, arrivalPct) {
    const lv = state.level;
    const isFinalVictory = win && stageIndex === LEVELS.length - 1;
    overlayBadge.textContent = isFinalVictory ? "PROTOCOL COMPLETE" : badge;
    overlayBadge.classList.toggle("fail", !win);
    overlayTitle.textContent = isFinalVictory ? "Final Victory · All Stages Cleared" : title;
    overlayDesc.textContent = desc;

    const effPct = Math.round((cellA + cellB) / 2);
    const grade = win ? computeGrade(arrivalPct, lv.targetMin, lv.targetMax) : "—";

    metricArrival.textContent =
      arrivalPct === null ? "LOST" : `${(arrivalPct * 100).toFixed(1)}%`;
    metricTarget.textContent = `${effPct}%`;
    metricTime.textContent = `${state.elapsed.toFixed(2)}s · ${grade}`;

    const hasNext = stageIndex < LEVELS.length - 1;
    overlayNextBtn.style.display = win && hasNext ? "inline-flex" : "none";
    overlayNextBtn.textContent = "Next Stage";
    statusOverlay.classList.remove("hidden");
  }

  function togglePause() {
    if (appShell.classList.contains("hidden")) return;
    paused = !paused;
    if (pauseBtn) pauseBtn.textContent = paused ? "RESUME" : "PAUSE";
    if (paused) {
      openMenuModal(
        "Simulation Paused",
        `<div class="modal-list-item"><div><strong>Current Stage</strong><small>${state.level.name}</small></div><span class="badge-pending">PAUSED</span></div>
         <div class="btn-row" style="margin-top:6px;">
           <button id="pauseResumeBtn" class="btn btn-primary" type="button">Resume</button>
           <button id="pauseRestartBtn" class="btn btn-secondary" type="button">Restart Stage</button>
         </div>
         <button id="pauseLevelsBtn" class="btn btn-ghost" type="button">Level Selection</button>`
      );
      document.getElementById("pauseResumeBtn").addEventListener("click", () => {
        paused = false;
        if (pauseBtn) pauseBtn.textContent = "PAUSE";
        closeMenuModal();
      });
      document.getElementById("pauseRestartBtn").addEventListener("click", () => {
        paused = false;
        if (pauseBtn) pauseBtn.textContent = "PAUSE";
        closeMenuModal();
        loadStage(stageIndex);
      });
      document.getElementById("pauseLevelsBtn").addEventListener("click", () => {
        paused = false;
        if (pauseBtn) pauseBtn.textContent = "PAUSE";
        openMenu();
        menuLevelsBtn.click();
      });
    } else {
      closeMenuModal();
    }
  }

  function syncBatteryUI() {
    cellA = Math.max(0, Math.min(100, cellA));
    cellB = Math.max(0, Math.min(100, cellB));
    if (cellAFill) cellAFill.style.width = `${cellA.toFixed(0)}%`;
    if (cellBFill) cellBFill.style.width = `${cellB.toFixed(0)}%`;
    if (cellAPct) cellAPct.textContent = `${Math.round(cellA)}%`;
    if (cellBPct) cellBPct.textContent = `${Math.round(cellB)}%`;
  }

  function fireIsotope() {
    if (cellB < 12) {
      audio.playFail();
      return;
    }
    cellB = Math.max(0, cellB - 12);
    syncBatteryUI();
    audio.unlock();
    const lv = state.level;
    const rad = (lv.emitter.angle * Math.PI) / 180;
    const startDist = 28;
    state.particle = {
      x: lv.emitter.x + Math.cos(rad) * startDist,
      y: lv.emitter.y + Math.sin(rad) * startDist,
      vx: Math.cos(rad) * lv.launchSpeed,
      vy: Math.sin(rad) * lv.launchSpeed,
      integrity: 1,
      radius: 7,
      lastMirrorId: null,
      cooldown: 0
    };
    state.trail = [];
    state.elapsed = 0;
    state.bounces = 0;
    state.currentIntegrity = 1;
    state.status = "running";
    geigerAccum = 0;
    hideOverlay();
    audio.playEmit();
    updateDecayMeter(1);
    updateTelemetry(lv.launchSpeed);
  }

  function getMirrorEndpoints(m) {
    const rad = (m.angle * Math.PI) / 180;
    const dx = Math.cos(rad) * (m.length / 2);
    const dy = Math.sin(rad) * (m.length / 2);
    return {
      x1: m.x - dx,
      y1: m.y - dy,
      x2: m.x + dx,
      y2: m.y + dy
    };
  }

  function pointToSegmentDistance(px, py, x1, y1, x2, y2) {
    const vx = x2 - x1;
    const vy = y2 - y1;
    const lenSq = vx * vx + vy * vy || 1;
    let t = ((px - x1) * vx + (py - y1) * vy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    const cx = x1 + t * vx;
    const cy = y1 + t * vy;
    return { dist: Math.hypot(px - cx, py - cy), cx, cy };
  }

  function spawnBurst(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 140;
      sparks.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
        color
      });
    }
  }

  function stepPhysics(dt) {
    // Update particle bursts even after run finishes
    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.life -= dt;
      if (sp.life <= 0) sparks.splice(i, 1);
    }

    if (state.status !== "running" || !state.particle) return;
    const p = state.particle;
    const lv = state.level;

    state.elapsed += dt;
    state.countdown = Math.max(0, state.countdown - dt);
    state.temperature = 293.0 + state.elapsed * 4.2 + state.bounces * 1.8;
    p.integrity = Math.max(0, p.integrity - lv.decayRate * dt);
    state.currentIntegrity = p.integrity;
    if (p.cooldown > 0) p.cooldown -= dt;

    // Subtle Geiger clicks as isotope decays
    geigerAccum += dt * (1.2 + (1 - p.integrity) * 3.5);
    if (geigerAccum >= 0.48) {
      geigerAccum = 0;
      audio.playGeiger();
    }

    // Check field zones (moderator / accelerator)
    let speedMultiplier = 1;
    for (const f of lv.fields) {
      if (p.x >= f.x && p.x <= f.x + f.w && p.y >= f.y && p.y <= f.y + f.h) {
        speedMultiplier = f.factor;
      }
    }

    // Subtle gravity & rolling friction for metallic marble feel
    const gravity = 18;
    p.vy += gravity * dt;
    const friction = Math.pow(0.992, dt * 60);
    p.vx *= friction;
    p.vy *= friction;

    const stepX = p.vx * speedMultiplier * dt;
    const stepY = p.vy * speedMultiplier * dt;
    const subSteps = 3;
    for (let s = 0; s < subSteps; s++) {
      p.x += stepX / subSteps;
      p.y += stepY / subSteps;

      // Mirror reflections
      for (const m of lv.mirrors) {
        if (p.lastMirrorId === m.id && p.cooldown > 0) continue;
        const seg = getMirrorEndpoints(m);
        const hit = pointToSegmentDistance(p.x, p.y, seg.x1, seg.y1, seg.x2, seg.y2);
        if (hit.dist <= p.radius + 4) {
          const tx = seg.x2 - seg.x1;
          const ty = seg.y2 - seg.y1;
          const len = Math.hypot(tx, ty) || 1;
          let nx = -ty / len;
          let ny = tx / len;
          if (p.vx * nx + p.vy * ny > 0) {
            nx = -nx;
            ny = -ny;
          }
          const dot = p.vx * nx + p.vy * ny;
          p.vx -= 2 * dot * nx;
          p.vy -= 2 * dot * ny;
          p.x = hit.cx + nx * (p.radius + 5);
          p.y = hit.cy + ny * (p.radius + 5);
          p.lastMirrorId = m.id;
          p.cooldown = 0.08;
          state.bounces += 1;
          spawnBurst(p.x, p.y, "#00e5ff", 10);
          audio.playBounce(p.integrity);
          break;
        }
      }

      // Lead shield collisions
      for (const sh of lv.shields) {
        const cx = Math.max(sh.x, Math.min(p.x, sh.x + sh.w));
        const cy = Math.max(sh.y, Math.min(p.y, sh.y + sh.h));
        if (Math.hypot(p.x - cx, p.y - cy) <= p.radius) {
          finishRun("fail", "ABSORBED", "Lead Shield Impact", "The isotope was absorbed by a lead shield barrier.", null);
          return;
        }
      }

      // Detector hit check
      const dDist = Math.hypot(p.x - lv.detector.x, p.y - lv.detector.y);
      if (dDist <= lv.detector.radius + p.radius * 0.5) {
        if (p.integrity >= lv.targetMin && p.integrity <= lv.targetMax) {
          spawnBurst(lv.detector.x, lv.detector.y, "#10e89a", 24);
          clearedStages.add(stageIndex);
          bestResults[stageIndex] = p.integrity;
          if (bestTimes[stageIndex] === undefined || state.elapsed < bestTimes[stageIndex]) {
            bestTimes[stageIndex] = state.elapsed;
          }
          const grade = computeGrade(p.integrity, lv.targetMin, lv.targetMax);
          if (stageIndex === 0) achievements.add("first_cal");
          if (stageIndex === 1) achievements.add("dual_lane");
          if (stageIndex === 2) achievements.add("rad_survival");
          if (grade === "S") achievements.add("sub_mm");
          saveProgress();
          updateMenuMeta();
          syncStageUI();
          finishRun(
            "win",
            "RESONANCE LOCK",
            "Stage Calibrated",
            `Precision decay protocol achieved inside the ${Math.round(
              lv.targetMin * 100
            )}%–${Math.round(lv.targetMax * 100)}% band.`,
            p.integrity
          );
        } else if (p.integrity > lv.targetMax) {
          finishRun(
            "fail",
            "OVERLOAD",
            "Arrived Too Hot",
            "The isotope reached the detector before decaying enough. Lengthen the path or use a Moderator.",
            p.integrity
          );
        } else {
          finishRun(
            "fail",
            "DECAYED OUT",
            "Arrived Too Inert",
            "The isotope lost too much integrity before arrival. Shorten the path or use an Accelerator.",
            p.integrity
          );
        }
        return;
      }
    }

    state.trail.push({ x: p.x, y: p.y, integrity: p.integrity });
    if (state.trail.length > 260) state.trail.shift();

    // Out of bounds
    if (p.x < -10 || p.x > W + 10 || p.y < -10 || p.y > H + 10) {
      finishRun("fail", "SIGNAL LOST", "Chamber Breach", "The isotope left the optical bench before hitting the detector.", null);
      return;
    }

    // Decayed to zero
    if (p.integrity <= 0.01) {
      finishRun("fail", "EXTINGUISHED", "Complete Decay", "The isotope fully decayed before reaching the detector.", 0);
      return;
    }

    updateDecayMeter(p.integrity);
    updateTelemetry(Math.hypot(p.vx * speedMultiplier, p.vy * speedMultiplier));
  }

  function finishRun(result, badge, title, desc, arrivalPct) {
    state.status = result;
    lastTrace = state.trail.slice();
    state.particle = null;
    if (result === "win") {
      audio.playSuccess();
    } else {
      audio.playFail();
    }
    showOverlay(result === "win", badge, title, desc, arrivalPct);
  }

  function computePreviewPath() {
    const lv = state.level;
    const rad = (lv.emitter.angle * Math.PI) / 180;
    let x = lv.emitter.x + Math.cos(rad) * 28;
    let y = lv.emitter.y + Math.sin(rad) * 28;
    let vx = Math.cos(rad);
    let vy = Math.sin(rad);
    const pts = [{ x, y }];
    let lastMirror = null;

    for (let step = 0; step < 190; step++) {
      x += vx * 5;
      y += vy * 5;
      if (x < 0 || x > W || y < 0 || y > H) break;

      let hitShield = false;
      for (const sh of lv.shields) {
        if (x >= sh.x && x <= sh.x + sh.w && y >= sh.y && y <= sh.y + sh.h) {
          pts.push({ x, y });
          hitShield = true;
          break;
        }
      }
      if (hitShield) break;

      for (const m of lv.mirrors) {
        if (m.id === lastMirror) continue;
        const seg = getMirrorEndpoints(m);
        const hit = pointToSegmentDistance(x, y, seg.x1, seg.y1, seg.x2, seg.y2);
        if (hit.dist <= 6) {
          const tx = seg.x2 - seg.x1;
          const ty = seg.y2 - seg.y1;
          const len = Math.hypot(tx, ty) || 1;
          let nx = -ty / len;
          let ny = tx / len;
          if (vx * nx + vy * ny > 0) {
            nx = -nx;
            ny = -ny;
          }
          const dot = vx * nx + vy * ny;
          vx -= 2 * dot * nx;
          vy -= 2 * dot * ny;
          x = hit.cx + nx * 7;
          y = hit.cy + ny * 7;
          lastMirror = m.id;
          pts.push({ x, y });
          break;
        }
      }

      if (Math.hypot(x - lv.detector.x, y - lv.detector.y) <= lv.detector.radius) {
        pts.push({ x, y });
        break;
      }

      if (step % 4 === 0) pts.push({ x, y });
    }
    return pts;
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    drawGrid();

    const lv = state.level;

    // Draw field zones
    for (const f of lv.fields) {
      const isMod = f.type === "moderator";
      ctx.save();
      ctx.fillStyle = isMod ? "rgba(245, 166, 35, 0.11)" : "rgba(56, 232, 255, 0.11)";
      ctx.strokeStyle = isMod ? "rgba(245, 166, 35, 0.65)" : "rgba(56, 232, 255, 0.7)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([7, 5]);
      ctx.fillRect(f.x, f.y, f.w, f.h);
      ctx.strokeRect(f.x, f.y, f.w, f.h);
      ctx.setLineDash([]);

      ctx.font = "700 10px ui-monospace, Consolas, monospace";
      ctx.fillStyle = isMod ? "#f5a623" : "#38e8ff";
      ctx.fillText(f.label, f.x + 8, f.y + 16);
      ctx.restore();
    }

    // Draw lead shields
    for (const sh of lv.shields) {
      ctx.save();
      ctx.fillStyle = "#26303d";
      ctx.strokeStyle = "#5b6d82";
      ctx.lineWidth = 2;
      ctx.fillRect(sh.x, sh.y, sh.w, sh.h);
      ctx.strokeRect(sh.x, sh.y, sh.w, sh.h);

      // Diagonal hatching
      ctx.beginPath();
      ctx.rect(sh.x, sh.y, sh.w, sh.h);
      ctx.clip();
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.lineWidth = 2;
      for (let i = -sh.h; i < sh.w + sh.h; i += 14) {
        ctx.moveTo(sh.x + i, sh.y);
        ctx.lineTo(sh.x + i - sh.h, sh.y + sh.h);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Preview sightline
    if (previewEnabled && state.status !== "running") {
      const preview = computePreviewPath();
      ctx.save();
      ctx.beginPath();
      preview.forEach((pt, i) => {
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.strokeStyle = "rgba(56, 232, 255, 0.28)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.stroke();
      ctx.restore();
    }

    // Previous trace
    if (lastTrace.length > 1) {
      drawTrail(lastTrace, 0.35);
    }
    if (state.trail.length > 1) {
      drawTrail(state.trail, 0.95);
    }

    // Detector target
    drawDetector(lv.detector, lv.targetMin, lv.targetMax);

    // Mirrors
    for (const m of lv.mirrors) {
      drawMirror(m, selectedTarget && selectedTarget.kind === "mirror" && selectedTarget.ref.id === m.id);
    }

    // Emitter
    drawEmitter(lv.emitter, selectedTarget && selectedTarget.kind === "emitter");

    // Draw live calibration bridge extension & containment gap (Phase 7 & 8)
    if (selectedTarget) {
      const norm = (selectedTarget.ref.angle + 180) / 360;
      const bridgeLen = 80 + norm * 260;
      const bx = 60;
      const by = H - 30;
      ctx.save();
      // Containment gap hazard zone
      ctx.fillStyle = "rgba(255, 176, 32, 0.08)";
      ctx.strokeStyle = "rgba(255, 176, 32, 0.45)";
      ctx.setLineDash([4, 4]);
      ctx.fillRect(bx, by - 8, 340, 16);
      ctx.strokeRect(bx, by - 8, 340, 16);
      ctx.setLineDash([]);

      // Adjustable metallic bridge
      ctx.fillStyle = "rgba(18, 25, 34, 0.94)";
      ctx.strokeStyle = "#3a4a5e";
      ctx.lineWidth = 1;
      ctx.fillRect(bx, by - 5, 340, 10);
      ctx.strokeRect(bx, by - 5, 340, 10);
      ctx.fillStyle = calLocked ? "#10e89a" : "#00e5ff";
      ctx.fillRect(bx + 2, by - 3, bridgeLen - 4, 6);
      ctx.font = "700 9px ui-monospace, Consolas, monospace";
      ctx.fillStyle = "#8b9bb0";
      ctx.fillText(`BRIDGE EXT ${bridgeLen.toFixed(0)}px`, bx + 350, by + 3);
      ctx.restore();
    }

    // Particle burst sparks (Phase 14)
    for (const sp of sparks) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, sp.life / sp.maxLife);
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Live emitter status label (Phase 14)
    ctx.save();
    ctx.font = "700 10px ui-monospace, Consolas, monospace";
    const isActive = emitterIntensity >= 0.5;
    ctx.fillStyle = isActive ? "#ffb020" : "#10e89a";
    ctx.fillText(
      isActive ? `EMITTER ACTIVE · ${(emitterIntensity * 100).toFixed(0)}%` : "EMITTER SAFE · OFF",
      lv.emitter.x - 24,
      lv.emitter.y + 38
    );
    ctx.restore();

    // Active metallic isotope marble
    if (state.particle) {
      const p = state.particle;
      const color = integrityColor(p.integrity);
      ctx.save();
      const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, 24 * p.integrity + 8);
      grad.addColorStop(0, color);
      grad.addColorStop(0.4, "rgba(0, 229, 255, 0.28)");
      grad.addColorStop(1, "rgba(0, 229, 255, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 24 * p.integrity + 8, 0, Math.PI * 2);
      ctx.fill();

      // Metallic sphere body with specular highlight
      const r = p.radius * (0.72 + 0.28 * p.integrity);
      const sphereGrad = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.35, 1, p.x, p.y, r);
      sphereGrad.addColorStop(0, "#ffffff");
      sphereGrad.addColorStop(0.45, color);
      sphereGrad.addColorStop(1, "#1a2530");
      ctx.fillStyle = sphereGrad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();

      // Integrity ring around marble
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.integrity);
      ctx.stroke();
      ctx.restore();
    }
  }

  function integrityColor(v) {
    if (v > 0.72) return "#38e8ff";
    if (v >= 0.4) return "#2ee59d";
    if (v >= 0.2) return "#f5a623";
    return "#ff5e78";
  }

  function drawTrail(points, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    for (let i = 1; i < points.length; i++) {
      ctx.strokeStyle = integrityColor(points[i].integrity);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(points[i - 1].x, points[i - 1].y);
      ctx.lineTo(points[i].x, points[i].y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGrid() {
    ctx.save();
    // Subtle graphite vignette
    const bgGrad = ctx.createRadialGradient(W / 2, H / 2, 80, W / 2, H / 2, W * 0.65);
    bgGrad.addColorStop(0, "rgba(22, 30, 42, 0.45)");
    bgGrad.addColorStop(1, "rgba(7, 10, 14, 0.72)");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Fine grid
    ctx.strokeStyle = "rgba(82, 104, 128, 0.14)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y <= H; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Major crosshairs every 160px
    ctx.strokeStyle = "rgba(0, 229, 255, 0.16)";
    for (let x = 160; x < W; x += 160) {
      for (let y = 160; y < H; y += 160) {
        ctx.beginPath();
        ctx.moveTo(x - 6, y);
        ctx.lineTo(x + 6, y);
        ctx.moveTo(x, y - 6);
        ctx.lineTo(x, y + 6);
        ctx.stroke();
      }
    }

    // Micrometer border ruler ticks
    ctx.strokeStyle = "rgba(139, 155, 176, 0.4)";
    for (let x = 20; x < W; x += 20) {
      const len = x % 100 === 0 ? 11 : 5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, len);
      ctx.moveTo(x, H);
      ctx.lineTo(x, H - len);
      ctx.stroke();
    }
    for (let y = 20; y < H; y += 20) {
      const len = y % 100 === 0 ? 11 : 5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(len, y);
      ctx.moveTo(W, y);
      ctx.lineTo(W - len, y);
      ctx.stroke();
    }

    // Machined bench label watermark
    ctx.font = "700 9.5px ui-monospace, Consolas, monospace";
    ctx.fillStyle = "rgba(139, 155, 176, 0.35)";
    ctx.fillText(`LAB-BENCH // STAGE ${state.level.code} // 960×560 MM`, 18, H - 16);
    ctx.restore();
  }

  function drawEmitter(em, isSelected) {
    const rad = (em.angle * Math.PI) / 180;
    ctx.save();
    ctx.translate(em.x, em.y);

    if (isSelected) {
      ctx.strokeStyle = "rgba(245, 166, 35, 0.5)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, 38, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.rotate(rad);
    // Barrel
    ctx.fillStyle = "#c98b2c";
    ctx.strokeStyle = "#f5a623";
    ctx.lineWidth = 1.5;
    ctx.fillRect(0, -8, 28, 16);
    ctx.strokeRect(0, -8, 28, 16);

    // Rotation handle dot
    ctx.fillStyle = "#f5a623";
    ctx.beginPath();
    ctx.arc(38, 0, 5, 0, Math.PI * 2);
    ctx.fill();

    // Base hub
    ctx.fillStyle = "#1b2838";
    ctx.strokeStyle = "#f5a623";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#f5a623";
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawMirror(m, isSelected) {
    const rad = (m.angle * Math.PI) / 180;
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(rad);

    // Selection glow
    if (isSelected) {
      ctx.strokeStyle = "rgba(56, 232, 255, 0.45)";
      ctx.lineWidth = 12;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-m.length / 2, 0);
      ctx.lineTo(m.length / 2, 0);
      ctx.stroke();
    }

    // Steel body
    ctx.strokeStyle = "#8bb9e8";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-m.length / 2, 0);
    ctx.lineTo(m.length / 2, 0);
    ctx.stroke();

    // Reflective edge
    ctx.strokeStyle = "#e6f4ff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-m.length / 2 + 4, 0);
    ctx.lineTo(m.length / 2 - 4, 0);
    ctx.stroke();

    // Pivot
    ctx.fillStyle = "#0b141f";
    ctx.strokeStyle = isSelected ? "#38e8ff" : "#8bb9e8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Rotation handles on ends
    if (isSelected) {
      ctx.fillStyle = "#38e8ff";
      ctx.beginPath();
      ctx.arc(m.length / 2 + 12, 0, 5, 0, Math.PI * 2);
      ctx.arc(-m.length / 2 - 12, 0, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Label
    ctx.save();
    ctx.font = "700 10px ui-monospace, Consolas, monospace";
    ctx.fillStyle = isSelected ? "#38e8ff" : "#8aa0b8";
    ctx.fillText(m.id, m.x - 7, m.y - 14);
    ctx.restore();
  }

  function drawDetector(det, minV, maxV) {
    ctx.save();
    ctx.translate(det.x, det.y);

    // Outer glow
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, det.radius + 18);
    grad.addColorStop(0, "rgba(46, 229, 157, 0.3)");
    grad.addColorStop(1, "rgba(46, 229, 157, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, det.radius + 18, 0, Math.PI * 2);
    ctx.fill();

    // Main ring
    ctx.strokeStyle = "#2ee59d";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, det.radius, 0, Math.PI * 2);
    ctx.stroke();

    // Target window arc
    ctx.strokeStyle = "#f5a623";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(
      0,
      0,
      det.radius - 7,
      -Math.PI / 2 + Math.PI * 2 * minV,
      -Math.PI / 2 + Math.PI * 2 * maxV
    );
    ctx.stroke();

    // Crosshair
    ctx.strokeStyle = "rgba(46, 229, 157, 0.6)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-det.radius + 8, 0);
    ctx.lineTo(det.radius - 8, 0);
    ctx.moveTo(0, -det.radius + 8);
    ctx.lineTo(0, det.radius - 8);
    ctx.stroke();

    ctx.font = "700 10px ui-monospace, Consolas, monospace";
    ctx.fillStyle = "#2ee59d";
    ctx.textAlign = "center";
    ctx.fillText("DETECTOR", 0, det.radius + 18);
    ctx.restore();
  }

  function getPointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H
    };
  }

  canvas.addEventListener("pointerdown", (e) => {
    audio.unlock();
    const pos = getPointerPos(e);
    const lv = state.level;

    // Check emitter rotation handle / body
    const emRad = (lv.emitter.angle * Math.PI) / 180;
    const emHandleX = lv.emitter.x + Math.cos(emRad) * 38;
    const emHandleY = lv.emitter.y + Math.sin(emRad) * 38;
    if (Math.hypot(pos.x - emHandleX, pos.y - emHandleY) <= 14 || Math.hypot(pos.x - lv.emitter.x, pos.y - lv.emitter.y) <= 24) {
      selectedTarget = { kind: "emitter", ref: lv.emitter };
      dragMode = "rotate";
      syncAngleControl();
      canvas.setPointerCapture(e.pointerId);
      return;
    }

    // Check mirrors (rotation handles first, then body)
    for (const m of lv.mirrors) {
      const mRad = (m.angle * Math.PI) / 180;
      const hx1 = m.x + Math.cos(mRad) * (m.length / 2 + 12);
      const hy1 = m.y + Math.sin(mRad) * (m.length / 2 + 12);
      const hx2 = m.x - Math.cos(mRad) * (m.length / 2 + 12);
      const hy2 = m.y - Math.sin(mRad) * (m.length / 2 + 12);

      if (Math.hypot(pos.x - hx1, pos.y - hy1) <= 14 || Math.hypot(pos.x - hx2, pos.y - hy2) <= 14) {
        selectedTarget = { kind: "mirror", ref: m };
        dragMode = "rotate";
        syncAngleControl();
        canvas.setPointerCapture(e.pointerId);
        return;
      }

      const seg = getMirrorEndpoints(m);
      const hit = pointToSegmentDistance(pos.x, pos.y, seg.x1, seg.y1, seg.x2, seg.y2);
      if (hit.dist <= 16) {
        selectedTarget = { kind: "mirror", ref: m };
        dragMode = m.movable ? "move" : "rotate";
        dragOffset = { x: m.x - pos.x, y: m.y - pos.y };
        syncAngleControl();
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!dragMode || !selectedTarget) return;
    const pos = getPointerPos(e);
    const ref = selectedTarget.ref;

    if (dragMode === "move") {
      ref.x = Math.max(40, Math.min(W - 40, pos.x + dragOffset.x));
      ref.y = Math.max(40, Math.min(H - 40, pos.y + dragOffset.y));
    } else if (dragMode === "rotate") {
      const ang = (Math.atan2(pos.y - ref.y, pos.x - ref.x) * 180) / Math.PI;
      ref.angle = normalizeAngle(ang);
      syncAngleControl();
      audio.playTick();
    }
  });

  canvas.addEventListener("pointerup", (e) => {
    dragMode = null;
    if (canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
  });

  canvas.addEventListener(
    "wheel",
    (e) => {
      if (!selectedTarget) return;
      e.preventDefault();
      const delta = e.deltaY > 0 ? 1.5 : -1.5;
      selectedTarget.ref.angle = normalizeAngle(selectedTarget.ref.angle + delta);
      syncAngleControl();
      audio.playTick();
    },
    { passive: false }
  );

  // Controls
  stageBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.stage);
      if (isStageUnlocked(idx)) loadStage(idx);
    });
  });

  audioToggle.addEventListener("click", () => {
    const on = audio.toggle();
    audioIcon.textContent = on ? "SFX ON" : "SFX OFF";
    audioToggle.classList.toggle("muted", !on);
  });

  angleSlider.addEventListener("input", () => {
    if (!selectedTarget) return;
    selectedTarget.ref.angle = Number(angleSlider.value);
    angleValue.textContent = `${selectedTarget.ref.angle.toFixed(1)}°`;
    updateMicrometerUI(selectedTarget.ref.angle);
    audio.playTick();
  });

  // Phase 9: Battery controls
  if (transferBtn) {
    transferBtn.addEventListener("click", () => {
      const avg = (cellA + cellB) / 2;
      cellA = avg;
      cellB = avg;
      syncBatteryUI();
      audio.playTick();
    });
  }

  if (inductiveBtn) {
    inductiveBtn.addEventListener("click", () => {
      recharging = !recharging;
      inductiveBtn.classList.toggle("active", recharging);
      audio.playTick();
    });
  }

  if (recoverBtn) {
    recoverBtn.addEventListener("click", () => {
      cellA = Math.max(cellA, 45);
      cellB = Math.max(cellB, 45);
      recharging = false;
      emitterIntensity = 1.0;
      if (inductiveBtn) inductiveBtn.classList.remove("active");
      syncBatteryUI();
      audio.playBounce(0.6);
    });
  }

  if (shieldBtn) {
    shieldBtn.addEventListener("click", () => {
      if (!shieldDeployed && cellA < 10) {
        audio.playFail();
        return;
      }
      shieldDeployed = !shieldDeployed;
      shieldBtn.classList.toggle("active", shieldDeployed);
      audio.playShield(shieldDeployed);
    });
  }

  // Phase 7: Mode switching & tolerance-gated locking
  modeBtns.forEach((btn) => {
    if (!btn.dataset.mode) return;
    btn.addEventListener("click", () => {
      calMode = btn.dataset.mode;
      modeBtns.filter((b) => b.dataset.mode).forEach((b) => b.classList.toggle("active", b === btn));
      audio.playTick();
    });
  });

  if (lockCalBtn) {
    lockCalBtn.addEventListener("click", () => {
      if (!selectedTarget) return;
      const err = Math.abs(getCalError(selectedTarget.ref.angle));
      if (!calLocked && err > 12.0) {
        audio.playFail();
        return;
      }
      calLocked = !calLocked;
      syncAngleControl();
      audio.playLock();
    });
  }

  // Phase 6: Micrometer horizontal pointer drag & wheel scrolling
  if (micrometerInstrument) {
    let micDragging = false;
    let micStartX = 0;
    let micStartAngle = 0;

    micrometerInstrument.addEventListener("pointerdown", (e) => {
      if (!selectedTarget || calLocked) return;
      audio.unlock();
      micDragging = true;
      micStartX = e.clientX;
      micStartAngle = selectedTarget.ref.angle;
      micrometerInstrument.setPointerCapture(e.pointerId);
    });

    micrometerInstrument.addEventListener("pointermove", (e) => {
      if (!micDragging || !selectedTarget || calLocked) return;
      const dx = e.clientX - micStartX;
      selectedTarget.ref.angle = normalizeAngle(
        micStartAngle + dx * MODE_DRAG_SCALE[calMode]
      );
      syncAngleControl();
      audio.playTick();
    });

    micrometerInstrument.addEventListener("pointerup", (e) => {
      micDragging = false;
      if (micrometerInstrument.hasPointerCapture(e.pointerId)) {
        micrometerInstrument.releasePointerCapture(e.pointerId);
      }
    });

    micrometerInstrument.addEventListener(
      "wheel",
      (e) => {
        if (!selectedTarget || calLocked) return;
        e.preventDefault();
        const step = MODE_STEPS[calMode];
        const delta = e.deltaY > 0 ? step : -step;
        selectedTarget.ref.angle = normalizeAngle(selectedTarget.ref.angle + delta);
        syncAngleControl();
        audio.playTick();
      },
      { passive: false }
    );
  }

  nudgeLeft.addEventListener("click", () => {
    if (!selectedTarget) return;
    selectedTarget.ref.angle = normalizeAngle(selectedTarget.ref.angle - 1);
    syncAngleControl();
    audio.playTick();
  });

  nudgeRight.addEventListener("click", () => {
    if (!selectedTarget) return;
    selectedTarget.ref.angle = normalizeAngle(selectedTarget.ref.angle + 1);
    syncAngleControl();
    audio.playTick();
  });

  fireBtn.addEventListener("click", fireIsotope);
  resetBtn.addEventListener("click", () => loadStage(stageIndex));
  clearTrailBtn.addEventListener("click", () => {
    lastTrace = [];
    state.trail = [];
  });

  overlayRetryBtn.addEventListener("click", () => {
    hideOverlay();
    state.status = "ready";
    state.currentIntegrity = 1;
    updateDecayMeter(1);
  });

  overlayNextBtn.addEventListener("click", () => {
    if (stageIndex < LEVELS.length - 1) {
      loadStage(stageIndex + 1);
    }
  });

  function openMenu() {
    updateMenuMeta();
    mainMenu.classList.remove("hidden");
    appShell.classList.add("hidden");
  }

  function startGameAt(idx) {
    audio.unlock();
    loadStage(idx);
    mainMenu.classList.add("hidden");
    appShell.classList.remove("hidden");
    closeMenuModal();
  }

  function updateMenuMeta() {
    const roman = ["I", "II", "III"];
    continueHint.textContent = `Stage ${roman[lastStageIndex] || "I"}`;
    resultsCountMeta.textContent = `${clearedStages.size}/${LEVELS.length}`;
  }

  function openMenuModal(title, html, wide = false) {
    menuModalTitle.textContent = title;
    menuModalBody.innerHTML = html;
    menuModal.querySelector(".menu-modal-card").classList.toggle("wide", wide);
    menuModal.classList.remove("hidden");
  }

  function closeMenuModal() {
    menuModal.classList.add("hidden");
  }

  backToMenuBtn.addEventListener("click", openMenu);
  if (pauseBtn) pauseBtn.addEventListener("click", togglePause);
  menuStartBtn.addEventListener("click", () => startGameAt(0));
  menuContinueBtn.addEventListener("click", () => startGameAt(lastStageIndex));
  menuModalClose.addEventListener("click", closeMenuModal);
  menuModal.addEventListener("click", (e) => {
    if (e.target === menuModal) closeMenuModal();
  });

  menuLevelsBtn.addEventListener("click", () => {
    const cards = LEVELS.map((lv, i) => {
      const unlocked = isStageUnlocked(i);
      const done = clearedStages.has(i);
      const grade = computeGrade(bestResults[i], lv.targetMin, lv.targetMax);
      const badge = done
        ? `<span class="badge-ok">COMPLETED</span>`
        : unlocked
        ? `<span class="badge-pending">READY</span>`
        : `<span class="exp-diff">LOCKED</span>`;
      const btnLabel = done ? "Replay Experiment" : unlocked ? "Launch Experiment" : "Locked";
      return `<article class="exp-card ${done ? "cleared" : ""} ${unlocked ? "" : "locked"}">
        <div class="exp-card-top">
          <span class="exp-module">${lv.moduleLabel}</span>
          <span class="exp-diff">${lv.difficulty}</span>
        </div>
        <h3>${lv.name}</h3>
        <p>${lv.description}</p>
        <div class="exp-meta-row">
          <span>GRADE: <strong class="exp-grade">${grade}</strong></span>
          ${badge}
        </div>
        <button class="btn ${unlocked ? "btn-primary" : "btn-secondary"}" data-launch="${i}" type="button" ${unlocked ? "" : "disabled"}>${btnLabel}</button>
      </article>`;
    }).join("");
    openMenuModal("Experiment Selection", `<div class="exp-cards">${cards}</div>`, true);
    menuModalBody.querySelectorAll("[data-launch]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.launch);
        if (isStageUnlocked(idx)) startGameAt(idx);
      });
    });
  });

  menuResultsBtn.addEventListener("click", () => {
    const masteryPct = Math.round((clearedStages.size / LEVELS.length) * 100);
    const stageRows = LEVELS.map((lv, i) => {
      const res = bestResults[i];
      const t = bestTimes[i];
      const grade = computeGrade(res, lv.targetMin, lv.targetMax);
      const badge = res !== undefined
        ? `<span class="badge-ok">${(res * 100).toFixed(1)}% · ${grade}${t !== undefined ? ` · ${t.toFixed(1)}s` : ""}</span>`
        : `<span class="badge-pending">PENDING</span>`;
      return `<div class="modal-list-item">
        <div><strong>${lv.moduleLabel}</strong><small>${lv.name} · Target ${Math.round(lv.targetMin * 100)}%–${Math.round(lv.targetMax * 100)}%</small></div>
        ${badge}
      </div>`;
    }).join("");

    const achRows = ACHIEVEMENT_DEFS.map((a) => {
      const ok = achievements.has(a.id);
      return `<div class="modal-list-item">
        <div><strong>${a.title}</strong><small>${a.desc}</small></div>
        <span class="${ok ? "badge-ok" : "badge-pending"}">${ok ? "UNLOCKED" : "LOCKED"}</span>
      </div>`;
    }).join("");

    openMenuModal(
      "Campaign Results",
      `<div class="modal-list-item"><div><strong>Campaign Mastery</strong><small>${clearedStages.size} of ${LEVELS.length} sectors calibrated</small></div><span class="badge-ok">${masteryPct}%</span></div>
       <div style="margin-top:6px;font-family:var(--mono);font-size:10px;letter-spacing:0.14em;color:var(--cyan);">SECTOR RECORDS</div>${stageRows}
       <div style="margin-top:8px;font-family:var(--mono);font-size:10px;letter-spacing:0.14em;color:var(--cyan);">ACHIEVEMENTS (${achievements.size}/4)</div>${achRows}`
    );
  });

  menuInstructionsBtn.addEventListener("click", () => {
    openMenuModal(
      "Laboratory Operating Manual",
      `<p>Follow the <strong>Precision Decay Protocol</strong> to guide unstable metallic isotope marbles from the emitter into the glowing containment chamber inside the emerald decay tolerance window.</p>
       <div class="modal-list-item"><div><strong>1. Micrometer Calibration</strong><small>Drag spindle/thimble, scroll wheel, or use Q / E / Arrow keys in COARSE, FINE, or RATCHET mode.</small></div></div>
       <div class="modal-list-item"><div><strong>2. Dual Battery Management</strong><small>Cell A powers mechanical locks &amp; lead shields. Cell B powers launches. Use A⇄B, RECHARGE, or RECOVER.</small></div></div>
       <div class="modal-list-item"><div><strong>3. Radioactive Decay &amp; Safety</strong><small>Monitor the exponential ACTIVE/SAFE countdown timer and deploy SHIELD when required.</small></div></div>
       <div class="modal-list-item"><div><strong>4. Launch &amp; Reset</strong><small>Press Space to fire · R to reset stage · P to pause.</small></div></div>`
    );
  });

  menuSettingsBtn.addEventListener("click", () => {
    openMenuModal(
      "Laboratory Settings",
      `<div class="modal-list-item">
        <div><strong>Sound Effects (SFX)</strong><small>Ticks, pulse, bounces, lock chimes &amp; alerts</small></div>
        <button id="modalAudioBtn" class="btn btn-secondary" type="button">${audio.enabled ? "ON" : "OFF"}</button>
      </div>
      <div class="modal-list-item">
        <div><strong>Reactor Ambience Drone</strong><small>Subtle low-frequency laboratory hum</small></div>
        <button id="modalAmbienceBtn" class="btn btn-secondary" type="button">${audio.droneOsc ? "ON" : "OFF"}</button>
      </div>
      <div class="modal-list-item">
        <div><strong>Trajectory &amp; Attempt Trails</strong><small>Show dashed preview sightline on optical bench</small></div>
        <button id="modalPreviewBtn" class="btn btn-secondary" type="button">${previewEnabled ? "ON" : "OFF"}</button>
      </div>
      <div class="modal-list-item">
        <div><strong>Reset Campaign Progress</strong><small>Clear saved stages, grades &amp; achievements</small></div>
        <button id="modalResetProgressBtn" class="btn btn-ghost" type="button" style="border-color:var(--amber);color:var(--amber);">RESET</button>
      </div>`
    );
    document.getElementById("modalAudioBtn").addEventListener("click", (e) => {
      const on = audio.toggle();
      e.target.textContent = on ? "ON" : "OFF";
      audioIcon.textContent = on ? "SFX ON" : "SFX OFF";
      audioToggle.classList.toggle("muted", !on);
      saveProgress();
    });
    document.getElementById("modalAmbienceBtn").addEventListener("click", (e) => {
      if (audio.droneOsc) {
        audio.stopDrone();
        e.target.textContent = "OFF";
      } else {
        audio.unlock();
        audio.startDrone();
        e.target.textContent = "ON";
      }
    });
    document.getElementById("modalPreviewBtn").addEventListener("click", (e) => {
      previewEnabled = !previewEnabled;
      e.target.textContent = previewEnabled ? "ON" : "OFF";
      saveProgress();
    });
    document.getElementById("modalResetProgressBtn").addEventListener("click", () => {
      clearedStages.clear();
      bestResults = {};
      bestTimes = {};
      achievements.clear();
      lastStageIndex = 0;
      localStorage.removeItem(SAVE_KEY);
      updateMenuMeta();
      syncStageUI();
      closeMenuModal();
    });
  });

  menuCreditsBtn.addEventListener("click", () => {
    openMenuModal(
      "Credits",
      `<div class="modal-list-item"><div><strong>Isotope Micrometer</strong><small>The Precision Decay Protocol</small></div></div>
       <div class="modal-list-item"><div><strong>Core Stack</strong><small>HTML5 · CSS3 · JavaScript Canvas · Web Audio API</small></div></div>
       <div class="modal-list-item"><div><strong>Build Status</strong><small>All 18 Phases Complete · Offline Ready</small></div></div>`
    );
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!menuModal.classList.contains("hidden")) {
        if (paused) {
          paused = false;
          if (pauseBtn) pauseBtn.textContent = "PAUSE";
        }
        closeMenuModal();
        return;
      }
      if (!appShell.classList.contains("hidden")) {
        togglePause();
        return;
      }
    }
    if (appShell.classList.contains("hidden")) return;
    if (e.key === "p" || e.key === "P") {
      togglePause();
      return;
    }
    if (paused) return;
    if (e.code === "Space") {
      e.preventDefault();
      fireIsotope();
    } else if (e.key === "r" || e.key === "R") {
      loadStage(stageIndex);
    } else if ((e.key === "q" || e.key === "Q" || e.key === "ArrowLeft") && selectedTarget && !calLocked) {
      selectedTarget.ref.angle = normalizeAngle(selectedTarget.ref.angle - MODE_STEPS[calMode]);
      syncAngleControl();
      audio.playTick();
    } else if ((e.key === "e" || e.key === "E" || e.key === "ArrowRight") && selectedTarget && !calLocked) {
      selectedTarget.ref.angle = normalizeAngle(selectedTarget.ref.angle + MODE_STEPS[calMode]);
      syncAngleControl();
      audio.playTick();
    }
  });

  function loop(now) {
    const dt = Math.min(0.033, (now - lastFrameTime) / 1000);
    lastFrameTime = now;
    if (paused) {
      requestAnimationFrame(loop);
      return;
    }
    if (recharging) {
      cellA = Math.min(100, cellA + 18 * dt);
      cellB = Math.min(100, cellB + 18 * dt);
      syncBatteryUI();
      if (cellA >= 100 && cellB >= 100) {
        recharging = false;
        if (inductiveBtn) inductiveBtn.classList.remove("active");
      }
    }
    // Deployable lead shield consumes Cell A energy
    if (shieldDeployed) {
      cellA = Math.max(0, cellA - 7.5 * dt);
      syncBatteryUI();
      if (cellA <= 0) {
        shieldDeployed = false;
        if (shieldBtn) shieldBtn.classList.remove("active");
      }
    }

    // Exponential radioactive emitter intensity decay
    if (state && state.status === "running") {
      emitterIntensity = Math.exp(-EMITTER_LAMBDA * state.elapsed);
      if (radStateLabel) {
        if (emitterIntensity >= 0.5) {
          radStateLabel.textContent = `ACTIVE · ${(emitterIntensity * 100).toFixed(0)}%`;
        } else {
          radStateLabel.textContent = "SAFE · EMITTER OFF";
        }
      }
    }

    stepPhysics(dt);
    render();
    requestAnimationFrame(loop);
  }

  loadStage(0);
  requestAnimationFrame(loop);
})();
