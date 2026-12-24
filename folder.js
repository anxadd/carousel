/* Working on a real folder, the same one mini_git.c uses:
     hello.c   snapshots/1_hello.c   snapshots/2_hello.c   snapshots/notes.json
   Nothing here deletes or renames a file. */
let dir = null, home = null;         /* the open folder, and the browser's own files meanwhile */
const canFolder = 'showDirectoryPicker' in self && self.top === self;

/* one disk job at a time */
let line = Promise.resolve(), lost = false;
const queue = job => line = line.then(job).then(x => { lost = false; return x; }, e => {
  console.warn(e);
  if (!lost) toast('Could not use the folder. Your last change may not be on disk.');
  lost = true; return null;
});
const missing = e => { if (e.name === 'NotFoundError') return null; throw e; };
const snapDir = create => dir.getDirectoryHandle('snapshots', { create }).catch(missing);
async function put(where, name, data) {
  const h = await where.getFileHandle(name, { create: true }), w = await h.createWritable();
  await w.write(data); await w.close(); return h.getFile();
}

async function readText(h) {
  const x = await h.getFile(); if (x.size > MAX) return null;
  const raw = new Uint8Array(await x.arrayBuffer());
  try {
    const t = new TextDecoder('utf-8', { fatal: true }).decode(raw);
    return t.includes('\0') ? null : { text: flat(t), crlf: allCrlf(t), raw, mt: x.lastModified };
  } catch (e) { return null; }
}
/* snapshots n, n+1, ... of one file, until a number is missing, like the C program */
async function readSlides(sd, name, n = 1) {
  const out = [];
  for (; sd; n++) {
    const h = await sd.getFileHandle(n + '_' + name).catch(missing); if (!h) break;
    const x = await h.getFile(); out.push({ t: x.lastModified, data: new Uint8Array(await x.arrayBuffer()) });
  }
  return out;
}
async function readNotes(sd) {
  try { return JSON.parse(await (await (await sd.getFileHandle('notes.json')).getFile()).text()) || {}; } catch (e) { return {}; }
}
const addNotes = (f, notes) => f.slides.forEach((s, i) => { const t = notes[`${i + 1}_${f.name}`]; if (typeof t === 'string') s.note = t.slice(0, 60); });

async function readFolder() {
  const sd = await snapDir(false), notes = sd ? await readNotes(sd) : {}, names = new Map(), out = [];
  for await (const [n, h] of dir.entries()) if (h.kind === 'file' && n[0] !== '.') names.set(n, h);
  if (sd) for await (const n of sd.keys()) if (/^1_./.test(n) && !names.has(n.slice(2))) names.set(n.slice(2), null);
  for (const [name, h] of [...names].sort((a, b) => a[0].localeCompare(b[0])).slice(0, 300)) {
    const got = h ? await readText(h) : { text: '', crlf: false, gone: true };
    if (!got) continue;
    const f = { id: 'folder:' + name, name, ...got, slides: await readSlides(sd, name) };
    addNotes(f, notes); out.push(f);
  }
  return out;
}

async function openFolder(h) {
  const before = dir; if (before) await flush(); dir = h;
  const got = await queue(readFolder);
  if (!got || !got.length) { dir = before; if (got) toast('No text files in that folder.'); return; }
  if (!before) { save(); home = files; }
  files = got; store.run('readwrite', s => s.put(h, 'folder')).catch(() => {});
  openFile(files.find(f => /\.c$/i.test(f.name)) || files[0]);
}
async function pickFolder() {
  try { await openFolder(await showDirectoryPicker({ mode: 'readwrite' })); }
  catch (e) { if (e.name !== 'AbortError') toast('Could not open that folder.'); }
}
async function reopenFolder(h) {
  try {
    if (await h.requestPermission({ mode: 'readwrite' }) === 'granted') await openFolder(h);
  } catch (e) { toast('Could not open that folder.'); }
}
async function closeFolder() {
  await flush(); dir = null; files = home; home = null;
  store.run('readwrite', s => s.delete('folder')).catch(() => {}); openFile(files[0]);
}

/* write the edits of every changed file */
const flush = () => queue(async () => { for (const f of files) if (f.dirty) await writeFile(f); });
async function writeFile(f) {
  const h = await dir.getFileHandle(f.name).catch(missing);
  if (h && f.mt && (await h.getFile()).lastModified !== f.mt) return takeDisk(f, h);
  const text = f.text, data = bytesNow(f), x = await put(dir, f.name, data);
  f.mt = x.lastModified; f.gone = false;
  if (f.text === text) { f.raw = data; f.dirty = false; }
}
/* another program changed the file: its version wins, ours can be put back */
async function takeDisk(f, h) {
  const got = await readText(h); if (!got) return;
  const mine = { text: f.text, crlf: f.crlf, raw: f.raw }, edited = f.dirty, same = got.text === f.text;
  Object.assign(f, got, { dirty: false, gone: false });
  if (f === file) draw();
  if (same) return;
  if (edited) toast(`${f.name} was changed by another program.`, 'Keep mine', () => { Object.assign(f, mine, { dirty: true }); save(); draw(); });
  else toast(`${f.name} was updated on disk`);
}
/* look for changes made outside, such as a snap from the terminal */
const look = () => queue(async () => {
  if (!dir) return; const f = file;
  const h = await dir.getFileHandle(f.name).catch(missing);
  if (!h) { if (!f.gone && !f.dirty) { f.gone = true; f.mt = 0; if (f === file) draw(); } }
  else if ((await h.getFile()).lastModified !== f.mt) await takeDisk(f, h);
  const sd = await snapDir(false), had = f.slides.length, last = f.slides[had - 1]; let kept = !last;
  if (last && sd) {
    const lh = await sd.getFileHandle(had + '_' + f.name).catch(missing), x = lh && await lh.getFile();
    kept = !!x && x.lastModified === last.t && x.size === last.data.length;
  }
  const add = await readSlides(sd, f.name, kept ? had + 1 : 1);
  if (kept && !add.length) return;
  f.slides = kept ? [...f.slides, ...add] : add; addNotes(f, sd ? await readNotes(sd) : {});
  if (f !== file) return;
  if (f.slides.length > had) {
    toast(`Slide ${f.slides.length} came in from outside`);
    if (!cur && mode === 'tray') { turn(0, 'tray', 'snap'); return; }
  }
  cur = Math.min(cur, f.slides.length); draw(); sync();
});
setInterval(() => { if (dir && !document.hidden && !lost) look(); }, 1500);

const writeSlide = (f, data) => queue(async () => {
  const sd = await snapDir(true);
  /* a snap made in the terminal a moment ago takes its number first; never write over it */
  for (const s of await readSlides(sd, f.name, f.slides.length + 1)) f.slides.push(s);
  const x = await put(sd, `${f.slides.length + 1}_${f.name}`, data);
  f.slides.push({ t: x.lastModified, data }); return true;
});
const writeNote = (f, n, note) => queue(async () => {
  const sd = await snapDir(true), all = await readNotes(sd), k = `${n}_${f.name}`;
  if (note) all[k] = note; else delete all[k];
  await put(sd, 'notes.json', JSON.stringify(all, null, 2));
});
/* the file list was opened: pick up files that are new on disk */
async function rescan() {
  await flush(); if (!dir) return;
  const got = await queue(readFolder); if (!got || !got.length || !dir || files.some(f => f.dirty)) return;
  const name = file.name; files = got; file = files.find(f => f.name === name) || files[0];
  cur = Math.min(cur, file.slides.length);
  draw();
}
