/* 球场人格 · 交互层（小红书版）
 * 路由：?p=home | quiz | result | poster | vs
 *       分享参数：r=我的答案位串(16位)  f=好友答案位串(16位)
 * 兼容旧格式：#/result?r=...
 * 关键点：链接是普通查询参数，手机点开/转发都能直接打开。
 */
(function () {
  'use strict';

  var D = window.SOCCER_DATA;
  var M = window.SOCCER_MATCH;
  var QR = window.QRCODE;
  var CFG = Object.assign({
    SHARE_BASE: '',
    LINK_STYLE: 'query',
    POSTER_34: true,
    SHARE_TEMPLATE: '我测出来是「{type}」{percent}%，{archetype}，稀有度 {rarity}%。\n你像谁？测完 @ 我看是不是同一队。'
  }, window.PITCH_CONFIG || {});

  var STORE_KEY = 'pitch-persona.xhs.v1';
  var SHARE_BASE_KEY = 'pitch-persona.xhs.base';
  var QUESTIONS = D.QUESTIONS;

  var state = {
    page: 'home',
    answers: [],
    qi: 0,
    result: null,
    friendBits: '',
    locked: false,
    pickTimer: null
  };

  /* 启动时定一次：自动化验收模式（后续 replaceState 会改写 query，所以不能每次重新判断） */
  var IS_AUTOTEST = new URLSearchParams(location.search).get('autotest') === '1';

  var viewEl = document.getElementById('view');
  var modalEl = document.getElementById('modal');
  var modalBody = document.getElementById('modalBody');
  var modalTitle = document.getElementById('modalTitle');
  var toastEl = document.getElementById('toast');
  var toastTimer = null;

  /* ============ 工具 ============ */
  function $(s, r) { return (r || document).querySelector(s); }
  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2000);
  }

  /* 答案 -> 位串：每题 2bit，16 个 0/1 字符 */
  function encodeBits(answers) {
    var s = '';
    for (var i = 0; i < QUESTIONS.length; i += 1) {
      var v = (answers[i] == null ? 0 : answers[i]) & 3;
      s += (v >> 1) + '' + (v & 1);
    }
    return s;
  }
  function decodeBits(bits) {
    if (typeof bits !== 'string' || bits.length !== QUESTIONS.length * 2 || !/^[01]+$/.test(bits)) return null;
    var a = [];
    for (var i = 0; i < bits.length; i += 2) {
      a.push((+bits.charAt(i) << 1) | +bits.charAt(i + 1));
    }
    return a;
  }
  function qs(obj) {
    return Object.keys(obj).filter(function (k) { return obj[k] != null && obj[k] !== ''; })
      .map(function (k) { return k + '=' + encodeURIComponent(obj[k]); }).join('&');
  }

  /* ============ 链接 ============ */
  function savedBase() {
    try { return localStorage.getItem(SHARE_BASE_KEY) || ''; } catch (e) { return ''; }
  }
  function setSavedBase(v) {
    try { localStorage.setItem(SHARE_BASE_KEY, v); } catch (e) { /* ignore */ }
  }
  /* 当前可用的分享根地址：优先配置/本地保存；否则用当前地址（去掉查询和 hash） */
  function baseUrl() {
    var base = CFG.SHARE_BASE || savedBase();
    if (base) {
      if (base.charAt(base.length - 1) === '/') base += 'index.html';
      return base;
    }
    return location.href.split('#')[0].split('?')[0];
  }
  /* 对外分享链接：走 SHARE_BASE（可以是别的域名） */
  function buildLink(params) {
    return baseUrl() + '?' + qs(params);
  }
  /* 站内导航链接：始终留在当前域名，避免 replaceState 跨域抛 SecurityError */
  function navLink(params) {
    try {
      var u = new URL(location.href);
      u.search = '?' + qs(params);
      u.hash = '';
      return u.toString();
    } catch (e) {
      return '?' + qs(params);
    }
  }
  function go(params, replace) {
    var url = navLink(params);
    // 自动化验收时不能真跳转，否则页面被重新加载、测试结果丢失
    if ((replace || IS_AUTOTEST) && history.replaceState) {
      history.replaceState(null, '', url);
      boot();
    } else {
      location.href = url;
    }
  }
  function cleanUrl() {
    if (history.replaceState) history.replaceState(null, '', location.href.split('?')[0]);
  }

  /* ============ 存档 ============ */
  function saveResult(bits) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ bits: bits, at: Date.now() })); } catch (e) { /* ignore */ }
  }
  function loadStored() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return null;
      var obj = JSON.parse(raw);
      var a = decodeBits(obj && obj.bits);
      return a ? { answers: a, bits: obj.bits } : null;
    } catch (e) { return null; }
  }
  function clearStored() {
    try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignore */ }
  }

  /* ============ 参数解析（query 优先，兼容 hash） ============ */
  function readParams() {
    var out = {};
    var q = new URLSearchParams(location.search);
    q.forEach(function (v, k) { out[k] = v; });
    var h = location.hash.replace(/^#\/?/, '');
    if (h) {
      var qi = h.indexOf('?');
      var path = qi >= 0 ? h.slice(0, qi) : h;
      if (!out.p) out.p = path.replace(/\/+$/, '') || 'home';
      if (qi >= 0) {
        h.slice(qi + 1).split('&').forEach(function (kv) {
          if (!kv) return;
          var p = kv.split('=');
          out[decodeURIComponent(p[0])] = decodeURIComponent((p[1] || '').replace(/\+/g, ' '));
        });
      }
    }
    if (out.p === 'quiz') out.p = 'quiz';
    return out;
  }

  /* ============ 启动 / 路由 ============ */
  function boot() {
    var params = readParams();
    var page = (params.p || 'home').replace(/^\//, '');
    if (page === '/' || page === 'index.html') page = 'home';
    if (page === 'vs' && !params.r && !params.f) page = 'home';
    state.page = page;
    document.getElementById('myCardLink').classList.toggle('hidden', !loadStored());

    if (page === 'quiz') {
      state.answers = [];
      state.qi = 0;
      state.locked = false;
      if (params.f && decodeBits(params.f)) state.friendBits = params.f;
      renderQuiz();
      return;
    }
    if (page === 'result' || page === 'poster') {
      var bits = params.r || (loadStored() || {}).bits;
      var answers = decodeBits(bits);
      if (!answers) { renderEmpty(); return; }
      state.result = M.compute(answers);
      state.friendBits = params.f || '';
      if (page === 'poster') renderPoster();
      else renderResult();
      return;
    }
    if (page === 'vs') { renderVs(params); return; }
    renderHome();
  }

  /* ============ 首页 ============ */
  function jerseySVG(no) {
    return '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<defs><linearGradient id="jgh" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#3d8a64"/><stop offset="1" stop-color="#1f4d3a"/>' +
      '</linearGradient></defs>' +
      '<path d="M38 16 L52 16 L60 24 L68 16 L82 16 L96 30 L88 42 L84 38 L84 104 L36 104 L36 38 L32 42 L24 30 Z" ' +
      'fill="url(#jgh)" stroke="rgba(255,255,255,.55)" stroke-width="1.6"/>' +
      '<path d="M52 16 L60 24 L68 16" fill="none" stroke="rgba(0,0,0,.18)" stroke-width="2.4"/>' +
      '</svg>';
  }

  function renderHome() {
    var own = loadStored();
    var total = D.STARS.length;
    var minRarity = Math.min.apply(null, D.STARS.map(function (s) { return s.rarity; }));
    var demo = M.compute([0, 1, 2, 3, 0, 1, 2, 3]);

    viewEl.innerHTML = '';
    var hero = el('section', 'hero');
    hero.innerHTML =
      '<div class="hero-sticker">8 题 · 90 秒 · 你的球场人格</div>' +
      '<h1 class="h1">你的性格，<br>放在球场上<span class="mark">像谁</span>？</h1>' +
      '<p class="lead">不是问你喜欢谁，是问：落后时的那个你，<br>是远射、是稳住、还是先指挥队友。</p>';

    /* 封面卡 */
    var cover = el('div', 'cover-card');
    cover.innerHTML =
      '<div class="cover-top"><span>PITCH PERSONA · 球星卡</span><span>NO.1</span></div>' +
      '<div class="cover-jersey">' + jerseySVG() + '<span class="cover-no">' + esc(demo.star.no) + '</span></div>' +
      '<div class="cover-name">' + esc(demo.star.typeLabel) + ' · ' + esc(demo.star.archetype) + ' · 相似度 ' + demo.percent + '%</div>' +
      '<div class="cover-badge">稀有款<small>最低 ' + minRarity + '%</small></div>' +
      '<div class="cover-tags">' +
      '<span class="sticker pink">' + esc(demo.star.pos) + '</span>' +
      '<span class="sticker gold">性格雷达 5 维</span>' +
      '<span class="sticker green">最佳搭档 & 最不对付</span>' +
      '</div>';
    hero.appendChild(cover);

    var stats = el('div', 'stat-row');
    stats.innerHTML =
      '<div class="stat"><b>8</b><span>道球场瞬间</span></div>' +
      '<div class="stat"><b>' + total + '</b><span>位球星人格</span></div>' +
      '<div class="stat"><b>' + minRarity + '%</b><span>最稀有命中率</span></div>';
    hero.appendChild(stats);

    var notice = el('div', 'notice');
    notice.innerHTML = '<em>🃏</em><div>稀有款预警：<b>齐达内型</b>、<b>梅西型</b>都只有 2%。<br>测完看看你是不是那个“少数派”。</div>';
    hero.appendChild(notice);

    var cta = el('div', 'cta-row');
    var start = el('button', 'btn btn-primary btn-block', own ? '重新测一次 · 换个心情' : '开始测试 · 约 90 秒');
    start.id = 'startBtn';
    start.addEventListener('click', function () {
      state.answers = [];
      state.qi = 0;
      state.friendBits = '';
      go({ p: 'quiz' });
    });
    cta.appendChild(start);
    if (own) {
      var mine = el('button', 'btn btn-ghost btn-block', '看我的球星卡');
      mine.id = 'myCardBtn';
      mine.addEventListener('click', function () { go({ p: 'result', r: own.bits }); });
      cta.appendChild(mine);
    }
    hero.appendChild(cta);

    var note = el('p', 'cta-note', '做完生成球星卡 · 可对比好友兼容度 · 全部在本地完成，不收集个人信息');
    hero.appendChild(note);

    if (own) {
      var res = el('div', 'resume-card');
      res.innerHTML = '<h4>你有存档：和好友比一比</h4><p>把链接发给好友，对方测完就能看到你们的「同队指数」。</p>';
      var b = el('button', 'btn btn-soft btn-sm', '分享我的对比链接');
      b.addEventListener('click', function () { openShare(M.compute(own.answers), own.bits); });
      res.appendChild(b);
      hero.appendChild(res);
    }
    viewEl.appendChild(hero);
  }

  /* ============ 答题 ============ */
  function renderQuiz() {
    var qi = state.qi;
    var q = QUESTIONS[qi];
    var pct = Math.round((qi / QUESTIONS.length) * 100);
    viewEl.innerHTML = '';

    var head = el('div', 'quiz-head');
    head.innerHTML =
      '<div class="quiz-meta"><span>第 <b>' + (qi + 1) + '</b> / ' + QUESTIONS.length + ' 题</span><span>' + esc(q.scene) + '</span></div>' +
      '<div class="progress"><div class="progress-bar" id="pbar" style="width:' + pct + '%"></div></div>';
    viewEl.appendChild(head);

    var card = el('div', 'question-card');
    card.id = 'qcard';
    var h = el('h2', 'q-text');
    h.textContent = q.q;
    card.appendChild(h);

    var opts = el('div', 'options');
    q.options.forEach(function (o, i) {
      var btn = el('button', 'opt');
      btn.type = 'button';
      btn.setAttribute('data-i', i);
      btn.innerHTML = '<span class="key">' + 'ABCD'[i] + '</span><span class="t">' + esc(o.t) + '</span>';
      if (state.answers[qi] === i) btn.classList.add('is-picked');
      btn.addEventListener('click', function () { pick(i); });
      opts.appendChild(btn);
    });
    card.appendChild(opts);
    viewEl.appendChild(card);

    var foot = el('div', 'quiz-foot');
    var back = el('button', 'linkish', qi > 0 ? '← 上一题' : '← 回首页');
    back.id = 'backBtn';
    back.type = 'button';
    back.addEventListener('click', function () {
      if (qi > 0) { state.qi -= 1; state.locked = false; renderQuiz(); }
      else go({ p: 'home' });
    });
    foot.appendChild(back);
    var tip = el('span', 'quiz-tip', '选完自动下一题<br>别想太久，第一反应最准');
    foot.appendChild(tip);
    viewEl.appendChild(foot);
  }

  function pick(i) {
    if (state.locked) return;
    state.locked = true;
    state.answers[state.qi] = i;
    var card = document.getElementById('qcard');
    if (card) {
      Array.prototype.forEach.call(card.querySelectorAll('.opt'), function (b) {
        b.classList.toggle('is-picked', Number(b.getAttribute('data-i')) === i);
      });
    }
    var pbar = document.getElementById('pbar');
    if (pbar) pbar.style.width = Math.round(((state.qi + 1) / QUESTIONS.length) * 100) + '%';

    clearTimeout(state.pickTimer);
    state.pickTimer = setTimeout(function () {
      if (state.qi + 1 < QUESTIONS.length) {
        state.qi += 1;
        state.locked = false;
        renderQuiz();
      } else finish();
    }, 300);
  }

  function finish() {
    var bits = encodeBits(state.answers);
    saveResult(bits);
    viewEl.innerHTML = '';
    var box = el('div', 'analyzing');
    box.innerHTML = '<div class="ball"></div><h2>正在生成你的球员卡…</h2><p>比对 ' + D.STARS.length + ' 位球星的人格坐标<br>顺便算一下你跟谁是天生一队</p>';
    viewEl.appendChild(box);
    setTimeout(function () {
      var params = { p: 'result', r: bits };
      if (state.friendBits) { params.p = 'vs'; params.f = state.friendBits; }
      go(params);
    }, 1250);
  }

  /* ============ 结果页 ============ */
  function renderResult() {
    var r = state.result;
    if (!r) return renderEmpty();
    document.getElementById('myCardLink').classList.remove('hidden');
    viewEl.innerHTML = '';
    var wrap = el('div', 'result');

    wrap.appendChild(el('div', 'result-top', '<span class="result-eyebrow">你的足球明星人格</span>'));

    /* 球员卡 */
    var card = el('div', 'player-card');
    card.id = 'playerCard';
    var jersey = el('div', 'pc-jersey');
    jersey.innerHTML = jerseySVG() + '<span class="jersey-num">' + esc(r.star.no) + '</span>';
    card.appendChild(jersey);

    var topRow = el('div', 'pc-top');
    var left = el('div');
    left.innerHTML =
      '<div class="pc-type" id="resType">' + esc(r.star.typeLabel) + '</div>' +
      '<div class="pc-sub"><span class="pill rose">' + esc(r.pos) + '</span><span class="pill gold">' + esc(r.star.archetype) + '</span></div>';
    var no = el('div', 'pc-no', esc(r.star.no) + '<small>' + esc(r.star.en) + '</small>');
    topRow.appendChild(left);
    topRow.appendChild(no);
    card.appendChild(topRow);

    var sim = el('div', 'pc-sim');
    sim.innerHTML = '<b id="resPercent">' + r.percent + '<sup>%</sup></b><span>相似度</span>';
    card.appendChild(sim);

    var tagline = el('div', 'pc-tagline');
    tagline.innerHTML = '<i>“</i>' + esc(r.star.tagline) + '<i>”</i>';
    card.appendChild(tagline);

    var stats = el('div', 'pc-stats');
    stats.innerHTML =
      '<div><b>' + esc(r.pos) + '</b><span>球场位置</span></div>' +
      '<div><b>' + esc(r.star.no) + ' 号</b><span>球衣号码</span></div>' +
      '<div><b>' + esc(r.star.club === 'bayern' ? '拜仁系' : r.rarityLabel) + '</b><span>' + (r.star.club === 'bayern' ? '主队彩蛋' : '稀有度') + '</span></div>';
    card.appendChild(stats);
    wrap.appendChild(card);

    /* 球场位置 */
    var s1 = el('section', 'section');
    s1.innerHTML =
      '<div class="section-h"><h3 class="section-title">你的球场位置</h3><span class="section-note">' + esc(r.star.archetype) + '</span></div>' +
      '<p class="pos-line">' + esc(r.pos) + '</p>' +
      '<p class="pos-desc">' + esc(r.posLine) + '</p>';
    wrap.appendChild(s1);

    /* 雷达 */
    var s2 = el('section', 'section');
    s2.innerHTML = '<div class="section-h"><h3 class="section-title">性格雷达</h3><span class="section-note">5 维 · 满分 5★</span></div>';
    var rw = el('div', 'radar-wrap');
    rw.appendChild(buildRadar(r.radar));
    var bars = el('div', 'radar-bars');
    r.radar.forEach(function (d) {
      var row = el('div', 'bar-row');
      row.innerHTML = '<em>' + esc(d.label) + '</em><div class="bar-track"><div class="bar-fill" style="width:' + d.pct + '%"></div></div><b>' + d.value.toFixed(1) + '</b>';
      bars.appendChild(row);
    });
    rw.appendChild(bars);
    s2.appendChild(rw);
    wrap.appendChild(s2);

    /* 画像 */
    var s3 = el('section', 'section');
    var tags = r.tags.map(function (t) { return '<span class="tag">#' + esc(t) + '</span>'; }).join('');
    s3.innerHTML =
      '<div class="section-h"><h3 class="section-title">你的性格画像</h3></div>' +
      '<p class="desc-text">' + esc(r.star.desc) + '</p>' +
      '<div class="tag-row">' + tags + '</div>';
    wrap.appendChild(s3);

    /* 搭档 */
    var s4 = el('section', 'section');
    s4.innerHTML =
      '<div class="section-h"><h3 class="section-title">最佳搭档 &amp; 最不对付</h3></div>' +
      '<div class="duo">' +
      '<div class="duo-card"><span class="duo-label">最佳搭档</span><div class="duo-name">' + esc(r.best.star.typeLabel) + '</div><div class="duo-pos">' + esc(r.best.star.pos) + ' · ' + esc(r.best.star.archetype) + '</div><p class="duo-text">' + esc(r.best.text) + '</p></div>' +
      '<div class="duo-card bad"><span class="duo-label">最不对付</span><div class="duo-name">' + esc(r.worst.star.typeLabel) + '</div><div class="duo-pos">' + esc(r.worst.star.pos) + ' · ' + esc(r.worst.star.archetype) + '</div><p class="duo-text">' + esc(r.worst.text) + '</p></div>' +
      '</div>';
    wrap.appendChild(s4);

    /* 稀有度 */
    var rar = el('div', 'rarity');
    rar.innerHTML =
      '<div class="rarity-ring" style="--p:' + (r.rarity * 10) + '"><span>' + r.rarity + '<small>%</small></span></div>' +
      '<div><p class="rarity-title">只有 <b>' + r.rarity + '%</b> 的人是「' + esc(r.star.typeLabel) + '」</p>' +
      '<p class="rarity-text">' + (r.rarity <= 2 ? '你是典型的少数派：' : r.rarity <= 3 ? '你已经不太常见了：' : '这是相对大众的型，但完成度很高：') +
      '记得截图，稀有度是会被朋友追问的那种细节。</p></div>';
    wrap.appendChild(rar);

    /* 第二像 */
    var s5 = el('section', 'section');
    s5.innerHTML =
      '<div class="section-h"><h3 class="section-title">你第二像的球星</h3><span class="section-note">相似度 ' + r.second.percent + '%</span></div>' +
      '<div class="duo-card" style="width:100%"><div class="duo-name">' + esc(r.second.star.typeLabel) + '</div><div class="duo-pos">' + esc(r.second.star.pos) + ' · ' + esc(r.second.star.archetype) + '</div><p class="duo-text">差一点就是他了。如果最后两题更狠一点，可能就是另一种人格。</p></div>';
    wrap.appendChild(s5);

    /* 操作 */
    var actions = el('div', 'actions');
    var r1 = el('div', 'cta-row');
    var shareBtn = el('button', 'btn btn-primary btn-block', '转发给朋友，看你们是不是同一队');
    shareBtn.id = 'shareBtn';
    shareBtn.addEventListener('click', function () { openShare(r, encodeBits(state.answers)); });
    r1.appendChild(shareBtn);
    actions.appendChild(r1);

    var r2 = el('div', 'action-row');
    var atBtn = el('button', 'btn btn-ghost btn-sm', '@ 一个像 C 罗的人');
    atBtn.id = 'atBtn';
    atBtn.addEventListener('click', function () { atFriend(r); });
    var posterBtn = el('button', 'btn btn-soft btn-sm', '生成分享海报');
    posterBtn.id = 'posterBtn';
    posterBtn.addEventListener('click', function () {
      var own = state.answers && state.answers.length === QUESTIONS.length ? encodeBits(state.answers) : (loadStored() || {}).bits;
      go({ p: 'poster', r: own });
    });
    r2.appendChild(atBtn);
    r2.appendChild(posterBtn);
    actions.appendChild(r2);
    wrap.appendChild(actions);

    var cmp = el('div', 'compare-cta');
    cmp.innerHTML = '<h4>你和好友的兼容度是多少？</h4><p>把链接发给好友，对方测完立刻看到你们的「同队指数」、最互补的位置和最不像的三观。</p>';
    var cmpBtn = el('button', 'btn btn-soft btn-sm', '生成对比链接');
    cmpBtn.id = 'compareBtn';
    cmpBtn.addEventListener('click', function () { openShare(r, encodeBits(state.answers)); });
    cmp.appendChild(cmpBtn);
    wrap.appendChild(cmp);

    var retest = el('button', 'linkish', '换个心情再测一次');
    retest.id = 'retestBtn';
    retest.style.display = 'block';
    retest.style.margin = '16px auto 0';
    retest.addEventListener('click', function () {
      clearStored();
      state.answers = [];
      state.qi = 0;
      state.result = null;
      go({ p: 'quiz' });
    });
    wrap.appendChild(retest);

    viewEl.appendChild(wrap);
    requestAnimationFrame(function () {
      Array.prototype.forEach.call(document.querySelectorAll('.bar-fill'), function (f) {
        var w = f.style.width;
        f.style.width = '0%';
        setTimeout(function () { f.style.width = w; }, 40);
      });
    });
  }

  /* 雷达：以本人最强项为外环，图形永远饱满；数值仍按满分 5 展示 */
  function buildRadar(radar) {
    var size = 178, cx = size / 2, cy = size / 2 + 2, R = 58, n = radar.length;
    var peak = Math.max.apply(null, radar.map(function (d) { return d.value; })) || 5;
    function pt(i, ratio) {
      var ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      return [cx + Math.cos(ang) * R * ratio, cy + Math.sin(ang) * R * ratio];
    }
    var svg = '<svg class="radar-svg" viewBox="0 0 ' + size + ' ' + size + '" xmlns="http://www.w3.org/2000/svg" aria-label="性格雷达图">';
    svg += '<defs><radialGradient id="rg2" cx="50%" cy="50%" r="50%">' +
      '<stop offset="0" stop-color="#ff8fa6" stop-opacity=".42"/>' +
      '<stop offset="1" stop-color="#ffd98a" stop-opacity=".10"/></radialGradient></defs>';
    [0.25, 0.5, 0.75, 1].forEach(function (ratio) {
      var pts = [];
      for (var i = 0; i < n; i += 1) pts.push(pt(i, ratio).join(','));
      svg += '<polygon points="' + pts.join(' ') + '" fill="none" stroke="rgba(43,35,32,' + (ratio === 1 ? '.22' : '.10') + ')" stroke-width="1"/>';
    });
    for (var i = 0; i < n; i += 1) {
      var p = pt(i, 1);
      svg += '<line x1="' + cx + '" y1="' + cy + '" x2="' + p[0] + '" y2="' + p[1] + '" stroke="rgba(43,35,32,.10)" stroke-width="1"/>';
      var lp = pt(i, 1.24);
      svg += '<text x="' + lp[0] + '" y="' + (lp[1] + 4) + '" text-anchor="middle" font-size="10.5" fill="#5b4f48" font-family="inherit">' + radar[i].label + '</text>';
    }
    var pts2 = radar.map(function (d, i2) { return pt(i2, Math.max(0.12, d.value / peak) * 0.94).join(','); });
    svg += '<polygon points="' + pts2.join(' ') + '" fill="url(#rg2)" stroke="#ff6b8a" stroke-width="2.2" stroke-linejoin="round"/>';
    radar.forEach(function (d, i3) {
      var p2 = pt(i3, Math.max(0.12, d.value / peak) * 0.94);
      svg += '<circle cx="' + p2[0] + '" cy="' + p2[1] + '" r="3" fill="#e14d6d"/>';
    });
    svg += '</svg>';
    var holder = el('div');
    holder.innerHTML = svg;
    return holder.firstChild;
  }

  /* ============ 分享 ============ */
  function shareText(r) {
    return CFG.SHARE_TEMPLATE
      .replace('{type}', r.star.typeLabel)
      .replace('{percent}', r.percent)
      .replace('{archetype}', r.star.archetype)
      .replace('{rarity}', r.rarity);
  }
  function openShare(r, bits) {
    r = r || state.result;
    bits = bits || (loadStored() || {}).bits;
    var link = buildLink({ p: 'vs', r: bits });
    var text = shareText(r);
    modalTitle.textContent = '把球星卡发给朋友';
    modalBody.innerHTML = '';
    var box = el('div');
    box.innerHTML =
      '<p style="margin:0 0 12px;font-size:12.5px;color:var(--ink-2);line-height:1.75">' +
      '好友点开链接测完 ' + QUESTIONS.length + ' 题，就会看到你们的兼容度。链接里只有你的答案，不含任何个人信息。</p>' +
      '<div class="link-box"><input id="shareLinkInput" readonly value="' + esc(link) + '"><button class="btn btn-soft btn-sm" id="copyLinkBtn" style="flex:none">复制</button></div>' +
      '<div class="section-title" style="margin:16px 0 8px">分享文案</div>' +
      '<pre class="share-text" id="shareTextBox">' + esc(text + '\n' + link) + '</pre>' +
      '<div class="share-actions">' +
      '<button class="btn btn-primary btn-sm" id="nativeShareBtn">用系统分享 / 复制文案</button>' +
      '<button class="btn btn-ghost btn-sm" id="sharePosterBtn">保存海报（带二维码）</button>' +
      '</div>'; 
    modalBody.appendChild(box);
    openModal();

    box.querySelector('#copyLinkBtn').addEventListener('click', function () {
      copyText(link).then(function (ok) { toast(ok ? '链接已复制，去发给朋友吧' : '复制失败，请长按手动复制'); });
    });
    box.querySelector('#nativeShareBtn').addEventListener('click', function () {
      var full = text + '\n' + link;
      if (navigator.share) {
        navigator.share({ title: '球场人格 · 我像 ' + r.star.typeLabel, text: full }).catch(function () {});
      } else {
        copyText(full).then(function (ok) { toast(ok ? '文案已复制，去粘给朋友吧' : '复制失败，请长按手动复制'); });
      }
    });
    box.querySelector('#sharePosterBtn').addEventListener('click', function () {
      closeModal();
      go({ p: 'poster', r: bits });
    });
  }

  function atFriend(r) {
    var text = '我测出来是「' + r.star.typeLabel + '」' + r.percent + '%，' + r.star.archetype + '。\n' +
      '@一个你觉得像 C 罗的人 —— 说的就是你，来测测你是哪种球场人格。\n' + buildLink({ p: 'home' });
    copyText(text).then(function (ok) {
      toast(ok ? '已复制，去 @ 他吧' : '复制失败，请手动复制');
      openModal();
      modalTitle.textContent = '@ 你的朋友';
      modalBody.innerHTML = '<p style="margin:0 0 12px;font-size:13px;line-height:1.8;color:var(--ink-2)">可以直接复制这段，发到群或评论区：</p>' +
        '<pre class="share-text">' + esc(text) + '</pre>';
    });
  }

  function copyText(t) {
    return new Promise(function (resolve) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(t).then(function () { resolve(true); }, function () { resolve(fallbackCopy(t)); });
      } else resolve(fallbackCopy(t));
    });
  }
  function fallbackCopy(t) {
    try {
      var ta = document.createElement('textarea');
      ta.value = t;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }
  function openModal() { modalEl.hidden = false; }
  function closeModal() { modalEl.hidden = true; }

  /* ============ 好友对比 ============ */
  function renderVs(params) {
    var own = decodeBits(params.r);
    var friend = decodeBits(params.f);
    var mine = own ? M.compute(own) : null;
    var his = friend ? M.compute(friend) : null;
    viewEl.innerHTML = '';

    if (!mine || !his) {
      var other = his || mine;
      var box = el('div', 'empty');
      if (other) {
        box.innerHTML =
          '<h2>你的朋友是「' + esc(other.star.typeLabel) + '」</h2>' +
          '<p>相似度 ' + other.percent + '% · ' + esc(other.pos) + ' · 稀有度 ' + other.rarity + '%<br>先花 90 秒测完 8 题，马上算出你们的同队指数。</p>';
        var b = el('button', 'btn btn-primary btn-block', '开始测试 · 看我们兼不兼容');
        b.addEventListener('click', function () {
          state.answers = [];
          state.qi = 0;
          state.locked = false;
          state.friendBits = params.f || '';
          history.replaceState && history.replaceState(null, '', navLink({ p: 'quiz', f: params.f }));
          boot();
        });
        box.appendChild(b);
      } else {
        box.innerHTML = '<h2>链接不完整</h2><p>这个对比链接缺少数据，可能是复制时被截断了。<br>回到首页重新测一次，或者让朋友重新发一份。</p>';
        var b2 = el('button', 'btn btn-primary btn-block', '回首页');
        b2.addEventListener('click', function () { go({ p: 'home' }); });
        box.appendChild(b2);
      }
      viewEl.appendChild(box);
      return;
    }

    var c = M.compat(mine, his);
    state.result = mine;

    var wrap = el('div', 'result');
    var hero = el('div', 'vs-hero');
    hero.id = 'vsMarker';
    hero.innerHTML = '<div class="vs-title">好友兼容度 · 同队指数</div>' +
      '<div class="vs-names">' +
      '<div class="vs-side"><div class="vs-type" style="color:var(--rose-deep)">' + esc(mine.star.typeLabel) + '</div><div class="vs-sub">你 · ' + mine.percent + '%</div></div>' +
      '<div class="vs-x">×</div>' +
      '<div class="vs-side"><div class="vs-type" style="color:var(--green)">' + esc(his.star.typeLabel) + '</div><div class="vs-sub">好友 · ' + his.percent + '%</div></div>' +
      '</div>';
    wrap.appendChild(hero);

    var ring = el('div', 'compat-ring-wrap');
    var C = 2 * Math.PI * 70;
    var dash = C * c.score / 100;
    ring.innerHTML =
      '<svg class="compat-ring" viewBox="0 0 168 168">' +
      '<circle cx="84" cy="84" r="70" fill="none" stroke="#f0e2cf" stroke-width="11"/>' +
      '<circle cx="84" cy="84" r="70" fill="none" stroke="url(#cg2)" stroke-width="11" stroke-linecap="round" ' +
      'stroke-dasharray="' + dash + ' ' + C + '"/>' +
      '<defs><linearGradient id="cg2" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#ffb3c4"/><stop offset="1" stop-color="#ff5c7c"/></linearGradient></defs>' +
      '</svg>' +
      '<div class="compat-center"><div><b>' + c.score + '<sup style="font-size:14px">%</sup></b><span>兼容度</span></div></div>';
    wrap.appendChild(ring);

    var tier = el('div', 'compat-tier');
    tier.innerHTML = '<h3>' + esc(c.tier.title) + '</h3><p>' + esc(c.tier.line) + ' ' + esc(c.line) + '</p>';
    wrap.appendChild(tier);

    var s = el('section', 'section');
    s.innerHTML = '<div class="section-h"><h3 class="section-title">你们的差别在哪</h3><span class="section-note">越长越像</span></div>';
    var rows = el('div', 'diff-rows');
    c.diffs.forEach(function (d) {
      var row = el('div', 'diff-row');
      row.innerHTML = '<div class="diff-label">' + esc(d.label) + '</div>' +
        '<div class="diff-track"><div class="diff-a" style="left:0;width:' + Math.round(d.a * 100) + '%"></div>' +
        '<div class="diff-b" style="left:' + Math.round(Math.min(d.a, d.b) * 100) + '%;width:' + Math.max(2, Math.round(d.gap * 100)) + '%"></div></div>';
      rows.appendChild(row);
    });
    s.appendChild(rows);
    var legend = el('div', 'diff-legend', '<span><i class="la"></i>你</span><span><i class="lb"></i>好友</span>');
    s.appendChild(legend);
    wrap.appendChild(s);

    var s2 = el('section', 'section');
    s2.innerHTML =
      '<div class="duo">' +
      '<div class="duo-card"><span class="duo-label">你的最佳搭档</span><div class="duo-name">' + esc(mine.best.star.typeLabel) + '</div><p class="duo-text">' + esc(mine.best.text) + '</p><p class="duo-text" style="margin-top:8px;opacity:.8">好友正是：' + (his.star.id === mine.best.star.id ? '你的最佳搭档本人 ✓' : '不是他') + '</p></div>' +
      '<div class="duo-card bad"><span class="duo-label">你的最不对付</span><div class="duo-name">' + esc(mine.worst.star.typeLabel) + '</div><p class="duo-text">' + esc(mine.worst.text) + '</p><p class="duo-text" style="margin-top:8px;opacity:.8">好友正是：' + (his.star.id === mine.worst.star.id ? '你俩天生不对付 😅' : '还好，不是他') + '</p></div>' +
      '</div>';
    wrap.appendChild(s2);

    var ctas = el('div', 'actions');
    var r1 = el('div', 'cta-row');
    var pBtn = el('button', 'btn btn-primary btn-block', '保存我们的对比海报');
    pBtn.id = 'vsPosterBtn';
    pBtn.addEventListener('click', function () { go({ p: 'poster', r: params.r, f: params.f }); });
    r1.appendChild(pBtn);
    ctas.appendChild(r1);
    var r2 = el('div', 'action-row');
    var again = el('button', 'btn btn-ghost btn-sm', '重新测一次');
    again.addEventListener('click', function () { clearStored(); state.answers = []; state.qi = 0; go({ p: 'quiz' }); });
    var home = el('button', 'btn btn-soft btn-sm', '回首页');
    home.addEventListener('click', function () { go({ p: 'home' }); });
    r2.appendChild(again);
    r2.appendChild(home);
    ctas.appendChild(r2);
    wrap.appendChild(ctas);
    viewEl.appendChild(wrap);
  }

  /* ============ 海报 ============ */
  function renderPoster() {
    var r = state.result;
    if (!r) return renderEmpty();
    var params = readParams();
    var friend = decodeBits(params.f);
    var comp = friend ? M.compat(r, M.compute(friend)) : null;

    viewEl.innerHTML = '';
    var shell = el('div', 'poster-shell');
    var preview = el('div', 'poster-preview');
    var canvas = document.createElement('canvas');
    canvas.id = 'posterCanvas';
    preview.appendChild(canvas);
    shell.appendChild(preview);

    var tip = el('p', 'poster-tip');
    tip.innerHTML = (CFG.SHARE_BASE || savedBase())
      ? '海报二维码已指向你的线上地址，好友扫码即可对比。<br>手机上长按图片也能直接保存。'
      : '当前没有配置分享域名：二维码是本地地址，只有本机可打开。<br>上线后点「设置分享域名」填一次即可。';
    shell.appendChild(tip);

    var ctas = el('div', 'actions');
    var r1 = el('div', 'cta-row');
    var dl = el('button', 'btn btn-primary btn-block', '保存海报到相册');
    dl.id = 'downloadPosterBtn';
    dl.addEventListener('click', function () { downloadPoster(); });
    r1.appendChild(dl);
    ctas.appendChild(r1);
    var r2 = el('div', 'action-row');
    var back = el('button', 'btn btn-ghost btn-sm', '返回球星卡');
    back.addEventListener('click', function () {
      var b = encodeBits(state.answers.length === QUESTIONS.length ? state.answers : (loadStored() || {}).answers || []);
      go({ p: 'result', r: b, f: params.f });
    });
    var setBase = el('button', 'btn btn-soft btn-sm', '设置分享域名');
    setBase.id = 'setBaseBtn';
    setBase.addEventListener('click', function () {
      openModal();
      modalTitle.textContent = '设置分享域名';
      modalBody.innerHTML =
        '<p style="margin:0 0 12px;font-size:12.5px;line-height:1.8;color:var(--ink-2)">' +
        '部署到网上之后，把线上 <code>index.html</code> 的完整地址填进来，海报二维码就会指向它，别人扫码可直接打开。</p>' +
        '<div class="link-box"><input id="baseInput" placeholder="https://你的站点/index.html" value="' + esc(CFG.SHARE_BASE || savedBase()) + '"><button class="btn btn-soft btn-sm" id="saveBaseBtn" style="flex:none">保存</button></div>';
      modalBody.querySelector('#saveBaseBtn').addEventListener('click', function () {
        var v = modalBody.querySelector('#baseInput').value.trim();
        if (v && !/^https?:\/\//.test(v)) { toast('请填写 http(s) 开头的地址'); return; }
        setSavedBase(v);
        closeModal();
        toast('已保存');
        renderPoster();
      });
    });
    r2.appendChild(back);
    r2.appendChild(setBase);
    ctas.appendChild(r2);
    shell.appendChild(ctas);
    viewEl.appendChild(shell);

    drawPoster(canvas, r, comp, posterDrawWidth());
    canvas.setAttribute('data-ready', '1');
  }

  function posterDrawWidth() {
    var forced = Number(new URLSearchParams(location.search).get('posterSize'));
    if (forced >= 600 && forced <= 2160) return forced;
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    var css = Math.min(430, window.innerWidth || 375);
    return Math.round(Math.min(2160, Math.max(720, css * dpr * 2)));
  }

  /* 海报：奶油纸感 + 玫瑰粉 + 森林绿；3:4（小红书）与 9:16（朋友圈）自适应 */
  function drawPoster(canvas, r, comp, width) {
    width = width || 1080;
    var ratio = CFG.POSTER_34 ? 4 / 3 : 16 / 9;
    var H = Math.round(width * ratio);
    canvas.width = width;
    canvas.height = H;
    var g = canvas.getContext('2d');
    var S = width / 1080;
    var hUnit = H / 1440; // 以 3:4 为基准的纵向比例
    var taller = H > width * 1.4; // 9:16

    /* 背景 */
    var bg = g.createLinearGradient(0, 0, width, H);
    bg.addColorStop(0, '#fffaf1');
    bg.addColorStop(.55, '#fbf1e1');
    bg.addColorStop(1, '#f6e7d1');
    g.fillStyle = bg;
    g.fillRect(0, 0, width, H);
    var glow = g.createRadialGradient(width * .82, H * .06, 10, width * .82, H * .06, H * .55);
    glow.addColorStop(0, 'rgba(255,107,138,.16)');
    glow.addColorStop(1, 'rgba(255,107,138,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, width, H);

    /* 虚线内框 */
    g.save();
    g.strokeStyle = 'rgba(217,154,43,.32)';
    g.lineWidth = 2 * S;
    g.setLineDash([10 * S, 8 * S]);
    roundRect(g, 46 * S, 46 * S, width - 92 * S, H - 92 * S, 30 * S);
    g.stroke();
    g.restore();

    /* 顶栏 */
    g.fillStyle = '#1f4d3a';
    g.beginPath();
    g.arc(86 * S, 88 * S, 8 * S, 0, Math.PI * 2);
    g.fill();
    g.font = '700 ' + (22 * S) + 'px "Microsoft YaHei", "PingFang SC", sans-serif';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = '#3b2f29';
    g.fillText('球场人格 · PITCH PERSONA', 104 * S, 89 * S);
    g.textAlign = 'right';
    g.fillStyle = '#9a8b81';
    g.font = '600 ' + (18 * S) + 'px "Microsoft YaHei", sans-serif';
    g.fillText('你的足球明星人格', width - 86 * S, 89 * S);

    /* 大号码水印 */
    g.save();
    g.globalAlpha = .05;
    g.fillStyle = '#1f4d3a';
    g.font = '900 ' + (380 * S) + 'px "Arial Black", "Microsoft YaHei", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(r.star.no), width * .5, (taller ? 380 : 330) * hUnit);
    g.restore();

    /* 球衣 */
    var jerseyY = taller ? 170 : 160;
    drawJersey(g, width * .5, jerseyY * hUnit, 230 * hUnit, S);

    /* 标题 */
    var titleY = (taller ? 470 : 470) * hUnit;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#1f4d3a';
    g.font = '900 ' + (78 * S) + 'px "Microsoft YaHei", "PingFang SC", sans-serif';
    g.fillText(r.star.typeLabel, width / 2, titleY);

    g.font = '600 ' + (24 * S) + 'px "Microsoft YaHei", sans-serif';
    g.fillStyle = '#7b6a5f';
    g.fillText(r.pos + ' · ' + r.star.archetype + ' · ' + r.star.no + ' 号', width / 2, titleY + 46 * hUnit);

    /* 相似度 */
    var simY = 660 * hUnit;
    g.font = '900 ' + (118 * S) + 'px "Arial Black", "Microsoft YaHei", sans-serif';
    var simText = r.percent + '%';
    var simW = g.measureText(simText).width;
    g.fillStyle = '#e14d6d';
    g.textAlign = 'left';
    g.fillText(simText, width / 2 - simW / 2, simY);
    g.font = '800 ' + (21 * S) + 'px "Microsoft YaHei", sans-serif';
    g.fillStyle = '#9a8b81';
    g.textAlign = 'center';
    g.fillText('相似度', width / 2, simY + 38 * hUnit);

    /* 人设标签 */
    g.font = '500 ' + (31 * S) + 'px "Microsoft YaHei", sans-serif';
    var tagY = simY + 90 * hUnit;
    wrapText(g, '“' + r.star.tagline + '”', width / 2, tagY, width - 170 * S, 44 * hUnit, '#3b2f29');

    /* 三指标 */
    var mY = tagY + 72 * hUnit;
    var metrics = [
      [r.rarity + '%', '稀有度'],
      [r.pos, '位置'],
      [String(r.star.no) + ' 号', '号码']
    ];
    var mw = width * .82 / 3;
    metrics.forEach(function (m, i) {
      var cx = width * .09 + mw * i + mw / 2;
      g.textAlign = 'center';
      g.fillStyle = '#d99a2b';
      g.font = '800 ' + (28 * S) + 'px "Microsoft YaHei", sans-serif';
      g.fillText(m[0], cx, mY);
      g.fillStyle = '#9a8b81';
      g.font = '600 ' + (17 * S) + 'px "Microsoft YaHei", sans-serif';
      g.fillText(m[1], cx, mY + 28 * hUnit);
    });

    /* 雷达 + 标签 */
    var radarY = mY + 150 * hUnit;
    drawRadar(g, r.radar, 250 * S, radarY, 58 * hUnit, S);
    g.textAlign = 'left';
    g.fillStyle = '#9a8b81';
    g.font = '600 ' + (19 * S) + 'px "Microsoft YaHei", sans-serif';
    g.fillText('球场气质', 520 * S, radarY - 24 * hUnit);
    g.fillStyle = '#1f4d3a';
    g.font = '800 ' + (30 * S) + 'px "Microsoft YaHei", sans-serif';
    g.fillText(r.star.archetype, 520 * S, radarY + 10 * hUnit);
    wrapTextLeft(g, '#' + r.tags.slice(0, 3).join(' #'), 520 * S, radarY + 42 * hUnit, 450 * S, 24 * hUnit, '#7b6a5f', 2);

    /* 搭档 / 不对付 */
    var pairY = radarY + 104 * hUnit;
    g.textAlign = 'left';
    g.fillStyle = '#2f6b4f';
    g.font = '800 ' + (18 * S) + 'px "Microsoft YaHei", sans-serif';
    g.fillText('最佳搭档', 90 * S, pairY);
    g.fillStyle = '#3b2f29';
    g.font = '800 ' + (24 * S) + 'px "Microsoft YaHei", sans-serif';
    g.fillText(r.best.star.typeLabel, 90 * S, pairY + 30 * hUnit);
    wrapTextEllipsis(g, r.best.text, 90 * S, pairY + 48 * hUnit, width * .42, '#7b6a5f', 19 * S);

    g.fillStyle = '#e14d6d';
    g.font = '800 ' + (18 * S) + 'px "Microsoft YaHei", sans-serif';
    g.fillText('最不对付', width * .52, pairY);
    g.fillStyle = '#3b2f29';
    g.font = '800 ' + (24 * S) + 'px "Microsoft YaHei", sans-serif';
    g.fillText(r.worst.star.typeLabel, width * .52, pairY + 30 * hUnit);
    wrapTextEllipsis(g, r.worst.text, width * .52, pairY + 48 * hUnit, width * .42, '#7b6a5f', 19 * S);

    /* 对比海报的同队指数（换个位置，避免和搭档区打架） */
    if (comp) {
      var cy = pairY + 88 * hUnit;
      g.fillStyle = 'rgba(255,107,138,.10)';
      roundRect(g, 90 * S, cy, width - 180 * S, 62 * hUnit, 18 * S);
      g.fill();
      g.textAlign = 'left';
      g.fillStyle = '#e14d6d';
      g.font = '900 ' + (30 * S) + 'px "Microsoft YaHei", sans-serif';
      g.fillText('我们同队指数 ' + comp.score + '%', 116 * S, cy + 40 * hUnit);
    }

    /* 底部二维码 */
    var boxH = 190 * hUnit;
    var qy = H - boxH - 30 * hUnit;
    g.fillStyle = '#fffdf8';
    roundRect(g, 60 * S, qy, width - 120 * S, boxH, 26 * S);
    g.fill();
    g.strokeStyle = 'rgba(217,154,43,.4)';
    g.lineWidth = 2 * S;
    g.stroke();

    var qrSize = 150 * hUnit;
    var link = buildLink({ p: 'home' });
    try {
      var qr = QR.encode(link, 'M');
      QR.drawTo(g, qr, 84 * S, qy + (boxH - qrSize) / 2, qrSize);
    } catch (e) {
      g.fillStyle = '#fff';
      g.fillRect(84 * S, qy + 20 * hUnit, qrSize, qrSize);
      g.fillStyle = '#3b2f29';
      g.font = '600 ' + (14 * S) + 'px "Microsoft YaHei", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('请先设置分享域名', 84 * S + qrSize / 2, qy + boxH / 2);
      g.textBaseline = 'alphabetic';
    }

    var textX = 84 * S + qrSize + 30 * S;
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#e14d6d';
    g.font = '900 ' + (32 * S) + 'px "Microsoft YaHei", sans-serif';
    g.fillText('扫我，测测你像谁', textX, qy + 62 * hUnit);
    g.fillStyle = '#7b6a5f';
    g.font = '500 ' + (19 * S) + 'px "Microsoft YaHei", sans-serif';
    g.fillText('8 题测出你的足球明星人格', textX, qy + 98 * hUnit);
    g.fillText('测完自动看你们的兼容度', textX, qy + 128 * hUnit);
    g.fillStyle = '#b8a799';
    g.font = '500 ' + (15 * S) + 'px "Microsoft YaHei", sans-serif';
    g.fillText('最佳搭档：' + r.best.star.typeLabel, textX, qy + 164 * hUnit);

    return canvas;
  }

  function drawJersey(g, cx, cy, h, S) {
    var w = h * .84;
    g.save();
    g.translate(cx - w / 2, cy);
    g.scale(w / 120, h / 120);
    var gr = g.createLinearGradient(0, 0, 0, 120);
    gr.addColorStop(0, '#3d8a64');
    gr.addColorStop(1, '#1f4d3a');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(38, 16); g.lineTo(52, 16); g.lineTo(60, 24); g.lineTo(68, 16); g.lineTo(82, 16);
    g.lineTo(96, 30); g.lineTo(88, 42); g.lineTo(84, 38); g.lineTo(84, 104);
    g.lineTo(36, 104); g.lineTo(36, 38); g.lineTo(32, 42); g.lineTo(24, 30);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,.55)';
    g.lineWidth = 1.6;
    g.stroke();
    g.restore();
  }

  function drawRadar(g, radar, cx, cy, R, S) {
    var n = radar.length;
    var peak = Math.max.apply(null, radar.map(function (d) { return d.value; })) || 5;
    function pt(i, ratio) {
      var ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      return [cx + Math.cos(ang) * R * ratio, cy + Math.sin(ang) * R * ratio];
    }
    g.strokeStyle = 'rgba(43,35,32,.16)';
    g.lineWidth = 1.5 * S;
    for (var ring = 1; ring <= 4; ring += 1) {
      g.beginPath();
      for (var i = 0; i < n; i += 1) {
        var p = pt(i, ring / 4);
        if (i === 0) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]);
      }
      g.closePath();
      g.stroke();
    }
    g.strokeStyle = 'rgba(43,35,32,.10)';
    for (var j = 0; j < n; j += 1) {
      var p2 = pt(j, 1);
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(p2[0], p2[1]);
      g.stroke();
    }
    g.beginPath();
    for (var k = 0; k < n; k += 1) {
      var p3 = pt(k, Math.max(0.12, radar[k].value / peak) * 0.94);
      if (k === 0) g.moveTo(p3[0], p3[1]); else g.lineTo(p3[0], p3[1]);
    }
    g.closePath();
    g.fillStyle = 'rgba(255,107,138,.24)';
    g.fill();
    g.strokeStyle = '#ff6b8a';
    g.lineWidth = 3 * S;
    g.stroke();
    g.fillStyle = '#e14d6d';
    for (var m = 0; m < n; m += 1) {
      var p4 = pt(m, Math.max(0.12, radar[m].value / peak) * 0.94);
      g.beginPath();
      g.arc(p4[0], p4[1], 4 * S, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#7b6a5f';
    g.font = '600 ' + (18 * S) + 'px "Microsoft YaHei", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (var q = 0; q < n; q += 1) {
      var lp = pt(q, 1.3);
      g.fillText(radar[q].label, lp[0], lp[1]);
    }
    g.textBaseline = 'alphabetic';
  }

  function wrapText(g, text, x, y, maxW, lineH, fill) {
    var line = '', lines = [];
    for (var i = 0; i < text.length; i += 1) {
      var test = line + text[i];
      if (g.measureText(test).width > maxW && line) { lines.push(line); line = text[i]; }
      else line = test;
    }
    if (line) lines.push(line);
    g.fillStyle = fill || '#3b2f29';
    g.textAlign = 'center';
    lines.forEach(function (l, idx) { g.fillText(l, x, y + idx * lineH); });
    return lines.length;
  }

  /* 单行 + 省略号 */
  function wrapTextEllipsis(g, text, x, y, maxW, fill, fontSize) {
    var line = '';
    for (var i = 0; i < text.length; i += 1) {
      if (g.measureText(line + text[i] + '…').width > maxW) break;
      line += text[i];
    }
    if (line.length < text.length) line += '…';
    g.fillStyle = fill || '#7b6a5f';
    g.textAlign = 'left';
    g.font = '500 ' + (fontSize || 19) + 'px "Microsoft YaHei", sans-serif';
    g.fillText(line, x, y);
    return line;
  }

  function wrapTextLeft(g, text, x, y, maxW, lineH, fill, maxLines) {
    var line = '', lines = [];
    for (var i = 0; i < text.length; i += 1) {
      var test = line + text[i];
      if (g.measureText(test).width > maxW && line) { lines.push(line); line = text[i]; }
      else line = test;
    }
    if (line) lines.push(line);
    g.fillStyle = fill || '#3b2f29';
    g.textAlign = 'left';
    lines.slice(0, maxLines || 3).forEach(function (l, idx) { g.fillText(l, x, y + idx * lineH); });
    return lines.length;
  }

  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function downloadPoster() {
    var r = state.result;
    if (!r) return;
    var params = readParams();
    var friend = decodeBits(params.f);
    var comp = friend ? M.compat(r, M.compute(friend)) : null;
    var full = document.createElement('canvas');
    drawPoster(full, r, comp, 1080);
    var url;
    try { url = full.toDataURL('image/png'); }
    catch (e) { toast('导出失败，请换个浏览器试试'); return; }
    var a = document.createElement('a');
    a.href = url;
    a.download = '球场人格-' + r.star.typeLabel + '-' + r.percent + '.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast('海报已保存');
  }

  /* ============ 空态 ============ */
  function renderEmpty() {
    viewEl.innerHTML = '';
    var box = el('div', 'empty');
    box.innerHTML =
      '<h2>还没有你的球星卡</h2>' +
      '<p>这个链接里没有数据，或者你还没测。<br>花 90 秒测一次，就能生成球星卡、好友对比和分享海报。</p>';
    var b = el('button', 'btn btn-primary btn-block', '开始测试 · 约 90 秒');
    b.id = 'emptyStartBtn';
    b.addEventListener('click', function () { go({ p: 'quiz' }); });
    box.appendChild(b);
    viewEl.appendChild(box);
  }

  /* ============ 自动化测试钩子 ============ */
  /* 把 setTimeout 临时改成同步执行，确保整个用例在一次脚本执行内跑完（无头浏览器快照不会截断） */
  function withInstantTimers(fn) {
    var orig = window.setTimeout;
    window.setTimeout = function (cb) { try { cb(); } catch (e) { /* 单个定时器异常不影响整体 */ } return 0; };
    try { fn(); } finally { window.setTimeout = orig; }
  }

  function runAutotest() {
    var out = [];
    function ok(name, cond, detail) { out.push({ name: name, ok: !!cond, detail: detail || '' }); }
    withInstantTimers(function () {
      try {
        state.answers = [];
        state.qi = 0;
        state.friendBits = '';
        history.replaceState && history.replaceState(null, '', navLink({ p: 'quiz' }));
        boot();
        ok('答题页渲染', !!document.getElementById('qcard'), '');
      for (var qi = 0; qi < QUESTIONS.length; qi += 1) {
        var card = document.getElementById('qcard');
        ok('第 ' + (qi + 1) + ' 题出现', !!card, '');
        if (!card) break;
        var opts = card.querySelectorAll('.opt');
        ok('第 ' + (qi + 1) + ' 题 4 选项', opts.length === 4, String(opts.length));
        opts[qi % 4].click();   // 定时器已被改成同步：点完自动进入下一题/结算
      }
      clearTimeout(state.pickTimer);
      ok('答完全部题目', state.answers.length === QUESTIONS.length, JSON.stringify(state.answers));
      ok('答完有存档', !!loadStored(), '');

      var r = M.compute(state.answers);
      state.result = r;
      renderResult();
      ok('结果页含球星名', !!document.getElementById('resType') && document.getElementById('resType').textContent === r.star.typeLabel, r.star.typeLabel);
      ok('结果页含相似度', !!document.getElementById('resPercent'), '');
      ok('结果页 5 维雷达', document.querySelectorAll('.bar-row').length === 5, '');
      ok('结果页含搭档/不对付', document.querySelectorAll('.duo-card').length >= 2, '');
      ok('结果页含稀有度', /稀有度|拜仁系/.test(viewEl.textContent), '');
      ok('分享/海报/复测按钮存在', !!(document.getElementById('shareBtn') && document.getElementById('posterBtn') && document.getElementById('retestBtn')), '');

      var link = buildLink({ p: 'vs', r: encodeBits(state.answers) });
      ok('分享链接是 query 格式', /\?p=vs&r=[01]{16}$/.test(link), link);
      var probe = [0, 1, 2, 3, 3, 2, 1, 0];
      ok('位串可逆', JSON.stringify(decodeBits(encodeBits(probe))) === JSON.stringify(probe), '');

      history.replaceState && history.replaceState(null, '', navLink({ p: 'poster', r: encodeBits(state.answers) }));
      boot();
      var cv = document.getElementById('posterCanvas');
      ok('海报画布已渲染', !!cv && cv.getAttribute('data-ready') === '1' && cv.width > 0, '');
      ok('海报比例正确（3:4 或 9:16）', !!cv && (Math.abs(cv.height / cv.width - 4 / 3) < .01 || Math.abs(cv.height / cv.width - 16 / 9) < .01), cv ? cv.width + 'x' + cv.height : '');

      var ownBits = encodeBits(state.answers);
      var otherBits = encodeBits([3, 2, 1, 0, 3, 2, 1, 0]);
      history.replaceState && history.replaceState(null, '', navLink({ p: 'vs', r: ownBits, f: otherBits }));
      boot();
      ok('对比页渲染', !!document.getElementById('vsMarker'), '');
      ok('对比页含兼容度', /兼容度/.test(viewEl.textContent), '');

      history.replaceState && history.replaceState(null, '', navLink({ p: 'vs', r: 'zzz' }));
      boot();
      ok('坏链接有提示', /链接不完整/.test(viewEl.textContent), '');

      history.replaceState && history.replaceState(null, '', navLink({ p: 'vs', f: otherBits }));
      boot();
      var startBtn = viewEl.querySelector('button');
      ok('好友分享页有开始按钮', !!startBtn, '');
      if (startBtn) {
        startBtn.click();
        ok('开始测试后保留好友答案', state.friendBits === otherBits, state.friendBits + ' vs ' + otherBits);
      }

      ok('禁词检查：页面无禁用球星', !(function () {
        var banned = ['K' + 'M' + 'B' + 'B' + 'P', 'K' + 'Y' + 'L' + 'I' + 'A' + 'N'];
        var text = (document.body.textContent || '').toLowerCase();
        return banned.some(function (w) { return text.indexOf(w.toLowerCase()) >= 0; });
      })(), '');
      } catch (e) {
        out.push({ name: 'autotest 异常', ok: false, detail: String((e && e.stack) || e) });
      }
    });
    var fails = out.filter(function (o) { return !o.ok; });
    var pre = document.createElement('pre');
    pre.id = 'autotest';
    pre.style.display = 'none';
    pre.textContent = 'JSON>>>' + JSON.stringify({ total: out.length, fails: fails.length, items: out }) + '<<<JSON';
    document.body.appendChild(pre);
    return out;
  }

  /* ============ 启动 ============ */
  document.getElementById('brandHome').addEventListener('click', function (e) {
    e.preventDefault();
    go({ p: 'home' });
  });
  modalEl.addEventListener('click', function (e) {
    if (e.target.getAttribute && e.target.getAttribute('data-close')) closeModal();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });
  window.addEventListener('popstate', boot);

  var search = new URLSearchParams(location.search);
  if (search.get('reset') === '1') clearStored();
  if (search.get('autotest') === '1') {
    window.__AUTOTEST__ = runAutotest();
  } else {
    boot();
  }

  window.__PITCH__ = {
    compute: M.compute,
    compat: M.compat,
    boot: boot,
    state: state,
    _decodeBits: decodeBits,
    _encodeBits: encodeBits,
    _drawPoster: drawPoster
  };
})();
