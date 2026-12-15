struct Frame {
    resolution: vec2<f32>,
    time: f32,
    dt: f32,
    impulse: f32,
    aspect: f32,
    wireframe: f32,
    agent_ring: f32,
}

@group(0) @binding(0) var<uniform> frame: Frame;

struct Particle {
    position_phase: vec4<f32>,
    tangent_excursion_heat: vec4<f32>,
}

// The longest orbit reaches 1.3 field units from the centre.
fn field_scale() -> f32 {
    return min(1.0, frame.aspect / 1.4);
}

struct ScreenVertex {
    @builtin(position) position: vec4<f32>,
    @location(0) uv: vec2<f32>,
}

@vertex
fn vs_full(@builtin(vertex_index) id: u32) -> ScreenVertex {
    let uv = vec2<f32>(f32((id << 1u) & 2u), f32(id & 2u));
    return ScreenVertex(vec4<f32>(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, 0.0, 1.0), uv);
}
