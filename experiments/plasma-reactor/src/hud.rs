//! The source panel and labels share a single instanced draw, after the reactor.
use crate::Mode;
const ATLAS_W: u32 = 512;
const ATLAS_H: u32 = 572;
// JetBrains Mono v2.304, rasterized at 32 px. See assets/JetBrainsMono-OFL.txt.
const ATLAS: &[u8; (ATLAS_W * ATLAS_H) as usize] = include_bytes!("../assets/hud-mono.r8");
const ADVANCE: f32 = 19.0 / 32.0;
type Color = [f32; 4];
const BACKGROUND: Color = [0.004, 0.008, 0.012, 1.0];
const LINE: Color = [0.021, 0.050, 0.054, 1.0];
const TEXT: Color = [0.66, 0.78, 0.78, 1.0];
const MUTED: Color = [0.22, 0.34, 0.36, 1.0];
const FAINT: Color = [0.105, 0.185, 0.19, 1.0];
const MINT: Color = [0.20, 0.82, 0.66, 1.0];
const AMBER: Color = [0.99, 0.56, 0.25, 1.0];
const LEMON: Color = [1.0, 0.89, 0.32, 1.0];
const BLUE: Color = [0.34, 0.61, 0.78, 1.0];

#[derive(Debug, PartialEq, Eq)]
pub enum Action {
    Switch(Mode),
    Agent(String),
}

pub struct HudInfo<'a> {
    pub code_time: f32,
    pub agent_error: bool,
    pub wireframe: bool,
    pub active: usize,
    pub latest: Option<&'a str>,
    pub api: &'a str,
    pub demo: bool,
    pub qwen: Option<&'a crate::qwen::Snapshot>,
}

/// Physical surface pixels. A portrait or narrow window stacks the instruments.
pub fn scene_rect(size: [u32; 2], scale: f32) -> [u32; 4] {
    let [w, h] = size.map(|v| v.max(1));
    let scale = scale.max(0.5);
    if w as f32 >= 700.0 * scale {
        let split = ((w as f32 * 0.37).clamp(290.0 * scale, 510.0 * scale)).round() as u32;
        [split, 0, (w - split).max(1), h]
    } else {
        [0, 0, w, ((h as f32 * 0.45).round() as u32).max(1)]
    }
}

struct CodeLine {
    number: usize,
    chars: Vec<(char, Color)>,
    end: usize,
}

struct Source {
    name: String,
    lines: Vec<CodeLine>,
    local: bool,
}

impl Source {
    fn from_lines<'a>(
        name: &str,
        lines: impl Iterator<Item = (usize, &'a str)>,
        local: bool,
    ) -> Self {
        let mut end = 0;
        let lines = lines
            .map(|(number, line)| {
                let chars = highlight(line);
                end += chars.len() + 4;
                CodeLine {
                    number: number + 1,
                    chars,
                    end,
                }
            })
            .collect();
        Self {
            name: name.to_owned(),
            lines,
            local,
        }
    }

    fn excerpt(name: &str, text: &str, anchor: &str) -> Self {
        let start = text
            .lines()
            .position(|line| line.starts_with(anchor))
            .unwrap_or(0);
        Self::from_lines(name, text.lines().enumerate().skip(start).take(30), false)
    }

    fn length(&self) -> usize {
        self.lines.last().map_or(0, |line| line.end)
    }
}

fn highlight(line: &str) -> Vec<(char, Color)> {
    let mut result = Vec::new();
    let mut chars = line.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '#' || (c == '/' && chars.peek() == Some(&'/')) {
            result.push((c, MUTED));
            result.extend(chars.map(|v| (v, MUTED)));
            break;
        }
        if c == '"' || c == '\'' {
            result.push((c, AMBER));
            let mut escaped = false;
            for v in chars.by_ref() {
                result.push((v, AMBER));
                if v == c && !escaped {
                    break;
                }
                escaped = v == '\\' && !escaped;
            }
        } else if c.is_alphanumeric() || c == '_' {
            let mut word = c.to_string();
            while let Some(&v) = chars.peek() {
                if !(v.is_alphanumeric() || v == '_') {
                    break;
                }
                word.push(v);
                chars.next();
            }
            let color =
                match word.as_str() {
                    "fn" | "let" | "var" | "if" | "else" | "return" | "struct" | "const"
                    | "pub" | "impl" | "for" | "in" | "while" | "match" | "use" | "def"
                    | "import" | "from" => MINT,
                    "f32" | "u32" | "vec2" | "vec3" | "vec4" | "bool" | "Self" | "true"
                    | "false" => BLUE,
                    _ if c.is_ascii_digit() => AMBER,
                    _ => TEXT,
                };
            result.extend(word.chars().map(|v| (v, color)));
        } else if c == '\t' {
            result.extend(std::iter::repeat_n((' ', TEXT), 4 - result.len() % 4));
        } else if !c.is_control() {
            result.push((c, TEXT));
        }
    }
    result
}

fn glyph_slot(c: char) -> usize {
    match c {
        ' '..='~' => c as usize - 32,
        '\u{400}'..='\u{45f}' => 95 + c as usize - 0x400,
        '…' => 191,
        '•' => 192,
        '·' => 193,
        '—' | '–' => 194,
        _ => '?' as usize - 32,
    }
}

fn action_at(targets: &[([f32; 4], Action)], [px, py]: [f32; 2]) -> Option<&Action> {
    targets.iter().find_map(|([x, y, w, h], cmd)| {
        (px >= *x && px < x + w && py >= *y && py < y + h).then_some(cmd)
    })
}

type Instance = [f32; 12];

struct Paint<'a> {
    size: [f32; 2],
    output: &'a mut Vec<Instance>,
    targets: &'a mut Vec<([f32; 4], Action)>,
}

impl Paint<'_> {
    fn quad(&mut self, rect: [f32; 4], uv: [f32; 4], color: Color) {
        let [w, h] = self.size;
        let [x, y, dx, dy] = rect;
        self.output.push([
            x / w,
            y / h,
            dx / w,
            dy / h,
            uv[0],
            uv[1],
            uv[2],
            uv[3],
            color[0],
            color[1],
            color[2],
            color[3],
        ]);
    }

    fn solid(&mut self, rect: [f32; 4], color: Color) {
        self.quad(
            rect,
            [
                1.0 - 2.0 / ATLAS_W as f32,
                1.0 - 2.0 / ATLAS_H as f32,
                0.0,
                0.0,
            ],
            color,
        );
    }

    fn glyph(&mut self, x: f32, y: f32, size: f32, c: char, color: Color) {
        if c.is_whitespace() {
            return;
        }
        let slot = glyph_slot(c);
        let uv = [
            (slot % 16) as f32 / 16.0,
            (slot / 16 * 44) as f32 / ATLAS_H as f32,
            1.0 / 16.0,
            44.0 / ATLAS_H as f32,
        ];
        self.quad(
            [
                x - size * 5.0 / 32.0,
                y - size * 6.0 / 32.0,
                size,
                size * 44.0 / 32.0,
            ],
            uv,
            color,
        );
    }

    fn text(&mut self, x: f32, y: f32, size: f32, text: &str, color: Color, width: f32) {
        let cols = (width / (size * ADVANCE)).floor().max(0.0) as usize;
        let mut iter = text.chars().peekable();
        for i in 0..cols {
            let Some(mut ch) = iter.next() else { break };
            if i + 1 == cols && iter.peek().is_some() {
                ch = '…';
            }
            self.glyph(x + i as f32 * size * ADVANCE, y, size, ch, color);
        }
    }

    fn button(&mut self, rect: [f32; 4], label: &str, action: String, accent: Color) {
        let [x, y, w, h] = rect;
        self.solid(
            rect,
            if action.is_empty() {
                [0.008, 0.016, 0.021, 1.0]
            } else {
                LINE
            },
        );
        let font = if w < 72.0 { 11.0 } else { 12.0 };
        let offset = ((w - label.chars().count() as f32 * font * ADVANCE) / 2.0).max(3.0);
        self.text(
            x + offset,
            y + (h - font) / 2.0,
            font,
            label,
            if action.is_empty() { MUTED } else { accent },
            w - offset - 2.0,
        );
        if !action.is_empty() {
            self.targets.push((rect, Action::Agent(action)));
        }
    }

    fn modes(&mut self, x: f32, y: f32, width: f32, active: Mode) {
        let cell = (width - 4.0) * 0.5;
        for (i, (mode, title, key)) in [
            (Mode::Simulator, "Имитатор", "1"),
            (Mode::Agent, "Агент", "2"),
        ]
        .into_iter()
        .enumerate()
        {
            let left = x + i as f32 * (cell + 4.0);
            let rect = [left, y, cell, 32.0];
            let selected = mode == active;
            let accent = if selected { MINT } else { TEXT };
            self.solid(
                rect,
                if selected {
                    [0.012, 0.075, 0.064, 1.0]
                } else {
                    LINE
                },
            );
            if selected {
                self.solid([left, y + 30.0, cell, 2.0], MINT);
            } else {
                self.targets.push((rect, Action::Switch(mode)));
            }
            let title = if cell >= 96.0 {
                title
            } else if cell >= 68.0 {
                if mode == Mode::Simulator {
                    "Код"
                } else {
                    "Агент"
                }
            } else {
                ""
            };
            let label_w = title.chars().count() as f32 * 13.0 * ADVANCE;
            let start = left + (cell - label_w - if title.is_empty() { 17.0 } else { 25.0 }) * 0.5;
            self.solid([start, y + 7.0, 17.0, 17.0], BACKGROUND);
            self.text(start + 5.0, y + 10.0, 11.0, key, accent, 10.0);
            self.text(start + 25.0, y + 9.0, 13.0, title, accent, label_w + 1.0);
        }
    }

    fn chats(&mut self, frame: &crate::qwen::Snapshot, area: [f32; 4]) -> f32 {
        let [x, y, w, h] = area;
        if frame.chats().is_empty() || h < 137.0 || w < 218.0 {
            return 0.0;
        }
        let title = format!(
            "ЧАТЫ  {} / {}",
            frame.count("position"),
            frame.count("total")
        );
        self.text(x, y + 7.0, 12.0, &title, TEXT, w - 164.0);
        for (i, (label, key)) in [("<", "prev"), (">", "next")].iter().enumerate() {
            let id = frame.label(key);
            self.button(
                [x + w - 163.0 + i as f32 * 29.0, y, 26.0, 26.0],
                label,
                if id.is_empty() {
                    String::new()
                } else {
                    format!("select:{id}")
                },
                BLUE,
            );
        }
        self.button(
            [x + w - 102.0, y, 102.0, 26.0],
            "+ Новый чат",
            frame.target("new"),
            MINT,
        );
        let mut top = y + 36.0;
        let compact = h < 305.0;
        for item in frame.chats() {
            let id = item["id"].as_str().unwrap_or("");
            let selected = frame.label("selected") == id;
            if compact && !selected {
                continue;
            }
            let rect = [x, top, w, 28.0];
            if selected {
                self.solid(rect, [0.012, 0.042, 0.046, 1.0]);
                self.solid([x, top, 2.0, 28.0], MINT);
            }
            let live = item["active"] == true;
            self.solid(
                [x + 10.0, top + 12.0, 5.0, 5.0],
                if live { MINT } else { FAINT },
            );
            self.text(
                x + 23.0,
                top + 7.0,
                13.0,
                item["name"].as_str().unwrap_or(""),
                if selected { TEXT } else { BLUE },
                w - 100.0,
            );
            self.text(
                x + w - 70.0,
                top + 8.0,
                11.5,
                item["label"].as_str().unwrap_or(""),
                if live { MINT } else { MUTED },
                68.0,
            );
            self.targets
                .push((rect, Action::Agent(format!("select:{id}"))));
            top += 30.0;
        }
        top += 7.0;
        let (label, action, color) = if frame.flag("busy") {
            ("Стоп", frame.target("pause"), AMBER)
        } else if !frame.label("active").is_empty() {
            (
                "К активной",
                format!("select:{}", frame.label("active")),
                MINT,
            )
        } else if frame.flag("confirmed") {
            ("Готово", String::new(), MINT)
        } else if frame.quality() == "NO SIGNAL" {
            ("Старт", frame.target("start"), MINT)
        } else {
            ("Продолжить", frame.target("start"), MINT)
        };
        let first = (w * 0.26).max(77.0);
        self.button([x, top, first, 27.0], label, action, color);
        let cell = (w - first) / 4.0;
        for (i, (label, cmd)) in [
            ("Идея", "hint"),
            ("Задача", "request"),
            ("Файлы", "files"),
            ("Итог", "result"),
        ]
        .iter()
        .enumerate()
        {
            let enabled = *cmd != "hint" || frame.flag("can_hint");
            self.button(
                [x + first + cell * i as f32 + 4.0, top, cell - 4.0, 27.0],
                label,
                if enabled {
                    frame.target(cmd)
                } else {
                    String::new()
                },
                if *cmd == "hint" { LEMON } else { TEXT },
            );
        }
        top += 39.0;
        let message = frame.label("message");
        if !message.is_empty() {
            self.text(x, top, 12.0, message, AMBER, w);
            top += 21.0;
        }
        self.solid([x, top, w, 1.0], LINE);
        top - y + 16.0
    }

    fn agent(&mut self, frame: &crate::qwen::Snapshot, area: [f32; 4]) {
        let [x, y, w, h] = area;
        let accent = match frame.quality() {
            "LIVE" if !frame.flag("attention") => MINT,
            "LAST RUN" if frame.flag("confirmed") => MINT,
            "NO SIGNAL" | "OFFLINE" => MUTED,
            _ => AMBER,
        };
        let badge = format!("QWEN / LOCAL    •    {}", frame.quality());
        self.text(x, y, 12.0, &badge, accent, w);
        let state = frame.label("state");
        let title = match (frame.label("activity"), frame.quality()) {
            (_, "NO SIGNAL") => "Ожидает запуска",
            (action, "LIVE") if !action.is_empty() && state == "Working" => action,
            _ => state,
        };
        self.text(x, y + 24.0, 18.0, title, TEXT, w);
        if h < 75.0 {
            return;
        }
        if frame.quality() == "NO SIGNAL" {
            self.text(
                x,
                y + 53.0,
                12.5,
                if !frame.label("active").is_empty() {
                    "Сначала остановите активную задачу."
                } else {
                    "Нажмите Старт для запуска задачи."
                },
                TEXT,
                w,
            );
            return;
        }
        let detail = format!(
            "STEP {}    •    UPDATED {}s AGO",
            frame.count("step"),
            frame.count("age")
        );
        self.text(x, y + 53.0, 11.5, &detail, MUTED, w);
        if h < 152.0 {
            return;
        }
        self.solid([x, y + 80.0, w, 1.0], LINE);
        let files = if frame.count("target") == "--" {
            frame.count("files")
        } else {
            format!("{} / {}", frame.count("files"), frame.count("target"))
        };
        let checks = format!("{} / {}", frame.count("checks"), frame.count("parts"));
        for (i, (name, count)) in [
            ("FILES", files),
            ("SOURCES", frame.count("sources")),
            ("CHECKED", checks),
        ]
        .iter()
        .enumerate()
        {
            let col = w / 3.0;
            let left = x + col * i as f32;
            self.text(left, y + 96.0, 11.0, name, MUTED, col - 3.0);
            self.text(
                left,
                y + 117.0,
                16.0,
                count,
                if i == 0 { MINT } else { TEXT },
                col - 3.0,
            );
        }
        self.solid([x, y + 149.0, w, 1.0], LINE);
        if h < 200.0 {
            return;
        }
        let footer = if frame.connected() {
            if frame.flag("attention") {
                "Check the Qwen dialog"
            } else if frame.flag("visible") {
                "[Enter] Hide Chrome"
            } else {
                "[Enter] Show Chrome"
            }
        } else {
            "[Esc] Close viewer"
        };
        let hint = frame.flag("can_hint");
        let hint_status = frame.label("hint_status");
        let offset = if hint { 86.0 } else { 0.0 };
        if hint {
            self.text(x, y + h - 13.0, 12.0, "[H] Idea", LEMON, w);
        }
        self.text(x + offset, y + h - 13.0, 12.0, footer, accent, w - offset);
        let show_status = h >= 258.0 && !hint_status.is_empty();
        if show_status {
            self.text(x, y + h - 36.0, 12.0, hint_status, BLUE, w);
        }
        if h < 242.0 {
            return;
        }
        let heading = format!("RECENT STEPS     /     {} EDITS", frame.count("changes"));
        self.text(x, y + 169.0, 11.0, &heading, MUTED, w);
        let rows = frame.rows();
        let gap = 2.0;
        let width = (w + gap) / 48.0;
        for i in 0..48 {
            let color = match rows.get(47 - i) {
                None => LINE,
                Some(row) if row["error"] != "" => AMBER,
                Some(row) if row["label"] == "Download" => LEMON,
                Some(_) => MINT,
            };
            self.solid(
                [x + i as f32 * width, y + 192.0, (width - gap).max(0.5), 6.0],
                color,
            );
        }
        let mut top = y + 216.0;
        let end = y + h - if show_status { 59.0 } else { 36.0 };
        for (i, row) in rows.iter().enumerate() {
            let error = row["error"].as_str().unwrap_or("");
            let height = if error.is_empty() { 24.0 } else { 41.0 };
            if top + height - 6.0 > end {
                break;
            }
            let color = if !error.is_empty() {
                AMBER
            } else if i == 0 {
                MINT
            } else {
                TEXT
            };
            if i == 0 {
                self.solid(
                    [x - 7.0, top - 4.0, w + 14.0, height - 1.0],
                    [0.009, 0.023, 0.027, 1.0],
                );
                self.solid([x - 7.0, top - 4.0, 2.0, height - 1.0], color);
            }
            self.text(x, top, 12.0, &format!("#{}", row["step"]), MUTED, 58.0);
            self.text(
                x + 61.0,
                top,
                13.0,
                row["label"].as_str().unwrap_or(""),
                color,
                w - 61.0,
            );
            if !error.is_empty() {
                self.text(
                    x + 61.0,
                    top + 18.0,
                    11.5,
                    &format!("! {}", error.replace('_', " ")),
                    AMBER,
                    w - 61.0,
                );
            }
            top += height;
        }
    }

    fn panel(&mut self, scene: [f32; 4], sources: &[Source], info: &HudInfo<'_>) {
        let [sx, sy, sw, sh] = scene;
        let [w, h] = self.size;
        let (top, pw, ph) = if sx > 0.0 {
            (0.0, sx, h)
        } else {
            (sh, w, h - sh)
        };
        let pad = if pw < 300.0 || ph < 280.0 { 14.0 } else { 23.0 };
        let inner = (pw - pad * 2.0).max(0.0);
        self.solid([0.0, top, pw, ph], BACKGROUND);
        if sx > 0.0 {
            self.solid([sx - 1.0, 0.0, 1.0, h], LINE);
        } else {
            self.solid([0.0, top, w, 1.0], LINE);
        }

        if sw > 175.0 && sh > 105.0 {
            self.text(
                sx + pad,
                sy + pad,
                13.0,
                "PLASMA REACTOR",
                TEXT,
                sw - pad * 2.0,
            );
            if sw >= 280.0 {
                let style = if info.wireframe {
                    "[W] WIREFRAME"
                } else {
                    "[W] PLASMA"
                };
                let width = style.len() as f32 * 11.5 * ADVANCE + 1.0;
                self.text(sx + sw - pad - width, sy + pad, 11.5, style, MINT, width);
            }
            let unit = if info.qwen.is_some() {
                "QWEN TRACERS"
            } else if info.active == 1 {
                "API TRACER"
            } else {
                "API TRACERS"
            };
            let count = format!("{:02}  {unit}", info.active);
            self.solid(
                [sx + pad, sy + sh - pad - 7.0, 5.0, 5.0],
                if info.active > 0 { LEMON } else { FAINT },
            );
            self.text(
                sx + pad + 13.0,
                sy + sh - pad - 12.0,
                11.5,
                &count,
                TEXT,
                sw - pad * 2.0 - 13.0,
            );
        }
        if inner < 52.0 || ph < pad + 32.0 {
            return;
        }
        let mode = if info.qwen.is_some() {
            Mode::Agent
        } else {
            Mode::Simulator
        };
        self.modes(pad, top + pad, inner, mode);
        let (top, ph) = (top + 46.0, ph - 46.0);
        if ph < 90.0 {
            return;
        }
        if let Some(frame) = info.qwen {
            let height = ph - 2.0 * pad;
            let used = self.chats(frame, [pad, top + pad, inner, height]);
            if height - used >= 54.0 {
                self.agent(frame, [pad, top + pad + used, inner, height - used]);
            }
            return;
        }
        let time = info.code_time;
        let (source, cursor) = select_source(sources, time);
        self.solid([pad, top + pad + 4.0, 13.0, 2.0], MINT);
        self.text(
            pad + 21.0,
            top + pad,
            11.0,
            if info.agent_error {
                "Не удалось запустить Python"
            } else if source.local {
                "DEMO / LOCAL FILE"
            } else {
                "DEMO / BUNDLED"
            },
            if info.agent_error { AMBER } else { MINT },
            inner - 21.0,
        );
        self.text(pad, top + pad + 23.0, 17.0, &source.name, TEXT, inner);
        let header_bottom = top + pad + 53.0;
        self.solid([pad, header_bottom, inner, 1.0], LINE);

        let footer_h = if ph >= 235.0 { 86.0 } else { 0.0 };
        let bottom = top + ph - footer_h;
        if footer_h > 0.0 {
            self.solid([pad, bottom, inner, 1.0], LINE);
            self.text(pad, bottom + 13.0, 11.0, "EVENT INPUT", MUTED, inner);
            self.text(pad, bottom + 31.0, 12.0, info.api, TEXT, inner);
            let signal = match info.latest {
                Some(s) => format!("{} / {s}", if info.demo { "DEMO" } else { "LIVE" }),
                None => "No active messages".to_owned(),
            };
            self.text(
                pad,
                bottom + 52.0,
                12.0,
                &signal,
                if info.latest.is_some() { LEMON } else { MUTED },
                inner,
            );
        }
        let body_y = header_bottom + 12.0;
        let font = if pw < 350.0 { 11.5 } else { 12.5 };
        let row_height = font + 7.0;
        let rows = ((bottom - body_y - 4.0) / row_height).floor().max(0.0) as usize;
        if rows == 0 || source.lines.is_empty() {
            return;
        }
        let current = source
            .lines
            .partition_point(|line| line.end <= cursor)
            .min(source.lines.len() - 1);
        let first = (current + 1).saturating_sub(rows);
        let digits = source.lines[current].number.to_string().len().max(2);
        let code_x = pad + (digits + 2) as f32 * font * ADVANCE;
        let cols = ((pw - pad - code_x) / (font * ADVANCE)).max(0.0) as usize;
        for (row, i) in (first..=current).enumerate() {
            let line = &source.lines[i];
            let y = body_y + row as f32 * row_height;
            let start = i.checked_sub(1).map_or(0, |j| source.lines[j].end);
            let count = (cursor - start).min(line.chars.len());
            if i == current {
                self.solid(
                    [0.0, y - 3.0, pw - 1.0, row_height],
                    [0.009, 0.023, 0.027, 1.0],
                );
                self.solid([0.0, y - 3.0, 2.0, row_height], MINT);
            }
            self.text(
                pad,
                y,
                font,
                &format!("{:>digits$}", line.number),
                if i == current { MINT } else { FAINT },
                inner,
            );
            for (col, &(ch, color)) in line.chars.iter().take(count.min(cols)).enumerate() {
                let (ch, color) = if col + 1 == cols && count > cols {
                    ('…', MUTED)
                } else {
                    (ch, color)
                };
                self.glyph(code_x + col as f32 * font * ADVANCE, y, font, ch, color);
            }
            if i == current && count < cols && (time * 2.0).fract() < 0.7 {
                self.solid(
                    [code_x + count as f32 * font * ADVANCE, y, 1.5, font],
                    AMBER,
                );
            }
        }
    }
}

fn select_source(sources: &[Source], time: f32) -> (&Source, usize) {
    // Leave the finished page visible briefly before moving to the next excerpt.
    let hold = 130;
    let total = sources.iter().map(|s| s.length() + hold).sum::<usize>();
    let lead = if sources[0].local {
        0
    } else {
        sources[0].lines.get(5).map_or(0, |l| l.end)
    };
    let mut cursor = ((time.max(0.0) as f64 * 50.0) as usize + lead) % total;
    for s in sources {
        if cursor < s.length() + hold {
            return (s, cursor.min(s.length()));
        }
        cursor -= s.length() + hold;
    }
    unreachable!("cursor reduced by total source length")
}

pub struct Hud {
    sources: Vec<Source>,
    pipeline: wgpu::RenderPipeline,
    atlas_group: wgpu::BindGroup,
    instances: Vec<Instance>,
    targets: Vec<([f32; 4], Action)>,
    vertices: wgpu::Buffer,
}

fn vertex_buffer(device: &wgpu::Device, bytes: u64) -> wgpu::Buffer {
    device.create_buffer(&wgpu::BufferDescriptor {
        label: Some("HUD glyph instances"),
        size: bytes,
        usage: wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::COPY_DST,
        mapped_at_creation: false,
    })
}

impl Hud {
    pub fn new(device: &wgpu::Device, queue: &wgpu::Queue, format: wgpu::TextureFormat) -> Self {
        let size = wgpu::Extent3d {
            width: ATLAS_W,
            height: ATLAS_H,
            depth_or_array_layers: 1,
        };
        let texture = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("HUD font atlas"),
            size,
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: wgpu::TextureFormat::R8Unorm,
            usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST,
            view_formats: &[],
        });
        queue.write_texture(
            texture.as_image_copy(),
            ATLAS,
            wgpu::TexelCopyBufferLayout {
                offset: 0,
                bytes_per_row: Some(ATLAS_W),
                rows_per_image: Some(ATLAS_H),
            },
            size,
        );
        let shader = device.create_shader_module(wgpu::include_wgsl!("shaders/hud.wgsl"));
        let attributes = wgpu::vertex_attr_array![0 => Float32x4, 1 => Float32x4, 2 => Float32x4];
        let pipeline = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("source and signal panel"),
            layout: None,
            vertex: wgpu::VertexState {
                module: &shader,
                entry_point: Some("vs_hud"),
                compilation_options: Default::default(),
                buffers: &[wgpu::VertexBufferLayout {
                    array_stride: std::mem::size_of::<Instance>() as u64,
                    step_mode: wgpu::VertexStepMode::Instance,
                    attributes: &attributes,
                }],
            },
            fragment: Some(wgpu::FragmentState {
                module: &shader,
                entry_point: Some("fs_hud"),
                compilation_options: Default::default(),
                targets: &[Some(wgpu::ColorTargetState {
                    format,
                    blend: Some(wgpu::BlendState::ALPHA_BLENDING),
                    write_mask: wgpu::ColorWrites::ALL,
                })],
            }),
            primitive: Default::default(),
            depth_stencil: None,
            multisample: Default::default(),
            multiview_mask: None,
            cache: None,
        });
        let atlas_group = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("HUD font atlas"),
            layout: &pipeline.get_bind_group_layout(0),
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: wgpu::BindingResource::TextureView(
                        &texture.create_view(&Default::default()),
                    ),
                },
                wgpu::BindGroupEntry {
                    binding: 1,
                    resource: wgpu::BindingResource::Sampler(&device.create_sampler(
                        &wgpu::SamplerDescriptor {
                            mag_filter: wgpu::FilterMode::Linear,
                            min_filter: wgpu::FilterMode::Linear,
                            ..Default::default()
                        },
                    )),
                },
            ],
        });
        let sources = vec![
            Source::excerpt(
                "particles.wgsl",
                include_str!("shaders/particles.wgsl"),
                "fn field_point(",
            ),
            Source::excerpt(
                "signal.wgsl",
                include_str!("shaders/signal.wgsl"),
                "fn fs_signal_head(",
            ),
            Source::excerpt(
                "scene.wgsl",
                include_str!("shaders/scene.wgsl"),
                "fn flame_surface(",
            ),
            Source::excerpt(
                "feedback.wgsl",
                include_str!("shaders/feedback.wgsl"),
                "@fragment",
            ),
        ];
        Self {
            sources,
            pipeline,
            atlas_group,
            instances: Vec::new(),
            targets: Vec::new(),
            vertices: vertex_buffer(device, 65536),
        }
    }

    pub fn clear_targets(&mut self) {
        self.targets.clear();
    }

    pub fn action(&self, cursor: [f32; 2]) -> Option<&Action> {
        action_at(&self.targets, cursor)
    }

    pub fn set_source(&mut self, name: String, text: String) {
        self.sources = vec![Source::from_lines(&name, text.lines().enumerate(), true)];
    }

    pub fn prepare(
        &mut self,
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        size: [u32; 2],
        scale: f32,
        info: &HudInfo<'_>,
    ) {
        let scale = scale.max(0.5);
        self.instances.clear();
        self.targets.clear();
        let mut paint = Paint {
            size: size.map(|v| v.max(1) as f32 / scale),
            output: &mut self.instances,
            targets: &mut self.targets,
        };
        paint.panel(
            scene_rect(size, scale).map(|v| v as f32 / scale),
            &self.sources,
            info,
        );
        let bytes = bytemuck::cast_slice(&self.instances);
        if bytes.len() as u64 > self.vertices.size() {
            self.vertices = vertex_buffer(device, bytes.len().next_power_of_two() as u64);
        }
        if !bytes.is_empty() {
            queue.write_buffer(&self.vertices, 0, bytes);
        }
    }

    pub fn render<'a>(&'a self, pass: &mut wgpu::RenderPass<'a>) {
        pass.set_pipeline(&self.pipeline);
        pass.set_bind_group(0, &self.atlas_group, &[]);
        pass.set_vertex_buffer(0, self.vertices.slice(..));
        pass.draw(0..6, 0..self.instances.len() as u32);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn viewport_stacks_by_logical_width_and_never_exceeds_the_surface() {
        assert_eq!(scene_rect([900, 1200], 2.0), [0, 0, 900, 540]);
        let [x, y, w, h] = scene_rect([2000, 1000], 2.0);
        assert!(x > 0);
        assert_eq!([x + w, y + h], [2000, 1000]);
        assert_eq!(scene_rect([1, 1], 2.0), [0, 0, 1, 1]);
    }

    #[test]
    fn switching_modes_is_local_and_only_agent_exposes_chat_commands() {
        let frame = crate::qwen::Snapshot::fixture(serde_json::json!({
            "chats":[{"id":"draft","name":"Fixture"}], "selected":"draft"
        }));
        let source =
            Source::from_lines("example.rs", ["fn main() {}"].into_iter().enumerate(), true);
        for size in [[1220, 760], [900, 1200], [700, 480]] {
            let scale = if size[0] == 900 { 2.0 } else { 1.0 };
            let scene = scene_rect(size, scale).map(|v| v as f32 / scale);
            let size = size.map(|v| v as f32 / scale);
            let (width, top) = if scene[0] > 0.0 {
                (scene[0], 0.0)
            } else {
                (size[0], scene[3])
            };
            let left = [width * 0.25, top + 34.0];
            let right = [width * 0.75, top + 34.0];
            for agent in [false, true] {
                let mut targets = Vec::new();
                let mut instances = Vec::new();
                let info = HudInfo {
                    code_time: 0.25,
                    wireframe: false,
                    agent_error: false,
                    active: 0,
                    latest: None,
                    api: "OFF",
                    demo: false,
                    qwen: agent.then_some(&frame),
                };
                let mut paint = Paint {
                    size,
                    output: &mut instances,
                    targets: &mut targets,
                };
                // Agent must work with no simulator text at all.
                let sources = if agent {
                    &[][..]
                } else {
                    std::slice::from_ref(&source)
                };
                paint.panel(scene, sources, &info);
                if agent {
                    assert_eq!(
                        action_at(&targets, left),
                        Some(&Action::Switch(Mode::Simulator))
                    );
                    assert_eq!(action_at(&targets, right), None);
                    assert!(targets.iter().any(
                        |(_, action)| matches!(action, Action::Agent(cmd) if cmd == "new:draft")
                    ));
                } else {
                    assert_eq!(
                        action_at(&targets, right),
                        Some(&Action::Switch(Mode::Agent))
                    );
                    assert_eq!(action_at(&targets, left), None);
                    assert_eq!(targets.len(), 1);
                }
            }
        }
    }

    #[test]
    fn chat_buttons_target_only_the_selected_runner() {
        let mut targets = Vec::new();
        let mut instances = Vec::new();
        let mut paint = Paint {
            size: [1200.0, 760.0],
            output: &mut instances,
            targets: &mut targets,
        };
        let frame = crate::qwen::Snapshot::fixture(serde_json::json!({
            "chats":[{"id":"default","name":"Main","active":true},{"id":"other","name":"Other"}],
            "selected":"default","active":"default","busy":true,"can_hint":true,"next":"other"
        }));
        let height = paint.chats(&frame, [23., 23., 405., 710.]);
        assert!(height > 100. && height < 250.);
        for op in [
            "new:default",
            "pause:default",
            "hint:default",
            "select:other",
            "result:default",
            "files:default",
        ] {
            assert!(
                targets
                    .iter()
                    .any(|(_, v)| matches!(v, Action::Agent(cmd) if cmd == op))
            );
        }
        assert!(
            !targets
                .iter()
                .any(|(_, v)| matches!(v, Action::Agent(cmd) if cmd.starts_with("start:") || cmd == "pause:other"))
        );
        for ([x, y, w, h], _) in targets {
            assert!(x >= 23. && x + w <= 428. && y >= 23. && y + h <= height + 23.);
        }
    }

    #[test]
    fn source_preserves_unicode_and_physical_line_numbers() {
        let s = Source::excerpt(
            "shader",
            "discard\nfn field() {\n  // Привет\n}",
            "fn field",
        );
        assert_eq!(s.lines[0].number, 2);
        assert_eq!(
            s.lines[1].chars.iter().map(|(c, _)| *c).collect::<String>(),
            "  // Привет"
        );
        assert_ne!(glyph_slot('Я'), glyph_slot('?'));
        let files = [Source::from_lines("empty", "".lines().enumerate(), true)];
        assert_eq!(select_source(&files, 500.0).1, 0);
    }
}
