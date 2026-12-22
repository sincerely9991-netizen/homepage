// 和 Gemini 说话。密钥只从这台设备直接发给 Google，不经过别的服务器。

import { secs } from './text.js?v=261222124309';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';

export class AIError extends Error {
  constructor(code, detail = '') {
    super(code);
    this.code = code;
    this.detail = detail;
  }
}

const SAY = {
  hear: '這裡不能直接聽影片。請用「貼上逐字稿」。',
  deny: '還沒有允許使用 Claude，所以查不了。',
  key: '金鑰不對，或是還沒開通。請到「設定」重新貼上。',
  day: '今天的免費次數用完了。明天會恢復，或是到 Google AI Studio 開通付費。',
  rate: '問得太快了。等一分鐘再按「再試一次」。',
  busy: 'Google 那邊現在很忙。過一會兒再試。',
  slow: 'Google 這次一直沒有回應。再試一次，或改用「貼上逐字稿」，那個最快。',
  net: '連不上網路，或是 Google 的服務在這裡打不開。',
  video: 'Google 讀不了這部影片：可能不是公開的，或是太長。可以改用「貼上逐字稿」。',
  blocked: '這一段被 Google 擋下來了（常見於歌詞）。可以改用「貼上逐字稿」。',
  empty: 'AI 這次沒有給出內容。再試一次。',
  model: '這把金鑰底下沒有能用的模型。請到「設定」重新檢查金鑰。',
};
export const explain = (e) => SAY[e?.code] || '出了點問題，再試一次。' + (e?.message ? `（${e.message}）` : '');

// ── 选模型：名字会一直换，所以每次检查密钥时现查 ──
export function pickModels(list) {
  const got = [];
  for (const m of list) {
    const id = String(m.name || '').replace(/^models\//, '');
    if (!(m.supportedGenerationMethods || []).includes('generateContent')) continue;
    const k = id.match(/^gemini-(?:(\d+(?:\.\d+)?)-)?(flash-lite|flash|hydrogen|helium)(-preview.*|-\d{3})?$/);
    if (k && (k[1] || !/flash/.test(k[2]))) got.push({ id, kind: k[2], v: +(k[1] || 99), pre: /preview/.test(id) });
  }
  got.sort((x, y) => x.pre - y.pre || y.v - x.v || x.id.length - y.id.length);
  const of = (kind, n) => got.filter((m) => m.kind === kind).slice(0, n).map((m) => m.id);
  const [full, lite, he, h] = [of('flash', 2), of('flash-lite', 2), of('helium', 1), of('hydrogen', 1)];
  if (!got.length) return null;
  return {
    big: [...full, ...he, ...lite.slice(0, 1)], // 認圖片、從頭聽影片
    small: [...lite, ...full.slice(0, 1), ...he], // 查單字、翻譯：次數多，用額度比較多的
    read: [...he, ...lite.slice(0, 1), ...h, ...full.slice(0, 1)], // 讀影片的逐字稿：新的模型排前面
    at: Date.now(),
  };
}

export async function check(key) {
  let r;
  try {
    r = await fetch(`${BASE}/models?pageSize=200`, { headers: { 'x-goog-api-key': key } });
  } catch {
    throw new AIError('net');
  }
  if (!r.ok) throw new AIError(r.status === 429 ? 'rate' : r.status >= 500 ? 'busy' : 'key', `HTTP ${r.status}`);
  const models = pickModels((await r.json()).models || []);
  if (!models) throw new AIError('model');
  return models;
}

// ── 边收边拆：不管 AI 是一行一个，还是包成数组，都能一个一个取出来 ──
export function objectScanner(onObject) {
  let buf = '';
  let start = -1;
  let depth = 0;
  let str = false;
  let slash = false;
  let i = 0;
  return (chunk) => {
    buf += chunk;
    for (; i < buf.length; i++) {
      const c = buf[i];
      if (str) {
        if (slash) slash = false;
        else if (c === '\\') slash = true;
        else if (c === '"') str = false;
      } else if (c === '"') str = depth > 0;
      else if (c === '{') {
        if (!depth++) start = i;
      } else if (c === '}' && depth && !--depth) {
        try {
          const o = JSON.parse(buf.slice(start, i + 1));
          const inner = Object.values(o).find((v) => Array.isArray(v) && v[0] && typeof v[0] === 'object' && !Array.isArray(v[0]));
          inner ? inner.forEach(onObject) : onObject(o);
        } catch {
          /* 坏掉的一条跳过 */
        }
        buf = buf.slice(i + 1);
        i = -1;
        start = -1;
      }
    }
  };
}

function reason(status, body) {
  const text = JSON.stringify(body || {});
  if (/API_KEY_INVALID|API key not valid|API key expired/i.test(text)) return 'key';
  if (status === 401) return 'key';
  if (status === 429) return /PerDay/i.test(text) ? 'day' : 'rate';
  if (status === 403) return /video|file|youtube/i.test(text) ? 'video' : 'key';
  if (status === 404) return 'model';
  return status >= 500 ? 'busy' : 'bad';
}

// ── 在 Claude 裡打開的試玩版：用自己的 Claude 帳號，不用金鑰 ──
let claude = null;
export async function findClaude() {
  try {
    claude = (await window.claude?.use?.('sample')) ?? null;
  } catch {
    claude = null;
  }
  return !!claude;
}
export const trial = () => !!window.claude; // 是不是在 Claude 裡打開的試玩版
export const ready = (set) => !!(set.key || claude); // 有沒有 AI 可以用
export const hears = (set) => !!set.key; // 能不能直接聽 YouTube
export const keys = (set) => ({ key: set.key, models: set.models });

async function viaClaude(parts, onObject) {
  if (parts.some((p) => p.fileData)) throw new AIError('hear');
  const pic = parts.find((p) => p.inlineData)?.inlineData;
  const images = pic && [new Blob([Uint8Array.from(atob(pic.data), (c) => c.charCodeAt(0))], { type: pic.mimeType })];
  let n = 0;
  const feed = objectScanner((o) => (n++, onObject(o)));
  try {
    const r = await claude(parts.map((p) => p.text || '').join('\n'), { effort: 'low', onText: ({ delta }) => feed(delta), ...(images ? { images } : {}) });
    return { n, cut: r.truncated };
  } catch (e) {
    throw new AIError({ rate_limited: 'rate', not_granted: 'deny', sampling_disabled: 'deny', refused: 'blocked', empty_completion: 'empty' }[e?.code] || 'busy', e?.code || '');
  }
}

const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** 問一次。太久沒動靜就放棄，讓外面換方法，不會一直轉 */
async function once({ key, model, parts, config, feed, patience }) {
  const ctl = new AbortController();
  const born = Date.now();
  let timer;
  const kick = (ms) => (clearTimeout(timer), (timer = setTimeout(() => ctl.abort(), ms)));
  kick(patience);
  const out = { n: 0, stop: '' };
  try {
    const r = await fetch(`${BASE}/models/${model}:streamGenerateContent?alt=sse`, {
      method: 'POST',
      signal: ctl.signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: config }),
    });
    if (!r.ok) {
      const body = await r.json().catch(() => null);
      const wait = JSON.stringify(body || {}).match(/"retryDelay":"(\d+)/);
      return { code: reason(r.status, body), said: `${model}：${r.status} ${String(body?.error?.message || '').slice(0, 220)}`, retry: wait ? Math.min(90, +wait[1] + 2) : 0 };
    }
    const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
    let buf = '';
    const line = (l) => {
      if (!l.startsWith('data:')) return;
      let d;
      try {
        d = JSON.parse(l.slice(5));
      } catch {
        return;
      }
      if (d.promptFeedback?.blockReason) out.stop = d.promptFeedback.blockReason;
      const c = d.candidates?.[0];
      if (c?.finishReason) out.stop = c.finishReason;
      for (const p of c?.content?.parts || [])
        if (p.text && !p.thought) {
          feed(p.text);
          out.any = true;
        }
    };
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      kick(out.any ? 25000 : patience);
      buf += value;
      const ls = buf.split(/\r?\n/);
      buf = ls.pop();
      ls.forEach(line);
    }
    line(buf);
  } catch {
    if (out.any) return { ok: true, cut: true }; // 寫到一半斷掉：先留著寫好的
    return Date.now() - born > 15000 ? { code: 'slow', said: `${model}：${Math.round((Date.now() - born) / 1000)} 秒沒有回應` } : { code: 'net' };
  } finally {
    clearTimeout(timer);
  }
  if (!out.any && /SAFETY|RECITATION|PROHIBITED|BLOCKLIST|OTHER/.test(out.stop)) return { code: 'blocked', said: `${model}：${out.stop}` };
  return { ok: true, cut: !!out.stop && out.stop !== 'STOP' };
}

/** 照順序試每一種問法，前一種不行就換下一種，並記下每次為什麼不行。
 *  plans：[{ model, parts, how, note, low, patience, must }]；must 表示一句都沒拿到也算失敗 */
async function ask({ key, models, parts, onObject, onText, plans, patience = 30000, onTry, got, keep }) {
  if (!key && claude) return viaClaude(parts, onObject);
  if (!key) throw new AIError('key');
  plans ??= (models || []).map((model) => ({ model, parts }));
  if (!plans.length) throw new AIError('model');
  const log = [];
  let retry = 0;
  for (const plan of plans) {
    if (plan.note) onTry?.(plan.note, log);
    let extras = true; // 先帶上「少想一點、畫面用低清」這些選項，不認得就拿掉再試
    for (let turn = 0; turn < 3; turn++) {
      const num = plan.model.match(/gemini-(\d+(?:\.\d+)?)/);
      const config = { temperature: 0.2, maxOutputTokens: 32768 };
      if (extras) {
        config.thinkingConfig = !num || +num[1] >= 3 ? { thinkingLevel: 'low' } : { thinkingBudget: 0 };
        if (plan.low) config.mediaResolution = 'MEDIA_RESOLUTION_LOW';
      }
      const feed = onText || objectScanner(onObject);
      const born = Date.now();
      let r = await once({ key, model: plan.model, parts: plan.parts, config, feed, patience: plan.patience || patience });
      if (r.ok && plan.must && !r.cut && !got()) r = { code: 'none', said: '沒有給逐字稿' };
      if (r.ok) return { ...r, plan, log };
      log.push({ how: plan.how || '', model: plan.model, code: r.code, s: Math.round((Date.now() - born) / 1000), said: r.said || '' });
      if (r.code === 'key' || r.code === 'net') throw Object.assign(new AIError(r.code, r.said), { log });
      retry = r.retry || retry;
      if (r.code === 'rate' && keep && plan.id === keep) throw Object.assign(new AIError('rate', r.said), { log, retry }); // 好用的方法只是太快了：等一下再用它
      if (r.code === 'bad' && extras) {
        extras = false;
        continue;
      }
      if (r.code === 'busy' && turn < 1) {
        await wait(1500);
        continue;
      }
      break;
    }
  }
  const last = log[log.length - 1];
  const code = log.some((l) => l.code === 'rate') && last.code !== 'day' ? 'rate' : last.code;
  throw Object.assign(new AIError(code === 'bad' || code === 'none' ? (plans[0].note ? 'video' : 'empty') : code, last.said), { log, retry });
}

/** 把「12:34 句子」一行一行拆出來 */
export function lineScanner(onLine) {
  let buf = '';
  return (text) => {
    buf += text;
    const ls = buf.split('\n');
    buf = ls.pop();
    // 最後一行還沒寫完，先留著；真的寫完時 AI 會多給一個換行，沒給的話由外面補
    for (const l of ls) {
      const m = l.match(/^[\s\-*[(]*((?:\d{1,2}:)?\d{1,3}:\d{2})(?:[.,]\d+)?[\])]?\s*[-–:|]?\s*(\S.*)$/);
      if (m) onLine(secs(m[1]), m[2].trim());
    }
  };
}

// ── 提示词 ──
const WORDS = (min) => `"w" lists the words or set phrases in the sentence that a learner would want to look up (at most 6, [] if none), each as an array of 6 strings:
["surface","base","reading","level","pos","meaning"]
- surface: copied exactly from the sentence, including inflection.
- base: dictionary form.
- reading: English → IPA without slashes; Japanese → hiragana of the base form; Korean → Revised Romanization of the base form.
- level: your best estimate. English → CEFR A1 A2 B1 B2 C1 C2; Japanese → JLPT N5 N4 N3 N2 N1, or 專業 for technical words beyond N1; Korean → TOPIK 1級 to 6級.
- Only include words at or above: English ${min.en}, Japanese ${min.ja}, Korean ${min.ko}.
- pos: one of 名 動 形 副 片語 其他.
- meaning: the meaning in THIS sentence, in Traditional Chinese (Taiwan wording), at most 14 characters.`;

const RULES = `Output JSON Lines: one JSON object per line, in order. No code fence, no commentary, no blank object.
"zh" is a natural Traditional Chinese (Taiwan wording) translation of the sentence.`;

const clock = (t) => {
  const s = Math.floor(t);
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
};

/** 影片的逐字稿，一句一行。先只給 AI 看影片的「逐字稿」這一層，不行再真的聽聲音 */
export async function transcribe({ key, models, vid, a, b, first, onLine, onTry, onWin }) {
  const range = `from ${clock(a)} to ${clock(b)}`;
  const form = `One sentence per line, exactly in this form and nothing else:
MM:SS sentence
- MM:SS is when the sentence starts, measured from the beginning of the full video (minutes may exceed 59).
- Keep the original language and the speaker's own words, with normal punctuation and capitals. No translation, speaker names or sound descriptions.
- Start a new line when the speaker changes. Split anything longer than about 12 seconds at a natural pause.
- Cover the whole range in order. Do not summarize or skip.`;
  const file = { fileData: { fileUri: `https://www.youtube.com/watch?v=${vid}`, mimeType: 'video/mp4' } };
  const clip = { startOffset: `${Math.floor(a)}s`, endOffset: `${Math.ceil(b)}s` };
  const read = [{ ...file, videoMetadata: { contentLayers: ['TRANSCRIPT'] } }, { text: `Write out what is said in this video ${range}, using the timestamped transcript you were given.\n${form}\nIf you were not given a transcript, output only the word NONE. Never invent speech.` }];
  const listen = (videoMetadata) => [{ ...file, videoMetadata }, { text: `Write out what is said in this video ${range}. Listen to the audio.\n${form}\nIf nobody speaks in that range, output nothing.` }];
  const uniq = (l) => [...new Set(l.filter(Boolean))];
  const quick = uniq(models?.read || [models?.small?.[0], models?.big?.[0]]);
  const ears = uniq([models?.big?.[0], models?.small?.[0]]);
  const plans = [
    ...quick.map((model) => ({ id: 'read|' + model, how: '讀逐字稿', model, parts: read, note: '正在讀逐字稿', patience: 45000, must: true })),
    ...ears.map((model) => ({ id: 'audio|' + model, how: '聽聲音', model, parts: listen({ ...clip, contentLayers: ['AUDIO'] }), note: '改成聽聲音，要一兩分鐘', patience: 150000 })),
    ...ears.slice(0, 1).map((model) => ({ id: 'video|' + model, how: '看影片', model, parts: listen(clip), low: true, note: '改成看整段影片，會更慢', patience: 150000 })),
  ].sort((x, y) => (y.id === first) - (x.id === first)); // 上次成功的方法排第一
  let n = 0;
  const feed = lineScanner((t, x) => (n++, onLine(t, x)));
  const r = await ask({ key, plans, parts: [file], onText: feed, onTry, keep: first, got: () => (feed('\n'), n) });
  if (!r.cut) feed('\n'); // 最後一行補上換行，才會被拆出來
  onWin?.(r.plan.id);
  return r;
}

/** 认出图片里的文字 */
export function readImage({ key, models, mime, data, min, onObject }) {
  const text = `This image is a page or photo with text in English, Japanese or Korean. Read the main text for a Chinese-speaking learner.
${RULES}
Each object is one sentence (or one heading): {"x":"the sentence","zh":"中文翻譯","w":[["surface","base","reading","level","pos","meaning"]]}
- x: copied exactly as printed, joined across line breaks. Japanese may be set vertically: read it in the right order. Leave out furigana, page numbers and running headers.
- Do not guess at characters you cannot read: write □ for each.
${WORDS(min)}
If there is no such text, output nothing at all.`;
  return ask({ key, models: models?.big, parts: [{ inlineData: { mimeType: mime, data } }, { text }], onObject });
}

/** 给已有的句子加翻译、挑生词 */
export function annotate({ key, models, list, min, onObject }) {
  const text = `For a Chinese-speaking learner, work through these numbered sentences.
${RULES}
For every sentence output {"i":number,"zh":"中文翻譯","w":[["surface","base","reading","level","pos","meaning"]]}
${WORDS(min)}

${list.map((x, i) => `${i}. ${x}`).join('\n')}`;
  return ask({ key, models: models?.small, parts: [{ text }], onObject });
}

const CARD = `- base: dictionary form. rd: English → IPA without slashes; Japanese → hiragana; Korean → Revised Romanization.
- lv: your best estimate. English → CEFR A1–C2; Japanese → JLPT N5–N1, or 專業 beyond N1; Korean → 1級–6級.
- pos: one of 名 動 形 副 片語 其他.`;

/** 查一个词在这句话里的意思 */
export async function lookup({ key, models, x, sf }) {
  let got;
  const text = `A Chinese-speaking learner tapped 「${sf}」 in this sentence:
${x}
Reply with one JSON object and nothing else:
{"sf":"","base":"","rd":"","lv":"","pos":"","zh":"","note":""}
- sf: the whole word or set phrase the tapped part belongs to, copied exactly from the sentence. Do not include Japanese or Korean particles unless they are part of a set phrase.
${CARD}
- zh: its meaning in this sentence, Traditional Chinese (Taiwan wording), at most 14 characters.
- note: one short Traditional Chinese (Taiwan wording) sentence (at most 40 characters) on how it is used here, or how it differs from a similar word.`;
  await ask({ key, models: models?.small, parts: [{ text }], onObject: (o) => (got ??= o) });
  if (!got?.zh) throw new AIError('empty');
  return got;
}

/** 自己写的卡片：补上读音、级别、意思、例句 */
export function fillCards({ key, models, list, onObject }) {
  const text = `A Chinese-speaking learner wrote these numbered vocabulary cards (English, Japanese or Korean). Some have a meaning after the bar.
${RULES}
For every card output {"i":number,"lang":"en, ja or ko","base":"","rd":"","lv":"","pos":"","zh":"","note":"","x":"","xz":"","sf":""}
${CARD}
- zh: the meaning in Traditional Chinese (Taiwan wording), at most 14 characters. If the learner wrote one, keep it.
- note: one short Traditional Chinese (Taiwan wording) usage tip, at most 40 characters.
- x: one natural example sentence of at most 15 words. xz: its Traditional Chinese (Taiwan wording) translation. sf: the word as it appears in x, copied exactly.

${list.map((c, i) => `${i}. ${c.w}${c.zh ? ' | ' + c.zh : ''}`).join('\n')}`;
  return ask({ key, models: models?.small, parts: [{ text }], onObject });
}

/** 批改造句 */
export async function judge({ key, models, w, mine }) {
  let got;
  const text = `A Chinese-speaking learner of English, Japanese or Korean was asked to write a sentence using 「${w.w}」 (${w.zh}). They wrote:
${mine}
Reply with one JSON object and nothing else:
{"score":0,"fixed":"","zh":"","tip":""}
- score: 3 = natural and uses the word correctly; 2 = the word is used correctly, small mistakes elsewhere; 1 = understandable, but the word is used awkwardly; 0 = the word is missing or used wrongly.
- fixed: a corrected, natural version that stays close to what they wrote. If nothing needs changing, repeat their sentence.
- zh: Traditional Chinese (Taiwan wording) translation of the fixed sentence.
- tip: at most two short, friendly sentences in Traditional Chinese (Taiwan wording) on the most useful thing to learn from this.`;
  await ask({ key, models: models?.small, parts: [{ text }], onObject: (o) => (got ??= o) });
  if (!got) throw new AIError('empty');
  return got;
}
