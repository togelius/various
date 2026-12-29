'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const errors = [];
let checks = 0;
function check(condition, message) { assert.ok(condition, message); checks++; }

(async () => {
  const server = http.createServer((request, response) => {
    if (request.url.split('?')[0] !== '/') { response.writeHead(404); response.end(); return; }
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end(fs.readFileSync(path.join(__dirname, 'index.html')));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}/`;

  let browser;
  try {
    browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });

    // ---------- Desktop ----------
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(url);
    await page.waitForTimeout(500);

    check(errors.length === 0, `Menu loads clean: ${errors.join('; ')}`);

    // Start game
    await page.keyboard.press('Space');
    await page.waitForTimeout(300);
    check(errors.length === 0, `Game starts clean: ${errors.join('; ')}`);

    // Helper: play one scenario. side = 'left' (don't pull) or 'right' (pull)
    async function playScenario(side) {
      // Wait until we're in scenario state (trolley stopped approaching)
      await page.waitForTimeout(500);
      const key = side === 'left' ? 'ArrowLeft' : 'ArrowRight';
      await page.keyboard.down(key);
      await page.waitForTimeout(400); // hold > 0.3s threshold
      await page.keyboard.up(key);
      // Wait for outcome (2.5s) + transition to next scenario
      await page.waitForTimeout(3000);
    }

    // Play all 7 scenarios: alternating pull/no-pull
    for (let i = 0; i < 7; i++) {
      await playScenario(i % 2 === 0 ? 'right' : 'left');
    }

    // Should be at receipt now, then checkout
    await page.waitForTimeout(2000); // receipt printing
    await page.screenshot({ path: '/tmp/trolley-receipt.png' });
    await page.waitForTimeout(2500); // transition to checkout
    await page.screenshot({ path: '/tmp/trolley-checkout.png' });
    check(errors.length === 0, `Full playthrough clean: ${errors.join('; ')}`);

    // Tap to return to menu
    await page.mouse.click(640, 450);
    await page.waitForTimeout(500);
    check(errors.length === 0, `Return to menu clean: ${errors.join('; ')}`);

    // ---------- Test pause ----------
    await page.keyboard.press('Space');
    await page.waitForTimeout(300);
    await page.keyboard.press('KeyP');
    await page.waitForTimeout(200);
    await page.keyboard.press('KeyP');
    await page.waitForTimeout(200);
    check(errors.length === 0, `Pause/unpause clean: ${errors.join('; ')}`);

    // ---------- Test mute ----------
    await page.keyboard.press('KeyM');
    await page.waitForTimeout(100);
    await page.keyboard.press('KeyM');
    await page.waitForTimeout(100);
    check(errors.length === 0, `Mute/unmute clean: ${errors.join('; ')}`);

    // ---------- Test pointer input ----------
    await page.waitForTimeout(500);
    await page.mouse.move(200, 700);
    await page.mouse.down();
    await page.waitForTimeout(400);
    await page.mouse.up();
    await page.waitForTimeout(3000);
    check(errors.length === 0, `Pointer left hold clean: ${errors.join('; ')}`);

    await page.waitForTimeout(500);
    await page.mouse.move(1000, 700);
    await page.mouse.down();
    await page.waitForTimeout(400);
    await page.mouse.up();
    await page.waitForTimeout(3000);
    check(errors.length === 0, `Pointer right hold clean: ${errors.join('; ')}`);

    await context.close();

    // ---------- Phone ----------
    const phoneContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
    });
    const phone = await phoneContext.newPage();
    phone.on('pageerror', e => errors.push(e.message));
    await phone.goto(url);
    await phone.waitForTimeout(500);
    check(errors.length === 0, `Phone menu loads clean: ${errors.join('; ')}`);

    const noScroll = await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    check(noScroll, 'Phone layout has no horizontal scroll');

    await phone.tap('canvas', { position: { x: 195, y: 422 } });
    await phone.waitForTimeout(500);

    const cdp = await phoneContext.newCDPSession(phone);

    async function phonePlayScenario(x) {
      await phone.waitForTimeout(500);
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x, y: 700 }],
      });
      await phone.waitForTimeout(400);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await phone.waitForTimeout(3000);
    }

    for (let i = 0; i < 7; i++) {
      await phonePlayScenario(i % 2 === 0 ? 300 : 80);
    }

    await phone.waitForTimeout(4500); // receipt + checkout
    check(errors.length === 0, `Phone full playthrough clean: ${errors.join('; ')}`);

    await phoneContext.close();

    check(errors.length === 0, `No browser exceptions total: ${errors.join('; ')}`);
    console.log(`PASS: ${checks} checks; desktop + phone full playthrough, pause, mute, pointer, touch, no errors.`);
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
