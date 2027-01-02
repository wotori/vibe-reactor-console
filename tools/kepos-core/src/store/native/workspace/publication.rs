//! Crash evidence across the filesystem / SQLite boundary. A prepared record
//! contains only relative names or explicit user paths and SHA-256 digests.
//! Inspection does not restore a grant and never repairs or replays a write.
use super::{Error, Failure, Host, Scope};
use crate::store::journal::{self, Job};
use rusqlite::OptionalExtension;
use serde::Deserialize;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Change {
    name: String,
    before: Option<String>,
    after: String,
}

pub(in crate::store::native) fn change(prior: &super::Snapshot, source: &str) -> Value {
    json!({"name":prior.name,"before":prior.version,"after":format!("{:x}",Sha256::digest(source.as_bytes()))})
}

impl Host {
    pub(in crate::store::native) fn prepare_files(
        &self,
        request: &str,
        scope: &Scope,
        changes: Vec<Value>,
    ) -> Result<(), Error> {
        let guard = self.writer.begin()?;
        let job = Job::Prepare {
            request: request.into(),
            id: scope.id.clone(),
            branch: scope.branch.clone(),
            stamp: super::super::now()?,
            paths: Value::Array(changes).to_string(),
        };
        journal::apply(guard.journal(), job)?;
        guard.finish()
    }

    fn digest_on_disk(&self, scope: &Scope, name: &str) -> Result<Option<String>, Error> {
        #[cfg(feature = "web-host")]
        if let Some(leaf) = super::download::download_leaf(name) {
            if self.relay.is_some() {
                return Err(Error::Invalid);
            }
            return super::download::on_disk(&super::download::home()?, leaf);
        }
        let place = self.location(scope, name, false)?;
        let Some(folder) = place.folder else {
            return Ok(None);
        };
        if folder.absent(&place.leaf)? {
            return Ok(None);
        }
        Ok(folder.read(name, &place.leaf)?.version)
    }

    pub(in crate::store::native) fn inspect_files(&self) -> Result<Value, Failure> {
        let db = self.reader.connect(false)?;
        self.reader.verify(&db)?;
        let mut query = db.prepare(
            "SELECT request,chat,branch,stamp,paths FROM owner_receipts
             WHERE turn IS NULL AND paths IS NOT NULL ORDER BY stamp DESC LIMIT 64",
        )?;
        let mut cursor = query.query([])?;
        let mut items = vec![];
        while let Some(row) = cursor.next()? {
            let request: String = row.get(0)?;
            let id: String = row.get(1)?;
            let branch: String = row.get(2)?;
            let stamp: i64 = row.get(3)?;
            let paths: String = row.get(4)?;
            let scope = Scope::new(&id, &branch);
            let changes: Vec<Change> =
                serde_json::from_str(&paths).map_err(|_| Error::Incompatible)?;
            let mut files = vec![];
            for change in changes.into_iter().take(6) {
                let state = match scope
                    .as_ref()
                    .ok()
                    .and_then(|s| self.digest_on_disk(s, &change.name).ok())
                {
                    Some(digest) if digest == change.before => "original",
                    Some(Some(digest)) if digest == change.after => "published",
                    Some(_) => "different",
                    None => "unavailable",
                };
                files.push(json!({"name":change.name,"state":state}));
            }
            items.push(
                json!({"requestId":request,"id":id,"branch":branch,"stamp":stamp,"files":files}),
            );
        }
        Ok(json!({"items":items}))
    }

    pub(in crate::store::native) fn checked_files(&self, request: &str) -> Result<Value, Failure> {
        // Can't acknowledge a publication in progress. This also serializes
        // inspection acknowledgements with background commits.
        let _slot = self.try_slot()?;
        let guard = self.writer.begin()?;
        let db = guard.journal();
        let claimed = db
            .query_row(
                "SELECT digest,chat,branch,stamp FROM owner_runs WHERE request=?",
                [request],
                |r| {
                    Ok((
                        r.get::<_, Vec<u8>>(0)?,
                        r.get::<_, String>(1)?,
                        r.get::<_, String>(2)?,
                        r.get::<_, i64>(3)?,
                    ))
                },
            )
            .optional()?;
        if journal::apply(
            db,
            Job::Forget {
                request: request.to_owned(),
            },
        )? != 1
        {
            return Err(Error::Stale.into());
        }
        // Deleting a receipt normally cascades to its request claim. An
        // acknowledgement must never make this interrupted request reusable.
        if let Some((digest, id, branch, stamp)) = claimed {
            db.execute("INSERT OR IGNORE INTO owner_runs(request,digest,chat,branch,stamp) VALUES(?,?,?,?,?)",rusqlite::params![request,digest,id,branch,stamp])?;
        }
        guard.finish()?;
        Ok(json!({}))
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::native::{
        requests::{self, Identity},
        tests::fixture,
        uuid,
        workspace::Selection,
    };
    use std::{fs, os::unix::fs::symlink};
    #[test]
    fn crash_evidence_never_restores_a_permission_or_exposes_contents() {
        fixture(|host| {
            let req = uuid().unwrap();
            let id = uuid().unwrap();
            let query = json!({"requestId":req});
            let token = Identity::new("/turn", &query).unwrap();
            token.claim(host, &id, "root").unwrap();
            let scope = Scope::new(&id, "root").unwrap();
            let prior = host
                .snapshot_file(
                    &scope,
                    Selection {
                        name: "entry.txt".into(),
                        version: None,
                    },
                )
                .unwrap();
            host.prepare_files(&req, &scope, vec![change(&prior, "private-body")])
                .unwrap();
            let read = || {
                let reopened = Host::open(host.profile()).unwrap();
                let report = reopened.inspect_files().unwrap();
                assert!(!report.to_string().contains("private-body"));
                report["items"][0]["files"][0]["state"].clone()
            };
            assert_eq!(read(), "original");
            host.publish_file(&scope, &prior, "private-body").unwrap();
            assert_eq!(read(), "published");
            let path = host
                .reader
                .directory
                .join("files")
                .join(&id)
                .join("root/entry.txt");
            fs::write(&path, "changed").unwrap();
            assert_eq!(read(), "different");
            fs::rename(&path, path.with_extension("data")).unwrap();
            symlink(path.with_extension("data"), &path).unwrap();
            assert_eq!(read(), "unavailable");
            let lock = host.try_slot().unwrap();
            assert_eq!(host.checked_files(&req), Err(Failure::Busy));
            drop(lock);
            host.checked_files(&req).unwrap();
            assert!(read().is_null());
            assert_eq!(
                requests::status(host, &query).unwrap()["state"],
                "unconfirmed"
            );
            assert!(token.claim(host, &id, "root").is_err());
            assert!(path.is_symlink());
        })
    }
}
