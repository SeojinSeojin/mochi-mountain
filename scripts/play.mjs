/** Real-input route for Mochi Mountain: aim and drop with real mouse clicks / touch drags and keys. */
const st = (page) => page.evaluate(() => window.__game.state());
async function waitDrop(page) { await page.waitForFunction(() => window.__game.state().canDrop || window.__game.state().ended, null, { timeout: 10000 }); }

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
  check('day starts with an empty tray and 110 mochi', s.count === 0 && s.left === 110);
  await shot('02-start');

  if (!mobile) {
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('Space');
    await page.waitForTimeout(100);
    s = await st(page);
    check('keyboard aims and drops', s.used === 1 && s.aim < 170);
  }
  // careful play with real input until several batches have cleared
  let drops = 0;
  while (drops < 40) {
    s = await st(page);
    if (s.cleared >= 9 && drops >= 18) break;
    const px = await page.evaluate(() => window.__game.suggest());
    const before = s.used;
    await dropAt(page, px, mobile);
    await page.waitForTimeout(250);
    if ((await st(page)).used !== before + 1) { check('each drop releases exactly one mochi', false, `${before}`); break; }
    drops++;
    if (drops === 8) await shot('03-pile');
  }
  await page.waitForTimeout(1500);
  s = await st(page);
  check('same-flavour batches cleared and scored', s.cleared >= 3 && s.score > 0, `cleared=${s.cleared} score=${s.score}`);
  check('careful play stays alive', !s.ended);
  await shot('04-scoring');

  // now pile mismatched mochi on the highest spot until the mountain spills over the fill line
  let n = 0, sawDanger = false;
  while (!(await st(page)).ended && n < 90) {
    await waitDrop(page);
    await dropAt(page, await page.evaluate(() => window.__game.worst()), mobile);
    n++;
    const d = (await st(page)).danger;
    if (d > 0.2 && !sawDanger) { sawDanger = true; await shot('05-danger'); }
  }
  await page.waitForFunction(() => window.__game.state().ended, null, { timeout: 15000 }).catch(() => {});
  s = await st(page);
  check('overflow ends the day after the grace warning', s.ended && s.endReason === 'overflow' && sawDanger, `reason=${s.endReason} danger=${sawDanger}`);
  await page.waitForSelector('#btn-retry', { timeout: 6000 });
  await page.waitForTimeout(500);
  await shot('06-result');
  check('result shows the score', Number(await page.textContent('#final-score')) === s.score);
  const best = await page.evaluate(() => JSON.parse(localStorage.getItem('mochi-mountain:best') || '0'));
  check('best stored locally', best >= s.score && best > 0, `best=${best}`);
  await page.click('#btn-retry');
  await page.waitForTimeout(300);
  s = await st(page);
  check('same mochi restarts the seed with an empty tray', s.seed === 4242 && s.used === 0 && s.count === 0 && !s.ended);
  await dropAt(page, 170, mobile);
  await page.waitForTimeout(400);
  check('play continues after retry', (await st(page)).used === 1);
  await page.click('#btn-restart');
  await page.waitForTimeout(200);
  check('restart resets the tray', (await st(page)).count === 0);
}
