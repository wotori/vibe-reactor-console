@group(1) @binding(0) var<storage, read> tracers: array<Particle>;
// Particle index, envelope, initial orbital phase, seconds since arrival.
@group(2) @binding(0) var<uniform> signals: array<vec4<f32>, 8>;

struct SignalVertex {
    @builtin(position) position: vec4<f32>,
    @location(0) offset: vec2<f32>,
    @location(1) @interpolate(flat) center: vec3<f32>,
    @location(2) @interpolate(flat) tangent: vec2<f32>,
    @location(3) @interpolate(flat) signal: vec3<f32>,
}

@vertex
fn vs_signal(@builtin(vertex_index) vertex: u32, @builtin(instance_index) slot: u32) -> SignalVertex {
    let event = signals[slot];
    var out: SignalVertex;
    if event.y <= 0.0 {
        out.position = vec4<f32>(2.0, 2.0, 0.0, 1.0);
        return out;
    }
    let corners = array<vec2<f32>, 6>(
        vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(-1.0, 1.0),
        vec2<f32>(-1.0, 1.0), vec2<f32>(1.0, -1.0), vec2<f32>(1.0, 1.0)
    );
    let tracer = tracers[u32(event.x)];
    let pixel = 2.0 / (frame.resolution.y * field_scale());
    out.offset = corners[vertex] * max(0.09, 9.0 * pixel);
    out.center = tracer.position_phase.xyz;
    out.tangent = tracer.tangent_excursion_heat.xy;
    out.signal = event.yzw;
    let xy = out.center.xy + out.offset;
    out.position = vec4<f32>(xy * field_scale() / vec2<f32>(frame.aspect, 1.0), 0.0, 1.0);
    return out;
}

fn core_visibility(p: vec2<f32>, z: f32, pixel: f32) -> f32 {
    let radius = 0.43;
    let front = sqrt(max(0.0, radius * radius - dot(p, p)));
    return max(smoothstep(radius - pixel, radius + pixel, length(p)),
               smoothstep(front - pixel, front + pixel, z));
}

fn spark(offset: vec2<f32>, width: f32) -> f32 {
    return exp(-dot(offset, offset) / (width * width));
}

@fragment
fn fs_signal_trail(v: SignalVertex) -> @location(0) vec4<f32> {
    let pixel = 2.0 / (frame.resolution.y * field_scale());
    let normal = vec2<f32>(-v.tangent.y, v.tangent.x);
    let along = dot(v.offset, v.tangent);
    let width = max(0.0038, 0.88 * pixel);
    let along_width = select(0.029, width, along > 0.0);
    let q = vec2<f32>(along / along_width, dot(v.offset, normal) / width);
    let light = exp(-dot(q, q));
    let exposure = (1.0 - exp(-3.1 * frame.dt)) / (1.0 - exp(-3.1 / 60.0));
    let visibility = core_visibility(v.center.xy + v.offset, v.center.z, pixel);
    return vec4<f32>(vec3<f32>(0.79, 0.68, 0.12) * light * exposure * visibility * v.signal.x, 1.0);
}

@fragment
fn fs_signal_head(v: SignalVertex) -> @location(0) vec4<f32> {
    let pixel = 2.0 / (frame.resolution.y * field_scale());
    let p = v.center.xy + v.offset;
    let visibility = core_visibility(p, v.center.z, pixel);
    let nucleus = spark(v.offset, max(0.0065, pixel * 1.05));
    let aura = spark(v.offset, max(0.020, pixel * 2.5));
    let lemon = vec3<f32>(1.0, 0.88, 0.19);
    let center = visibility * (vec3<f32>(0.85, 0.79, 0.36) * nucleus + lemon * 0.22 * aura);

    // A bead moves on a tilted circle in the tracer's local frame. The
    // trailing sector is one short fading arc, with its tip at the bead.
    let tilt = 0.8 + 0.42 * sin(v.signal.y);
    let normal = vec2<f32>(-v.tangent.y, v.tangent.x);
    let axis = v.tangent * cos(tilt) + normal * sin(tilt);
    let cross_axis = vec2<f32>(-axis.y, axis.x);
    let local = vec2<f32>(dot(v.offset, axis), dot(v.offset, cross_axis));
    let orbit_radius = max(0.046, 4.4 * pixel);
    let axes = orbit_radius * vec2<f32>(1.0, 0.62);
    let phase = v.signal.y + 3.8 * v.signal.z;
    let heading = vec2<f32>(cos(phase), sin(phase));
    let delta = local - axes * heading;
    let bead = spark(delta, max(0.0056, pixel));
    let glow = spark(delta, max(0.013, pixel * 1.6));

    let q = local / axes;
    let ring_distance = (dot(q, q) - 1.0) / max(1.0, 2.0 * length(q / axes));
    let back_angle = atan2(q.x * heading.y - q.y * heading.x, dot(q, heading) + 1e-7);
    let segment = smoothstep(-0.14, 0.08, back_angle) * (1.0 - smoothstep(0.12, 1.8, back_angle));
    let arc_width = max(0.0024, pixel * 0.64);
    let arc = exp(-ring_distance * ring_distance / (arc_width * arc_width)) * segment;
    let orbit_depth = 0.785 * orbit_radius;
    let bead_visibility = core_visibility(p, v.center.z + orbit_depth * heading.y, pixel);
    let arc_visibility = core_visibility(p, v.center.z + orbit_depth * clamp(q.y, -1.0, 1.0), pixel);
    let electron = bead_visibility * (vec3<f32>(0.89, 0.83, 0.35) * bead + lemon * 0.14 * glow);
    return vec4<f32>((center + electron + lemon * 0.32 * arc * arc_visibility) * v.signal.x, 1.0);
}
