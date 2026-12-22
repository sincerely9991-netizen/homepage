// 两张图：一个词的记忆曲线；接下來 7 天每天要複習幾個。
import { curve, recall, dayStart, DAY, TARGET } from './srs.js?v=261222122037';

export const md = (t) => {
  const d = new Date(t);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
};
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, at = {}, text) => {
  const n = document.createElementNS(NS, tag);
  for (const k in at) n.setAttribute(k, at[k]);
  if (text != null) n.textContent = text;
  return n;
};

/** 记忆曲线。实线是到今天为止，淡线是「从今天起不复习」会怎么掉 */
export function drawCurve(box, w, now = Date.now()) {
  const paint = () => {
    const W = box.clientWidth;
    if (!W) return;
    const { marks, end } = curve(w, now);
    const H = 210;
    const [L, R, T, B] = [42, 14, 22, 30];
    const x0 = w.created;
    const X = (t) => L + ((t - x0) / (end - x0)) * (W - L - R);
    const Y = (r) => T + (1 - r) * (H - T - B);
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': `記憶曲線：現在大約記得 ${Math.round(at(now) * 100)}%，${md(w.due)}該複習` });
    for (const r of [0, 0.5, 1]) {
      svg.append(el('line', { x1: L, x2: W - R, y1: Y(r), y2: Y(r), class: 'grid' }));
      svg.append(el('text', { x: L - 7, y: Y(r) + 4, 'text-anchor': 'end', class: 'tick' }, r * 100 + '%'));
    }
    svg.append(el('line', { x1: L, x2: W - R, y1: Y(TARGET), y2: Y(TARGET), class: 'ref' }));
    svg.append(el('text', { x: L - 7, y: Y(TARGET) + 4, 'text-anchor': 'end', class: 'tick' }, '80%'));

    // 像素線：每 3px 畫一格，落差大的地方往下補滿
    const S = 3;
    const pixels = (from, to) => {
      let d = '';
      let prev = null;
      for (let x = Math.round(X(from) / S) * S; x <= X(to); x += S) {
        const y = Math.round(Y(at(Math.min(end, Math.max(x0, x0 + ((x - L) / (W - L - R)) * (end - x0))))) / S) * S;
        const top = prev == null ? y : Math.min(y, prev);
        const h = prev == null ? S : Math.max(S, Math.abs(y - prev));
        d += `M${x} ${top}h${S}v${h}h-${S}z`;
        prev = y;
      }
      return d;
    };
    svg.append(el('path', { d: pixels(now, end), class: 'curve later' }));
    svg.append(el('path', { d: pixels(x0, now), class: 'curve' }));

    const xn = X(now);
    svg.append(el('line', { x1: xn, x2: xn, y1: T - 4, y2: H - B, class: 'now' }));
    svg.append(el('text', { x: Math.min(Math.max(xn, L + 14), W - R - 14), y: T - 9, 'text-anchor': 'middle', class: 'lab' }, '今天'));
    for (const m of marks) {
      const c = el('rect', { x: X(m.t) - 5, y: Y(1) - 5, width: 10, height: 10, class: m.g === 0 ? 'dot miss' : 'dot' });
      svg.append(c);
    }
    const xd = X(Math.max(w.due, now));
    if (w.due > now) {
      svg.append(el('rect', { x: X(w.due) - 5, y: Y(at(w.due)) - 5, width: 10, height: 10, class: 'dot goal' }));
      svg.append(el('text', { x: Math.min(xd + 9, W - R - 96), y: Y(at(w.due)) - 9, class: 'lab' }, md(w.due) + ' 複習'));
    }
    svg.append(el('text', { x: L, y: H - 9, class: 'tick' }, md(x0) + ' 加入'));
    svg.append(el('text', { x: W - R, y: H - 9, 'text-anchor': 'end', class: 'tick' }, md(end)));

    const cross = el('line', { y1: T, y2: H - B, class: 'cross', visibility: 'hidden' });
    svg.append(cross);
    const tip = document.createElement('div');
    tip.className = 'tip';
    tip.hidden = true;
    const big = document.createElement('b');
    const small = document.createElement('span');
    tip.append(big, small);
    svg.addEventListener('pointermove', (e) => {
      const px = Math.min(W - R, Math.max(L, e.clientX - svg.getBoundingClientRect().left));
      const t = x0 + ((px - L) / (W - L - R)) * (end - x0);
      cross.setAttribute('x1', px);
      cross.setAttribute('x2', px);
      cross.setAttribute('visibility', 'visible');
      big.textContent = `記得 ${Math.round(at(t) * 100)}%`;
      small.textContent = md(t) + (t > now ? '（不複習的話）' : '');
      tip.hidden = false;
      tip.style.left = Math.min(W - 128, Math.max(0, px - 62)) + 'px';
    });
    svg.addEventListener('pointerleave', () => {
      cross.setAttribute('visibility', 'hidden');
      tip.hidden = true;
    });
    box.replaceChildren(svg, tip);

    function at(t) {
      let m = [x0, null, 1];
      for (const k of w.log || []) if (k[0] <= t) m = k;
      return recall(m[2], (t - m[0]) / DAY);
    }
  };
  const ro = new ResizeObserver(paint);
  ro.observe(box);
  return () => ro.disconnect();
}

const WEEK = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
/** 接下来 7 天，每天到期几个；过期没复习的都算在今天 */
export function week(words, now = Date.now()) {
  return Array.from({ length: 7 }, (_, i) => {
    const a = i ? dayStart(now, i) : -Infinity;
    const b = dayStart(now, i + 1);
    return { day: i === 0 ? '今天' : i === 1 ? '明天' : WEEK[new Date(a).getDay()], n: words.filter((w) => w.due >= a && w.due < b).length };
  });
}
export function weekHTML(list) {
  const max = Math.max(1, ...list.map((d) => d.n));
  return `<ol class="week" aria-label="接下來 7 天每天要複習幾個">${list
    .map((d) => `<li title="${d.day}：${d.n} 個"><b>${d.n || ''}</b><i style="height:${d.n ? Math.max(5, (d.n / max) * 100) : 0}%"></i><span>${d.day}</span></li>`)
    .join('')}</ol>`;
}
