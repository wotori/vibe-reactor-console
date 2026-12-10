//! Local, opt-in work event ingress. The window consumes a bounded queue and
//! never reads sockets. Each HTTP connection handles one length-delimited POST.
use std::{
    collections::VecDeque,
    error::Error,
    io::{self, Read, Write},
    net::{Ipv4Addr, TcpListener, TcpStream},
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
        mpsc::{self, Receiver, SyncSender, TrySendError},
    },
    thread::{self, JoinHandle},
    time::{Duration, Instant},
};

const MAX_HEADER: usize = 4 * 1024;
const MAX_BODY: usize = 4 * 1024;
const QUEUE_SIZE: usize = 64;
const RECENT_IDS: usize = 512;

#[derive(Debug)]
pub struct WorkEvent {
    pub id: String,
    pub source: String,
    pub demo: bool,
    pub received_at: Instant,
}

pub struct EventServer {
    port: u16,
    incoming: Receiver<WorkEvent>,
    stopping: Arc<AtomicBool>,
    worker: Option<JoinHandle<()>>,
}

impl EventServer {
    pub fn start(port: u16) -> Result<Self, Box<dyn Error>> {
        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, port))?;
        let port = listener.local_addr()?.port();
        listener.set_nonblocking(true)?;
        let (outgoing, incoming) = mpsc::sync_channel(QUEUE_SIZE);
        let stopping = Arc::new(AtomicBool::new(false));
        let stop = Arc::clone(&stopping);
        let worker = thread::Builder::new()
            .name("reactor-events".into())
            .spawn(move || {
                let mut recent = VecDeque::new();
                while !stop.load(Ordering::Relaxed) {
                    match listener.accept() {
                        Ok((mut stream, _)) => {
                            let reply = receive(&mut stream, &stop)
                                .map(|event| enqueue(event, &outgoing, &mut recent))
                                .unwrap_or_else(|error| error);
                            let _ = reply.write_to(&mut stream);
                        }
                        Err(error) if error.kind() == io::ErrorKind::WouldBlock => {
                            thread::park_timeout(Duration::from_millis(20));
                        }
                        Err(error) if error.kind() == io::ErrorKind::Interrupted => continue,
                        Err(_) => break,
                    }
                }
            })?;
        Ok(Self {
            port,
            incoming,
            stopping,
            worker: Some(worker),
        })
    }

    pub fn port(&self) -> u16 {
        self.port
    }

    pub fn try_recv(&self) -> Option<WorkEvent> {
        self.incoming.try_recv().ok()
    }
}

impl Drop for EventServer {
    fn drop(&mut self) {
        self.stopping.store(true, Ordering::Relaxed);
        if let Some(worker) = self.worker.take() {
            worker.thread().unpark();
            let _ = worker.join();
        }
    }
}

#[derive(Debug, PartialEq)]
enum Reply {
    Accepted,
    Duplicate,
    Invalid,
    Forbidden,
    NotFound,
    Method,
    Timeout,
    MissingLength,
    TooLarge,
    ContentType,
    Busy,
    HeaderTooLarge,
    Unavailable,
}

impl Reply {
    fn write_to(&self, stream: &mut TcpStream) -> io::Result<()> {
        let (status, body) = match self {
            Self::Accepted => ("202 Accepted", "accepted"),
            Self::Duplicate => ("200 OK", "duplicate"),
            Self::Invalid => ("400 Bad Request", "invalid_request"),
            Self::Forbidden => ("403 Forbidden", "origin_forbidden"),
            Self::NotFound => ("404 Not Found", "not_found"),
            Self::Method => ("405 Method Not Allowed", "post_required"),
            Self::Timeout => ("408 Request Timeout", "timeout"),
            Self::MissingLength => ("411 Length Required", "content_length_required"),
            Self::TooLarge => ("413 Content Too Large", "body_too_large"),
            Self::ContentType => ("415 Unsupported Media Type", "application_json_required"),
            Self::Busy => ("429 Too Many Requests", "queue_full"),
            Self::HeaderTooLarge => ("431 Request Header Fields Too Large", "headers_too_large"),
            Self::Unavailable => ("503 Service Unavailable", "unavailable"),
        };
        let payload = format!("{{\"status\":\"{body}\"}}\n");
        let allow = if *self == Self::Method {
            "Allow: POST\r\n"
        } else {
            ""
        };
        write!(
            stream,
            "HTTP/1.1 {status}\r\n{allow}Content-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{payload}",
            payload.len()
        )
    }
}

fn enqueue(
    event: WorkEvent,
    outgoing: &SyncSender<WorkEvent>,
    recent: &mut VecDeque<(String, String)>,
) -> Reply {
    let key = (event.source.clone(), event.id.clone());
    if recent.contains(&key) {
        return Reply::Duplicate;
    }
    match outgoing.try_send(event) {
        Ok(()) => {
            if recent.len() == RECENT_IDS {
                recent.pop_front();
            }
            recent.push_back(key);
            Reply::Accepted
        }
        Err(TrySendError::Full(_)) => Reply::Busy,
        Err(TrySendError::Disconnected(_)) => Reply::Unavailable,
    }
}

fn body_length(request: &httparse::Request<'_, '_>, port: u16) -> Result<usize, Reply> {
    if request.path != Some("/v1/events") {
        return Err(Reply::NotFound);
    }
    if request.method != Some("POST") {
        return Err(Reply::Method);
    }
    let mut length = None;
    let mut json = false;
    let mut local_host = false;
    for header in request.headers.iter() {
        let value = std::str::from_utf8(header.value)
            .map_err(|_| Reply::Invalid)?
            .trim();
        if header.name.eq_ignore_ascii_case("transfer-encoding") {
            return Err(Reply::Invalid);
        }
        if header.name.eq_ignore_ascii_case("origin") {
            return Err(Reply::Forbidden);
        }
        if header.name.eq_ignore_ascii_case("host") {
            if local_host
                || !(value.eq_ignore_ascii_case(&format!("localhost:{port}"))
                    || value == format!("127.0.0.1:{port}")
                    || (port == 80
                        && (value.eq_ignore_ascii_case("localhost") || value == "127.0.0.1")))
            {
                return Err(Reply::Invalid);
            }
            local_host = true;
        }
        if header.name.eq_ignore_ascii_case("content-length") {
            if length.is_some() || value.is_empty() || !value.bytes().all(|b| b.is_ascii_digit()) {
                return Err(Reply::Invalid);
            }
            length = Some(value.parse::<usize>().map_err(|_| Reply::TooLarge)?);
        }
        if header.name.eq_ignore_ascii_case("content-type") {
            let content_type = value.split(';').next().unwrap_or("").trim();
            if json || !content_type.eq_ignore_ascii_case("application/json") {
                return Err(Reply::ContentType);
            }
            json = true;
        }
    }
    if !local_host {
        return Err(Reply::Invalid);
    }
    if !json {
        return Err(Reply::ContentType);
    }
    let length = length.ok_or(Reply::MissingLength)?;
    if length > MAX_BODY {
        return Err(Reply::TooLarge);
    }
    Ok(length)
}

fn receive(stream: &mut TcpStream, stop: &AtomicBool) -> Result<WorkEvent, Reply> {
    stream
        .set_nonblocking(false)
        .map_err(|_| Reply::Unavailable)?;
    let timeout = Some(Duration::from_millis(100));
    stream
        .set_read_timeout(timeout)
        .map_err(|_| Reply::Unavailable)?;
    stream
        .set_write_timeout(timeout)
        .map_err(|_| Reply::Unavailable)?;
    let port = stream.local_addr().map_err(|_| Reply::Unavailable)?.port();
    let deadline = Instant::now() + Duration::from_secs(2);
    let mut bytes = Vec::new();
    let mut body_range = None;
    let mut chunk = [0; 1024];
    while !stop.load(Ordering::Relaxed) && Instant::now() < deadline {
        let n = match stream.read(&mut chunk) {
            Ok(0) => return Err(Reply::Invalid),
            Ok(n) => n,
            Err(err)
                if matches!(
                    err.kind(),
                    io::ErrorKind::TimedOut
                        | io::ErrorKind::WouldBlock
                        | io::ErrorKind::Interrupted
                ) =>
            {
                continue;
            }
            Err(_) => return Err(Reply::Invalid),
        };
        bytes.extend_from_slice(&chunk[..n]);
        if body_range.is_none() {
            let mut headers = [httparse::EMPTY_HEADER; 32];
            let mut request = httparse::Request::new(&mut headers);
            match request.parse(&bytes) {
                Ok(httparse::Status::Complete(start)) if start <= MAX_HEADER => {
                    let length = body_length(&request, port)?;
                    body_range = Some(start..start + length);
                }
                Ok(httparse::Status::Partial) if bytes.len() < MAX_HEADER => continue,
                Err(httparse::Error::TooManyHeaders) | Ok(_) => return Err(Reply::HeaderTooLarge),
                Err(_) => return Err(Reply::Invalid),
            }
        }
        if let Some(body) = body_range
            .as_ref()
            .and_then(|range| bytes.get(range.clone()))
        {
            return parse_event(body);
        }
    }
    Err(Reply::Timeout)
}

fn parse_event(body: &[u8]) -> Result<WorkEvent, Reply> {
    let value: serde_json::Value = serde_json::from_slice(body).map_err(|_| Reply::Invalid)?;
    if value["type"].as_str() != Some("work.message") {
        return Err(Reply::Invalid);
    }
    let field = |key: &str, max_bytes: usize| {
        value[key]
            .as_str()
            .filter(|s| {
                !s.trim().is_empty() && s.len() <= max_bytes && !s.chars().any(char::is_control)
            })
            .map(str::to_owned)
            .ok_or(Reply::Invalid)
    };
    let demo = match value.get("mode") {
        None => false,
        Some(mode) if mode == "live" => false,
        Some(mode) if mode == "demo" => true,
        Some(_) => return Err(Reply::Invalid),
    };
    Ok(WorkEvent {
        source: field("source", 64)?,
        id: field("id", 96)?,
        demo,
        received_at: Instant::now(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn post(server: &EventServer, body: &str) -> String {
        let port = server.port();
        let mut socket = TcpStream::connect((Ipv4Addr::LOCALHOST, port)).unwrap();
        write!(socket, "POST /v1/events HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{body}", body.len()).unwrap();
        let mut response = String::new();
        socket.read_to_string(&mut response).unwrap();
        response
    }

    #[test]
    fn accepted_once_then_port_released() {
        let server = EventServer::start(0).unwrap();
        let port = server.port();
        let body = r#"{"type":"work.message","id":"evt-1","source":"Работа"}"#;
        assert!(post(&server, body).starts_with("HTTP/1.1 202"));
        assert!(post(&server, body).starts_with("HTTP/1.1 200"));
        assert!(post(&server, "{}").starts_with("HTTP/1.1 400"));
        let event = server.try_recv().unwrap();
        assert_eq!(event.source, "Работа");
        assert_eq!(event.id, "evt-1");
        assert!(!event.demo);
        assert!(server.try_recv().is_none());
        drop(server);
        assert!(EventServer::start(port).is_ok());
    }

    #[test]
    fn requires_local_json_and_bounded_length() {
        for (extra, expected) in [
            ("Content-Length: 0", Ok(0)),
            ("Content-Length: 4097", Err(Reply::TooLarge)),
            (
                "Content-Length: 1\r\nContent-Length: 1",
                Err(Reply::Invalid),
            ),
            (
                "Content-Length: 0\r\nOrigin: http://localhost",
                Err(Reply::Forbidden),
            ),
        ] {
            let data = format!(
                "POST /v1/events HTTP/1.1\r\nHost: localhost:8765\r\nContent-Type: application/json\r\n{extra}\r\n\r\n"
            );
            let mut headers = [httparse::EMPTY_HEADER; 16];
            let mut request = httparse::Request::new(&mut headers);
            assert!(request.parse(data.as_bytes()).unwrap().is_complete());
            assert_eq!(body_length(&request, 8765), expected);
        }
    }

    #[test]
    fn overload_is_retryable_and_origin_stays_explicit() {
        let body = br#"{"type":"work.message","id":"evt-3","source":"chat","mode":"demo"}"#;
        let (tx, rx) = mpsc::sync_channel(1);
        let mut recent = VecDeque::new();
        assert_eq!(
            enqueue(parse_event(body).unwrap(), &tx, &mut recent),
            Reply::Accepted
        );
        let live = br#"{"type":"work.message","id":"evt-4","source":"chat"}"#;
        assert_eq!(
            enqueue(parse_event(live).unwrap(), &tx, &mut recent),
            Reply::Busy
        );
        assert!(rx.recv().unwrap().demo);
        assert_eq!(
            enqueue(parse_event(live).unwrap(), &tx, &mut recent),
            Reply::Accepted
        );
        assert!(!rx.recv().unwrap().demo);
    }
}
