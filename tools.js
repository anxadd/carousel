/* Helpers that are not in the C program: line diff, zip, storage. */

/* Line diff: longest common subsequence. Returns [{k:' '|'-'|'+', s:line}] */
function lineDiff(oldText, newText) {
  const a = oldText.split('\n'), b = newText.split('\n'), out = [];
  let s = 0, ea = a.length, eb = b.length;
  while (s < ea && s < eb && a[s] === b[s]) s++;
  while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb--; }
  for (let i = 0; i < s; i++) out.push({ k: ' ', s: a[i] });
  const n = ea - s, m = eb - s;
  if (n * m > 4e6) { /* too big to match line by line: show it as one replaced block */
    for (let i = s; i < ea; i++) out.push({ k: '-', s: a[i] });
    for (let j = s; j < eb; j++) out.push({ k: '+', s: b[j] });
  } else {
    const w = m + 1, t = new Uint32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--)
      for (let j = m - 1; j >= 0; j--)
        t[i * w + j] = a[s + i] === b[s + j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
    let i = 0, j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && a[s + i] === b[s + j]) { out.push({ k: ' ', s: a[s + i] }); i++; j++; }
      else if (i < n && (j >= m || t[(i + 1) * w + j] >= t[i * w + j + 1])) out.push({ k: '-', s: a[s + i++] });
      else out.push({ k: '+', s: b[s + j++] });
    }
  }
  for (let i = ea; i < a.length; i++) out.push({ k: ' ', s: a[i] });
  return out;
}

/* A plain, uncompressed zip. files = [{name, data:Uint8Array, t}]; a name ending in / is a folder */
function makeZip(files) {
  const enc = new TextEncoder(), parts = [], dir = [];
  const crc = d => { let c = -1; for (const x of d) { c ^= x; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xEDB88320 : 0); } return ~c >>> 0; };
  const rec = (len, set) => { const u = new Uint8Array(len), v = new DataView(u.buffer); set(v); return u; };
  const dos = t => {                           /* the time stamp zip files use, in local time */
    const d = new Date(t || Date.now()), y = Math.max(1980, d.getFullYear());
    return [d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, (y - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate()];
  };
  let at = 0, dirLen = 0;
  for (const f of files) {
    const name = enc.encode(f.name), data = f.data || new Uint8Array(0), sum = crc(data), n = data.length, [time, date] = dos(f.t);
    const common = (v, o) => {
      v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 6, time, true); v.setUint16(o + 8, date, true);
      v.setUint32(o + 10, sum, true); v.setUint32(o + 14, n, true); v.setUint32(o + 18, n, true); v.setUint16(o + 22, name.length, true);
    };
    parts.push(rec(30, v => { v.setUint32(0, 0x04034b50, true); common(v, 4); }), name, data);
    const pos = at;
    dir.push(rec(46, v => {
      v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); common(v, 6);
      if (f.name.endsWith('/')) v.setUint32(38, 0x10, true); v.setUint32(42, pos, true);
    }), name);
    at += 30 + name.length + n; dirLen += 46 + name.length;
  }
  const end = rec(22, v => {
    v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true);
    v.setUint32(12, dirLen, true); v.setUint32(16, at, true);
  });
  return new Blob([...parts, ...dir, end], { type: 'application/zip' });
}

/* Everything is kept in this browser's IndexedDB, under one key. */
const store = {
  open() {
    return new Promise((ok, no) => {
      const r = indexedDB.open('carousel', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
    });
  },
  async run(mode, fn) {
    const db = await (this.db ||= this.open());
    return new Promise((ok, no) => {
      const t = db.transaction('kv', mode), r = fn(t.objectStore('kv'));
      t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error);
    });
  },
  load() { return this.run('readonly', s => s.get('files')); },
  save(files) { return this.run('readwrite', s => s.put(files, 'files')); }
};
