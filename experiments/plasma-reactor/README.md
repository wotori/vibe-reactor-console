# Plasma Reactor

A native Rust and WGSL workspace. The left panel types the reactor's source code. Incoming work messages pulse the field and briefly give the reactor its own satellites.

```sh
cargo run --locked -p plasma-reactor -- --listen 8765
```

Run from the repository root with a current stable Rust toolchain. On macOS the renderer uses Metal. **Tab** switches between the workspace and the immersive reactor, **Space** sends a manual pulse and **Esc** closes the window. [Watch two messages arrive](../../docs/screenshots/plasma-workspace.mp4).

Press **W** to switch between plasma and wireframe in either view. To start with the wireframe and the local event input, run `cargo run --locked -p plasma-reactor -- --wireframe --listen 8765`. [Wireframe preview](../../docs/screenshots/plasma-wireframe.png).

The default source is a snapshot of the WGSL files compiled into the binary. Add `--source devos/bindings.py` to type a UTF-8 file from disk instead (up to 512 KiB, read at startup). Omit `--listen` to run offline.

### Work messages

A local integration can send one JSON object per message to `POST /v1/events`. To try it in another terminal:

```sh
curl --json '{"type":"work.message","id":"preview-01","source":"Work chat","mode":"demo"}' \
  http://127.0.0.1:8765/v1/events
```

Each accepted event pulses the core and spawns a gold satellite for 90 seconds. Its orbit is derived from the source and ID. The eight most recent satellites fit on screen. The panel shows the latest active source and its `DEMO` or `LIVE` tag.

Use a stable external message ID (up to 96 UTF-8 bytes) and a short source label (up to 64 bytes). Live senders can omit `mode`. Only these fields and `type` are needed. The listener binds to IPv4 loopback on the Mac running the reactor. A remote service needs a local adapter. A new event returns HTTP 202. Retries of the same source and ID return 200 within the last 512 accepted events of the session. If the 64-event inbox fills, retry after HTTP 429.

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
