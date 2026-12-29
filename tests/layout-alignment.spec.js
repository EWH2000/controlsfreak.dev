'use strict';
// Things that share a line or an edge, measured on the built site:
//   - a card's title and its Fullscreen key (assets/frame/frame.css);
//   - a simulator's row of keys and the caption above it
//     (assets/frame/sims.css);
//   - the DDC Workbench's row that forces a sensor, on one line, and its
//     parameter fields, drawn without a box of their own (each unit page's
//     own head, which has to outrank styles.css's rules for a bare input).

const { test, expect } = require('@playwright/test');

const KEYED = [
    '/simulators/function-block-editor.html',
    '/simulators/hydronic-loop-builder.html',
    '/simulators/refrigerant-loop.html',
    '/tools/psychrometric-chart.html',
];

const CAPTIONED = [
    '/simulators/pid-tuner.html',
    '/simulators/refrigerant-loop.html',
    '/simulators/staging-sequencer.html',
];

const WORKBENCH = [
    ['ahu', '/simulators/ddc-workbench.html'],
    ['fcu', '/simulators/ddc-workbench-fcu.html'],
];

// The theme is set on purpose: headless Chromium asks for the light one.
test.use({ colorScheme: 'dark', viewport: { width: 1366, height: 768 } });

async function open(page, url) {
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
}

for (const url of KEYED) {
    test(`the card title is level with its Fullscreen key on ${url}`, async ({ page }) => {
        await open(page, url);
        const m = await page.evaluate(() => {
            // The first text the element draws, by a Range over it: the
            // element's own box says where its padding is, not its words.
            const textMiddle = (el) => {
                const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
                for (let n = walker.nextNode(); n; n = walker.nextNode()) {
                    if (!n.nodeValue.trim()) continue;
                    const range = document.createRange();
                    range.selectNodeContents(n);
                    const r = range.getBoundingClientRect();
                    if (r.height) return (r.top + r.bottom) / 2;
                }
                return null;
            };
            const key = document.querySelector('.tool-card > .tool-card-fullscreen-btn');
            const title = key.parentElement.querySelector('.tool-card-title');
            return { title: textMiddle(title), key: textMiddle(key) };
        });
        expect(m.title, 'the title draws text').not.toBeNull();
        expect(m.key, 'the key draws its label').not.toBeNull();
        expect(Math.abs(m.title - m.key), `title ${m.title}, key ${m.key}`).toBeLessThanOrEqual(1.5);
    });
}

for (const url of CAPTIONED) {
    test(`a captioned row of keys starts on its caption's edge on ${url}`, async ({ page }) => {
        await open(page, url);
        const rows = await page.evaluate(() =>
            [...document.querySelectorAll('.tool-body .field > .field-label + .btn-row')]
                .filter((row) => row.getClientRects().length)
                .map((row) => {
                    const caption = row.previousElementSibling;
                    return {
                        name: caption.textContent.trim(),
                        caption: caption.getBoundingClientRect().left,
                        key: row.querySelector('button').getBoundingClientRect().left,
                        rowEnd: row.getBoundingClientRect().right,
                        fieldEnd: row.parentElement.getBoundingClientRect().right,
                    };
                }));
        expect(rows.length, 'the page has captioned rows of keys').toBeGreaterThan(0);
        for (const r of rows) {
            expect(Math.abs(r.key - r.caption), `${r.name}: key ${r.key}, caption ${r.caption}`).toBeLessThanOrEqual(1);
            expect(r.rowEnd, `${r.name}: the row stays inside its field`).toBeLessThanOrEqual(r.fieldEnd + 0.5);
        }
    });
}

// This caption is a heading, and the keys share their line with the clock.
for (const width of [1366, 390]) {
    test(`the staging sequencer's Run keys start on their heading's edge at ${width} wide`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await open(page, '/simulators/staging-sequencer.html');
        const m = await page.evaluate(() => {
            const bar = document.querySelector('.stg-runbar');
            const box = (el) => el.getBoundingClientRect();
            return {
                heading: box(bar.previousElementSibling).left,
                key: box(document.getElementById('stg-play')).left,
                clockEnd: box(bar.querySelector('.stg-clock')).right,
                barEnd: box(bar).right,
            };
        });
        expect(Math.abs(m.key - m.heading), `key ${m.key}, heading ${m.heading}`).toBeLessThanOrEqual(1);
        expect(Math.abs(m.clockEnd - m.barEnd), 'the clock stays at the right end').toBeLessThanOrEqual(1);
    });
}

for (const [unit, url] of WORKBENCH) {
    test(`${unit}: the row that forces a sensor is one line, its number box short`, async ({ page }) => {
        await open(page, url);
        const m = await page.evaluate((u) => {
            const row = document.querySelector(`.${u}-ovr-row`);
            return {
                middles: [...row.children].map((el) => {
                    const r = el.getBoundingClientRect();
                    return (r.top + r.bottom) / 2;
                }),
                row: row.getBoundingClientRect().width,
                box: document.getElementById(`${u}-ovr-input`).getBoundingClientRect().width,
            };
        }, unit);
        expect(m.middles.length).toBeGreaterThan(2);
        expect(Math.max(...m.middles) - Math.min(...m.middles), 'the controls share a line').toBeLessThanOrEqual(3);
        expect(m.box, 'the number box does not stretch across the row').toBeLessThan(m.row / 4);
    });

    test(`${unit}: a parameter field has no box of its own`, async ({ page }) => {
        await open(page, url);
        const fields = await page.locator(`.${unit}-param-input`).evaluateAll((els) => els.map((el) => ({
            id: el.id,
            height: el.getBoundingClientRect().height,
            border: getComputedStyle(el).borderTopWidth,
        })));
        expect(fields.length).toBeGreaterThan(0);
        for (const f of fields) {
            expect(f.height, `${f.id} height`).toBeLessThan(32);
            expect(f.border, `${f.id} border`).toBe('0px');
        }
    });

    test(`${unit}: a press anywhere in a parameter field's box lands in it, and focus draws one mark`, async ({ page }) => {
        await open(page, url);
        const inputs = page.locator(`.${unit}-param-input`);
        const count = await inputs.count();
        expect(count).toBeGreaterThan(0);
        for (let i = 0; i < count; i++) {
            const input = inputs.nth(i);
            await input.scrollIntoViewIfNeeded();
            const id = await input.getAttribute('id');
            const box = await input.locator('..').boundingBox();
            expect(box.height, `${id} target height`).toBeGreaterThanOrEqual(24);
            for (const [x, y] of [[2, 2], [box.width - 2, 2], [2, box.height - 2], [box.width - 2, box.height - 2], [box.width - 12, box.height / 2]]) {
                await page.evaluate(() => document.activeElement.blur());
                await page.mouse.click(box.x + x, box.y + y);
                await expect(input, `${id} pressed at ${Math.round(x)}, ${Math.round(y)}`).toBeFocused();
            }
            await expect(input, `${id} has no second mark`).toHaveCSS('box-shadow', 'none');
        }
    });
}

// A guard on the fix, not a fault that was seen: the air handler's select is
// sized to its longest option, which is wider than this row, and its
// max-width is what keeps it inside. The fan coil's row is held the same way.
test.describe('on a phone', () => {
    test.use({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });

    for (const [unit, url] of WORKBENCH) {
        test(`${unit}: the parameter fields keep the touch floor, the sensor row its pane`, async ({ page }) => {
            await open(page, url);
            expect(await page.evaluate(() => matchMedia('(hover: none)').matches), 'a touch screen is emulated').toBe(true);
            const m = await page.evaluate((u) => {
                const row = document.querySelector(`.${u}-ovr-row`);
                return {
                    fields: [...document.querySelectorAll(`.${u}-param-input`)].map((el) => ({
                        height: el.getBoundingClientRect().height,
                        border: getComputedStyle(el).borderTopWidth,
                    })),
                    over: row.scrollWidth - row.clientWidth,
                };
            }, unit);
            expect(m.fields.length).toBeGreaterThan(0);
            for (const f of m.fields) {
                expect(f.height).toBeGreaterThanOrEqual(44);
                expect(f.border).toBe('0px');
            }
            expect(m.over, 'the row does not run out of its pane').toBe(0);
        });
    }
});
