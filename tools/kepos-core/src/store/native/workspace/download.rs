//! Fixed local sink for already validated site downloads. Nothing is published
//! until the run owns its receipt. A download never grants an editor capability.
use super::{Error, Folder};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};

pub(in crate::store::native) const LIMIT: usize = 10 * 1024 * 1024;
pub(in crate::store::native) const EXTENSIONS: [&str; 8] =
    ["txt", "pdf", "csv", "json", "png", "jpg", "jpeg", "webp"];
const PREFIX: &str = "~/Downloads/Kepos/";

pub(super) fn home() -> Result<PathBuf, Error> {
    std::env::home_dir()
        .filter(|p| p.is_absolute())
        .ok_or(Error::Unavailable)
}

pub(super) fn directory(home: &Path, create: bool) -> Result<Folder, Error> {
    let mut folder = Folder::open(home)?;
    for segment in ["Downloads", "Kepos"] {
        if !folder.descend(segment, create)? {
            return Err(Error::Missing);
        }
        folder.owned_directory()?;
    }
    Ok(folder)
}

fn allowed(extension: &str) -> bool {
    EXTENSIONS.contains(&extension)
}

fn safe_byte(c: u8) -> bool {
    c.is_ascii_alphanumeric() || matches!(c, b'-' | b'_')
}

pub(super) fn valid_leaf(leaf: &str) -> bool {
    let Some((base, ext)) = leaf.rsplit_once('.') else {
        return false;
    };
    let Some((stem, tag)) = base.rsplit_once('-') else {
        return false;
    };
    allowed(ext)
        && (1..=64).contains(&stem.len())
        && stem.bytes().all(safe_byte)
        && tag.len() == 12
        && tag
            .bytes()
            .all(|c| c.is_ascii_digit() || matches!(c, b'a'..=b'f'))
}

pub(super) fn download_leaf(name: &str) -> Option<&str> {
    name.strip_prefix(PREFIX).filter(|leaf| valid_leaf(leaf))
}

pub(super) fn on_disk(home: &Path, leaf: &str) -> Result<Option<String>, Error> {
    match directory(home, false) {
        Ok(folder) => folder.download_digest(leaf),
        Err(Error::Missing) => Ok(None),
        Err(error) => Err(error),
    }
}

pub(in crate::store::native) struct Download {
    home: PathBuf,
    directory_id: (u64, u64),
    leaf: String,
    digest: String,
    existing: bool,
    bytes: Vec<u8>,
}

impl Download {
    pub fn new(stem: &str, extension: &str, bytes: Vec<u8>) -> Result<Self, Error> {
        Self::at(home()?, stem, extension, bytes)
    }

    fn at(home: PathBuf, stem: &str, extension: &str, bytes: Vec<u8>) -> Result<Self, Error> {
        if !allowed(extension) || bytes.is_empty() {
            return Err(Error::Invalid);
        }
        if bytes.len() > LIMIT {
            return Err(Error::Limit);
        }
        let digest = format!("{:x}", Sha256::digest(&bytes));
        let cleaned: String = stem
            .bytes()
            .filter(|&b| safe_byte(b))
            .take(64)
            .map(char::from)
            .collect();
        let stem = cleaned.trim_matches(['-', '_']);
        let stem = if stem.is_empty() { "download" } else { stem };
        let leaf = format!("{stem}-{}.{extension}", &digest[..12]);
        let folder = directory(&home, true)?;
        let prior = folder.download_digest(&leaf)?;
        if prior.as_ref().is_some_and(|hash| hash != &digest) {
            return Err(Error::Stale);
        }
        Ok(Self {
            home,
            directory_id: folder.owned_directory()?,
            leaf,
            digest,
            existing: prior.is_some(),
            bytes,
        })
    }

    pub fn name(&self) -> String {
        format!("{PREFIX}{}", self.leaf)
    }
    pub fn digest(&self) -> &str {
        &self.digest
    }

    pub fn change(&self) -> Value {
        json!({"name":self.name(),"before":self.existing.then_some(&self.digest),"after":self.digest})
    }

    pub fn publish(self) -> Result<(), Error> {
        let folder = directory(&self.home, false)?;
        if folder.owned_directory()? != self.directory_id {
            return Err(Error::Stale);
        }
        if !self.existing {
            // Another task may have just published the same content. In that case
            // only a full digest match on a single, owned regular file succeeds.
            match folder.create_download(&self.leaf, &self.bytes) {
                Ok(()) | Err(Error::Stale) => (),
                Err(e) => return Err(e),
            }
        }
        let current = directory(&self.home, false)?;
        if current.owned_directory()? != self.directory_id
            || current.download_digest(&self.leaf)?.as_deref() != Some(self.digest())
        {
            return Err(Error::Stale);
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        fs,
        os::unix::fs::{MetadataExt, symlink},
    };
    use tempfile::tempdir;

    #[test]
    fn download_bytes_are_private_idempotent_and_recoverable_by_hash() {
        let dir = tempdir().unwrap();
        let data = b"\x00\xff\x8a".repeat(30000);
        let prepare = || {
            Download::at(
                dir.path().into(),
                "../unsafe/Документ*",
                "pdf",
                data.clone(),
            )
        };
        let d = prepare().unwrap();
        let competing = prepare().unwrap();
        let hash = format!("{:x}", Sha256::digest(&data));
        let leaf = format!("unsafe-{}.pdf", &hash[..12]);
        let name = format!("{PREFIX}{leaf}");
        assert_eq!(d.name(), name);
        assert_eq!(d.digest(), hash);
        assert_eq!(d.change(), json!({"name":name,"before":null,"after":hash}));
        assert_eq!(on_disk(dir.path(), &leaf), Ok(None));
        let path = dir.path().join("Downloads/Kepos").join(&leaf);
        d.publish().unwrap();
        let st = fs::metadata(&path).unwrap();
        assert_eq!(st.mode() & 0o777, 0o600);
        assert_eq!(fs::read(&path).unwrap(), data);
        assert_eq!(
            on_disk(dir.path(), download_leaf(&name).unwrap()),
            Ok(Some(hash.clone()))
        );
        competing.publish().unwrap();
        let again = prepare().unwrap();
        assert_eq!(again.change()["before"], hash);
        again.publish().unwrap();
        assert_eq!(fs::metadata(&path).unwrap().ino(), st.ino());
        let pending = prepare().unwrap();
        fs::write(&path, "changed").unwrap();
        assert_eq!(pending.publish(), Err(Error::Stale));
        assert!(matches!(prepare(), Err(Error::Stale)));
        assert_eq!(fs::read(&path).unwrap(), b"changed");
        assert_ne!(on_disk(dir.path(), &leaf).unwrap().unwrap(), hash);
    }

    #[test]
    fn preflight_and_publish_reject_links_or_swapped_directories() {
        let dir = tempdir().unwrap();
        let root = dir.path();
        let other = tempdir().unwrap();
        let folder = root.join("Downloads/Kepos");
        let prepare = || Download::at(root.into(), "a", "txt", b"data".to_vec());
        symlink(other.path(), root.join("Downloads")).unwrap();
        assert!(prepare().is_err());
        assert!(!other.path().join("Kepos").exists());
        fs::remove_file(root.join("Downloads")).unwrap();
        let d = prepare().unwrap();
        let path = folder.join(&d.leaf);
        let file = other.path().join("target");
        fs::write(&file, b"data").unwrap();
        symlink(&file, &path).unwrap();
        assert!(prepare().is_err());
        assert!(d.publish().is_err());
        assert!(path.is_symlink());
        fs::remove_file(&path).unwrap();
        fs::hard_link(&file, &path).unwrap();
        assert!(prepare().is_err());
        fs::remove_file(&path).unwrap();
        let d = prepare().unwrap();
        fs::write(&path, b"other").unwrap();
        assert_eq!(d.publish(), Err(Error::Stale));
        assert_eq!(fs::read(&path).unwrap(), b"other");
        fs::remove_file(&path).unwrap();
        let d = prepare().unwrap();
        fs::rename(&folder, root.join("old")).unwrap();
        fs::create_dir(&folder).unwrap();
        assert_eq!(d.publish(), Err(Error::Stale));
        assert!(!path.exists());
        fs::remove_dir(&folder).unwrap();
        symlink(other.path(), &folder).unwrap();
        assert!(prepare().is_err());
    }

    #[test]
    fn validated_name_size_and_extension_are_required_even_for_recovery() {
        let dir = tempdir().unwrap();
        let prepare = |stem, ext, bytes| Download::at(dir.path().into(), stem, ext, bytes);
        for ext in ["sh", "js", "html", "../txt", "png.exe", ""] {
            assert!(prepare("doc", ext, vec![1]).is_err());
        }
        assert!(prepare("doc", "txt", vec![]).is_err());
        assert!(matches!(
            prepare("doc", "txt", vec![0; LIMIT + 1]),
            Err(Error::Limit)
        ));
        assert!(!dir.path().join("Downloads").exists());
        let fallback = prepare("../../..", "png", vec![1]).unwrap();
        assert!(fallback.leaf.starts_with("download-"));
        let long = prepare(&"a".repeat(1000), "webp", vec![1]).unwrap();
        assert_eq!(long.leaf.len(), 64 + 1 + 12 + 5);
        for suffix in [
            "foo",
            "../test-123456abcdef.txt",
            "file-abc.txt",
            "demo-123456abcdef.sh",
        ] {
            assert!(download_leaf(&format!("{PREFIX}{suffix}")).is_none());
            assert!(on_disk(dir.path(), suffix).is_err());
        }
    }

    #[test]
    fn reveal_action_cannot_supply_a_path() {
        use super::super::Operation;
        let mut op = json!({"id":"test","branch":"root","action":"showDownloads"});
        assert!(serde_json::from_value::<Operation>(op.clone()).is_ok());
        op["name"] = json!("~/other");
        assert!(serde_json::from_value::<Operation>(op).is_err());
    }
}
