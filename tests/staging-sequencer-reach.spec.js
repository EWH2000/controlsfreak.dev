// The Equipment Staging Sequencer opens on its running part. The keys and
// sliders a visitor moves while the plant runs come first, then what they
// move (the status line, the chart, the unit cells, the read-outs), and the
// setup fields after that. The document is in that order too, so Tab and a
// screen reader meet the page the way it is drawn.
//
// "On screen" here means clear of the frame's own strips, top and foot, not
// only inside the window: a slider under a strip cannot be used.

const { test, expect } = require('@playwright/test');

const URL = '/simulators/staging-sequencer.html';
const RUN = [
    'stg-play', 'stg-pause', 'stg-reset', 'stg-speed', 'stg-mode-follow',
    'stg-mode-manual', 'stg-trip', 'stg-clear', 'stg-demand',
];
const SETUP = [
    'stg-count-2', 'stg-count-3', 'stg-count-4', 'stg-type', 'stg-strategy',
    'stg-up', 'stg-down', 'stg-delay', 'stg-min',
];

async function open(page, width, height) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(URL);
    await page.evaluate(() => document.fonts.ready);
}

// Which of the given elements are not wholly between the strips.
const hidden = (page, ids) => page.evaluate((list) => {
    const strip = document.getElementById('wk-view').getBoundingClientRect().bottom;
    const foot = document.getElementById('wk-status').getBoundingClientRect().top;
    return list.filter((id) => {
        const box = document.getElementById(id).getBoundingClientRect();
        return !box.height || box.top < strip - 1 || box.bottom > foot + 1;
    });
}, ids);

test('the document runs: run controls, chart, units, read-outs, setup fields, event log', async ({ page }) => {
    await open(page, 1366, 768);
    const want = [
        ...RUN, 'stg-status', 'stg-canvas', 'stg-units', 'stg-running',
        'stg-capacity', 'stg-load', 'stg-spread', ...SETUP, 'stg-log',
    ];
    const order = await page.evaluate((ids) =>
        [...document.querySelectorAll('main [id]')].map((el) => el.id).filter((id) => ids.includes(id)), want);
    expect(order).toEqual(want);
});

for (const [width, height] of [[1920, 1080], [1366, 768]]) {
    test(`at ${width}x${height} every run control is on screen as the page opens, and one screen holds them with the chart`, async ({ page }) => {
        await open(page, width, height);
        expect(await page.evaluate(() => window.scrollY)).toBe(0);
        expect(await hidden(page, RUN), 'off screen as the page opens').toEqual([]);
        const start = await page.evaluate(() => ({
            chart: document.getElementById('stg-canvas').getBoundingClientRect().top,
            foot: document.getElementById('wk-status').getBoundingClientRect().top,
        }));
        expect(start.chart, 'the chart has started above the foot strip').toBeLessThan(start.foot);

        await page.evaluate(() => {
            const strip = document.getElementById('wk-view').getBoundingClientRect().bottom;
            const keys = document.getElementById('stg-play').getBoundingClientRect().top;
            window.scrollBy({ top: keys - strip - 4, behavior: 'instant' });
        });
        expect(await hidden(page, [...RUN, 'stg-canvas']), 'off screen with the keys at the top').toEqual([]);

        // The demand slider answers in place: the page does not move under it.
        await page.locator('#stg-mode-manual').click();
        const before = await page.evaluate(() => window.scrollY);
        await page.locator('#stg-demand').focus();
        await page.keyboard.press('End');
        await expect(page.locator('#stg-demand-val')).toHaveText('100');
        expect(await page.evaluate(() => window.scrollY), 'the page stayed put').toBe(before);
    });
}

for (const [width, height] of [[1920, 1080], [1366, 768], [390, 844]]) {
    test(`Tab goes down the page through the run controls, then the setup fields, at ${width}x${height}`, async ({ page }) => {
        await open(page, width, height);
        await page.locator('#stg-mode-manual').click();     // the demand slider takes focus only in Manual
        await page.evaluate(() => {
            window.scrollTo({ top: 0, behavior: 'instant' });
            const title = document.querySelector('.tool-card-title');
            title.tabIndex = -1;
            title.focus({ preventScroll: true });
        });
        const seen = [];
        let last = { scroll: 0, top: 0 };
        for (let i = 0; i < 40; i++) {
            await page.keyboard.press('Tab');
            const at = await page.evaluate(() => {
                const box = document.activeElement.getBoundingClientRect();
                return {
                    id: document.activeElement.id,
                    past: !!document.activeElement.closest('.related-links, .back-link, footer'),
                    scroll: window.scrollY,
                    top: box.top + window.scrollY,
                    bottom: box.bottom + window.scrollY,
                };
            });
            if (at.past) break;
            expect(at.bottom, `${at.id} is not above the stop before it`).toBeGreaterThan(last.top);
            expect(at.scroll, `${at.id} does not scroll the page back`).toBeGreaterThanOrEqual(last.scroll);
            last = at;
            seen.push(at.id);
        }
        const known = [...RUN, ...SETUP];
        expect(seen.filter((id) => known.includes(id))).toEqual(known);
    });
}

// The unit cells sit above the "Units in plant" keys and stack on a phone,
// so a new count changes the height above the key just tapped.
test.describe('on a touch phone', () => {
    test.use({ hasTouch: true, isMobile: true });

    test('a tapped "Units in plant" key stays where it was at 390x844', async ({ page }) => {
        await open(page, 390, 844);
        await page.evaluate(() => {
            const box = document.getElementById('stg-count-3').getBoundingClientRect();
            window.scrollBy({ top: box.top - window.innerHeight / 2, behavior: 'instant' });
        });
        // The cards' own entrance has to finish before a position means anything.
        await page.evaluate(() => Promise.all(document.getAnimations()
            .filter((a) => a.effect.getComputedTiming().endTime !== Infinity)
            .map((a) => a.finished.catch(() => {}))));

        const stack = () => page.evaluate(() => document.getElementById('stg-units').offsetHeight);
        for (const count of [4, 2, 3]) {
            const key = page.locator(`#stg-count-${count}`);
            const top = () => key.evaluate((el) => el.getBoundingClientRect().top);
            const before = await top();
            const height = await stack();
            await key.tap();
            await expect(key).toHaveAttribute('aria-pressed', 'true');
            expect(await stack(), `the cells above changed height for ${count}`).not.toBe(height);
            // Two frames on, so the browser's own scroll anchoring has had its turn.
            await page.evaluate(() => new Promise((done) =>
                requestAnimationFrame(() => requestAnimationFrame(done))));
            expect(Math.abs(await top() - before), `the ${count} key moved`).toBeLessThan(1);
        }
    });
});
