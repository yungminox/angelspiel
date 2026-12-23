/* Three hand-drawn comic texture styles. Classic script, sets window.STYLES.
 * All textures are drawn in a 256x256 unit space and scaled to the requested size.
 * Everything is seeded, and shapes crossing an edge are repeated on the opposite side. */
(function () {
  'use strict';

  const S = 256;
  const TAU = Math.PI * 2;

  // ---------- helpers ----------

  function makeRng(seed) {
    let a = seed >>> 0;
    const next = function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    next.range = (lo, hi) => lo + (hi - lo) * next();
    next.pick = (arr) => arr[Math.floor(next() * arr.length)];
    return next;
  }

  function mix(a, b, t) {
    const pa = parseInt(a.slice(1), 16);
    const pb = parseInt(b.slice(1), 16);
    const ch = (s) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
    return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
  }

  // Runs fn once per tile copy that a shape of radius r around (x, y) can touch.
  function wrap(ctx, x, y, r, fn) {
    for (let oy = -S; oy <= S; oy += S) {
      for (let ox = -S; ox <= S; ox += S) {
        const cx = x + ox;
        const cy = y + oy;
        if (cx + r < 0 || cx - r > S || cy + r < 0 || cy - r > S) continue;
        ctx.save();
        ctx.translate(cx, cy);
        fn(ctx);
        ctx.restore();
      }
    }
  }

  // Evenly spread points on the torus (best candidate), so no clumps catch the eye.
  function scatter(rng, n) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      let best = null;
      let bestD = -1;
      for (let k = 0; k < 14; k++) {
        const p = [rng() * S, rng() * S];
        let d = 1e9;
        for (const q of pts) {
          let dx = Math.abs(p[0] - q[0]);
          let dy = Math.abs(p[1] - q[1]);
          dx = Math.min(dx, S - dx);
          dy = Math.min(dy, S - dy);
          d = Math.min(d, dx * dx + dy * dy);
        }
        if (d > bestD) { bestD = d; best = p; }
      }
      pts.push(best);
    }
    return pts;
  }

  // Smooth periodic noise, 0..1
  function makeField(rng, maxFreq) {
    const waves = [];
    for (let i = 0; i < 6; i++) {
      let fx = 0;
      let fy = 0;
      while (!fx && !fy) {
        fx = Math.round(rng.range(-maxFreq, maxFreq));
        fy = Math.round(rng.range(-maxFreq, maxFreq));
      }
      waves.push([fx, fy, rng() * TAU]);
    }
    return (x, y) => {
      let v = 0;
      for (const w of waves) v += Math.cos(((w[0] * x + w[1] * y) / S) * TAU + w[2]);
      return Math.max(0, Math.min(1, 0.5 + v / 7));
    };
  }

  function blobPoints(rng, rx, ry, n, jitter) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const k = 1 + rng.range(-jitter, jitter);
      pts.push([Math.cos(a) * rx * k, Math.sin(a) * ry * k]);
    }
    return pts;
  }

  // Rounded-rectangle like stone outline
  function stonePoints(rng, rx, ry, jitter) {
    const pts = [];
    const n = 12;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const k = 1 + rng.range(-jitter, jitter);
      pts.push([Math.sign(c) * Math.pow(Math.abs(c), 0.62) * rx * k,
        Math.sign(s) * Math.pow(Math.abs(s), 0.62) * ry * k]);
    }
    return pts;
  }

  function smoothPath(ctx, pts) {
    const n = pts.length;
    ctx.beginPath();
    ctx.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % n];
      ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
    }
    ctx.closePath();
  }

  function polyPath(ctx, pts) {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
  }

  // Brush-pen line: thin at both ends, thickest in the middle. pts is an open polyline.
  function penLine(ctx, pts, width, color) {
    const left = [];
    const right = [];
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p = pts[Math.max(0, i - 1)];
      const q = pts[Math.min(n - 1, i + 1)];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const w = (width / 2) * Math.pow(Math.sin((i / (n - 1)) * Math.PI), 0.7) + 0.12;
      const nx = (-(q[1] - p[1]) / len) * w;
      const ny = ((q[0] - p[0]) / len) * w;
      left.push([pts[i][0] + nx, pts[i][1] + ny]);
      right.push([pts[i][0] - nx, pts[i][1] - ny]);
    }
    ctx.fillStyle = color;
    polyPath(ctx, left.concat(right.reverse()));
    ctx.fill();
  }

  // Quadratic curve sampled as a polyline
  function curve(x0, y0, cx, cy, x1, y1) {
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const u = 1 - t;
      pts.push([u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1]);
    }
    return pts;
  }

  function patches(ctx, rng, n, rMin, rMax, colors, squash) {
    scatter(rng, n).forEach((p, i) => {
      const r = rng.range(rMin, rMax);
      const pts = blobPoints(rng, r, r * (squash || 0.7), 9, 0.22);
      wrap(ctx, p[0], p[1], r * 1.4, (c) => {
        c.fillStyle = colors[i % colors.length];
        smoothPath(c, pts);
        c.fill();
      });
    });
  }

  // Staggered dot screen. pitch must divide 256 into an even count. sizeAt returns 0..1.
  function halftone(ctx, color, pitch, maxR, sizeAt) {
    ctx.fillStyle = color;
    const n = Math.round(S / pitch);
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        if ((i + j) % 2) continue;
        const r = maxR * sizeAt((i % n) * pitch, (j % n) * pitch);
        if (r < 0.35) continue;
        ctx.beginPath();
        ctx.arc(i * pitch, j * pitch, r, 0, TAU);
        ctx.fill();
      }
    }
  }

  // Gouache dab: a bundle of parallel bristle strokes with frayed ends.
  function dab(ctx, rng, x, y, len, width, angle, color, alpha) {
    const n = Math.max(3, Math.round(width / 2.2));
    const step = width / n;
    const lines = [];
    for (let i = 0; i < n; i++) {
      const edge = 1 - Math.pow(Math.abs((i + 0.5) / n - 0.5) * 2, 2) * 0.45;
      lines.push([(-len / 2) * edge + rng.range(-2, 2), (len / 2) * edge * rng.range(0.7, 1.08),
        (i + 0.5) * step - width / 2, rng.range(0.6, 1)]);
    }
    const bend = rng.range(-0.12, 0.12) * len;
    wrap(ctx, x, y, len * 0.7 + width, (c) => {
      c.rotate(angle);
      c.strokeStyle = color;
      c.lineCap = 'round';
      c.lineWidth = step * 1.5;
      for (const l of lines) {
        c.globalAlpha = alpha * l[3];
        c.beginPath();
        c.moveTo(l[0], l[2]);
        c.quadraticCurveTo(0, l[2] + bend, l[1], l[2]);
        c.stroke();
      }
    });
  }

  function dabLayer(ctx, rng, n, colors, o) {
    for (const p of scatter(rng, n)) {
      dab(ctx, rng, p[0], p[1], rng.range(o.len[0], o.len[1]), rng.range(o.width[0], o.width[1]),
        o.angle + rng.range(-o.spread, o.spread), rng.pick(colors), rng.range(o.alpha[0], o.alpha[1]));
    }
  }

  // Full-width wavy line whose ends meet at the tile border
  function grainLine(ctx, y, amp, freq, phase, width, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let x = -4; x <= S + 4; x += 4) {
      const yy = y + amp * Math.sin((x / S) * TAU * freq + phase) +
        amp * 0.5 * Math.sin((x / S) * TAU * (freq + 1) + phase * 2);
      if (x === -4) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }

  function fillAll(ctx, color) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, S, S);
  }

  // Shingle rows: upper rows overlap lower ones, odd rows shifted by half a shingle.
  function shingles(rng, rows, cols, paint) {
    const h = S / rows;
    const w = S / cols;
    const data = [];
    for (let r = 0; r < rows; r++) {
      const row = [];
      for (let c = 0; c < cols; c++) row.push({ t: rng(), a: rng(), b: rng(), c: rng() });
      data.push(row);
    }
    for (let r = rows; r >= -1; r--) {
      const m = (r + rows) % rows;
      for (let c = -1; c <= cols; c++) {
        paint((c + (m % 2 ? 0.5 : 0)) * w, r * h, w, h, data[m][(c + cols) % cols]);
      }
    }
  }

  // Rows of cobbles with varying widths, wrapped horizontally
  function cobbles(rng, rows, perRow, gap) {
    const out = [];
    const h = S / rows;
    for (let r = 0; r < rows; r++) {
      const ws = [];
      for (let i = 0; i < perRow; i++) ws.push(rng.range(0.7, 1.35));
      const sum = ws.reduce((a, b) => a + b, 0);
      let x = rng() * S;
      for (const k of ws) {
        const w = (k / sum) * S;
        out.push({ x: (x + w / 2) % S, y: (r + 0.5) * h, rx: w / 2 - gap, ry: h / 2 - gap, t: rng() });
        x += w;
      }
    }
    return out;
  }

  function planks(rng, n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      out.push({ y: (i * S) / n, h: S / n, t: rng(), joint: ((i * 0.38 + 0.17 + rng() * 0.1) % 1) * S });
    }
    return out;
  }

  // ---------- 1: ink ----------

  const INK = '#22303a';
  const ink = {
    grass(ctx, rng) {
      fillAll(ctx, '#86bf5c');
      patches(ctx, rng, 13, 22, 40, ['#8cc562', '#80b957'], 0.6);
      for (const p of scatter(rng, 34)) {
        const h = rng.range(6, 10);
        const lean = rng.range(-3, 3);
        const blades = rng() < 0.5 ? [-1, 0, 1] : [-0.6, 0.6];
        const w = rng.range(1.3, 2);
        wrap(ctx, p[0], p[1], 14, (c) => {
          for (const b of blades) {
            penLine(c, curve(b * 2, 3, b * 3, -h * 0.5, b * 5 + lean, -h * (b ? 0.75 : 1)), w, '#5f9a47');
          }
        });
      }
    },
    rock(ctx, rng) {
      fillAll(ctx, '#b4b8b2');
      patches(ctx, rng, 14, 22, 40, ['#b8bcb6', '#b0b4ae'], 0.6);
      for (const p of scatter(rng, 20)) {
        const len = rng.range(13, 25);
        const a = rng.range(-0.5, 0.5) + (rng() < 0.3 ? 1.2 : 0);
        const k = rng.range(-6, 6);
        const pts = curve(-len / 2, 0, 0, k, len / 2, rng.range(-3, 3));
        const w = rng.range(1.3, 2.4);
        const hatch = rng() < 0.45;
        wrap(ctx, p[0], p[1], 34, (c) => {
          c.rotate(a);
          penLine(c, pts, w, '#959c9a');
          if (hatch) {
            for (let i = 0; i < 4; i++) {
              const x = -6 + i * 4.5;
              penLine(c, curve(x, 3 + k / 2, x - 2, 7, x - 4, 11 - i + k / 2), 1.1, '#9ea5a2');
            }
          }
        });
      }
    },
    path(ctx, rng) {
      fillAll(ctx, '#cfae7c');
      patches(ctx, rng, 12, 18, 34, ['#d6b685', '#c7a573'], 0.55);
      for (const p of scatter(rng, 26)) {
        const r = rng.range(3, 7);
        const pts = blobPoints(rng, r, r * 0.72, 8, 0.12);
        const col = rng.pick(['#e2d3b4', '#d9c5a0', '#bfb6a4']);
        wrap(ctx, p[0], p[1], 12, (c) => {
          smoothPath(c, pts);
          c.fillStyle = col;
          c.fill();
          c.strokeStyle = '#6d5a45';
          c.lineWidth = 1.2;
          c.stroke();
          penLine(c, curve(-r * 0.9, r * 0.35, 0, r * 1.25, r * 0.95, r * 0.25), 2, '#6d5a45');
        });
      }
      for (const p of scatter(rng, 24)) {
        const l = rng.range(3, 7);
        wrap(ctx, p[0], p[1], 10, (c) => penLine(c, curve(-l, 0, 0, 1.5, l, 0), 1.3, '#a98a5e'));
      }
    },
    wood(ctx, rng) {
      const cols = ['#c08f5c', '#b98654', '#c79865', '#b58250'];
      planks(rng, 4).forEach((p, i) => {
        ctx.fillStyle = cols[i];
        ctx.fillRect(0, p.y, S, p.h);
        for (let g = 0; g < 3; g++) {
          grainLine(ctx, p.y + 14 + g * 18 + rng.range(-3, 3), rng.range(1, 2.4), 1 + (g % 2), rng() * TAU, 1, '#98693f');
        }
        for (let g = 0; g < 6; g++) {
          const l = rng.range(14, 34);
          const y = p.y + rng.range(9, p.h - 9);
          wrap(ctx, (p.joint + rng.range(l + 14, S - l - 14)) % S, y, l + 4, (c) => penLine(c, curve(-l, 0, 0, 1.5, l, 0), 2, '#855835'));
        }
        const kx = (p.joint + 110) % S;
        if (i % 2 === 0) {
          wrap(ctx, kx, p.y + p.h * 0.52, 16, (c) => {
            c.fillStyle = cols[i];
            c.strokeStyle = '#6b4529';
            c.lineWidth = 1.4;
            c.beginPath();
            c.ellipse(0, 0, 11, 6, 0, 0, TAU);
            c.fill();
            c.stroke();
            c.fillStyle = '#6b4529';
            c.beginPath();
            c.ellipse(1, 0, 4, 2.2, 0, 0, TAU);
            c.fill();
          });
        }
        wrap(ctx, p.joint, p.y + p.h / 2, p.h / 2, (c) => {
          c.fillStyle = INK;
          c.fillRect(-1, -p.h / 2, 2, p.h);
          for (const dx of [-8, 8]) {
            for (const dy of [-0.26, 0.26]) {
              c.beginPath();
              c.arc(dx, dy * p.h, 1.8, 0, TAU);
              c.fill();
            }
          }
        });
      });
      for (let i = 0; i <= 4; i++) {
        grainLine(ctx, i * 64, 0.6, 2, (i % 4) * 1.3, 3.2, INK);
      }
    },
    roof(ctx, rng) {
      const cols = ['#4f7f86', '#588a90', '#47757d', '#5d8f93'];
      fillAll(ctx, INK);
      shingles(rng, 4, 6, (x, y, w, h, d) => {
        const b = y + h + 5;
        ctx.beginPath();
        ctx.moveTo(x, y - 4);
        ctx.lineTo(x, b - w * 0.5);
        ctx.quadraticCurveTo(x, b, x + w / 2, b);
        ctx.quadraticCurveTo(x + w, b, x + w, b - w * 0.5);
        ctx.lineTo(x + w, y - 4);
        ctx.closePath();
        ctx.fillStyle = cols[Math.floor(d.t * 4)];
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.8;
        ctx.stroke();
        penLine(ctx, curve(x + 3, b - w * 0.35, x + w * 0.4, b + 1.5, x + w - 3, b - w * 0.35), 3.4, INK);
        const n = d.a < 0.4 ? 3 : 1;
        for (let i = 0; i < n; i++) {
          const hx = x + w * (0.3 + 0.18 * i + d.b * 0.1);
          penLine(ctx, curve(hx, y + 20, hx + 1, y + 28, hx, y + 34 + d.c * 10), 1.5, '#2f5760');
        }
      });
    },
    stone(ctx, rng) {
      fillAll(ctx, '#4b5557');
      const cols = ['#b9b6a8', '#a9aba2', '#c6c0ae', '#9ea4a0'];
      for (const s of cobbles(rng, 5, 5, 2.2)) {
        const pts = stonePoints(rng, s.rx, s.ry, 0.05);
        wrap(ctx, s.x, s.y, s.rx + 6, (c) => {
          smoothPath(c, pts);
          c.fillStyle = cols[Math.floor(s.t * 4)];
          c.fill();
          c.strokeStyle = INK;
          c.lineWidth = 2;
          c.stroke();
          penLine(c, curve(-s.rx * 0.7, s.ry * 0.7, 0, s.ry * 1.15, s.rx * 0.8, s.ry * 0.55), 3, INK);
          if (s.t > 0.55) {
            for (let i = 0; i < 3; i++) {
              const x = s.rx * 0.2 + i * 4;
              penLine(c, curve(x, s.ry * 0.62, x + 2, s.ry * 0.4, x + 4, s.ry * 0.15), 1.3, '#6c7472');
            }
          }
        });
      }
    },
    water(ctx, rng) {
      fillAll(ctx, '#3f9c9c');
      patches(ctx, rng, 9, 26, 46, ['#4aa9a6', '#37908f'], 0.35);
      for (const p of scatter(rng, 20)) {
        const l = rng.range(12, 26);
        const light = rng() < 0.55;
        wrap(ctx, p[0], p[1], l + 6, (c) => {
          const pts = [];
          for (let i = 0; i <= 20; i++) pts.push([-l + (i / 20) * 2 * l, Math.sin((i / 20) * TAU) * 2.6]);
          penLine(c, pts, light ? 3 : 2, light ? '#dff4ea' : '#1f5f68');
        });
      }
    }
  };

  // ---------- 2: pop ----------

  const BLACK = '#0d0b14';
  const pop = {
    grass(ctx, rng) {
      fillAll(ctx, '#4fd03c');
      const f = makeField(rng, 3);
      halftone(ctx, '#38b935', 8, 4.4, (x, y) => 0.25 + 0.75 * f(x, y));
      for (const p of scatter(rng, 15)) {
        const k = rng.range(0.8, 1.15);
        const flip = rng() < 0.5 ? -1 : 1;
        wrap(ctx, p[0], p[1], 16, (c) => {
          c.scale(k * flip, k);
          c.strokeStyle = '#259c30';
          c.lineWidth = 2.8;
          c.lineJoin = c.lineCap = 'round';
          c.beginPath();
          c.moveTo(-8, 3);
          c.lineTo(-6, -5);
          c.lineTo(-2, 2);
          c.lineTo(1, -8);
          c.lineTo(4, 2);
          c.lineTo(8, -4);
          c.stroke();
        });
      }
    },
    rock(ctx, rng) {
      fillAll(ctx, '#a9a2d6');
      const f = makeField(rng, 3);
      halftone(ctx, '#9a93cd', 8, 4.6, (x, y) => Math.max(0, f(x, y) * 1.5 - 0.35));
      for (const p of scatter(rng, 17)) {
        const k = rng.range(0.6, 0.95);
        const a = rng.range(-0.7, 0.7);
        const m = rng.range(-7, 7);
        const branch = rng() < 0.5;
        wrap(ctx, p[0], p[1], 32, (c) => {
          c.rotate(a);
          c.scale(k, k);
          c.strokeStyle = '#867dbd';
          c.lineWidth = 2.8;
          c.lineJoin = 'miter';
          c.lineCap = 'round';
          c.beginPath();
          c.moveTo(-17, 2);
          c.lineTo(-5, m);
          c.lineTo(3, -m * 0.5);
          c.lineTo(17, 3);
          if (branch) {
            c.moveTo(3, -m * 0.5);
            c.lineTo(6, 11);
          }
          c.stroke();
        });
      }
    },
    path(ctx, rng) {
      fillAll(ctx, '#ffc95e');
      const f = makeField(rng, 3);
      halftone(ctx, '#f7a63c', 8, 4.4, (x, y) => 0.1 + 0.9 * f(x, y));
      for (const p of scatter(rng, 20)) {
        const r = rng.range(4.5, 8.5);
        const pts = blobPoints(rng, r, r * 0.78, 6, 0.16);
        const col = rng.pick(['#ffffff', '#ffe9b0', '#e98a4a']);
        wrap(ctx, p[0], p[1], 15, (c) => {
          c.fillStyle = BLACK;
          c.save();
          c.translate(1.6, 1.8);
          polyPath(c, pts);
          c.fill();
          c.restore();
          polyPath(c, pts);
          c.fillStyle = col;
          c.fill();
          c.strokeStyle = BLACK;
          c.lineWidth = 2.2;
          c.lineJoin = 'round';
          c.stroke();
        });
      }
    },
    wood(ctx, rng) {
      const cols = ['#f08a32', '#ffa040', '#e87a2a', '#fb9638'];
      const ps = planks(rng, 4);
      ps.forEach((p, i) => {
        ctx.fillStyle = cols[i];
        ctx.fillRect(0, p.y, S, p.h);
      });
      halftone(ctx, '#c4511c', 8, 4.8, (x, y) => Math.max(0, ((y % 64) / 64 - 0.42) * 1.6));
      ps.forEach((p, i) => {
        for (let g = 0; g < 4; g++) {
          const l = rng.range(18, 42);
          const y = p.y + 12 + g * 12;
          wrap(ctx, (p.joint + rng.range(l + 20, S - l - 20)) % S, y, l + 6, (c) => {
            c.strokeStyle = '#7a2a12';
            c.lineWidth = 3;
            c.lineCap = 'round';
            c.beginPath();
            c.moveTo(-l, 0);
            c.lineTo(l * 0.5, 0);
            c.moveTo(l * 0.5 + 9, 0);
            c.lineTo(l, 0);
            c.stroke();
          });
        }
        ctx.fillStyle = '#ffd07a';
        ctx.fillRect(0, p.y + 3, S, 3.5);
        wrap(ctx, p.joint, p.y + p.h / 2, p.h / 2, (c) => {
          c.fillStyle = BLACK;
          c.fillRect(-2.2, -p.h / 2, 4.4, p.h);
          for (const dx of [-11, 11]) {
            c.beginPath();
            c.arc(dx, 0, 3.4, 0, TAU);
            c.fill();
          }
        });
      });
      ctx.fillStyle = BLACK;
      for (let i = 0; i <= 4; i++) ctx.fillRect(0, i * 64 - 3, S, 6);
    },
    roof(ctx, rng) {
      const cols = ['#f0283c', '#ff3d48', '#e01f3a'];
      fillAll(ctx, BLACK);
      // Tile dots stay on the global screen so they line up across shingles.
      shingles(rng, 4, 4, (x, y, w, h, d) => {
        const b = y + h + 4;
        const chip = 9;
        const shape = [[x, y - 4], [x, b - chip], [x + chip, b], [x + w - chip, b], [x + w, b - chip], [x + w, y - 4]];
        ctx.save();
        polyPath(ctx, shape);
        ctx.fillStyle = cols[Math.floor(d.t * 3)];
        ctx.fill();
        ctx.clip();
        ctx.fillStyle = '#a30c33';
        for (let j = 0; j < 7; j++) {
          for (let i = 0; i <= 8; i++) {
            if ((i + j) % 2) continue;
            ctx.beginPath();
            ctx.arc(x + i * 8, y + 4 + j * 8, 4.6 * (1 - j / 7), 0, TAU);
            ctx.fill();
          }
        }
        ctx.restore();
        polyPath(ctx, shape);
        ctx.strokeStyle = BLACK;
        ctx.lineWidth = 4.5;
        ctx.lineJoin = 'round';
        ctx.stroke();
        if (d.a > 0.45) {
          ctx.strokeStyle = '#ffd0c4';
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x + 10, b - 22);
          ctx.lineTo(x + 10, b - 14);
          ctx.lineTo(x + 15, b - 8);
          ctx.stroke();
        }
      });
    },
    stone(ctx, rng) {
      fillAll(ctx, BLACK);
      const cols = ['#8f86d8', '#b3abee', '#7a70c8', '#d0c9fa'];
      for (const s of cobbles(rng, 4, 4, 2.6)) {
        const pts = stonePoints(rng, s.rx, s.ry, 0.05);
        const col = cols[Math.floor(s.t * 4)];
        wrap(ctx, s.x, s.y, s.rx + 6, (c) => {
          c.save();
          smoothPath(c, pts);
          c.fillStyle = col;
          c.fill();
          c.clip();
          c.fillStyle = '#4a3f9c';
          for (let j = -4; j <= 4; j++) {
            for (let i = -7; i <= 7; i++) {
              if ((i + j) & 1) continue;
              const k = (i * 7) / s.rx * 0.45 + (j * 7) / s.ry * 0.75;
              if (k <= 0.1) continue;
              c.beginPath();
              c.arc(i * 7, j * 7, Math.min(4.2, k * 3.6), 0, TAU);
              c.fill();
            }
          }
          c.restore();
          c.strokeStyle = '#ffffff';
          c.lineWidth = 3.4;
          c.lineCap = 'round';
          c.beginPath();
          c.moveTo(-s.rx * 0.62, -s.ry * 0.2);
          c.quadraticCurveTo(-s.rx * 0.6, -s.ry * 0.6, -s.rx * 0.2, -s.ry * 0.62);
          c.stroke();
        });
      }
    },
    water(ctx, rng) {
      fillAll(ctx, '#00b8f0');
      const f = makeField(rng, 2);
      halftone(ctx, '#0080d8', 8, 5, (x, y) => Math.max(0, f(x, y) * 1.5 - 0.3));
      for (const p of scatter(rng, 11)) {
        const k = rng.range(0.8, 1.2);
        wrap(ctx, p[0], p[1], 40, (c) => {
          c.scale(k, k);
          c.lineCap = c.lineJoin = 'round';
          for (const pass of [[BLACK, 10], ['#ffffff', 5]]) {
            c.strokeStyle = pass[0];
            c.lineWidth = pass[1];
            c.beginPath();
            c.moveTo(-24, 3);
            c.quadraticCurveTo(-16, -9, -8, 2);
            c.quadraticCurveTo(0, -9, 8, 2);
            c.quadraticCurveTo(16, -9, 24, 3);
            c.stroke();
          }
        });
      }
    }
  };

  // ---------- 3: gouache ----------

  const UMBER = '#5b3a26';
  const gouache = {
    grass(ctx, rng) {
      fillAll(ctx, '#a39a4c');
      dabLayer(ctx, rng, 90, ['#98924a', '#aea253', '#a89a48', '#959450'],
        { len: [26, 48], width: [12, 22], angle: -0.5, spread: 0.7, alpha: [0.3, 0.5] });
      dabLayer(ctx, rng, 120, ['#b8aa5a', '#8f8d46', '#b5a052', '#9c9c55'],
        { len: [9, 18], width: [4, 7], angle: -1.35, spread: 0.45, alpha: [0.3, 0.55] });
    },
    rock(ctx, rng) {
      fillAll(ctx, '#b39c86');
      dabLayer(ctx, rng, 80, ['#a99380', '#bda68e', '#b09a8c', '#b8a084'],
        { len: [34, 62], width: [14, 26], angle: 0.35, spread: 0.35, alpha: [0.3, 0.55] });
      dabLayer(ctx, rng, 55, ['#c9b296', '#9c8678', '#a8928a', '#c4aa88'],
        { len: [14, 30], width: [5, 10], angle: 0.35, spread: 0.5, alpha: [0.25, 0.45] });
    },
    path(ctx, rng) {
      fillAll(ctx, '#c79a62');
      dabLayer(ctx, rng, 80, ['#bd8f59', '#d2a66c', '#c69560', '#cfa066'],
        { len: [26, 48], width: [10, 18], angle: 0, spread: 0.35, alpha: [0.35, 0.6] });
      for (const p of scatter(rng, 30)) {
        const r = rng.range(3, 6.5);
        const pts = blobPoints(rng, r, r * 0.7, 8, 0.15);
        const col = rng.pick(['#e0c497', '#b59a80', '#d8b384', '#a98766']);
        wrap(ctx, p[0], p[1], 12, (c) => {
          c.globalAlpha = 0.45;
          c.fillStyle = '#8a5f3a';
          c.beginPath();
          c.ellipse(1, r * 0.4, r * 1.1, r * 0.7, 0, 0, TAU);
          c.fill();
          c.globalAlpha = 0.95;
          c.fillStyle = col;
          smoothPath(c, pts);
          c.fill();
          c.globalAlpha = 0.6;
          c.fillStyle = '#f3dcb0';
          c.beginPath();
          c.ellipse(-r * 0.25, -r * 0.25, r * 0.45, r * 0.22, -0.3, 0, TAU);
          c.fill();
        });
      }
    },
    wood(ctx, rng) {
      const cols = ['#a8703f', '#9a6236', '#b37b48', '#a0683c'];
      const ps = planks(rng, 4);
      ps.forEach((p, i) => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, p.y, S, p.h);
        ctx.clip();
        ctx.fillStyle = cols[i];
        ctx.fillRect(0, p.y, S, p.h);
        for (let k = 0; k < 26; k++) {
          dab(ctx, rng, rng() * S, p.y + rng.range(8, p.h - 8), rng.range(40, 90), rng.range(5, 11),
            rng.range(-0.03, 0.03), mix(cols[i], rng.pick(['#e0a868', '#6e4326', '#c98d52']), 0.45), rng.range(0.3, 0.55));
        }
        for (let k = 0; k < 3; k++) {
          ctx.globalAlpha = 0.3;
          grainLine(ctx, p.y + 16 + k * 16, 2, 1 + (k % 2), rng() * TAU, 1.6, UMBER);
          ctx.globalAlpha = 1;
        }
        ctx.restore();
        dab(ctx, rng, p.joint, p.y + p.h / 2, p.h - 10, 4, Math.PI / 2, UMBER, 0.6);
      });
      for (let i = 0; i < 4; i++) {
        for (let k = 0; k < 7; k++) {
          dab(ctx, rng, k * 37 + rng.range(-6, 6), i * 64, 56, 5, rng.range(-0.02, 0.02), UMBER, 0.5);
          dab(ctx, rng, k * 37 + rng.range(-6, 6), i * 64 + 5.5, 40, 3, 0, '#e2b074', 0.3);
        }
      }
    },
    roof(ctx, rng) {
      const cols = ['#8c5a3c', '#9c6844', '#7d5140', '#a8744a', '#86684a'];
      fillAll(ctx, '#4e3224');
      shingles(rng, 4, 5, (x, y, w, h, d) => {
        const b = y + h + 1 + d.a * 8;
        const col = cols[Math.floor(d.t * 5)];
        const l = x + 1 + d.b;
        const r = x + w - 1 - d.c;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(l, y - 6);
        ctx.lineTo(l + 1, b - 5);
        ctx.quadraticCurveTo(l + 2, b, l + 8, b - d.b * 2);
        ctx.lineTo(r - 8, b - d.c * 3);
        ctx.quadraticCurveTo(r - 1, b, r - 1, b - 6);
        ctx.lineTo(r, y - 6);
        ctx.closePath();
        ctx.fillStyle = col;
        ctx.fill();
        ctx.clip();
        ctx.lineCap = 'round';
        // Vertical brush streaks, seeded per shingle so wrapped copies match.
        const q = makeRng(Math.floor(d.t * 1e6));
        for (let i = 0; i < 9; i++) {
          ctx.globalAlpha = q.range(0.25, 0.5);
          ctx.strokeStyle = mix(col, q.pick(['#dda063', '#5a3826', '#c48a58']), 0.55);
          ctx.lineWidth = q.range(3, 7);
          const sx = l + q() * (r - l);
          ctx.beginPath();
          ctx.moveTo(sx, y + q.range(4, 24));
          ctx.lineTo(sx + q.range(-2, 2), b - q.range(2, 16));
          ctx.stroke();
        }
        const g = ctx.createLinearGradient(0, y, 0, y + 26);
        g.addColorStop(0, 'rgba(58,34,24,0.65)');
        g.addColorStop(1, 'rgba(58,34,24,0)');
        ctx.globalAlpha = 1;
        ctx.fillStyle = g;
        ctx.fillRect(x, y - 6, w, 34);
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = '#e6b27a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(l + 6, b - 4);
        ctx.lineTo(r - 10, b - 5);
        ctx.stroke();
        ctx.restore();
      });
    },
    stone(ctx, rng) {
      fillAll(ctx, '#6d5444');
      dabLayer(ctx, rng, 40, ['#5f4839', '#7a604e'],
        { len: [20, 40], width: [8, 14], angle: 0, spread: 1.5, alpha: [0.3, 0.5] });
      const cols = ['#b59c84', '#a68c7a', '#c4a988', '#98867c', '#bd9a78'];
      for (const s of cobbles(rng, 5, 5, 3)) {
        const pts = stonePoints(rng, s.rx, s.ry, 0.07);
        const col = cols[Math.floor(s.t * 5)];
        const strokes = [];
        for (let i = 0; i < 7; i++) {
          strokes.push([rng.range(-0.8, 0.5) * s.rx, rng.range(-0.8, 0.8) * s.ry, rng.range(10, 22), rng.range(4, 8)]);
        }
        wrap(ctx, s.x, s.y, s.rx + 6, (c) => {
          smoothPath(c, pts);
          c.fillStyle = col;
          c.fill();
          c.clip();
          c.lineCap = 'round';
          for (const k of strokes) {
            c.globalAlpha = 0.4;
            c.strokeStyle = k[1] < 0 ? mix(col, '#f2d3a0', 0.5) : mix(col, '#6a4a3a', 0.45);
            c.lineWidth = k[3];
            c.beginPath();
            c.moveTo(k[0], k[1]);
            c.quadraticCurveTo(k[0] + k[2] / 2, k[1] - 3, k[0] + k[2], k[1]);
            c.stroke();
          }
          c.globalAlpha = 0.5;
          c.strokeStyle = '#6a4a3a';
          c.lineWidth = 5;
          c.beginPath();
          c.moveTo(-s.rx * 0.8, s.ry * 0.85);
          c.quadraticCurveTo(0, s.ry * 1.1, s.rx * 0.9, s.ry * 0.7);
          c.stroke();
        });
      }
    },
    water(ctx, rng) {
      fillAll(ctx, '#4f8583');
      dabLayer(ctx, rng, 75, ['#457876', '#5b9490', '#4c807f', '#679c94'],
        { len: [44, 84], width: [8, 16], angle: 0, spread: 0.08, alpha: [0.35, 0.6] });
      dabLayer(ctx, rng, 26, ['#86b3a4', '#3a6a6c', '#7aa89c'],
        { len: [24, 48], width: [3, 6], angle: 0, spread: 0.06, alpha: [0.45, 0.7] });
      dabLayer(ctx, rng, 16, ['#f0d49a', '#e8c588'],
        { len: [12, 28], width: [3, 4.5], angle: 0, spread: 0.05, alpha: [0.5, 0.75] });
    }
  };

  // ---------- public contract ----------

  const SEEDS = { grass: 11, rock: 23, path: 37, wood: 41, roof: 53, stone: 67, water: 79 };

  function makeDraw(painters, styleSeed) {
    return function draw(kind, size = 256) {
      if (!Object.prototype.hasOwnProperty.call(painters, kind)) {
        throw new Error('Unknown texture kind: ' + kind);
      }
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.scale(size / S, size / S);
      painters[kind](ctx, makeRng(styleSeed * 1000 + SEEDS[kind]));
      return canvas;
    };
  }

  window.STYLES = [
    {
      id: 'ink',
      name: 'Tusche & Fläche',
      tagline: 'Klare Farbflächen und schwungvolle Tuschelinien wie in einem gezeichneten Abenteuercomic.',
      pros: ['Ruhig und gut lesbar', 'Zeitloser Comic-Look', 'Neue Objekte passen leicht dazu'],
      con: 'Große Flächen wirken ohne Details schnell leer.',
      shade: 0,
      steps: 3,
      outline: 1.0,
      colors: {
        ink: INK, skyTop: '#6fb7d6', skyBottom: '#d9eee6', cloud: '#fbfaf2', sun: '#fff0b8',
        hemiSky: '#d8edf2', hemiGround: '#7f9a62',
        pine: ['#2f6b4f', '#3b7d57', '#285c49'], leaf: ['#6fae4a', '#86bf55', '#5a9a48'],
        trunk: '#7a5638', tuft: '#5f9a47', flower: ['#f4f1e4', '#f2c14e', '#d9685a'],
        waterDeep: '#25737c', waterMid: '#3f9c9c', waterShallow: '#86cdbb', foam: '#f2fbf4',
        snow: '#f5f8f6', plaster: '#eee3c8', door: '#b4513c', window: '#ffe19a'
      },
      draw: makeDraw(ink, 1)
    },
    {
      id: 'pop',
      name: 'Pop-Comic',
      tagline: 'Rasterpunkte, fette Konturen und knallige Farben wie frisch aus der Druckerpresse.',
      pros: ['Sofort wiedererkennbar', 'Figuren und Fische stechen heraus', 'Viel Energie und Humor'],
      con: 'Auf Dauer unruhiger und weniger gemütlich.',
      shade: 1,
      steps: 3,
      outline: 1.3,
      colors: {
        ink: BLACK, skyTop: '#1597f2', skyBottom: '#a5ecff', cloud: '#ffffff', sun: '#ffe600',
        hemiSky: '#d6f2ff', hemiGround: '#6fc44a',
        pine: ['#008f5a', '#00a865', '#007a55'], leaf: ['#3ccf3a', '#8be02c', '#16b04a'],
        trunk: '#b4521e', tuft: '#1c8a2c', flower: ['#ff3d8b', '#ffe600', '#ffffff'],
        waterDeep: '#0068cc', waterMid: '#00b8f0', waterShallow: '#6ff0ff', foam: '#ffffff',
        snow: '#ffffff', plaster: '#fff0b0', door: '#f0283c', window: '#ffe93b'
      },
      draw: makeDraw(pop, 2)
    },
    {
      id: 'gouache',
      name: 'Gouache-Bilderbuch',
      tagline: 'Weiche Pinseltupfer in goldenem Spätnachmittagslicht wie in einem alten Bilderbuch.',
      pros: ['Besonders gemütliche Stimmung', 'Warmes Licht und Herbstfarben', 'Wiederholungen fallen kaum auf'],
      con: 'Weniger typisch Comic, Konturen treten zurück.',
      shade: 2,
      steps: 5,
      outline: 0.6,
      colors: {
        ink: UMBER, skyTop: '#8fb0ae', skyBottom: '#f8d9a0', cloud: '#fdebcb', sun: '#ffd27a',
        hemiSky: '#f6e0b8', hemiGround: '#8f7a4a',
        pine: ['#5d7048', '#6d7c4c', '#4f6347'], leaf: ['#d08a3c', '#c4663a', '#d9ab4a'],
        trunk: '#77503a', tuft: '#8f8d46', flower: ['#f3dfb4', '#d9793f', '#b0566a'],
        waterDeep: '#355f63', waterMid: '#4f8583', waterShallow: '#93b9a3', foam: '#f9ecd0',
        snow: '#f9ead2', plaster: '#ecd3a6', door: '#7c4a3a', window: '#ffc766'
      },
      draw: makeDraw(gouache, 3)
    }
  ];
})();
