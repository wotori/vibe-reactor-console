@group(1) @binding(0) var particle_trails: texture_2d<f32>;
@group(1) @binding(1) var trail_sampler: sampler;
@group(2) @binding(0) var<uniform> satellites: array<vec4<f32>, 8>;

const CORE_RADIUS: f32 = 0.43;
const CYAN_LIGHT: vec3<f32> = vec3<f32>(0.075, 0.82, 0.76);
const ICE_LIGHT: vec3<f32> = vec3<f32>(0.40, 1.12, 1.05);
const COPPER_LIGHT: vec3<f32> = vec3<f32>(1.62, 0.36, 0.065);

fn reactor_rotate(v: vec2<f32>, angle: f32) -> vec2<f32> {
    let c = cos(angle);
    let s = sin(angle);
    return vec2<f32>(v.x * c - v.y * s, v.x * s + v.y * c);
}

fn reactor_hash(v: vec2<f32>) -> f32 {
    var h = fract(vec3<f32>(v.x, v.y, v.x) * 0.1031);
    h += dot(h, h.yzx + 33.33);
    return fract((h.x + h.y) * h.z);
}

fn star_dust(p: vec2<f32>, pixel: f32) -> f32 {
    let grid = p * 20.0;
    let cell = floor(grid);
    let seed = reactor_hash(cell);
    let location = vec2<f32>(seed, reactor_hash(cell + 62.7)) * 0.74 + 0.13;
    let distance_to_star = length(fract(grid) - location) / 20.0;
    return smoothstep(0.67, 1.0, seed) * 0.18
        * exp(-distance_to_star * distance_to_star / (0.00000075 + pixel * pixel * 0.4));
}

// The packet is a small faceted probe. Its split copper collar passes in
// front of the lower facets and disappears behind the upper facets.
fn draw_satellite(background: vec3<f32>, p: vec2<f32>, moon: vec4<f32>, pixel: f32) -> vec3<f32> {
    let delta = p - moon.xy;
    let dist_sq = dot(delta, delta);
    if moon.w <= 0.0 || dist_sq > 0.16 * 0.16 {
        return background;
    }

    let visibility = min(1.0, moon.w);
    let core_mask = select(1.0, smoothstep(CORE_RADIUS - pixel, CORE_RADIUS + pixel, length(p)),
                           moon.z < 0.0);
    let strength = visibility * core_mask;
    let flash = max(0.0, moon.w - 1.0);
    let body_radius = 0.038 + 0.005 * moon.z;
    let local = delta / body_radius;
    let body_dist = max(abs(local.x) * 0.93 + abs(local.y) * 0.50, abs(local.y));
    let aa = pixel / body_radius;
    let body = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, body_dist);
    let facets = select(0.32, 1.35, local.y > -0.47 * local.x);
    let face = select(facets, 0.67, local.x < -0.22 * local.y);
    let gold = vec3<f32>(1.42, 0.80, 0.28);
    let seam = exp(-abs(1.0 - body_dist) * 13.0);
    let surface = gold * (0.14 + 0.62 * face + 0.54 * seam)
                  + vec3<f32>(0.50, 0.55, 0.55) * face;
    let collar = vec2<f32>(local.x * 0.92 - local.y * 0.39, local.y * 0.92 + local.x * 0.39);
    let ring_dist = abs(length(collar * vec2<f32>(0.54, 2.1)) - 1.0);
    let ring = exp(-ring_dist / max(0.07, aa)) * select(1.0, 1.0 - body, collar.y > 0.0);
    let halo = exp(-dot(local, local) * 0.49) * (0.22 + flash * 0.84);
    let light = mix(background, surface * (1.0 + flash), body * strength);
    return light + gold * strength * (ring * 1.08 + halo);
}

// Distance to the projected orbit, divided by the local gradient so its rim
// stays hairline thin at the tips. Only the near half crosses the sphere.
fn magnetic_orbit(p: vec2<f32>, axes: vec2<f32>, tilt: f32, phase: f32,
                  tint: vec3<f32>, pixel: f32) -> vec3<f32> {
    let local = reactor_rotate(p, -tilt);
    let q = local / axes;
    let distance = abs(dot(q, q) - 1.0) / max(0.01, 2.0 * length(q / axes));
    if distance > 0.049 || (local.y > 0.0 && length(p) < CORE_RADIUS) {
        return vec3<f32>(0.0);
    }
    let angle = atan2(q.y, q.x);
    let bands = 0.1 + 0.9 * smoothstep(-0.47, 0.15, sin(angle * 3.0 + phase));
    let near_side = mix(0.36, 0.95, smoothstep(-0.35, 0.65, -q.y));
    let highlight = pow(max(0.0, cos(angle - phase * 0.23)), 18.0);
    let stroke = exp(-distance / max(pixel * 0.55, 0.00085));
    let halo = exp(-distance * 132.0);
    return tint * near_side * bands * (stroke * (0.34 + highlight) + halo * 0.065);
}

fn flame_surface(normal: vec3<f32>, t: f32) -> vec3<f32> {
    // Advect a continuous 3D domain over the sphere. Sampling the domain
    // directly avoids both a longitude seam and pinched poles.
    let longitude = reactor_rotate(normal.xz, t * 0.082 + normal.y * 1.74);
    let v = vec3<f32>(longitude.x, normal.y, longitude.y);
    let eddies = sin(v.yzx * 3.8 + v.zxy * 2.1 + vec3<f32>(0.0, 2.2, 4.5) + t * 0.14);
    let warp = v + eddies * 0.32 + sin(v.zxy * 7.3 + eddies.yzx * 2.7 - t * 0.17) * 0.125;
    let flux = dot(warp, vec3<f32>(4.0, 9.0, -2.0)) + sin(warp.x * 8.3 + warp.z * 3.0);
    let braid = sin(warp.y * 17.0 + warp.x * 11.0 + t * 0.38) * 0.43;
    let main_thread = abs(sin(flux * 2.3 + braid));
    let filaments = 1.0 / (1.0 + main_thread * main_thread * 125.0);
    let fine_thread = abs(sin(flux * 6.9 - braid * 1.6));
    let filigree = 1.0 / (1.0 + fine_thread * fine_thread * 75.0);
    let body = 0.5 + 0.5 * sin(flux * 1.9);
    let current = 0.5 + 0.5 * sin(warp.x * 6.2 + warp.y * 4.0 - t * 0.16);
    let side_light = smoothstep(-0.98, 0.77, dot(normal, vec3<f32>(-0.68, 0.53, 0.30)));
    let incandescent = smoothstep(0.64, 1.0, current) * side_light;
    let tint = mix(CYAN_LIGHT, COPPER_LIGHT, incandescent);
    let color = vec3<f32>(0.0016, 0.007, 0.012) +
        CYAN_LIGHT * (0.010 + body * 0.075) * (0.15 + side_light) +
        tint * (filaments * (0.15 + 1.45 * current) + filigree * 0.12)
        * (0.11 + side_light * 0.92);
    let fresnel = pow(1.0 - normal.z, 3.2);
    let inner_limb = mix(ICE_LIGHT, COPPER_LIGHT, smoothstep(0.48, 1.0, -normal.x));
    return color + inner_limb * fresnel * (0.36 + 0.94 * current);
}

fn drafting_grid(p: vec2<f32>, pixel: f32) -> vec3<f32> {
    let minor = abs(fract(p / 0.12 + 0.5) - 0.5) * 0.12;
    let major = abs(fract(p / 0.48 + 0.5) - 0.5) * 0.48;
    let minor_line = 1.0 - smoothstep(0.0, pixel, min(minor.x, minor.y));
    let major_line = 1.0 - smoothstep(0.0, pixel * 1.4, min(major.x, major.y));
    let joint = 1.0 - smoothstep(0.002, 0.002 + pixel, length(major));
    let falloff = 0.18 + 0.82 * exp(-dot(p, p) * 0.68);
    return vec3<f32>(0.0015, 0.004, 0.009)
        + vec3<f32>(0.012, 0.050, 0.067) * falloff * (minor_line * 0.42 + major_line + joint);
}

fn wire_surface(n: vec3<f32>, t: f32, pixel: f32, flare: f32) -> vec3<f32> {
    // Each octant projects onto one triangular face of an octahedron. Its
    // three signed barycentric coordinates share their edges across faces.
    let a = t * 0.19 + 0.36;
    let c = cos(a);
    let s = sin(a);
    let tilt = mat3x3<f32>(
        vec3<f32>(0.93969, -0.34202, 0.0),
        vec3<f32>(0.32139, 0.88302, -0.34202),
        vec3<f32>(0.11698, 0.32139, 0.93969)
    );
    let spin = mat3x3<f32>(vec3<f32>(c, 0.0, s), vec3<f32>(0.0, 1.0, 0.0), vec3<f32>(-s, 0.0, c));
    let rotation = spin * tilt;
    let object = rotation * n;
    let signs = sign(object);
    let denom = dot(abs(object), vec3<f32>(1.0));
    let face = object / denom;
    let divisions = 8.0;
    let edge = abs(fract(face * divisions + 0.5) - 0.5);

    // Project each grid family's footprint onto a screen pixel. Suppress a
    // family once several wires collapse into one pixel at the silhouette.
    let normal_step = pixel / CORE_RADIUS;
    let z = max(n.z, 0.035);
    let tx = rotation * vec3<f32>(1.0, 0.0, -n.x / z);
    let ty = rotation * vec3<f32>(0.0, 1.0, -n.y / z);
    let dx = (tx - face * dot(signs, tx)) * (normal_step * divisions / denom);
    let dy = (ty - face * dot(signs, ty)) * (normal_step * divisions / denom);
    let footprint = max(sqrt(dx * dx + dy * dy), vec3<f32>(0.0001));
    let distance_px = edge / footprint;
    let width = max(0.72, 0.0021 / pixel);
    let strokes = (1.0 - smoothstep(vec3<f32>(width * 0.32), vec3<f32>(width + 0.6), distance_px))
                * (1.0 - smoothstep(vec3<f32>(0.24), vec3<f32>(0.65), footprint));
    let wire = max(strokes.x, max(strokes.y, strokes.z));
    let node = min(strokes.x, min(strokes.y, strokes.z));
    let diffuse = 0.35 + 0.65 * max(dot(n, vec3<f32>(-0.51, 0.66, 0.55)), 0.0);
    let latitude = object.y;
    let ring = exp(-abs(latitude - 0.34 - 0.19 * sin(t * 0.37)) * 22.0);
    // A fresh impulse starts at the south pole and travels north as it decays.
    let wave = smoothstep(0.07, 0.36, flare) * exp(-abs(latitude - (1.22 - 2.36 * flare)) * 12.0);
    let tint = mix(vec3<f32>(0.10, 0.98, 0.96), COPPER_LIGHT, max(ring * 0.82, wave));
    let fill = vec3<f32>(0.002, 0.014, 0.026) * (0.28 + diffuse) + CYAN_LIGHT * 0.011 * n.z;
    return fill + tint * wire * diffuse * (1.55 + 2.4 * wave) + ICE_LIGHT * node * 0.42;
}

@fragment
fn fs_scene(@location(0) uv: vec2<f32>) -> @location(0) vec4<f32> {
    let p = (uv * 2.0 - 1.0) * vec2<f32>(frame.aspect, -1.0) / field_scale();
    let r = length(p);
    let pixel = 2.0 / (frame.resolution.y * field_scale());
    let t = frame.time;
    let flare = max(0.0, frame.impulse);
    let wireframe = frame.wireframe > 0.5;
    var light = vec3<f32>(0.0014, 0.0024, 0.0051);
    if wireframe {
        light = drafting_grid(p, pixel);
    } else {
        light += vec3<f32>(0.32, 0.61, 0.66) * star_dust(p, pixel);
    }

    let from_limb = r - CORE_RADIUS;
    let radial = p / max(r, 0.0001);
    let amber_side = smoothstep(0.35, 1.0, dot(radial, vec2<f32>(-0.91, 0.41)));
    let rim_tint = select(mix(CYAN_LIGHT, COPPER_LIGHT, amber_side), ICE_LIGHT * 0.75, wireframe);
    if from_limb > -pixel {
        let outside = max(0.0, from_limb);
        light += rim_tint * (0.043 * exp(-outside * 5.8) + 0.20 * exp(-outside * 33.0))
               * select(1.0, 0.28, wireframe);
        // Nested, broken arcs just above the limb, like solar prominences.
        if !wireframe && outside < 0.088 {
            let azimuth = atan2(radial.y, radial.x);
            let coil = sin(azimuth * 11.0 - t * 0.38 + sin(azimuth * 5.0 + t * 0.25));
            let envelope = pow(max(0.0, coil), 2.0);
            let height = envelope * (0.021 + 0.014 * sin(azimuth * 3.0 + t * 0.16));
            let loop_line = exp(-abs(outside - height) / (pixel + 0.0009));
            light += rim_tint * envelope * loop_line * (0.34 + flare);
        }
    }

    if from_limb < pixel {
        let n = vec3<f32>(p / CORE_RADIUS, sqrt(max(0.0, 1.0 - r * r / (CORE_RADIUS * CORE_RADIUS))));
        let cover = 1.0 - smoothstep(-pixel, pixel, from_limb);
        var surface: vec3<f32>;
        if wireframe {
            surface = wire_surface(n, t, pixel, flare);
        } else {
            surface = flame_surface(n, t) * (1.0 + 0.54 * flare);
        }
        light = mix(light, surface, cover);
    }
    light += rim_tint * exp(-abs(from_limb) / max(pixel * 0.9, 0.0010)) * (0.78 + 0.65 * flare);

    if r < 1.45 {
        let tilt = 0.35 + 0.11 * sin(t * 0.12);
        light += magnetic_orbit(p, vec2<f32>(1.30, 0.25), tilt, t * 0.19, CYAN_LIGHT, pixel);
        light += magnetic_orbit(p, vec2<f32>(1.22, 0.239), tilt - 0.015, t * 0.20 + 1.0,
                                CYAN_LIGHT * 0.34, pixel);
        light += magnetic_orbit(p, vec2<f32>(0.91, 0.36), 2.23 + 0.12 * cos(t * 0.1),
                                1.32 - t * 0.23, COPPER_LIGHT * 0.68, pixel);
    }
    let trails = textureSampleLevel(particle_trails, trail_sampler, uv, 0.0).rgb;
    light += trails * select(1.0, 0.23, wireframe);
    for (var i = 0u; i < 8u; i++) {
        light = draw_satellite(light, p, satellites[i], pixel);
    }
    // Exponential exposure rolls off hot particles before the sRGB conversion.
    return vec4<f32>(1.0 - exp(-light * 1.22), 1.0);
}
