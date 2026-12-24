// The frame on a touch tablet: finger-sized controls, and nothing changed
// for a pointer.
//
// Above 620 px a touch screen keeps the desktop frame (the two top strips,
// the tree pane or its rail, the view strip, the status strip). The site's
// touch rule holds there too: every control a finger presses is at least
// 44 px each way. frame.css (A TOUCH TABLET) grows the frame's controls
// and the strips that carry them under (hover: none) and (min-width:
// 620.02px); a pointer screen keeps the laptop's sizes.
//
// isMobile + hasTouch make Chromium's emulation match (hover: none), as in
// touch-floor.spec.js; a context without them is a pointer. The tree's
// state is set the way a visitor's choice is kept (sessionStorage cf_tree,
// which head.njk reads before the first paint), so "open" and "shut" do not
// depend on the window's width.
//
// What this holds, on a sample of page kinds (home, a tool, a lesson with
// its pane, a quiz, a section landing), at 768 x 1024 and 1024 x 768, the
// tree open and folded to its rail:
//   1. touch: every visible control in the frame (#wk-top, #wk-side with the
//      lesson's pane, the footer, the skip link) and the page's shared keys
//      (a.back-link, the property sheet's group folds, a preamble's
//      summary, a lesson's a.cta-button, a related link) is at least 44 px
//      each way;
//   2. pointer: the strips, the keys and the tree rows are the laptop's
//      sizes, pinned below, and --nav-h is the laptop's 92 px;
//   3. touch: a deep link still lands clear of the taller strips;
//   4. touch: a window taken from 1024 px to 600 px and back without a
//      reload shows the phone's bar and then the frame again, with no page
//      error and no sideways scroll.
// Exempt by the site's rule and not measured: a link inside a sentence, a
// gloss trigger (button[data-gloss]), the dense tables' copyable cells.
'use strict';

const { test, expect } = require('@playwright/test');
const { measured, TOUCH_FLOOR_PX } = require('./touch-floor.js');

const SAMPLE = [
    ['home', '/'],
    ['tool', '/tools/signal-scaling.html'],
    ['lesson', '/education/duct-static-control.html'],
    ['quiz', '/practice/modbus-decoding.html'],
    ['landing', '/tools/'],
];
const VIEWS = [{ width: 768, height: 1024 }, { width: 1024, height: 768 }];
const TREE = ['open', 'shut'];

const TOUCH = { isMobile: true, hasTouch: true };

// The laptop's sizes, for a pointer: [selector, what, width or null, height].
// A null width is the label's own and is not pinned.
const POINTER_PINS = [
    ['#wk-top .wk-title', 'title strip', null, 28],
    ['#wk-top .wk-tool', 'tool strip', null, 38],
    ['#wk-view', 'view strip', null, 26],
    ['#wk-tree > .wk-pane-head', 'tree pane head', null, 26],
    ['#wk-status', 'status strip', null, 24],
    ['#wk-top .wk-brand', 'brand', null, 22],
    ['#wk-top .wk-btn', 'tool strip key', 28, 26],
    ['#wk-top .wk-seg button', 'Units or Theme key', null, 24],
    ['#wk-pane-fold', 'tree pane fold key', 20, 20],
];
const POINTER_PINS_OPEN = [
    ['#wk-nav .nt-row', 'tree row', null, 24],
    ['#wk-nav .nt-fold', 'section fold arrow', 14, 24],
    ['#wk-foldall', 'fold-all key', 20, 20],
];
const POINTER_PINS_SHUT = [
    ['#wk-rail .wk-rail-btn', 'rail key', 39, 32],
];

async function load(page, path, tree) {
    await page.addInitScript((state) => {
        try { sessionStorage.setItem('cf_tree', state); } catch (e) { /* storage blocked: the width decides */ }
    }, tree);
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    const state = await page.evaluate(() => document.documentElement.getAttribute('data-tree'));
    expect(state === 'shut' ? 'shut' : 'open', 'the tree is in the state the test asked for').toBe(tree);
}

// Every visible control in the frame, and the page's shared keys, with its
// box. A control inside a [hidden] list (a folded branch) or a hidden sheet
// has no box and is skipped.
function frameControls(page, families) {
    return page.evaluate((families) => {
        const CONTROL = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [tabindex]:not([tabindex="-1"])';
        const found = new Set();
        document.querySelectorAll('#wk-top, #wk-side, footer').forEach((zone) => {
            zone.querySelectorAll(CONTROL).forEach((el) => found.add(el));
        });
        document.querySelectorAll('.skip-link, main a.back-link, main .wk-grp, main details.tool-preamble > summary, main a.cta-button, main .related-links a')
            .forEach((el) => found.add(el));
        const out = [];
        found.forEach((el) => {
            if (el.disabled || el.closest('[hidden], [inert]') || el.matches('button[data-gloss]')) return;
            if (!el.getClientRects().length) return;
            const cs = getComputedStyle(el);
            if (cs.visibility === 'hidden' || cs.pointerEvents === 'none') return;
            const r = el.getBoundingClientRect();
            if (r.width < 1 || r.height < 1) return;
            const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean).join('.') : '';
            const name = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 32);
            out.push({ families: families.filter(sel => el.matches(sel)), what: `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${cls ? '.' + cls : ''} "${name}"`, w: r.width, h: r.height });
        });
        return out;
    }, families);
}

for (const view of VIEWS) {
    for (const tree of TREE) {
        test.describe(`touch tablet ${view.width}x${view.height}, tree ${tree}`, () => {
            test.use({ ...TOUCH, viewport: view });
            for (const [kind, path] of SAMPLE) {
                test(`${kind}: every frame control is at least 44 px each way`, async ({ page }) => {
                    await load(page, path, tree);
                    expect(await page.evaluate(() => matchMedia('(hover: none)').matches), 'the touch context matches (hover: none)').toBe(true);
                    const families = ['#wk-top .wk-btn', '#wk-top .wk-seg button', '#wk-pane-fold', 'footer a', '.skip-link'];
                    if (tree === 'open') families.push('#wk-nav .nt-fold', '#wk-nav a', '#wk-foldall');
                    else families.push('#wk-rail .wk-rail-btn');
                    if (kind === 'lesson' && tree === 'open') families.push('#wk-dock-fold', '#wk-outline a', '.wk-dock-link');
                    if (kind === 'tool') families.push('main .wk-grp', 'main details.tool-preamble > summary');
                    if (['tool', 'lesson', 'quiz'].includes(kind)) families.push('main a.back-link', 'main .related-links a');
                    const controls = await frameControls(page, families);
                    for (const family of families) {
                        expect(controls.some(c => c.families.includes(family)), family).toBe(true);
                    }
                    expect(controls.length, 'controls were found').toBeGreaterThan(10);
                    const short = controls.filter((c) => measured(c.w) < TOUCH_FLOOR_PX || measured(c.h) < TOUCH_FLOOR_PX)
                        .map((c) => `${c.what} ${measured(c.w)}x${measured(c.h)}`);
                    expect(short, 'controls under 44 px').toEqual([]);
                    const sideways = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
                    expect(sideways, 'no sideways scroll').toBe(false);
                });
            }
        });

        test.describe(`pointer ${view.width}x${view.height}, tree ${tree}`, () => {
            test.use({ viewport: view });
            for (const [kind, path] of SAMPLE) {
                test(`${kind}: the frame keeps the laptop's sizes`, async ({ page }) => {
                    await load(page, path, tree);
                    expect(await page.evaluate(() => matchMedia('(hover: hover)').matches), 'the pointer context matches (hover: hover)').toBe(true);
                    const pins = POINTER_PINS.concat(tree === 'open' ? POINTER_PINS_OPEN : POINTER_PINS_SHUT);
                    for (const [selector, what, width, height] of pins) {
                        const boxes = await page.locator(selector).evaluateAll(nodes => nodes
                            .filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden')
                            .map(el => {
                                const box = el.getBoundingClientRect();
                                // A wrapped label adds one line height per extra line.
                                const label = el.matches('.nt-row') && el.querySelector('.nt-lbl');
                                if (!label) return { width: box.width, height: box.height };
                                const text = document.createRange();
                                text.selectNodeContents(label);
                                const extra = (text.getClientRects().length - 1) * parseFloat(getComputedStyle(label).lineHeight);
                                return { width: box.width, height: box.height - extra };
                            }));
                        expect(boxes.length, what).toBeGreaterThan(0);
                        for (const box of boxes) {
                            expect.soft(measured(box.height), `${what} height`).toBe(height);
                            if (width !== null) expect.soft(measured(box.width), `${what} width`).toBe(width);
                        }
                    }
                    const navHeight = await page.evaluate(() => {
                        const probe = document.createElement('div');
                        probe.style.cssText = 'position:absolute;height:var(--nav-h)';
                        document.body.appendChild(probe);
                        const h = probe.getBoundingClientRect().height;
                        probe.remove();
                        return h;
                    });
                    expect.soft(navHeight, '--nav-h').toBe(92);
                    const mainLeft = await page.locator('main').evaluate((el) => el.getBoundingClientRect().left);
                    expect.soft(mainLeft, 'the page column starts beside the tree or its rail').toBe(tree === 'shut' ? 40 : 246);
                });
            }
        });
    }
}

// The frame parts pinned to the top of the window (deep-link-offset.spec.js
// measures the same way).
async function frameBottom(page) {
    return page.locator('#wk-top, #wk-view, #wk-status').evaluateAll((parts) => Math.max(
        ...parts.filter((el) => {
            const pos = getComputedStyle(el).position;
            const box = el.getBoundingClientRect();
            return (pos === 'sticky' || pos === 'fixed') && box.height > 0 && box.top < window.innerHeight / 2;
        }).map((el) => el.getBoundingClientRect().bottom)
    ));
}

for (const view of VIEWS) {
    test.describe(`touch tablet ${view.width}x${view.height}: deep link`, () => {
        test.use({ ...TOUCH, viewport: view, reducedMotion: 'reduce' });
        test('a deep link lands clear of the taller strips', async ({ page }) => {
            await page.goto('/education/duct-static-control.html#the-loop');
            const target = page.locator('#the-loop');
            await expect(page.locator('.tool-card').filter({ has: target })).toHaveCSS('opacity', '1');
            const top = () => target.evaluate((el) => el.getBoundingClientRect().top);
            await expect.poll(async () => {
                const before = await top();
                await page.waitForTimeout(150);
                return await top() === before;
            }).toBe(true);
            const bottom = await frameBottom(page);
            expect(bottom, 'the strips are the touch heights').toBeGreaterThanOrEqual(146);
            const gap = await top() - bottom;
            expect.soft(gap).toBeGreaterThanOrEqual(0);
            expect.soft(gap).toBeLessThanOrEqual(48);
            const navHeight = await page.evaluate(() => {
                const probe = document.createElement('div');
                probe.style.cssText = 'position:absolute;height:var(--nav-h)';
                document.body.appendChild(probe);
                const h = probe.getBoundingClientRect().height;
                probe.remove();
                return h;
            });
            expect(navHeight, '--nav-h clears the bottom of the sticky frame').toBeGreaterThanOrEqual(bottom);
            expect(navHeight).toBe(bottom);
        });
    });
}

test.describe('touch: one resize across the phone breakpoint, no reload', () => {
    test.use({ ...TOUCH, viewport: { width: 1024, height: 768 } });
    test('1024 to 600 and back: the phone bar, then the frame again', async ({ page }) => {
        const errors = [];
        page.on('pageerror', (e) => errors.push(String(e)));
        await page.goto('/tools/signal-scaling.html');
        const sideways = () => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
        await expect(page.locator('#wk-side')).toBeVisible();
        await expect(page.locator('#wk-menu')).toBeHidden();

        await page.setViewportSize({ width: 600, height: 768 });
        await expect(page.locator('#wk-menu')).toBeVisible();
        await expect(page.locator('#wk-side')).toBeHidden();
        await expect(page.locator('#wk-top .wk-tool')).toBeHidden();
        expect(await sideways(), 'no sideways scroll at 600').toBe(false);

        await page.setViewportSize({ width: 1024, height: 768 });
        await expect(page.locator('#wk-side')).toBeVisible();
        await expect(page.locator('#wk-menu')).toBeHidden();
        const strip = await page.locator('#wk-top .wk-tool').boundingBox();
        expect(measured(strip.height), 'the tool strip is the touch height again').toBe(54);
        const key = await page.locator('#wk-top .wk-btn').first().boundingBox();
        expect(measured(key.height), 'and so is its first key').toBeGreaterThanOrEqual(TOUCH_FLOOR_PX);
        expect(await sideways(), 'no sideways scroll back at 1024').toBe(false);
        expect(errors, 'no page error').toEqual([]);
    });
});

test.describe('touch just above the phone layout', () => {
    test.use(TOUCH);
    test('a fractional viewport gets the frame and its touch floor', async ({ page }) => {
        await page.goto('/');
        // Doubling the iframe's zoom gives the half pixel a whole layout pixel.
        const frame = await page.evaluateHandle(() => {
            const el = document.createElement('iframe');
            el.style.cssText = 'zoom:2;width:620.5px;height:768px;border:0';
            el.src = '/tools/signal-scaling.html';
            document.body.appendChild(el);
            return el;
        });
        const child = await frame.contentFrame();
        await child.waitForURL('**/tools/signal-scaling.html');
        expect(await child.evaluate(() =>
            matchMedia('(hover: none) and (min-width: 620.02px) and (width < 621px)').matches)).toBe(true);
        const frameState = await child.evaluate(() => {
            const box = sel => document.querySelector(sel).getBoundingClientRect();
            const key = box('#wk-top .wk-btn');
            return {
                rail: box('#wk-rail').width > 0,
                menu: box('#wk-menu').width > 0,
                strip: box('#wk-top .wk-tool').height,
                key: Math.min(key.width, key.height),
            };
        });
        expect(frameState).toMatchObject({ rail: true, menu: false, strip: 54 });
        expect(measured(frameState.key)).toBeGreaterThanOrEqual(TOUCH_FLOOR_PX);
    });
});

// The phone's layout is (max-width: 620px). The frame's bands that start
// immediately above the phone layout begin at 620.02px. Under
// browser zoom or a fractional device scale a window can be 620.9 CSS px
// wide, which a 621px bound and the phone's 620px one would both leave
// out: such a window got the laptop's frame, with the touch floor off.
// This test reads the bounds as written in the frame's sheets and in
// the two scripts that hold the same bound (head.njk's
// first-paint tree rule and frame.js's). A page's own `<style>`
// block is not read here.
test('no band of the frame starts at 621 px, leaving a gap above the phone', () => {
    const fs = require('fs');
    const path = require('path');
    const root = path.join(__dirname, '..', 'html');
    const files = [
        ...fs.readdirSync(path.join(root, 'assets', 'frame')).filter((f) => f.endsWith('.css')).map((f) => path.join('assets', 'frame', f)),
        path.join('_includes', 'head.njk'),
        path.join('scripts', 'frame.js'),
    ];
    const gaps = [];
    let bands = 0;
    for (const file of files) {
        const text = fs.readFileSync(path.join(root, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
        for (const m of text.matchAll(/min-width:\s*621px|621px\s*<=?\s*width|width\s*>=\s*621px/g)) gaps.push(`${file}: ${m[0]}`);
        bands += (text.match(/min-width:\s*620\.02px/g) || []).length;
    }
    expect(gaps, 'a lower bound of 621px').toEqual([]);
    expect(bands, 'the bands above the phone that start at 620.02px').toBeGreaterThanOrEqual(8);
});
