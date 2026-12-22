// 打开 PDF 和图片。PDF 里有文字的直接取文字；扫描页转成图片，交给 AI 认字。

const here = (p) => new URL(p, import.meta.url).href;

export async function openPdf(file) {
  const pdfjs = await import('../vendor/pdfjs/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = here('../vendor/pdfjs/pdf.worker.min.mjs');
  return pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    cMapUrl: here('../vendor/pdfjs/cmaps/'), // 日文 PDF 常用的编码表
    cMapPacked: true,
    standardFontDataUrl: here('../vendor/pdfjs/standard_fonts/'),
    wasmUrl: here('../vendor/pdfjs/wasm/'),
  }).promise;
}

const CJK = /[\u3041-\u30ff\u4e00-\u9fff]/;

/** 把一页里零散的文字拼回段落 */
export function joinLines(lines) {
  const keep = lines.filter((l) => l.s.trim() && !/^\s*[-–—]?\s*\d{1,4}\s*[-–—]?\s*$/.test(l.s)); // 去掉只有页码的行
  if (!keep.length) return '';
  const gaps = keep.slice(1).map((l, i) => Math.abs(l.at - keep[i].at)).filter((g) => g > 0).sort((a, b) => a - b);
  const mid = gaps[Math.floor(gaps.length / 2)] || 0;
  let out = keep[0].s.trim();
  for (let i = 1; i < keep.length; i++) {
    const s = keep[i].s.trim();
    const gap = Math.abs(keep[i].at - keep[i - 1].at);
    if (mid && gap > mid * 1.6) out += '\n' + s;
    else if (/[A-Za-z]-$/.test(out) && /^[a-z]/.test(s)) out = out.slice(0, -1) + s;
    else out += (CJK.test(out.slice(-1)) || CJK.test(s[0]) || /[、。，．]$/.test(out) ? '' : ' ') + s;
  }
  return out;
}

export async function pageText(doc, n) {
  const page = await doc.getPage(n);
  const c = await page.getTextContent();
  const lines = [];
  let cur = null;
  for (const it of c.items) {
    if (it.str === undefined) continue;
    const vertical = c.styles[it.fontName]?.vertical;
    cur ??= { s: '', at: vertical ? it.transform[4] : it.transform[5] };
    cur.s += it.str;
    if (it.hasEOL) {
      lines.push(cur);
      cur = null;
    }
  }
  if (cur) lines.push(cur);
  // 很多日文 PDF 把「水」存成部首字「⽔」，看起來一樣，查字典卻查不到，所以換回來
  const text = joinLines(lines).replace(/[\u2e80-\u2fdf]/g, (c) => c.normalize('NFKC'));
  const solid = text.replace(/\s/g, '');
  const junk = (solid.match(/[\ufffd\ue000-\uf8ff]/g) || []).length;
  return solid.length >= 20 && junk < solid.length * 0.1 ? text : ''; // 空的就当作扫描页
}

const toJpeg = (canvas) =>
  new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('canvas'))), 'image/jpeg', 0.86));

const LONG = 2000; // 长边像素：够认字，又不会太大

export async function pageImage(doc, n) {
  const page = await doc.getPage(n);
  const one = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: Math.min(4, LONG / Math.max(one.width, one.height)) });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise;
  return toJpeg(canvas);
}

export async function shrink(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, LONG / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return toJpeg(canvas);
}

export const base64 = (blob) =>
  new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1]);
    r.onerror = () => no(r.error);
    r.readAsDataURL(blob);
  });
