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

/** 把句子切成一塊一塊來顯示：標過的字是一整塊，其餘按詞切。ruby 是假名的位置，不從中間切開 */
export function pieces(x, lang, marks, ruby = []) {
  const edge = marks.flatMap((m) => [m.a, m.b]);
  const keep = ruby.filter((r) => !edge.some((k) => k > r.a && k < r.b)); // 標記正好切在中間的，就不標假名
  const tk = tokens(x, lang);
  const cuts = [...new Set([0, x.length, ...tk.flatMap((t) => [t.a, t.b]).filter((k) => !keep.some((r) => k > r.a && k < r.b)), ...edge])].sort((p, q) => p - q);
  const words = tk.filter((t) => t.word);
  const out = [];
  let pos = 0;
  while (pos < x.length) {
    const m = marks.find((k) => k.a === pos);
    const b = m ? m.b : cuts.find((c) => c > pos);
    out.push({ a: pos, b, text: x.slice(pos, b), mark: m || null, word: !!m || words.some((w) => w.a < b && w.b > pos), ruby: keep.filter((r) => r.a >= pos && r.b <= b).map((r) => ({ ...r, a: r.a - pos, b: r.b - pos })) });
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
      push(anyTime(m[0]), NaN);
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

/** 時間的各種寫法都轉成秒：1:02:03.5、62:05、00:01:23,400、01:23:450（分:秒:毫秒）、83.4、83.4s */
export function anyTime(v) {
  const p = String(v).trim().replace(/^[[(<]+|[\])>]+$/g, '').replace(/s$/i, '').replace(',', '.').split(':');
  if (!p.every((k) => /^\d+(\.\d+)?$/.test(k)) || p.length > 4) return NaN;
  let ms = 0;
  if (p.length > 2 && /^\d{3}$/.test(p[p.length - 1])) ms = +p.pop() / 1000;
  return p.reduce((t, n) => t * 60 + +n, 0) + ms;
}

const PACE = { en: 0.075, ja: 0.17, ko: 0.14 }; // 一個字母（字）大約講幾秒
const END = /[.!?。！？…]+["”’」』）)\]]*/g;
const MOST = { en: 110, ja: 42, ko: 60 }; // 一行最多幾個字，超過就在逗號的地方換行
/** 把一段段字幕接成一長串，並記下每個字是第幾秒講的 */
function lay(cues, lang) {
  const pace = PACE[lang] || 0.1;
  const glue = lang === 'ja' ? '' : ' ';
  const speed = cues.slice(0, -1).map((c, i) => (cues[i + 1].t - c.t) / (c.x.length || 1)).filter((v) => v > 0).sort((a, b) => a - b);
  const usual = speed[speed.length >> 1] || pace; // 這部影片平常講多快
  let text = '';
  const at = []; // 每個字的時間
  const cut = new Set(); // 這裡停頓很久，或換人說話，一定要斷開
  const seam = []; // 每段字幕接起來的地方
  cues.forEach((c, i) => {
    const turn = /^\s*(>>|[-–—]\s)/.test(c.x);
    const x = c.x.replace(/^\s*(>>|[-–—]\s)\s*/, '').replace(/\s+/g, ' ').trim();
    if (!x) return;
    const next = cues[i + 1]?.t ?? c.t + Math.max(1.2, x.length * Math.min(usual, pace * 1.6)); // 最後一段照平常的語速估
    const long = Math.min(next - c.t, Math.max(1.2, x.length * pace * 1.6)); // 後面有空白時，不把整段空白都算進去
    if (text) {
      if (glue) at.push(at[at.length - 1]); // 中間的空格算前一段的
      text += glue;
      seam.push(text.length);
      const quiet = c.t - (cues[i - 1].t + Math.max(1.2, cues[i - 1].x.length * pace * 1.6));
      if (turn || quiet > 3) cut.add(text.length);
    }
    for (let k = 0; k < x.length; k++) at.push(c.t + (long > 0 && long < Infinity ? (long * k) / x.length : 0));
    text += x;
  });
  return { text, at, cut, seam, glue };
}
/** 每句的結尾：講完就停，不拖到下一句 */
function closeAll(out, lang) {
  out.forEach((q, i) => {
    const self = q.t + Math.max(1, q.x.length * (PACE[lang] || 0.1) * 1.35);
    const next = out[i + 1]?.t ?? Infinity;
    q.t = +q.t.toFixed(2);
    q.e = +Math.max(q.t + 0.8, Math.min(next, Math.max(self, Math.min(next, q.t + 3)))).toFixed(2);
  });
  return out;
}

/** 把字幕（一小段一小段，各有開始時間）排成句子。一句從哪個字開始，就用那個字的時間 */
export function cuesToSentences(cues, lang) {
  const { text, at, cut, seam, glue } = lay(cues, lang);
  const most = MOST[lang] || 90;
  if (!text) return [];
  for (const m of text.matchAll(END)) {
    const z = m.index + m[0].length;
    if (z >= text.length) continue;
    if (glue && text[z] !== ' ') continue; // 3.5、a.m. 這種不是句尾
    if (lang === 'en' && ABBR.test(text.slice(Math.max(0, z - 8), z))) continue;
    cut.add(z + (text[z] === ' ' ? 1 : 0));
  }
  const ends = [...cut, text.length].sort((a, b) => a - b);
  const out = [];
  const add = (a, b) => {
    const x = text.slice(a, b).trim();
    if (x) out.push({ t: at[a], e: 0, x });
  };
  let a = 0;
  for (const b of ends) {
    // 太長就再切：先找逗號，沒有就用字幕本來的接縫
    while (b - a > most || (at[Math.min(b, text.length) - 1] - at[a] > 11 && b - a > 30)) {
      const lim = Math.min(b - 8, a + most);
      const comma = [...text.slice(a + 15, lim).matchAll(/[,;:]\s+|[、，；：]\s*/g)].pop(); // 1,000 和 3:30 不切
      const joint = seam.filter((k) => k > a + 10 && k < lim).pop();
      const k = comma ? a + 15 + comma.index + comma[0].length : joint;
      if (!k) break;
      add(a, k);
      a = k;
    }
    add(a, b);
    a = b;
  }
  return closeAll(out, lang);
}

/** 這些句子是不是沒有標點、好幾句黏在一起（自動字幕常這樣） */
export function bare(list, lang) {
  if (list.reduce((n, s) => n + s.x.length, 0) < (lang === 'en' ? 60 : 25)) return false;
  return list.filter((s) => !/[.!?。！？…,、，;:：♪][\s"'”’」』）)\]]*$/.test(s.x)).length > list.length * 0.4;
}

/** AI 幫忙加好標點、分好行以後，照原本的字幕找出每一行是第幾秒開始的。
 *  AI 亂改字、漏字太多就回傳 null，留著原來的 */
export function recut(cues, lines, lang) {
  const { text, at } = lay(cues, lang);
  const key = (x) => x.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  let S = '';
  const time = [];
  for (let i = 0; i < text.length; i++) {
    const c = key(text[i]);
    if (c) (S += c[0]), time.push(at[i]);
  }
  const out = [];
  let ptr = 0; // 原文對到哪裡了
  let good = 0;
  for (const raw of lines) {
    const x = raw.replace(/\s+/g, ' ').trim();
    const l = key(x);
    if (!l) continue;
    let p = -1;
    for (const k of [16, 9, 5]) {
      const h = l.slice(0, k);
      const q = S.indexOf(h, Math.max(0, ptr - 4));
      if (q >= 0 && q <= ptr + (h.length < 9 ? 12 : 160)) {
        p = q;
        break;
      }
    }
    if (p >= 0) good += l.length;
    else p = Math.min(ptr, S.length - 1);
    const tail = l.slice(-8);
    const z = S.indexOf(tail, Math.max(p, p + l.length - tail.length - 20));
    ptr = Math.min(S.length, z >= 0 && z <= p + l.length + 20 ? z + tail.length : p + l.length);
    out.push({ t: Math.max(time[p], out[out.length - 1]?.t ?? 0), e: 0, x });
  }
  if (!out.length || good < ptr * 0.8 || ptr < S.length * 0.6) return null;
  if (ptr < S.length - 12) out.push(...cuesToSentences(cues, lang).filter((s) => s.t >= time[ptr] - 0.01)); // AI 寫到一半斷掉，後面先用原來的
  return closeAll(out, lang);
}

/** 對時：fix 是 [{ t: 原本幾秒, d: 要加幾秒 }]。一個點就整部平移，兩個點以上中間按比例 */
export function warp(t, fix) {
  if (!fix?.length) return t;
  const k = fix.findIndex((f) => f.t >= t);
  if (k === 0) return Math.max(0, t + fix[0].d);
  if (k < 0) return Math.max(0, t + fix[fix.length - 1].d);
  const [p, q] = [fix[k - 1], fix[k]];
  return Math.max(0, t + p.d + ((q.d - p.d) * (t - p.t)) / (q.t - p.t || 1));
}

const HAN = /[\u4e00-\u9fff\u3400-\u4dbf々〆ヶ]/;
/** 兩句話是不是同一句：回傳 [重疊的比例, 重疊多少]，切法不同也認得出來 */
export function alike(a, b) {
  const g = (x) => {
    const s = norm(x).replace(/[\s\p{P}]/gu, '');
    return new Set(Array.from({ length: Math.max(0, s.length - 2) }, (_, i) => s.slice(i, i + 3)));
  };
  const [p, q] = [g(a), g(b)];
  const n = [...p].filter((k) => q.has(k)).length;
  const small = Math.min(p.size, q.size);
  return small ? [n / small, n] : [+(norm(a) === norm(b)), 1];
}

export const hasHan = (x) => HAN.test(x);
/** 漢字上面的假名：f 是 [[漢字, 假名], …]，照順序找位置，對不上的就不標 */
export function rubyIn(x, f) {
  const out = [];
  let from = 0;
  for (const [base, kana] of Array.isArray(f) ? f : []) {
    if (!base || !kana || !HAN.test(base) || !/^[\u3041-\u309fー]+$/.test(kana)) continue;
    let b = base;
    let r = kana;
    while (b.length > 1 && !HAN.test(b[b.length - 1]) && r.endsWith(b[b.length - 1])) (b = b.slice(0, -1)), (r = r.slice(0, -1)); // 送假名不標
    const a = x.indexOf(b, from);
    if (a < 0 || !r) continue;
    out.push({ a, b: a + b.length, r });
    from = a + b.length;
  }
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
