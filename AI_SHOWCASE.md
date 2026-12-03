# AI-Powered Workflow Story — Building SKYLINE BREACH with JetBrains WebStorm

**Submission for:** Cloud9 × JetBrains: Sky's The Limit Hackathon 2026 — Bonus Prize (*Best AI-Powered Workflow Story*)  
**Primary Project:** [SKYLINE BREACH](https://ngominhtam1998.github.io/skyline-breach/) (Category 3: Event Mini Game)  
**Repository:** `https://github.com/ngominhtam1998/skyline-breach`

---

## 1. The Architectural Challenge

Live convention booth mini-games fail in predictable engineering ways:
1. **Unverified game loops:** Mixing Canvas rendering, `requestAnimationFrame`, Web Audio, and gameplay rules into one monolithic file makes it impossible to prove that combo streaks, Smite clutch windows, or idle kiosk auto-resets won't bug out after 200 fans play back-to-back.
2. **Booth friction:** Heavy external asset bundles stall on crowded venue Wi-Fi, while third-party audio or trademarks risk takedowns.
3. **Silent JS regressions:** Untyped ES modules easily slip in unused symbols, type coercion comparisons (`==`), or broken DOM references.

## 2. How JetBrains WebStorm + AI Agent Workflow Solved It

We paired **JetBrains WebStorm (`2026.3.0.1`)** with a disciplined, specification-first AI coding workflow organized around three clean boundaries:

### Stage 1 — Pure Headless Simulation Before Any Pixels
Rather than prompting the AI to dump a single `index.html` game blob, we scoped a strict separation of concerns in our WebStorm project (`.idea/skyline-breach.iml` separating `src/` source root and `tests/` test root):
- `src/engine/gameCore.js`: 100% deterministic fixed-timestep simulation (`SkylineGameCore`) with an injectable Mulberry32 PRNG (`createRng(seed)`), zero DOM/Canvas imports, and structured event emission (`onEvent`).
- `src/engine/leaderboard.js`: Persistent booth leaderboard (`BoothLeaderboard`) with accent-normalizing international arcade tag sanitization (`sanitizeTag`).

### Stage 2 — Red-Green Test Loop via Shared WebStorm Run Configurations
We committed shared JetBrains run configurations inside `.idea/runConfigurations/`:
- `Run_Deterministic_Tests.xml` (`npm test` -> `node --test "tests/*.test.mjs"`)
- `Booth_Dev_Server.xml` (`npm run dev`)

Writing `tests/gameCore.test.mjs` **before** building the UI immediately caught a real international booth bug: our initial `sanitizeTag` stripped diacritics like `"tâm!"` into `"TM9"` instead of normalizing accented Unicode characters via `.normalize("NFD")` into `"TAM"`. Fixing it took 2 lines and guaranteed international fans at global events get clean 3-letter tags.

### Stage 3 — Decoupled 60fps Canvas Renderer, Procedural Synth & WebStorm Static Inspections
Once all `6/6` simulation tests were green (`133ms`), we built:
- `src/render/canvasRenderer.js`: 16:9 HiDPI broadcast arena + `1200×675` downloadable PNG Scorecard generator.
- `src/audio/synthAudio.js`: Zero-asset procedural Web Audio API synthesizer reacting directly to `SkylineGameCore`'s event stream.
- `src/ui/main.js`: Unified PointerEvents + Keyboard (`1/2/3`, `SPACE`, `R`, `M`) + Kiosk Auto-Reset controller.

We configured a strict shared inspection profile in `.idea/inspectionProfiles/Project_Default.xml` (`JSUnusedLocalSymbols`, `JSUnresolvedReference`, `UnreachableCodeJS`, `EqualityComparisonWithCoercionJS`) and executed **JetBrains WebStorm `2026.3.0.1` (`WS-263.7307.348`)** headless static inspection (`inspect.bat`) directly against the repository. On the first pass, WebStorm flagged four concrete issues in `src/` and `index.html` that manual review missed:
1. `JSUnusedGlobalSymbols` (`src/engine/gameCore.js:159, 468, 477`): dead state field `lastEventLabel` written during Phase 2 Smite events but never read by the renderer or HUD — removed cleanly.
2. `UnnecessaryLocalVariableJS` (`src/render/canvasRenderer.js:366, 378`): two redundant `alpha` locals in `_drawParticles` and `_drawPopups` — inlined directly into `ctx.globalAlpha`.
3. `JSUnresolvedReference` (`src/audio/synthAudio.js:15`): non-standard `window.webkitAudioContext` property lookup — replaced with bracket property fallback (`window["webkitAudioContext"]`) for strict DOM typing without dropping Safari compatibility.
4. `GrazieInspection` (`index.html`, `gameCore.js`, `canvasRenderer.js`): compound noun grammar (`Score Card` -> `Scorecard`) — standardized across UI and code comments.

Re-running WebStorm `inspect.bat` with a fresh VFS pass confirmed **zero** remaining `src/` JavaScript errors, unresolved references, redundant variables, or unused production symbols.

### Stage 4 — Live Browser QA Catching a Constructor Re-Entrancy TDZ Bug
Deploying to GitHub Pages and running automated live browser QA caught a real initialization bug invisible to unit tests that didn't bind `onEvent` directly to a `const` outer reference: `SkylineGameCore`'s constructor called `resetToAttract()`, which emitted `state_change` synchronously before `const game = new SkylineGameCore(...)` exited JavaScript's Temporal Dead Zone (`ReferenceError: Cannot access 'game' before initialization`). We fixed the root cause cleanly (`resetToAttract({ silent: true })` during construction) and locked it down permanently with regression Test `#7` (`npm test` -> `7/7 PASS`).

## 3. Measurable Impact of the Workflow

| Metric | Outcome |
|---|---|
| Total runtime dependencies | `0` (instant `<100ms` load on venue Wi-Fi) |
| External audio/image copyright risk | `0` (100% procedural Canvas 2D + Web Audio API) |
| Deterministic automated tests (`npm test`) | `7/7 PASS` covering Attract, Countdown, all 3 phases, Smite clutch, Defuse interrupt, Booth idle reset, Leaderboard persistence, and constructor TDZ safety |
| Real defects caught before final ship | Unicode tag normalization (`tâm!` -> `TAM`), dead `lastEventLabel` state field, 2 redundant Canvas alpha locals, `webkitAudioContext` DOM typing warning (WebStorm `2026.3.0.1` `inspect.bat`), and constructor re-entrancy TDZ crash (live browser QA) |
| Shared JetBrains `.idea/` artifacts committed | Module config, VCS mapping, 2 npm run configurations, and custom inspection profile |
