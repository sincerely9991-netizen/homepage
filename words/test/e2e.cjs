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
  parts: [{ a: 0, b: 19, st: 'ok', v: 2, s: [
    { t: 1.2, e: 4.6, x: 'This morning I am walking through a quiet forest.', zh: '今天早上我走在安靜的森林裡。', w: [['quiet', 'quiet', 'ˈkwaɪət', 'A2', '形', '安靜的']] },
    { t: 5.3, e: 12.4, x: 'What I love is how tall and straight the trunks are.', zh: '我喜歡樹幹又高又直的樣子。', w: [['trunks', 'trunk', 'trʌŋk', 'B2', '名', '樹幹']] },
  ] }],
};

const isTr = (t) => /Copy the part|Listen to this video/.test(t); // 要逐字稿的那種問題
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
  assert.equal(await p.textContent('.x >> nth=0'), 'Today we are going to talk about how bridges survive earthquakes.', '跨兩段字幕的句子接成一句');
  await p.waitForSelector('.zh >> nth=8');
  await p.waitForFunction(() => !document.querySelector('#more').textContent);
  assert.equal(seen.filter((c) => isTr(c.text)).length, 3);
  await p.click('.ts >> nth=7');
  await p.waitForFunction(() => document.querySelector('.line.on')?.dataset.p === '2');
  assert.equal(await p.evaluate(() => window.__yt.log.filter((x) => x[0] === 'seek').pop()[1]), 1206.95, '從字幕寫的那一秒開始，不是整數秒');
};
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
  assert.equal(await p.evaluate(() => { const x = document.querySelector('.x').cloneNode(true); x.querySelectorAll('rt').forEach((r) => r.remove()); return x.textContent; }), '貫は柱を貫いて通す水平の材である。');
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
  assert.match(await p.textContent('.hero h1'), /今天都複習完了/);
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
  } else if (/造一句|翻成|照這個句型/.test(ask)) {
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
  await p.click('.kept a.link');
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
  const used = () => seen.filter((c) => isTr(c.text)).map((c) => [c.model, (c.body.contents[0].parts[0].videoMetadata.contentLayers || []).join()]);
  assert.deepEqual([...new Set(used().map((u) => u[0]))], ['gemini-helium', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen']);
  assert.ok(used().every((u) => u[1] === 'TRANSCRIPT'), '只讀逐字稿，不聽聲音');
  const n = used().length;
  await go(p, '#/');
  await addYT(p, 'https://youtu.be/aaaaaaaaaaa');
  await p.waitForSelector('.zh >> nth=2');
  assert.deepEqual(used().slice(n), [['gemini-4-hydrogen', 'TRANSCRIPT']], '第二部直接用上次成功的');
};
steps['有的模型不會讀逐字稿：換到會的那個，並且記住'].answer = ({ text, model }) => (isTr(text) && model !== 'gemini-4-hydrogen' ? { status: 400, json: { error: { code: 400, message: 'content_layers is not supported' } } } : null);
steps['長影片寫到一半被說太快：等一下，用同一種方法繼續'] = async (p, seen) => {
  await ready(p);
  await p.evaluate(() => import('./lib/player.js').then((m) => m.loadYT()).then(() => (window.__yt.dur = 1500)));
  await addYT(p);
  await p.waitForFunction(() => /3 秒後自動繼續/.test(document.querySelector('#more')?.textContent));
  await p.waitForSelector('.line >> nth=8');
  const used = seen.filter((c) => isTr(c.text)).map((c) => c.model + ' ' + c.body.contents[0].parts[0].videoMetadata.contentLayers);
  assert.deepEqual([...new Set(used)], ['gemini-helium TRANSCRIPT']);
  assert.equal(used.length, 4);
};
{
  let hit = 0;
  steps['長影片寫到一半被說太快：等一下，用同一種方法繼續'].answer = ({ text }) => (isTr(text) && /from 10:00/.test(text) && !hit++ ? { status: 429, json: { error: { code: 429, message: 'slow down', details: [{ quotaId: 'PerMinute' }, { retryDelay: '1s' }] } } } : null);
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
steps['都不會讀逐字稿：改成只聽聲音，原因看得到、能複製'].answer = ({ text, body }) => (!isTr(text) ? null : body.contents[0].parts[0].videoMetadata.contentLayers?.[0] === 'TRANSCRIPT' ? { status: 400, json: { error: { code: 400, message: 'content_layers is not supported' } } } : 'hang');
steps['沒有逐字稿的影片：AI 說沒有，就不亂編'] = async (p, seen) => {
  await ready(p);
  await addYT(p);
  await p.waitForSelector('.line >> nth=2');
  const last = seen.filter((c) => isTr(c.text)).pop();
  assert.equal(last.body.contents[0].parts[0].videoMetadata.contentLayers[0], 'AUDIO');
  await p.waitForFunction(() => /AI 用聽的，秒數可能差一點/.test(document.querySelector('#state').textContent));
  await p.click('#state .why summary');
  assert.match(await p.textContent('#state .why'), /讀逐字稿（gemini-helium/);
  await p.click('#state [data-do=okTime]');
  assert.ok(!/用聽的/.test(await p.textContent('#state')));
};
steps['沒有逐字稿的影片：AI 說沒有，就不亂編'].answer = ({ body, text }) => (isTr(text) && body.contents[0].parts[0].videoMetadata.contentLayers?.[0] === 'TRANSCRIPT' ? { contentType: 'text/event-stream', body: sse('NONE') } : null);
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
  steps['問得太密：說清楚，等一下自動繼續'].answer = ({ text }) => (isTr(text) && n++ < 7 ? { status: 429, json: { error: { code: 429, message: 'slow down', details: [{ quotaId: 'PerMinute' }, { retryDelay: '1s' }] } } } : null);
}
steps['字的大小：小、中、大，會記住'] = async (p) => {
  await go(p, '#/s/demo-en');
  const px = () => p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.x')).fontSize));
  assert.equal(await px(), 15);
  await p.click('[data-do=menu]');
  await p.click('[data-do=size][data-k=s]');
  assert.equal(await px(), 13.5);
  await p.reload();
  await p.waitForSelector('.x');
  assert.equal(await px(), 13.5);
};
steps['寫到一半斷掉：留下寫好的，從斷掉的地方接著寫'].answer = ({ text }) => (!isTr(text) ? null : { contentType: 'text/event-stream', body: /from 00:00/.test(text) ? sse('00:01 Hello there friend.\n00:04 Second line here.\n00:08 cut of', 9, 'MAX_TOKENS') : sse('00:04 Second line here.\n00:08 Third line here.\n00:12 Last line here.', 9) });

// ── 第二輪的十點 ──
steps['1 中文字幕：上面一按就關、再按就開，會記住'] = async (p) => {
  await go(p, '#/s/fix-yt');
  assert.ok(await p.isVisible('.zh >> nth=0'));
  await p.click('.rtop [data-do=zh]');
  assert.ok(!(await p.isVisible('.zh >> nth=0')));
  await p.reload();
  await p.waitForSelector('.line');
  assert.ok(!(await p.isVisible('.zh >> nth=0')));
  assert.equal(await p.getAttribute('.rtop [data-do=zh]', 'aria-pressed'), 'false');
  await p.click('.rtop [data-do=zh]');
  assert.ok(await p.isVisible('.zh >> nth=0'));
};
steps['2 秒數：重抓以後照影片的時間，存過的單字也跟著改'] = async (p, seen) => {
  await ready(p);
  await p.evaluate(async () => {
    const s = await import('./lib/store.js');
    await s.put('src', { id: 'old', type: 'yt', vid: 'aaaaaaaaaaa', title: 'Old', lang: 'en', dur: 19, created: Date.now(), parts: [{ a: 0, b: 19, st: 'ok', s: [{ t: 0, e: 9, x: 'Today we are going to talk about how bridges survive earthquakes.', zh: '甲', w: [] }, { t: 9, e: 12, x: 'Engineers have come up with a clever solution.', zh: '乙', w: [['clever', 'clever', 'x', 'B2', '形', '聰明的']] }] }] });
  });
  await p.reload();
  await p.waitForSelector('.item');
  await go(p, '#/s/old');
  assert.match(await p.textContent('#state'), /秒數可能不準/);
  await p.click('.tk:text-is("clever")');
  await p.click('[data-do=save]');
  assert.equal((await words(p))[0].t, 9);
  await p.click('#sheet .shut');
  await p.click('#state [data-do=redo]');
  await p.click('dialog .bad');
  await p.waitForSelector('.zh >> nth=2');
  assert.deepEqual((await srcs(p)).find((s) => s.id === 'old').parts[0].s.map((s) => s.t), [2.4, 7.2, 12.5]);
  await p.waitForFunction(async () => (await (await import('./lib/store.js')).all('word'))[0].t === 7.2);
  assert.ok(!/秒數可能不準/.test(await p.textContent('#state')));
  assert.equal((await words(p)).length, 1);
};
steps['2 對時：聽到哪一句就按那一句，整部一起移動'] = async (p) => {
  await go(p, '#/s/fix-yt');
  await p.click('.tk:text-is("trunks")');
  await p.click('[data-do=save]');
  await p.click('#sheet .shut');
  await p.waitForFunction(() => window.__yt?.p);
  await p.click('[data-do=menu]');
  await p.click('dialog [data-do=tune]');
  await p.waitForFunction(() => window.__yt.p.st === 1);
  await p.evaluate(() => { window.__yt.p.seekTo(7.6); });
  await p.click('.ts >> nth=1');
  assert.match(await p.textContent('#tune'), /移動了 \+[12]\.\d 秒/);
  const d = (await srcs(p)).find((s) => s.id === 'fix-yt').fix[0].d;
  assert.ok(d > 1.9 && d < 2.6, String(d));
  await p.waitForFunction(async (t) => Math.abs((await (await import('./lib/store.js')).all('word'))[0].t - t) < 0.01, 5.3 + d);
  await p.click('[data-do=tuneOk]');
  assert.ok(await p.isHidden('#tune'));
  await p.click('.ts >> nth=0');
  const at = await p.evaluate(() => window.__yt.log.filter((x) => x[0] === 'seek').pop()[1]);
  assert.ok(Math.abs(at - (1.2 + d - 0.25)) < 0.02, String(at));
};
steps['3 上次停在哪，下次從那裡繼續'] = async (p) => {
  await p.evaluate(async (f) => {
    const s = Array.from({ length: 120 }, (_, i) => ({ t: i * 5 + 1, e: i * 5 + 5, x: `This is sentence number ${i}.`, zh: '中文', w: [] }));
    await (await import('./lib/store.js')).put('src', { ...f, id: 'long', dur: 605, created: Date.now(), parts: [{ a: 0, b: 605, st: 'ok', v: 2, s }] });
  }, FILM);
  await p.reload();
  await p.waitForSelector('.item');
  await go(p, '#/s/long');
  await p.waitForFunction(() => window.__yt?.p?.st === -1);
  await p.waitForTimeout(80);
  await p.evaluate(() => { window.__yt.p.seekTo(402); window.__yt.p.playVideo(); });
  await p.waitForFunction(() => document.querySelector('.line.on')?.dataset.i === '80');
  await p.evaluate(() => window.__yt.p.pauseVideo());
  await p.waitForTimeout(60);
  await go(p, '#/lib');
  assert.match(await p.getAttribute('.bar', 'aria-label'), /6[67]%/);
  await p.reload();
  await p.waitForSelector('.item');
  await go(p, '#/s/long');
  await p.waitForFunction(() => /從上次的 6:4\d 繼續/.test(document.querySelector('#toast').textContent));
  await p.waitForFunction(() => window.__yt?.p?.o.playerVars.start === 402);
  await p.waitForFunction(() => { const r = document.querySelector('.line.on')?.getBoundingClientRect(); return r && r.top > 0 && r.bottom < innerHeight; });
  assert.equal(await p.getAttribute('.line.on', 'data-i'), '80');
  await p.click('.play');
  await p.waitForFunction(() => window.__yt.log.some((x) => x[0] === 'seek' && x[1] === 400.75));
};
steps['4 日文漢字上面有平假名：可以關，點字照樣準'] = async (p, seen) => {
  await go(p, '#/s/demo-ja');
  const rt = await p.locator('.x >> nth=2 >> rt').allTextContents();
  assert.deepEqual(rt, ['しゅうり', 'いた', 'ぶぶん', 'と', 'か', 'つか', 'ざい', 'のこ']);
  assert.ok(await p.isVisible('rt >> nth=0'));
  await p.click('.line >> nth=2 >> .tk[data-a="5"]');
  assert.match(await p.textContent('#sheet .big'), /傷む/);
  await p.click('[data-do=save]');
  await p.click('#sheet .shut');
  await p.click('#kana');
  assert.ok(!(await p.isVisible('rt >> nth=0')));
  await p.click('#kana');
  await ready(p);
  await p.click('[data-do=article]');
  await p.fill('#a-text', '大工は木材を選ぶ。柱を立てる。');
  await p.click('dialog .pri');
  await p.waitForSelector('rt >> nth=3');
  assert.deepEqual(await p.locator('ruby').evaluateAll((l) => l.map((r) => r.firstChild.textContent)), ['大工', '木材', '選', '柱', '立']);
  // 以前加過、已經有中文的日文：只補假名，不重問中文
  await p.evaluate(async () => (await import('./lib/store.js')).put('src', { id: 'oldja', type: 'text', title: '舊', lang: 'ja', created: 1, parts: [{ st: 'ok', s: [{ x: '屋根を直す。', zh: '修屋頂。', w: [] }] }] }));
  await p.reload();
  await p.waitForSelector('.line');
  const n = seen.length;
  await go(p, '#/s/oldja');
  await p.waitForSelector('rt >> nth=1');
  assert.deepEqual(seen.slice(n).map((c) => /Give the readings/.test(c.text)), [true]);
  await go(p, '#/s/demo-en');
  assert.ok(await p.isHidden('#kana'), '不是日文就不出現');
};
steps['5 6 看完可以標記；自己開資料夾、改名、刪掉'] = async (p) => {
  await go(p, '#/s/fix-yt');
  await p.click('#fin [data-do=done]');
  await go(p, '#/lib');
  assert.match(await p.textContent('.books article >> nth=3'), /Test film.*看完了/s);
  await p.click('.books article >> nth=3 >> [data-do=done]');
  assert.equal(await p.locator('.over').count(), 0);
  await p.click('[data-do=newBox]');
  await p.fill('#f-new', '建築');
  await p.click('dialog .pri');
  assert.match(await p.textContent('.books'), /這個資料夾裡還沒有東西/);
  await p.click('.boxes [data-f=""]');
  await p.click('.books article:has-text("Test film") [data-do=folder]');
  await p.click('dialog [data-f="建築"]');
  await p.click('.books article:has-text("貫のはたらき") [data-do=folder]');
  await p.fill('#f-new', '日文');
  await p.click('dialog .pri');
  await p.reload();
  await p.waitForSelector('.boxes');
  assert.deepEqual((await p.locator('.boxes button').allTextContents()).map((t) => t.trim()), ['不分資料夾', '建築 1', '日文 1', '＋新資料夾']);
  await p.click('.boxes [data-f="建築"]');
  assert.equal(await p.locator('.books article').count(), 1);
  await p.click('[data-do=nameBox]');
  await p.fill('#f-new', '木造');
  await p.click('dialog .pri');
  assert.match(await p.textContent('.boxes .on'), /木造 1/);
  assert.equal((await srcs(p)).find((s) => s.id === 'fix-yt').folder, '木造');
  await p.click('[data-do=dropBox]');
  await p.click('dialog .bad');
  assert.equal(await p.locator('.books article').count(), 4, '刪資料夾不會刪素材');
};
steps['8 考試：單字旁邊能聽發音，會洩漏答案的題目先不給'] = async (p) => {
  await stock(p);
  await go(p, '#/exam/src-fix-yt/10/make');
  await p.click('.face [data-do=say]');
  assert.deepEqual(await p.evaluate(() => window.__said.at(-1).slice(0, 2)), ['trunk', 'en-US']);
  await go(p, '#/exam/src-fix-yt/10/fill');
  assert.equal(await p.locator('#card [data-do=say]').count(), 0);
  await p.fill('#ans', 'trunk');
  await p.press('#ans', 'Enter');
  await p.click('.fb .face [data-do=say]');
  assert.equal(await p.evaluate(() => window.__said.at(-1)[0]), 'trunk');
};
steps['9 翻譯和照樣造句：AI 給有難度的句子，能聽，會批改'] = async (p, seen) => {
  await stock(p);
  await ready(p);
  await go(p, '#/exam/src-fix-yt/10/toFx');
  await p.waitForSelector('#ans');
  assert.match(await p.textContent('#card'), /把這句翻成英文.*雖然很晚了.*要用到.*trunk/s);
  await p.fill('#ans', 'Although it rain, trunk still dry.');
  await p.click('#made');
  await p.waitForSelector('.fb');
  assert.match(await p.textContent('.fb'), /可以改成.*the trunk was still dry.*更進一步.*bone-dry.*參考答案.*Although it was late/s);
  await p.click('.fb .talk [data-do=say] >> nth=2');
  assert.match(await p.evaluate(() => window.__said.at(-1)[0]), /bone-dry/);
  const asked = () => seen.filter((c) => /write one example/.test(c.text)).length;
  const n = asked();
  await go(p, '#/exam/src-fix-yt/10/toZh');
  await p.waitForSelector('#ans');
  await p.click('.quote [data-do=say]');
  assert.match(await p.evaluate(() => window.__said.at(-1)[0]), /Although it was late/);
  await p.fill('#ans', '雖然晚了還在');
  await p.click('#made');
  await p.waitForSelector('.fb');
  assert.match(await p.textContent('.fb'), /參考翻譯.*雖然很晚了/s);
  assert.equal(asked(), n, '同一個句子先用兩次');
  await go(p, '#/exam/src-fix-yt/10/pattern');
  await p.waitForSelector('.pat');
  assert.equal(asked(), n + 1, '用過兩次就換新的');
  assert.match(await p.textContent('#card'), /Although ＿＿.*雖然……，還是……/s);
  await p.fill('#ans', 'Although it rained, the trunk was still dry.');
  await p.click('#made');
  await p.waitForSelector('.fb.yes');
};
steps['9 沒有 AI 也能翻譯、照樣造句：用原文，自己對照'] = async (p) => {
  await stock(p);
  for (const [k, t] of [['toZh', '把這句翻成中文'], ['toFx', '把這句翻成'], ['pattern', '照這個句型']]) {
    const { seen, total } = await exam(p, `#/exam/all/10/${k}`, (i) => i !== 1);
    assert.equal(seen.every((x) => x.startsWith(t)), true, seen.join());
    assert.equal(total, 10);
  }
};
steps['9 每天一句：同一天不變，能聽、能看中文、能接著練'] = async (p, seen) => {
  await stock(p);
  await ready(p);
  await p.waitForSelector('#day .talk');
  const x = await p.textContent('#day .talk .x');
  assert.match(x, /Although it was late/);
  await p.click('#day [data-do=say]');
  assert.equal(await p.evaluate(() => window.__said.at(-1)[0]), x);
  await p.click('#day summary');
  assert.ok(await p.isVisible('#day .zh'));
  const n = seen.length;
  await p.reload();
  await p.waitForSelector('#day .talk');
  assert.equal(await p.textContent('#day .talk .x'), x);
  assert.equal(seen.length, n, '重開不會再問一次 AI');
  await p.click('#day .pri');
  await p.waitForSelector('#ans');
  assert.match(await p.textContent('.ask'), /翻成中文/);
};
steps['10 首頁選語言：全站只看那一種，備份還是全部'] = async (p) => {
  await stock(p);
  await go(p, '#/');
  const all = (await words(p)).length;
  await p.click('.langs [data-l=ja]');
  assert.equal(await p.getAttribute('.langs [data-l=ja]', 'aria-checked'), 'true');
  assert.deepEqual(await p.locator('.list .item b').allTextContents(), ['貫のはたらき（示例短文）']);
  assert.match(await p.textContent('.hero h1'), /今天有 9 個/);
  await go(p, '#/lib');
  assert.equal(await p.locator('.books article').count(), 1);
  assert.match(await p.textContent('h1'), /日文/);
  await go(p, '#/words');
  assert.equal(await p.locator('.wrow').count(), 9);
  await go(p, '#/review');
  assert.match(await p.textContent('.types'), /日翻中.*中翻日/s);
  await p.reload();
  await p.waitForSelector('.types');
  await go(p, '#/set');
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('[data-do=out]')]);
  await d.saveAs(dir + '/c.json');
  assert.equal(JSON.parse(fs.readFileSync(dir + '/c.json', 'utf8')).word.length, all);
  await go(p, '#/');
  await p.click('[data-do=article]');
  await p.fill('#a-text', 'The wooden joints failed. Engineers repaired them.');
  await p.click('dialog .pri');
  await p.waitForSelector('.line');
  await go(p, '#/');
  assert.equal(await p.getAttribute('.langs [data-l=en]', 'aria-checked'), 'true', '加了英文就跟著切過去');
  await p.click('.langs [data-l=ko]');
  assert.equal(await p.locator('.list .item').count(), 1);
};

// ── 第三輪：斷句、真人語音、只標收藏的字 ──
const RAW = "so today i want to show you how i make my bread it's really easy you only need four things flour water salt and yeast first you mix the flour and the water then you wait for about an hour after that you add the salt do you see how smooth it is".split(' ');
const CUT = ['So today, I want to show you how I make my bread.', "It's really easy.", 'You only need four things: flour, water, salt, and yeast.', 'First, you mix the flour and the water.', 'Then you wait for about an hour.', 'After that, you add the salt.', 'Do you see how smooth it is?'];
const HEARD = [0, 12, 15, 25, 33, 40, 46].map((k) => k * 0.36); // 每句第一個字真正講的時間
const near = (got, want) => assert.ok(got.length === want.length && got.every((t, i) => Math.abs(t - want[i]) < 0.6), JSON.stringify(got) + ' ≠ ' + JSON.stringify(want));
steps['斷句：字幕沒有標點，也會一句一段，秒數照原本的'] = async (p, seen) => {
  await ready(p);
  await addYT(p);
  await p.waitForSelector('.zh >> nth=6');
  assert.deepEqual(await p.locator('.x').allTextContents(), CUT);
  near((await srcs(p)).find((s) => s.vid === 'dQw4w9WgXcQ').parts[0].s.map((s) => s.t), HEARD);
  assert.deepEqual(seen.map((c) => (isTr(c.text) ? '逐字稿' : /breaks missing/.test(c.text) ? '斷句' : '中文')), ['逐字稿', '斷句', '中文'], '先斷句才翻譯，不會白花次數');
};
steps['斷句：字幕沒有標點，也會一句一段，秒數照原本的'].cut = CUT.join('\n');
steps['斷句：字幕沒有標點，也會一句一段，秒數照原本的'].answer = ({ text }) => (isTr(text) ? { contentType: 'text/event-stream', body: sse(Array.from({ length: 8 }, (_, i) => `00:${(i * 7 * 0.36).toFixed(2).padStart(5, '0')}|${RAW.slice(i * 7, i * 7 + 7).join(' ')}`).join('\n')) } : null);
steps['斷句：上一版黏在一起的影片，打開就自動分開，單字跟著走'] = async (p, seen) => {
  await ready(p);
  await p.evaluate(async (raw) => {
    const s = await import('./lib/store.js');
    const x = [raw.slice(0, 19), raw.slice(19, 37), raw.slice(37)].map((l) => l.join(' '));
    await s.put('src', { id: 'glued', type: 'yt', vid: 'aaaaaaaaaaa', title: 'Glued', lang: 'en', dur: 20, created: Date.now(), parts: [{ a: 0, b: 20, st: 'ok', v: 2, s: [0, 19, 37].map((k, i) => ({ t: k * 0.36, e: k * 0.36 + 6, x: x[i], zh: '黏在一起的中文', w: [] })) }] });
    await s.put('word', { id: 'w1', lang: 'en', w: 'smooth', sf: 'smooth', zh: '光滑的', src: 'glued', pi: 0, si: 2, x: x[2], xz: '黏在一起的中文', vid: 'aaaaaaaaaaa', t: 13.3, e: 19, created: 1, due: 1, S: 0, reps: 0, lapses: 0, log: [] });
  }, RAW);
  await p.reload();
  await p.waitForSelector('.item');
  await go(p, '#/s/glued');
  await p.waitForSelector('.zh >> nth=6');
  assert.deepEqual(await p.locator('.x').allTextContents(), CUT);
  await p.waitForFunction(async () => (await (await import('./lib/store.js')).all('word'))[0].x === 'Do you see how smooth it is?');
  const [w] = await words(p);
  assert.ok(Math.abs(w.t - 46 * 0.36) < 0.6 && w.si === 6, JSON.stringify([w.t, w.si]));
  assert.ok(!seen.some((c) => isTr(c.text)), '不用重抓影片');
  const n = seen.length;
  await p.reload();
  await p.waitForSelector('.line');
  await p.waitForTimeout(300);
  assert.equal(seen.length, n, '分過就不再分');
};
steps['斷句：上一版黏在一起的影片，打開就自動分開，單字跟著走'].cut = CUT.join('\n');
steps['斷句：AI 亂改內容就不採用，留著原來的'] = async (p) => {
  await ready(p);
  await addYT(p);
  await p.waitForSelector('.zh');
  assert.match((await p.locator('.x').allTextContents()).join(' '), /^so today i want.*smooth it is$/);
};
steps['斷句：AI 亂改內容就不採用，留著原來的'].cut = 'This is something else.\nCompletely different words here.';
steps['斷句：AI 亂改內容就不採用，留著原來的'].answer = steps['斷句：字幕沒有標點，也會一句一段，秒數照原本的'].answer;
steps['真人語音：唸一次就存起來，日文唸假名，換速度不用重問'] = async (p, seen) => {
  await stock(p);
  await ready(p);
  await p.evaluate(async () => { const s = await import('./lib/store.js'); for (const w of await s.all('word')) w.w !== '貫く' && (await s.del('word', w.id)); });
  await p.reload();
  await p.waitForSelector('.item');
  const [w] = await words(p);
  const tts = () => seen.filter((c) => /-tts/.test(c.model));
  const base = tts().length;
  await go(p, '#/w/' + w.id);
  await p.click('.wtop .say');
  await p.waitForFunction(() => window.__played.length === 1);
  const c = tts()[base];
  assert.equal(c.model, 'gemini-3.8-flash-tts');
  assert.equal(c.body.contents[0].parts[0].text, 'つらぬく');
  assert.match(c.body.contents[0].parts[0].speechMetadata.style, /native speaker from Tokyo.*word 貫く/);
  assert.equal(c.body.generationConfig.speechConfig.voiceConfig.voice, 'Sulafat');
  await p.click('.wtop .say');
  await p.waitForFunction(() => window.__played.length === 2);
  await p.reload();
  await p.waitForSelector('.wtop .say');
  await p.selectOption('#rate', '0.75');
  await p.click('.wtop .say');
  await p.waitForFunction(() => window.__played.length === 1);
  assert.equal(tts().length, base + 1, '同一個字只問一次');
  assert.equal(await p.evaluate(() => window.__said.filter((s) => s[0].trim()).length), 0, '沒有用到機器人的聲音');
  await p.click('.play');
  await p.waitForFunction(() => window.__played.length === 2);
  assert.equal(await p.evaluate(() => window.__played[1][1]), 0.75);
  await p.waitForFunction(() => document.querySelector('.play').getAttribute('aria-label') === '播放');
};
steps['真人語音：唸一次就存起來，日文唸假名，換速度不用重問'].voice = () => null;
steps['真人語音：次數用完就換下一個模型，全用完改用裝置的聲音'] = async (p, seen) => {
  await stock(p);
  await ready(p);
  await go(p, '#/set');
  await p.click('[data-do=say][data-lang=ja]');
  await p.waitForFunction(() => window.__played.length === 1);
  assert.deepEqual(seen.filter((c) => /-tts/.test(c.model)).map((c) => c.model), ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-2.5-flash-preview-tts']);
  await p.click('[data-do=say][data-lang=en]');
  await p.waitForFunction(() => /lovely day/.test(window.__said.at(-1)?.[0]));
  assert.match(await p.textContent('#toast'), /免費次數用完/);
  const n = seen.length;
  await p.click('[data-do=say][data-lang=ko]');
  await p.waitForFunction(() => window.__said.at(-1)?.[1] === 'ko-KR');
  assert.equal(seen.length, n, '用完了就不再一直問');
  await p.click('[data-do=real][data-k="0"]');
  assert.equal(await p.locator('#voice').count(), 0);
};
{
  let used = 0;
  steps['真人語音：次數用完就換下一個模型，全用完改用裝置的聲音'].voice = ({ model }) => (/2\.5/.test(model) && !used++ ? null : { status: 429, json: { error: { code: 429, message: 'quota', details: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] } } });
}
steps['只標我收藏的單字；想看難的字再打開'] = async (p) => {
  await go(p, '#/s/demo-en');
  await p.waitForSelector('.line');
  assert.equal(await p.locator('.hint').count(), 0);
  assert.equal(await p.locator('.picks').count(), 0);
  await p.click('.tk:text-is("temples")');
  assert.match(await p.textContent('#sheet'), /temple.*寺廟/s);
  await p.click('[data-do=save]');
  assert.equal(await p.locator('.m0').count(), 1);
  await p.click('#sheet .shut');
  await p.click('[data-do=menu]');
  await p.click('dialog [data-do=hint][data-k="1"]');
  assert.ok((await p.locator('.hint').count()) > 3);
  await p.click('dialog [data-do=hint][data-k="0"]');
  assert.equal(await p.locator('.hint').count(), 0);
};
steps['只標我收藏的單字；想看難的字再打開'].plain = true;

(async () => {
  const b = await chromium.launch();
  const [part, parts] = (process.env.PART || '1/1').split('/').map(Number); // PART=1/2：只跑其中一半，可以同時開兩個
  const names = Object.keys(steps).filter((n) => !process.argv[2] || n.includes(process.argv[2])).filter((_, i) => i % parts === part - 1);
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
      const seen = await install(p, steps[n]);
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
