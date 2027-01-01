// The drag-wiring sims (controller-wiring, function-block-editor) are
// pointer-only: a finger can't both drag a block/device and pan the canvas.
// Each hides its live workspace and shows a .desktop-only-sim tips panel
// below 1000px OR on any touch-primary device. Chromium's isMobile+hasTouch
// emulation makes the (hover: none) / (pointer: coarse) half of that gate
// match — see touch-floor.spec.js — so we can pin both halves here.

const { test, expect } = require('@playwright/test');

// `live` is every part the gate hides: all of them are held hidden. `shown`
// is the part whose presence says the sim itself is on screen.
const PAGES = [
    { name: 'controller wiring',      url: '/simulators/controller-wiring.html',      live: '.cw-live',  parts: 7, shown: '#cw-canvas' },
    { name: 'function-block editor',  url: '/simulators/function-block-editor.html',  live: '.fbe-live', parts: 1, shown: '.fbe-live' },
];

async function expectLiveHidden(page, p) {
    await expect(page.locator(p.live), 'sanity: the live parts are in the page').toHaveCount(p.parts);
    await expect(page.locator(p.live + ':visible'), 'live parts on screen').toHaveCount(0);
    await expect(page.locator('.desktop-only-sim')).toBeVisible();
}

test.describe('desktop pointer (default 1280-wide viewport)', () => {
    for (const p of PAGES) {
        test(`${p.name}: live sim shown, tips panel hidden`, async ({ page }) => {
            await page.goto(p.url);
            await expect(page.locator(p.shown)).toBeVisible();
            await expect(page.locator('.desktop-only-sim')).toBeHidden();
        });
    }
});

test.describe('touch tablet, wide (hover:none, 1280×800)', () => {
    // The width is comfortably above 1000px, so the ONLY thing that can hide
    // the sim here is the touch-pointer half of the gate.
    test.use({ isMobile: true, hasTouch: true, viewport: { width: 1280, height: 800 } });
    for (const p of PAGES) {
        test(`${p.name}: live sim hidden for touch even when wide`, async ({ page }) => {
            await page.goto(p.url);
            await expectLiveHidden(page, p);
        });
    }
});

test.describe('phone (412×883)', () => {
    test.use({ isMobile: true, hasTouch: true, viewport: { width: 412, height: 883 } });
    for (const p of PAGES) {
        test(`${p.name}: live sim hidden, tips panel shown`, async ({ page }) => {
            await page.goto(p.url);
            await expectLiveHidden(page, p);
        });
    }
});
