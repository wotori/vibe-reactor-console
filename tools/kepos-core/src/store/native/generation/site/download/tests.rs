use super::super::request;
use super::*;
use serde_json::Value;

#[test]
fn only_an_explicit_instruction_enables_a_transfer() {
    for task in [
        "Скачай PDF с https://example.org/",
        "а ты можешь найти и скачать PDF на https://example.org/",
        "Найди на сайте https://example.org/ и скачай полный текст документа RFC 4180 в формате TXT",
        "https://example.org/ можешь скачать отчёт?",
        "Can you find and download the latest PDF from https://example.org/",
        "/download https://example.org/guide.pdf",
        "/site https://example.org/guide.txt Скачай этот текстовый файл и укажи его размер.",
    ] {
        assert!(request(task).unwrap().unwrap().download, "{task}");
    }
    for task in [
        "Найди на https://example.org/download ссылку",
        "Найди где скачать книгу на https://example.org/",
        "Прочитай «Скачай отчёт» https://example.org/",
        "/site https://example.org/ Не скачивай файл",
        "/site https://example.org/file.pdf",
        "Не скачай https://example.org/",
        "Перескажи: скачай файл https://example.org/",
        "https://example.org/download",
    ] {
        assert!(!matches!(request(task),Some(Ok(r)) if r.download), "{task}")
    }
    for task in [
        "/download",
        "/download http://example.org/test.txt",
        "Скачай https://example.org/test.txt?auth=x",
        "/download https://example.org/test.txt https://example.org/bar.txt",
        "Скачай https://127.0.0.1/test.txt",
    ] {
        assert!(matches!(request(task), Some(Err(_))), "{task}");
    }
}

#[test]
fn only_selected_same_host_file_is_requested() {
    let req = request("Найди и скачай отчёт PDF с https://example.org/")
        .unwrap()
        .unwrap();
    let mut calls = Vec::new();
    let mut decisions = 0;
    let (url, bytes) = locate(
        &req,
        2500,
        &mut |_| true,
        |u| {
            calls.push(u.path().to_string());
            Ok(match u.path() {
                "/" => DownloadResponse::Html(
                    r#"<a href="/news">Новости</a><a href="/docs">Отчёт</a>
                <a href="https://evil.example/offer.pdf">Отчёт</a>
                <a href="/report.csv">Другое</a><script>hidden</script>"#
                        .into(),
                ),
                "/docs" => DownloadResponse::Redirect(u.join("/print").unwrap()),
                "/print" => DownloadResponse::Html(
                    r#"<a href="/guide.pdf">Отчёт</a><a href="/guide.pdf#s">Ещё</a>"#.into(),
                ),
                "/guide.pdf" => DownloadResponse::File(b"checked".to_vec()),
                _ => panic!(),
            })
        },
        |task, n| {
            decisions += 1;
            assert!(
                !task.contains("evil.example")
                    && !task.contains("hidden")
                    && !task.contains("report.csv")
            );
            let data: Value = serde_json::from_str(&task).unwrap();
            assert_eq!(n, if decisions == 1 { 2 } else { 1 });
            assert_eq!(data["links"][0]["label"], "Отчёт");
            Ok(1)
        },
    )
    .unwrap();
    assert_eq!(url.path(), "/guide.pdf");
    assert_eq!(bytes, b"checked");
    assert_eq!(calls, ["/", "/docs", "/print", "/guide.pdf"]);
    assert_eq!(decisions, 2);
}

#[test]
fn no_model_generated_address_or_unlisted_candidate() {
    let req = request("/download https://example.org/ guide PDF")
        .unwrap()
        .unwrap();
    for id in [0, 2, usize::MAX] {
        assert!(matches!(
            locate(
                &req,
                1500,
                &mut |_| true,
                |u| {
                    assert_eq!(u.path(), "/");
                    Ok(DownloadResponse::Html(
                        r#"<a href="/doc.pdf">Guide</a>"#.into(),
                    ))
                },
                |_, _| Ok(id)
            ),
            Err(Problem::Notice(_))
        ));
    }
    for raw in [
        "https://example.org/",
        "https://other.example.org/book.pdf",
        "http://example.org/book.pdf",
        "https://example.org/book.txt",
    ] {
        assert!(matches!(
            locate(
                &req,
                1500,
                &mut |_| true,
                |u| {
                    assert_eq!(u.path(), "/");
                    Ok(DownloadResponse::Redirect(Url::parse(raw).unwrap()))
                },
                |_, _| panic!()
            ),
            Err(Problem::Notice(_))
        ));
    }
}

#[test]
fn direct_files_bypass_inference_and_honor_cancellation_and_type() {
    let mut req = request("/download https://example.org/guide.pdf")
        .unwrap()
        .unwrap();
    assert!(matches!(
        locate(&req, 2000, &mut |_| false, |_| panic!(), |_, _| panic!()),
        Err(Problem::Stopped)
    ));
    let (_, bytes) = locate(
        &req,
        2000,
        &mut |_| true,
        |_| Ok(DownloadResponse::File(vec![1])),
        |_, _| panic!(),
    )
    .unwrap();
    assert_eq!(bytes, vec![1]);
    req.task = "Скачай TXT".into();
    assert!(matches!(
        locate(&req, 2000, &mut |_| true, |_| panic!(), |_, _| panic!()),
        Err(Problem::Notice(TYPE))
    ));
}

#[test]
fn bounds_followup_decisions_even_when_the_site_keeps_linking() {
    let req = request("/download https://example.org/ manual")
        .unwrap()
        .unwrap();
    let mut calls = 0;
    assert!(matches!(
        locate(
            &req,
            2200,
            &mut |_| true,
            |_| {
                calls += 1;
                Ok(DownloadResponse::Html(format!(
                    r#"<a href="/{calls}">next</a>"#
                )))
            },
            |_, _| Ok(1)
        ),
        Err(Problem::Notice(_))
    ));
    assert_eq!(calls, MAX_VOTES);
}
