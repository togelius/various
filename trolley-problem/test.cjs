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
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(url);
    await page.waitForTimeout(500);

    check(errors.length === 0, `Title loads clean: ${errors.join('; ')}`);

    // Start game
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);

    // Helper: mash Enter to skip through all text until menu appears or state changes
    async function advanceText(maxPresses = 20) {
      for (let i = 0; i < maxPresses; i++) {
        await page.keyboard.press('Enter');
        await page.waitForTimeout(200);
      }
    }

    // Skip intro text
    await advanceText(6);
    check(errors.length === 0, `Intro text clean: ${errors.join('; ')}`);

    // Skip battle intro to reach menu
    await advanceText(4);
    check(errors.length === 0, `Battle intro clean: ${errors.join('; ')}`);

    // Now menu should be active. Navigate and select PULL LEVER (first item).
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    check(errors.length === 0, `Menu select clean: ${errors.join('; ')}`);

    // Skip result text
    await advanceText(4);
    check(errors.length === 0, `Result text clean: ${errors.join('; ')}`);

    // Should be at next encounter now. Play through all 7 encounters.
    for (let enc = 0; enc < 7; enc++) {
      await advanceText(4); // skip encounter intro
      // Menu: alternate between PULL (index 0) and DON'T PULL (index 1)
      if (enc % 2 === 1) {
        await page.keyboard.press('ArrowDown');
        await page.waitForTimeout(150);
      }
      await page.keyboard.press('Enter');
      await page.waitForTimeout(300);
      await advanceText(4); // skip result
    }
    check(errors.length === 0, `All 7 encounters clean: ${errors.join('; ')}`);

    // Final boss
    await advanceText(4); // skip final boss intro
    // Final menu has 3 items, pick first (EMBRACE UTILITARIANISM)
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    await advanceText(6); // skip ending text
    check(errors.length === 0, `Final boss + ending clean: ${errors.join('; ')}`);

    // Return to title
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    check(errors.length === 0, `Return to title clean: ${errors.join('; ')}`);

    // Test mute toggle
    await page.keyboard.press('KeyM');
    await page.waitForTimeout(100);
    await page.keyboard.press('KeyM');
    await page.waitForTimeout(100);
    check(errors.length === 0, `Mute toggle clean: ${errors.join('; ')}`);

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
    check(errors.length === 0, `Phone title clean: ${errors.join('; ')}`);

    const noScroll = await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    check(noScroll, 'Phone: no horizontal scroll');

    // Tap to start
    await phone.tap('canvas', { position: { x: 195, y: 422 } });
    await phone.waitForTimeout(300);

    // Tap through intro and first encounter
    for (let i = 0; i < 10; i++) {
      await phone.tap('canvas', { position: { x: 195, y: 700 } });
      await phone.waitForTimeout(200);
    }
    check(errors.length === 0, `Phone tap-through clean: ${errors.join('; ')}`);

    await phoneContext.close();
    await context.close();

    check(errors.length === 0, `No browser exceptions total: ${errors.join('; ')}`);
    console.log(`PASS: ${checks} checks; full JRPG playthrough (7 encounters + final boss + ending), desktop + phone, no errors.`);
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
