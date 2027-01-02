//! File mode is opt-in. The final URL, declared media type and body must
//! agree. A server-supplied filename is never used as a path or extension.
use super::{Transfer, allowed, bounded, get, mime, transfer};
use reqwest::{Client, StatusCode, Url, header};
use std::sync::LazyLock;

use crate::store::native::workspace::download::{EXTENSIONS, LIMIT};
const SIZE: &str = "Файл пуст или больше 10 МиБ.";
const MISMATCH: &str = "Не удалось подтвердить формат файла. Проверьте ссылку и расширение.";

pub enum DownloadResponse {
    Redirect(Url),
    Html(String),
    File(Vec<u8>),
}

pub fn file_extension(url: &Url) -> Option<&'static str> {
    if url.scheme() != "https" || !allowed(url) {
        return None;
    }
    let (_, ext) = url.path_segments()?.next_back()?.rsplit_once('.')?;
    EXTENSIONS.into_iter().find(|e| ext.eq_ignore_ascii_case(e))
}

pub fn file_url(url: &Url) -> bool {
    file_extension(url).is_some()
}

pub async fn get_download(client: &Client, url: &Url) -> Result<DownloadResponse, &'static str> {
    if url.scheme() != "https" || !allowed(url) {
        return Err("Для загрузки укажите публичную ссылку HTTPS без параметров.");
    }
    let Some(ext) = file_extension(url) else {
        return Ok(match get(client, url).await? {
            super::Response::Redirect(url) => DownloadResponse::Redirect(url),
            super::Response::Html(text) => DownloadResponse::Html(text),
        });
    };
    match transfer(client, url, "*/*").await? {
        Transfer::Redirect(url) => Ok(DownloadResponse::Redirect(url)),
        Transfer::Body(response) => read_file(response, ext).await.map(DownloadResponse::File),
    }
}

async fn read_file(response: reqwest::Response, ext: &str) -> Result<Vec<u8>, &'static str> {
    let kind = mime(&response).to_ascii_lowercase();
    let headers = response.headers();
    if response.status() != StatusCode::OK
        || headers.contains_key(header::CONTENT_RANGE)
        || headers.get_all(header::CONTENT_TYPE).iter().count() != 1
        || headers
            .get_all(header::CONTENT_ENCODING)
            .iter()
            .any(|v| !v.as_bytes().eq_ignore_ascii_case(b"identity"))
        || !matches!(
            (ext, kind.as_str()),
            (_, "application/octet-stream")
                | ("txt" | "csv" | "json", "text/plain")
                | (
                    "csv",
                    "text/csv" | "application/csv" | "application/vnd.ms-excel"
                )
                | ("json", "application/json" | "text/json")
                | ("pdf", "application/pdf")
                | ("png", "image/png")
                | ("jpg" | "jpeg", "image/jpeg" | "image/jpg")
                | ("webp", "image/webp")
        )
    {
        return Err(MISMATCH);
    }
    let bytes = bounded(response, LIMIT, SIZE).await?;
    if bytes.is_empty() {
        return Err(SIZE);
    }
    if !matches_format(ext, &bytes) {
        return Err(MISMATCH);
    }
    Ok(bytes)
}

// Check signatures and common error-page disguises, without decoding images
// or executing anything. Saved bytes, including text BOM and CRLF, stay intact.
fn matches_format(ext: &str, data: &[u8]) -> bool {
    match ext {
        "pdf" => {
            data.starts_with(b"%PDF-")
                && data[data.len().saturating_sub(1024)..]
                    .windows(5)
                    .any(|s| s == b"%%EOF")
        }
        "png" => {
            data.starts_with(b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR")
                && data.ends_with(b"IEND\xaeB\x60\x82")
        }
        "jpg" | "jpeg" => data.starts_with(b"\xff\xd8\xff") && data.ends_with(b"\xff\xd9"),
        "webp" => {
            data.starts_with(b"RIFF")
                && data.get(8..15) == Some(b"WEBPVP8")
                && matches!(data.get(15), Some(b' ' | b'L' | b'X'))
        }
        "txt" | "csv" | "json" => {
            let Ok(raw) = std::str::from_utf8(data) else {
                return false;
            };
            let text = raw.trim_start_matches('\u{feff}').trim();
            if ext == "json" {
                return serde_json::from_str::<serde::de::IgnoredAny>(text).is_ok();
            }
            static SCRIPT: LazyLock<regex::Regex> = LazyLock::new(|| {
                regex::Regex::new(r"(?i)^(?:<|#!|MZ|%PDF-|javascript:|@echo\s+off\b)|<(?:script|iframe|html|body|svg)\b").unwrap()
            });
            !text.is_empty()
                && !SCRIPT.is_match(text)
                && !data
                    .iter()
                    .any(|b| b.is_ascii_control() && !b.is_ascii_whitespace())
        }
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn response(mime: &str, data: &[u8]) -> reqwest::Response {
        hyper::Response::builder()
            .header(header::CONTENT_TYPE, mime)
            .body(data.to_vec())
            .unwrap()
            .into()
    }

    #[test]
    fn only_a_public_https_path_can_name_a_file() {
        let url = Url::parse("https://docs.example.org/books/RFC4180.TXT").unwrap();
        assert_eq!(file_extension(&url), Some("txt"));
        for raw in [
            "http://docs.example.org/note.txt",
            "https://127.0.0.1/note.txt",
            "https://docs.example.org/note.txt?private",
            "https://docs.example.org/note.txt.exe",
            "https://docs.example.org/note.txt/",
            "https://docs.example.org/note.txt%00",
            "https://docs.example.org/a.svg",
            "https://docs.example.org/a.js",
        ] {
            assert!(!file_url(&Url::parse(raw).unwrap()), "{raw}");
        }
    }

    #[tokio::test]
    async fn uses_the_original_bytes_and_checks_signatures_for_generic_responses() {
        let cases: &[(&str, &[u8])] = &[
            ("txt", b"\xef\xbb\xbfRFC 4180\r\n\x0c\r\n"),
            ("json", br#"{"price": 7}"#),
            ("csv", b"time,price\r\n1,7\r\n"),
            ("pdf", b"%PDF-1.6\n...\n%%EOF\n"),
            ("png", b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR...IEND\xaeB\x60\x82"),
            ("jpg", b"\xff\xd8\xff\xe0...\xff\xd9"),
            ("jpeg", b"\xff\xd8\xff\xe1...\xff\xd9"),
            ("webp", b"RIFF....WEBPVP8L..."),
        ];
        for (ext, bytes) in cases {
            let file = response("application/octet-stream", bytes);
            assert_eq!(read_file(file, ext).await.unwrap(), *bytes, "{ext}");
        }
        let text = response("Text/Plain; charset=utf-8", b"RFC 4180");
        assert_eq!(read_file(text, "txt").await.unwrap(), b"RFC 4180");
    }

    #[tokio::test]
    async fn rejects_disguised_files_partial_responses_and_oversized_content() {
        for (ext, mime, body) in [
            ("txt", "text/html", "sign in"),
            ("txt", "text/plain", "\u{feff} \n<!DOCTYPE html>"),
            ("txt", "text/javascript", "alert(1)"),
            ("csv", "text/csv", "hello\n<ScRiPt>alert(1)</script>"),
            ("txt", "application/octet-stream", "#!/bin/sh"),
            ("txt", "text/plain", "data\0data"),
            ("pdf", "application/pdf", "%PDF-1.6 truncated"),
            ("jpg", "image/jpeg", "not a photo"),
            ("json", "text/plain", "{oops}"),
        ] {
            assert_eq!(
                read_file(response(mime, body.as_bytes()), ext).await,
                Err(MISMATCH)
            );
        }
        let partial = hyper::Response::builder()
            .status(206)
            .header(header::CONTENT_TYPE, "text/plain")
            .body("a")
            .unwrap();
        assert_eq!(read_file(partial.into(), "txt").await, Err(MISMATCH));
        let ambiguous = hyper::Response::builder()
            .header(header::CONTENT_TYPE, "text/plain")
            .header(header::CONTENT_TYPE, "text/javascript")
            .body("alert(1)")
            .unwrap();
        assert_eq!(read_file(ambiguous.into(), "txt").await, Err(MISMATCH));
        assert_eq!(
            read_file(response("text/plain", b""), "txt").await,
            Err(SIZE)
        );
        let big = hyper::Response::builder()
            .header(header::CONTENT_TYPE, "text/plain")
            .body(vec![b'a'; LIMIT + 1])
            .unwrap();
        assert_eq!(read_file(big.into(), "txt").await, Err(SIZE));
    }
}
