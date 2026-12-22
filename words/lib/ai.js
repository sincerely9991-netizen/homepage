// 和 Gemini 说话。密钥只从这台设备直接发给 Google，不经过别的服务器。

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
    const k = id.match(/^gemini-(\d+(?:\.\d+)?)-flash(-lite)?(-preview.*|-latest|-\d{3})?$/);
    if (k) got.push({ id, v: +k[1], lite: !!k[2], pre: /preview/.test(id) });
  }
  got.sort((a, b) => a.pre - b.pre || b.v - a.v || a.id.length - b.id.length);
  const full = got.filter((m) => !m.lite).map((m) => m.id);
  const lite = got.filter((m) => m.lite).map((m) => m.id);
  if (!full.length && !lite.length) return null;
  // 听视频、认图片用大的；查单词用小的，免费次数通常更多。第一个不行就换下一个
  return { big: [...full.slice(0, 2), ...lite.slice(0, 1)], small: [...lite.slice(0, 2), ...full.slice(0, 1)] };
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

/** 发一次请求，边收边交出对象。models 里前一个不行就换后一个 */
async function ask({ key, models, parts, onObject, video = false, low = false }) {
  if (!key && claude) return viaClaude(parts, onObject);
  if (!key) throw new AIError('key');
  if (!models?.length) throw new AIError('model');
  let worst;
  let said = ''; // Google 的原話，出錯時給人看
  for (const model of models) {
    let extras = true; // 先带上「少想一点、画面用低清」这些可选项，不认就去掉再来
    for (let turn = 0; turn < 3; turn++) {
      const v = +(model.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] || 0);
      const config = { temperature: 0.2, maxOutputTokens: 32768 };
      if (extras) {
        config.thinkingConfig = v >= 3 ? { thinkingLevel: 'low' } : { thinkingBudget: 0 };
        if (low) config.mediaResolution = 'MEDIA_RESOLUTION_LOW';
      }
      let r;
      try {
        r = await fetch(`${BASE}/models/${model}:streamGenerateContent?alt=sse`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: config }),
        });
      } catch {
        throw new AIError('net');
      }
      if (r.ok) return await stream(r, onObject);
      const body = await r.json().catch(() => null);
      const code = reason(r.status, body);
      said = `${model}：${r.status} ${String(body?.error?.message || '').slice(0, 220)}`;
      if (code === 'key' || code === 'video') throw new AIError(code, said);
      worst = code;
      if (code === 'bad') {
        if (extras) {
          extras = false;
          continue;
        }
        if (video && turn < 2) {
          await wait(1200);
          continue;
        }
        break;
      }
      if (code === 'busy' && turn < 1) {
        await wait(1500);
        continue;
      }
      break; // 次数用完、模型不存在、还是忙：换下一个模型
    }
  }
  throw new AIError(worst === 'bad' ? (video ? 'video' : 'empty') : worst, said);
}

async function stream(r, onObject) {
  let n = 0;
  let stop = '';
  const feed = objectScanner((o) => {
    n++;
    onObject(o);
  });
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
    if (d.promptFeedback?.blockReason) stop = d.promptFeedback.blockReason;
    const c = d.candidates?.[0];
    if (c?.finishReason) stop = c.finishReason;
    for (const p of c?.content?.parts || []) if (p.text && !p.thought) feed(p.text);
  };
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += value;
      const ls = buf.split(/\r?\n/);
      buf = ls.pop();
      ls.forEach(line);
    }
  } catch {
    throw new AIError('net');
  }
  line(buf);
  if (/SAFETY|RECITATION|PROHIBITED|BLOCKLIST|OTHER/.test(stop) && !n) throw new AIError('blocked', stop);
  return { n, cut: stop && stop !== 'STOP' };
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

/** 听一段 YouTube 视频，写出逐字稿 */
export function transcribe({ key, models, vid, a, b, min, onObject }) {
  const text = `You prepare listening material for a Chinese-speaking learner of English, Japanese or Korean.
Listen to this video and transcribe the speech between ${clock(a)} and ${clock(b)} of the full video. Ignore speech outside that range.
${RULES}
Each object is one spoken sentence:
{"t":"MM:SS","e":"MM:SS","x":"the sentence","zh":"中文翻譯","w":[["surface","base","reading","level","pos","meaning"]]}
- t and e: when the sentence starts and ends, measured from the very beginning of the full video (minutes may exceed 59).
- x: exactly what is said, in the original language, with normal punctuation. No translation, romanization, speaker names or sound descriptions.
- If a sentence is longer than about 12 seconds, split it at a natural pause.
${WORDS(min)}
If nobody speaks in that range, output nothing at all.`;
  const file = { fileData: { fileUri: `https://www.youtube.com/watch?v=${vid}` } };
  if (a > 0 || b - a >= 60) file.videoMetadata = { startOffset: `${Math.floor(a)}s`, endOffset: `${Math.ceil(b)}s` };
  return ask({ key, models: models?.big, parts: [file, { text }], onObject, video: true, low: true });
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
  return ask({ key, models: models?.big, parts: [{ text }], onObject });
}

/** 把零碎字幕整理成完整句子，时间跟着原字幕走 */
export function tidy({ key, models, caps, min, onObject }) {
  const text = `These are numbered caption fragments from one video, in order. They may be auto-generated: unpunctuated and cut mid-sentence.
Join them into complete sentences for a Chinese-speaking learner. Keep the speaker's words; only add punctuation and capitals, and fix obvious recognition errors.
${RULES}
Each object: {"a":first fragment number,"b":last fragment number,"x":"the sentence","zh":"中文翻譯","w":[["surface","base","reading","level","pos","meaning"]]}
- Use every fragment once, in order. If two sentences share a fragment, both may name it. At most about 12 seconds of speech per sentence.
${WORDS(min)}

${caps.map((c, i) => `${i}|${c.x}`).join('\n')}`;
  return ask({ key, models: models?.big, parts: [{ text }], onObject });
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
