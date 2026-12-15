/** Real-input route for Mochi Mountain: aim and drop with real mouse clicks / touch drags and keys. */
const st = (page) => page.evaluate(() => window.__game.state());
async function waitDrop(page) { await page.waitForFunction(() => window.__game.state().canDrop || window.__game.state().ended || window.__game.state().left === 0, null, { timeout: 10000 }); }

async function dropAt(page, px, mobile) {
  await waitDrop(page);
  const pt = await page.evaluate((x) => window.__game.pxToScreen(x), px);
  if (mobile) {
    const cdp = await page.context().newCDPSession(page);
    const tp = (x, y) => [{ x, y, id: 1 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: tp(pt.x - 30, pt.y) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: tp(pt.x, pt.y) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
  } else await page.mouse.click(pt.x, pt.y);
  await page.waitForTimeout(30);
}

export async function play({ page, base, shot, check, mobile }) {
  await page.goto(base + '?test&seed=4242');
  await page.waitForSelector('#play');
  await page.waitForTimeout(900);
  await shot('01-intro');
  await page.click('#play');
  let s = await st(page);
  check('day starts with an empty tray and 70 mochi', s.count === 0 && s.left === 70);
  await shot('02-start');

  if (!mobile) {
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('Space');
    await page.waitForTimeout(100);
    s = await st(page);
    check('keyboard aims and drops', s.used === 1 && s.aim < 170);
  }
  // a careful full day with real input: it must end on its own once every mochi is served
  let drops = 0, sawClear = false;
  while (!(await st(page)).ended && drops < 75) {
    s = await st(page);
    if (s.left === 0) break;
    const px = await page.evaluate(() => window.__game.suggest());
    const before = s.used;
    await dropAt(page, px, mobile);
    await page.waitForTimeout(120);
    const after = await st(page);
    if (after.used !== before + 1 && !after.ended) { check('each drop releases exactly one mochi', false, `${before}`); break; }
    drops++;
    if (after.cleared >= 3) sawClear = true;
    if (drops === 8) await shot('03-pile');
    if (drops === 30) await shot('04-scoring');
  }
  check('same-flavour batches cleared and scored', sawClear && (await st(page)).score > 0);
  await page.waitForFunction(() => window.__game.state().ended, null, { timeout: 15000 }).catch(() => {});
  s = await st(page);
  check('a full day ends by itself when every mochi is served', s.ended && (s.endReason === 'done' || s.endReason === 'overflow'), `reason=${s.endReason} left=${s.left}`);
  await page.waitForSelector('#btn-retry', { timeout: 6000 });
  await page.waitForTimeout(500);
  await shot('05-day-done');
  check('result shows the score', Number(await page.textContent('#final-score')) === s.score);
  const best = await page.evaluate(() => JSON.parse(localStorage.getItem('mochi-mountain:best') || '0'));
  check('best stored locally', best >= s.score && best > 0, `best=${best}`);

  // retry, then pile mismatched mochi on the highest spot until it spills over the fill line
  await page.click('#btn-retry');
  await page.waitForTimeout(300);
  s = await st(page);
  check('same mochi restarts the seed with an empty tray', s.seed === 4242 && s.used === 0 && s.count === 0 && !s.ended);
  let n = 0, sawDanger = false, attempts = 0;
  for (; attempts < 3; attempts++) {
    if (attempts > 0) { await page.click('#btn-again'); await page.waitForTimeout(300); }
    n = 0;
    while (!(await st(page)).ended && (await st(page)).left > 0 && n < 75) {
      await waitDrop(page);
      if ((await st(page)).ended) break;
      await dropAt(page, await page.evaluate(() => window.__game.worst()), mobile);
      n++;
      const d = (await st(page)).danger;
      if (d > 0.2 && !sawDanger) { sawDanger = true; await shot('06-danger'); }
    }
    await page.waitForFunction(() => window.__game.state().ended, null, { timeout: 15000 }).catch(() => {});
    if ((await st(page)).endReason === 'overflow') break;
    await page.waitForSelector('#btn-again', { timeout: 6000 });
  }
  s = await st(page);
  check('messy play spills over and ends the day after the warning', s.ended && s.endReason === 'overflow' && sawDanger, `reason=${s.endReason} danger=${sawDanger} drops=${n} attempt=${attempts + 1}`);
  await page.waitForSelector('#btn-retry', { timeout: 6000 });
  await page.waitForTimeout(500);
  await shot('07-overflow');
  await page.click('#btn-again');
  await page.waitForTimeout(300);
  check('new batch starts fresh', (await st(page)).used === 0 && !(await st(page)).ended);
  await page.click('#btn-restart');
  await page.waitForTimeout(200);
  check('restart resets the tray', (await st(page)).count === 0);
}
