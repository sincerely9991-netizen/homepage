// 原创像素小怪兽。每个词按自己的拼写算出一只固定的怪兽，同一个词永远是同一只。
// 四个阶段对应记忆程度：0 蛋　1 孵出来　2 长大　3 最终形态
// 画法：先铺色块（只画左半边，右半边镜像），再自动描边、自动打阴影。

const N = 20;

// 三种语言三种属性：英语是火，日语是水，韩语是草。[主色, 暗色, 亮色, 点缀]
const COLORS = {
  en: [
    ['#ff8468', '#d95b43', '#ffe3d8', '#fff4ee'],
    ['#f7a78f', '#d07a66', '#fff0ea', '#2fa79b'],
    ['#ef6f8d', '#bf4a69', '#ffdde4', '#9be8e4'],
  ],
  ja: [
    ['#4fa9f0', '#2b7cc4', '#d3efff', '#d9bcff'],
    ['#5fd0d6', '#2f9fa9', '#e0fbf5', '#ff8fa0'],
    ['#7b86ee', '#515bc4', '#dde0ff', '#7fe3f2'],
  ],
  ko: [
    ['#6cc45a', '#41973a', '#e2f7b8', '#ff8f7a'],
    ['#93cf77', '#66a650', '#effbe2', '#f08fbb'],
    ['#46bd8c', '#268a64', '#cff7de', '#ffa58f'],
  ],
};
const INK = '#1f3b42';

export function hash(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  return (h ^ (h >>> 15)) >>> 0;
}

// 身体：每一行左半边有多宽，从上到下
const BODY = {
  1: [
    [3, 4, 5, 5, 5, 5, 4],
    [2, 3, 4, 5, 6, 6, 5],
    [4, 5, 5, 5, 5, 5, 5],
  ],
  2: [
    [3, 5, 6, 6, 6, 6, 5, 5, 6, 6, 5],
    [4, 5, 5, 5, 5, 4, 5, 6, 6, 6, 5],
    [5, 6, 6, 6, 6, 6, 6, 6, 6, 5, 4],
  ],
  3: [
    [4, 5, 6, 6, 6, 6, 5, 5, 6, 7, 7, 7, 6],
    [4, 5, 6, 6, 6, 5, 4, 5, 6, 6, 7, 7, 6],
    [5, 6, 7, 7, 7, 7, 7, 7, 7, 7, 7, 6, 5],
  ],
};

// 耳朵和角：相对头顶的格子 [离中线几格, 比头顶高几格, 颜色]；1 主色 3 亮色 4 点缀
const EARS = [
  { 1: [[4, 1, 1], [3, 1, 1]], 2: [[5, 1, 1], [4, 1, 1], [5, 2, 1], [5, 0, 1]], 3: [[5, 0, 1], [6, 1, 1], [5, 1, 3], [4, 1, 1], [6, 2, 1], [5, 2, 1], [6, 3, 1]] }, // 猫耳
  { 1: [[2, 1, 1], [2, 2, 1]], 2: [[2, 1, 1], [3, 1, 1], [2, 2, 3], [3, 2, 1], [2, 3, 3], [3, 3, 1], [3, 4, 1]], 3: [[2, 1, 1], [3, 1, 1], [2, 2, 3], [3, 2, 1], [2, 3, 3], [3, 3, 1], [3, 4, 3], [4, 4, 1], [4, 5, 1]] }, // 长耳
  { 1: [[0, 1, 4]], 2: [[0, 1, 4], [0, 2, 4], [1, 1, 4]], 3: [[0, 1, 4], [1, 1, 4], [0, 2, 4], [1, 2, 4], [0, 3, 4], [0, 4, 4]] }, // 独角
  { 1: [[1, 1, 4], [2, 2, 4]], 2: [[1, 1, 1], [2, 2, 1], [3, 3, 4], [2, 3, 4], [3, 2, 4]], 3: [[1, 1, 1], [2, 2, 1], [3, 3, 1], [4, 4, 4], [3, 4, 4], [4, 3, 4], [5, 4, 4], [4, 5, 4]] }, // 触角
  { 1: [[0, 1, 4], [1, 2, 4]], 2: [[0, 1, 1], [1, 2, 4], [2, 3, 4], [2, 2, 4], [3, 3, 4]], 3: [[0, 1, 1], [0, 2, 1], [1, 3, 4], [2, 3, 4], [2, 4, 4], [3, 4, 4], [3, 3, 4], [4, 4, 4]] }, // 小叶
  { 1: [[5, 0, 1], [5, -1, 1]], 2: [[6, 0, 1], [6, -1, 1], [7, -1, 1], [7, -2, 1]], 3: [[6, 0, 1], [7, 0, 1], [7, -1, 3], [8, 0, 1], [8, -1, 1], [8, -2, 1], [7, -2, 1], [8, -3, 1]] }, // 垂耳
  { 1: [[3, 1, 4]], 2: [[3, 1, 4], [4, 1, 4], [4, 2, 4]], 3: [[3, 1, 4], [4, 1, 4], [4, 2, 4], [5, 2, 4], [5, 3, 4], [6, 4, 4]] }, // 双角
  { 1: [[0, 1, 1], [1, 1, 4]], 2: [[0, 1, 1], [1, 1, 4], [0, 2, 4], [2, 1, 1]], 3: [[0, 1, 4], [1, 1, 1], [2, 1, 4], [0, 2, 4], [1, 2, 4], [0, 3, 1], [2, 2, 1]] }, // 火苗头
];

// 翅膀和尾巴，只有最终形态有：[离中线几格, 从肩膀往下几格, 颜色]
const WINGS = [
  [[8, 1, 3], [9, 0, 3], [9, 1, 3], [8, 2, 3], [9, 2, 3], [9, -1, 3], [8, 3, 3]],
  [[8, 0, 4], [9, -1, 4], [8, 1, 4], [9, 0, 4], [9, 1, 4], [9, 3, 4], [8, 2, 4]],
  [[8, 3, 1], [9, 3, 1], [9, 2, 1], [9, 1, 4], [8, 4, 1]],
];

function put(g, c, x, y, v) {
  if (y < 1 || y > N - 2) return;
  for (const k of [N / 2 - 1 - x, N / 2 + x]) if (k >= 1 && k <= N - 2) g[y][k] = v;
}

/** 返回 20×20 的颜色格子 */
export function grid(lang, word, stage, hatching = false) {
  const h = hash(lang + word);
  const bit = (from, n) => Math.floor(h / 2 ** from) % n;
  const pal = (COLORS[lang] || COLORS.en)[bit(0, 3)];
  const g = Array.from({ length: N }, () => Array(N).fill(0));

  if (stage === 0) {
    const w = [2, 3, 4, 5, 5, 6, 6, 6, 6, 5, 4];
    const top = N - 2 - w.length + 1;
    w.forEach((n, i) => {
      for (let x = 0; x < n; x++) put(g, 0, x, top + i, 3);
    });
    const kind = bit(3, 3);
    const spots = [[[1, 3], [4, 5], [0, 7], [3, 9]], [[0, 5], [1, 6], [2, 5], [3, 6], [4, 5], [5, 6]], [[2, 2], [4, 4], [1, 5], [4, 8], [1, 9]]][kind];
    for (const [x, y] of spots) {
      put(g, 0, x, top + y, 1);
      if (kind !== 1) put(g, 0, x + 1 < w[y] ? x + 1 : x, top + y, 1);
    }
    if (hatching) for (const [x, y] of [[N / 2 - 3, 3], [N / 2 - 2, 4], [N / 2 - 1, 3], [N / 2, 4], [N / 2 + 1, 3], [N / 2 + 2, 4]]) g[top + y][x] = 9;
  } else {
    const rows = BODY[stage][bit(3, 3)];
    const top = N - 2 - rows.length; // 留一行给脚
    rows.forEach((n, i) => {
      for (let x = 0; x < n; x++) put(g, 0, x, top + i, 1);
    });
    for (const [x, up, c] of EARS[bit(6, EARS.length)][stage]) put(g, 0, x, top - up, c);
    // 脚
    const foot = stage === 1 ? 2 : 3;
    put(g, 0, foot, N - 2, 1);
    put(g, 0, foot + 1, N - 2, 1);
    // 肚皮
    if (bit(10, 4)) {
      const a = top + Math.floor(rows.length * 0.58);
      for (let y = a; y < top + rows.length; y++) for (let x = 0; x < (y === a ? 2 : 3); x++) put(g, 0, x, y, 3);
    }
    // 手
    if (stage > 1) {
      const y = top + Math.floor(rows.length * 0.62);
      put(g, 0, rows[y - top], y, 1);
      if (stage > 2) put(g, 0, rows[y - top] + (bit(12, 2) ? 0 : 1), y - (bit(12, 2) ? 1 : 0), 1);
    }
    if (stage === 3) for (const [x, dy, c] of WINGS[bit(13, 3)]) put(g, 0, x, top + 5 + dy, c);
    // 脸
    const ey = top + (stage === 1 ? 2 : 3);
    const ex = stage === 1 ? 2 : 3;
    const eye = bit(16, 3);
    if (eye === 0) {
      put(g, 0, ex, ey, 9);
      put(g, 0, ex, ey + 1, 9);
    } else if (eye === 1) {
      put(g, 0, ex, ey, 8);
      put(g, 0, ex, ey + 1, 9);
      put(g, 0, ex - 1, ey, 9);
      put(g, 0, ex - 1, ey + 1, 9);
    } else {
      put(g, 0, ex, ey, 9);
      put(g, 0, ex - 1, ey, 9);
      put(g, 0, ex, ey + 1, 8);
      put(g, 0, ex - 1, ey + 1, 9);
    }
    const my = ey + (stage === 1 ? 2 : 3);
    const mouth = bit(18, 3);
    if (mouth === 0) put(g, 0, 0, my, 9);
    if (mouth === 1) {
      put(g, 0, 1, my - 1, 9);
      put(g, 0, 0, my, 9);
    }
    if (mouth === 2) put(g, 0, 0, my, 4);
    if (bit(20, 3)) put(g, 0, ex + 1, ey + 2, 5); // 脸红
    if (stage > 1 && bit(22, 2)) {
      put(g, 0, 0, top + 1, 4); // 额头的记号
      if (stage > 2) put(g, 0, 0, top, 4);
    }
  }

  // 阴影：右边和下边靠着空格的主色格子变暗
  const out = g.map((r) => [...r]);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const v = g[y][x];
      const open = (a, b) => !g[a]?.[b];
      if (v === 1 && (open(y, x + 1) || (open(y + 1, x) && x > 5))) out[y][x] = 2;
      if (v === 3 && stage === 0 && (open(y, x + 1) || open(y + 1, x))) out[y][x] = 6;
      // 描边
      if (!v && [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([a, b]) => g[y + a]?.[x + b])) out[y][x] = 7;
    }
  const mix = stage === 0 ? '#cfe3e2' : pal[1];
  const map = { 1: pal[0], 2: pal[1], 3: stage === 0 ? '#fafffe' : pal[2], 4: pal[3], 5: '#ff9d9d', 6: mix, 7: INK, 8: '#ffffff', 9: INK };
  return out.map((r) => r.map((v) => map[v] || null));
}

/** 任意像素格子变成 SVG */
export function svgOf(cells, cls = 'mon', label = '') {
  const paths = {};
  cells.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = row[x];
      if (!c) continue;
      let n = 1;
      while (row[x + n] === c) n++;
      (paths[c] ??= []).push(`M${x} ${y}h${n}v1h-${n}z`);
      x += n - 1;
    }
  });
  const W = cells[0].length;
  return `<svg class="${cls}" viewBox="0 0 ${W} ${cells.length}" shape-rendering="crispEdges" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${Object.entries(paths)
    .map(([c, p]) => `<path fill="${c}" d="${p.join('')}"/>`)
    .join('')}</svg>`;
}

const memo = new Map();
export function monster(lang, word, stage, hatching = false) {
  const k = [lang, word, stage, hatching].join('|');
  if (!memo.has(k)) memo.set(k, svgOf(grid(lang, word, stage, hatching)));
  return memo.get(k);
}

/** 用字符画图标：每行一个字符串，# 是有颜色的格子 */
export const icon = (rows) => svgOf(rows.trim().split('\n').map((r) => [...r.trim()].map((c) => (c === '#' ? 'currentColor' : null))), 'ic');
