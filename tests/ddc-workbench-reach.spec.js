// The DDC Workbench's hand controls stay within reach of the drawing they
// change. On both unit pages they come next after the drawing and its
// parameter rail in the document, ahead of the live points and the reading
// prose, so a scenario key stands as near the drawing as the window allows
// and Tab follows what is drawn.
//
// "On screen" here means clear of the frame's own strips, top and foot, not
// only inside the window: a key under a strip cannot be pressed.
//
// What this file does NOT claim: that every control shares the window with
// the whole drawing. The air handler's drawing is sized to the window's
// height, so a laptop window has room under it for the scenario keys and
// most of the drawing, not all of it; the shares asserted below are floors
// under what the page measured when the order changed.

const { test, expect } = require('@playwright/test');

const UNITS = [
    {
        name: 'air handler',
        url: '/simulators/ddc-workbench.html',
        drawing: '.ahu-graphic',
        // the document's order, first to last
        order: ['.ahu-graphic', '.ahu-params', '.ahu-presets', '.ahu-knob-grid', '#ahu-override', '#ahu-lls', '.ahu-mirror', '.ahu-teach'],
        keys: '.ahu-presets .copy-btn',
        lastSlider: '#ahu-load-slider',
        // the least share of the drawing on screen with the control as low as it goes
        share: { keys: 0.8, lastSlider: 0.15 },
        // stops the fullscreen walk must meet, in the order they are drawn
        fullscreen: ['ahu-p-cool-sp', 'oat', 'rat', 'mat', 'dat', 'space-temp', 'ahu-lls-reset', 'ahu-lls-jumper', 'cooling', 'belt', 'ahu-null-oad', 'ahu-load-slider', 'ahu-ovr-toggle'],
    },
    {
        name: 'fan coil',
        url: '/simulators/ddc-workbench-fcu.html',
        drawing: '.fcu-graphic',
        order: ['.fcu-graphic', '.fcu-params', '.fcu-presets', '.fcu-knob-grid', '#fcu-override', '.fcu-points', '.fcu-key'],
        keys: '.fcu-presets .copy-btn',
        lastSlider: '#fcu-load-slider',
        share: { keys: 0.99, lastSlider: 0.6 },
        fullscreen: ['rat', 'dat', 'space-temp', 'fcu-p-cool-sp', 'healthy', 'belt', 'fcu-load-slider', 'fcu-ovr-toggle'],
    },
];
const WINDOWS = [[1366, 768], [1920, 1080]];
// The last two are the frame's own wide layout (assets/frame/sims.css), which
// starts at a narrower window with the tree folded.
const WALKED = [[1366, 768, 'open'], [1920, 1080, 'open'], [2100, 1100, 'shut'], [2560, 1300, 'open']];

async function open(page, url, width, height) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
}

// Scroll so the control sits as low between the strips as it goes, and say
// how much of the drawing's height is then between the strips.
const shareWithControlLow = (page, control, drawing) => page.evaluate(([sel, work]) => {
    const strip = document.getElementById('wk-view').getBoundingClientRect().bottom;
    const foot = document.getElementById('wk-status').getBoundingClientRect().top;
    const box = document.querySelector(sel).getBoundingClientRect();
    window.scrollTo({ top: Math.max(0, window.scrollY + box.bottom - foot + 4), behavior: 'instant' });
    const at = document.querySelector(sel).getBoundingClientRect();
    const g = document.querySelector(work).getBoundingClientRect();
    return {
        controlOnScreen: at.top >= strip - 1 && at.bottom <= foot + 1,
        share: Math.max(0, Math.min(g.bottom, foot) - Math.max(g.top, strip)) / g.height,
    };
}, [control, drawing]);

// Tab through the card from its title, and say where each stop stands: its
// height in the page, or in the pane where that is what scrolls (fullscreen).
async function walk(page) {
    await page.evaluate(() => {
        const title = document.querySelector('.tool-card-title');
        title.tabIndex = -1;
        title.focus({ preventScroll: true });
    });
    const stops = [];
    for (let i = 0; i < 90; i++) {
        await page.keyboard.press('Tab');
        const stop = await page.evaluate(() => {
            const el = document.activeElement;
            if (!el || !el.closest('.tool-card')) return null;
            const strip = document.getElementById('wk-view').getBoundingClientRect().bottom;
            const foot = document.getElementById('wk-status').getBoundingClientRect().top;
            const box = el.getBoundingClientRect();
            return {
                name: el.id || el.dataset.preset || el.dataset.point || el.textContent.trim().slice(0, 24),
                y: box.top + window.scrollY + document.getElementById('tab-unit').scrollTop,
                left: box.left,
                right: box.right,
                inConsole: !!el.closest('.ahu-console'),
                scrollY: window.scrollY,
                onScreen: box.top >= strip - 1 && box.bottom <= foot + 1,
            };
        });
        if (!stop) break;
        stops.push(stop);
    }
    return stops;
}

for (const unit of UNITS) {
    test(`${unit.name}: the controls follow the drawing and its rail in the document, ahead of the live points`, async ({ page }) => {
        await open(page, unit.url, 1366, 768);
        const outOfOrder = await page.evaluate((order) => {
            const bad = [];
            for (let i = 1; i < order.length; i++) {
                const a = document.querySelector(order[i - 1]);
                const b = document.querySelector(order[i]);
                if (!a || !b) { bad.push(`missing: ${a ? order[i] : order[i - 1]}`); continue; }
                if (!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)) bad.push(`${order[i]} is not after ${order[i - 1]}`);
            }
            return bad;
        }, unit.order);
        expect(outOfOrder).toEqual([]);
    });

    for (const [width, height] of WINDOWS) {
        test(`${unit.name} at ${width}x${height}: a scenario key and the last load slider keep the drawing on screen`, async ({ page }) => {
            await open(page, unit.url, width, height);
            const keys = await shareWithControlLow(page, unit.keys, unit.drawing);
            expect(keys.controlOnScreen, 'the scenario key is between the strips').toBe(true);
            expect(keys.share, 'share of the drawing on screen with a scenario key').toBeGreaterThanOrEqual(unit.share.keys);

            const slider = await shareWithControlLow(page, unit.lastSlider, unit.drawing);
            expect(slider.controlOnScreen, 'the slider is between the strips').toBe(true);
            expect(slider.share, 'share of the drawing on screen with the last load slider').toBeGreaterThanOrEqual(unit.share.lastSlider);

            // A scenario key pressed there answers in the drawing, in place:
            // nothing above the keys changes height under them. (Focus
            // first: the frame keeps a focused control a margin clear of
            // its foot strip, and that settling is not the press's doing.)
            await shareWithControlLow(page, unit.keys, unit.drawing);
            await page.locator(unit.keys).last().focus();
            const before = await page.evaluate(() => window.scrollY);
            await page.locator(unit.keys).last().click();
            await expect(page.locator('#ddcw-offprog')).not.toBeEmpty();
            expect(await page.evaluate(() => window.scrollY), 'the page stayed put').toBe(before);
        });

    }

    for (const [width, height, tree] of WALKED) {
        test(`${unit.name} at ${width}x${height}, tree ${tree}: Tab walks down the page`, async ({ page }) => {
            await page.addInitScript((t) => sessionStorage.setItem('cf_tree', t), tree);
            await open(page, unit.url, width, height);
            const stops = await walk(page);
            expect(stops.length, 'the walk reached the controls').toBeGreaterThan(20);

            // A step back up is a move between two columns of one row (the
            // drawing's last link to the rail's first field); a jump back
            // past a block is far larger than that. In the frame's wide
            // layout the step from the air handler's rail to the controls is
            // a longer one, to the top of the column at its right.
            const limit = height * 0.3;
            const jumps = [];
            for (let i = 1; i < stops.length; i++) {
                const nextColumn = width > 1920 && stops[i - 1].inConsole && !stops[i].inConsole && stops[i].left > stops[i - 1].right;
                if (stops[i - 1].y - stops[i].y > limit && !nextColumn) jumps.push(`${stops[i - 1].name} -> ${stops[i].name}: ${Math.round(stops[i - 1].y - stops[i].y)} px up`);
                if (stops[i - 1].scrollY - stops[i].scrollY > 100) jumps.push(`${stops[i - 1].name} -> ${stops[i].name}: the page scrolled back`);
            }
            expect(jumps).toEqual([]);
            expect(stops.filter((s) => !s.onScreen).map((s) => s.name), 'stops under a strip').toEqual([]);
        });
    }
}

// Fullscreen draws the live points (and the air handler's stat) ahead of
// controls the document puts first; the page's reading-flow rules have Tab
// take the drawn order. This holds in the suite's Chromium. A browser without
// reading-flow takes the document's order there.
for (const unit of UNITS) {
    for (const [width, height] of [[1366, 768], [390, 844]]) {
        test(`${unit.name} in fullscreen at ${width}x${height}: Tab takes the drawn order`, async ({ page }) => {
            await open(page, unit.url, width, height);
            await page.locator('.tool-card-fullscreen-btn').click();
            await expect(page.locator('.tool-card')).toHaveClass(/is-fullscreen/);
            const names = (await walk(page)).map((s) => s.name);
            expect(names.filter((n) => unit.fullscreen.includes(n))).toEqual(unit.fullscreen);
        });
    }
}

test('air handler in fullscreen: the stat\'s face keeps its drawn place over the scenario keys', async ({ page }) => {
    await open(page, UNITS[0].url, 1366, 768);
    await page.locator('.tool-card-fullscreen-btn').click();
    await expect(page.locator('.tool-card')).toHaveClass(/is-fullscreen/);
    const tops = await page.evaluate(() => ({
        face: document.querySelector('#ahu-lls').getBoundingClientRect().top,
        keys: document.querySelector('.ahu-presets').getBoundingClientRect().top,
        points: document.querySelector('.ahu-mirror').getBoundingClientRect().top,
    }));
    expect(tops.points, 'the live points are drawn over the stat\'s face').toBeLessThan(tops.face);
    expect(tops.face, 'the stat\'s face is drawn over the scenario keys').toBeLessThan(tops.keys);
});
