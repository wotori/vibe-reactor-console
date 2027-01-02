//! Foreground operations on one explicit public URL. Only Rust follows links.
//! Reading never writes files. Download selection is a separate, bounded vote.
mod download;
mod fetch;
mod html;
#[cfg(test)]
mod tests;
use super::{Failure, Input, Output, Runner};
use crate::chat::{Message, Role};
use fetch::{INVALID, Response};
use html::Query;
use regex::Regex;
use reqwest::Url;
use serde_json::{Value, json};
use std::{collections::HashSet, sync::LazyLock, time::Duration};
use tokio::time::{Instant, timeout_at};

const MAX_PAGES: usize = 5;
const DEADLINE: &str = "Сайт не ответил за отведённое время.";
const EMPTY: &str = "Не нашёл читаемого текста. Возможно, сайт загружает его через JavaScript. Попробуйте прямую ссылку на HTML-страницу.";
const SYSTEM: &str = include_str!("../../../../../prompts/site-v1.txt");
static ACTION: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
    r"(?i)^(?:(?:а|ты|можешь|можно|давай|пожалуйста|please|can you|could you)[, ]+)*(?:найди|найти|поищи|поискать|посмотри|посмотреть|почитай|прочитай|прочитать|открой|открыть|изучи|изучить|проверь|проверить|зайди|зайти|перейди|перейти|find|search|read|visit|browse|look up|check)\b"
).unwrap()
});
static DENY: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)\b(?:не|без|никогда|never|not|without|don't)\b").unwrap());

pub(super) struct Request {
    url: Url,
    task: String,
    download: bool,
}

pub(super) fn request(question: &str) -> Option<Result<Request, &'static str>> {
    let q = question.trim();
    let cmd = q.split_whitespace().next().unwrap_or("");
    let command = matches!(cmd, "/site" | "/download");
    let mut links = q
        .split_whitespace()
        .filter(|w| w.starts_with("https://") || w.starts_with("http://"));
    let Some(raw) = links.next() else {
        return command.then_some(Err(INVALID));
    };
    let instruction = q.strip_prefix(raw).unwrap_or(q).trim_start();
    // Never let a URL path, page content or a previous turn authorize a write.
    let task = if command { &q[cmd.len()..] } else { q }.replacen(raw, "", 1);
    let task = task.trim();
    let download = cmd == "/download" || download::requested(task);
    let unsafe_instruction = q.contains(['<', '>', '\x60']) || DENY.is_match(task);
    if download && unsafe_instruction {
        return Some(Err(
            "Неоднозначная команда. Для загрузки отправьте /download, адрес HTTPS и описание файла.",
        ));
    }
    if !command && !download && (unsafe_instruction || !ACTION.is_match(instruction)) {
        return None;
    }
    if links.next().is_some() {
        return Some(Err(INVALID));
    }
    let address = raw.trim_end_matches([',', '.', '!', '?', ';']);
    let Ok(mut url) = Url::parse(address) else {
        return Some(Err(INVALID));
    };
    url.set_fragment(None);
    if !fetch::allowed(&url) {
        return Some(Err(INVALID));
    }
    if download && url.scheme() != "https" {
        return Some(Err("Для скачивания нужна публичная ссылка HTTPS."));
    }
    Some(Ok(Request {
        url,
        download,
        task: if task.is_empty() && !download {
            "Кратко опиши содержание сайта.".into()
        } else {
            task.into()
        },
    }))
}

struct Read {
    pages: Vec<(Url, html::Page)>,
    incomplete: bool,
}
impl Read {
    fn context(&self, task: &str, limit: usize) -> String {
        let query = Query::new(task);
        let width = limit / self.pages.len();
        let pages: Vec<_> = self.pages.iter().enumerate().map(|(i, (_, page))| {
            json!({"id":i+1, "title":page.title, "excerpt":query.excerpt(&page.text,width)})
        }).collect();
        json!({"request":task,"pages":pages,"partial":self.incomplete}).to_string()
    }
    fn sources(&self) -> String {
        let mut footer = String::from("\n\n**Просмотренные страницы**");
        for (i, (url, _)) in self.pages.iter().enumerate() {
            footer.push_str(&format!("\n[{}] {url}", i + 1));
        }
        if self.incomplete {
            footer.push_str("\nЧасть страниц не удалось прочитать.")
        }
        footer
    }
}

type Emit<'a> = dyn FnMut(Value) -> bool + 'a;

#[derive(Debug)]
enum Problem {
    Stopped,
    Notice(&'static str),
}
fn walk(
    req: &Request,
    emit: &mut Emit<'_>,
    deadline: Instant,
    mut get: impl FnMut(&Url) -> Result<Response, &'static str>,
) -> Result<Read, Problem> {
    let query = Query::new(&req.task);
    let mut read = Read {
        pages: vec![],
        incomplete: false,
    };
    let mut queue = vec![(req.url.clone(), 0, 0)];
    let mut seen = HashSet::new();
    let mut error = EMPTY;
    let mut loaded = 0;
    for _ in 0..8 {
        if loaded >= MAX_PAGES || queue.is_empty() {
            break;
        }
        if Instant::now() >= deadline {
            error = DEADLINE;
            read.incomplete = true;
            break;
        }
        let (url, depth, _) = queue.remove(0);
        if !seen.insert(url.clone()) {
            continue;
        }
        if !emit(json!({"stage":format!("Читаю сайт · {} из {MAX_PAGES}",loaded+1)})) {
            return Err(Problem::Stopped);
        }
        let raw = match get(&url) {
            Err(message) => {
                error = message;
                read.incomplete = true;
                continue;
            }
            Ok(Response::Redirect(next)) => {
                if !seen.contains(&next) {
                    queue.retain(|(u, _, _)| *u != next);
                    queue.insert(0, (next, depth, 0));
                } else {
                    error = "Повторное перенаправление. Укажите прямой адрес страницы."
                }
                continue;
            }
            Ok(Response::Html(raw)) => raw,
        };
        loaded += 1;
        let mut page = html::parse(&url, &raw);
        if depth < 2 {
            for (link, label) in page.links.drain(..) {
                if seen.contains(&link) || queue.iter().any(|(u, _, _)| u == &link) {
                    continue;
                }
                let score = query.score(&format!("{label} {}", link.path()));
                queue.push((link, depth + 1, score));
            }
            queue.sort_by_key(|(_, depth, score)| (std::cmp::Reverse(*score), *depth));
            queue.truncate(128);
        }
        if page.text.trim().is_empty() {
            read.incomplete = true;
        } else {
            read.pages.push((url, page))
        }
    }
    if read.pages.is_empty() {
        return Err(Problem::Notice(error));
    }
    Ok(read)
}

fn with_client<T>(
    req: &Request,
    emit: &mut Emit<'_>,
    work: impl FnOnce(
        &tokio::runtime::Runtime,
        &reqwest::Client,
        Instant,
        &mut Emit<'_>,
    ) -> Result<T, Problem>,
) -> Result<T, Problem> {
    if !emit(json!({"stage":"Открываю сайт…"})) {
        return Err(Problem::Stopped);
    }
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .map_err(|_| Problem::Notice("Не удалось начать чтение сайта."))?;
    // The host streams stages via blocking_send. Only socket operations
    // may run inside block_on, never the owner's progress callback.
    let deadline = Instant::now() + Duration::from_secs(15);
    let client = runtime.block_on(async {
        timeout_at(deadline, fetch::connect(&req.url))
            .await
            .unwrap_or(Err(DEADLINE))
    });
    let result = client
        .map_err(Problem::Notice)
        .and_then(|client| work(&runtime, &client, deadline, emit));
    runtime.shutdown_background();
    result
}

fn browse(req: &Request, emit: &mut Emit<'_>) -> Result<Read, Problem> {
    with_client(req, emit, |runtime, client, deadline, emit| {
        walk(req, emit, deadline, |url| {
            runtime.block_on(async {
                timeout_at(deadline, fetch::get(client, url))
                    .await
                    .unwrap_or(Err(DEADLINE))
            })
        })
    })
}

pub(super) fn execute(
    request: Result<Request, &'static str>,
    branch: &str,
    mut input: Input,
    output: &mut Output,
    emit: &mut Emit<'_>,
    run: Runner,
) -> Result<(), Failure> {
    if let Ok(req) = &request
        && req.download
    {
        return download::execute(req, branch, &input, output, emit, run);
    }
    let (req, read) = match request
        .map_err(Problem::Notice)
        .and_then(|req| browse(&req, emit).map(|p| (req, p)))
    {
        Ok(pair) => pair,
        Err(Problem::Stopped) => return Err(Failure::Disconnected),
        Err(Problem::Notice(msg)) => {
            output.execution = Some(json!({"mode":"agent","operation":"site","outcome":"failed"}));
            output.complete = true;
            return output.push(msg.into(), emit);
        }
    };
    if !emit(json!({"stage":"Сопоставляю источники…"})) {
        return Err(Failure::Disconnected);
    }
    input.plan.system = SYSTEM.into();
    input.checkpoint = None;
    input.history = None;
    input.context.memory = None;
    input.start = 0;
    let limit = match input.budget.context_tokens {
        Some(2048) => 1500,
        Some(4096) => 3100,
        _ => 6000,
    };
    input.context.messages = vec![Message {
        role: Role::User,
        content: read.context(&req.task, limit),
        images: None,
    }];
    run(input, output, emit)?;
    if !output.complete {
        return Err(Failure::Disconnected);
    }
    output.execution = Some(json!({"mode":"agent","operation":"site","outcome":"completed"}));
    let sources = read.sources();
    if output.units + sources.encode_utf16().count() <= 64000 {
        output.push(sources, emit)?
    }
    Ok(())
}
