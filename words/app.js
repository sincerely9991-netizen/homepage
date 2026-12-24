// 單字怪獸：所有畫面和按鈕。算法在 lib/ 裡，這裡只管「看到什麼、按了會怎樣」。
import * as srs from './lib/srs.js?v=261224134451';
import * as T from './lib/text.js?v=261224134451';
import * as store from './lib/store.js?v=261224134451';
import * as ai from './lib/ai.js?v=261224134451';
import { Player } from './lib/player.js?v=261224134451';
import * as voice from './lib/voice.js?v=261224134451';
import { drawCurve, week, weekHTML, md } from './lib/charts.js?v=261224134451';
import { poolOf, make, shuffle, rounds, glueBack } from './lib/quiz.js?v=261224134451';
import { monster } from './lib/monster.js?v=261224134451';
import { mountScene } from './lib/scene.js?v=261224134451';
import { samples } from './lib/samples.js?v=261224134451';
import { openPdf, pageText, pageImage, shrink, base64 } from './lib/files.js?v=261224134451';

const $ = (q, el = document) => el.querySelector(q);
const $$ = (q, el = document) => [...el.querySelectorAll(q)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const str = (v, n = 200) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, n) : '');
const app = $('#app');
const dlg = $('#dlg');

const stroke = (d, more = '') => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/>${more}</svg>`;
const solid = (d) => `<svg class="ic" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${d}"/></svg>`;
const I = {
  film: stroke('M5.5 5h13A2.5 2.5 0 0 1 21 7.500v9a2.500 2.500 0 0 1-2.500 2.500h-13A2.500 2.500 0 0 1 3 16.500v-9A2.500 2.500 0 0 1 5.500 5zM10.200 9.200v5.600l4.800-2.800z'),
  egg: stroke('M12 3.500c3.500 0 6.500 5 6.500 9.700a6.500 6.500 0 0 1-13 0C5.500 8.500 8.500 3.500 12 3.500zM5.800 11.500l2.600 1.600 2.400-1.900 2.500 1.900 2.400-1.900 2.500 1.600'),
  star: stroke('M4.500 11a7.600 7.600 0 0 1 13.600-3.600L20 9.300M20 4.800v4.500h-4.500M19.500 13a7.600 7.600 0 0 1-13.600 3.600L4 14.700M4 19.200v-4.500h4.500'),
  gear: stroke('M4 7.500h8.500M17.500 7.500H20M4 16.500h2.500M11.500 16.500H20', '<circle cx="15" cy="7.500" r="2.500"/><circle cx="9" cy="16.500" r="2.500"/>'),
  play: solid('M8 5.600c0-.8.9-1.300 1.600-.9l9.200 6.400c.6.400.6 1.300 0 1.700l-9.200 6.400c-.7.500-1.600 0-1.600-.8z'),
  pause: solid('M7.500 5h2.500c.6 0 1 .4 1 1v12c0 .6-.4 1-1 1H7.500c-.6 0-1-.4-1-1V6c0-.6.4-1 1-1zM14 5h2.500c.6 0 1 .4 1 1v12c0 .6-.4 1-1 1H14c-.6 0-1-.4-1-1V6c0-.6.4-1 1-1z'),
  prev: stroke('M17.500 6.500L9.500 12l8 5.500zM6.500 6.500v11'),
  next: stroke('M6.500 6.500l8 5.500-8 5.500zM17.500 6.500v11'),
  back: stroke('M14.500 5.500L8 12l6.500 6.500'),
  shut: stroke('M6.500 6.500l11 11M17.500 6.500l-11 11'),
  sound: stroke('M4 9.800v4.400h3.300L12 18V6L7.300 9.800zM15.300 9.200a4 4 0 0 1 0 5.600M17.800 6.700a7.500 7.500 0 0 1 0 10.600'),
  home: stroke('M4 11.200L12 4.500l8 6.700V19a1 1 0 0 1-1 1h-4.300v-5.300H9.300V20H5a1 1 0 0 1-1-1z'),
  lib: stroke('M4.500 4.500h4v15h-4zM8.500 4.500h4v15h-4zM13.600 6l3.700-1 3.700 13.600-3.700 1z'),
  page: stroke('M6.500 3.500H14l4 4v13H6.500zM14 3.500v4h4M9.500 12h5.500M9.500 15.500h5.500'),
  book: stroke('M12 6.500C10 5 7 4.500 3.500 4.500v13.500c3.500 0 6.500.5 8.500 2 2-1.500 5-2 8.500-2V4.500C17 4.500 14 5 12 6.500zM12 6.500V20'),
  photo: stroke('M5.500 5h13A1.500 1.500 0 0 1 20 6.500v11a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 17.500v-11A1.500 1.500 0 0 1 5.500 5zM4 16l4.500-4.500 4 4 2-2L20 18', '<circle cx="15.300" cy="9.200" r="1.300"/>'),
  mix: stroke('M4.500 4.500h6v6h-6zM13.500 4.500h6v6h-6zM4.500 13.500h6v6h-6zM13.500 13.500h6v6h-6z'),
  match: stroke('M3.500 7h4M3.500 17h4M16.500 7h4M16.500 17h4M7.500 7l9 10M7.500 17l9-10'),
  cloze: stroke('M4 7h16M4 17h3M17 17h3M9.500 14h5v6h-5z'),
  make: stroke('M4.500 19.500l1-4.200L16 4.800a1.900 1.900 0 0 1 2.700 0l.5.500a1.900 1.900 0 0 1 0 2.700L8.700 18.500z'),
  order: stroke('M4 6.500h9M9 12h11M4 17.500h7'),
  listen: stroke('M4.500 15v-2.500a7.500 7.500 0 0 1 15 0V15M4.500 14.500h3v5H6a1.500 1.500 0 0 1-1.500-1.500zM19.500 14.500h-3v5H18a1.500 1.500 0 0 0 1.500-1.500z'),
  fill: stroke('M4.500 17.500L9 6l4.500 11.500M6 14h6M16 17.500h4.500'),
  mean: stroke('M9 6.500h11M9 12h11M9 17.500h11M4.500 6.500h.1M4.500 12h.1M4.500 17.500h.1'),
  toZh: stroke('M4.500 12h14.500M13.500 6.500L19 12l-5.500 5.500'),
  toFx: stroke('M19.500 12H5M10.500 6.500L5 12l5.500 5.500'),
  pattern: stroke('M9 9h10.500v10.500H9zM6 15H4.500V4.500H15V6'),
  folder: stroke('M3.500 6h6l2 2.500h9V19h-17z'),
  more: solid('M5.500 10.400a1.600 1.600 0 1 1 0 3.200 1.600 1.600 0 0 1 0-3.200zM12 10.400a1.600 1.600 0 1 1 0 3.200 1.600 1.600 0 0 1 0-3.200zM18.500 10.400a1.600 1.600 0 1 1 0 3.200 1.600 1.600 0 0 1 0-3.200z'),
};

// ── 資料 ──
const DB = { src: new Map(), word: new Map() };
const SET = { key: '', models: null, min: { en: 'B1', ja: 'N2', ko: '3級' }, times: 1, auto: false, rate: 1, zh: true, kana: true, hint: false, real: true, voice: 'Sulafat', lang: '', folders: [], pal: '', size: 'm', ...store.readSettings() };
const POS = store.readPos(); // 每份素材看到哪裡
const keepPos = (id, o) => ((POS[id] = { ...o, at: Date.now() }), store.savePos(POS));
const applySize = () => ((document.documentElement.dataset.size = SET.size), (document.documentElement.dataset.kana = SET.kana ? 'on' : 'off'));
applySize();
const keepSet = () => store.saveSettings(SET);
voice.setup(() => ({ key: SET.key, models: SET.models?.voice, name: SET.voice, on: SET.real }), (t) => toast(t));
const full = () => toast('這台裝置存不下了，請先刪掉一些素材。');
const saveSrc = (s) => (DB.src.set(s.id, s), (s.updated = Date.now()), store.put('src', s).catch(full));
const saveWord = (w) => (DB.word.set(w.id, w), (w.updated = Date.now()), store.put('word', w).catch(full), w);
const dropWord = (id) => (DB.word.delete(id), store.del('word', id));

const allWords = () => [...DB.word.values()];
const inLang = (o) => !SET.lang || !o.lang || o.lang === SET.lang; // 首頁選了要學的語言，就只看那一種
const words = () => allWords().filter(inLang);
const dueList = () => words().filter((w) => srs.isDue(w)).sort((a, b) => !a.reps - !b.reps || a.due - b.due || a.created - b.created);
const name = (l) => T.LANGS[l]?.name || '外文';
const mon = (w) => monster(w.lang, w.w, srs.stage(w), w.reps > 0 && srs.stage(w) === 0);
const GROWN = ['蛋', '剛孵化', '長大了', '最終進化'];
const stageText = (w) => `${GROWN[srs.stage(w)]}・${w.reps ? srs.STAGES[srs.stage(w)] : '新單字'}`;
const inDays = (n) => (n <= 0 ? '今天' : n === 1 ? '明天' : `${n} 天後`);
const when = (due) => {
  const n = srs.daysBetween(Date.now(), due);
  return n < 30 ? inDays(n) : md(due);
};
const okLevel = (l, lv) => T.rank(l, lv) >= T.rank(l, SET.min[l]);
const lvTag = (lv) => (lv ? `<span class="lv">${esc(lv)}</span>` : '');
const rdTag = (w) => (w.rd && w.rd !== w.w ? `<span class="rd">${esc(w.lang === 'en' ? `/${w.rd}/` : w.rd)}</span>` : '');
const sayBtn = (text, lang, hint = '') => `<button class="ico say" data-do="say" data-text="${esc(text)}" data-lang="${lang}"${hint ? ` data-hint="${esc(hint)}"` : ''} aria-label="唸 ${esc(text)}">${I.sound}</button>`;
const sayWord = (w) => (w.lang === 'ja' && w.rd ? sayBtn(w.rd, 'ja', w.w) : sayBtn(w.w, w.lang)); // 日文唸假名才不會唸錯，漢字拿去提示重音
const langTag = () => (SET.lang ? ` <a class="lv" href="#/" aria-label="現在只看${name(SET.lang)}，到首頁可以換">${name(SET.lang)}</a>` : '');
/** 剛加的東西是別種語言：跟著切過去，不然會找不到 */
function follow(langs) {
  const l = [...new Set([langs].flat().filter(Boolean))];
  if (!SET.lang || !l.length || (l.length === 1 && l[0] === SET.lang)) return;
  SET.lang = l.length === 1 ? l[0] : '';
  keepSet();
  toast(SET.lang ? `這是${name(SET.lang)}，幫你切到${name(SET.lang)}了` : '有不同的語言，幫你切到「全部」了');
}
/** 一小塊文字；上面有假名的，用 ruby 標出來 */
function rubyHTML(p) {
  let h = '';
  let at = 0;
  for (const r of p.ruby || []) {
    h += `${esc(p.text.slice(at, r.a))}<ruby>${esc(p.text.slice(r.a, r.b))}<rt>${esc(r.r)}</rt></ruby>`;
    at = r.b;
  }
  return h + esc(p.text.slice(at));
}

let timer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(timer);
  timer = setTimeout(() => t.classList.remove('on'), Math.max(2200, msg.length * 130));
}

// ── 換頁、按鈕 ──
let acts = {}; // 這一頁的按鈕
let dacts = {}; // 彈出視窗的按鈕
let leave = null; // 離開這一頁時要收拾什麼
let player = null;
let watch = null; // 讀原文時，AI 每寫出一句就通知畫面

const PAGES = { '': home, lib: libPage, s: reader, words: wordsPage, w: wordPage, review: reviewPage, study: studyPage, exam: examPage, listen: listenPage, set: setPage };
const TAB = { '': 'home', lib: 'lib', s: 'lib', words: 'words', w: 'words', listen: 'words', review: 'review', study: 'review', exam: 'review', set: 'set' };

function render() {
  leave?.();
  player?.destroy();
  voice.hush();
  leave = player = watch = null;
  acts = {};
  dlg.open && dlg.close();
  document.body.className = '';
  const [page, ...rest] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  const go = PAGES[page] ? page : '';
  $('#tabs').innerHTML =
    `<a class="brand" href="#/">單字怪獸</a>` +
    [['home', '#/', I.home, '首頁'], ['lib', '#/lib', I.lib, '書庫'], ['words', '#/words', I.egg, '圖鑑'], ['review', '#/review', I.star, '複習'], ['set', '#/set', I.gear, '設定']]
      .map(([k, h, i, t]) => `<a href="${h}" ${TAB[go] === k ? 'class="on" aria-current="page"' : ''}>${i}${t}</a>`)
      .join('');
  PAGES[go](...rest);
  scrollTo(0, 0);
}
const go = (h) => (location.hash === h ? render() : (location.hash = h));

const G = {
  prev: () => player?.step(-1),
  next: () => player?.step(1),
  toggle: () => player?.toggle(),
  auto: () => ((SET.auto = player.auto = !player.auto), keepSet(), syncCtl(), toast(player.auto ? '播完會自動接下一句' : '播完一句就停')),
  say(b) {
    if (player?.playing) player.pause();
    voice.say(b.dataset.text, b.dataset.lang, {
      hint: b.dataset.hint,
      wait: (on) => b.classList.toggle('busy', on),
      done: (why) => (why === 'novoice' ? toast(`這台裝置沒有${name(b.dataset.lang)}語音`) : why === 'none' && toast('這個瀏覽器不能朗讀')),
    });
  },
  shutDlg: () => dlg.close(),
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-do], .tk');
  if (!b) return;
  const k = b.dataset.do || 'tk';
  const f = (dlg.contains(b) && dacts[k]) || acts[k] || G[k];
  if (f) f(b, e);
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const k = e.target.dataset.submit;
  ((dlg.contains(e.target) && dacts[k]) || acts[k])?.(e.target);
});
document.addEventListener('change', (e) => {
  const k = e.target.dataset.change;
  if (k === 'times') {
    SET.times = +e.target.value;
    keepSet();
    if (player) player.times = SET.times;
  } else if (k === 'rate') {
    SET.rate = +e.target.value;
    keepSet();
    player?.setRate(SET.rate);
  } else if (k) (dacts[k] || acts[k])?.(e.target);
});
document.addEventListener('input', (e) => acts[e.target.dataset.input]?.(e.target));
document.addEventListener('keydown', (e) => {
  if (dlg.open || e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if (acts.key?.(e)) return e.preventDefault();
  if (!player || e.target.closest('button, a, summary')) return;
  const f = { ' ': 'toggle', ArrowLeft: 'prev', ArrowRight: 'next' }[e.key];
  if (f) {
    e.preventDefault();
    G[f]();
  }
});

function dialog(html, on = {}) {
  dacts = on;
  dlg.innerHTML = html;
  dlg.showModal();
}
dlg.addEventListener('click', (e) => e.target === dlg && dlg.close());
dlg.addEventListener('close', () => {
  dlg.innerHTML = '';
  dacts = {};
});
const sure = (text, yes, on) =>
  dialog(`<form data-submit="yes"><h2>${esc(text)}</h2><div class="row end"><button type="button" class="btn" data-do="shutDlg">取消</button><button class="btn bad">${esc(yes)}</button></div></form>`, {
    yes: () => (dlg.close(), on()),
  });

// ── 播放列 ──
const ctlHTML = () => `<div class="ctl">
  <button class="ico" data-do="prev" aria-label="上一句">${I.prev}</button><button class="btn pri play" data-do="toggle" aria-label="播放">${I.play}</button><button class="ico" data-do="next" aria-label="下一句">${I.next}</button>
  <select data-change="times" id="times" aria-label="每句播幾次">${[[1, '1 次'], [3, '3 次'], [0, '循環']].map(([n, t]) => `<option value="${n}">${t}</option>`).join('')}</select>
  <button class="tog" data-do="auto" aria-label="播完自動接下一句">自動</button>
  <select data-change="rate" id="rate" aria-label="倍速">${[0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => `<option value="${r}" ${r === SET.rate ? 'selected' : ''}>${r} 倍</option>`).join('')}</select>
</div>`;
function syncCtl() {
  if (!player) return;
  if ($('#times')) $('#times').value = player.times;
  $$('[data-do=auto]').forEach((b) => b.setAttribute('aria-pressed', player.auto));
  $$('.play').forEach((b) => ((b.innerHTML = player.playing ? I.pause : I.play), b.setAttribute('aria-label', player.playing ? '暫停' : '播放')));
}
const newPlayer = (on = {}, more = {}) => {
  player = new Player({ screen: $('#screen'), times: SET.times, auto: SET.auto, rate: SET.rate, on: { state: syncCtl, tip: toast, wait: (w) => $$('.play').forEach((b) => b.classList.toggle('busy', w)), ...on }, ...more });
  syncCtl();
  return player;
};
const itemOf = (w) => ({ x: w.x || w.w, lang: w.lang, vid: w.vid && w.t >= 0 ? w.vid : null, t: w.t, e: w.e, id: w.id });

/** 句子，把要學的字塗上底色 */
const lit = (w, cls = 'm' + srs.stage(w), hide = false) =>
  T.pieces(w.x, w.lang, T.marksIn(w.x, w.lang, [{ sf: w.sf }, { sf: w.w }]).slice(0, 1), T.rubyIn(w.x, w.f))
    .map((p) => (p.mark ? `<span class="${cls}">${hide ? esc(p.text) : rubyHTML(p)}</span>` : rubyHTML(p))) // hide：還沒看答案，要學的字不標讀音
    .join('');

// ══ 首頁 ══
const KIND = { yt: '影片', text: '文章', pdf: '書籍', img: '圖片' };
const kindOf = (s) => s.kind || s.type;
const wordsIn = (id) => allWords().filter((w) => w.src === id);
const thumb = (s) => (s.vid ? `<img class="pic" src="https://i.ytimg.com/vi/${esc(s.vid)}/mqdefault.jpg" alt="" loading="lazy">` : `<span class="pic" lang="${s.lang || 'ja'}">${esc((s.parts[0]?.s?.[0]?.x || s.title).slice(0, 3))}</span>`);
const newest = () => [...DB.src.values()].filter(inLang).sort((a, b) => b.created - a.created);
const lastSeen = (s) => Math.max(s.created, POS[s.id]?.at || 0);
/** 看了多少：影片看時間，書看頁數 */
const howFar = (s) => (s.done ? 1 : s.vid ? Math.min(1, (POS[s.id]?.t || 0) / (s.dur || Infinity)) : s.parts.length > 1 && POS[s.id] ? (POS[s.id].p + 1) / s.parts.length : 0);
const farTag = (s) => (s.done ? '<span class="done">看完了</span>' : howFar(s) > 0.01 ? `<span class="bar" role="img" aria-label="看了 ${Math.round(howFar(s) * 100)}%"><i style="width:${howFar(s) * 100}%"></i></span>` : '');

// ── 每天一句、翻譯、照樣造句要用的句子 ──
let thinking = null;
/** 請 AI 替這些字各想一句，存在單字上，用過兩次才換新的 */
async function think(list) {
  await thinking?.catch(() => {});
  const need = list.map((w) => DB.word.get(w.id)).filter((w) => w && (!w.m || w.m.n >= 2)).slice(0, 8);
  if (!need.length) return;
  thinking = ai.sentences({
    ...ai.keys(SET), list: need,
    onObject(o) {
      const w = DB.word.get(need[+o.i]?.id);
      const [x, xz] = [str(o.x, 400), str(o.xz, 400)];
      const sf = w && [str(o.sf), w.w, w.sf].find((c) => c && T.findWord(x, c, w.lang) >= 0);
      if (!sf || !xz) return;
      w.m = { x, xz, sf, pat: str(o.pat, 200), pz: str(o.pz, 60), n: 0, ...(w.lang === 'ja' ? { f: kanaOf(o.f) } : {}) };
      saveWord(w);
    },
  });
  try {
    await thinking;
  } finally {
    thinking = null;
  }
}
/** 這個字的句子：AI 想的，沒有就用原文那一句 */
const modelOf = (w) => DB.word.get(w.id)?.m || (w.x ? { x: w.x, xz: w.xz, sf: w.sf, f: w.f, own: true } : null);
const talk = (x, lang, html) => `<div class="talk"><p class="x" lang="${lang}">${html || esc(x)}</p>${sayBtn(x, lang)}</div>`;
const talkOf = (w, m) => talk(m.x, w.lang, lit({ ...w, x: m.x, sf: m.sf, f: m.f }, 'm0'));
/** 今天的一句是哪個字：最久沒輪到的先，再來是最不熟的。同一天不會變 */
function dayWord() {
  const d = new Date().toDateString();
  const k = SET.lang || 'all';
  const ws = words().filter((w) => w.zh && (ai.ready(SET) || modelOf(w)));
  let w = SET.day?.d === d && ws.find((v) => v.id === SET.day[k]);
  if (!w && ws.length) {
    [w] = ws.sort((a, b) => (a.dayAt || 0) - (b.dayAt || 0) || a.S - b.S || a.created - b.created);
    SET.day = { ...(SET.day?.d === d ? SET.day : { d }), [k]: w.id };
    keepSet();
    saveWord(Object.assign(w, { dayAt: Date.now() }));
  }
  return w || null;
}
function dayHTML(w, err) {
  const m = modelOf(w);
  if (ai.ready(SET) && !w.m && !err) return `<p class="load"><span class="hop">${mon(w)}</span><span>AI 正在想今天的句子…</span></p>`;
  if (!m) return `<p class="warn">${esc(err)}</p><button class="btn small" data-do="dayAgain">再試一次</button>`;
  return `${talkOf(w, m)}${m.xz ? `<details class="fold"><summary>看中文</summary><p class="zh">${esc(m.xz)}</p></details>` : ''}
    <p class="sub"><b lang="${w.lang}">${esc(w.w)}</b> ${esc(w.zh)}${m.pat ? `<br>句型：<span lang="${w.lang}">${esc(m.pat)}</span>${m.pz ? `（${esc(m.pz)}）` : ''}` : ''}</p>
    <div class="row">${m.xz ? `<a class="btn small pri" href="#/exam/w-${w.id}/1/toZh">翻成中文</a>` : ''}<a class="btn small" href="#/exam/w-${w.id}/1/pattern">照樣造句</a></div>`;
}
const size = (s) => (s.type === 'yt' ? (s.dur ? T.mmss(s.dur) : '') : s.parts.length > 1 ? `${s.parts.length} 頁` : `${s.parts[0]?.s.length || 0} 句`);

function home() {
  const ws = words();
  const due = dueList();
  const news = due.filter((w) => !w.reps).length;
  const soon = week(ws).slice(1).find((d) => d.n);
  const team = (due.length ? due : [...ws].sort((a, b) => b.S - a.S)).slice(0, SET.pal ? 4 : 5);
  const list = newest();
  const day = dayWord();
  app.innerHTML = `<div class="wrap home">
    <div class="seg langs" role="radiogroup" aria-label="要學的語言">${[['', '全部'], ...Object.keys(T.LANGS).map((l) => [l, name(l)])].map(([l, t]) => `<button role="radio" data-do="lang" data-l="${l}" aria-checked="${l === SET.lang}">${t}</button>`).join('')}</div>
    <section class="hero"><div class="say-hi">
      <h1>${!ws.length ? '挑一個不認識的字，換一顆蛋' : due.length ? `今天有 ${due.length} 個單字要複習` : '今天都複習完了'}</h1>
      <p>${!ws.length ? '點下面的素材，再點句子裡的字。' : due.length ? [due.length - news && `${due.length - news} 個到了複習的日子`, news && `${news} 個是新單字`].filter(Boolean).join('，') : soon ? `下一次：${soon.day}，${soon.n} 個。` : '接下來 7 天都沒有。'}</p>
      ${ws.length ? `<div class="row">${due.length ? '<a class="btn pri" href="#/study">開始學習</a><a class="btn" href="#/exam/due/10/mix">直接考試</a>' : '<a class="btn pri" href="#/listen">連續聽一遍</a><a class="btn" href="#/review">再考一次</a>'}</div>` : ''}
    </div>
    <div class="scene" id="scene"><canvas class="back" aria-hidden="true"></canvas><div class="team">${SET.pal ? `<span class="hop"><img class="pal" src="${SET.pal}" alt="你的夥伴"></span>` : ''}${
      ws.length ? team.map((w) => `<a class="hop" href="#/w/${w.id}" aria-label="${esc(w.w)}">${mon(w)}</a>`).join('') : ['en', 'ja', 'ko'].map((l, i) => `<span class="hop">${monster(l, 'hello' + i, 0)}</span>`).join('')
    }</div><canvas class="front" aria-hidden="true"></canvas></div></section>
    <section class="add"><h2>加新素材</h2>
      <form data-submit="link"><input type="url" id="url" placeholder="貼上 YouTube 連結" aria-label="YouTube 連結" autocomplete="off" inputmode="url"><button class="btn pri">加入</button></form>
      <div class="kinds"><button class="btn" data-do="article">文章</button><button class="btn" data-do="pdf">書籍</button><button class="btn" data-do="img">圖片</button><button class="btn" data-do="card">自己寫</button></div>
      <input type="file" id="fpdf" accept="application/pdf,.pdf" data-change="pdf" hidden><input type="file" id="fimg" accept="image/*" multiple data-change="img" hidden>
      ${ai.trial() ? '<p class="note">這是試玩版：文章、書籍、圖片都能用，查單字用你的 Claude 帳號。YouTube 要自己貼逐字稿，原聲要等正式版。</p>' : ai.ready(SET) ? '' : '<p class="note">示例現在就能用。要加自己的影片，請先<a href="#/set">填 Gemini 金鑰（API key）</a>，才能自動寫逐字稿、查單字。</p>'}
    </section>
    ${day ? `<section class="daily"><h2>每天一句</h2><div class="quote" id="day">${dayHTML(day)}</div></section>` : ''}
    <section><div class="head" style="margin:0"><h2>最近看的</h2><a class="link" href="#/lib">書庫全部 ${list.length} 份</a></div><div class="list two">${
      list.filter((s) => !s.done).sort((a, b) => lastSeen(b) - lastSeen(a)).slice(0, 4).map((s) => `<a class="item" href="#/s/${s.id}">${thumb(s)}<span><b lang="${s.lang || 'ja'}">${esc(s.title)}</b><span class="sub">${[KIND[kindOf(s)], s.lang && name(s.lang), POS[s.id]?.t > 5 ? `看到 ${T.mmss(POS[s.id].t)}` : size(s)].filter(Boolean).join('・')}</span>${farTag(s)}</span></a>`).join('') || `<p class="sub">還沒有${SET.lang ? name(SET.lang) : ''}素材。</p>`
    }</div></section>
  </div>`;
  leave = mountScene($('#scene'));
  const drawDay = (err) => $('#day') && ($('#day').innerHTML = dayHTML(DB.word.get(day.id) || day, err));
  const askDay = () => think([day]).then(() => drawDay('AI 這次沒想出來。'), (e) => drawDay(ai.explain(e)));
  if (day && ai.ready(SET) && !day.m) askDay();
  acts = {
    lang: (b) => ((SET.lang = b.dataset.l), keepSet(), render(), $('.langs [aria-checked=true]')?.focus({ preventScroll: true })),
    dayAgain: () => (drawDay(), askDay()),
    link(f) {
      const v = $('#url').value.trim();
      const vid = T.ytId(v);
      if (vid) return addVideo(vid);
      if (/^https?:/.test(v)) return dialog(`<form data-submit="shutDlg"><h2>這不是 YouTube 連結</h2><p>一般網頁的連結這一版打不開。請把文章的文字複製下來，按「文章」貼進去。</p><div class="row end"><button class="btn pri">知道了</button></div></form>`, { shutDlg: G.shutDlg });
      if (v.length > 30) return articleDialog(v);
      toast('請貼上 YouTube 的網址');
    },
    article: () => articleDialog(),
    card: cardDialog,
    pdf: (el) => (el.files ? el.files[0] && pdfDialog(el.files[0]) : $('#fpdf').click()),
    img: (el) => (el.files ? el.files.length && addImages([...el.files]) : $('#fimg').click()),
  };
}

// ══ 書庫：匯入過的東西，一頁看完 ══
let shelf = 'all';
let box = ''; // 打開的是哪個資料夾
const folders = () => [...new Set([...(SET.folders || []), ...[...DB.src.values()].map((s) => s.folder)].filter(Boolean))];
/** 新的資料夾名字：空的、重複的不收 */
function newFolder(v) {
  const t = v.trim().slice(0, 20);
  if (!t) return toast('先寫一個名字'), '';
  if (!folders().includes(t)) (SET.folders = [...folders(), t]), keepSet();
  return t;
}
/** 選一份素材要放哪個資料夾，也可以當場開新的 */
function folderDialog(src, done) {
  const put = (f) => ((src.folder = f), saveSrc(src), dlg.close(), toast(f ? `放進「${f}」了` : '拿出資料夾了'), done());
  dialog(
    `<form data-submit="ok"><h2>放進哪個資料夾？</h2><p class="sub">${esc(src.title)}</p><div class="opts">${folders().map((f) => `<button type="button" class="opt ${f === src.folder ? 'yes' : ''}" data-do="put" data-f="${esc(f)}">${esc(f)}</button>`).join('')}${src.folder ? '<button type="button" class="opt" data-do="put" data-f="">不放資料夾</button>' : ''}</div>
    <label>開一個新的<input type="text" id="f-new" maxlength="20" placeholder="例如：建築、旅行"></label><div class="row end"><button type="button" class="btn" data-do="shutDlg">取消</button><button class="btn pri">開新的並放進去</button></div></form>`,
    { put: (b) => put(b.dataset.f), ok: () => ((f) => f && put(f))(newFolder($('#f-new').value)) },
  );
}
const markDone = (s) => ((s.done = s.done ? 0 : Date.now()), saveSrc(s), toast(s.done ? '標記成看完了' : '改回還沒看完'));
function libPage() {
  const paint = () => {
    const all = newest();
    const fs = folders();
    if (box && !fs.includes(box)) box = '';
    const list = all.filter((s) => !box || s.folder === box);
    const n = (k) => list.filter((s) => k === 'all' || kindOf(s) === k).length;
    const show = list.filter((s) => shelf === 'all' || kindOf(s) === shelf).sort((a, b) => !!a.done - !!b.done); // 看完的排後面
    app.innerHTML = `<div class="wrap"><div class="head"><h1>書庫${langTag()}</h1><a class="btn small" href="#/">加新素材</a></div>
      <div class="shelf" role="group" aria-label="分類">${[['all', '全部', I.lib], ['yt', '影片', I.film], ['text', '文章', I.page], ['pdf', '書籍', I.book], ['img', '圖片', I.photo]].map(([k, t, i]) => `<button data-do="shelf" data-k="${k}" aria-pressed="${k === shelf}">${i}<b>${n(k)}</b><span>${t}</span></button>`).join('')}</div>
      <div class="chips boxes" role="group" aria-label="資料夾">${fs.length ? `<button data-do="box" data-f="" class="${box ? '' : 'on'}">不分資料夾</button>` : ''}${fs.map((f) => `<button data-do="box" data-f="${esc(f)}" class="${f === box ? 'on' : ''}">${I.folder}${esc(f)} ${all.filter((s) => s.folder === f).length}</button>`).join('')}<button data-do="newBox">${fs.length ? '' : I.folder}＋新資料夾</button></div>
      ${box ? '<div class="row boxed"><button class="link" data-do="nameBox">改名</button><button class="link" data-do="dropBox">刪除這個資料夾</button></div>' : ''}
      <div class="list two books">${show.map((s) => {
        const ws = wordsIn(s.id);
        const good = ws.filter((w) => srs.stage(w) === 3).length;
        return `<article class="${s.done ? 'over' : ''}"><a class="item" href="#/s/${s.id}">${thumb(s)}<span><b lang="${s.lang || 'ja'}">${esc(s.title)}</b><span class="sub">${[KIND[kindOf(s)], s.lang && name(s.lang), size(s), md(s.created) + '加入'].filter(Boolean).join('・')}</span>${farTag(s)}</span></a>
          <div class="kept">${ws.length ? `<span class="mini">${ws.slice(0, 6).map((w) => `<a href="#/w/${w.id}" aria-label="${esc(w.w)}">${mon(w)}</a>`).join('')}</span><span class="sub">${ws.length} 個字${good ? `，記牢 ${good} 個` : ''}</span>` : '<span class="sub">還沒存單字</span>'}<span class="do"><button class="link" data-do="done" data-id="${s.id}">${s.done ? '改回沒看完' : '標記看完'}</button><button class="link" data-do="folder" data-id="${s.id}">${s.folder ? esc(s.folder) : '放進資料夾'}</button>${ws.length ? `<a class="link" href="#/exam/src-${s.id}/20/mix">考這份</a>` : ''}</span></div></article>`;
      }).join('') || `<div class="empty">${monster('ko', 'shelf', 0)}<p>${box ? '這個資料夾裡還沒有東西。在每份素材下面按「放進資料夾」。' : `這一類還沒有${SET.lang ? name(SET.lang) + '的' : ''}東西。`}</p>${box ? '' : '<a class="btn pri" href="#/">去加素材</a>'}</div>`}</div></div>`;
  };
  const nameDialog = (title, value, ok) => {
    dialog(`<form data-submit="ok"><h2>${title}</h2><label>名字<input type="text" id="f-new" maxlength="20" value="${esc(value)}" placeholder="例如：建築、旅行"></label><div class="row end"><button type="button" class="btn" data-do="shutDlg">取消</button><button class="btn pri">存檔</button></div></form>`, { ok: () => ok($('#f-new').value) });
    $('#f-new').focus();
  };
  /** 改名或刪掉：裡面的素材跟著改，不會不見 */
  const turn = (to) => {
    for (const s of DB.src.values()) if (s.folder === box) (s.folder = to), saveSrc(s);
    SET.folders = [...new Set(folders().map((f) => (f === box ? to : f)).filter(Boolean))];
    keepSet();
    box = to;
    dlg.open && dlg.close();
    paint();
  };
  acts = {
    shelf: (b) => ((shelf = b.dataset.k), paint()),
    box: (b) => ((box = b.dataset.f), paint()),
    newBox: () => nameDialog('新資料夾', '', (v) => ((f) => f && ((box = f), dlg.close(), paint()))(newFolder(v))),
    nameBox: () => nameDialog('改資料夾名字', box, (v) => (v.trim() ? turn(v.trim().slice(0, 20)) : toast('先寫一個名字'))),
    dropBox: () => sure(`刪除資料夾「${box}」？裡面的素材會留在書庫。`, '刪除', () => turn('')),
    done: (b) => (markDone(DB.src.get(b.dataset.id)), paint()),
    folder: (b) => folderDialog(DB.src.get(b.dataset.id), paint),
  };
  paint();
}

const newSrc = (o) => ({ id: store.newId(), lang: '', created: Date.now(), parts: [], ...o });
async function addVideo(vid) {
  const had = [...DB.src.values()].find((s) => s.vid === vid);
  const s = had || newSrc({ type: 'yt', vid, title: 'YouTube 影片' });
  if (!had) await saveSrc(s);
  go('#/s/' + s.id);
}
/** 文字切成一頁一頁，每頁大約 20 句 */
function textParts(text, lang) {
  const parts = [];
  let cur = null;
  for (const x of T.sentences(text, lang)) {
    if (!cur || cur.s.length >= 20 || cur.n > 1300) parts.push((cur = { st: 'plain', s: [], n: 0 }));
    cur.s.push({ x });
    cur.n += x.length;
  }
  return parts;
}
function articleDialog(text = '') {
  dialog(
    `<form data-submit="ok"><h2>貼文章</h2><label>標題<input type="text" id="a-title" placeholder="可以不寫"></label><label>內容<textarea id="a-text" placeholder="把英文、日文或韓文貼在這裡">${esc(text)}</textarea></label><div class="row end"><button type="button" class="btn" data-do="shutDlg">取消</button><button class="btn pri">加入</button></div></form>`,
    {
      async ok() {
        const t = $('#a-text').value.trim();
        if (t.length < 2) return toast('先貼上內容');
        if (T.ytId(t) && t.length < 120) return addVideo(T.ytId(t));
        const lang = T.detectLang(t);
        const parts = textParts(t, lang);
        const s = newSrc({ type: 'text', lang, parts, title: $('#a-title').value.trim() || parts[0].s[0].x.slice(0, 40) });
        await saveSrc(s);
        follow(lang);
        go('#/s/' + s.id);
      },
    },
  );
  $('#a-text').focus();
}
async function addImages(files) {
  toast('正在讀圖片…');
  const parts = [];
  for (const f of files.slice(0, 30)) {
    try {
      parts.push({ st: 'img', img: await shrink(f), s: [] });
    } catch {
      return toast('這種圖片打不開，請換成 JPG、PNG，或截圖');
    }
  }
  const s = newSrc({ type: 'img', parts, title: (files[0].name || '圖片').replace(/\.\w+$/, '') });
  await saveSrc(s);
  go('#/s/' + s.id);
}
async function pdfDialog(file) {
  toast('正在打開 PDF…');
  let doc;
  try {
    doc = await openPdf(file);
  } catch (e) {
    return toast(e?.name === 'PasswordException' ? '這個 PDF 有密碼，打不開' : '這個 PDF 打不開');
  }
  const n = doc.numPages;
  dialog(
    `<form data-submit="ok"><h2>要讀哪幾頁？</h2><p class="sub">${esc(file.name)}，共 ${n} 頁。一次最多 40 頁。</p>
    <div class="three" style="grid-template-columns:1fr 1fr"><label>從第幾頁<input type="number" id="p-a" min="1" max="${n}" value="1"></label><label>到第幾頁<input type="number" id="p-b" min="1" max="${n}" value="${Math.min(n, 10)}"></label></div>
    <p class="note">還沒公開的論文稿不要放進來。用免費金鑰時，Google 可能會拿內容去改進產品。</p>
    <p id="p-now" class="sub" role="status"></p><div class="row end"><button type="button" class="btn" data-do="shutDlg">取消</button><button class="btn pri" id="p-ok">開始</button></div></form>`,
    {
      async ok() {
        const a = Math.min(n, Math.max(1, +$('#p-a').value || 1));
        const b = Math.min(n, a + 39, Math.max(a, +$('#p-b').value || a));
        $('#p-ok').disabled = true;
        const parts = [];
        let lang = '';
        for (let i = a; i <= b; i++) {
          if (!dlg.open) return;
          $('#p-now').textContent = `正在讀第 ${i} 頁…`;
          try {
            const text = await pageText(doc, i).catch(() => ''); // 讀不出文字就當成掃描頁
            if (text) {
              lang ||= T.detectLang(text);
              parts.push({ st: 'plain', page: i, s: T.sentences(text, lang).map((x) => ({ x })) });
            } else parts.push({ st: 'img', page: i, img: await pageImage(doc, i), s: [] });
          } catch {
            parts.push({ st: 'ok', page: i, s: [] });
          }
        }
        const s = newSrc({ type: 'pdf', lang, parts, title: file.name.replace(/\.pdf$/i, '') });
        await saveSrc(s);
        follow(lang);
        doc.loadingTask?.destroy?.();
        go('#/s/' + s.id);
      },
    },
  );
}

// ── 自己寫卡片 ──
function cardDialog() {
  dialog(
    `<form data-submit="ok"><h2>自己寫單字</h2><label>一行一個<textarea id="c-text" placeholder="thrive&#10;貫く，貫穿&#10;금방" style="min-height:150px"></textarea></label>
    <p class="sub">想自己寫意思，就在後面加逗號。${ai.ready(SET) ? '沒寫的部分，AI 會補上意思、讀音、級別和例句。' : '還沒填金鑰，所以意思要自己寫。'}也可以直接貼 Excel 的兩欄。</p>
    <div class="row end"><button type="button" class="btn" data-do="shutDlg">取消</button><button class="btn pri">存起來</button></div></form>`,
    {
      ok() {
        const rows = $('#c-text').value.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 200)
          .map((l) => l.split(/\t|，|,|：|:|\s[-–—]\s/).map((c) => c.trim()).filter(Boolean)).filter((r) => r.length);
        if (!rows.length) return toast('先寫一個單字');
        const added = [];
        for (const [w, ...more] of rows) {
          const lang = T.detectLang(w);
          const zh = more[more.length - 1] || '';
          const had = allWords().find((k) => k.lang === lang && T.norm(k.w) === T.norm(w));
          if (!had) added.push(saveWord({ id: store.newId(), lang, w, sf: w, rd: more.length > 1 ? more[0] : '', lv: '', pos: '', zh, note: '', x: '', xz: '', src: null, created: Date.now() + added.length, ...srs.fresh() }));
        }
        dlg.close();
        toast(added.length ? `得到 ${added.length} 顆蛋！` : '這些單字都已經有了');
        follow(added.map((w) => w.lang));
        go('#/words');
        fill(added.filter((w) => !w.zh || !w.x));
      },
    },
  );
  $('#c-text').focus();
}
async function fill(list) {
  if (!ai.ready(SET) || !list.length) return;
  for (let k = 0; k < list.length; k += 30) {
    const some = list.slice(k, k + 30);
    try {
      await ai.fillCards({
        ...ai.keys(SET), list: some,
        onObject(o) {
          const w = DB.word.get(some[+o.i]?.id);
          if (!w) return;
          const lang = T.LANGS[o.lang] ? o.lang : w.lang;
          const x = w.x || str(o.x, 400);
          const sf = [str(o.sf), w.w].find((c) => T.findWord(x, c, lang) >= 0);
          Object.assign(w, { lang, rd: w.rd || str(o.rd), lv: w.lv || T.level(lang, o.lv), pos: w.pos || str(o.pos, 6), zh: w.zh || str(o.zh, 60), note: w.note || str(o.note), x: sf ? x : '', xz: sf ? str(o.xz, 400) : '', sf: sf || w.w });
          saveWord(w);
        },
      });
    } catch (e) {
      toast(ai.explain(e));
      break;
    }
    if (/^#\/words/.test(location.hash)) render();
  }
}

// ══ AI 在背後做的事：第一步拿到原文，第二步加中文、挑生字 ══
const CHUNK = 600; // 影片每 10 分鐘問一次
const GROUP = 25; // 中文和生字一次補 25 句
const jobs = new Map(); // 「素材/段」或「素材/段#組」→ { run, note, since } 或 { err, code, said }
const videoParts = (dur) => {
  const n = Math.max(1, Math.ceil((dur - 60) / CHUNK));
  return Array.from({ length: n }, (_, k) => ({ a: k * CHUNK, b: k === n - 1 ? Math.ceil(dur) : (k + 1) * CHUNK, st: 'raw', s: [] }));
};
const cleanWords = (list, x, lang) =>
  (Array.isArray(list) ? list : [])
    .filter((a) => Array.isArray(a) && str(a[0]) && str(a[5]) && T.findWord(x, str(a[0]), lang) >= 0)
    .slice(0, 8)
    .map((a) => [str(a[0]), str(a[1]) || str(a[0]), str(a[2]), T.level(lang, a[3]), str(a[4], 6), str(a[5], 60)]);

/** 失敗時記下原因；如果只是太密，過一會兒自己再來，最多三次 */
function fail(id, e, tell, tries = 0) {
  const j = { err: ai.explain(e), code: e.code, said: e.detail, log: e.log, tries };
  jobs.set(id, j);
  if (e.code === 'rate' && tries < 3) {
    j.err = `Google 說問得太快了，${e.retry || 30} 秒後自動繼續。`;
    setTimeout(() => {
      if (jobs.get(id) !== j) return;
      jobs.set(id, { tries: tries + 1, again: true });
      tell();
    }, (e.retry || 30) * 1000);
  }
}
/** 把拿到的字幕重新排成句子；沒變的句子留著，已經有的中文才不會不見 */
function weave(p, lang) {
  p.s = T.cuesToSentences(p.cues, lang).map((s, i) => (p.s[i]?.x === s.x ? Object.assign(p.s[i], { t: s.t, e: s.e }) : s));
}
/** 逐字稿重寫或重新對時以後，存過的單字也要跟著指到對的句子、對的秒數 */
function relink(src, parts = src.parts.map((_, k) => k)) {
  for (const w of wordsIn(src.id)) {
    if (!w.vid || !w.x) continue;
    let best = null;
    const near = src.parts[w.pi]?.s[w.si];
    if (near?.x === w.x) best = [Infinity, w.pi, w.si, near];
    else
      for (const k of parts)
        src.parts[k].s.forEach((s, i) => {
          if (T.findWord(s.x, w.sf, src.lang) < 0) return;
          const [r, n] = T.alike(s.x, w.x);
          if (r >= 0.7 && (!best || n > best[0])) best = [n, k, i, s];
        });
    if (!best) continue;
    const [, pi, si, s] = best;
    const [t, e] = [T.warp(s.t, src.fix), T.warp(s.e, src.fix)];
    if (w.t === t && w.e === e && w.x === s.x && w.pi === pi && w.si === si && (w.xz || !s.zh)) continue;
    saveWord(Object.assign(w, { pi, si, t, e, x: s.x, xz: s.zh || w.xz, f: s.f || (w.x === s.x ? w.f : undefined) }));
  }
}
const kanaOf = (f) => (Array.isArray(f) ? f : []).filter((k) => Array.isArray(k) && str(k[0]) && str(k[1])).slice(0, 60).map((k) => [str(k[0], 20), str(k[1], 40)]);
let fresh = Promise.resolve(); // 模型清單更新好了沒
const idle = (id) => !jobs.has(id) || jobs.get(id).again; // 沒在做、也沒卡住，可以開始

/** 第一步：影片寫逐字稿、圖片認字 */
async function runPart(src, pi) {
  const id = src.id + '/' + pi;
  const p = src.parts[pi];
  if (!p || !idle(id)) return;
  const tries = jobs.get(id)?.tries;
  const job = { run: true, since: Date.now(), note: '' };
  jobs.set(id, job);
  const tell = () => watch?.(src, pi);
  tell();
  try {
    await fresh;
    const opt = { ...ai.keys(SET), min: SET.min, onTry: (t, log) => ((job.note = t), (job.log = log), tell()) };
    if (p.img) {
      const got = [];
      await ai.readImage({
        ...opt, mime: 'image/jpeg', data: await base64(p.img),
        onObject(o) {
          const x = str(o.x, 800);
          if (!x) return;
          if (!src.lang || got.length < 6) src.lang = T.detectLang([...got.map((s) => s.x), x].join(' '));
          got.push({ x, zh: str(o.zh, 800), ...(src.lang === 'ja' ? { f: kanaOf(o.f) } : {}), w: cleanWords(o.w, x, src.lang) });
          p.s = got;
          tell();
        },
      });
      follow(src.lang);
      delete p.img;
      p.st = 'ok';
    } else {
      if (!p.cues) (p.cues = []), (p.s = []);
      let from = p.cues.length ? p.cues[p.cues.length - 1].t : p.a; // 上次寫到一半，就從斷掉的地方接著寫
      for (let round = 0; round < 12 && from < p.b - 1; round++) {
        const had = p.cues.length;
        const r = await ai.transcribe({
          ...opt, vid: src.vid, a: from, b: p.b, first: SET.how,
          onWin: (how) => SET.how !== how && ((SET.how = how), keepSet()),
          onLine(t, x) {
            const last = p.cues[p.cues.length - 1];
            if (t < p.a || (t >= p.b && pi < src.parts.length - 1) || (last && (t < last.t || (t === last.t && T.norm(x) === T.norm(last.x))))) return;
            p.cues.push({ t, x: str(x, 800) });
            if (!src.lang || (p.cues.length < 8 && pi === 0)) {
              const was = src.lang;
              src.lang = T.detectLang(p.cues.map((c) => c.x).join(' '));
              if (!was) follow(src.lang);
            }
            weave(p, src.lang);
            tell();
          },
        });
        p.how = r.plan.id.split('|')[0]; // read：照抄逐字稿的時間；audio、video：AI 用聽的，時間是估的
        if (p.how !== 'read' && r.log.length) src.why = r.log.map(({ how, model, code, s, said }) => ({ how, model, code, s, said }));
        const last = p.cues[p.cues.length - 1];
        if (!r.cut) from = r.upto;
        else if (p.cues.length === had || last.t > p.b - 8) break;
        else from = last.t;
      }
      p.v = 2; // 新的寫法：時間是照抄來的
      if (!T.bare(p.s, src.lang)) (p.v = 3), delete p.cues; // 句子已經分好了；沒分好的留著字幕，下一步斷句要用
      p.st = p.s.length ? 'plain' : 'ok';
      relink(src, [pi]);
    }
    jobs.delete(id);
  } catch (e) {
    fail(id, e, tell, tries);
  }
  await saveSrc(src);
  tell();
}

/** 第二步：給一組句子加中文、挑生字，日文順便標假名 */
async function runWords(src, pi, g) {
  const id = `${src.id}/${pi}#${g}`;
  const p = src.parts[pi];
  const list = p.s.slice(g * GROUP, (g + 1) * GROUP);
  const tries = jobs.get(id)?.tries;
  jobs.set(id, { run: true, since: Date.now() });
  const tell = () => watch?.(src, pi, g);
  tell();
  try {
    await ai.annotate({
      ...ai.keys(SET), min: SET.min, lang: src.lang, list: list.map((s) => s.x),
      onObject(o) {
        const s = list[+o.i];
        if (!s || !str(o.zh)) return;
        s.zh = str(o.zh, 800);
        if (src.lang === 'ja') s.f = kanaOf(o.f);
        s.w = cleanWords(o.w, s.x, src.lang);
        tell();
      },
    });
    list.forEach((s) => (s.zh ??= '')); // AI 漏掉的就算了，免得一直重問
    jobs.delete(id);
    if (p.st === 'plain' && p.s.every((s) => s.zh !== undefined)) p.st = 'ok';
    relink(src, [pi]);
  } catch (e) {
    fail(id, e, tell, tries);
  }
  await saveSrc(src);
  tell();
}
/** 逐字稿沒有標點、好幾句黏在一起：請 AI 斷句，時間照原本的字幕對回去 */
const needCut = (src, p) => src.type === 'yt' && p.v === 2 && p.st !== 'raw' && T.bare(p.s, src.lang);
async function runCut(src, pi) {
  const id = `${src.id}/${pi}#cut`;
  const p = src.parts[pi];
  const tries = jobs.get(id)?.tries;
  jobs.set(id, { run: true, since: Date.now() });
  const tell = (all) => watch?.(src, pi, all);
  tell();
  try {
    const cues = p.cues || p.s.map(({ t, x }) => ({ t, x }));
    let text = '';
    await ai.punctuate({ ...ai.keys(SET), lang: src.lang, text: cues.map((c) => c.x).join(src.lang === 'ja' ? '\n' : ' '), onText: (t) => (text += t) });
    const s = T.recut(cues, text.split('\n'), src.lang);
    if (s) {
      p.s = s;
      p.st = 'plain';
    }
    p.v = 3; // 對不上就留著原來的，不要一直重問
    delete p.cues;
    relink(src, [pi]);
    jobs.delete(id);
  } catch (e) {
    if (['bad', 'empty', 'blocked', 'model'].includes(e.code)) p.v = 3;
    fail(id, e, () => tell('all'), tries);
  }
  await saveSrc(src);
  tell('all');
}
/** 以前加的日文：中文已經有了，只補假名 */
async function runKana(src, pi, g) {
  const id = `${src.id}/${pi}#${g}k`;
  const list = src.parts[pi].s.slice(g * GROUP, (g + 1) * GROUP).filter(noKana);
  const tries = jobs.get(id)?.tries;
  jobs.set(id, { run: true, since: Date.now() });
  const tell = () => watch?.(src, pi, g);
  try {
    await ai.furigana({ ...ai.keys(SET), list: list.map((s) => s.x), onObject: (o) => list[+o.i] && ((list[+o.i].f = kanaOf(o.f)), tell()) });
    list.forEach((s) => (s.f ??= []));
    jobs.delete(id);
    relink(src, [pi]);
  } catch (e) {
    fail(id, e, tell, tries);
  }
  await saveSrc(src);
  tell();
}
const noKana = (s) => s.zh !== undefined && s.f === undefined && T.hasHan(s.x);

// ══ 讀原文 ══
function reader(id) {
  const src = DB.src.get(id);
  if (!src) return location.replace('#/');
  const yt = src.type === 'yt';
  let pi = 0; // 文章、書籍、圖片一次看一頁；影片是整部接成一長條
  let flat = [];
  let cur = null; // 點開的字：{ p, si, a, b, sf, item, word, busy, err }
  let alive = true; // 換到別頁就變成假，晚到的結果不能再畫到畫面上
  document.body.className = 'reading' + (SET.zh ? '' : ' nozh');
  app.innerHTML = `<div class="reader ${yt ? '' : 'plain'}">
    <div class="side" id="side">
      <div class="rtop"><a class="ico" href="#/lib" aria-label="回到書庫">${I.back}</a><b lang="${src.lang || 'ja'}" id="title">${esc(src.title)}</b><button class="tog" data-do="kana" id="kana" aria-pressed="${SET.kana}" aria-label="漢字上面的假名" hidden>假名</button><button class="tog" data-do="zh" aria-pressed="${SET.zh}" aria-label="中文字幕">中文</button><button class="ico" data-do="menu" aria-label="更多">${I.more}</button></div>
      ${yt ? '<div class="screen" id="screen"></div>' : ''}${ctlHTML()}
      <div id="tune" class="note" hidden></div>
      <aside id="sheet" hidden aria-live="polite"></aside>
    </div>
    <div class="text"><div class="chips" id="chips" role="group" aria-label="頁"></div><div class="state" id="state"></div><div class="lines" id="lines"></div><div class="state" id="more"></div><div class="state" id="fin"></div></div>
  </div>`;
  newPlayer({ index, state: () => (syncCtl(), keep()) });

  const part = () => src.parts[pi];
  const can = (p) => (p.st === 'raw' ? ai.hears(SET) : ai.ready(SET)); // 影片只有 Gemini 能直接聽
  const shown = () => (yt ? src.parts.map((_, k) => k) : src.parts[pi] ? [pi] : []);
  const line = (p, si) => $(`.line[data-p="${p}"][data-i="${si}"]`);
  const at = (b) => {
    const l = b.closest('.line');
    return [+l.dataset.p, +l.dataset.i];
  };

  function load() {
    const was = player.items[player.i];
    flat = src.parts.flatMap((p, a) => (p.s || []).map((s, b) => ({ pi: a, si: b, x: s.x, lang: src.lang, vid: yt && s.t >= 0 ? src.vid : null, t: T.warp(s.t, src.fix), e: T.warp(s.e, src.fix) })));
    player.setItems(flat);
    player.i = !was ? -1 : yt && was.t >= 0 ? flat.findLastIndex((f) => f.t <= was.t + 0.05) : flat.findIndex((f) => f.pi === was.pi && f.si === was.si); // 影片重新斷句後，用時間找回原來那句
  }
  function index(i) {
    const f = flat[i];
    if (!f) return;
    if (!yt && f.pi !== pi) {
      pi = f.pi;
      paint();
    }
    $$('.line.on').forEach((n) => n.classList.remove('on'));
    const el = line(f.pi, f.si);
    el?.classList.add('on');
    el?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    keep();
    want();
  }
  /** 記住看到哪裡 */
  function keep() {
    if (!alive) return;
    const f = flat[player.i];
    if (!yt) return void (f && keepPos(src.id, { p: f.pi, i: f.si }));
    const t = player.now();
    if (t > 0) keepPos(src.id, { t: Math.round(t * 10) / 10 });
  }
  /** 回到上次的地方：畫面捲過去，播放鍵也從那一句開始 */
  function resume() {
    const was = POS[src.id];
    if (!was) return 0;
    const t = yt && was.t > 5 && was.t < (src.dur || Infinity) - 8 ? was.t : 0;
    let k = -1;
    if (!yt) k = flat.findIndex((f) => f.pi === was.p && f.si === was.i);
    else if (t) flat.forEach((f, n) => f.t <= t + 0.2 && (k = n));
    const f = flat[k];
    if (f && (!yt || f.e > t - 60)) {
      player.i = k;
      const show = () => {
        const el = alive && !player.playing && line(f.pi, f.si);
        if (!el) return;
        el.classList.add('on');
        el.scrollIntoView({ block: 'center' });
      };
      requestAnimationFrame(show);
      setTimeout(show, 150); // 還沒畫過的句子高度是估的，再對準一次
    }
    if (t) toast(`從上次的 ${T.mmss(t)} 繼續`);
    return t;
  }

  // ── 畫句子：25 句一組，看不到的組瀏覽器不用算，一小時的影片也滑得動 ──
  let saved = [];
  function xHTML(s) {
    const cands = [
      ...saved.flatMap((w) => [w.sf, w.w].filter((v, i, a) => v && a.indexOf(v) === i).map((sf) => ({ sf, pri: 0, id: w.id, cls: 'm' + srs.stage(w) }))),
      ...(s.q || []).map((q, n) => ({ sf: q.sf, pri: 1, k: 'q' + n, cls: SET.hint ? 'hint' : '' })),
      ...(s.w || []).map((a, n) => ({ sf: a[0], pri: 1, k: 'w' + n, cls: SET.hint && (okLevel(src.lang, a[3]) || !a[3]) ? 'hint' : '' })),
    ];
    return T.pieces(s.x, src.lang, T.marksIn(s.x, src.lang, cands), T.rubyIn(s.x, s.f))
      .map((p) => (p.word ? `<span class="tk ${p.mark?.cls || ''}" data-a="${p.a}" data-b="${p.b}"${p.mark?.id ? ` data-id="${p.mark.id}"` : ''}${p.mark?.k ? ` data-k="${p.mark.k}"` : ''}>${rubyHTML(p)}</span>` : rubyHTML(p)))
      .join('');
  }
  const lineHTML = (k, i) => {
    const s = src.parts[k].s[i];
    return `<div class="line" data-p="${k}" data-i="${i}" data-n="${s.x.length}"><button class="ts" data-do="line" aria-label="播放第 ${i + 1} 句">${s.t >= 0 ? T.mmss(T.warp(s.t, src.fix)) : I.play}</button><div><p class="x" lang="${src.lang}">${xHTML(s)}</p>${s.zh ? `<p class="zh">${esc(s.zh)}</p>` : ''}</div></div>`;
  };
  function grpInner(k, g) {
    const n = src.parts[k].s.length;
    const j = [`${g}`, `${g}k`].map((q) => jobs.get(`${src.id}/${k}#${q}`)).find((q) => q?.err);
    let h = j ? `<p class="gnote">這幾句的${jobs.get(`${src.id}/${k}#${g}`)?.err ? '中文' : '假名'}還沒補上。${esc(j.err)} <button class="link" data-do="redoGrp" data-p="${k}" data-g="${g}">再試一次</button></p>` : '';
    for (let i = g * GROUP; i < Math.min(n, (g + 1) * GROUP); i++) h += lineHTML(k, i);
    return h;
  }
  const seen = new Set(); // 現在畫面上看得到哪幾組
  const io = new IntersectionObserver((es) => {
    for (const e of es) {
      const key = e.target.dataset.p + '#' + e.target.dataset.g;
      e.isIntersecting ? seen.add(key) : seen.delete(key);
    }
    want();
  }, { rootMargin: '300px' });
  function addGrp(k, g) {
    const el = document.createElement('section');
    el.className = 'grp';
    el.dataset.p = k;
    el.dataset.g = g;
    el.innerHTML = grpInner(k, g);
    $('#lines').append(el);
    io.observe(el);
  }
  const grp = (k, g) => $(`.grp[data-p="${k}"][data-g="${g}"]`);
  function paintLines() {
    saved = allWords().filter((w) => w.lang === src.lang);
    io.disconnect();
    seen.clear();
    $('#lines').replaceChildren();
    for (const k of shown()) for (let g = 0; g * GROUP < src.parts[k].s.length; g++) addGrp(k, g);
    remark();
  }
  /** 只把新寫出來的句子接到後面 */
  function grow() {
    for (const k of shown()) {
      const n = src.parts[k].s.length;
      let have = $$(`.line[data-p="${k}"]`).length;
      if (have > n) return paintLines();
      // 正在寫的最後幾句，會因為後面又來了字而變長或重切
      for (let i = Math.max(0, have - 8); i < have; i++) {
        const el = line(k, i);
        if (el && +el.dataset.n !== src.parts[k].s[i].x.length) el.outerHTML = lineHTML(k, i);
      }
      for (; have < n; have++) {
        const g = Math.floor(have / GROUP);
        const el = grp(k, g);
        el ? el.insertAdjacentHTML('beforeend', lineHTML(k, have)) : addGrp(k, g);
        if (!el) have = Math.min(n, (g + 1) * GROUP) - 1;
      }
    }
  }
  function paintGrp(k, g) {
    const el = grp(k, g);
    if (el) el.innerHTML = grpInner(k, g);
    remark();
  }
  /** 存了或刪了一個字，只重畫有這個字的句子 */
  function repaintWord(w) {
    saved = allWords().filter((k) => k.lang === src.lang);
    for (const k of shown())
      src.parts[k].s.forEach((s, i) => {
        if ([w.sf, w.w].some((v) => T.findWord(s.x, v, src.lang) >= 0)) {
          const x = $('.x', line(k, i) || undefined);
          if (x && line(k, i)) x.innerHTML = xHTML(s);
        }
      });
    remark();
  }
  function remark() {
    const f = flat[player.i];
    if (f && player.playing) line(f.pi, f.si)?.classList.add('on');
    $$('.sel').forEach((n) => n.classList.remove('sel'));
    const l = cur && line(cur.p, cur.si);
    if (l) $$('.tk', l).forEach((n) => +n.dataset.a >= cur.a && +n.dataset.b <= cur.b && n.classList.add('sel'));
  }

  // ── 現在做到哪裡 ──
  const label = (p, k) => (p.page ? `第 ${p.page} 頁` : `第 ${k + 1} ${src.type === 'img' ? '張' : '頁'}`);
  function picksHTML() {
    if (!SET.hint) return ''; // 平常只標收藏的單字
    const dup = new Set();
    const list = [];
    for (const k of shown())
      src.parts[k].s.forEach((s, si) => (s.w || []).forEach((a, n) => {
        const w = T.norm(a[1]);
        if (dup.has(w) || !(okLevel(src.lang, a[3]) || !a[3])) return;
        dup.add(w);
        list.push({ a, k, si, n, had: saved.some((v) => T.norm(v.w) === w) });
      }));
    if (!list.length) return '';
    const left = list.filter((l) => !l.had).length;
    const was = $('.picks')?.open;
    return `<details class="picks" ${was ? 'open' : ''}><summary>挑出 ${list.length} 個 ${esc(SET.min[src.lang] || '')} 以上的字</summary><ul>${list.slice(0, 80)
      .map((l) => `<li><span><b lang="${src.lang}">${esc(l.a[1])}</b>${lvTag(l.a[3])} ${esc(l.a[5])}</span>${l.had ? '<span class="sub">已經有了</span>' : `<button class="btn small" data-do="pick" data-p="${l.k}" data-si="${l.si}" data-n="${l.n}">存</button>`}</li>`)
      .join('')}</ul>${left > 1 && left <= 30 ? `<button class="btn small all" data-do="pickAll">全部存起來（${left} 顆蛋）</button>` : ''}</details>`;
  }
  const loading = (t, since, more = '') => `<div class="note"><p class="load"><span class="hop">${monster('ja', 'busy', 1)}</span><span>${t}${since ? `<span class="sub" data-since="${since}"></span>` : ''}</span></p>${more}</div>`;
  const paste = '<button class="btn small" data-do="paste">貼上逐字稿</button>';
  const why = (log) => (log?.length ? `<details class="fold why"><summary>前面 ${log.length} 次為什麼不行</summary><ol>${log.map((l) => `<li>${esc(l.how)}（${esc(l.model)}，${l.s} 秒）：${esc(l.said || l.code)}</li>`).join('')}</ol><button class="btn small" data-do="copyWhy">複製</button></details>` : '');
  function jobHTML(k) {
    const p = src.parts[k];
    const j = jobs.get(src.id + '/' + k);
    if (j?.run) return loading(p.img ? '正在認字…' : `${j.note || '正在讀逐字稿'}${p.a || p.s.length ? `，寫到 ${T.mmss(p.s.length ? p.s[p.s.length - 1].t : p.a)}` : ''}`, j.since, why(j.log));
    if (j?.err) return `<div class="note"><p class="warn">${esc(j.err)}</p>${j.log?.length ? why(j.log) : j.said ? `<p class="sub">Google 的回覆：${esc(j.said)}</p>` : ''}<div class="row"><button class="btn small pri" data-do="again" data-p="${k}">再試一次</button>${j.code === 'key' || j.code === 'model' ? '<a class="btn small" href="#/set">去設定</a>' : ''}${yt ? paste : ''}</div></div>`;
    if ((p.st === 'raw' || p.st === 'img') && !can(p))
      return `<div class="note"><p>${ai.trial() ? '試玩版不能直接聽影片，請貼上 YouTube 自己的逐字稿。' : yt ? '還沒有逐字稿。填好金鑰就會自動寫；也可以貼上 YouTube 自己的逐字稿。' : '要填好金鑰，才能認出圖片裡的字。'}</p><div class="row">${ai.trial() ? '' : '<a class="btn small pri" href="#/set">去填金鑰</a>'}${yt ? paste : ''}</div></div>`;
    return '';
  }
  const drawn = ['', ''];
  function status() {
    const top = $('#state');
    const more = $('#more');
    const any = shown().some((k) => src.parts[k].s.length);
    let t = '';
    let m = '';
    if (!src.parts.length) t = loading('正在打開影片…');
    else {
      const k = yt ? src.parts.findIndex((p) => p.st === 'raw') : pi;
      const h = k >= 0 ? jobHTML(k) : '';
      any ? (m = h) : (t = h);
      if (any) {
        t = picksHTML();
        if (yt && k < 0 && !src.fix && !src.okTime && src.parts.some((p) => !p.v)) t += `<div class="note"><p>這份是舊方法寫的，秒數可能不準。${ai.hears(SET) ? '重抓一次就會照影片本來的時間。' : '可以自己對一下。'}</p><div class="row">${ai.hears(SET) ? '<button class="btn small pri" data-do="redo">重抓逐字稿</button>' : ''}<button class="btn small" data-do="tune">自己對時</button><button class="btn small" data-do="okTime">時間是準的</button></div></div>`;
        else if (yt && k < 0 && !src.fix && !src.okTime && src.parts.some((p) => p.how && p.how !== 'read')) t += `<div class="note"><p>這部拿不到現成的逐字稿，是 AI 用聽的，秒數可能差一點。想要最準，請用電腦貼上 YouTube 的逐字稿。</p>${why(src.why)}<div class="row">${paste}<button class="btn small" data-do="tune">自己對時</button><button class="btn small" data-do="okTime">時間是準的</button></div></div>`;
        if (!ai.ready(SET) && shown().some((q) => src.parts[q].st === 'plain')) t += `<div class="note"><p>${ai.trial() ? '現在連不上 Claude，所以沒有中文。' : '填好金鑰，就會自動加上中文、挑出生字。'}</p>${ai.trial() ? '' : '<div class="row"><a class="btn small pri" href="#/set">去填金鑰</a></div>'}</div>`;
        else if ([...jobs].some(([q, j]) => j.run && q.startsWith(src.id + '/') && q.endsWith('#cut'))) t += '<p class="gnote">正在一句一句分開…</p>';
        else if ([...jobs].some(([q, j]) => j.run && q.startsWith(src.id + '/') && q.includes('#')) && !t) t = '<p class="gnote">正在補上中文…</p>';
        const cutErr = [...jobs].find(([q, j]) => j.err && q.startsWith(src.id + '/') && q.endsWith('#cut'));
        if (cutErr) t += `<p class="gnote">句子還沒分開。${esc(cutErr[1].err)} <button class="link" data-do="recut">再試一次</button></p>`;
      } else if (!h && src.parts.every((p) => p.st === 'ok')) t = `<div class="note"><p>${yt ? '這部影片裡沒聽到有人說話。' : '這一頁沒有文字。'}</p>${yt ? `<div class="row">${paste}</div>` : ''}</div>`;
    }
    // 內容真的變了才重畫，打開的「為什麼不行」才不會自己關起來
    if (drawn[0] !== t) top.innerHTML = drawn[0] = t;
    if (drawn[1] !== m) more.innerHTML = drawn[1] = m;
    $('#kana').hidden = src.lang !== 'ja';
    $('#fin').innerHTML = any && (!yt || !src.parts.some((p) => p.st === 'raw')) ? `<button class="btn small ${src.done ? '' : 'pri'}" data-do="done">${src.done ? '看完了，改回沒看完' : '看完了，標記起來'}</button>` : '';
    tick();
  }
  const tick = () => $$('[data-since]').forEach((n) => (n.textContent = `（${Math.round((Date.now() - n.dataset.since) / 1000)} 秒）`));
  const clock = setInterval(tick, 1000);

  function paint() {
    $('#chips').hidden = yt || src.parts.length < 2;
    $('#chips').innerHTML = $('#chips').hidden ? '' : src.parts.map((p, k) => `<button data-do="part" data-k="${k}" class="${k === pi ? 'on' : ''}">${label(p, k)}</button>`).join('');
    paintLines();
    status();
    want();
  }

  /** 該叫 AI 做事了嗎：逐字稿一段一段往下寫；中文只補看得到的地方 */
  function want() {
    if (!alive || !src.parts.length) return;
    const k = yt ? src.parts.findIndex((p) => p.st === 'raw') : part()?.st === 'img' ? pi : -1;
    if (k >= 0 && can(src.parts[k]) && idle(src.id + '/' + k)) runPart(src, k);
    if (!ai.ready(SET) || [...jobs].some(([q, j]) => j.run && q.startsWith(src.id + '/') && q.includes('#'))) return;
    const c = src.parts.findIndex((p, n) => needCut(src, p) && idle(`${src.id}/${n}#cut`));
    if (c >= 0) return void runCut(src, c);
    const kana = SET.kana && src.lang === 'ja';
    const f = player.playing && flat[player.i];
    const near = [...seen].map((q) => q.split('#').map(Number)).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    for (const [p, g] of [...(f ? [[f.pi, Math.floor(f.si / GROUP)]] : []), ...near]) {
      const q = src.parts[p];
      if (!q || needCut(src, q) || (q.st === 'raw' && ((g + 1) * GROUP + 8 > q.s.length || T.bare(q.s, src.lang)))) continue; // 還沒斷好句、或這組還沒寫滿，等一下
      if (idle(`${src.id}/${p}#${g}`) && q.s.slice(g * GROUP, (g + 1) * GROUP).some((s) => s.zh === undefined)) return void runWords(src, p, g);
      if (kana && idle(`${src.id}/${p}#${g}k`) && q.s.slice(g * GROUP, (g + 1) * GROUP).some(noKana)) return void runKana(src, p, g);
    }
  }

  const dirty = new Set();
  let soon = 0;
  watch = (s, k, g) => {
    if (!alive || s !== src) return;
    dirty.add(g === undefined ? 'part' : g === 'all' ? 'all' : `${k}#${g}`);
    soon ||= requestAnimationFrame(() => {
      soon = 0;
      if (!alive) return;
      load();
      $('#title').lang = src.lang || 'ja';
      if (dirty.has('all')) paintLines();
      else if (dirty.has('part')) grow();
      for (const d of dirty) if (d.includes('#')) paintGrp(...d.split('#').map(Number));
      dirty.clear();
      status();
      want();
    });
  };

  // ── 點開一個字 ──
  function openAt(p, si, a, b, id, k) {
    const s = src.parts[p].s[si];
    const sf = s.x.slice(a, b);
    cur = { p, si, a, b, sf };
    cur.word = id ? DB.word.get(id) : saved.find((w) => T.norm(w.sf) === T.norm(sf) || T.norm(w.w) === T.norm(sf));
    if (!cur.word) {
      const w = k?.[0] === 'w' ? s.w[+k.slice(1)] : null;
      cur.item = w ? fromW(w) : k?.[0] === 'q' ? s.q[+k.slice(1)] : (s.q || []).find((q) => q.sf === sf);
    }
    remark();
    sheet();
    if (innerWidth < 860) line(p, si).scrollIntoView({ block: 'start' });
    if (!cur.word && !cur.item) find();
  }
  function shut() {
    cur = null;
    $('#sheet').hidden = true;
    remark();
  }
  function sheet(pop) {
    const box = $('#sheet');
    if (!cur) return;
    const it = cur.word ? { ...cur.word, base: cur.word.w } : cur.item || { base: cur.sf };
    const lang = src.lang;
    const w = { lang, w: it.base, rd: it.rd };
    box.hidden = false;
    box.innerHTML = `<button class="ico shut" data-do="shut" aria-label="關閉">${I.shut}</button>
      <div class="wtop"><span class="${pop ? 'pop' : ''}">${cur.word ? mon(cur.word) : monster(lang, it.base, 0)}</span>
        <div><div class="big" lang="${lang}">${esc(it.base)}</div><div class="meta">${rdTag(w)}${sayWord(w)}${lvTag(it.lv)}</div></div></div>
      ${it.zh ? `<p class="mean">${it.pos ? `<small>${esc(it.pos)}</small>` : ''}${esc(it.zh)}</p>${it.note ? `<p class="sub">${esc(it.note)}</p>` : ''}` : ''}
      ${cur.busy ? '<p class="load" style="margin-top:10px">查詢中…</p>' : ''}
      ${cur.err ? `<p class="${cur.err === 'key' ? '' : 'warn'}" style="margin-top:8px">${cur.err !== 'key' ? esc(cur.err) : ai.trial() ? '現在連不上 Claude，先自己寫意思：' : '填好 Gemini 金鑰，點字就會自動出現意思。也可以自己寫：'}</p><input type="text" id="mine" placeholder="自己寫中文意思" aria-label="中文意思" style="margin-top:10px">` : ''}
      <div class="row">${
        cur.word
          ? `<span class="sub">${stageText(cur.word)}，${when(cur.word.due)}複習</span><a class="btn small" href="#/w/${cur.word.id}">看記憶曲線</a><button class="btn small bad" data-do="drop">刪除</button>`
          : cur.busy ? '' : `<button class="btn pri" data-do="save">存起來，換一顆蛋</button>${cur.err ? (cur.err === 'key' && !ai.trial() ? '<a class="btn" href="#/set">去填金鑰</a>' : '<button class="btn" data-do="find">再查一次</button>') : ''}`
      }</div>
      ${cur.word ? '' : '<div class="row ext"><button class="link" data-do="ext" data-d="-1">連前一個字</button><button class="link" data-do="ext" data-d="1">連後一個字</button></div>'}`;
  }
  async function find() {
    const me = cur;
    const s = src.parts[me.p].s[me.si];
    if (!ai.ready(SET)) {
      me.err = 'key';
      return sheet();
    }
    me.busy = true;
    me.err = '';
    sheet();
    try {
      const r = await ai.lookup({ ...ai.keys(SET), x: s.x, sf: me.sf });
      const wide = str(r.sf);
      const sf = wide.includes(me.sf) && T.findWord(s.x, wide, src.lang) >= 0 ? wide : me.sf;
      const item = { sf, base: str(r.base) || sf, rd: str(r.rd).replace(/^\/|\/$/g, ''), lv: T.level(src.lang, r.lv), pos: str(r.pos, 6), zh: str(r.zh, 60), note: str(r.note) };
      s.q = [...(s.q || []).filter((q) => q.sf !== sf), item];
      saveSrc(src);
      if (cur !== me || !alive) return;
      if (sf !== me.sf) {
        me.a = T.findWord(s.x, sf, src.lang);
        me.b = me.a + sf.length;
        me.sf = sf;
      }
      me.item = item;
      me.word = saved.find((w) => T.norm(w.w) === T.norm(item.base));
      me.busy = false;
      repaintWord({ sf, w: sf });
      sheet();
    } catch (e) {
      me.busy = false;
      me.err = ai.explain(e);
      if (cur === me && alive) sheet();
    }
  }
  function addWord(p, si, it) {
    const s = src.parts[p].s[si];
    const had = saved.find((w) => T.norm(w.w) === T.norm(it.base));
    if (had) return had;
    const w = saveWord({ id: store.newId(), lang: src.lang, w: it.base, sf: it.sf, rd: it.rd || '', lv: it.lv || '', pos: it.pos || '', zh: it.zh, note: it.note || '', src: src.id, pi: p, si, x: s.x, xz: s.zh || '', f: s.f, vid: yt ? src.vid : null, t: T.warp(s.t, src.fix), e: T.warp(s.e, src.fix), created: Date.now(), ...srs.fresh() });
    saved.push(w);
    navigator.storage?.persist?.();
    repaintWord(w);
    return w;
  }
  const fromW = (a) => ({ sf: a[0], base: a[1], rd: a[2], lv: a[3], pos: a[4], zh: a[5], note: '' });
  // ── 對時：聽到哪一句，就按那一句的時間 ──
  let tuning = false;
  function tuneBar() {
    const d = src.fix?.[src.fix.length - 1]?.d;
    $('#tune').hidden = !tuning;
    $('#tune').innerHTML = !tuning ? '' : `<p>${src.fix ? `對好了，移動了 ${d > 0 ? '+' : ''}${d.toFixed(1)} 秒。後面如果又跑掉，播到後面再按一次。` : '讓影片播著，聽到哪一句開頭，就按那一句左邊的時間。整部會一起移動。'}</p><div class="row"><button class="btn small pri" data-do="tuneOk">${src.fix ? '好了' : '取消'}</button>${src.fix ? '<button class="btn small" data-do="tuneNo">回到原本的時間</button>' : ''}</div>`;
  }
  function retime() {
    relink(src);
    saveSrc(src);
    load();
    $$('.line').forEach((el) => {
      const s = src.parts[+el.dataset.p].s[+el.dataset.i];
      if (s.t >= 0) $('.ts', el).textContent = T.mmss(T.warp(s.t, src.fix));
    });
    tuneBar();
    status();
  }
  const rewrite = () => sure('重抓整份逐字稿？存起來的單字不會不見，會自動對到新的時間。', '重抓', () => {
    clearJobs();
    src.parts = videoParts(src.dur || CHUNK);
    delete src.fix;
    delete src.why;
    delete src.okTime;
    saveSrc(src);
    shut();
    load();
    paint();
  });
  const pickOf = (b) => addWord(+b.dataset.p, +b.dataset.si, fromW(src.parts[+b.dataset.p].s[+b.dataset.si].w[+b.dataset.n]));

  acts = {
    line(b) {
      const [p, si] = at(b);
      if (tuning) {
        const now = player.now();
        if (!(now > 0)) return toast('先讓影片播著，再按');
        const { t } = src.parts[p].s[si];
        src.fix = [...(src.fix || []).filter((f) => Math.abs(f.t - t) > 20), { t, d: +(now - 0.3 - t).toFixed(2) }].sort((x, y) => x.t - y.t); // 手按下去大約慢 0.3 秒
        return retime();
      }
      player.play(flat.findIndex((f) => f.pi === p && f.si === si));
    },
    tk: (b) => openAt(...at(b), +b.dataset.a, +b.dataset.b, b.dataset.id, b.dataset.k),
    shut, find,
    zh: (b) => ((SET.zh = !SET.zh), keepSet(), document.body.classList.toggle('nozh', !SET.zh), b.setAttribute('aria-pressed', SET.zh)),
    kana: (b) => ((SET.kana = !SET.kana), keepSet(), applySize(), b.setAttribute('aria-pressed', SET.kana), want()),
    done: () => (markDone(src), status()),
    redo: rewrite,
    recut() {
      [...jobs.keys()].filter((k) => k.startsWith(src.id + '/') && k.endsWith('#cut')).forEach((k) => jobs.delete(k));
      src.parts.forEach((p) => p.v === 3 && T.bare(p.s, src.lang) && (p.v = 2));
      status();
      want();
    },
    okTime: () => ((src.okTime = true), saveSrc(src), status()),
    tune() {
      dlg.open && dlg.close();
      if (!player.yt || player.fail) return toast('影片打不開，沒辦法對時');
      tuning = true;
      tuneBar();
      player.roll();
    },
    tuneOk: () => ((tuning = false), tuneBar()),
    tuneNo: () => (delete src.fix, retime()),
    part: (b) => ((pi = +b.dataset.k), keepPos(src.id, { p: pi, i: 0 }), shut(), paint()),
    again: (b) => (jobs.delete(src.id + '/' + b.dataset.p), status(), want()),
    redoGrp: (b) => (jobs.delete(`${src.id}/${b.dataset.p}#${b.dataset.g}`), paintGrp(+b.dataset.p, +b.dataset.g), want()),
    save() {
      const it = cur.item || { sf: cur.sf, base: cur.sf, zh: $('#mine')?.value.trim() };
      if (!it.zh) return toast('先寫一下意思');
      cur.word = addWord(cur.p, cur.si, it);
      toast('得到一顆蛋！');
      status();
      sheet(true);
    },
    drop() {
      const w = cur.word;
      const yes = () => (dropWord(w.id), shut(), repaintWord(w), status(), toast('刪掉了'));
      w.reps ? sure(`刪除「${w.w}」和它的複習記錄？`, '刪除', yes) : yes();
    },
    ext(b) {
      const { p, si } = cur;
      const s = src.parts[p].s[si];
      const tk = T.tokens(s.x, src.lang).filter((t) => t.word);
      const n = +b.dataset.d < 0 ? tk.filter((t) => t.b <= cur.a).pop() : tk.find((t) => t.a >= cur.b);
      if (!n) return;
      const a = Math.min(cur.a, n.a);
      const z = Math.max(cur.b, n.b);
      cur = { p, si, a, b: z, sf: s.x.slice(a, z) };
      cur.item = (s.q || []).find((q) => q.sf === cur.sf);
      remark();
      const me = cur;
      if (cur.item) return sheet();
      cur.busy = ai.ready(SET);
      sheet();
      setTimeout(() => alive && cur === me && find(), ai.ready(SET) ? 700 : 0);
    },
    pick: (b) => (pickOf(b), toast('得到一顆蛋！'), status()),
    pickAll() {
      const n = saved.length;
      $$('[data-do=pick]').forEach(pickOf);
      toast(`得到 ${saved.length - n} 顆蛋！`);
      status();
    },
    paste: pasteDialog,
    copyWhy(b) {
      const text = [src.title, 'https://youtu.be/' + src.vid, ...$$('li', b.closest('details')).map((l, i) => `${i + 1}. ${l.textContent}`)].join('\n');
      navigator.clipboard.writeText(text).then(() => toast('複製好了，貼給 Claude 就行'), () => toast('複製不了，請改用截圖'));
    },
    menu() {
      const f = flat[player.i];
      dialog(
        `<form data-submit="name"><h2>這份素材</h2>
        <div><p class="lab-s">字的大小</p><div class="seg" role="radiogroup" aria-label="字的大小">${[['s', '小'], ['m', '中'], ['l', '大']].map(([k, t]) => `<button type="button" role="radio" data-do="size" data-k="${k}" aria-checked="${k === SET.size}">${t}</button>`).join('')}</div></div>
        <div><p class="lab-s">生字</p><div class="seg" role="radiogroup" aria-label="標哪些字">${[[0, '只標我收藏的'], [1, '也標出難的字']].map(([k, t]) => `<button type="button" role="radio" data-do="hint" data-k="${k}" aria-checked="${!!k === !!SET.hint}">${t}</button>`).join('')}</div></div>
        <label>名稱<input type="text" id="m-name" value="${esc(src.title)}"></label>${yt ? '' : `<label>放在書庫的哪一類<select id="m-kind">${['text', 'pdf', 'img'].map((k) => `<option value="${k}" ${k === kindOf(src) ? 'selected' : ''}>${KIND[k]}</option>`).join('')}</select></label>`}
        <div class="row"><button class="btn small pri">存檔</button><button type="button" class="btn small" data-do="folder">${src.folder ? `資料夾：${esc(src.folder)}` : '放進資料夾'}</button>${!yt && ai.ready(SET) && !part()?.img ? '<button type="button" class="btn small" data-do="redo">重做這一頁</button>' : ''}<button type="button" class="btn small bad" data-do="del">刪除素材</button></div>
        ${yt ? `<div><h2 style="margin-top:8px">秒數不對？</h2><div class="row">${ai.hears(SET) ? '<button type="button" class="btn small" data-do="redo">重抓逐字稿</button>' : ''}${flat.length ? '<button type="button" class="btn small" data-do="tune">自己對時</button>' : ''}<button type="button" class="btn small" data-do="paste">貼上逐字稿</button></div></div>` : ''}
        ${yt && f ? `<div><p>只有這一句不準：</p><p class="sub" lang="${src.lang}">${esc(f.x)}</p><div class="row" style="gap:4px">${[['t', -0.5, '開頭早一點'], ['t', 0.5, '開頭晚一點'], ['e', -0.5, '結尾早一點'], ['e', 0.5, '結尾晚一點']].map(([k, d, t]) => `<button type="button" class="btn small" data-do="shift" data-k="${k}" data-d="${d}">${t}</button>`).join('')}</div></div>` : ''}
        <div class="row end"><button type="button" class="btn" data-do="shutDlg">關閉</button></div></form>`,
        {
          size(b) {
            SET.size = b.dataset.k;
            keepSet();
            applySize();
            $$('[data-do=size]').forEach((k) => k.setAttribute('aria-checked', k === b));
          },
          hint(b) {
            SET.hint = b.dataset.k === '1';
            keepSet();
            $$('[data-do=hint]').forEach((k) => k.setAttribute('aria-checked', k === b));
            paintLines();
            status();
          },
          name() {
            src.title = $('#m-name').value.trim() || src.title;
            if ($('#m-kind')) src.kind = $('#m-kind').value;
            saveSrc(src);
            $('#title').textContent = src.title;
            dlg.close();
          },
          folder: () => (dlg.close(), folderDialog(src, () => {})),
          paste: pasteDialog,
          redo() {
            dlg.close();
            if (yt) return rewrite();
            clearJobs();
            if (part()) {
              part().st = 'plain';
              part().s = part().s.map(({ x }) => ({ x }));
            }
            saveSrc(src);
            shut();
            load();
            paint();
          },
          del: () => sure('刪除這份素材？存起來的單字會留著。', '刪除', () => ((alive = false), delete POS[src.id], store.savePos(POS), DB.src.delete(src.id), store.del('src', src.id), go('#/lib'))),
          shift(b) {
            const it = player.items[player.i];
            const s = src.parts[it.pi].s[it.si];
            s[b.dataset.k] = Math.max(0, +(s[b.dataset.k] + +b.dataset.d).toFixed(2));
            if (s.e < s.t + 0.5) s.e = s.t + 0.5;
            saveSrc(src);
            relink(src);
            load();
            player.play(player.i);
          },
        },
      );
    },
  };
  const clearJobs = () => [...jobs.keys()].filter((k) => k.startsWith(src.id + '/')).forEach((k) => jobs.delete(k));
  function pasteDialog() {
    dlg.open && dlg.close();
    dialog(
      `<form data-submit="ok"><h2>貼上逐字稿</h2><p>這是最快的方法，貼上就有，時間也最準。</p><ol class="steps"><li>用電腦打開 <a href="https://www.youtube.com/watch?v=${esc(src.vid)}" target="_blank" rel="noopener">這部影片</a></li><li>展開影片下面的說明，按最底下的「顯示轉錄稿」（日文：文字起こしを表示；英文：Show transcript）</li><li>把整份連同時間一起選取、複製，貼到這裡</li></ol>
      <textarea id="t-text" aria-label="逐字稿" placeholder="0:01&#10;good morning everyone&#10;0:05&#10;today we will talk about wood"></textarea><p class="sub">SRT、VTT 字幕檔的內容也可以。</p>
      <div class="row end"><button type="button" class="btn" data-do="shutDlg">取消</button><button class="btn pri">加入</button></div></form>`,
      {
        async ok() {
          const caps = T.parseTranscript($('#t-text').value);
          if (!caps) return toast('沒看到時間，請連同時間一起複製');
          src.lang = T.detectLang(caps.map((c) => c.x).join(' '));
          const by = [];
          for (const s of T.cuesToSentences(caps, src.lang)) (by[Math.floor(s.t / CHUNK)] ??= []).push(s);
          src.parts = by.filter(Boolean).map((s) => ({ a: Math.floor(s[0].t), b: Math.ceil(s[s.length - 1].e), st: 'plain', v: T.bare(s, src.lang) ? 2 : 3, s }));
          delete src.fix;
          relink(src);
          follow(src.lang);
          clearJobs();
          await saveSrc(src);
          if (!alive) return;
          dlg.close();
          load();
          paint();
        },
      },
    );
  }

  const ro = new ResizeObserver(() => $('#side') && app.style.setProperty('--side', $('#side').offsetHeight + 'px'));
  ro.observe($('#side'));
  const saver = setInterval(() => player.playing && keep(), 2000);
  const hide = () => document.hidden && player && keep(); // 手機切走、鎖定螢幕時也記一次
  document.addEventListener('visibilitychange', hide);
  leave = () => (keep(), (alive = false), ro.disconnect(), io.disconnect(), clearInterval(clock), clearInterval(saver), document.removeEventListener('visibilitychange', hide));

  if (yt) {
    const blank = src.parts.every((p) => p.st === 'raw' && !p.s.length);
    if (blank) src.parts = src.dur ? videoParts(src.dur) : [{ a: 0, b: CHUNK, st: 'raw', s: [] }]; // 先問前十分鐘，不等影片載完
  } else pi = Math.min(src.parts.length - 1, POS[src.id]?.p || 0);
  load();
  paint();
  const start = resume();
  if (yt) setup();
  async function setup() {
    let v;
    const me = player;
    try {
      v = await player.video(src.vid, start);
    } catch {
      return;
    }
    if (me !== player) return;
    let dur = v.getDuration?.() || 0;
    for (let i = 0; !dur && !me.fail && i < 25; i++) {
      await new Promise((ok) => setTimeout(ok, 160));
      if (me !== player) return;
      dur = v.getDuration?.() || 0;
    }
    const title = v.getVideoData?.()?.title;
    if (title && src.title === 'YouTube 影片') {
      src.title = title;
      $('#title').textContent = title;
    }
    if (dur && !src.dur) {
      src.dur = Math.round(dur);
      const [first] = src.parts;
      if (src.parts.length === 1 && first.a === 0 && first.b === CHUNK) {
        const all = videoParts(dur);
        first.b = all[0].b;
        src.parts.push(...all.slice(1)); // 知道多長了，把後面的補上
      }
      load();
      status();
      want();
    }
    saveSrc(src);
  }
}

// ══ 圖鑑 ══
const F = { q: '', st: '', max: 200 };
function wordsPage() {
  app.innerHTML = `<div class="wrap narrow"><div class="head"><h1>單字圖鑑${langTag()}</h1><div class="row"><a class="btn small" href="#/listen">連續聽</a><button class="btn small" data-do="card">自己寫</button></div></div>
    <div class="filters"><input type="search" data-input="q" id="q" placeholder="找單字或意思" aria-label="搜尋" value="${esc(F.q)}">
    <select data-change="st" id="f-st" aria-label="熟悉程度"><option value="">全部程度</option>${srs.STAGES.map((t, i) => `<option value="${i}" ${F.st === String(i) ? 'selected' : ''}>${t}</option>`).join('')}</select></div><div id="wl"></div></div>`;
  const paint = () => {
    const q = T.norm(F.q);
    const list = words()
      .filter((w) => (F.st === '' || srs.stage(w) === +F.st) && (!q || [w.w, w.sf, w.rd, w.zh].some((v) => T.norm(v).includes(q))))
      .sort((a, b) => b.created - a.created);
    $('#wl').innerHTML = list.length
      ? list.slice(0, F.max).map((w) => `<a class="wrow" href="#/w/${w.id}">${mon(w)}<span><b lang="${w.lang}" class="m${srs.stage(w)}">${esc(w.w)}</b> ${lvTag(w.lv)}<br><span>${esc(w.zh || '（還沒有意思）')}</span></span><span class="when">${w.reps ? srs.STAGES[srs.stage(w)] : '新單字'}<br>${when(w.due)}</span></a>`).join('') +
        (list.length > F.max ? '<p style="margin-top:14px"><button class="btn" data-do="more">再看 200 個</button></p>' : '')
      : `<div class="empty">${monster('ko', 'empty', 0)}<p>${words().length ? '沒有符合的單字。' : `還沒有${SET.lang ? name(SET.lang) : ''}單字。去素材裡點一個不認識的字吧。`}</p>${words().length ? '' : '<a class="btn pri" href="#/lib">去書庫</a>'}</div>`;
  };
  acts = { q: (e) => ((F.q = e.value), paint()), st: (e) => ((F.st = e.value), paint()), more: () => ((F.max += 200), paint()), card: cardDialog };
  paint();
}

function wordPage(id) {
  const w = DB.word.get(id);
  if (!w) return location.replace('#/words');
  const now = Date.now();
  const last = w.reps ? w.log[w.log.length - 1] : null;
  const pct = Math.round(srs.recall(w.S, (now - (last?.[0] ?? w.created)) / srs.DAY) * 100);
  const vid = w.vid && w.t >= 0;
  app.innerHTML = `<div class="wrap narrow card">
    <div class="head" style="margin:0"><a class="btn small" href="#/words">回圖鑑</a><div class="row"><button class="btn small" data-do="edit">修改</button><button class="btn small bad" data-do="drop">刪除</button></div></div>
    <div class="wtop" style="padding:0"><span>${mon(w)}</span><div><div class="big" lang="${w.lang}">${esc(w.w)}</div><div class="meta">${rdTag(w)}${sayWord(w)}${lvTag(w.lv)}</div></div></div>
    <div><p class="mean" style="margin:0">${w.pos ? `<small>${esc(w.pos)}</small>` : ''}${esc(w.zh || '（還沒有意思，按「修改」寫上）')}</p>${w.note ? `<p class="sub">${esc(w.note)}</p>` : ''}</div>
    ${w.x ? `<div class="panel">${vid ? '<div class="screen" id="screen"></div>' : ''}${ctlHTML()}</div><div class="quote"><p class="x" lang="${w.lang}">${lit(w)}</p>${w.xz ? `<p class="zh">${esc(w.xz)}</p>` : ''}${DB.src.has(w.src) ? `<a class="link" href="#/s/${w.src}">回到原文</a>` : ''}</div>` : ''}
    <section><h2>記憶曲線</h2><p>${stageText(w)}。現在大約還記得 <b>${pct}%</b>，${when(w.due)}複習；到時記得的話，下次隔 ${srs.nextDays({ ...w, last: w.last || now }, 2, w.due + 1)} 天。</p>
      <div class="chart" id="chart" style="margin-top:12px"></div><p class="sub">掉到虛線（80%）就該複習。淡色是從今天起不複習的樣子。</p>
      ${w.log.length ? `<details class="fold"><summary>看每次的記錄（${w.reps} 次，忘了 ${w.lapses} 次）</summary><table class="nums"><tr><th>日期</th><th>結果</th><th>之後隔</th></tr>${[...w.log].reverse().map(([t, g, S]) => `<tr><td>${md(t)}</td><td>${['忘了', '有點難', '記得', '很熟'][g]}</td><td>${Math.max(1, Math.round(S))} 天</td></tr>`).join('')}</table></details>` : ''}
    </section></div>`;
  if (w.x) {
    newPlayer();
    player.setItems([itemOf(w)]);
    if (vid) player.video(w.vid).catch(() => {});
  }
  leave = drawCurve($('#chart'), w, now);
  acts = {
    drop: () => sure(`刪除「${w.w}」${w.reps ? '和它的複習記錄' : ''}？`, '刪除', () => (dropWord(w.id), go('#/words'))),
    edit() {
      const f = (k, t, l) => `<label>${t}<input type="text" id="e-${k}" value="${esc(w[k])}" ${l ? `lang="${w.lang}"` : ''}></label>`;
      dialog(`<form data-submit="ok"><h2>修改</h2>${f('zh', '中文意思')}${f('w', '單字', 1)}${f('rd', '讀音', 1)}<label>級別<select id="e-lv"><option value="">不標</option>${T.LANGS[w.lang].levels.map((l) => `<option ${l === w.lv ? 'selected' : ''}>${l}</option>`).join('')}</select></label>${f('note', '筆記')}${w.vid ? '' : f('x', '例句', 1)}${f('xz', '例句的中文')}<div class="row end"><button type="button" class="btn" data-do="shutDlg">取消</button><button class="btn pri">存檔</button></div></form>`, {
        ok() {
          const n = { ...w };
          for (const k of ['zh', 'w', 'rd', 'lv', 'note', 'x', 'xz']) if ($('#e-' + k)) n[k] = $('#e-' + k).value.trim();
          if (!n.w) return toast('單字不能空白');
          if (T.findWord(n.x, n.sf, n.lang) < 0) n.sf = n.w;
          saveWord(n);
          render();
        },
      });
    },
  };
}

// ══ 連續聽：一句一句自動播，同一句裡的單字放在一起 ══
function listenPage() {
  const by = new Map();
  for (const w of words().filter((k) => k.x).sort((a, b) => a.S - b.S || a.created - b.created)) by.set(w.x, [...(by.get(w.x) || []), w]);
  const list = [...by.values()];
  if (!list.length) {
    app.innerHTML = `<div class="wrap narrow empty">${monster('ja', 'quiet', 0)}<p>還沒有附句子的單字。先去素材裡存幾個。</p><a class="btn pri" href="#/lib">去書庫</a></div>`;
    return;
  }
  app.innerHTML = `<div class="wrap narrow card"><div class="head" style="margin:0"><h1>連續聽</h1><span class="sub">${list.length} 句，從最不熟的開始</span></div>
    <div class="panel"><div class="screen" id="screen" ${list[0][0].vid ? '' : 'hidden'}></div>${ctlHTML()}</div><div id="now"></div>
    <div>${list.map((ws, i) => `<button class="opt" style="width:calc(100% - 6px)" data-do="at" data-i="${i}"><b lang="${ws[0].lang}">${ws.map((w) => esc(w.w)).join('、')}</b></button>`).join('')}</div></div>`;
  const show = (i) => {
    const ws = list[i];
    const [w] = ws;
    const marks = T.marksIn(w.x, w.lang, ws.flatMap((k) => [k.sf, k.w].map((sf) => ({ sf, cls: 'm' + srs.stage(k) }))));
    const x = T.pieces(w.x, w.lang, marks).map((p) => (p.mark ? `<span class="${p.mark.cls}">${esc(p.text)}</span>` : esc(p.text))).join('');
    $('#screen').hidden = !itemOf(w).vid;
    $('#now').innerHTML = `<div class="quote"><p class="x" lang="${w.lang}">${x}</p><p class="zh">${esc(w.xz)}</p></div>${ws.map((k) => `<a class="wrow" href="#/w/${k.id}">${mon(k)}<span><b lang="${k.lang}">${esc(k.w)}</b> ${rdTag(k)}<br>${esc(k.zh)}</span>${lvTag(k.lv)}</a>`).join('')}`;
    $$('[data-do=at]').forEach((b, k) => b.classList.toggle('yes', k === i));
  };
  newPlayer({ index: show }, { auto: true, times: SET.times || 1 });
  player.setItems(list.map((ws) => itemOf(ws[0])));
  show(0);
  acts = { at: (b) => player.play(+b.dataset.i) };
}

// ══ 複習 ══
const KINDS = {
  mix: ['綜合', '輪流出題'], match: ['配對', '字和意思連一連'], cloze: ['填空', '選出缺的字'],
  order: ['重組', '把句子排好'], listen: ['聽力', '聽原聲選字'], fill: ['拼字', '看意思寫字'], mean: ['選意思', '四選一'],
  toZh: ['外翻中', '看句子寫中文'], toFx: ['中翻外', '看中文寫句子'], pattern: ['照樣造句', '學句型換內容'], make: ['造句', '自己寫一句'],
};
const SHORT = { en: '英', ja: '日', ko: '韓' };
const kindName = (k, l = SET.lang) => (k === 'toZh' ? `${SHORT[l] || '外'}翻中` : k === 'toFx' ? `中翻${SHORT[l] || '外'}` : KINDS[k][0]);
/** 考哪些字：今天的、全部、不熟的、某個語言、某一份素材 */
function scope(who) {
  const all = words().filter((w) => w.zh);
  if (who.startsWith('w-')) return [DB.word.get(who.slice(2))].filter((w) => w?.zh);
  if (who.startsWith('src-')) return shuffle(wordsIn(who.slice(4)).filter((w) => w.zh));
  if (T.LANGS[who]) return shuffle(all.filter((w) => w.lang === who));
  if (who === 'weak') return shuffle(all.filter((w) => srs.stage(w) === 0));
  if (who === 'due') return dueList().filter((w) => w.zh);
  return shuffle(all);
}
const E = { who: '', n: '10' };
function reviewPage() {
  const ws = words();
  const due = dueList();
  const by = [0, 1, 2, 3].map((k) => ws.filter((w) => srs.stage(w) === k).length);
  const langs = Object.keys(T.LANGS).filter((l) => ws.some((w) => w.lang === l));
  if (!ws.length) {
    app.innerHTML = `<div class="wrap narrow empty">${monster('en', 'first', 0)}<h1>還沒有${SET.lang ? name(SET.lang) : ''}單字可以複習${langTag()}</h1><p class="sub">先去素材裡存幾個不認識的字。</p><a class="btn pri" href="#/lib">去書庫</a></div>`;
    return;
  }
  const srcs = newest().filter((s) => ws.some((w) => w.src === s.id));
  const who = [due.length && ['due', `今天的 ${due.length} 個`], ['all', `全部 ${ws.length} 個`], by[0] && ['weak', `不熟的 ${by[0]} 個`], ...(langs.length > 1 ? langs.map((l) => [l, `只考${name(l)}`]) : []), ...srcs.map((s) => ['src-' + s.id, `《${s.title.slice(0, 14)}》`])].filter(Boolean);
  if (!who.some(([k]) => k === E.who)) E.who = who[0][0];
  app.innerHTML = `<div class="wrap card" style="gap:36px">
    <section class="go"><h1>學習${langTag()}</h1><p>看句子、聽原聲，自己說熟不熟。越不熟，越快再出現。</p><div><a class="btn pri" href="#/study">${due.length ? `學今天的 ${due.length} 個` : '全部再看一遍'}</a></div></section>
    <section class="go"><h1>考試</h1><div class="pick2"><select id="x-who" data-change="who" aria-label="考哪些">${who.map(([k, t]) => `<option value="${k}" ${k === E.who ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
      <select id="x-n" data-change="n" aria-label="考幾個字">${[['10', '10 個字'], ['20', '20 個字'], ['999', '全考']].map(([k, t]) => `<option value="${k}" ${k === E.n ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="types">${Object.entries(KINDS).map(([k, [, d]]) => `<button data-do="exam" data-k="${k}" class="${k === 'mix' ? 'on' : ''}">${I[k]}<b>${kindName(k)}</b><span>${d}</span></button>`).join('')}</div></section>
    <div class="duo"><section class="go"><h2>接下來 7 天</h2>${weekHTML(week(ws))}</section>
      <section class="go"><h2>養到哪裡了</h2><dl class="stages">${by.map((n, k) => `<div>${monster('ja', '夥伴', k)}<dt><span class="m${k}">${srs.STAGES[k]}</span></dt><dd>${n}</dd></div>`).join('')}</dl></section></div></div>`;
  acts = { who: (e) => (E.who = e.value), n: (e) => (E.n = e.value), exam: (b) => go(`#/exam/${E.who}/${E.n}/${b.dataset.k}`) };
}

const top = (i, n) => `<div class="row" style="flex-wrap:nowrap"><a class="ico" href="#/review" aria-label="離開">${I.shut}</a><div class="prog"><i style="width:${(i / n) * 100}%"></i></div><span class="prog-t">${Math.min(i + 1, n)} / ${n}</span></div>`;
const grew = (a, b) => srs.stage(b) > srs.stage(a);
const cheer = (w) => ['', '孵出來了！', '長大了！', '最終進化！'][srs.stage(w)];
const evolved = (up) => (up.length ? `<p>這次進化的：</p><div class="row" style="justify-content:center">${up.map((w) => `<a class="pop" href="#/w/${w.id}" aria-label="${esc(w.w)}">${mon(w)}</a>`).join('')}</div>` : '');

function studyPage() {
  let list = dueList();
  const extra = !list.length;
  if (extra) list = words().sort((a, b) => a.S - b.S).slice(0, 30);
  if (!list.length) return go('#/review');
  let i = 0;
  let open = false;
  const up = [];
  app.innerHTML = `<div class="wrap narrow quiz"><div id="top"></div><div class="panel" id="pan"><div class="screen" id="screen"></div>${ctlHTML()}</div><div id="card" class="quiz"></div></div>`;
  newPlayer({}, { auto: false });
  const paint = () => {
    const w = list[i];
    $('#top').innerHTML = top(i, list.length);
    const g = (n, t) => `<button class="btn" data-do="grade" data-g="${n}">${t}<small>${inDays(srs.nextDays(w, n))}</small></button>`;
    $('#card').innerHTML = `<div class="face">${mon(w)}<div><b lang="${w.lang}">${esc(w.w)}</b><div class="meta row" style="gap:0 10px">${open ? rdTag(w) : ''}${sayWord(w)}${lvTag(w.lv)}</div></div></div>
      ${w.x ? `<div class="quote"><p class="x" lang="${w.lang}">${lit(w, undefined, !open)}</p>${open && w.xz ? `<p class="zh">${esc(w.xz)}</p>` : ''}</div>` : ''}
      ${open ? `<div><p class="mean" style="margin:0">${w.pos ? `<small>${esc(w.pos)}</small>` : ''}${esc(w.zh)}</p>${w.note ? `<p class="sub">${esc(w.note)}</p>` : ''}</div><div class="grades">${g(0, '不熟')}${g(1, '有點熟')}${g(3, '很熟')}</div>` : '<button class="btn pri" data-do="open">想好了，看答案</button>'}`;
  };
  const card = () => {
    open = false;
    const w = list[i];
    player.pause();
    player.setItems([itemOf(w)]);
    player.i = 0;
    $('#pan').hidden = !w.x;
    $('#screen').hidden = !itemOf(w).vid;
    if (itemOf(w).vid) player.video(w.vid).catch(() => {});
    paint();
  };
  const end = () => {
    player.pause();
    app.innerHTML = `<div class="wrap narrow empty"><h1>${extra ? '全部看過一遍了' : '今天的學完了'}</h1>${evolved(up) || `<div class="hop">${mon(list[0])}</div>`}<div class="row" style="justify-content:center"><a class="btn pri" href="#/exam/all/10/mix">考一考</a><a class="btn" href="#/">回首頁</a></div></div>`;
  };
  acts = {
    open: () => ((open = true), paint()),
    grade(b) {
      const w = list[i];
      const n = saveWord(srs.review(w, +b.dataset.g));
      if (grew(w, n)) {
        up.push(n);
        toast(`${w.w} ${cheer(n)}`);
      }
      ++i < list.length ? card() : end();
    },
    key(e) {
      if (e.key === 'Enter' && !open) return acts.open(), true;
      const b = open && $$('.grades .btn')[+e.key - 1];
      return b ? (acts.grade(b), true) : false;
    },
  };
  card();
}

// ══ 考試 ══
const ASK = {
  mean: '這個字是什麼意思？', word: '哪一個字是這個意思？', listen: '聽一聽，空格裡是哪個字？', cloze: '空格裡要填哪個字？', tf: '意思對嗎？',
  fill: '把這個字寫出來', order: '把句子排好', make: '用這個字造一句', match: '把單字和意思配成一對',
  toZh: '把這句翻成中文', toFx: '把這句翻成', pattern: '照這個句型，寫一句你自己的',
};
function examPage(who = 'due', n = '10', kind = 'mix') {
  if (!KINDS[kind]) kind = 'mix';
  const pool = poolOf(allWords().filter((w) => w.zh), DB.src.values());
  const smart = ai.ready(SET);
  const list = rounds(scope(who).slice(0, +n || 10), kind, pool, smart);
  if (!list.length) {
    app.innerHTML = `<div class="wrap narrow empty">${monster('ko', 'none', 1)}<h1>這裡還不能考「${kindName(kind)}」</h1><p class="sub">${kind === 'match' ? '至少要有兩個單字。' : ['mean', 'cloze', 'listen'].includes(kind) ? '同一種語言至少要存四個單字，才湊得出選項。' : '換一種題目，或多存幾個單字試試。'}</p><a class="btn pri" href="#/review">回複習</a></div>`;
    return;
  }
  const wrong = [];
  const up = [];
  let total = 0;
  let i = 0;
  let q; // 這一題
  let alive = true;
  leave = () => (alive = false);
  let born;
  let done;
  let hinted;
  app.innerHTML = `<div class="wrap narrow quiz"><div id="top"></div><div class="panel" id="pan"><div class="screen" id="screen"></div>${ctlHTML()}</div><div id="card" class="quiz"></div></div>`;
  newPlayer({}, { auto: false });

  const next = () => `<button class="btn pri" data-do="go">${i + 1 < list.length ? '下一題' : '看成績'}</button>`;
  /** 記下一個字考得怎樣，回傳更新後的字 */
  function mark(w, grade) {
    const now = saveWord(srs.review(DB.word.get(w.id) || w, grade));
    total++;
    if (!grade) wrong.push(now);
    if (grew(w, now)) up.push(now);
    return now;
  }
  function show(html) {
    $('#fb').innerHTML = html;
    $('#fb .btn')?.focus({ preventScroll: true });
    $('#fb').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  const gapHTML = (w, zh) => `<div class="quote"><p class="x" lang="${w.lang}">${esc(q.gap[0])}<span class="gap">&nbsp;</span>${esc(q.gap[1])}</p>${zh && w.xz ? `<p class="zh">${esc(w.xz)}</p>` : ''}</div>`;
  const optsHTML = (l, lang) => `<div class="opts">${l.map((o) => `<button class="opt" data-do="pickOpt" data-v="${esc(o)}" ${lang ? `lang="${lang}"` : ''}>${esc(o)}</button>`).join('')}</div>`;
  const face = (w) => `<div class="face">${mon(w)}<b lang="${w.lang}">${esc(w.w)}</b>${sayWord(w)}</div>`;
  const WRITE = ['make', 'pattern', 'toZh', 'toFx']; // 要自己寫的題目
  const sheet = (lang, hint) => `<form data-submit="made" class="add" style="gap:8px"><textarea id="ans" lang="${lang}" style="min-height:96px" aria-label="你的答案" placeholder="${esc(hint)}"></textarea><div class="row"><button class="btn pri" id="made">${smart ? '請 AI 看看' : '寫好了'}</button><button type="button" class="btn" data-do="giveUp">想不出來</button></div></form>`;
  const useWord = (w) => `<div class="use"><span class="sub">要用到</span><b lang="${w.lang}">${esc(w.w)}</b>${sayWord(w)}<span class="sub">${esc(w.zh)}</span></div>`;
  const means = (w) => `<p class="mean">${w.pos ? `<small>${esc(w.pos)}</small>` : ''}${esc(w.zh)}</p>`;
  const BODY = {
    mean: (w) => `${face(w)}${w.x ? `<div class="quote"><p class="x" lang="${w.lang}">${lit(w, 'm0')}</p></div>` : ''}${optsHTML(q.opts)}`,
    word: (w) => means(w) + optsHTML(q.opts, w.lang),
    listen: (w) => gapHTML(w) + optsHTML(q.opts, w.lang),
    cloze: (w) => gapHTML(w, true) + optsHTML(q.opts, w.lang),
    tf: (w) => `${face(w)}<p class="mean">${esc(q.shown)}</p>${optsHTML(['對', '不對'])}`,
    fill: (w) => `${means(w)}${q.gap ? gapHTML(w, true) : ''}<form data-submit="typed" class="add" style="gap:8px"><input type="text" id="ans" lang="${w.lang}" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="寫下單字" placeholder="${w.lang === 'ja' ? '寫漢字或假名都可以' : '寫在這裡'}"><div class="row"><button class="btn pri">送出</button><button type="button" class="btn" data-do="hint">提示</button><button type="button" class="btn" data-do="giveUp">想不起來</button></div></form>`,
    order: (w) => `${w.xz ? `<p class="mean">${esc(w.xz)}</p>` : means(w)}<div class="lay" id="lay" lang="${w.lang}" aria-label="排好的句子"></div><div class="tiles" id="tiles" lang="${w.lang}">${q.opts.map((c, k) => `<button class="btn" data-do="tile" data-k="${k}">${esc(c)}</button>`).join('')}</div><div class="row"><button class="btn pri" data-do="check" id="check" disabled>檢查</button><button class="btn" data-do="clear">重來</button></div>`,
    make: (w) => `${face(w)}${means(w)}${sheet(w.lang, `用「${w.w}」寫一句${name(w.lang)}`)}`,
    pattern: (w) => `<div class="quote">${talkOf(w, q.m)}${q.m.xz ? `<p class="zh">${esc(q.m.xz)}</p>` : ''}</div>${q.m.pat ? `<p class="pat"><span class="sub">句型</span><b lang="${w.lang}">${esc(q.m.pat)}</b>${q.m.pz ? `<span class="sub">${esc(q.m.pz)}</span>` : ''}</p>` : ''}${useWord(w)}${sheet(w.lang, '句型不變，內容換成你自己的')}`,
    toZh: (w) => `<div class="quote">${talkOf(w, q.m)}</div>${sheet('zh-Hant', '寫中文，意思對就好')}`,
    toFx: (w) => `<p class="mean">${esc(q.m.xz)}</p>${useWord(w)}${sheet(w.lang, `寫${name(w.lang)}`)}`,
  };

  function ask() {
    const r = list[i];
    done = hinted = false;
    born = Date.now();
    player.pause();
    $('#top').innerHTML = top(i, list.length);
    if (r.kind === 'match') return match(r.ws);
    const { w } = r;
    q = make(w, pool, { kind: r.kind === 'mix' ? undefined : r.kind, not: q?.kind, smart });
    ['toZh', 'toFx', 'pattern'].includes(q.kind) ? bring(w) : draw(w);
  }
  function draw(w) {
    player.setItems([itemOf(w)]);
    player.i = 0;
    $('#screen').hidden = !itemOf(w).vid;
    $('#pan').hidden = q.kind !== 'listen';
    $('#card').innerHTML = `<p class="ask">${ASK[q.kind]}${q.kind === 'toFx' ? name(w.lang) : ''}</p>${BODY[q.kind](w)}<div id="fb"></div>`;
    if (q.kind === 'order') lay = [];
    if (q.kind === 'listen') player.play(0);
    if (q.kind === 'fill') $('#ans').focus();
  }
  /** 翻譯和照樣造句：先拿到句子再出題。一次替後面幾題也想好 */
  async function bring(w) {
    const at = i;
    const now = DB.word.get(w.id) || w;
    if (smart && (!now.m || now.m.n >= 2)) {
      $('#pan').hidden = true;
      $('#card').innerHTML = `<p class="load"><span class="hop">${mon(w)}</span><span>AI 正在想句子…</span></p>`;
      const later = list.slice(i + 1).filter((r) => r.w && (r.kind !== 'mix' || srs.stage(r.w) >= 2)).map((r) => r.w);
      try {
        await think([w, ...later]);
      } catch (e) {
        if (alive && at === i) toast(ai.explain(e));
      }
      if (!alive || at !== i) return;
    }
    q.m = modelOf(w);
    if (!q.m || (q.kind !== 'pattern' && !q.m.xz)) q = make(w, pool, { kind: 'make' }); // 沒有句子可用，就改成自己造句
    draw(w);
  }

  /** 一般題目的對錯 */
  function judge(ok, value, more = '', grade) {
    if (done) return;
    done = true;
    const { w } = list[i];
    const now = mark(w, grade ?? srs.examGrade(q.kind, ok, Date.now() - born, hinted));
    $$('.opt').forEach((b) => ((b.disabled = true), b.dataset.v === q.answer ? b.classList.add('yes') : b.dataset.v === value && b.classList.add('no')));
    $$('#card form, #tiles, #card > .row').forEach((f) => (f.hidden = true));
    $('#pan').hidden = !w.x || (q.m && !q.m.own); // AI 想的句子沒有原聲，用旁邊的喇叭聽
    const c = ok ? 'yes' : 'no';
    show(`<div class="fb ${c}"><h2 class="${c}">${ok ? (grew(w, now) ? '答對，' + cheer(now) : '答對了') : '答錯了'}</h2>${more}
      <div class="face"><span class="${grew(w, now) ? 'pop' : ''}">${mon(now)}</span><div><b lang="${w.lang}">${esc(w.w)}</b><br>${rdTag(w)} ${esc(w.zh)}</div>${sayWord(w)}</div>
      ${w.x && ![...WRITE, 'mean'].includes(q.kind) ? `<p class="x" lang="${w.lang}">${lit(w, 'm0')}</p>` : ''}${w.xz && !WRITE.includes(q.kind) ? `<p class="zh">${esc(w.xz)}</p>` : ''}
      <p class="sub">${when(now.due)}再複習</p>${next()}</div>`);
  }

  // ── 配對 ──
  let pair;
  function match(ws) {
    q = { kind: 'match' };
    $('#pan').hidden = true;
    pair = { ws, miss: {}, left: null, right: null, n: 0 };
    const col = (l, side, f) => `<div class="opts">${l.map((w) => `<button class="opt" data-do="pair" data-side="${side}" data-id="${w.id}" ${side === 'left' ? `lang="${w.lang}"` : ''}>${esc(f(w))}</button>`).join('')}</div>`;
    $('#card').innerHTML = `<p class="ask">${ASK.match}</p><div class="pairs">${col(shuffle(ws), 'left', (w) => w.w)}${col(shuffle(ws), 'right', (w) => w.zh)}</div><div id="fb"></div>`;
  }
  function tapPair(b) {
    const { side, id } = b.dataset;
    $$(`[data-side=${side}]`).forEach((k) => k.classList.remove('sel'));
    b.classList.add('sel');
    pair[side] = b;
    const { left, right } = pair;
    if (!left || !right) return;
    pair.left = pair.right = null;
    const ok = left.dataset.id === right.dataset.id;
    for (const k of [left, right]) {
      k.classList.remove('sel');
      k.classList.add(ok ? 'yes' : 'no');
      if (ok) k.disabled = true;
      else setTimeout(() => k.classList.remove('no'), 450);
    }
    if (!ok) {
      for (const k of new Set([left.dataset.id, right.dataset.id])) pair.miss[k] = (pair.miss[k] || 0) + 1;
      return;
    }
    if (++pair.n < pair.ws.length) return;
    const now = pair.ws.map((w) => mark(w, [2, 1][pair.miss[w.id] || 0] ?? 0));
    const bad = Object.keys(pair.miss).length;
    show(`<div class="fb yes"><h2 class="yes">${bad ? '全部配好了' : '一次全對！'}</h2><div class="row">${now.map((w) => `<span class="use">${mon(w)}<b lang="${w.lang}">${esc(w.w)}</b>${sayWord(w)}</span>`).join('')}</div><p class="sub">${bad ? `配錯過的 ${bad} 個，會早一點再考。` : '這幾隻都往前長了一點。'}</p>${next()}</div>`);
  }

  // ── 重組 ──
  let lay = [];
  function layTiles() {
    $('#lay').innerHTML = lay.map((k, at) => `<button class="btn" data-do="untile" data-at="${at}">${esc(q.opts[k])}</button>`).join('');
    $$('#tiles .btn').forEach((b) => (b.disabled = lay.includes(+b.dataset.k)));
    $('#check').disabled = lay.length < q.opts.length;
  }

  // ── 造句、照樣造句、翻譯 ──
  /** 可以對照的答案 */
  function refer(w) {
    if (q.kind === 'toZh') return `<p class="sub">參考翻譯：</p><p>${esc(q.m.xz)}</p>`;
    if (q.kind === 'toFx') return `<p class="sub">參考答案：</p>${talkOf(w, q.m)}`;
    if (q.kind === 'pattern' || !w.x) return '';
    return `<p class="sub">原文是這樣用的：</p>${talkOf(w, w)}${w.xz ? `<p class="zh">${esc(w.xz)}</p>` : ''}`;
  }
  /** 記一下這個句子用過了，用兩次就換新的 */
  function used() {
    const w = q.m && DB.word.get(list[i].w.id);
    if (w?.m) w.m.n = (w.m.n || 0) + 1;
  }
  async function made() {
    const { w } = list[i];
    const mine = $('#ans').value.trim();
    if (mine.length < 2) return toast('先寫一句');
    const zh = q.kind === 'toZh';
    const say = (x) => (zh ? `<p>${esc(x)}</p>` : talk(x, w.lang));
    const card = `<p class="sub">你寫的：</p>${say(mine)}`;
    if (!smart) {
      used();
      $$('#card form').forEach((f) => (f.hidden = true));
      return show(`<div class="fb yes">${card}${refer(w)}<p>對照一下，你覺得自己寫對了嗎？</p><div class="row"><button class="btn pri" data-do="self" data-g="2">寫對了</button><button class="btn" data-do="self" data-g="1">不太確定</button><button class="btn" data-do="self" data-g="0">寫錯了</button></div></div>`);
    }
    const b = $('#made');
    b.disabled = true;
    b.textContent = 'AI 正在看…';
    const at = i;
    try {
      const r = await ai.judge({ ...ai.keys(SET), kind: q.kind, w, m: q.m, mine });
      if (!alive || at !== i || done) return;
      const score = Math.min(3, Math.max(0, Math.round(+r.score || 0)));
      const [fixed, better] = [str(r.fixed, 400), str(r.better, 400)];
      const same = (x) => !x || T.norm(x) === T.norm(mine);
      used();
      judge(score > 0, null, `${card}${same(fixed) ? '' : `<p class="sub">可以改成：</p>${say(fixed)}`}${r.zh && !zh ? `<p class="zh">${esc(str(r.zh, 400))}</p>` : ''}${zh || same(better) || T.norm(better) === T.norm(fixed) ? '' : `<p class="sub">更進一步，可以這樣說：</p>${say(better)}`}${['toZh', 'toFx'].includes(q.kind) ? refer(w) : ''}${r.tip ? `<p>${esc(str(r.tip, 300))}</p>` : ''}`, score);
    } catch (e) {
      if (!alive || at !== i || !$('#made')) return;
      b.disabled = false;
      b.textContent = '再試一次';
      toast(ai.explain(e));
    }
  }

  function end() {
    player.pause();
    const good = total - wrong.length;
    app.innerHTML = `<div class="wrap narrow empty"><h1>${wrong.length ? '考完了' : '全部答對！'}</h1><p class="score">${good}<small> / ${total}</small></p>${evolved(up)}
      ${wrong.length ? `<div style="width:100%;text-align:left"><h2>明天會再考這 ${wrong.length} 個</h2>${wrong.map((w) => `<a class="wrow" href="#/w/${w.id}">${mon(w)}<span><b lang="${w.lang}">${esc(w.w)}</b> ${rdTag(w)}<br>${esc(w.zh)}</span><span class="when">${when(w.due)}</span></a>`).join('')}</div>` : ''}
      <div class="row" style="justify-content:center"><a class="btn pri" href="#/">回首頁</a><a class="btn" href="#/review">再考一次</a></div></div>`;
  }
  acts = {
    pickOpt: (b) => judge(b.dataset.v === q.answer, b.dataset.v),
    typed: () => ($('#ans').value.trim() ? judge(T.sameAnswer(list[i].w, $('#ans').value)) : toast('先寫一下，或按「想不起來」')),
    giveUp: () => (used(), judge(false, null, WRITE.includes(q.kind) ? refer(list[i].w) : '')),
    hint() {
      hinted = true;
      const { w } = list[i];
      const a = w.lang === 'ja' && w.rd ? w.rd : w.w;
      toast(`${a.slice(0, Math.max(1, Math.ceil(a.length / 3)))}…（共 ${a.length} 個字）`);
      $('#ans').focus();
    },
    pair: tapPair,
    tile: (b) => (lay.push(+b.dataset.k), layTiles()),
    untile: (b) => (lay.splice(+b.dataset.at, 1), layTiles()),
    clear: () => ((lay = []), layTiles()),
    check() {
      const mine = glueBack(lay.map((k) => q.opts[k]), list[i].w.lang);
      judge(T.norm(mine) === T.norm(list[i].w.x));
    },
    made,
    self: (b) => {
      const g = +b.dataset.g;
      judge(g > 0, null, '', g);
    },
    go: () => (++i < list.length ? (ask(), scrollTo(0, 0)) : end()),
    key(e) {
      const b = !done && $$('.opt')[+e.key - 1];
      return b && q.kind !== 'match' ? (acts.pickOpt(b), true) : false;
    },
  };
  ask();
}

// ══ 設定 ══
function setPage() {
  const cal = () => {
    const d = new Date();
    const day = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent('複習單字')}&dates=${day}T210000/${day}T211500&recur=RRULE:FREQ%3DDAILY&details=${encodeURIComponent(location.href.split('#')[0])}`;
  };
  const alone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  app.innerHTML = `<div class="wrap narrow setup"><h1>設定</h1>
    ${ai.trial() ? '<section><h2>試玩版</h2><p>查單字、翻譯、認圖片、批改造句，都用你的 Claude 帳號，不用金鑰。單字存在這個瀏覽器裡。YouTube 自動寫逐字稿和原聲循環，要等正式版。</p></section>' : `<section><h2>Gemini 金鑰（API key）</h2><p>有了它，才能自動寫逐字稿、查單字、認圖片。有免費額度。</p>
      <ol class="steps"><li>打開 <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>，用 Google 帳號登入</li><li>按「Create API key」，複製那一長串</li><li>貼在下面</li></ol>
      <form class="full add" data-submit="key"><input type="password" id="key" autocomplete="off" placeholder="貼上 API key" aria-label="Gemini 金鑰" value="${esc(SET.key)}"><div class="row"><button class="btn pri" id="key-ok">存起來並檢查</button>${SET.key ? '<button type="button" class="btn bad" data-do="noKey">清除</button>' : ''}</div></form>
      <p id="key-say" role="status">${SET.key && SET.models ? `<span class="good">可以用了。</span><span class="sub">逐字稿：${esc((SET.models.read || SET.models.big)[0])}；查單字：${esc(SET.models.small[0])}</span>` : ''}</p>
      <p class="note">金鑰只存在這台裝置，只會傳給 Google。用免費額度時，Google 可能會看內容、拿去改進產品，所以<b>還沒公開的論文稿不要放進來</b>。</p></section>`}
    ${ai.trial() ? '' : `<section><h2>語音</h2><p>用 Google 的真人感語音唸單字和句子。每段唸過一次就存起來，之後不用再等。</p>
      <div class="seg" role="radiogroup" aria-label="用哪一種語音">${[[1, '真人感語音'], [0, '裝置的聲音']].map(([k, t]) => `<button role="radio" data-do="real" data-k="${k}" aria-checked="${!!k === SET.real}">${t}</button>`).join('')}</div>
      ${SET.real ? `<div class="row"><select data-change="voice" id="voice" aria-label="誰的聲音">${voice.VOICES.map(([k, t]) => `<option value="${k}" ${k === SET.voice ? 'selected' : ''}>${t}</option>`).join('')}</select>${[['ja', '今日はいい天気ですね。散歩に行きましょう。'], ['en', 'It is a lovely day. Shall we go for a walk?'], ['ko', '오늘 날씨가 참 좋네요. 산책하러 갈까요?']].map(([l, x]) => `<button class="btn small" data-do="say" data-lang="${l}" data-text="${x}">試聽${name(l)}</button>`).join('')}</div>
      <p class="sub">${SET.key ? '免費金鑰每天能產生的新語音不多，用完會先改用裝置的聲音，隔天恢復。' : '要先填好上面的金鑰。'}</p>` : ''}</section>`}
    <section><h2>挑哪些生字</h2><p>平常只標你收藏的單字。想連難的字一起標，在這裡打開；級別由 AI 估計。</p><div class="seg" role="radiogroup" aria-label="標哪些字">${[[0, '只標我收藏的'], [1, '也標出難的字']].map(([k, t]) => `<button role="radio" data-do="hint" data-k="${k}" aria-checked="${!!k === !!SET.hint}">${t}</button>`).join('')}</div><div class="three">${Object.entries(T.LANGS).map(([k, l]) => `<label>${l.name}<select data-change="min" data-lang="${k}" id="min-${k}">${l.levels.map((v) => `<option ${v === SET.min[k] ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`).join('')}</div></section>
    <section><h2>夥伴圖片</h2><p>選一張自己的圖片，會變成小像素人，和怪獸一起站在首頁。只存在這台裝置。</p><div class="row">${SET.pal ? `<img src="${SET.pal}" alt="目前的夥伴" style="width:96px;height:96px;object-fit:contain;image-rendering:pixelated">` : ''}<button class="btn" data-do="pal">選圖片</button>${SET.pal ? '<button class="btn bad" data-do="noPal">拿掉</button>' : ''}</div><input type="file" id="fpal" accept="image/*" data-change="palFile" hidden></section>
    ${ai.trial() ? '' : `<section><h2>每天提醒</h2><p>會打開 Google 日曆，已經填好每天晚上 9 點，按儲存就行。</p><a class="btn" href="${cal()}" target="_blank" rel="noopener">加到日曆</a></section>
    <section><h2>備份、搬到另一台</h2><p>手機和電腦的單字是分開存的。在一台匯出，到另一台匯入，兩邊會合在一起。</p>${alone ? '' : '<p class="sub">iPhone 請用 Safari 打開，按「分享」→「加入主畫面」，再從主畫面打開。不然太久沒用，系統可能會清掉資料。</p>'}<div class="row"><button class="btn" data-do="out">匯出</button><button class="btn" data-do="in">匯入</button></div><input type="file" id="fin" accept="application/json,.json" data-change="inFile" hidden></section>`}
  </div>`;
  acts = {
    async key() {
      const key = $('#key').value.trim();
      const say = (t, c) => ($('#key-say') ? ($('#key-say').innerHTML = `<span class="${c}">${esc(t)}</span>`) : 0);
      if (!key) return say('先貼上金鑰', 'warn');
      $('#key-ok').disabled = true;
      say('檢查中…', 'sub');
      try {
        SET.models = await ai.check(key);
        SET.key = key;
        SET.how = '';
        keepSet();
        [...jobs].forEach(([k, j]) => j.run || jobs.delete(k));
        toast('金鑰可以用了！');
        if (/^#\/set/.test(location.hash)) render();
      } catch (e) {
        say(ai.explain(e), 'warn');
        if ($('#key-ok')) $('#key-ok').disabled = false;
      }
    },
    real: (b) => ((SET.real = b.dataset.k === '1'), keepSet(), render()),
    voice: (e) => ((SET.voice = e.value), keepSet()),
    hint: (b) => ((SET.hint = b.dataset.k === '1'), keepSet(), $$('[data-do=hint]').forEach((k) => k.setAttribute('aria-checked', k === b))),
    noKey: () => ((SET.key = ''), (SET.models = null), keepSet(), render()),
    min: (e) => ((SET.min = { ...SET.min, [e.dataset.lang]: e.value }), keepSet(), toast('存好了，之後加的素材會照這個挑')),
    pal: () => $('#fpal').click(),
    noPal: () => ((SET.pal = ''), keepSet(), render()),
    async palFile(e) {
      try {
        const b = await createImageBitmap(e.files[0]);
        const k = 48 / Math.max(b.width, b.height);
        const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(b.width * k)), height: Math.max(1, Math.round(b.height * k)) });
        const x = c.getContext('2d');
        x.imageSmoothingQuality = 'high';
        x.drawImage(b, 0, 0, c.width, c.height);
        SET.pal = c.toDataURL('image/png');
        keepSet();
        render();
      } catch {
        toast('這張圖片打不開，請換一張');
      }
    },
    async out() {
      const src = [...DB.src.values()].map((s) => ({ ...s, parts: s.parts.map(({ img, ...p }) => p) }));
      const file = new File([JSON.stringify({ app: 'word-monsters', at: Date.now(), src, word: allWords(), pos: POS, folders: folders() })], `單字怪獸備份-${md(Date.now())}.json`, { type: 'application/json' });
      if (/iPhone|iPad|Android/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).catch(() => {});
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast('備份檔下載好了');
    },
    in: () => $('#fin').click(),
    async inFile(e) {
      try {
        const d = JSON.parse(await e.files[0].text());
        if (d.app !== 'word-monsters') throw 0;
        let n = 0;
        const newer = (map, o) => !map.has(o.id) || (o.updated || 0) > (map.get(o.id).updated || 0);
        for (const s of d.src || []) if (s?.id && Array.isArray(s.parts) && newer(DB.src, s)) DB.src.set(s.id, s), await store.put('src', s);
        for (const w of d.word || []) if (w?.id && w.w && T.LANGS[w.lang] && newer(DB.word, w)) DB.word.set(w.id, w), await store.put('word', w), n++;
        for (const [k, v] of Object.entries(d.pos || {})) if (DB.src.has(k) && (v?.at || 0) > (POS[k]?.at || 0)) POS[k] = v;
        store.savePos(POS);
        SET.folders = [...new Set([...folders(), ...(d.folders || []).map((f) => str(f, 20))])].filter(Boolean);
        SET.lang = '';
        keepSet();
        toast(`匯入了 ${n} 個單字`);
        go('#/words');
      } catch {
        toast('這不是單字怪獸的備份檔');
      }
    },
  };
}

// ══ 開機 ══
(async () => {
  for (const s of await store.all('src')) DB.src.set(s.id, s);
  for (const w of await store.all('word')) DB.word.set(w.id, w);
  if (!SET.seeded) {
    for (const s of samples()) if (!DB.src.has(s.id)) await saveSrc(s);
    SET.seeded = true;
    keepSet();
  }
  for (const s of samples()) {
    const old = DB.src.get(s.id); // 以前就有的日文示例，補上假名
    old?.parts?.[0]?.s.forEach((l, k) => s.parts[0].s[k]?.x === l.x && (l.f ??= s.parts[0].s[k].f));
  }
  if (SET.ask !== 2) (SET.how = ''), (SET.ask = 2), keepSet(); // 問法改了，以前記住的方法重新試一次
  if (SET.key && !(SET.models?.voice && SET.models.at > Date.now() - 7 * srs.DAY))
    fresh = ai.check(SET.key).then((m) => ((SET.models = m), /^read/.test(SET.how) || (SET.how = ''), keepSet()), () => {}); // 模型常換，每週重查一次
  addEventListener('hashchange', render);
  render();
  if (await ai.findClaude()) render();
  if (store.volatile) toast('這個視窗存不了資料（可能是無痕模式），關掉就會不見。');
})();
