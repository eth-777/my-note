# -*- coding: utf-8 -*-
"""用无头 Chrome 跑页面内 JS 并回收 JSON。

Python 负责：起浏览器、从 dump-dom 里抠 JSON、做断言。
JS 侧逻辑仍写在各页面里，保证测的就是上线的那份代码。
"""
import html
import json
import subprocess
import sys
import tempfile
from pathlib import Path

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
ROOT = Path(__file__).resolve().parent.parent
START = "JSON>>>"
END = "<<<JSON"


def run_page(page: Path, budget=8000):
    """page 里需把 JSON 包在 JSON>>> ... <<<JSON 之间（推荐写进 <pre id=out>）。"""
    return run_url(page.as_uri(), page.parent.name, budget)


def run_url(url, profile_name="sp", budget=8000):
    profile = Path(tempfile.gettempdir()) / ("sp-chrome-" + profile_name)
    cmd = [
        CHROME,
        "--headless=new",
        "--disable-gpu",
        "--no-first-run",
        "--no-default-browser-check",
        "--allow-file-access-from-files",
        "--enable-logging=stderr",
        "--user-data-dir=%s" % profile,
        "--virtual-time-budget=%d" % budget,
        "--dump-dom",
        url,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=180)
    dom = html.unescape(res.stdout)
    start = dom.find(START)
    end = dom.find(END)
    if start < 0 or end < 0:
        raise RuntimeError("页面没有输出带标记的 JSON；DOM 片段：\n" + dom[:1500] + "\nSTDERR:\n" + res.stderr[-1500:])
    return json.loads(dom[start + len(START):end])


def write_probe(name, body_html):
    p = ROOT / "test" / name
    p.write_text("<!DOCTYPE html><html><head><meta charset=\"utf-8\"></head><body>\n<pre id=\"out\">" +
                 START + "pending" + END + "</pre>\n" + body_html + "\n</body></html>", encoding="utf-8")
    return p


def load_libs_js():
    return '<script src="../data.js"></script>\n<script src="../match.js"></script>'


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print("这是库文件，请运行 test/run_tests.py")
