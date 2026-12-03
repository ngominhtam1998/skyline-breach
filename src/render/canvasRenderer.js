/**
 * SKYLINE BREACH — Broadcast-Grade 60fps HiDPI Canvas 2D Esports Arena Renderer
 * & Shareable Booth Scorecard PNG Generator.
 *
 * Palette: Cloud9 Electric Cyan (#00AEEF) × JetBrains Violet (#7F52FF) × Clutch Gold (#FFB800).
 */

import { ARENA_HEIGHT, ARENA_WIDTH, LANES, PHASES } from "../engine/gameCore.js";

const COLORS = {
  bgTop: "#050914",
  bgBottom: "#0a1226",
  cyan: "#00AEEF",
  violet: "#7F52FF",
  gold: "#FFB800",
  crimson: "#FF3355",
  emerald: "#22C55E",
  amber: "#F59E0B",
  ink: "#F8FAFC",
  muted: "#94A3B8",
};

function drawRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export class ArenaRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.pulseClock = 0;
  }

  /**
   * Convert client pointer coordinates to logical 1280x720 arena coordinates.
   */
  toArenaCoords(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = ARENA_WIDTH / rect.width;
    const scaleY = ARENA_HEIGHT / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }

  render(game, dt, topLeaderboard = []) {
    this.pulseClock += dt;
    const ctx = this.ctx;

    ctx.save();
    // Apply tactile screen-shake on clutches / hits
    if (game.screenShake > 0.3) {
      const mag = game.screenShake;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    this._drawBackground(ctx, game);
    this._drawLanes(ctx, game);
    this._drawTargets(ctx, game);
    if (game.boss) this._drawBoss(ctx, game.boss);
    if (game.plasmaCore) this._drawPlasmaCore(ctx, game.plasmaCore, game.holdingDefuse);
    this._drawParticles(ctx, game.particles);
    this._drawPopups(ctx, game.popups);
    this._drawHud(ctx, game);

    if (game.phaseBannerTimer > 0 && game.state === "PLAYING") {
      this._drawPhaseBanner(ctx, game);
    }
    if (game.state === "COUNTDOWN") {
      this._drawCountdown(ctx, game);
    }
    if (game.state === "ATTRACT") {
      this._drawAttractOverlay(ctx, topLeaderboard);
    }

    ctx.restore();
  }

  _drawBackground(ctx, game) {
    const grad = ctx.createLinearGradient(0, 0, 0, ARENA_HEIGHT);
    grad.addColorStop(0, COLORS.bgTop);
    grad.addColorStop(1, COLORS.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

    // Subtle tactical grid
    ctx.strokeStyle = "rgba(0, 174, 239, 0.08)";
    ctx.lineWidth = 1;
    const offset = (this.pulseClock * 24) % 48;
    for (let x = 0; x <= ARENA_WIDTH; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 86);
      ctx.lineTo(x, ARENA_HEIGHT);
      ctx.stroke();
    }
    for (let y = 86 + offset; y <= ARENA_HEIGHT; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(ARENA_WIDTH, y);
      ctx.stroke();
    }

    // Overdrive neon perimeter glow when streak >= 12
    if (game.overdriveActive && game.state === "PLAYING") {
      const pulse = 0.45 + 0.35 * Math.sin(this.pulseClock * 10);
      ctx.strokeStyle = `rgba(0, 174, 239, ${pulse})`;
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, ARENA_WIDTH - 8, ARENA_HEIGHT - 8);
    }
  }

  _drawLanes(ctx, game) {
    LANES.forEach((lane, idx) => {
      const x = lane.xMin - 40;
      const w = lane.xMax - lane.xMin + 80;
      ctx.fillStyle = "rgba(15, 23, 42, 0.35)";
      ctx.strokeStyle = "rgba(127, 82, 255, 0.22)";
      ctx.lineWidth = 1.5;
      drawRoundRect(ctx, x, 112, w, 545, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "rgba(148, 163, 184, 0.55)";
      ctx.font = "700 13px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(`${lane.id}  [KEY ${idx + 1}]`, x + 16, 136);
    });

    // Subtle footer tactical hint bar
    ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
    ctx.fillRect(0, ARENA_HEIGHT - 44, ARENA_WIDTH, 44);
    ctx.fillStyle = COLORS.muted;
    ctx.font = "600 14px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    const phase = game.currentPhase();
    ctx.fillText(
      game.state === "PLAYING"
        ? `${phase.subtitle}   ·   CLICK / TAP or [1][2][3] Lane Flick   ·   [SPACE] Smite / Hold Defuse   ·   [R] Booth Reset`
        : "CLOUD9 × JETBRAINS LIVE BOOTH EDITION   ·   75-SECOND 3-PHASE TACTICAL REFLEX CHALLENGE",
      ARENA_WIDTH / 2,
      ARENA_HEIGHT - 17
    );
  }

  _drawTargets(ctx, game) {
    for (const t of game.targets) {
      const progress = Math.min(1, t.age / Math.max(0.1, t.ttl));
      const remain = Math.max(0, 1 - progress);

      ctx.save();
      ctx.translate(t.x, t.y);

      let stroke = COLORS.crimson;
      let fill = "rgba(255, 51, 85, 0.22)";
      let label = "HOSTILE";
      if (t.kind === "DECOY") {
        stroke = COLORS.cyan;
        fill = "rgba(0, 174, 239, 0.24)";
        label = "ALLY";
      } else if (t.kind === "ARMORED") {
        stroke = COLORS.violet;
        fill = "rgba(127, 82, 255, 0.28)";
        label = `ARMOR ${t.hp}/${t.maxHp}`;
      } else if (t.kind === "FLANKER") {
        stroke = COLORS.amber;
        fill = "rgba(245, 158, 11, 0.26)";
        label = "FLANK";
      } else if (t.kind === "RUSHER") {
        stroke = COLORS.crimson;
        fill = "rgba(255, 51, 85, 0.34)";
        label = "RUSH";
      }

      if (t.hitFlash > 0) {
        fill = "rgba(255, 255, 255, 0.7)";
      }

      // Outer countdown ring
      ctx.beginPath();
      ctx.arc(0, 0, t.radius + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * remain);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 4;
      ctx.stroke();

      // Main body disc
      ctx.beginPath();
      ctx.arc(0, 0, t.radius, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      if (t.kind === "DECOY") {
        // Distinct "X / DO NOT SHOOT" friendly relay shield icon
        ctx.strokeStyle = "#E0F7FF";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, -14);
        ctx.lineTo(13, -6);
        ctx.lineTo(10, 10);
        ctx.lineTo(0, 16);
        ctx.lineTo(-10, 10);
        ctx.lineTo(-13, -6);
        ctx.closePath();
        ctx.stroke();
      } else {
        // Bullseye inner core
        ctx.beginPath();
        ctx.arc(0, 0, t.radius * 0.36, 0, Math.PI * 2);
        ctx.fillStyle = COLORS.gold;
        ctx.fill();
      }

      ctx.fillStyle = COLORS.ink;
      ctx.font = "800 11px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(label, 0, t.radius + 24);
      ctx.restore();
    }
  }

  _drawBoss(ctx, b) {
    const inGold = b.hp <= b.smiteWindowHp;
    const hpRatio = Math.max(0, b.hp / b.maxHp);
    const goldRatio = b.smiteWindowHp / b.maxHp;

    ctx.save();
    ctx.translate(b.x, b.y);

    // Rotating outer reactor rings
    const glow = inGold ? COLORS.gold : COLORS.violet;
    ctx.save();
    ctx.rotate(this.pulseClock * (inGold ? 3.5 : 1.1));
    ctx.strokeStyle = glow;
    ctx.lineWidth = inGold ? 6 : 3;
    ctx.setLineDash([22, 12]);
    ctx.beginPath();
    ctx.arc(0, 0, b.radius + 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Core sphere
    const rad = ctx.createRadialGradient(0, 0, 10, 0, 0, b.radius);
    rad.addColorStop(0, inGold ? "#FFF4CC" : "#D8B4FE");
    rad.addColorStop(0.5, inGold ? COLORS.gold : COLORS.violet);
    rad.addColorStop(1, "rgba(15, 23, 42, 0.92)");
    ctx.beginPath();
    ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
    ctx.fillStyle = b.flash > 0 ? "#FFFFFF" : rad;
    ctx.fill();
    ctx.strokeStyle = glow;
    ctx.lineWidth = 4;
    ctx.stroke();

    // Exact HP readout inside core
    ctx.fillStyle = "#050914";
    ctx.font = "900 32px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${Math.max(0, Math.ceil(b.hp))}`, 0, 8);
    ctx.font = "800 13px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("CORE HP", 0, 28);

    // Boss Name & Broadcast HP Bar above reactor
    const barW = 460;
    const barH = 26;
    const bx = -barW / 2;
    const by = -b.radius - 66;
    ctx.fillStyle = COLORS.ink;
    ctx.font = "800 16px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(b.name, 0, by - 10);

    drawRoundRect(ctx, bx, by, barW, barH, 8);
    ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    ctx.fill();

    // Gold Smite Zone highlight on left portion of HP bar
    const goldW = barW * goldRatio;
    drawRoundRect(ctx, bx, by, goldW, barH, 8);
    ctx.fillStyle = inGold ? "rgba(255, 184, 0, 0.45)" : "rgba(255, 184, 0, 0.2)";
    ctx.fill();

    // Remaining HP fill
    drawRoundRect(ctx, bx, by, barW * hpRatio, barH, 8);
    ctx.fillStyle = inGold ? COLORS.gold : COLORS.cyan;
    ctx.fill();

    // Smite threshold marker line
    ctx.strokeStyle = COLORS.gold;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bx + goldW, by - 4);
    ctx.lineTo(bx + goldW, by + barH + 4);
    ctx.stroke();

    // Tactical Smite callout below core
    ctx.fillStyle = inGold ? COLORS.gold : COLORS.muted;
    ctx.font = inGold ? "900 20px 'Segoe UI', system-ui, sans-serif" : "700 15px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(
      inGold ? "⚡ SMITE NOW! [PRESS SPACE OR TAP CORE] ⚡" : `WAIT FOR GOLD THRESHOLD (≤ ${b.smiteWindowHp} HP)`,
      0,
      b.radius + 48
    );

    ctx.restore();
  }

  _drawPlasmaCore(ctx, c, holdingDefuse) {
    const fuseRatio = Math.max(0, c.fuseLeft / c.fuseMax);
    const urgent = c.fuseLeft <= 2.2;

    ctx.save();
    ctx.translate(c.x, c.y);

    // Outer fuse countdown ring
    ctx.beginPath();
    ctx.arc(0, 0, c.radius + 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fuseRatio);
    ctx.strokeStyle = urgent ? COLORS.crimson : COLORS.amber;
    ctx.lineWidth = 6;
    ctx.stroke();

    // Inner defuse progress ring
    ctx.beginPath();
    ctx.arc(0, 0, c.radius + 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * c.defuseProgress);
    ctx.strokeStyle = COLORS.emerald;
    ctx.lineWidth = 10;
    ctx.stroke();

    // Core disc
    ctx.beginPath();
    ctx.arc(0, 0, c.radius, 0, Math.PI * 2);
    ctx.fillStyle = c.shockFlash > 0
      ? "rgba(255, 51, 85, 0.7)"
      : holdingDefuse
        ? "rgba(34, 197, 94, 0.28)"
        : "rgba(15, 23, 42, 0.9)";
    ctx.fill();
    ctx.strokeStyle = holdingDefuse ? COLORS.emerald : urgent ? COLORS.crimson : COLORS.cyan;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = COLORS.ink;
    ctx.font = "900 32px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${Math.max(0, c.fuseLeft).toFixed(2)}s`, 0, 10);

    ctx.fillStyle = holdingDefuse ? COLORS.emerald : COLORS.cyan;
    ctx.font = "800 14px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(
      holdingDefuse ? `DEFUSING ${Math.round(c.defuseProgress * 100)}%` : "HOLD [SPACE] OR CORE",
      0,
      c.radius + 40
    );

    ctx.fillStyle = COLORS.ink;
    ctx.font = "800 15px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(`${c.label} — STOP RUSHERS & DEFUSE!`, 0, -c.radius - 42);

    ctx.restore();
  }

  _drawParticles(ctx, particles) {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  _drawPopups(ctx, popups) {
    for (const p of popups) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / (p.maxLife * 0.6)));
      ctx.fillStyle = p.color;
      ctx.font = "900 18px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  _drawHud(ctx, game) {
    // Top esports broadcast bar
    ctx.fillStyle = "rgba(6, 10, 22, 0.92)";
    ctx.fillRect(0, 0, ARENA_WIDTH, 84);
    ctx.fillStyle = COLORS.cyan;
    ctx.fillRect(0, 82, ARENA_WIDTH, 2);

    // Left: Score + Streak Multiplier
    ctx.textAlign = "left";
    ctx.fillStyle = COLORS.muted;
    ctx.font = "700 12px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("SCORE", 28, 26);
    ctx.fillStyle = COLORS.ink;
    ctx.font = "900 32px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(Math.round(game.score).toLocaleString(), 28, 62);

    const mult = game.multiplier();
    ctx.fillStyle = mult >= 4 ? COLORS.gold : mult >= 2 ? COLORS.cyan : COLORS.muted;
    ctx.font = "900 22px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(`${mult}×  (${game.streak} STREAK)`, 215, 58);

    // Center: Phase title & Countdown clock
    ctx.textAlign = "center";
    const phase = game.currentPhase();
    ctx.fillStyle = COLORS.cyan;
    ctx.font = "800 14px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(phase.title, ARENA_WIDTH / 2, 26);

    const rem = game.timeRemaining();
    ctx.fillStyle = rem <= 10 && game.state === "PLAYING" ? COLORS.crimson : COLORS.ink;
    ctx.font = "900 34px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(`${rem.toFixed(1)}s`, ARENA_WIDTH / 2, 64);

    // Phase progress pips
    PHASES.forEach((p, i) => {
      const px = ARENA_WIDTH / 2 - 72 + i * 54;
      drawRoundRect(ctx, px, 70, 44, 6, 3);
      ctx.fillStyle = i < game.phaseIndex ? COLORS.emerald : i === game.phaseIndex ? COLORS.cyan : "rgba(148,163,184,0.28)";
      ctx.fill();
    });

    // Right: Accuracy & Objectives
    ctx.textAlign = "right";
    ctx.fillStyle = COLORS.muted;
    ctx.font = "700 12px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("ACCURACY · OBJECTIVES", ARENA_WIDTH - 28, 26);
    ctx.fillStyle = COLORS.ink;
    ctx.font = "800 22px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(
      `${game.accuracyPct()}%   ·   SMITE ${game.smitesWon}   ·   DEFUSE ${game.defusesCompleted}`,
      ARENA_WIDTH - 28,
      58
    );
  }

  _drawPhaseBanner(ctx, game) {
    const alpha = Math.min(1, game.phaseBannerTimer * 1.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    drawRoundRect(ctx, ARENA_WIDTH / 2 - 280, 150, 560, 88, 14);
    ctx.fillStyle = "rgba(6, 10, 22, 0.92)";
    ctx.fill();
    ctx.strokeStyle = COLORS.cyan;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = COLORS.cyan;
    ctx.font = "900 28px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(game.phaseBannerText, ARENA_WIDTH / 2, 190);
    ctx.fillStyle = COLORS.ink;
    ctx.font = "600 15px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(game.currentPhase().subtitle, ARENA_WIDTH / 2, 220);
    ctx.restore();
  }

  _drawCountdown(ctx, game) {
    ctx.fillStyle = "rgba(5, 9, 20, 0.65)";
    ctx.fillRect(0, 84, ARENA_WIDTH, ARENA_HEIGHT - 84);
    const num = Math.ceil(game.countdownRemaining * (3 / 1.8));
    const label = num <= 0 ? "BREACH!" : String(Math.min(3, num));
    ctx.fillStyle = COLORS.cyan;
    ctx.font = "900 120px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(label, ARENA_WIDTH / 2, ARENA_HEIGHT / 2 + 24);
    ctx.fillStyle = COLORS.ink;
    ctx.font = "700 20px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("PHASE 1: FLICK HOSTILE DRONES · DO NOT SHOOT CYAN ALLY DECOYS", ARENA_WIDTH / 2, ARENA_HEIGHT / 2 + 82);
  }

  _drawAttractOverlay(ctx, topLeaderboard) {
    ctx.fillStyle = "rgba(5, 9, 20, 0.68)";
    ctx.fillRect(0, 84, ARENA_WIDTH, ARENA_HEIGHT - 128);

    // Center booth hero card
    drawRoundRect(ctx, ARENA_WIDTH / 2 - 410, 145, 820, 445, 20);
    ctx.fillStyle = "rgba(9, 15, 31, 0.94)";
    ctx.fill();
    ctx.strokeStyle = COLORS.cyan;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = COLORS.violet;
    ctx.font = "800 15px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("CLOUD9 × JETBRAINS · LIVE EVENT BOOTH EDITION", ARENA_WIDTH / 2, 192);

    ctx.fillStyle = COLORS.ink;
    ctx.font = "900 58px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("SKYLINE BREACH", ARENA_WIDTH / 2, 256);

    ctx.fillStyle = COLORS.muted;
    ctx.font = "600 18px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("75-Second 3-Phase Tactical Reflex Gauntlet · Recon Sweep → Objective Smite → Final Defuse", ARENA_WIDTH / 2, 294);

    // 3 Phase mini badges
    const badges = [
      ["0:00–0:25", "RECON SWEEP", "Flick drones, dodge cyan decoys", COLORS.cyan],
      ["0:25–0:50", "OBJECTIVE SMITE", "SPACE inside Gold ≤300 HP window", COLORS.gold],
      ["0:50–1:15", "FINAL DEFUSE", "Hold Core & clear incoming rushers", COLORS.emerald],
    ];
    badges.forEach(([t, h, d, col], idx) => {
      const bx = ARENA_WIDTH / 2 - 365 + idx * 250;
      drawRoundRect(ctx, bx, 326, 230, 108, 12);
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = col;
      ctx.font = "800 12px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(t, bx + 115, 352);
      ctx.fillStyle = COLORS.ink;
      ctx.font = "900 16px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(h, bx + 115, 378);
      ctx.fillStyle = COLORS.muted;
      ctx.font = "600 12px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(d, bx + 115, 408);
    });

    // Pulsing CTA button
    const pulse = 0.85 + 0.15 * Math.sin(this.pulseClock * 5);
    drawRoundRect(ctx, ARENA_WIDTH / 2 - 280, 464, 560, 62, 12);
    ctx.fillStyle = `rgba(0, 174, 239, ${pulse})`;
    ctx.fill();
    ctx.fillStyle = "#050914";
    ctx.font = "900 21px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("CLICK ARENA OR PRESS [SPACE] TO PLAY", ARENA_WIDTH / 2, 502);

    // Top 3 booth benchmark ribbon
    if (topLeaderboard.length > 0) {
      const topLine = topLeaderboard
        .slice(0, 3)
        .map((e, i) => `#${i + 1} ${e.tag} ${e.score.toLocaleString()} (${e.grade})`)
        .join("   ·   ");
      ctx.fillStyle = COLORS.gold;
      ctx.font = "700 14px 'Segoe UI', system-ui, sans-serif";
      ctx.fillText(`BOOTH HIGH SCORES:  ${topLine}`, ARENA_WIDTH / 2, 560);
    }
  }
}

/**
 * Render a broadcast-ready 1200x675 shareable Booth Match Scorecard PNG.
 */
export function renderScoreCardPngDataUrl(tag, summary, rankPosition) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 675;
  const ctx = canvas.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 1200, 675);
  grad.addColorStop(0, "#050914");
  grad.addColorStop(1, "#0d1b38");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1200, 675);

  ctx.strokeStyle = COLORS.cyan;
  ctx.lineWidth = 6;
  drawRoundRect(ctx, 24, 24, 1152, 627, 22);
  ctx.stroke();

  ctx.fillStyle = COLORS.violet;
  ctx.font = "800 20px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText("CLOUD9 × JETBRAINS · LIVE EVENT BOOTH SCORE CARD", 64, 84);

  ctx.fillStyle = COLORS.ink;
  ctx.font = "900 62px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText("SKYLINE BREACH", 64, 152);

  // Player Tag + Rank Badge
  drawRoundRect(ctx, 840, 64, 290, 148, 18);
  ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
  ctx.fill();
  ctx.strokeStyle = summary.rank.accent;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = summary.rank.accent;
  ctx.font = "900 72px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(summary.rank.grade, 985, 148);
  ctx.fillStyle = COLORS.ink;
  ctx.font = "800 18px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(summary.rank.title, 985, 188);

  // Score hero
  ctx.textAlign = "left";
  ctx.fillStyle = COLORS.cyan;
  ctx.font = "900 84px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(summary.score.toLocaleString(), 64, 276);
  ctx.fillStyle = COLORS.muted;
  ctx.font = "700 24px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(`PLAYER TAG: ${tag}   ·   BOOTH RANK #${rankPosition}`, 64, 318);

  // 4 Key telemetry boxes
  const stats = [
    ["ACCURACY", `${summary.accuracyPct}%`],
    ["MAX STREAK", `${summary.maxStreak}×`],
    ["SMITES SECURED", `${summary.smitesWon}${summary.bestClutchMs ? ` (${summary.bestClutchMs}ms)` : ""}`],
    ["CORES DEFUSED", `${summary.defusesCompleted}${summary.bestDefuseLeftSec ? ` (${summary.bestDefuseLeftSec}s)` : ""}`],
  ];
  stats.forEach(([k, v], i) => {
    const sx = 64 + i * 272;
    drawRoundRect(ctx, sx, 366, 250, 128, 14);
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    ctx.fill();
    ctx.strokeStyle = "rgba(0, 174, 239, 0.45)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = COLORS.muted;
    ctx.font = "700 15px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(k, sx + 22, 404);
    ctx.fillStyle = COLORS.ink;
    ctx.font = "900 30px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(v, sx + 22, 456);
  });

  // Phase breakdown footer
  ctx.fillStyle = COLORS.muted;
  ctx.font = "700 18px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(
    `PHASE BREAKDOWN:  P1 Recon ${summary.phaseScores[0].toLocaleString()}   ·   P2 Smite ${summary.phaseScores[1].toLocaleString()}   ·   P3 Defuse ${summary.phaseScores[2].toLocaleString()}`,
    64,
    562
  );
  ctx.fillStyle = COLORS.cyan;
  ctx.font = "700 16px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText("ngominhtam1998.github.io/skyline-breach   ·   Built with JetBrains WebStorm", 64, 610);

  return canvas.toDataURL("image/png");
}
