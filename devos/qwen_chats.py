"""Local job controls for Plasma. Only explicit titles are sent to the HUD."""

import json
import os
from pathlib import Path
from queue import Empty, SimpleQueue
import re
import subprocess
import sys
from threading import Thread
import time
import uuid

# Plasma concatenates these two stdlib modules into its isolated sampler.
if __name__ != "__main__":
    from .qwen import (_object, _read, _notice, HintDialog, run_directory,
                       sample, read_frame, plasma_frame)


_NEW_CHAT = """
ObjC.import('AppKit')
function run() {
  const app = $.NSApplication.sharedApplication
  app.setActivationPolicy($.NSApplicationActivationPolicyAccessory)
  app.activateIgnoringOtherApps(true)
  const alert = $.NSAlert.alloc.init
  alert.messageText = 'Новый чат с Qwen'
  alert.informativeText = 'Что поручить агенту? Введите задание в большое поле. Название под ним можно пропустить.'
  const box = $.NSView.alloc.initWithFrame($.NSMakeRect(0,0,480,284))
  const title = $.NSTextField.alloc.initWithFrame($.NSMakeRect(0,32,480,26))
  title.placeholderString = 'Название в боковой панели (необязательно)'
  const scroll = $.NSScrollView.alloc.initWithFrame($.NSMakeRect(0,66,480,216))
  scroll.hasVerticalScroller = true
  scroll.borderType = $.NSBezelBorder
  const body = $.NSTextView.alloc.initWithFrame($.NSMakeRect(0,0,460,220))
  body.richText = false
  body.allowsUndo = true
  body.importsGraphics = false
  body.font = $.NSFont.systemFontOfSize(14)
  body.textContainerInset = $.NSMakeSize(7,7)
  body.verticallyResizable = true
  body.maxSize = $.NSMakeSize(480,100000)
  scroll.documentView = body
  const info = $.NSTextField.labelWithString('')
  info.frame = $.NSMakeRect(0,3,368,18)
  info.font = $.NSFont.systemFontOfSize(12)
  box.addSubview(scroll)
  box.addSubview(title)
  box.addSubview(info)
  const paste = $.NSButton.buttonWithTitleTargetAction('Вставить', body, 'paste:')
  paste.frame = $.NSMakeRect(374,0,106,28)
  box.addSubview(paste)
  alert.accessoryView = box
  const submit = alert.addButtonWithTitle('Создать чат')
  const cancel = alert.addButtonWithTitle('Отмена')
  const sheet = alert.addButtonWithTitle('Из XLSX…')
  cancel.keyEquivalent = String.fromCharCode(27)
  alert.window.initialFirstResponder = body
  body.nextKeyView = title
  // osascript lacks the Edit menu that normally routes shortcuts to the field editor.
  const bar = $.NSMenu.alloc.initWithTitle('Qwen')
  bar.addItem($.NSMenuItem.alloc.init)
  const edit = $.NSMenu.alloc.initWithTitle('Правка')
  edit.autoenablesItems = false
  const parent = $.NSMenuItem.alloc.init
  bar.addItem(parent)
  parent.submenu = edit
  for (const [label, action, key] of [
      ['Отменить', 'undo:', 'z'], ['Повторить', 'redo:', 'Z'],
      ['Вырезать', 'cut:', 'x'], ['Копировать', 'copy:', 'c'],
      ['Вставить', 'paste:', 'v'], ['Выбрать всё', 'selectAll:', 'a']]) {
    const item = edit.addItemWithTitleActionKeyEquivalent(label, action, key)
    if (key === 'v') item.target = body
  }
  edit.addItemWithTitleActionKeyEquivalent('Вставить в задание', 'paste:', 'м').target = body
  app.mainMenu = bar
  function fields() {
    const text = ObjC.unwrap(body.textStorage.string).trim()
    const name = ObjC.unwrap(title.stringValue).trim()
    return text ? [name,text] : ['',name]
  }
  function validate() {
    const pair = fields()
    const count = pair[1].length
    sheet.enabled = !ObjC.unwrap(body.textStorage.string).trim()
    submit.enabled = count > 0 && count <= 48000
    info.stringValue = !count ? 'Введите текст задания' :
      count > 48000 ? 'Слишком длинное задание — ' + count + ' из 48 000 знаков' :
      !ObjC.unwrap(body.textStorage.string).trim() ? 'Текст нижней строки станет заданием' :
      'Задание готово · ' + count + ' из 48 000 знаков'
  }
  const center = $.NSNotificationCenter.defaultCenter
  const observer = center.addObserverForNameObjectQueueUsingBlock(
    $.NSTextDidChangeNotification, body, $.NSOperationQueue.mainQueue, function(note) { validate() })
  const titleObserver = center.addObserverForNameObjectQueueUsingBlock(
    $.NSControlTextDidChangeNotification, title, $.NSOperationQueue.mainQueue, function(note) { validate() })
  validate()
  // JXA can return a string for NSModalResponse.
  const result = Number(alert.runModal)
  center.removeObserver(observer)
  center.removeObserver(titleObserver)
  if (result === 1002) {
    const picker = $.NSOpenPanel.openPanel
    picker.allowedFileTypes = $(['xlsx'])
    picker.allowsMultipleSelection = false
    picker.canChooseDirectories = false
    picker.message = 'Создать черновик из публичных ссылок HTTPS. Перед запуском проверьте список в разделе «Задача».'
    if (Number(picker.runModal) !== 1) return ''
    return JSON.stringify({sheet:ObjC.unwrap(picker.URL.path), name:ObjC.unwrap(title.stringValue)})
  }
  return result === 1000 ? JSON.stringify(fields()) : ''
}
"""


def _title(text):
    return " ".join(''.join(c for c in text if c.isprintable()).split())[:48] or 'Новый чат'


def create_chat(base, name, prompt):
    if not prompt.strip() or len(prompt) > 48000:
        raise ValueError("empty or oversized request")
    base.mkdir(mode=0o700, parents=True, exist_ok=True)
    if base.is_symlink():
        raise ValueError("invalid storage")
    key = uuid.uuid4().hex
    temp = base / ('.' + key)
    temp.mkdir(mode=0o700)
    for file, value in (("title.txt", _title(name)), ("request.txt", prompt)):
        with os.fdopen(os.open(temp / file, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'wb') as out:
            out.write(value.encode('utf-8'))
    temp.rename(base / key)
    return key


def _public_link(url):
    """Prefilter the draft. The worker checks every actual request and its DNS result."""
    import ipaddress
    from urllib.parse import urlsplit, unquote

    if (not url.startswith('https://') or len(url) > 512 or
            re.search(r'[\s\\\x00-\x1f]', url)):
        return False
    try:
        parts = urlsplit(url)
        host = (parts.hostname or '').rstrip('.')
        if (parts.username is not None or parts.password is not None or
                parts.port not in (None, 443) or '.' not in host or
                host.split('.')[-1] in ('local', 'localhost', 'internal', 'lan', 'home', 'arpa')):
            return False
        if host.split('.')[-1].isdigit():
            ip = ipaddress.ip_address(host)
            if ip.version != 4 or not ip.is_global or ip.is_multicast:
                return False
        if re.search(r'(?i)/users/|[^\s/@]+@[^\s/@]+\.[a-z]+', unquote(url)):
            return False
        return not (re.search(r'(?i)(?:^|&)(access_token|password|secret|session|auth|api_key|key|token|signature|x-amz-signature)=',
                              unquote(parts.query)) or
                    re.search(r'(?i)[/?&=](delete|remove|destroy|erase|wipe|formatdisk|revoke|unsubscribe|logout|purchase|pay|checkout|confirm|send|submit|subscribe|order|login|signout|upload)(?:[/?&=#]|$)',
                              unquote(url)))
    except ValueError:
        return False


def workbook_task(path):
    """Read only static hyperlinks used by cells. Never evaluate formulas or extract members."""
    from xml.etree import ElementTree as ET
    from zipfile import ZipFile, BadZipFile

    if path.suffix.lower() != ".xlsx" or path.is_symlink() or not path.is_file() or path.stat().st_size > 16 << 20:
        raise ValueError("invalid workbook")
    links = {}
    budget = 32 << 20

    def xml(name):
        nonlocal budget
        budget -= book.getinfo(name).file_size
        if budget < 0:
            raise ValueError("large workbook")
        data = book.read(name)
        if b"<!DOCTYPE" in data or b"\0" in data:
            raise ValueError("unsupported XML")
        return ET.fromstring(data)

    try:
        with ZipFile(path) as book:
            names = set(book.namelist())
            for name in book.namelist():
                if not re.fullmatch(r'xl/worksheets/sheet[0-9]+[.]xml', name):
                    continue
                rels = 'xl/worksheets/_rels/' + name.split('/')[-1] + '.rels'
                if rels not in names:
                    continue
                targets = {el.get('Id'): el.get('Target', '') for el in xml(rels)
                           if el.get('Type', '').endswith('/hyperlink') and el.get('TargetMode') == 'External'}
                for link in xml(name).iterfind('.//{*}hyperlink'):
                    rid = link.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id')
                    url = targets.get(rid, '')
                    if _public_link(url):
                        links[url] = None
                        if len(links) > 128:
                            raise ValueError("too many links")
    except (BadZipFile, ET.ParseError, RuntimeError, KeyError) as error:
        raise ValueError("invalid workbook") from error
    if not 1 <= len(links) <= 128:
        raise ValueError("unsupported number of links")
    return '@download-list\n' + '\n'.join(links)


def _compose(base, result):
    try:
        reply = subprocess.run(['/usr/bin/osascript', '-l', 'JavaScript', '-e', _NEW_CHAT],
                               stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True)
        if reply.stdout.strip():
            value = json.loads(reply.stdout)
            if isinstance(value, dict):
                try:
                    task = workbook_task(Path(value['sheet']))
                except (ValueError, OSError):
                    _notice('Проверьте XLSX. Нужны от 1 до 128 уникальных публичных ссылок HTTPS.')
                    return
                name = value['name'].strip() or 'XLSX · ' + str(task.count('\n'))
            else:
                name, task = value
            result.put(create_chat(base, name, task))
    except (ValueError, OSError, subprocess.SubprocessError):
        _notice("Не удалось создать чат. Проверьте доступ к папке QwenRunner.")


def request_pause(folder):
    status = _object(_read(folder / 'status.json', 1024)[0])
    token = status.get('control')
    if (folder.is_symlink() or not isinstance(token, str) or not re.fullmatch('[0-9a-f]{32}', token)
            or sample(folder).quality not in ('LIVE', 'STALE')):
        return False
    # Never send a signal to a PID from a telemetry file.
    try:
        with (folder / ('pause-' + token)).open('xb'):
            pass
    except FileExistsError:
        pass
    return True


class Chats:
    def __init__(self, task, runner):
        self.default = Path(os.path.abspath(os.path.expanduser(task or '~/Desktop/task.txt')))
        self.base = run_directory(None).parent / 'chats'
        self.runner = Path(runner)
        self.selected = 'default'
        self.entries = {}
        self.created = SimpleQueue()
        self.composer = self.dialog = None
        self.jobs = {}
        self.message = ''
        self.until = 0
        self.refresh()
        if not task:
            self.selected = next((key for key in self.entries if self.active(key)), 'default')

    def refresh(self):
        rows = [('default', self.default, 'Основная задача')]
        if self.base.is_dir() and not self.base.is_symlink():
            chats = []
            for path in self.base.iterdir():
                if not re.fullmatch('[a-f0-9]{32}', path.name) or path.is_symlink() or not path.is_dir():
                    continue
                file = path / 'request.txt'
                if not file.is_symlink() and file.is_file():
                    title = _read(path / 'title.txt', 256)[0].decode('utf-8', 'replace')
                    chats.append((path.stat().st_mtime_ns, path.name, file, _title(title)))
            rows.extend(item[1:] for item in sorted(chats, reverse=True))
        self.entries = {key: (file, title, run_directory(str(file))) for key, file, title in rows}
        if self.selected not in self.entries:
            self.selected = 'default'
        for key, child in list(self.jobs.items()):
            if child.poll() is not None:
                del self.jobs[key]
                if child.returncode:
                    self.note('Ошибка запуска агента')

    def note(self, message):
        self.message, self.until = message, time.monotonic() + 5

    def active(self, key):
        return key in self.jobs or sample(self.entries[key][2], summary=True).quality in ('LIVE', 'STALE')

    def act(self, verb):
        key = self.selected
        file, _, folder = self.entries[key]
        if verb == 'new':
            if not self.composer or not self.composer.is_alive():
                self.composer = Thread(target=_compose, args=(self.base, self.created), daemon=True)
                self.composer.start()
        elif verb == 'pause':
            self.note('Остановка…' if request_pause(folder) else 'Обновите запуск QwenRunner')
        elif verb == 'start':
            if file.is_symlink() or not file.is_file() or folder.is_symlink():
                self.note('Файл задачи недоступен')
            elif any(self.active(k) for k in self.entries):
                self.note('Сначала остановите активную задачу')
            elif sample(folder).state != 'completed':
                self.jobs[key] = subprocess.Popen([str(self.runner), str(file)], stdin=subprocess.DEVNULL,
                    stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
                self.note('Запуск Qwen…')
        elif verb == 'hint':
            if not self.dialog or not self.dialog.thread or not self.dialog.thread.is_alive():
                self.dialog = HintDialog(folder)
                self.dialog.open()
        elif verb in ('files', 'result', 'request'):
            if folder.is_symlink():
                return
            if verb == 'files':
                path = folder / 'downloads'
                folder.mkdir(mode=0o700, parents=True, exist_ok=True)
                path.mkdir(mode=0o700, exist_ok=True)
            elif verb == 'request':
                path = file
            else:
                path = folder / ('result.txt' if sample(folder).state == 'completed' else 'partial.txt')
            if not path.is_symlink() and (path.is_dir() if verb == 'files' else path.is_file()):
                subprocess.run(['/usr/bin/open', *([] if verb == 'files' else ['-t']), str(path)],
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
            else:
                self.note('Пока нет сохранённых файлов' if verb == 'files' else 'Пока нет результата')

    def update(self, command):
        self.refresh()
        try:
            new = self.created.get_nowait()
            if new not in self.entries:
                self.refresh()
            if new in self.entries:
                self.selected = new
                self.note('Чат создан. Остановите активную задачу' if any(self.active(k) for k in self.entries) else 'Чат создан. Нажмите Старт')
        except Empty:
            pass
        verb, _, key = command.partition(':')
        if verb == 'select' and key in self.entries:
            self.selected = key
            self.until = 0
        elif key == self.selected:
            try:
                self.act(verb)
            except (ValueError, OSError, subprocess.SubprocessError):
                self.note('Не удалось выполнить действие')
        return read_frame(self.entries[self.selected][2], verb == 'toggle' and key == self.selected)

    def panel(self, current):
        keys = list(self.entries)
        index = keys.index(self.selected)
        begin = max(0, min(index - 1, len(keys) - 3))
        live = []
        items = []
        for i, key in enumerate(keys):
            _, title, folder = self.entries[key]
            snap = current if key == self.selected else sample(folder, summary=True)
            running = snap.quality in ('LIVE', 'STALE') or key in self.jobs
            if running:
                live.append(key)
            if begin <= i < begin + 3:
                label = 'В работе' if running else {'completed':'Готово','missing':'Новый',
                    'incomplete':'Не готово','failed':'Ошибка'}.get(snap.state,'Пауза')
                if running and snap.state in ('captcha', 'question'):
                    label = 'Ждёт вас'
                items.append(dict(id=key, name=title, active=running, label=label))
        return dict(chats=items, selected=self.selected, total=len(keys), position=index+1,
                    prev=keys[index-1] if index else '', next=keys[index+1] if index+1<len(keys) else '',
                    active=live[0] if live else '', busy=self.selected in live,
                    message=self.message if time.monotonic() < self.until else '')


def chat_pipe(task, runner, commands, output):
    chats = Chats(task, runner)
    since, last_step = time.time(), -1
    for line in commands:
        verb = line.strip()
        if verb != 'poll' and not re.fullmatch(
                '(select|start|pause|toggle|hint|new|files|result|request):(default|[a-f0-9]{32})', verb):
            return
        previous = chats.selected
        frame = chats.update(verb)
        now = time.time()
        if previous != chats.selected:
            since, last_step = now, -1
        data = plasma_frame(frame, since, now, last_step)
        data.update(chats.panel(frame))
        print(json.dumps(data), file=output, flush=True)
        if frame.step is not None:
            last_step = frame.step


if __name__ == '__main__':
    chat_pipe(sys.argv[2], sys.argv[3], sys.stdin, sys.stdout)
