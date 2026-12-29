const LEVELS = [
  {
    id: 1,
    code: "I",
    moduleLabel: "MOD-01 // CALIBRATION CHAMBER",
    difficulty: "STANDARD",
    name: "Level 1 · Calibration Chamber",
    description:
      "Align the single adjustable bridge using the micrometer (COARSE/FINE/RATCHET) to guide the isotope marble into the glowing containment chamber within 45%–75% integrity.",
    hint: "Step 1: Adjust the single bridge/mirror · Step 2: Lock within tolerance · Step 3: Press Space to fire into the containment chamber",
    decayRate: 0.24, // integrity lost per second
    launchSpeed: 310,
    targetMin: 0.45,
    targetMax: 0.75,
    emitter: { x: 140, y: 400, angle: -34, movable: false },
    detector: { x: 810, y: 380, radius: 34 },
    mirrors: [
      { id: "M1", x: 485, y: 205, length: 130, angle: 0, movable: true }
    ],
    fields: [],
    shields: []
  },
  {
    id: 2,
    code: "II",
    moduleLabel: "MOD-02 // DUAL LANE CONTAINMENT",
    difficulty: "ADVANCED",
    name: "Level 2 · Dual Lane Containment",
    description:
      "Manage two independent horizontal lanes with Bridge A and Bridge B under thermal expansion drift and a live countdown timer to deliver both isotope marbles into the 35%–60% window.",
    hint: "Select Bridge A or Bridge B to calibrate independently with the micrometer before launching through the thermal drift zone",
    decayRate: 0.22,
    launchSpeed: 340,
    targetMin: 0.35,
    targetMax: 0.60,
    emitter: { x: 120, y: 150, angle: 22, movable: false },
    detector: { x: 820, y: 165, radius: 32 },
    mirrors: [
      { id: "A", x: 350, y: 390, length: 125, angle: -18, movable: true },
      { id: "B", x: 645, y: 390, length: 125, angle: 24, movable: true }
    ],
    fields: [
      {
        type: "moderator",
        x: 390,
        y: 280,
        w: 210,
        h: 170,
        factor: 0.52, // speed multiplier
        label: "MODERATOR ×0.52"
      }
    ],
    shields: [
      { x: 445, y: 70, w: 70, h: 170 }
    ]
  },
  {
    id: 3,
    code: "III",
    moduleLabel: "MOD-03 // HALF-LIFE COUNTDOWN",
    difficulty: "CRITICAL",
    name: "Level 3 · Half-Life Countdown",
    description:
      "Calibrate Bridge A and Bridge B under an active radioactive decay cycle. Deploy lead shield protection (Cell A), use the inductive recharge ring, and deliver the marble inside the 40%–58% window before the countdown expires.",
    hint: "Balance Cell A (SHIELD) & Cell B (launch) with RECHARGE while tracking the ACTIVE/SAFE decay cycle",
    decayRate: 0.27,
    launchSpeed: 320,
    targetMin: 0.40,
    targetMax: 0.58,
    emitter: { x: 115, y: 455, angle: -42, movable: false },
    detector: { x: 830, y: 425, radius: 30 },
    mirrors: [
      { id: "A", x: 310, y: 135, length: 125, angle: 26, movable: true },
      { id: "B", x: 705, y: 155, length: 125, angle: 145, movable: true }
    ],
    fields: [
      {
        type: "accelerator",
        x: 410,
        y: 95,
        w: 205,
        h: 125,
        factor: 1.55,
        label: "ACCELERATOR ×1.55"
      }
    ],
    shields: [
      { x: 455, y: 295, w: 68, h: 210 },
      { x: 245, y: 270, w: 46, h: 140 }
    ]
  }
];

window.LEVELS = LEVELS;
