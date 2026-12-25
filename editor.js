/* The code editor: colors, line numbers, Tab and Enter. */
const WORDS = 'auto|break|case|char|const|continue|default|do|double|else|enum|extern|float|for|goto|if|int|long|register|return|short|signed|sizeof|static|struct|switch|typedef|union|unsigned|void|volatile|while|FILE|NULL|EOF|bool|true|false|size_t';
const TOKENS = new RegExp([
  '(\\/\\*[\\s\\S]*?(?:\\*\\/|$)|\\/\\/[^\\n]*)',                              /* c: comment */
  '("(?:\\\\.|[^"\\\\\\n])*"?|\'(?:\\\\.|[^\'\\\\\\n])*\'?)',                 /* s: string */
  '(^[ \\t]*#[ \\t]*\\w+(?:[ \\t]*<[^>\\n]*>)?)',                             /* p: #include */
  '\\b(' + WORDS + ')\\b', '\\b(0x[\\da-fA-F]+|\\d[\\w.]*)\\b', '\\b(\\w+)(?=\\s*\\()'
].join('|'), 'gm'), KINDS = 'cspknf';
const BIG = 60000;                                     /* past this, no colors */

/* put text into an element, colored if it is C. With rows, every line gets its own div,
   so a line that wraps on a phone can be measured. */
function paint(el, text, name, rows) {
  const color = text.length <= BIG && /\.(c|h|cc|cpp|hpp|ino)$/i.test(name);
  if (!rows && !color) { el.textContent = text; return; }
  const out = document.createDocumentFragment(); let row = out;
  if (rows) out.append(row = document.createElement('div'));
  const add = (s, k) => {
    const parts = rows ? s.split('\n') : [s];
    parts.forEach((p, n) => {
      if (n) out.append(row = document.createElement('div'));
      if (!p) return;
      if (k === undefined) { row.append(p); return; }
      const e = document.createElement('i'); e.className = KINDS[k]; e.textContent = p; row.append(e);
    });
  };
  let at = 0;
  if (color) for (const m of text.matchAll(TOKENS)) {
    if (m.index > at) add(text.slice(at, m.index));
    add(m[0], m.slice(1).findIndex(x => x !== undefined)); at = m.index + m[0].length;
  }
  add(text.slice(at)); el.replaceChildren(out);
}
/* On a phone long lines wrap. rowAt[i] is the screen row where line i starts (null: one row each). */
let rowAt = null;
const narrow = matchMedia('(max-width:620px)');
function measure(pre) {
  const lh = parseFloat(getComputedStyle(pre).lineHeight) || 1, at = [0];
  for (const d of pre.children) at.push(at[at.length - 1] + Math.max(1, Math.round(d.offsetHeight / lh)));
  rowAt = at;
}
const rowOf = i => rowAt ? rowAt[Math.min(i, rowAt.length - 1)] : i;
let gutN = '';
function gutter(text) {
  let n = 1; for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) n++;
  const k = rowAt ? rowAt.join() : n; if (k === gutN) return; gutN = k;
  $('gut').querySelector('pre').textContent = Array.from({ length: n }, (_, i) => (i + 1) + '\n'.repeat(rowOf(i + 1) - rowOf(i) - 1)).join('\n');
  $('body').style.setProperty('--digits', Math.max(2, String(n).length));
}
function scrolled() {
  const s = $('now').hidden ? $('view') : $('now');
  $('hl').firstElementChild.style.transform = `translate(${-s.scrollLeft}px,${-s.scrollTop}px)`;
  $('gut').firstElementChild.style.transform = `translateY(${-s.scrollTop}px)`;
}
/* thin vertical lines, one for every four spaces of indent */
function guides(text) {
  const box = $('guides'), rows = text.split('\n'); if (rows.length > 3000) { box.replaceChildren(); return; }
  const deep = rows.map(l => l.trim() ? Math.ceil(l.match(/^[ \t]*/)[0].replace(/\t/g, '    ').length / 4) : -1);
  for (let i = 0; i < deep.length; i++) if (deep[i] < 0) {      /* an empty line joins its neighbours */
    let k = i; while (k < deep.length && deep[k] < 0) k++;
    const d = Math.min(i ? deep[i - 1] : 0, k < deep.length ? deep[k] : 0); while (i < k) deep[i++] = d;
  }
  const out = [];
  for (let d = 1; d <= Math.max(0, ...deep) && d < 12; d++)
    for (let i = 0; i < deep.length; i++) if (deep[i] >= d) {
      let k = i; while (k < deep.length && deep[k] >= d) k++;
      const b = document.createElement('b'); b.style.cssText = `left:${(d - 1) * 4}ch;top:calc(6px + var(--lh)*${rowOf(i)}em);height:calc(var(--lh)*${rowOf(k) - rowOf(i)}em)`; out.push(b); i = k;
    }
  box.replaceChildren(...out);
}
/* the line the cursor is on */
function caret() {
  const t = $('now'), on = !t.hidden; $('at').hidden = $('gutAt').hidden = !on; if (!on) return;
  const before = t.value.slice(0, t.selectionDirection === 'backward' ? t.selectionStart : t.selectionEnd).split('\n'), n = before.length;
  $('at').style.top = $('gutAt').style.top = `calc(6px + var(--lh)*${rowOf(n - 1)}em)`; $('gutAt').textContent = n;
  $('at').style.height = `calc(var(--lh)*${rowOf(n) - rowOf(n - 1)}em)`;
  $('pos').textContent = `Line ${n}, column ${before[n - 1].length + 1}`;
}
document.addEventListener('selectionchange', () => { if (document.activeElement === $('now')) caret(); });
/* draw text under the see-through editor or viewer */
function show(text) {
  const big = text.length > BIG;
  $('now').classList.toggle('plain', big); $('view').classList.toggle('plain', big);
  const pre = $('hl').querySelector('pre'), wrap = narrow.matches && !big, box = $('now').hidden ? $('view') : $('now');
  $('wall').classList.toggle('wrap', wrap);
  if (wrap) { pre.style.width = box.clientWidth + 'px'; paint(pre, text, file.name, true); measure(pre); }
  else { pre.style.width = ''; rowAt = null; paint(pre, big ? '' : text + '\n', file.name); }
  guides(big ? '' : text); gutter(text); caret(); scrolled();
  const lines = text.split('\n').length, bytes = enc.encode(text).length;
  $('size').textContent = `${lines.toLocaleString()} ${lines === 1 ? 'line' : 'lines'}, ${bytes.toLocaleString()} ${bytes === 1 ? 'byte' : 'bytes'}`;
}
const repaint = () => show($('now').value);

/* typing through insertText keeps the browser's own undo working */
function type(s) {
  const t = $('now');
  if (!document.execCommand('insertText', false, s)) { t.setRangeText(s, t.selectionStart, t.selectionEnd, 'end'); t.dispatchEvent(new Event('input')); }
}
let leave = false;                                     /* Escape, then Tab, leaves the editor */
function editorKeys(e) {
  const t = $('now');
  if (e.key === 'Escape') { leave = true; return; }
  if (e.key !== 'Tab') { leave = false; return; }
  if (leave || e.ctrlKey || e.altKey || e.metaKey) { leave = false; return; }
  e.preventDefault();
  const v = t.value, a = t.selectionStart, b = t.selectionEnd, from = v.lastIndexOf('\n', a - 1) + 1;
  if (a === b && !e.shiftKey) { type(' '.repeat(4 - (a - from) % 4)); return; }
  const end = b > a && v[b - 1] === '\n' ? b - 1 : b, to = v.indexOf('\n', end) < 0 ? v.length : v.indexOf('\n', end), old = v.slice(from, to);
  const now = old.split('\n').map(l => e.shiftKey ? l.replace(/^(\t| {1,4})/, '') : l && '    ' + l).join('\n');
  if (now === old) return;
  t.setSelectionRange(from, to); type(now);
  if (a === b) { const p = Math.max(from, a + now.length - old.length); t.setSelectionRange(p, p); } else t.setSelectionRange(from, from + now.length);
}
/* Enter keeps the indent, one step deeper after {. A lone } steps back. */
function editorInput(e) {
  if (e.isComposing || !e.cancelable) return;
  const t = $('now'), v = t.value, a = t.selectionStart, line = v.slice(v.lastIndexOf('\n', a - 1) + 1, a);
  if (e.inputType === 'insertLineBreak') {
    const pad = line.match(/^[ \t]*/)[0] + (/\{\s*$/.test(line) ? '    ' : '');
    if (pad) { e.preventDefault(); type('\n' + pad); }
  } else if (e.inputType === 'insertText' && e.data === '}' && a === t.selectionEnd && /^ {4,}$/.test(line)) {
    e.preventDefault(); t.setSelectionRange(a - 4, a); type('}');
  }
}
