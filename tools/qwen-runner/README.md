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

Use Node.js 22+ and a compatible Qwen model served by llama.cpp at
`http://127.0.0.1:8080`. It must support `/health`, `/props`, `/tokenize`,
`/v1/models` and JSON-schema chat completions. Browser actions need Google Chrome
and an existing installation of playwright-core with WebSocket routing.
The worker tries Node resolution, then the optional local Codex runtime cache.
No packages are installed by the viewer or the runner. The dialogs and double-click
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
node --test tools/qwen-runner/test.mjs
```

Ctrl+C in the **runner** pauses it. Restart with the same file to resume from
the last checkpoint. Chrome starts with a fresh profile after a restart. A new
task text or `--new` archives the previous result and starts over. Offline mode
persists on resume. Use `--new` to switch back to web browsing. A public search
query and URLs can be observed by the sites, so use offline mode for inputs
which must not leave your computer.

Open **Downloads.command** in the runner directory to inspect the default
job’s download folder. The Download action records an attempt. The Files
counter advances only when a distinct, supported file has been saved locally.
A temporary connection failure, DNS failure or timeout can trigger up to three
retries with increasing delays. They belong to the same step. The runner never
retries an access denial or a failed certificate check automatically.

## Download lists

In Plasma press **N**. Use **⌘V** or **Вставить** to paste the task. **Из XLSX…**
appears beside the other dialog buttons and is enabled with an empty task field.
It reads static cell hyperlinks from local XLSX worksheets, skips unsupported
links and removes repeats. Formulas, URLs written as plain text and instructions
in cells are ignored. The import has limits of 16 MiB compressed and 32 MiB of
worksheet/relationship XML. It uses neither Excel nor a cloud service.

Inspect the generated draft with **Задача**. It has an `@download-list` line
followed by one exact HTTPS page per line. You can also enter this format
directly. It supports 1–128 distinct links to ROMsGames media pages, the
Apotris GBA downloads page, Goodboy Galaxy’s free GBA demo and the Celeste
PICO-8 cart page. Review every link, including links in notes. Only start
downloads you are authorized to make. A user can request one supported
page with a normal download prompt as well.

Qwen decides whether to run the list. The worker handles page controls,
timers, network transfers and file verification. Qwen can choose among
compatible builds and decide how to handle a transient failure. The activity
feed distinguishes page inspection, retry and deferral. A deferred item
prevents completion. The private checkpoint records the choices by list index.
In background mode up to three independent browser windows can be active.
Showing Chrome switches to one window as in-flight attempts settle. Stop and
resume restore verified files. Access denials and certificate errors end the
attempt for that row. Resuming an incomplete list explicitly starts a new pass.

For timed attachments only a matching Save Game request is allowed. For the
free demo, two narrowly scoped same-site download requests are allowed.
Temporary attachment links stay out of the saved file manifest. Normal file
limits apply except for supported PlayStation disc pages, which can stream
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
and media formats from direct HTTPS links, up to 64 MiB per file and 512 MiB
per run. It does not run files, reuse personal cookies, overwrite existing files,
or automate solving CAPTCHAs. File signatures and checksums do not establish
that downloaded data is safe. POST is limited to supported manual verification and the specific
download controls described above. Sites may still cause side effects on GET. No shell,
disk management, credentials, payments or arbitrary filesystem tools are given
to the model. Use only on tasks and sites you are authorized to access.
