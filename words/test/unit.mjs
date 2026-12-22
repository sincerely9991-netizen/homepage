// 算法的自动检查：node --test test/unit.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as srs from '../lib/srs.js';
import * as T from '../lib/text.js';
import { objectScanner, lineScanner, pickModels } from '../lib/ai.js';
import { joinLines } from '../lib/files.js';
import { samples } from '../lib/samples.js';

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
  const m = T.mergeCaptions(a, 'en');
  assert.ok(m.length >= 1 && m[0].t === 1);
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
  assert.equal(pickModels([m('gemini-4-pro')]), null);
});
test('PDF 断行拼回段落', () => {
  const L = (s, at) => ({ s, at });
  assert.equal(joinLines([L('The joint is dam-', 100), L('aged by load.', 88), L('Next line', 76), L('New paragraph', 50), L('12', 20)]), 'The joint is damaged by load. Next line\nNew paragraph');
  assert.equal(joinLines([L('貫は柱を貫いて', 100), L('通す材である。', 88)]), '貫は柱を貫いて通す材である。');
});
