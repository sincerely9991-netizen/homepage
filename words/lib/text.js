// 文字处理：认语言、断句、切词、读逐字稿。全部在本机完成，不联网。

export const LANGS = {
  en: { name: '英文', tag: 'en-US', levels: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] },
  ja: { name: '日文', tag: 'ja-JP', levels: ['N5', 'N4', 'N3', 'N2', 'N1', '專業'] },
  ko: { name: '韓文', tag: 'ko-KR', levels: ['1級', '2級', '3級', '4級', '5級', '6級'] },
};

/** AI 写的级别五花八门，统一成上面表里的写法；认不出来就留空 */
export function level(lang, raw) {
  const s = String(raw ?? '').toUpperCase();
  if (lang === 'en') return s.match(/[ABC][12]/)?.[0] ?? '';
  if (lang === 'ja') {
    const m = s.match(/N\s*([1-5])/);
    return m ? 'N' + m[1] : /專|专|専|超|N0/.test(s) ? '專業' : '';
  }
  if (lang === 'ko') {
    const m = s.match(/[1-6]/);
    return m ? m[0] + '級' : '';
  }
  return '';
}

/** 级别排第几，越大越难；没有级别是 -1 */
export const rank = (lang, lv) => LANGS[lang]?.levels.indexOf(lv) ?? -1;

export function detectLang(text) {
  const s = String(text).slice(0, 6000);
  const n = (re) => (s.match(re) || []).length;
  const ko = n(/[\uac00-\ud7af]/g);
  const kana = n(/[\u3041-\u30ff]/g);
  const han = n(/[\u4e00-\u9fff]/g);
  const en = n(/[A-Za-z]+/g) * 2;
  const ja = kana ? kana + han : han / 2;
  if (ko >= ja && ko >= en && ko) return 'ko';
  return ja > en ? 'ja' : 'en';
}

const seg = {};
const segmenter = (lang, granularity) =>
  typeof Intl !== 'undefined' && Intl.Segmenter
    ? (seg[lang + granularity] ??= new Intl.Segmenter(lang, { granularity }))
    : null;

const ABBR = /(?:^|[\s(])(?:Mr|Mrs|Ms|Dr|Prof|St|vs|etc|Fig|No|pp?|e\.g|i\.e|cf|al)\.\s*$/;

export function sentences(text, lang) {
  const out = [];
  for (const para of String(text).replace(/\r/g, '').split(/\n+/)) {
    const p = para.replace(/[ \t\u00a0]+/g, ' ').trim();
    if (!p) continue;
    const sg = segmenter(lang, 'sentence');
    const raw = sg ? [...sg.segment(p)].map((s) => s.segment) : p.match(/[^。！？.!?]+[。！？.!?」』”"）)]*\s*/g) || [p];
    let buf = '';
    for (const piece of raw) {
      buf += piece;
      if (lang === 'en' && ABBR.test(buf)) continue;
      if (buf.trim()) out.push(buf.trim());
      buf = '';
    }
    if (buf.trim()) out.push(buf.trim());
  }
  return out;
}

/** 切词：[{ a, b, word }]，word 为假的是空格和标点 */
export function tokens(x, lang) {
  const sg = segmenter(lang, 'word');
  if (sg) return [...sg.segment(x)].map((s) => ({ a: s.index, b: s.index + s.segment.length, word: !!s.isWordLike }));
  const re = /([A-Za-z0-9'’]+|[\u4e00-\u9fff々]+|[\u3041-\u309f]+|[\u30a0-\u30ff]+|[\uac00-\ud7af]+)|([^A-Za-z0-9\u3041-\u30ff\u4e00-\u9fff々\uac00-\ud7af]+)/g;
  return [...x.matchAll(re)].map((m) => ({ a: m.index, b: m.index + m[0].length, word: !!m[1] }));
}

const letter = /[\p{L}\p{N}]/u;
/** 在句子里找一个词。英语要求前后不是字母，免得 art 命中 start */
export function findWord(x, sf, lang) {
  if (!sf) return -1;
  if (lang !== 'en') return x.indexOf(sf);
  const X = x.toLowerCase();
  const s = sf.toLowerCase();
  for (let i = X.indexOf(s); i >= 0; i = X.indexOf(s, i + 1)) {
    if (!(i && letter.test(X[i - 1])) && !(i + s.length < X.length && letter.test(X[i + s.length]))) return i;
  }
  return -1;
}

/** 从候选词里挑出句子中不重叠的几段，排在前面的优先，其次长的优先 */
export function marksIn(x, lang, cands) {
  const got = [];
  const list = cands
    .map((c) => ({ ...c, a: findWord(x, c.sf, lang) }))
    .filter((c) => c.a >= 0)
    .map((c) => ({ ...c, b: c.a + c.sf.length }))
    .sort((p, q) => (p.pri ?? 1) - (q.pri ?? 1) || q.b - q.a - (p.b - p.a));
  for (const c of list) if (!got.some((g) => c.a < g.b && g.a < c.b)) got.push(c);
  return got.sort((p, q) => p.a - q.a);
}

/** 把句子切成一块一块来显示：标过的词是一整块，其余按词切 */
export function pieces(x, lang, marks) {
  const cuts = [...new Set([0, x.length, ...tokens(x, lang).flatMap((t) => [t.a, t.b]), ...marks.flatMap((m) => [m.a, m.b])])].sort((p, q) => p - q);
  const words = tokens(x, lang).filter((t) => t.word);
  const out = [];
  let pos = 0;
  while (pos < x.length) {
    const m = marks.find((k) => k.a === pos);
    const b = m ? m.b : cuts.find((c) => c > pos);
    out.push({ a: pos, b, text: x.slice(pos, b), mark: m || null, word: !!m || words.some((w) => pos >= w.a && b <= w.b) });
    pos = b;
  }
  return out;
}

export const blank = (x, sf, lang) => {
  const i = findWord(x, sf, lang);
  return i < 0 ? null : [x.slice(0, i), x.slice(i + sf.length)];
};

// ── 时间 ──
export function secs(v) {
  if (typeof v === 'number') return v;
  const p = String(v ?? '').trim().split(':').map(Number);
  return p.length && p.every((n) => Number.isFinite(n)) ? p.reduce((s, n) => s * 60 + n, 0) : NaN;
}
export function mmss(t) {
  const s = Math.max(0, Math.floor(t));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0');
}

export function ytId(url) {
  const s = String(url).trim();
  const m = s.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/|live\/|v\/))([\w-]{11})(?![\w-])/i);
  return m ? m[1] : null;
}

const STAMP = /^\s*((?:\d{1,2}:)?\d{1,2}:\d{2})(?:[.,]\d{1,3})?/;
const SPOKEN = /^(?:\s*\d+\s*(?:hours?|minutes?|seconds?|小时|小時|分钟|分鐘|分|秒|時間|시간|분|초)[,，、\s]*)+/i;

/** 读粘贴进来的逐字稿：YouTube 面板复制的、SRT、VTT 都行。返回 [{t,e,x}]，认不出来返回 null */
export function parseTranscript(raw) {
  const lines = String(raw).replace(/\r/g, '').split('\n');
  const out = [];
  const push = (t, e) => out.push({ t, e, x: '' });
  for (const line of lines) {
    const arrow = line.match(/((?:\d+:)?\d{1,2}:\d{2}(?:[.,]\d+)?)\s*-->\s*((?:\d+:)?\d{1,2}:\d{2}(?:[.,]\d+)?)/);
    if (arrow) {
      push(secs(arrow[1].replace(',', '.')), secs(arrow[2].replace(',', '.')));
      continue;
    }
    const m = line.match(STAMP);
    let rest = line;
    if (m) {
      push(secs(m[1]), NaN);
      rest = line.slice(m[0].length);
    }
    rest = rest.replace(SPOKEN, '').replace(/<[^>]+>/g, '').trim();
    if (!out.length || !rest || /^(WEBVTT|Kind:|Language:|NOTE\b)/i.test(rest)) continue;
    if (/^\d+$/.test(rest) && lines.some((l) => l.includes('-->'))) continue; // SRT 的序号行
    const last = out[out.length - 1];
    last.x = (last.x + ' ' + rest).trim();
  }
  const got = out.filter((c) => c.x && !/^[[(（♪][^\])）]*[\])）♪]?$/.test(c.x));
  got.forEach((c, i) => {
    if (!(c.e > c.t)) c.e = got[i + 1] ? got[i + 1].t : c.t + 4;
  });
  return got.length >= 2 ? got : null;
}

/** 没有 AI 时，把零碎的字幕并成句子 */
export function mergeCaptions(caps, lang) {
  const cjk = lang === 'ja';
  const cap = cjk ? 45 : lang === 'ko' ? 60 : 110;
  const punct = caps.filter((c) => /[.!?。！？]/.test(c.x)).length > caps.length / 6;
  const out = [];
  let cur = null;
  for (const c of caps) {
    if (!cur) cur = { ...c };
    else {
      cur.x += (cjk ? '' : ' ') + c.x;
      cur.e = c.e;
    }
    const full = cur.x.length >= cap || cur.e - cur.t >= 12;
    if (full || (punct && /[.!?。！？]["”」』）)]*$/.test(cur.x))) {
      out.push(cur);
      cur = null;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** 整理每句的起止时间：缺的补上，和下一句重叠太多的剪掉 */
export function fixTimes(list) {
  list.forEach((s, i) => {
    const next = list[i + 1];
    if (!(s.e > s.t)) s.e = next && next.t > s.t ? next.t : s.t + Math.max(2, s.x.length * 0.07);
    if (next && next.t > s.t && s.e > next.t + 0.8) s.e = next.t + 0.3;
    if (s.e - s.t < 1) s.e = s.t + 1;
  });
  return list;
}

// ── 判断答案 ──
export const norm = (s) =>
  String(s ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)) // 片假名当平假名看
    .replace(/[’`]/g, "'")
    .replace(/[\s.,!?;:"“”。、！？「」・~〜-]/g, '');

/** 写原形、写句子里的形式、日语写假名，都算对 */
export function sameAnswer(w, typed) {
  const t = norm(typed);
  return !!t && [w.w, w.sf, w.lang === 'ja' ? w.rd : null].some((c) => c && norm(c) === t);
}
