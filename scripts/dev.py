"""Build into an isolated directory, validate before switching, keep one rollback."""
import fcntl
import hashlib
import json
import os
from pathlib import Path
import subprocess as sp
import sys
import tempfile
import time

ROOT = Path(__file__).resolve().parent.parent
HOME = ROOT / '.desktop-dev'
MODEL = Path(os.environ.get('PET_MODEL_DIR') or ROOT / 'assets' / '德蕾琪娜').resolve()
APP = HOME / '小挽昼.app'
PREVIOUS = HOME / 'previous.app'
STAMP = HOME / 'current.json'
EXE = Path('Contents/MacOS/Wanzhou')


def digest():
    h = hashlib.sha256()
    paths = [ROOT / 'package.json', ROOT / 'package-lock.json', ROOT / 'scripts/bundle.mjs', ROOT / 'LICENSE', ROOT / 'licenses/mmd-parser.txt']
    for d in ['desktop/runtime', 'desktop/mac', 'scripts/mac']:
        paths += sorted((ROOT/d).glob('*'))
    for file in ['motion/engine', 'motion/triggers', 'motion/player',
                 'rig/standing', 'rig/expressions', 'rig/hit-test']:
        paths.append(ROOT / 'desktop' / (file + '.js'))
    for p in paths:
        if p.is_file():
            h.update(p.name.encode())
            h.update(p.read_bytes())
    return h.hexdigest()


def state():
    try:
        return json.loads(STAMP.read_text())
    except (OSError, ValueError):
        return {}


def validate(app):
    sp.run(['node', 'scripts/mac/audit.mjs', app], cwd=ROOT, check=True)
    if MODEL.is_dir():
        sp.run([app/EXE, '--check', '--model', MODEL], timeout=45, check=True)


def build(app):
    if not (ROOT/'node_modules/three/build/three.min.js').exists():
        sp.run(['npm', 'ci', '--ignore-scripts'], cwd=ROOT, check=True)
    sp.run(['zsh', 'scripts/mac/build.sh', app], cwd=ROOT, check=True)
    validate(app)


def launch():
    args = [APP / EXE]
    if MODEL.is_dir():
        args.extend(['--model', MODEL])
    proc = sp.Popen(args, cwd=ROOT)
    time.sleep(.5)
    return proc


def replace(current, version):
    with tempfile.TemporaryDirectory(dir=HOME) as tmp:
        incoming = Path(tmp) / '小挽昼.app'
        build(incoming)
        if version != digest() or (current and current.poll() is not None):
            return current
        if current:
            current.terminate()
            current.wait(timeout=8)
        if APP.exists():
            if PREVIOUS.exists():
                PREVIOUS.rename(Path(tmp)/'retired.app')
            APP.rename(PREVIOUS)
        try:
            incoming.rename(APP)
            new = launch()
            if new.poll() not in [None, 0]:
                raise RuntimeError('桌宠未能启动')
        except Exception:
            if APP.exists():
                APP.rename(Path(tmp)/'failed.app')
            if not PREVIOUS.exists():
                raise
            PREVIOUS.rename(APP)
            print('已回退到上次构建', flush=True)
            return launch()
        STAMP.write_text(json.dumps({'version':version,'pid':new.pid})+'\n')
        return new


def watch():
    HOME.mkdir(exist_ok=True)
    with (HOME/'watch.lock').open('a') as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            print('开发预览已运行')
            return
        previous = digest()
        if (APP/EXE).exists() and state().get('version') == previous:
            validate(APP)
            proc = launch()
        else:
            try:
                proc = replace(None, previous)
            except Exception:
                if not (APP/EXE).exists():
                    raise
                print('构建失败，保留上次可用预览',file=sys.stderr)
                proc = launch()
        if proc is None:
            raise RuntimeError('文件在构建中变动，请重新启动预览')
        if proc.poll() == 0:
            print('已有独立版在运行。开发热更新前请先从菜单栏退出独立版。')
            return
        try:
            while proc.poll() is None:
                time.sleep(2)
                try:
                    version = digest()
                    if previous == version:
                        continue
                    time.sleep(.6)
                    if version != digest():
                        continue
                    previous = version
                    proc = replace(proc, version)
                except Exception as exc:
                    print('未切换，保留上次构建',exc,file=sys.stderr,flush=True)
        finally:
            if proc.poll() is None:
                proc.terminate()
                proc.wait(timeout=8)


if __name__ == '__main__':
    watch()
