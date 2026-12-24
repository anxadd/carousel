// Browser check for Carousel. Edit freely; harness.mjs has the helpers.
import { serve, browser, open, shot, check, done, PHONE, LAPTOP, PHONE_LANDSCAPE } from './harness.mjs';
import { setTimeout as wait } from 'node:timers/promises';

const srv = await serve('.');
const b = await browser();
const T = (p, id) => p.$eval('#' + id, e => e.textContent.trim());
const back = async p => { try { await p.goBack({ timeout: 2500, waitUntil: 'commit' }); } catch (e) {} await wait(700); };
const state = p => p.evaluate(() => ({ cur, mode, hash: location.hash, len: history.length }));

/* ---------- phone ---------- */
{
  const p = await open(b, srv.url, PHONE, 'phone');
  await wait(2500);
  check(p.errors.length === 0, 'phone: no errors on load');
  // editor can show long lines
  const wide = await p.$eval('#now', e => ({ sw: e.scrollWidth, cw: e.clientWidth }));
  console.log('INFO editor widths', JSON.stringify(wide));
  // type a line at the end
  await p.click('#now'); await p.keyboard.press('Control+End'); await p.keyboard.type('// a comment that is quite long, longer than the phone screen is wide');
  await wait(300); await shot(p, 'phone-typed');
  const fit = await p.evaluate(() => { const t = $('now'), pre = $('hl').querySelector('pre'); return { sw: t.scrollWidth, cw: t.clientWidth, th: t.scrollHeight - 16, ph: pre.offsetHeight - 40, gut: $('gut').querySelector('pre').offsetHeight - 40 }; });
  console.log('INFO wrap', JSON.stringify(fit));
  check(fit.sw <= fit.cw + 1, 'phone: long lines wrap, no sideways scrolling');
  check(Math.abs(fit.th - fit.ph) <= 2, 'phone: colored text and line numbers line up with the wrapped text');
  check(/Modified/.test(await T(p, 'stat')), 'phone: typing shows Modified');
  await p.click('#bMain'); await wait(900);
  check(/slide 4/.test(await T(p, 'toast')), 'phone: snap makes slide 4');
  await p.click('#bPrev'); await wait(600); await p.click('#bPrev'); await wait(900);
  console.log('INFO after 2 older', JSON.stringify(await state(p)), await T(p, 'where'));
  await shot(p, 'phone-slide3');
  await back(p);
  let s = await state(p); console.log('INFO after back', JSON.stringify(s));
  check(s.cur === 0, 'phone: back from a slide returns to Now');
  await p.click('#bDiff'); await wait(600); await shot(p, 'phone-compare');
  await back(p); s = await state(p); check(s.mode === 'tray', 'phone: back closes compare');
  await p.click('#bCipher'); await wait(600);
  await p.click('#cNext'); await p.click('#cNext'); await wait(500); await shot(p, 'phone-cipher');
  await p.click('#cPlay'); await wait(1800); await shot(p, 'phone-cipher-play');
  await back(p); s = await state(p); check(s.mode === 'tray', 'phone: back closes cipher');
  await p.click('#bFiles'); await wait(600); await shot(p, 'phone-files');
  await back(p); s = await state(p); check(s.mode === 'tray', 'phone: back closes files');
  // wrong password
  await p.fill('#key', 'nope'); await p.click('#bPrev'); await wait(900);
  await shot(p, 'phone-wrongpw');
  check(await p.$eval('#bMain', e => e.disabled), 'phone: restore off with wrong password');
  check(await p.$eval('#led', e => e.className) === 'no', 'phone: red lamp for wrong password');
  await p.fill('#key', 'demo'); await wait(300);
  // restore over unsaved edits asks first
  await back(p);
  await p.click('#now'); await p.keyboard.press('Control+End'); await p.keyboard.type('\nunsaved line');
  await p.click('#bPrev'); await p.click('#bPrev'); await wait(900);
  await p.click('#bMain'); await wait(500); await shot(p, 'phone-restore-ask');
  check(await p.isVisible('#ask'), 'phone: restore over unsaved changes asks first');
  await back(p);
  s = await state(p); check(!(await p.isVisible('#ask')) && s.cur === 3, 'phone: back closes the question and stays on the slide');
  await p.click('#bMain'); await wait(400);
  const before = await p.evaluate(() => file.slides.length);
  await p.click('#askB button.main'); await wait(1200);
  const after = await p.evaluate(() => ({ n: file.slides.length, last: toText(decrypt(file.slides.at(-1).data, 'demo').slice(22)), text: file.text, s3: toText(decrypt(file.slides[2].data, 'demo').slice(22)) }));
  check(after.n === before + 1 && /unsaved line/.test(after.last), 'phone: "Snap my changes first" keeps the changes in a new slide');
  check(after.text === after.s3, 'phone: then slide 3 is restored');
  await shot(p, 'phone-restored');
  s = await state(p); console.log('INFO after restore', JSON.stringify(s));
  // restoring when nothing would be lost does not ask
  await p.click('#bPrev'); await p.click('#bPrev'); await wait(900); await p.click('#bMain'); await wait(600);
  check(!(await p.isVisible('#ask')), 'phone: no question when the changes are already in a slide');
  // rename, delete and undo
  await p.click('#bFiles'); await wait(500);
  await p.click('#list li.at .t >> nth=0'); await p.fill('#rename', 'my hello.c'); await p.keyboard.press('Enter'); await wait(300);
  check(await p.evaluate(() => file.name) === 'my_hello.c', 'phone: rename works and spaces become _ like mini_git.c needs');
  await p.click('#list li.at .t >> nth=1'); await wait(400);
  check(await p.evaluate(() => files.length === 1 && file.name === 'untitled.c'), 'phone: delete takes the file away');
  await p.click('#toast button'); await wait(400);
  check(await p.evaluate(() => file.name === 'my_hello.c' && file.slides.length >= 5), 'phone: undo brings it back with its slides');
  await back(p);
  // new empty file
  await p.click('#bFiles'); await wait(400); await p.click('#bNew'); await wait(300); await p.keyboard.type('empty.c'); await p.keyboard.press('Enter'); await wait(800);
  await shot(p, 'phone-empty');
  await p.click('#bDiff'); await wait(500); await shot(p, 'phone-empty-compare'); await back(p);
  await p.click('#bCipher'); await wait(500); await shot(p, 'phone-empty-cipher'); await back(p);
  console.log('INFO final', JSON.stringify(await state(p)));
  check(p.errors.length === 0, 'phone: no errors');
  await p.context().close();
}
/* ---------- landscape ---------- */
{
  const p = await open(b, srv.url, PHONE_LANDSCAPE, 'land');
  await wait(2500); await shot(p, 'land-start');
  await p.click('#bPrev'); await wait(800); await shot(p, 'land-slide');
  const fits = await p.$eval('#bMain span', e => e.scrollWidth <= e.parentElement.clientWidth + 1);
  check(fits, 'land: the Restore label fits its button');
  await p.click('#bCipher'); await wait(800); await shot(p, 'land-cipher');
  const lay = await p.evaluate(() => { const r = id => $(id).getBoundingClientRect(); return { strip: r('strip').bottom, math: r('math').top, dial: r('dial').right, mathL: r('math').left, step: r('cPlay').bottom, stripT: r('strip').top }; });
  console.log('INFO land cipher', JSON.stringify(lay));
  check(lay.strip <= lay.math + 1 && lay.dial <= lay.mathL + 1 && lay.step <= lay.stripT + 1, 'land: cipher parts do not overlap');
  check(p.errors.length === 0, 'land: no errors');
  await p.context().close();
}
/* ---------- laptop ---------- */
{
  const p = await open(b, srv.url, LAPTOP, 'laptop');
  await wait(2500);
  await p.click('#reel button:nth-child(3)'); await wait(900); await shot(p, 'laptop-slide2');
  await p.click('#bDiff'); await wait(1500); await shot(p, 'laptop-compare');
  console.log('INFO diff', JSON.stringify(await p.evaluate(() => { const d = $('diff'), c = getComputedStyle(d); return { kids: d.children.length, h: d.offsetHeight, w: d.offsetWidth, op: c.opacity, vis: c.visibility, top: d.scrollTop, hidden: d.hidden, wallop: getComputedStyle($('wall')).opacity, dark: $('wall').className }; })));
  check(await p.evaluate(() => $('diff').querySelectorAll('.add,.del').length > 0), 'laptop: compare shows changed lines');
  await p.click('#bCipher'); await wait(600); await p.click('#cPlay'); await wait(1500); await shot(p, 'laptop-cipher');
  await p.keyboard.press('Escape'); await wait(300);
  await p.click('#reel button:first-child'); await wait(600);
  await p.click('#now'); await p.keyboard.type('// snapped with the keyboard\n');
  const n0 = await p.evaluate(() => file.slides.length); await p.keyboard.press('Control+s'); await wait(900);
  check(await p.evaluate(() => file.slides.length) === n0 + 1, 'laptop: Ctrl+S snaps');
  await p.click('#now'); await p.keyboard.type('// not snapped\n'); await wait(200);
  await p.click('#reel button:last-child'); await wait(900); await p.click('#bMain'); await wait(600);
  await shot(p, 'laptop-ask');
  await p.keyboard.press('Escape'); await wait(800);
  const st2 = await state(p);
  check(!(await p.isVisible('#ask')) && st2.cur === 1 && st2.hash === '#slide', 'laptop: Escape closes the question and its history step');
  check(await p.evaluate(() => /not snapped/.test(file.text)), 'laptop: closing the question keeps the edits');
  await p.click('#reel button:first-child'); await wait(600);
  await p.click('#bFiles'); await wait(600); await shot(p, 'laptop-files');
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }).catch(() => null), p.click('#bZip')]);
  if (dl) { const fs = await import('node:fs'); const path = await dl.path(); const z = fs.readFileSync(path); console.log('ZIP ' + z.toString('base64')); }
  check(!!dl, 'laptop: zip downloads');
  check(p.errors.length === 0, 'laptop: no errors');
  await p.context().close();
}
/* ---------- files in and out, and a real folder (the browser's private one stands in for a folder on disk) ---------- */
{
  const p = await open(b, srv.url, LAPTOP, 'disk');
  await wait(2000);
  // backup out and back in
  const [bk] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }).catch(() => null), p.evaluate(() => saveBackup())]);
  const fs = await import('node:fs');
  const bkPath = bk && await bk.path();
  check(!!bkPath, 'disk: backup downloads');
  await p.click('#bFiles'); await wait(400);
  if (bkPath) { await p.setInputFiles('#fLoad', bkPath); await wait(600); }
  check(await p.evaluate(() => files.length === 2 && files[1].slides.length === 3 && files[1].slides[0].note === 'First version'), 'disk: loading the backup adds the file with its slides and notes');
  // add a Windows text file and a binary file
  await p.setInputFiles('#fAdd', [{ name: 'win.c', mimeType: 'text/plain', buffer: Buffer.from('int a;\r\nint b;\r\n') }, { name: 'pic.bin', mimeType: 'application/octet-stream', buffer: Buffer.from([0, 1, 2, 255]) }]);
  await wait(800);
  check(/Skipped 1/.test(await T(p, 'toast')), 'disk: a binary file is skipped with a message');
  await p.click('#bMain'); await wait(800);
  check(await p.evaluate(() => { const d = decrypt(file.slides[0].data, 'demo').slice(22); return file.name === 'win.c' && d.length === 16 && d[6] === 13; }), 'disk: a Windows file keeps its \\r\\n bytes in the slide');
  // a folder like the one mini_git.c uses
  const res = await p.evaluate(async () => {
    const root = await navigator.storage.getDirectory(), d = await root.getDirectoryHandle('proj', { create: true }), sd = await d.getDirectoryHandle('snapshots', { create: true });
    const w = async (where, name, data) => { const h = await where.getFileHandle(name, { create: true }), x = await h.createWritable(); await x.write(data); await x.close(); };
    const te = new TextEncoder();
    await w(d, 'hello.c', te.encode('int main() { return 0; }\n'));
    await w(sd, '1_hello.c', encrypt(te.encode('int main() { }\n'), 'pw'));
    await openFolder(d); $('key').value = 'pw'; draw();
    const out = { name: file.name, slides: file.slides.length, stat: $('stat').textContent };
    await snap(); await new Promise(r => setTimeout(r, 600));
    out.afterSnap = file.slides.length; out.disk2 = !!(await sd.getFileHandle('2_hello.c').catch(() => null));
    await w(sd, '3_hello.c', encrypt(te.encode('from the terminal\n'), 'pw'));      /* the C program snaps */
    await new Promise(r => setTimeout(r, 2500)); out.seen = file.slides.length; out.toast = $('toast').textContent;
    await w(sd, '4_hello.c', encrypt(te.encode('terminal again\n'), 'pw'));        /* and snaps again just before Snap is pressed */
    await writeSlide(file, encrypt(te.encode('from the app\n'), 'pw'));
    const r4 = toText(decrypt(new Uint8Array(await (await (await sd.getFileHandle('4_hello.c')).getFile()).arrayBuffer()), 'pw').slice(22));
    const h5 = await sd.getFileHandle('5_hello.c').catch(() => null);
    out.kept4 = r4 === 'terminal again\n'; out.wrote5 = !!h5;
    $('now').value = 'edited in the app\n'; $('now').dispatchEvent(new Event('input')); await new Promise(r => setTimeout(r, 1500));
    out.disk = await (await (await d.getFileHandle('hello.c')).getFile()).text();
    return out;
  });
  console.log('INFO folder', JSON.stringify(res));
  check(res.slides === 1 && /Modified/.test(res.stat), 'disk: opening a folder reads its snapshots');
  check(res.afterSnap === 2 && res.disk2, 'disk: Snap writes snapshots/2_hello.c');
  check(res.seen === 3 && /outside/.test(res.toast), 'disk: a snap made by the C program shows up by itself');
  check(res.kept4 && res.wrote5, 'disk: a snap never writes over one the C program just made');
  check(res.disk === 'edited in the app\n', 'disk: edits are written to the file');
  await shot(p, 'disk-folder');
  check(p.errors.length === 0, 'disk: no errors');
  await p.context().close();
}
/* ---------- tap sweep: every control tapped once on a phone, nothing else may happen ---------- */
await (await import('./taps.mjs')).default(b, srv.url);
await b.close();
srv.stop();
done();
