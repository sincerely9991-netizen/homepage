// 首頁的原創像素風景：大雲、遠山、被風吹動的草原、風車花、飄散的種子。
// 用小格子畫（每格 3px），一秒約 10 格動畫；看不到或設定了「減少動態」就停。

const PX = 3;
const abgr = (h) => {
  const n = parseInt(h.slice(1), 16);
  return ((255 << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
};
const all = (list) => list.map(abgr);

const DAY = {
  sky: all(['#69b9d6', '#82c8de', '#9dd6e5', '#b8e3ea', '#d0eeef', '#e4f7f3', '#f3fcf7']),
  cloud: all(['#ffffff', '#eef8fa', '#d3e9f0', '#b7d9e5']),
  far: all(['#aed6df', '#9ccad5']),
  mid: all(['#86bfc0', '#79b3b5']),
  hill: all(['#8fd2aa', '#bdeac6', '#79bf98']),
  near: all(['#6bbb90', '#97d9ab', '#58a67f']),
  grass: all(['#418c6d', '#52a27c', '#6fbd8e', '#a5e0b0', '#d2f5d0']),
  pole: abgr('#7d6a66'),
  wheel: [all(['#ff9684', '#ffffff']), all(['#5cc9cc', '#ffffff']), all(['#b4a3ea', '#ffffff'])],
  seed: abgr('#ffffff'),
  stars: false,
};
const NIGHT = {
  sky: all(['#0d2635', '#113042', '#163c4e', '#1c4a5b', '#255b69', '#316d76', '#418083']),
  cloud: all(['#6b9ba6', '#4f808d', '#396877', '#2b5665']),
  far: all(['#255360', '#1f4955']),
  mid: all(['#1c454e', '#183c45']),
  hill: all(['#22605a', '#35806f', '#1b4f4b']),
  near: all(['#1a4f4a', '#2c7062', '#153f3d']),
  grass: all(['#0e3431', '#144540', '#1f6054', '#3a8f77', '#63bd9c']),
  pole: abgr('#4a5a60'),
  wheel: [all(['#d57f73', '#a9c4c8']), all(['#48a3a6', '#a9c4c8']), all(['#8f82bf', '#a9c4c8'])],
  seed: abgr('#c9fff2'),
  stars: true,
};

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const dither = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
const rnd = (a, b = 0) => {
  let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const smooth = (x, seed) => {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return rnd(i, seed) * (1 - u) + rnd(i + 1, seed) * u;
};
const ridge = (x, seed) => smooth(x, seed) * 0.6 + smooth(x * 2.3, seed + 1) * 0.28 + smooth(x * 5.1, seed + 2) * 0.12;

/** 一朵積雲：很多顆球疊在一起，左上方打光，分成四個色階 */
function makeCloud(w, h, seed) {
  const balls = [];
  const n = Math.round(w / 2.4);
  for (let i = 0; i < n; i++) {
    const u = rnd(i, seed);
    const hump = Math.sin(Math.PI * Math.min(1, Math.max(0, u))) ** 0.8; // 中間高、兩邊低
    const r = 3 + rnd(i, seed + 1) ** 1.5 * h * 0.23 * (0.5 + hump);
    balls.push([u * (w - r * 2) + r, h - r * 0.55 - rnd(i, seed + 2) * hump * (h - r * 1.7), r]);
  }
  const px = new Int8Array(w * h).fill(-1);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let top = -1;
      let lit = 0;
      for (const [cx, cy, r] of balls) {
        const dx = (x - cx) / r;
        const dy = (y - cy) / r;
        const d = dx * dx + dy * dy;
        if (d >= 1) continue;
        const z = Math.sqrt(1 - d);
        if (z * r - cy * 0.12 > top) {
          top = z * r - cy * 0.12;
          lit = -0.5 * dx - 0.72 * dy + 0.42 * z;
        }
      }
      if (top < 0 && lit === 0) continue;
      const v = lit * 1.15 + 0.62 - (y / h) * 0.42 + (dither(x, y) - 0.5) * 0.2;
      px[y * w + x] = v > 0.78 ? 0 : v > 0.5 ? 1 : v > 0.24 ? 2 : 3;
    }
  return { w, h, px };
}

export function mountScene(box) {
  const back = box.querySelector('.back');
  const front = box.querySelector('.front');
  const night = matchMedia('(prefers-color-scheme: dark)');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let C;
  let W;
  let H;
  let F; // 前景草的高度
  let sky;
  let land;
  let clouds;
  let wheels;
  let seeds;
  let img;
  let fimg;
  let nearY;
  let t = 0;
  let timer;

  function build() {
    const r = box.getBoundingClientRect();
    if (!r.width) return false;
    C = night.matches ? NIGHT : DAY;
    W = Math.ceil(r.width / PX);
    H = Math.ceil(r.height / PX);
    F = 13;
    back.width = W;
    back.height = H;
    front.width = W;
    front.height = F + 6;
    img = back.getContext('2d').createImageData(W, H);
    fimg = front.getContext('2d').createImageData(W, F + 6);
    const horizon = Math.round(H * 0.74);

    sky = new Uint32Array(W * H);
    for (let y = 0; y < H; y++) {
      const v = Math.min(0.999, y / horizon) * (C.sky.length - 1);
      for (let x = 0; x < W; x++) sky[y * W + x] = C.sky[Math.min(C.sky.length - 1, Math.floor(v + dither(x, y)))];
    }
    if (C.stars) for (let i = 0; i < W / 3; i++) sky[Math.floor(rnd(i, 5) * horizon * 0.5) * W + Math.floor(rnd(i, 6) * W)] = C.seed;

    land = new Uint32Array(W * H);
    const layer = (y0, amp, scale, seed, [a, lightTop, shade], tex) => {
      const ys = new Int16Array(W);
      for (let x = 0; x < W; x++) {
        const top = Math.round(y0 - ridge(x / scale + 10, seed) * amp);
        ys[x] = top;
        for (let y = top; y < H; y++) {
          const k = y - top;
          let c = a;
          if (tex) {
            if (k < 1 || (k < 3 && dither(x, y) > 0.55)) c = lightTop;
            else if (rnd(x, y * 7 + seed) < 0.05 + k * 0.004) c = shade;
          } else if (shade !== undefined ? false : k > 3 && dither(x, y) < (k - 3) / 26) c = lightTop; // 遠山往下漸漸變淡
          land[y * W + x] = c;
        }
      }
      return ys;
    };
    layer(horizon + 1, H * 0.3, 34, 11, C.far, false);
    layer(horizon + 3, H * 0.19, 26, 23, C.mid, false);
    const hillY = layer(horizon + 7, H * 0.13, 46, 37, C.hill, true);
    nearY = layer(horizon + 14, H * 0.09, 60, 53, C.near, true);

    const wide = W > 230;
    clouds = [
      { c: makeCloud(wide ? 190 : 108, Math.round(H * 0.5), 3), x: W * (wide ? 0.6 : 0.42), y: horizon - Math.round(H * 0.5) - 4, v: 0.05 },
      { c: makeCloud(wide ? 130 : 74, Math.round(H * 0.33), 8), x: W * (wide ? 0.02 : -0.22), y: horizon - Math.round(H * 0.33) - 9, v: 0.035 },
      // 小雲只在寬螢幕放，手機上會擠到標題
      ...(wide ? [{ c: makeCloud(46, 13, 14), x: W * 0.12, y: Math.round(H * 0.09), v: 0.09 }, { c: makeCloud(34, 10, 21), x: W * 0.8, y: Math.round(H * 0.05), v: 0.08 }] : []),
    ];

    wheels = [];
    const n = Math.max(5, Math.round(W / 26));
    for (let i = 0; i < n; i++) {
      const x = Math.round(((i + 0.2 + rnd(i, 71) * 0.6) / n) * W);
      const close = rnd(i, 72) > 0.55;
      const y = (close ? nearY : hillY)[Math.min(W - 1, x)] + 2;
      wheels.push({ x, y, r: close ? 5 : 3, h: close ? 13 + Math.round(rnd(i, 73) * 8) : 8 + Math.round(rnd(i, 73) * 4), c: C.wheel[i % 3], a: rnd(i, 74) * 6 });
    }
    seeds = Array.from({ length: Math.round(W / 9) }, (_, i) => ({ x: rnd(i, 81) * W, y: rnd(i, 82) * horizon * 1.15, v: 0.35 + rnd(i, 83) * 0.7, p: rnd(i, 84) * 6 }));
    return true;
  }

  // 一陣一陣的風，從左往右掃
  const gust = (x) => Math.max(0, Math.sin(x * 0.045 - t * 0.16) * 0.6 + Math.sin(x * 0.017 - t * 0.09 + 1.7) * 0.6);

  function paint() {
    const buf = new Uint32Array(img.data.buffer);
    buf.set(sky);
    const dot = (x, y, c) => {
      if (x >= 0 && x < W && y >= 0 && y < H) buf[y * W + x] = c;
    };
    for (const { c, x, y, v } of [...clouds].reverse()) {
      const ox = Math.round(((((x + t * v + c.w) % (W + c.w)) + W + c.w) % (W + c.w)) - c.w);
      for (let b = 0; b < c.h; b++) for (let a = 0; a < c.w; a++) if (c.px[b * c.w + a] >= 0) dot(a + ox, b + y, C.cloud[c.px[b * c.w + a]]);
    }
    for (let i = 0; i < land.length; i++) if (land[i]) buf[i] = land[i];
    // 風吹過山坡：亮的一帶往右移
    for (let x = 0; x < W; x++) {
      const g = gust(x);
      for (let y = nearY[x] + 1; y < H; y++) if (g > 0.35 && dither(x, y) < (g - 0.35) * 0.7) buf[y * W + x] = C.near[1];
    }
    for (const w of wheels) {
      for (let k = 0; k < w.h; k++) dot(w.x, w.y - k, C.pole);
      const cy = w.y - w.h;
      const turn = w.a + t * 0.32;
      for (let b = -w.r; b <= w.r; b++)
        for (let a = -w.r; a <= w.r; a++) {
          const d = Math.hypot(a, b);
          if (d > w.r + 0.3) continue;
          const q = (((Math.atan2(b, a) + turn - d * 0.16) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
          if (d < 0.8) dot(w.x + a, cy + b, C.pole);
          else if (q < Math.PI / 3.1) dot(w.x + a, cy + b, w.c[q < Math.PI / 6 ? 0 : 1]);
        }
    }
    blades(buf, W, H, H + 3, 15, 0);
    blades(buf, W, H, H + 6, 14, 40);
    for (const s of seeds) {
      const x = Math.round((s.x + t * s.v * 1.6) % W);
      const y = Math.round(s.y + Math.sin(t * 0.12 + s.p) * 4);
      dot(x, y, C.seed);
      if (s.v > 0.75) dot(x - 1, y + 1, C.seed);
    }
    back.getContext('2d').putImageData(img, 0, 0);

    const f = new Uint32Array(fimg.data.buffer);
    f.fill(0);
    blades(f, W, F + 6, F + 7, 9, 90);
    front.getContext('2d').putImageData(fimg, 0, 0);
  }

  function blades(buf, w, h, ground, tall, seed) {
    for (let x = -4; x < w + 4; x++) {
      const g = gust(x + seed);
      const n = Math.round(tall * (0.5 + rnd(x, seed) * 0.55));
      const lean = Math.sin(t * 0.3 + x * 0.35 + rnd(x, seed + 1) * 3) * 0.8 + g * 4;
      for (let k = 0; k < n; k++) {
        const u = k / n;
        const px = x + Math.round(lean * u * u);
        const y = ground - k;
        if (px < 0 || px >= w || y < 0 || y >= h) continue;
        buf[y * w + px] = C.grass[u > 0.82 ? (g > 0.5 ? 4 : 3) : u > 0.55 ? (g > 0.6 ? 3 : 2) : u > 0.25 ? 1 : 0];
      }
    }
  }

  function tick() {
    clearTimeout(timer);
    if (!box.isConnected) return stop();
    if (!document.hidden) {
      t++;
      paint();
    }
    if (!still.matches) timer = setTimeout(tick, 100);
  }
  const redo = () => build() && tick();
  const ro = new ResizeObserver(redo);
  ro.observe(box);
  night.addEventListener('change', redo);
  function stop() {
    clearTimeout(timer);
    ro.disconnect();
    night.removeEventListener('change', redo);
  }
  return stop;
}
