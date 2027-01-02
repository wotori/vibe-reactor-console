//! Public, unauthenticated GETs only. Resolve once per walk, pin the vetted
//! addresses and recheck every hop before sending. No ambient proxy or cookies.
mod download;
pub(super) use download::{DownloadResponse, file_extension, file_url, get_download};
use reqwest::{Client, Url, header, redirect};
use std::{
    net::{IpAddr, SocketAddr},
    time::Duration,
};

const MAX_BYTES: usize = 512 * 1024;
pub(super) const INVALID: &str = "Укажите одну публичную ссылку http:// или https:// без параметров, пароля и нестандартного порта.";
const PRIVATE: &str = "Локальные и служебные адреса недоступны для поиска по сайту.";
const OFFLINE: &str = "Не удалось получить страницу. Проверьте адрес и доступность сайта.";
const FORMAT: &str = "Нужна HTML-страница в UTF-8 размером до 512 КиБ.";

pub(super) fn allowed(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https")
        && url.port().is_none()
        && url.username().is_empty()
        && url.password().is_none()
        && url.query().is_none()
        && url.as_str().len() <= 768
        && url.domain().is_some_and(|host| {
            host.contains('.')
                && !host.ends_with('.')
                && ![
                    ".localhost",
                    ".local",
                    ".internal",
                    ".lan",
                    ".home.arpa",
                    ".onion",
                ]
                .iter()
                .any(|s| host.ends_with(s))
        })
}

pub(super) fn follow(base: &Url, raw: &str) -> Option<Url> {
    if raw.len() > 1024 || raw.trim().is_empty() || raw.contains('\\') {
        return None;
    }
    let mut url = base.join(raw).ok()?;
    url.set_fragment(None);
    (allowed(&url)
        && url.host_str() == base.host_str()
        && (base.scheme() == url.scheme() || url.scheme() == "https"))
        .then_some(url)
}

fn public(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(ip) => !matches!(
            ip.octets(),
            [0 | 10 | 127 | 224..=255, ..]
                | [100, 64..=127, ..]
                | [169, 254, ..]
                | [172, 16..=31, ..]
                | [192, 0, 0 | 2, _]
                | [192, 88, 99, _]
                | [192, 168, ..]
                | [198, 18 | 19, ..]
                | [198, 51, 100, _]
                | [203, 0, 113, _]
        ),
        IpAddr::V6(ip) => {
            matches!(ip.segments()[0], 0x2000..=0x3fff)
                && !matches!(
                    ip.segments(),
                    [0x2001, 0..=0x1ff | 0xdb8, ..] | [0x2002, ..] | [0x3fff, 0..=0xfff, ..]
                )
        }
    }
}

pub(super) enum Response {
    Redirect(Url),
    Html(String),
}

pub(super) async fn connect(url: &Url) -> Result<Client, &'static str> {
    if !allowed(url) {
        return Err(INVALID);
    }
    let host = url.domain().ok_or(INVALID)?;
    // Zero lets reqwest choose 80 or 443 for an HTTP -> HTTPS upgrade.
    let addresses: Vec<SocketAddr> = tokio::net::lookup_host((format!("{host}."), 0))
        .await
        .map_err(|_| OFFLINE)?
        .collect();
    if addresses.is_empty() {
        return Err(OFFLINE);
    }
    if !addresses.iter().all(|a| public(a.ip())) {
        return Err(PRIVATE);
    }
    Client::builder()
        .no_proxy()
        .http1_only()
        .redirect(redirect::Policy::none())
        .retry(reqwest::retry::never())
        .referer(false)
        .resolve_to_addrs(host, &addresses)
        .connect_timeout(Duration::from_secs(3))
        .timeout(Duration::from_secs(6))
        .user_agent("Kepos/1.0 (user-requested HTML reader)")
        .build()
        .map_err(|_| OFFLINE)
}

enum Transfer {
    Redirect(Url),
    Body(reqwest::Response),
}

async fn transfer(
    client: &Client,
    url: &Url,
    accept: &'static str,
) -> Result<Transfer, &'static str> {
    let response = client
        .get(url.clone())
        .header(header::ACCEPT, accept)
        .header(header::ACCEPT_ENCODING, "identity")
        .send()
        .await
        .map_err(|_| OFFLINE)?;
    if matches!(response.status().as_u16(), 301 | 302 | 303 | 307 | 308) {
        return response
            .headers()
            .get(header::LOCATION)
            .and_then(|v| v.to_str().ok())
            .and_then(|v| follow(url, v))
            .map(Transfer::Redirect)
            .ok_or(
                "Сайт перенаправляет на другой или недоступный адрес. Укажите конечную ссылку.",
            );
    }
    if !response.status().is_success() {
        return Err(OFFLINE);
    }
    Ok(Transfer::Body(response))
}

fn mime(response: &reqwest::Response) -> &str {
    response
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|s| s.to_str().ok())
        .unwrap_or("")
        .split(';')
        .next()
        .unwrap_or("")
        .trim()
}

async fn bounded(
    mut response: reqwest::Response,
    limit: usize,
    error: &'static str,
) -> Result<Vec<u8>, &'static str> {
    if response.content_length().is_some_and(|n| n > limit as u64) {
        return Err(error);
    }
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| OFFLINE)? {
        if chunk.len() > limit - bytes.len() {
            return Err(error);
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(bytes)
}

pub(super) async fn get(client: &Client, url: &Url) -> Result<Response, &'static str> {
    let response = match transfer(client, url, "text/html").await? {
        Transfer::Redirect(url) => return Ok(Response::Redirect(url)),
        Transfer::Body(response) => response,
    };
    if !mime(&response).eq_ignore_ascii_case("text/html") {
        return Err(FORMAT);
    }
    String::from_utf8(bounded(response, MAX_BYTES, FORMAT).await?)
        .map(Response::Html)
        .map_err(|_| FORMAT)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_public_routes_and_same_host_upgrades() {
        for addr in [
            "127.0.0.1",
            "0.0.0.0",
            "10.3.4.5",
            "172.17.1.1",
            "100.64.5.5",
            "192.168.3.3",
            "169.254.169.254",
            "::1",
            "fc00::1",
            "fe80::1",
            "::ffff:7f00:1",
            "64:ff9b::1",
            "2002:7f00:1::",
            "2001:db8::1",
        ] {
            assert!(!public(addr.parse().unwrap()), "{addr}");
        }
        assert!(public("93.184.216.34".parse().unwrap()));
        assert!(public("2606:4700:4700::1111".parse().unwrap()));
        let start = Url::parse("http://docs.example.org/guide/").unwrap();
        let tls = follow(&start, "https://docs.example.org/").unwrap();
        assert_eq!(
            follow(&start, "../prices#sale").unwrap().as_str(),
            "http://docs.example.org/prices"
        );
        for raw in [
            "http://docs.example.org",
            "//other.example.org",
            "file:///tmp/x",
            "javascript:alert(1)",
            "https://x@docs.example.org",
            "//docs.example.org:8080",
            "?secret=1",
            "//127.0.0.1",
        ] {
            assert!(follow(&tls, raw).is_none(), "{raw}");
        }
    }
}
