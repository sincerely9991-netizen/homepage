// 測試用的假 YouTube 和假 Gemini：不連外網，也不花額度。
const YT = `
window.__yt = { log: [] };
window.YT = { Player: class {
  constructor(el, o) {
    this.o = o; this.rate = 1; this.st = -1; this.pos = o.playerVars?.start || 0; this.vid = o.videoId; window.__yt.p = this;
    const box = document.createElement('div'); box.style.cssText = 'display:grid;place-items:center;font:14px sans-serif;background:#223'; box.textContent = '（測試影片畫面）'; el.replaceWith(box); this.box = box;
    this.t0 = performance.now(); setTimeout(() => o.events.onReady({ target: this }), 30);
  }
  _now() { return this.st === 1 ? this.pos + (performance.now() - this.t0) / 1000 * this.rate * (window.__yt.fast || 1) : this.pos; }
  _set(s) { this.pos = this._now(); this.t0 = performance.now(); if (this.st !== s) { this.st = s; setTimeout(() => this.o.events.onStateChange({ data: s }), 0); } }
  getCurrentTime() { return this._now(); }
  getPlayerState() { return this.st; }
  getDuration() { return window.__yt.dur ?? 19; }
  getVideoData() { return { title: window.__yt.title ?? 'Test video' }; }
  seekTo(t) { this.pos = t; this.t0 = performance.now(); window.__yt.log.push(['seek', +t.toFixed(2)]); }
  setPlaybackRate(r) { this.pos = this._now(); this.t0 = performance.now(); if (r !== this.rate) window.__yt.log.push(['rate', r]); this.rate = r; }
  playVideo() { this._set(1); }
  pauseVideo() { window.__yt.log.push(['pause', +this._now().toFixed(2)]); this._set(2); }
  cueVideoById(v) { this.vid = v.videoId || v; this.pos = v.startSeconds || 0; this.st = 5; window.__yt.log.push(['cue', v]); }
  destroy() { this.box.remove(); }
} };
window.onYouTubeIframeAPIReady();`;

const SPEECH = `
window.__said = [];
window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => ['en-US','ja-JP','ko-KR'].map((lang) => ({ lang, name: lang, default: false })), cancel() { clearTimeout(this.t); }, speak(u) { window.__said.push([u.text, u.lang, u.rate]); this.t = setTimeout(() => u.onend && u.onend({}), 120); } } });`;

// 記下真的播出來的聲音檔
const PLAYED = `
window.__played = [];
const play0 = HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play = function () { if (this.src.startsWith('blob:')) window.__played.push([this.src, this.playbackRate]); return play0.call(this); };`;
/** 半秒的嗶聲，前後各有半秒空白 */
const beep = () => {
  const b = Buffer.alloc(24000 * 3);
  for (let i = 12000; i < 24000; i++) b.writeInt16LE(Math.round(Math.sin(i / 8) * 9000), i * 2);
  return b.toString('base64');
};

const sse = (text, size = 60, reason = 'STOP') => {
  let out = '';
  for (let i = 0; i < text.length; i += size) out += 'data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text: text.slice(i, i + size) }] } }] }) + '\r\n\r\n';
  return out + 'data: ' + JSON.stringify({ candidates: [{ finishReason: reason, content: { parts: [] } }] }) + '\r\n\r\n';
};

async function install(page, over = {}) {
  const seen = [];
  await page.addInitScript(SPEECH);
  await page.addInitScript(PLAYED);
  if (!over.plain) await page.addInitScript(() => localStorage.getItem('word-monsters.set') || localStorage.setItem('word-monsters.set', '{"hint":true}')); // 多數測試要用「挑出來的字」
  await page.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: YT }));
  await page.route('https://i.ytimg.com/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90"><rect width="160" height="90" fill="#9ab"/></svg>' }));
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  await page.route('https://generativelanguage.googleapis.com/**', async (r) => {
    const q = r.request();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
    const url = q.url();
    const key = q.headers()['x-goog-api-key'];
    if (key === 'bad') return r.fulfill({ status: 400, headers: cors, json: { error: { code: 400, message: 'API key not valid. Please pass a valid API key.', details: [{ reason: 'API_KEY_INVALID' }] } } });
    if (/\/models\?/.test(url)) return r.fulfill({ headers: cors, json: { models: ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-helium', 'gemini-4-hydrogen', 'gemini-4-carbon', ...(over.voice ? ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-2.5-flash-preview-tts'] : [])].map((n) => ({ name: 'models/' + n, supportedGenerationMethods: ['generateContent'] })) } });
    const body = q.postDataJSON();
    const text = body.contents[0].parts.map((p) => p.text || '').join('');
    const call = { model: url.match(/models\/([^:]+)/)[1], body, text };
    seen.push(call);
    if (/-tts/.test(call.model)) return r.fulfill({ headers: cors, ...(over.voice(call, seen) || { json: { candidates: [{ finishReason: 'STOP', content: { parts: [{ inlineData: { mimeType: 'audio/L16;codec=pcm;rate=24000', data: beep() } }] } }] } }) });
    const custom = over.answer?.(call, seen);
    if (custom === 'hang') return; // 一直不回
    if (custom) return r.fulfill({ headers: cors, ...custom });
    let out = '';
    if (/Copy the part|Listen to this video/.test(text)) {
      const [, m, sec] = text.match(/from (\d+):(\d+) to/);
      const a = +m * 60 + +sec;
      const hear = /Listen to this video/.test(text);
      const mm = (t) => String(Math.floor(t / 60)).padStart(2, '0') + ':' + (t % 60).toFixed(1).padStart(4, '0');
      // 逐字稿一小段一小段，句子會跨段；用聽的則是一句一行
      const cues = hear
        ? [[2, 'Today we are going to talk about how bridges survive earthquakes.'], [7, 'Engineers have come up with a clever solution.'], [12, 'It is surprisingly simple.']]
        : [[2.4, 'Today we are going to talk'], [4.6, 'about how bridges survive earthquakes.'], [7.2, 'Engineers have come up'], [9, 'with a clever solution.'], [12.5, 'It is surprisingly simple.']];
      out = cues.map(([t, x]) => `${mm((hear && over.relative ? 0 : a) + t)}|${x}`).join('\n');
    }
    else if (/This image is a page/.test(text)) out = '{"x":"柱の根元が腐朽していた。","zh":"柱子的根部已經腐朽。","w":[["腐朽","腐朽","ふきゅう","專業","名","腐爛"],["根元","根元","ねもと","N2","名","根部"]]}';
    else if (/with the sentence breaks missing/.test(text)) out = over.cut;
    else if (/Give the readings of the kanji/.test(text)) out = text.split('\n\n').pop().split('\n').map((l) => { const [, i, x] = l.match(/^(\d+)\. (.*)$/); return JSON.stringify({ i: +i, f: [...x.matchAll(/[一-龥]+/g)].map((k) => [k[0], 'よみ']) }); }).join('\n');
    else if (/write one example sentence for each/.test(text)) out = text.split('\n\n').pop().split('\n').map((l) => { const [, i, w] = l.match(/^(\d+)\. (.+?) \(/); return JSON.stringify({ i: +i, x: `Although it was late, the ${w} was still there.`, xz: `雖然很晚了，${w} 還在那裡。`, sf: w, pat: 'Although ＿＿, ＿＿ was still ＿＿.', pz: '雖然……，還是……' }); }).join('\n');
    else if (/follows this pattern|to translate this/.test(text)) out = /into Chinese/.test(text) ? '{"score":2,"fixed":"雖然很晚了，它還在。","zh":"","better":"","tip":"although 是「雖然」。"}' : '{"score":2,"fixed":"Although it rained, the trunk was still dry.","zh":"雖然下雨了，樹幹還是乾的。","better":"Rain or not, the trunk stayed bone-dry.","tip":"although 後面要接完整的句子。"}';
    else if (/work through these numbered/.test(text)) out = text.split('\n\n').pop().split('\n').map((l) => { const [, i, x] = l.match(/^(\d+)\. (.*)$/); const w = x.match(/[A-Za-z]{6,}/)?.[0]; return JSON.stringify({ i: +i, zh: `第 ${i} 句的中文`, ...(/"f" \(Japanese only\)/.test(text) ? { f: [...x.matchAll(/[一-龥]+/g)].map((k) => [k[0], 'よみ']) } : {}), w: w ? [[w, w.toLowerCase(), 'x', 'B2', '名', '意思' + i]] : [] }); }).join('\n');
    else if (/asked to write a sentence/.test(text)) out = '{"score":2,"fixed":"An elephant uses its trunk to drink water.","zh":"大象用鼻子喝水。","tip":"注意單複數和 to 的用法。"}';
    else if (/tapped/.test(text)) { const sf = text.match(/tapped 「(.+?)」/)[1]; out = JSON.stringify({ sf, base: sf.toLowerCase(), rd: 'test', lv: 'CEFR B2', pos: '動', zh: '查到的意思', note: '這裡是測試用的說明。' }); }
    else if (/vocabulary cards/.test(text)) out = text.split('\n\n').pop().split('\n').map((l) => { const [, i, w] = l.match(/^(\d+)\. ([^|]+)/); const lang = /[가-힣]/.test(w) ? 'ko' : /[ぁ-ん一-龥]/.test(w) ? 'ja' : 'en'; return JSON.stringify({ i: +i, lang, base: w.trim(), rd: 'yomi', lv: { en: 'B2', ja: 'N1', ko: '3급' }[lang], pos: '動', zh: 'AI 補的意思', note: '用法提示', x: `A ${w.trim()} B`, xz: '例句中文', sf: w.trim() }); }).join('\n');
    return r.fulfill({ contentType: 'text/event-stream', headers: cors, body: sse(out) });
  });
  return seen;
}
module.exports = { install, sse };
