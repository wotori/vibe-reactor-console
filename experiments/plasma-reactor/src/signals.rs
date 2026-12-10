use std::{
    collections::VecDeque,
    time::{Duration, Instant},
};

use crate::events::WorkEvent;

pub const PARTICLE_COUNT: u32 = 8192;
pub const CAPACITY: usize = 8;
const LIFETIME: Duration = Duration::from_secs(90);

struct Signal {
    born: Instant,
    source: String,
    demo: bool,
    particle: u32,
    phase: f32,
}

#[derive(Default)]
pub struct EventSignals {
    active: VecDeque<Signal>,
}

impl EventSignals {
    pub fn insert(&mut self, id: &str, source: &str, demo: bool, now: Instant) {
        if self.active.len() == CAPACITY {
            self.active.pop_front();
        }
        let mut hash = 2166136261_u32;
        for byte in source.bytes().chain([0]).chain(id.bytes()) {
            hash = (hash ^ u32::from(byte)).wrapping_mul(16777619);
        }
        // Select a tracer that is already flying in the field. If two events
        // land on the same tracer, advance to the next free one.
        let mut particle = hash % PARTICLE_COUNT;
        while self.active.iter().any(|signal| signal.particle == particle) {
            particle = (particle + 1) % PARTICLE_COUNT;
        }
        self.active.push_back(Signal {
            born: now,
            source: source.to_owned(),
            demo,
            particle,
            phase: (hash >> 8) as f32 / 16777216.0 * std::f32::consts::TAU,
        });
    }

    pub fn update(&mut self, now: Instant) {
        self.active
            .retain(|signal| now.saturating_duration_since(signal.born) < LIFETIME);
    }

    pub fn slots(&self, now: Instant) -> [[f32; 4]; CAPACITY] {
        let mut slots = [[0.0; 4]; CAPACITY];
        for (slot, signal) in slots.iter_mut().zip(&self.active) {
            let age = now.saturating_duration_since(signal.born).as_secs_f32();
            let fade_in = (age / 0.18).clamp(0.0, 1.0);
            let fade_out = ((LIFETIME.as_secs_f32() - age) / 5.0).clamp(0.0, 1.0);
            *slot = [
                signal.particle as f32,
                fade_in * fade_out,
                signal.phase,
                age,
            ];
        }
        slots
    }

    pub fn len(&self) -> usize {
        self.active.len()
    }

    pub fn latest(&self) -> Option<(&str, bool)> {
        self.active.back().map(|s| (s.source.as_str(), s.demo))
    }
}

pub struct DemoClock {
    due: Instant,
    sequence: u64,
}

impl DemoClock {
    pub fn new(now: Instant) -> Self {
        Self {
            due: now + Duration::from_secs(1),
            sequence: 0,
        }
    }

    pub fn poll(&mut self, now: Instant) -> Option<WorkEvent> {
        if now < self.due {
            return None;
        }
        // When the window resumes, show one arrival and restart the cadence.
        self.due = now + Duration::from_secs(4);
        self.sequence += 1;
        Some(WorkEvent {
            id: format!("mock-message-{}", self.sequence),
            source: "Mock API".to_owned(),
            demo: true,
            received_at: now,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn signal_tracks_a_stable_particle_and_fades() {
        let born = Instant::now();
        let first_frame = born + Duration::from_millis(90);
        let mut signals = EventSignals::default();
        signals.insert("42", "mail", false, born);
        let [particle, alpha, phase, age] = signals.slots(first_frame)[0];
        assert!((0.0..PARTICLE_COUNT as f32).contains(&particle));
        assert!((alpha - 0.5).abs() < 0.001 && (age - 0.09).abs() < 0.001);
        assert!((0.0..std::f32::consts::TAU).contains(&phase));
        let late = signals.slots(born + Duration::from_secs(89))[0];
        assert_eq!(late, [particle, 0.2, phase, 89.0]);
        signals.update(born + LIFETIME);
        assert_eq!(signals.latest(), None);
        assert_eq!(signals.slots(born + LIFETIME), [[0.0; 4]; CAPACITY]);
        signals.insert("42", "mail", false, born);
        assert_eq!(signals.slots(first_frame)[0][0], particle);
    }

    #[test]
    fn colliding_slots_stay_distinct_and_the_oldest_source_is_evicted() {
        let t = Instant::now();
        let mut signals = EventSignals::default();
        // Equal seed forces a collision for every insertion.
        for _ in 0..CAPACITY {
            signals.insert("collision", "work", false, t);
        }
        let packed = signals.slots(t + Duration::from_secs(1));
        for (i, slot) in packed.iter().enumerate() {
            assert!(packed[..i].iter().all(|other| other[0] != slot[0]));
        }
        signals.insert("next", "Mock API", true, t);
        assert_eq!(signals.len(), CAPACITY);
        assert_eq!(signals.slots(t + Duration::from_secs(1))[0], packed[1]);
        assert_eq!(signals.latest(), Some(("Mock API", true)));
    }

    #[test]
    fn mock_arrivals_are_periodic_and_dont_build_a_backlog() {
        let t = Instant::now();
        let mut clock = DemoClock::new(t);
        assert!(clock.poll(t).is_none());
        let first = clock.poll(t + Duration::from_secs(1)).unwrap();
        assert_eq!(first.id, "mock-message-1");
        assert!(first.demo);
        assert_eq!(first.source, "Mock API");
        assert!(clock.poll(t + Duration::from_secs(4)).is_none());
        assert_eq!(
            clock.poll(t + Duration::from_secs(5)).unwrap().id,
            "mock-message-2"
        );
        let resumed = t + Duration::from_secs(200);
        let event = clock.poll(resumed).unwrap();
        assert_eq!(event.id, "mock-message-3");
        assert_eq!(event.received_at, resumed);
        assert!(clock.poll(resumed).is_none());
        assert!(clock.poll(resumed + Duration::from_secs(3)).is_none());
    }
}
