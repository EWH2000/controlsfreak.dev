// Viewport-responsive LAYOUT contracts (audit-2026-06 #40). The rest
// of the suite runs at Playwright's default 1280×720, where no
// responsive block applies — so a media query dead on source order
// (audit #23: the RESPONSIVE block preceded the components it tried to
// override) shipped green. These tests pin the collapse contracts via
// computed styles at a phone viewport; the .pid-controls track-count
// assertion was verified to fail against the pre-#23 build.

const { test, expect } = require('@playwright/test');

const PAGES = require('./pages.js');

const PHONE = { width: 375, height: 667 };
const PHONE_SE = { width: 320, height: 568 };

// styleguide.html is noindex (not in the sitemap, so not in PAGES) but
// is the living design-system reference — sweep it explicitly.
const SWEEP_PAGES = [...PAGES, { name: 'styleguide', url: '/styleguide.html' }];

// The phone-overflow-sweep fix set (2026-07): pages that clipped at
// 320-class widths get pinned there too. Contact stays 375-only — its
// Turnstile widget's fixed ~300px width clips a few px of widget
// chrome at 320, accepted (codebase-issues #146).
const PHONE_SE_PAGES = [
    '/tools/bacnet-objects.html',
    '/tools/modbus-functions.html',
    '/tools/modbus-register-viewer.html',
    '/tools/electrical-quick-calc.html',
    '/education/bacnet-mstp.html',
    '/education/vfds.html',
    '/education/balancing.html',
    '/education/equipment-staging.html',
    '/simulators/vfd-mock.html',
    '/practice/wiresheet-traces.html',
    '/styleguide.html',
];

// Overflow that is by design and must not fail the sweep:
// - input/textarea/select scroll their value natively;
// - .sr-only is the clip-rect screen-reader utility;
// - .hp-field is the contact form's off-screen honeypot;
// - .cf-turnstile is the fixed-width Cloudflare widget (see #146);
// - .ddcw-offprog.is-empty is the workbench off-program window
//   collapsed to a 1px overflow-hidden box while every point follows
//   the program — its label is clipped BY DESIGN (the workbench pages'
//   own hand-written sweeps carry the same exemption);
// - anything inside a .table-scroll wrapper scrolls on purpose.
const INTENTIONAL = 'input, textarea, select, .sr-only, .hp-field, .cf-turnstile, '
    + '.ddcw-offprog.is-empty';

// Report every element whose content is genuinely cut off: wider
// content than box, overflow-x hidden/clip, not on the intentional
// list. Non-default tab panes and closed <details> are forced open
// first — the worst historical offender (the BACnet Property IDs
// table) lived in a non-default tab.
async function clippedOffenders(page) {
    return page.evaluate((intentional) => {
        document.querySelectorAll('.tab-pane').forEach(p => p.classList.add('active'));
        document.querySelectorAll('details').forEach(d => { d.open = true; });
        const out = [];
        const doc = document.documentElement;
        if (doc.scrollWidth > window.innerWidth + 1) {
            out.push(`document scrolls sideways (${doc.scrollWidth} > ${window.innerWidth})`);
        }
        for (const el of document.querySelectorAll('body *')) {
            if (el.clientWidth === 0 || el.scrollWidth <= el.clientWidth + 2) continue;
            if (el.matches(intentional) || el.closest('.table-scroll')) continue;
            // The status strip's live line is one line by design: the frame
            // cuts it with an ellipsis, whether the frame wrote it or the page.
            if (el.matches('#wk-st-live > span') && getComputedStyle(el).textOverflow === 'ellipsis') continue;
            // A box kept for screen readers and hidden from sight (1px,
            // clipped to nothing) shows no content, so it cuts none.
            if (el.clientWidth <= 1 && getComputedStyle(el).clipPath === 'inset(50%)') continue;
            const ox = getComputedStyle(el).overflowX;
            if (ox !== 'hidden' && ox !== 'clip') continue;
            let name = el.tagName.toLowerCase();
            if (el.id) name += '#' + el.id;
            else if (el.classList.length) name += '.' + [...el.classList].slice(0, 3).join('.');
            out.push(`${name} clips ${el.scrollWidth}px into ${el.clientWidth}px`);
        }
        return out;
    }, INTENTIONAL);
}

// frame-tool.js fits the read-out rows a frame after the web fonts arrive.
async function waitForRowFit(page) {
    await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
}

test.describe('no clipped sideways overflow at 375 (every page)', () => {
    test.use({ viewport: PHONE });
    for (const { name, url } of SWEEP_PAGES) {
        test(`${name} fits at 375`, async ({ page }) => {
            await page.goto(url, url === '/contact.html'
                ? { waitUntil: 'domcontentloaded' } : undefined);
            await waitForRowFit(page);
            expect(await clippedOffenders(page), `${url} clips content at 375px`).toEqual([]);
        });
    }
});

test.describe('no clipped sideways overflow at 320 (fixed cluster)', () => {
    test.use({ viewport: PHONE_SE });
    for (const url of PHONE_SE_PAGES) {
        test(`${url} fits at 320`, async ({ page }) => {
            await page.goto(url);
            await waitForRowFit(page);
            expect(await clippedOffenders(page), `${url} clips content at 320px`).toEqual([]);
        });
    }
});

// gridTemplateColumns computes to a space-separated track list
// ("293px" collapsed, "82.6px 82.6px 82.6px" not) — count the tracks.
async function gridTrackCount(page, selector) {
    return page.$eval(selector, el =>
        getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length);
}

test.describe('phone collapse contracts (375×667)', () => {
    test.use({ viewport: PHONE });

    test('pid-tuner: sliders stack, equipment strip stacks, spoiler table fits', async ({ page }) => {
        await page.goto('/simulators/pid-tuner.html');

        // The three tuning sliders collapse to one full-width column
        // (pre-#23 this computed three ~82px columns).
        expect(await gridTrackCount(page, '.pid-controls')).toBe(1);

        // The controller → scene → sensor strip goes vertical at ≤700px.
        await expect(page.locator('.pid-eq-row').first()).toHaveCSS('flex-direction', 'column');

        // The narrow-width canvas + ref-table overrides apply (both were
        // dead on source order pre-#23). The tuner's trend carries an
        // output strip under it, so its page CSS sets 330px, and 290px at
        // phone width, over the shared 260 / 200px chart height.
        await expect(page.locator('.sim-canvas-wrap canvas').first()).toHaveCSS('height', '290px');
        const spoiler = page.locator('.pid-spoiler');
        await spoiler.locator('summary').click();
        // 0.78rem = 12.48px — the phone shrink was retuned from 0.76rem
        // when #290 put a 0.78rem floor under prose-length text. The
        // assertion is that the ≤620px override APPLIES at all (it was
        // dead on source order pre-#23); the literal tracks that floor.
        await expect(spoiler.locator('.ref-table')).toHaveCSS('font-size', '12.48px');

        // Audit #26: the open spoiler's 4-column table must not bleed
        // through the card border — it either fits or scrolls inside
        // its .table-scroll wrapper.
        const fits = await spoiler.locator('.table-scroll').evaluate(el =>
            el.scrollWidth <= el.clientWidth || getComputedStyle(el).overflowX === 'auto');
        expect(fits).toBe(true);
    });

    test('tool column grids collapse to a single stack', async ({ page }) => {
        // 2-col (collapses ≤900px) — signal-scaling is the canonical tool.
        await page.goto('/tools/signal-scaling.html');
        expect(await gridTrackCount(page, '.tool-body-2col')).toBe(1);

        // 3-col (collapses ≤1000px).
        await page.goto('/tools/thermistor-calculator.html');
        expect(await gridTrackCount(page, '.tool-body-3col')).toBe(1);
    });

    test('no sideways scroll on representative content pages', async ({ page }) => {
        for (const path of [
            '/simulators/pid-tuner.html',
            '/tools/signal-scaling.html',
            '/education/hydronic-loops.html',
        ]) {
            await page.goto(path);
            const widths = await page.evaluate(() => ({
                scroll: document.documentElement.scrollWidth,
                client: document.documentElement.clientWidth,
            }));
            expect(widths.scroll, `${path} must not scroll sideways`).toBeLessThanOrEqual(widths.client);
        }
    });
});

// The desktop side of the same contracts — guards against the inverse
// regression (a fold-in accidentally collapsing wide layouts).
test.describe('desktop keeps the multi-column layouts (1280×720)', () => {
    test('grids stay multi-column and the strip stays horizontal', async ({ page }) => {
        await page.goto('/simulators/pid-tuner.html');
        expect(await gridTrackCount(page, '.pid-controls')).toBe(3);
        await expect(page.locator('.pid-eq-row').first()).toHaveCSS('flex-direction', 'row');

        await page.goto('/tools/signal-scaling.html');
        expect(await gridTrackCount(page, '.tool-body-2col')).toBe(2);

        await page.goto('/tools/thermistor-calculator.html');
        expect(await gridTrackCount(page, '.tool-body-3col')).toBe(3);
    });
});

test('simulator grids fit beside the tree and at the scaled rail boundary', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 900 });
    await page.goto('/simulators/find-a-fault.html');
    await page.locator('#wk-pane-fold').click();
    await expect(page.locator('#wk-nav')).toBeVisible();
    expect.soft(await gridTrackCount(page, '#nfi-game')).toBe(1);
    const rows = await page.evaluate(() => ['stage', 'nav', 'ev'].map(name => {
        const style = getComputedStyle(document.querySelector('.nfi-pane-' + name));
        return [style.gridColumnStart, style.gridRowStart];
    }));
    expect.soft(rows).toEqual([['1', '1'], ['1', '2'], ['1', '3']]);

    await page.setViewportSize({ width: 900, height: 900 });
    await page.goto('/simulators/vfd-mock.html');
    await expect(page.locator('#wk-nav')).toBeVisible();
    expect.soft(await gridTrackCount(page, '.vfdm-grid')).toBe(1);

    await page.locator('#wk-pane-fold').click();
    await page.setViewportSize({ width: 2199, height: 900 });
    await page.goto('/simulators/ddc-workbench.html');
    await expect(page.locator('html')).toHaveAttribute('data-tree', 'shut');
    expect(await gridTrackCount(page, '#tab-unit.active')).toBe(2);
});

// tools.css 2f: a pick list whose choices are whole phrases takes the whole
// row under its label. The remaining cuts must match the field and width
// exactly so a list that starts fitting comes off the exception list.
// What a list needs is its longest choice's text set in the list's own
// font, plus the list's padding (the arrow's room) and border. The test
// browser rounds each glyph's advance to a whole pixel, and the lists are
// set in the mono face, 0.6em a glyph: at 14px that is 8px a glyph here
// against 8.4px in a browser that does not round, 12.8px short on a list
// of 32 characters. So these run in a browser of their own launched with
// --font-render-hinting=none, checked before they measure.
const LONG_LISTS = [
    ['/tools/coil-freeze-risk.html', ['cfr-mat-mode', 'cfr-flow']],
    ['/tools/duct-sizer.html', ['dz-solve', 'dz-r-solve']],
    ['/tools/pid-parameter-translator.html', ['ppt-form']],
    ['/tools/minimum-outdoor-air.html', ['vo-occupancy', 'vo-ez']],
    ['/tools/duct-traverse.html', ['tr-t-type', 'tr-a-solve']],
    ['/tools/psychrometric-chart.html', ['oa-mode']],
];
const LONG_LIST_ARGS = ['--font-render-hinting=none'];

// The browser really does leave glyph advances unrounded (above).
async function expectUnroundedGlyphs(page) {
    const w = await page.evaluate(() => {
        const s = document.createElement('span');
        s.style.cssText = 'position: absolute; white-space: pre; font-family: var(--mono); font-size: 14px;';
        s.textContent = 'MMMMMMMMMM';
        document.body.appendChild(s);
        const r = s.getBoundingClientRect().width;
        s.remove();
        return r;
    });
    expect(w, 'ten mono glyphs at 14px, advances not rounded').toBeCloseTo(84, 1);
}

// A list in a tab that is not in front: bring its tab forward first.
async function bringListForward(page, id) {
    await page.evaluate((id) => {
        const pane = document.getElementById(id).closest('.tab-pane');
        if (pane && !pane.classList.contains('active')) {
            pane.closest('.tool-card').querySelector(`[data-tab="${pane.id.replace(/^tab-/, '')}"]`).click();
        }
    }, id);
}

// The list's own width, and the width its longest choice needs.
function measureList(page, id) {
    return page.evaluate((id) => {
        const sel = document.getElementById(id);
        const cs = getComputedStyle(sel);
        const probe = document.createElement('span');
        probe.style.cssText = 'position:absolute;left:-9999px;top:0;white-space:pre;';
        for (const p of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'textTransform', 'wordSpacing']) probe.style[p] = cs[p];
        document.body.appendChild(probe);
        let need = 0, longest = '';
        for (const o of sel.options) {
            probe.textContent = o.textContent;
            const w = probe.getBoundingClientRect().width;
            if (w > need) { need = w; longest = o.textContent; }
        }
        probe.remove();
        const px = (v) => parseFloat(v) || 0;
        need += px(cs.paddingLeft) + px(cs.paddingRight) + px(cs.borderLeftWidth) + px(cs.borderRightWidth);
        return { width: sel.getBoundingClientRect().width, need, longest };
    }, id);
}

const KNOWN_CUTS = [
    // The missing-side choice spells out both inputs to the calculation.
    { id: 'dz-r-solve', widths: [1024, 1280] },
    // The series form describes the derivative stage in the same choice.
    { id: 'ppt-form', widths: [1024] },
];
for (const width of [1024, 1280, 1366]) {
    test(`the named long pick lists have only the known cuts at ${width}x768`, async ({ playwright, baseURL }) => {
        const browser = await playwright.chromium.launch({ args: LONG_LIST_ARGS });
        try {
            const context = await browser.newContext({ baseURL, viewport: { width, height: 768 } });
            const page = await context.newPage();
            const short = [];
            const cuts = [];
            let checked = false;
            for (const [url, ids] of LONG_LISTS) {
                await page.goto(url);
                await page.evaluate(() => document.fonts.ready);
                if (!checked) {
                    await expectUnroundedGlyphs(page);
                    checked = true;
                }
                for (const id of ids) {
                    await bringListForward(page, id);
                    const r = await measureList(page, id);
                    expect(r.width, `${url} #${id} is on screen`).toBeGreaterThan(0);
                    if (r.need > r.width + 0.5) {
                        cuts.push(id);
                        short.push(`${url} #${id}: ${r.width.toFixed(1)} px for "${r.longest}", which needs ${r.need.toFixed(1)}`);
                    }
                }
            }
            const expected = KNOWN_CUTS.filter(cut => cut.widths.includes(width)).map(cut => cut.id);
            expect(cuts.sort(), short.join('\n')).toEqual(expected.sort());
        } finally {
            await browser.close();
        }
    });
}

// tools.css 2g: on a phone these lists take the whole row under their label
// as well, and above phone width they sit beside it. Measured as above.
const PHONE_LISTS = [
    ['/tools/modbus-register-viewer.html', ['mod-signed', 'mod-table']],
    ['/tools/economizer-ratio.html', ['er-h-oa-mode', 'er-h-ra-mode']],
    ['/tools/air-mixing.html', ['am-flow-s1-mode', 'am-flow-s2-mode', 'am-flow-s3-mode', 'am-frac-s1-mode', 'am-frac-s2-mode', 'am-frac-s3-mode']],
    ['/tools/coil-sizing.html', ['cs-cap-ent-mode', 'cs-cap-lvg-mode', 'cs-lvg-ent-mode']],
    ['/tools/coil-freeze-risk.html', ['cfr-service', 'cfr-fluid']],
    ['/tools/power-energy-converter.html', ['pe-conv-unit', 'pe-br-solve']],
    ['/tools/valve-cv.html', ['cv-solve']],
    ['/tools/airflow.html', ['vp-k-solve']],
    ['/tools/equipment-airflow.html', ['ea-dx-stage-mode', 'ea-gx-mode']],
    ['/tools/voltage-drop.html', ['vd-type']],
    ['/tools/electrical-quick-calc.html', ['eq-ac-phase', 'eq-motor-phase']],
];

// The cards rise in on load: wait for that to end before reading a box.
function cardsSettled(page) {
    return page.evaluate(() => Promise.all(document.getAnimations()
        .filter((a) => a instanceof CSSAnimation && Number.isFinite(a.effect.getComputedTiming().endTime))
        .map((a) => a.finished.catch(() => {}))));
}

// Where the list stands: 'under' its label across the whole row, or 'beside'
// it on one line. Anything else comes back as the boxes themselves.
function listPlace(page, id) {
    return page.evaluate((id) => {
        const sel = document.getElementById(id);
        const row = sel.closest('.ps-row');
        const cs = getComputedStyle(row);
        const s = sel.getBoundingClientRect(), r = row.getBoundingClientRect();
        const l = row.querySelector(':scope > .ps-label').getBoundingClientRect();
        const inner = r.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        if (s.width > 0 && s.top >= l.bottom && Math.abs(s.width - inner) < 1) return 'under';
        if (l.width > 0 && s.left >= l.right && s.top < l.bottom && l.top < s.bottom) return 'beside';
        return JSON.stringify({ list: s, label: l, row: r });
    }, id);
}

for (const width of [360, 390]) {
    test(`the phone's own-line pick lists show their longest choice at ${width}px`, async ({ playwright, baseURL }) => {
        const browser = await playwright.chromium.launch({ args: LONG_LIST_ARGS });
        try {
            const context = await browser.newContext({ baseURL, viewport: { width, height: 844 } });
            const page = await context.newPage();
            const short = [];
            for (const [url, ids] of PHONE_LISTS) {
                await page.goto(url);
                await page.evaluate(() => document.fonts.ready);
                if (url === PHONE_LISTS[0][0]) await expectUnroundedGlyphs(page);
                for (const id of ids) {
                    await bringListForward(page, id);
                    await cardsSettled(page);
                    const r = await measureList(page, id);
                    expect(r.width, `${url} #${id} is on screen`).toBeGreaterThan(0);
                    if (r.need > r.width + 0.5) short.push(`${url} #${id}: ${r.width.toFixed(1)} px for "${r.longest}", which needs ${r.need.toFixed(1)}`);
                }
            }
            expect(short, short.join('\n')).toEqual([]);
        } finally {
            await browser.close();
        }
    });
}

for (const [from, to, before, after] of [[768, 390, 'beside', 'under'], [390, 621, 'under', 'beside']]) {
    test(`the phone's own-line pick lists change shape from ${from}px to ${to}px without a reload`, async ({ page }) => {
        for (const [url, ids] of PHONE_LISTS) {
            await page.setViewportSize({ width: from, height: 844 });
            await page.goto(url);
            await page.evaluate(() => document.fonts.ready);
            for (const id of ids) {
                await page.setViewportSize({ width: from, height: 844 });
                await bringListForward(page, id);
                await cardsSettled(page);
                await expect.poll(() => listPlace(page, id), `${url} #${id} at ${from}px`).toBe(before);
                await page.setViewportSize({ width: to, height: 844 });
                await expect.poll(() => listPlace(page, id), `${url} #${id} at ${to}px`).toBe(after);
            }
        }
    });
}
