/* The code editor: colors, line numbers, Tab and Enter. */
const WORDS = 'auto|break|case|char|const|continue|default|do|double|else|enum|extern|float|for|goto|if|int|long|register|return|short|signed|sizeof|static|struct|switch|typedef|union|unsigned|void|volatile|while|FILE|NULL|EOF|bool|true|false|size_t';
const TOKENS = new RegExp([
  '(\\/\\*[\\s\\S]*?(?:\\*\\/|$)|\\/\\/[^\\n]*)',                              /* c: comment */
  '("(?:\\\\.|[^"\\\\\\n])*"?|\'(?:\\\\.|[^\'\\\\\\n])*\'?)',                 /* s: string */
  '(^[ \\t]*#[ \\t]*\\w+(?:[ \\t]*<[^>\\n]*>)?)',                             /* p: #include */
  '\\b(' + WORDS + ')\\b', '\\b(0x[\\da-fA-F]+|\\d[\\w.]*)\\b', '\\b(\\w+)(?=\\s*\\()'
].join('|'), 'gm'), KINDS = 'cspknf';
const BIG = 60000;                                     /* past this, no colors */

/* put text into an element, colored if it is C */
function paint(el, text, name) {
  if (text.length > BIG || !/\.(c|h|cc|cpp|hpp|ino)$/i.test(name)) { el.textContent = text; return; }
  const out = document.createDocumentFragment(); let at = 0;
  for (const m of text.matchAll(TOKENS)) {
    const k = m.slice(1).findIndex(x => x !== undefined), e = document.createElement('i');
    if (m.index > at) out.append(text.slice(at, m.index));
    e.className = KINDS[k]; e.textContent = m[0]; out.append(e); at = m.index + m[0].length;
  }
  out.append(text.slice(at)); el.replaceChildren(out);
}
let gutN = 0;
function gutter(text) {
  let n = 1; for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) n++;
  if (n === gutN) return; gutN = n;
  $('gut').firstElementChild.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n');
  $('body').style.setProperty('--digits', Math.max(2, String(n).length));
}
function scrolled() {
  const s = $('now').hidden ? $('view') : $('now');
  $('hl').firstElementChild.style.transform = `translate(${-s.scrollLeft}px,${-s.scrollTop}px)`;
  $('gut').firstElementChild.style.transform = `translateY(${-s.scrollTop}px)`;
}
function repaint() {
  const t = $('now').value, big = t.length > BIG;
  $('now').classList.toggle('plain', big);
  paint($('hl').firstElementChild, big ? '' : t + '\n', file.name); gutter(t); scrolled();
}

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
