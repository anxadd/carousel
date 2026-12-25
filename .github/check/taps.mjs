// Tap sweep for Carousel: on a phone (and phone sideways), every control is tapped once
// with real touch, and nothing else than what the control is for may happen.
import { open, shot, check, PHONE, PHONE_LANDSCAPE } from './harness.mjs';
import { tapSweep, keyboardCheck, freshReset } from './tapsweep.mjs';
import { setTimeout as wait } from 'node:timers/promises';

const ready = async (p) => { await p.waitForFunction(() => typeof file !== 'undefined' && file && file.slides && document.getElementById('now')); await wait(900); };
// On purpose: a text field you tap gets the keyboard; the file name box opens for typing when you tap the name
const allow = (c, type, what) => {
  if (type === 'focus' && /#(rename|fNote|key|now)/.test(what) && /rename|note|name|\.c|New|Note|key|Password/i.test(c.label + what)) return 'tapping a name or note opens it for typing';
  if (type === 'flash' && /#view/.test(what) && /Older|Newer/.test(c.label)) return 'the tray turns with the lamp off, then the slide is drawn again';
  return null;
};

export default async function taps(b, url) {
  for (const [vp, tag] of [[PHONE, 'taps phone'], [PHONE_LANDSCAPE, 'taps sideways']]) {
    const p = await open(b, url, vp, tag);
    const reset = await freshReset(p, url, ready, { dbs: ['carousel'], keep: ['carousel-sound'] });
    await tapSweep(p, tag, { reset, allow, depth: 2 });
    await keyboardCheck(p, tag + ' keyboard', { reset });
    // the file list has the name and note fields
    await keyboardCheck(p, tag + ' keyboard files', { reset: async (q) => { await reset(q); await q.tap('#bFiles'); await wait(600); } });
    await shot(p, tag.replace(' ', '-'));
    check(p.errors.length === 0, `${tag}: no errors ${p.errors.slice(0, 2).join(' | ')}`);
    await p.context().close();
  }
}
