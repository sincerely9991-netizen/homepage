// 把 app 當成真人在用，從頭點一遍：先開 python3 -m http.server 8123，再 node test/e2e.cjs
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const { install, sse } = require('./fakes.cjs');
const URL = process.env.APP || 'http://127.0.0.1:8123/';
const dir = fs.mkdtempSync(os.tmpdir() + '/wm-');
const steps = {};
// 測試用的假影片素材，句子是自己編的
const FILM = {
  id: 'fix-yt', type: 'yt', vid: 'jNQXAC9IVRw', title: 'Test film', lang: 'en', dur: 19,
  parts: [{ a: 0, b: 19, st: 'ok', s: [
    { t: 1.2, e: 4.6, x: 'This morning I am walking through a quiet forest.', zh: '今天早上我走在安靜的森林裡。', w: [['quiet', 'quiet', 'ˈkwaɪət', 'A2', '形', '安靜的']] },
    { t: 5.3, e: 12.4, x: 'What I love is how tall and straight the trunks are.', zh: '我喜歡樹幹又高又直的樣子。', w: [['trunks', 'trunk', 'trʌŋk', 'B2', '名', '樹幹']] },
  ] }],
};

const words = (p) => p.evaluate(async () => (await import('./lib/store.js')).all('word'));
const srcs = (p) => p.evaluate(async () => (await import('./lib/store.js')).all('src'));
const go = async (p, h) => (await p.evaluate((x) => (location.hash = x), h), await p.waitForTimeout(120));
const key = async (p, k = 'good') => {
  await go(p, '#/set');
  await p.fill('#key', k);
  await p.click('#key-ok');
};
const ready = async (p) => (await key(p), await p.waitForSelector('#key-say .good'), await go(p, '#/'));
const addYT = async (p, url = 'https://youtu.be/dQw4w9WgXcQ?si=x') => (await p.fill('#url', url), await p.click('form[data-submit=link] .btn'));

steps['金鑰：錯的會說明，對的會選好模型'] = async (p) => {
  await key(p, 'bad');
  await p.waitForSelector('#key-say .warn');
  assert.match(await p.textContent('#key-say'), /金鑰不對/);
  await key(p);
  await p.waitForSelector('#key-say .good');
  assert.match(await p.textContent('#key-say'), /gemini-helium.*gemini-3\.5-flash-lite/);
};
steps['貼 YouTube 連結：先出原文，再補中文和級別'] = async (p, seen) => {
  await ready(p);
  await addYT(p);
  await p.waitForSelector('.line >> nth=2');
  assert.equal(await p.locator('.line').count(), 3);
  await p.waitForFunction(() => document.querySelector('#title').textContent === 'Test video');
  await p.waitForSelector('.zh >> nth=2');
  assert.match(await p.textContent('.line >> nth=0'), /0:02.*how bridges survive.*第 0 句的中文/s);
  await p.click('.picks summary');
  assert.match(await p.textContent('.picks'), /earthquakesB2|bridgesB2/);
  const part = seen[0].body.contents[0].parts[0];
  assert.equal(part.fileData.fileUri, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.deepEqual(part.videoMetadata, { contentLayers: ['TRANSCRIPT'] }, '只讀逐字稿，不聽聲音');
  assert.equal(seen[0].model, 'gemini-helium');
  assert.match(seen[1].text, /Traditional Chinese \(Taiwan wording\)/);
  assert.equal(seen.length, 2);
  await p.reload();
  await p.waitForSelector('.line >> nth=2');
  await p.waitForTimeout(300);
  assert.equal(seen.length, 2, '重新打開不會再花一次額度');
};
steps['長影片：自動一段接一段，接成一長條'] = async (p, seen) => {
  await ready(p);
  await p.evaluate(() => import('./lib/player.js').then((m) => m.loadYT()).then(() => (window.__yt.dur = 1500)));
  await addYT(p);
  await p.waitForSelector('.line >> nth=8');
  assert.equal(await p.locator('.line').count(), 9);
  assert.ok(await p.locator('#chips').isHidden());
  assert.deepEqual((await p.locator('.ts').allTextContents()).map((t) => t.trim()), ['0:02', '0:07', '0:12', '10:02', '10:07', '10:12', '20:02', '20:07', '20:12']);
  await p.waitForSelector('.zh >> nth=8');
  await p.waitForFunction(() => !document.querySelector('#more').textContent);
  assert.equal(seen.filter((c) => /Write out/.test(c.text)).length, 3);
  await p.click('.ts >> nth=7');
  await p.waitForFunction(() => document.querySelector('.line.on')?.dataset.p === '2');
  assert.equal(await p.evaluate(() => window.__yt.log.filter((x) => x[0] === 'seek').pop()[1]), 1206.75);
};
steps['長影片：自動一段接一段，接成一長條'].relative = true;
steps['原聲：播一次就停、播三次、循環、自動下一句、倍速'] = async (p) => {
  await go(p, '#/s/fix-yt');
  await p.waitForSelector('.line');
  await p.waitForFunction(() => window.__yt?.p);
  await p.evaluate(() => (window.__yt.fast = 12));
  const log = () => p.evaluate(() => window.__yt.log.splice(0));
  const playing = () => p.evaluate(() => window.__yt.p.st === 1);
  await p.click('.ts >> nth=0');
  await p.waitForFunction(() => window.__yt.p.st === 2);
  let l = await log();
  assert.deepEqual(l.filter((x) => x[0] === 'seek').map((x) => x[1]), [0.95], '從這句開頭前一點點開始');
  assert.ok(Math.abs(l.find((x) => x[0] === 'pause')[1] - 4.9) < 1.2, '在這句結尾停：' + JSON.stringify(l));
  await p.selectOption('#times', '3');
  await p.click('.ts >> nth=0');
  await p.waitForFunction(() => window.__yt.p.st === 2);
  assert.equal((await log()).filter((x) => x[0] === 'seek').length, 3);
  await p.selectOption('#times', '0');
  await p.click('.ts >> nth=0');
  await p.waitForFunction(() => window.__yt.log.filter((x) => x[0] === 'seek').length >= 5);
  assert.ok(await playing(), '循環時不會停');
  await p.click('[data-do=toggle]');
  await p.waitForFunction(() => window.__yt.p.st === 2);
  await log();
  await p.selectOption('#times', '1');
  await p.click('[data-do=auto]');
  await p.selectOption('#rate', '0.75');
  await p.click('.ts >> nth=0');
  await p.waitForFunction(() => document.querySelector('.line.on')?.dataset.i === '1');
  await p.waitForFunction(() => window.__yt.p.st === 2);
  l = await log();
  assert.ok(l.some((x) => x[0] === 'rate' && x[1] === 0.75));
  await p.reload();
  await p.waitForSelector('.line');
  assert.equal(await p.inputValue('#rate'), '0.75', '記得上次的倍速');
  assert.equal(await p.getAttribute('[data-do=auto]', 'aria-pressed'), 'true');
};
steps['直接點影片的播放鍵：字幕跟著走'] = async (p) => {
  await go(p, '#/s/fix-yt');
  await p.waitForFunction(() => window.__yt?.p?.st === -1 && document.querySelector('.line'));
  await p.waitForTimeout(80);
  await p.evaluate(() => { window.__yt.fast = 10; window.__yt.p.playVideo(); });
  await p.waitForFunction(() => document.querySelector('.line.on')?.dataset.i === '1');
};
steps['作者不准嵌入的影片：說清楚，逐字稿照樣有，改用朗讀'] = async (p) => {
  await ready(p);
  await p.evaluate(async () => { const m = await import('./lib/player.js'); const YT = await m.loadYT(); window.__yt.dur = 0; const P = YT.Player; YT.Player = class extends P { constructor(el, o) { super(el, o); setTimeout(() => o.events.onError({ data: 150 }), 60); } }; });
  await addYT(p);
  await p.waitForFunction(() => /作者不允許/.test(document.querySelector('#toast').textContent));
  await p.click('.ts >> nth=0');
  await p.waitForFunction(() => /bridges/.test(window.__said[0]?.[0]));
};
steps['貼逐字稿：馬上就有；有金鑰會再補中文'] = async (p, seen) => {
  await addYT(p);
  await p.waitForSelector('#state [data-do=paste]');
  await p.click('#state [data-do=paste]');
  await p.fill('#t-text', '0:01\nGood morning everyone.\n0:05\nToday we will talk\n0:09\nabout old wood.\n10:20\nThe end.');
  await p.click('dialog .pri');
  await p.waitForSelector('.line >> nth=2');
  assert.deepEqual(await p.locator('.x').allTextContents(), ['Good morning everyone.', 'Today we will talk about old wood.', 'The end.']);
  assert.equal(seen.length, 0);
  await key(p);
  await p.waitForSelector('#key-say .good');
  await go(p, '#/');
  await p.click('.item >> nth=0');
  await p.waitForSelector('.zh >> nth=2');
  assert.ok(seen.every((c) => /numbered sentences/.test(c.text)), '有逐字稿就不再聽影片');
  const s = (await srcs(p)).find((k) => k.vid === 'dQw4w9WgXcQ').parts;
  assert.deepEqual([s[0].s[0].t, s[0].s[1].t, s[1].s[0].t], [1, 5, 620]);
};
steps['點字：查意思、存、連成片語、自己寫意思'] = async (p, seen) => {
  await go(p, '#/s/fix-yt');
  await p.click('.tk:text-is("love")');
  assert.match(await p.textContent('#sheet'), /填好 Gemini 金鑰/);
  await p.fill('#mine', '很酷');
  await p.click('[data-do=save]');
  await p.waitForSelector('#sheet [data-do=drop]');
  await ready(p);
  await go(p, '#/s/fix-yt');
  await p.click('.tk:text-is("tall")');
  await p.waitForSelector('#sheet .mean');
  assert.match(await p.textContent('#sheet'), /tall.*B2.*查到的意思/s);
  await p.click('[data-do=ext][data-d="1"]');
  await p.waitForFunction(() => /tall and/.test(document.querySelector('#sheet .big').textContent) && document.querySelector('#sheet .mean'));
  assert.equal(seen.filter((c) => /tapped/.test(c.text)).length, 2);
  assert.ok(seen.every((c) => c.model === 'gemini-3.5-flash-lite'), '查單字用省額度的模型');
  await p.click('[data-do=save]');
  const w = await words(p);
  assert.deepEqual(w.map((k) => k.w).sort(), ['love', 'tall and'].sort());
  assert.ok(w.every((k) => k.vid === 'jNQXAC9IVRw' && k.t === 5.3), '單字記得它在影片的哪一句');
  await p.click('#sheet [data-do=drop]');
  await p.waitForFunction(() => document.querySelector('#sheet').hidden);
  assert.equal((await words(p)).length, 1);
};
steps['貼文章：英日韓都能切句、翻譯、朗讀'] = async (p) => {
  await ready(p);
  for (const [t, lang, n] of [['The wooden joints failed. Engineers repaired them.', 'en', 2], ['大工は木材を選ぶ。柱を立てる。', 'ja', 2], ['오늘은 날씨가 좋아요. 산책할까요?', 'ko', 2]]) {
    await go(p, '#/');
    await p.click('[data-do=article]');
    await p.fill('#a-text', t);
    await p.click('dialog .pri');
    await p.waitForFunction(() => /第 1 句的中文/.test(document.querySelector('#lines')?.textContent));
    assert.equal(await p.locator('.line').count(), n);
    await p.click('.ts >> nth=1');
    await p.waitForTimeout(60);
    assert.equal((await p.evaluate(() => window.__said.at(-1)))[1].slice(0, 2), lang);
  }
};
steps['PDF：有文字的直接讀，掃描的交給 AI 認字'] = async (p, seen, ctx) => {
  const q = await ctx.newPage();
  await q.setContent('<style>@page{size:A5}h1{break-before:page}</style><p lang="ja" style="font:18px Noto Sans CJK JP">貫は柱を貫いて通す水平の材である。地震のときに揺れを抑える働きをもつ。修理では傷んだ部分だけを取り替える。</p><h1 style="height:300px;background:#ddd"></h1>');
  await q.pdf({ path: dir + '/t.pdf', printBackground: true });
  await q.close();
  await ready(p);
  await p.setInputFiles('#fpdf', dir + '/t.pdf');
  await p.waitForSelector('#p-ok');
  assert.match(await p.textContent('dialog'), /共 2 頁/);
  await p.click('#p-ok');
  await p.waitForSelector('.line');
  assert.match(await p.textContent('.x'), /^貫は柱を貫いて通す水平の材である。$/);
  assert.equal(await p.locator('.line').count(), 3);
  await p.click('#chips button >> nth=1');
  await p.waitForFunction(() => /柱の根元が腐朽/.test(document.querySelector('#lines').textContent));
  assert.equal(seen.at(-1).body.contents[0].parts[0].inlineData.mimeType, 'image/jpeg');
};
steps['圖片：認字、挑生字'] = async (p) => {
  await ready(p);
  await p.setInputFiles('#fimg', __dirname + '/../icons/icon-512.png');
  await p.waitForFunction(() => /柱の根元が腐朽/.test(document.querySelector('#lines')?.textContent));
  assert.match(await p.textContent('.picks summary'), /2 個 N2 以上/);
};
steps['自己寫：一次多個，AI 補齊'] = async (p) => {
  await ready(p);
  await p.click('[data-do=card]');
  await p.fill('#c-text', 'thrive\n貫く，貫穿\n금방');
  await p.click('dialog .pri');
  await p.waitForFunction(() => document.querySelectorAll('.wrow').length === 3 && /AI 補的意思/.test(document.querySelector('#wl').textContent));
  const w = await words(p);
  assert.deepEqual(w.map((k) => k.lang).sort(), ['en', 'ja', 'ko']);
  assert.equal(w.find((k) => k.w === '貫く').zh, '貫穿', '自己寫的意思不會被蓋掉');
};
const stock = async (p) => {
  for (const id of ['demo-en', 'demo-ja', 'demo-ko']) {
    await go(p, '#/s/' + id);
    await p.click('.picks summary');
    await p.click('[data-do=pickAll]');
    await p.waitForTimeout(60);
  }
  await go(p, '#/s/fix-yt');
  await p.click('.tk:text-is("trunks")');
  await p.click('[data-do=save]');
};
steps['學習：三種熟悉程度，間隔不同，學完有總結'] = async (p) => {
  await stock(p);
  const n = (await words(p)).length;
  await go(p, '#/study');
  await p.click('[data-do=open]');
  assert.deepEqual(await p.locator('.grades small').allTextContents(), ['明天', '2 天後', '7 天後']);
  for (let i = 0; i < n; i++) {
    if (i) await p.click('[data-do=open]');
    await p.click(`.grades .btn >> nth=${i % 3}`);
  }
  await p.waitForSelector('text=今天的學完了');
  const w = await words(p);
  assert.ok(w.every((k) => k.reps === 1 && k.due > Date.now()));
  await go(p, '#/');
  assert.match(await p.textContent('.scene h1'), /今天都複習完了/);
};

const N = (t) => t.normalize('NFKC').toLowerCase().replace(/[\s.,!?、。，]/g, '');
/** 看題目作答；right 為假就故意答錯。回傳這一輪考了幾個字、錯了幾個 */
const solve = async (p, all, right = true) => {
  const ask = await p.textContent('.ask');
  if (/配成一對/.test(ask)) {
    const ids = await p.locator('[data-side=left]').evaluateAll((l) => l.map((b) => b.dataset.id));
    if (!right) {
      for (let k = 0; k < 2; k++) {
        await p.click(`[data-side=left][data-id="${ids[0]}"]`);
        await p.click(`[data-side=right][data-id="${ids[1]}"]`);
      }
    }
    for (const id of ids) {
      await p.click(`[data-side=left][data-id="${id}"]`);
      await p.click(`[data-side=right][data-id="${id}"]`);
    }
    await p.waitForSelector('.fb');
    return [ids.length, right ? 0 : 2];
  }
  if (/句子排好/.test(ask)) {
    const zh = await p.textContent('#card .mean');
    let rest = N(all.find((k) => zh.endsWith(k.xz)).x);
    const tiles = (await p.locator('#tiles .btn').allTextContents()).map((t, k) => [N(t), k]);
    const order = [];
    while (rest) {
      const hit = tiles.filter(([t, k]) => !order.includes(k) && rest.startsWith(t)).sort((a, b) => b[0].length - a[0].length)[0];
      assert.ok(hit, '拼不回去：' + rest);
      order.push(hit[1]);
      rest = rest.slice(hit[0].length);
    }
    for (const k of right ? order : [...order].reverse()) await p.click(`#tiles [data-k="${k}"]`);
    await p.click('#check');
  } else if (/造一句/.test(ask)) {
    if (right) {
      await p.fill('#ans', 'I made this sentence.');
      await p.click('#made');
      if (await p.locator('[data-do=self]').count()) await p.click('[data-do=self][data-g="2"]');
    } else await p.click('[data-do=giveUp]');
  } else if (await p.locator('#ans').count()) {
    if (right) {
      const zh = await p.textContent('#card .mean');
      const w = all.find((k) => zh.endsWith(k.zh));
      await p.fill('#ans', w.lang === 'ja' ? w.rd : w.w);
      await p.press('#ans', 'Enter');
    } else await p.click('[data-do=giveUp]');
  } else {
    const opts = await p.locator('.opt').allTextContents();
    const face = await p.locator('.face b').count() ? await p.textContent('.face b') : '';
    const mean = await p.locator('#card .mean').count() ? await p.textContent('#card .mean') : '';
    const quote = await p.locator('#card .quote .x').count() ? N(await p.textContent('#card .quote .x')) : '';
    const w = /空格/.test(ask) ? all.find((k) => N(k.x.replace(k.sf, '')) === quote) : face ? all.find((k) => k.w === face) : all.find((k) => mean.endsWith(k.zh));
    const good = /對嗎/.test(ask) ? (mean === w.zh ? '對' : '不對') : opts.find((o) => [w.zh, w.w, w.sf].includes(o));
    await p.click(`.opt >> nth=${opts.indexOf(right ? good : opts.find((o) => o !== good))}`);
  }
  await p.waitForSelector('.fb');
  assert.equal((await p.textContent('.fb h2')).startsWith('答對'), right, ask);
  return [1, right ? 0 : 1];
};
const exam = async (p, hash, pick = () => true) => {
  const all = await words(p);
  await go(p, hash);
  const seen = new Set();
  let total = 0;
  let wrong = 0;
  for (let i = 0; ; i++) {
    await p.waitForFunction((k) => document.querySelector('.prog-t')?.textContent.startsWith(k + ' /'), i + 1);
    seen.add(await p.textContent('.ask'));
    const [n, x] = await solve(p, all, pick(i));
    total += n;
    wrong += x;
    const last = (await p.textContent('[data-do=go]')) === '看成績';
    await p.click('[data-do=go]');
    if (last) break;
  }
  assert.equal(await p.textContent('.score'), `${total - wrong} / ${total}`);
  return { seen: [...seen], total, wrong };
};
steps['綜合考試：每題都能答完，答錯的明天再考'] = async (p) => {
  await stock(p);
  const { seen, total, wrong } = await exam(p, '#/exam/all/999/mix', (i) => i % 3 !== 1);
  const w = await words(p);
  assert.equal(total, w.length);
  assert.ok(seen.length >= 3, seen.join());
  const tomorrow = new Date();
  tomorrow.setHours(24, 0, 0, 0);
  assert.equal(w.filter((k) => k.lapses).length, wrong);
  assert.ok(w.filter((k) => k.lapses).every((k) => k.due === tomorrow.getTime()));
};
for (const [k, name, ask] of [['match', '配對', '配成一對'], ['cloze', '填空', '空格裡要填'], ['order', '重組', '排好'], ['listen', '聽力', '聽一聽'], ['fill', '拼字', '寫出來'], ['mean', '選意思', '什麼意思'], ['make', '造句（沒有 AI，自己對照）', '造一句']])
  steps['只考' + name] = async (p) => {
    await stock(p);
    await go(p, '#/review');
    await p.selectOption('#x-who', 'all');
    await p.click(`.types [data-k=${k}]`);
    const { seen, total } = await exam(p, await p.evaluate(() => location.hash), (i) => i !== 1);
    assert.deepEqual(seen.length, 1);
    assert.match(seen[0], new RegExp(ask));
    assert.ok(total >= 5, String(total));
  };
steps['造句：AI 批改，給分、改寫、說明'] = async (p, seen) => {
  await stock(p);
  await ready(p);
  await go(p, '#/exam/src-fix-yt/10/make');
  await p.fill('#ans', 'Elephant use trunk for drink water.');
  await p.click('#made');
  await p.waitForSelector('.fb.yes');
  assert.match(await p.textContent('.fb'), /可以改成.*An elephant uses its trunk.*大象用鼻子喝水.*單複數/s);
  assert.match(seen.at(-1).text, /Elephant use trunk/);
  assert.ok((await words(p)).some((w) => w.w === 'trunk' && w.reps === 1));
};
steps['書庫：分類、數量、單字數、換分類、考這份'] = async (p) => {
  await stock(p);
  await go(p, '#/lib');
  assert.deepEqual((await p.locator('.shelf button').allTextContents()).map((t) => t.trim()), ['4全部', '1影片', '3文章', '0書籍', '0圖片']);
  await p.click('.shelf [data-k=text]');
  assert.equal(await p.locator('.books article').count(), 3);
  assert.match(await p.textContent('.books article >> nth=1'), /貫のはたらき.*日文.*9 個字/s);
  await p.click('.books article >> nth=1 >> .item');
  await p.click('[data-do=menu]');
  await p.selectOption('#m-kind', 'pdf');
  await p.click('dialog .pri');
  await go(p, '#/lib');
  await p.click('.shelf [data-k=pdf]');
  assert.equal(await p.locator('.books article').count(), 1);
  await p.click('.kept .link');
  await p.waitForSelector('.ask');
  const ids = await p.locator('[data-side=left]').evaluateAll((l) => l.map((b) => b.dataset.id));
  const mine = (await words(p)).filter((w) => ids.includes(w.id));
  assert.ok(mine.length && mine.every((w) => w.lang === 'ja'), '只考這一份的字');
};
steps['在 Claude 裡打開：不用金鑰，查字和翻譯走 Claude'] = async (p) => {
  await p.addInitScript(() => {
    window.__asked = [];
    window.claude = { use: async (n) => (n === 'sample' ? async (text, o) => {
      window.__asked.push(text);
      const out = /tapped/.test(text) ? '{"sf":"wooden","base":"wooden","rd":"ˈwʊdn","lv":"B1","pos":"形","zh":"木造的","note":""}' : '{"i":0,"zh":"木造接合部壞了。","w":[["joints","joint","dʒɔɪnt","B2","名","接合部"]]}';
      for (let i = 0; i < out.length; i += 9) o.onText({ text: out.slice(0, i + 9), delta: out.slice(i, i + 9) });
      return { text: out, truncated: false };
    } : null) };
  });
  await p.reload();
  await p.waitForSelector('.item');
  await p.waitForFunction(() => !/填 Gemini 金鑰/.test(document.querySelector('#app').textContent));
  await p.click('[data-do=article]');
  await p.fill('#a-text', 'The wooden joints failed.');
  await p.click('dialog .pri');
  await p.waitForSelector('text=木造接合部壞了。');
  await p.click('.tk:text-is("wooden")');
  await p.waitForSelector('text=木造的');
  assert.equal(await p.evaluate(() => window.__asked.length), 2);
  await go(p, '#/');
  await addYT(p);
  await p.waitForSelector('#state [data-do=paste]');
};
steps['換頁太快：上一份的內容不會跑到這一頁'] = async (p) => {
  await ready(p);
  await p.evaluate(() => { const raf = window.requestAnimationFrame; window.requestAnimationFrame = (f) => setTimeout(() => raf(f), 400); });
  await addYT(p);
  await p.waitForFunction(async () => (await (await import('./lib/store.js')).all('src')).some((s) => s.vid === 'dQw4w9WgXcQ' && s.parts[0]?.st !== 'raw'));
  await go(p, '#/s/fix-yt');
  await p.waitForTimeout(700);
  assert.match(await p.textContent('#lines'), /walking through a quiet forest/);
  assert.ok(!/bridges/.test(await p.textContent('#lines')));
  await p.click('.ts >> nth=0');
  await p.waitForFunction(() => window.__yt.log.some((x) => x[0] === 'seek' && x[1] === 0.95));
};
steps['YouTube 連不上：改用朗讀，不會卡住'] = async (p) => {
  await p.route('https://www.youtube.com/iframe_api', (r) => r.abort());
  await go(p, '#/s/fix-yt');
  await p.click('.ts >> nth=0');
  await p.waitForFunction(() => window.__said.length === 1);
  assert.match(await p.textContent('#screen'), /先用朗讀的/);
};
steps['單字頁：曲線、修改、刪除；圖鑑能搜尋'] = async (p) => {
  await stock(p);
  await go(p, '#/words');
  await p.fill('#q', 'つらぬく');
  assert.equal(await p.locator('.wrow').count(), 1);
  await p.fill('#q', '搖晃');
  await p.click('.wrow');
  await p.waitForSelector('#chart svg .curve');
  await p.click('[data-do=edit]');
  await p.fill('#e-zh', '晃動');
  await p.click('dialog .pri');
  await p.waitForSelector('text=晃動');
  await p.hover('#chart svg', { position: { x: 200, y: 90 } });
  assert.match(await p.textContent('.tip'), /記得 \d+%/);
  await p.click('.head [data-do=drop]');
  await p.click('dialog .bad');
  await p.waitForSelector('#wl');
  assert.equal((await words(p)).some((k) => k.w === '揺れ'), false);
};
steps['連續聽：自動一個接一個'] = async (p) => {
  await stock(p);
  await go(p, '#/listen');
  await p.click('.play');
  await p.waitForFunction(() => window.__said.length >= 3);
  assert.equal(new Set(await p.evaluate(() => window.__said.slice(0, 3).map((s) => s[0]))).size >= 2, true);
};
steps['備份：匯出再匯入，單字和記錄都在'] = async (p) => {
  await stock(p);
  await go(p, '#/set');
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('[data-do=out]')]);
  await d.saveAs(dir + '/b.json');
  const text = fs.readFileSync(dir + '/b.json', 'utf8');
  const n = JSON.parse(text).word.length;
  assert.ok(!/good|AIza|"key"/.test(text), '備份裡沒有金鑰');
  await p.evaluate(async () => { const s = await import('./lib/store.js'); for (const w of await s.all('word')) await s.del('word', w.id); });
  await p.reload();
  await p.waitForSelector('#fin', { state: 'attached' });
  await p.setInputFiles('#fin', dir + '/b.json');
  await p.waitForFunction((k) => document.querySelectorAll('.wrow').length === k, n);
};
steps['免費次數用完：自動換模型；全用完會說明'] = async (p, seen) => {
  await ready(p);
  await addYT(p);
  await p.waitForSelector('.line');
  assert.deepEqual(seen.slice(0, 2).map((c) => c.model), ['gemini-helium', 'gemini-3.5-flash-lite']);
  await go(p, '#/s/fix-yt');
  await p.click('.tk:text-is("tall")');
  await p.waitForSelector('#sheet .warn');
  assert.match(await p.textContent('#sheet'), /今天的免費次數用完了/);
};
steps['免費次數用完：自動換模型；全用完會說明'].answer = ({ model, text }) => (model === 'gemini-helium' || /tapped/.test(text) ? { status: 429, json: { error: { code: 429, message: 'quota', details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }] } } } : null);
steps['不認得的選項：拿掉再試一次'] = async (p, seen) => {
  await ready(p);
  await addYT(p);
  await p.waitForSelector('.line');
  assert.deepEqual(seen.slice(0, 2).map((c) => !!c.body.generationConfig.thinkingConfig), [true, false]);
};
steps['不認得的選項：拿掉再試一次'].answer = ({ body }) => (body.generationConfig.thinkingConfig ? { status: 400, json: { error: { code: 400, message: 'Unknown name thinkingLevel' } } } : null);
steps['寫到一半斷掉：留下寫好的，從斷掉的地方接著寫'] = async (p, seen) => {
  await ready(p);
  await addYT(p);
  await p.waitForSelector('.line >> nth=3');
  assert.deepEqual(await p.locator('.x').allTextContents(), ['Hello there friend.', 'Second line here.', 'Third line here.', 'Last line here.']);
  assert.match(seen[1].text, /from 00:04 to/);
};
steps['有的模型不會讀逐字稿：換到會的那個，並且記住'] = async (p, seen) => {
  await ready(p);
  await addYT(p);
  await p.waitForSelector('.zh >> nth=2');
  const used = () => seen.filter((c) => /Write out/.test(c.text)).map((c) => [c.model, (c.body.contents[0].parts[0].videoMetadata.contentLayers || []).join()]);
  assert.deepEqual([...new Set(used().map((u) => u[0]))], ['gemini-helium', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen']);
  assert.ok(used().every((u) => u[1] === 'TRANSCRIPT'), '只讀逐字稿，不聽聲音');
  const n = used().length;
  await go(p, '#/');
  await addYT(p, 'https://youtu.be/aaaaaaaaaaa');
  await p.waitForSelector('.zh >> nth=2');
  assert.deepEqual(used().slice(n), [['gemini-4-hydrogen', 'TRANSCRIPT']], '第二部直接用上次成功的');
};
steps['有的模型不會讀逐字稿：換到會的那個，並且記住'].answer = ({ text, model }) => (/Write out/.test(text) && model !== 'gemini-4-hydrogen' ? { status: 400, json: { error: { code: 400, message: 'content_layers is not supported' } } } : null);
steps['長影片寫到一半被說太快：等一下，用同一種方法繼續'] = async (p, seen) => {
  await ready(p);
  await p.evaluate(() => import('./lib/player.js').then((m) => m.loadYT()).then(() => (window.__yt.dur = 1500)));
  await addYT(p);
  await p.waitForFunction(() => /3 秒後自動繼續/.test(document.querySelector('#more')?.textContent));
  await p.waitForSelector('.line >> nth=8');
  const used = seen.filter((c) => /Write out/.test(c.text)).map((c) => c.model + ' ' + c.body.contents[0].parts[0].videoMetadata.contentLayers);
  assert.deepEqual([...new Set(used)], ['gemini-helium TRANSCRIPT']);
  assert.equal(used.length, 4);
};
{
  let hit = 0;
  steps['長影片寫到一半被說太快：等一下，用同一種方法繼續'].answer = ({ text }) => (/Write out.*from 10:00/.test(text) && !hit++ ? { status: 429, json: { error: { code: 429, message: 'slow down', details: [{ quotaId: 'PerMinute' }, { retryDelay: '1s' }] } } } : null);
}
steps['都不會讀逐字稿：改成只聽聲音，原因看得到、能複製'] = async (p, seen, ctx) => {
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await ready(p);
  await addYT(p);
  await p.waitForFunction(() => /改成聽聲音/.test(document.querySelector('#state')?.textContent));
  await p.click('#state .why summary');
  assert.match(await p.textContent('#state .why'), /讀逐字稿（gemini-helium，\d+ 秒）：gemini-helium：400 content_layers is not supported/);
  await p.click('[data-do=copyWhy]');
  assert.match(await p.evaluate(() => navigator.clipboard.readText()), /youtu\.be\/dQw4w9WgXcQ.*1\. 讀逐字稿/s);
  await p.waitForTimeout(1200);
  assert.ok(await p.evaluate(() => document.querySelector('#state .why').open), '打開後不會自己關起來');
};
steps['都不會讀逐字稿：改成只聽聲音，原因看得到、能複製'].answer = ({ text, body }) => (!/Write out/.test(text) ? null : body.contents[0].parts[0].videoMetadata.contentLayers?.[0] === 'TRANSCRIPT' ? { status: 400, json: { error: { code: 400, message: 'content_layers is not supported' } } } : 'hang');
steps['沒有逐字稿的影片：AI 說沒有，就不亂編'] = async (p, seen) => {
  await ready(p);
  await addYT(p);
  await p.waitForSelector('.line >> nth=2');
  const last = seen.filter((c) => /Write out/.test(c.text)).pop();
  assert.equal(last.body.contents[0].parts[0].videoMetadata.contentLayers[0], 'AUDIO');
};
steps['沒有逐字稿的影片：AI 說沒有，就不亂編'].answer = ({ body, text }) => (/Write out/.test(text) && body.contents[0].parts[0].videoMetadata.contentLayers?.[0] === 'TRANSCRIPT' ? { contentType: 'text/event-stream', body: sse('NONE') } : null);
steps['一直沒回應：45 秒就換方法，會顯示幾秒，不會一直轉'] = async (p, seen) => {
  await p.clock.install();
  await p.reload();
  await ready(p);
  await p.route('**/*:streamGenerateContent*', (r) => (/TRANSCRIPT/.test(r.request().postData()) ? new Promise(() => {}) : r.fallback()));
  await addYT(p);
  await p.waitForSelector('#state .load');
  await p.clock.fastForward(12000);
  await p.waitForFunction(() => /正在讀逐字稿.*1[23] 秒/.test(document.querySelector('#state').textContent));
  for (let i = 0; i < 4; i++) {
    await p.clock.fastForward(46000);
    await p.waitForTimeout(150);
  }
  await p.clock.runFor(400);
  await p.waitForFunction(() => document.querySelectorAll('.line').length === 3);
};
steps['問得太密：說清楚，等一下自動繼續'] = async (p) => {
  await ready(p);
  await addYT(p);
  await p.waitForFunction(() => /3 秒後自動繼續/.test(document.querySelector('#state')?.textContent));
  await p.waitForSelector('.line >> nth=2');
};
{
  let n = 0;
  steps['問得太密：說清楚，等一下自動繼續'].answer = ({ text }) => (/Write out/.test(text) && n++ < 7 ? { status: 429, json: { error: { code: 429, message: 'slow down', details: [{ quotaId: 'PerMinute' }, { retryDelay: '1s' }] } } } : null);
}
steps['字的大小：小、中、大，會記住'] = async (p) => {
  await go(p, '#/s/demo-en');
  const px = () => p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.x')).fontSize));
  assert.equal(await px(), 17);
  await p.click('[data-do=menu]');
  await p.click('[data-do=size][data-k=s]');
  assert.equal(await px(), 15);
  await p.reload();
  await p.waitForSelector('.x');
  assert.equal(await px(), 15);
};
steps['寫到一半斷掉：留下寫好的，從斷掉的地方接著寫'].answer = ({ text }) => (!/Write out/.test(text) ? null : { contentType: 'text/event-stream', body: /from 00:00/.test(text) ? sse('00:01 Hello there friend.\n00:04 Second line here.\n00:08 cut of', 9, 'MAX_TOKENS') : sse('00:04 Second line here.\n00:08 Third line here.\n00:12 Last line here.', 9) });

(async () => {
  const b = await chromium.launch();
  const names = Object.keys(steps).filter((n) => !process.argv[2] || n.includes(process.argv[2]));
  let bad = 0;
  const run = async (n, i) => {
    const phone = i % 2 === 0; // 一半用手機大小，一半用電腦大小
    const c = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true } : { viewport: { width: 1200, height: 800 } });
    const p = await c.newPage();
    p.setDefaultTimeout(8000);
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.stack.split('\n').slice(0, 3).join(' ')));
    p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errs.push(m.text()));
    try {
      const seen = await install(p, { answer: steps[n].answer, relative: steps[n].relative });
      await p.goto(URL);
      await p.waitForSelector('.item');
      await p.evaluate(async (s) => (await import('./lib/store.js')).put('src', { ...s, created: Date.now() - 9 }), FILM);
      await p.reload();
      await p.waitForSelector('.item >> nth=3');
      await steps[n](p, seen, c);
      const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.equal(wide, 0, '畫面不能左右晃');
      assert.deepEqual(errs, []);
      console.log('✓', n);
    } catch (e) {
      bad++;
      console.log('✗', n, phone ? '（手機）' : '（電腦）', '\n   ', String(e.message).split('\n').slice(0, 12).join('\n    '), errs.join('\n    '));
      await p.screenshot({ path: dir + `/fail-${i}.png` }).catch(() => {});
      console.log('    ', dir + `/fail-${i}.png`);
    }
    await c.close();
  };
  const fresh = Date.now();
  const queue = names.map((n, i) => () => run(n, i));
  await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await queue.shift()(); }));
  await b.close();
  console.log(bad ? `${bad} 項沒過` : `${names.length} 項全過`, `${Math.round((Date.now() - fresh) / 1000)} 秒`);
  process.exit(bad ? 1 : 0);
})();
