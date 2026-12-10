# Plasma Reactor

A standalone generative visual for a native window, written in Rust, wgpu and WGSL.

```sh
cargo run --locked -p plasma-reactor
```

Run from the repository root with a current stable Rust toolchain. On macOS the renderer uses Metal. Press **Space** to send an impulse through the field and **Esc** to close. [Watch a six-second capture](../../docs/screenshots/plasma-reactor-native.mp4).

### Shaping the reactor

- [particles.wgsl](src/shaders/particles.wgsl) advances the phase and radial displacement of 8,192 tracers along tilted magnetic orbits. Change the field and the impulse here.
- [feedback.wgsl](src/shaders/feedback.wgsl) rotates and fades the previous frame’s light. The renderer deposits fresh particle streaks into that texture before swapping it with the other history buffer.
- [scene.wgsl](src/shaders/scene.wgsl) draws the core, surface filaments, corona and outer arcs, then combines them with the particle trails. Change the material and palette here.
