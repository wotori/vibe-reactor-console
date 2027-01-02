//! Only the user's current instruction authorizes a transfer. Untrusted pages
//! contribute bounded link labels. The model can select a number or abstain,
//! but never supplies a URL, a filename, a command or the bytes to save.
use super::super::{Reason, agent::Artifact, project};
use super::{Emit, Failure, Input, Output, Problem, Request, Runner, fetch, html, with_client};
use crate::store::native::workspace::{Download, Scope};
use fetch::DownloadResponse;
use regex::Regex;
use reqwest::Url;
use serde::Deserialize;
use serde_json::json;
use std::{collections::HashSet, sync::LazyLock};
use tokio::time::{Instant, timeout_at};

const SYSTEM: &str = include_str!("../../../../../prompts/site-download-v1.txt");
const NO_MATCH: &str = "Не нашёл однозначной ссылки на нужный файл. Уточните название и формат или отправьте /download с прямой ссылкой HTTPS.";
const TYPE: &str = "Проверьте формат. Поддерживаются TXT, PDF, CSV, JSON, PNG, JPEG и WebP. Нужна ссылка с расширением файла.";
const STORAGE: &str = "Не удалось подготовить файл. Проверьте доступ к ~/Downloads/Kepos. Существующие файлы останутся без изменений.";
const MAX_VOTES: usize = 3;

pub(super) fn requested(task: &str) -> bool {
    // Match an instruction, not a quoted request or "find how to download".
    static START: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(
        r"(?i)^(?:(?:а|ты|можешь|можно|давай|пожалуйста|please|can you|could you)[,\s]+)*(?:скачай(?:те)?|скачать|загрузи(?:те)?|загрузить|download)\b"
    ).unwrap()
    });
    static COMPOUND: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(
        r"(?i)(?:\bи|\band|[,;])\s+(?:скачай(?:те)?|скачать|загрузи(?:те)?|загрузить|download)\b"
    ).unwrap()
    });
    START.is_match(task) || (super::ACTION.is_match(task) && COMPOUND.is_match(task))
}

fn format_ok(task: &str, url: &Url) -> bool {
    static TYPE_NAME: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"(?i)\b(?:txt|pdf|csv|json|png|jpe?g|webp|zip|exe|docx?|xlsx?|pptx?|epub|mp[34]|apk|dmg|tar|gz|svg|html?)\b").unwrap()
    });
    let Some(ext) = fetch::file_extension(url) else {
        return false;
    };
    let mut formats = TYPE_NAME.find_iter(task).peekable();
    formats.peek().is_none()
        || formats.any(|m| {
            let target = m.as_str().to_ascii_lowercase();
            target == ext || matches!((target.as_str(), ext), ("jpg", "jpeg") | ("jpeg", "jpg"))
        })
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Vote {
    id: usize,
}

fn decide(
    input: &Input,
    run: Runner,
    prompt: String,
    n: usize,
    output: &mut Output,
) -> Result<usize, Problem> {
    let schema = json!({"type":"object","properties":{"id":{"type":"integer","enum":(0..=n).collect::<Vec<_>>()}},
                       "required":["id"],"additionalProperties":false});
    let result = project::choose(input, SYSTEM, prompt, schema, run).map_err(|e| match e {
        Failure::Disconnected => Problem::Stopped,
        _ => Problem::Notice(
            "Не удалось выбрать ссылку. Проверьте локальную модель или укажите прямой адрес файла.",
        ),
    })?;
    if let Some(tokens) = result.tokens {
        output.tokens = Some(output.tokens.unwrap_or(0).saturating_add(tokens));
    }
    serde_json::from_str::<Vote>(&result.text)
        .ok()
        .filter(|vote| result.reason != Some(Reason::Length) && (1..=n).contains(&vote.id))
        .map(|vote| vote.id)
        .ok_or(Problem::Notice(NO_MATCH))
}

fn choose_link(
    req: &Request,
    page: html::Page,
    seen: &HashSet<Url>,
    budget: usize,
    vote: &mut impl FnMut(String, usize) -> Result<usize, Problem>,
) -> Result<Url, Problem> {
    let query = html::Query::new(&req.task);
    let mut unique = HashSet::new();
    let mut links = page
        .links
        .into_iter()
        .filter(|(link, _)| {
            !seen.contains(link)
                && unique.insert(link.clone())
                && (!fetch::file_url(link) || format_ok(&req.task, link))
        })
        .collect::<Vec<_>>();
    links.sort_by_cached_key(|(url, label)| {
        std::cmp::Reverse((
            query.score(&format!("{label} {}", url.path())),
            fetch::file_url(url),
        ))
    });
    let mut data = Vec::new();
    let mut left = budget;
    for (url, label) in links.iter().take(24) {
        let path = url.path();
        let short = if path.len() <= 150 {
            path
        } else {
            path.get(path.len() - 150..).unwrap_or_default()
        };
        let row = json!({"id":data.len()+1,"path":short,"label":label.chars().take(100).collect::<String>(),
                       "format":fetch::file_extension(url).unwrap_or("page")});
        let size = row.to_string().len();
        if size > left {
            break;
        }
        left -= size;
        data.push(row);
    }
    if data.is_empty() || req.task.is_empty() || req.task.chars().count() > 700 {
        return Err(Problem::Notice(NO_MATCH));
    }
    let prompt = json!({"request":req.task,"title":page.title,"links":data});
    let id = vote(prompt.to_string(), data.len())?;
    if !(1..=data.len()).contains(&id) {
        return Err(Problem::Notice(NO_MATCH));
    }
    Ok(links.swap_remove(id - 1).0)
}

fn locate(
    req: &Request,
    budget: usize,
    emit: &mut Emit<'_>,
    mut get: impl FnMut(&Url) -> Result<DownloadResponse, &'static str>,
    mut vote: impl FnMut(String, usize) -> Result<usize, Problem>,
) -> Result<(Url, Vec<u8>), Problem> {
    let mut seen = HashSet::new();
    let mut url = req.url.clone();
    let mut pages = 0;
    for _ in 0..8 {
        if url.scheme() != "https"
            || url.host_str() != req.url.host_str()
            || !fetch::allowed(&url)
            || !seen.insert(url.clone())
        {
            return Err(Problem::Notice(NO_MATCH));
        }
        let file = fetch::file_url(&url);
        if file && !format_ok(&req.task, &url) {
            return Err(Problem::Notice(TYPE));
        }
        if !file && pages >= MAX_VOTES {
            return Err(Problem::Notice(NO_MATCH));
        }
        let stage = if file {
            "Скачиваю файл…".to_string()
        } else {
            format!("Читаю сайт · {} из {MAX_VOTES}", pages + 1)
        };
        if !emit(json!({"stage":stage})) {
            return Err(Problem::Stopped);
        }
        match get(&url).map_err(Problem::Notice)? {
            DownloadResponse::File(bytes) if file => return Ok((url, bytes)),
            DownloadResponse::Redirect(next) => {
                if file && fetch::file_extension(&url) != fetch::file_extension(&next) {
                    return Err(Problem::Notice(TYPE));
                }
                url = next;
            }
            DownloadResponse::Html(raw) if !file => {
                pages += 1;
                if !emit(json!({"stage":"Выбираю файл по описанию…"})) {
                    return Err(Problem::Stopped);
                }
                url = choose_link(req, html::parse(&url, &raw), &seen, budget, &mut vote)?;
            }
            _ => return Err(Problem::Notice(TYPE)),
        }
    }
    Err(Problem::Notice(NO_MATCH))
}

pub(super) fn execute(
    req: &Request,
    branch: &str,
    input: &Input,
    output: &mut Output,
    emit: &mut Emit<'_>,
    run: Runner,
) -> Result<(), Failure> {
    let budget = match input.budget.context_tokens {
        Some(2048) => 1300,
        Some(4096) => 2500,
        _ => 4500,
    };
    let result = with_client(req, emit, |runtime, client, deadline, emit| {
        // The network budget includes DNS but not local inference.
        let mut left = deadline.saturating_duration_since(Instant::now());
        locate(
            req,
            budget,
            emit,
            |url| {
                let start = Instant::now();
                let response = runtime.block_on(async {
                    timeout_at(start + left, fetch::get_download(client, url))
                        .await
                        .unwrap_or(Err(super::DEADLINE))
                });
                left = left.saturating_sub(start.elapsed());
                response
            },
            |prompt, n| decide(input, run, prompt, n, output),
        )
    })
    .and_then(|(url, bytes)| {
        if !emit(json!({"stage":"Проверяю и сохраняю файл…"})) {
            return Err(Problem::Stopped);
        }
        let (stem, _) = url
            .path()
            .rsplit('/')
            .next()
            .and_then(|s| s.rsplit_once('.'))
            .ok_or(Problem::Notice(TYPE))?;
        let ext = fetch::file_extension(&url).ok_or(Problem::Notice(TYPE))?;
        let size = bytes.len();
        let file = Download::new(stem, ext, bytes).map_err(|_| Problem::Notice(STORAGE))?;
        Ok((url, size, file))
    });
    let (url, size, file) = match result {
        Err(Problem::Stopped) => return Err(Failure::Disconnected),
        Err(Problem::Notice(msg)) => {
            let outcome = if msg == NO_MATCH {
                "needs_input"
            } else {
                "failed"
            };
            output.execution = Some(json!({"mode":"agent","operation":"site","outcome":outcome}));
            output.complete = true;
            return output.push(msg.into(), emit);
        }
        Ok(saved) => saved,
    };
    let scope = Scope::new(&output.chat_id, branch)?;
    // Normal owner publication: journal, recheck branch, publish, commit,
    // then and only then stream the receipt. No editable file grant.
    output.text = format!(
        "**Файл скачан** · {size} байт\n\n`{}`\n\nSHA-256 · `{}`\n\n**Просмотренные страницы**\n[1] {url}",
        file.name(),
        file.digest()
    );
    output.artifact = Some(Artifact::Download(scope, file));
    output.execution = Some(json!({"mode":"agent","operation":"site","outcome":"completed"}));
    output.complete = true;
    Ok(())
}

#[cfg(test)]
mod tests;
