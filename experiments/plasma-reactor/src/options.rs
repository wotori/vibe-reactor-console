use std::{
    ffi::OsString,
    fs::File,
    io::{self, Read},
    path::{Path, PathBuf},
};

const USAGE: &str = "plasma-reactor [--wireframe] [--mock-events] [--listen PORT] [--source FILE]\n\
    --mock-events  Generate a demo API signal every four seconds\n\
    --wireframe    Start with the wireframe material\n\
    --listen PORT  Receive work.message events on 127.0.0.1\n\
    --source FILE  Type this local UTF-8 file in the source panel\n\
    W  Switch plasma/wireframe     Tab  Toggle the source panel     Space  Pulse     Esc  Quit";

#[derive(Default)]
pub struct Options {
    pub mock_events: bool,
    pub wireframe: bool,
    pub port: Option<u16>,
    pub source: Option<PathBuf>,
}

impl Options {
    pub fn parse(mut args: impl Iterator<Item = OsString>) -> Result<Option<Self>, String> {
        let mut options = Self::default();
        while let Some(arg) = args.next() {
            if arg == "--help" || arg == "-h" {
                println!("{USAGE}");
                return Ok(None);
            } else if arg == "--wireframe" {
                options.wireframe = true;
            } else if arg == "--mock-events" {
                options.mock_events = true;
            } else if arg == "--listen" {
                let value = args.next().ok_or("--listen requires a port")?;
                options.port = Some(
                    value
                        .to_str()
                        .and_then(|p| p.parse().ok())
                        .ok_or("Expected a port between 0 and 65535")?,
                );
            } else if arg == "--source" {
                options.source = Some(args.next().ok_or("--source requires a file path")?.into());
            } else {
                return Err(format!(
                    "Unknown argument {}\n{USAGE}",
                    arg.to_string_lossy()
                ));
            }
        }
        Ok(Some(options))
    }
}

pub fn load_source(path: &Path) -> io::Result<(String, String)> {
    const LIMIT: u64 = 512 * 1024;
    if !path.metadata()?.is_file() {
        return Err(io::Error::other("expected a regular UTF-8 source file"));
    }
    let mut bytes = Vec::new();
    File::open(path)?.take(LIMIT + 1).read_to_end(&mut bytes)?;
    if bytes.len() as u64 > LIMIT || bytes.contains(&0) {
        return Err(io::Error::other("expected a text file up to 512 KiB"));
    }
    let text =
        String::from_utf8(bytes).map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))?;
    let name = path
        .file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned();
    Ok((name, text))
}
