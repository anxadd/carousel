// Browser check for this app. Edit freely; harness.mjs has the helpers.
import { serve, browser, open, shot, check, done, PHONE, LAPTOP } from './harness.mjs';
import { setTimeout as wait } from 'node:timers/promises';

const srv = await serve('.');
const b = await browser();
for (const [vp, name] of [[PHONE, 'phone'], [LAPTOP, 'laptop']]) {
  const page = await open(b, srv.url, vp, name);
  await wait(3000);
  await shot(page, `${name}-start`);
  check(page.errors.length === 0, `${name}: no errors on load`);
  await page.context().close();
}
await b.close();
srv.stop();
done();
