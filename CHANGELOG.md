# Changelog

## 0.194.0 — 2027-01-02

- The local web Agent can find and save one public document or image from an HTTPS page. Ask for the file by name and format, or send `/download` with a direct URL. The reply includes its path, size, source and SHA-256. **Показать загрузки** opens the downloads folder.
- Kepos Core 0.64.0 limits the model to numbered same-host links. Rust checks the response type and size, saves at most 10 MiB under `~/Downloads/Kepos` and verifies the saved bytes before confirming the turn. No file is launched. The feature is limited to interactive requests on the local owner host.

## 0.193.1 — 2027-01-02

- Fixed repeated downloads in standalone agent tasks. Once the planned minimum is reached, the worker shows the saved files for review. It skips transfers for a direct URL already in the manifest and still checks the files on disk before completion.
- Verified a local Gemma 4 26B task from the RFC 4180 landing page to the original plain text file, with and without the required-files flag. The local Kepos web chat still reads HTML only.

## 0.193.0 — 2027-01-01

- See which model supplied each new decision in a companion’s history, lessons, proposed quotes and latest encounter with a peer. Manual tuning, simulation and local rules have separate labels. The engine still computes trait and trust changes.
- Kepos Core 0.63.0 captures the local model identity and an available Ollama digest at inference time. The Studio distinguishes a requested external model from one reported by its provider. Old field turns can be attributed from unambiguous replay evidence while the journal is available.
- kepos-companion 0.5.0 keeps sources across model switches, forks and personal backups. Public character files, Graphify exports and inference prompts omit these labels. Older strict readers may reject new private files. Compacted summaries do not retain individual attributions.

## 0.192.0 — 2027-01-01

- Character Studio now lets an owner tune values and temperament, edit a companion’s visual cycle, follow a live decision, save versions and inspect how experience affects mood, short-term goals and relationships.
- Start a bounded experiment on the local field, close the tab, intervene and replay it later. Branch from a recorded event to compare different choices on independent copies. A server restart pauses an idle experiment and closes an interrupted turn without replaying it.
- Carry a public character into a compatible local Ekza Space workshop, or explicitly download a separate personal JSON backup with approved memories. Archive inactive companions to free roster slots.
- Kepos Core 0.62.0, kepos-companion 0.4.0 and kepos-npc 0.3.0 share the graph interpreter and bounded trait evolution. The portable Rust kit includes the wire formats, examples and tests. No public release of Space or hosted inference is required.

## 0.191.0 — 2027-01-01

- Agent Studio adds two starter characters, a persistent library of behavior policies and a per-character model choice. Compare up to six turns on the shared field and save conversations separately from map layouts. See which models completed turns on each exact policy version.
- Kepos Core 0.61.0 and kepos-companion 0.3.0 share checked `kepos.character/1` blueprints with the local Ekza Space workshop. Choose original or learned traits. Copies start with new identities, relationships and memories.
- With a compatible local Space build, preview six avatars or try a self-contained VRM in the sandbox. The field and preview share a night setting. The local draft handoff sends only the selected blueprint. Placement in Portal Hall requires confirmation.
- Opt in to a session-only OpenRouter token for one companion. External inference shares the selected context, can be billed per turn and is unavailable in field debug mode.

## 0.190.0 — 2027-01-01

- In the local Agent Studio, bring a companion from its profile to a shared field. Add up to seven companions alongside one player, change their appearance, edit public biographies, speak and run one turn or a six-turn rotation with explicit local inference or offline rules.
- With a compatible Ekza Space checkout, `make kepos-space` installs the optional, sandboxed 3D renderer for walking, waving and nodding. The built-in plan works without Space. No public room is joined.
- Kepos Core 0.60.0 and kepos-companion 0.2.0 validate maps, visibility, model actions and collisions. Debug neighbours reveal personality within range and debug actions skip persistence. Local map files reference roster IDs and exclude memory, dialogue and private profiles.

## 0.189.0 — 2027-01-01

- Create and talk to persistent companions in the local owner Studio. Tune personality and plasticity, watch six simulated steps, and inspect how a conversation or a neighbour changes traits. World steps run without model calls.
- Each companion has a private SQLite file, a bounded recent history and an independent list of quotes. Review a proposed quote before it can enter long-term recall. Forgetting a quote leaves the recent conversation intact.
- Download a Graphify-compatible graph of recent actions and changes. Including approved quotes requires a separate opt-in. The export works locally and does not install or run Graphify.
- Kepos Core 0.59.0 integrates kepos-companion 0.1.0 and kepos-npc 0.2.0. Use `make kepos-companion-package` for the portable Rust sources and the terminal and multi-agent examples. No public deployment or background simulation is included.

## 0.188.0 — 2027-01-01

- Build, validate, compare and activate local assistant graphs in Agent Studio. Reopen earlier revisions as drafts, import or export JSON, and inspect live node visits in the existing React Flow client.
- Opt in to a personal assistant per browser tab. Review preferences suggested from a saved user turn, edit their scope and revoke them. A paused extraction can resume on the original graph without replaying the reply.
- Trace single-file agent repairs and saved model-driven NPC encounters. Replay is read-only. Trials can fork at a pre-answer step and recheck source revisions without updating personal memory.
- Kepos Core 0.58.0 adds a bounded Rust interpreter and a separate kepos-graph bridge for private NPC encounters. Personal graphs stay on the local owner host. No public deployment is included.

## 0.187.1 — 2026-12-31

- Add a short kepos-npc guide covering the playground, a two-turn Ollama demo and game server integration.

## 0.187.0 — 2026-12-31

- Embed the standalone kepos-npc Rust package or connect a game server through its JSON-lines bridge. Supply a model callback, interleave player actions and restore a private encounter checkpoint. Includes a Node host example for Ollama. EkzaSpace integration remains external.
- Enable model decisions in saved Flow character dialogues. A model selects the target, social action and words. Rust validates the decision and stores its effects with the line. Previous simulations and archives retain their original behavior.
- Bundle the core and its local NPC package together in a source tarball with a shared lockfile.

## 0.186.0 — 2026-12-31

- Build a reusable cast in Flow → Dialogue → Characters. Save profiles in the host's SQLite catalogue, play six rounds step by step without inference, or ask the selected model to perform the same encounter from turn one.
- Embed the deterministic Rust actors module in a game. Import the scene JSON, select or observe an action, and inspect directional trust and stress. Saved dialogues retain the original profiles and the intent of each turn.

## 0.185.3 — 2026-12-31

- Read Collection and Model cards in fullscreen with the button beside Aa or the F key. Keep the current card, playback state and text or ASCII preference. When native fullscreen is unavailable, the card fills the tab.

## 0.185.2 — 2026-12-31

- Retry temporary web Flow generation failures with a visible countdown, including a question sent while reading on pause. Keep the question and model, and leave the player paused after the answer.
- Report card rejection reasons without returning rejected model output. Authentication, missing models, memory conflicts and history writes do not enter the retry loop.

## 0.185.1 — 2026-12-31

- Measure the whole Flow card, including questions and actions, and tighten typography and spacing before scrolling. Small windows get a gradual scroll with time to read at each end. Manual scrolling still pauses playback.
- Start a fresh discovery stream with one click, with the topic form tucked away. Shuffle 144 combinations of prompts each round using the session seed. Different prompts can still lead to similar topics.

## 0.185.0 — 2026-12-31

- Let live Flow cards explain a topic in up to 560 characters with titles up to 80. The terminal reader accepts these cards and adjusts typing speed.
- In the web reader, keep ASCII alongside short cards and give longer pieces a wider text column and more time. Follow the line being typed until the reader scrolls, then pause and reveal the full text.

## 0.184.4 — 2026-12-31

- Move the standalone llama.cpp launch action to Settings → Models. The chat, temporary chat and Flow pickers show the running model once the server confirms it. Individual GGUF files remain selectable.

## 0.184.3 — 2026-12-31

- Mark loaded models in the chat, temporary chat and Flow pickers. A memory conflict offers one-click reuse of the loaded model or a choice when several are available. Kepos checks memory again before switching. Flow continues the selected topic, while chat drafts wait for the user to send them.
- Match a running llama.cpp server to its catalog ID while keeping the existing release checks and single-model protection.

## 0.184.2 — 2026-12-31

- Show the llama.cpp preset’s model name and LoRA indicator in the local picker when the script names a single GGUF, including split weights linked to Ollama. A dynamic model path falls back to the engine label. Chat, temporary chat and Flow distinguish starting a local preset from loading a GGUF into memory.

## 0.184.1 — 2026-12-31

- Explore a library or live collection card in Flow’s Model mode. The selected model receives the card and its source. Return to the same paused collection in the current session, independently of favorites and chats.
- Edit the next question in any active model topic. The following card answers it and later cards keep its direction until another question takes over. Requires the updated web client and Rust host together.

## 0.184.0 — 2026-12-31

- Explore unfamiliar fields in **Flow → Model → Beyond the horizon**. The Rust host varies the search prompt, skips recently shown field names and accepts up to twelve familiar subjects to avoid. Generated facts are unverified.
- Follow a suggested question or edit it in place, then return to discovery. Discussing a finding quotes up to three preceding cards on the same subject in a draft. Only sending creates a chat. Ship the updated web client and host together.

## 0.183.1 — 2026-12-31

- Pick a model beside the topic in Flow’s Model mode. The choice stays separate from chat for the current page session. Switching discards an unseen card and continues the same question trail. Previously shown cards keep their model labels while browsing.

## 0.183.0 — 2026-12-31

- Opt into a live Flow collection with up to eight subjects. Each round revisits the library, generates a selected topic and asks for an off-list discovery. Only displayed new cards enter the selected host's topic history.
- Follow the model's questions through a topic with rotating perspectives and a bounded retry for apparent drift. Generated facts remain unverified.
- Choose speaking styles for individual participants. Vary reply length and reading time. Archive the requested style and length with each completed web turn under scene-v4, including JSON and Markdown exports. Existing archives remain readable.

## 0.182.1 — 2026-12-30

- Keep the Flow ASCII figure visible in narrow laptop windows. Use **ASCII** to leave text-only mode and the control on the figure to enable rotation even when the system requests reduced motion. The preference stays in this browser.
- Render the same rotating figure as text when Canvas 2D is unavailable or loses its context. Pause and tab visibility still stop the animation.

## 0.182.0 — 2026-12-30

- Select an approved model on a personal Ekza computer from the composer. The menu names the computer and shows whether the selected model is in memory. Explicit choices are separate for each computer in the current tab.
- The Rust relay checks the requested model on each turn and keeps it through continuations, temporary chats and Flow. An unavailable selection requires another choice. Hosts with a single adapter still work. Ship the adapter and relay binary together.

## 0.181.0 — 2026-12-30

- Open Flow and favorites beside Garden after selecting a compatible personal computer on Ekza. The selected computer generates cards and dialogue turns and keeps its own favorites and dialogue history. Guests and older launchers do not gain access.
- Personal launchers must opt in to structured generation and the three owner stream routes. Generation stays pinned to the selected device, including when a client omits the model.

## 0.180.0 — 2026-12-30

- Start a blank web dialogue with two, three or four participants. Set a topic, names, roles and optional goals. Switching presets or reducing the cast keeps a separate draft while the editor is open. Only visible roles enter the scene file and conversation.
- The active speaker now appears beside the transcript on wide screens and above it on phones. Open the large portrait to follow each turn or a thumbnail to inspect one participant. One model still speaks in turn. Thinking previews depend on provider support and remain optional.

## 0.179.0 — 2026-12-30

- Explore 14 dialogue scenes in science, art, philosophy, mathematics, programming, cosmology and physics. The web studio opens with a puzzle about a repeated galaxy. Switch to a second cast and question in each field or use Ada and Lev for a custom topic.
- Scene prompts (scene-v3) encourage concrete examples, alternative explanations and counterexamples. These are fictional conversations. The model can still make mistakes.
- All scene files work with the terminal. Earlier casts remain available through JSON import and saved conversations.

## 0.178.0 — 2026-12-30

- Web dialogues now save each completed line in a separate SQLite archive by default. Search by topic, name or text, reopen on pause, continue with the selected model, or delete a transcript. Turn off saving before starting a scene to keep it in the tab.
- The current speaker receives their own goal, recent exchanges with listener cues and up to three relevant older turns from the last 24. A prompt revision and source turn numbers make context selection inspectable.
- Export a whole dialogue as Markdown or versioned JSON. Files include roles, goals, interventions and generation metadata. Review these before sharing. Provider thinking previews stay ephemeral. Terminal dialogues remain session-only.

## 0.177.0 — 2026-12-30

- Follow a dialogue in a live, scrollable chat. Each participant has a distinct orbital portrait that moves while the local model prepares their reply. On narrow screens the portraits sit above the conversation.
- Open a portrait to see the character's role and goal. Opt in to stream a short thinking preview when the model provides one. Previews stay out of subsequent prompts, saved items and bookmarks.
- Pause during generation, advance one turn at a time or intervene without losing the speaker's place. The browser keeps the last 128 replies in memory. Individual replies can be saved or discussed separately.

## 0.176.0 — 2026-12-30

- Set up a local dialogue with two to four named speakers, individual roles and goals, a shared situation and a topic. One model plays the cast in order. Only the current speaker’s goal enters each turn.
- Try the night train, neighborhood meeting or polar expedition. Exchange scene JSON between the personal web interface and `make kepos-art-dialogue ART_SCENE=scene.json`. Files contain the cast and setting, including goals. Opening a scene never starts generation.
- Review up to 128 turns and listener contributions in the web stream. Opening the transcript or editing the scene suspends playback. Starting over clears this conversation from the player.

## 0.175.0 — 2026-12-30

- Delete a single question and answer from the conversation map or 3D tree. Review linked annotations before confirming. Fork points stay protected, and removing the last question in a fork leaves the branch available for new questions.

## 0.174.0 — 2026-12-30

- Start a dialogue in the personal web stream or with `make kepos-art-dialogue`. One local model alternates between Ada and Lev. A listener contribution replaces the pending reply without advancing the speaker. Only the four most recent displayed lines enter the next request.
- Opt in to a local provider's thinking preview on the next live card or dialogue turn. The preview arrives with the card and stays outside saved data. When thinking consumes the output budget, the host can make one short answer attempt with the same model.

## 0.173.0 — 2026-12-30

- Explore 20 poetry cards from 17 authors, four prose excerpts and nine philosophy notes. Read Goethe, Shakespeare, Heine and Dante in credited historical Russian translations.
- Document early editions for all 24 public-domain excerpts. Tests check catalogue coverage, dates and credits. Live cards ask the model for paraphrases and reject fully quoted responses. Generated facts remain unverified.

## 0.172.0 — 2026-12-30

- Right-click a conversation tree in the 2D or 3D garden or open the selected tree's **•••** menu. Preview a chat, cut a selected fork or confirm permanent deletion of the whole conversation without leaving the garden.
- Archive and restore entire trees on the personal Rust host. Archived chats keep their branches, notes, labels and dates but stay out of the default history, garden and message search. Archive membership is reversible, with no expiry or separate access controls.
- The personal web client checks the reviewed tree's update time and archive state before deletion. Removing a conversation from the working database does not erase exported files, pre-migration snapshots or backups.

## 0.171.0 — 2026-12-30

- Read one card at a time in the personal web stream. Phones start with full text on black. Swipe horizontally, switch the figure with Aa, star a card or discuss it in a new draft. A saved chat also offers a branch from its latest reply. Reopening the stream after discussion returns to the paused card in the same tab.
- The shared collection now features 16 verse excerpts from 13 poets, including Goethe in Nikolai Kholodkovsky's translation, plus prose and four more philosophical readings. The seed varies the order within each shelf.
- Android 1.8 on Tailscale and iOS 1.1 hide system bars during playback. Both use the paired computer's web UI. The Ekza relay does not serve this stream.

## 0.170.0 — 2026-12-30

- Live art in the terminal and browser now asks the local model for one card and a question for the next subject in the same response. Two slots per round explore fields outside a fixed catalog. Focused playback follows the chosen subject.
- Filter repeated titles, bodies and simple word rearrangements across the last 128 generated cards. A rejected card gets a fresh angle. Paraphrases and factual errors remain possible.
- Press L in the terminal collection to start live generation. Live playback holds the current card when inference is slow or busy. The offline collection still loops.

## 0.169.0 — 2026-12-30

- Open **Поток** in the personal web sidebar for full-window ASCII art and a rotating collection of sourced cards. Choose **Модель** to generate cards with the selected local model, optionally around one subject. The terminal and web share favorites and topic history. Discussing a card opens an unsent draft.
- Pause playback and stop fetching new cards when the tab is hidden. The standalone static site and guest sessions have no access to the owner's stream.

## 0.168.1 — 2026-12-30

- Match the Apple Terminal tab margins to Kepos Art’s black OLED background and restore the profile background on theme change or exit. Skip remote shells, multiplexers and redirected output.

## 0.168.0 — 2026-12-30

- Press Enter in Kepos Art to pause, ask about the current card and branch in the terminal chat. Space reveals the full text. Return with q and resume the same discussion during the gallery session. Only sending a question adds the quoted card to chat history.

## 0.167.0 — 2026-12-30

- Switch terminal subjects with ← →, explore one subject with ↑ ↓, and toggle the autoplay axis with Tab. Recent visits retain their reading position during the session.
- Explore one subject with `make kepos-art-topic` and replay its local timeline with `make kepos-art-replay`. Reuse recent context across restarts, reject repeated titles and text, and keep the archive separate from favorites and conversations.

## 0.166.0 — 2026-12-30

- Switch terminal Art palettes with `[` and `]`, including a black OLED theme. Press `S` or `*` to save a card and its source in a separate, searchable collection. Discussing a card prepares an editable draft. Only sending it creates a conversation.

## 0.165.0 — 2026-12-30

- Add `make kepos-art-live` for preemptible, local model cards across six rotating topics and two discovery slots. Generated claims are unverified. Keep recent titles and browsing history in memory, with offline cards during generation or outages.

## 0.164.0 — 2026-12-30

- Run `make` for a local tab on 8788 and private Tailscale access on 8787 with independent sessions on one Rust host. Local access survives Serve failure. `make kepos` stays local-only and `make help` lists commands.

## 0.163.1 — 2026-12-30

- Reduce Kepos Core development and test disk usage by disabling debug symbols and incremental compilation by default. Use `make kepos-clean-debug` to remove old debug builds while keeping the release binaries.

## 0.163.0 — 2026-12-30

- Read a public HTML site in the local web Agent with `/site URL question` or a direct request containing the URL. Kepos follows relevant links on the same host, sends numbered excerpts to the selected model and shows the pages it actually read. Limited to five pages, two link levels and 15 seconds. No browser session, JavaScript, form submission or private network access.

## 0.162.0 — 2026-12-30

- Local macOS Agent can draft one TypeScript SDK unit test, type-check it and run it in Mocha on a private copy. Use `/test` or ask to add and check a test. Only a passing draft can be written with `/save-test` in the same branch. Requires Node 24+ and existing project dependencies. No package scripts, deploys or full-suite runs.

## 0.161.0 — 2026-12-30

- Edit, reorder and remove waiting questions in the tab and the local background queue. Keep the composer draft, model settings and file dependencies intact. Reject stale background edits and pause a branch if its next question is still being edited.

## 0.160.3 — 2026-12-30

- Retire the obsolete terminal and lease commands. Check the native bridge against a changed socket, an invalid handshake, an insecure directory and a live pre-migration owner.
- Build standalone SDK helpers only when explicitly selected with `sdk-tools`. Kepos Core 0.57.0 uses the in-process library for the regular hosts.

## 0.160.2 — 2026-12-30

- Let owner chat use CPU thread settings independently of answer length with explicit opt-in. Preserve existing token limits by default and restore them when switching power profiles.
- Removed inactive server transaction, publication and task branches from the static browser repository.

## 0.160.1 — 2026-12-30

- Keep speaker-attributed evidence, user corrections and goals in compacted history. Look up matching answer passages on the visible branch, repair invalid cached excerpts and retain earlier Markdown section titles during continuation when space permits.

## 0.160.0 — 2026-12-30

- Retired the previous JavaScript owner, its subprocess adapters and duplicate launch targets. Web, terminal, Lite and private remote launches use the Rust profile owner. Kept the Ekza transport and static browser client separate.
- Moved protocol regressions and HTTP benchmarks to an isolated Rust owner. Snapshotting model memory no longer takes the generation lock.

## 0.159.5 — 2026-12-30

- Route desktop model listing, memory reports and unload commands through the Rust catalog and the owner's model slot. Recheck each selected revision and refuse busy or unrelated processes. The portable package now includes kepos-models.

## 0.159.4 — 2026-12-30

- Run the browser suite against the Rust owner, with an isolated model endpoint, deterministic hardware readings and real SQLite receipts. Cover both verified and unconfirmed results after losing a publication response.
- Fix branch-scoped agent availability, manual branch-file refresh and conflicts, empty-topic tree exports, and diagnostics for rejected multi-file edits. Show measured context counts and task budgets during generation. Explicit local chat previews are transient and never stored or replayed.

## 0.159.3 — 2026-12-30

- Release the local model slot when a foreground chat or analysis disconnects while waiting for inference headers or a silent stream. Explicit background work remains independent of the tab.
- Test recovery using a frozen synthetic SQLite profile from 0.159.2 and a Rust queue with a loopback provider. A crash pauses an uncommitted native chat request without replaying it.

## 0.159.2 — 2026-12-30

- Route the Ekza integration through the Rust owner over private pipes. Only the authenticated launcher's injected GPU receives calls. Branch-only tools cannot open project roots, home paths, desktop settings or jobs. The launcher must ship the matching kepos-native binary and provide a bounded device context.
- Confirmed continuation, duplicate suppression, disconnect cancellation, attachment isolation, file conflicts and fork boundaries with synthetic devices. No live relay or device registration changed.

## 0.159.1 — 2026-12-30

- Use the Rust terminal bridge for all local Python sessions. A shared client verifies the owner greeting before sending any command and requires explicit refresh after owner loss. Remove the legacy terminal launcher. Exercise the Python client against the native web host and a temporary SQLite queue.

## 0.159.0 — 2026-12-30

- Start the Rust host directly for local web, terminal, Lite, Tailscale, guest and Cloudflare sessions. Fresh source builds fetch locked crates. Subsequent builds stay offline and fail visibly if incomplete. Prebuilt clients launch without Node.js or Cargo.
- Reuse the local diagram renderer in an isolated frame when available. Keep code visible when the renderer is absent. Verified Markdown, Mermaid and formulas in a browser with installed assets.

## 0.158.3 — 2026-12-30

- Add single-use LAN invitations to the Rust desktop owner. Share one pinned model for 30 minutes on a private IPv4 subnet. Guest history stays in RAM with no owner routes, job access or file tools. The portable build includes a separate guest UI.
- Checked guest join, replay rejection, generation, isolation from SQLite, clearing and revocation on a loopback-only test network.

## 0.158.2 — 2026-12-29

- Reopen a local Rust browser session via Enter, a pasted conversation bookmark, or a second launch. The profile owner reconstructs the address on port 8788 and never sends its key back to the launcher. `make math` reuses that owner.
- Tested repeated launches and old-port links in an isolated Linux container with a recording browser fixture.

## 0.158.1 — 2026-12-29

- Move personal Cloudflare Access and temporary two-hour Quick Tunnel commands to the standalone Rust host. Require an anonymous sign-in redirect before opening the gate, plus code pairing. Named Access checks signed application assertions for every request.
- Include interactive setup and read-only preflight commands. Tested with synthetic credentials, an expired test assertion and a local connector fixture. No live DNS or tunnel changes.

## 0.158.0 — 2026-12-29

- Run personal Tailscale Serve on the standalone Rust host via `make kepos-remote-rust` or `./kepos --remote`. Keep owner identity, rate-limited pairing and model controls, with no remote desktop files, microphone API or task queue.
- Negotiate request receipts for remote terminal chat and support browser sends on HTTP MagicDNS. Tested the packaged host protocol with simulated Serve and Ollama on isolated Linux, without exposing a real profile.

## 0.157.0 — 2026-12-29

- Add make kepos-pack for a tested macOS or Linux archive with the React client, native host, local TUI and optional sensor adapter. Locate the UI beside the executable. Launch Linux Lite on Rust with the existing CPU preset.

## 0.156.1 — 2026-12-29

- Connect Rust generation to the optional laptop sensor adapter. Stream available readings, combine active intervals across continuations and file reviews, and keep timing when measurements are missing.

## 0.156.0 — 2026-12-29

- Bring local Whisper dictation and one-turn Ollama attachments to the Rust web owner. Process images, selected PDF pages and UTF-8 text with bounded inputs and private pipes. Only the displayed question and answer are kept in the transcript.

## 0.155.7 — 2026-12-29

- Keep the last failed file creation available for one scoped retry in the Rust owner. Allow explicit desktop selection of a traceback's Python file after validating the exact path and identity. Release the model lock explicitly across concurrent child launches.

## 0.155.6 — 2026-12-29

- Add optional serial and parallel Rust edit reviews with a shared task budget. Keep both reviewers read-only and use serial calls on lower-power presets. Pin provider name and available model digest across routing, generation and review.

## 0.155.5 — 2026-12-29

- Keep Rust edit sessions across repairs and context pressure. Enable memory-v1 and plan-v1 with source-bound substitutions, quoted goals and revision-specific checks. Load optional local reader packs once for foreground and queued tasks.

## 0.155.4 — 2026-12-29

- Verify fresh Python terminal games with a private D/Q probe in the macOS Rust sandbox. Reject static frames and check reported missing-self errors even when the short run never reaches the broken method. Existing programs receive no probe keys.

## 0.155.3 — 2026-12-29

- Bring multi-file review to the local Rust owner. Approve 2–6 names, check private drafts and their imports, repair individual failures, then confirm publication against the original branch and file versions. An interrupted group of writes may be partial and can be inspected in Tasks. JavaScript syntax checks require a local Node executable.

## 0.155.2 — 2026-12-29

- The native owner records file names and before/after hashes ahead of publication. After a crash the task center compares those hashes with the current files, including evidence left by the hybrid host. Confirmation dismisses the report without reissuing a write or granting file access.

## 0.155.1 — 2026-12-29

- On the standalone Rust server, the local task center can queue agent requests and dependent edits. The worker shares the foreground harness, pins named inputs and requires the exact live output of a predecessor. Interrupted actions with an uncertain result cannot be replayed automatically. The terminal still only submits chat jobs.

## 0.155.0 — 2026-12-29

- The standalone local web Agent now lists, creates, edits and checks single branch files. It can resume a truncated draft from complete lines, repair a failed check and compare exact stdout. macOS checks run on an isolated copy. Program source and launch paths stay out of automatic success messages. No background or remote file execution in this host yet.

## 0.154.1 — 2026-12-29

- The standalone owner supports the manual file editor, including code blocks, branch files and explicit creation under Home. The editor sends the current file only to the selected model and requires confirmation before writing.
- The file layer verifies branch membership, refuses links, compares content versions and scopes newly created Home files to the current branch and server lifetime. Automatic agent publication is a separate step.

## 0.154.0 — 2026-12-29

- The standalone owner reads the existing GGUF folder list, supports a configured Qwen launcher with LoRA, checks model identity and offers resident memory controls. The terminal does not receive folder paths or launch rights.
- The web owner can release verified Ollama runners and its own idle llama.cpp child after explicit confirmation. Externally started llama.cpp processes remain read-only. Multiple models require an explicit foreground choice. Background requests keep the single-model limit.
- Tested the local HTTP switch with two lightweight provider fixtures on macOS. Real weights and the Linux launch profile still need hardware verification.

## 0.153.0 — 2026-12-29

- The standalone web host now names conversations and branches, extracts cited ideas and reflects on unassigned questions. Saved results are reusable across sessions. Progress sends counts without model JSON.
- Automatic analysis requires a resident model and yields at the next provider event when a foreground request arrives. A slow provider can still hold the model slot until it responds. Concurrent manual renames win.

## 0.152.1 — 2026-12-29

- Temporary chat is available on the standalone web server. The browser sends up to twelve recent pairs. Continuing an answer writes no conversation, recall data or request journal entries.
- Only explicit save creates a new root conversation. Saved readings are filtered and no tool operations or permissions can be imported through this action.

## 0.152.0 — 2026-12-29

- The standalone Rust web host now imports and exports trees, manages project labels and handles deletion of notes, exchanges, branches and entire conversations.
- Branch removal checks the preview again in the write transaction. Malformed note requests cannot fall through to conversation deletion. Browser tests verify that other exchanges survive reload.

## 0.151.0 — 2026-12-29

- Standalone chat now exposes per-answer context, calls, output and generation time settings. Queued questions retain the selection at submission. The server applies the tighter of the task, reply and power limits.
- A provider size rejection can spend one remaining call on a smaller request. A length stop with no visible text can spend one remaining call on a short conclusion without auxiliary output. Both paths count against the same budget.
- Verified the posted Ollama options, 32K capability checks, rejection handling and strict limits on loopback fixtures. Quality and latency on physical devices remain to be measured.

## 0.150.3 — 2026-12-29

- The Rust owner checkpoints confirmed text parts of tracked foreground chat requests in SQLite. An interruption between calls or owner restart can restore the last checkpoint as an interrupted answer, without repeating inference.
- The final receipt removes the checkpoint atomically. Changing the source or advancing the same branch invalidates pending recovery. Temporary chats, agent operations and background queue records are excluded.

## 0.150.2 — 2026-12-29

- The standalone Rust web host can extend an incomplete text answer in place. Each click requests one more call on the original model with the current reply limit and power profile.
- The client keeps the next draft intact and checks the receipt after a lost connection. SQLite verifies the branch tip and previous answer, refreshes the search index and clears stale model ideas without moving notes or forks.

## 0.150.1 — 2026-12-29

- The standalone Rust host now retrieves short source-linked excerpts from older turns when context is tight or the recent window omits history. It ranks the original goal, corrections and evidence related to the current question without another model call.
- SQLite reuses excerpts across the shared prefix of forks and invalidates them on edits and deletion. The web timing disclosure includes the number of sources per call.
- Tested 4K, 8K and 32K windows, branch isolation, cache reuse, source deletion and delivery of an early answer through the local HTTP adapter. Selection is heuristic and can miss relevant facts.

## 0.150.0 — 2026-12-29

- The standalone Rust host can continue a text reply twice after an explicit length stop, using the same model and one conversation turn. Manual token limits and power caps apply to the combined output. Partial structured tool responses cannot enter this loop.
- Added a switch to the native web composer's model menu, live context events, status outside Markdown and per-call counters in the timing disclosure. The switch applies to this tab. The default hybrid server has not changed.
- Verified two length stops followed by a normal finish over a loopback Ollama fixture, split Markdown, duplicate text, strict budgets, provider loss and cancellation between calls. No live model benchmark in this release.

## 0.149.1 — 2026-12-29

- The standalone Rust host now binds a foreground request ID to its contents and branch path before running the model or inspecting a project. A matching retry can read the stored answer without another model call or file access. Conflicting or unresolved requests cannot repeat the operation.
- The browser and terminal can look up a lost acknowledgement. The browser also checks the ID when restoring an unsent copy in the same authenticated tab. If confirmation is unavailable, the draft stays visible.
- Tested a rolled-back append, a dropped stream and receipt lookup, reload, and switching between hosts on a temporary profile. This change covers final receipts. Resuming partial text and automatic continuation are still in development.

## 0.149.0 — 2026-12-29

- Local web servers with a built Rust core now share an exclusive profile lock before opening SQLite. A standalone Rust terminal holds it only during a command. After a server starts, press `u` to reconnect without resubmitting the last request.
- The Rust terminal can attach to either local server and inspect both chat and agent jobs from SQLite. A missing receipt never links a job to an unverified answer. The native web scheduler still runs chat jobs only.
- Added isolated process tests for both startup orders, a forced exit, mixed job visibility and rejection of linked lock files. Remote and JS-only processes remain outside this lock.

## 0.148.3 — 2026-12-29

- Added a browser check that takes a temporary profile from the full server to the standalone Rust binary and back. It covers a fork, an insight, a lost response after saving, and an interrupted job without automatic replay.
- Revised the [migration plan](docs/evolution/kepos-core.md#как-закончить-переход) and specified [context compaction and answer continuation](docs/evolution/kepos-continuation.md). These features are planned. Runtime behavior is unchanged.

## 0.148.2 — 2026-12-29

- Documented which Kepos commands still run Node.js and the [exit criteria for a single Rust server](docs/evolution/kepos-core.md#как-закончить-переход). Startup behavior is unchanged.

## 0.148.1 — 2026-12-29

- Fixed a local server crash when the energy meter reported a live sample during agent tool selection. Live readings now reach the active tab. Calls without a subscriber still collect the final energy estimate.

## 0.148.0 — 2026-12-29

- The local web Agent answers discussion questions directly. It stays in Agent mode across the conversation. Ordinary replies have no tool icon or action prompt.
- Kepos Core 0.56.0 offers the local model a choice of available reads. Ask about a module in the same project without repeating its path. The full local host can also explain a selected file after verifying its version. The composer no longer predicts a project scan from keywords.
- The model can prioritize filenames with short search terms. It cannot grant access to new paths, change a file or run a command through the read selector. Explicit file operations keep their existing checks. Background and remote execution policies are unchanged.

## 0.147.0 — 2026-12-29

- In local Agent mode, ask “Видишь проект? ~/git/my-app” to check the folder or “Изучи проект ~/git/my-app” for a model-assisted overview. A follow-up in the same branch can omit the path until the host restarts.
- Kepos Core 0.55.0 shares the read-only scanner between the full Rust-backed owner and the standalone Rust web host. The overview samples manifests, documentation and source files within a fixed budget. It skips symbolic links, hidden entries and common build folders. No repository code runs.
- The native web agent supports inspection only. File changes still require the full owner. Chat, remote, temporary, terminal and background requests cannot activate project inspection.

## 0.146.1 — 2026-12-29

- Sending a question now displays it immediately while Kepos checks the model. The same row stays visible through streaming and confirmation. A failed check keeps the submitted question available even if a newer draft occupies the composer.
- The local owner interface can recover the active question as text after a same-tab reload. Kepos clears the copy on confirmation and never automatically replays a request. Attachments, waiting queue items, temporary chats and remote sessions are excluded.

## 0.146.0 — 2026-12-29

- `make kepos-native-web` can now finish text questions after a client disconnects. Choose **Задачи → Выполнить в фоне** in the browser or press Ctrl+T / F6 in a connected `make kepos-native` terminal. Enter still streams an ordinary foreground reply.
- Kepos Core 0.54.0 shares the existing SQLite job journal. The answer, receipt and follow-up paths commit together. The native worker pauses interrupted chat jobs after restart and never starts saved work without confirmation.
- The task panel supports live text, cancellation, review, resume, opening saved answers and removing job records. File tasks and agent recovery remain with the full owner. Standalone terminals without the shared host still support foreground chat.

## 0.145.0 — 2026-12-29

- Add `make kepos-native-web` on macOS and Linux. A loopback-only Rust host serves the built React client at port 8788 and shares its pinned local history and generation service with `make kepos-native` through a private Unix socket. Node.js is needed to build the UI.
- Both clients check the visible branch before inference and again at commit. A queued browser question follows only confirmed turns. A conflict keeps the draft for review.
- This optional host covers foreground text chat and non-destructive library edits. Use the existing `make kepos` for agent tools, background jobs, reflection, transfers, deletion, attachments and model management.

## 0.144.0 — 2026-12-29

- Add `make kepos-native` on macOS and Linux. The Python terminal uses one Rust process for local model discovery, streaming text chat, history, branches, notes, labels and projects. The existing terminal, shared owner and offline reader commands remain available.
- Kepos Core 0.52.0 exposes a private host API and a reusable context window. Native chat checks the visible path before generation and again at commit, coordinates model access with other owners and never saves an interrupted partial answer.
- This opt-in mode works with installed Ollama models or a running llama.cpp server. It saves elapsed time and available token counts. Background tasks, file tools, model management, power sampling and remote access remain outside this mode.

## 0.143.0 — 2026-12-29

- Kepos Core 0.51.0 compiles the last twelve visible pairs, fork quotes and the current question for saved conversations. Rust-enabled web and terminal hosts use the same private SQLite operation. Embedders can call `library::conversation::prepare` on an in-memory tree.
- Filter older questions before returning them from the reader. During ordinary text chat, only questions outside the final window can be recalled. The host checks the branch, roles and remaining token budget. Actions, files and attachments still disable recall.
- The private reader receives the current question transiently. The separate decision channel receives numeric recall metadata only. New chats and incompatible archives retain the compatibility path. No migration or additional model call is required.

## 0.142.0 — 2026-12-29

- Add `make kepos-reader` for offline browsing of an existing local SQLite history on macOS and Linux. The terminal starts only a read-only Rust worker. Search, filters, notes, tree navigation, Markdown and full-screen reading work without Node.js, a running model or a web host.
- Share four typed browsing operations between the Rust-enabled hosts and the reader. Kepos Core 0.50.0 now assembles the session list, tokenizes search and projects map positions in the same SQLite snapshot as the graph. The host still checks branch ownership and the layout before forwarding it.
- The reader does not migrate archives or change databases when a file is replaced. It has no chat, file, model management or queue operations. Use the normal clients for edits and legacy records.

## 0.141.0 — 2026-12-29

- In Agent mode on a local Mac with Kepos Core 0.49.0, add a final line such as `Expected output: 42` to check a noninteractive Python or JavaScript program. The composer previews the check in Russian and Simplified Chinese.
- Require a successful exit and an exact match before saving the draft. A mismatch spends the existing repair budget. A run-only request never edits the program. A missing sandbox cannot waive the check.
- Compare bounded UTF-8 output in a disposable Rust session. Only the verdict enters the workflow. Tested with Python, Node and local Gemma 4 26B using a deliberately incorrect first candidate.

## 0.140.0 — 2026-12-29

- Kepos Core 0.48.0 resolves file dependencies for background agent tasks and checks restored tasks for missing permissions. The private writer reads candidate instructions from the branch journal. Its reply contains only a decision and a position.
- Follow an unnamed edit through later named tasks, even when another file or a chat message intervenes. Both engines use the selected task's live result. Restarting never restores a file grant from a saved name.
- In the web task list, follow the source task by mouse or keyboard. Missing sources have an explicit label. Add Russian and Simplified Chinese text and a temporary-directory HTTP test with three file revisions.

## 0.139.0 — 2026-12-29

- Add explicit Rust host variants for personal Tailscale, Cloudflare Access and temporary Cloudflare sessions. Existing remote commands retain their defaults.
- Allow an Ekza host to opt into Rust independently of its branch agent. Clients negotiate tree layout and branch prompt profiles separately from desktop tools. The injected GPU remains the only provider for Ekza.
- Add `make kepos-remote-test` for local checks of pairing, shared model access, history, attachments and branch edits. Tests use loopback and simulated providers. No hosted service or device is upgraded by this change.

## 0.138.0 — 2026-12-29

- Parse current Russian and English single-file agent instructions in Kepos Core 0.47.0. Embedded hosts can call `instruction::parse` with the `library` feature. The local web host uses a one-shot `parse_instruction` channel before model routing.
- Preserve explicit no-run requests, reply preferences, conditional repairs and Python entry-script diagnostics. The owner independently checks the requested scope before looking up a file. Only action facts reach the task controller.
- Share language cases with the legacy host, including pasted logs with a leading byte order mark. Exercise forged responses and a real two-location edit on synthetic source with local Gemma 4 26B. Queue dependency detection and browser previews still use the JavaScript grammar.

## 0.137.0 — 2026-12-29

- Prefer the installed Rust host for local `make kepos`, `make chat`, `Kepos.command` and `make kepos-cli` when the release SQLite writer and Cargo are available. Refresh the build offline. A fresh checkout, the art-only build, Lite and remote sessions keep their existing launch paths.
- Use `make kepos-legacy` or `make kepos-cli-legacy` after closing the current host to return to the previous runtime with the same SQLite history. A failed build or host never triggers a second launch.
- Add `make kepos-switch-test`. Exercise both switch directions, branch context, a private insight, a forced interruption and recovery without replay on macOS and Linux x86-64 in Docker. The test uses disposable profiles and synthetic model replies.

## 0.136.0 — 2026-12-29

- Move local model residency, second-model confirmation and background admission into Kepos Core 0.46.0. Use `make memory-rust` for a read-only report. Automatic titles check residency while holding the model slot.
- Before unloading Ollama from the Rust owner UI, verify the selected revision against both the catalog and the live runner. Send one unload request and wait for disappearance. A lost response never triggers a retry.
- Require a unique trusted llama.cpp listener and idle slots. The host checks the same process again before signaling it. Web clients cannot supply a PID. Keep existing launchers, OS inspection and CLI unload commands compatible.

## 0.135.0 — 2026-12-29

- Move local model discovery into Kepos Core 0.45.0. The Rust web and terminal launchers share ready model IDs. The desktop owner can also scan configured GGUF directories and match the first shard to the existing launcher profile.
- Check the selected llama.cpp identity before tokenization and again before generation. Require a local Ollama entry with a digest and recheck it before sending the prompt. Stop on a changed revision instead of switching to different weights.
- Keep server discovery separate from private file paths. Test malformed or unavailable providers, nested symlinks, split weights, stale selections and previously saved identifiers. Verify real local generation and SQLite readback with both providers.

## 0.134.0 — 2026-12-29

- Send local Ollama and llama.cpp requests through Kepos Core 0.44.0 in `make kepos-rust` and `make kepos-cli-rust`. The standard and remote launchers keep their existing transport.
- Add an optional `local-http` Cargo feature and a single-use `kepos-infer` process. It checks the provider, counts llama.cpp tokens, handles images for vision-capable Ollama models, sends structured or ordinary requests and streams the reply. Cancellation closes the process without replaying the request.
- Exercise both HTTP dialects against loopback fixtures, including model changes, unavailable vision, redirects, broken streams and cancellation. Check a saved conversation and a two-function edit with local Gemma 4 26B.

## 0.133.0 — 2026-12-29

- Move local reply planning into Kepos Core 0.43.0. Web, terminal, temporary and queued requests use the same Rust policy for style, custom token limits, CPU caps and reasoning preferences. The provider can still reduce the limit to fit its context.
- Share the public chat instructions and format rules between Rust and JavaScript. The new `chat_plan` command accepts format flags and settings only. Branch quotes and earlier messages cannot activate math or diagram hints.
- Move the power profile table from `tools/power/profiles.json` to `tools/kepos-core/src/library/power.json` for the portable Rust package, web client and AirLLM. Existing mode names and limits are unchanged. Rebuild the core before starting a Rust host.

## 0.132.0 — 2026-12-29

- Add an optional plan-based prompt for local Rust edits. The agent can identify up to four changes in the current request, focus on a named definition and present the latest changes for assessment after each proposed finish.
- Kepos Core 0.42.0 ties each accepted assessment to the current revision. A missing requirement prompts another edit. Invalid evidence, a stalled plan or an exhausted budget prevent a partial save. Existing review, validation and execution settings still apply.
- Compare memory and planning on two distant functions with `make kepos-edit-bench`. The real Gemma 4 26B trial produced the expected file in six model calls. The model can still miss a requirement or misjudge a change. The benchmark compares source text without running it.

## 0.131.0 — 2026-12-29

- In local Rust mode, select **С памятью · v1** for multi-step edits. The agent sees up to three recent substitutions, visited ranges in the current revision, the last failed revision and remaining editor limits. Excerpts are dropped under context pressure and discarded at task end.
- When a request quotes multiple unique source lines, this profile can spend one additional model call to identify two to four literal whole-line replacements. Kepos Core 0.41.0 keeps accepted targets pending until the draft contains each new line and no old line. The agent must still make each change through the usual tools. This check covers recognized literal targets only.
- Compare all three profiles on a pair of distant edits and a method lookup with `make kepos-edit-bench`. The benchmark uses local Ollama and synthetic source in memory. It never writes or runs the candidate.
- Schedule terminal integration-test input from alternate-screen entry so a slow Python startup does not consume keystrokes or receive an early interrupt. The application and test deadline stay unchanged.

## 0.130.0 — 2026-12-29

- Choose a file generation prompt independently of the targeted edit prompt in local Rust mode. Classic v1 preserves the existing instructions. Compact v1 shortens general requests and places the task last. The local queue keeps the submitted choice across continuations and repairs.
- Kepos Core 0.40.0 provides versioned routing and draft instructions, output schemas and context ordering. The host checks the route and schema before inference. Existing generation clients keep their original protocol.
- Recognize a request to preserve the input list of a named function when creating a specified Python or JavaScript file. A separate prohibition on writing or running the file still applies.

## 0.129.0 — 2026-12-29

- Choose a versioned prompt for targeted Rust edits in Agent settings. Classic v1 preserves existing behavior. Precise v1 adds a worked example and places the request last. The local queue snapshots the choice. Other operations keep their usual prompts and permissions.
- Enable two read-only model checks with `KEPOS_EDIT_REVIEW=serial make kepos-rust`. The optional `parallel` setting allows overlap outside Eco and Balanced modes. Both calls share the original budget and cancellation. The parent alone validates, runs and publishes the draft. Overlapping energy samples are omitted.
- Kepos Core 0.39.0 ships editor prompts and a revision-bound review protocol. `make kepos-edit-bench` compares profiles and tests recovery from an injected error with local Ollama (`gemma4:26b` by default). The benchmark writes no program, runs no generated code and cannot establish general model quality.

## 0.128.0 — 2026-12-29

- With a reader pack enabled, the Rust editor can focus on a uniquely named method, function or class before the first edit. Error locations take precedence. Ambiguous names keep the standard view.
- Add optional read-only editor skills to the local Rust agent. Start with `KEPOS_EDITOR_PACK=tools/kepos-core/packs/code.json make kepos-rust` to locate Python definitions, JavaScript functions and Rust functions in the current draft. Agent settings list the installed readers.
- Kepos Core 0.38.0 accepts a versioned JSON manifest before opening an edit session. Each lookup has a call limit and uses the existing step and model budgets. Templates run as literal comparisons and cannot register executable code or select another file.
- The default catalog is unchanged in scope. Use `make kepos-core-skills` with the same environment variable to validate a pack and inspect its catalog without calling a model.

## 0.127.0 — 2026-12-29

- In `make kepos-rust`, Kepos Core 0.37.0 now decides when to hold a submission, which earlier task can supply its file and whether a paused task may resume. It also distinguishes stopping active generation from cancelling queued work and protects results needed by later tasks.
- Native clients can call `queue::decide` directly or send `queue_control` over stdio. Rebuild the core and writer together. These decisions use positions within a single branch and convey no file permissions.
- The default host keeps its standalone queue policy. Tests compare both modes and exercise two branches with identically named files, interrupted writes, missing acknowledgements and lost access after restart.

## 0.126.0 — 2026-12-29

- When a compatible local `make kepos-rust` host is running, `make kepos-cli-rust` connects through Kepos Core 0.36.0 before starting any local storage workers. Search, notes, projects, forks, the chat map and job status now share the web host alongside live and queued chat.
- The Rust client checks local socket ownership and identity. The host limits terminal requests to supported chat and library actions. No file execution, deletion or model management is exposed through this interface.
- Use **U** outside the editor to rediscover the host. A missing or older host still permits standalone startup. Lost replies never trigger automatic resubmission.

## 0.125.0 — 2026-12-29

- Start `make kepos-rust` and open `make kepos-cli-rust` under the same account. The terminal now uses the owner's model list and streams ordinary Enter replies through the web host. Esc cancels a live request. Ctrl+T or F6 still queues a question that can outlive the terminal.
- Kepos Core 0.35.0 checks the full visible branch inside the SQLite transaction that selects the prompt. A stale live or queued request cannot silently pick up a newer branch. The final save still checks for intervening edits.
- The private launcher link supports text chat only. A lost live acknowledgement keeps the draft without resending it. The standalone terminal, legacy clients and remote transports remain available. History navigation still uses a separate local process.

## 0.124.0 — 2026-12-29

- In `make kepos-rust`, the file agent can narrow a code view around a search hit or error line when the model has little room left. Interrupted generation can send a shorter checkpoint while the host keeps the full draft. Progress is visible in Russian and Simplified Chinese.
- Kepos Core 0.34.0 adds the `adaptive_context` capability. Rebuild the experimental host and core together. Preflight adjustments use the current model's token counter or estimate and consume no extra generation calls. Existing file, retry and time limits still apply.
- A simulated 1,024-token provider covers search, repair, continuation and stopping before a write when even the smallest view cannot fit. Hardware throughput has not been measured in this test.

## 0.123.0 — 2026-12-29

- After a failed file creation, ask “Try again without running” or “Повтори без запуска” in the same branch. An earlier no-run request continues to apply on a plain retry. The live retry stays with its original conversation and branch.
- With `make kepos-rust`, a launch request without a filename or active program now asks for the target before inference. Kepos Core 0.33.0 resolves structured file intent and pins the operation, check, strategy and repair limit before the router votes. Only a matching choice or a refusal can follow.
- The host keeps language parsing, paths, verification and file permissions. Rebuild the opt-in binary to negotiate `intent`. Existing direct `begin_work` callers remain supported.

## 0.122.0 — 2026-12-29

- In `make kepos-rust`, multi-file repairs stop when the model reproduces an entire previously rejected set. The task panel now keeps preparation and publication errors visible after cleanup and explains repeated drafts in Russian or Simplified Chinese. Reverting just one file with different neighbors remains valid.
- Kepos Core 0.32.0 sequences approved sets and individual actions through the same numbered workflow. The host checks member order, shared repair limits and the final receipt. Static checks can only release a preview. Writing still requires separate owner confirmation.
- Rebuild the local Rust binary with the host for the new `review_workflow` capability. The compatibility adapter accepts older batch messages without revision IDs. The default Node runner retains its existing retry policy.

## 0.121.0 — 2026-12-29

- With `make kepos-rust` running locally, press Ctrl+T or F6 in the `make kepos-cli-rust` message editor to queue a chat question. After acknowledgement the terminal can exit. The web owner must stay running. Use O, U and Enter to find the saved answer. Normal Enter still uses the foreground session.
- Kepos Core 0.31.0 checks the exact inherited turn IDs and existing request claims inside the SQLite queue insertion transaction. A second check before inference reads only branch topology. The terminal keeps unconfirmed drafts and reuses the same request ID on a manual retry in the same session.
- This connection uses the existing private launcher socket. It does not expose a network listener, browser token, agent, files, cancellation or resumption to the terminal. The remote terminal and default launchers retain their previous behavior.

## 0.120.0 — 2026-12-29

- Kepos Core 0.30.0 reads and writes `kepos.tree/v1` and `kepos.tree/v2` with the standalone `library` feature. Validation covers fork order, inherited folders, comparison branches, UTF-16 idea excerpts and topic membership.
- In `make kepos-rust`, importing a tree inserts an independent conversation and its search entries in one transaction. Export skips notes and projects only shareable fields. The content of questions, answers and quotes is shared verbatim.
- Both bundled example trees round-trip between the local Rust and Node hosts. Existing launchers, the SQLite schema, the file formats and the 4 MiB limit are unchanged.

## 0.119.0 — 2026-12-29

- Kepos Core 0.29.0 projects a selected conversation and compact or detailed maps for local Rust web and terminal clients. Opening a fork reads full answers only for its visible path. Compact maps omit annotation text and model ideas. The local host checks the returned path against the ordered turn IDs and branch owners.
- The local Rust web host requests a short title from the first exchange of a branch. The writer validates the result and rechecks the exact model inputs before committing. A manual rename, deletion or a changed excerpt cancels publication.
- Shared excerpts for map previews, reflection, idea extraction and titles keep complete Unicode characters at UTF-16 boundaries. No new dependencies, database changes or changes to the default launcher.

## 0.118.0 — 2026-12-29

- Kepos Core 0.28.0 exposes incremental topic planning, classification and merging to Rust applications through `library::topics`. The library also validates manual goals and subjects using the shared catalog.
- In the local Rust web host, the private SQLite reader prepares only new questions for the model. The writer checks the original questions, fork anchors and previous topics under lock, rejects incomplete or stale assignments and commits topics and navigation labels together. Follow-ups keep the original classification and source questions. A complete tree needs no further generation.
- The ordinary host and offline web still support reflection independently. All modes preserve whole Unicode characters at the question excerpt boundary. No schema, export or default launcher change.

## 0.117.0 — 2026-12-29

- Kepos Core 0.27.0 validates up to three model ideas against the visible answer excerpt and computes exact UTF-16 offsets. Other applications can reuse `library::ideas` without SQLite.
- The local Rust host reads the requested turn and writes its verified citations without loading sibling answers. It preserves concurrent annotations and skips an already analyzed answer, including a saved empty result. Invalid output remains retryable.
- All launchers now avoid splitting a surrogate pair at the 8,000-unit extraction boundary. The original parser remains available for the ordinary host, offline web and incompatible text. No schema, export or default launcher change.

## 0.116.0 — 2026-12-29

- Kepos Core 0.26.0 selects a saved conversation's branch and reads the prompt in a single SQLite snapshot. Local Rust web and terminal hosts receive the topology, up to 12 recent pairs and only the fork quotes needed for the next request. Sibling messages and private notes stay out of this projection.
- Plain chat can still recall short earlier questions. Agent runs, file work and attachments skip that lookup. A change to an older ancestor still blocks stale publication. Concurrent database changes and unsupported archives use a fresh host read.
- `make kepos-history-bench` now measures the Rust prompt reader and compares every prepared message with the ordinary launcher's result. No schema, export or default launcher change.

## 0.115.0 — 2026-12-29

- Kepos Core 0.25.0 checks the full visible branch under a SQLite write lock before a local agent publishes files. The Rust launchers append a new answer and acknowledge its job in one transaction without reloading earlier answers into Node. Edits on other branches and new notes survive. A missing chat, a changed path or a full tree stops the operation before publication.
- The default and Rust launchers now capture the destination independently of the prompt adapter's working copy. A legacy index that Rust cannot decode can still use the host checks before publication. Filesystem changes remain separate from SQLite rollback.
- Run `make kepos-history-bench` to compare preparation and save time on synthetic Node and Rust histories. The benchmark uses temporary SQLite databases and never starts a model.

## 0.114.0 — 2026-12-29

- Kepos Core 0.24.0 exposes branch and note operations through `library::tree` without requiring SQLite. Local Rust launchers apply forks, comparison branches, annotations, branch cuts and question removal under the SQLite write lock. The editor reads question text and tree metadata while retained answers stay in storage.
- The web confirmation for cutting a branch now checks question IDs and note counts per question. If another client replaces a question or adds a note after the preview, reopen the branch before deleting. Changes to note text alone do not invalidate this preview.
- The host still prepares immediate views and handles incompatible legacy records. The SQLite schema, export format and default launchers are unchanged.

## 0.113.0 — 2026-12-29

- The local Rust launchers use Kepos Core 0.23.0 commands to rename a conversation or branch, change a project label and toggle an insight. The writer validates the target under its write lock and preserves the first insight timestamp.
- Changes to existing conversations can reference retained rows by position. Deleting a question near the beginning of a long chat keeps the remaining SQLite row IDs and search postings. Rust rebuilds navigation from stored questions and labels without loading answers into the indexer. A synthetic 66 MiB history passed deletion, search and integrity checks.
- The host still reads conversations to serve the UI. Older incompatible documents keep the compatibility encoder. A single write command is still limited to 64 MiB. The SQLite schema, portable exports, default launchers and remote access are unchanged.

## 0.112.0 — 2026-12-29

- Kepos Core 0.22.0 can initialize a local history database and import the old project catalog and conversations directly in Rust on macOS and Linux. Native hosts can call `Bootstrap::initialize()` with the SQLite feature enabled.
- The Rust launchers now pass chat IDs during migration. The host decodes individual incompatible conversations only when the core requests compatibility handling before writing. The 4 MiB limit per legacy file, original archives and SQLite schema remain unchanged. Existing databases rebuild missing summaries from SQLite alone.

## 0.111.0 — 2026-12-29

- Kepos Core 0.21.0 builds sidebar titles, fork positions, insight counts, topic labels and suggested categories in Rust. The new `library` feature also works without SQLite. Rust and the web client use the same classification rules. English comparison prompts such as “Compare TCP” on a UDP fork now keep both protocol names.
- In the local Rust launchers the writer compares a normalized document with the locked database and saves only changed collection rows. Unchanged long turns can stay in SQLite during editing. Documents still over 2 MiB after compaction and certain legacy values retain the sparse host encoder. The schema and portable tree format are unchanged.

## 0.110.0 — 2026-12-29

- Local `make kepos-rust` and `make kepos-cli-rust` now initialize history through Kepos Core 0.20.0. Rust creates SQLite schema v1, the search index and task tables, imports legacy conversations and projects atomically and checks the result before marking migration complete. Node opens SQLite read-only and still decodes legacy documents and computes navigation summaries.
- A failed or interrupted initial import leaves the JSON sources intact. An existing v1 database remains compatible with the standard launcher. No production database upgrade is required.

## 0.109.0 — 2026-12-29

- Kepos now has Russian and Simplified Chinese interfaces. Change the language in Settings → Appearance or on the welcome, pairing and guest screens. The browser remembers the choice locally when storage is available. Switching languages preserves the current branch, drafts, model and message text.
- The terminal supports the Y shortcut, `--lang zh-CN` and `KEPOS_LANG=zh-CN`. Chinese text uses double-width cells. The language can change during a session without writing a preferences file.
- Android and iOS connection screens use localized resources. The Ekza picker shares its preference with the web client. Android requests on-device dictation in the current interface language when supported. Third-party login screens, model replies and unknown host diagnostics keep their original language.

## 0.108.0 — 2026-12-29

- Local `make kepos-rust` and `make kepos-cli-rust` use Kepos Core 0.19.0 for SQLite writes to conversations, projects and the task journal. A saved answer and its task receipt commit together. Node still initializes and migrates the database, then switches its connection to query-only mode. The database format and the default launch commands are unchanged.
- A lost commit acknowledgement stops the operation and prompts the owner to check history before retrying. The host never automatically repeats an uncertain write. A synchronous wait for the local writer can block the host for up to 15 seconds per command.
- Agent repair stages now show the attempt number in both engines. `make kepos-browser-rust` runs the browser suite with the local Rust owner and a simulated model. Storage tests use temporary profiles and cover concurrent connections, rejected commits, deleted branches and loss of the writer process.

## 0.107.0 — 2026-12-29

- The local Rust web and terminal modes use Kepos Core 0.18.0 to read conversations, follow branches, list chats and projects, build maps and search messages in the existing SQLite database. Node still handles all writes, imports, migrations and exports. The standard, remote and static modes are unchanged.
- A separate local reader checks the database identity and schema, runs each query in a read-only transaction and closes with the host. A concurrent edit or deletion triggers a fresh owner read. Legacy data that cannot round-trip through Rust and oversized results use the existing reader without truncation.
- Building the Rust hosts now requires a C compiler for bundled SQLite. The standalone library and art clients keep SQLite optional. Tests cover two concurrent clients, legacy metadata, forks, partial or invalid input, database replacement and worker failure.

## 0.106.2 — 2026-12-29

- The local Rust web UI and terminal now receive the same conversation structure from Kepos Core 0.17.0. Continuing an earlier branch keeps its lane. Each explicit fork starts at its original question, including an empty branch filed elsewhere in the sidebar.
- The new optional `treeShape` field on local `/graph` responses carries only numeric positions. No titles, messages, notes or IDs are sent to the layout engine. Older hosts and the static viewer still use their own layout. Saved conversations and exported trees are unchanged.

## 0.106.1 — 2026-12-29

- The local Rust repair strategy can find a literal in the current draft when the relevant code is outside the visible window. A search returns bounded context, keeps the revision and shares the existing step and model budgets.
- Kepos Core 0.16.0 now provides the same built-in editor catalog to native clients, stdio and `make kepos-core-skills`. The host uses its input schema and instructions for model calls. The core dispatches validated calls on the current draft. File selection, permission checks, execution and publication remain with the host.
- Verified a search and edit at line 130 with a fixture model, repeated misses, stale revisions and protocol compatibility. Loading third-party skills is outside this version.

## 0.106.0 — 2026-12-29

- In local macOS Agent mode with `make kepos-rust`, try “Run demo.py and fix it only if it fails” on a program authorized in this branch. A successful launch leaves the original alone. Only a confirmed failure can start editing, and the repaired draft must pass a new check before saving. An unavailable or inconclusive check leaves the file unchanged.
- Kepos Core 0.15.0 coordinates single-file actions and file listings through numbered proposals, host observations and a final receipt. The host checks file identity and version around each launch. Model output cannot report a successful check or approve a write.
- The web composer previews conditional actions. The default server, remote sessions and terminal have no conditional repair capability. Verified on macOS with a real isolated Python process and a fixture model.

## 0.105.2 — 2026-12-29

- Press **O** in `make kepos-cli-rust` to see the last saved web queue, **U** to refresh and **Enter** to open a saved answer on its original branch. The local terminal reads the same seven-day journal without launching a second scheduler or taking over jobs.
- Kepos Core 0.14.0 orders active work and resolves display states from receipt evidence. Questions and links stay on the host. A job marked as finished without a matching saved turn has no link. The view shows a snapshot and cannot tell whether the web process is still alive.

## 0.105.1 — 2026-12-29

- The local Rust web host and Rust terminal now coordinate model access on macOS and Linux when they share a history directory. You can read history while another client generates an answer. Queued work waits for the model and can still be cancelled.
- Kepos Core 0.13.0 uses a nonblocking advisory lock on a directory descriptor. Status probes release it before replying. Closing a channel or losing the worker frees the slot. Separate profiles, standalone model clients and the default JavaScript host do not participate.
- Checked both directions with independent Rust processes, temporary histories and simulated providers. Covered worker termination, concurrent polling, cancellation and queue resumption on macOS. Linux remains to be verified on a device.

## 0.105.0 — 2026-12-29

- `make kepos-rust` and `make kepos-cli-rust` each reuse one private Kepos Core 0.12.0 process across requests. No additional listener or login is required. Each owner still controls its own model access.
- The new `kepos-core serve` stdio v2 protocol isolates up to 32 live channels. Agent budgets, drafts and inference streams can overlap without sharing their state. The original `stdio` command, library and art clients remain compatible.
- An interrupted channel is discarded. Process loss aborts active channels and their provider streams. The host can start a verified replacement on a new request without replaying the interrupted work. An unavailable queue journal still requires restarting the host.
- `make kepos-core-bench` compares JavaScript, single-use Rust and persistent Rust using the same synthetic inputs. It reports startup separately from per-request overhead.

## 0.104.3 — 2026-12-29

- The local Rust web host uses Kepos Core 0.11.0 to plan incremental reflection. A new question inherits a topic hint from its own branch or fork point, even when several new questions precede it. Fully covered trees skip generation.
- The core checks complete, non-overlapping topic membership before publication. Existing tags and label sources survive follow-ups. A concurrent change to questions or topics invalidates a delayed result. The host still owns prompt formatting, text validation and SQLite transactions.
- A comparison on 240 synthetic trees with 24,776 turns and 4,782 forks produced the same model input and resulting topics as the JavaScript implementation. Tests use synthetic provider replies.

## 0.104.2 — 2026-12-29

- The local web host started with `make kepos-rust` uses Core 0.10.0 to schedule background jobs in submission order. A dependent file edit requires a live result from its exact predecessor. Independent conversations can continue when a dependency is unavailable.
- After selection the host rechecks cancellation, deletion, resumption, history and model availability before dispatch. The queue protocol carries positions and state flags only. The SQLite schema and explicit restart confirmation stay unchanged.

## 0.104.1 — 2026-12-29

- Both local Rust clients now use Kepos Core 0.9.0 to configure generation and decode streaming responses from Ollama and llama.cpp. The host still owns model selection, credentials, HTTP, tokenization and SQLite. Default, guest and remote launches require no Rust binary.
- Both engines now handle a complete final record without a trailing newline and keep late usage counters without appending text after the provider's stop signal. An interrupted response cannot be committed as a completed turn.
- The native decoder bounds record and stream sizes. Unrequested auxiliary text contributes only to the output estimate. Integration tests exercise real local adapters with simulated provider responses.

## 0.104.0 — 2026-12-29

- The project is now [Kepos](https://github.com/wotori/Kepos). Update bookmarks to [Kepos Web](https://wotori.github.io/Kepos/). Existing checkout paths and local conversations stay in place.
- The original Python visualizer is now Kepos Arcade. Install it as `kepos-arcade` from this checkout. The previous console commands, Python module and settings directory remain compatible.
- Kepos Core 0.8.0 provides one offline art sequence for the terminal (`make kepos-art`) and native GPU renderer (`make kepos-art-gpu`). Both accept `ART_SEED=42` for repeatable playback. Space pauses and arrows browse. Topics include sourced facts, Pushkin excerpts and generated math problems. No model or personal conversation is used.

## 0.103.7 — 2026-12-29

- Saved plain-text chats on both local Rust clients can recall up to four earlier questions from the current branch. Selection uses available input space, checks the provider count again and keeps the previous reply limit. No second generation or history rewrite is required.
- The web context meter shows how many questions were recalled. This extract excludes past answers and is disabled for agent tasks, file requests, attachments and temporary conversations.
- `make kepos-core-package` prepares and checks a portable Rust source archive. JavaScript integration fixtures stay in the host repository.
- `make kepos-core-bench` compares prompt preparation with synthetic data, including native process overhead.

## 0.103.6 — 2026-12-29

- Local Agent settings show Kepos Core when the active server advertises the Rust engine. Queue recovery and terminal input checks are listed according to host capabilities. Remote sessions and older servers keep the existing panel.
- Added a tested example for embedding the Rust library in another application, independent of the web and terminal clients.

## 0.103.5 — 2026-12-29

- The local Rust owner now reconciles background jobs with SQLite receipts during startup and after inference. A pending file operation without a receipt is marked unknown, including queued followers. Restart does not resubmit work.
- Polling a committed job or cancelling its followers can no longer erase their link to the chat. Deleting that chat also clears its queue records during the acknowledgement window.
- A cold Rust process gets up to 15 seconds for its first reply. Later messages retain their five-second timeout. Cancellation and the task deadline still apply.

## 0.103.4 — 2026-12-29

- On a Mac with the isolated Python runner, `make kepos-rust` tests newly generated terminal games with fixed D and Q inputs. Rust compares the displayed cells before and after D. Unchanged output, early exits and failure to quit can trigger a repair before saving.
- This limited check applies only to new interactive Python drafts with launch permission. Existing programs, explicit launch checks and ordinary chat receive no simulated keys.

## 0.103.3 — 2026-12-29

- The optional Rust controller selects the tool strategy, enforces model-call allowances and coordinates repairs across an approved set of files. Only the failing member is redrafted. The host checks the full set again before showing a preview and still requires explicit approval to save it.
- Both agent runtimes reject reported output above a single call's allowance even when task tokens remain. Interrupted streams with an initial zero now account for emitted text as an estimate.

## 0.103.2 — 2026-12-29

- Local owners using `make kepos-rust` and terminal readers using `make kepos-cli-rust` now share Rust selection of fork history, opening quotes and the reply token allowance. The context protocol carries topology and counters only. The host still tokenizes, validates the path and commits to SQLite.
- Both launchers verify the required Rust commands before opening history. Standard and remote startup remain unchanged. The terminal keeps its chat-only permissions.

## 0.103.1 — 2026-12-29

- The local Rust option now manages complete file generation, including the single-attempt strategy, continuation across up to four parts, repair decisions and draft assembly for reviewed file sets. The host still owns permissions, model calls, verification and publishing. Chat and remote sessions keep their existing execution path.
- File-set progress keeps its stage while character counts and usage refresh. The same owner confirmations and shared limits apply to both engines.

## 0.103.0 — 2026-12-29

- `make kepos-rust` enables an independent Rust core for local owner edits in agent repair mode. It can read a bounded window, make multiple exact changes in memory and repair a failed check before the host publishes once. The existing host retains file permissions, validation, history and the task budget.
- Normal `make kepos` still uses the original engine. Switching modes on port 8788 requires stopping the current host. Remote clients cannot select the experimental engine. The [migration plan](docs/evolution/kepos-core.md) tracks remaining work.
- The shared action parser accepts a short follow-up such as “и скажи, как запустить” after a direct file request. The host still returns a concise receipt. Run `make kepos-core-test` to check the native process with fixture models.

## 0.102.0 — 2026-12-29

- Kepos CLI formats headings, lists, quotes, emphasis, links, code, tables and TeX in saved and streaming messages. Press `x` to see the source without leaving reading mode. Annotations still refer to the original message.
- A closed `plot` block with a supported expression draws a Unicode curve for x from −5 to 5 in the terminal. The client evaluates a limited arithmetic grammar locally. Unsupported expressions stay readable as text.

## 0.101.0 — 2026-12-29

- Web Kepos adds **Сад → Прогулка**, a full-window night landscape of the filtered conversations with optional browser fullscreen. Travel with arrows, the wheel, a swipe or the timeline. The existing 2D and 3D views remain available.
- Focus a tree and hover or tap its glowing leaves to reveal questions and excerpts. Gold highlights mark saved insights. Open a leaf at its original question and branch. Reading the garden uses existing data and never calls a model.
- Motion can be paused to show the text immediately. The walk respects reduced motion and keyboard navigation. Dense crowns split overlapping tap targets between adjacent leaves.

## 0.100.0 — 2026-12-29

- Kepos CLI previews a conversation as a miniature branching diagram in the library. It uses only summary data already on the client. Long paths compress to fit the terminal.
- Press `b` to navigate a question map with collapsible forks anchored to the original questions. Space isolates fork points, `*` visits insights and Tab expands previews of answer excerpts, notes and theses. Enter opens the selected location.
- Press `d` for a centered reading layout. The refreshed terminal keeps shortcut labels intact on small screens and renders simple Markdown bold in prose while retaining source positions for annotations.

## 0.99.0 — 2026-12-28

- Kepos CLI adds in-app help with five keyboard guides. Open it with `?` or F1, including F1 while editing a draft. The action menu moved to `:`.
- Expand nested forks in the conversation list with Right, collapse with Left and press Enter to open. The question tree is now available from either pane with `b`.
- Press `s` to select original question or answer text with the keyboard. Mark a passage in nine colors, comment, add an insight, or fork from that quote. The notes menu supports replies. These actions share the existing history and permissions.

## 0.98.0 — 2026-12-28

- Kepos CLI renders common LaTeX in questions, answers and notes. Inline expressions use Unicode. Display equations stack fractions and limits where space permits. Press `x` during navigation to switch between formulas and source.
- Completed expressions render while the answer streams. Code, unfinished expressions and unsupported commands retain their source. The renderer runs locally with the Python standard library and leaves stored messages unchanged.

## 0.97.0 — 2026-12-28

- Android Ekza 1.7 and the personal Ekza client offer Agent mode when the owner’s host explicitly enables `--branch-agent`. The composer identifies the selected computer and file. New sessions start in Chat.
- The host limits remote actions to listing, creating, editing and checking files in the conversation branch. Manual file selection, home paths, arbitrary commands and background jobs remain unavailable remotely. Older personal hosts retain regular chat.

## 0.96.0 — 2026-12-28

- Android Ekza 1.6 and the mobile Ekza site reconnect to the same personal computer after a background disconnect. A fresh launch checks Hub access before returning to the last branch, reading mode and message offset. Explicit links and the computer picker remain available. Interrupted sends are never replayed automatically.
- On phones, reading mode hides the composer while retaining the current draft in the running page. Move the selection toolbar with its four-arrow grip. The position follows the available screen space and can be reset with a double tap.

## 0.95.0 — 2026-12-28

- Attach one image, PDF or UTF-8 document to a regular owner chat with Ollama. Preview or remove it before sending, paste a screenshot, or choose up to three consecutive PDF pages. Vision models receive page images, including scans. PDF rendering requires Poppler on the computer running Kepos.
- Android Ekza 1.5 opens the system document picker. The plus button appears on compatible personal hosts. Only the current request carries the file. The question, filename and model response remain in the chat. File bytes do not enter history, tree exports, agent tasks or subsequent prompts.

## 0.94.0 — 2026-12-28

- Android Ekza 1.4 now packages the current checkout’s React chat, composer, trees and voice worklet. The native shell renders these files with WebView under the existing HTTPS origin. A new APK updates the interface. Sign-in, history and inference still require the network and an online personal computer.
- Keep Android’s on-device dictation button inside the compact composer and hide it when the host supplies Whisper. The personal relay adapter accepts bounded audio from the owner, supports cancellation and detects Homebrew Whisper under macOS launch agents. Compatible Ekza hosts now receive the selected reasoning mode.

## 0.93.0 — 2026-12-28

- Compare two answers from the same chat history. On the last saved answer, open **Ветка** and tick **Сравнить ответы**. Kepos sends one question in a new branch without injecting a quote and keeps the question as an unsent draft in the original branch for this tab. Choose a different model or reasoning mode before sending the second request. The comparison opens both replies side by side or stacked on narrow screens.
- The terminal supports the same fork with `c`, parent navigation with `g` and an explicit reasoning toggle with `h`. Compatible personal servers also expose the reasoning choice to remote chat clients. Stored mode labels indicate the request and do not guarantee model support.
- Tree library 0.3.0 preserves the optional `variant` flag on export and import. Update strict readers before sharing trees with comparison branches. Ordinary quoted forks keep their existing behavior.

## 0.92.0 — 2026-12-28

- Open the shared Kepos library in a Python terminal with `make kepos-cli`. Browse and search conversations, stream replies, change model and response length, edit areas, assign projects, mark insights and jump through a text tree of questions and forks.
- Package a standalone client for a second laptop with `make kepos-cli-pack`. The client pairs with the existing personal Tailscale service. The server owns the models and SQLite history. No browser, local inference or new listening port is required on the laptop.
- Show client battery readings separately from server reply time. Linux can show discharge power and consumption over the current battery interval when sensors are available. The terminal is chat-only and does not launch GGUF files, run agent commands or render 3D scenes.

## 0.91.2 — 2026-12-28

- Local chat starts in **Сразу**. Choose **Обдумать** next to the length slider to ask a compatible model to reason. Choosing a longer answer alone no longer turns reasoning on. Queued questions retain the selection made when submitted.
- Show why reasoning is unavailable below 1,024 tokens or under a constrained power profile. Lowering the budget below this threshold resets chat to **Сразу**. File planning stays under the separate **Краткий план агента** setting.

## 0.91.1 — 2026-12-28

- Android 1.3 completes Google sign-in in Kepos. The browser hands a one-time authorization code back to the app. Hub exchanges it only with the initiating phone’s PKCE verifier. The app opens the computer picker with its own session.
- The return link is enabled only in the Ekza build. The emulator test covers the package link, stale and repeated callbacks, cancellation and writing test cookies on an isolated domain. A real Google account is still needed to check the full provider flow.

## 0.91.0 — 2026-12-28

- Build Kepos Android 1.2 with `make kepos-android-ekza` and connect to an enrolled personal computer over the internet. This APK uses the Ekza account and device picker. No VPN, temporary URL or pairing code is bundled. The same local signing identity supports updating a previous personal build.
- Allow audio capture only on the active Kepos chat origin after the Android microphone prompt. Voice-enabled hosts can transcribe a question for review or sending. If the host has no voice service, supported Android 12+ devices offer offline Russian dictation into the regular chat draft.

## 0.90.1 — 2026-12-28

- Recognize a Python traceback and an informal change request as one Agent edit. Keep the exception and relevant frames with the request through repairs and continuations. Pasted commands, library paths and logs alone cannot authorize an action.
- Offer **Подключить файл** on the latest unresolved local request for a home-directory Python script. The owner selects the exact file in a native dialog and reviews the restored draft before sending. Access lasts for this branch and server session.
- Check a reported zero-argument Python method error inside the macOS launch sandbox even when the failing key handler is not reached during startup.

## 0.90.0 — 2026-12-28

- Bound each local agent task to 12 model calls, 32,768 generated tokens and five minutes across planning, files, handoffs and repairs. Show totals next to per-call context details. Adapters return stop reasons separately from model text.
- Use **Задачи → Несколько файлов** in the local owner interface to propose or name 2–6 files. Confirm the scope, inspect the staged changes and approve publication separately. Static checks do not execute the generated code. A new folder publishes together. For existing folders, the recovery journal identifies individual writes after an interruption.
- Use **Задачи → Фоновая очередь** to hand off a question or single-file action to the running host. Closing the tab leaves the job running. Reopen the panel for progress, cancellation and saved answers. The local queue holds up to 64 jobs for seven days. A server restart pauses queued work and reconciles interrupted results without automatically repeating actions.
- Keep job records and publication fingerprints in the same SQLite database as conversations. Removing a conversation clears its associated records. No remote file tools, new server process or new production dependency are required.

## 0.89.0 — 2026-12-28

- Choose **Чат** or **Агент** for the next message in a local Kepos conversation. Chat answers in text. Agent can create, edit, check or list files within its existing permissions. New chats, forks and page reloads start in Chat. Manual review remains available through **＋**.
- Each queued question keeps its own mode, model, limits and file dependency. Failure or a request for clarification pauses that branch. If a result is uncertain, check history and the file before authorizing more actions. Keep the tab open while the queue runs.
- Show the saved outcome on each new local reply and mark completed actions on the map and 3D tree. Old conversations and portable tree files keep their previous format. File access stays on the local host.
- Require the versioned local `/turn` protocol for automatic actions. Restart the local server with `make kepos` and use the new tab when upgrading. Remote, guest, temporary and static sessions remain text-only.

## 0.88.1 — 2026-12-28

- Document the [proposed Chat and Agent modes](docs/evolution/kepos-modes.md) and add a standalone offline walkthrough of queued questions, mode changes and failed checks. This documentation release leaves the running application and its permissions unchanged.

## 0.88.0 — 2026-12-28

- Continue interrupted file drafts in the local Kepos repair strategy. Each attempt can span up to four calls to the selected model. A fresh request gets a compact summary and the last complete lines. Only the assembled draft reaches the launch check and save step.
- Recognize object-first requests such as “А таймер можешь сделать в ~/timer.py?” with the same destination checks as other direct file requests.
- Follow the current local model context above the timer. Expand the details for input, output and response limits per call. Approximate counts carry ≈ until both provider counters are available.

## 0.87.0 — 2026-12-28

- Queue several questions in the same Kepos branch while the model answers. Use Ctrl+Tab where the browser allows it, Ctrl+Enter, ⌘Enter or the queue button beside Stop.
- Expand the list to remove waiting questions. Stopping a reply or losing its stream pauses the rest of that branch until you resume. Keep the tab open while the queue runs.

## 0.86.0 — 2026-12-28

- Ask the local agent for a Python terminal game and follow up with a change such as “Add a pause key”. On macOS the launch check provides a private terminal for `curses` and `termios`. Interactive games must draw something and stay open through the check. Gameplay still needs a human test.
- Copy the launch command beside a saved Python or JavaScript file. Reloading the same tab can restore recent attachments while the original host is running. The command stays out of model prompts and conversation exports.
- Continue a failed creation on the next turn in the same branch, or return a previous request to the composer to edit before resending. Unsuccessful checks leave the destination untouched.

## 0.85.0 — 2026-12-28

- Remove a saved question and its answer from the question header. Confirmation shows the affected annotations and warns separately if the whole chat would disappear. Later replies and the current draft stay in place.
- Remove the pair from search, the tree, future prompts and new exports. Preserve forks by protecting their source questions. Deleting the last local question in a fork leaves the fork ready for a new question.
- Recheck the selected turn, branch, note IDs and last-pair confirmation in the storage transaction. A reply based on a deleted part of the conversation can no longer publish.

## 0.84.0 — 2026-12-28

- Expand **Thinking…** above the response timer to read the separate reasoning stream from a compatible local model. **Настройки → Агент → Размышления модели** controls the feature. It starts enabled for ordinary local chats with a generation budget of at least 1,024 tokens.
- File tasks show **Ход работы** with live stages and a character count for each draft. When enabled, the model can also supply a short plan before creating or editing a file. The private draft stays out of the chat.
- Recent details stay available while navigating within the tab. Reloading clears them. History, exports, prompts and the answer copy button use only the final answer.

## 0.83.0 — 2026-12-28

- Mark a quote, note or reply as a private insight. The notebook shows when you marked it. A gold dot on the question rail jumps to the quote and cycles through multiple insights in the same exchange.
- Find starred conversations and forks in history, on the map and in both 3D tree layouts. Both gardens show a gold orbit and a filter for trees with insights. The wind and reduced-motion settings control animation.
- Delete a note and its replies from the notebook after confirmation, or remove just the star to retain the note and original marker. Insights stay out of model prompts and portable tree exports.

## 0.82.0 — 2026-12-28

- Local Kepos can create a file, revise its own work, check a program or list the files in a branch. Direct requests show progress and a short result in chat. Open the file above the composer to inspect its contents.
- On supported Macs, Kepos tests a temporary Python or JavaScript copy before saving. A failed final check leaves the destination unchanged. Other hosts skip execution and label unverified new files. Manual review remains available through **＋**.
- **Настройки → Агент** lets you compare one attempt, bounded repairs or chat alone. Choose 1–5 additional attempts and a launch window of 1, 2, 3 or 5 seconds. The default is one repair and two seconds per check. A documented strategy interface separates draft selection from execution.

## 0.81.1 — 2026-12-28

- The 3D tree and conversation map render Markdown in leaf titles and cited passages. Hover previews and the fork dialog show formatted text. Source navigation and forks retain the original citation.

## 0.81.0 — 2026-12-28

- The personal chat composer shows the active model and reply style. Click to switch models or adjust length, token limit and power mode. Local dictation uses an existing whisper.cpp installation and model.
- A direct request to write a program can create a new file from a single complete code block in the chat folder. Revisions and custom paths under the home directory still require review. Code stays on disk without execution.

## 0.80.0 — 2026-12-28

- A local chat can recognize a direct request to create a single named file. Review the proposed code before saving. The code block action also suggests a name from the original question on older answers.
- Use `~/name.py` to create a new file directly in the home folder. Kepos refuses existing destinations. Only files created by the same branch during the current server run are available for follow-up edits there. No code is executed.

## 0.79.2 — 2026-12-27

- The chat title and start time share one hover, click and drag target in history. Project labels and the menu keep their own actions.

## 0.79.1 — 2026-12-27

- The duration under an answer expands into a compact monospace readout for generation, energy and CPU measurements. A segmented bar shows reported CPU load. Expand the source line for measurement details and accuracy notes.

## 0.79.0 — 2026-12-27

- Thoughts now offer the seven rainbow colours plus mint and pink. The text uses the chosen colour over a lighter tint, with room below the letters for a continuous underline.
- Click or tap a thought to change its colour, hide or restore its underline, or delete it with confirmation. The underline setting stays with each thought. A separate comment on the same quote survives deletion.

## 0.78.0 — 2026-12-27

- Idea extraction on the conversation map shows elapsed time and a progress bar for the selected answer, branch or conversation. The counter includes previously saved results and stays visible when the controls are collapsed.
- The extraction panel has more space between the heading, branch selector, instructions and automatic extraction option on desktop and mobile.

## 0.77.0 — 2026-12-27

- The sidebar keeps all conversations in one timeline, grouped by local start date with a time under each chat. Older estimated dates carry an ≈. Renaming, replying and changing projects preserve the original order.
- Each project acts as a clickable label for the whole conversation and its branches. Filter by a project or by unassigned chats, combine with search and topic filters, and return to **Все чаты**. Existing project assignments carry over without migrating files.

## 0.76.0 — 2026-12-27

- Questions now have a full-width band and a vertical rule. Answers show a separate heading and the model name from the start of streaming.
- Save a quote as a blue, mint or pink thought, or add an amber comment. Colors follow the quote into the notebook and tree. Square comments and hollow model ideas stay distinct from round highlights. Earlier entries matching their own quote appear as blue thoughts. Private annotations stay out of tree exports.
- The local file dialog now explains how to create a file with a prompt, review changes and request corrections before approving a write.

## 0.75.1 — 2026-12-27

- Repeating `make kepos` opens the running local owner on port 8788, including when given a saved chat link. A private launcher socket keeps session keys out of the second terminal. A port conflict no longer suggests running a second copy. The old `KEPOS_PORT` override is ignored.

## 0.75.0 — 2026-12-27

- Added first-install and restart instructions for the Lenovo X1 and other Linux laptops. Run `make kepos-lite` for a two-thread CPU profile with a smaller GGUF context. The separate `make kepos-lite-setup` installs a pinned user-local llama.cpp build, with optional checksummed Gemma 1B or 26B downloads.

## 0.74.0 — 2026-12-27

- In a local owner chat, choose **Файл** to work on one text file or **В файл** to save an existing code block. Each new request reads the connected file from disk. Compare a proposed replacement with the previous contents before saving.
- A changed version blocks stale saves. Files stay in their branch folder after chat deletion. No code is executed. Guest, temporary and remote chats have no workspace access.

## 0.73.0 — 2026-12-27

- Copy a single code block directly from an answer, including while it streams. The button preserves indentation and omits the surrounding Markdown. When clipboard access is unavailable, Kepos selects the code for manual copying.

## 0.72.0 — 2026-12-27

- Choose a configured GGUF, Qwen with its configured LoRA, or an installed Ollama model in one desktop picker. A manual selection takes precedence over conversation history in the open tab.
- Start Qwen directly without Terminal. After a confirmed memory release Kepos resumes the pending load. Sending waits for a verified llama.cpp identity and a failed switch leaves the draft intact.

## 0.71.0 — 2026-12-27

- Made more room for history. Open a conversation's **…** menu to export it or import a copy. An empty library offers a direct import button.
- Start a temporary chat from the upper-right icon, change models and explicitly save completed exchanges as a new conversation. Closing without saving discards the chat.
- Expand the response time to see available energy and performance readings. Theme controls now update the settings dialog while you adjust the text.

## 0.70.0 — 2026-12-27

- Follow reflection from the history menu or conversation map. Kepos shows elapsed time and the number of questions grouped so far, counting only new questions on subsequent runs. Older hosts show an activity indicator and timer until the result arrives.

## 0.69.0 — 2026-12-27

- Dictate a message in Kepos with a personal Ekza host running local Whisper. Send the transcript directly or review it as a draft in regular and temporary chats. Recordings are limited to 90 seconds and stay out of chat history.

## 0.68.3 — 2026-12-27

- Clarified the two separate steps for Cloudflare and Kepos sign-in. A rejected Kepos code now has its own retry message. The form flags excess digits instead of silently truncating a pasted code.

## 0.68.2 — 2026-12-27

- Keep the selection menu open when the last scroll event from a streamed answer arrives after you have selected a passage. Moving the feed still dismisses the menu.

## 0.68.1 — 2026-12-27

- Kepos shows when the model is preparing a reply, then displays a live cursor as text arrives. New lines follow the bottom of the chat until you scroll back or select text.
- Streaming responses request immediate delivery through reverse proxies. Saved chats still commit only after generation completes, and temporary replies stay out of history.

## 0.68.0 — 2026-12-27

- Added Linux desktop support to `make kepos` with `xdg-open`, user-local GGUF and llama.cpp discovery, and a local SQLite history that preserves previous installations.
- Enabled the existing Linux sensors for chat replies. Energy remains unavailable when the laptop exposes no readable power data.

## 0.67.0 — 2026-12-27

- Added `make kepos-quick KEPOS_EMAIL=owner@example.com` for two-hour [protected Cloudflare Quick Tunnels](tools/qwen-runner/CLOUDFLARE.md). The launcher requires a single allowed address and checks the live sign-in redirect before accepting requests. Kepos still requires its terminal code.
- Added [Android Quick](mobile/README.md) with an editable HTTPS tunnel address. Run `make kepos-android-quick` or `make kepos-android-quick-install`. The usual Android and iOS builds retain the Tailscale connection.
- Verified a live protected tunnel, rejection of an invalid address and the Cloudflare sign-in screen on an Android 16 emulator. Email verification and physical phone login remain unverified.

## 0.66.0 — 2026-12-27

- Added an opt-in Ekza connection to the Kepos owner editor. At [Kepos](https://kepos.ekza.io/) a signed-in owner can select an enrolled computer and use the existing history and tree tools. The editor no longer needs a terminal pairing code in this mode.
- Ordinary local sessions, guest links, Tailscale and Cloudflare keep their own access paths. The online connector and machine enrollment are managed by Ekza Space. Tested with a mobile browser viewport, a test identity and real local inference. Physical phone sign-in remains unverified.

## 0.65.0 — 2026-12-27

- Added optional [Cloudflare Access for the Mac owner chat](tools/qwen-runner/CLOUDFLARE.md). Set up a dedicated hostname with `make kepos-public-setup`, verify the sign-in redirect and team keys with `make kepos-public-check`, then run `make kepos-public` in the foreground.
- Require a signed owner identity on every request and the existing 12-digit pairing step. The browser sends same-origin Access cookies only in this mode. The local and Tailscale launchers remain separate.
- Verified local signing and pairing fixtures, browser session behavior and routing rules with cloudflared. End-to-end verification with a live Access application and phone is pending.

## 0.64.0 — 2026-12-27

- Added the optional [Ekza GPU adapter](README.md#ekza-gpu) for the personal Kepos web client on Linux. Pair a phone through Tailscale and use a local Gemma 4 26B host. Saved conversations live in a separate library on the host. Temporary chat stays out of that library.
- The Ekza host owns model selection and login. Private sessions cannot launch or unload models, change directories or invite guests. Tested with a Linux RTX 4070 and mobile browser emulation. A physical phone on a second network remains unverified.

## 0.63.0 — 2026-12-27

- Added [power profiles and per-answer energy estimates](tools/power/README.md) to the Mac owner chat and the AirLLM launcher. Compare elapsed time, token rate, power, CPU load and temperature where available. Saved turns keep their readings.
- Run `make power` to check local sensors without loading a model. Whole-system estimates include background work. On Linux, CPU package energy is marked separately when only Intel RAPL is available.
- Verified live power readings on Apple Silicon and generation on a miniature Gemma model. Linux and Windows sensor paths were tested with fixtures. The full model on a ThinkPad still needs device testing.

## 0.62.0 — 2026-12-27

- Added an optional [AirLLM CPU launcher](tools/air-runner/README.md) for Gemma 4 26B-A4B IT. Run a small local compatibility check before choosing to download the 51.6 GB checkpoint. The adapter maps tensors from the original safetensors files and streams text through a terminal or a dedicated Kepos Web instance.
- Added Windows commands and Make targets. Python dependencies are isolated from the main app. Tested with a synthetic Gemma 4 MoE checkpoint and the official text tensor index. Full 26B inference on a 16 GB laptop and native Windows execution remain unverified.

## 0.61.0 — 2026-12-27

- Build personal Android and iPhone clients from [mobile](mobile/README.md). Each opens the home Mac's Kepos interface over Tailscale, including saved trees, new conversations and model controls. The address is set at build time. Pairing still requires the code from the Mac.
- **Чат без истории** keeps a separate conversation in the open window and sends up to 12 recent exchanges for context. Kepos skips history, search indexing and title generation for this mode. It still requires owner authentication.
- Verified native startup to the pairing screen on Android Emulator and iOS Simulator. Physical device installation depends on local signing and device setup.

## 0.60.0 — 2026-12-27

- Start reflection from a conversation’s **…** menu in history. The current conversation and its draft stay open. A filled circle marks a complete tree, a ring indicates new questions, and unprocessed trees have no marker. The menu uses the same incremental reflection and cancellation as the map.

## 0.59.1 — 2026-12-27

- Fixed the Kepos pairing page returning 403 when Tailscale Serve omits the forwarded protocol on HTTP. This case requires both host headers to match the configured address. Owner identity, loopback proxy checks, Funnel rejection and pairing are unchanged. HTTPS still requires an explicit matching protocol.

## 0.59.0 — 2026-12-27

- The Kepos garden now has a gentle breeze in 2D and 3D. The trunk bends more near the top, with each twig, leaf and fork staying connected. Roots, controls and labels stay still. **Ветер** toggles the effect without moving the camera. The garden starts still when the system requests reduced motion.

## 0.58.0 — 2026-12-27

- **Сад → Направления** shows trees and their question counts by activity and subject, including conversations without reflection. Combine an activity, a subject and a reflection label across history and both garden views. Broader subjects include their subtopics.
- Suggestions use local keyword rules and can overlap. Edit a tree to pin your own choices, add a custom subject or restore suggestions. Existing SQLite summaries gain the missing index at startup without changing message data or recency. Personal choices stay out of exports.

## 0.57.0 — 2026-12-27

- The Kepos owner server now stores history and projects in SQLite. The first start imports legacy JSON in one verified transaction and leaves the originals as a private, unchanging backup. Stop older servers before migrating. A deletion in SQLite does not erase these old files. Tree exchange still uses JSON v1/v2.
- **Поиск по сообщениям** searches questions and answers using FTS5 and opens the matching turn on its branch. Saved summaries let the garden open without reading every message. The shared repository keeps inference outside write transactions.
- Kepos Web now offers opt-in IndexedDB history from its welcome screen. The default remains temporary. Model keys stay in memory. Other pages on the same origin can access saved browser history.

## 0.56.1 — 2026-12-27

- Reflection now reuses saved topics and classifies only unassigned questions across branches. **Всё разобрано** disables repeat work, including direct requests to the local server. **Есть новые вопросы** finds partially covered conversations in history and the garden. Updates include existing topic titles and a branch hint without resending earlier questions or answers.
- Pruning a fork retains independent topics and drops groups whose titles were derived from removed questions. The portable tree format still supports up to twelve topics.

## 0.56.0 — 2026-12-27

- Kepos reflection now asks the selected model for categories, task types and tags in the same pass as topic grouping. Filter conversations across projects in history and the 2D or 3D garden. Counts include each conversation once per label. Previously reflected and imported trees can be filtered by topic title without another model call. The new labels stay local and folders remain unchanged.

## 0.55.0 — 2026-12-27

- Drag a conversation by its title to a project or back to **Без проекта** in the Kepos sidebar. Search reveals hidden destinations during a drag. Escape cancels the move. All forks move together and the active branch and draft stay open. The existing move menu remains available.

## 0.54.0 — 2026-12-27

- Organize Kepos conversations into projects. Create chats from a folder, move entire conversations with their forks, search across folders, and filter the 2D and 3D garden. Removing a project returns its chats to general history. Project metadata stays out of model prompts and exported trees. Standalone Web keeps projects only in the current tab.

## 0.53.0 — 2026-12-27

- Cut a fork from the branch bar, garden or original conversation map (including the 3D tree). The confirmation shows its title, total question count and a list of nested forks. After deletion Kepos keeps the parent and siblings, removes the fork’s messages and their notes, and clears the derived topic grouping. The server rejects a cut if the set of affected branches or number of questions has changed since confirmation opened.

## 0.52.0 — 2026-12-27

- Preview saved messages in the 2D and 3D garden without switching conversations. A single click opens a reading pane on the right (below the trees on narrow screens). Selecting a fork shows the source quote and its own exchanges. Double-click or use the open button to continue chatting. The sidebar reveals the selected conversation when navigating.

## 0.51.0 — 2026-12-27

- Move theme controls from the conversation sidebar to **Настройки → Оформление** in Kepos and Kepos Web. Preview five presets including Matrix with green monospace text on black. Customize color, saturation, weight and dark-theme brightness, or reset just the current preset. Personal Kepos remembers reading preferences per theme in the browser, while the standalone site keeps changes until reload.

## 0.50.0 — 2026-12-27

- Choose the reply style with a four-position slider and edit the token limit independently in the owner, guest and standalone web clients. Changing the style or clearing the field restores its default. Guest ceilings still apply and queued questions retain their original settings.

## 0.49.0 — 2026-12-27

- Share a tree with its saved ideas, citations, topic groups and 3D layout through the opt-in `kepos.tree/v2` file. Both Kepos clients preview the file and import an independent conversation without calling a model. The default v1 export remains compatible with earlier clients. Neither format includes personal notes.
- Ship the local `@kepos/tree` 0.2.0 archive with JSON Schema, two example files, a custom renderer and shared APIs for validating, exchanging and visualizing documents in other applications.

## 0.48.0 — 2026-12-27

- Reopen **Карта** at the last pinned question, note or extracted idea after reading the chat, including across forks. Keep the diagram position, 3D camera, tree shape, topic view and reader scroll for each conversation until the tab reloads. Hover previews do not change the return point.

## 0.47.2 — 2026-12-27

- Shorten the stems of extracted ideas in the 3D **Линии** view to 42% of their previous length. Keep note stems, question positions and camera framing unchanged.

## 0.47.1 — 2026-12-27

- Show extraction progress for the conversation and the selected scope. Completed answers, including those with zero ideas, show a disabled **Готово ✓**. **Продолжить** processes only outstanding replies.

## 0.47.0 — 2026-12-27

- Run **Рефлексия** explicitly on a conversation to group related questions into named topics using the selected model. Switch between the original and the saved topic view in the diagram, 3D tree and garden. Real forks, model context and portable exports remain unchanged.
- Keep new questions accessible until reanalysis. Validate every assignment before replacing a saved grouping. Removing a branch clears the derived view to avoid retaining deleted topics.

## 0.46.0 — 2026-12-27

- Add a rotatable 3D garden grouped by local calendar day. Filter by day, search conversations and forks, and open the selected branch. The original 2D garden remains the default.
- Track when a conversation starts or is imported. Older conversations use an approximate file date marked ≈. Opening the garden leaves history files unchanged.

## 0.45.0 — 2026-12-27

- Copy an entire completed reply as Markdown from the owner, guest and standalone chats. Focus mode keeps the copy icon. If the browser blocks clipboard access, Kepos selects the source text for manual copying.

## 0.44.0 — 2026-12-27

- Soften OLED text to gray by default while retaining the pure black background. Adjust text brightness below the sidebar theme swatches. Set OLED to 100% for the original look.
- Keep independent brightness levels for OLED, green and graphite. Owner preferences are local to the browser and address. Standalone web preferences last until reload.

## 0.43.0 — 2026-12-27

- Add a distraction-free reading mode to the Kepos owner and standalone web clients. The composer, branch boundaries and selection actions remain available while sidebars and message controls are hidden.
- Toggle focus, the current conversation's 3D tree or the garden with Control+Shift+F/T/G on Mac and Alt+Shift+F/T/G elsewhere. Opening the tree moves keyboard focus to its questions.

## 0.42.0 — 2026-12-27

- Open **Сад** beside New conversation to see a tree for every saved chat. Search by conversation or fork, fit the collection on screen and open a selected branch. The standalone web client shows only trees from the current tab.
- Draw crowns from question counts and fork positions in the history index. The garden needs no model, individual graph requests or changes to saved conversations.

## 0.41.0 — 2026-12-27

- Choose automatic, short, medium or detailed replies in the Kepos composer. Owner, guest and standalone web chats keep the choice until reload. Queued questions keep the setting selected at submission. Guest replies stay within the existing model limits.

## 0.40.1 — 2026-12-27

- Remove the React Flow corner link from the conversation map in both Kepos clients. The bundled map retains the MIT notice.

## 0.40.0 — 2026-12-27

- Bookmark an owner conversation or fork in the address bar. Copy a direct link from a saved question or answer. Back, Forward, reload and Tailscale login restore the target, including older pages of long threads.
- `make kepos` now uses `127.0.0.1:8788` by default. Reopen a saved link from the sidebar or the running terminal even if the port changed. Bookmark IDs confer no access. Temporary public and guest chats have no persistent links.

## 0.39.1 — 2026-12-27

- Kepos shows the start of each inherited branch with a sticky level and title, a link to the source quote and a marker on the question map. Click a title to jump to the first question, including in long paged threads. The current branch is marked **Текущая**.
- Keep the selected branch visible above the composer when the viewport changes. OLED retains monochrome branch markers.

## 0.39.0 — 2026-12-27

- Transfer a whole Kepos conversation with `kepos.tree/v1` JSON. Import creates a separate conversation with new IDs, preserving quotes, nested folders, empty forks and the exact context for follow-up questions. Files include all questions and full answers. Private annotations, generated ideas, model IDs and settings stay local.
- Open a file in the static client before connecting a model. Browser copies last until reload. No uploads to a public library, automatic model calls or shared editing.
- Build the standalone ESM package `@kepos/tree` with `make kepos-tree`. It includes TypeScript declarations, document operations, context selection, a visualizer interface, the two Kepos layouts and static SVG output.

## 0.38.1 — 2026-12-27

- Compare the original **Крона** layout and the current **Линии** layout in the same Kepos 3D tree. Switching keeps your question, selected idea, viewing angle and zoom. The tab remembers the layout until reload.
- Keep the last question selected when narrowing a completed chat that was already at the bottom.

## 0.38.0 — 2026-12-27

- Kepos nests new forks under the branch you were reading, even for inherited text. The map and model context still follow the exact source question. Navigate by the clickable path above the input.
- Save a selection with **Мысль** or use existing notes as leaves. Hover to preview, pin to read the quotation, jump to its source or explore it in a fork.
- Extract cited ideas from one answer, a branch or the conversation. Each completed result is saved, so a stopped batch can resume. Desktop background extraction for new replies is opt-in per tab. The browser-only client supports manual extraction.

## 0.37.4 — 2026-12-27

- Kepos 3D now places each question directly on its conversation line. Only explicit forks create new branches. Old chats stay on a single stem, and dots scale with zoom in long conversations.

## 0.37.3 — 2026-12-27

- Switch between the main conversation and its branches above the Kepos composer, even during a reply. Each path keeps its own draft and stream. Questions sent on other paths wait for the model and can be cancelled before they start.

## 0.37.2 — 2026-12-27

- Removed the generic graph button from both Kepos chat headers. Plot a function directly from a reply containing a `plot` block, or open the math panel with `make math`.

## 0.37.1 — 2026-12-27

- Expanded the Russian and English Kepos Web guides with local server setup, browser permissions, per-device routing, context sharing when switching servers and troubleshooting. The deployed site is unchanged.

## 0.37.0 — 2026-12-27

- Added a static Kepos Web application for connecting directly to a visitor's own Ollama, LM Studio or llama.cpp server. It includes a sample tree, streaming chat, notes, branches, React Flow and the 3D map.
- The site only contacts loopback after an explicit connection request. History and the optional local key are held in tab memory. Browser local-network permissions and server CORS settings apply. Added `make kepos-web` to serve the same files on loopback.
- Shared conversation logic with the desktop app while keeping filesystem storage, owner sessions, guest invitations and model administration out of the static build.

## 0.36.0 — 2026-12-27

- Added **Карта → Дерево 3D** in Kepos. Each question has one circular leaf. Curves split at the source of each fork. Rotate, zoom, replay the growth or choose a question to read or branch from it.
- The 3D view loads on demand, shares selection with the React Flow diagram and respects reduced motion. Both views use the same saved history and owner permissions.

## 0.35.0 — 2026-12-27

- Added **Карта** in Kepos. Follow saved questions from top to bottom, explore parallel branches from the exact question or quoted answer, preview a reply and jump back into the chat. Start a new branch from any question on the map.
- The owner page loads React Flow and the question index on demand. The guest page has no history access. Existing conversation files need no conversion. The first rebuild needs the new locked npm packages or a populated cache.

## 0.34.0 — 2026-12-27

- Added `make kepos-remote` on macOS. A foreground Tailscale Serve session forwards a private address to a loopback-only owner server. Access requires the same Tailscale user and the code displayed on the Mac.
- Remote sessions keep running past the local one-hour idle limit and prevent idle sleep while the command runs. Guest sharing stays local to the regular launcher. Added checks for access control, pairing, locking the browser tab and shutdown.

## 0.33.0 — 2026-12-26

- Moved both Kepos pages to strict TypeScript and React. Vite builds isolated owner and guest assets. `make kepos` and the macOS launchers prepare the locked build automatically. First use requires Node.js 22.12+, npm and access to the packages or a populated cache.
- Added title search and paged rendering for long conversations. Open the last 24 pairs, jump to any question or note, and select text during generation. Existing JSON files and the four themes remain compatible.
- Separated model discovery, history summaries, HTTP handling and local model coordination. Added `make kepos-test`, `make kepos-browser` and `make kepos-bench-ui` for reproducible checks on synthetic data.

## 0.32.1 — 2026-12-26

- Kepos keeps a per-process index of conversation titles and branches. Refreshing rechecks file identities and reads only changed conversations. Opening a conversation still reads its current contents. No history migration or separate index file is needed.
- Added a repeatable synthetic history benchmark and tests for external edits, invalid files and deeply nested branches.

## 0.32.0 — 2026-12-26

- Select a quote in Kepos and type the first question once. **Создать и отправить** opens the branch and sends the question with its quote using the selected model. Returning to the parent in the same tab restores its draft.
- Conversations and branches get compact topic labels. After the first answer, the resident local model can refine the title to two or three words. Manual renames take priority, and the next question cancels a pending title request. Older question-like branch labels are shortened for display without rewriting saved files.

## 0.31.0 — 2026-12-26

- Kepos can invite one guest on a trusted local network for 30 minutes. Open **Гостевой доступ** or run `make guest` to choose a model. Share the one-use link or the QR code generated on the Mac.
- The guest has a separate in-memory conversation and no access to owner history, notes, model controls or agent tools. The owner can revoke the invitation and interrupt a guest response. The local HTTP link is unencrypted.

## 0.30.1 — 2026-12-26

- Kepos now formats Markdown during generation. Bold text and inline code appear as they arrive. Tables, formulas and diagrams render once their structure is known. The original answer remains available for history and follow-up questions.
- Finished paragraphs keep their DOM nodes while the answer grows so reading, selecting a quote and adding a note work during streaming.

## 0.30.0 — 2026-12-26

- The local conversation app is now **Kepos**, with an olive-branch K, a new welcome screen and a local SVG tab icon. The mark adapts to all four themes.
- Launch it with `make kepos`, `Kepos.command`, or the **Kepos** button in Plasma. The previous `make chat`, `make math`, **T** shortcut, saved conversations, model folders and preferences continue to work.

## 0.29.2 — 2026-12-26

- Restored the original mint-green chat palette as **Зелёная · классика**. Graphite now has a distinct charcoal background. OLED retains pure black.
- Added one-click palette previews below chat history. The saved theme is applied before local model discovery. Light mode now covers graphs, formula accents and embedded Mermaid diagrams.

## 0.29.1 — 2026-12-26

- Notes on a streaming answer now close the editor immediately. You can keep reading and add more notes. Successful replies save the queued notes. Interrupted replies leave clearly marked unsaved drafts in the current view for copying.
- A request cancelled during a memory check no longer starts generation once the client has disconnected.

## 0.29.0 — 2026-12-26

- Added a **Память** panel and `make memory`, `make unload MODEL=…` and `make unload-all` for local Ollama models and a verified, idle llama.cpp listener on macOS. Other llama-server processes are shown for reference only. Process RSS, weight size and Ollama's estimate are identified separately.
- Chat checks for another resident model before loading by default. The user can explicitly allow multiple models in the current tab. The panel rechecks state before release and verifies disappearance afterwards.
- Fixed dark diagram backgrounds, spacing around tables and cancellation of notes awaiting a streaming answer.

## 0.28.0 — 2026-12-26

- Select a passage in local chat to branch from that turn or leave private, threaded notes. History supports renaming, deleting a subtree and permanently removing the conversation file. Previous flat chat files remain readable.
- Added a question rail with previews, full-width question separators, manual scrolling during streaming and persistent OLED, graphite and light themes.
- Removed the default math and plot instructions. Added Markdown tables, plain units and sandboxed diagrams using an optional existing local Mermaid runtime. Unsupported diagrams retain their source.

## 0.27.0 — 2026-12-26

- A root Makefile adds chat, math, plasma, models, test and help targets. The default target only prints help.
- Local conversations display formatted text and optional offline KaTeX formulas, with an interactive graph panel for derivatives, integrals, vector fields and an SU(2) example. Graphs can feed questions back into the composer.
- Model settings discover local GGUF files in user-selected folders. Loading uses the existing Homebrew llama-server on a free port 8080. External servers stay under their owner's control.

## 0.26.0 — 2026-12-26

- Plasma Reactor 0.9.0 separates conversation (T), agent jobs (N) and single-file projects (P). Conversation opens a loopback chat UI with streaming responses, stop, local history and model switching.
- The two job forms support selecting local Ollama models alongside the existing Qwen server. Agent tasks require structured output. Local inference does not prevent browser tasks from visiting public sites.

## 0.25.0 — 2026-12-26

- Plasma Reactor 0.8.0 adds **Проект** (P) on macOS. Choose an output path and explicitly start local generation of a single HTML application or JS, JSON, Markdown or text file. Open the result or reveal it in Finder from the selected job.
- Projects check structure, syntax where applicable and saved bytes. They never overwrite files, browse the web or run generated scripts during generation. Actual behavior requires testing.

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
