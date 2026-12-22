# 單字怪獸

從 YouTube、文章、PDF 和圖片裡學英文、日文、韓文單字。點字看意思，聽原聲，照記憶曲線複習，把小怪獸養大。

## 怎麼用

1. 到「設定」貼上 Gemini 金鑰（在 https://aistudio.google.com/apikey 免費領）。
2. 在「素材」貼上 YouTube 連結，等它寫出逐字稿。
3. 點不認識的字，按「存起來」，得到一顆蛋。
4. 每天到「複習」學習或考試。記得越牢，小怪獸越進化；答錯的，明天會再考。
5. 「書庫」看匯入過的影片、文章、書籍、圖片，每一份都能單獨考。

考試有綜合、配對、填空、造句、重組、聽力、拼字、選意思八種。

iPhone 請用 Safari 打開，按「分享」→「加入主畫面」，再從主畫面打開。

## 資料放在哪裡

單字、素材和金鑰都只存在你自己的瀏覽器裡，這個程式沒有伺服器。金鑰只會傳給 Google。
手機和電腦是分開存的，用「設定」裡的匯出、匯入搬過去。

## 程式

沒有建置步驟。改完之後執行 `python3 tools/publish.py`，它會幫檔案網址加上新的版本號，再上傳。

- `app.js`：所有畫面和按鈕
- `lib/`：記憶曲線 `srs.js`、文字處理 `text.js`、AI `ai.js`、播放器 `player.js`、出題 `quiz.js`、小怪獸 `monster.js`、首頁風景 `scene.js`
- `test/`：`node --test test/unit.mjs`；先執行 `python3 -m http.server 8123`，再 `node test/e2e.cjs`

## 用到的別人的東西

- 像素字體 Fusion Pixel（SIL OFL 1.1），授權在 `vendor/font/LICENSE`
- PDF.js（Apache 2.0），授權在 `vendor/pdfjs/LICENSE`
- 小怪獸和首頁風景是原創的，由 `lib/monster.js`、`lib/scene.js` 畫出來
