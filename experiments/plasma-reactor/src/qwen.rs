//! Local, opt-in telemetry. Reuse the Arena allowlist and PID checks verbatim.
//! The sampler handles local controls. Hint text stays outside the GPU process.
use serde_json::Value;
use std::{
    ffi::OsStr,
    io::{self, BufRead, BufReader, Read, Write},
    process::{Child, Command, Stdio},
    sync::{Arc, Mutex, mpsc},
    thread,
    time::{Duration, Instant},
};

use crate::signals::EventSignals;

#[cfg(not(target_os = "macos"))]
const SAMPLER: &str = include_str!("../../../devos/qwen.py");
#[cfg(target_os = "macos")]
const SAMPLER: &str = concat!(
    include_str!("../../../devos/qwen.py"),
    "\n",
    include_str!("../../../devos/qwen_chats.py")
);
const INTERVAL: Duration = Duration::from_millis(500);
const TIMEOUT: Duration = Duration::from_secs(3);

#[derive(Default)]
pub struct Snapshot(Value);

impl Snapshot {
    #[cfg(test)]
    pub fn fixture(value: Value) -> Self {
        Self(value)
    }

    pub fn label(&self, key: &str) -> &str {
        self.0[key].as_str().unwrap_or("")
    }

    pub fn quality(&self) -> &str {
        self.0["quality"].as_str().unwrap_or("NO SIGNAL")
    }

    pub fn flag(&self, key: &str) -> bool {
        self.0[key].as_bool() == Some(true)
    }

    pub fn count(&self, key: &str) -> String {
        self.0[key]
            .as_u64()
            .map_or_else(|| "--".into(), |v| v.to_string())
    }

    pub fn chats(&self) -> &[Value] {
        self.0["chats"].as_array().map_or(&[], Vec::as_slice)
    }

    pub fn target(&self, verb: &str) -> String {
        let id = self.label("selected");
        if id.is_empty() {
            verb.to_string()
        } else {
            format!("{verb}:{id}")
        }
    }

    pub fn rows(&self) -> &[Value] {
        self.0["rows"].as_array().map_or(&[], Vec::as_slice)
    }

    pub fn connected(&self) -> bool {
        matches!(self.quality(), "LIVE" | "STALE")
    }

    // The sign selects an amber attention ring or a mint confirmation ring.
    pub fn ring(&self) -> f32 {
        if self.connected() && self.flag("attention") {
            -1.0
        } else if self.quality() == "LAST RUN" && self.flag("confirmed") {
            1.0
        } else {
            0.0
        }
    }

    fn arrivals(&self, signals: &mut EventSignals, when: Instant) -> bool {
        let mut pulse = false;
        for row in self.rows().iter().rev() {
            if row["fresh"] == true {
                signals.insert(
                    &row["step"].to_string(),
                    row["label"].as_str().unwrap_or("Qwen"),
                    false,
                    when,
                );
                pulse = true;
            }
        }
        pulse
    }
}

pub struct Feed {
    child: Child,
    requests: mpsc::SyncSender<String>,
    pending: Arc<Mutex<Option<(Instant, Snapshot)>>>,
    updated: Instant,
    pub frame: Snapshot,
}

impl Feed {
    pub fn start(task: &OsStr) -> io::Result<Self> {
        // Isolated stdlib only. Embedding the sampler keeps the executable relocatable.
        let mut python = Command::new(if cfg!(windows) { "python" } else { "python3" });
        python.args(["-I", "-B", "-c", SAMPLER]);
        #[cfg(target_os = "macos")]
        python.arg("--chats").arg(task).arg(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../tools/qwen-runner/Start.command"
        ));
        #[cfg(not(target_os = "macos"))]
        python.arg(task);
        let mut child = python
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()?;
        let mut input = child.stdin.take().unwrap();
        let mut output = BufReader::new(child.stdout.take().unwrap());
        let (requests, receiver) = mpsc::sync_channel(4);
        let pending = Arc::new(Mutex::new(None));
        let mailbox = Arc::clone(&pending);
        thread::spawn(move || {
            let mut command = String::from("poll\n");
            loop {
                let mut line = String::new();
                if input.write_all(command.as_bytes()).is_err()
                    || output.by_ref().take(32768).read_line(&mut line).is_err()
                    || !line.ends_with('\n')
                {
                    break;
                }
                let Ok(raw) = serde_json::from_str(&line) else {
                    break;
                };
                // Keep only the latest snapshot while the window is occluded.
                *mailbox.lock().unwrap() = Some((Instant::now(), Snapshot(raw)));
                command = match receiver.recv_timeout(INTERVAL) {
                    Ok(request) => request,
                    Err(mpsc::RecvTimeoutError::Timeout) => String::from("poll\n"),
                    Err(mpsc::RecvTimeoutError::Disconnected) => break,
                };
            }
        });
        Ok(Self {
            child,
            requests,
            pending,
            updated: Instant::now(),
            frame: Snapshot::default(),
        })
    }

    pub fn send(&self, action: &str) {
        if !action.is_empty() {
            let _ = self.requests.try_send(format!("{action}\n"));
        }
    }

    pub fn toggle_browser(&self) {
        if self.frame.connected() {
            self.send(&self.frame.target("toggle"));
        }
    }

    pub fn suggest(&self) {
        if self.frame.flag("can_hint") {
            self.send(&self.frame.target("hint"));
        }
    }

    pub fn update(&mut self, signals: &mut EventSignals, now: Instant) -> bool {
        let next = self
            .pending
            .try_lock()
            .ok()
            .and_then(|mut slot| slot.take());
        let received = next.is_some();
        if let Some((stamp, frame)) = next {
            if frame.label("selected") != self.frame.label("selected") {
                *signals = EventSignals::default();
            }
            self.updated = stamp;
            self.frame = frame;
        }
        let age = now.saturating_duration_since(self.updated);
        if age >= TIMEOUT {
            self.frame = Snapshot::default();
        }
        received && age < INTERVAL && self.frame.arrivals(signals, self.updated)
    }
}

impl Drop for Feed {
    fn drop(&mut self) {
        // This is our private sampler, never the agent or the browser.
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn only_new_steps_reach_the_gpu_in_order() {
        let frame = Snapshot(json!({"quality":"LIVE", "attention":true, "rows":[
            {"step":5,"label":"Read page","fresh":true},
            {"step":4,"label":"Follow link","fresh":true},
            {"step":3,"label":"Search web","fresh":false}]}));
        let mut signals = EventSignals::default();
        assert!(frame.arrivals(&mut signals, Instant::now()));
        assert_eq!(signals.len(), 2);
        assert_eq!(signals.latest(), Some(("Read page", false)));
        assert_eq!(frame.ring(), -1.0);
        assert_eq!(frame.count("files"), "--");
        let offline = Snapshot(json!({"quality":"OFFLINE","attention":true}));
        assert_eq!(offline.ring(), 0.0);
        let done = Snapshot(json!({"quality":"LAST RUN","confirmed":true}));
        assert_eq!(done.ring(), 1.0);
    }
}
