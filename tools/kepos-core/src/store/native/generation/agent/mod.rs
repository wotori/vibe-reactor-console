//! Foreground agent adapter. Only the user's current instruction can nominate
//! a file. The model may decline, or edit the private draft using the installed
//! skills. Only a workflow receipt and a fresh SQLite reservation permit a save.
mod check;
mod draft;
mod editor;
pub(in crate::store::native) use editor::EditorConfig;
mod game;
pub(super) mod sdk_test;
#[cfg(feature = "web-host")]
mod tracing;
pub(in crate::store::native) use game::available as supports_probe;
pub(in crate::store::native) mod set;
#[cfg(test)]
mod tests;

use super::super::workspace::{self, Scope, Snapshot};
use super::{Error, Failure, Host, Input, Output, Runner, project};
use crate::{
    instruction::{self, Clause},
    intent::{self, Probe, Recovery, Resolution},
    policy::{Decision, Operation, Target},
    workflow::{self, Check, Observation, Response, Step, Workflow},
};
use serde::Deserialize;
use serde_json::{Value, json};

pub(super) enum Artifact {
    #[cfg(feature = "web-host")]
    Download(Scope, workspace::Download),
    Test(Scope, crate::project::sdk::Stamp, Snapshot, String),
    Batch(Scope, Vec<set::Member>),
    Single {
        scope: Scope,
        prior: Snapshot,
        source: Option<String>,
    },
}
impl Artifact {
    pub fn prepare(&self, host: &Host, request: &str) -> Result<(), Error> {
        let (scope, changes) = match self {
            #[cfg(feature = "web-host")]
            Self::Download(scope, download) => (scope, vec![download.change()]),
            Self::Test(scope, stamp, prior, source) => {
                if !stamp.matches(&std::env::home_dir().ok_or(Error::Unavailable)?) {
                    return Err(Error::Stale);
                }
                (scope, vec![workspace::publication::change(prior, source)])
            }
            Self::Batch(scope, rows) => {
                set::preflight(host, scope, rows)?;
                (
                    scope,
                    rows.iter()
                        .map(|row| workspace::publication::change(&row.prior, &row.after))
                        .collect(),
                )
            }
            Self::Single {
                scope,
                prior,
                source: Some(source),
            } => (scope, vec![workspace::publication::change(prior, source)]),
            _ => return Ok(()),
        };
        host.prepare_files(request, scope, changes)
    }
    pub fn publish(self, host: &Host) -> Result<Option<(Scope, Snapshot)>, Error> {
        let save = |scope: &Scope, prior: &Snapshot, source: &str| {
            host.publish_file(scope, prior, source)
                .map_err(|e| match e {
                    Failure::Store(e) => e,
                    _ => Error::Unavailable,
                })
        };
        match self {
            #[cfg(feature = "web-host")]
            Self::Download(_, download) => {
                download.publish()?;
                Ok(None)
            }
            Self::Test(scope, stamp, prior, source) => {
                if !stamp.matches(&std::env::home_dir().ok_or(Error::Unavailable)?) {
                    return Err(Error::Stale);
                }
                save(&scope, &prior, &source)?;
                Ok(None)
            }
            Self::Batch(scope, rows) => {
                set::preflight(host, &scope, &rows)?;
                for row in rows {
                    save(&scope, &row.prior, &row.after)?;
                }
                Ok(None)
            }
            Self::Single {
                scope,
                prior,
                source,
            } => {
                let file = if let Some(source) = source {
                    save(&scope, &prior, &source)?
                } else {
                    let file = host.read_file(&scope, &prior.name)?;
                    if file.version != prior.version || file.identity != prior.identity {
                        return Err(Error::Stale);
                    }
                    file
                };
                Ok(Some((scope, file)))
            }
        }
    }
}
pub(super) struct Task<'a> {
    pub host: &'a Host,
    pub question: &'a str,
    pub branch: &'a str,
    pub selection: project::Selection,
    pub run: Runner,
}

/// A checked but unpublished destination. Held only in this owner's memory
/// and usable only from the immediately following turn on the same branch.
#[derive(Clone)]
pub(super) struct Retry {
    name: String,
    question: String,
    check: bool,
    expected: Option<String>,
}

type Stream<'a> = dyn FnMut(Value) -> bool + 'a;

fn send(emit: &mut Stream<'_>, event: Value) -> Result<(), Failure> {
    emit(event).then_some(()).ok_or(Failure::Disconnected)
}

pub(super) fn clarify(
    output: &mut Output,
    emit: &mut Stream<'_>,
    message: &str,
) -> Result<(), Failure> {
    output.execution = Some(json!({"mode":"agent","outcome":"needs_input"}));
    output.complete = true;
    output.push(message.to_owned(), emit)
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Vote {
    #[serde(deserialize_with = "workflow::label")]
    tool: Decision,
    plan: Option<String>,
}

impl Task<'_> {
    pub(super) fn execute(
        mut self,
        input: Input,
        output: &mut Output,
        emit: &mut Stream<'_>,
        previous: Option<Retry>,
        retry: &mut Option<Retry>,
    ) -> Result<(), Failure> {
        let scope = Scope::new(&output.chat_id, self.branch)?;
        let Some(clause) = instruction::parse(self.question) else {
            return clarify(
                output,
                emit,
                if self.host.relay.is_some() {
                    "Укажите действие и имя файла без пути. Доступна только текущая ветка."
                } else {
                    "Укажите действие и имя файла. Файлы не изменены."
                },
            );
        };
        let file = match &clause {
            Clause::Edit(f) | Clause::Create(f) | Clause::Run(f) => Some(f),
            _ => None,
        };
        let selected = self.selection.target.take();
        let name = file.map_or("", |f| f.name.as_str());
        if self.host.relay.is_some()
            && (name.contains('/') || selected.as_ref().is_some_and(|t| t.name.contains('/')))
        {
            return clarify(
                output,
                emit,
                "Укажите имя файла без пути. Доступна только текущая ветка.",
            );
        }
        let target = match &selected {
            None => Target::None,
            Some(t)
                if name.is_empty()
                    || name == t.name
                    || (file.is_some_and(|f| f.traceback.is_some())
                        && workspace::same_home(name, &t.name)) =>
            {
                Target::Matched
            }
            _ => Target::Conflict,
        };
        let previous = previous.filter(|r| name.is_empty() || name == r.name);
        let Some(Resolution::IntentReady { intent }) = intent::resolve(Probe {
            action: clause.action(),
            target,
            recovery: match &previous {
                None => Recovery::Absent,
                Some(r) if r.check => Recovery::CheckAllowed,
                Some(_) => Recovery::DraftOnly,
            },
            previous: previous.is_some(),
            strategy: self.selection.strategy,
            max_repairs: self.selection.max_repairs,
        }) else {
            return clarify(
                output,
                emit,
                "Укажите имя файла из этой ветки или выберите его в редакторе. Файлы не изменены.",
            );
        };
        let guide = intent.route_prompt(self.selection.preview);
        let preview = guide.properties.get("plan").is_some();
        let required = if preview {
            json!(["tool", "plan"])
        } else {
            json!(["tool"])
        };
        send(emit, json!({"stage":"Определяю действие…"}))?;
        let result = project::choose(
            &input,
            &guide.instruction,
            self.question.into(),
            json!({
                "type":"object","properties":guide.properties,"required":required,"additionalProperties":false
            }),
            self.run,
        )?;
        let Some((begin, plan)) = serde_json::from_str::<Vote>(&result.text)
            .ok()
            .filter(|_| {
                result.text.trim_start().starts_with('{')
                    && result.reason != Some(super::Reason::Length)
            })
            .filter(|vote| preview || vote.plan.is_none())
            .and_then(|vote| {
                intent
                    .confirm(vote.tool)
                    .map(|request| (request, vote.plan))
            })
        else {
            return clarify(
                output,
                emit,
                "Модель не подтвердила действие. Файлы не изменены.",
            );
        };
        output.tokens = result.tokens;
        let mut workflow = Workflow::default();
        let mut next = workflow.handle(begin);
        if matches!(next, Some(Response::Declined {})) {
            (self.run)(input, output, emit)?;
            output.tokens = output
                .tokens
                .zip(result.tokens)
                .map(|(a, b)| a.saturating_add(b));
            output.execution =
                Some(json!({"mode":"agent","operation":"answer","outcome":"completed"}));
            return Ok(());
        }
        if let Some(label) = plan.filter(|s| {
            s.chars().count() <= 160 && !s.trim().is_empty() && !s.chars().any(char::is_control)
        }) {
            send(emit, json!({"plan":label}))?;
        }
        if let Some(Response::Propose {
            seq,
            step: Step::List,
            ..
        }) = next
        {
            let listing = self.host.list_files(&scope)?;
            let names = listing["names"].as_array().ok_or(Error::Invalid)?;
            let mut answer = String::new();
            for name in names.iter().take(100).filter_map(Value::as_str) {
                answer.push_str(&format!("- `{name}`\n"));
            }
            if names.is_empty() {
                answer = "В этой ветке пока нет файлов.".into()
            }
            if names.len() > 100 {
                answer.push_str("Показаны первые 100 файлов.")
            }
            if !matches!(
                workflow.handle(workflow::Request::ObservedStep {
                    seq,
                    observation: Observation::Listed {}
                }),
                Some(Response::Receipt {
                    operation: Operation::List,
                    ..
                })
            ) {
                return Err(Error::Invalid.into());
            }
            output.execution =
                Some(json!({"mode":"agent","operation":"list","outcome":"completed"}));
            output.complete = true;
            return output.push(answer, emit);
        }
        let resumed;
        let file = if intent.is_retry() {
            let old = previous.as_ref().ok_or(Error::Invalid)?;
            let expected = file
                .and_then(|f| f.expected.clone())
                .or_else(|| old.expected.clone());
            if expected.is_some() && !intent.check() {
                return clarify(
                    output,
                    emit,
                    "Для сверки вывода нужен запуск. Повторите исходную задачу с нужными условиями.",
                );
            }
            let instruction = if matches!(clause, Clause::Repeat { .. }) {
                old.question.clone()
            } else {
                format!("{}\nУточнение к заданию: {}", old.question, self.question)
            };
            if instruction.encode_utf16().count() > 8000 {
                return clarify(
                    output,
                    emit,
                    "Сформулируйте задание заново в одном сообщении.",
                );
            }
            resumed = instruction::FileTask {
                name: old.name.clone(),
                explicit: true,
                run: intent.check(),
                condition: None,
                reply: Some(intent.reply()),
                instruction: Some(instruction),
                traceback: None,
                expected,
            };
            &resumed
        } else {
            file.ok_or(Error::Invalid)?
        };
        let name = &file.name;
        let create = intent.operation() == Operation::Create;
        #[cfg(feature = "web-host")]
        let mut trace = tracing::FileTrace::start(self.host, output, self.branch, &input.model)?;
        let prior = match selected {
            Some(s) => self.host.snapshot_file(&scope, s),
            None if create => self.host.snapshot_file(
                &scope,
                workspace::Selection {
                    name: name.clone(),
                    version: None,
                },
            ),
            None => self.host.read_file(&scope, name),
        };
        let Ok(prior) = prior else {
            return clarify(
                output,
                emit,
                if create && self.host.relay.is_some() {
                    "Не удалось создать файл. Укажите свободное имя в этой ветке."
                } else if create {
                    "Не удалось создать файл. Укажите свободное имя в ветке или в существующей папке внутри ~."
                } else {
                    "Файл недоступен или изменился. Откройте актуальную версию в этой ветке."
                },
            );
        };
        let command = self.host.file_command(&scope, &prior.name)?;
        let method = file
            .traceback
            .as_ref()
            .and_then(|trace| game::method(&trace.error));
        let mut draft = draft::Draft::new(&self, &input, &prior, file, result.tokens);
        let probe = create && draft.style() == crate::prompts::Style::GameProbe;
        let mut candidate = None;
        let mut check = check::Report::default();
        let (operation, verdict, publish, outcome) = loop {
            let (seq, observation) = match next.ok_or(Error::Invalid)? {
                Response::Propose { seq, step, .. } => {
                    let observation = match step {
                        Step::Bind if file.expected.is_some() && command.is_some() => {
                            Observation::BoundOutput {}
                        }
                        Step::Bind => Observation::Bound {
                            runnable: command.is_some(),
                        },
                        Step::Draft => {
                            let source = draft.propose(emit, check.detail.as_deref())?;
                            check = if let Some(problem) = draft.editor.issue.take() {
                                check::failure(problem)
                            } else {
                                check::validate(&prior.name, source.as_deref())
                            };
                            candidate = source;
                            Observation::Validated {
                                valid: check.detail.is_none(),
                            }
                        }
                        Step::Probe | Step::Verify => {
                            send(
                                emit,
                                json!({"stage":if probe {"Проверяю движение и выход…"}else{"Проверяю запуск…"}}),
                            )?;
                            let source = if step == Step::Probe {
                                prior.source.as_deref()
                            } else {
                                candidate.as_deref()
                            };
                            check = check::run(
                                &prior.name,
                                source.ok_or(Error::Invalid)?,
                                self.selection.check_seconds,
                                file.expected.is_some(),
                                probe,
                                method,
                            );
                            Observation::Checked {
                                result: check.result,
                            }
                        }
                        Step::CompareOutput => {
                            let expected = file.expected.clone().ok_or(Error::Invalid)?;
                            let matched = check.stdout.take().is_some_and(|actual| {
                                crate::output::compare(crate::output::Sample { expected, actual })
                                    == crate::output::Verdict::OutputMatched {}
                            });
                            if !matched {
                                check.detail = Some("Вывод отличается от ожидаемого.".into())
                            }
                            Observation::Compared { matched }
                        }
                        _ => return Err(Error::Invalid.into()),
                    };
                    (seq, observation)
                }
                Response::Receipt {
                    operation,
                    check,
                    publish,
                    outcome,
                    ..
                } => break (operation, check, publish, outcome),
                _ => return Err(Error::Invalid.into()),
            };
            next = workflow.handle(workflow::Request::ObservedStep { seq, observation });
            #[cfg(feature = "web-host")]
            if let Some(trace) = &mut trace {
                trace.advance(
                    self.host,
                    next.as_ref().ok_or(Error::Invalid)?,
                    draft.driver.usage.tokens,
                )?;
            }
        };
        #[cfg(feature = "web-host")]
        {
            output.file_trace = trace.map(|t| t.trace);
        }
        output.tokens = draft.driver.usage.tokens;
        let mut execution = json!({"mode":"agent","operation":operation,"outcome":outcome});
        if let Some(check) = &verdict {
            execution["check"] = json!(check)
        }
        let success = outcome == workflow::Outcome::Completed;
        let mut text = if publish {
            format!(
                "{} `{}`.",
                if create {
                    "Создал"
                } else {
                    "Обновил"
                },
                prior.name
            )
        } else {
            "Файлы не изменены.".to_owned()
        };
        let details = match verdict {
            Some(Check::Passed) if file.expected.is_some() => "Вывод совпал с ожидаемым.",
            Some(Check::Passed) if probe => {
                "После D кадр изменился, после Q программа завершилась с кодом 0."
            }
            Some(Check::Passed) => "Проверка запуска пройдена.",
            Some(Check::Skipped) => "Без запуска.",
            Some(Check::Unavailable) => "Изолированный запуск недоступен.",
            _ => check.detail.as_deref().unwrap_or("Проверка не пройдена."),
        };
        text.push_str(&format!(" {details}"));
        if success {
            if command.is_some() {
                text.push_str(" Команда запуска доступна в карточке файла.")
            }
            let source = if publish {
                Some(candidate.ok_or(Error::Invalid)?)
            } else {
                None
            };
            output.artifact = Some(Artifact::Single {
                scope,
                prior,
                source,
            });
            send(
                emit,
                json!({"stage":if publish{"Сохраняю файл…"}else{"Завершаю проверку…"}}),
            )?;
            // Success is visible only after publication and SQLite commit.
            output.text = text;
        } else {
            if create {
                *retry = Some(Retry {
                    name: prior.name,
                    question: file
                        .instruction
                        .as_deref()
                        .unwrap_or(self.question)
                        .to_owned(),
                    check: intent.check(),
                    expected: file.expected.clone(),
                });
                text.push_str(" Можно написать «Попробуй ещё раз» в этой ветке.");
            }
            output.push(text, emit)?;
        }
        output.execution = Some(execution);
        output.complete = true;
        Ok(())
    }
}
