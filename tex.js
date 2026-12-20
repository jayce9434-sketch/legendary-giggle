// Vorm - procedural low-res textures drawn on canvases (smeared, stretched, a bit wrong on purpose).
(function (V) {
  'use strict';
  const M = V.m;
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  // fill a canvas from a per-pixel function returning [r,g,b,a] in 0..255
  function paint(w, h, fn) {
    const c = cv(w, h), x = c.getContext('2d'), im = x.createImageData(w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const p = fn(i, j), k = (j * w + i) * 4;
      im.data[k] = p[0]; im.data[k + 1] = p[1]; im.data[k + 2] = p[2]; im.data[k + 3] = p.length > 3 ? p[3] : 255;
    }
    x.putImageData(im, 0, 0);
    return c;
  }
  // tileable fractal noise
  function fbm(noise, x, y, per, oct) {
    let s = 0, a = 0.5, f = 1, n = 0;
    for (let o = 0; o < oct; o++) {
      // sample four corners for tiling
      const p = per * f, u = x * f, v = y * f;
      const tx = (u % p) / p, ty = (v % p) / p;
      const n00 = noise(u % p, v % p), n10 = noise((u % p) - p, v % p), n01 = noise(u % p, (v % p) - p), n11 = noise((u % p) - p, (v % p) - p);
      const val = n00 * (1 - tx) * (1 - ty) + n10 * tx * (1 - ty) + n01 * (1 - tx) * ty + n11 * tx * ty;
      s += val * a; n += a; a *= 0.5; f *= 2;
    }
    return s / n;
  }
  const clamp255 = (v) => Math.max(0, Math.min(255, v | 0));

  // make a texture worse, the Kord way: half the pixels across (so it stretches), smeared sideways with
  // rows slipping out of line, grime running down in streaks, dark blots, drained and contrasty colour,
  // a bit of noise, then crushed down to few colour steps
  function ruin(src, o = {}) {
    const w = src.width, h = src.height, sx = o.sx || 2, W2 = Math.max(4, (w / sx) | 0);
    const s = src.getContext('2d').getImageData(0, 0, w, h).data, r = M.rng(o.seed || w * 31 + h * 7);
    const drips = [], blots = [];
    for (let k = 0; k < (o.drips === undefined ? 3 : o.drips); k++) drips.push({ x: (r() * W2) | 0, y0: (r() * h * 0.5) | 0, len: h * (0.35 + r() * 0.65), k: 0.3 + r() * 0.45 });
    for (let k = 0; k < (o.blots === undefined ? 2 : o.blots); k++) blots.push({ x: r() * W2, y: r() * h, rad: 1.5 + r() * w * 0.16, k: 0.25 + r() * 0.35 });
    const sat = o.sat === undefined ? 0.7 : o.sat, con = o.con === undefined ? 1.25 : o.con, tint = o.tint || [1.0, 0.98, 0.84];
    return paint(W2, h, (i, j) => {
      const sh = o.shift === undefined ? 1 : o.shift, shift = Math.round((Math.sin(j * 1.7 + (o.seed || 0)) * 1.4 + (r() < 0.04 ? (r() - 0.5) * 6 : 0)) * sh);
      let R = 0, G = 0, B = 0;
      for (let k = 0; k < sx; k++) { const si = (((i * sx + k + shift) % w) + w) % w, p = (j * w + si) * 4; R += s[p]; G += s[p + 1]; B += s[p + 2]; }
      R /= sx; G /= sx; B /= sx;
      let dark = 1;
      for (const d of drips) if (i === d.x && j >= d.y0 && j < d.y0 + d.len) dark *= 1 - d.k * (1 - (j - d.y0) / d.len);
      for (const b of blots) { const dd = Math.hypot(i - b.x, j - b.y) / b.rad; if (dd < 1) dark *= 1 - b.k * (1 - dd * dd); }
      const l = 0.3 * R + 0.59 * G + 0.11 * B, n = (r() - 0.5) * (o.noise === undefined ? 16 : o.noise);
      return [R, G, B].map((v, k) => clamp255(Math.round(((((l + (v - l) * sat) - 128) * con + 128) * tint[k] * dark + n) / 12) * 12));
    });
  }

  function makeTextures() {
    const n1 = V.makeNoise(11), n2 = V.makeNoise(23), n3 = V.makeNoise(31), r = M.rng(5);
    const T = {};

    // ground: blurry green with dry yellow streaks, smeared vertically
    T.ground = paint(32, 32, (i, j) => {
      const a = fbm(n1, i * 0.25, j * 0.06, 8, 3), b = fbm(n2, i * 0.5, j * 0.5, 16, 2);
      const g = 0.75 + 0.5 * (a - 0.5) + 0.25 * (b - 0.5) + (r() - 0.5) * 0.12;
      return [clamp255(70 * g + 24 * a), clamp255(108 * g), clamp255(40 * g)];
    });
    // bark: grey-brown vertical streaks
    T.bark = paint(16, 64, (i, j) => {
      const a = fbm(n2, i * 0.5, j * 0.05, 8, 3), k = 0.6 + 0.6 * a + (r() - 0.5) * 0.15;
      return [clamp255(98 * k), clamp255(88 * k), clamp255(74 * k)];
    });
    // leaves: dark blotchy green
    T.leaves = paint(32, 32, (i, j) => {
      const a = fbm(n3, i * 0.3, j * 0.3, 9.6, 3), k = 0.55 + 0.8 * a + (r() - 0.5) * 0.25;
      return [clamp255(44 * k), clamp255(78 * k), clamp255(30 * k)];
    });
    // rock: grey noise
    T.rock = paint(32, 32, (i, j) => {
      const a = fbm(n1, i * 0.2, j * 0.2, 6.4, 3), k = 0.7 + 0.6 * (a - 0.5) + (r() - 0.5) * 0.2;
      return [clamp255(150 * k), clamp255(148 * k), clamp255(138 * k)];
    });
    // old wood planks
    T.wood = paint(32, 32, (i, j) => {
      const a = fbm(n2, i * 0.08, j * 0.4, 2.56, 2), plank = (j % 8 === 0) ? 0.55 : 1;
      const k = (0.75 + 0.5 * a + (r() - 0.5) * 0.12) * plank;
      return [clamp255(120 * k), clamp255(96 * k), clamp255(70 * k)];
    });
    // grass tuft: a fan of blades, alpha cut
    {
      const c = cv(32, 32), x = c.getContext('2d');
      x.clearRect(0, 0, 32, 32);
      for (let b = 0; b < 9; b++) {
        const bx = 8 + r() * 16, top = 2 + r() * 12, lean = (r() - 0.5) * 14;
        const g = 0.55 + r() * 0.45;
        x.strokeStyle = `rgb(${(58 + 50 * r()) * g | 0},${(96 + 46 * r()) * g | 0},${(26 + 22 * r()) * g | 0})`;
        x.lineWidth = 1.6 + r() * 1.4;
        x.beginPath(); x.moveTo(bx, 32); x.quadraticCurveTo(bx + lean * 0.3, (32 + top) / 2, bx + lean, top); x.stroke();
      }
      T.tuft = c;
    }
    // clouds: tileable puffy noise, linear filtered later (the smear is the point)
    T.clouds = paint(128, 128, (i, j) => {
      const a = fbm(n3, i / 128 * 6, j / 128 * 6, 6, 5);
      const v = clamp255((a - 0.25) * 2 * 255);
      return [v, v, v];
    });
    // tree line silhouette for the far horizon ring
    {
      const c = cv(256, 64), x = c.getContext('2d');
      x.clearRect(0, 0, 256, 64);
      for (let k = 0; k < 70; k++) {
        const cx = r() * 256, cy = 40 + r() * 16, rad = 7 + r() * 13, g = 0.6 + r() * 0.5;
        x.fillStyle = `rgb(${34 * g | 0},${58 * g | 0},${28 * g | 0})`;
        for (const dx of [-256, 0, 256]) { x.beginPath(); x.arc(cx + dx, cy - rad * 0.4, rad, 0, Math.PI * 2); x.fill(); }
      }
      x.fillStyle = 'rgb(30,52,26)'; x.fillRect(0, 48, 256, 16);
      T.treeline = c;
    }
    // sign board with painted red Russian lettering
    {
      const c = cv(128, 48), x = c.getContext('2d');
      x.drawImage(T.wood, 0, 0, 128, 48);
      x.fillStyle = 'rgba(40,20,10,0.25)'; x.fillRect(0, 0, 128, 48);
      x.save(); x.translate(64, 27); x.rotate(-0.04); x.scale(1.15, 0.92);
      x.font = 'bold 26px Georgia, "Times New Roman", serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = '#8a0f0b'; x.fillText('ВОРМ', 0, 0);
      x.fillStyle = 'rgba(150,20,14,0.7)'; x.fillRect(-26, 9, 3, 9); x.fillRect(14, 10, 2, 12); // drips
      x.restore();
      T.sign = c;
    }
    // ----- doors and the vents
    // an old door: warped planks, a dark knob, water stains, tiny and stretched tall
    T.door = paint(16, 32, (i, j) => {
      const a = fbm(n2, i * 0.15, j * 0.5, 2.4, 2), b = fbm(n3, i * 0.3, j * 0.12, 4.8, 2);
      const seam = (i % 5 === 0) ? 0.6 : 1, panelE = (j === 3 || j === 15 || j === 28 || i === 2 || i === 13) ? 0.72 : 1;
      let k = (0.62 + 0.45 * a + (r() - 0.5) * 0.14) * seam * panelE;
      k *= 1 - 0.45 * M.smooth(0.55, 0.8, b) * (j / 32); // grime climbing up from the floor
      let col = [104 * k, 80 * k, 60 * k];
      if (i >= 12 && i <= 13 && j >= 15 && j <= 16) col = [28, 24, 20]; // knob
      return [clamp255(col[0]), clamp255(col[1]), clamp255(col[2])];
    });
    // the vent door: riveted steel, rust running down
    T.metalDoor = paint(16, 32, (i, j) => {
      const a = fbm(n1, i * 0.2, j * 0.3, 3.2, 3), rust = M.smooth(0.5, 0.75, fbm(n2, i * 0.25, j * 0.08, 4, 2));
      const rivet = (i === 1 || i === 14) && j % 4 === 1 ? 1.35 : 1, bar = (j === 10 || j === 22) ? 0.6 : 1;
      const k = (0.55 + 0.4 * a + (r() - 0.5) * 0.1) * rivet * bar;
      return [clamp255((92 + 60 * rust) * k), clamp255((92 - 10 * rust) * k), clamp255((88 - 40 * rust) * k)];
    });
    // duct walls: corrugated sheet metal, rust streaks, smeared
    T.metal = paint(32, 32, (i, j) => {
      const rib = 0.8 + 0.2 * Math.cos(i / 32 * Math.PI * 2 * 8), a = fbm(n1, i * 0.1, j * 0.25, 3.2, 3);
      const rust = M.smooth(0.45, 0.72, fbm(n3, i * 0.35, j * 0.05, 11.2, 2)), seam = j === 0 || j === 31 ? 0.45 : 1;
      const bolt = (i % 8 === 3) && (j === 2 || j === 29) ? 1.5 : 1, wet = M.smooth(0.55, 0.8, fbm(n2, i * 0.06, j * 0.3, 1.92, 2));
      const k = (0.6 + 0.45 * a + (r() - 0.5) * 0.12) * rib * seam * bolt * (1 - 0.28 * wet);
      return [clamp255((120 + 78 * rust) * k), clamp255((116 - 14 * rust) * k), clamp255((108 - 52 * rust) * k)];
    });
    // floor grate: dark bars over a black gap
    T.grate = paint(16, 16, (i, j) => {
      const bar = i % 4 === 0 || j % 8 === 0, a = fbm(n2, i * 0.3, j * 0.3, 4.8, 2), k = bar ? 0.74 + 0.4 * a : 0.1 + 0.1 * a, rust = a > 0.55 ? 1 : 0;
      return [clamp255((100 + 40 * rust) * k), clamp255((92 - 10 * rust) * k), clamp255((80 - 30 * rust) * k)];
    });
    // ceiling panels
    T.ceil = paint(16, 16, (i, j) => {
      const a = fbm(n3, i * 0.25, j * 0.25, 4, 2), edge = i === 0 || j === 0 ? 0.5 : 1, k = (0.52 + 0.4 * a + (r() - 0.5) * 0.1) * edge, mold = M.smooth(0.6, 0.75, a);
      return [clamp255((96 - 40 * mold) * k), clamp255((92 - 26 * mold) * k), clamp255((84 - 40 * mold) * k)];
    });
    T.lamp = paint(4, 4, (i, j) => [255, 250, 230]);
    // dreidel: four faces side by side (נ ג ה ש), faded paint, low res
    {
      const c = cv(64, 16), x = c.getContext('2d');
      const body = ['#4f6f86', '#7a4a3e', '#5d7a52', '#8a7a46'];
      for (let k = 0; k < 4; k++) {
        x.fillStyle = body[k]; x.fillRect(k * 16, 0, 16, 16);
        x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(k * 16, 12, 16, 4);
        x.fillStyle = '#e9e2cf'; x.font = 'bold 13px "Noto Sans Hebrew", "Arial Hebrew", "David", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(['נ', 'ג', 'ה', 'ש'][k], k * 16 + 8, 8);
      }
      T.dreidel = c;
    }
    // ----- the Poolrooms: small square tiles, slightly off-white, grout gone grey, smeared
    const tr = M.rng(41), missing = new Set(), cracked = new Set();
    for (let k = 0; k < 16; k++) { const t = (tr() * 16) | 0; if (tr() < 0.07) missing.add(t); else if (tr() < 0.22) cracked.add(t); }
    const tiles = (base, grout, dirt, hole) => paint(32, 32, (i, j) => {
      const g = i % 8 === 0 || j % 8 === 0, ti = ((j >> 3) << 2) + (i >> 3), a = fbm(n1, i * 0.2, j * 0.2, 6.4, 3), d = M.smooth(0.45, 0.8, fbm(n3, i * 0.12, j * 0.05, 3.84, 2));
      if (!g && missing.has(ti)) { const k = 0.25 + 0.2 * a; return [clamp255(hole[0] * k), clamp255(hole[1] * k), clamp255(hole[2] * k)]; } // a tile gone: bare dark plaster
      const crack = !g && cracked.has(ti) && Math.abs(((i & 7) - (j & 7) * 0.7) - 1.5 + Math.sin(j) * 0.6) < 0.6 ? 0.35 : 1;
      const k = (g ? 0.7 : 0.9 + 0.1 * a + (r() - 0.5) * 0.05) * (1 - dirt * d) * crack;
      const c = g ? grout : base;
      return [clamp255(c[0] * k), clamp255(c[1] * k), clamp255(c[2] * k)];
    });
    T.ptile = tiles([206, 202, 180], [96, 94, 78], 0.3, [74, 66, 54]);
    T.ppool = tiles([104, 142, 124], [52, 70, 58], 0.3, [34, 44, 34]);
    T.pceil = paint(16, 16, (i, j) => { const e = i === 0 || j === 0 ? 0.7 : 1, a = fbm(n2, i * 0.25, j * 0.25, 4, 2), wet = M.smooth(0.55, 0.72, a); const k = (0.78 + 0.16 * a) * e * (1 - 0.5 * wet); return [clamp255((196 - 50 * wet) * k), clamp255((192 - 40 * wet) * k), clamp255((170 - 60 * wet) * k)]; });
    T.plamp = paint(4, 4, () => [250, 255, 214]);
    // water: murky green, hard to see into
    T.water = paint(32, 32, (i, j) => {
      const a = fbm(n2, i * 0.18, j * 0.18, 5.76, 3), b = fbm(n1, i * 0.3 + 7, j * 0.3, 9.6, 2), line = M.smooth(0.08, 0.0, Math.abs(a - 0.5)) * 0.5, scum = M.smooth(0.62, 0.8, b);
      return [clamp255(52 + 50 * line + 40 * scum), clamp255(86 + 44 * line + 30 * scum), clamp255(64 + 26 * line), 175 + (45 * line + 30 * scum) | 0];
    });
    // everything you walk on and touch gets ruined
    const R = (k, o) => { T[k] = ruin(T[k], Object.assign({ seed: k.length * 13 + k.charCodeAt(0) }, o)); };
    R('ground', { drips: 0, blots: 3, sat: 0.62, con: 1.12, tint: [1.12, 1.1, 0.88] });
    R('bark', { drips: 4, sat: 0.55 });
    R('rock', { drips: 2, blots: 3, sat: 0.5 });
    R('leaves', { drips: 0, blots: 3, sat: 0.62, con: 1.1, tint: [1.05, 1.15, 0.9] });
    R('wood', { drips: 3 });
    R('metal', { drips: 9, blots: 4, sat: 0.62, con: 1.25, tint: [1.06, 0.9, 0.74] });
    R('grate', { drips: 3, blots: 2, sat: 0.62 });
    R('ceil', { drips: 7, blots: 4, sat: 0.58, con: 1.25 });
    R('ptile', { sx: 1, shift: 0.45, noise: 10, drips: 9, blots: 5, sat: 0.65, con: 1.16, tint: [1.02, 1.0, 0.86] });
    R('ppool', { sx: 1, shift: 0.45, noise: 10, drips: 6, blots: 4, sat: 0.7, con: 1.14, tint: [0.96, 1.0, 0.9] });
    R('pceil', { sx: 1, shift: 0.45, noise: 10, drips: 7, blots: 4, sat: 0.6, con: 1.16, tint: [1.0, 0.98, 0.86] });
    R('door', { sx: 1, drips: 4, blots: 2 });
    R('metalDoor', { sx: 1, drips: 5, blots: 2 });
    T.valve = paint(16, 16, (i, j) => { const a = fbm(n3, i * 0.3, j * 0.3, 4.8, 2), k = 0.6 + 0.5 * a; return [clamp255(170 * k), clamp255(34 * k), clamp255(28 * k)]; });
    return T;
  }

  // stretched, extremely low quality, still readable: tiny white text with hard pixel edges
  function lowText(text) {
    const probe = cv(8, 8).getContext('2d');
    probe.font = 'bold 9px Arial, sans-serif';
    const w = Math.max(8, Math.ceil(probe.measureText(text).width) + 2), h = 11;
    const c = cv(w, h), x = c.getContext('2d');
    x.font = 'bold 9px Arial, sans-serif'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
    x.fillText(text, 1, h / 2 + 0.5);
    const im = x.getImageData(0, 0, w, h);
    for (let k = 0; k < im.data.length; k += 4) { const on = im.data[k + 3] > 90; im.data[k] = im.data[k + 1] = im.data[k + 2] = 255; im.data[k + 3] = on ? 255 : 0; }
    x.putImageData(im, 0, 0);
    return c;
  }

  function nameTag(name, color) {
    const c = cv(256, 64), x = c.getContext('2d');
    x.clearRect(0, 0, 256, 64);
    x.font = 'bold 30px Georgia, "Times New Roman", serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 6; x.strokeStyle = 'rgba(0,0,0,0.85)'; x.strokeText(name, 128, 34);
    x.fillStyle = color || '#f2efe4'; x.fillText(name, 128, 34);
    return c;
  }

  V.makeTextures = makeTextures;
  V.nameTag = nameTag;
  V.lowText = lowText;
  V.canvas = cv;
})(globalThis.V || (globalThis.V = {}));
