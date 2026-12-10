@group(1) @binding(0) var previous: texture_2d<f32>;
@group(1) @binding(1) var history_sampler: sampler;

@fragment
fn fs_feedback(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> {
    // Advect the previous frame's light around the magnetic axis as it cools.
    let p = (uv - 0.5) * vec2<f32>(frame.aspect, 1.0);
    let field = p / field_scale();
    let spin = (0.019 + 0.085 * frame.impulse) * exp(-7.0 * dot(field, field));
    let previous_uv = uv - vec2<f32>(-p.y / frame.aspect, p.x) * spin * frame.dt;
    let history = textureSample(previous, history_sampler, previous_uv).rgb;
    return vec4<f32>(history * exp(-frame.dt * 3.1), 1.0);
}
