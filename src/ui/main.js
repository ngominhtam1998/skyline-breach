/**
 * SKYLINE BREACH — Booth Kiosk Controller & UI Wiring.
 */

import { SkylineGameCore } from "../engine/gameCore.js";
import { BoothLeaderboard, sanitizeTag } from "../engine/leaderboard.js";
import { SynthAudio } from "../audio/synthAudio.js";
import { ArenaRenderer, renderScoreCardPngDataUrl } from "../render/canvasRenderer.js";

const canvas = document.getElementById("arena-canvas");
const renderer = new ArenaRenderer(canvas);
const audio = new SynthAudio();
const leaderboard = new BoothLeaderboard(window.localStorage);

const summaryModal = document.getElementById("summary-modal");
const summaryStatsEl = document.getElementById("summary-stats");
const summaryRankEl = document.getElementById("summary-rank");
const tagInput = document.getElementById("player-tag");
const saveScoreForm = document.getElementById("save-score-form");
const saveStatusEl = document.getElementById("save-status");
const downloadCardBtn = document.getElementById("btn-download-card");
const playAgainBtn = document.getElementById("btn-play-again");
const leaderboardListEl = document.getElementById("leaderboard-list");
const muteBtn = document.getElementById("btn-mute");
const fullscreenBtn = document.getElementById("btn-fullscreen");
const boothToggleBtn = document.getElementById("btn-booth-mode");
const resetBtn = document.getElementById("btn-quick-reset");
const exportLbBtn = document.getElementById("btn-export-lb");
const staffResetLbBtn = document.getElementById("btn-reset-lb");
const smiteTouchBtn = document.getElementById("btn-touch-action");

let lastSavedRankPos = null;
let lastSavedTag = "C9F";
let currentSummary = null;

let game = null;
game = new SkylineGameCore({
  boothMode: true,
  onEvent: (evt) => {
    audio.handleEvent(evt);
    if (evt.type === "run_complete") {
      openSummaryModal(evt.summary);
    } else if (evt.type === "state_change") {
      if (evt.state !== "SUMMARY") {
        summaryModal.hidden = true;
      }
      updateTouchActionButton();
    } else if (evt.type === "phase_change") {
      updateTouchActionButton();
    }
  },
});

function renderLeaderboard() {
  const top = leaderboard.top(8);
  leaderboardListEl.innerHTML = top
    .map(
      (e, idx) => `
      <li class="${e.isLiveFan ? "lb-row fan" : "lb-row"}">
        <span class="lb-rank">#${idx + 1}</span>
        <span class="lb-tag">${e.tag}</span>
        <span class="lb-score">${e.score.toLocaleString()}</span>
        <span class="lb-grade grade-${e.grade.replace("+", "plus").toLowerCase()}">${e.grade}</span>
      </li>`
    )
    .join("");
}

function updateTouchActionButton() {
  if (!smiteTouchBtn || !game) return;
  if (game.state === "PLAYING" && game.phaseIndex === 1) {
    smiteTouchBtn.textContent = "⚡ SMITE CORE [SPACE]";
    smiteTouchBtn.className = "btn-tactical gold";
  } else if (game.state === "PLAYING" && game.phaseIndex === 2) {
    smiteTouchBtn.textContent = "🛡 HOLD TO DEFUSE [SPACE]";
    smiteTouchBtn.className = "btn-tactical emerald";
  } else if (game.state === "ATTRACT") {
    smiteTouchBtn.textContent = "▶ START 75s BOOTH RUN [SPACE]";
    smiteTouchBtn.className = "btn-tactical cyan";
  } else if (game.state === "SUMMARY") {
    smiteTouchBtn.textContent = "▶ PLAY AGAIN [SPACE]";
    smiteTouchBtn.className = "btn-tactical cyan";
  } else {
    smiteTouchBtn.textContent = "PHASE 1: CLICK/TAP TARGETS OR [1][2][3]";
    smiteTouchBtn.className = "btn-tactical muted";
  }
}

function openSummaryModal(summary) {
  currentSummary = summary;
  lastSavedRankPos = null;
  saveStatusEl.textContent = "Enter your 3-letter arcade tag to claim your spot on the Booth Leaderboard.";
  downloadCardBtn.disabled = false;

  summaryRankEl.innerHTML = `
    <div class="rank-badge" style="border-color:${summary.rank.accent};color:${summary.rank.accent}">${summary.rank.grade}</div>
    <div>
      <div class="rank-title">${summary.rank.title}</div>
      <div class="rank-score">${summary.score.toLocaleString()} PTS</div>
    </div>
  `;

  summaryStatsEl.innerHTML = `
    <div class="s-cell"><span>Accuracy</span><strong>${summary.accuracyPct}% (${summary.shotsHit}/${summary.shotsFired})</strong></div>
    <div class="s-cell"><span>Max Streak</span><strong>${summary.maxStreak}×</strong></div>
    <div class="s-cell"><span>Smites Secured</span><strong>${summary.smitesWon}${summary.bestClutchMs ? ` (${summary.bestClutchMs}ms)` : ""}</strong></div>
    <div class="s-cell"><span>Cores Defused</span><strong>${summary.defusesCompleted}${summary.bestDefuseLeftSec ? ` (${summary.bestDefuseLeftSec}s left)` : ""}</strong></div>
    <div class="s-cell"><span>Bullseyes</span><strong>${summary.bullseyes}</strong></div>
    <div class="s-cell"><span>Phase Scores</span><strong>${summary.phaseScores.map((s) => s.toLocaleString()).join(" / ")}</strong></div>
  `;

  summaryModal.hidden = false;
  updateTouchActionButton();
  tagInput.value = "";
  window.setTimeout(() => {
    if (!summaryModal.hidden) tagInput.focus();
  }, 450);
}

saveScoreForm.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!currentSummary) return;
  const clean = sanitizeTag(tagInput.value || "C9F");
  const { entry, rankPosition } = leaderboard.recordRun(clean, currentSummary);
  lastSavedTag = entry.tag;
  lastSavedRankPos = rankPosition;
  renderLeaderboard();
  saveStatusEl.textContent = `LOCKED IN! ${entry.tag} ranked #${rankPosition} on this Booth Kiosk (${entry.score.toLocaleString()} PTS).`;
});

downloadCardBtn.addEventListener("click", () => {
  if (!currentSummary) return;
  const tag = lastSavedRankPos ? lastSavedTag : sanitizeTag(tagInput.value || "C9F");
  const rank = lastSavedRankPos || leaderboard.top(15).filter((e) => e.score > currentSummary.score).length + 1;
  const url = renderScoreCardPngDataUrl(tag, currentSummary, rank);
  const a = document.createElement("a");
  a.href = url;
  a.download = `skyline-breach-${tag}-${currentSummary.score}.png`;
  a.click();
});

playAgainBtn.addEventListener("click", () => {
  audio.unlock();
  summaryModal.hidden = true;
  game.startRun();
});

// Canvas pointer & touch support (unified PointerEvents works across mouse + booth iPads!)
canvas.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  audio.unlock();
  const pt = renderer.toArenaCoords(e.clientX, e.clientY);
  game.handlePointerDown(pt.x, pt.y);
});
window.addEventListener("pointerup", () => game.handlePointerUp());
window.addEventListener("pointercancel", () => game.handlePointerUp());

// Dedicated touchscreen Smite / Hold-Defuse bar below arena
smiteTouchBtn.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  audio.unlock();
  game.triggerPrimaryAction(true);
});
smiteTouchBtn.addEventListener("pointerup", () => game.triggerPrimaryAction(false));
smiteTouchBtn.addEventListener("pointerleave", () => game.triggerPrimaryAction(false));

// Keyboard shortcuts (Space = Start / Smite / Hold Defuse, 1/2/3 = Lane Flick, R = Reset, M = Mute)
window.addEventListener("keydown", (e) => {
  if (document.activeElement === tagInput) return;
  if (e.code === "Space") {
    e.preventDefault();
    audio.unlock();
    if (!e.repeat) game.triggerPrimaryAction(true);
  } else if (e.key === "1" || e.key === "a" || e.key === "A") {
    audio.unlock();
    game.triggerLaneFlick(0);
  } else if (e.key === "2" || e.key === "s" || e.key === "S") {
    audio.unlock();
    game.triggerLaneFlick(1);
  } else if (e.key === "3" || e.key === "d" || e.key === "D") {
    audio.unlock();
    game.triggerLaneFlick(2);
  } else if ((e.key === "r" || e.key === "R") && !e.ctrlKey && !e.metaKey) {
    game.resetToAttract();
  } else if (e.key === "m" || e.key === "M") {
    const muted = audio.toggleMute();
    muteBtn.textContent = muted ? "🔇 Audio: OFF" : "🔊 Audio: ON";
  }
});

window.addEventListener("keyup", (e) => {
  if (e.code === "Space") {
    game.triggerPrimaryAction(false);
  }
});

// Booth Kiosk Controls
muteBtn.addEventListener("click", () => {
  const muted = audio.toggleMute();
  muteBtn.textContent = muted ? "🔇 Audio: OFF" : "🔊 Audio: ON";
});

fullscreenBtn.addEventListener("click", () => {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
});

boothToggleBtn.addEventListener("click", () => {
  game.boothMode = !game.boothMode;
  boothToggleBtn.textContent = game.boothMode ? "🖥 Kiosk Auto-Reset: ON" : "🖥 Kiosk Auto-Reset: OFF";
});

resetBtn.addEventListener("click", () => {
  game.resetToAttract();
});

exportLbBtn.addEventListener("click", () => {
  const blob = new Blob([leaderboard.exportJson()], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "skyline-breach-booth-leaderboard.json";
  a.click();
});

staffResetLbBtn.addEventListener("click", () => {
  if (window.confirm("Reset local booth leaderboard back to benchmark scores?")) {
    leaderboard.resetBooth(true);
    renderLeaderboard();
  }
});

// 60fps requestAnimationFrame loop
renderLeaderboard();
updateTouchActionButton();
let lastTs = performance.now();
function loop(ts) {
  const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
  lastTs = ts;
  game.step(dt);
  renderer.render(game, dt, leaderboard.top(5));
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// Expose read-only hook for automated browser inspection & testing
window.__SKYLINE_BREACH__ = { game, leaderboard };
