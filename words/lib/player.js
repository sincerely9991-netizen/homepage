// 播放器：有视频就放 YouTube 原声，没有视频就用设备自带的朗读。
// 一次放「一句」，可以放一次、三次、一直循环，放完可以自动接下一句，可以调倍速。

import { LANGS } from './text.js?v=261223045207';

const LEAD = 0.25; // 每句提前一点点开始、晚一点点结束，免得切掉字头字尾
const TAIL = 0.3;

let api;
export function loadYT() {
  return (api ??= new Promise((ok, no) => {
    if (window.YT?.Player) return ok(window.YT);
    window.onYouTubeIframeAPIReady = () => ok(window.YT);
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => {
      api = null;
      no(new Error('net'));
    };
    document.head.append(s);
  }));
}

const YT_ERR = {
  2: '這個影片連結不對。',
  5: '影片在這個瀏覽器裡播不了。',
  100: '這部影片已經刪除，或是不公開。',
  101: '作者不允許在別的網頁播放這部影片。',
  150: '作者不允許在別的網頁播放這部影片。',
  153: '要從網址打開才能播影片，直接點兩下檔案打開不行。',
};

// ── 朗读 ──
let keep; // 留着引用，不然有的浏览器会中途丢掉
export const canSpeak = () => 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
export function speak(text, lang, rate = 1, done = () => {}) {
  if (!canSpeak()) return done('none');
  const tag = LANGS[lang]?.tag || lang;
  const voices = speechSynthesis.getVoices();
  const mine = voices.filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith(lang));
  if (voices.length && !mine.length) return done('novoice');
  const u = new SpeechSynthesisUtterance(text);
  u.lang = tag;
  u.rate = rate;
  u.voice = mine.find((v) => /natural|premium|enhanced|google/i.test(v.name)) || mine.find((v) => v.default) || mine[0] || null;
  u.onend = () => done();
  u.onerror = (e) => done(/cancel|interrupt/.test(e.error) ? 'cancelled' : 'error');
  keep = u;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

export class Player {
  /** screen：放视频的格子；on：{ index, state, tip } 三个通知 */
  constructor({ screen, on = {}, times = 1, auto = false, rate = 1 }) {
    Object.assign(this, { screen, on, times, auto, rate, items: [], i: -1, playing: false, count: 0, run: 0, free: false });
  }

  setItems(items) {
    this.items = items;
  }

  // ── 视频 ──
  async video(vid, start = 0) {
    if (this.vid === vid && this.ready) return this.ready;
    if (this.yt && this.ready) {
      await this.ready;
      this.vid = vid;
      this.fail = null;
      this.yt.cueVideoById(start ? { videoId: vid, startSeconds: start } : vid);
      return this.yt;
    }
    this.vid = vid;
    return (this.ready = loadYT().catch((e) => {
      this.fail = (window.claude ? '試玩版播不了 YouTube' : '連不上 YouTube') + '，先用朗讀的。';
      if (this.screen) this.screen.innerHTML = `<p class="nofilm">${this.fail}</p>`;
      throw e;
    }).then(
      (YT) =>
        new Promise((ok) => {
          if (this.dead) return;
          const el = document.createElement('div');
          this.screen.replaceChildren(el);
          this.yt = new YT.Player(el, {
            width: '100%',
            height: '100%',
            videoId: vid,
            playerVars: { playsinline: 1, rel: 0, iv_load_policy: 3, origin: location.origin, ...(start > 1 ? { start: Math.floor(start) } : {}) },
            events: {
              onReady: () => ok(this.yt),
              onStateChange: (e) => this.#state(e.data),
              onError: (e) => {
                this.fail = YT_ERR[e.data] || '影片播不了。';
                this.#stop();
                this.on.tip?.(this.fail);
              },
            },
          });
        }),
    ));
  }

  #state(s) {
    if (s === 1) {
      this.started = true;
      if (!this.playing) {
        // 直接点了视频自己的播放键：整段放，字幕跟着走
        this.free = true;
        this.playing = true;
        this.on.state?.(true);
        this.#follow();
      }
    } else if (s === 2 && this.free) this.#stop();
    else if (s === 0) this.free ? this.#stop() : this.#ended(this.run);
  }

  #follow() {
    clearInterval(this.timer);
    this.timer = setInterval(() => {
      const now = this.yt.getCurrentTime();
      let k = -1;
      this.items.forEach((it, n) => {
        if (it.vid === this.vid && it.t - 0.2 <= now) k = n;
      });
      if (k >= 0 && k !== this.i) {
        this.i = k;
        this.on.index?.(k, true);
      }
    }, 150);
  }

  // ── 一句 ──
  play(i = Math.max(0, this.i)) {
    if (!this.items[i]) return;
    this.count = 0;
    this.i = i;
    this.free = false;
    this.playing = true;
    this.on.index?.(i, false);
    this.on.state?.(true);
    return this.#begin(true);
  }

  async #begin(seek) {
    const run = ++this.run;
    const it = this.items[this.i];
    clearInterval(this.timer);
    if (!it.vid || this.fail) {
      if (this.started) this.yt?.pauseVideo?.();
      return speak(it.x, it.lang, this.rate, (why) => {
        if (run !== this.run) return;
        if (!why) return this.#ended(run);
        this.#stop();
        if (why === 'novoice') this.on.tip?.(`這台裝置沒有${LANGS[it.lang]?.name || ''}語音，可以在系統設定裡加裝。`);
        if (why === 'none') this.on.tip?.('這個瀏覽器不能朗讀。');
      });
    }
    if (canSpeak()) speechSynthesis.cancel();
    let p;
    try {
      p = await this.video(it.vid);
    } catch {
      return run === this.run && this.#begin(seek);
    }
    if (run !== this.run) return;
    const from = Math.max(0, it.t - LEAD);
    const end = it.e + TAIL;
    if (seek) p.seekTo(from, true);
    p.setPlaybackRate(this.rate);
    p.playVideo();
    const born = Date.now();
    let armed = false;
    this.timer = setInterval(() => {
      const now = p.getCurrentTime();
      if (!armed) {
        if (now >= from - 0.6 && now < end) armed = true;
        else if (Date.now() - born > 6000 && !this.started) this.#blocked();
        return;
      }
      if (p.getPlayerState?.() !== 1 && now < from + 0.1 && Date.now() - born > 4000 && !this.started) return this.#blocked();
      if (now > end + 2 || now < from - 2) {
        // 自己拖了视频进度条：不再卡在这一句
        this.free = true;
        return this.#follow();
      }
      if (now >= end) this.#ended(run);
    }, 60);
  }

  #blocked() {
    this.#stop();
    this.on.tip?.('請先直接點一下影片畫面的播放鍵，之後就能一句一句播了。');
  }

  #ended(run) {
    if (run !== this.run || !this.playing) return;
    this.count++;
    if (!this.times || this.count < this.times) return this.#begin(true);
    const next = this.items[this.i + 1];
    if (this.auto && next) {
      const near = next.vid && next.vid === this.vid && !this.fail && Math.abs(next.t - this.yt.getCurrentTime()) < 0.9;
      this.count = 0;
      this.i++;
      this.on.index?.(this.i, false);
      return this.#begin(!near || this.times !== 1); // 两句挨着就接着放，不跳
    }
    this.#stop();
  }

  #stop() {
    this.run++;
    clearInterval(this.timer);
    if (this.playing) {
      this.playing = false;
      this.on.state?.(false);
    }
    this.free = false;
    if (this.started) this.yt?.pauseVideo?.();
  }

  pause() {
    this.#stop();
    if (canSpeak()) speechSynthesis.cancel();
  }
  toggle() {
    if (this.playing) return this.pause();
    if (!this.items.length) return this.yt?.playVideo?.(); // 還沒有逐字稿，先整段放
    this.play();
  }
  /** 現在播到第幾秒；還沒播過就是 null */
  now() {
    if (this.started && !this.fail) return this.yt.getCurrentTime();
    const it = this.items[this.i];
    return this.fail && it?.t >= 0 ? it.t : null;
  }
  /** 不管句子，從現在的地方整段放 */
  roll() {
    this.pause();
    this.yt?.playVideo?.();
  }
  step(d) {
    const k = Math.min(this.items.length - 1, Math.max(0, this.i + d));
    if (k >= 0) this.play(k);
  }
  setRate(r) {
    this.rate = r;
    this.yt?.setPlaybackRate?.(r);
    if (this.playing && !this.items[this.i]?.vid) this.#begin(true); // 朗读中途不能变速，从头再念这句
  }
  destroy() {
    this.dead = true;
    this.pause();
    try {
      this.yt?.destroy?.();
    } catch {
      /* 已经没了 */
    }
  }
}
