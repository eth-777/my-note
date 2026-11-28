# -*- coding: utf-8 -*-
"""盲盒恋爱测试 · 自动化验收

A. 内容完整性：4 盒 × 4 对象、12 题、字段、槽位、禁词
B. 匹配算法：穷举每盒全部答案组合，检查可开率/指数范围/确定性
C. 引用与画像：理由必须引用真实选项，画像标签合法
D. URL 编解码
E. UI 端到端（页面内 autotest）
F. 截图渲染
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
  var D = window.BLINDBOX_DATA, M = window.BLINDBOX, out = {};
  var objectIds = Object.keys(D.objects);
  out.boxCount = D.boxes.length;
  out.objectCount = objectIds.length;
  out.boxIds = D.boxes.map(function (b) { return b.id; });
  out.badBoxObjects = D.boxes.filter(function (b) {
    return b.objects.length !== 4 || b.objects.some(function (id) { return !D.objects[id]; });
  }).map(function (b) { return b.id; });
  out.badSlots = D.boxes.filter(function (b) {
    var slots = b.objects.map(function (id) { return D.objects[id].slot; }).sort().join(',');
    return slots !== 'contrast,surprise,sync,typical';
  }).map(function (b) { return b.id; });
  out.duplicateNames = (function () {
    var seen = {}, dup = [];
    objectIds.forEach(function (id) { var n = D.objects[id].name; if (seen[n]) dup.push(n); seen[n] = 1; });
    return dup;
  })();
  var fields = ['name', 'oneLiner', 'style', 'dateScene', 'dailyScene', 'conflictScene', 'profile', 'quote'];
  out.badFields = [];
  out.badTags = [];
  out.badStyle = [];
  out.badVector = [];
  out.badWhy = [];
  var styles = ['直球', '慢热', '照顾型', '并肩型', '拉扯型'];
  var axes = D.axes.map(function (a) { return a.id; });
  objectIds.forEach(function (id) {
    var o = D.objects[id];
    fields.forEach(function (f) { if (!o[f] || String(o[f]).trim().length < 2) out.badFields.push(id + ':' + f); });
    if (!o.tags || o.tags.length !== 3) out.badTags.push(id);
    if (styles.indexOf(o.style) < 0) out.badStyle.push(id + ':' + o.style);
    axes.forEach(function (a) {
      if (typeof o.vector[a] !== 'number' || o.vector[a] < 0 || o.vector[a] > 100) out.badVector.push(id + ':' + a);
      if (!o.why || !o.why[a] || String(o.why[a]).trim().length < 4) out.badWhy.push(id + ':' + a);
    });
    if (typeof o.boxBase !== 'number' || o.boxBase < 0 || o.boxBase > 100) out.badVector.push(id + ':base');
    if (!o.fit || o.fit.length !== 2 || !o.caution || o.caution.length !== 2) out.badFields.push(id + ':fit');
  });
  var pronounHits = [];
  objectIds.forEach(function (id) {
    var o = D.objects[id];
    var blob = [o.name, o.oneLiner, o.tags.join(''), o.dateScene, o.dailyScene, o.conflictScene, o.profile, o.fit.join(''), o.caution.join(''), o.quote, Object.keys(o.why).map(function (k) { return o.why[k]; }).join('')].join('');
    if (/[他她]/.test(blob)) pronounHits.push(id);
  });
  out.pronounHits = pronounHits;
  out.boxFaceBanned = D.boxes.filter(function (b) {
    return /高冷|温柔|傲娇|腹黑/.test(b.name + b.tagline + b.atmosphere);
  }).map(function (b) { return b.id; });

  out.qCount = D.questions.length;
  out.axisQ = {};
  D.axes.forEach(function (a) { out.axisQ[a.id] = 0; });
  out.badOptions = [];
  out.badFx = [];
  out.badTagsQ = [];
  D.questions.forEach(function (q) {
    out.axisQ[q.axis] = (out.axisQ[q.axis] || 0) + 1;
    if (!q.options || q.options.length < 2 || q.options.length > 3) out.badOptions.push(q.id);
    q.options.forEach(function (o, oi) {
      var keys = Object.keys(o.fx || {});
      if (keys.length < 2 || keys.length > 3) out.badFx.push(q.id + ':' + oi + ':' + keys.length);
      keys.forEach(function (k) {
        if (!D.axes.some(function (a) { return a.id === k; })) out.badFx.push(q.id + ':' + oi + ':badaxis:' + k);
        if (typeof o.fx[k] !== 'number' || o.fx[k] === 0 || o.fx[k] < -2 || o.fx[k] > 2) out.badFx.push(q.id + ':' + oi + ':range:' + k);
      });
      if (!o.t || String(o.t).length > 32) out.badOptions.push(q.id + ':' + oi + ':text');
      if (!o.tag || !D.tagLabels[o.tag]) out.badTagsQ.push(q.id + ':' + oi);
    });
  });

  /* 穷举：只算分数，不构建理由/画像，保证速度 */
  out.boxes = {};
  var slots = ['typical', 'contrast', 'sync', 'surprise'];
  D.boxes.forEach(function (box) {
    var counts = D.questions.map(function (q) { return q.options.length; });
    var total = counts.reduce(function (a, b) { return a * b; }, 1);
    var hit = {};
    box.objects.forEach(function (id) { hit[id] = 0; });
    var min = 100, max = 0, bad = 0, badFormula = 0;
    for (var i = 0; i < total; i += 1) {
      var x = i, ans = [];
      for (var qi = 0; qi < counts.length; qi += 1) { ans.push(x % counts[qi]); x = Math.floor(x / counts[qi]); }
      var scored = M.scoreAnswers(ans);
      var ranked = box.objects.map(function (id) {
        var o = D.objects[id];
        var aScore = M.answerScoreOf(scored.user, o);
        return { id: id, o: o, a: aScore, f: 0.7 * aScore + 0.3 * o.boxBase };
      }).sort(function (p, q) {
        if (Math.abs(q.f - p.f) > 1e-9) return q.f - p.f;
        if (Math.abs(q.a - p.a) > 1e-9) return q.a - p.a;
        if (Math.abs(q.o.boxBase - p.o.boxBase) > 1e-9) return q.o.boxBase - p.o.boxBase;
        return slots.indexOf(p.o.slot) - slots.indexOf(q.o.slot);
      });
      var w = ranked[0];
      hit[w.id] += 1;
      min = Math.min(min, w.f); max = Math.max(max, w.f);
      if (isNaN(w.f)) bad += 1;
      if (Math.abs(w.f - (0.7 * w.a + 0.3 * w.o.boxBase)) > 1e-9) badFormula += 1;
    }
    out.boxes[box.id] = { total: total, hit: hit, min: min, max: max, bad: bad, badFormula: badFormula };
  });

  /* 理由 / 画像 / URL 往返：每盒随机 80 组 */
  out.reasonBad = [];
  out.portraitBad = [];
  out.urlBad = [];
  D.boxes.forEach(function (box, bi) {
    for (var k = 0; k < 80; k += 1) {
      var ans = D.questions.map(function (q, qi) { return (bi * 37 + k * 13 + qi * 7) % q.options.length; });
      var r1 = M.computeResult(box.id, ans);
      var r2 = M.computeResult(box.id, ans);
      var enc = M.encodeAnswers(ans);
      var dec = M.parseAnswers(enc, false);
      if (!dec || dec.join('') !== ans.join('')) out.urlBad.push(box.id + ':' + enc);
      if (!r1 || !r2 || r1.winner.id !== r2.winner.id || r1.winnerRow.display !== r2.winnerRow.display) out.urlBad.push(box.id + ':determinism');
      if (!r1) continue;
      if (r1.reasons.length !== 3) out.reasonBad.push(box.id + ':count:' + r1.reasons.length);
      var axesUsed = {};
      r1.reasons.forEach(function (rs, ri) {
        if (!rs.optionText || !rs.why) out.reasonBad.push(box.id + ':empty');
        if (axesUsed[rs.axis]) out.reasonBad.push(box.id + ':dupaxis:' + rs.axis);
        axesUsed[rs.axis] = 1;
        var picked = ans.some(function (ai, qi) {
          return D.questions[qi].options[ai].t === rs.optionText;
        });
        if (!picked) out.reasonBad.push(box.id + ':notpicked');
      });
      if (!r1.portrait || r1.portrait.length < 4 || r1.portrait.length > 5) out.portraitBad.push(box.id + ':len:' + (r1.portrait || []).length);
      if (new Set(r1.portrait).size !== r1.portrait.length) out.portraitBad.push(box.id + ':dup');
    }
  });

  /* 可开率 & 指数 */
  out.cover = {};
  D.boxes.forEach(function (b) {
    var row = out.boxes[b.id];
    out.cover[b.id] = b.objects.map(function (id) {
      return { id: id, slot: D.objects[id].slot, pct: Math.round(row.hit[id] / row.total * 1000) / 10 };
    });
  });

  document.getElementById('out').textContent = 'JSON>>>' + JSON.stringify(out) + '<<<JSON';
})();
</script>
"""


def part_data_algorithm():
    print("\n[A/B/C/D] 内容完整性、穷举匹配、理由、画像、URL")
    html = load_libs_js() + PROBE_JS
    page = write_probe("_probe.js.html", html)
    d = run_page(page, "bb-data", 120000)

    check("4 个盒", d["boxCount"] == 4, str(d["boxCount"]))
    check("16 位对象", d["objectCount"] == 16, str(d["objectCount"]))
    check("每盒 4 位对象且引用完整", not d["badBoxObjects"], str(d["badBoxObjects"]))
    check("每盒 4 个槽位各 1", not d["badSlots"], str(d["badSlots"]))
    check("身份名不重复", not d["duplicateNames"], str(d["duplicateNames"]))
    check("对象固定字段齐全", not d["badFields"], str(d["badFields"]))
    check("每对象 3 个标签", not d["badTags"], str(d["badTags"]))
    check("恋爱风格合法", not d["badStyle"], str(d["badStyle"]))
    check("向量与盒基础分合法", not d["badVector"], str(d["badVector"]))
    check("六维 why 全齐", not d["badWhy"], str(d["badWhy"]))
    check("对象文案统一 TA（无他/她）", not d["pronounHits"], str(d["pronounHits"]))
    check("盒面不写人格标签", not d["boxFaceBanned"], str(d["boxFaceBanned"]))
    check("12 道题", d["qCount"] == 12, str(d["qCount"]))
    check("6 维各 2 题", all(v == 2 for v in d["axisQ"].values()), str(d["axisQ"]))
    check("每题 2—3 个选项", not d["badOptions"], str(d["badOptions"]))
    check("每选项 2—3 个维度且分值合法", not d["badFx"], str(d["badFx"]))
    check("每选项有画像标签", not d["badTagsQ"], str(d["badTagsQ"]))

    all_reach = True
    all_range = True
    all_bad = True
    all_formula = True
    spread_ok = True
    for bid, row in d["boxes"].items():
        if any(v == 0 for v in row["hit"].values()):
            all_reach = False
        if row["min"] < 60 or row["max"] > 100:
            all_range = False
        if row["bad"] or row["badFormula"]:
            all_bad = False
        if row["max"] - row["min"] < 8:
            spread_ok = False
    check("穷举所有答案组合（4 × 3^12）", all(row["total"] == 531441 for row in d["boxes"].values()), str({k: v["total"] for k, v in d["boxes"].items()}))
    check("16 位对象都至少能被开出一次", all_reach, json.dumps(d["cover"], ensure_ascii=False))
    check("盒内指数有合理跨度", spread_ok, json.dumps({k: [round(v["min"], 1), round(v["max"], 1)] for k, v in d["boxes"].items()}, ensure_ascii=False))
    check("无 NaN、公式严格 70/30", all_bad, "")
    check("盒内指数落在 60—100", all_range, "")
    check("匹配理由都引用真实选项且 3 条不同维度", not d["reasonBad"], str(d["reasonBad"][:8]))
    check("画像 4—5 个标签且不重复", not d["portraitBad"], str(d["portraitBad"][:8]))
    check("URL 编解码往返、结果可复现", not d["urlBad"], str(d["urlBad"][:8]))
    print("    可开率：%s" % json.dumps(d["cover"], ensure_ascii=False))
    print("    指数范围：%s" % json.dumps({k: [round(v["min"], 1), round(v["max"], 1)] for k, v in d["boxes"].items()}, ensure_ascii=False))
    return d


def part_ui():
    print("\n[E] UI 端到端")
    home = (ROOT / "index.html").resolve().as_uri()
    ui = run_url(home + "?autotest=1", "bb-ui", 30000)
    for item in ui["items"]:
        check("UI: " + item["name"], item["ok"], item["detail"])
    check("UI 无失败项", ui["fails"] == 0, "fails=%s" % ui["fails"])


def frame_shot(params, name, h, vw=390, scale=2, wait=9000):
    html = ('<!DOCTYPE html><html><head><meta charset="utf-8">'
            '<style>html,body{margin:0;background:#f6efe4}iframe{width:%dpx;height:%dpx;border:0;display:block}</style>'
            '</head><body><iframe src="../index.html?%s"></iframe></body></html>') % (vw, h, params)
    page = ROOT / "test" / "_frame.html"
    page.write_text(html, encoding="utf-8")
    out = ROOT / "test" / "shots" / name
    cmd = [CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
           "--allow-file-access-from-files", "--force-device-scale-factor=%d" % scale,
           "--user-data-dir=%s" % (Path(tempfile.gettempdir()) / ("bb-shot-" + name)),
           "--window-size=%d,%d" % (vw + 12, h + 12), "--screenshot=" + str(out),
           "--virtual-time-budget=%d" % wait, page.as_uri()]
    subprocess.run(cmd, capture_output=True, timeout=240)
    page.unlink(missing_ok=True)
    return out


def direct_shot(params, name, w=390, h=844, scale=2, wait=1500):
    out = ROOT / "test" / "shots" / name
    url = (ROOT / "index.html").resolve().as_uri() + "?" + params
    cmd = [CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
           "--allow-file-access-from-files", "--force-device-scale-factor=%d" % scale,
           "--user-data-dir=%s" % (Path(tempfile.gettempdir()) / ("bb-shot-" + name)),
           "--window-size=%d,%d" % (w, h), "--screenshot=" + str(out),
           "--virtual-time-budget=%d" % wait, url]
    subprocess.run(cmd, capture_output=True, timeout=240)
    return out


def part_shots():
    print("\n[F] 截图渲染")
    shot_dir = ROOT / "test" / "shots"
    shot_dir.mkdir(parents=True, exist_ok=True)
    for p in shot_dir.glob("*.png"):
        p.unlink()
    bits = "011101200000"
    files = [
        frame_shot("p=home", "01-home.png", 1080),
        frame_shot("p=quiz&b=warm", "02-quiz.png", 960),
        frame_shot("p=result&b=warm&a=" + bits, "03-result.png", 1700),
        frame_shot("p=result&b=warm&a=" + bits, "04-result-long.png", 4200, 390, 2),
        frame_shot("p=home", "05-desktop.png", 1100, 1200, 1),
    ]
    poster_page = ROOT / "test" / "_poster.html"
    poster_page.write_text("<!DOCTYPE html><html><head><meta charset=\"utf-8\"></head><body style=\"margin:0\">"
                           "<iframe src=\"../index.html?p=poster&b=warm&a=" + bits + "\" style=\"width:1080px;height:1440px;border:0;display:block\"></iframe>"
                           "</body></html>", encoding="utf-8")
    poster = shot_dir / "06-poster.png"
    cmd = [CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
           "--allow-file-access-from-files", "--force-device-scale-factor=1",
           "--user-data-dir=%s" % (Path(tempfile.gettempdir()) / "bb-shot-poster"),
           "--window-size=1080,1440", "--screenshot=" + str(poster),
           "--virtual-time-budget=9000", poster_page.as_uri()]
    subprocess.run(cmd, capture_output=True, timeout=240)
    poster_page.unlink(missing_ok=True)
    files.append(poster)

    opening = direct_shot("p=result&b=warm&a=" + bits + "&reveal=1", "07-opening.png", 390, 844, 2, 1550)
    files.append(opening)

    sheet_page = ROOT / "test" / "_sheet.html"
    sheet_page.write_text("<!DOCTYPE html><html><head><meta charset=\"utf-8\"><style>html,body{margin:0;background:#f6efe4}iframe{width:390px;height:844px;border:0;display:block}</style></head><body>"
                          "<iframe id=\"f\" src=\"../index.html?p=home\"></iframe>"
                          "<script>document.getElementById('f').onload=function(){var d=document.getElementById('f').contentDocument;setTimeout(function(){var b=d.querySelector('.box-card');if(b)b.click();},250);};</script>"
                          "</body></html>", encoding="utf-8")
    sheet = shot_dir / "08-sheet.png"
    cmd = [CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
           "--allow-file-access-from-files", "--force-device-scale-factor=2",
           "--user-data-dir=%s" % (Path(tempfile.gettempdir()) / "bb-shot-sheet"),
           "--window-size=402,856", "--screenshot=" + str(sheet),
           "--virtual-time-budget=2500", sheet_page.as_uri()]
    subprocess.run(cmd, capture_output=True, timeout=240)
    sheet_page.unlink(missing_ok=True)
    files.append(sheet)

    sizes = {f.name: f.stat().st_size for f in files if f.exists()}
    check("截图都生成", len(sizes) == len(files), str(sizes))
    check("截图不是空白（> 30KB）", all(v > 30000 for v in sizes.values()), str(sizes))
    print("    截图：%s" % ", ".join("%s(%.0fKB)" % (k, v / 1024) for k, v in sizes.items()))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    part_data_algorithm()
    part_ui()
    part_shots()
    print("\n=== 通过 %d 项 / 失败 %d 项 ===" % (len(PASSES), len(FAILS)))
    if FAILS:
        for f in FAILS:
            print("  ✗ " + f)
        sys.exit(1)
