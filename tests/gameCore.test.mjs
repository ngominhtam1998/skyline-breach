/**
 * SKYLINE BREACH — Deterministic Automated Test Suite (Node 22+ native test runner).
 * Verifies all 3 gameplay phases, combo overdrive multipliers, decoy penalties,
 * Smite clutch windows, Plasma Core defuse interrupts, booth idle attract reset,
 * and persistent leaderboard ranking.
 */

import assert from "node:assert/strict";
import test from "node:test";
import {
  COUNTDOWN_SECONDS,
  SUMMARY_IDLE_ATTRACT_SECONDS,
  SkylineGameCore,
  TOTAL_RUN_SECONDS,
  computeRankGrade,
  createRng,
  multiplierForStreak,
} from "../src/engine/gameCore.js";
import { BoothLeaderboard, sanitizeTag } from "../src/engine/leaderboard.js";

test("1. Streak multiplier & esports rank grade tiers behave deterministically", () => {
  assert.equal(multiplierForStreak(0), 1);
  assert.equal(multiplierForStreak(3), 2);
  assert.equal(multiplierForStreak(7), 3);
  assert.equal(multiplierForStreak(12), 4);
  assert.equal(multiplierForStreak(20), 6);

  assert.equal(computeRankGrade(17000, 88).grade, "S+");
  assert.equal(computeRankGrade(12500, 78).grade, "S");
  assert.equal(computeRankGrade(9000, 60).grade, "A");
  assert.equal(computeRankGrade(5500, 50).grade, "B");
  assert.equal(computeRankGrade(1200, 30).grade, "C");
});

test("2. Attract -> Countdown -> Phase 1 Recon Sweep: clean hit, bullseye & decoy penalty", () => {
  const events = [];
  const game = new SkylineGameCore({ rng: createRng(42), onEvent: (e) => events.push(e.type) });
  assert.equal(game.state, "ATTRACT");
  assert.ok(game.targets.length >= 4, "Attract mode starts alive with demo targets");

  // Click starts countdown
  game.handlePointerDown(640, 360);
  assert.equal(game.state, "COUNTDOWN");

  // Step through countdown into PLAYING
  for (let i = 0; i < Math.ceil((COUNTDOWN_SECONDS + 0.1) / 0.05); i++) game.step(0.05);
  assert.equal(game.state, "PLAYING");
  assert.equal(game.phaseIndex, 0);

  // Inject deterministic hostile target & decoy to test exact hit/penalty logic
  game.targets = [
    { id: 101, kind: "RECON", lane: "MID", x: 640, y: 360, vx: 0, vy: 0, radius: 38, hp: 1, maxHp: 1, age: 0, ttl: 2, points: 120, hitFlash: 0 },
    { id: 102, kind: "DECOY", lane: "A-SITE", x: 240, y: 360, vx: 0, vy: 0, radius: 34, hp: 1, maxHp: 1, age: 0, ttl: 2, points: -150, hitFlash: 0 },
  ];

  // Center bullseye hit on RECON
  const hitRes = game.handlePointerDown(640, 360);
  assert.equal(hitRes.action, "hit");
  assert.equal(hitRes.isBullseye, true);
  assert.equal(game.streak, 1);
  assert.equal(game.bullseyes, 1);
  assert.equal(game.score, 168); // round(120 * 1.4) * 1

  // Shooting cyan DECOY breaks streak and applies -150 penalty
  const decRes = game.handlePointerDown(240, 360);
  assert.equal(decRes.action, "decoy_hit");
  assert.equal(game.streak, 0);
  assert.equal(game.decoyHits, 1);
  assert.equal(game.score, 18); // 168 - 150
});

test("3. Phase 2 Objective Smite: early smite fails, gold <= 300 HP window secures clutch", () => {
  const game = new SkylineGameCore({ rng: createRng(7) });
  game.startRun();
  for (let i = 0; i < 40; i++) game.step(0.05); // finish countdown

  // Advance cleanly into Phase 2 (25.5s)
  while (game.elapsed < 26.0) game.step(0.05);
  assert.equal(game.phaseIndex, 1);

  // Force boss spawn with HP above gold threshold -> early smite must fail!
  game._spawnBoss();
  game.boss.hp = 620;
  const early = game.triggerPrimaryAction(true);
  assert.equal(early.action, "smite_early");
  assert.equal(game.smitesMissed, 1);
  assert.equal(game.boss, null);

  // Spawn second boss and wait/set into godlike gold window (<= 95 HP)
  game._spawnBoss();
  game.boss.hp = 72;
  game.boss.enteredGoldAt = 1.0;
  game.boss.age = 1.045;
  const clutch = game.triggerPrimaryAction(true);
  assert.equal(clutch.action, "smite_secured");
  assert.equal(clutch.isGodlike, true);
  assert.equal(clutch.hpLeft, 72);
  assert.equal(clutch.clutchMs, 45);
  assert.equal(game.smitesWon, 1);
  assert.equal(game.bestClutchHp, 72);
  assert.equal(game.bestClutchMs, 45);
});

test("4. Phase 3 Final Defuse: rusher interrupts defuse progress, uninterrupted hold completes buzzer defuse", () => {
  const game = new SkylineGameCore({ rng: createRng(99) });
  game.startRun();
  for (let i = 0; i < 40; i++) game.step(0.05);
  while (game.elapsed < 51.0) game.step(0.05);
  assert.equal(game.phaseIndex, 2);

  game._spawnPlasmaCore();
  game.targets = [];
  game.plasmaCore.fuseLeft = 4.0;
  game.triggerPrimaryAction(true); // hold SPACE to defuse
  for (let i = 0; i < 10; i++) game.step(0.05); // 0.5s holding -> ~0.26 progress
  assert.ok(game.plasmaCore.defuseProgress > 0.2);

  // Place a rusher right on the core -> must shock and drop defuseProgress
  const beforeShock = game.plasmaCore.defuseProgress;
  game.targets.push({
    id: 500,
    kind: "RUSHER",
    lane: "A-SITE",
    x: game.plasmaCore.x + 10,
    y: game.plasmaCore.y,
    vx: 0,
    vy: 0,
    radius: 31,
    hp: 1,
    maxHp: 1,
    age: 0,
    ttl: 5,
    points: 170,
    hitFlash: 0,
  });
  game.step(0.05);
  assert.ok(game.plasmaCore.defuseProgress < beforeShock, "Rusher impact must interrupt defuse progress");

  // Clear rushers and finish defuse cleanly
  game.targets = [];
  game.holdingDefuse = true;
  for (let i = 0; i < 45 && game.plasmaCore; i++) {
    game.targets = [];
    game.step(0.05);
  }
  assert.equal(game.defusesCompleted, 1);
  assert.ok(game.score >= 750);
});

test("5. Full 75s run finishes to SUMMARY and auto-resets to ATTRACT after booth idle timeout", () => {
  const game = new SkylineGameCore({ rng: createRng(123), boothMode: true });
  game.startRun();
  for (let i = 0; i < 40; i++) game.step(0.05);
  assert.equal(game.state, "PLAYING");

  while (game.state === "PLAYING") game.step(0.1);
  assert.equal(game.state, "SUMMARY");
  assert.equal(game.elapsed, TOTAL_RUN_SECONDS);

  // Booth idle reset after SUMMARY_IDLE_ATTRACT_SECONDS
  for (let i = 0; i < Math.ceil((SUMMARY_IDLE_ATTRACT_SECONDS + 0.5) / 0.1); i++) {
    game.step(0.1);
  }
  assert.equal(game.state, "ATTRACT");
});

test("6. BoothLeaderboard sanitizes 3-letter arcade tags, ranks descending, exports JSON & resets cleanly", () => {
  assert.equal(sanitizeTag("tâm!"), "TAM");
  assert.equal(sanitizeTag("c9_pro"), "C9P");
  assert.equal(sanitizeTag(""), "C9F");

  const mem = new Map();
  const fakeStorage = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, v),
  };
  const lb = new BoothLeaderboard(fakeStorage);
  assert.equal(lb.top(5).length, 5);

  const { entry, rankPosition } = lb.recordRun("tam", {
    score: 19200,
    accuracyPct: 94,
    bestClutchMs: 31,
    rank: { grade: "S+" },
  });
  assert.equal(entry.tag, "TAM");
  assert.equal(rankPosition, 1);
  assert.equal(lb.top(1)[0].tag, "TAM");
  assert.match(lb.exportJson(), /skyline-breach-booth-leaderboard\/v1/);

  // Reload from storage verifies persistence
  const lb2 = new BoothLeaderboard(fakeStorage);
  assert.equal(lb2.top(1)[0].score, 19200);

  lb2.resetBooth(true);
  assert.equal(lb2.top(1)[0].tag, "C9Z");
});

test("7. Constructor does not synchronously fire onEvent (prevents caller TDZ ReferenceError)", () => {
  const seen = [];
  const g = new SkylineGameCore({
    seed: 123,
    onEvent: (evt) => {
      seen.push(`${evt.type}:${g.state}`);
    },
  });
  assert.equal(seen.length, 0);
  g.resetToAttract();
  assert.deepEqual(seen, ["state_change:ATTRACT"]);
});
