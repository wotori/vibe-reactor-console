"""Local fixtures only. No real runner, desktop interaction or network."""
from io import StringIO
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from devos.qwen import run_directory
from devos.qwen_chats import Chats, create_chat, chat_pipe, request_pause


class ChatTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        env = patch.dict(os.environ, HOME=folder.name)
        env.start()
        self.addCleanup(env.stop)
        self.root = run_directory(None)
        self.root.mkdir(parents=True)
        (self.root / "running.pid").write_text(str(os.getpid()))
        self.status = self.root / "status.json"
        self.status.write_text(json.dumps(dict(status='running', step=7, control='a'*32)))
        self.base = self.root.parent / "chats"
        self.key = create_chat(self.base, "Тест", "PRIVATE INPUT")
        self.file = self.base / self.key / "request.txt"

    def test_click_selects_without_starting_or_leaking_prompt(self):
        out = StringIO()
        with patch("devos.qwen_chats.subprocess.Popen") as launch:
            chat_pipe("", "/fixture", ["poll\n", "select:" + self.key, "pause:default", "start:" + self.key], out)
            launch.assert_not_called()
        self.assertNotIn("PRIVATE", out.getvalue())
        first, selected, _, blocked = map(json.loads, out.getvalue().splitlines())
        self.assertEqual(first["active"], "default")
        self.assertEqual(selected["selected"], self.key)
        self.assertEqual(selected["quality"], "NO SIGNAL")
        self.assertIn("остановите", blocked["message"])
        self.assertFalse(list(self.root.glob('pause-*')))

    def test_pause_is_a_scoped_request_and_resume_is_explicit(self):
        self.assertTrue(request_pause(self.root))
        self.assertTrue((self.root / ('pause-' + 'a'*32)).is_file())
        self.status.write_text(json.dumps(dict(status='paused', step=7)))
        self.assertFalse(request_pause(self.root))
        with patch('devos.qwen_chats.subprocess.Popen') as launch:
            chats = Chats('', '/fixture')
            chats.update('select:' + self.key)
            launch.assert_not_called()
            chats.update('start:' + self.key)
            self.assertEqual(launch.call_args.args[0], ['/fixture', str(self.file)])
            self.assertTrue(launch.call_args.kwargs['start_new_session'])
            self.assertNotIn('PRIVATE', str(launch.call_args))

    def test_private_drafts_survive_reload_and_tasks_stay_separate(self):
        for i in range(4):
            create_chat(self.base, str(i), 'private task')
        self.assertEqual(self.file.stat().st_mode & 0o777, 0o600)
        self.assertNotEqual(self.root, run_directory(str(self.file)))
        chats = Chats('', '/fixture')
        data = chats.panel(chats.update('select:' + self.key))
        self.assertEqual(data['total'], 6)
        self.assertEqual(len(data['chats']), 3)
        self.assertIn(self.key, [c['id'] for c in data['chats']])
        self.assertEqual(data['active'], 'default')
        with self.assertRaises(ValueError):
            create_chat(self.base, 'empty', '  ')

    def test_composer_publishes_and_selects_a_draft_without_starting(self):
        from devos.qwen_chats import _compose
        chats = Chats('', '/fixture')
        with patch('devos.qwen_chats.subprocess.run') as dialog:
            dialog.return_value.stdout = json.dumps(["Название", "PRIVATE INPUT"]).encode()
            _compose(self.base, chats.created)
        with patch('devos.qwen_chats.subprocess.Popen') as launch:
            panel = chats.panel(chats.update('poll'))
            launch.assert_not_called()
        self.assertNotEqual(chats.selected, 'default')
        self.assertEqual(panel['active'], 'default')
        self.assertFalse(panel['busy'])
        self.assertIn("Название", [row["name"] for row in panel["chats"]])
        self.assertNotIn("PRIVATE INPUT", repr(panel))
