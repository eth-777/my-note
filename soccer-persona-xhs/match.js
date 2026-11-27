/* 球场人格 · 匹配与兼容度
 * 依赖 data.js（window.SOCCER_DATA）。
 * 对外：compute(answers) -> 完整结果；compat(resultA, resultB) -> 好友兼容度
 */
window.SOCCER_MATCH = (function () {
  'use strict';

  var D = window.SOCCER_DATA;
  var DIMS = D.DIMS;
  var RADAR = D.RADAR;

  /* 相似度显示区间：真人落点几乎都在 70%~95%，用 68~96 收口 */
  var PCT_MIN = 68;
  var PCT_MAX = 96;

  /* 兼容度区间 */
  var COMPAT_MIN = 45;
  var COMPAT_MAX = 98;

  /* 每个维度的理论上下限，用于把原始分归一化到 0~100 */
  var RANGE = (function () {
    var lo = {}, hi = {};
    DIMS.forEach(function (d) { lo[d] = 0; hi[d] = 0; });
    D.QUESTIONS.forEach(function (q) {
      DIMS.forEach(function (d) {
        var vals = q.options.map(function (o) { return (o.w && o.w[d]) || 0; });
        lo[d] += Math.min.apply(null, vals);
        hi[d] += Math.max.apply(null, vals);
      });
    });
    return { lo: lo, hi: hi };
  })();

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function round1(v) { return Math.round(v * 10) / 10; }

  /* 原始加总 -> 0~100 归一向量 */
  function normalize(raw) {
    var out = {};
    DIMS.forEach(function (d) {
      var span = RANGE.hi[d] - RANGE.lo[d];
      var v = span > 0 ? (raw[d] - RANGE.lo[d]) / span : 0.5;
      out[d] = clamp(v, 0, 1);
    });
    return out;
  }

  function dot(a, b, keys) {
    var s = 0;
    (keys || DIMS).forEach(function (d) { s += a[d] * b[d]; });
    return s;
  }

  function norm(a, keys) {
    var s = 0;
    (keys || DIMS).forEach(function (d) { s += a[d] * a[d]; });
    return Math.sqrt(s) || 1e-9;
  }

  function cosine(a, b, keys) {
    var na = norm(a, keys), nb = norm(b, keys);
    if (na < 1e-3 || nb < 1e-3) return 1; // 极简型用户：无倾向就按“全能型”算
    return clamp(dot(a, b, keys) / (na * nb), 0, 1);
  }

  function starVec(star) {
    var v = {};
    DIMS.forEach(function (d) { v[d] = clamp((star.dims[d] || 0) / 5, 0, 1); });
    return v;
  }

  /* 稳定的小抖动：让同一型不同答案的人相似度略有差异，避免“人人都 87%” */
  function jitter(userVec, starVec0) {
    var s = 0;
    DIMS.forEach(function (d) { s += userVec[d] * (starVec0[d] * 7 + 1); });
    return (Math.abs(Math.sin(s * 12.9898) * 43758.5453) % 1) * 4 - 2; // -2 ~ +2
  }

  /* 排序：相似度优先，稀有度微调，主队彩蛋加一点，id 兜底保证可复现 */
  function rank(userVec) {
    var clubBias = (D.CLUB_BIAS || 0) / 100; // 百分比点位
    return D.STARS.map(function (s) {
      var sv = starVec(s);
      var cos = cosine(userVec, sv);
      var score = cos * 100 + (s.rarity || 0) * 0.06 + (s.club === 'bayern' ? clubBias : 0);
      return { star: s, starVec: sv, cos: cos, score: score };
    }).sort(function (a, b) {
      if (Math.abs(b.score - a.score) > 1e-6) return b.score - a.score;
      return a.star.id < b.star.id ? -1 : 1;
    });
  }

  function toPercent(cos, jit) {
    var raw = PCT_MIN + (PCT_MAX - PCT_MIN) * Math.pow(cos, 4.2) + jit;
    return clamp(Math.round(raw), PCT_MIN, PCT_MAX);
  }

  /* 用户答案 -> 原始分 / 归一向量 */
  function profile(answers) {
    var raw = {};
    DIMS.forEach(function (d) { raw[d] = 0; });
    answers.forEach(function (idx, qi) {
      var q = D.QUESTIONS[qi];
      if (!q) return;
      var opt = q.options[idx];
      if (!opt) return;
      DIMS.forEach(function (d) { raw[d] += (opt.w && opt.w[d]) || 0; });
    });
    return { raw: raw, vec: normalize(raw) };
  }

  function stars(n) {
    var out = [];
    for (var i = 1; i <= n; i += 1) out.push(i);
    return out;
  }

  /* 主入口 */
  function compute(answers) {
    var p = profile(answers);
    var ranked = rank(p.vec);
    var top = ranked[0];
    var second = ranked[1];
    var percent = toPercent(top.cos, jitter(p.vec, top.starVec));
    var secondPercent = clamp(percent - 4 - Math.floor((percent - toPercent(second.cos, 0)) / 2), PCT_MIN, 95);

    var star = top.star;
    var best = D.STARS.filter(function (s) { return s.id === star.best.id; })[0] || D.STARS[0];
    var worst = D.STARS.filter(function (s) { return s.id === star.worst.id; })[0] || D.STARS[1];
    var rarity = star.rarity || 5;
    var rarityLabel = rarity <= 3 ? '超稀有' : rarity <= 4 ? '稀有' : rarity <= 6 ? '少见' : '常见';

    return {
      answers: answers.slice(),
      star: star,
      percent: percent,
      second: { star: second.star, percent: secondPercent },
      pos: star.pos,
      posLine: D.POSITION_LINE[star.pos] || '你的位置由你的性格决定。',
      rarity: rarity,
      rarityLabel: rarityLabel,
      radar: RADAR.map(function (d) {
        var v = p.vec[d];
        return {
          key: d,
          label: D.DIM_LABEL[d],
          value: round1(v * 5),          // 5 分制，画雷达用
          pct: Math.round(v * 100),      // 百分比，文案用
          stars: Math.max(1, Math.round(v * 5)) // 文案星级 1~5
        };
      }),
      vec: p.vec,
      best: { star: best, text: star.best.text },
      worst: { star: worst, text: star.worst.text },
      tags: buildTags(p.vec, star)
    };
  }

  /* 3 个短标签，用于卡片和海报 */
  function buildTags(vec, star) {
    var pairs = [
      ['control', '控场型', '随性派'],
      ['flair', '灵感型', '务实派'],
      ['drive', '好胜型', '佛系派'],
      ['composure', '稳如老狗', '易燃体质'],
      ['risk', '冒险家', '保守派']
    ];
    return pairs.map(function (p) {
      return vec[p[0]] >= 0.58 ? p[1] : p[2];
    }).concat([star.archetype]);
  }

  /* 位置亲和：互补加分、同类相斥、门将特例 */
  function lineOf(pos) {
    if (pos === '门将') return 'GK';
    if (/后卫/.test(pos)) return 'DEF';
    if (/腰|中前卫|卫$/.test(pos)) return 'MID';
    if (/锋|九号|前卫|边/.test(pos)) return 'ATT';
    if (pos === '前腰') return 'MID';
    return 'MID';
  }

  function posBonus(a, b) {
    var la = lineOf(a.pos), lb = lineOf(b.pos);
    if (la === 'GK' && lb === 'GK') return -6;
    if (la === 'GK' || lb === 'GK') return 8;
    if (la === lb) return la === 'MID' ? -2 : -4;
    var fwd = { DEF: 3, MID: 2, ATT: 3 };
    if ((la === 'DEF' && lb === 'ATT') || (la === 'ATT' && lb === 'DEF')) return 8;
    if (lb === 'ATT' && la === 'MID') return 5;
    if (la === 'ATT' && lb === 'MID') return 5;
    if (la === 'DEF' && lb === 'MID') return 3;
    if (la === 'MID' && lb === 'DEF') return 3;
    return fwd[la] || 2;
  }

  function compatTier(score, sameType) {
    if (sameType) return { title: '镜像双胞胎', line: '你们连缺点都像，吵架会很有画面感。' };
    if (score >= 88) return { title: '天生一队', line: '你们的默契不用练，直接上场。' };
    if (score >= 78) return { title: '互补双核', line: '他缺的你正好有，你缺的他刚好在。' };
    if (score >= 66) return { title: '可用的搭档', line: '需要点磨合，但能赢。' };
    if (score >= 55) return { title: '需要个翻译', line: '你俩说的不是同一种足球。' };
    return { title: '互相折磨', line: '建议分开踢，各自闪耀。' };
  }

  function compat(a, b) {
    var va = a.vec, vb = b.vec;
    /* 兼容度更看重“互补”：掌控/灵感/好胜三轴相似，稳定/冒险允许差异 */
    var w = { control: 1.2, flair: 1.1, drive: 1.0, composure: 0.7, risk: 0.5, duty: 0.5, warmth: 0.4 };
    var s = 0, n = 0;
    DIMS.forEach(function (d) {
      s += w[d] * va[d] * vb[d];
      n += w[d];
    });
    var sim = n > 0 ? s / n : 0.5;           // 0~1
    var sameType = a.star.id === b.star.id;
    if (sameType) sim = Math.max(sim, 0.95); // 同一型：人格重合本就很高
    var bonus = sameType ? 6 : posBonus(a.star, b.star);
    var score = clamp(COMPAT_MIN + (COMPAT_MAX - COMPAT_MIN) * Math.pow(sim, 2.6) + bonus, COMPAT_MIN, COMPAT_MAX);
    score = Math.round(score);
    var tier = compatTier(score, sameType);

    var diffs = RADAR.map(function (d) {
      return { key: d, label: D.DIM_LABEL[d], a: a.vec[d], b: b.vec[d], gap: Math.abs(a.vec[d] - b.vec[d]) };
    }).sort(function (x, y) { return y.gap - x.gap; });

    var biggest = diffs[0];
    var extra = biggest.gap >= 0.25
      ? '你们最大的不同在' + biggest.label + '。'
      : '你们连短板都差不多，可能同时踩同一个坑。';

    return {
      score: score,
      tier: tier,
      sameType: sameType,
      diffs: diffs,
      line: extra
    };
  }

  return {
    compute: compute,
    compat: compat,
    profile: profile,
    DIMS: DIMS,
    range: RANGE
  };
})();
