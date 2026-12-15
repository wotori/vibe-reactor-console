"""Bounded QwenRunner telemetry and explicit private controls. No task or checkpoint reads."""

from dataclasses import dataclass
from datetime import datetime
import hashlib
import http.client
import json
from itertools import islice
import re
import subprocess
import sys
import os
from pathlib import Path
import stat
from threading import Event, Thread
import time
from typing import Optional
import uuid


STATES = {
    "starting": "Starting", "planning": "Planning", "running": "Working",
    "review": "Reviewing draft", "verifying": "Checking evidence",
    "confirming": "Final review", "revising": "Revising", "rethinking": "Replanning",
    "checking": "Risk check", "waiting_site": "Waiting for site",
    "captcha": "Manual site check", "question": "Decision needed",
    "waiting_model": "Waiting for model", "model_retry": "Retrying model",
    "paused": "Paused", "completed": "Model confirmed", "incomplete": "Incomplete",
    "failed": "Failed", "input_error": "Input error", "dialog_error": "Dialog error",
    "missing": "No signal",
}
ACTIONS = {
    "click": "Qwen: click button", "wait": "Qwen: wait for page", "attachment": "Site attachment",
    "accept": "Qwen: accept file", "reject": "Qwen: reject file",
    "inspect": "Qwen: inspect page", "retry": "Qwen: retry download", "defer": "Qwen: defer item",
    "plan": "Plan requirements", "replan": "Try another approach", "rethink": "Reassess",
    "infer": "Evaluate assumption", "task": "Read requirements", "open": "Open page",
    "search": "Search web", "links": "Inspect links", "follow": "Follow link",
    "read": "Read page", "sources": "Check saved excerpts", "download": "Download",
    "files": "Check files", "write": "Write section", "replace": "Revise draft",
    "clear": "Reset draft", "draft": "Read draft", "done": "Submit for review",
    "verify": "Check result", "confirm": "Final check", "revise": "Return to work",
    "sensitive": "Check permissions", "hint": "Consider user idea",
}
ERRORS = frozenset(("file_size", "file_type", "file_access", "file_connection", "file_page",
                    "file_storage", "file_tls", "file_dns", "file_timeout", "file_missing",
                    "protected", "duplicate", "challenge", "navigation", "link", "too_long",
                    "invalid", "runtime", "unavailable", "end", "no_match", "bad_search", "invalid_url"))
FINAL = frozenset(("paused", "completed", "incomplete", "failed", "input_error", "dialog_error"))


def run_directory(task):
    # Match node:path.resolve without dereferencing or even opening the task.
    path = os.path.abspath(os.path.expanduser(task or "~/Desktop/task.txt"))
    key = hashlib.sha256(path.encode("utf-8")).hexdigest()[:20]
    return Path.home() / "Library" / "Application Support" / "QwenRunner" / key


@dataclass(frozen=True)
class Step:
    step: int
    timestamp: float
    action: str
    error: str
    sources: Optional[int]
    files: Optional[int]
    changes: Optional[int]
    checks: Optional[int]
    parts: Optional[int]


@dataclass(frozen=True)
class Snapshot:
    state: str = "missing"
    quality: str = "NO SIGNAL"
    step: Optional[int] = None
    age: Optional[float] = None
    events: tuple = ()
    visible: Optional[bool] = None
    plasma: str = ""
    target: Optional[int] = None
    activity: str = ""
    can_hint: bool = False
    hint_status: str = ""
    loaded_mib: Optional[int] = None
    total_mib: Optional[int] = None


def _count(value):
    return value if type(value) is int and 0 <= value <= 10**9 else None


def _read(path, limit, tail=False):
    """Bound allocation and never wait on a pipe or follow a symlink."""
    flags = os.O_RDONLY | os.O_NONBLOCK | getattr(os, "O_NOFOLLOW", 0)
    try:
        with os.fdopen(os.open(path, flags), "rb") as stream:
            meta = os.fstat(stream.fileno())
            if not stat.S_ISREG(meta.st_mode):
                return b"", None
            if meta.st_size > limit:
                if not tail:
                    return b"", None
                stream.seek(-limit, os.SEEK_END)
                return stream.read(limit).partition(b"\n")[2], meta.st_mtime
            return stream.read(limit), meta.st_mtime
    except OSError:
        return b"", None


def _object(raw):
    try:
        row = json.loads(raw)
        return row if isinstance(row, dict) else {}
    except (ValueError, RecursionError):
        return {}


def _event(raw):
    row = _object(raw)
    number = _count(row.get("step"))
    action = row.get("action")
    if number is None or not isinstance(action, str) or action not in ACTIONS:
        return None
    try:
        stamp = datetime.fromisoformat(row["time"].replace("Z", "+00:00")).timestamp()
    except (ValueError, KeyError, AttributeError, OSError, OverflowError):
        return None
    error = row.get("error")
    error = error if isinstance(error, str) and error in ERRORS else "error" if error else ""
    return Step(number, stamp, action, error,
                *(_count(row.get(k)) for k in ("sources", "files", "changes", "checks", "criteria")))


def _inbox(folder, status):
    key = status.get("inbox")
    if (not isinstance(key, str) or not re.fullmatch("[a-f0-9]{32}", key)
            or not isinstance(status.get("status"), str) or status.get("status") not in STATES or status.get("status") in ("completed", "input_error", "missing")
            or folder.is_symlink()):
        return None
    path = folder / ("hints-" + key)
    if not path.is_symlink() and path.is_dir():
        return path
    return None


def _pending(path):
    with os.scandir(path) as entries:
        return sum(1 for entry in islice(entries, 64)
                   if re.fullmatch(r"[0-9]{20}-[a-f0-9]{32}\.txt", entry.name)
                   and entry.is_file(follow_symlinks=False))


def _hint_status(folder, status):
    outcome = status.get("hintDecision")
    step = _count(status.get("hintStep"))
    last = ""
    if step is not None and outcome in ("try", "skip"):
        last = "Idea {} #{}".format("accepted" if outcome == "try" else "skipped", step)
    path = _inbox(folder, status)
    if path is None:
        return False, last
    try:
        queued = _pending(path)
    except OSError:
        return False, "Inbox unavailable"
    if queued:
        return True, "{} queued".format(queued) + ("  /  " + last if last else "")
    return True, last


def queue_hint(folder, expected, text):
    """Publish one private note atomically. Nothing goes through argv or a shell."""
    text = text.strip()
    if not text or len(text) > 600 or "\0" in text:
        raise ValueError("invalid note")
    current = _inbox(folder, _object(_read(folder / "status.json", 1024)[0]))
    if current is None or current != expected or _pending(current) >= 16:
        raise ValueError("unavailable inbox")
    name = "{:020d}-{}".format(time.time_ns(), uuid.uuid4().hex)
    handle = os.open(current, os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW)
    try:
        fd = os.open(name, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600, dir_fd=handle)
        try:
            with os.fdopen(fd, "wb") as stream:
                stream.write(text.encode("utf-8"))
                stream.flush()
                os.fsync(stream.fileno())
            os.rename(name, name + ".txt", src_dir_fd=handle, dst_dir_fd=handle)
        except Exception:
            os.unlink(name, dir_fd=handle)
            raise
    finally:
        os.close(handle)


_HINT_DIALOG = """
function run() {
  const app = Application.currentApplication()
  app.includeStandardAdditions = true
  app.activate()
  try {
    return app.displayDialog("Предложите другой подход. До 600 знаков. Не вводите секреты или пароли. Агент сможет использовать публичные ключевые слова для поиска.", {
      withTitle: "Qwen · подсказка агенту", defaultAnswer: "",
      buttons: ["Отмена", "Отправить"], cancelButton: "Отмена", defaultButton: "Отправить"
    }).textReturned
  } catch (e) {
    if (e.errorNumber === -128) return ""
    throw e
  }
}
"""


def _notice(message):
    subprocess.run(["/usr/bin/osascript", "-e",
                    'display dialog "' + message + '" with title "Qwen" buttons {"OK"} default button 1 giving up after 5'],
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)


def hint_dialog(folder):
    status = _object(_read(folder / "status.json", 1024)[0])
    path = _inbox(folder, status)
    if path is None:
        _notice("Сначала запустите обновлённый QwenRunner для этой задачи.")
        return
    try:
        response = subprocess.run(["/usr/bin/osascript", "-l", "JavaScript", "-e", _HINT_DIALOG],
                                  stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True)
        note = response.stdout.decode("utf-8").strip()
        if not note:
            return
        if len(note) > 600:
            _notice("Подсказка не отправлена. Сократите её до 600 знаков.")
            return
        queue_hint(folder, path, note)
    except (OSError, ValueError, subprocess.SubprocessError):
        _notice("Не удалось отправить подсказку. Проверьте запуск и очередь из 16 сообщений.")
        return
    if sample(folder).quality in ("LIVE", "STALE"):
        _notice("Подсказка в очереди. Qwen рассмотрит её после текущего действия.")
    else:
        _notice("Подсказка в очереди. Возобновите задачу в QwenRunner.")


class HintDialog:
    def __init__(self, folder):
        self.folder = folder
        self.thread = None

    def open(self):
        if sys.platform == "darwin" and not (self.thread and self.thread.is_alive()):
            self.thread = Thread(target=hint_dialog, args=(self.folder,), name="qwen-hint", daemon=True)
            self.thread.start()


def sample(folder, now=None, *, summary=False):
    now = time.time() if now is None else now
    if folder.is_symlink():
        return Snapshot()
    raw, updated = _read(folder / "status.json", 1024)
    status = _object(raw)
    state, step = status.get("status"), _count(status.get("step"))
    if not isinstance(state, str) or state not in STATES or state == "missing" or step is None:
        return Snapshot()
    age = max(0, now - updated)
    pid = _read(folder / "running.pid", 16)[0].strip()
    alive = False
    if pid.isdigit() and 1 < int(pid) < 2**31:
        try:
            os.kill(int(pid), 0)
            alive = True
        except OSError:
            pass
    if state in FINAL:
        quality = "LAST RUN"
    elif not alive:
        quality = "OFFLINE"
    else:
        quality = "STALE" if age > 180 else "LIVE"
    if summary:
        return Snapshot(state, quality, step, age)
    log = _read(folder / "progress.jsonl", 65536, tail=True)[0]
    events = {}
    for line in log.splitlines()[-96:]:
        item = _event(line)
        if item and item.step <= step:
            events[item.step] = item
    mode = _read(folder / "view.mode", 16)[0].strip()
    action = status.get("activity")
    action = action if isinstance(action, str) and (action in ACTIONS or action == "model") else ""
    can_hint, hint_status = _hint_status(folder, status)
    return Snapshot(state, quality, step, age, tuple(events.values())[-48:],
                    {b"show": True, b"hide": False}.get(mode), target=_count(status.get("target")), activity=action,
                    can_hint=can_hint and sys.platform == "darwin", hint_status=hint_status,
                    loaded_mib=_count(status.get("loadedMiB")), total_mib=_count(status.get("totalMiB")))


def read_frame(folder, toggle=False):
    frame = sample(folder)
    if toggle and frame.quality in ("LIVE", "STALE") and frame.state not in ("captcha", "question"):
        temp = folder / ("view." + uuid.uuid4().hex)
        try:
            with temp.open("xb") as f:
                f.write(b"hide" if frame.visible else b"show")
            temp.replace(folder / "view.mode")
            frame = sample(folder)
        except OSError:
            pass
    return frame


def pulse(port, item):
    """Explicit loopback only. No proxies, redirects, task IDs or user text."""
    identity = "{}:{}".format(item.timestamp, item.step)
    payload = json.dumps({"type": "work.message", "mode": "live",
                          "source": "Qwen / " + ACTIONS[item.action],
                          "id": hashlib.sha256(identity.encode()).hexdigest()[:24]})
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=.35)
    try:
        conn.request("POST", "/v1/events", payload, {"Content-Type": "application/json"})
        return conn.getresponse().status in (200, 202)
    except (OSError, http.client.HTTPException):
        return False
    finally:
        conn.close()


class Feed:
    def __init__(self, folder, plasma=None):
        self.folder, self.plasma = folder, plasma
        self.snapshot = Snapshot()
        self.hint = HintDialog(folder)
        self._stop, self._toggle = Event(), Event()
        self._thread = Thread(target=self._run, name="qwen-feed", daemon=True)
        self._thread.start()

    def toggle_browser(self):
        self._toggle.set()

    def _run(self):
        from dataclasses import replace
        last = time.time()
        link = "ARMED" if self.plasma else ""
        while not self._stop.is_set():
            toggle = self._toggle.is_set()
            if toggle:
                self._toggle.clear()
            frame = read_frame(self.folder, toggle)
            if self.plasma and frame.quality in ("LIVE", "LAST RUN") and frame.events:
                event = frame.events[-1]
                if last < event.timestamp <= time.time() + 2:
                    last = event.timestamp
                    link = "SENT" if pulse(self.plasma, event) else "OFFLINE"
            self.snapshot = replace(frame, plasma=link)
            self._stop.wait(.5)

    def close(self):
        self._stop.set()
        self._thread.join(timeout=1)


def plasma_frame(frame, since, now, previous_step):
    """The native HUD receives fixed labels and counters over a private pipe."""
    latest = frame.events[-1] if frame.events else None
    rows = []
    for item in reversed(frame.events):
        rows.append(dict(step=item.step, label=ACTIONS[item.action], error=item.error,
                         fresh=frame.quality in ("LIVE", "LAST RUN")
                         and item.step > previous_step and max(since, now - 2) < item.timestamp <= now))
    activity = "Model inference" if frame.activity == "model" else ACTIONS.get(frame.activity)
    if (frame.activity == "download" and frame.loaded_mib is not None and frame.total_mib
            and frame.loaded_mib <= frame.total_mib <= 3072):
        activity = f"Download {frame.loaded_mib}/{frame.total_mib} MiB"
    return dict(quality=frame.quality, state=STATES[frame.state], step=frame.step,
                age=int(frame.age) if frame.age is not None else None,
                activity=activity,
                can_hint=frame.can_hint, hint_status=frame.hint_status,
                attention=frame.state in ("captcha", "question"),
                confirmed=frame.state == "completed", visible=frame.visible,
                target=frame.target, files=latest.files if latest else None,
                sources=latest.sources if latest else None, changes=latest.changes if latest else None,
                checks=latest.checks if latest else None, parts=latest.parts if latest else None,
                rows=rows)


def plasma_pipe(task, commands, output):
    folder = run_directory(task)
    dialog = HintDialog(folder)
    since, last_step = time.time(), -1
    for command in commands:
        if command not in ("poll\n", "toggle\n", "hint\n"):
            break
        if command == "hint\n":
            dialog.open()
        frame = read_frame(folder, command == "toggle\n")
        now = time.time()
        print(json.dumps(plasma_frame(frame, since, now, last_step)), file=output, flush=True)
        if frame.step is not None:
            last_step = frame.step


if __name__ == "__main__":
    if sys.argv[1:2] == ["--hint"]:
        hint_dialog(run_directory(sys.argv[2] if len(sys.argv) > 2 else None))
    elif sys.argv[1:2] != ["--chats"]:
        plasma_pipe(sys.argv[1], sys.stdin, sys.stdout)
