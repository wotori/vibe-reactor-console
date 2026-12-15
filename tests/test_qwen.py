"""Qwen Arena tests use temporary telemetry only. No task or model required."""

from datetime import datetime, timezone
from io import StringIO
import json
import os
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch

from devos.cli import parser, runtime_options
from devos.qwen import Feed, Snapshot, plasma_pipe, pulse, run_directory, sample
from devos.renderer import Renderer
from devos.runtime import Runtime
from devos.session import Session
from devos.sources import SourceProvider
from devos.terminal import Canvas
from tests.test_rendering import Screen


class QwenTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.status = self.root / "status.json"
        self.log = self.root / "progress.jsonl"
        self.pid = self.root / "running.pid"
        self.pid.write_text(str(os.getpid()))
        self.status.write_text(json.dumps(dict(status="running", step=5, target=7, activity="model")))
        self.log.write_text(self.line(5))
        (self.root / "view.mode").write_text("show")

    @staticmethod
    def line(step, action="read"):
        return json.dumps(dict(time=datetime.now(timezone.utc).isoformat(), step=step, action=action,
                               error="", sources=3, files=2, changes=1, checks=0, criteria=1,
                               private="NEVER SHOW THIS")) + "\n"

    def options(self, *args):
        cli = parser().parse_args(["--no-config", *args])
        return cli, runtime_options(cli)

    def test_explicit_cli_only_and_replay_isolation(self):
        args, options = self.options("--qwen")
        self.assertEqual((options["screen"], options["arena_mode"], options["data_mode"]), ("arena", "watch", "live"))
        self.assertNotIn("qwen", options)
        self.assertEqual(run_directory(args.qwen), run_directory(str(Path.home() / "Desktop/task.txt")))
        with patch("devos.qwen.Feed") as provider:
            regular, prefs = self.options("--screen", "arena")
            runtime = Runtime(regular, Session(**prefs, sources=SourceProvider(bundled=True)))
            runtime.close()
            provider.assert_not_called()
        for params in (("--qwen", "--replay", "session"), ("--qwen", "--terminal"),
                       ("--qwen-plasma", "1234"), ("--qwen", "--qwen-plasma", "65536"),
                       ("--qwen", "--agents", "demo")):
            with self.assertRaises(ValueError):
                self.options(*params)

    def test_bounded_nonblocking_private_tail(self):
        (self.root / "checkpoint.json").write_text("PRIVATE")
        self.log.write_text("X" * 100000 + "\n" + "".join(self.line(i) for i in range(1, 60)) +
                            self.line(59, "NEVER SHOW THIS") + self.line(59) + '{"broken"')
        self.status.write_text('{"status":"running","step":59,"activity":"NEVER SHOW THIS"}')
        frame = sample(self.root)
        self.assertEqual(frame.quality, "LIVE")
        self.assertEqual(len(frame.events), 48)
        self.assertEqual(frame.events[-1].step, 59)
        self.assertNotIn("NEVER SHOW THIS", repr(frame))
        self.assertNotIn("PRIVATE", repr(frame))
        self.log.unlink()
        self.log.symlink_to(self.status)
        self.assertFalse(sample(self.root).events)
        self.log.unlink()
        os.mkfifo(str(self.log))
        self.assertFalse(sample(self.root).events)

    def test_age_state_and_missing_stats(self):
        self.log.write_text('{"action":"write","step":5,"time":"2026-01-01T00:00:00Z","files":false}\n')
        self.assertIsNone(sample(self.root).events[-1].files)
        old = time.time() - 500
        os.utime(self.status, (old, old))
        self.assertEqual(sample(self.root).quality, "STALE")
        self.pid.unlink()
        self.assertEqual(sample(self.root).quality, "OFFLINE")
        self.status.write_text('{"status":"incomplete","step":5}')
        self.assertEqual(sample(self.root).quality, "LAST RUN")
        for invalid in ('{"status":"unknown","step":1}', 'null', '{"step":-1}', '{"status":[]}', '{'):
            self.status.write_text(invalid)
            self.assertEqual(sample(self.root), Snapshot())
        self.status.unlink()
        self.assertEqual(sample(self.root), Snapshot())

    def test_render_resize_and_privacy(self):
        _, options = self.options("--qwen")
        session = Session(**options)
        session.qwen = sample(self.root)
        for rows, cols in ((16, 48), (24, 80), (36, 120), (50, 205)):
            for zoom in (False, True):
                session.zoomed = zoom
                screen = Screen(rows, cols)
                with patch("os.open", side_effect=AssertionError("I/O in drawing")):
                    Renderer(Canvas(screen, color=False)).draw(session)
                self.assertIn("QWEN", screen.text())
                self.assertNotIn("NEVER SHOW THIS", screen.text())
                if not zoom:
                    self.assertIn("ACTION LOG", screen.text())
                    if cols >= 80:
                        self.assertIn("STEP REACTOR", screen.text())
        session.stream_view = True
        screen = Screen(36, 120)
        Renderer(Canvas(screen, color=False)).draw(session)
        self.assertNotIn("Read page", screen.text())
        self.assertIn("Agent activity hidden", screen.text())

    def test_enter_is_scoped_and_runtime_follows_existing_job(self):
        cli, prefs = self.options("--qwen", "does-not-exist.txt")
        session = Session(**prefs, sources=SourceProvider(bundled=True))
        with patch("devos.qwen.run_directory", return_value=self.root):
            runtime = Runtime(cli, session)
        self.addCleanup(runtime.close)
        for _ in range(60):
            runtime.update(.01)
            if session.qwen.step == 5:
                break
            time.sleep(.02)
        self.assertEqual(session.qwen.step, 5)
        self.assertTrue(session.qwen_visible)
        session.handle("accept")
        runtime.update(.01)
        for _ in range(80):
            if (self.root / "view.mode").read_text() == "hide":
                break
            time.sleep(.02)
        self.assertEqual((self.root / "view.mode").read_text(), "hide")
        session.handle("source")
        self.assertFalse(session.qwen_visible)
        session.handle("source")
        self.assertTrue(session.qwen_visible)
        session.stream_view = True
        session.handle("accept")
        self.assertNotIn("qwen-browser", session.pending_actions)
        session.choose_screen("replay")
        runtime.action("qwen-browser")
        self.assertIn("read-only", session.status_message)
        runtime.close()
        self.assertFalse(runtime.qwen_feed._thread.is_alive())
        self.assertTrue(self.pid.exists())

    def test_plasma_posts_only_anonymous_event_to_loopback(self):
        item = sample(self.root).events[0]
        with patch("devos.qwen.http.client.HTTPConnection") as client:
            client.return_value.getresponse.return_value.status = 202
            self.assertTrue(pulse(8765, item))
            client.assert_called_once_with("127.0.0.1", 8765, timeout=.35)
            method, path, body, _ = client.return_value.request.call_args.args
            self.assertEqual((method, path), ("POST", "/v1/events"))
            self.assertEqual(set(json.loads(body)), {"type", "id", "source", "mode"})
            self.assertNotIn("NEVER SHOW THIS", body)
            client.return_value.request.side_effect = OSError()
            self.assertFalse(pulse(8765, item))

    def test_no_historical_pulses(self):
        with patch("devos.qwen.pulse") as submit:
            watcher = Feed(self.root, 8765)
            try:
                for _ in range(50):
                    if watcher.snapshot.step == 5:
                        break
                    time.sleep(.015)
                self.assertEqual(watcher.snapshot.step, 5)
                submit.assert_not_called()
            finally:
                watcher.close()

    def test_native_pipe_redaction_new_steps_and_no_replay(self):
        def commands():
            yield "poll\n"
            time.sleep(.005)
            self.status.write_text('{"status":"running","step":7,"activity":"Secret URL"}')
            self.log.write_text(self.line(5) + self.line(6, "read") +
                                self.line(7, "download").replace('"error": ""', '"error": "Secret URL"'))
            yield "poll\n"
            self.log.write_text(self.line(7, "download"))
            yield "toggle\n"
            yield "unsupported\n"
            yield "toggle\n"

        data = StringIO()
        with patch("devos.qwen.run_directory", return_value=self.root):
            plasma_pipe("unused", commands(), data)
        self.assertNotIn("NEVER SHOW THIS", data.getvalue())
        self.assertNotIn("Secret URL", data.getvalue())
        first, next_frame, duplicate = map(json.loads, data.getvalue().splitlines())
        self.assertEqual(first["quality"], "LIVE")
        self.assertEqual(first["activity"], "Model inference")
        self.assertEqual((first["files"], first["target"]), (2, 7))
        self.assertFalse(first["rows"][0]["fresh"])
        self.assertEqual([row["fresh"] for row in next_frame["rows"]], [True, True, False])
        self.assertEqual(next_frame["rows"][0]["error"], "error")
        self.assertFalse(duplicate["rows"][0]["fresh"])
        self.assertFalse(duplicate["visible"])

    def test_native_download_heartbeat_is_numeric_and_bounded(self):
        for current, total, expected in ((7, 31, "Download 7/31 MiB"), ("private", 50, "Download"),
                                         (31, 3, "Download"), (1, 3073, "Download")):
            self.status.write_text(json.dumps(dict(status="running", step=5, activity="download",
                                                   loadedMiB=current, totalMiB=total)))
            data = StringIO()
            with patch("devos.qwen.run_directory", return_value=self.root):
                plasma_pipe("unused", ["poll\n"], data)
            self.assertEqual(json.loads(data.getvalue())["activity"], expected)

    def test_native_manual_checks_and_offline_are_read_only(self):
        for state in ("captcha", "question", "completed", "incomplete"):
            self.status.write_text(json.dumps(dict(status=state, step=5)))
            data = StringIO()
            with patch("devos.qwen.run_directory", return_value=self.root):
                plasma_pipe("unused", ["toggle\n"], data)
            frame = json.loads(data.getvalue())
            self.assertTrue(frame["visible"])
            self.assertEqual(frame["attention"], state in ("captcha", "question"))
            self.assertEqual(frame["confirmed"], state == "completed")
        self.status.unlink()
        data = StringIO()
        with patch("devos.qwen.run_directory", return_value=self.root):
            plasma_pipe("unused", ["toggle\n"], data)
        self.assertEqual(json.loads(data.getvalue())["quality"], "NO SIGNAL")

    def test_hint_is_private_atomic_and_session_scoped(self):
        from devos.qwen import queue_hint
        key = 'a' * 32
        path = self.root / ('hints-' + key)
        path.mkdir()
        self.status.write_text(json.dumps(dict(status='running', step=5, inbox=key)))
        queue_hint(self.root, path, 'Попробуй другой подход')
        note, = list(path.glob("*.txt"))
        self.assertEqual(note.stat().st_mode & 0o777, 0o600)
        self.assertEqual(sample(self.root).hint_status, "1 queued")
        self.assertNotIn('подход', repr(sample(self.root)))
        self.status.write_text(json.dumps(dict(status='running', step=6, inbox='b'*32,
                                                hintDecision='try', hintStep=6)))
        with self.assertRaises(ValueError):
            queue_hint(self.root, path, "old")
        self.assertEqual(sample(self.root).hint_status, "Idea accepted #6")

    def test_handoff_key_scoped_to_live_qwen(self):
        _, options = self.options("--qwen")
        session = Session(**options)
        session.qwen = sample(self.root)
        session.handle("handoff")
        self.assertIn("qwen-hint", session.pending_actions)
        session.pending_actions.clear()
        session.stream_view = True
        session.handle("handoff")
        self.assertNotIn("qwen-hint", session.pending_actions)
