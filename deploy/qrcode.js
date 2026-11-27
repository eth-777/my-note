/* 球场人格 · 极简二维码编码器（无外部依赖，仅 Byte 模式 / 纠错 M / 版本 1~10）
 * 对外的 encode(text) -> { size, modules, version, mask }
 * verify(qr)  结构自检（定位图形、时序线、格式信息）
 * selfDecode(qr) 反向读回（解开掩码、走回数据位、解析 Byte 段），用于自动化验收
 *
 * 结构参考 ISO/IEC 18004 的公开说明；编码流程为标准 BCH + RS 纠错 + 掩码评分。
 */
window.QRCODE = (function () {
  'use strict';

  /* ---- 版本容量表（纠错 M，每版本 [总码字, 数块..., (总,数据)*] 见建表逻辑） ---- */
  /* RS_BLOCKS_M[v] = [[块数, 总码字, 数据码字], ...]（v 从 1 开始） */
  var RS_BLOCKS_M = [
    null,
    [[1, 26, 16]],
    [[1, 44, 28]],
    [[1, 70, 44]],
    [[2, 50, 32]],
    [[2, 67, 43]],
    [[4, 43, 27]],
    [[4, 49, 31]],
    [[2, 60, 38], [2, 61, 39]],
    [[3, 58, 36], [2, 59, 37]],
    [[4, 69, 43], [1, 70, 44]]
  ];

  var ALIGN = [
    null, [], [6, 18], [6, 22], [6, 26], [6, 30],
    [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]
  ];

  /* 格式信息 BCH（纠错位 M=00） */
  var FORMAT_M = [0x5412, 0x5125, 0x5E7C, 0x5B4B, 0x45F9, 0x40CE, 0x4F97, 0x4AA0];

  /* ---- 有限域 ---- */
  var EXP = new Array(512), LOG = new Array(256);
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i += 1) {
      EXP[i] = x; LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11D;
    }
    for (var j = 255; j < 512; j += 1) EXP[j] = EXP[j - 255];
  })();

  function gmul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function polyMul(a, b) {
    var out = new Array(a.length + b.length - 1).fill(0);
    for (var i = 0; i < a.length; i += 1) {
      for (var j = 0; j < b.length; j += 1) out[i + j] ^= gmul(a[i], b[j]);
    }
    return out;
  }

  function rsGenPoly(n) {
    var g = [1];
    for (var i = 0; i < n; i += 1) g = polyMul(g, [1, EXP[i]]);
    return g;
  }

  function rsEcc(data, eccLen) {
    var gen = rsGenPoly(eccLen);
    var rem = data.concat(new Array(eccLen).fill(0));
    for (var i = 0; i < data.length; i += 1) {
      var factor = rem[i];
      if (factor === 0) continue;
      for (var j = 0; j < gen.length; j += 1) rem[i + j] ^= gmul(gen[j], factor);
    }
    return rem.slice(data.length);
  }

  /* ---- 容量 ---- */
  function capacity(version) {
    var cap = 0;
    RS_BLOCKS_M[version].forEach(function (b) { cap += b[2] * b[0]; });
    return cap;
  }

  function totalDataCodewords(version) {
    var cap = 0;
    RS_BLOCKS_M[version].forEach(function (b) { cap += b[1] * b[0]; });
    return cap;
  }

  function pickVersion(bytesLen) {
    var v;
    for (v = 1; v <= 10; v += 1) {
      var need = 4 + 8 + bytesLen * 8; // Byte 模式，版本 1~9 字符计数 8 位；v10 也是 8 位
      if (need <= capacity(v) * 8) return v;
    }
    throw new Error('内容过长，超出本编码器支持的版本 10');
  }

  function utf8Bytes(str) {
    var out = [];
    for (var i = 0; i < str.length; i += 1) {
      var c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) { out.push(0xC0 | (c >> 6), 0x80 | (c & 0x3F)); }
      else if (c >= 0xD800 && c < 0xDC00 && i + 1 < str.length) {
        var c2 = str.charCodeAt(i + 1);
        var cp = 0x10000 + (((c & 0x3FF) << 10) | (c2 & 0x3FF));
        i += 1;
        out.push(0xF0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3F), 0x80 | ((cp >> 6) & 0x3F), 0x80 | (cp & 0x3F));
      } else { out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 0x3F), 0x80 | (c & 0x3F)); }
    }
    return out;
  }

  /* ---- 数据码字 ---- */
  function buildCodewords(text, version) {
    var bytes = utf8Bytes(text);
    var cap = capacity(version);
    var bits = [];
    function put(val, len) {
      for (var i = len - 1; i >= 0; i -= 1) bits.push((val >> i) & 1);
    }
    put(0x4, 4);          // Byte 模式
    put(bytes.length, 8); // 版本 1~10 的 Byte 计数为 8 位
    bytes.forEach(function (b) { put(b, 8); });

    var maxBits = cap * 8;
    var term = Math.min(4, maxBits - bits.length);
    put(0, term);
    while (bits.length % 8 !== 0) bits.push(0);

    var cw = [];
    for (var i = 0; i < bits.length; i += 8) {
      var v = 0;
      for (var j = 0; j < 8; j += 1) v = (v << 1) | bits[i + j];
      cw.push(v);
    }
    var pad = [0xEC, 0x11], k = 0;
    while (cw.length < cap) { cw.push(pad[k % 2]); k += 1; }
    return cw;
  }

  function interleave(cw, version) {
    var blocks = [], off = 0;
    RS_BLOCKS_M[version].forEach(function (b) {
      for (var i = 0; i < b[0]; i += 1) {
        var dataLen = b[2];
        var data = cw.slice(off, off + dataLen);
        off += dataLen;
        var ecc = rsEcc(data, b[1] - b[2]);
        blocks.push({ data: data, ecc: ecc });
      }
    });
    var maxData = Math.max.apply(null, blocks.map(function (b) { return b.data.length; }));
    var maxEcc = Math.max.apply(null, blocks.map(function (b) { return b.ecc.length; }));
    var out = [];
    for (var i = 0; i < maxData; i += 1) blocks.forEach(function (b) { if (i < b.data.length) out.push(b.data[i]); });
    for (var j = 0; j < maxEcc; j += 1) blocks.forEach(function (b) { if (j < b.ecc.length) out.push(b.ecc[j]); });
    return out;
  }

  /* ---- 矩阵 ---- */
  function newMatrix(size) {
    var m = new Array(size);
    for (var r = 0; r < size; r += 1) {
      m[r] = new Array(size);
      for (var c = 0; c < size; c += 1) m[r][c] = null;
    }
    return m;
  }

  function placeFinder(m, size, row, col) {
    for (var r = -1; r <= 7; r += 1) {
      for (var c = -1; c <= 7; c += 1) {
        var rr = row + r, cc = col + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        var dark;
        if ((r >= 0 && r <= 6 && (c === 0 || c === 6)) || (c >= 0 && c <= 6 && (r === 0 || r === 6)) ||
            (r >= 2 && r <= 4 && c >= 2 && c <= 4)) dark = true;
        else dark = false;
        m[rr][cc] = dark;
      }
    }
  }

  function placeAlignment(m, size, cy, cx) {
    for (var r = -2; r <= 2; r += 1) {
      for (var c = -2; c <= 2; c += 1) {
        var dark = Math.max(Math.abs(r), Math.abs(c)) !== 1;
        m[cy + r][cx + c] = dark;
      }
    }
  }

  function baseMatrix(version) {
    var size = version * 4 + 17;
    var m = newMatrix(size);
    placeFinder(m, size, 0, 0);
    placeFinder(m, size, 0, size - 7);
    placeFinder(m, size, size - 7, 0);

    var pos = ALIGN[version];
    pos.forEach(function (py) {
      pos.forEach(function (px) {
        if (m[py][px] !== null) return;
        placeAlignment(m, size, py, px);
      });
    });

    // 时序线：行 6 / 列 6 从第 8 格到 size-9（col8/row8 的格子属于格式区，跳过）
    for (var i = 9; i <= size - 9; i += 1) {
      if (m[6][i] === null) m[6][i] = i % 2 === 0;
      if (m[i][6] === null) m[i][6] = i % 2 === 0;
    }
    m[6][8] = false; // 格式区占位
    m[8][6] = false;

    // 占位：这些位置属于格式信息/暗模块/版本信息，数据不能覆盖
    for (var i = 0; i <= 5; i += 1) m[8][i] = false;
    m[8][7] = false;
    m[8][8] = false;
    for (var i2 = 0; i2 <= 8; i2 += 1) m[i2][8] = false;
    for (var i3 = 0; i3 <= 7; i3 += 1) {
      m[8][size - 1 - i3] = false;
      m[size - 1 - i3][8] = false;
    }
    m[size - 8][8] = true; // dark module

    if (version >= 7) {
      for (var t = 0; t < 6; t += 1) {
        m[size - 11 + t][8] = false;
        m[8][size - 11 + t] = false;
      }
    }
    return m;
  }

  function maskFn(mask) {
    return function (r, c) {
      switch (mask) {
        case 0: return (r + c) % 2 === 0;
        case 1: return r % 2 === 0;
        case 2: return c % 3 === 0;
        case 3: return (r + c) % 3 === 0;
        case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
        case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
        case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
        case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      }
      return false;
    };
  }

  function placeData(m, size, codewords, mask) {
    var fn = maskFn(mask);
    var bitIndex = 0, totalBits = codewords.length * 8;
    var up = true;
    for (var col = size - 1; col > 0; col -= 2) {
      if (col === 6) col -= 1;
      var rows = up ? range(size - 1, 0) : range(0, size - 1);
      for (var ri = 0; ri < rows.length; ri += 1) {
        var row = rows[ri];
        for (var k = 0; k < 2; k += 1) {
          var c = col - k;
          if (m[row][c] !== null) continue;
          var bit = false;
          if (bitIndex < totalBits) bit = ((codewords[bitIndex >> 3] >> (7 - (bitIndex & 7))) & 1) === 1;
          m[row][c] = bit !== fn(row, c);
          bitIndex += 1;
        }
      }
      up = !up;
    }
  }

  function range(a, b) {
    var out = [];
    if (a <= b) for (var i = a; i <= b; i += 1) out.push(i);
    else for (var j = a; j >= b; j -= 1) out.push(j);
    return out;
  }

  function writeFormat(m, size, mask) {
    var bits = FORMAT_M[mask];
    for (var i = 0; i < 15; i += 1) {
      var bit = ((bits >> i) & 1) === 1;
      if (i < 6) m[i][8] = bit;
      else if (i < 8) m[i + 1][8] = bit;
      else m[size - 15 + i][8] = bit;
    }
    for (var j = 0; j < 15; j += 1) {
      var b2 = ((bits >> j) & 1) === 1;
      if (j < 8) m[8][size - 1 - j] = b2;
      else if (j < 9) m[8][15 - j - 1 + 1] = b2;
      else m[8][15 - j - 1] = b2;
    }
    m[size - 8][8] = true;
  }

  function penalty(m, size) {
    var p = 0, r, c, run, dark;
    // 规则 1：连续同色 >= 5
    for (r = 0; r < size; r += 1) {
      run = 1;
      for (c = 1; c < size; c += 1) {
        if (m[r][c] === m[r][c - 1]) { run += 1; if (run === 5) p += 3; else if (run > 5) p += 1; }
        else run = 1;
      }
    }
    for (c = 0; c < size; c += 1) {
      run = 1;
      for (r = 1; r < size; r += 1) {
        if (m[r][c] === m[r - 1][c]) { run += 1; if (run === 5) p += 3; else if (run > 5) p += 1; }
        else run = 1;
      }
    }
    // 规则 2：2x2 同色块
    for (r = 0; r < size - 1; r += 1) {
      for (c = 0; c < size - 1; c += 1) {
        dark = m[r][c];
        if (dark === m[r][c + 1] && dark === m[r + 1][c] && dark === m[r + 1][c + 1]) p += 3;
      }
    }
    // 规则 3：类定位图形的 1:1:3:1:1（含四个方向）
    for (r = 0; r < size; r += 1) {
      for (c = 0; c < size; c += 1) {
        if (c + 10 < size && isPattern(m, r, c, 0, 1)) p += 40;
        if (r + 10 < size && isPattern(m, r, c, 1, 0)) p += 40;
      }
    }
    // 规则 4：暗块比例
    var total = 0;
    for (r = 0; r < size; r += 1) for (c = 0; c < size; c += 1) if (m[r][c]) total += 1;
    var ratio = Math.abs(total / (size * size) * 100 - 50);
    p += Math.floor(ratio / 5) * 10;
    return p;
  }

  function isPattern(m, r, c, dr, dc) {
    var seq = [true, false, true, true, true, false, true, false, false, false, false];
    for (var i = 0; i < seq.length; i += 1) {
      if (m[r + dr * i][c + dc * i] !== seq[i]) return false;
    }
    return true;
  }

  /* ---- 编码 ---- */
  function encode(text, level) {
    level = level || 'M';
    if (level !== 'M') throw new Error('本编码器只实现纠错等级 M');
    var bytes = utf8Bytes(text);
    var version = pickVersion(bytes.length);
    var size = version * 4 + 17;
    var codewords = interleave(buildCodewords(text, version), version);
    var best = null;
    for (var mask = 0; mask < 8; mask += 1) {
      var m = baseMatrix(version);
      placeData(m, size, codewords, mask);
      writeFormat(m, size, mask);
      var p = penalty(m, size);
      if (!best || p < best.penalty) best = { penalty: p, mask: mask, modules: m };
    }
    return { text: text, size: size, modules: best.modules, version: version, mask: best.mask };
  }

  /* ---- 自检：结构 ---- */
  function verify(qr) {
    var m = qr.modules, s = qr.size;
    if (!m || m.length !== s) return false;
    if (s !== qr.version * 4 + 17) return false;
    function finder(r0, c0) {
      for (var r = 0; r < 7; r += 1) {
        for (var c = 0; c < 7; c += 1) {
          var want = (r === 0 || r === 6 || c === 0 || c === 6) ? true : (r >= 2 && r <= 4 && c >= 2 && c <= 4);
          if (m[r0 + r][c0 + c] !== want) return false;
        }
      }
      return true;
    }
    if (!finder(0, 0) || !finder(0, m.length - 7) || !finder(m.length - 7, 0)) return false;
    for (var i = 9; i <= s - 9; i += 1) {
      if (m[6][i] !== (i % 2 === 0)) return false;
      if (m[i][6] !== (i % 2 === 0)) return false;
    }
    if (readFormat(m, s) !== qr.mask) return false;
    return true;
  }

  /* ---- 自检：反解 ---- */
  function readFormat(m, s) {
    var bits = 0;
    for (var i = 0; i < 15; i += 1) {
      var bit;
      if (i < 6) bit = m[i][8];
      else if (i < 8) bit = m[i + 1][8];
      else bit = m[s - 15 + i][8];
      if (bit) bits |= 1 << i;
    }
    var idx = FORMAT_M.indexOf(bits);
    if (idx >= 0) return idx;
    // 容错：找汉明距最小的
    var bestIdx = 0, bestD = 99;
    FORMAT_M.forEach(function (code, k) {
      var d = 0, x = code ^ bits;
      while (x) { d += x & 1; x >>= 1; }
      if (d < bestD) { bestD = d; bestIdx = k; }
    });
    return bestD <= 3 ? bestIdx : -1;
  }

  function selfDecode(qr) {
    var m = qr.modules, s = qr.size;
    var fn = maskFn(qr.mask);
    var base = baseMatrix(qr.version); // 函数区在这份模板里都非 null，数据位为 null
    var bits = [];
    var up = true;
    for (var col = s - 1; col > 0; col -= 2) {
      if (col === 6) col -= 1;
      var rows = up ? range(s - 1, 0) : range(0, s - 1);
      for (var ri = 0; ri < rows.length; ri += 1) {
        var row = rows[ri];
        for (var k = 0; k < 2; k += 1) {
          var c = col - k;
          if (base[row][c] !== null) continue;
          bits.push(m[row][c] !== fn(row, c) ? 1 : 0);
        }
      }
      up = !up;
    }
    // 先还原交织结构：这里只验证位置信息与首段（版本 1~10 均为 Byte 模式）
    var cw = [];
    for (var i = 0; i + 8 <= bits.length; i += 8) {
      var v = 0;
      for (var j = 0; j < 8; j += 1) v = (v << 1) | bits[i + j];
      cw.push(v);
    }
    // 反交织：数据段 = 每块在各自行里交错取 n 个，拼回原始顺序
    var blocks = [];
    RS_BLOCKS_M[qr.version].forEach(function (b) {
      for (var bi = 0; bi < b[0]; bi += 1) blocks.push(b[2]);
    });
    var dataCw = [];
    for (var bi2 = 0; bi2 < blocks.length; bi2 += 1) {
      for (var ci = 0; ci < blocks[bi2]; ci += 1) {
        var pos = ci * blocks.length + bi2;
        if (pos < cw.length) dataCw.push(cw[pos]);
      }
    }
    // 解析 Byte 段
    var bitStream = [];
    dataCw.forEach(function (b) { for (var k2 = 7; k2 >= 0; k2 -= 1) bitStream.push((b >> k2) & 1); });
    function take(n) { var v2 = 0; for (var k3 = 0; k3 < n; k3 += 1) v2 = (v2 << 1) | bitStream.shift(); return v2; }
    var mode = take(4);
    if (mode !== 4) return null;
    var len = take(8);
    var out = [];
    for (var q = 0; q < len; q += 1) out.push(take(8));
    try {
      var str = decodeUtf8(out);
      return str === qr.text ? str : null;
    } catch (e) { return null; }
  }

  function decodeUtf8(bytes) {
    var i = 0, s = '';
    while (i < bytes.length) {
      var b = bytes[i++];
      if (b < 0x80) s += String.fromCharCode(b);
      else if (b < 0xE0) s += String.fromCharCode(((b & 0x1F) << 6) | (bytes[i++] & 0x3F));
      else if (b < 0xF0) s += String.fromCharCode(((b & 0x0F) << 12) | ((bytes[i++] & 0x3F) << 6) | (bytes[i++] & 0x3F));
      else {
        var cp = ((b & 0x07) << 18) | ((bytes[i++] & 0x3F) << 12) | ((bytes[i++] & 0x3F) << 6) | (bytes[i++] & 0x3F);
        cp -= 0x10000;
        s += String.fromCharCode(0xD800 + (cp >> 10), 0xDC00 + (cp & 0x3FF));
      }
    }
    return s;
  }

  function isFunction(version, size, row, col) {
    if (row === 8 || col === 8) return true;                 // 格式信息（整行/整列第 8 行/列除时序外）
    if (row <= 8 && col <= 8) return true;                   // 左上定位
    if (row <= 8 && col >= size - 8) return true;            // 右上
    if (row >= size - 8 && col <= 8) return true;            // 左下
    if (row === 6 || col === 6) return true;                 // 时序线（含两端 size-8）
    if (version >= 7) {
      if (col === 8 && row >= size - 11 && row <= size - 9) return true;
      if (row === 8 && col >= size - 11 && col <= size - 9) return true;
    }
    var pos = ALIGN[version];
    if (pos.length) {
      for (var i = 0; i < pos.length; i += 1) {
        for (var j = 0; j < pos.length; j += 1) {
          var cr = pos[i], cc = pos[j];
          if (row >= cr - 2 && row <= cr + 2 && col >= cc - 2 && col <= cc + 2) {
            if ((cr <= 8 && cc <= 8) || (cr <= 8 && cc >= size - 9) || (cr >= size - 9 && cc <= 8)) continue;
            return true;
          }
        }
      }
    }
    return false;
  }

  /* 把矩阵画到 canvas（返回 canvas） */
  function toCanvas(qr, cell, margin, fg, bg) {
    cell = cell || 6; margin = margin == null ? cell * 2 : margin;
    var size = qr.size * cell + margin * 2;
    var cv = document.createElement('canvas');
    cv.width = size; cv.height = size;
    var g = cv.getContext('2d');
    g.fillStyle = bg || '#ffffff';
    g.fillRect(0, 0, size, size);
    g.fillStyle = fg || '#0b1a12';
    for (var r = 0; r < qr.size; r += 1) {
      for (var c = 0; c < qr.size; c += 1) {
        if (qr.modules[r][c]) g.fillRect(margin + c * cell, margin + r * cell, cell, cell);
      }
    }
    return cv;
  }

  /* 画到已有 canvas 的指定区域 */
  function drawTo(ctx, qr, x, y, w) {
    var cell = w / qr.size;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, w, w);
    ctx.fillStyle = '#0b1a12';
    for (var r = 0; r < qr.size; r += 1) {
      for (var c = 0; c < qr.size; c += 1) {
        if (qr.modules[r][c]) ctx.fillRect(x + c * cell, y + r * cell, Math.ceil(cell), Math.ceil(cell));
      }
    }
  }

  return {
    encode: encode,
    verify: verify,
    selfDecode: selfDecode,
    toCanvas: toCanvas,
    drawTo: drawTo,
    capacity: capacity,
    _internals: {
      baseMatrix: baseMatrix,
      buildCodewords: buildCodewords,
      interleave: interleave,
      placeData: placeData,
      writeFormat: writeFormat,
      maskFn: maskFn
    }
  };
})();
