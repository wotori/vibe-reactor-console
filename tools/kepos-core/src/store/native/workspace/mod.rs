//! Owner-only versioned files. The browser may explicitly choose a branch
//! file. Outside it, only a new file under Home may be created. Permissions
//! are bound to a single live owner, chat, branch, name and disk identity.
mod disk;
#[cfg(feature = "web-host")]
pub(super) mod download;
#[cfg(feature = "web-host")]
pub(super) use download::Download;
mod managed;
mod picker;
pub(super) use picker::available as picker_available;
pub(super) mod publication;
use super::{Error, Failure, Host, background, browse, uuid};
use disk::Folder;
pub(super) use disk::Snapshot;
use serde::Deserialize;
use serde_json::{Value, json};
use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
};

#[derive(Clone, Hash, PartialEq, Eq)]
pub(super) struct Scope {
    pub id: String,
    pub branch: String,
}

impl Scope {
    pub fn new(id: &str, branch: &str) -> Result<Self, Error> {
        if !(background::uuid_key(id) || id.is_empty() && branch == "root")
            || branch.is_empty()
            || branch.len() > 80
            || !branch
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'-' | b'_'))
        {
            return Err(Error::Invalid);
        }
        Ok(Self {
            id: id.into(),
            branch: branch.into(),
        })
    }
}

#[derive(Clone)]
struct Grant {
    identity: (u64, u64),
    version: String,
    turn: Option<String>,
}

#[derive(Clone, Default)]
pub(super) struct Files(Arc<Mutex<HashMap<(Scope, String), Grant>>>);

impl Files {
    pub fn forget(&self, id: &str) {
        if let Ok(mut map) = self.0.lock() {
            map.retain(|(scope, _), _| scope.id != id)
        }
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Selection {
    pub name: String,
    #[serde(deserialize_with = "Option::deserialize")]
    pub version: Option<String>,
}

#[derive(Deserialize)]
struct Operation {
    id: String,
    branch: String,
    #[serde(flatten)]
    action: Action,
}

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "snake_case", deny_unknown_fields)]
enum Action {
    #[serde(rename = "chooseProgram")]
    ChooseProgram {
        turn: String,
    },
    List,
    #[cfg(feature = "web-host")]
    #[serde(rename = "showDownloads")]
    ShowDownloads {},
    Show {
        name: Option<String>,
    },
    Read {
        name: String,
    },
    Open {
        name: String,
        #[serde(deserialize_with = "Option::deserialize")]
        version: Option<String>,
    },
    Save {
        name: String,
        source: String,
        #[serde(deserialize_with = "Option::deserialize")]
        version: Option<String>,
        confirm: bool,
        #[serde(rename = "confirmHome")]
        confirm_home: Option<String>,
    },
}

pub(super) fn same_home(left: &str, right: &str) -> bool {
    std::env::home_dir().is_some_and(
        |home| matches!((home_name(&home,left),home_name(&home,right)),(Ok(a),Ok(b)) if a==b),
    )
}

fn home_name(home: &Path, name: &str) -> Result<(Vec<String>, String), Error> {
    let relative = name
        .strip_prefix("~/")
        .or_else(|| name.strip_prefix(home.to_str()?)?.strip_prefix('/'))
        .ok_or(Error::Invalid)?;
    let mut parts: Vec<String> = relative.split('/').map(str::to_owned).collect();
    let leaf = parts.pop().ok_or(Error::Invalid)?;
    if !disk::supported(&leaf)
        || name.encode_utf16().count() > 512
        || parts.len() > 12
        || parts
            .first()
            .is_some_and(|p| p.eq_ignore_ascii_case("Library") || p.eq_ignore_ascii_case("AppData"))
        || parts.iter().any(|p| {
            p.is_empty()
                || p.starts_with(['.', ' '])
                || p.chars().count() > 81
                || p.chars()
                    .any(|c| !c.is_alphanumeric() && !matches!(c, '-' | '_' | '.' | ' '))
        })
    {
        return Err(Error::Invalid);
    }
    Ok((parts, leaf))
}

fn home_location(home: &Path, name: &str) -> Result<Location, Error> {
    let (parents, leaf) = home_name(home, name)?;
    let mut folder = Folder::open(home)?;
    for p in parents {
        if !folder.descend(&p, false)? {
            return Err(Error::Invalid);
        }
    }
    Ok(Location {
        path: folder.path.clone(),
        folder: Some(folder),
        leaf,
        external: true,
    })
}

pub(super) struct Location {
    folder: Option<Folder>,
    pub path: PathBuf,
    pub leaf: String,
    pub external: bool,
}

fn show_folder(path: &Path) -> Result<Value, Failure> {
    let command = if cfg!(target_os = "macos") {
        "/usr/bin/open"
    } else {
        "/usr/bin/xdg-open"
    };
    let status = std::process::Command::new(command)
        .arg(path.join("."))
        .output()
        .map_err(|_| Error::Unavailable)?;
    if !status.status.success() {
        return Err(Error::Unavailable.into());
    }
    Ok(json!({}))
}

impl Host {
    pub(super) fn check_scope(&self, scope: &Scope) -> Result<(), Error> {
        if !scope.id.is_empty() {
            self.reader.browse(browse::Request::Read {
                id: scope.id.clone(),
                branch: scope.branch.clone(),
            })?;
        }
        Ok(())
    }

    pub(super) fn location(
        &self,
        scope: &Scope,
        name: &str,
        create: bool,
    ) -> Result<Location, Error> {
        self.reader.check()?;
        if name.contains('/') {
            if self.relay.is_some() {
                return Err(Error::Invalid);
            }
            let home = std::env::home_dir()
                .filter(|p| p.is_absolute())
                .ok_or(Error::Unavailable)?;
            return home_location(&home, name);
        }
        if !disk::supported(name) || (create && scope.id.is_empty()) {
            return Err(Error::Invalid);
        }
        let base = &self.reader.directory;
        let path = base.join("files").join(&scope.id).join(&scope.branch);
        let mut folder = Folder::open(base)?;
        let mut found = !scope.id.is_empty();
        for part in ["files", &scope.id, &scope.branch] {
            if found {
                found = folder.descend(part, create)?
            }
        }
        Ok(Location {
            path,
            folder: found.then_some(folder),
            leaf: name.to_owned(),
            external: false,
        })
    }

    pub(super) fn snapshot_file(
        &self,
        scope: &Scope,
        selection: Selection,
    ) -> Result<Snapshot, Error> {
        let Selection { name, version } = selection;
        let place = self.location(scope, &name, false)?;
        if version.is_none() {
            if let Some(folder) = place.folder
                && !folder.absent(&place.leaf)?
            {
                return Err(Error::Stale);
            }
            return Ok(Snapshot {
                name,
                source: None,
                identity: None,
                version: None,
            });
        }
        let current = self.read_file(scope, &name)?;
        if current.version != version {
            return Err(Error::Stale);
        }
        Ok(current)
    }

    pub(super) fn read_file(&self, scope: &Scope, name: &str) -> Result<Snapshot, Error> {
        let place = self.location(scope, name, false)?;
        let grant = if place.external {
            Some(
                self.files
                    .0
                    .lock()
                    .map_err(|_| Error::Unavailable)?
                    .get(&(scope.clone(), name.into()))
                    .cloned()
                    .ok_or(Error::Invalid)?,
            )
        } else {
            None
        };
        let current = place.folder.ok_or(Error::Stale)?.read(name, &place.leaf)?;
        if let Some(grant) = grant
            && (Some(grant.identity) != current.identity || Some(grant.version) != current.version)
        {
            return Err(Error::Stale);
        }
        Ok(current)
    }

    pub(super) fn publish_file(
        &self,
        scope: &Scope,
        prior: &Snapshot,
        source: &str,
    ) -> Result<Snapshot, Failure> {
        let place = self.location(scope, &prior.name, true)?;
        let folder = place.folder.ok_or(Error::Invalid)?;
        let saved = folder.save(prior, &place.leaf, source)?;
        let key = (scope.clone(), prior.name.clone());
        let mut grants = self.files.0.lock().map_err(|_| Error::Unavailable)?;
        grants.remove(&key);
        if place.external {
            grants.insert(
                key,
                Grant {
                    identity: saved.identity.ok_or(Error::Stale)?,
                    version: saved.version.clone().ok_or(Error::Stale)?,
                    turn: None,
                },
            );
        }
        Ok(saved)
    }

    pub(super) fn list_files(&self, scope: &Scope) -> Result<Value, Error> {
        let place = self.location(scope, "index.html", false)?;
        let mut names = place
            .folder
            .map(|f| f.list())
            .transpose()?
            .unwrap_or_default();
        names.extend(
            self.files
                .0
                .lock()
                .map_err(|_| Error::Unavailable)?
                .keys()
                .filter_map(|(s, n)| (s == scope && n.contains('/')).then_some(n.clone())),
        );
        names.sort();
        Ok(json!({"path":place.path,"names":names}))
    }

    pub(super) fn file_request(
        &self,
        data: Value,
        connected: impl Fn() -> bool,
    ) -> Result<Value, Failure> {
        let Operation { id, branch, action } =
            serde_json::from_value(data).map_err(|_| Error::Invalid)?;
        let scope = Scope::new(&id, &branch)?;
        if id.is_empty() && !matches!(action, Action::Open { .. }) {
            return Err(Error::Invalid.into());
        }
        let _slot = matches!(action, Action::Save { .. } | Action::ChooseProgram { .. })
            .then(|| self.acquire_slot())
            .transpose()?;
        self.check_scope(&scope)?;
        let file = match action {
            Action::ChooseProgram { turn } => {
                let home = std::env::home_dir()
                    .filter(|p| p.is_absolute())
                    .ok_or(Error::Unavailable)?;
                return self.choose_program(scope, &turn, &home, &connected, |expected| {
                    picker::select(expected, &connected)
                });
            }
            Action::List => return Ok(self.list_files(&scope)?),
            Action::Read { name } => self.read_file(&scope, &name)?,
            Action::Open {
                name,
                version: None,
            } => self.snapshot_file(
                &scope,
                Selection {
                    name,
                    version: None,
                },
            )?,
            Action::Save {
                name,
                version,
                source,
                confirm: true,
                confirm_home,
            } => {
                if name.contains('/') && confirm_home.as_ref() != Some(&name) {
                    return Err(Error::Invalid.into());
                }
                let prior = self.snapshot_file(&scope, Selection { name, version })?;
                self.publish_file(&scope, &prior, &source)?
            }
            Action::Show { name } => {
                let name = name
                    .filter(|n| n.contains('/'))
                    .unwrap_or_else(|| "index.html".into());
                if name.contains('/') {
                    self.read_file(&scope, &name)?;
                }
                let place = self.location(&scope, &name, false)?;
                if place.folder.is_none() {
                    return Err(Error::Missing.into());
                }
                return show_folder(&place.path);
            }
            #[cfg(feature = "web-host")]
            Action::ShowDownloads {} => {
                if self.terminal || self.relay.is_some() || self.projects.is_none() {
                    return Err(Failure::Forbidden);
                }
                if !connected() {
                    return Err(Failure::Disconnected);
                }
                return show_folder(&download::directory(&download::home()?, false)?.path);
            }
            _ => return Err(Error::Invalid.into()),
        };
        Ok(json!({"file":file}))
    }
}
