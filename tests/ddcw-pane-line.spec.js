'use strict';
// The DDC Workbench's pane line, on both unit pages: the tabs, the Unit and
// Program pickers and the Fullscreen key.
//
// The sheet (assets/frame/sims.css) draws the pickers beside the tabs where
// the line has room and on a row above them where it has not, and
// scripts/frame-sim.js seats the parts in the document to match. These tests
// hold what a visitor gets from that:
//   - Tab visits the controls in the order they are drawn, in both layouts,
//     after a resize and after the tree is opened or folded;
//   - the control that has focus keeps it when the layout changes;
//   - paper is laid out from the paper's width, not from the window's.
// The phone's layout (620 px and below) is not covered here.
//
// Last, the view strip's facts: re-read on a timer, and not while the tab is
// hidden.

const { test, expect } = require('@playwright/test');

const PAGES = [
    ['AHU', '/simulators/ddc-workbench.html'],
    ['FCU', '/simulators/ddc-workbench-fcu.html'],
];

const WIDE = ['Unit tab', 'Wiresheet tab', 'FCU', 'AHU', 'Program', 'Fullscreen'];
const STACKED = ['FCU', 'AHU', 'Program', 'Unit tab', 'Wiresheet tab', 'Fullscreen'];

// Give the line's six controls plain names, so an order reads as a list.
async function open(page, url, width, height) {
    await page.setViewportSize({ width, height });
    await page.goto(url);
    await page.evaluate(() => {
        const line = document.querySelector('.wk-paneline');
        const name = (sel, text) => { line.querySelector(sel).dataset.t = text; };
        name('.tab-btn[data-tab="unit"]', 'Unit tab');
        name('.tab-btn[data-tab="wiresheet"]', 'Wiresheet tab');
        name('.ddcw-unit-link[href*="fcu"]', 'FCU');
        name('.ddcw-unit-link:not([href*="fcu"])', 'AHU');
        name('#ddcw-program', 'Program');
        name('.tool-card-fullscreen-btn', 'Fullscreen');
    });
}

// The controls as drawn: row by row, left to right. Controls on one row have
// different heights and tops, so a row is told by its vertical centre.
const drawn = (page) => page.evaluate(() => {
    const boxes = [...document.querySelectorAll('.wk-paneline :is(a, button, select)')]
        .map((el) => ({ name: el.dataset.t || el.outerHTML, r: el.getBoundingClientRect() }))
        .filter((o) => o.r.width > 0)
        .sort((a, b) => (a.r.top + a.r.bottom) - (b.r.top + b.r.bottom));
    const rows = [];
    boxes.forEach((o) => {
        const mid = (o.r.top + o.r.bottom) / 2;
        const row = rows.find((q) => mid > q[0].r.top && mid < q[0].r.bottom);
        if (row) row.push(o); else rows.push([o]);
    });
    return rows.flatMap((row) => row.sort((a, b) => a.r.left - b.r.left).map((o) => o.name));
});

// Walk into the line with the Tab key and through it to the far side.
async function tabbed(page) {
    await page.evaluate(() => document.querySelector('.wk-paneline :is(a, button, select)').focus());
    await page.keyboard.press('Shift+Tab');
    const seen = [];
    for (let i = 0; i < 12; i++) {
        await page.keyboard.press('Tab');
        const name = await page.evaluate(() => {
            const el = document.activeElement;
            return el.closest('.wk-paneline') ? el.dataset.t || el.outerHTML : null;
        });
        if (name) seen.push(name); else if (seen.length) break;
    }
    return seen;
}

// Wait for the drawing to be the one expected, then for the frame in which
// the line's size observer runs (observers run after layout, inside a frame).
async function expectDrawn(page, order) {
    await expect.poll(() => drawn(page), { message: 'the controls as drawn' }).toEqual(order);
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}

async function expectOrder(page, order) {
    await expectDrawn(page, order);
    expect(await tabbed(page), 'Tab visits the controls in the order they are drawn').toEqual(order);
}

const treeShut = (page) => page.evaluate(() => document.documentElement.getAttribute('data-tree') === 'shut');

for (const [unit, url] of PAGES) {
    test.describe(`${unit} workbench: the pane line`, () => {

        test('tree folded: Tab follows the drawn order, one row or two, through a resize', async ({ page }) => {
            await open(page, url, 768, 1024);
            expect(await treeShut(page), 'the tree starts folded here').toBe(true);
            await expectOrder(page, STACKED);

            await page.setViewportSize({ width: 1366, height: 768 });
            // Leaving the middle band unfolds the tree (frame.js, midBand), on
            // the media query's change event, which comes after the resize.
            await expect.poll(() => treeShut(page), { message: 'the wide window unfolds the tree' }).toBe(false);
            await page.click('#wk-pane-fold');
            expect(await treeShut(page)).toBe(true);
            await expectOrder(page, WIDE);

            await page.setViewportSize({ width: 768, height: 1024 });
            await expectOrder(page, STACKED);
        });

        test('opening and folding the tree changes the row, and Tab follows', async ({ page }) => {
            await open(page, url, 1024, 768);
            expect(await treeShut(page), 'the tree starts folded here').toBe(true);
            await expectOrder(page, WIDE);

            await page.keyboard.press('[');
            expect(await treeShut(page)).toBe(false);
            await expectOrder(page, STACKED);

            await page.click('#wk-pane-fold');
            expect(await treeShut(page)).toBe(true);
            await expectOrder(page, WIDE);
        });

        test('the control in use keeps focus when the pickers change rows', async ({ page }) => {
            await open(page, url, 1366, 768);
            for (const sel of ['#ddcw-program', '.wk-paneline .tab-btn[data-tab="wiresheet"]']) {
                await page.setViewportSize({ width: 1366, height: 768 });
                await expectDrawn(page, WIDE);
                const control = page.locator(sel);
                await control.focus();
                await page.setViewportSize({ width: 768, height: 1024 });
                await expectDrawn(page, STACKED);
                await expect(control).toBeFocused();
                await page.setViewportSize({ width: 1366, height: 768 });
                await expectDrawn(page, WIDE);
                await expect(control).toBeFocused();
            }
            await page.setViewportSize({ width: 768, height: 1024 });
            await expectOrder(page, STACKED);
        });

        // Landscape Letter has room for one row whatever the window had. The
        // unit links are the line's only parts a PDF gives a rectangle for,
        // so the wide window's print, whose document order is the one-row
        // order, is the yardstick: pickers drawn left of the tabs would put
        // the links further left. Emulated print media cannot stand in for
        // this, because there the script gets to re-seat the parts.
        test('a narrow window prints the same line as a wide one', async ({ page }) => {
            const links = async (width, height, order) => {
                await open(page, url, width, height);
                await expectDrawn(page, order);
                const pdf = (await page.pdf({ format: 'Letter', landscape: true })).toString('latin1');
                const found = {};
                pdf.split('endobj').forEach((obj) => {
                    const to = obj.match(/\/URI \(([^)]*\/ddc-workbench[^)]*)\)/);
                    const rect = obj.match(/\/Rect \[([^\]]*)\]/);
                    if (to && rect) (found[to[1].split('/').pop()] ||= []).push(Math.round(parseFloat(rect[1])));
                });
                return found;
            };
            const wide = await links(1366, 768, WIDE);
            expect(Object.keys(wide).sort(), 'both unit links are in the PDF')
                .toEqual(expect.arrayContaining(['ddc-workbench-fcu.html', 'ddc-workbench.html']));
            expect(await links(768, 1024, STACKED), 'left edges of the unit links on paper').toEqual(wide);
        });
    });
}

// The clock is Playwright's, so the timer is run, not waited for. The card's
// tag stands in for a fact that changes with no event; the Program list would
// not do, because the page's own tick sets it back.
test('the view strip is not repainted while the tab is hidden, and catches up after', async ({ page }) => {
    await page.clock.install();
    await page.goto(PAGES[0][1]);
    const strip = page.locator('.wk-view .wk-view-right');
    const hide = (hidden) => page.evaluate((h) => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    }, hidden);
    const retag = (text) => page.evaluate((t) => { document.querySelector('.tool-card-title .tool-tag').textContent = t; }, text);

    await retag('first change');
    await page.clock.runFor(2000);
    await expect(strip).toContainText('first change');

    await hide(true);
    await retag('second change');
    await page.clock.runFor(2000);
    expect(await strip.textContent(), 'hidden: the strip is left alone').toContain('first change');

    await hide(false);
    await page.clock.runFor(2000);
    await expect(strip).toContainText('second change');
});
