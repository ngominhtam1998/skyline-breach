# SKYLINE BREACH

**Cloud9 × JetBrains: Sky's The Limit Hackathon 2026 — Category 3: Event Mini Game (+ Bonus: Best AI-Powered Workflow Story)**

- **Live Playable Booth Game (16:9 Kiosk / Desktop / Tablet):** `https://ngominhtam1998.github.io/skyline-breach/`
- **AI-Powered JetBrains Workflow Case Study:** [AI_SHOWCASE.md](AI_SHOWCASE.md)
- **License:** MIT (100% original procedural visuals & Web Audio synth; zero copyrighted third-party assets or Riot trademarks)

## What It Is

**SKYLINE BREACH** is a fast, replayable, **75-second booth-ready esports tactical reflex mini-game** built specifically for live Cloud9 × JetBrains fan activations (LCS, VCT, GDC booths). Fans step up to a live booth display, tap the arena or press `SPACE`, and run a high-adrenaline **3-phase gauntlet** with zero learning curve:

1. **Phase 1 (`0:00–0:25`) — `RECON SWEEP`:** Flick hostile Recon, Flanker, and 2-hit Armored drones across `A-SITE`, `MID`, and `B-SITE` to build up to a **6× Overdrive multiplier** (`bullseye` center bonus) while demonstrating trigger discipline by avoiding **cyan Ally Relay Decoys** (`-150` penalty).
2. **Phase 2 (`0:25–0:50`) — `OBJECTIVE SMITE`:** High-stakes Core Bosses drop into center arena under live fluctuating DPS. Hit `SPACE` (or tap the Core) inside the flashing **GOLD `≤ 300 HP` clutch window** to secure (`≤ 95 HP` triggers `GODLIKE CLUTCH` with exact millisecond precision). Smite early or hesitate and the rival steals it!
3. **Phase 3 (`0:50–1:15`) — `FINAL DEFUSE`:** Arming Plasma Cores tick down a `7.40s` fuse while Rushers charge the center. Hold `SPACE` (or hold the Core) to charge the Defuse Sync Ring while flicking Rushers before they shock and interrupt your defuse—nail `< 1.5s` finishes for a **Buzzer Clutch Bonus**.

## Engineered Specifically for Live Event Booths

- **Zero-Friction Idle Attract Loop:** When nobody touches the booth for 35s after a run, the cabinet seamlessly resets to a live animated AI autopilot Attract Screen displaying the Top-3 Booth High Scores.
- **Instant 1-Tap Reset (`[R]`) & Kiosk Fullscreen:** Zero browser reloads between fans waiting in line.
- **Unified Input Parity:** Works seamlessly with mouse, touchscreen iPads/kiosks (dedicated bottom Smite/Hold-Defuse tactical bar), and keyboard (`1`/`2`/`3` or `A`/`S`/`D` lane flicks, `SPACE` Smite/Defuse, `M` mute).
- **Broadcast Booth Scorecard PNG Export:** Every finished run generates a downloadable `1200×675` esports match card with Rank (`S+` to `C`), Accuracy %, Best Clutch ms, Max Streak, and Phase Breakdown.
- **Persistent Booth Leaderboard + Event Staff Tools:** Local persistent leaderboard (`localStorage`) with international accent-safe 3-letter arcade tag entry (`sanitizeTag`), JSON export for event staff, and Staff Reset.

## Built & Verified with JetBrains WebStorm

- Configured with shared JetBrains project metadata in `.idea/` (`skyline-breach.iml`, `modules.xml`, `vcs.xml`, `runConfigurations/` for Node tests & dev server, and `inspectionProfiles/Project_Default.xml`).
- Verified cleanly with both deterministic Node unit tests (`npm test` -> `6/6 PASS`) and JetBrains WebStorm `2026.3.0.1` headless static code inspections (`inspect.bat` — `0` errors/warnings in `src/`).

## Run Locally & Test

Requires **Node.js 22+**.

```bash
# Run deterministic core + booth leaderboard test suite (6/6 PASS)
npm test

# Start local booth server on http://127.0.0.1:8080
npm run dev
```
