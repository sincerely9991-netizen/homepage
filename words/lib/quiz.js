// 出題。越不熟的字出越簡單的題（選意思），越熟的字出越難的題（自己寫、造句）。
import { blank, findWord, norm, tokens } from './text.js?v=261223045207';
import { stage } from './srs.js?v=261223045207';

/** 錯的選項從哪裡來：你存的字，加上素材裡標出來的生字 */
export function poolOf(words, sources) {
  const out = [];
  const seen = new Set();
  const add = (lang, w, sf, zh, pos) => {
    const k = lang + norm(w);
    if (!w || !zh || seen.has(k)) return;
    seen.add(k);
    out.push({ lang, w, sf: sf || w, zh, pos });
  };
  for (const w of words) add(w.lang, w.w, w.sf, w.zh, w.pos);
  for (const s of sources) for (const p of s.parts || []) for (const l of p.s || []) for (const a of l.w || []) add(s.lang, a[1], a[0], a[5], a[4]);
  return out;
}

export function shuffle(a, rnd = Math.random) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

/** 把句子切成最多 7 塊，拿來重組。標點和日文助詞黏在前一塊 */
export function chunks(x, lang) {
  const out = [];
  for (const t of tokens(x, lang)) {
    const s = x.slice(t.a, t.b);
    const glue = !t.word || (lang === 'ja' && /^[\u3041-\u309f]{1,2}$/.test(s));
    if (glue && out.length) out[out.length - 1].b = t.b;
    else out.push({ a: out.length ? t.a : 0, b: t.b });
  }
  while (out.length > 7) {
    let k = 0;
    for (let i = 1; i < out.length - 1; i++) if (out[i + 1].b - out[i].a < out[k + 1].b - out[k].a) k = i;
    out.splice(k, 2, { a: out[k].a, b: out[k + 1].b });
  }
  return out.map((c) => x.slice(c.a, c.b).trim()).filter(Boolean);
}
export const glueBack = (list, lang) => list.join(lang === 'ja' ? '' : ' ');

const MIX = [
  { mean: 3, listen: 2, cloze: 2, tf: 1 },
  { word: 2, listen: 2, cloze: 2, order: 2, fill: 1 },
  { fill: 2, order: 2, toZh: 2, listen: 1, cloze: 1, word: 1 },
  { fill: 2, order: 1, toFx: 2, pattern: 2, make: 1, listen: 1 },
];

/** 這個字能不能出這種題 */
export function able(w, kind, near, smart = false) {
  if (kind === 'toZh' || kind === 'toFx') return smart || !!(w.x && w.xz); // 有 AI 就能出新句子，沒有就用原文那一句
  if (kind === 'pattern') return smart || !!w.x;
  const gap = !!(w.x && blank(w.x, w.sf, w.lang));
  if (kind === 'mean' || kind === 'word') return near.length >= 3;
  if (kind === 'listen' || kind === 'cloze') return near.length >= 3 && gap;
  if (kind === 'tf') return near.length >= 1;
  if (kind === 'order') {
    const n = w.x ? chunks(w.x, w.lang).length : 0;
    return n >= 3 && w.x.length <= (w.lang === 'en' ? 90 : 45);
  }
  return true; // fill、make
}
export const nearOf = (w, pool, rnd = Math.random) =>
  shuffle(pool.filter((p) => p.lang === w.lang && norm(p.w) !== norm(w.w) && norm(p.sf) !== norm(w.sf) && p.zh !== w.zh), rnd).sort(
    (a, b) => (b.pos === w.pos) - (a.pos === w.pos), // 詞性相同的排前面，比較像真的選項
  );

export function make(w, pool, { rnd = Math.random, kind, not, smart = false } = {}) {
  const near = nearOf(w, pool, rnd);
  if (!kind || !able(w, kind, near, smart)) {
    const bag = Object.entries(MIX[stage(w)]).flatMap(([k, n]) => (k !== not && able(w, k, near, smart) ? Array(n).fill(k) : []));
    kind = bag[Math.floor(rnd() * bag.length)] || (near.length >= 3 ? 'mean' : 'fill');
  }
  const q = { kind, w, gap: w.x ? blank(w.x, w.sf, w.lang) : null, answer: w.w };
  if (kind === 'mean') {
    q.answer = w.zh;
    q.opts = shuffle([w.zh, ...near.slice(0, 3).map((p) => p.zh)], rnd);
  }
  if (kind === 'word') q.opts = shuffle([w.w, ...near.slice(0, 3).map((p) => p.w)], rnd);
  if (kind === 'listen' || kind === 'cloze') {
    const away = near.filter((p) => findWord(w.x, p.sf, w.lang) < 0); // 句子裡已經有的字不當選項
    q.answer = w.sf;
    q.opts = shuffle([w.sf, ...(away.length >= 3 ? away : near).slice(0, 3).map((p) => p.sf)], rnd);
  }
  if (kind === 'tf') {
    q.truth = rnd() < 0.5;
    q.shown = q.truth ? w.zh : near[0].zh;
    q.answer = q.truth ? '對' : '不對';
  }
  if (kind === 'order') {
    q.right = chunks(w.x, w.lang);
    do q.opts = shuffle(q.right, rnd);
    while (q.opts.join('|') === q.right.join('|'));
  }
  return q;
}

/** 排一場考試：綜合時先來一輪配對暖身，後面一題一題來 */
export function rounds(list, kind, pool, smart = false) {
  const usable = kind === 'mix' || kind === 'match' ? list : list.filter((w) => able(w, kind, nearOf(w, pool), smart));
  const uniq = [];
  for (const w of usable) if (!uniq.some((u) => u.zh === w.zh)) uniq.push(w); // 意思一樣的不能放在同一輪配對
  if (kind === 'match') {
    const out = [];
    for (let i = 0; i < uniq.length; i += 5) out.push({ kind: 'match', ws: uniq.slice(i, i + 5) });
    const last = out[out.length - 1];
    if (last?.ws.length < 2) out.length > 1 ? out[out.length - 2].ws.push(...out.pop().ws) : out.pop();
    return out;
  }
  if (kind !== 'mix') return usable.map((w) => ({ kind, w }));
  const warm = uniq.length >= 6 ? uniq.slice(0, 4) : [];
  return [...(warm.length ? [{ kind: 'match', ws: warm }] : []), ...usable.filter((w) => !warm.includes(w)).map((w) => ({ kind: 'mix', w }))];
}
