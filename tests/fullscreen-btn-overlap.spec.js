'use strict';
// The fullscreen button's phone-width clearance (codebase-issues #272).
//
// The workbench button shares the pane line with the tabs and selectors.
// Check the text itself for collisions, which need not cause overflow.
// Cards with a desktop-only button should reserve no space for it.

const { test, expect } = require('@playwright/test');

const PHONE = { width: 375, height: 667 };

// The consumers that KEEP the button at phone width — the Unit tab is
// the mobile surface on both, so the button has to stay reachable.
const KEEPS_BUTTON = [
    { name: 'DDC Workbench (AHU)', url: '/simulators/ddc-workbench.html' },
    { name: 'DDC Workbench (FCU)', url: '/simulators/ddc-workbench-fcu.html' },
];

function intersects(a, b) {
    return Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0
        && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0;
}

test.describe('fullscreen button clearance from the view title and unit selector', () => {
    test.use({ isMobile: true, hasTouch: true, viewport: PHONE });

    for (const target of KEEPS_BUTTON) {
        test(`${target.name} clears both labels at 375`, async ({ page }) => {
            await page.goto(target.url);

            const m = await page.evaluate(() => {
                const box = el => {
                    const r = el.getBoundingClientRect();
                    return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height };
                };
                const btnEl = document.querySelector('.tool-card-fullscreen-btn');
                const cardEl = btnEl.closest('.tool-card');
                const hdrEl = cardEl.querySelector('.tool-card-header');
                const line = cardEl.querySelector('.wk-paneline');
                const titleEl = document.querySelector('#wk-view .wk-view-name');
                const units = line.querySelector('.ddcw-unit-sel');

                // The card header is clipped. Range rectangles count even
                // clipped text, so measure the two visible labels only.
                const measureText = (el) => {
                    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
                    const rects = [];
                    let text = '';
                    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
                        if (!n.nodeValue.trim()) continue;
                        text += n.nodeValue.trim() + ' ';
                        const range = document.createRange();
                        range.selectNodeContents(n);
                        for (const r of range.getClientRects()) {
                            if (r.width === 0 || r.height === 0) continue;
                            rects.push({ l: r.left, r: r.right, t: r.top, b: r.bottom });
                        }
                    }
                    return { text: text.trim(), rects };
                };

                return {
                    labels: [titleEl, units].map(measureText),
                    display: getComputedStyle(btnEl).display,
                    btn: box(btnEl),
                    hdr: box(hdrEl),
                    line: box(line),
                    units: box(units),
                    controls: ['[data-tab="unit"]', '[data-tab="wiresheet"]', '#ddcw-program']
                        .map(selector => ({ selector, rect: box(line.querySelector(selector)) })),
                    headerPadRight: getComputedStyle(hdrEl).paddingRight,
                };
            });

            // ── Anti-vacuity. A hidden button has a zero rect, and a zero
            // rect intersects nothing — the overlap assertion below would
            // pass while measuring nothing at all. Same for a title whose
            // text never rendered.
            expect(m.display, 'the button is not display:none at phone width').not.toBe('none');
            expect(m.btn.w, 'the button has real width').toBeGreaterThan(0);
            expect(m.btn.h, 'the button has real height').toBeGreaterThan(0);

            expect(intersects(m.btn, m.line), 'the button sits in the pane line').toBe(true);
            expect(intersects(m.btn, m.hdr), 'the button clears the card header').toBe(false);
            expect(m.units.w).toBeGreaterThan(0);
            expect(m.units.h).toBeGreaterThan(0);
            expect(intersects(m.btn, m.units), 'the button clears the unit selector').toBe(false);

            for (const { selector, rect } of m.controls) {
                expect(rect.w, selector).toBeGreaterThan(0);
                expect(rect.h, selector).toBeGreaterThan(0);
                expect(intersects(m.btn, rect), `the button clears ${selector}`).toBe(false);
            }

            for (const { text, rects } of m.labels) {
                expect(text.length, 'the label has text').toBeGreaterThan(0);
                expect(rects.length, 'the label has text rectangles').toBeGreaterThan(0);
                const collisions = rects.filter(r => intersects(r, m.btn));
                expect(collisions, `text under the fullscreen button (${text})`).toEqual([]);
            }

            expect(m.headerPadRight, 'the card header reserves no space for the button').toBe('0px');
        });
    }

    test('a .fs-desktop-only card hides the button and pays no reservation', async ({ page }) => {
        await page.goto('/simulators/refrigerant-loop.html');
        const m = await page.evaluate(() => {
            const btn = document.querySelector('.tool-card-fullscreen-btn.fs-desktop-only');
            const hdr = btn && btn.closest('.tool-card').querySelector('.tool-card-header');
            const cs = hdr && getComputedStyle(hdr);
            return {
                present: !!btn,
                display: btn ? getComputedStyle(btn).display : null,
                padRight: cs ? cs.paddingRight : null,
                padLeft: cs ? cs.paddingLeft : null,
            };
        });
        expect(m.present, 'the button is in the DOM — the modifier hides it CSS-side').toBe(true);
        expect(m.display, 'the button is hidden at phone width').toBe('none');
        // Read against the header's OWN left padding rather than a literal:
        // the reservation only ever touches the right side, so a symmetric
        // header is exactly the claim "nothing was reserved here" — and it
        // survives a retune of the base .tool-card-header padding, which a
        // hard-coded 24px would fail against for an unrelated reason.
        expect(m.padRight, 'no dead space reserved for a hidden button').toBe(m.padLeft);
    });
});

const DESKTOP_ONLY = [
    '/simulators/controller-wiring.html',
    '/tools/psychrometric-chart.html',
    '/simulators/function-block-editor.html',
    '/simulators/hydronic-loop-builder.html',
    '/simulators/refrigerant-loop.html',
];

// Exercise each arm of the desktop-only media query independently.
for (const [device, width, touch] of [
    ['narrow pointer', 999, false],
    ['wide pointer', 1000, false],
    ['touch tablet', 1024, true],
]) {
    test.describe(`fullscreen strip key on a ${device}`, () => {
        test.use({ isMobile: touch, hasTouch: touch, viewport: { width, height: 768 } });

        for (const url of DESKTOP_ONLY) {
            test(`follows the desktop-only button on ${url}`, async ({ page }) => {
                await page.goto(url);
                const button = page.locator('.tool-card-fullscreen-btn.fs-desktop-only');
                const key = page.locator('#wk-fs');
                if (touch || width < 1000) {
                    await expect(button).toHaveCSS('display', 'none');
                    await expect(key).toHaveCSS('display', 'none');
                } else {
                    await expect(button).toBeVisible();
                    await expect(key).toBeVisible();
                    await key.click();
                    await expect(page.locator('.tool-card').filter({ has: button })).toHaveClass(/\bis-fullscreen\b/);
                }
            });
        }
    });
}

for (const touch of [false, true]) {
    test.describe(`fullscreen strip key with ${touch ? 'touch' : 'a pointer'}`, () => {
        test.use({ isMobile: touch, hasTouch: touch, viewport: { width: 1024, height: 768 } });

        test('stays visible on the DDC Workbench', async ({ page }) => {
            await page.goto('/simulators/ddc-workbench.html');
            await expect(page.locator('.tool-card-fullscreen-btn:not(.fs-desktop-only)')).toBeVisible();
            await expect(page.locator('#wk-fs')).toBeVisible();
        });
    });
}
