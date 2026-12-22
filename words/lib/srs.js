// 记忆曲线与复习安排。
// 每个词有一个数字 S：隔 S 天之后，还记得它的概率刚好掉到 80%，那天就该复习。
// 答对，S 变大（隔更久再考）；答错，S 回到 1（明天再考）。

export const DAY = 86400000;
export const TARGET = 0.8;
const K = Math.log(TARGET);

/** 隔了 days 天之后，还记得的概率（0–1） */
export const recall = (S, days) => Math.exp((K * Math.max(0, days)) / S);

/** 某个时刻所在那天的 0 点；plus 是再往后几天 */
export function dayStart(t, plus = 0) {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + plus).getTime();
}
export const daysBetween = (a, b) => Math.round((dayStart(b) - dayStart(a)) / DAY);

// 四档：0 不熟或答错　1 有点熟或答得慢　2 答对　3 很熟
const FIRST = [1, 2, 4, 7]; // 第一次复习之后隔几天
const GROW = [0, 1.5, 2.3, 3]; // 之后每次间隔乘以几

export function nextS(w, grade, now = Date.now()) {
  if (grade === 0) return 1;
  if (!w.reps) return FIRST[grade];
  const gap = daysBetween(w.last, now);
  const ratio = Math.min(1, gap / w.S); // 没到日子就提前复习，间隔只涨一点；同一天反复考不涨
  const base = Math.min(Math.max(w.S, gap), w.S * 2); // 过期了还记得，说明记得比预想的牢
  return Math.min(365, base * (1 + (GROW[grade] - 1) * ratio));
}

export const nextDays = (w, grade, now) => Math.max(1, Math.round(nextS(w, grade, now)));

export function review(w, grade, now = Date.now()) {
  const S = nextS(w, grade, now);
  return {
    ...w,
    S,
    due: dayStart(now, Math.max(1, Math.round(S))),
    last: now,
    reps: (w.reps || 0) + 1,
    lapses: (w.lapses || 0) + (grade === 0 ? 1 : 0),
    log: [...(w.log || []).slice(-79), [now, grade, +S.toFixed(2)]],
  };
}

export const fresh = (now = Date.now()) => ({ S: 1, due: dayStart(now), last: 0, reps: 0, lapses: 0, log: [] });
export const isDue = (w, now = Date.now()) => w.due < dayStart(now, 1);

// 熟悉程度，也决定原文里荧光笔的深浅
export const STAGES = ['不熟', '有點熟', '蠻熟', '記牢了'];
export const stage = (w) => (!w.reps || w.S < 2 ? 0 : w.S < 7 ? 1 : w.S < 21 ? 2 : 3);

/** 考试时按「题型＋对错＋快慢」折算成 0–3 档 */
export function examGrade(kind, ok, ms, hinted) {
  if (!ok) return 0;
  if (hinted) return 1;
  if (kind === 'fill') return ms > 40000 ? 2 : 3; // 自己写得出来，最牢
  return ms > (kind === 'order' ? 45000 : 15000) ? 1 : 2; // 选择题有猜中的可能，不给满分
}

/** 画曲线用的点：过去每次复习之间怎么掉，以及往后不复习会怎么掉 */
export function curve(w, now = Date.now()) {
  const marks = [[w.created, null, 1], ...(w.log || [])];
  const end = Math.max(w.due, now) + Math.max(2, w.S * 1.6) * DAY;
  const pts = [];
  marks.forEach(([t, , S], k) => {
    const stop = k + 1 < marks.length ? marks[k + 1][0] : end;
    const n = Math.max(2, Math.min(40, Math.ceil(((stop - t) / DAY) * 4)));
    for (let j = 0; j <= n; j++) {
      const at = t + ((stop - t) * j) / n;
      pts.push([at, recall(S, (at - t) / DAY)]);
    }
  });
  return { pts, marks: marks.map(([t, g]) => ({ t, g })), end };
}
