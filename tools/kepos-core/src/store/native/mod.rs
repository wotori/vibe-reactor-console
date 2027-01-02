//! Synchronous private owner for local text clients. No arbitrary paths,
//! command execution or implicit job replay. A send holds the cooperating
//! hosts' model slot, never a SQLite transaction, while awaiting inference.
#[cfg(feature = "web-host")]
mod agent_memory;
#[cfg(feature = "web-host")]
mod art_box;
#[cfg(feature = "web-host")]
mod art_dialogues;
#[cfg(feature = "web-host")]
mod art_history;
#[cfg(feature = "web-host")]
mod studio;
#[cfg(feature = "web-host")]
pub(super) use studio::{LifeWorker, LiveReply};
mod background;
mod edits;
mod generation;
pub use generation::GuestModel;
mod library;
mod media;
mod models;
pub mod relay;
mod requests;
pub mod transport;
mod workspace;

use super::{Error, Reader, bootstrap::Bootstrap, browse, writer::Writer};
use crate::local_http::{self, catalog};
use serde::Deserialize;
use serde_json::{Value, json};
use std::{
    fs::{self, File},
    io::Read,
    os::unix::fs::{DirBuilderExt, MetadataExt, OpenOptionsExt},
    time::{SystemTime, UNIX_EPOCH},
};

pub const VOICE_LIMIT: usize = 90 * 32000 / 3 * 4 + 64;

/// Inspect the exact, validated skill pack that the local owner would load.
pub fn skills() -> std::io::Result<Value> {
    Ok(generation::EditorConfig::local()?.pack.catalog())
}
pub const UPLOAD_LIMIT: usize = (4usize * 1024 * 1024).div_ceil(3) * 4 + 33000;

pub struct Host {
    reader: Reader,
    writer: Writer,
    queue: Option<background::Queue>,
    terminal: bool,
    projects: Option<generation::Projects>,
    analysis: generation::Analysis,
    models: models::Models,
    files: workspace::Files,
    sets: generation::Sets,
    editor: generation::EditorConfig,
    relay: Option<relay::Peer>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Failure {
    Forbidden,
    Store(Error),
    Model(local_http::Error),
    Busy,
    Full,
    AnotherModel,
    EmptyBudget,
    NoSpeech,
    Disconnected,
    #[cfg(feature = "web-host")]
    DialogueChanged,
    #[cfg(feature = "web-host")]
    Card(crate::art::live::CardIssue),
}
impl Failure {
    pub fn status(self) -> u16 {
        match self {
            Self::Forbidden => 403,
            Self::Store(Error::Invalid) => 400,
            Self::Store(Error::Unavailable) => 503,
            Self::Store(Error::Limit) => 413,
            Self::Store(Error::Incompatible) => 415,
            Self::Store(_) | Self::Busy => 409,
            Self::AnotherModel => 412,
            Self::EmptyBudget | Self::NoSpeech => 422,
            Self::Full => 429,
            Self::Model(local_http::Error::Context) => 422,
            Self::Model(local_http::Error::Vision) => 415,
            Self::Model(local_http::Error::NotInstalled | local_http::Error::ModelChanged) => 424,
            Self::Model(_) => 502,
            Self::Disconnected => 504,
            #[cfg(feature = "web-host")]
            Self::DialogueChanged => 410,
            #[cfg(feature = "web-host")]
            Self::Card(_) => 502,
        }
    }
}
impl From<Error> for Failure {
    fn from(e: Error) -> Self {
        Self::Store(e)
    }
}
impl From<rusqlite::Error> for Failure {
    fn from(e: rusqlite::Error) -> Self {
        Self::Store(e.into())
    }
}
impl From<local_http::Error> for Failure {
    fn from(e: local_http::Error) -> Self {
        Self::Model(e)
    }
}

fn now() -> Result<i64, Error> {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .map_err(|_| Error::Unavailable)
}

fn uuid() -> Result<String, Error> {
    let mut bytes = [0u8; 16];
    File::open("/dev/urandom")
        .and_then(|mut file| file.read_exact(&mut bytes))
        .map_err(|_| Error::Unavailable)?;
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    let hex = format!("{:032x}", u128::from_be_bytes(bytes));
    Ok(format!(
        "{}-{}-{}-{}-{}",
        &hex[..8],
        &hex[8..12],
        &hex[12..16],
        &hex[16..20],
        &hex[20..]
    ))
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Envelope {
    route: String,
    data: Value,
}

impl Host {
    /// Connections in a shared service must all pin the original database.
    pub fn profile(&self) -> Reader {
        self.reader.clone()
    }

    /// Initialize only the local user's fixed profile. Reject linked databases
    /// and do not replace a failed migration with a blank library.
    fn directory() -> Result<std::path::PathBuf, Error> {
        let profile = crate::owner::local_profile().map_err(|_| Error::Unavailable)?;
        let dir = profile.join("conversations");
        for path in [&profile, &dir] {
            fs::DirBuilder::new()
                .recursive(true)
                .mode(0o700)
                .create(path)
                .map_err(|_| Error::Unavailable)?;
            let info = fs::symlink_metadata(path).map_err(|_| Error::Unavailable)?;
            if !info.is_dir()
                || info.uid() != rustix::process::getuid().as_raw()
                || info.mode() & 0o022 != 0
            {
                return Err(Error::Unavailable);
            }
        }
        Ok(dir)
    }

    fn acquire() -> Result<File, Failure> {
        let directory = Self::directory()?;
        Self::acquire_in(&directory)
    }

    fn acquire_in(directory: &std::path::Path) -> Result<File, Failure> {
        let file = File::options()
            .read(true)
            .write(true)
            .create(true)
            .truncate(false)
            .mode(0o600)
            .custom_flags(
                (rustix::fs::OFlags::NOFOLLOW | rustix::fs::OFlags::NONBLOCK).bits() as i32,
            )
            .open(directory.join(".owner.lock"))
            .map_err(|_| Error::Unavailable)?;
        crate::owner::lock_profile(&file).map_err(|err| {
            if err.kind() == std::io::ErrorKind::WouldBlock {
                Failure::Busy
            } else {
                Error::Unavailable.into()
            }
        })?;
        // An older owner may predate the lease. A live or ambiguous socket
        // must never turn a failed negotiation into a second writer.
        let profile = directory.parent().ok_or(Error::Unavailable)?;
        for socket in ["owner.sock", transport::SOCKET] {
            let path = profile.join("launcher").join(socket);
            if path.try_exists().map_err(|_| Error::Unavailable)? {
                crate::owner::socket_stamp_at(profile, socket).map_err(|_| Error::Unavailable)?;
                match std::os::unix::net::UnixStream::connect(path) {
                    Ok(_) => return Err(Failure::Busy),
                    Err(e) if e.kind() == std::io::ErrorKind::ConnectionRefused => (),
                    Err(_) => return Err(Error::Unavailable.into()),
                }
            }
        }
        Ok(file)
    }

    pub fn local() -> Result<Self, Error> {
        let dir = Self::directory()?;
        Self::initialize(&dir, Reader::local)
    }

    fn initialize(
        dir: &std::path::Path,
        open: impl FnOnce() -> Result<Reader, Error>,
    ) -> Result<Self, Error> {
        let file = dir.join("kepos.sqlite");
        if let Err(e) = File::options()
            .write(true)
            .create_new(true)
            .mode(0o600)
            .open(file)
            && e.kind() != std::io::ErrorKind::AlreadyExists
        {
            return Err(Error::Unavailable);
        }
        let reader = open()?;
        Bootstrap::open(&reader.directory, reader.expected.clone())?.initialize()?;
        let host = Self::open(reader)?;
        requests::parts::recover(&host)?;
        #[cfg(feature = "web-host")]
        studio::recover(&host)?;
        Ok(host)
    }

    /// The embedding application authorizes the profile. No client command
    /// can switch it after opening or replace its pinned database.
    pub fn open(reader: Reader) -> Result<Self, Error> {
        let host = Self::attach(reader)?;
        requests::initialize(&host)?;
        #[cfg(feature = "web-host")]
        {
            host.initialize_art()?;
            studio::initialize(&host)?;
        }
        Ok(host)
    }

    /// Connection to an already initialized owner. HTTP and background work
    /// never run migrations or acquire an extra write lock at request time.
    fn attach(reader: Reader) -> Result<Self, Error> {
        let open = || Writer::open(&reader.directory, reader.expected.clone());
        // A rollback sidecar can disappear while opening a second
        // connection. Retry only the unopened host, never its request.
        let writer = match open() {
            Err(Error::Unavailable) => {
                std::thread::sleep(std::time::Duration::from_millis(8));
                open()?
            }
            result => result?,
        };
        Ok(Self {
            reader,
            writer,
            queue: None,
            terminal: true,
            projects: None,
            analysis: generation::Analysis::default(),
            models: models::Models::default(),
            files: workspace::Files::default(),
            sets: generation::Sets::default(),
            editor: generation::EditorConfig::default(),
            relay: None,
        })
    }

    /// Events carry text deltas, then a single receipt after commit. Returning
    /// false from the callback aborts generation. Never retry a lost receipt.
    pub fn request(&self, frame: &[u8], emit: impl FnMut(Value) -> bool) -> Result<Value, Failure> {
        self.request_connected(frame, emit, || true)
    }

    /// Analysis keeps raw model text private, so it needs an independent
    /// disconnect probe even when it emits no intermediate events.
    pub fn request_connected(
        &self,
        frame: &[u8],
        mut emit: impl FnMut(Value) -> bool,
        connected: impl Fn() -> bool,
    ) -> Result<Value, Failure> {
        if frame.len()
            > if self.terminal {
                256 * 1024
            } else {
                UPLOAD_LIMIT + 64
            }
        {
            return Err(Error::Limit.into());
        }
        let Envelope { route, data } = serde_json::from_slice(frame).map_err(|_| Error::Invalid)?;
        let limit = match route.as_str() {
            "/temporary" => 2 * 1024 * 1024 + 64,
            "/voice" => VOICE_LIMIT + 64,
            "/send" if data.get("attachment").is_some() => UPLOAD_LIMIT + 64,
            _ => 256 * 1024,
        };
        if frame.len() > limit {
            return Err(Error::Limit.into());
        }
        if !data.is_object() {
            return Err(Error::Invalid.into());
        }
        let chat =
            |input, output: &mut generation::Output, delta: &mut dyn FnMut(Value) -> bool| {
                #[cfg(feature = "web-host")]
                let stop = output.live_stop.clone();
                #[cfg(feature = "web-host")]
                let connected = || {
                    connected()
                        && !stop
                            .as_ref()
                            .is_some_and(|s| s.load(std::sync::atomic::Ordering::Acquire))
                };
                generation::infer_for(
                    input,
                    output,
                    delta,
                    local_http::memory::Purpose::Use,
                    &connected,
                )
            };
        match route.as_str() {
            #[cfg(feature = "web-host")]
            "/studio" if self.studio_allowed() => self.studio_request(data, &connected),
            #[cfg(feature = "web-host")]
            "/art" if self.terminal && self.relay.is_none() => self.art_card(
                serde_json::from_value(data).map_err(|_| Error::Invalid)?,
                &connected,
                None,
            ),
            #[cfg(feature = "web-host")]
            "/art/stream" if !self.terminal => self.art_stream(data, &connected, &mut emit),
            #[cfg(feature = "web-host")]
            "/art/save" if self.terminal && self.relay.is_none() => self.save_art(data),
            #[cfg(feature = "web-host")]
            "/art/history" if self.terminal && self.relay.is_none() => self.art_history(data),
            #[cfg(feature = "web-host")]
            "/art/favorites" if !self.terminal => self.art_favorites(data),
            #[cfg(feature = "web-host")]
            "/art/dialogues" if !self.terminal => self.art_dialogues(data),
            "/voice/status" if !self.terminal && data == json!({}) => {
                Ok(json!({"available":media::available()}))
            }
            "/voice" if !self.terminal => media::recognize(data, &connected),
            "/tree/export" if !self.terminal => self.export_tree(data),
            "/title" | "/ideas" | "/reflect" if !self.terminal => {
                self.analyze(frame, &mut emit, |input, out, delta, purpose| {
                    if !connected() {
                        return Err(Failure::Disconnected);
                    }
                    generation::infer_for(
                        input,
                        out,
                        &mut |event| connected() && delta(event),
                        purpose,
                        &connected,
                    )?;
                    if !connected() {
                        return Err(Failure::Disconnected);
                    }
                    Ok(())
                })
            }
            "/archive" if !self.terminal => self.archive(data),
            "/delete" | "/delete-turn" if !self.terminal => self.remove(&route, data),
            "/receipt" => Ok(requests::status(self, &data)?),
            "/jobs" if self.terminal && data == json!({"action":"list"}) => {
                Ok(background::monitor::list(self)?)
            }
            "/queue-chat" | "/jobs" => {
                self.queue
                    .as_ref()
                    .ok_or(Error::Invalid)?
                    .handle(self, &route, data, self.terminal)
            }
            "/read" if !self.terminal && data.get("fileTurn").is_some() => self.reopen_file(data),
            "/sessions" | "/read" | "/search" | "/graph" => {
                let request: browse::Request =
                    serde_json::from_slice(frame).map_err(|_| Error::Invalid)?;
                Ok(self.reader.browse(request)?)
            }
            "/catalog" if data == json!({}) => {
                if let Some(peer) = &self.relay {
                    return peer.catalog();
                }
                let ready = catalog::discover()?;
                let models = if self.terminal {
                    json!(ready)
                } else {
                    self.model_choices(ready)
                };
                let mut catalog = json!({"models":models,"replyThinking":true});
                if !self.terminal {
                    catalog["attachments"] = json!({"version":1,"pdf":media::pdf()});
                    if self.projects.is_none() {
                        catalog["remoteCore"] = json!({"version":1,"engine":"rust","treeShape":1});
                    }
                }
                if self.projects.is_some() && !self.terminal {
                    catalog["turnProtocol"] = json!(1);
                    catalog["projectReview"] = json!(1);
                    catalog["agentAvailable"] = json!(true);
                    catalog["core"] = json!({"version":1,"engine":"rust","context":true,"tools":true,"recovery":true,
                        "readers":self.editor.ids,"programPicker":workspace::picker_available(),
                        "fileSets":true,"gameProbe":generation::supports_probe(),"draftProfiles":true,"editProfiles":true,"editMemory":true,"editVariants":["classic-v1","precise-v1","memory-v1","plan-v1"],
                        "conditionalRepair":cfg!(target_os="macos"),"outputCheck":cfg!(target_os="macos")});
                    if cfg!(feature = "web-host") && self.relay.is_none() {
                        catalog["studio"] = json!(true);
                        catalog["core"]["siteRead"] = json!(true);
                        catalog["core"]["siteDownload"] = json!(true);
                    }
                    if cfg!(target_os = "macos") && self.relay.is_none() {
                        catalog["core"]["sdkTest"] = json!(true);
                    }
                    if let Some(mode) = self.editor.review {
                        catalog["core"]["editReview"] = json!(mode)
                    }
                }
                if self.terminal {
                    catalog["jobMonitor"] = json!(1);
                }
                if self.queue.is_some() {
                    if self.terminal {
                        catalog["queueChat"] = json!(1);
                    } else {
                        catalog["ownerTasks"] = json!(1);
                    }
                }
                Ok(catalog)
            }
            "/settings" if !self.terminal => self.settings(data),
            "/files" if !self.terminal => self.file_request(data, connected),
            "/file-set" if !self.terminal && self.projects.is_some() => {
                self.file_set(data, connected, generation::infer)
            }
            "/memory" if data == json!({}) => match &self.relay {
                Some(peer) => peer.memory(),
                None => self.model_memory(),
            },
            "/release" | "/load" | "/start" if !self.terminal => {
                self.control_model(frame, connected)
            }
            "/turn" if !self.terminal => self.project_turn(data, &mut emit, generation::infer),
            "/continue" | "/temporary" if !self.terminal => {
                let saved = if route == "/temporary" {
                    self.temporary(data, &mut emit, chat)?
                } else {
                    self.continue_answer(data, &mut emit, chat)?
                };
                if !emit(saved) {
                    return Err(Failure::Disconnected);
                }
                Ok(json!({}))
            }
            "/send" => {
                let mut data = data;
                let identity = if data.get("requestId").is_some() {
                    let identity = requests::Identity::new(&route, &data)?;
                    data.as_object_mut().unwrap().remove("requestId");
                    Some(identity)
                } else {
                    None
                };
                if self.relay.is_some() {
                    self.fill_path(&mut data)?;
                }
                let file = if self.terminal {
                    None
                } else {
                    data.as_object_mut()
                        .unwrap()
                        .remove("file")
                        .map(serde_json::from_value)
                        .transpose()
                        .map_err(|_| Error::Invalid)?
                };
                let attachment = if self.terminal {
                    None
                } else {
                    data.as_object_mut()
                        .unwrap()
                        .remove("attachment")
                        .map(serde_json::from_value)
                        .transpose()
                        .map_err(|_| Error::Invalid)?
                };
                #[cfg(feature = "web-host")]
                let assistant = data.as_object_mut().unwrap().remove("assistant");
                let mut input: generation::Send =
                    serde_json::from_value(data).map_err(|_| Error::Invalid)?;
                input.file = file;
                input.identity = identity;
                #[cfg(feature = "web-host")]
                if let Some(flag) = assistant {
                    if flag != true
                        || !self.studio_allowed()
                        || input.identity.is_none()
                        || input.file.is_some()
                        || attachment.is_some()
                    {
                        return Err(Failure::Forbidden);
                    }
                    input.assistant = true;
                }
                if self.terminal && input.allow_multiple {
                    return Err(Error::Invalid.into());
                }
                let saved = if let Some(media) = attachment {
                    self.send_media(input, media, &mut emit, &connected, chat)?
                } else {
                    self.send(input, &mut emit, chat)?
                };
                if !emit(saved) {
                    return Err(Failure::Disconnected);
                }
                Ok(json!({}))
            }
            _ => Ok(self.edit(&route, data)?),
        }
    }
}

#[cfg(test)]
mod tests;
