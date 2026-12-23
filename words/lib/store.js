// 存数据：素材和单词放在这台设备浏览器的 IndexedDB 里，设置放 localStorage。
// 打不开 IndexedDB（比如无痕窗口）时退回内存，页面会提示。

const NAME = 'word-monsters';
let dbp;

const open = () =>
  (dbp ??= new Promise((ok, no) => {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('src', { keyPath: 'id' });
      r.result.createObjectStore('word', { keyPath: 'id' });
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
    r.onblocked = () => no(new Error('blocked'));
  }));

const wrap = (r) => new Promise((ok, no) => ((r.onsuccess = () => ok(r.result)), (r.onerror = () => no(r.error))));

export let volatile = false; // 真：这次关掉页面数据就没了

export async function all(name) {
  try {
    return await wrap((await open()).transaction(name).objectStore(name).getAll());
  } catch {
    volatile = true;
    return [];
  }
}
export async function put(name, obj) {
  if (volatile) return;
  const tx = (await open()).transaction(name, 'readwrite');
  tx.objectStore(name).put(obj);
  return new Promise((ok, no) => ((tx.oncomplete = ok), (tx.onerror = tx.onabort = () => no(tx.error))));
}
export async function del(name, id) {
  if (volatile) return;
  await wrap((await open()).transaction(name, 'readwrite').objectStore(name).delete(id));
}

export function readSettings() {
  try {
    return JSON.parse(localStorage.getItem('word-monsters.set') || '{}');
  } catch {
    return {};
  }
}
export function saveSettings(s) {
  try {
    localStorage.setItem('word-monsters.set', JSON.stringify(s));
  } catch {
    /* 存不了就只在这次有效 */
  }
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/** 看到哪裡：{ 素材: { t 秒, dur, p 頁, i 句, at } } */
export function readPos() {
  try {
    return JSON.parse(localStorage.getItem('word-monsters.pos') || '{}');
  } catch {
    return {};
  }
}
export function savePos(p) {
  try {
    localStorage.setItem('word-monsters.pos', JSON.stringify(p));
  } catch {
    /* 存不了就下次從頭看 */
  }
}
