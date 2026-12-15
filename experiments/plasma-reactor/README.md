# Plasma Reactor

A native Rust and WGSL workspace. The left panel types the reactor's source code. Each work message lights up a particle already moving in the reactor, leaving a pale yellow trail among the teal and red streams. A smaller spark circles each highlighted particle.

```sh
cargo run --locked -p plasma-reactor -- --mock-events
```

Run from the repository root with a current stable Rust toolchain. The offline mock emits its first message after one second, then one every four seconds. **Tab** switches between the workspace and the immersive reactor, **Space** sends a manual pulse and **Esc** closes the window. [Watch the mock events light up the streams](../../docs/screenshots/plasma-api-tracers.mp4).

The same command and WGSL shaders apply on macOS (Metal), Windows (DirectX 12 or Vulkan) and desktop Linux (Vulkan with Wayland or X11). The GPU and its driver must support one of the enabled backends. The mock and HTTP event input are cross-platform. The optional Apple Mail rule is specific to macOS. [wgpu backends](https://wgpu.rs/)

Press **W** to switch between plasma and wireframe in either view. To start with the wireframe and the local event input, run `cargo run --locked -p plasma-reactor -- --wireframe --listen 8765`. [Wireframe preview](../../docs/screenshots/plasma-wireframe.png).

The default source is a snapshot of the WGSL files compiled into the binary. Add `--source devos/bindings.py` to type a UTF-8 file from disk instead (up to 512 KiB, read at startup). Omit `--listen` to run offline.

### Two views in one window

Click the tabs at the top of the panel or press **1** or **2** in the reactor window.
If the panel is hidden, **Tab** brings it back.

- **1 · Имитатор** types code from the bundled shaders or your local file. This is the default. The typing position is saved while you watch the agent.
- **2 · Агент** follows QwenRunner. **Qwen-Plasma.command** and `--qwen` open this view first. From the simulator, the first visit starts the local Python sampler for the default task. The sampler stays attached so the selected chat and progress are available when you return.

Switching views never starts, pauses or resumes a task. Chat controls only work in Agent.
An explicitly enabled event listener stays open in both views. Mock and API tracers appear only in the simulator, and Qwen tracers appear only in Agent.

### Watch QwenRunner

Open **Qwen-Plasma.command** on macOS. From the repository root the equivalent is

```sh
cargo run --locked -p plasma-reactor -- --qwen
cargo run --locked -p plasma-reactor -- --wireframe --qwen /absolute/path/to/request.txt
```

The default task path is `~/Desktop/task.txt`. Only the path is used to locate
the [worker](../../tools/qwen-runner/README.md) feed. Opening the window leaves
the agent alone. You can open it before, during or after a run. No terminal
dashboard, listening port or model connection is required. This mode uses the
same Python 3.9+ standard library sampler as Agent Arena over a private pipe.
The Rust executable embeds the sampler and runs it with `python3` (`python` on
Windows). QwenRunner itself targets macOS.

#### Chats on macOS

The Rust sidebar includes the default job and chats created here. Use the arrow
buttons or Up and Down to switch. A green dot marks a running job. Selection
changes what the reactor watches. Switching clears the previous tracers.

- **+ Новый чат** or **N** opens a separate native macOS form. Enter the task in
  the large field and an optional short title underneath. **Создать чат** saves
  a draft. If only the lower field is filled, it becomes the private request.
  Paste into the large field with **⌘V** (including Russian layout) or **Вставить**.
  With the task field empty, **Из XLSX…** creates a local draft from supported
  public HTTPS cell hyperlinks. Open **Задача** to review before starting.
  The timeline includes Qwen's button, wait, attachment and file review decisions.
  For lists, **Files** counts accepted files only. See the
  [download limits](../../tools/qwen-runner/README.md#download-lists).
  The name is visible in the sidebar. No title is derived from the task.
- **Старт** launches the selected draft. **Стоп** requests a pause from that
  worker using a per-launch token. **Продолжить** resumes from the last saved
  step with a fresh browser. An in-flight step may need to run again. If another
  chat is running, **К активной** returns to it. Pause it before starting another.
- **Идея** or **H** opens a private suggestion field. The queue count and the
  last model decision appear under the timeline. Accepted means the model chose
  to try the idea. Check the next actions to see what happened.
- **Задача**, **Файлы** and **Итог** open the selected request, download folder
  and available result in macOS. These actions can reveal private information
  on your screen. Editing a task changes its identity on the next start.

Each chat is one agent job with its own task, suggestions, history, result
and files. New requests are private local files in
`~/Library/Application Support/QwenRunner/chats`. Start and resume require the
runner in the original build checkout. Rebuild if you move the repository.

The left panel shows the current operation, step, age of the last status, saved
files and minimum target when known, sources, checked task sections and edits.
Missing counts appear as `--`. During large disc transfers the title shows received and expected MiB for
the currently streaming files. Both numbers can drop as a file finishes and
another begins. The strip covers up to 48 recent steps, newest
on the right. Amber indicates errors, yellow indicates downloads and mint marks
other actions. Read **Files** for the actual saved count. The log lists recent
steps newest first. Only fresh arrivals pulse the core. An amber breathing ring
requests your attention and a steady mint ring means the model reported completion.
Use the worker’s `--validate` command for a separate local integrity check.

**Enter** requests showing or hiding Chrome during an active run. Manual checks
take precedence. **Tab** toggles the panel, **W** changes the material and
**Esc** closes the window. The agent keeps running. Manual pulses, mock events,
HTTP events and source files are disabled in this mode.

The sampler polls twice a second. **LIVE** needs a running process and a fresh
status. **STALE** indicates more than three minutes without a status update,
**OFFLINE** means the worker disappeared and **LAST RUN** marks a terminal state.
**NO SIGNAL** means no usable status. Only explicit chat titles and technical metadata reach the Rust window.
Private task text, hints, replies, URLs and checkpoint data stay out of its feed.

### Work messages

Start the reactor with `--listen 8765` to accept local work messages. You can combine it with `--mock-events` to see both sources in the same field. Send one JSON object per message to `POST /v1/events` from another terminal:

```sh
curl --json '{"type":"work.message","id":"preview-01","source":"Work chat","mode":"demo"}' \
  http://127.0.0.1:8765/v1/events
```

Each accepted event pulses the core. The source and message ID select one of the 8,192 GPU tracers. It glows for up to 90 seconds and follows its original path, disappearing behind the core when it crosses the far side. Up to eight particles can glow at once. The panel shows the active count and the latest source, tagged `DEMO` or `LIVE`.

Use a stable external message ID (up to 96 UTF-8 bytes) and a short source label (up to 64 bytes). Live senders can omit `mode`. Only these fields and `type` are needed. The listener binds to IPv4 loopback on the computer running the reactor. A remote service needs a local adapter. A new event returns HTTP 202. Retries of the same source and ID return 200 within the last 512 accepted events of the session. If the 64-event inbox fills, retry after HTTP 429.

### Connect Apple Mail on macOS

The optional [Mail rule action](integrations/AppleMail.applescript) sends the local numeric message ID and the label `Apple Mail`. The Mail rule determines which messages qualify. With the reactor listening on port 8765, install the script from the repository root:

```sh
mkdir -p "$HOME/Library/Application Scripts/com.apple.mail"
osacompile -o "$HOME/Library/Application Scripts/com.apple.mail/Plasma Reactor.scpt" \
  experiments/plasma-reactor/integrations/AppleMail.applescript
```

In **Mail → Settings → Rules**, add a rule matching your work account or sender, choose **Run AppleScript**, then select **Plasma Reactor**. The action delivers new arrivals while the reactor is listening. If the reactor is closed, the action returns and Mail continues processing. [Apple's Mail rule settings](https://support.apple.com/en-mide/guide/mail/cpmlprefrulesadd/mac).

### Shaping the reactor

- [particles.wgsl](src/shaders/particles.wgsl) advances the phase and radial displacement of 8,192 tracers along tilted magnetic orbits. Change the field and the impulse here.
- [feedback.wgsl](src/shaders/feedback.wgsl) rotates and fades the previous frame’s light. The renderer deposits fresh particle streaks into that texture before swapping it with the other history buffer.
- [scene.wgsl](src/shaders/scene.wgsl) draws the core, surface filaments, corona and outer arcs, then combines them with the particle trails. Change the material and palette here.
- [signal.wgsl](src/shaders/signal.wgsl) reads each selected tracer's position and tangent from the simulation, deposits its yellow streak into the trail buffer and draws the nucleus and orbiting spark.
