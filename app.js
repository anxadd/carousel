/* The screen: what each button does. The cipher itself is in cipher.js. */
const $ = id => document.getElementById(id);
const enc = new TextEncoder(), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const MAX = 500000;                 /* biggest file, in bytes */

let files = [];                     /* {id, name, text, crlf, sample, raw, slides:[{t, data, note}]} */
let file = null;                    /* the open one */
let cur = 0;                        /* 0 = the file as it is now, 1..n = that snapshot */
let mode = 'tray';                  /* tray, compare, files or cipher */
let sound = true, ready = false;
try { sound = localStorage.getItem('carousel-sound') !== 'off'; } catch (e) {}

const key = () => $('key').value;
/* raw = the exact bytes that came in, kept until the text is edited */
const bytesNow = f => f.raw || enc.encode(f.crlf ? f.text.replace(/\n/g, '\r\n') : f.text);
const toText = b => new TextDecoder().decode(b);
const flat = s => s.replace(/\r\n?/g, '\n');
const allCrlf = s => s.includes('\r\n') && !/(^|[^\r])\n/.test(s);
const cleanName = s => s.trim().replace(/[\s\/\\]+/g, '_').slice(0, 90);
const freeName = n => {
  if (!files.some(f => f.name === n)) return n;
  const m = n.match(/^(.*?)(\.[^.]*)?$/);
  for (let i = 2; ; i++) { const t = m[1] + '_' + i + (m[2] || ''); if (!files.some(f => f.name === t)) return t; }
};
const newFile = (name, text = '', slides = [], raw) =>
  ({ raw, id: Date.now().toString(36) + Math.random().toString(36).slice(2), name: freeName(name), text: flat(text), crlf: allCrlf(text), slides });

/* ---------- saving ---------- */
let saveT, soon = false, warned = false;
const chan = 'BroadcastChannel' in self ? new BroadcastChannel('carousel') : null;
function save(later) {
  clearTimeout(saveT); soon = false;
  if (!ready) return;
  if (later) { soon = true; saveT = setTimeout(save, 400); return; }
  if (dir) { flush(); return; }                /* a real folder is open, see folder.js */
  store.save(files).then(() => chan && chan.postMessage(1)).catch(() => {
    if (!warned) toast('This browser is not letting the page save. Use Save backup.');
    warned = true;
  });
}
addEventListener('visibilitychange', () => document.hidden && save());
addEventListener('pagehide', () => save());
if (chan) chan.onmessage = async () => {   /* another tab saved */
  const got = await store.load().catch(() => null);
  if (!got || !got.length) return;
  if (dir) { home = got; return; }
  if (soon) return;                        /* this tab has edits on the way: they win */
  files = got; file = files.find(f => f.id === file.id) || files[0];
  cur = Math.min(cur, file.slides.length); draw();
};

/* ---------- sound ---------- */
let ac;
function clunk(kind) {
  if (!sound) return;
  try {
    ac ||= new (self.AudioContext || webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const hit = (at, f, len, vol) => {
      const t = ac.currentTime + at, n = ac.sampleRate * len | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 4;
      const s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = b; q.type = 'bandpass'; q.frequency.value = f; q.Q.value = 1.2; g.gain.value = vol;
      s.connect(q).connect(g).connect(ac.destination); s.start(t);
    };
    if (kind === 'snap') { hit(0, 2600, .05, .7); hit(.09, 1500, .06, .6); hit(.3, 240, .16, 1.6); }
    else { hit(0, 900, .07, .6); hit(.13, 1900, .04, .4); hit(.24, 260, .13, 1.3); }
  } catch (e) {}
}

/* ---------- messages ---------- */
let toastT;
function toast(msg, label, act) {
  const [s, b] = $('toast').children;
  s.textContent = msg; b.hidden = !label; b.textContent = label || '';
  b.onclick = () => { $('toast').hidden = true; act(); };
  $('toast').hidden = false; $('toast').style.animation = 'none'; void $('toast').offsetWidth; $('toast').style.animation = ''; clearTimeout(toastT);
  toastT = setTimeout(() => $('toast').hidden = true, label ? 8000 : 4000);
}

/* ---------- a question with a few answers ---------- */
let asking = null;
function ask(title, text, answers) {
  asking = answers; $('askT').textContent = title; $('askP').textContent = text;
  $('askB').replaceChildren(...answers.map(a => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = a.label; if (a.main) b.className = 'main';
    b.onclick = () => { hideAsk(); sync(); if (a.act) a.act(); }; return b;
  }));
  $('ask').hidden = false; sync(); $('askB').firstChild.focus();
}
function hideAsk() { asking = null; $('ask').hidden = true; }

/* ---------- the phone's back gesture ----------
   H is what we have pushed to the browser history. Back removes the last one. */
const H = []; let pend = false;
const want = () => [cur > 0 && 'slide', mode !== 'tray' && mode, asking && 'ask'].filter(Boolean);
function sync() {
  if (pend) return;
  const w = want(); let k = 0;
  while (k < H.length && k < w.length && H[k] === w[k]) k++;
  if (H.length > k) {
    const d = H.length - k; H.length = k; pend = true; history.go(-d);
    setTimeout(() => { if (pend) { pend = false; sync(); } }, 700);
    return;
  }
  for (; k < w.length; k++) { H.push(w[k]); location.hash = w[k]; }
}
addEventListener('hashchange', () => {
  if (pend) { pend = false; sync(); return; }
  const h = location.hash.slice(1);
  if (h === (H[H.length - 1] || '')) return;
  const at = h ? H.lastIndexOf(h) : -1;
  if (h && at < 0) { pend = true; history.back(); return; }
  H.length = at + 1;
  if (asking && !H.includes('ask')) hideAsk();
  const m = H.find(x => x !== 'slide' && x !== 'ask') || 'tray', c = H.includes('slide') ? cur : 0;
  if (c !== cur) turn(c, m); else { mode = m; draw(); }
});
function go(m) { mode = mode === m ? 'tray' : m; draw(); sync(); }

/* ---------- drawing ---------- */
const slide = () => file.slides[cur - 1];
const when = t => t ? new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'added from a file';
/* show any byte as a visible character */
const glyphs = b => { let s = ''; for (const x of b) s += String.fromCharCode(33 + x % 94); return s; };
let wasOpen = false, settleT, toTop = false;

function showSlide() {
  const v = $('view'), s = slide(), ok = passwordOk(s.data, key());
  clearInterval(settleT);
  v.classList.toggle('locked', !ok); v.classList.toggle('num', ok); $('gut').hidden = $('hl').hidden = !ok;
  if (!ok) {
    const part = s.data.slice(0, 4000);
    $('size').textContent = `${(s.data.length - 22).toLocaleString()} bytes, scrambled`;
    v.textContent = glyphs((key() ? decrypt(part, key()) : part).slice(22)) || '(empty)';
  } else {
    const text = flat(toText(decrypt(s.data, key()).slice(22)));
    if (wasOpen === false && !calm && text) {       /* the letters settle into place */
      v.textContent = text; show(text);
      let step = 0; const noise = glyphs(s.data.slice(22, 1622));
      settleT = setInterval(() => {
        const at = Math.floor(1600 * (++step / 14));
        const h = $('hl').querySelector('pre');
        if (step >= 14) { clearInterval(settleT); show(text); return; }
        h.textContent = text.slice(0, at) + text.slice(at, 1600).replace(/\S/g, (c, i) => noise[(i + step * 7) % noise.length] || c) + text.slice(1600);
      }, 35);
    } else { if (v.textContent !== text) v.textContent = text; show(text); }
  }
  wasOpen = ok;
}

function status() {
  const n = file.slides.length;
  if (!cur && file.gone && !file.dirty) return 'Deleted from the folder';
  if (!n) return 'No snapshots yet';
  if (cur > 0) return passwordOk(slide().data, key()) ? 'Open' : key() ? 'Wrong password' : 'Locked';
  const last = file.slides[n - 1].data;
  if (!passwordOk(last, key())) return key() ? 'Wrong password' : 'Password needed to check for changes';
  return sameBytes(decrypt(last, key()).slice(22), bytesNow(file)) ? 'Unchanged since slide ' + n : 'Modified since slide ' + n;
}

function showDiff() {
  const d = $('diff'), at = cur || file.slides.length, s = file.slides[at - 1];
  d.replaceChildren();
  const say = t => { const e = document.createElement('div'); e.textContent = t; d.append(e); };
  if (!s) { $('where').textContent = 'Compare'; say('Nothing to compare yet. Snap the file first.'); return; }
  $('where').textContent = `Slide ${at} compared with now`;
  if (!passwordOk(s.data, key())) { say(key() ? 'Wrong password for this slide.' : 'Type the password to compare.'); return; }
  const rows = lineDiff(flat(toText(decrypt(s.data, key()).slice(22))), file.text);
  const add = rows.filter(r => r.k === '+').length, del = rows.filter(r => r.k === '-').length;
  $('stat').textContent = add || del ? `${add} added, ${del} removed` : 'No line changes';
  const f = document.createDocumentFragment();
  for (const r of rows) {
    const e = document.createElement('div');
    e.className = r.k === '+' ? 'add' : r.k === '-' ? 'del' : ''; e.textContent = r.k + ' ' + r.s; f.append(e);
  }
  d.append(f);
  const first = d.querySelector('.add,.del'); d.scrollTop = first ? Math.max(0, first.offsetTop - 60) : 0;
}

let renaming = '';                  /* '', 'new' or 'edit' */
const icon = id => { const t = document.createElement('template'); t.innerHTML = `<svg class="i"><use href="#${id}"/></svg>`; return t.content.firstChild; };
function fileRow(f) {
  const make = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
  const n = f.slides.length, at = f === file, li = make('li', at ? 'at' : ''), mount = make('span', n ? 'mount' : 'mount none', make('i', '', n));
  if (at && renaming) {
    const i = document.createElement('input'), how = renaming; let done = false;
    i.id = 'rename'; i.value = f.name; i.maxLength = 90; i.setAttribute('aria-label', 'File name'); i.spellcheck = false; i.autocapitalize = 'off'; i.autocomplete = 'off';
    const end = keep => {
      if (done) return; done = true; renaming = '';
      const name = cleanName(i.value);
      if (keep && name && name !== f.name) { f.name = ''; f.name = freeName(name); save(); }
      label('bFiles', file.name); if (li.isConnected) li.replaceWith(fileRow(f));
    };
    i.onblur = () => end(true);
    i.onkeydown = e => { if (e.key === 'Enter') { end(true); if (how === 'new') go('files'); } else if (e.key === 'Escape') { e.stopPropagation(); end(false); } };
    mount.classList.add('lone'); li.append(mount, i); return li;
  }
  const last = n && f.slides[n - 1].t, info = n ? `${n} ${n === 1 ? 'slide' : 'slides'}${last ? ', last ' + when(last) : ''}` : 'No slides yet';
  const b = make('button', 'f', mount, make('span', '', make('b', '', f.name), make('small', '', info)));
  b.onclick = () => at ? go('files') : openFile(f); li.append(b);
  if (at && !dir) {
    const pen = make('button', 't', icon('pen')), bin = make('button', 't', icon('bin'));
    pen.setAttribute('aria-label', 'Rename ' + f.name); bin.setAttribute('aria-label', 'Delete ' + f.name);
    pen.onclick = () => rename('edit'); bin.onclick = () => remove(f); li.append(pen, bin);
  }
  return li;
}
function rename(how) { renaming = how; showFiles(); $('rename').focus(); $('rename').select(); }
function showFiles() {
  $('inFolder').hidden = !dir; $('inBrowser').hidden = !!dir;
  $('fNote').textContent = dir ? `You are in the real folder "${dir.name}". Edits and restores change its files. Notes are saved there unscrambled.`
    : 'Files stay in this browser. In a backup, slides are scrambled but notes and current files are not.';
  $('list').replaceChildren(...files.map(fileRow));
}

const ch = c => c === 10 ? 'new line' : c === 13 ? 'return' : c === 9 ? 'tab' : c === 32 ? 'space' : c > 32 && c < 127 ? `'${String.fromCharCode(c)}'` : 'byte';
/* sweep goes 0 to 1 while the needle turns */
function showCipher(sweep = 1) {
  const pw = key(), body = cur && passwordOk(slide().data, pw) ? decrypt(slide().data, pw).slice(22) : bytesNow(file);
  const max = 21 + body.length; $('cAt').max = max;
  const i = Math.min(+$('cAt').value, max), c = i < 22 ? canary.charCodeAt(i) : body[i - 22];
  $('where').textContent = `Byte ${i} of ${max}`;
  $('stat').textContent = i < 22 ? 'Part of the 22 password-check bytes' : `Byte ${i - 22} of ${file.name}`;
  const short = v => v === 10 ? '\\n' : v === 13 ? '\\r' : v === 9 ? '\\t' : v === 32 ? '\u00a0' : v > 32 && v < 127 ? String.fromCharCode(v) : v;
  const strip = [];                       /* letters above, what gets stored below */
  for (let j = i - 13; j <= i + 13; j++) {
    const e = document.createElement('div'), o = document.createElement('span'), q = document.createElement('span');
    if (j < 0 || j > max) e.style.visibility = 'hidden';
    const v = j < 0 || j > max ? 0 : j < 22 ? canary.charCodeAt(j) : body[j - 22];
    o.textContent = short(v); q.textContent = pw && j >= 0 ? (v + getShift(pw, j)) % 256 : v;
    if (j === i) e.className = 'at';
    e.append(o, q); strip.push(e);
  }
  $('strip').replaceChildren(...strip);
  let g = '';
  for (let k = 0; k < 256; k += 4) g += `<line x1="0" x2="0" y1="${k % 32 ? -92 : -87}" y2="-97" stroke="#fff" stroke-width="${k % 32 ? .7 : 1.6}" transform="rotate(${k / 256 * 360})"/>`;
  const p = (v, r) => { const a = v / 256 * 2 * Math.PI; return `${(Math.sin(a) * r).toFixed(1)} ${(-Math.cos(a) * r).toFixed(1)}`; };
  let shift = 0, out = c;
  if (pw) {
    shift = getShift(pw, i); out = (c + shift) % 256;
    const reach = c + shift * sweep;
    if (shift * sweep > .5) g += `<path d="M${p(c, 72)}A72 72 0 ${shift * sweep > 128 ? 1 : 0} 1 ${p(reach, 72)}" fill="none" stroke="#ff4b26" stroke-width="7"/>`;
    g += `<path d="M0 0L${p(reach, 84)}" stroke="#ff4b26" stroke-width="3"/>`;
  }
  g += `<path d="M0 0L${p(c, 84)}" stroke="#fff" stroke-width="3"/><circle r="30" fill="#0e2458"/><text y="10" text-anchor="middle" fill="#fff" font-size="27" font-weight="700" font-family="Saira,sans-serif">${pw ? Math.round(c + shift * sweep) % 256 : c}</text>`;
  $('dial').innerHTML = g;
  if (sweep < 1 && sweep > 0) return;     /* only the dial moves between bytes */
  const rows = pw ? (() => {
    const k = pw.charCodeAt(i % pw.length);
    return [['Original byte', `${ch(c)} = `, c], [`Password letter ${ch(k)}`, `password[${i} % ${pw.length}] = `, k],
      ['Shift', `(${k} + ${i}) % 256 = `, shift], ['Stored in the slide', `(${c} + ${shift}) % 256 = `, out], ['Reading it back', `(${out} - ${shift} + 256) % 256 = `, c]];
  })() : [['Original byte', `${ch(c)} = `, c], ['Shift', 'Type a password to see it move.', '']];
  $('math').replaceChildren(...rows.flatMap(([t, a, b]) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd'), e = document.createElement('b');
    dt.textContent = t; dd.textContent = a; e.textContent = b; dd.append(e); return [dt, dd];
  }));
}

const label = (id, text) => $(id).querySelector('span').textContent = text;
/* the small lamp: green when the password opens the slide, red when it does not */
function led() {
  const s = cur ? slide() : file.slides[file.slides.length - 1];
  $('led').className = !s || !key() ? '' : passwordOk(s.data, key()) ? 'yes' : 'no';
}

/* the list of slides beside the code, on wide screens */
function drawReel() {
  const on = mode === 'tray' || mode === 'compare'; $('wall').classList.toggle('reel', on); if (!on) return;
  const row = (n, title, small) => {
    const b = document.createElement('button'), no = document.createElement('b'), t = document.createElement('span');
    b.type = 'button'; no.textContent = n || ''; t.textContent = title;
    if (n) b.append(no); else { b.append(document.createElement('b')); b.firstChild.innerHTML = '<svg class="i" style="margin:auto"><use href="#right"/></svg>'; }
    b.append(t); if (small) { const q = document.createElement('small'); q.textContent = small; b.append(q); }
    if (n === cur) b.setAttribute('aria-current', 'true');
    b.onclick = () => { if (n !== cur) turn(n, mode); }; return b;
  };
  const top = $('reel').scrollTop, rows = [row(0, 'Now')];
  for (let n = file.slides.length; n; n--) { const s = file.slides[n - 1]; rows.push(row(n, s.note || when(s.t), s.note && when(s.t))); }
  $('reel').replaceChildren(...rows); $('reel').scrollTop = top;
  const c = $('reel').querySelector('[aria-current]'); if (c && c.offsetParent) { const r = $('reel'); if (c.offsetTop < r.scrollTop) r.scrollTop = c.offsetTop - 10; else if (c.offsetTop + c.offsetHeight > r.scrollTop + r.clientHeight) r.scrollTop = c.offsetTop + c.offsetHeight - r.clientHeight + 10; }
}

function draw() {
  if (!file) return;
  const n = file.slides.length, past = cur > 0;
  label('bFiles', file.name);
  $('bFiles').setAttribute('aria-pressed', mode === 'files'); $('bCipher').setAttribute('aria-pressed', mode === 'cipher');
  $('bSound').setAttribute('aria-pressed', sound); $('bSound').querySelector('use').setAttribute('href', sound ? '#on' : '#off');
  $('num').textContent = mode === 'tray' && past ? cur : '';
  $('now').hidden = !(mode === 'tray' && !past); $('view').hidden = !(mode === 'tray' && past);
  $('diff').hidden = mode !== 'compare'; $('files').hidden = mode !== 'files'; $('cipher').hidden = mode !== 'cipher';
  if ($('now').value !== file.text) { $('now').value = file.text; if (toTop) { $('now').setSelectionRange(0, 0); $('now').scrollTop = 0; } }
  toTop = false;
  const code = mode === 'tray'; $('hl').hidden = !code; $('hl').classList.toggle('small', past); $('foot').hidden = !code; if (past) $('pos').textContent = 'Read only'; $('gut').hidden = !code; $('gut').classList.toggle('small', past);
  $('wall').classList.toggle('past', past && code); $('app').classList.toggle('wide', mode === 'files' || mode === 'cipher'); $('app').classList.toggle('menu', mode === 'files');
  if (mode !== 'files') renaming = '';
  $('note').hidden = !(code && past);
  if (past && document.activeElement !== $('note')) $('note').value = slide().note || '';
  if (mode !== 'cipher') play(false);
  $('key').placeholder = file.sample ? 'Password (it is: demo)' : 'Password, up to 11 characters';
  $('where').textContent = past ? `Slide ${cur} of ${n}, ${when(slide().t)}` : 'Now';
  $('stat').textContent = status();
  if (mode === 'files') { $('where').textContent = 'Files'; $('stat').textContent = ''; showFiles(); }
  if (mode === 'compare') showDiff();
  if (mode === 'cipher') showCipher();
  if (code && !past) repaint();
  if (mode === 'tray' && past) showSlide(); else { clearInterval(settleT); wasOpen = false; }
  drawReel();
  const busy = mode === 'files' || mode === 'cipher'; led();
  $('bPrev').disabled = busy || cur === 1 || !n; $('bNext').disabled = busy || !past;
  $('bDiff').setAttribute('aria-pressed', mode === 'compare');
  label('bMain', past ? 'Restore' : 'Snap'); $('bMain').title = past ? 'Restore this slide' : 'Snap (Ctrl+S)'; $('keys').classList.toggle('past', past);
  $('bMain').disabled = busy || past && !passwordOk(slide().data, key());
  const tone = mode === 'compare' ? 'coal' : past && mode === 'tray' ? 'rust' : 'blue';
  document.documentElement.style.setProperty('--field', `var(--${tone})`);
  if (self.scene) scene.set({ n, cur, tone });
  scrolled();
}

/* ---------- actions ---------- */
let turnT;
function turn(to, m = 'tray', kind) {        /* lamp off, tray turns, lamp on */
  cur = to; mode = m; wasOpen = false; clunk(kind);
  $('wall').classList.add('dark');
  if (self.scene) scene.turn(file.slides.length, cur, kind === 'snap');
  clearTimeout(turnT);
  turnT = setTimeout(() => { draw(); $('wall').classList.remove('dark'); }, calm ? 0 : kind === 'snap' ? 420 : 280);
  sync();
}
/* order on the tray, newest side first: Now, n, n-1, ... 1 */
const older = () => { const n = file.slides.length; if (cur === 0 && n) turn(n); else if (cur > 1) turn(cur - 1); };
const newer = () => { if (cur) turn(cur < file.slides.length ? cur + 1 : 0); };

let snapping = false;
async function snap(sure) {
  if (snapping) return;
  if (dir) { snapping = true; await flush(); await look(); snapping = false; if (cur) return; }
  const pw = key();
  if (!pw) { toast('Type a password first.'); $('key').focus(); return; }
  if (!/^[\x21-\x7e]{1,11}$/.test(pw)) { toast('Use 1 to 11 letters, digits or symbols, with no spaces.'); $('key').focus(); return; }
  const data = bytesNow(file), last = file.slides[file.slides.length - 1];
  if (file.gone) { toast('This file was deleted. Restore a slide first.'); return; }
  if (data.length > MAX) { toast('This file is too big (500 KB at most).'); return; }
  if (last && !passwordOk(last.data, pw) && sure !== true) {
    toast('This is not the password of your last slide.', 'Snap anyway', () => snap(true)); return;
  }
  const f = file;
  if (!await addSlide(f, encrypt(data, pw)) || f !== file) return;
  const n = f.slides.length;
  toast('Saved as slide ' + n, 'Add note', () => { if (f !== file) return; turn(n); setTimeout(() => $('note').focus(), 480); });
  turn(0, 'tray', 'snap');
}

async function addSlide(f, data) {
  if (!dir) { f.slides.push({ t: Date.now(), data }); save(); return true; }
  snapping = true; const ok = await writeSlide(f, data); snapping = false; return !!ok;
}
/* is what is in the file now kept in one of its slides? */
function kept(f) {
  const d = bytesNow(f), pw = key();
  return !d.length || f.slides.some(s => passwordOk(s.data, pw) && sameBytes(decrypt(s.data, pw).slice(22), d));
}
function restore() {
  const s = slide(), f = file, n = cur; if (!s || !passwordOk(s.data, key())) return;
  if (kept(f)) { putBack(f, n); return; }
  ask(`Restore slide ${n}?`, `${f.name} has changes that are not in any slide yet. Restoring puts slide ${n} in their place.`, [
    { label: 'Snap my changes first', main: true, act: () => snapThenRestore(f, n) },
    { label: 'Restore anyway', act: () => putBack(f, n) },
    { label: 'Cancel' }]);
}
async function snapThenRestore(f, n) {
  const data = bytesNow(f);
  if (data.length > MAX) { toast('This file is too big to snap (500 KB at most).'); return; }
  if (!await addSlide(f, encrypt(data, key())) || f !== file) return;
  putBack(f, n, `Snapped as slide ${f.slides.length}, restored slide ${n}`);
}
function putBack(f, n, said) {
  const s = f.slides[n - 1]; if (!s || !passwordOk(s.data, key())) return;
  const was = { text: f.text, crlf: f.crlf, raw: f.raw };
  const raw = decrypt(s.data, key()).slice(22), text = toText(raw);
  Object.assign(f, { text: flat(text), crlf: allCrlf(text), raw, dirty: true, gone: false }); save(); turn(0, 'tray', said && 'snap');
  toTop = true;
  toast(said || 'Restored slide ' + n, 'Undo', () => { Object.assign(f, was, { dirty: true }); save(); draw(); });
}

function openFile(f) { file = f; $('now').value = f.text; $('now').setSelectionRange(0, 0); $('now').scrollTop = 0; $('cAt').value = 0; turn(0); }

function remove(f) {
  const at = files.indexOf(f); files.splice(at, 1);
  let blank; if (!files.length) files.push(blank = newFile('untitled.c'));
  file = files[Math.min(at, files.length - 1)]; cur = 0; save(); draw(); sync();
  toast(`Deleted ${f.name} and its slides`, 'Undo', () => {
    if (blank && !blank.text && !blank.slides.length) files = files.filter(x => x !== blank);
    f.name = freeName(f.name); files.splice(at, 0, f); file = f; cur = 0; save(); draw(); sync();
  });
}

async function addFiles(list) {
  if (dir) { toast('Close the folder first, or put the file in the folder.'); return; }
  let last, bad = 0;
  for (const x of list) {
    try {
      if (x.size > MAX) throw 0;
      const raw = new Uint8Array(await x.arrayBuffer()), text = new TextDecoder('utf-8', { fatal: true }).decode(raw);
      if (text.includes('\0')) throw 0;
      files.push(last = newFile(cleanName(x.name) || 'file.txt', text, [], raw));
    } catch (e) { bad++; }
  }
  if (last) { save(); openFile(last); }
  if (bad) toast(`Skipped ${bad}: only text files up to 500 KB work here.`);
}

async function download(filename, blob) {
  try {
    const d = self.claude && claude.use ? await claude.use('downloads') : null;
    if (d) await d.save({ filename, data: blob });
    else if (self.claude) { toast('Saving files is not available in this view.'); return; }
    else {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 9000);
    }
    toast('Saved ' + filename);
  } catch (e) { if (e.code !== 'declined') toast('Could not save the file here. Try it in a browser.'); }
}
/* a folder mini_git.c can use as it is: hello.c next to snapshots/1_hello.c */
function saveZip() {
  const out = [{ name: 'snapshots/' }], notes = {};       /* the folder is there even with no slides yet, as mini_git.c needs it */
  for (const f of files) {
    out.push({ name: f.name, data: bytesNow(f) });
    f.slides.forEach((s, i) => { out.push({ name: `snapshots/${i + 1}_${f.name}`, data: s.data, t: s.t }); if (s.note) notes[`${i + 1}_${f.name}`] = s.note; });
  }
  if (Object.keys(notes).length) out.push({ name: 'snapshots/notes.json', data: enc.encode(JSON.stringify(notes, null, 2)) });
  return download('mini_git_files.zip', makeZip(out));
}
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const saveBackup = () => download('carousel_backup.json', new Blob([JSON.stringify({
  carousel: 1, files: files.map(f => ({ name: f.name, text: f.text, crlf: f.crlf, sample: f.sample, slides: f.slides.map(s => ({ t: s.t, note: s.note, data: b64(s.data) })) }))
})]));
async function loadBackup(x) {
  try {
    const j = JSON.parse(await x.text());
    if (j.carousel !== 1) throw 0;
    const got = j.files.map(f => ({ ...newFile(cleanName(String(f.name)) || 'file.txt', String(f.text), f.slides.map(s => ({ t: +s.t || 0, note: s.note ? String(s.note).slice(0, 60) : '', data: unb64(s.data) }))), crlf: !!f.crlf, sample: !!f.sample }));
    if (!got.length) throw 0;
    for (const f of got) { f.name = freeName(f.name); files.push(f); }
    save(); draw(); toast(`Added ${got.length} from the backup`);
  } catch (e) { toast('That is not a Carousel backup.'); }
}

/* ---------- wiring ---------- */
$('bFiles').onclick = () => { go('files'); if (dir && mode === 'files') rescan(); };
$('bCipher').onclick = () => go('cipher');
$('bDiff').onclick = () => go('compare');
$('bSound').onclick = () => { sound = !sound; try { localStorage.setItem('carousel-sound', sound ? 'on' : 'off'); } catch (e) {} draw(); clunk(); };
$('bPrev').onclick = older; $('bNext').onclick = newer;
$('bMain').onclick = () => cur ? restore() : snap();
$('deck').onsubmit = e => { e.preventDefault(); $('key').blur(); };
$('bShow').onclick = () => { const p = $('key').type === 'password'; $('key').type = p ? 'text' : 'password'; $('bShow').textContent = p ? 'Hide' : 'Show'; };
$('key').oninput = draw;
$('now').oninput = () => { file.text = $('now').value; file.raw = undefined; file.dirty = true; repaint(); $('stat').textContent = status(); save(true); };
$('bNew').onclick = () => { files.push(file = newFile('untitled.c')); cur = 0; save(); draw(); sync(); rename('new'); $('list').lastChild.scrollIntoView({ block: 'nearest' }); };
$('bX').onclick = () => go('files');
$('bZip').onclick = saveZip; $('bBack').onclick = saveBackup;
$('fAdd').onchange = e => { addFiles([...e.target.files]); e.target.value = ''; };
$('fLoad').onchange = e => { if (e.target.files[0]) loadBackup(e.target.files[0]); e.target.value = ''; };
$('now').onkeydown = editorKeys; $('now').addEventListener('beforeinput', editorInput);
$('now').onscroll = $('view').onscroll = scrolled;
$('note').oninput = () => { if (!cur) return; slide().note = $('note').value.trim(); drawReel(); if (!dir) save(true); };
$('note').onchange = () => { if (cur && dir) writeNote(file, cur, $('note').value.trim()); };
$('note').onkeydown = e => { if (e.key === 'Enter') $('note').blur(); };
$('bFolder').onclick = $('bOther').onclick = pickFolder; $('bClose').onclick = closeFolder;
$('bFolder').hidden = !canFolder;

/* cipher playback: one byte every 700 ms, the needle sweeps for half of it */
let playing = false, playT, sweepT;
function sweep() {
  cancelAnimationFrame(sweepT); showCipher(calm ? 1 : 0); if (calm) return;
  const t0 = performance.now(), f = t => { const p = Math.min(1, Math.max(.001, (t - t0) / 360)); showCipher(1 - (1 - p) ** 3); if (p < 1 && mode === 'cipher') sweepT = requestAnimationFrame(f); };
  sweepT = requestAnimationFrame(f);
}
function play(on) {
  if (on === playing) return;
  playing = on; clearInterval(playT); $('cPlay').textContent = on ? 'Pause' : 'Play';
  if (!on) return;
  if (!key()) { toast('Type a password first.'); play(false); return; }
  if (+$('cAt').value >= +$('cAt').max) $('cAt').value = 0;
  sweep();
  playT = setInterval(() => { if (+$('cAt').value >= +$('cAt').max) { play(false); return; } $('cAt').value = +$('cAt').value + 1; sweep(); }, 700);
}
$('cPlay').onclick = () => play(!playing);
$('cAt').oninput = () => { play(false); cancelAnimationFrame(sweepT); showCipher(); };
const stepBy = d => { play(false); $('cAt').value = +$('cAt').value + d; sweep(); };
$('cPrev').onclick = () => stepBy(-1); $('cNext').onclick = () => stepBy(1);
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files.length) addFiles([...e.dataTransfer.files]); });
addEventListener('keydown', e => {
  if (asking) { if (e.key === 'Escape') { hideAsk(); sync(); } return; }
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's') {   /* Ctrl+S snaps */
    e.preventDefault(); if (mode === 'files' || mode === 'cipher') return;
    if (cur) turn(0); snap(); return;
  }
  if (e.key === 'Escape' && mode !== 'tray') { go(mode); return; }
  if (/INPUT|TEXTAREA/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
  const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
  if (!d) return;
  if (mode === 'cipher') stepBy(d); else if (mode !== 'files') d < 0 ? older() : newer();
});
let dragX = null;
$('tray').onpointerdown = e => { if (e.target.closest('#toast') || asking || mode === 'files' || mode === 'cipher') return; dragX = e.clientX; $('tray').setPointerCapture(e.pointerId); };
$('tray').onpointermove = e => {
  if (dragX === null) return;
  const d = e.clientX - dragX;
  if (Math.abs(d) > 44) { dragX = e.clientX; d > 0 ? older() : newer(); }
};
$('tray').onpointerup = $('tray').onpointercancel = () => dragX = null;

let bodyW = 0;
new ResizeObserver(() => {
  const w = $('body').clientWidth; if (w === bodyW || !file) return; bodyW = w;
  if (mode === 'tray') cur ? showSlide() : repaint();
}).observe($('body'));

/* ---------- start ---------- */
function example() {
  const v1 = '#include <stdio.h>\n\nint main()\n{\n    printf("Hello\\n");\n    return 0;\n}\n';
  const v2 = v1.replace('    printf("Hello\\n");', '    int i;\n\n    for (i = 1; i <= 3; i++)\n        printf("Hello %d\\n", i);');
  const v3 = v2.replace('int i;', 'int i, n;\n\n    printf("How many times? ");\n    scanf("%d", &n);').replace('i <= 3', 'i <= n');
  const f = newFile('hello.c', v3.replace('Hello %d', 'Hello number %d')), now = Date.now();
  f.sample = true;
  f.slides = [v1, v2, v3].map((s, i) => ({ note: ['First version', 'Say it three times', 'Ask how many times'][i], t: now - (3 - i) * 3600e3, data: encrypt(enc.encode(s), 'demo') }));
  return f;
}
const booted = (async () => {
  try { if (location.hash) history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  let got = null, fail = false;
  try { got = await Promise.race([store.load(), new Promise((_, no) => setTimeout(no, 10000))]); } catch (e) { fail = true; }
  if (got && got.length) files = got;
  else { files = [example()]; $('key').value = 'demo'; }
  file = files[0]; ready = !fail; $('now').value = file.text; $('now').setSelectionRange(0, 0); draw(); if (!got && !fail) save();
  if (fail) toast('This browser is not letting the page save. Use Save backup.');
  else if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});   /* ask the browser not to clear it */
  if (canFolder && !fail) {                    /* the folder from last time */
    const h = await store.run('readonly', s => s.get('folder')).catch(() => null);
    if (h && !dir) {
      if (await h.queryPermission({ mode: 'readwrite' }).catch(() => '') === 'granted') await openFolder(h);
      else { $('bReopen').querySelector('b').textContent = `Reopen ${h.name}`; $('bReopen').hidden = false; $('bReopen').onclick = () => reopenFolder(h); }
    }
  }
})();

/* installable and usable offline, when it is on its own site */
if (self.top === self && !self.claude && 'serviceWorker' in navigator && isSecureContext) {
  const l = document.createElement('link'); l.rel = 'manifest'; l.href = 'manifest.webmanifest'; document.head.append(l);
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
