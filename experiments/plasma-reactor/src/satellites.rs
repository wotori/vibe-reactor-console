use std::{
    collections::VecDeque,
    time::{Duration, Instant},
};

const CAPACITY: usize = 8;
const LIFETIME: Duration = Duration::from_secs(90);

struct Satellite {
    born: Instant,
    source: String,
    demo: bool,
    radius: f32,
    inclination: f32,
    roll: f32,
    start_phase: f32,
    speed: f32,
}

impl Satellite {
    fn new(id: &str, source: &str, demo: bool, born: Instant) -> Self {
        // The sender and event ID select an orbit consistently across launches.
        let mut seed = 2166136261u32;
        for byte in source.bytes().chain([0]).chain(id.bytes()) {
            seed = (seed ^ u32::from(byte)).wrapping_mul(16777619);
        }
        let mut sample = || {
            seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
            (seed >> 8) as f32 / 16777216.0
        };
        let side = if sample() < 0.5 { 1.0 } else { -1.0 };
        let phase = 0.10 + sample() * 0.39;
        Self {
            born,
            source: source.to_owned(),
            demo,
            radius: 0.93 + sample() * 0.13,
            inclination: 1.13 + sample() * 0.23,
            roll: (sample() - 0.5) * 1.70,
            // Start near either extremity so a new arrival is visible immediately.
            start_phase: if side > 0.0 {
                phase
            } else {
                std::f32::consts::PI - phase
            },
            speed: side * (0.28 + sample() * 0.15),
        }
    }

    fn position(&self, now: Instant) -> [f32; 4] {
        let age = now.saturating_duration_since(self.born).as_secs_f32();
        let phase = self.start_phase + age * self.speed;
        let (sine, cosine) = phase.sin_cos();
        let (tilt_sin, tilt_cos) = self.inclination.sin_cos();
        let (roll_sin, roll_cos) = self.roll.sin_cos();
        let x = self.radius * cosine;
        let y = self.radius * sine * tilt_cos;
        let appearance = (age / 0.18).clamp(0.0, 1.0);
        let fading = ((LIFETIME.as_secs_f32() - age) / 5.0).clamp(0.0, 1.0);
        let flash = 1.0 + 1.9 * (-age * 2.4).exp();
        [
            x * roll_cos - y * roll_sin,
            x * roll_sin + y * roll_cos,
            self.radius * sine * tilt_sin,
            appearance * flash * fading,
        ]
    }
}

#[derive(Default)]
pub struct Satellites {
    active: VecDeque<Satellite>,
}

impl Satellites {
    pub fn insert(&mut self, id: &str, source: &str, demo: bool, now: Instant) {
        if self.active.len() == CAPACITY {
            self.active.pop_front();
        }
        self.active.push_back(Satellite::new(id, source, demo, now));
    }

    pub fn update(&mut self, now: Instant) {
        self.active
            .retain(|moon| now.saturating_duration_since(moon.born) < LIFETIME);
    }

    pub fn positions(&self, now: Instant) -> [[f32; 4]; CAPACITY] {
        let mut positions = [[0.0; 4]; CAPACITY];
        for (position, moon) in positions.iter_mut().zip(&self.active) {
            *position = moon.position(now);
        }
        positions
    }

    pub fn len(&self) -> usize {
        self.active.len()
    }

    pub fn latest(&self) -> Option<(&str, bool)> {
        self.active
            .back()
            .map(|moon| (moon.source.as_str(), moon.demo))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn orbit_is_stable_moves_and_fades() {
        let t = Instant::now();
        let mut moons = Satellites::default();
        moons.insert("message-7", "mail", false, t);
        let first = moons.positions(t + Duration::from_millis(200))[0];
        assert!(first[0].hypot(first[1]) > 0.70 && first[3] > 1.0);
        let middle = moons.positions(t + Duration::from_secs(14))[0];
        assert_ne!(first[..3], middle[..3]);
        let late = moons.positions(t + Duration::from_secs(89))[0];
        assert!(late[3] > 0.0 && late[3] < 0.3);
        let other = Satellite::new("message-7", "mail", false, t);
        assert_eq!(middle, other.position(t + Duration::from_secs(14)));
        moons.update(t + LIFETIME);
        assert_eq!(moons.len(), 0);
        assert_eq!(moons.latest(), None);
        assert_eq!(moons.positions(t + LIFETIME), [[0.0; 4]; CAPACITY]);
    }

    #[test]
    fn newest_eight_survive_a_burst() {
        let t = Instant::now();
        let mut moons = Satellites::default();
        for id in 0..=CAPACITY {
            moons.insert(&id.to_string(), &format!("source-{id}"), id == CAPACITY, t);
        }
        assert_eq!(moons.len(), CAPACITY);
        assert_eq!(moons.active.front().unwrap().source, "source-1");
        assert_eq!(moons.latest(), Some(("source-8", true)));
    }
}
