"""Pure Agent Arena composition for the local QwenRunner feed."""

from datetime import datetime
from .qwen import ACTIONS, STATES
from .reactor import render_reactor
from .terminal import Rect


def _num(n):
    return "--" if n is None else str(n)


def _stage(item):
    if item.action in ("search", "open", "follow"):
        return 1
    if item.action in ("read", "links", "sources", "task"):
        return 2
    if item.action in ("download", "files"):
        return 3
    if item.action in ("write", "replace", "clear", "draft"):
        return 4
    if item.action in ("verify", "confirm", "revise", "done"):
        return 5
    return 0


def _metrics(canvas, rect, snap, current, compact):
    p = canvas.panel(rect, "QWEN / LOCAL AGENT", snap.quality)
    age = "--" if snap.age is None else str(int(snap.age)) + "s"
    active = snap.quality in ("LIVE", "STALE")
    state = "Agent not running" if snap.quality == "OFFLINE" else STATES[snap.state]
    if active and snap.state == "running" and snap.activity:
        state = ACTIONS.get(snap.activity, "Model inference")
    tone = "warn" if snap.state in ("captcha", "question", "failed", "incomplete") or not active else "main"
    if snap.state == "completed":
        tone = "accent"
    p.put(0, 0, "#{}  {}  /  {}".format(_num(snap.step), state.upper(), age), tone, True)
    if snap.hint_status and p.height > 2:
        p.put(2, 0, snap.hint_status, "accent", True)
    if not current:
        p.put(2, 0, "Waiting for QwenRunner telemetry", "accent")
        p.put(3, 0, "Start the runner with the same task path.", "muted")
        return
    p.put(1, 0, "Last  " + ACTIONS[current.action], "text")
    counts = (("Files", current.files), ("Excerpts", current.sources), ("Edits", current.changes))
    p.put(3, 0, "    ".join(k + " " + _num(v) for k, v in counts), "accent", True)
    p.put(4, 0, "Checked parts  {} / {}".format(_num(current.checks), _num(current.parts)), "text")
    if snap.target and p.height > 6:
        size = max(3, min(24, p.width - 21))
        ratio = min(1., current.files / snap.target) if current.files is not None else None
        fill = round(size * (ratio or 0.))
        meter = "=" * fill + "." * (size - fill) if ratio is not None else "?" * size
        p.put(5, 0, "Files [{0}] {1}/{2}".format(meter, _num(current.files), snap.target), "main", True)
    if compact:
        if p.height >= 9:
            p.put(7, 0, "BROWSER  " + {True: "SHOWN", False: "HIDDEN", None: "--"}[snap.visible], "muted")
        if p.height >= 11:
            p.put(9, 0, "Last steps  " + "".join("!" if e.error else "PWRSDC"[_stage(e)]
                                                for e in snap.events[-min(20, p.width - 12):]), "accent")
        return
    events = snap.events[-min(p.width - 1, 32):]
    stages = [_stage(event) for event in events]
    p.put(6, 0, "LAST {} STEPS".format(len(events)), "muted")
    for index, label in enumerate(("Plan", "Web", "Read", "Save", "Draft", "Check")):
        count = stages.count(index)
        hot = stages[-1] == index
        tone = "accent" if hot else "text" if count else "muted"
        p.put(7 + index, 0, (" > " if hot else "   ") + label.ljust(6), tone, hot)
        size = max(1, min(22, p.width - 15))
        fill = round(size * count / max(1, len(events)))
        p.put(7 + index, 10, "#" * fill + "." * (size - fill), tone)
        p.put(7 + index, 11 + size, str(count), tone)
    if p.height >= 15:
        p.put(p.height - 1, 0, "Browser: " + {True: "shown", False: "hidden", None: "--"}[snap.visible]
              + ("  /  GPU " + snap.plasma if snap.plasma else ""), "muted")


def _timeline(canvas, rect, snap):
    p = canvas.panel(rect, "ACTION LOG", "NEWEST FIRST")
    if not snap.events:
        p.put(0, 0, "No recorded steps", "muted")
    for i, item in enumerate(reversed(snap.events[-p.height:])):
        at = datetime.fromtimestamp(item.timestamp).strftime("%H:%M:%S")
        label = ACTIONS[item.action]
        tone = "warn" if item.error else "accent" if i == 0 else "text"
        p.put(i, 0, "{}   {:>4}   {}".format(at, item.step, label), tone, i == 0)
        if item.error:
            reason = item.error.replace("_", " ").upper()
            pos = p.width - len(reason) - 2
            if pos >= 18 + len(label):
                p.put(i, pos, "! " + reason, "warn", True)
            else:
                p.put(i, 9, "!", "warn", True)
        elif p.width >= 72:
            p.put(i, p.width - 25, "FILES {:>3}  EXCERPTS {:>4}".format(
                _num(item.files), _num(item.sources)), "muted")


def _reactor(canvas, rect, snap, elapsed):
    p = canvas.panel(rect, "STEP REACTOR", "QWEN")
    active = snap.quality == "LIVE" and bool(snap.events)
    strength = max(0., 1. - (snap.age or 0.) / 12.) if active else 0.
    params = {"energy": .08 + .92 * strength,
              "particle_count": min(100, len(snap.events) + int(40 * strength)) if active else 0}
    pixels = render_reactor(elapsed if active else 0., p.width, p.height - 2, params)
    for (x, y), pixel in pixels.items():
        p.put(y, x, pixel.char, pixel.tone if active else "muted", pixel.bold)
    recent = snap.events[-p.width:]
    for x, item in enumerate(recent):
        p.put(p.height - 1, x, "!" if item.error else "PWRSDC"[_stage(item)],
              "warn" if item.error else "accent" if x == len(recent) - 1 else "muted")


def draw(renderer, session, rows, cols):
    canvas, snap = renderer.canvas, session.qwen
    w, h = cols - 2, rows - 4
    if w < 46 or h < 12:
        return
    if session.stream_view:
        canvas.panel(Rect(3, 1, h, w), "QWEN / STREAM VIEW").put(1, 0, "Agent activity hidden", "muted")
        return
    idea = "H: idea   " if snap.can_hint else ""
    hint = idea + "Enter: toggle browser   O: focus   Z: zoom   F3: terminals   Q: exit viewer"
    if cols >= 100 and not session.status_message:
        canvas.put(2, 2, hint, "muted", limit=cols - 4)
    if cols < 100:
        canvas.put(2, 2, " " * (cols - 4), "muted")
        canvas.put(2, 2, idea + "Enter browser   O focus   Z zoom   Q exit", "muted", limit=cols-4)
    current = snap.events[-1] if snap.events else None
    focus = session.focused_panel
    if session.zoomed:
        rect = Rect(3, 1, h, w)
        if focus == "terminal-right":
            _reactor(canvas, rect, snap, session.visual_time)
        elif focus == "handoffs":
            _timeline(canvas, rect, snap)
        else:
            _metrics(canvas, rect, snap, current, h < 17)
        return
    lower = max(5, min(13, h // 3))
    top = h - lower
    side = w // 2 if cols >= 76 and top >= 10 else 0
    _metrics(canvas, Rect(3, 1, top, w - side), snap, current, top < 15)
    if side:
        _reactor(canvas, Rect(3, 1 + w - side, top, side), snap, session.visual_time)
    _timeline(canvas, Rect(3 + top, 1, lower, w), snap)
