# Changelog

## 0.24.1 — 2026-12-15

- In a download list, if a ZIP form transfer loses its connection after bytes arrive, Qwen can reopen the original page once and choose a newly observed button. No form is resubmitted automatically. A denial, failed certificate check or timeout before data arrives does not offer this recovery.

## 0.24.0 — 2026-12-15

- QwenRunner can choose a visible ZIP download button on an explicitly requested page in a list or a --require-files task. If the button is disabled the model can wait or inspect other links. It still reviews the staged result for each list entry.
- Support is limited to simple same-origin public archive forms with no user input. No cookies are sent. One temporary redirect can return to the same endpoint. Form data and temporary URLs stay out of task state. One-shot ZIP transfers use the existing archive limits and start over after interruption.

## 0.23.1 — 2026-12-15

- When an attachment is missing, QwenRunner stops offering the same attachment, stale buttons and waits for that page during the pass. Distinct observed links remain available. Later navigation errors preserve the missing-file diagnosis in the partial report. Explicit resume can check again.

## 0.23.0 — 2026-12-15

- QwenRunner accepts public HTTPS pages and file links from more sites in download lists and XLSX drafts. Check the draft before starting. Each row gets its own model decisions for navigation, buttons, waits, alternatives and file review.
- Qwen can use a previous successful method on the same origin as a hint within the job. A single browser replaces parallel scripted list processing. The runner checkpoints each decision and verifies the bytes before counting an accepted file.
- Plasma Reactor 0.7.1 shows button, wait, attachment and review actions. Ordinary download tasks can also inspect button destinations. Direct ZIP files stay sealed. Sites requiring arbitrary form submissions, sign-in or privileged access remain unsupported.

## 0.22.0 — 2026-12-15

- Plasma Reactor 0.7.0 has two views in one window. Click **Имитатор** (1) for animated source code or **Агент** (2) for Qwen. Switching preserves the typing position and selected chat and leaves running or paused jobs alone.
- The simulator attaches the private Qwen sampler only when you first open Agent. Each view has its own tracers and controls.

## 0.21.3 — 2026-12-15

- When resuming one large disc download, Qwen can choose a stream or bounded parallel ranges on servers with a strong ETag. The reader rejects changed or mismatched responses and writes only contiguous bytes. Slow disc transfers have a longer deadline.

## 0.21.2 — 2026-12-15

- Check the actual format of disc attachments regardless of the link label. Support single-volume RAR 4 and 7z with a recognized trailing metadata record.
- Recognize missing attachments at the button response and reject HTML 404 pages disguised as binary downloads. Incomplete list reports include a reason for each missing file.

## 0.21.1 — 2026-12-15

- Recognize PlayStation media attachments explicitly labelled 7z. The on-disk format still comes from the validated archive header.
- Plasma Reactor 0.6.1 shows aggregate MiB for active disc transfers. Progress refreshes status while data arrives, with no extra steps or filenames in the journal.

## 0.21.0 — 2026-12-15

- Plasma Reactor 0.6.0 adds paste shortcuts, an explicit paste button and an XLSX picker to the macOS Qwen composer. A workbook creates a draft of supported links. Starting a job remains a separate action.
- QwenRunner supports timed public attachments on selected sites, bounded list downloads, private checkpoints per file and resumable disc archives. Qwen can inspect, retry or defer failed items. Only verified, distinct files count towards completion.
- Imports skip unsupported links. Archive checks cover signatures, structure and local hashes. Files remain unopened. Full details and limits are in the worker README.

## 0.20.0 — 2026-12-15

- Plasma Reactor 0.5.0 adds a clickable chat list on macOS. N opens a native task composer. Drafts run only on explicit start. Stop and resume use the selected job’s saved progress. Each chat has separate download, task and result controls.
- H opens a private idea dialog from Plasma or Agent Arena. The worker considers queued suggestions between steps and reports its decision without publishing their text. The default job also has a Qwen-Hint.command launcher.
- Verified 526 Python tests, 40 worker tests, 11 Rust tests, Clippy, Windows cross-check and wheel contents. A two-job fixture covered suggestion delivery, pause, isolation and resume. Native window checks ran on macOS Metal.

## 0.19.1 — 2026-12-15

- QwenRunner retries temporary network failures after 1.5, 6 and 15 seconds. Each attempt checks the destination again. Access denials, invalid certificates and unsupported files stop immediately.
- Numbered links now accept the same bracketed IDs shown to the model. Recovery preserves the technical cause of failed transfers. Repeated downloads skipped by the loop guard are marked as duplicates.
- All 37 worker tests passed, including bounded retries, refusal handling and selection of a displayed link. A separate public text file passed the local digest check.

## 0.19.0 — 2026-12-15

- Plasma Reactor 0.4.0 now attaches to QwenRunner with `--qwen` or **Qwen-Plasma.command**. The native Rust panel shows live activity, step history, failures, downloads and review counts. Enter toggles Chrome without restarting the agent.
- New steps light up GPU tracers. A breathing amber ring marks a request for input and a steady mint ring marks model confirmation. Previous steps populate history without replaying pulses.
- The optional mode uses the existing Python sampler over a private pipe and works without a dashboard or open port. It excludes mock, file and HTTP inputs.
- Verified the macOS Metal window with synthetic telemetry and attached to a running worker. Passed 10 Rust tests, Clippy, the Windows cross-check, 520 Python tests and 34 worker tests.

## 0.18.0 — 2026-12-15

- Added a local QwenRunner feed in Agent Arena, including activity, file and verification counters, browser visibility and a reactor driven by observed steps. The optional Plasma bridge sends anonymous step events to loopback.
- Added the optional Node worker and macOS launchers. Opening the viewer alone never starts inference. Private task text, pages and answers stay out of the feed and the repository. Qwen steps are live only and are not replayed.
- The worker can resume checkpoints, receive manual browser verification and verify supported public downloads. Completion is the local model’s own evaluation.
- Validated 518 Python tests, 34 worker tests, wheel packaging and a live terminal attachment.

## 0.17.0 — 2026-12-10

- Work messages now illuminate individual particles in the reactor’s existing streams. Each highlighted tracer leaves a yellow streak and carries a smaller orbiting spark in both plasma and wireframe views.
- Start the offline demo with `--mock-events` to see a first message after one second and another every four seconds. Add `--listen 8765` to receive external messages alongside the demo. [Native recording](docs/screenshots/plasma-api-tracers.mp4).
- Verified the offline generator and local HTTP delivery in the native Metal window, including a retried message and a session with both inputs active. All 8 Rust tests and 511 Python tests passed.
- Cargo checks passed for x86-64 Windows (MSVC) and Linux (GNU). The native recording was captured on macOS.

## 0.16.1 — 2026-12-10

- Added a [wireframe material](docs/screenshots/plasma-wireframe.png) to the native Plasma Reactor. Press W to change materials in the workspace or immersive view, or pass `--wireframe` at launch.
- Verified the material switch in both views and the arrival of a message satellite in the native Metal window. All 7 Rust tests and 511 Python tests passed.

## 0.16.0 — 2026-12-10

- The native Plasma Reactor now pairs its GPU scene with a syntax-highlighted source panel. It types bundled shaders or an explicitly selected local file. Tab restores the immersive view.
- An opt-in loopback HTTP API receives work-message events. Each new message sends an impulse through the core and puts a gold satellite into orbit. Sources, demo/live origin and the active count appear in the window. An optional Apple Mail rule can publish real arrivals using the message ID alone. [Usage and recording](experiments/plasma-reactor/README.md).
- Verified two demo messages, a retried delivery, local Python source playback and the immersive toggle in a native Metal window. The Mail action was compiled and its sender exercised with a test ID. Seven Rust tests and 511 Python tests passed.

## 0.15.0 — 2026-12-10

- Added a standalone [Plasma Reactor design experiment](experiments/plasma-reactor/README.md) in Rust. WGSL shaders simulate 8,192 orbiting particles, accumulate fading trails, and shade the plasma surface. Space sends an impulse through the field.
- Launch the native window with `cargo run --locked -p plasma-reactor` from the checkout. [Capture from macOS](docs/screenshots/plasma-reactor-native.mp4).
- Verified on Apple Silicon with Metal, including the impulse, portrait resize and exit. Rust formatting, Clippy and all 511 Python tests passed.

## 0.14.0 — 2026-11-05

- Added the Anime Pianist visual: a large procedural ASCII portrait of an anime girl at a piano. Hair, face, dress, sleeves and hands are drawn from scalable art-unit geometry, so the portrait fills a 48×16 terminal or a 240×60 one, with a piano keyboard across the whole width.
- The portrait blinks on a deterministic schedule, the irises wander, long strands sway with the intensity level, hands travel between keys of a synthetic two-hand melody, pressed keys glow, notes float upward and the mouth opens on the melody's top note. A `pulse_bpm` binding sets the tempo; there is no audio.
- Added `P → Anime pianist / full size`, which selects the visual and opens the immersive view, and the `--fullscreen visual|scope` start-up option. Fullscreen remains temporary view state outside saved preferences, presets and capsules.
- Rendering stays pure and deterministic: the static portrait layer is cached per viewport, the whole frame is a function of time, size and bindings, and it replays identically. Help and command search mention the new view.
- Validation: new pianist tests cover bounds and ASCII output at eight sizes, repeatability, blinking, melody/key highlighting, floating notes, tempo bindings, palette action, CLI flag, fullscreen rendering from 48×16 to 240×60 and an actual curses start-up in fullscreen. Added actual Renderer PNG/GIF previews. No new dependencies, settings writes or model calls.

## 0.13.1 — 2026-10-31

- Named the public project Vibe Reactor Console (`vibe-reactor-console`) and added English repository and package descriptions.
- Added an English README with portable setup instructions, controls and actual screenshots; preserved the Russian guide as README.ru.md.
- Added the `vibe-reactor-console` installed command and `dev_console.py` checkout launcher. The existing `devos` command, `python -m devos`, `dev_show.py`, configuration paths and internal DEV/OS identifiers remain compatible.
- Validation: 501 passing tests. Built and installed the staged wheel outside the checkout; both installed commands, both checkout launchers, module entry point, all three games, reactor and 18 snippets passed without new runtime dependencies or settings writes. English and Russian README links and CLI examples were checked.

## 0.13.0 — 2026-10-31

- Added screen 8 / Arcade with three playable local games: Snake, Falling Blocks and the original side-scrolling Byte Runner.
- Snake grows, accelerates and checks wall/self collisions; Blocks has seven-bag pieces, wall-kick rotation, ghost landing, next preview, line clearing and scoring.
- Byte Runner adds an original scrolling level with platforms, pits, coins, enemies, stomps, springs, checkpoints, three lives and a finish flag.
- Added explicit game selection, start/resume, pause, restart and safe return to the hub. Games freeze while hidden, behind modals/fullscreen or below the minimum terminal size; live services continue independently.
- Games own their keys without changing dashboard options or terminal input. Q keeps exit confirmation, ! keeps managed mission stop; game progress remains in memory while switching views.
- Split deterministic engines, immutable game frames, registry and pure responsive Arcade drawing; no runtime dependencies or external assets.
- Validation: 499 passing tests, including a complete playable platformer route, game mechanics, modal/resize freezes and picker/terminal input ownership. A real PTY/tmux check preserved the child PID and kept game input out of its blocked read. The staged wheel was installed outside the repository and exercised all three engines; actual Renderer screenshots document the hub and games. No model calls or new dependencies.

## 0.12.1 — 2026-10-31

- Added direct X/Y fullscreen for all eight Math Scope modes and all twelve main animations, using the complete viewport with a small controls bar.
- Repeat the same key or press Esc/Z to return to the previous panel/zoom; F switches functions and G selects visuals while fullscreen remains open.
- Added visible fullscreen hints and searchable commands; existing Math scope fullscreen now opens the immersive view.
- Fullscreen keeps terminal processes, source state, native/black backgrounds and Replay ownership intact; child input and quit confirmation retain their own X/Y behavior.
- Validation: 445 passing tests covering all visuals/functions, full viewport rendering, Replay, input ownership and real curses; an additional real tmux check preserved the shell state across fullscreen. Fullscreen is temporary view state, separate from saved visual preferences.

## 0.12.0 — 2026-10-31

- Replaced the fixed sine panel with Math Scope: harmonic interference, moving parabola/tangent, Lissajous, Fourier synthesis, Gaussian wave packet, polar rose, Archimedean spiral and epicycles.
- Added connected ASCII curves, animated parameters, bright tracers and clock-derived fading trails; rendering stays pure and keeps native/black backgrounds.
- F selects the next function; searchable Math scope commands select modes, open fullscreen and configure independent automatic rotation. W still controls visibility.
- Persist function/rotation settings locally and in safe scene capsules; recorded presentation anchors restore changes in Replay without a second local rotation clock.
- Added CLI scope selection/rotation flags, shared options and mathematical formulas/parameter readouts. All graphs are mathematical illustrations, not measured signals.
- Validation: 430 passing tests, including actual curses switching/fullscreen, local persistence/capsule and record/rewind checks; isolated wheel installation exercised all eight renderers. Added actual Renderer PNG/GIF previews. No new dependencies or model calls.

## 0.11.1 — 2026-10-31

- Q, dashboard Ctrl+C and Esc outside menus now request exit confirmation with Stay selected by default; repeated Q never confirms.
- Enter defaults to staying, N/Esc cancel, Y or selecting Exit and Enter confirm. Cancel preserves the previous screen, editor and live sessions.
- Terminal-owned Q/Esc/Ctrl+C still go to the child; live terminals, tasks and managed workers remain running while confirmation is open.
- Validation: 400 passing tests, including keyboard ownership, resize and actual PTY checks for SIGINT cancellation and a live shell surviving the dialog. Explicit `--duration` remains an unattended time limit.

## 0.11.0 — 2026-10-31

- Added U / searchable Source folder selection and `--project-root` for arbitrary local projects, including UTF-8 paths.
- SOURCE types random real code excerpts with PROJECT provenance, actual line numbers, non-repeating next files and reread-on-R; build activity remains simulated.
- Added a bounded background scanner/reader with latest-request ownership, explicit fallback and filters for hidden/secret names, binaries, symlinks and dependency/build directories.
- Automatically save changed visual/options/source preferences after a short debounce and flush on graceful exit; Plasma Reactor now survives a normal restart without pressing S.
- Keep local project paths separate from portable presets, recordings and capsules. Bundled overrides preserve the selected folder; Replay and `--no-config` do not overwrite user settings.
- Validation: 388 passing tests, including actual curses restart/folder tests, Runtime persistence/privacy and worker concurrency/limits; staged wheel installed and exercised from an isolated directory. No new dependencies or model calls.

## 0.10.0 — 2026-10-31

- Connected the binding editor (L): source, ranges, linear/log, exact-time EMA, clamp, missing policy, persistence and spectator director controls.
- Atlas selects files/nodes, reads actual source and staged/unstaged diff, verifies local manifest bytes and prepares/export contexts without launching jobs.
- Replay restores recorded presentation/clock changes and public Arena cards, handoffs, artifacts and independent checks.
- Added playback speed, manual/automatic bookmarks, safe Scene Capsules and public JSON/Markdown mission reports.
- Reconstructs binding EMA analytically across seek/speed changes; recording end markers retain quiet session duration.
- Added explicit HTTP Bearer-token environment selection; connection details are excluded from presets/capsules.
- Hardened public recording/export redaction, stale-selection ownership and Replay read-only keyboard controls.
- Validation: 349 passing tests, including actual curses, local HTTP/Git, record/replay/export and privacy checks; isolated wheel/CLI/Capsule smoke passed. No model calls.
- Added Workbench documentation, verified asset examples and three actual Renderer screenshots. External site/device mapping still requires a selected endpoint/hardware.

## 0.9.0 — 2026-10-31

- Added validated binding configurations with linear/log transforms, exact-time EMA, missing-signal policies and immutable provenance.
- Added a bounded Event Director with cue priorities, debounce/hysteresis, spectator recommendations and deterministic reconstruction.
- Added an asynchronous Atlas inspector for selected real source/staged/unstaged diff and bounded handoff context.
- Added local asset catalog parsing and byte/hash verification with explicit fixture/declaration/consumer boundaries.
- This checkpoint exposes the tested engines; their new interactive controls are integrated in the following workspace checkpoint.
- Validation: 43 focused engine/Atlas tests plus the complete milestone regression; no model calls.

## 0.8.0 — 2026-10-31

- Connected seven responsive screens: Cockpit, Visual Lab, Arena, Site, Body, Atlas and Replay.
- Added searchable commands, help, panel focus/zoom, six safe presets and atomic preference saving.
- Integrated LIVE/DEMO bindings, actual Git/task results, event recording/replay and private Stream View.
- Connected two terminal slots and edited public handoffs; added artifact/check inspectors and global managed Stop.
- Builder/Challenger now reviews exact immutable source snapshots with at most two fix/review cycles.
- Added explicit three-way source candidate creation with retained conflict artifacts; original workspaces are preserved.
- Fixed replay timing/freshness, sticky live pulse selection, expired audience visuals, test-result replacement and modal keyboard ownership.
- Added runnable data examples, actual UI screenshots and implementation/connection documentation.
- Validation: 250 passing tests, including real PTY/local-source and fake-agent integration checks; wheel packaging and renderer visual QA. No model calls.
- External website/account mapping and hardware-specific BLE remain separate integrations; generic JSON/HTTP/BPM/RR inputs work.

## 0.7.0 — 2026-10-31

- Added two persistent, independently focused tmux terminal slots and bounded input queues.
- Added finite Demo, human-owned Watch and explicit managed Relay/Mission services.
- Managed adapters discover CLI capabilities, preserve session IDs and bound output, time and deliveries.
- Added isolated snapshot/worktree preparation, actual patch artifacts and independent validation tied to content hashes.
- Validation: 30 focused terminal/agent tests, including two real PTYs and two fake JSONL subprocesses; no model calls.

## 0.6.0 — 2026-10-31

- Added immutable telemetry events, bounded queues and explicit DEMO/LIVE sources.
- Added JSON file, JSONL/FIFO and HTTP polling adapters with TTL, backoff and honest missing values.
- Added read-only Git snapshots and an explicit asynchronous task runner with actual exit codes.
- Added opt-in JSONL/gzip recording, rotation, checkpoints and isolated read-only replay.
- Validation: 35 focused data/recording/repository/task tests plus milestone regression.

## 0.5.0 — 2026-10-31

- Unified visual descriptors, render functions, captions and binding metadata.
- Added Gravity Well, Torus Knot, Packet Garden, Twin Core, Voxel Tide and Asset Orrery.
- Reactor supports numeric energy, particle-count and pulse-frequency bindings.
- New visuals are selectable through G and participate in automatic cycling.
- Validation: pure visual bounds, deterministic motion and immutable parameter tests;
  full milestone regression and wheel checks recorded with the checkpoint.

## 0.4.1 — 2026-10-31

- Added the product and technical evolution specification: seven screens, data
  contracts, event-driven visuals, multi-agent workflows and incremental roadmap.
- Added a standalone interactive screenbook with explicitly simulated values.
- Added repository `AGENTS.md` and `devos-workflow` skill requiring versioned,
  tested logical commits, changelog updates and progress pushes.
- Validation: checked specification links, JSON/JSONL examples, JavaScript syntax
  and prototype interactions. Runtime behavior is unchanged in this checkpoint.

## 0.4.0 — 2026-10-30

- Full-screen coding simulator with Ekza source excerpts and shared theme options.
- Six ASCII visuals, native/black backgrounds, sine scope and automatic cycling.
- Optional real tmux-backed terminal, Codex startup, input focus and resize support.
- Baseline: 75 tests covering simulation, rendering, sources, graphics and PTY behavior.
