/**
 * SKYLINE BREACH — Deterministic 3-Phase Esports Booth Arcade Simulation Core.
 *
 * Pure ES module (zero DOM/Canvas/Audio dependencies) so every gameplay mechanic,
 * phase transition, combo multiplier, Smite clutch window, Plasma Core defuse loop,
 * and booth idle reset can be verified deterministically in Node tests.
 *
 * Original cyber-skyline esports IP (100% compliant with Riot Developer Policies).
 */

export const ARENA_WIDTH = 1280;
export const ARENA_HEIGHT = 720;
export const TOTAL_RUN_SECONDS = 75.0;
export const COUNTDOWN_SECONDS = 1.8;
export const SUMMARY_IDLE_ATTRACT_SECONDS = 35.0;

export const PHASES = [
  {
    index: 0,
    id: "RECON_SWEEP",
    title: "PHASE 1 · RECON SWEEP",
    subtitle: "Flick hostile drones fast — NEVER shoot cyan Relay Decoys!",
    startSec: 0,
    endSec: 25,
  },
  {
    index: 1,
    id: "OBJECTIVE_SMITE",
    title: "PHASE 2 · OBJECTIVE SMITE",
    subtitle: "Hit SPACE or tap Core inside the GOLD ≤ 300 HP clutch window!",
    startSec: 25,
    endSec: 50,
  },
  {
    index: 2,
    id: "FINAL_DEFUSE",
    title: "PHASE 3 · FINAL DEFUSE",
    subtitle: "Hold SPACE / Core to defuse while flicking incoming flankers!",
    startSec: 50,
    endSec: 75,
  },
];

export const LANES = [
  { id: "A-SITE", xMin: 140, xMax: 400 },
  { id: "MID", xMin: 460, xMax: 820 },
  { id: "B-SITE", xMin: 880, xMax: 1140 },
];

export const BOSS_NAMES = [
  "STRATUS NEXUS CORE",
  "APEX HYPERION VAULT",
  "OMEGA SKYLINE TITAN",
  "CLOUD-NINE CITADEL CORE",
];

/**
 * Compute score multiplier from consecutive clean hits / objectives.
 */
export function multiplierForStreak(streak) {
  if (streak >= 20) return 6;
  if (streak >= 12) return 4;
  if (streak >= 7) return 3;
  if (streak >= 3) return 2;
  return 1;
}

/**
 * Compute end-of-run esports booth grade from total score & accuracy.
 */
export function computeRankGrade(score, accuracyPct) {
  if (score >= 16000 && accuracyPct >= 82) return { grade: "S+", title: "SKYLINE MVP", accent: "#FFB800" };
  if (score >= 12000 && accuracyPct >= 75) return { grade: "S", title: "PRO STAGE READY", accent: "#00AEEF" };
  if (score >= 8500) return { grade: "A", title: "CLUTCH CONTENDER", accent: "#7F52FF" };
  if (score >= 5000) return { grade: "B", title: "ARENA CHALLENGER", accent: "#22C55E" };
  return { grade: "C", title: "ROOKIE AGENT", accent: "#94A3B8" };
}

/**
 * Seedable Mulberry32 PRNG for deterministic unit testing and replayable attract demos.
 */
export function createRng(seed = Date.now()) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class SkylineGameCore {
  constructor(options = {}) {
    this.rng = options.rng || createRng(options.seed ?? Date.now());
    this.onEvent = options.onEvent || (() => {});
    this.boothMode = Boolean(options.boothMode ?? true);
    this.resetToAttract({ silent: true });
  }

  resetToAttract({ silent = false } = {}) {
    this.state = "ATTRACT";
    this.countdownRemaining = 0;
    this.elapsed = 0;
    this.summaryIdleTimer = 0;
    this.attractAiCooldown = 0.25;
    this._initRunFields();
    this._spawnInitialAttractTargets();
    if (!silent) {
      this.onEvent({ type: "state_change", state: "ATTRACT" });
    }
  }

  startRun() {
    this.state = "COUNTDOWN";
    this.countdownRemaining = COUNTDOWN_SECONDS;
    this.elapsed = 0;
    this.summaryIdleTimer = 0;
    this._initRunFields();
    this.onEvent({ type: "state_change", state: "COUNTDOWN" });
  }

  _initRunFields() {
    this.phaseIndex = 0;
    this.score = 0;
    this.phaseScores = [0, 0, 0];
    this.streak = 0;
    this.maxStreak = 0;
    this.overdriveActive = false;

    // Telemetry metrics for broadcast Booth Scorecard
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.bullseyes = 0;
    this.decoyHits = 0;
    this.smitesWon = 0;
    this.smitesMissed = 0;
    this.bestClutchHp = null;
    this.bestClutchMs = null;
    this.defusesCompleted = 0;
    this.bestDefuseLeftSec = null;

    // Entities
    this.nextId = 1;
    this.targets = [];
    this.boss = null;
    this.bossIndex = 0;
    this.bossSpawnCooldown = 0.7;
    this.plasmaCore = null;
    this.coreIndex = 0;
    this.coreSpawnCooldown = 0.6;
    this.holdingDefuse = false;

    // Spawn timers & transient visual feedback
    this.spawnTimer = 0.35;
    this.popups = [];
    this.particles = [];
    this.screenShake = 0;
    this.phaseBannerTimer = 0;
    this.phaseBannerText = "";
  }

  _spawnInitialAttractTargets() {
    for (let i = 0; i < 4; i++) {
      this._spawnReconTarget(true);
    }
  }

  currentPhase() {
    return PHASES[this.phaseIndex] || PHASES[0];
  }

  multiplier() {
    return multiplierForStreak(this.streak);
  }

  timeRemaining() {
    return Math.max(0, TOTAL_RUN_SECONDS - this.elapsed);
  }

  accuracyPct() {
    if (this.shotsFired === 0) return 100;
    return Math.round((this.shotsHit / this.shotsFired) * 100);
  }

  getSummary() {
    const acc = this.accuracyPct();
    const rank = computeRankGrade(this.score, acc);
    return {
      score: Math.round(this.score),
      phaseScores: this.phaseScores.map((s) => Math.round(s)),
      accuracyPct: acc,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      bullseyes: this.bullseyes,
      decoyHits: this.decoyHits,
      maxStreak: this.maxStreak,
      smitesWon: this.smitesWon,
      smitesMissed: this.smitesMissed,
      bestClutchHp: this.bestClutchHp,
      bestClutchMs: this.bestClutchMs,
      defusesCompleted: this.defusesCompleted,
      bestDefuseLeftSec: this.bestDefuseLeftSec,
      rank,
    };
  }

  addScore(basePts, label, x, y, color = "#00AEEF") {
    const mult = this.multiplier();
    const total = Math.round(basePts * mult);
    this.score = Math.max(0, this.score + total);
    this.phaseScores[this.phaseIndex] = Math.max(0, (this.phaseScores[this.phaseIndex] || 0) + total);
    this._addPopup(x, y, `${total >= 0 ? "+" : ""}${total} ${label}`, color);
    return total;
  }

  incrementStreak() {
    this.streak += 1;
    if (this.streak > this.maxStreak) this.maxStreak = this.streak;
    this.overdriveActive = this.streak >= 12;
  }

  breakStreak(reason, x, y) {
    this.streak = 0;
    this.overdriveActive = false;
    this.screenShake = Math.max(this.screenShake, 10);
    if (reason) this._addPopup(x, y, reason, "#FF3355");
  }

  _addPopup(x, y, text, color) {
    this.popups.push({ x, y, text, color, life: 0.95, maxLife: 0.95 });
    if (this.popups.length > 28) this.popups.shift();
  }

  _spawnBurst(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + this.rng() * 0.4;
      const speed = 110 + this.rng() * 240;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 2.5 + this.rng() * 3.5,
        color,
        life: 0.45 + this.rng() * 0.25,
        maxLife: 0.7,
      });
    }
    if (this.particles.length > 140) {
      this.particles.splice(0, this.particles.length - 140);
    }
  }

  _pickNonOverlappingPos(xMin, xMax, yMin, yMax, radius) {
    for (let attempt = 0; attempt < 16; attempt++) {
      const x = xMin + this.rng() * (xMax - xMin);
      const y = yMin + this.rng() * (yMax - yMin);
      const overlap = this.targets.some((t) => Math.hypot(t.x - x, t.y - y) < t.radius + radius + 34);
      if (!overlap) return { x, y };
    }
    return {
      x: xMin + this.rng() * (xMax - xMin),
      y: yMin + this.rng() * (yMax - yMin),
    };
  }

  _spawnReconTarget(isAttract = false) {
    const lane = LANES[Math.floor(this.rng() * LANES.length)];
    const roll = this.rng();
    let kind = "RECON";
    let hp = 1;
    let radius = 38;
    let ttl = isAttract ? 2.4 : Math.max(1.25, 2.05 - (this.elapsed / 25) * 0.6);
    let points = 120;

    if (roll < 0.19) {
      kind = "DECOY";
      radius = 34;
      ttl = 1.9;
      points = -150;
    } else if (roll < 0.38) {
      kind = "ARMORED";
      hp = 2;
      radius = 44;
      ttl = isAttract ? 2.8 : 2.35;
      points = 240;
    } else if (roll < 0.62) {
      kind = "FLANKER";
      radius = 30;
      ttl = isAttract ? 2.1 : 1.55;
      points = 180;
    }

    const pos = this._pickNonOverlappingPos(lane.xMin, lane.xMax, 165, 575, radius);
    const vx = kind === "FLANKER" ? (this.rng() < 0.5 ? -1 : 1) * (85 + this.rng() * 70) : 0;
    const vy = kind === "FLANKER" ? (this.rng() - 0.5) * 65 : 0;

    this.targets.push({
      id: this.nextId++,
      kind,
      lane: lane.id,
      x: pos.x,
      y: pos.y,
      vx,
      vy,
      radius,
      hp,
      maxHp: hp,
      age: 0,
      ttl,
      points,
      hitFlash: 0,
    });
  }

  _spawnBoss() {
    const maxHp = 1350 + this.bossIndex * 180;
    const smiteWindowHp = 300;
    const name = BOSS_NAMES[this.bossIndex % BOSS_NAMES.length];
    this.bossIndex += 1;
    this.boss = {
      id: this.nextId++,
      name,
      x: ARENA_WIDTH / 2,
      y: 350,
      radius: 92,
      hp: maxHp,
      maxHp,
      smiteWindowHp,
      baseDps: 255 + this.bossIndex * 18,
      burstTimer: 0.7 + this.rng() * 0.6,
      enteredGoldAt: null,
      age: 0,
      resolved: false,
      flash: 0,
    };
    this.onEvent({ type: "boss_spawn", name });
  }

  _spawnPlasmaCore() {
    this.coreIndex += 1;
    this.plasmaCore = {
      id: this.nextId++,
      label: `PLASMA CORE #${this.coreIndex}`,
      x: ARENA_WIDTH / 2,
      y: 365,
      radius: 76,
      fuseMax: 7.4,
      fuseLeft: 7.4,
      defuseProgress: 0, // 0..1
      defuseRate: 0.52, // ~1.92s of uninterrupted holding to complete
      shockFlash: 0,
    };
    this.onEvent({ type: "core_armed", index: this.coreIndex });
  }

  _spawnCoreRusher() {
    const fromLeft = this.rng() < 0.5;
    const x = fromLeft ? 95 : ARENA_WIDTH - 95;
    const y = 175 + this.rng() * 380;
    const cx = ARENA_WIDTH / 2;
    const cy = 365;
    const dist = Math.hypot(cx - x, cy - y);
    const speed = 135 + this.rng() * 55;
    this.targets.push({
      id: this.nextId++,
      kind: "RUSHER",
      lane: fromLeft ? "A-SITE" : "B-SITE",
      x,
      y,
      vx: ((cx - x) / dist) * speed,
      vy: ((cy - y) / dist) * speed,
      radius: 31,
      hp: 1,
      maxHp: 1,
      age: 0,
      ttl: 5.5,
      points: 170,
      hitFlash: 0,
    });
  }

  /**
   * Handle pointer click / tap at logical arena coordinates (0..1280, 0..720).
   */
  handlePointerDown(x, y) {
    if (this.state === "ATTRACT") {
      this.startRun();
      return { action: "started" };
    }
    if (this.state === "SUMMARY") {
      this.summaryIdleTimer = 0;
      return { action: "summary_touch" };
    }
    if (this.state !== "PLAYING") return { action: "ignored" };

    // Phase 3: Check if clicking Plasma Core directly -> start holding defuse!
    if (this.phaseIndex === 2 && this.plasmaCore) {
      const dCore = Math.hypot(x - this.plasmaCore.x, y - this.plasmaCore.y);
      if (dCore <= this.plasmaCore.radius + 16) {
        this.holdingDefuse = true;
        this.onEvent({ type: "defuse_hold_start" });
        return { action: "defuse_hold" };
      }
    }

    // Phase 2: Check if clicking the Boss Core -> trigger Smite!
    if (this.phaseIndex === 1 && this.boss && !this.boss.resolved) {
      const dBoss = Math.hypot(x - this.boss.x, y - this.boss.y);
      if (dBoss <= this.boss.radius + 18) {
        return this.triggerPrimaryAction();
      }
    }

    // Check targets (front-most first)
    this.shotsFired += 1;
    for (let i = this.targets.length - 1; i >= 0; i--) {
      const t = this.targets[i];
      const dist = Math.hypot(x - t.x, y - t.y);
      if (dist <= t.radius + 10) {
        return this._resolveTargetHit(i, dist);
      }
    }

    // Clean miss
    this.breakStreak("MISS", x, y);
    this.onEvent({ type: "miss", x, y });
    return { action: "miss" };
  }

  handlePointerUp() {
    this.holdingDefuse = false;
  }

  /**
   * Trigger SPACE / primary tactical key (Smite in Phase 2, Hold-Defuse in Phase 3, Start in Attract).
   */
  triggerPrimaryAction(isKeyDown = true) {
    if (this.state === "ATTRACT" && isKeyDown) {
      this.startRun();
      return { action: "started" };
    }
    if (this.state !== "PLAYING") return { action: "ignored" };

    if (this.phaseIndex === 2) {
      this.holdingDefuse = Boolean(isKeyDown);
      if (isKeyDown) this.onEvent({ type: "defuse_hold_start" });
      return { action: isKeyDown ? "defuse_hold" : "defuse_release" };
    }

    if (this.phaseIndex === 1 && isKeyDown && this.boss && !this.boss.resolved) {
      const b = this.boss;
      b.resolved = true;
      if (b.hp <= b.smiteWindowHp && b.hp > 0) {
        this.smitesWon += 1;
        this.incrementStreak();
        const hpLeft = Math.max(1, Math.round(b.hp));
        const clutchMs = b.enteredGoldAt !== null ? Math.max(12, Math.round((b.age - b.enteredGoldAt) * 1000)) : 80;
        if (this.bestClutchHp === null || hpLeft < this.bestClutchHp) this.bestClutchHp = hpLeft;
        if (this.bestClutchMs === null || clutchMs < this.bestClutchMs) this.bestClutchMs = clutchMs;

        const isGodlike = hpLeft <= 95;
        const base = isGodlike ? 900 : 550;
        const label = isGodlike ? `GODLIKE CLUTCH (${hpLeft} HP · ${clutchMs}ms)!` : `SECURED (${hpLeft} HP)!`;
        this.addScore(base, label, b.x, b.y - 30, "#FFB800");
        this._spawnBurst(b.x, b.y, "#FFB800", 26);
        this.screenShake = 9;
        this.onEvent({ type: "smite_secured", hpLeft, clutchMs, isGodlike });
        this.boss = null;
        this.bossSpawnCooldown = 0.85;
        return { action: "smite_secured", hpLeft, clutchMs, isGodlike };
      } else {
        this.smitesMissed += 1;
        this.breakStreak(`EARLY SMITE (${Math.round(b.hp)} HP) — STOLEN!`, b.x, b.y - 24);
        this._spawnBurst(b.x, b.y, "#FF3355", 18);
        this.onEvent({ type: "smite_failed", reason: "early", hp: Math.round(b.hp) });
        this.boss = null;
        this.bossSpawnCooldown = 0.85;
        return { action: "smite_early", hp: Math.round(b.hp) };
      }
    }

    // In Phase 1, pressing SPACE snaps to highest-urgency hostile target ONLY if accessible keyboard mode? No, keep mouse/tap + 1/2/3 lane keys crisp!
    return { action: "noop" };
  }

  /**
   * Keyboard lane-flick accessibility (keys 1 / 2 / 3 shoot the most urgent hostile target in A-SITE / MID / B-SITE).
   */
  triggerLaneFlick(laneIdx) {
    if (this.state !== "PLAYING") return { action: "ignored" };
    const lane = LANES[laneIdx];
    if (!lane) return { action: "ignored" };
    let bestIdx = -1;
    let bestUrgency = -1;
    for (let i = 0; i < this.targets.length; i++) {
      const t = this.targets[i];
      if (t.lane !== lane.id || t.kind === "DECOY") continue;
      const urgency = t.age / Math.max(0.1, t.ttl);
      if (urgency > bestUrgency) {
        bestUrgency = urgency;
        bestIdx = i;
      }
    }
    this.shotsFired += 1;
    if (bestIdx >= 0) {
      return this._resolveTargetHit(bestIdx, 8);
    }
    this.breakStreak("EMPTY LANE", (lane.xMin + lane.xMax) / 2, 360);
    this.onEvent({ type: "miss" });
    return { action: "miss" };
  }

  _resolveTargetHit(index, distFromCenter) {
    const t = this.targets[index];
    if (t.kind === "DECOY") {
      this.decoyHits += 1;
      this.score = Math.max(0, this.score - 150);
      this.phaseScores[this.phaseIndex] = Math.max(0, this.phaseScores[this.phaseIndex] - 150);
      this.breakStreak("DECOY PENALTY -150!", t.x, t.y);
      this._spawnBurst(t.x, t.y, "#FF3355", 16);
      this.targets.splice(index, 1);
      this.onEvent({ type: "decoy_hit" });
      return { action: "decoy_hit" };
    }

    this.shotsHit += 1;
    t.hp -= 1;
    t.hitFlash = 0.14;
    if (t.hp > 0) {
      this._addPopup(t.x, t.y - 18, "ARMOR CRACKED!", "#7F52FF");
      this._spawnBurst(t.x, t.y, "#7F52FF", 8);
      this.onEvent({ type: "armor_hit" });
      return { action: "armor_hit" };
    }

    this.incrementStreak();
    const isBullseye = distFromCenter <= t.radius * 0.42;
    if (isBullseye) this.bullseyes += 1;
    const basePts = isBullseye ? Math.round(t.points * 1.4) : t.points;
    const label = isBullseye ? "BULLSEYE" : t.kind;
    const col = isBullseye ? "#FFB800" : t.kind === "RUSHER" ? "#22C55E" : "#00AEEF";
    this.addScore(basePts, label, t.x, t.y, col);
    this._spawnBurst(t.x, t.y, col, isBullseye ? 18 : 12);
    this.screenShake = Math.max(this.screenShake, isBullseye ? 5 : 2.5);
    this.targets.splice(index, 1);
    this.onEvent({ type: "target_hit", kind: t.kind, isBullseye, streak: this.streak, mult: this.multiplier() });
    return { action: "hit", kind: t.kind, isBullseye };
  }

  /**
   * Advance simulation by dt seconds (clamped <= 0.1s for stability).
   */
  step(rawDt) {
    const dt = Math.min(0.1, Math.max(0, Number(rawDt) || 0));

    // Decay particles, popups, screen shake
    this.screenShake = Math.max(0, this.screenShake - dt * 28);
    this.phaseBannerTimer = Math.max(0, this.phaseBannerTimer - dt);
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life -= dt;
      p.y -= 42 * dt;
      if (p.life <= 0) this.popups.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.94;
      pt.vy *= 0.94;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    if (this.state === "ATTRACT") {
      this._stepAttract(dt);
      return;
    }

    if (this.state === "COUNTDOWN") {
      this.countdownRemaining -= dt;
      if (this.countdownRemaining <= 0) {
        this.state = "PLAYING";
        this.phaseIndex = 0;
        this.phaseBannerTimer = 2.0;
        this.phaseBannerText = PHASES[0].title;
        this.onEvent({ type: "state_change", state: "PLAYING", phase: PHASES[0].id });
      }
      return;
    }

    if (this.state === "SUMMARY") {
      if (this.boothMode) {
        this.summaryIdleTimer += dt;
        if (this.summaryIdleTimer >= SUMMARY_IDLE_ATTRACT_SECONDS) {
          this.resetToAttract();
        }
      }
      return;
    }

    // PLAYING state
    this.elapsed += dt;
    if (this.elapsed >= TOTAL_RUN_SECONDS) {
      this.elapsed = TOTAL_RUN_SECONDS;
      this.holdingDefuse = false;
      this.state = "SUMMARY";
      this.summaryIdleTimer = 0;
      this.onEvent({ type: "run_complete", summary: this.getSummary() });
      return;
    }

    // Check phase transition
    const nextPhaseIdx = this.elapsed < 25 ? 0 : this.elapsed < 50 ? 1 : 2;
    if (nextPhaseIdx !== this.phaseIndex) {
      this.phaseIndex = nextPhaseIdx;
      this.holdingDefuse = false;
      this.targets = [];
      this.boss = null;
      this.plasmaCore = null;
      this.phaseBannerTimer = 2.2;
      this.phaseBannerText = PHASES[nextPhaseIdx].title;
      this.onEvent({ type: "phase_change", phaseIndex: nextPhaseIdx, phase: PHASES[nextPhaseIdx] });
    }

    if (this.phaseIndex === 0) this._stepPhase1(dt);
    else if (this.phaseIndex === 1) this._stepPhase2(dt);
    else this._stepPhase3(dt);
  }

  _stepAttract(dt) {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.targets.length < 5) {
      this._spawnReconTarget(true);
      this.spawnTimer = 0.65;
    }
    this.attractAiCooldown -= dt;
    if (this.attractAiCooldown <= 0) {
      const idx = this.targets.findIndex((t) => t.kind !== "DECOY" && t.age > 0.45);
      if (idx >= 0) {
        const t = this.targets[idx];
        this._spawnBurst(t.x, t.y, "#00AEEF", 10);
        this._addPopup(t.x, t.y, "+240 DEMO", "#00AEEF");
        this.targets.splice(idx, 1);
      }
      this.attractAiCooldown = 0.55;
    }
    this._updateTargets(dt, false);
  }

  _stepPhase1(dt) {
    this.spawnTimer -= dt;
    const desiredInterval = Math.max(0.42, 0.78 - (this.elapsed / 25) * 0.32);
    if (this.spawnTimer <= 0 && this.targets.length < 6) {
      this._spawnReconTarget(false);
      this.spawnTimer = desiredInterval;
    }
    this._updateTargets(dt, true);
  }

  _stepPhase2(dt) {
    // Side bonus targets occasionally appear during boss battle
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.targets.length < 2) {
      const fromLeft = this.rng() < 0.5;
      const x = fromLeft ? 165 + this.rng() * 140 : ARENA_WIDTH - 305 + this.rng() * 140;
      const y = 200 + this.rng() * 320;
      this.targets.push({
        id: this.nextId++,
        kind: "FLANKER",
        lane: fromLeft ? "A-SITE" : "B-SITE",
        x,
        y,
        vx: 0,
        vy: (this.rng() - 0.5) * 55,
        radius: 30,
        hp: 1,
        maxHp: 1,
        age: 0,
        ttl: 1.9,
        points: 160,
        hitFlash: 0,
      });
      this.spawnTimer = 1.85;
    }
    this._updateTargets(dt, false);

    if (!this.boss) {
      this.bossSpawnCooldown -= dt;
      if (this.bossSpawnCooldown <= 0 && this.elapsed < 48.0) {
        this._spawnBoss();
      }
      return;
    }

    const b = this.boss;
    b.age += dt;
    b.flash = Math.max(0, b.flash - dt);

    // Realistic allied + rival DPS cadence with mini burst spikes so players feel real Baron-smite tension!
    let dps = b.baseDps;
    b.burstTimer -= dt;
    if (b.burstTimer <= 0) {
      b.hp -= 65 + this.rng() * 55;
      b.flash = 0.12;
      b.burstTimer = 0.65 + this.rng() * 0.55;
    }
    b.hp -= dps * dt;

    if (b.hp <= b.smiteWindowHp && b.enteredGoldAt === null) {
      b.enteredGoldAt = b.age;
      this.onEvent({ type: "boss_gold_window" });
    }

    if (b.hp <= 0) {
      b.resolved = true;
      this.smitesMissed += 1;
      this.breakStreak("STOLEN BY RIVAL!", b.x, b.y - 24);
      this._spawnBurst(b.x, b.y, "#FF3355", 20);
      this.boss = null;
      this.bossSpawnCooldown = 0.85;
      this.onEvent({ type: "smite_failed", reason: "timeout" });
    }
  }

  _stepPhase3(dt) {
    if (!this.plasmaCore) {
      this.coreSpawnCooldown -= dt;
      if (this.coreSpawnCooldown <= 0 && this.elapsed < 72.5) {
        this._spawnPlasmaCore();
      }
      return;
    }

    const c = this.plasmaCore;
    c.shockFlash = Math.max(0, c.shockFlash - dt);
    c.fuseLeft -= dt;

    // Spawn interceptors rushing toward the Plasma Core
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.targets.length < 4) {
      this._spawnCoreRusher();
      this.spawnTimer = 1.05;
    }

    // Move interceptors & detect shocks against the Plasma Core
    for (let i = this.targets.length - 1; i >= 0; i--) {
      const t = this.targets[i];
      t.age += dt;
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      const dCore = Math.hypot(t.x - c.x, t.y - c.y);
      if (dCore <= c.radius + t.radius * 0.6) {
        c.defuseProgress = Math.max(0, c.defuseProgress - 0.25);
        c.shockFlash = 0.35;
        this.breakStreak("DEFUSE INTERRUPTED!", c.x, c.y - 60);
        this._spawnBurst(t.x, t.y, "#FF3355", 14);
        this.targets.splice(i, 1);
        this.onEvent({ type: "defuse_interrupted" });
      }
    }

    if (this.holdingDefuse) {
      c.defuseProgress = Math.min(1, c.defuseProgress + c.defuseRate * dt);
      if (c.defuseProgress >= 1) {
        this.defusesCompleted += 1;
        this.incrementStreak();
        const left = Math.max(0.01, Math.round(c.fuseLeft * 100) / 100);
        if (this.bestDefuseLeftSec === null || left < this.bestDefuseLeftSec) {
          this.bestDefuseLeftSec = left;
        }
        const isBuzzer = left <= 1.5;
        const base = isBuzzer ? 1200 : 750;
        const label = isBuzzer ? `${left.toFixed(2)}s BUZZER CLUTCH!` : `CORE DEFUSED (${left.toFixed(2)}s)!`;
        this.addScore(base, label, c.x, c.y - 40, "#22C55E");
        this._spawnBurst(c.x, c.y, "#22C55E", 28);
        this.screenShake = 10;
        this.holdingDefuse = false;
        this.targets = [];
        this.plasmaCore = null;
        this.coreSpawnCooldown = 0.7;
        this.onEvent({ type: "core_defused", left, isBuzzer });
        return;
      }
    }

    if (c.fuseLeft <= 0) {
      this.holdingDefuse = false;
      this.breakStreak("CORE DETONATED!", c.x, c.y - 30);
      this._spawnBurst(c.x, c.y, "#FF3355", 32);
      this.screenShake = 16;
      this.targets = [];
      this.plasmaCore = null;
      this.coreSpawnCooldown = 0.75;
      this.onEvent({ type: "core_detonated" });
    }
  }

  _updateTargets(dt, penalizeExpiry) {
    for (let i = this.targets.length - 1; i >= 0; i--) {
      const t = this.targets[i];
      t.age += dt;
      t.hitFlash = Math.max(0, t.hitFlash - dt);
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      if (t.x < 90 || t.x > ARENA_WIDTH - 90) t.vx *= -1;
      if (t.y < 145 || t.y > 600) t.vy *= -1;

      if (t.age >= t.ttl) {
        if (penalizeExpiry && t.kind !== "DECOY") {
          this.breakStreak("ESCAPED", t.x, t.y);
        }
        this.targets.splice(i, 1);
      }
    }
  }
}
