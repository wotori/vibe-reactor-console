# QwenRunner and Agent Arena

QwenRunner is an optional local worker. The Python dashboard runs without Node,
a model or a browser. Opening the viewer does not launch a task. From the repo
root, attach to the default task with **Qwen.command** on macOS or use the CLI.

```sh
python3 dev_console.py --no-config --qwen
python3 dev_console.py --no-config --qwen /absolute/path/to/request.txt
```

For the standalone Rust GPU view open **Qwen-Plasma.command** or run
`cargo run --locked -p plasma-reactor -- --qwen`. It attaches directly to the
same local feed. [Plasma controls and status indicators](../../experiments/plasma-reactor/README.md#watch-qwenrunner).

## Run a job

Use Node.js 22+ with an installed local Ollama model selected via `--ollama` or a compatible Qwen model served by llama.cpp at
`http://127.0.0.1:8080`. The llama.cpp server must support `/health`, `/props`, `/tokenize`,
`/v1/models` and JSON-schema chat completions. Browser actions need Google Chrome
and an existing installation of playwright-core with WebSocket routing.
The worker tries Node resolution, then the optional local Codex runtime cache.
The task runner uses the existing browser tooling. Kepos has its own locked web build. The dialogs and double-click
launchers require an interactive macOS desktop.

**Run-Qwen.command** opens the dashboard and explicitly starts or resumes the
default task, `~/Desktop/task.txt`. A second launch does not take over a running
job. Start the server separately or set `QWEN_START_COMMAND` to an absolute path
to your trusted local launcher before using Start.command. The optional fallback
launcher is `~/Library/Application Support/QwenRunner/start.command`. The runner never
takes a launcher path from model output.

```sh
node tools/qwen-runner/run.mjs /absolute/path/to/request.txt
node tools/qwen-runner/run.mjs --offline /absolute/path/to/request.txt
node tools/qwen-runner/run.mjs --require-files /absolute/path/to/request.txt
node tools/qwen-runner/run.mjs --status /absolute/path/to/request.txt
node tools/qwen-runner/run.mjs --validate /absolute/path/to/request.txt
make kepos-test
```

To look for a specific file, give the worker a public landing page and describe the desired document and format. For example, put “Find and download the complete RFC 4180 plain text document under Formats on https://www.rfc-editor.org/info/rfc4180/” in the task file. For an installed Ollama model, use this sequence.

```sh
node tools/qwen-runner/run.mjs --ollama=gemma4:26b --require-files /absolute/path/to/request.txt
node tools/qwen-runner/run.mjs --validate /absolute/path/to/request.txt
node tools/qwen-runner/run.mjs --downloads /absolute/path/to/request.txt
```

Once the minimum number of files has been saved, the model sees the manifest and can check for missing items. The worker skips direct URLs already recorded in that task and checks the files on disk before marking it complete. The model's relative paths start in the task's private folder. Use **Файлы** in Plasma or `--downloads` on macOS to reveal that folder's downloads. The [local web Agent](../../README.md) has its own Rust download tool. Use `/download` there to save one supported file under `~/Downloads/Kepos`.

Ctrl+C in the **runner** pauses it. Restart with the same file to resume from
the last checkpoint. Chrome starts with a fresh profile after a restart. A new
task text or `--new` archives the previous result and starts over. Offline mode
persists on resume. Use `--new` to switch back to web browsing. A public search
query and URLs can be observed by the sites, so use offline mode for inputs
which must not leave your computer.

Open **Downloads.command** in the runner directory to inspect the default
job’s download folder. The Download action records an attempt. The Files
counter advances after local storage and, for lists, model acceptance.
A temporary connection failure, DNS failure or timeout can trigger up to three
retries with increasing delays. They belong to the same step. The runner never
retries an access denial or a failed certificate check automatically.

## Conversations

Run `make kepos` from the repository root for the local web interface. The
[Rust owner](../kepos-core/README.md) handles conversations, models, the agent,
the queue and SQLite. [Terminal](../../README.md#kepos-in-the-terminal)
and [mobile](../../mobile/README.md) clients use the same profile.
The [browser-only site](web/README.md#public-site) has separate storage.
The worker described above is independent of the conversation server.

See the [local guide](../../README.md#kepos-core-on-rust) for installation,
switching models and private access. Use [the web guide](web/README.md)
for the protocol, storage limits and authentication.
### Private insights

Use the star at the end of the **Мысль** palette to mark a passage without writing
a comment. You can also star a note or its reply while writing or from **Заметки**.
The notebook shows the date and time of the mark. Removing the star preserves
the original color and comment. The trash icon deletes the note and its nested
replies after confirmation. It leaves the conversation and other notes intact.

Click a gold dot on the question rail to jump to its quote. Click again for the
next insight in that exchange. A gold star marks the original turn in the map
and both tree layouts, even when a later fork inherits the quote. Use
**★ С инсайтами** with the history and garden filters. A gold point orbits each
marked tree when wind is enabled. Disable **Ветер** to keep it still.

Stars and timestamps are private note metadata. Prompts and shared tree documents
omit them. The desktop app persists them in SQLite. In Kepos Web, opt into
browser history for persistence across reloads.

### Exploring ideas

The path above the input and sidebar place a new fork under the branch open
when you select an inherited message. The map follows the original turn.
Deleting a branch removes its nested entries as shown in the sidebar. Older
files keep their original nesting.

Select text and click **Мысль** to save the quote as a private note.
Top-level notes appear as solid leaves. Hover along a branch to skim replies,
click a leaf to pin an idea, or use Shift + Left/Right at the selected turn.
**К источнику** opens the source message with a highlight when possible.
**Углубиться** starts a branch using the source quotation. The note body stays
private. Zoom in for labels or select a question on dense trees.

In the map, **Извлечь тезисы** processes one answer, a branch's own answers,
or all answers. Click **Начать** to run the selected model. It receives only
the first 8,000 characters of one saved answer at a time, plus instructions.
Up to three ideas with matching quotations are kept per answer. A matching
quote verifies text, not the interpretation. Empty results are cached too.
Stop or close the map to cancel. Completed answers are skipped on the next run.
Desktop auto mode is off by default. Opt in for new replies in this tab only.
It requires the same resident model, yields to foreground work and skips busy
periods. Extraction is disabled during guest sharing. Static Kepos Web only
runs manual extraction and loses its in-memory results on reload.

Hover the question rail on the right to preview and click to jump. A waiting
indicator gives way to a live cursor when the first text arrives. The chat
follows new lines while you are at the bottom. Scroll up or select text to
read a passage, then return to the bottom to resume following the reply. Use the swatches or the **Тема** menu below the history
tree to switch between OLED, classic green, graphite and light. The selection
persists across launches and applies to the graphs and diagram backgrounds.
Kepos renders Markdown during streaming, including headings, bold text, code,
tables and plain measurements. Formulas and diagrams wait for closing delimiters.
The database retains the original source. Fenced Mermaid diagrams use
a sandboxed frame, strict mode and an existing local runtime from a global npm
installation or the VS Code Mermaid extension bundle. Source remains available
when rendering fails. Ordinary chat prompts contain no graph or diagram examples.

In the **Задание** or **Проект** form, choose a model before creating a draft.
The runner checks Ollama's installed list and model metadata, skips cloud entries
and uses the local chat endpoint. Agent tasks need structured output support and
may browse public websites. Model quality affects planning and verification. Use
`--ollama=gemma3:4b` with a locally installed model to select it on the command line.
Choosing an unavailable Ollama model does not fall back to llama.cpp.

### Remote access

Use `make kepos-remote` for personal Tailscale access. See the [Cloudflare guide](CLOUDFLARE.md)
for an alternative with Access. For visitors on the same local network,
use the guest invitation in the owner interface. An invitation does not grant
access to the owner's chat history, model controls or file tools.

### Reply length

The model menu controls style and custom limits. In owner chat, open the
[answer budget](../../docs/evolution/kepos-continuation.md) to set the context
window and limits across all parts of an answer.
## Projects

In Plasma on macOS, select **Проект** or press **P**. Write a task, use **Куда сохранить…**
to choose a new .html, .js, .json, .md or .txt file and press **Старт**. For a game or interactive
page, choose HTML. The runner uses local inference only. The destination comes from the
native picker and stays separate from the prompt. Include no private paths in your description.
The worker checks document structure and classic JavaScript or JSON syntax where applicable,
retries invalid generations up to twice and verifies saved bytes. It never evaluates generated scripts.
A pause interrupts generation. Continuing restarts the interrupted generation.
The destination must support hard links for exclusive publication. Existing files are never replaced.

**Итог** shows a receipt or an error. Only **Открыть** launches the HTML. Review generated
code before using it. Syntax checks and a restrictive resource policy cannot establish safety
or correct behavior. The **Файлы** button reveals the output in Finder. Both buttons check
the recorded digest first. Use `node tools/qwen-runner/run.mjs --project --validate /absolute/path/to/project.txt`
to check a saved project from its private request file.

## Download lists

In Plasma press **N**. Use **⌘V** or **Вставить** to paste the task. **Из XLSX…**
appears beside the other dialog buttons and is enabled with an empty task field.
It reads static cell hyperlinks from local XLSX worksheets, skips unsupported
links and removes repeats. Formulas, URLs written as plain text and instructions
in cells are ignored. The import has limits of 16 MiB compressed and 32 MiB of
worksheet/relationship XML. It uses neither Excel nor a cloud service.

Open **Задача** and review the draft before starting. A draft can now include
links from unfamiliar sites, including unrelated links in notes. Remove any
rows you do not want. You can also paste the following format into a chat.

```text
@download-list
https://www.rfc-editor.org/info/rfc1149
https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf
```

Supply 1–128 unique public HTTPS addresses, at most 512 characters each.
Each row requests one distinct file you are authorized to download. Use an
ordinary prompt for a specific edition, multiple files from one page or a
different task. Ordinary file tasks also have button and wait actions.

Qwen receives the current page, tool results, available actions and recent
errors. It selects one action per step, including opening a page, following a
link, clicking a visible download or navigation button outside a form, waiting
3 or 10 seconds, trying a different link, downloading or deferring. Direct
button navigation is held for inspection. Only observed links or the original
row can be selected. No arbitrary JavaScript, selectors or form data come from
the model. A successful sequence of action names on the same origin can inform
later choices within this job. Each new page supplies fresh targets.

One browser processes the list sequentially. Each row gets up to 20 steps,
including at most six waits, plus review of a final pending file. This uses
more model calls than the old parallel queue. Resume opens a fresh browser,
retains intact accepted files and rechecks pending evidence. Access denial,
TLS failure or a blocked operation ends that row. Deferred rows and duplicate
bytes cannot count toward success. The private checkpoint keeps the last 256
decisions. The public activity feed omits URLs, page text and review notes.

Qwen checks the observed route, label, type, size and hash, with a short
preview for plain text, CSV and JSON. The runner checks the file on disk
before counting it and rechecks the manifest at completion. A rejected file
may remain in the private downloads folder and counts toward the size limit.
Use the verification receipt to identify accepted files. This checks download
evidence and cannot guarantee semantic correctness or safety of the content.

Most sites use public GET requests. A list row or an explicit URL in a
`--require-files` task can also offer a visible **Download … .zip** or
**Скачать … .zip** button. The model may wait for an inactive button or
expand the other links. In a single-file task, open the requested page
first to discover these buttons.

The worker rechecks visibility, the label, the numeric archive ID and the
destination. A dedicated HTTPS client submits only the site's fixed public
archive form. The destination must be on the page's origin at `/download`
or one of its supported download endpoints. Only a numeric hidden ID,
the submit label and an optional opaque hidden field are supported.
No cookies, user-entered fields, model text or account credentials are
sent. One 302/303 redirect may supply a temporary token on the same
endpoint. Neither the form body nor that URL is saved in the checkpoint.
The browser still blocks arbitrary POSTs. The sealed ZIP must have a
declared size and a valid archive envelope. The limit is 1 GiB per file,
24 GiB across the job, with a 15-minute timeout. Incomplete one-shot
transfers do not resume at a byte offset. If the connection breaks after
bytes arrive, the list agent may reopen the original page once and inspect
the new buttons before deciding whether to start again. The runner never
replays the previous submission. Reopening a list retries
unresolved rows with a fresh page.

A few existing attachment tools for
ROMsGames, Apotris GBA, Goodboy Galaxy's free demo and the Celeste PICO-8 cart
remain limited to exact supported task URLs. Qwen can choose these tools when
available. They handle site-specific requests and timers internally.

For timed attachments only a matching Save Game request is allowed. For the
free demo, two narrowly scoped same-site download requests are allowed.
Temporary attachment links stay out of the saved file manifest. Supported PlayStation disc pages can stream
a ZIP, 7z or single-volume RAR 4 archive up to 1 GiB per file with a 24 GiB aggregate check.
A partial transfer can resume if the server returns the requested range.
For one large interrupted download, Qwen can select a single stream or
ordered ranges. The latter needs a strong ETag, limits concurrency to three
requests and checks each range against the same ETag and expected length.
Only contiguous bytes are written. The disc transfer budget is one hour per
attempt group. A stalled connection still times out after 45 seconds.
The worker checks the archive envelope and computes SHA-256. It never
extracts or launches the contents. A hash detects subsequent local changes
and does not establish the publisher or contents of an archive.

## Send a suggestion

Use **Идея** (H) in the macOS Rust sidebar for the selected job, or **H** in
Agent Arena for its attached job. **Qwen-Hint.command** targets the default
task. For a custom path, run `./tools/qwen-runner/Hint.command /absolute/path/to/request.txt`.
The private queue accepts up to 16 short suggestions of 600 characters each.
You can send ideas while paused and resume later. New runs get separate inboxes.

The worker considers suggestions in order between steps, after initial planning
and any pending safety check. Acknowledgement follows a model decision.
Accepted suggestions update the working approach and trigger fresh verification.
They cannot grant permissions, count as evidence or replace the original
requirements. The private inbox file is removed after the decision is saved.
The local checkpoint may retain the resulting plan. Avoid sensitive details,
since public search terms and page requests can reach websites.

## Read the display

The Arena panel reads the latest status and a bounded journal tail twice per
second. The top tracks activity and the last step. The left column shows actual
counts and the distribution of recent actions. The reactor responds to the age
of the latest update. The tape shows the newest actions first. P, W, R, S, D, C
mean plan, web, read, save, draft and check. An exclamation mark indicates a
technical error. Checked parts count reviewed chunks of the request, not a
percentage of work completed.

- **Enter** shows or hides the automation browser. This is disabled in Stream
  View and Replay. The requested show/hide flag does not establish that Chrome
  has an open tab. Manual challenges take precedence.
- **O** selects a pane, **Z** toggles zoom, **F3** switches to terminals.
  **3** returns to Arena from another screen. **Q** closes the viewer after
  confirmation. The runner keeps its own lifetime.
- **LIVE** needs a running process and a fresh status. **STALE** means no update
  for three minutes. **OFFLINE** indicates a missing worker and **LAST RUN** a
  terminal status. Missing metrics show `--`.
- To forward pulses only from Arena to an HTTP event window, run
  `cargo run --locked -p plasma-reactor -- --listen 8765` separately and start
  the viewer with `--qwen --qwen-plasma 8765`. The viewer sends the latest new
  step per poll to the IPv4 loopback listener. Each message contains a hashed
  event ID, a fixed action label, a type and a live badge. No historical backfill,
  prompt text, URLs, paths, or credentials are sent. Delivery is best effort.

## Local records and limits

The task path selects a private directory under
`~/Library/Application Support/QwenRunner/` by the first 20 hex digits of the
SHA-256 of its absolute UTF-8 path. The Arena feed reads only `status.json`,
`progress.jsonl`, `running.pid` and `view.mode`. The technical journal can reveal
timing, counts and categories of work. Stream View hides the dashboard details
but does not close other windows or stop a separately enabled Plasma bridge.
Qwen activity is not part of recorded Arena transcripts or replay.

The worker stores private drafts, source excerpts, model notes and progress in
`checkpoint.json`. Local records are not encrypted. Do not commit them.
**Result.command** opens the result or partial answer. **Verification.command**
opens the model's own report. A completed run needs both a check against each
part of the request and a final model confirmation. A match against a captured
quotation or file hash does not independently establish factual accuracy.

**Downloads.command** opens the separate downloads directory. If downloads are
mandatory, use `--require-files`. The runner allows supported public document
and media formats and unopened ZIP archives from direct HTTPS links, up to 64 MiB per file and 512 MiB
per run. It does not run files, reuse personal cookies, overwrite existing files,
or automate solving CAPTCHAs. File signatures and checksums do not establish
that downloaded data is safe. POST is limited to supported manual verification and the specific
download controls described above. Sites may still cause side effects on GET. No shell,
disk management, credentials, payments or arbitrary filesystem tools are given
to the model. Use only on tasks and sites you are authorized to access.
