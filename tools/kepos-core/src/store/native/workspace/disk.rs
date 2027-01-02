//! Relative filesystem operations under one verified directory handle.
//! No symbolic links, hard-linked input, devices, executable permissions
//! or implicit overwrite. Publication is a same-directory atomic operation.
use super::{Error, Failure, uuid};
use rustix::fs::{self, AtFlags, Dir, FileType, Mode, OFlags};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    fs::File,
    io::{Read, Write},
    path::{Path, PathBuf},
};

const FLAGS: OFlags = OFlags::RDONLY
    .union(OFlags::CLOEXEC)
    .union(OFlags::NOFOLLOW)
    .union(OFlags::NONBLOCK);
const LIMIT: usize = 16384;

pub(super) struct Folder {
    fd: File,
    pub path: PathBuf,
}

#[derive(Clone, Debug, Serialize)]
pub(in crate::store::native) struct Snapshot {
    pub name: String,
    pub source: Option<String>,
    pub version: Option<String>,
    #[serde(skip)]
    pub identity: Option<(u64, u64)>,
}

pub(super) fn valid_source(source: &str) -> bool {
    !source.contains('\0') && source.encode_utf16().take(LIMIT + 1).count() <= LIMIT
}

pub(super) fn supported(leaf: &str) -> bool {
    leaf.len() <= 240 && crate::instruction::supported_leaf(leaf)
}

fn fs_error(err: rustix::io::Errno) -> Error {
    match err {
        rustix::io::Errno::EXIST | rustix::io::Errno::NOENT => Error::Stale,
        _ => Error::Invalid,
    }
}

impl Folder {
    pub fn open(root: &Path) -> Result<Self, Error> {
        let fd = fs::open(root, FLAGS | OFlags::DIRECTORY, Mode::empty()).map_err(fs_error)?;
        Ok(Self {
            fd: fd.into(),
            path: root.into(),
        })
    }
    pub fn descend(&mut self, segment: &str, create: bool) -> Result<bool, Error> {
        if segment.is_empty() || matches!(segment, "." | "..") || segment.contains('/') {
            return Err(Error::Invalid);
        }
        let open = || fs::openat(&self.fd, segment, FLAGS | OFlags::DIRECTORY, Mode::empty());
        let next = match open() {
            Ok(fd) => fd,
            Err(rustix::io::Errno::NOENT) if !create => return Ok(false),
            Err(rustix::io::Errno::NOENT) => {
                match fs::mkdirat(&self.fd, segment, Mode::from_raw_mode(0o700)) {
                    Ok(()) | Err(rustix::io::Errno::EXIST) => (),
                    Err(e) => return Err(fs_error(e)),
                }
                open().map_err(fs_error)?
            }
            Err(e) => return Err(fs_error(e)),
        };
        self.fd = next.into();
        self.path.push(segment);
        Ok(true)
    }
    pub fn list(&self) -> Result<Vec<String>, Error> {
        let mut names = vec![];
        for (i, item) in Dir::read_from(&self.fd).map_err(fs_error)?.enumerate() {
            if i >= 4096 {
                return Err(Error::Limit);
            }
            let item = item.map_err(fs_error)?;
            let Ok(name) = item.file_name().to_str() else {
                continue;
            };
            if supported(name) && self.identity(name).is_ok() {
                names.push(name.to_owned())
            }
        }
        names.sort();
        Ok(names)
    }
    pub fn absent(&self, name: &str) -> Result<bool, Error> {
        if !supported(name) {
            return Err(Error::Invalid);
        }
        match fs::statat(&self.fd, name, AtFlags::SYMLINK_NOFOLLOW) {
            Ok(_) => Ok(false),
            Err(rustix::io::Errno::NOENT) => Ok(true),
            Err(e) => Err(fs_error(e)),
        }
    }
    fn identity(&self, leaf: &str) -> Result<(u64, u64), Error> {
        self.stamp(leaf).map(|s| (s.0, s.1))
    }
    pub(super) fn stamp(&self, leaf: &str) -> Result<(u64, u64, i64, i64), Error> {
        if !supported(leaf) {
            return Err(Error::Invalid);
        }
        let st = fs::statat(&self.fd, leaf, AtFlags::SYMLINK_NOFOLLOW).map_err(fs_error)?;
        if FileType::from_raw_mode(st.st_mode) != FileType::RegularFile
            || st.st_nlink != 1
            || st.st_size > (LIMIT * 4) as i64
            || st.st_uid != rustix::process::getuid().as_raw()
        {
            return Err(Error::Invalid);
        }
        Ok((
            st.st_dev as u64,
            st.st_ino as u64,
            st.st_ctime as i64,
            st.st_ctime_nsec as i64,
        ))
    }
    pub fn read(&self, name: &str, leaf: &str) -> Result<Snapshot, Error> {
        let identity = self.identity(leaf)?;
        let file = File::from(fs::openat(&self.fd, leaf, FLAGS, Mode::empty()).map_err(fs_error)?);
        let st = fs::fstat(&file).map_err(fs_error)?;
        if (st.st_dev as u64, st.st_ino as u64) != identity
            || st.st_nlink != 1
            || FileType::from_raw_mode(st.st_mode) != FileType::RegularFile
        {
            return Err(Error::Stale);
        }
        let mut source = String::new();
        file.take((LIMIT * 4 + 1) as u64)
            .read_to_string(&mut source)
            .map_err(|_| Error::Invalid)?;
        if !valid_source(&source) {
            return Err(Error::Limit);
        }
        Ok(Snapshot {
            name: name.into(),
            version: Some(format!("{:x}", Sha256::digest(source.as_bytes()))),
            source: Some(source),
            identity: Some(identity),
        })
    }

    pub fn save(&self, prior: &Snapshot, leaf: &str, source: &str) -> Result<Snapshot, Failure> {
        if !supported(leaf) || !valid_source(source) || source.trim().is_empty() {
            return Err(Error::Invalid.into());
        }
        if leaf.to_ascii_lowercase().ends_with(".json")
            && serde_json::from_str::<serde_json::Value>(source).is_err()
        {
            return Err(Error::Invalid.into());
        }
        let identity = self.atomic_write(
            leaf,
            source.as_bytes(),
            prior.version.as_ref().map(|_| prior),
        )?;
        let saved = self.read(&prior.name, leaf)?;
        if saved.identity != Some(identity) || saved.source.as_deref() != Some(source) {
            return Err(Error::Stale.into());
        }
        Ok(saved)
    }

    fn atomic_write(
        &self,
        leaf: &str,
        bytes: &[u8],
        replace: Option<&Snapshot>,
    ) -> Result<(u64, u64), Error> {
        let tmp = format!(".write-{}", uuid()?);
        let mut file = File::from(
            fs::openat(
                &self.fd,
                tmp.as_str(),
                OFlags::CREATE | OFlags::EXCL | OFlags::WRONLY | OFlags::CLOEXEC | OFlags::NOFOLLOW,
                Mode::from_raw_mode(0o600),
            )
            .map_err(fs_error)?,
        );
        let publish = (|| -> Result<(), Error> {
            file.write_all(bytes)
                .and_then(|_| file.sync_all())
                .map_err(|_| Error::Unavailable)?;
            if let Some(prior) = replace {
                let current = self.read(&prior.name, leaf)?;
                if prior.identity != current.identity || prior.version != current.version {
                    return Err(Error::Stale);
                }
                fs::renameat(&self.fd, tmp.as_str(), &self.fd, leaf).map_err(fs_error)?;
            } else {
                fs::linkat(&self.fd, tmp.as_str(), &self.fd, leaf, AtFlags::empty())
                    .map_err(fs_error)?;
            }
            Ok(())
        })();
        let _ = fs::unlinkat(&self.fd, tmp.as_str(), AtFlags::empty());
        publish?;
        let written = fs::fstat(&file).map_err(fs_error)?;
        Ok((written.st_dev as u64, written.st_ino as u64))
    }
}

#[cfg(feature = "web-host")]
impl Folder {
    pub(super) fn owned_directory(&self) -> Result<(u64, u64), Error> {
        let st = fs::fstat(&self.fd).map_err(fs_error)?;
        if st.st_uid != rustix::process::getuid().as_raw() || st.st_mode & 0o022 != 0 {
            return Err(Error::Invalid);
        }
        Ok((st.st_dev as u64, st.st_ino as u64))
    }

    pub(super) fn create_download(&self, leaf: &str, bytes: &[u8]) -> Result<(), Error> {
        if !super::download::valid_leaf(leaf)
            || !(1..=super::download::LIMIT).contains(&bytes.len())
        {
            return Err(Error::Invalid);
        }
        self.atomic_write(leaf, bytes, None)?;
        Ok(())
    }

    pub(super) fn download_digest(&self, leaf: &str) -> Result<Option<String>, Error> {
        use super::download::{LIMIT, valid_leaf};
        if !valid_leaf(leaf) {
            return Err(Error::Invalid);
        }
        let stat = || fs::statat(&self.fd, leaf, AtFlags::SYMLINK_NOFOLLOW);
        let before = match stat() {
            Ok(st) => st,
            Err(rustix::io::Errno::NOENT) => return Ok(None),
            Err(e) => return Err(fs_error(e)),
        };
        let stamp = |st: &fs::Stat| {
            if FileType::from_raw_mode(st.st_mode) != FileType::RegularFile
                || st.st_nlink != 1
                || st.st_uid != rustix::process::getuid().as_raw()
                || st.st_mode & 0o111 != 0
                || !(1..=LIMIT as i64).contains(&st.st_size)
            {
                return Err(Error::Invalid);
            }
            Ok((
                st.st_dev,
                st.st_ino,
                st.st_ctime,
                st.st_ctime_nsec,
                st.st_size,
            ))
        };
        let expected = stamp(&before)?;
        let file = File::from(fs::openat(&self.fd, leaf, FLAGS, Mode::empty()).map_err(fs_error)?);
        if stamp(&fs::fstat(&file).map_err(fs_error)?)? != expected {
            return Err(Error::Stale);
        }
        let mut digest = Sha256::new();
        let size = std::io::copy(&mut file.take(LIMIT as u64 + 1), &mut digest)
            .map_err(|_| Error::Unavailable)?;
        if size != before.st_size as u64 || stamp(&stat().map_err(fs_error)?)? != expected {
            return Err(Error::Stale);
        }
        Ok(Some(format!("{:x}", digest.finalize())))
    }
}
