@group(0) @binding(0) var glyphs: texture_2d<f32>;
@group(0) @binding(1) var glyph_sampler: sampler;

struct HudVertex {
    @builtin(position) position: vec4<f32>,
    @location(0) uv: vec2<f32>,
    @location(1) color: vec4<f32>,
}

@vertex
fn vs_hud(@builtin(vertex_index) i: u32, @location(0) rect: vec4<f32>,
          @location(1) tex: vec4<f32>, @location(2) color: vec4<f32>) -> HudVertex {
    let corners = array(vec2<f32>(0, 0), vec2<f32>(1, 0), vec2<f32>(0, 1),
                        vec2<f32>(0, 1), vec2<f32>(1, 0), vec2<f32>(1, 1));
    let xy = rect.xy + corners[i] * rect.zw;
    return HudVertex(vec4<f32>(xy * vec2<f32>(2, -2) + vec2<f32>(-1, 1), 0, 1),
                     tex.xy + corners[i] * tex.zw, color);
}

@fragment
fn fs_hud(in: HudVertex) -> @location(0) vec4<f32> {
    return vec4<f32>(in.color.rgb, in.color.a * textureSample(glyphs, glyph_sampler, in.uv).r);
}
