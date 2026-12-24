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
  // restore over unsaved edits
  await back(p);
  await p.click('#now'); await p.keyboard.press('Control+End'); await p.keyboard.type('\nunsaved line');
  await p.click('#bPrev'); await p.click('#bPrev'); await wait(900);
  await p.click('#bMain'); await wait(900); await shot(p, 'phone-restore');
  console.log('INFO after restore', JSON.stringify(await state(p)), JSON.stringify(await p.evaluate(() => file.text.slice(-40))));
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
  await p.click('#bCipher'); await wait(600); await shot(p, 'land-cipher');
  check(p.errors.length === 0, 'land: no errors');
  await p.context().close();
}
/* ---------- laptop ---------- */
{
  const p = await open(b, srv.url, LAPTOP, 'laptop');
  await wait(2500);
  await p.click('#reel button:nth-child(3)'); await wait(900); await shot(p, 'laptop-slide2');
  await p.click('#bDiff'); await wait(600); await shot(p, 'laptop-compare');
  await p.click('#bCipher'); await wait(600); await p.click('#cPlay'); await wait(1500); await shot(p, 'laptop-cipher');
  await p.keyboard.press('Escape'); await p.click('#bFiles'); await wait(600); await shot(p, 'laptop-files');
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }).catch(() => null), p.click('#bZip')]);
  if (dl) { const fs = await import('node:fs'); const path = await dl.path(); const z = fs.readFileSync(path); console.log('ZIP ' + z.toString('base64')); }
  check(!!dl, 'laptop: zip downloads');
  check(p.errors.length === 0, 'laptop: no errors');
  await p.context().close();
}
await b.close();
srv.stop();
done();
