# -*- coding: utf-8 -*-
"""用 Chrome DevTools 协议导出海报 PNG（直接点页面上的“保存海报到相册”，走真实用户路径）。
只用标准库（手写最小 WebSocket 客户端）。

用法: python test/export_poster.py [答案位串] [输出文件]
"""
import base64
import json
import os
import shutil
import socket
import struct
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
PORT = 9333


class WS:
    def __init__(self, host, port, path, origin):
        self.sock = socket.create_connection((host, port), timeout=30)
        key = base64.b64encode(os.urandom(16)).decode()
        req = (
            'GET %s HTTP/1.1\r\nHost: %s:%d\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n'
            'Sec-WebSocket-Key: %s\r\nSec-WebSocket-Version: 13\r\nOrigin: %s\r\n\r\n'
            % (path, host, port, key, origin)
        )
        self.sock.sendall(req.encode())
        self.buf = b''
        while b'\r\n\r\n' not in self.buf:
            self.buf += self.sock.recv(4096)
        self.buf = self.buf.split(b'\r\n\r\n', 1)[1]

    def _recv_exact(self, n):
        while len(self.buf) < n:
            chunk = self.sock.recv(1 << 20)
            if not chunk:
                raise ConnectionError('closed')
            self.buf += chunk
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def recv(self):
        b1, b2 = self._recv_exact(2)
        opcode = b1 & 0x0F
        masked = b2 & 0x80
        length = b2 & 0x7F
        if length == 126:
            length = struct.unpack('>H', self._recv_exact(2))[0]
        elif length == 127:
            length = struct.unpack('>Q', self._recv_exact(8))[0]
        mask = self._recv_exact(4) if masked else None
        payload = self._recv_exact(length)
        if mask:
            payload = bytes(payload[i] ^ mask[i % 4] for i in range(length))
        if opcode == 0x9:
            self.send_raw(payload, 0xA)
            return self.recv()
        if opcode == 0x8:
            raise ConnectionError('closed')
        return payload.decode('utf-8', 'replace')

    def send_raw(self, payload, opcode=0x1):
        mask = os.urandom(4)
        data = bytes(payload[i] ^ mask[i % 4] for i in range(len(payload)))
        header = bytes([0x80 | opcode])
        n = len(payload)
        if n < 126:
            header += bytes([0x80 | n])
        elif n < 65536:
            header += bytes([0x80 | 126]) + struct.pack('>H', n)
        else:
            header += bytes([0x80 | 127]) + struct.pack('>Q', n)
        self.sock.sendall(header + mask + data)

    def send(self, obj):
        self.send_raw(json.dumps(obj).encode('utf-8'))


def http_json(url):
    with urllib.request.urlopen(url, timeout=10) as r:
        return json.loads(r.read().decode('utf-8'))


def run_session(url):
    tabs = http_json('http://127.0.0.1:%d/json' % PORT)
    page = [t for t in tabs if t.get('type') == 'page'][0]
    path = '/' + page['webSocketDebuggerUrl'].split('/', 3)[3]
    ws = WS('127.0.0.1', PORT, path, 'http://localhost:%d' % PORT)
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
    time.sleep(3.0)
    # 等画布画好再点保存
    for _ in range(20):
        res = call('Runtime.evaluate', {
            'expression': "!!document.querySelector('.poster-preview canvas[data-ready=\"1\"]')",
            'returnByValue': True,
        })
        if res.get('result', {}).get('result', {}).get('value'):
            break
        time.sleep(0.4)
    # 等页面就绪，然后调用内部绘制函数直接出 1080 宽海报
    for _ in range(25):
        res = call('Runtime.evaluate', {
            'expression': "!!(window.__PITCH__ && window.__PITCH__._drawPoster && document.getElementById('view'))",
            'returnByValue': True,
        })
        if res.get('result', {}).get('result', {}).get('value'):
            break
        time.sleep(0.4)
    expr = ("(function(){"
            "var P=window.__PITCH__; if(!P||!P._drawPoster) return JSON.stringify({err:'no api'});"
            "var r=P.state.result; if(!r) return JSON.stringify({err:'no result', route:P.state.route});"
            "var f=null; try{var m=(location.hash.split('?')[1]||'');var q={};m.split('&').forEach(function(kv){var a=kv.split('=');q[a[0]]=a[1];}); if(q.f){f=P.compat(r, P.compute(P._decodeBits ? P._decodeBits(q.f) : null));}}catch(e){}var cv=document.createElement('canvas'); P._drawPoster(cv, r, f, 1080);"
            "return JSON.stringify({w:cv.width,h:cv.height,img:cv.toDataURL('image/png')});})()")
    r = call('Runtime.evaluate', {'expression': expr, 'returnByValue': True})
    data = r.get('result', {}).get('result', {}).get('value')
    obj = json.loads(data or '{}')
    ws.sock.close()
    return obj


def main():
    bits = sys.argv[1] if len(sys.argv) > 1 else '0000000000000000'
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / 'test' / 'shots' / 'poster-full.png'
    profile = Path(tempfile.gettempdir()) / ('sp-prof-' + str(int(time.time() * 1000)))
    proc = subprocess.Popen([
        CHROME, '--headless=new', '--disable-gpu', '--no-first-run', '--allow-file-access-from-files',
        '--remote-debugging-port=%d' % PORT, '--remote-allow-origins=http://localhost:%d' % PORT,
        '--user-data-dir=%s' % profile, 'about:blank',
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(60):
            try:
                http_json('http://127.0.0.1:%d/json/version' % PORT)
                break
            except Exception:
                time.sleep(0.2)
        url = (ROOT / 'index.html').as_uri() + '?posterSize=1080#/poster?r=' + bits
        obj = run_session(url)
        if 'err' in obj:
            print('失败:', obj['err'])
            sys.exit(1)
        raw = base64.b64decode(obj['img'].split(',', 1)[1])
        out.write_bytes(raw)
        print('已导出 %s (%dx%d, %d bytes)' % (out, obj['w'], obj['h'], len(raw)))
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
