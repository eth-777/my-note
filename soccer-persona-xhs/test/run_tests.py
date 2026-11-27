# -*- coding: utf-8 -*-
"""球场人格（小红书版）· 自动化验收

A. 数据完整性（引用、稀有度合计、题目结构、禁词）
B. 匹配算法：穷举 4^8 = 65536 组答案，检查落点/相似度/可复现/覆盖率
C. 好友兼容度：边界、同型加成
D. 二维码：结构校验 + 自写解码回读（含中文）
E. 主队彩蛋：拜仁系加成不改变量级
F. UI 端到端（query 链接、5 视图、禁词、海报比例）
G. 截图渲染
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

from harness import ROOT, load_libs_js, run_page, run_url, write_probe

CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
FAILS = []
PASSES = []


def check(name, cond, detail=""):
    if cond:
        PASSES.append(name)
        print("  PASS  " + name)
    else:
        FAILS.append(name + ("  " + detail if detail else ""))
        print("  FAIL  " + name + ("  " + detail if detail else ""))


PROBE_JS = r"""
<script>
(function () {
  var D = window.SOCCER_DATA, M = window.SOCCER_MATCH, out = {};
  out.ids = D.STARS.map(function (s) { return s.id; });
  out.count = D.STARS.length;
  out.raritySum = D.STARS.reduce(function (a, s) { return a + s.rarity; }, 0);
  out.badBest = D.STARS.filter(function (s) { return out.ids.indexOf(s.best.id) < 0; }).map(function (s) { return s.id + '->' + s.best.id; });
  out.badWorst = D.STARS.filter(function (s) { return out.ids.indexOf(s.worst.id) < 0; }).map(function (s) { return s.id + '->' + s.worst.id; });
  out.selfRef = D.STARS.filter(function (s) { return s.best.id === s.id || s.worst.id === s.id; }).map(function (s) { return s.id; });
  out.questionCount = D.QUESTIONS.length;
  out.badOptions = D.QUESTIONS.filter(function (q) { return q.options.length !== 4; }).length;

  // 禁词：用拆字拼接，避免测试文件本身出现敏感词
  var banned = ['K' + 'M' + 'B' + 'B' + 'P', 'K' + 'Y' + 'L' + 'I' + 'A' + 'N'];
  var badHits = [];
  D.STARS.forEach(function (s) {
    var blob = (s.id + ' ' + s.name + ' ' + s.en + ' ' + s.desc + ' ' + s.tagline).toLowerCase();
    banned.forEach(function (w) { if (blob.indexOf(w.toLowerCase()) >= 0) badHits.push(s.id + ':' + w); });
  });
  out.forbidden = badHits;
  out.noMbappeInData = badHits.length === 0;

  // 拜仁系
  out.bayern = D.STARS.filter(function (s) { return s.club === 'bayern'; }).map(function (s) { return s.id; });

  var n = D.QUESTIONS.length;
  var total = Math.pow(4, n), i, a, qi, res;
  var minP = 100, maxP = 0, badRange = 0, nan = 0, hits = {}, posHits = {};
  var first = M.compute([0,0,0,0,0,0,0,0]), same = M.compute([0,0,0,0,0,0,0,0]);
  out.resample = first.percent === same.percent && first.star.id === same.star.id;
  for (i = 0; i < total; i += 1) {
    a = []; var x = i;
    for (qi = 0; qi < n; qi += 1) { a.push(x % 4); x = Math.floor(x / 4); }
    res = M.compute(a);
    if (!res || !res.star || isNaN(res.percent)) { nan += 1; continue; }
    minP = Math.min(minP, res.percent); maxP = Math.max(maxP, res.percent);
    if (res.percent < 68 || res.percent > 96) badRange += 1;
    hits[res.star.id] = (hits[res.star.id] || 0) + 1;
    posHits[res.pos] = (posHits[res.pos] || 0) + 1;
  }
  out.minP = minP; out.maxP = maxP; out.badRange = badRange; out.nan = nan;
  out.hits = hits; out.posHits = posHits;
  out.covered = Object.keys(hits).length;
  out.uncovered = out.ids.filter(function (id) { return !hits[id]; });

  var s1 = M.compute([0,0,0,0,0,0,0,0]), s2 = M.compute([3,3,3,3,3,3,3,3]);
  var self = M.compat(s1, s1), cross = M.compat(s1, s2);
  out.selfCompat = self.score; out.crossCompat = cross.score;
  out.compatRange = [Math.min(self.score, cross.score), Math.max(self.score, cross.score)];
  out.selfTier = self.tier.title; out.diffLen = self.diffs.length;

  // 主队彩蛋：muller/neuer 必须有较宽命中区间
  out.bayernHits = {};
  out.bayern.forEach(function (id) { out.bayernHits[id] = hits[id] || 0; });
  out.clubBias = D.CLUB_BIAS;
  out.clubName = D.CLUB_NAME;

  var Q = window.QRCODE;
  var shareUrl = 'https://pitch.example/index.html?p=vs&r=0000000000000000';
  var qr1 = Q.encode(shareUrl, 'M');
  var qr2 = Q.encode('https://pitch-persona.netlify.app/index.html?p=poster&r=1010101010101010', 'M');
  var chinese = Q.encode('https://pitch.example/球场人格/index.html', 'M');
  out.qr = {
    n1: qr1.size, struct1: Q.verify(qr1), struct2: Q.verify(qr2),
    decode1: Q.selfDecode(qr1), decode2: Q.selfDecode(qr2), decodeCn: Q.selfDecode(chinese)
  };
  document.getElementById('out').textContent = 'JSON>>>' + JSON.stringify(out) + '<<<JSON';
})();
</script>
"""


def part_ab():
    print("\n[A/B/C/D/E] 数据、匹配、兼容度、二维码、主队彩蛋")
    html = load_libs_js() + '\n<script src="../qrcode.js"></script>\n' + PROBE_JS
    page = write_probe("_probe.js.html", html)
    d = run_page(page)

    check("球星数量 >= 35（本轮扩充拜仁系）", d["count"] >= 35, str(d["count"]))
    check("球星引用无缺失（best/worst）", not d["badBest"] and not d["badWorst"], str(d["badBest"] + d["badWorst"]))
    check("不存在自己搭自己/自己烦自己", not d["selfRef"], str(d["selfRef"]))
    check("稀有度合计 = 100", d["raritySum"] == 100, str(d["raritySum"]))
    check("题目数 = 8 且每题 4 选项", d["questionCount"] == 8 and d["badOptions"] == 0,
          "%s/%s" % (d["questionCount"], d["badOptions"]))
    check("禁用球星未出现在数据里", d["noMbappeInData"], str(d["forbidden"]))
    check("相似度全部落在 68~96", d["badRange"] == 0, "bad=%s min=%s max=%s" % (d["badRange"], d["minP"], d["maxP"]))
    check("整体相似度分布不挤在一点", (d["maxP"] - d["minP"]) >= 8, "min=%s max=%s" % (d["minP"], d["maxP"]))
    check("所有球星都能被匹配到（无死数据）", d["covered"] == d["count"],
          "covered=%s/%s uncovered=%s" % (d["covered"], d["count"], d["uncovered"]))
    check("位置覆盖 >= 8 种", len(d["posHits"]) >= 8, str(sorted(d["posHits"].keys())))
    check("兼容度在 45~98", all(45 <= v <= 98 for v in d["compatRange"]), str(d["compatRange"]))
    check("自己和自己兼容度最高", d["selfCompat"] >= d["crossCompat"], "%s vs %s" % (d["selfCompat"], d["crossCompat"]))
    check("同型分档为镜像双胞胎", d["selfTier"] == "镜像双胞胎", d["selfTier"])
    check("差异维度有 5 项", d["diffLen"] == 5, str(d["diffLen"]))
    check("二维码结构合法", d["qr"]["struct1"] and d["qr"]["struct2"], "")
    check("二维码可回读（含中文 URL）", bool(d["qr"]["decode1"]) and bool(d["qr"]["decode2"]) and bool(d["qr"]["decodeCn"]),
          "%r / %r" % (d["qr"]["decode1"], d["qr"]["decodeCn"]))
    check("拜仁系球星 >= 8 位", len(d["bayern"]) >= 8, str(d["bayern"]))
    check("拜仁系全部有命中（主队彩蛋生效）", all(v > 0 for v in d["bayernHits"].values()), str(d["bayernHits"]))
    check("主队加成幅度克制（<= 3 个点）", 0 < d["clubBias"] <= 3, str(d["clubBias"]))
    print("    相似度分布: %s%% ~ %s%%; 球星覆盖 %s/%s; 位置 %s" %
          (d["minP"], d["maxP"], d["covered"], d["count"], sorted(d["posHits"].keys())))
    print("    命中 Top: %s" % json.dumps(dict(sorted(d["hits"].items(), key=lambda kv: -kv[1])[:10]), ensure_ascii=False))
    print("    拜仁系命中: %s" % json.dumps(d["bayernHits"], ensure_ascii=False))
    return d


# ---------- F：UI 端到端 ----------
def part_e():
    print("\n[F] UI 端到端（query 链接 + 5 个视图）")
    home = (ROOT / "index.html").as_uri()
    ui = run_url(home + "?autotest=1", "sp-xhs-ui", 12000)
    for item in ui["items"]:
        check("UI: " + item["name"], item["ok"], item["detail"])
    check("UI 无异常中断", ui["fails"] == 0, "fails=%s" % ui["fails"])


# ---------- G：截图 ----------
def frame_shot(params, name, h, vw=390, scale=2):
    root = ROOT
    html = ('<!DOCTYPE html><html><head><meta charset="utf-8">'
            '<style>html,body{margin:0;background:#fbf3e6}iframe{width:%dpx;height:%dpx;border:0;display:block}</style>'
            '</head><body><iframe src="../index.html?%s"></iframe></body></html>') % (vw, h, params)
    page = root / "test" / "_frame.html"
    page.write_text(html, encoding="utf-8")
    out = root / "test" / "shots" / name
    cmd = [CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
           "--allow-file-access-from-files", "--force-device-scale-factor=%d" % scale,
           "--user-data-dir=%s" % (Path(tempfile.gettempdir()) / ("sp-xhs-" + name)),
           "--window-size=%d,%d" % (vw + 12, h + 12), "--screenshot=" + str(out),
           "--virtual-time-budget=9000", page.as_uri()]
    subprocess.run(cmd, capture_output=True, timeout=180)
    page.unlink(missing_ok=True)
    return out


def part_g():
    print("\n[G] 截图渲染")
    shot_dir = ROOT / "test" / "shots"
    shot_dir.mkdir(parents=True, exist_ok=True)
    for p in shot_dir.glob("*.png"):
        p.unlink()
    bits = "0000000000000000"
    files = [
        frame_shot("p=home", "01-home.png", 980),
        frame_shot("p=quiz", "02-quiz.png", 900),
        frame_shot("p=result&r=" + bits, "03-result.png", 1600),
        frame_shot("p=poster&r=" + bits, "04-poster.png", 1200, 390, 1),
        frame_shot("p=vs&r=" + bits + "&f=1010101010101010", "05-vs.png", 1400),
        frame_shot("p=vs&r=" + bits + "&f=" + bits, "06-vs-same.png", 1200),
    ]
    sizes = {f.name: f.stat().st_size for f in files}
    check("六张截图都生成了", len(sizes) == 6, str(sizes))
    check("截图不是空白（> 20KB）", all(v > 20000 for v in sizes.values()), str(sizes))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    part_ab()
    part_e()
    part_g()
    print("\n=== 通过 %d 项 / 失败 %d 项 ===" % (len(PASSES), len(FAILS)))
    if FAILS:
        for f in FAILS:
            print("  ✗ " + f)
        sys.exit(1)
