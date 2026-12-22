// 測試用的假 YouTube 和假 Gemini：不連外網，也不花額度。
const YT = `
window.__yt = { log: [] };
window.YT = { Player: class {
  constructor(el, o) {
    this.o = o; this.rate = 1; this.st = -1; this.pos = 0; this.vid = o.videoId; window.__yt.p = this;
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
  cueVideoById(v) { this.vid = v; this.pos = 0; this.st = 5; window.__yt.log.push(['cue', v]); }
  destroy() { this.box.remove(); }
} };
window.onYouTubeIframeAPIReady();`;

const SPEECH = `
window.__said = [];
window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => ['en-US','ja-JP','ko-KR'].map((lang) => ({ lang, name: lang, default: false })), cancel() { clearTimeout(this.t); }, speak(u) { window.__said.push([u.text, u.lang, u.rate]); this.t = setTimeout(() => u.onend && u.onend({}), 120); } } });`;

const sse = (text, size = 60, reason = 'STOP') => {
  let out = '';
  for (let i = 0; i < text.length; i += size) out += 'data: ' + JSON.stringify({ candidates: [{ content: { parts: [{ text: text.slice(i, i + size) }] } }] }) + '\r\n\r\n';
  return out + 'data: ' + JSON.stringify({ candidates: [{ finishReason: reason, content: { parts: [] } }] }) + '\r\n\r\n';
};

async function install(page, over = {}) {
  const seen = [];
  await page.addInitScript(SPEECH);
  await page.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: YT }));
  await page.route('https://i.ytimg.com/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90"><rect width="160" height="90" fill="#9ab"/></svg>' }));
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  await page.route('https://generativelanguage.googleapis.com/**', async (r) => {
    const q = r.request();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
    const url = q.url();
    const key = q.headers()['x-goog-api-key'];
    if (key === 'bad') return r.fulfill({ status: 400, headers: cors, json: { error: { code: 400, message: 'API key not valid. Please pass a valid API key.', details: [{ reason: 'API_KEY_INVALID' }] } } });
    if (/\/models\?/.test(url)) return r.fulfill({ headers: cors, json: { models: ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'].map((n) => ({ name: 'models/' + n, supportedGenerationMethods: ['generateContent'] })) } });
    const body = q.postDataJSON();
    const text = body.contents[0].parts.map((p) => p.text || '').join('');
    const call = { model: url.match(/models\/([^:]+)/)[1], body, text };
    seen.push(call);
    const custom = over.answer?.(call, seen);
    if (custom) return r.fulfill({ headers: cors, ...custom });
    let out = '';
    if (/Listen to this video/.test(text)) {
      const a = +(body.contents[0].parts[0].fileData && body.contents[0].parts[0].videoMetadata?.startOffset?.replace('s', '')) || 0;
      const mm = (t) => String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
      out = [['Today we are going to talk about how bridges survive earthquakes.', '今天我們要聊橋梁怎麼撐過地震。', [['survive', 'survive', 'sərˈvaɪv', 'B2', '動', '撐過、存活'], ['earthquakes', 'earthquake', 'ˈɜːrθkweɪk', 'B1', '名', '地震']]],
        ['Engineers have come up with a clever solution.', '工程師想出了一個聰明的辦法。', [['come up with', 'come up with', 'kʌm ʌp wɪð', 'B2', '片語', '想出'], ['clever', 'clever', 'ˈklevər', 'B1', '形', '聰明的']]],
        ['It is surprisingly simple.', '意外地簡單。', [['surprisingly', 'surprisingly', 'sərˈpraɪzɪŋli', 'C1', '副', '令人意外地']]]]
        .map(([x, zh, w], i) => JSON.stringify({ t: mm((over.relative ? 0 : a) + 2 + i * 5), e: mm((over.relative ? 0 : a) + 6 + i * 5), x, zh, w })).join('\n');
    } else if (/numbered caption fragments/.test(text)) out = '{"a":0,"b":1,"x":"All right, so here we are, the cool thing.","zh":"好，我們到了，最酷的是。","w":[["cool","cool","kuːl","A2","形","很酷"]]}\n{"a":2,"b":2,"x":"The end.","zh":"結束。","w":[]}';
    else if (/This image is a page/.test(text)) out = '{"x":"柱の根元が腐朽していた。","zh":"柱子的根部已經腐朽。","w":[["腐朽","腐朽","ふきゅう","專業","名","腐爛"],["根元","根元","ねもと","N2","名","根部"]]}';
    else if (/work through these numbered/.test(text)) out = text.split('\n\n').pop().split('\n').map((l) => { const [, i, x] = l.match(/^(\d+)\. (.*)$/); const w = x.match(/[A-Za-z]{6,}/)?.[0]; return JSON.stringify({ i: +i, zh: `第 ${i} 句的中文`, w: w ? [[w, w.toLowerCase(), 'x', 'B2', '名', '意思' + i]] : [] }); }).join('\n');
    else if (/asked to write a sentence/.test(text)) out = '{"score":2,"fixed":"An elephant uses its trunk to drink water.","zh":"大象用鼻子喝水。","tip":"注意單複數和 to 的用法。"}';
    else if (/tapped/.test(text)) { const sf = text.match(/tapped 「(.+?)」/)[1]; out = JSON.stringify({ sf, base: sf.toLowerCase(), rd: 'test', lv: 'CEFR B2', pos: '動', zh: '查到的意思', note: '這裡是測試用的說明。' }); }
    else if (/vocabulary cards/.test(text)) out = text.split('\n\n').pop().split('\n').map((l) => { const [, i, w] = l.match(/^(\d+)\. ([^|]+)/); const lang = /[가-힣]/.test(w) ? 'ko' : /[ぁ-ん一-龥]/.test(w) ? 'ja' : 'en'; return JSON.stringify({ i: +i, lang, base: w.trim(), rd: 'yomi', lv: { en: 'B2', ja: 'N1', ko: '3급' }[lang], pos: '動', zh: 'AI 補的意思', note: '用法提示', x: `A ${w.trim()} B`, xz: '例句中文', sf: w.trim() }); }).join('\n');
    return r.fulfill({ contentType: 'text/event-stream', headers: cors, body: sse(out) });
  });
  return seen;
}
module.exports = { install, sse };
