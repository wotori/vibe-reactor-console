use std::{
    ffi::OsString,
    fs::File,
    io::{self, Read},
    path::{Path, PathBuf},
};

const USAGE: &str = "plasma-reactor [--wireframe] [--mock-events] [--listen PORT] [--source FILE] [--qwen [TASK]]\n\
    --qwen [TASK]  Follow QwenRunner privately (default ~/Desktop/task.txt), H offers an idea on macOS, Enter toggles Chrome\n\
    --mock-events  Generate a demo API signal every four seconds\n\
    --wireframe    Start with the wireframe material\n\
    --listen PORT  Receive work.message events on 127.0.0.1\n\
    --source FILE  Type this local UTF-8 file in the source panel\n\
    1  Code simulator     2  Qwen agent     Tab  Toggle panel\n\
    W  Switch plasma/wireframe     Space  Pulse     Esc  Quit";

#[derive(Default)]
pub struct Options {
    pub mock_events: bool,
    pub wireframe: bool,
    pub port: Option<u16>,
    pub source: Option<PathBuf>,
    pub qwen: Option<OsString>,
}

impl Options {
    pub fn parse(args: impl Iterator<Item = OsString>) -> Result<Option<Self>, String> {
        let mut args = args.peekable();
        let mut options = Self::default();
        while let Some(arg) = args.next() {
            if arg == "--help" || arg == "-h" {
                println!("{USAGE}");
                return Ok(None);
            } else if arg == "--wireframe" {
                options.wireframe = true;
            } else if arg == "--qwen" {
                if options.qwen.is_some() {
                    return Err("Select only one Qwen task".into());
                }
                options.qwen = Some(
                    args.next_if(|v| !v.to_string_lossy().starts_with('-'))
                        .unwrap_or_default(),
                );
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
        if options.qwen.is_some()
            && (options.mock_events || options.port.is_some() || options.source.is_some())
        {
            return Err(
                "--qwen uses an isolated feed. Omit --mock-events, --listen and --source".into(),
            );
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn qwen_is_explicit_and_cannot_mix_inputs() {
        let parse = |args: &str| Options::parse(args.split_whitespace().map(OsString::from));
        assert!(parse("").unwrap().unwrap().qwen.is_none());
        let defaults = parse("--qwen --wireframe").unwrap().unwrap();
        assert!(defaults.wireframe && defaults.qwen.unwrap().is_empty());
        assert_eq!(
            parse("--wireframe --qwen file")
                .unwrap()
                .unwrap()
                .qwen
                .unwrap(),
            "file"
        );
        for flags in [
            "--qwen --mock-events",
            "--listen 0 --qwen",
            "--qwen --source f",
            "--qwen --qwen",
        ] {
            assert!(parse(flags).is_err());
        }
    }
}
