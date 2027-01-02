# <img src="tools/qwen-runner/web/public/kepos.svg" width="38" alt=""> Kepos

**A local-first workspace for thinking with AI.**

Ask a question, follow an idea into a new branch and come back to the original
conversation. Compare models from the same starting point, mark insights and
explore the connections between chats in a garden of trees. Switch to Agent
to work on code locally.

[Open Kepos Web](https://wotori.github.io/Kepos/) · [Русский](README.ru.md) · [Mobile](mobile/README.md) · [Core](tools/kepos-core) · [Art](#kepos-art)

![Kepos with a sample conversation](docs/screenshots/kepos.png)

## Run locally

On macOS or Linux, install Rust 1.88+, Cargo, a C compiler, Make, Bash and Node.js 22.13+ with npm for the web build. The [archive](#portable-local-build) includes the host and UI. Have a
local model ready in Ollama or llama.cpp. From a new checkout run

```sh
git clone https://github.com/wotori/Kepos.git ~/git/Kepos
cd ~/git/Kepos
make kepos
```

Keep the terminal open and use the tab Kepos opens on port 8788. An existing
checkout at `~/git/dev-os` still works. Your conversation database lives
outside the checkout. The [browser-only site](https://wotori.github.io/Kepos/)
connects to models on the visitor's device and has its own history.

Run **`make`** for desktop and private Tailscale access together. Keep the
terminal open. The local tab on 8788 and your other devices share one Rust
host, history and models. On a device signed into the same Tailscale account,
use the printed address on 8787 and the 12-digit code. If Serve is unavailable
the local tab keeps working. Stop with Ctrl+C before changing modes or retrying.
Use `make kepos` for local access only and `make help` for the command list.

### Interface language · 界面语言

In the web app, use **Настройки → Оформление → Язык интерфейса** or
**设置 → 外观 → 界面语言** to switch between Русский and 简体中文.
The welcome and sign-in screens also offer a language selector. The choice
is saved in the current browser when local storage is available. Conversations
stay in their original language.

终端中按 **Y** 切换语言。要直接以简体中文启动，请运行
`KEPOS_LANG=zh-CN make kepos-cli`。切换语言不会修改对话、笔记或草稿。

| Interface | Command | What it opens |
| --- | --- | --- |
| Local web | `make kepos` | Saved chats, projects, trees and the file agent |
| Terminal | `make kepos-cli` | Text chat and branch navigation in Python 3.9+ |
| Art | `make kepos-art` | An offline reading loop in the terminal |
| Topic | `make kepos-art-topic` | Enter a subject for a continuous local exploration |
| Dialogue | `make kepos-art-dialogue` | Configure [2–4 speakers](tools/kepos-core/ART.md#диалог) in **Поток → Диалог** or supply `ART_SCENE=scene.json`. One local model plays all roles. Press I to intervene, T to request a thinking preview and R to read it. |
| Replay | `make kepos-art-replay` | Browse saved topics and replay their cards without a model |
| GPU art | `make kepos-art-gpu` | The same sequence in a native Plasma Reactor window |
| [Kepos Arcade](#kepos-arcade--where-it-started) | `python3 dev_console.py` | The original ASCII simulator, instruments and games |

## Reviewing the garden

Right-click a tree in **Сад** (2D or 3D), or select it and tap **•••**. On the personal Rust host, **В архив** hides a whole conversation from the main garden, history and message search. In **Архив**, preview any branch and choose **Вернуть в сад** to restore the tree. There is no expiry. An owner with a direct link can still read archived conversations.

Select a fork and choose **Срезать ветку** to prune just that subtree. **Удалить всё дерево** asks for confirmation before permanently removing the conversation, including all branches and notes, from the working database. Files, exports, pre-migration JSON and backups remain separate.

## Kepos Art

Run `make` and open **Поток** next to **Сад** in your personal web sidebar.
**Коллекция** plays the built-in program without starting a model. Choose
**Модель** for new cards from the selected local model. Enter a subject or
leave the field empty to shuffle. **Space** pauses, **S** saves a favorite
and **Обсудить** opens a draft with the card and source. [Web controls](tools/kepos-core/ART.md)
are available on the host and through personal remote access.

On a phone, swipe left or right to turn the page. **Aa** switches between
full text and the animated figure. **Ветка** opens a question editor for a
branch from the last saved reply in the current chat. Reopen **Поток** after
discussion to resume the same card in this tab.

Open **Поток → Диалог → Персонажи** for the [character playground](tools/kepos-core/ART.md#полигон-персонажей). Save a cast, simulate 2–4 characters offline, then let the model perform their encounter. A game can load the same JSON with [kepos_core::actors](tools/kepos-core/npc/src/lib.rs). Use [kepos-npc](tools/kepos-core/npc/README.md) to let your model pick a recipient, action and reply. Try **Решения модели** in a saved encounter or run the standalone game host with `make kepos-npc`.

In **Поток → Диалог**, choose one of [seven disciplines](tools/kepos-core/ART.md#диалог).
**Другой вопрос** switches to a second thought experiment with a different
cast. For a question of your own, choose **Ада и Лев**.

Each completed reply is saved to a dedicated local
[dialogue archive](tools/kepos-core/ART.md#история-диалогов). Turn off
**Сохранять диалог** before starting to skip storage. **История диалогов**
opens a searchable library. Reopen on pause or export all turns as Markdown
or JSON. Check private character goals and listener messages before sharing.
Terminal dialogue playback stays in memory.

### Terminal

![Kepos Art on Metal, with a passage about Epicurus and a plasma field](docs/screenshots/kepos-art.png)

Run `make kepos-art-topic TOPIC="Суворов" ART_THEME=oled` to explore a
subject in Russian. Omit `TOPIC` for an interactive prompt. Starting the same
topic again uses recent cards to guide new ones. `make kepos-art-replay`
lists local topics and loops over their saved text in order without inference.
The [topic archive](tools/kepos-core/ART.md) is separate from chats and stars.
Model-generated claims may contain errors and paraphrased repeats.

Use **← →** to switch subjects and **↑ ↓** to browse the current one.
**Tab** toggles autoplay between subjects (↔) or within one subject (↕).
Returning to a recent subject restores your reading position in this session.
The offline gallery stays offline, and replay browses only saved topics.

**Enter** pauses on the visible card and opens a question in the local
terminal chat. The first message includes the card and its source when you
send it. Use **f** to fork and **b** to see the tree. Press **q** outside
the editor to return to the paused gallery, then **Space** to resume.
During this session, Enter on the same card reopens the discussion.
After exiting the gallery, find the conversation in your regular history.

For fresh discoveries, run `make kepos-art-live` on the model host, press
**L** in the terminal collection, or choose **Модель** in the web stream.
Each response contains a card and a question for the next subject. Six
familiar sections rotate alongside two open-ended explorations per round.
The host prepares one card ahead and holds the last card during delays.
It prefers a resident model or can load the first available one. Pin a choice
with `MODEL=ollama:gemma4:26b`.

Both clients filter repeated titles and texts over the last 128 generated
cards. Focused exploration also checks the topic archive. Paraphrases and
factual errors are possible. Generated cards have no external verification.
Offline playback intentionally loops over a finite collection.

In either terminal gallery, press `[` or `]` to cycle palettes. For a black
background from launch, use `make kepos-art-live ART_THEME=oled`.
Press **S** or **\*** to save the current card. Open **★** beside **Поток** in
your Kepos server's sidebar to browse the collection. **Discuss** prepares an
editable draft with the source. Only sending your question creates a chat tree.

### Offline gallery

Read a passage from Goethe or Dante, see how two frequencies produce beats, then solve
an equation. Every 20 seconds the shared [Rust program](tools/kepos-core/src/art.rs)
changes the subject. It uses [public-domain readings and translations](tools/kepos-core/ART.md#литературные-источники), short notes and generated
math problems with solutions. Playback needs neither a model nor your library.
Saving a favorite uses the local Kepos profile on macOS and Linux.

```sh
make kepos-art ART_SEED=42
make kepos-art-gpu ART_SEED=42
```

Use the same seed to replay the same sequence, or omit it to vary the starting
point. Press **Space** to pause, **← / →** to browse, **Esc** to exit.
Both modes require Rust 1.88+ and Cargo. The ASCII client needs Python 3.9+
with curses. The GPU client needs a graphical desktop with a compatible GPU.
Press **W** in the GPU window to switch between plasma and wireframe.
The first build downloads dependencies. [Sources and adapter guide](tools/kepos-core/ART.md).

## Compare answers from the same history

On the last saved reply in Chat, open **⑂ Ветка** and check **Сравнить ответы**.
The new branch receives the next question without an extra quotation. Return
to the original branch in the same tab, select another model or switch from
**Сразу** to **Обдумать**, then send the draft. Keep other settings constant
to isolate the effect of one setting. Choose **⇄ Сравнить** to read the two
direct replies to that question. Ordinary forks still include their quotation.

The terminal equivalents are `c` to fork from the latest answer, `g` to return
to the parent, `h` to toggle reasoning and `b` to browse both paths. Reasoning
requires a compatible model and a budget of at least 1,024 tokens. Drafts last
for the current tab or terminal session.

## Agent Studio

Open **Студия агентов** in the local owner tab to edit behavior graphs, test two revisions and inspect a run. Choose **Мой ассистент** in the composer to opt in to cross-chat preferences. You review every suggested record. The [walkthrough](docs/evolution/kepos-studio.md) also covers replay and exporting NPC graphs.

Choose **Студия → Спутники** to create a persistent companion with a private SQLite file. Chat, tune its personality, inspect simulated changes and approve individual memories. Use `make kepos-companion-package` for the [standalone Rust kit](tools/kepos-core/companion/README.md) with terminal and world examples.

Open **Студия → Поле** for the local shared field. Choose an avatar, bring existing companions, give them a public description and play one turn or a six-turn rotation. Offline rules are the default. Select a local model to generate movement, gestures and speech. Import and export local map layouts as `kepos.world/1` JSON. For 3D use `make kepos-space SPACE_DIR=/path/to/space` with an Ekza Space checkout that includes the optional `field:build` script and its installed development tools. Without it Kepos shows an interactive plan. [Field guide](README.ru.md#поле-и-ekza-space).

Try **Ива** and **Ясень** under **Спутники → ＋**. Combine a portable personality with a reusable behavior policy, a speaking style and an avatar. Preview a local VRM, compare conversations and export characters with original or evolved traits. Personal memories and API credentials stay outside the template. OpenRouter sends the character context to an external provider and can incur charges. Closing Studio removes its interactive binding. An explicitly authorized background experiment retains its token in server memory until paused or finished.

Use **Опыт** to set values and temperament, **Харнес → Открыть граф** to edit the character cycle, and **Поле → Автономия** to start a bounded experiment on the local server. **Записи** lets you replay events, intervene and compare a branch with independent copies. A separate opt-in private backup includes approved quotes and social history in plain JSON. Keep it private. See the [Character Engine formats](tools/kepos-core/companion/PROTOCOL.md) and [memory rules](tools/kepos-core/companion/MIND.md). [Experiment, privacy and local Space handoff](README.ru.md#лаборатория-персонажей).

## Kepos Core on Rust

The local Rust agent parses single-file requests in Russian and English before
calling the model. For example, “Fix demo.py without running” allows an edit
and keeps execution disabled. For a Python traceback, include the change you
want outside the log. Only the entry script can be selected. The owner checks
the file and permissions independently. See the [embedding API](tools/kepos-core/README.md#выбор-действия-до-обращения-к-модели).

**Which server runs?** `make kepos`, `make chat` and `Kepos.command` start the same Rust server.
Press Enter in its terminal for a new tab or paste an old bookmark and press Enter.
Running the same command again with `KEPOS_LINK='…'` opens that branch through the
running owner. The link can point at an earlier port. Only the owner adds the
session key. `make math` opens the math view on the same local Rust host.

**Local startup.** The first launch builds the selected binary from the locked
dependencies. Later Cargo checks run offline. After a dependency update, run
`make kepos-core` if a crate is missing. Once built, both web and terminal
can start without Cargo or Node.js. Build errors stop the launcher.

**Updating.** Finish active jobs and stop the previous owner with Ctrl+C.
Use `make kepos` from the updated checkout. It opens the existing SQLite profile.
Run `make kepos-switch-test` to exercise recovery on disposable profiles.

Run `make kepos-core-package` for a standalone source archive under
`tools/kepos-core/target/package/`. Building the core alone requires Rust 1.88+
and Cargo. The archive includes the manifest, dependency lockfile and Rust tests.

Run `make kepos` for the local web UI or `make kepos-cli` for the
local terminal. Both use Rust for branch history, [reply settings](tools/kepos-core/src/chat.rs), token reservation and
streaming responses from Ollama and llama.cpp. The web host also uses Rust
for file generation, bounded exact edits, queue scheduling and job recovery.
Incremental reflection follows the fork point when assigning new questions
to existing topics. The [Rust catalog](tools/kepos-core/src/local_http/catalog.rs)
lists local models and scans configured GGUF folders for the desktop owner.
The host still launches models and handles OS signals. Before sending the prompt,
the core rechecks the llama.cpp model name or the Ollama tag's digest.
An Ollama tag without a digest is unavailable in this mode.

For private remote access on macOS or Linux use `make kepos-remote`
or `./kepos --remote` from the archive. This starts the Rust host with
foreground Tailscale Serve. Use an untagged machine with MagicDNS. On another
device signed into the same Tailscale account, open the printed address in a
browser or run `./kepos-cli --server ADDRESS` and enter the 12-digit code.
The session grants access to your history and model controls. Local file tools,
tasks and server microphone transcription stay private. Ctrl+C ends the session.

With [Cloudflare](tools/qwen-runner/CLOUDFLARE.md) use `make kepos-public`
for a configured Access application or `make kepos-quick KEPOS_EMAIL=…`
for two hours. Both commands use the same Rust server. The archive accepts
`./kepos --public` and `KEPOS_EMAIL=… ./kepos --quick`. Install cloudflared
separately. Cloudflare processes the traffic. Use one mode at a time.
Run `make kepos-remote-test` to test locally without opening a tunnel.

Run `make memory` to see resident models and reported memory use.
Use `make unload MODEL=ollama:example` with an exact ID, or `make unload-all`.
The portable package includes `./kepos-models` and `MODEL=ollama:example ./kepos-models unload`.
In the Rust web UI, **Память** checks the selected revision and process
before unloading. The terminal reads the same status. Automatic summaries
skip an unloaded model. External applications can still use the model,
so check other clients before confirming an unload.

The local Rust host plans each reply from the current question's formatting
flags, the chosen length and the CPU profile. The same rules apply to
temporary and queued chat. A custom token count changes the ceiling and
keeps the selected writing style.

The local Rust web host also imports and exports [portable trees](tools/qwen-runner/tree/README.md).
Each import creates a separate conversation. Both formats share full questions,
answers and fork quotes. Version 2 also supports idea excerpts, topics and view
settings. Review the text before sharing. Private notes and model settings stay local.

A single Rust owner manages the [SQLite writer](tools/kepos-core/README.md#запись-истории-sqlite)
and [reader](tools/kepos-core/README.md#чтение-истории-sqlite), imports legacy projects
and conversations, checks the search index and saves updates. Ordinary chat
can include compact excerpts from earlier messages on the selected path.
The
[tree operations](tools/kepos-core/src/library/tree/mod.rs) also work in
other Rust applications without SQLite. Unchanged rows can stay in
SQLite even when deleting an earlier question shifts their positions.
The [view module](tools/kepos-core/src/library/view.rs) selects visible
messages and notes for a branch and builds compact and detailed maps. The Rust web host
rechecks the first exchange before accepting a background title so a
manual rename wins. Idea extraction
checks citations against one answer and updates only that turn. The
[citation validator](tools/kepos-core/src/library/ideas.rs) and
[topic planner](tools/kepos-core/src/library/topics.rs) also work without SQLite.
In the local Rust web host, reflection sends only new questions, previous
topic titles and numeric hints to the model. The writer verifies that the
questions and topics are still current before updating the index. Rust saves each
answer and its task receipt in one transaction. On compatible chats the Rust
writer checks the visible path before file publication and appends the answer
in the same transaction. Run `make kepos-bench` to time HTTP and SQLite with a simulated provider. If a save is unconfirmed,
check history before retrying. Building these modes requires a C compiler
for bundled SQLite. The default library and art players do not require SQLite.

The browser and terminal take turns using the model. You can read history
during generation. Connecting a terminal adds no network listener.

Start `make kepos` first, then run `make kepos-cli` under the same
account. **общий сервер · Rust** in the terminal means the web host supplies
the list of available models, handles generation and serves history. The
[Rust client](tools/kepos-core/src/store/native/transport.rs) also sends search, notes, forks,
projects and job queries to that host. In this mode the terminal starts no
separate database owner. **Enter** streams a live
reply. **Esc** or disconnecting cancels unfinished work. A lost acknowledgement
leaves the draft in the terminal. Refresh history with **U** before retrying.
Without a compatible owner the terminal can still run on its own.

Both local Rust clients use the same [tree layout](tools/kepos-core/src/shape.rs).
Forks stay anchored to their original questions, including empty branches.
Custom renderers can use the layout without passing message text or identifiers.

To leave a question running after closing the terminal, start `make kepos`
and keep that process running. In another terminal run `make kepos-cli`
under the same user. Type a message and press **Ctrl+T** or **F6**. Wait for
the queue confirmation before exiting. **Enter** sends a foreground message.
If the web host started later, press **U** outside the editor to refresh.
Only chat questions can be submitted this way. A stale branch requires a refresh.

In `make kepos-cli`, press **O** to see a read-only snapshot of web jobs
from the past seven days. Press **U** to refresh or **Enter** to open a saved
answer on its original branch. Status can be stale if the web host stopped.
Check **Настройки → Агент** for the **Kepos Core · Rust** indicator on the local server.
Stop the previous web owner with Ctrl+C before switching web modes.

On macOS, choose **Агент** in `make kepos` and try **Run demo.py and fix
it only if it fails**. Use a Python file created in this branch during the
current session or explicitly attached for repair. Kepos checks the original
in isolation. A confirmed failure allows a draft, which must pass a new check
before saving. Success, timeout or missing isolation leaves the original intact.
A launch check does not establish that the program behaves correctly.

With **До успешной проверки**, an agent can find a literal in the current
draft even if you don't know its line number. Try **Replace “Start game”
with “Play” in demo.py**. Run `make kepos-core-skills` for the
[built-in tools and their JSON schemas](tools/kepos-core/README.md#инструменты-редактора).

To try the optional [code readers](tools/kepos-core/packs/code.json), stop the previous
local host, then run these commands from the repository root.

```sh
KEPOS_EDITOR_PACK=tools/kepos-core/packs/code.json make kepos-core-skills
KEPOS_EDITOR_PACK=tools/kepos-core/packs/code.json make kepos
```

In **Настройки → Агент → Навыки чтения**, check the installed names.
For example, ask the agent to find the definition of `move` in an authorized
Python draft and correct its return value. The readers match literal line
patterns. They cannot open other files or run commands. Restart without
`KEPOS_EDITOR_PACK` to restore the built-in catalog.

With `make kepos`, open **Settings → Agent → Generation prompt**
to choose how the agent writes whole files. Classic v1 keeps the original
instructions. Compact v1 uses a shorter general prompt and puts your request
last, including when continuing a long file. Both strategies support it.
Queued tasks keep the profile selected at submission. The token limit,
available tools and launch permissions stay the same.

In local Rust mode, **Settings → Agent → Edit prompt** offers the original
prompt, a worked example (`precise-v1`), short task memory (`memory-v1`)
and a plan for changes described in prose (`plan-v1`).
Memory keeps recent substitutions and failed-check information within one
edit. If your request quotes multiple unique lines, one extra call can
identify two to four literal replacements. Once confirmed, each target
must be present in the draft before verification. This checks text only.

With `plan-v1`, when there are no confirmed literal targets, the model quotes
up to four requested changes and assesses the current diff after each
proposed finish. Missing changes send the draft back to the editor. Each
assessment uses the same task budget. The model can overlook requirements
or misjudge behavior. Keep the usual tests enabled for executable code.

Run `make kepos-edit-bench` to compare the profiles on synthetic Python edits with
an installed Ollama `gemma4:26b`. This intentionally starts inference, never
executes generated code, and does not access your conversations.

For an optional second opinion on targeted edits, restart the local host with
`KEPOS_EDIT_REVIEW=serial make kepos`. Each candidate costs two additional
calls to the selected model, one for requirements and one for regressions.
Both share the task's existing limits. Set `parallel` to allow overlap outside
Eco and Balanced modes. Only the parent can test and save. See the
[review protocol](tools/kepos-core/README.md#две-проверки-правки).

See the [standalone Rust module](tools/kepos-core)
and [migration plan](docs/evolution/kepos-core.md). Run `make kepos-core-test`
for protocol and host integration tests with fixture models. Use `make kepos-browser`
for end-to-end testing and `make kepos-bench-ui` for opening and rendering history.

## One Rust host for browser and terminal

To keep a CPU thread limit and allow longer answers, choose a power profile in Chat.
Under **Бюджет ответа**, clear **Ограничивать длину по профилю питания**.
Time, token and call limits still apply. Changing profiles restores the default cap.
Ollama accepts CPU settings per request. With llama.cpp, thread settings are determined at server startup.

Start `make kepos` before `make kepos-cli` to share a running server. For offline reading,
use `make kepos-reader`. In Chat, open the model menu to set reply style, reasoning and
power separately. Expand **Бюджет ответа** to limit the context window, number of calls,
total tokens and time. The server compacts earlier messages on the current branch.
When a provider reports a length stop, automatic continuation can append two more parts
to one answer. A manual token ceiling applies across all parts. See the
[continuation policy](docs/evolution/kepos-continuation.md).

### Portable local build

Run `make kepos-pack` on macOS or Linux with Rust 1.88+, Cargo, Python 3.9+ and the web build tools. It tests a fresh profile and produces a platform-specific archive in `build/`. Extract it into an empty directory on a compatible system. From the extracted Kepos directory, run `./kepos` for the web app, `./kepos-cli` for the terminal or `./kepos-lite` for low-memory Linux. Keep `libexec` beside the executable. The client needs Python with curses, sensor readings require system Python and checking JavaScript requires Node.js. The server and bundled web interface run without Node.js. Install model providers separately. The archive excludes weights and personal data. Stop the previous owner before switching versions on the same profile.

**One-file agent.** Choose **Агент** and try the following in a new branch.

```text
Создай и запусти файл demo.py на Python
Ожидаемый вывод: 42
```

The check requires a successful sandbox run and exact output. On macOS, install the Command Line Tools for Python checks. JavaScript checks require a local Node executable. Without a supported sandbox, a launch is unavailable and a required output check blocks publication. Choose **До успешной проверки** in agent settings to enable repairs, targeted edits and up to four parts per generated draft. Ask for a change in the same branch. The file card carries the launch command. Use **Чат** for discussion without agent actions.

Unless the request specifies a new file under `~/`, files live in `conversations/files/<chat-id>/<branch>/`. Existing home files are inaccessible unless created by this owner in the same branch and still unchanged. The grant ends on restart. The request journal prevents automatic replay after a lost response. If file publication was interrupted, open **Задачи** to compare disk versions with the journal. **Я проверил файлы** dismisses the report after manual review. This does not retry or undo the write.

**Models on the standalone host.** Open Settings to check GGUF folders or add one per line. Kepos reuses the saved folder list and also checks the configured Qwen launcher for its matching GGUF and LoRA. Select the model in the composer. Loading requires an installed llama.cpp server or a matching launcher. The memory panel can unload a verified Ollama runner or an idle llama.cpp child launched by this host. Stop independently launched llama.cpp servers in their original terminal. Allowing multiple models applies to foreground requests in this tab only.

**Let the server finish a question.** In the browser open **Задачи**, choose **Чат** or **Агент** and select **Выполнить в фоне**. A follow-up edit can depend on a queued creation in that branch. Keep the same server running for the file permission to remain valid. After a crash, inspect any agent job marked **Результат неизвестен** before issuing a new request. In the connected terminal press Ctrl+T or F6 while composing. Wait for acceptance before closing the client. Keep the computer awake and the server running. Reopen **Задачи** or press **O** in the terminal to find the saved answer. Use the browser to cancel or resume work. If the server restarts, review and confirm the interrupted jobs in order. A normal Enter or a follow-up queued only in the tab still needs that tab.

## Kepos in the terminal

**Local chat without Node.js.** On macOS or Linux, start Ollama with an installed text model or a local llama.cpp server. In the repository root run

```sh
unset KEPOS_SERVER
make kepos-cli
```

Requires Python 3.9+ with curses, Cargo and Rust 1.88+. The first build fetches the locked crates. Subsequent builds work offline. Press `m` to choose a model, `n` for a new conversation and `i` to type. Press `?` for help. The [native host](tools/kepos-core/README.md#автономный-терминал) shares the local SQLite library, including branches, notes, labels and projects. It initializes the profile on first use. Check model discovery without generating a reply with `python3 -B tools/kepos-terminal --native --check`.

When running independently this mode streams foreground replies only. The core records elapsed time, available sensor readings and provider token counts. It connects to a running `make kepos` on startup. Launch GGUF models and manage files in the browser.

**Read offline.** Run `make kepos-reader` on a Mac or Linux machine with an existing Kepos SQLite history. Press `/` to search, `t` for filters, `b` for the tree, `z` for saved notes, `d` for full-screen reading and `u` to refresh. This mode needs Python 3.9+ with curses and the local Rust reader. It never connects to a server, loads a model, creates a database or submits changes. Unset `KEPOS_SERVER` first. The build is offline, so on a fresh checkout run `make kepos-core` once to fetch and build the dependencies. After that, `python3 -B tools/kepos-terminal --reader --check` reports the number of conversations.

Run `make kepos-cli` from the checkout on the model host. A Python 3.9+ curses UI
connects to the local Rust owner when available or starts a private Rust process.
No browser or additional listener is needed. Use `python3 tools/kepos-terminal --check`
to check access without generating a response.

The terminal formats headings, emphasis, lists, quotes, links, code and Markdown tables as replies arrive. Press `x` to switch between the rendered message and its source, including in reading mode (`d`). Selection always uses the source.

A closed `plot` fence containing one function of x, such as `exp(-0.1*x) * cos(x)`, produces an inline Unicode Braille chart for −5 ≤ x ≤ 5. The client accepts a small arithmetic grammar and never executes model code. Unsupported expressions remain text. The CLI also renders common inline expressions in `$…$` or `\(…\)` and centers display math in `$$…$$`, `\[…\]` or fenced `math`, `tex` and `latex` blocks. Fractions and limits stack when space permits. Rendering starts when an expression closes, even during streaming. Unsupported commands keep their source. The original conversation is unchanged.

For a lightweight second laptop, connect both devices to Tailscale under the same
account. On the host run `make kepos-cli-pack`, copy `build/kepos.pyz` to the laptop,
then run `make kepos-remote` on the host. Keep it running. On the laptop use Python
3.9+ with curses and replace the example URL below with the **exact** URL printed
on the host. Enter the 12-digit code at the hidden prompt. The terminal keeps
session credentials in memory. HTTP mode requires the Tailscale CLI to identify the peer.

```sh
python3 ~/kepos.pyz --server http://mac.example.ts.net:8787/
```

With a checkout on the laptop, `make kepos-cli SERVER=http://mac.example.ts.net:8787/`
also works. Press `?` or F1 for help, then `2` for branches or `3` for selections.
Use F1 while typing. Press `:` for actions, `Tab` to switch panes, `Enter` to open or compose,
`n` for a new conversation, `m` for models, `/` to search, `b` for the text tree
and `f` to fork at the selected question. Use `t` for filters, `e` to edit areas,
`p` for projects, `a` for a note, `*` for an insight and `u` to refresh.
Use Right to expand a conversation or branch, Left to collapse or move up, and Enter to open.
At 78 columns or more, the library draws a miniature tree from the existing conversation
index. Circles mark questions, filled circles mark forks and diamonds mark empty branches.
Long paths may be compressed. Press `d` in a chat to toggle centered reading.

Press `b` in either pane to browse the conversation map. Up and Down select a question or
branch. Left and Right fold, expand or follow the tree. Space isolates fork points,
`*` finds the next insight and `g` goes back to the starting row. Tab expands the preview
with an answer excerpt, notes and extracted ideas. Use Left and Right there to browse
nearby entries. Enter opens the selected location. Press `b` to dismiss the map.

In a chat, choose a turn with `j` or `k`, then press `s` to select text. Tab switches between the
answer and question. Move with arrows, press Space to mark a start, then move to the last
character and press Enter. Without a mark, Enter selects one word. Choose a color, comment,
insight or fork. In the notes list (`z`), press Right to reply to a note.
Scroll during generation with Page Up and return to the stream with End.
Esc cancels generation. Check history before retrying after a disconnect.
Press `q` to exit and Ctrl+C on the host to stop the personal server.

`v` shows whole-laptop battery readings sampled every 30 seconds. On Linux,
discharge power and energy over the session depend on available battery sensors.
The response timer measures server generation separately. Inference and history
stay on the host. The terminal supports chat and ready models. Use the main UI
to start a GGUF server, run agent tasks or view a 3D tree.

## Lenovo X1 and low-memory Linux laptops

[Пошаговая инструкция на русском](README.ru.md#lenovo-x1-и-другие-слабые-ноутбуки-с-linux)

**After a reboot**, run this in the laptop's graphical desktop session. Adjust the path if you cloned elsewhere.

```sh
cd ~/git/Kepos
make kepos-lite
```

Click the model name below the message field and choose a GGUF. Keep the terminal open. Press Enter there to reopen the tab or Ctrl+C to stop Kepos and the model server it started. Your models and local history stay on disk. For an older checkout, run `git pull --ff-only` once to get the new targets.

**First install on Fedora** with [Node.js](https://developer.fedoraproject.org/tech/languages/nodejs/nodejs.html) 22.13+ and npm, on x86_64 or ARM64 Linux with glibc. Use equivalent packages on other distributions.

```sh
sudo dnf install git make bash rust cargo gcc nodejs npm python3 xdg-utils curl tar gzip coreutils libgomp openssl-libs procps-ng
rustc --version  # 1.88+
node -v
npm -v
mkdir -p ~/git
git clone https://github.com/wotori/Kepos.git ~/git/Kepos
cd ~/git/Kepos
make kepos-lite-setup MODEL=1b
make kepos-lite
```

Choose one setup variant. The command above installs [llama.cpp](https://github.com/ggml-org/llama.cpp/releases/tag/b13735) and [Gemma 3 1B](https://huggingface.co/unsloth/gemma-3-1b-it-GGUF/tree/main) for a small first run (806 MB). For an existing GGUF, omit `MODEL=1b` and add its folder in Settings → Models. To try [Gemma 4 26B-A4B IT UD-IQ2_M](https://huggingface.co/unsloth/gemma-4-26B-A4B-it-GGUF/tree/main) on a 16 GB X1, use `make kepos-lite-setup MODEL=26b` instead. Allow at least 12 GB of disk space for a roughly 10 GB model and setup. With limited free RAM the SSD can slow generation considerably. Check `free -h` and `df -h "$HOME"` first.

Repeat the setup command to resume an interrupted model download. Setup checks SHA-256 and stores GGUFs in `~/.local/share/kepos/models/`. The first launch installs npm dependencies and builds the UI. Subsequent runs reuse the build until sources change. Lite starts selected GGUFs on two CPU threads with a 2,048-token context. Existing external servers and Ollama keep their settings. Use the lightning control for shorter replies and expand the response time to see token speed and available power measurements.

## [Kepos Web](https://wotori.github.io/Kepos/)

**Each visitor connects to a model on the device running the browser.** The page downloads from GitHub Pages. Clicking **Подключить модели** requests a model list from `127.0.0.1`. The browser sends each prompt directly to that server and displays the streamed reply. On a phone, this address points to the phone. For your home Mac and its saved chats, use [personal remote access](tools/qwen-runner/README.md#personal-remote-access).

1. Start a local model server. For [Ollama](https://ollama.com/download), run `ollama list` and, if needed, `ollama pull gemma3:1b`.
2. Use `make kepos-web` from the repository and open [the loopback site](http://127.0.0.1:4173/), or use the public link above. For public access, configure CORS only if you trust **every project on `https://wotori.github.io`**. A URL path cannot narrow the [origin](https://developer.mozilla.org/en-US/docs/Web/Security/Same-origin_policy). Quit any running Ollama instance first. On macOS or Linux, start it with `OLLAMA_ORIGINS=https://wotori.github.io ollama serve`. In PowerShell, set `$env:OLLAMA_ORIGINS="https://wotori.github.io"` and run `ollama serve`. [Ollama FAQ](https://docs.ollama.com/faq)
3. Select Ollama (11434), LM Studio (1234) or llama.cpp (8080). Match your server's port and keep it bound to `127.0.0.1`. For LM Studio or llama.cpp, allow CORS and use the local server's access key if configured. Use authentication if the server accepts all origins. Choose a backend that processes requests locally.
4. Click **Подключить модели**, grant local network permission if prompted, pick a model and send a question. If [Ollama's model list](http://127.0.0.1:11434/api/tags) loads but connection fails, check CORS and the browser's site permissions.

**By default, reloading clears the tab's chats, notes and local key.** In the current local web build, **Сохранять беседы в браузере → Открыть историю браузера** opens an opt-in IndexedDB library. Use the same action after reloading. Other pages on that origin and users of that browser profile can access it. Server keys stay in memory. Switching servers keeps the conversation. The next question sends up to 12 recent exchanges from the active branch to the new server. Start a new chat for a fresh context. See the [API routes](tools/qwen-runner/web/README.md#public-site) and [Russian walkthrough](README.ru.md#как-подключить-ollama).

## Selecting a model in desktop Kepos

Use **Settings → Models** to add GGUF folders. Click the model name beside Send to switch between GGUF and Ollama, set reply length, adjust the token cap or change power mode. A manual choice stays selected as you move between conversations in the tab. Ollama loads on the first request. Choosing a GGUF starts llama.cpp and enables sending once the server confirms the model. If prompted, confirm the previous model’s release to continue loading. Refresh and reselect after replacing an external server.

On macOS a matching configured Qwen launcher (`~/Library/Application Support/QwenRunner/start.command` or `QWEN_START_COMMAND`) runs directly with its adapter settings. If the profile has no matching scanned GGUF, use **Settings → Models → Launch profile**. After startup, the confirmed llama.cpp model appears in the pickers. Kepos stops the GGUF server it starts when the local app exits.

## Local dictation and files

The microphone appears in `make kepos` when `whisper-cli` is on PATH and `~/.cache/whisper/ggml-base.bin` exists. Set `KEPOS_WHISPER_MODEL` to use another local whisper.cpp model. Allow microphone access, then dictate up to 90 seconds. In Chat, append to your draft or send the combined text. In Agent or manual file review, check the transcript in the composer before sending. Local dictation pipes the recording to Whisper without saving an audio file.

### Local file actions

Run `make kepos` and use the new tab. Pick **Чат** (Chat) or **Агент** (Agent) beside the model for the next message. Chat answers in text even if you ask it to create a file. **Перенести в Агент** copies a supported request into the composer for review. Send it when ready. Each branch remembers your choice in this tab. A new chat, fork or page reload starts in Chat.

The local Agent also handles ordinary conversation. In a Rust-backed web session, ask “How does networking work here?” with `~/git/my-app` on a separate line. Follow up with “Where is the retry interval set?” or switch topics. The model can choose to inspect that project, explain an attached agent file on the full host, or just answer. A tool badge appears only for an actual operation. Use Chat to keep tools off.

Queued questions keep the mode and settings selected when you added them. An edit can depend on the file created by a previous task. If the task fails or needs clarification, the remaining questions in that branch pause. If a connection drops during an action, check the file and history before proceeding. Keep this tab open. Completed actions have a lightning bolt on the map and 3D tree. See the [architecture and protocol](docs/evolution/kepos-modes.md).

In **Agent**, ask “Write a Python countdown program” or “Create a timer in ~/Desktop/timer.py”. Kepos can act immediately. The model selects an action and generates the file privately. The chat shows progress and a short result. For a text example, switch to **Chat** and ask “Show me the code for a timer”. For a manual review use **＋** or **В файл** on an earlier code block.

- With no path, look in `conversations/files/<chat>/<branch>/`. Click the name above the composer and choose **Показать папку**. A new program gets a free name such as `main.py` or `main-2.py`.
- A path in your message can create a new file under your home directory. Specify an existing, non-hidden folder without symlinks. Library and AppData are excluded. Existing names are never replaced on creation.
- Try “Add a pause button”, “Run it” or “Покажи файлы этой ветки”. Automatic edits and launch checks apply only to unchanged files made by the agent or explicitly connected for repair in this branch during this server session. **×** disconnects the current file. One UTF-8 file up to 16,384 characters per operation. Files survive chat deletion and stay out of tree exports.

For example, ask “Write a Python terminal Snake game in ~/snake-hi.py” and then “Add a pause key on P”. Click **Копировать** next to **Запуск в терминале** to copy `python3 ~/snake-hi.py`. Review the file before running it in your own terminal. A manual launch uses your account's permissions. Python and JavaScript commands use the actual saved location, including any new suffix.

To report a crash in Agent mode, paste a single Python traceback and add a separate line such as “Fix this and add a pause key”. The agent receives the exception, relevant frames and request together. A log alone grants no edit. For a home script after a restart, select **Подключить файл** on the latest unresolved reply and choose the exact file on the host. Review the restored draft and send it. This grants read, edit and isolated check access to the selected file for this branch and server session. Linux needs Zenity for this dialog.

If a new file fails validation, immediately ask “Try again” or describe the change in the same branch. “Try again without running” revokes the launch check for the retry. A previous no-run instruction stays in effect even if you just say “Try again”. A retry still requires a free filename. In `make kepos`, a request to run a program without a filename or current attachment prompts for the target before using the model. After a server restart, click **Вернуть запрос в поле ввода** under the failure to review and resend the original request. The button never submits automatically.

**Small model windows.** In `make kepos`, the agent first removes old exchanges from the current prompt. If space is still tight, it can narrow a code view around a search hit or error line, or shorten a continuation summary. The draft stays intact. If the task and smallest view still leave too little room for a reply, the agent stops without writing the file. The 16,384 UTF-16 unit file limit still applies.

Python checks on macOS get a private 100×32 terminal for `curses` and `termios`. A recognized terminal game must produce visible output and remain open until the timer expires. This check does not play the game or read the owner's keyboard.

On macOS, Python (.py, Xcode Command Line Tools or Xcode) and JavaScript (.js, .mjs, Node) get a brief launch check in a temporary read-only sandbox. The runner blocks network access and subprocesses. It stops after two seconds by default. First output from a long-running program confirms startup only. When creation or editing exhausts all attempts, the target stays untouched. “Run it” checks without editing. Say “without running” to skip execution. Other file types are saved without running. If isolation is unavailable, Kepos reports it, saves a new file without running it and declines an edit that required a check.

For new Python terminal games, `make kepos` on macOS additionally sends `d` and `q` to an isolated terminal. The test looks for a changed screen after the first key and a normal exit after the second. It cannot verify all controls or game rules. Use “without running” to skip it.

**Settings → Agent (Настройки → Агент).** Choose a single attempt or retries until a check passes. The repair limit counts extra drafts. Choose 1–5 repairs and 1, 2, 3 or 5 seconds per launch check. One repair and two seconds are the defaults. For example, three repairs allow at most four drafts. The first passing check, cancellation, exhausted token budget or the five-minute request deadline stops the loop. These preferences stay in this browser and apply when submitting the next request.

No arbitrary shell commands or package installations are available. Temporary, guest and static web sessions have no file tools. Remote access is limited to the opt-in personal Ekza branch agent. See the [action workflow](tools/qwen-runner/web/README.md#owner-file-actions).

**Check a result before saving.** On macOS, use `make kepos`, choose Agent and send both lines as one message.

```text
Create demo.py that prints the sum of 20 and 22
Expected output: 42
```

For one noninteractive Python or JavaScript file, Kepos checks for a successful exit and compares stdout with the given line. It ignores one final newline. Wrong results use the configured repair limit. An unavailable check leaves the file unchanged. Use `Run demo.py` as the first line to check an existing file without editing it. This checks only the example you give.

### Run local tasks

Open **Задачи** in the header of the primary `make kepos` window. It uses the current draft and selected model.

- In **Задачи**, edit, swap adjacent waiting jobs of the same status, or remove a job before it starts. Editing does not stop the background worker. Stale changes are rejected and file dependencies keep their original order.
- **Фоновая очередь → Выполнить в фоне** submits a Chat question or single-file Agent task to the host. Once the job appears, you can close the tab. Keep the computer awake and the server running. Reopen **Задачи** to see progress, cancel work or jump to the saved answer. Ordinary Enter and the shortcut queue still belong to the tab.
- While a file task is pending, queue its follow-ups on the same branch. An unnamed edit inherits its source name, so a later request to run that file waits for the edit. Click **Файл из задачи** to inspect the exact source task. A pinned target retains its version.
- The local SQLite journal holds up to 64 background jobs for seven days, including prompts and status. Answers stay in history. After a server restart, review paused jobs before resuming them. Check history and disk if an interrupted action has no confirmed receipt. Permissions to edit files are session-bound.
- **Несколько файлов** requires Agent mode. Supply 2–6 filenames or ask for a proposed list. Review the scope, select **Подготовить изменения**, expand the previews and select **Подтвердить запись** to publish. The review stays in this tab and expires in ten minutes. The staged set receives static checks without running generated code. Only flat files in the current branch folder are supported. With `make kepos`, if a repair reproduces an entire previously rejected set, Kepos stops early and reports the original check failure. A file can return to an earlier version if its neighbors changed.
- A new folder publishes as a unit. Existing folders update file by file. After a partial write, compare each file against the original and expected versions in **Задачи**. Recovery never overwrites external changes or grants edit rights. There is no automatic rollback.
- Each agent task has a shared limit of 12 model calls, 32,768 generated tokens and five minutes across files, continuations and repairs. Expand **Ход работы** for task totals. Per-call context remains separate. Estimated counts use ≈.

### Follow a local reply

**Контекст** above the timer shows input plus output as a share of the current inference window. Expand it for the separate output budget. ≈ marks an estimate until both provider counts arrive. Each call starts a new reading.

With **До успешной проверки**, a file draft cut off by the response budget can span up to four calls per attempt. A fresh worker on the selected model receives the request, an outline, recent complete lines and any original edit input. Kepos checks the assembled file. A missing complete line, a stalled continuation or an oversized task can still stop generation. Single attempts and ordinary chat replies keep their existing limits.

Local chat starts in **Сразу** even for long answers. Open the model menu and choose **Обдумать** to request reasoning on a compatible model. Expand **Thinking…** above the timer to see the model’s separate reasoning stream. Reasoning shares the output budget with the answer. A budget below 1,024 tokens or reloading the tab resets the choice to **Сразу**. Raising the budget does not switch reasoning back on. Each queued message keeps its own selection.

For file tasks, expand **Ход работы** to see the current step and a live count of generated characters per draft, including JSON formatting. When **Настройки → Агент → Краткий план агента** is enabled and the budget allows, the model can provide a short plan for creation and edits. Open the file itself to inspect the code.

The tab retains the latest 64 sets of details across navigation until reload. Chat history, tree exports, future prompts and **Copy answer** use the answer alone.

## Kepos on a Linux desktop

Run `make kepos` from the checkout in a graphical session with Bash, Rust 1.88+, Cargo, a C compiler, Node.js 22.13+, npm and `xdg-open`. The first build needs the npm packages. Kepos opens a private tab on `127.0.0.1:8788`. Repeat `make kepos` or press Enter in the original terminal to open another tab on the same server. Use Ctrl+C in the original terminal before switching launch profiles or updating the running version. The owner session key stays out of terminal output.

Start your local model server on loopback, or put a text GGUF in `~/.local/share/kepos/models/` and select it in Kepos. The built-in launcher looks for a recent `llama-server` in `~/.local/bin`, `/usr/local/bin` and `/usr/bin`. An independently started server on port 8080 manages its own memory and threads.

New local histories use `~/.local/share/kepos/conversations/kepos.sqlite`. If `~/Library/Application Support/QwenRunner/conversations` already exists, Kepos keeps using it in place. History stays on this computer. Run `make power` to check which sensors are readable without root.

## Ekza GPU

Choose your computer on [Kepos](https://kepos.ekza.io/), then click the model name below the composer. The menu shows which approved models are available on that host and whether the selected model is loaded. A first request may need to load it. The current tab remembers the choice per computer. Temporary chat has its own selector. [Configure a personal host](tools/qwen-runner/web/README.md#personal-models).

Use `make kepos-android-ekza` for the [Android app](mobile/README.md#android-через-ekza) or `make kepos-android-ekza-install` for a phone connected over USB. Android Ekza 1.7 bundles the React interface from this checkout in the APK. Rebuild and install to update it. Sign-in, chat history and inference still require a network connection. Open **Войти через Ekza**, sign in and choose your online personal host. Keep it awake with Ollama and its Ekza service running. The app uses the host's voice input when available. On Android 12+ with a supported offline recognizer and Russian language pack, a fallback microphone fills the regular chat draft on the phone.

For [Agent mode on a phone](mobile/README.md#агент-с-телефона), enable `--branch-agent` on a compatible personal Ekza host. Select **Агент** in a saved conversation to create, edit, list or check files in that branch on the named computer. The flag is off by default and grants this access to the paired owner account across devices. The remote interface has no shell, arbitrary file picker or background task queue.

On mobile, Kepos checks your Ekza session and returns to your last online personal computer and place in the conversation. Choose **К моим компьютерам** to switch. Use the expand icon for reading without the composer, then **К чату** to write. Drag the selection toolbar by its four-arrow handle. Double-tap the handle to reset its position.

Use **+** in a regular owner chat with Ollama to attach one image, a PDF up to 4 MiB or a short UTF-8 document. Images and scans need a vision model. The personal host needs attachment support and Poppler to render up to three selected PDF pages. Only the current message includes the file. Chat history retains the question, filename and reply. [Attachment details](mobile/README.md#фото-pdf-и-текст).

Open [Kepos](https://kepos.ekza.io/), sign in with Ekza and select an online computer enrolled for your account. The personal host keeps the conversation library on that computer. Use the temporary chat to exclude a conversation from its history. This mode does not require Tailscale or SSH on the phone. The following instructions cover the separate Tailscale option.

Use Kepos from a phone with a personal Linux host. Put both devices on the same personal Tailscale account with MagicDNS. On the host use Node.js 22.13+ and a loopback Ollama instance with cloud access disabled. Install the Ekza build of `gemma4:26b-a4b-it-q4_K_M`. Build this checkout with `make kepos-build` and download [ekza-gpu.mjs](https://space.ekza.io/ekza-gpu.mjs) from [Ekza Space](https://space.ekza.io/space/1#compute-guide).

```sh
node ekza-gpu.mjs /absolute/path/to/Kepos 11434
```

Keep it running. In another terminal run `node ekza-gpu.mjs --code`. Open the printed address in the phone browser and enter the one-time code within five minutes. The host uses HTTP inside Tailscale on port 8787. Never expose it publicly. Stop the process to revoke access. Sessions last up to twelve hours. Use a trusted checkout since the host loads the adapter as local code.

Paired devices can edit the whole personal library at `~/.local/share/ekza-kepos/history`. Use temporary chat for questions you want excluded from the library. Private inference stays on this host and earns no community credit. There is no model management over this connection.

## Kepos · local chat on macOS

Double-click [Kepos.command](Kepos.command) in Finder or run `make kepos` from the checkout.
Stop older servers first. The initial launch migrates conversations and projects to `~/Library/Application Support/QwenRunner/conversations/kepos.sqlite`. Legacy JSON files remain as a private snapshot, including after deletion from the active database. Open **Поиск по сообщениям** to search questions and answers and jump to a matching turn. See [storage and migration](tools/qwen-runner/web/README.md#data-and-limits).

The earlier `make chat` command opens the same app with your existing conversations,
notes and preferences. Use `make math` for interactive graphs or `make plasma` for the agent dashboard. Keep the terminal open and press
Ctrl+C to stop the chat server. Use `make models` for available models and
`make memory` for loaded ones. Open **Память** to unload a model. Select text in a
message to make a private note or ask a follow-up in a new branch.
Use **Основная беседа** above the input to continue the original topic, or select
a branch to resume it. You can switch during a reply. Questions for another
branch wait for the model, and each branch keeps its own draft in this tab.
Kepos sends the question immediately and suggests a short title automatically.

**Inspect a project.** Choose **Агент** in a local Rust-backed web session and send `Review project ~/git/my-app`. The folder must be under your home directory and contain a supported project manifest or a .git directory. To check access first, ask `Can you see project ~/git/my-app?`. Follow up with `Review project` in the same branch. The binding expires on restart. The scanner samples paths and excerpts, skips hidden entries, symbolic links and common build folders, and never executes project code. Only inspect projects suitable for your local model. Filtering cannot catch every secret. Your prompt and the response remain in history.

**Search one public website.** In the local web Agent, send `/site https://example.org/ Find the opening hours` with the actual address and question, or `Find opening hours on https://example.org/`. The Rust host reads up to five UTF-8 HTML pages on one host. It follows links up to two levels deep, prefers matches in link text and paths, and stops after 15 seconds. The selected model gets the question and excerpts. The list below the answer links to the pages read. Check the cited passages there. Each search needs its own URL. Use a public HTTP(S) URL with no credentials, query string or custom port. The site sees requests from your computer and the URLs remain in chat history. No login, JavaScript, form submission, local network or general web search.

**Download one file in the local web Agent.** With no editor file selected, try `Find and download RFC 4180 in TXT format from https://www.rfc-editor.org/info/rfc4180/`. To use a direct link, send `/download https://www.rfc-editor.org/rfc/rfc4180.txt`. A successful turn shows the source URL, local path, size, SHA-256 and a button to reveal `~/Downloads/Kepos`. Existing files are never replaced. Supported file extensions are TXT, CSV, JSON, PDF, PNG, JPG, JPEG and WebP, up to 10 MiB each. Use public HTTPS links on a single host without query strings, login or JavaScript. Check the source before opening any download. The [download tool](tools/kepos-core/src/store/native/generation/site/download.rs) runs only in the foreground on the local owner host. Remote and background jobs cannot save website files.

**Check a TypeScript SDK on macOS.** In the local web Agent, use a trusted project with Node 24+, TypeScript and Mocha already installed in `node_modules`, a `tests/` folder and a self-contained `sdk/index.ts` or `src/index.ts`. Send `/test Check rounding ~/git/my-app` or, after inspecting it, `Write a test for rounding and run it`. The model proposes inputs and an expected result for one exported synchronous function. Kepos checks types with `tsc --noEmit` and runs just that test in a private copy without network access or package scripts. This runs the project's own tools and SDK. It does not validate the entire project. Review the result and send `/save-test` as the very next Agent message in this branch to create `tests/kepos-sdk.test.ts` (numbered if occupied). Switching branches, changing the source or restarting can require a new check.

**If sending is interrupted.** Your question appears in the feed while Kepos checks the model. On failure it returns to the composer if the field is empty. If you already started another message, both texts stay visible. The local owner UI keeps a temporary text copy of the active request in the tab's session storage until the server confirms the save. Reload the same tab and open the same branch to recover the text. Check the history and reattach any files before sending again. Kepos never retries an interrupted action automatically. Temporary chats, remote clients and questions still waiting in the queue have no such backup.

**Queue follow-ups.** While an answer streams, type the next question and press **Ctrl+Tab**. If the browser switches tabs, use **Ctrl+Enter**, **⌘Enter** on Mac or the list-plus button beside Stop. Repeat for each question. Expand **В очереди** to edit, reorder or remove waiting questions. Save with Ctrl+Enter or ⌘Enter and cancel with Esc. If a question reaches the front while you are editing it, finish editing and resume the queue. Each request starts after the previous answer is saved, with the current context of its own branch. If you stop the answer or the stream fails, click **Продолжить очередь** to continue with the remaining questions. Keep this tab open and the computer awake. Reloading or closing the tab discards unsent questions.

**Remove a question and its answer.** In the conversation map or 3D tree, select a question and click the trash icon beside the branch name in the details panel. In the chat, use the trash icon beside **Ветка** on the original question. Review the confirmation before deleting. This also removes its annotations, insights and extracted ideas. Later answers stay unchanged, including any quotations. A fork point is protected while a branch depends on it. Removing a fork’s last local question keeps the fork open. Removing the only pair in a conversation requires confirming **Удалить беседу**. Files, earlier exports and backups are unaffected.

Open **Карта** to follow all saved questions and parallel branches. Select a card to preview an answer or start a branch. Double-click to jump to the question. Switch to **Дерево 3D** to rotate the conversation and replay its growth. Switch between **Линии** (questions on continuous lines with separate idea leaves) and **Крона** (the original spreading crown with questions on shoots). Both use the same saved forks. In the history and the path above the composer, new forks appear under the branch you were reading. The graph and the model context still follow the quoted message.

**Walk through the garden.** In web Kepos, choose **Сад → Прогулка**. The night landscape follows the active filters. Use the wheel, arrow keys, a swipe or the timeline to travel. Click a tree, then hover or tap a leaf to read a question and an answer excerpt. **Открыть в чате** opens the original branch at that question. Use the pause button for instant text, `Esc` to step back and `F` for browser fullscreen where supported. Reading leaves uses saved data without running a model.

**Find conversations by project or start date.** The history shows every chat once, newest start first, grouped by local day. The time under each title is the start or import time. An ≈ marks a date estimated from a legacy file. Drag a conversation onto a project or use **… → Метка проекта…** to label the whole tree. Click the label to filter and **Все чаты** to return to the full timeline. Removing a project keeps its chats.

**Move a tree between apps.** In the sidebar, open **…** next to the conversation you want to share. **Импорт и экспорт дерева** saves all branches, questions, answers, titles and quotes as plain JSON. Check for personal content before sharing. The default v1 file works in older clients. Enable **Включить тезисы, темы и вид дерева** for a [v2 snapshot](tools/qwen-runner/tree/example-v2.tree.json) with cited ideas, topic groups and the author's tree layout. Personal notes, connection settings and model IDs stay local. Preview the file and import a separate conversation. With `make kepos-web` you can open the [sample file](tools/qwen-runner/tree/example.tree.json) before connecting a model. Use `make kepos-tree` to build the [standalone tree and visualization API](tools/qwen-runner/tree/README.md). See the [JSON Schema](tools/qwen-runner/tree/tree.schema.json) and [custom renderer](tools/qwen-runner/tree/examples/render.mjs).

**Mark a breakthrough.** Select a passage, open the arrow beside **Мысль** and choose the last star. You can also star a **Заметка** or a reply. Click the gold dot beside a question to revisit the passage. Repeated clicks move between insights in the same exchange. The **★ С инсайтами** filter works in history and both gardens. See [private insights](tools/qwen-runner/README.md#private-insights).

Select text and choose **Мысль** to highlight a quote and save it as a colored circle on the tree. Use the adjacent arrow to choose a color or recolor the same selection. **Заметка** adds a comment, shown as an amber square. Hollow circles mark ideas extracted by the model. **Карта → Извлечь тезисы** asks the selected model for up to three cited ideas per answer. Hover to preview, click to pin, then use **К источнику** to jump to the quote or **Углубиться** to fork. See the [Kepos guide](tools/qwen-runner/README.md) for limits and privacy. Run `make help` for all targets.
Building the interface from source requires Node.js 22.13+ and npm. First launch builds the three
React and TypeScript pages using the lockfile and an npm cache. Later launches
reuse the local build. Search by chat or branch title and use the question map
to jump beyond the 24 initially rendered pairs. See the [Kepos architecture
and checks](tools/qwen-runner/web/README.md). Plasma also needs
Rust with Cargo and Python 3.9+. See the [Russian quick start](README.ru.md).

For an experimental CPU-only run of Gemma 4 26B-A4B IT, see the
[standalone AirLLM launcher](tools/air-runner/README.md). Run `make airllm-selftest`
or `.\airllm.cmd selftest` on Windows before downloading the model. The launcher
uses a separate Web instance and requires no changes to the main Python environment.

In the Mac owner chat and the AirLLM web launcher, use the lightning icon to set a [power profile](tools/power/README.md). Expand the line below a reply for its estimated energy, timing and available CPU readings. Run `make power` to check sensors without starting a model.

To use your own history and model controls from another computer, connect both
devices to Tailscale as the same user and run `make kepos-remote` on the home
Mac. Open the printed URL and enter the code from the terminal. Keep the lid
open and the terminal running. Ctrl+C ends the session. See [personal remote access](tools/qwen-runner/README.md#personal-remote-access).

For a two-hour trial without a VPN or domain, run
`make kepos-quick KEPOS_EMAIL=owner@example.com` with your own email.
Open the temporary HTTPS link in a browser or [Android Quick](mobile/README.md).
Confirm the email PIN and enter the separate Kepos code from the Mac.
Cloudflare processes the traffic. For a permanent hostname, configure
[Cloudflare Access and a named tunnel](tools/qwen-runner/CLOUDFLARE.md).
Run `make kepos-public-setup` once, then `make kepos-public`. Cloudflare
terminates HTTPS and can process chat traffic. Protect the entire hostname
with an owner-only Access policy and MFA before creating the DNS route.

Build the [Android and iPhone apps](mobile/README.md) on the home Mac with
`make kepos-android-install` or `make kepos-iphone`. The app uses that same
remote server. Use the dashed chat icon at the top right to open **Чат без истории**.
Choose a model in the dialog and close it to discard the conversation, or choose
**Сохранить в историю** to continue it as a new saved chat. Tailscale still checks the owner's identity.

Use **Гостевой доступ** or `make guest` for a separate 30-minute chat on a
trusted LAN. In the portable build run `./kepos --guest`. The one-use link
(also a QR code on macOS) grants access to one model. The guest
has no access to owner data or controls. Local HTTP traffic is unencrypted.
See [guest access](tools/qwen-runner/README.md#guest-access).

An existing chat server keeps its original interface in memory. After updating,
run `make kepos` and switch to the new tab. Copy unsent drafts before closing the old tab.

## Kepos Arcade · where it started

Kepos began as Vibe Reactor Console, a coding simulator with an ASCII reactor.
The original console lives on as **Kepos Arcade**. Try the classic simulator,
connect your own signals, or play a game. The default session uses **DEMO** data.
Live sources, commands and recording require explicit actions. The display
distinguishes **DEMO**, **LIVE** and **REPLAY** and shows missing readings as `--`.

[![The original ASCII reactor](docs/screenshots/reactor.gif)](docs/screenshots/reactor.png)

Python 3.9+ · macOS / Linux · Python standard library

```bash
git clone https://github.com/wotori/Kepos.git
cd Kepos
python3 dev_console.py
```

Run in an interactive terminal. A window of **120×36** or larger exposes the
extra panels; the layout adapts down to **48×16**. Your terminal's background is
preserved by default, including black and transparency settings.

Try the reactor, your own source code, or a game:

```bash
python3 dev_console.py --animation reactor --background black
python3 dev_console.py --project-root /path/to/project --animation reactor
python3 dev_console.py --screen arcade
```

The reactor is available through **G → PLASMA REACTOR → Enter**.
Press **Y** to make the visual fullscreen; **Esc** restores the layout.

Try the native GPU workspace with `cargo run --locked -p plasma-reactor -- --mock-events`. As the panel types source code, each demo message lights up a moving particle in pale yellow. A smaller spark circles it as it follows the field. Add `--listen 8765` to receive local API events too. [API and Apple Mail integration](experiments/plasma-reactor/README.md) · [Watch the particle streams](docs/screenshots/plasma-api-tracers.mp4)

For a different mood, open the ASCII anime pianist at full size:

```bash
python3 dev_console.py --animation pianist --fullscreen visual
```

[![ASCII anime pianist in fullscreen](docs/screenshots/pianist.gif)](docs/screenshots/pianist.png)

Optionally install the command in a virtual environment:

```bash
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -e .
kepos-arcade --animation reactor
```

`vibe-reactor-console`, `python3 -m devos`, `devos` and `dev_show.py` remain compatible entry points.
The internal Python package and existing settings directory are still named `devos`.

## Eight screens, one slightly excessive console

| Key | Screen | What it does |
| --- | --- | --- |
| **1** | Cockpit | Source or a real terminal beside graphics, events and math |
| **2** | Visual Lab | Bind a signal to a visual parameter; inspect its age and quality |
| **3** | Agent Arena | Demo, two interactive CLIs, or explicit bounded agent missions |
| **4** | Site Observatory | Aggregate audience metrics and a page constellation |
| **5** | Body Signal | BPM/RR data and an artistic pulse; not an ECG |
| **6** | Ekza Atlas | Asset protocol examples, or a real Git tree with source and diff |
| **7** | Replay Studio | Recorded events, bookmarks, seeking and Arena reconstruction |
| **8** | Arcade | Snake, falling blocks and an original ASCII platformer |

**P** or **/** opens command search. **?** opens help.
**O / Shift+O** selects a panel; **Z** zooms it.
Screens share visual preferences, and switching screens keeps child processes alive.

## Graphics with a terminal-sized ego

Choose from **13 visuals** using **G**:

- Plasma Reactor, Gravity Well, Torus Knot and Twin Core.
- Packet Garden, Voxel Tide and Asset Orrery.
- T-pose Avatar, Solid Cube, Asset Sphere and a mathematically projected 4D Tesseract.
- Ekza Asset Flow: identity → revision → rendition → approval → verification → consumer.
- Anime Pianist: a large procedural ASCII portrait that blinks, sways and plays a
  synthetic melody on a keyboard spanning the whole terminal. **P → Anime pianist**
  or `--animation pianist --fullscreen visual` opens it immersively. There is no audio;
  a `pulse_bpm` binding changes the tempo.

Source scenes and graphics are independent. **Tab** chooses a scene: Ekza,
Bare Metal (C and x86-64 assembly), Dev Lab, or Hyperspace. In either picker,
**← / →** switches between the content list and shared options.

**Math Scope** has eight animated functions: harmonic interference, a moving
parabola, Lissajous curves, Fourier synthesis, a travelling wave packet, a polar
rose, an Archimedean spiral and epicycles. **F** changes the function;
**W** toggles the panel; **X** makes it fullscreen.

[![Animated mathematical functions](docs/screenshots/math-scope.gif)](docs/screenshots/math-scope.png)

```bash
python3 dev_console.py --mode bare-metal --animation reactor
python3 dev_console.py --animation sphere --fps 120 --auto-cycle 15
python3 dev_console.py --scope-mode parabola --scope-auto-cycle 15
```

**A** cycles the main visual automatically. Math has its own auto-cycle setting.
**T** changes the palette; **B** switches between the native terminal background
and forced black. In 256-color terminals, forced black uses color 16 (`#000000`).
The frame cap is **60 FPS** by default, adjustable from 10 to 120; actual throughput
depends on your terminal and window size.

## Source from your own project

Press **U**, enter a project folder and confirm. **N** chooses another random
source file; **R** rereads the current file. The SOURCE panel types real excerpts
with file paths and real line numbers. Displaying code never executes it.

Scanning and reading run in a bounded background worker. Hidden files, binary
files, symlinks, common secret filenames, and build/dependency directories are
skipped. Filename filtering cannot detect secrets inside an ordinary source file;
choose the folder with your intended audience in mind.

Without a selected project, scenes show bundled snippets, or matching local
Ekza files if available. Provenance is visible: **PROJECT**, **LOCAL** or
**SNAPSHOT**. The built-in Ekza protocol animation explains avatar/asset contracts;
its example IDs, revisions and hashes are **DEMO**, not results from a live catalog.
See [source provenance](docs/ekza-sources.md).

Preferences save automatically to `$XDG_CONFIG_HOME/devos/settings.json`
(normally `~/.config/devos/settings.json`): visual, background, palette, speed,
FPS, math, bindings, selected screen and project folder. **S** saves immediately.
Use `--no-config` for a session that neither reads nor writes preferences.
Precedence is **saved settings → preset → explicit CLI arguments**.

```bash
python3 dev_console.py --list-presets
python3 dev_console.py --preset showcase
```

A preset deliberately reapplies its composition. To resume your saved reactor
selection next time, launch without `--preset showcase`.

## Real terminals and two agents

Install **tmux** separately to enable embedded terminals. The rest of the app
works without it. You can run a shell, Codex, Claude or another installed CLI:

```bash
python3 dev_console.py --terminal --animation reactor
python3 dev_console.py --command codex --cwd /path/to/project
python3 dev_console.py --screen arena --agents watch \
  --command codex --right-command claude
```

![A real Codex terminal alongside the reactor](docs/screenshots/terminal-codex.png)

- **F2 / Ctrl+]** transfers keyboard ownership between the dashboard and terminal.
- **F3** switches source/terminal display without terminating the child program.
- **F4** focuses the other terminal slot. Both appear side by side at **160×36** or larger.
- In a focused terminal, ordinary keys go to its program; **Ctrl+C** interrupts it.

The embedded terminals use a private temporary tmux server. Existing tmux sessions
and configuration are left alone. Terminal snapshots update independently of the
visual frame cap. Mouse input, terminal image protocols and OSC clipboard/links
are not forwarded; some emoji widths may differ from a native terminal.

**Watch** mode is human-driven: it does not automatically exchange prompts.
**Relay** and **Mission** modes support explicit public handoffs and finite task
graphs with handoff/time limits, separate working folders and local check results.
They require installed compatible CLIs, your own model access and an explicit
`--mission`. **!** stops a managed mission from the dashboard.
See [Agent Arena](docs/agent-arena.md) for scenarios and limits.

For a model-free preview:

```bash
python3 dev_console.py --preset duet
```

## Watch a local Qwen agent

For the **native GPU window**, open **Qwen-Plasma.command** on macOS or run
`cargo run --locked -p plasma-reactor -- --qwen`. The reactor follows the local
worker directly. Each new step lights up a tracer. See [controls and privacy](experiments/plasma-reactor/README.md#watch-qwenrunner).

Click **Имитатор** (1) to watch the original code animation or **Агент** (2)
to return to Qwen. Switching views leaves running and paused jobs alone.

In Plasma on macOS, **Kepos** (T) opens a private, local conversation in your browser.
Choose a local model above the messages. You can switch mid-conversation, stop generation
or reopen a thread. **Проект** (P) creates one new file in a location you choose.
The task and project forms also support installed Ollama models.

In the macOS Plasma window click **Задание** (N) for a new task. The native
sheet opens separately. Create a draft, select it and press **Старт** to run.
**Стоп** pauses the current agent and **Идея** (H) offers a private suggestion.

Open **Qwen.command** on macOS or run `python3 dev_console.py --no-config --qwen`
to attach to QwenRunner in **3 · Agent Arena**. Add a task path after `--qwen`
to follow another job. The viewer shows the real step, browser activity, file
count, review state and recent actions. **Enter** shows or hides the agent's
Chrome window. Closing the console leaves the worker running.

**Run-Qwen.command** explicitly starts or resumes the default job and opens
the viewer. The optional worker needs a local model and Node.js. The dashboard
itself remains Python-only. [Setup, privacy and native GPU pulses](tools/qwen-runner/README.md).

## Bring your own signals

Generic adapters accept aggregate JSON files, an HTTP(S) endpoint, JSONL files
or a FIFO. Heart-rate input uses a separate local JSON bridge. These adapters do
not install analytics on your website or connect a wearable by themselves.

```bash
# Fixed fixtures that demonstrate the input contract, not real measurements.
python3 dev_console.py --screen site --source-file examples/site.json
python3 dev_console.py --screen body --binding pulse --heart-file examples/heart.json

# Your own aggregate endpoint; missing live data stays unavailable.
python3 dev_console.py --screen site --data-mode live \
  --source-url https://your-site.example/api/metrics

# Real repository data; D toggles the Git view in Atlas.
python3 dev_console.py --screen atlas --git-root /path/to/project
```

Bindings can drive energy, particle count and other visual parameters from
online/pulse/tests/queue signals. **V** cycles a binding; **L** edits its range,
linear/log mapping, smoothing and missing-data behavior. Smoothing affects the
picture; the displayed measurement, age and quality remain explicit.

A local check is configured with `--task 'your command'` and only starts through
**P → Task / run configured check**. Its actual exit code, revision and output
are available in the result inspector.

See [input schemas, freshness and examples](docs/data-sources.md).

## Record, replay and share a composition

```bash
python3 dev_console.py --record /tmp/reactor-session.jsonl
python3 dev_console.py --replay /tmp/reactor-session.jsonl
```

Replay is isolated from live actions: recorded events never launch commands.
**Space** plays/pauses, **[ / ]** seeks, **M** adds a bookmark during recording,
and **, / .** changes replay speed. The command palette exposes Arena
reconstruction, public mission reports and scene capsule export. Capsules contain
portable preferences, not commands, credentials or local project paths.

Recordings exclude personal pulse, terminal text and prompts by default;
`--record-pulse` explicitly includes pulse data. **Stream View** hides terminal
text, paths, personal signals and agent messages for display; recording has its
own separate rules. See [the workbench guide](docs/workbench.md).

## Build breaks deserve an arcade

![Arcade lobby](docs/screenshots/arcade.png)

Press **8**, choose with **arrows / J / K / Tab**, press **Enter** to open a game,
and **Enter** again to start. Search **/ → Arcade** also works.

| Game | Controls and features |
| --- | --- |
| **Snake** | Arrows/WASD; food, growth, collisions and increasing speed |
| **Falling Blocks** | ←/→ move, ↑ rotates, ↓ soft drop, Space hard drop; seven-piece bag, ghost, next preview and line clears |
| **Byte Runner** | ←/→ move; ↑/W/Space jumps; coins, enemies, springs, checkpoints and a finish flag |

**P** pauses, **Enter** resumes, **R** restarts. **Esc** returns to the game lobby;
another Esc returns to Cockpit. **/** opens command search while playing.
Each game keeps its round in memory when switching screens, but does not restore
it after application restart or include it in Replay. Hidden games and menus
pause the game clock; terminals and work tasks continue independently.
Byte Runner is an original ASCII platformer with its own Byte Valley level.

Screenshots: [Snake](docs/screenshots/arcade-snake.png) ·
[Falling Blocks](docs/screenshots/arcade-blocks.png) ·
[Byte Runner](docs/screenshots/arcade-runner.png).

## Everyday keys

These apply when the dashboard owns the keyboard. Games have their own controls.

| Key | Action |
| --- | --- |
| **1–8** | Switch screen |
| **Tab / G** | Scene picker / visual picker |
| **P / /** | Command search |
| **?** | Help |
| **Space** | Pause/resume visuals |
| **+ / −** | Speed: 0.25×–8× |
| **T / B / A** | Palette / background / visual auto-cycle |
| **F / W / X / Y** | Next math function / math panel / fullscreen math / fullscreen visual |
| `--fullscreen visual\|scope` | Start in an immersive view; temporary, never saved |
| **U / N / R** | Project folder / next source / reread source |
| **O / Shift+O / Z** | Next panel / previous panel / zoom |
| **F2 / Ctrl+] / F3 / F4** | Terminal focus / focus / source display / other terminal |
| **Q / Ctrl+C** | Open exit confirmation |

Exit confirmation defaults to **Stay**. **Enter / N / Esc** returns to work;
**Y**, or selecting **Exit** and pressing Enter, closes the application and its
embedded terminals. Repeated Q does not confirm. Fullscreen exits with the same
key, **Esc** or **Z**. An explicit `--duration` exits on its timer without a dialog.
On some Macs, use **Fn** with function keys.

## Development and deeper documentation

```bash
python3 -m unittest discover -s tests -v
```

Tests cover pure simulation, geometry, rendering bounds, persistence, source
workers, data freshness, game engines, replay and real terminal behavior when
tmux is available. Agent tests use local fake processes, not paid model calls.
Windows without curses is unsupported. Terminal processes, managed coordinator
state and game rounds are not restored after restart.

The runtime separates scene state, pure rendering, bounded worker snapshots and
explicit actions. The `devos/games/` registry holds independent game engines;
`screen_registry.py` defines screens and their shared UI/terminal layout contract.
Detailed documentation is currently mostly in Russian:

- [Implementation status](docs/implementation.md) and [changelog](CHANGELOG.md).
- [Workbench, bindings and replay](docs/workbench.md).
- [Data adapters and schemas](docs/data-sources.md).
- [Agent Arena](docs/agent-arena.md).
- [Ekza source provenance](docs/ekza-sources.md).
- [Evolution specification](docs/evolution/README.md).
- [Full Russian README](README.ru.md).

Repository rules for contributors and coding agents:
[AGENTS.md](AGENTS.md) and [development workflow](.agents/skills/devos-workflow/SKILL.md).
