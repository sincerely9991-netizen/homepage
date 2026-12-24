// 算法的自动检查：node --test test/unit.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as srs from '../lib/srs.js';
import * as T from '../lib/text.js';
import { objectScanner, lineScanner, pickModels } from '../lib/ai.js';
import { joinLines } from '../lib/files.js';
import { samples } from '../lib/samples.js';
import { pickVoice, toWav } from '../lib/voice.js';

const day0 = new Date(2026, 11, 22, 21, 0).getTime();
const at = (d, h = 9) => new Date(2026, 11, 22 + d, h).getTime();
const word = (x = {}) => ({ created: day0, ...srs.fresh(day0), ...x });

test('不熟的每天复习，熟的间隔越来越长', () => {
  let w = word();
  assert.ok(srs.isDue(w, day0), '新词当天就该学');
  w = srs.review(w, 0, day0);
  assert.equal(srs.daysBetween(day0, w.due), 1);
  const gaps = [];
  let now = day0;
  for (let i = 0; i < 6; i++) {
    now = w.due + 9 * 3600e3;
    w = srs.review(w, 2, now);
    gaps.push(srs.daysBetween(now, w.due));
  }
  for (let i = 1; i < gaps.length; i++) assert.ok(gaps[i] > gaps[i - 1] * 1.8, gaps.join());
  console.log('   连续答对的间隔（天）：', gaps.join(' → '));
  w = srs.review(w, 0, w.due);
  assert.equal(srs.daysBetween(w.last, w.due), 1, '答错就回到明天');
});
test('同一天反复考，间隔不会虚涨', () => {
  let w = srs.review(word(), 1, day0);
  const due = w.due;
  for (let i = 0; i < 5; i++) w = srs.review(w, 3, day0 + i * 60e3);
  assert.equal(w.due, due);
});
test('记忆曲线：到期那天正好 80%，复习后回到 100%', () => {
  assert.ok(Math.abs(srs.recall(5, 5) - 0.8) < 1e-9);
  let w = srs.review(word(), 1, day0);
  w = srs.review(w, 2, at(2));
  const c = srs.curve(w, at(3));
  assert.ok(c.pts.every(([, r]) => r > 0 && r <= 1));
  assert.equal(c.marks.length, 3);
  assert.ok(c.pts.every((p, i) => !i || p[0] >= c.pts[i - 1][0]));
});
test('认语言', () => {
  assert.equal(T.detectLang('All right, so here we are'), 'en');
  assert.equal(T.detectLang('貫は、柱を貫いて通す水平の材である。BIM も使う'), 'ja');
  assert.equal(T.detectLang('요즘 저는 매일 아침 지하철에서 단어를 외워요.'), 'ko');
  assert.equal(T.detectLang('修理工事報告書'), 'ja');
});
test('级别高低', () => {
  assert.ok(T.rank('en', 'C1') > T.rank('en', 'B2'));
  assert.ok(T.rank('ja', '專業') > T.rank('ja', 'N1') && T.rank('ja', 'N1') > T.rank('ja', 'N5'));
  assert.equal(T.rank('ko', ''), -1);
});
test('断句', () => {
  assert.deepEqual(T.sentences('Dr. Smith came. He sat down!\nWhy?', 'en'), ['Dr. Smith came.', 'He sat down!', 'Why?']);
  assert.equal(T.sentences('貫は水平の材である。地震で傾く。', 'ja').length, 2);
  assert.equal(T.sentences('오늘은 추워요. 내일은 어때요?', 'ko').length, 2);
});
test('标词：不误伤、不重叠、长的优先', () => {
  assert.equal(T.findWord('We start the art class', 'art', 'en'), 13);
  assert.equal(T.findWord('Trunk and trunks', 'trunks', 'en'), 10);
  const m = T.marksIn('貫と貫接合部の損傷', 'ja', [{ sf: '接合' }, { sf: '貫接合部' }]);
  assert.deepEqual(m.map((k) => k.sf), ['貫接合部']);
  for (const s of samples()) for (const p of s.parts) for (const l of p.s) {
    for (const w of l.w) assert.ok(T.findWord(l.x, w[0], s.lang) >= 0, `示例里找不到 ${w[0]}`);
    const mk = T.marksIn(l.x, s.lang, l.w.map((w) => ({ sf: w[0] })));
    assert.equal(mk.length, l.w.length, l.x);
    assert.equal(T.pieces(l.x, s.lang, mk).map((k) => k.text).join(''), l.x);
    for (const w of l.w) assert.equal(T.level(s.lang, w[3]), w[3]);
  }
});
test('YouTube 链接的各种写法', () => {
  for (const u of ['https://www.youtube.com/watch?v=jNQXAC9IVRw', 'https://youtu.be/jNQXAC9IVRw?si=abc', 'https://m.youtube.com/watch?app=desktop&v=jNQXAC9IVRw&t=3s', 'https://www.youtube.com/shorts/jNQXAC9IVRw', 'youtube.com/live/jNQXAC9IVRw?feature=share'])
    assert.equal(T.ytId(u), 'jNQXAC9IVRw', u);
  assert.equal(T.ytId('https://example.com/watch?v=jNQXAC9IVRw'), null);
});
test('粘贴的逐字稿：面板复制、带读秒标签、SRT、VTT', () => {
  const a = T.parseTranscript('0:01\nall right so here we are\n0:05\nthe cool thing\nabout these guys\n0:12\n[Music]\n1:02:03\nthe end');
  assert.deepEqual(a.map((c) => [c.t, c.x]), [[1, 'all right so here we are'], [5, 'the cool thing about these guys'], [3723, 'the end']]);
  const b = T.parseTranscript('0:03\n3 seconds\nhello there\n1:05\n1 minute, 5 seconds\nsecond line');
  assert.deepEqual(b.map((c) => c.x), ['hello there', 'second line']);
  const b2 = T.parseTranscript('0:033 秒你好\n1:051 分钟 5 秒第二句');
  assert.deepEqual(b2.map((c) => [c.t, c.x]), [[3, '你好'], [65, '第二句']]);
  const c = T.parseTranscript('1\n00:00:01,200 --> 00:00:03,360\nAll right\n\n2\n00:00:05,318 --> 00:00:07,974\nthe cool thing');
  assert.deepEqual(c, [{ t: 1.2, e: 3.36, x: 'All right' }, { t: 5.318, e: 7.974, x: 'the cool thing' }]);
  const d = T.parseTranscript('WEBVTT\nKind: captions\n\n00:01.000 --> 00:02.000\n<c>hi</c>\n\n00:03.000 --> 00:04.000\nyou');
  assert.deepEqual(d.map((k) => k.x), ['hi', 'you']);
  assert.equal(T.parseTranscript('这是一篇普通文章，没有时间。\n第二行。'), null);
  const m = T.cuesToSentences(a, 'en');
  assert.deepEqual(m.map((s) => s.t), [1, 3723]);
});
test('补全起止时间', () => {
  const l = T.fixTimes([{ t: 1, e: NaN, x: 'a' }, { t: 5, e: 30, x: 'b' }, { t: 8, e: 8, x: 'hello world hello world hello world' }]);
  assert.equal(l[0].e, 5);
  assert.ok(l[1].e <= 8.8);
  assert.ok(l[2].e > 9);
});
test('答案：大小写、片假名、写假名都算对', () => {
  assert.ok(T.sameAnswer({ w: 'trunk', sf: 'trunks', lang: 'en' }, ' Trunks '));
  assert.ok(T.sameAnswer({ w: '貫く', sf: '貫いて', rd: 'つらぬく', lang: 'ja' }, 'ツラヌク'));
  assert.ok(!T.sameAnswer({ w: 'trunk', sf: 'trunks', rd: 'trʌŋk', lang: 'en' }, 'trʌŋk'));
  assert.ok(!T.sameAnswer({ w: 'trunk', sf: 'trunks', lang: 'en' }, ''));
});
test('AI 的回答不管怎么包装都能拆出来，断在哪都行', () => {
  const objs = [{ x: 'a "q" {b}', w: [['p', 'q']] }, { x: 'c\\d' }];
  for (const text of [objs.map((o) => JSON.stringify(o)).join('\n'), JSON.stringify(objs, null, 2), '```json\n' + JSON.stringify({ sentences: objs }) + '\n```', objs.map((o) => JSON.stringify(o)).join('\n') + '\n{"x":"断在这'])
    for (const size of [1, 7, 9999]) {
      const got = [];
      const feed = objectScanner((o) => got.push(o));
      for (let i = 0; i < text.length; i += size) feed(text.slice(i, i + size));
      assert.deepEqual(got, objs, text.slice(0, 30));
    }
});
test('逐字稿一行一句：各種寫法、斷在哪都行', () => {
  const text = '00:02 Good morning.\n[00:05] - How are you?\n1:02:03 Fine: thanks.\n\nnot a line\n62:10  And you?\n';
  for (const size of [1, 5, 999]) {
    const got = [];
    const feed = lineScanner((t, x) => got.push([t, x]));
    for (let i = 0; i < text.length; i += size) feed(text.slice(i, i + size));
    assert.deepEqual(got, [[2, 'Good morning.'], [5, 'How are you?'], [3723, 'Fine: thanks.'], [3730, 'And you?']]);
  }
});
test('自动选模型：取最新的 Flash，不选画图、语音那些', () => {
  const m = (name, g = ['generateContent']) => ({ name: 'models/' + name, supportedGenerationMethods: g });
  const r = pickModels([m('gemini-3.6-flash'), m('gemini-3.8-flash'), m('gemini-3.5-flash-lite'), m('gemini-3.8-flash-image'), m('gemini-3.8-flash-tts'), m('gemini-4-pro'), m('gemini-3.1-flash-lite'), m('text-embedding-9', ['embedContent'])]);
  assert.deepEqual(r.big, ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite']);
  assert.equal(r.small[0], 'gemini-3.5-flash-lite');
  const n = pickModels([m('gemini-3.8-flash'), m('gemini-3.5-flash-lite'), m('gemini-helium'), m('gemini-4-hydrogen'), m('gemini-4-carbon'), m('gemini-flash-latest')]);
  assert.deepEqual(n.read, ['gemini-helium', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen', 'gemini-3.8-flash']);
  assert.deepEqual(pickModels([m('gemini-3.8-flash'), m('gemini-2.5-pro-preview-tts'), m('gemini-2.5-flash-preview-tts'), m('gemini-3.8-flash-lite-tts'), m('gemini-3.1-flash-tts-preview'), m('gemini-3.8-flash-tts')]).voice, ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts', 'gemini-2.5-pro-preview-tts']);
  assert.equal(pickModels([m('gemini-4-pro')]), null);
});
test('PDF 断行拼回段落', () => {
  const L = (s, at) => ({ s, at });
  assert.equal(joinLines([L('The joint is dam-', 100), L('aged by load.', 88), L('Next line', 76), L('New paragraph', 50), L('12', 20)]), 'The joint is damaged by load. Next line\nNew paragraph');
  assert.equal(joinLines([L('貫は柱を貫いて', 100), L('通す材である。', 88)]), '貫は柱を貫いて通す材である。');
});

test('時間的各種寫法', () => {
  for (const [v, t] of [['0:05', 5], ['62:10.5', 3730.5], ['1:02:03', 3723], ['00:00:01,200', 1.2], ['01:23:450', 83.45], ['83.4s', 83.4], ['[00:07.25]', 7.25]]) assert.ok(Math.abs(T.anyTime(v) - t) < 1e-9, v);
  for (const v of ['hello', '1:xx', '']) assert.ok(Number.isNaN(T.anyTime(v)), v);
  const got = [];
  lineScanner((t, x) => got.push([t, x]))('0:01.500|one\n[00:03.2] | two\n00:05.0 --> 00:06.0 | three\n62:10|four | five\n12.5|six\n');
  assert.deepEqual(got, [[1.5, 'one'], [3.2, 'two'], [5, 'three'], [3730, 'four | five'], [12.5, 'six']]);
});
test('字幕排成句子：句子從哪個字開始，就用那個字的時間', () => {
  const c = (...l) => l.map(([t, x]) => ({ t, x }));
  const a = T.cuesToSentences(c([10, 'so this is the end. And now'], [12, 'we start again with Dr. Smith.'], [15, 'It costs 3.5 dollars.']), 'en');
  assert.deepEqual(a.map((s) => s.x), ['so this is the end.', 'And now we start again with Dr. Smith.', 'It costs 3.5 dollars.']);
  assert.equal(a[0].t, 10);
  assert.ok(a[1].t > 11 && a[1].t < 12, '第二句從那段字幕的中間開始：' + a[1].t);
  assert.equal(a[2].t, 15);
  assert.ok(a.every((s, i) => s.e > s.t && (!a[i + 1] || s.e <= a[i + 1].t + 1e-9)));
  const j = T.cuesToSentences(c([1, '貫は柱を'], [3, '貫いて通す。地震で'], [5, '揺れる。']), 'ja');
  assert.deepEqual(j.map((s) => s.x), ['貫は柱を貫いて通す。', '地震で揺れる。']);
  const gap = T.cuesToSentences(c([1, 'hello there'], [20, 'after a long pause'], [22, '>> someone else']), 'en');
  assert.deepEqual(gap.map((s) => [s.t, s.x]), [[1, 'hello there'], [20, 'after a long pause'], [22, 'someone else']]);
  // 沒有標點的自動字幕：不會變成一大坨，每句的開頭都是真的時間
  const raw = Array.from({ length: 60 }, (_, i) => [i * 3, 'and then we went to the old house']);
  const r = T.cuesToSentences(c(...raw), 'en');
  assert.ok(r.every((s) => s.x.length <= 135), String(Math.max(...r.map((s) => s.x.length))));
  assert.ok(r.every((s) => Math.abs(s.t / 3 - Math.round(s.t / 3)) < 0.01), '都從某一段字幕的開頭開始');
  assert.equal(r.map((s) => s.x).join(' '), raw.map((k) => k[1]).join(' '), '一個字都沒掉');
  assert.deepEqual(T.cuesToSentences([], 'en'), []);
});
test('一邊收一邊排：前面排好的句子不會變', () => {
  const cues = Array.from({ length: 80 }, (_, i) => ({ t: i * 2.5, x: ['well I think that', 'the old wooden house, you know', 'was built by hand.', 'It took ten years and'][i % 4] }));
  const end = T.cuesToSentences(cues, 'en').map((s) => s.x);
  for (let n = 5; n < 80; n += 5) {
    const now = T.cuesToSentences(cues.slice(0, n), 'en').map((s) => s.x);
    assert.deepEqual(now.slice(0, -4), end.slice(0, Math.max(0, now.length - 4)));
  }
});
test('對時：一個點整部平移，兩個點中間按比例', () => {
  assert.equal(T.warp(10, null), 10);
  assert.equal(T.warp(10, [{ t: 50, d: 2 }]), 12);
  const f = [{ t: 0, d: 0 }, { t: 100, d: 10 }];
  assert.equal(T.warp(50, f), 55);
  assert.equal(T.warp(200, f), 210);
  assert.equal(T.warp(1, [{ t: 5, d: -3 }]), 0);
});
test('假名：送假名不標、對不上的不標、不影響點字', () => {
  assert.deepEqual(T.rubyIn('取り替える', [['取', 'と'], ['替', 'か']]), [{ a: 0, b: 1, r: 'と' }, { a: 2, b: 3, r: 'か' }]);
  assert.deepEqual(T.rubyIn('柱を選ぶ', [['選ぶ', 'えらぶ'], ['木', 'き'], ['ab', 'x']]), [{ a: 2, b: 3, r: 'えら' }]);
  assert.deepEqual(T.rubyIn('柱', null), []);
  const x = '貫は水平の材だ';
  const p = T.pieces(x, 'ja', T.marksIn(x, 'ja', [{ sf: '水平' }]), T.rubyIn(x, [['貫', 'ぬき'], ['水平', 'すいへい'], ['材', 'ざい']]));
  assert.equal(p.map((k) => k.text).join(''), x);
  assert.deepEqual(p.flatMap((k) => k.ruby.map((r) => k.text.slice(r.a, r.b) + r.r)), ['貫ぬき', '水平すいへい', '材ざい']);
  for (const s of samples()) for (const l of s.parts[0].s) if (s.lang === 'ja') {
    const got = T.rubyIn(l.x, l.f);
    assert.equal(got.length, l.f.length, l.x);
    const left = [...l.x].filter((c, i) => T.hasHan(c) && !got.some((r) => i >= r.a && i < r.b));
    assert.deepEqual(left, [], '示例的漢字都有讀音');
  }
});
test('認出同一句話：切法不同也認得', () => {
  assert.ok(T.alike('And now we start again.', 'so this is it and now we start again with him')[0] > 0.9);
  assert.ok(T.alike('And now we start again.', 'The trunk is really long.')[0] < 0.3);
});

test('沒標點的字幕：分行以後，每行對回原本的秒數', () => {
  const raw = '今日は京都の町家を見に行きますこの柱は百年前のものですとても太いですね傷んだところだけ直しました'.split('');
  const cues = [];
  for (let i = 0; i < raw.length; i += 9) cues.push({ t: i * 0.17, x: raw.slice(i, i + 9).join('') });
  assert.ok(T.bare(T.cuesToSentences(cues, 'ja'), 'ja'));
  const lines = ['今日は京都の町家を見に行きます。', 'この柱は百年前のものです。', 'とても太いですね。', '傷んだところだけ直しました。'];
  const s = T.recut(cues, lines, 'ja');
  assert.deepEqual(s.map((k) => k.x), lines);
  const real = [0, 15, 27, 35].map((k) => k * 0.17);
  s.forEach((k, i) => assert.ok(Math.abs(k.t - real[i]) < 0.35, `${k.t} ${real[i]}`));
  assert.ok(!T.bare(s, 'ja'));
  assert.equal(T.recut(cues, ['全然違う話をしています。', '関係のない文章です。'], 'ja'), null, '內容被改掉就不採用');
  assert.equal(T.recut(cues, [], 'ja'), null);
  const some = T.recut(cues, lines.slice(0, 3), 'ja'); // AI 寫到一半斷掉
  assert.ok(some.length > 3 && some.every((k, i) => !i || k.t >= some[i - 1].t));
});
test('AI 漏掉幾個口頭禪，後面的時間不會跟著跑掉', () => {
  const raw = 'um so the house is uh really old you know and the roof was um fixed last year by a carpenter from the next town he did a great job'.split(' ');
  const cues = [];
  for (let i = 0; i < raw.length; i += 6) cues.push({ t: i * 0.4, x: raw.slice(i, i + 6).join(' ') });
  const s = T.recut(cues, ['So the house is really old, you know.', 'And the roof was fixed last year by a carpenter from the next town.', 'He did a great job.'], 'en');
  assert.ok(Math.abs(s[2].t - 25 * 0.4) < 0.6, String(s[2]?.t));
});
test('有標點的不用重新斷句', () => {
  assert.ok(!T.bare([{ x: 'This is a full sentence that ends well.' }, { x: 'And here is another one, right?' }], 'en'));
  assert.ok(!T.bare([{ x: 'Short.' }], 'en'));
});
test('裝置的聲音：避開搞怪的，挑最自然的', () => {
  const v = (name, lang = 'ja-JP', d = false) => ({ name, lang, default: d });
  assert.equal(pickVoice([v('Eddy (日文（日本）)'), v('Flo (日文（日本）)'), v('Grandma (日文（日本）)'), v('Kyoko'), v('Samantha', 'en-US')], 'ja').name, 'Kyoko');
  assert.equal(pickVoice([v('Kyoko'), v('Google 日本語')], 'ja').name, 'Google 日本語');
  assert.equal(pickVoice([v('Kyoko'), v('Kyoko (Enhanced)'), v('Google 日本語')], 'ja').name, 'Kyoko (Enhanced)');
  assert.equal(pickVoice([v('Samantha', 'en-US')], 'ja'), null);
});
test('語音檔：去掉頭尾空白，全是空白的不要', () => {
  const pcm = new Int16Array(24000 * 2);
  for (let i = 12000; i < 24000; i++) pcm[i] = Math.sin(i / 8) * 9000;
  const w = toWav(new Uint8Array(pcm.buffer), 24000);
  assert.equal(new TextDecoder().decode(w.slice(0, 4)), 'RIFF');
  const sec = (w.length - 44) / 48000;
  assert.ok(sec > 0.6 && sec < 0.8, String(sec));
  assert.equal(toWav(new Uint8Array(48000), 24000), null);
});
