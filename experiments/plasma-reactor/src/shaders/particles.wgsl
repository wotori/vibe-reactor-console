struct Particle {
    position_phase: vec4<f32>,
    tangent_excursion_heat: vec4<f32>,
}

@group(1) @binding(0) var<storage, read_write> particles: array<Particle>;

const ORBIT_TAU: f32 = 6.283185307;

fn particle_noise(key: u32) -> f32 {
    var hash = key;
    hash = (hash ^ (hash >> 16u)) * 0x7feb352du;
    hash = (hash ^ (hash >> 15u)) * 0x846ca68bu;
    hash = hash ^ (hash >> 16u);
    return f32(hash >> 8u) / 16777216.0;
}

struct FluxTube {
    radius: f32,
    inclination: f32,
    roll: f32,
    twist: f32,
    longitude: f32,
}

fn field_point(tube: FluxTube, phase: f32, excursion: f32) -> vec3<f32> {
    let strength = sin(phase * 2.0 + tube.longitude);
    let radius = tube.radius * (1.0 + 0.085 * cos(phase - tube.longitude)) + excursion;
    let arc = radius * vec2<f32>(cos(phase), sin(phase));
    let lift = tube.twist * strength * (0.6 + 0.4 * sin(phase + tube.longitude));
    let rise = sin(tube.inclination);
    let flat = cos(tube.inclination);
    let tilted = vec3<f32>(arc.x, arc.y * flat - lift * rise, arc.y * rise + lift * flat);
    let axis = vec2<f32>(cos(tube.roll), sin(tube.roll));
    return vec3<f32>(axis.x * tilted.x - axis.y * tilted.y,
                     axis.y * tilted.x + axis.x * tilted.y, tilted.z);
}

@compute @workgroup_size(64)
fn cs_step(@builtin(global_invocation_id) invocation: vec3<u32>) {
    let id = invocation.x;
    if id >= arrayLength(&particles) {
        return;
    }
    let lane = id % 37u;
    let polar = lane >= 28u;
    let lane_position = particle_noise(lane + 21u);
    let lane_phase = ORBIT_TAU * particle_noise(lane + 63u);
    let scatter = particle_noise(id + 7003u) - 0.5;
    let dust = particle_noise(id + 139u);
    let tube = FluxTube(
        select(0.50 + 0.25 * lane_position, 0.48 + 0.21 * lane_position, polar)
            + scatter * (0.009 + 0.065 * dust * dust),
        select(1.02 + 0.24 * lane_position, 1.19 - 0.58 * lane_position, polar),
        select(0.22 + 0.12 * sin(lane_phase), -0.92 + 0.27 * lane_position, polar)
            + 0.10 * sin(0.16 * frame.time + lane_position),
        select(0.058, 0.11, polar),
        lane_phase
    );

    let prior = particles[id];
    let new_particle = all(prior.position_phase.xyz == vec3<f32>(0.0));
    var phase = select(prior.position_phase.w, ORBIT_TAU * particle_noise(id + 1931u), new_particle);
    let dt = clamp(frame.dt, 0.0, 0.05);
    // Integrate the guiding centre along its tube. A short impulse expands the
    // tube locally and speeds up tracers until the disturbance has dispersed.
    let kick = frame.impulse * (0.52 + 0.48 * cos(phase - frame.time * 1.9));
    let excursion = prior.tangent_excursion_heat.z * exp(-dt * 2.3) + dt * kick * 0.64;
    let direction = select(1.0, -1.0, polar);
    let speed = (0.38 + 0.22 * dust + 0.21 * cos(phase + lane_phase) + excursion * 2.4)
        / tube.radius;
    phase = fract((phase + direction * dt * speed) / ORBIT_TAU) * ORBIT_TAU;
    let point = field_point(tube, phase, excursion);
    let ahead = field_point(tube, phase + direction * 0.003, excursion);
    let tangent = normalize(ahead.xy - point.xy + vec2<f32>(0.0000001, 0.0));
    let heat = select(0.0, 0.76 + 0.24 * dust, lane % 7u == 0u || lane == 30u);
    particles[id] = Particle(vec4<f32>(point, phase), vec4<f32>(tangent, excursion, heat));
}

struct Streak {
    @builtin(position) position: vec4<f32>,
    @location(0) uv: vec2<f32>,
    @location(1) radiance: vec3<f32>,
}

@vertex
fn vs_particle(
    @builtin(vertex_index) vertex: u32,
    @builtin(instance_index) id: u32,
    @location(0) position_phase: vec4<f32>,
    @location(1) tangent_excursion_heat: vec4<f32>,
) -> Streak {
    let corners = array<vec2<f32>, 6>(
        vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(-1.0, 1.0),
        vec2<f32>(-1.0, 1.0), vec2<f32>(1.0, -1.0), vec2<f32>(1.0, 1.0)
    );
    let uv = corners[vertex];
    let point = position_phase.xyz;
    let dir = tangent_excursion_heat.xy;
    let perp = vec2<f32>(-dir.y, dir.x);
    let grit = particle_noise(id + 401u);
    let pin = pow(grit, 9.0);
    let px = 2.0 / (frame.resolution.y * field_scale());
    let width = max(px * 0.78, 0.00085 + 0.00185 * pin);
    let half_length = max(width * 1.4, 0.0018 + 0.0075 * grit * grit + 0.009 * frame.impulse);
    let xy = point.xy + dir * (uv.x * half_length) + perp * (uv.y * width);
    // A tracer on the far side disappears behind the luminous sphere. Near
    // the limb the soft transition avoids single-pixel sparks popping in.
    let projected_radius = length(point.xy);
    let front_depth = sqrt(max(0.0, 0.43 * 0.43 - projected_radius * projected_radius));
    let visibility = max(smoothstep(0.427, 0.435, projected_radius),
                         smoothstep(front_depth - 0.007, front_depth + 0.007, point.z));
    // Deposit the fraction of light lost by the feedback pass over this time
    // step. The reference exposure was tuned at 60 Hz.
    let exposure = (1.0 - exp(-3.1 * frame.dt)) / (1.0 - exp(-3.1 / 60.0));
    let intensity = exposure * visibility * (0.052 + 0.34 * pin)
        * (0.68 + 0.32 * smoothstep(-0.55, 0.5, point.z))
        * (1.0 + 1.4 * tangent_excursion_heat.z);
    let cold = mix(vec3<f32>(0.018, 0.46, 0.68), vec3<f32>(0.27, 0.9, 0.87), grit);
    let hot = vec3<f32>(1.35, 0.37, 0.075);
    return Streak(vec4<f32>(xy * field_scale() / vec2<f32>(frame.aspect, 1.0), 0.0, 1.0),
                  uv, intensity * mix(cold, hot, tangent_excursion_heat.w));
}

@fragment
fn fs_particle(streak: Streak) -> @location(0) vec4<f32> {
    let kernel = max(0.0, 1.0 - dot(streak.uv, streak.uv));
    return vec4<f32>(streak.radiance * kernel * kernel, 1.0);
}
