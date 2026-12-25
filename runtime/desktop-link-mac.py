"""ZeroG Blender and MCP client for the Python interpreter bundled with Blender."""
import concurrent.futures
import getpass
import json
import math
import os
from pathlib import Path
import re
import socket
import struct
import subprocess
import sys
import tempfile
import time
from urllib.error import HTTPError
from urllib.parse import quote, unquote
from urllib.request import build_opener, HTTPRedirectHandler, ProxyHandler, Request

SERVER = None  # STUDIO_SERVER
SCRIPTS = None  # STUDIO_SCRIPTS
SCRIPT = Path(__file__).resolve()
LIMIT = 100 * 1024 * 1024


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def request(route, token=None, data=None, headers=None, timeout=900):
    headers = dict(headers or {})
    if token:
        headers['Authorization'] = 'Bearer ' + token
    if isinstance(data, dict):
        data = json.dumps(data).encode()
        headers['Content-Type'] = 'application/json'
    req = Request(SERVER + '/api/' + route, data, headers)
    with build_opener(ProxyHandler({}), NoRedirect()).open(req, timeout=timeout) as response:
        content = response.read(LIMIT + 1)
        if len(content) > LIMIT:
            raise ValueError('文件超出限制。')
        return response.headers, content


def post(route, data, token=None):
    return json.loads(request('devices/' + route, token, data, timeout=15)[1])


def mcp(token):
    for line in sys.stdin:
        msg = None
        try:
            msg = json.loads(line)
            headers = {'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream'}
            _, result = request('member-mcp', token, line.encode(), headers)
            if 'id' in msg and result:
                print(json.dumps(json.loads(result)), flush=True)
        except Exception as error:
            if isinstance(msg, dict) and 'id' in msg:
                print(json.dumps({'jsonrpc': '2.0', 'id': msg['id'],
                                  'error': {'code': -32000, 'message': str(error)}}), flush=True)


def blender(location):
    target = Path(location)
    if not target.is_absolute() or str(target).startswith('//'):
        return None
    if target.suffix.lower() == '.app':
        target = target / 'Contents/MacOS/Blender'
    elif target.is_dir():
        target = target / 'blender'
    target = target.resolve()
    if target.name.lower() in ('blender', 'blender.exe') and target.is_file() and os.access(target, os.X_OK):
        return str(target)


def discover(extra):
    apps = [Path('/Applications/Blender.app')]
    for folder in (Path('/Applications'), Path.home() / 'Applications'):
        apps.extend(sorted(folder.glob('Blender*.app'), reverse=True))
    apps.extend(Path(p) for p in extra)
    if os.environ.get('BLENDER_PATH'):
        apps.append(Path(os.environ['BLENDER_PATH']))
    paths = []
    for location in apps:
        executable = blender(location)
        if executable and executable not in paths:
            paths.append(executable)
    return paths[:20]


def open_project(glb, executable, token, job_id, cancel):
    root = Path.home() / 'ZeroG/Blender'
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    folder = Path(tempfile.mkdtemp(dir=root, prefix=time.strftime('Packaging-%Y-%m-%d-')))
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        model, report = Path(tmp) / 'box.glb', Path(tmp) / 'result.json'
        script = Path(tmp) / 'import_box.py'
        script.write_text(SCRIPTS['import_box.py'], encoding='utf-8')
        model.write_bytes(glb)
        args = [executable, '--background', '--factory-startup', '--disable-autoexec',
                '--python-exit-code', '2', '--python', str(script), '--', str(model), str(report)]
        deadline = time.monotonic() + 220
        with subprocess.Popen(args, cwd=tmp, stdin=subprocess.DEVNULL,
                              stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT) as child:
            while child.poll() is None:
                if cancel.wait(.4) or time.monotonic() >= deadline:
                    child.kill()
                    raise RuntimeError('打开工程已取消或超时。')
            if child.returncode or not report.exists():
                raise RuntimeError('Blender 导入失败，请检查模型或 Blender 版本。')
        result = json.loads(report.read_text(encoding='utf-8'))
        if not result.get('ok'):
            raise RuntimeError('Blender 未能导入模型。')
        file = folder / 'current-box.blend'
        (Path(tmp) / file.name).rename(file)
    subprocess.Popen([executable, '--disable-autoexec', str(file)], cwd=folder,
                     start_new_session=True, stdin=subprocess.DEVNULL,
                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print('已打开工程', file)
    post('finish?job=' + quote(job_id, safe=''), dict(opened=True, animated=bool(result['animation']['available'])), token)


def render(glb, executable, token, job_id, cancel, opening=False):
    if len(glb) < 20 or glb[:4] != b'glTF' or glb[16:20] != b'JSON':
        raise ValueError('无效的 GLB 文件。')
    version, size, length = struct.unpack_from('<III', glb, 4)
    if version != 2 or size != len(glb) or length > size - 20:
        raise ValueError('无效的模型大小或版本。')
    doc = json.loads(glb[20:20+length])
    for item in doc.get('buffers', []) + doc.get('images', []):
        if item.get('uri') and not item['uri'].startswith('data:'):
            raise ValueError('模型不可引用本机或外部文件。')
    if opening:
        return open_project(glb, executable, token, job_id, cancel)
    nodes = doc.get('nodes', []) + doc.get('scenes', [])
    shot = json.loads(next((n['extras']['box3dStudio'] for n in nodes
                            if n.get('extras', {}).get('box3dStudio')), '{}'))
    if shot.get('version') != 1 or not shot.get('camera'):
        raise ValueError('模型缺少工作台镜头。')
    with tempfile.TemporaryDirectory(prefix='zg-cycles-') as tmp:
        root = Path(tmp)
        folder = root / 'scripts/blender'
        folder.mkdir(parents=True)
        for name in ('render_studio.py', 'studio_shot.py'):
            (folder / name).write_text(SCRIPTS[name], encoding='utf-8')
        env = shot.get('environment', '')
        if re.fullmatch(r'studio_small_0[389]|photo_studio_01|cyclorama_hard_light|white_studio_0[36]', env):
            hdr = root / 'public/hdri'
            hdr.mkdir(parents=True)
            (hdr / (env + '_1k.hdr')).write_bytes(request('devices/hdr?name=' + env, token)[1])
        model, output = root / 'box.glb', root / 'studio.png'
        model.write_bytes(glb)
        args = [executable, '--background', '--factory-startup', '--disable-autoexec',
                '--python-exit-code', '2', '--python', str(folder / 'render_studio.py'),
                '--', str(model), str(output)]
        deadline = time.monotonic() + 870
        for cpu in (False, True):
            if cancel.is_set():
                raise RuntimeError('拍摄已取消。')
            with tempfile.TemporaryFile() as log:
                settings = dict(os.environ)
                if cpu:
                    settings['ZERO_G_CYCLES_CPU'] = '1'
                with subprocess.Popen(args, cwd=tmp, env=settings, stdin=subprocess.DEVNULL,
                                      stdout=log, stderr=subprocess.STDOUT) as child:
                    while child.poll() is None:
                        if cancel.wait(.4) or time.monotonic() >= deadline:
                            child.kill()
                            raise RuntimeError('拍摄已取消或超时。')
                    if child.returncode == 0:
                        break
                log.seek(max(0, log.tell()-8192))
                last = log.read().decode(errors='replace')
                if cpu or not re.search('out of GPU memory|out_of_memory|Metal.*out of memory', last, re.I):
                    print(last[-1600:])
                    raise RuntimeError('Cycles 拍摄未完成，请查看本机连接窗口。')
                print('显存不足，正在改用 CPU 重新拍摄…')
        report = json.loads((root / 'studio.json').read_text(encoding='utf-8'))
        error = float(report['maxErrorPx'])
        if not math.isfinite(error):
            raise ValueError('缺少镜头核对结果。')
        request('devices/finish?job=' + quote(job_id, safe=''), token, output.read_bytes(),
                {'Content-Type': 'image/png', 'X-Box3D-Projection-Error': str(error)})
        print('成图已回传。')


def listen(config, file, extra):
    import threading
    token = config['token']
    paths = discover(extra + config.get('extra', []))
    print('已连接', SERVER, config['user'])
    print('Blender', paths or '未找到，请从网页添加 Blender.app 的完整路径。')
    print('拍摄期间请保持此窗口开启。按 Control+C 停止。')
    active = answered = task = None
    cancel = threading.Event()
    with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
        try:
            while True:
                if task and task.done():
                    try:
                        task.result()
                    except Exception as error:
                        print('拍摄失败', error)
                        try:
                            post('finish?job=' + quote(active, safe=''), {'error': str(error)}, token)
                        except OSError:
                            pass
                    task = active = None
                try:
                    headers, data = request('devices/poll', token, {'paths': paths, 'answered': answered, 'open': True}, timeout=90)
                    if headers.get('X-Job'):
                        target = unquote(headers['X-Blender'])
                        if target not in paths or task:
                            raise ValueError('无法使用该 Blender 路径。')
                        active = headers['X-Job']
                        cancel.clear()
                        opening = headers.get('X-Operation') == 'open'
                        print('正在打开 Blender 工程…' if opening else '正在调用本机 Blender Cycles…')
                        task = pool.submit(render, data, target, token, active, cancel, opening)
                    else:
                        state = json.loads(data)
                        if task and state.get('active') != active:
                            cancel.set()
                        ask = state.get('ask')
                        if ask and ask['id'] != answered and not task:
                            answered = ask['id']
                            print('工作台请求使用', json.dumps(ask['path'], ensure_ascii=False))
                            if input('确认是你安装的 Blender，输入 YES 允许：').strip() == 'YES':
                                valid = blender(ask['path'])
                                if valid:
                                    config['extra'] = list(dict.fromkeys([valid] + config.get('extra', [])))[:12]
                                    file.write_text(json.dumps(config), encoding='utf-8')
                                    paths = discover(config['extra'])
                                    print('已添加，请在网页选择并保存。')
                                else:
                                    print('未找到 Blender。')
                except OSError as error:
                    if isinstance(error, HTTPError) and error.code in (401, 403):
                        raise SystemExit('授权失效，请在网页重新配对。')
                    print('正在重连', error)
                    time.sleep(4)
                time.sleep(2.2)
        finally:
            cancel.set()


def main():
    mode, profile, *options = sys.argv[1:]
    if not SERVER or not SCRIPTS or not re.fullmatch('[a-zA-Z0-9_-]{1,48}', profile):
        raise SystemExit('请从工作台下载 Mac 启动器。')
    file = Path.home() / '.zero-g/devices' / (profile + '.json')
    file.parent.mkdir(parents=True, mode=0o700, exist_ok=True)
    os.umask(0o077)
    if not file.exists() and mode == 'auto':
        print('连接服务器', SERVER)
        code = getpass.getpass('请粘贴网页生成的配对码，按回车确认：').strip()
        try:
            config = post('pair', dict(code=code, name=socket.gethostname(), profile=profile,
                                       script=str(SCRIPT), node=sys.executable))
        except HTTPError as error:
            raise SystemExit('配对失败，请在网页重新生成配对码，再双击启动器。') from error
        config['server'] = SERVER
        with file.open('x', encoding='utf-8') as out:
            json.dump(config, out)
    else:
        config = json.loads(file.read_text(encoding='utf-8'))
    if config['server'] != SERVER:
        raise SystemExit('该配置属于另一台服务器。')
    if mode == 'mcp':
        mcp(config['token'])
    elif mode in ('auto', 'start'):
        extra = [options[1]] if len(options) == 2 and options[0] == '--blender' else []
        listen(config, file, extra)
    else:
        raise SystemExit('请选择 auto、start 或 mcp。')


if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        pass
