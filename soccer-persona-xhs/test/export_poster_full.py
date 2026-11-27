# -*- coding: utf-8 -*-
"""导出一张 1080 宽的高清海报样张（走 DevTools 协议，真实调用页面里的绘制函数）。

用法: python test/export_poster.py [答案位串] [输出路径]
"""
import base64
import json
import subprocess
import sys
import tempfile
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import export_poster as ep  # 复用已有 CDP 客户端


def main():
    bits = sys.argv[1] if len(sys.argv) > 1 else '0000000000000000'
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else ep.ROOT / 'test' / 'shots' / '07-poster-full.png'
    extra = sys.argv[3] if len(sys.argv) > 3 else ''
    profile = Path(tempfile.gettempdir()) / ('sp-xhs-poster-' + str(int(time.time() * 1000)))
    proc = subprocess.Popen([
        ep.CHROME, '--headless=new', '--disable-gpu', '--no-first-run', '--allow-file-access-from-files',
        '--remote-debugging-port=%d' % ep.PORT, '--remote-allow-origins=http://localhost:%d' % ep.PORT,
        '--user-data-dir=%s' % profile, 'about:blank',
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(60):
            try:
                ep.http_json('http://127.0.0.1:%d/json/version' % ep.PORT)
                break
            except Exception:
                time.sleep(0.2)
        url = (ep.ROOT / 'index.html').as_uri() + '?posterSize=1080&p=poster&r=' + bits + extra
        tabs = ep.http_json('http://127.0.0.1:%d/json' % ep.PORT)
        page = [t for t in tabs if t.get('type') == 'page'][0]
        path = '/' + page['webSocketDebuggerUrl'].split('/', 3)[3]
        ws = ep.WS('127.0.0.1', ep.PORT, path, 'http://localhost:%d' % ep.PORT)
        c = [0]

        def call(method, params=None):
            c[0] += 1
            mid = c[0]
            ws.send({'id': mid, 'method': method, 'params': params or {}})
            while True:
                msg = json.loads(ws.recv())
                if msg.get('id') == mid:
                    return msg

        call('Page.enable')
        call('Runtime.enable')
        call('Page.navigate', {'url': url})
        time.sleep(3)
        expr = ("(function(){var P=window.__PITCH__;var r=P.state.result;"
                "if(!r) return JSON.stringify({err:'no result'});"
                "var f=null;var m=(location.search.split('f=')[1]||'');"
                "var cv=document.createElement('canvas');P._drawPoster(cv,r,f,1080);"
                "return JSON.stringify({w:cv.width,h:cv.height,img:cv.toDataURL('image/png')});})()")
        obj = json.loads(call('Runtime.evaluate', {'expression': expr, 'returnByValue': True})
                         .get('result', {}).get('result', {}).get('value'))
        if 'err' in obj:
            print('失败:', obj['err'])
            sys.exit(1)
        out.write_bytes(base64.b64decode(obj['img'].split(',', 1)[1]))
        print('已导出 %s (%dx%d)' % (out, obj['w'], obj['h']))
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
