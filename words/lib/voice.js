// 唸出聲音：先用 Google 的真人感語音，唸過的存在裝置裡，下次直接放；
// 沒有金鑰、免費次數用完或連不上時，改用裝置裡最自然的那個聲音。
import { LANGS } from './text.js?v=261224134451';
import { BASE, reason } from './ai.js?v=261224134451';

export const VOICES = [['Sulafat', '溫暖的女聲'], ['Achernar', '柔和的女聲'], ['Leda', '年輕的女聲'], ['Algieba', '溫和的男聲'], ['Charon', '沉穩的男聲']];

const WHO = {
  ja: ['Japanese', 'a native speaker from Tokyo'],
  en: ['English', 'a native American English speaker'],
  ko: ['Korean', 'a native speaker from Seoul'],
};

let opt = () => ({});
let tip = () => {};
export const setup = (o, t) => ((opt = o), (tip = t));

// ── 存起來的聲音 ──
const KEEP = 600; // 最多留幾段，太舊的丟掉
let dbp;
const open = () =>
  (dbp ??= new Promise((ok, no) => {
    const r = indexedDB.open('word-monsters-voice', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('a', { keyPath: 'k' }).createIndex('at', 'at');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  }));
const ask = (r) => new Promise((ok, no) => ((r.onsuccess = () => ok(r.result)), (r.onerror = () => no(r.error))));
const saved = async (k) => (await ask((await open()).transaction('a').objectStore('a').get(k)))?.data;
async function save(k, data) {
  const s = (await open()).transaction('a', 'readwrite').objectStore('a');
  s.put({ k, data, at: Date.now() });
  let extra = (await ask(s.count())) - KEEP;
  if (extra <= 0) return;
  s.index('at').openCursor().onsuccess = (e) => {
    const c = e.target.result;
    if (c && extra-- > 0) (c.delete(), c.continue());
  };
}

// ── 向 Google 要聲音 ──
const off = new Map(); // 哪個模型先休息到什麼時候
/** 免費次數在美國太平洋時間的半夜重新計算 */
function tomorrow() {
  const h = +new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: '2-digit', hourCycle: 'h23' }).format(new Date());
  return Date.now() + (24 - h) * 3600e3;
}

/** 原始聲音（16 位元）去掉頭尾的空白，加上 WAV 檔頭；整段沒聲音就回傳 null */
export function toWav(bytes, rate) {
  const n = bytes.length >> 1;
  const v = new DataView(bytes.buffer, bytes.byteOffset, n * 2);
  const loud = (i) => Math.abs(v.getInt16(i * 2, true)) > 350;
  let a = 0;
  let b = n - 1;
  while (a < n && !loud(a)) a++;
  while (b > a && !loud(b)) b--;
  if (b - a < rate * 0.08) return null;
  a = Math.max(0, a - Math.round(rate * 0.06));
  b = Math.min(n, b + Math.round(rate * 0.15));
  const size = (b - a) * 2;
  const out = new Uint8Array(44 + size);
  const w = new DataView(out.buffer);
  const text = (at, s) => [...s].forEach((c, i) => w.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  w.setUint32(4, 36 + size, true);
  text(8, 'WAVEfmt ');
  w.setUint32(16, 16, true);
  w.setUint16(20, 1, true);
  w.setUint16(22, 1, true);
  w.setUint32(24, rate, true);
  w.setUint32(28, rate * 2, true);
  w.setUint16(32, 2, true);
  w.setUint16(34, 16, true);
  text(36, 'data');
  w.setUint32(40, size, true);
  out.set(bytes.subarray(a * 2, b * 2), 44);
  return out;
}

/** 請一個模型唸一次。新模型把語氣和要唸的字分開寫，舊模型寫在同一句裡 */
async function fetchOne({ key, model, name, text, lang, hint }) {
  const [tongue, who] = WHO[lang] || WHO.en;
  const word = text.length <= 24 && !/[\s。、.,!?！？]/.test(text.trim());
  const style = `${who} talking to a friend: natural, warm, clear and unhurried ${tongue}.${word ? ' Say only this one word, once.' : ''}${hint && hint !== text ? ` It is the word ${hint}.` : ''}`;
  const forms = [];
  if (+model.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] >= 3.8)
    forms.push({
      contents: [{ role: 'user', parts: [{ text, speechMetadata: { style } }] }],
      generationConfig: { responseModalities: ['AUDIO'], responseFormat: { audio: { mimeType: 'AUDIO_L16', sampleRate: 24000 } }, speechConfig: { languageCode: LANGS[lang]?.tag, voiceConfig: { voice: name } } },
    });
  forms.push({
    contents: [{ role: 'user', parts: [{ text: `Say in natural, warm, clear ${tongue}, like ${who}: ${text}` }] }],
    generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: name } } } },
  });
  for (const body of forms) {
    const r = await fetch(`${BASE}/models/${model}:generateContent`, { method: 'POST', signal: AbortSignal.timeout(Math.min(15000, 8000 + text.length * 60)), headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => null);
    if (!r.ok) {
      const code = reason(r.status, d);
      if (code === 'bad') continue; // 這種寫法不認得，換另一種
      return { code };
    }
    const got = (d?.candidates?.[0]?.content?.parts || []).map((p) => p.inlineData).filter((p) => p?.data);
    if (!got.length) return { code: 'empty' };
    const bytes = Uint8Array.from(got.map((p) => atob(p.data)).join(''), (c) => c.charCodeAt(0));
    const mime = got[0].mimeType || '';
    if (/wav|mp3|mpeg|ogg|opus/i.test(mime)) return { data: new Blob([bytes], { type: mime }) };
    const wav = toWav(bytes, +mime.match(/rate=(\d+)/)?.[1] || 24000);
    // 長得不合理的（幾乎沒聲音、或一個字唸了十幾秒）不要，免得學到錯的
    if (!wav || wav.length / 48000 > 4 + text.length * 0.6) return { code: 'empty' };
    return { data: new Blob([wav], { type: 'audio/wav' }) };
  }
  return { code: 'bad' };
}

const asking = new Map();
let told = false;
/** 拿到一段聲音：先找存過的，沒有再問。only 為真就只找存過的 */
async function sound(text, lang, hint, only) {
  const { key, models, name, on } = opt();
  if (!on || !text) return null;
  const k = [name, lang, text, hint || ''].join('|');
  const had = await saved(k).catch(() => null);
  if (had || only || !key || !models?.length) return had || null;
  if (asking.has(k)) return asking.get(k);
  const job = (async () => {
    let spent = 0;
    for (const model of models) {
      if (off.get(model) > Date.now()) {
        spent++;
        continue;
      }
      const r = await fetchOne({ key, model, name, text, lang, hint }).catch((e) => ({ code: e?.name === 'TimeoutError' ? 'slow' : 'net' }));
      if (r.data) {
        save(k, r.data).catch(() => {});
        return r.data;
      }
      if (r.code === 'day') (off.set(model, tomorrow()), spent++);
      else if (r.code === 'rate') off.set(model, Date.now() + 40000);
      else if (r.code === 'model' || r.code === 'bad') off.set(model, Date.now() + 6 * 3600e3);
      else if (r.code !== 'empty') break; // 沒網路、太慢：不要讓人一直等
    }
    if (spent && spent === models.length && !told) {
      told = true;
      tip('今天的真人語音免費次數用完了，先用裝置的聲音');
    }
    return null;
  })();
  asking.set(k, job);
  try {
    return await job;
  } finally {
    asking.delete(k);
  }
}

// ── 裝置自己的聲音 ──
export const canSpeak = () => 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
if (typeof window !== 'undefined' && canSpeak()) speechSynthesis.getVoices(); // 先叫它準備，不然第一次會是空的
const ODD = /^(Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley|Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Kathy|Ralph)\b/i; // 系統裡搞怪、像機器人的聲音
const NICE = /kyoko|o-ren|hattori|nanami|samantha|ava|allison|aria|jenny|yuna|sunhi|sora/i;
/** 從裝置的聲音裡挑最像真人的 */
export function pickVoice(voices, lang) {
  const score = (v) =>
    (ODD.test(v.name) ? -100 : 0) + (/premium|natural|neural|優質|高級|プレミアム/i.test(v.name) ? 50 : 0) + (/enhanced|siri|增強|增强|加強|拡張/i.test(v.name) ? 40 : 0) + (/google/i.test(v.name) ? 30 : 0) + (NICE.test(v.name) ? 20 : 0) + (v.lang.replace('_', '-') === LANGS[lang]?.tag ? 5 : 0) + (v.default ? 1 : 0);
  return voices.filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith(lang)).sort((a, b) => score(b) - score(a))[0] || null;
}
let hold; // 留著，不然有的瀏覽器會中途丟掉
function device(text, lang, rate, done) {
  if (!canSpeak()) return done('none');
  const voices = speechSynthesis.getVoices();
  const voice = pickVoice(voices, lang);
  if (voices.length && !voice) return done('novoice');
  const u = new SpeechSynthesisUtterance(text);
  u.lang = LANGS[lang]?.tag || lang;
  u.rate = rate;
  u.voice = voice;
  u.onend = () => done();
  u.onerror = (e) => done(/cancel|interrupt/.test(e.error) ? 'cancelled' : 'error');
  hold = u;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

// ── 播放 ──
const HUSH = 'data:audio/wav;base64,UklGRhQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YfAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIA='; // 0.03 秒的靜音
let el;
let url;
let primed = false;
let turn = 0;
export function hush() {
  turn++;
  if (el) {
    el.onended = el.onerror = null;
    el.pause();
  }
  if (canSpeak()) speechSynthesis.cancel();
}
/** 唸一段。only：只用存過的真人語音，沒有就用裝置的（自動連播時用，免得一下子把次數用光） */
export async function say(text, lang, { rate = 1, hint = '', only = false, wait = () => {}, done = () => {} } = {}) {
  hush();
  const my = turn;
  const end = (why) => (my === turn ? done(why) : done('cancelled'));
  const { on, key, models } = opt();
  if (!on || (!key && !only) || (!models?.length && !only)) return device(text, lang, rate, end);
  el ??= new Audio();
  if (!only) {
    el.src = HUSH; // iPhone 規定要在手指按下去的當下先播過，等聲音拿到才放得出來
    el.play().catch(() => {});
    if (!primed && canSpeak() && /iPhone|iPad/.test(navigator.userAgent)) speechSynthesis.speak(new SpeechSynthesisUtterance('')); // 備用的裝置聲音也要先解開
    primed = true;
  }
  wait(true);
  const data = await sound(text, lang, hint, only).catch(() => null);
  wait(false);
  if (my !== turn) return done('cancelled');
  if (!data) return device(text, lang, rate, end);
  URL.revokeObjectURL(url);
  el.src = url = URL.createObjectURL(data);
  el.playbackRate = rate;
  el.onended = () => end();
  el.onerror = () => device(text, lang, rate, end);
  try {
    await el.play();
  } catch {
    if (my === turn) device(text, lang, rate, end);
  }
}
/** 播到一半換速度；現在放的不是存好的聲音檔就回傳 false */
export function setSpeed(r) {
  if (!el || el.paused || !el.src.startsWith('blob:')) return false;
  el.playbackRate = r;
  return true;
}
