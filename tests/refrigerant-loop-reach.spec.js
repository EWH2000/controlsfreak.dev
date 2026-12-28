// The Refrigerant Loop Simulator's controls stay within reach of what they
// move. They come next after the loop in the document, ahead of the gauges
// and the P-T chart. In a wide window they are a side bar beside the loop
// that stays on screen while the gauges and the chart scroll past; in every
// other window they are drawn directly under the loop.
//
// "On screen" here means clear of the frame's own strips, top and foot, not
// only inside the window: a slider under a strip cannot be used.

const { test, expect } = require('@playwright/test');

const URL = '/simulators/refrigerant-loop.html';
const CONTROLS = [
    'rl-refrigerant', 'rl-stage-1', 'rl-stage-2', 'rl-airflow', 'rl-charge',
    'rl-returnt', 'rl-shtarget', 'rl-ambient', 'rl-condair',
];

async function open(page, width, height) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(URL);
    await page.evaluate(() => document.fonts.ready);
}

// Put the middle of an element midway between the strips.
const centre = (page, selector) => page.evaluate((sel) => {
    const strip = document.getElementById('wk-view').getBoundingClientRect().bottom;
    const foot = document.getElementById('wk-status').getBoundingClientRect().top;
    const box = document.querySelector(sel).getBoundingClientRect();
    window.scrollBy({ top: (box.top + box.bottom - strip - foot) / 2, behavior: 'instant' });
}, selector);

// Which of the given elements are not wholly between the strips.
const hidden = (page, selectors) => page.evaluate((sels) => {
    const strip = document.getElementById('wk-view').getBoundingClientRect().bottom;
    const foot = document.getElementById('wk-status').getBoundingClientRect().top;
    return sels.filter((sel) => {
        const box = document.querySelector(sel).getBoundingClientRect();
        return !box.height || box.top < strip - 1 || box.bottom > foot + 1
            || box.left < 0 || box.right > window.innerWidth;
    });
}, selectors);

const ids = CONTROLS.map((id) => '#' + id);

test('the controls come next after the loop in the document, before the gauges', async ({ page }) => {
    await open(page, 1366, 768);
    const order = await page.evaluate(() => {
        const loop = document.querySelector('.rl-loop');
        const controls = document.querySelector('.rl-controls');
        return {
            next: loop.nextElementSibling === controls,
            beforeGauges: !!(controls.compareDocumentPosition(document.querySelector('.rl-register'))
                & Node.DOCUMENT_POSITION_FOLLOWING),
        };
    });
    expect(order).toEqual({ next: true, beforeGauges: true });
});

for (const [width, height] of [[1920, 1080], [1609, 795]]) {
    test(`side bar at ${width}x${height}: every control stays on screen with the loop, the gauges and the plot`, async ({ page }) => {
        await open(page, width, height);
        for (const part of ['.rl-loop', '.rl-gauges', '.rl-plot-wrap']) {
            await centre(page, part);
            expect(await hidden(page, [part, ...ids]), `off screen with ${part} in view`).toEqual([]);
        }

        // Moving a slider down here answers in the plot's view, in place.
        const before = await page.evaluate(() => window.scrollY);
        await page.locator('#rl-condair').focus();
        await page.keyboard.press('ArrowLeft');
        await expect(page.locator('#rl-condair-val')).toHaveText('95%');
        expect(await page.evaluate(() => window.scrollY), 'the page stayed put').toBe(before);
    });
}

for (const [width, height] of [[1366, 768], [390, 844]]) {
    test(`at ${width}x${height} the controls are drawn under the loop and above the gauges`, async ({ page }) => {
        await open(page, width, height);
        const y = await page.evaluate(() => {
            const box = (sel) => document.querySelector(sel).getBoundingClientRect();
            return {
                loopBottom: box('.rl-loop').bottom,
                top: box('.rl-controls').top,
                bottom: box('.rl-controls').bottom,
                gaugesTop: box('.rl-gauges').top,
            };
        });
        expect(y.top).toBeGreaterThanOrEqual(y.loopBottom);
        expect(y.bottom).toBeLessThanOrEqual(y.gaugesTop);
    });
}

test('crossing the side bar width without a reload moves the controls both ways', async ({ page }) => {
    const beside = () => page.evaluate(() =>
        document.querySelector('.rl-controls').getBoundingClientRect().left
        >= document.querySelector('.rl-loop').getBoundingClientRect().right);
    await open(page, 1366, 768);
    expect(await beside()).toBe(false);
    await page.setViewportSize({ width: 1920, height: 1080 });
    await expect.poll(beside).toBe(true);
    await page.setViewportSize({ width: 1366, height: 768 });
    await expect.poll(beside).toBe(false);
});

for (const [width, height] of [[1920, 1080], [1366, 768], [390, 844]]) {
    test(`Tab from the title to the notes never scrolls back at ${width}x${height}`, async ({ page }) => {
        await open(page, width, height);
        await page.evaluate(() => {
            const title = document.querySelector('.tool-card-title');
            title.tabIndex = -1;
            title.focus({ preventScroll: true });
        });
        const seen = [];
        let last = 0;
        let back = 0;
        for (let i = 0; i < 40; i++) {
            await page.keyboard.press('Tab');
            const at = await page.evaluate(() => ({
                id: document.activeElement.id,
                past: !!document.activeElement.closest('.rl-cockpit ~ *'),
                y: window.scrollY,
            }));
            back = Math.max(back, last - at.y);
            last = at.y;
            if (at.past) break;
            seen.push(at.id);
        }
        expect(seen.filter((id) => CONTROLS.includes(id)), 'every control, in order').toEqual(CONTROLS);
        expect(back, 'largest backward scroll').toBeLessThanOrEqual(100);
    });
}

test('fullscreen shows every control, in the System and the Curve view', async ({ page }) => {
    await open(page, 1920, 1080);
    await page.locator('.tool-card-fullscreen-btn').click();
    for (const [view, shown, gone] of [['system', '.rl-loop', '.rl-fs-plot'], ['curve', '.rl-fs-plot', '.rl-loop']]) {
        await page.locator('#rl-fs-view-' + view).click();
        await expect(page.locator(shown)).toBeVisible();
        await expect(page.locator(gone)).toBeHidden();
        for (const id of ids) await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
    }
});

test('paper keeps one column: the loop, the controls, the gauges, the plot', async ({ page }) => {
    await open(page, 1920, 1080);
    await page.emulateMedia({ media: 'print' });
    const paper = await page.evaluate(() => ({
        position: getComputedStyle(document.querySelector('.rl-controls')).position,
        parts: ['.rl-loop', '.rl-controls', '.rl-gauges', '.rl-plot-wrap'].map((sel) => {
            const box = document.querySelector(sel).getBoundingClientRect();
            return { top: box.top, bottom: box.bottom };
        }),
    }));
    expect(paper.position).toBe('static');
    for (let i = 1; i < paper.parts.length; i++) {
        expect(paper.parts[i].top).toBeGreaterThanOrEqual(paper.parts[i - 1].bottom);
    }
});
