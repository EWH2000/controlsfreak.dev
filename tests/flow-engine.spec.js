'use strict';
// Functional assertions for /scripts/flow-engine.js (audit-2026-06
// #43): the engine fails soft by design, so a de-registered path
// produces zero errors and the suite previously had zero assertions
// against it. Locator counts are scoped to `main`.

const { test, expect } = require('@playwright/test');

// Engine constant (flow-engine.js SPACING) — particle count per path
// is floor(length / (SPACING / density)).
const SPACING = 34;

test('hydronic-loops: all three main diagrams get pools with particles', async ({ page }) => {
    await page.goto('/education/hydronic-loops.html');
    await expect(page.locator('main svg.flow-active')).toHaveCount(3);
    const circles = await page.locator('main g.flow-particles circle').count();
    expect(circles).toBeGreaterThan(0);
});

test('load-piping: both halves of the converging-tee split are pooled', async ({ page }) => {
    // The documented gotcha: a diverting-valve tee must be drawn as two
    // segments (coil-to-tee + bypass-to-tee). If either half loses its
    // registration the engine stays silent — pin both.
    await page.goto('/education/load-piping.html');

    const tee = await page.evaluate((SPACING) => {
        const coil = document.querySelector('main [id^="lp-3wd-coil-to-tee"]');
        const bypass = document.querySelector('main [id^="lp-3wd-bypass-to-tee"]');
        if (!coil || !bypass) return { found: false };
        const svg = coil.ownerSVGElement;
        // Expected pool size for every annotated path in this SVG, from
        // the engine's documented count formula.
        let expected = 0;
        svg.querySelectorAll('[data-flow]').forEach((el) => {
            let density = parseFloat(el.getAttribute('data-flow-density'));
            if (!isFinite(density) || density <= 0 || density > 1) density = 1;
            expected += Math.floor(el.getTotalLength() / (SPACING / density));
        });
        const perHalf = [coil, bypass].map((el) => {
            let density = parseFloat(el.getAttribute('data-flow-density'));
            if (!isFinite(density) || density <= 0 || density > 1) density = 1;
            return Math.floor(el.getTotalLength() / (SPACING / density));
        });
        return {
            found: true,
            coilFlow: coil.getAttribute('data-flow'),
            bypassFlow: bypass.getAttribute('data-flow'),
            expected,
            perHalf,
            circles: svg.querySelectorAll('g.flow-particles circle').length,
            flowActive: svg.classList.contains('flow-active'),
        };
    }, SPACING);

    expect(tee.found, 'both tee-half ids must exist').toBe(true);
    expect(tee.coilFlow, 'coil half carries data-flow').toBeTruthy();
    expect(tee.bypassFlow, 'bypass half carries data-flow').toBeTruthy();
    expect(tee.flowActive).toBe(true);
    // Each half is long enough to carry at least one particle, and the
    // SVG's actual circle count matches the engine's formula across all
    // its annotated paths — a silently-dropped half breaks the equality.
    expect(tee.perHalf[0]).toBeGreaterThan(0);
    expect(tee.perHalf[1]).toBeGreaterThan(0);
    expect(tee.circles).toBe(tee.expected);
});

test('a lesson that leans on the frame\'s init animates even when the frame\'s wiring throws', async ({ page }) => {
    // controller-wiring has flow markup and no FlowEngine.init() of its own,
    // so frame.js's call is its only one. A browser whose MediaQueryList has
    // no addEventListener (only the older addListener) makes the frame's
    // wiring throw; the engine itself falls back to addListener.
    await page.addInitScript(() => {
        Object.defineProperty(MediaQueryList.prototype, 'addEventListener', { value: undefined, configurable: true, writable: true });
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e));
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/education/controller-wiring.html');
    expect(await page.evaluate(() => /FlowEngine\.init\(/.test([...document.scripts].filter((s) => !s.src).map((s) => s.textContent).join('\n'))),
        'the page makes no call of its own').toBe(false);
    await expect.poll(() => errors.some(e =>
        /addEventListener is not a function/.test(e.message) && /\/scripts\/frame\.js[?:]/.test(e.stack)
    ), { message: 'the frame\'s wiring did throw' }).toBe(true);
    await expect(page.locator('main svg.flow-active').first()).toBeAttached();
    expect(await page.locator('main g.flow-particles circle').count()).toBeGreaterThan(0);
});

test('the tree and the Menu key work when the engine\'s init throws', async ({ page }) => {
    // economizers has a data-pulse wire, and the engine needs
    // IntersectionObserver for it: without the API every init() throws,
    // the frame's own call included.
    await page.addInitScript(() => { delete window.IntersectionObserver; });
    const thrown = [];
    page.on('pageerror', (e) => thrown.push(e.message));
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/education/economizers.html');
    expect(thrown.join('\n'), 'the page\'s own init() did throw').toContain('IntersectionObserver is not defined');

    const root = page.locator('html');
    const fold = page.locator('#wk-pane-fold');
    await expect(root).not.toHaveAttribute('data-tree', 'shut');
    await fold.click();
    await expect(root).toHaveAttribute('data-tree', 'shut');
    await fold.press('Enter');
    await expect(root).not.toHaveAttribute('data-tree', 'shut');

    // The phone layout, reached by a resize and then by a load.
    await page.setViewportSize({ width: 390, height: 844 });
    const menu = page.locator('#wk-menu');
    const sheet = page.locator('#wk-sheet');
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await expect(sheet).toBeVisible();
    await page.reload();
    await expect(sheet).toBeHidden();
    await menu.press('Enter');
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await expect(sheet).toBeVisible();
});

// Finds each named path's own circles and keeps them on window.__dots, so
// a later read is of the same nodes. A full init() appends the pools in
// document order, floor(length / spacing) circles each; that every circle
// picked lies on its path is checked, so a wrong pick cannot pass.
async function holdDots(page, ids) {
    return page.evaluate(({ ids, SPACING }) => {
        window.__dots = {};
        const svg = document.getElementById(ids[0]).ownerSVGElement;
        const circles = [...svg.querySelectorAll('g.flow-particles circle')];
        let next = 0;
        let strays = 0;
        svg.querySelectorAll('[data-flow]').forEach((el) => {
            let density = parseFloat(el.getAttribute('data-flow-density'));
            if (!isFinite(density) || density <= 0 || density > 1) density = 1;
            const length = el.getTotalLength();
            const count = Math.floor(length / (SPACING / density));
            const own = circles.slice(next, next + count);
            next += count;
            if (!ids.includes(el.id)) return;
            window.__dots[el.id] = own;
            own.forEach((c) => {
                let near = Infinity;
                for (let d = 0; d <= length; d += 0.5) {
                    const p = el.getPointAtLength(d);
                    near = Math.min(near, Math.hypot(p.x - c.cx.baseVal.value, p.y - c.cy.baseVal.value));
                }
                if (near > 0.5) strays++;
            });
        });
        return { strays, unclaimed: circles.length - next };
    }, { ids, SPACING });
}
const dotFills = (page) => page.evaluate(() => Object.fromEntries(Object.entries(window.__dots)
    .map(([id, own]) => [id, own.map((c) => (c.isConnected ? c.getAttribute('fill') : 'gone'))])));

test('load-piping: the closed bypass draws no dots at load, while its read-out says 0', async ({ page }) => {
    const ids = ['lp-w-svg-bypass-up', 'lp-w-svg-bypass-down'];
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/education/load-piping.html');
    expect(await holdDots(page, ids)).toEqual({ strays: 0, unclaimed: 0 });
    await expect(page.locator('#lp-w-bypass-flow')).toHaveText('0');
    const atLoad = await dotFills(page);
    for (const id of ids) {
        expect(atLoad[id].length, id + ' has dots').toBeGreaterThan(0);
        expect(new Set(atLoad[id]), id).toEqual(new Set(['transparent']));
    }

    // Water through the bypass brings the same dots back.
    await page.locator('[data-bypass="on"]').click();
    await page.locator('#lp-w-demand-slider').press('Home');
    await expect(page.locator('#lp-w-bypass-flow')).not.toHaveText('0');
    const flowing = await dotFills(page);
    for (const id of ids) expect(new Set(flowing[id]), id).toEqual(new Set(['var(--blue)']));
});

test('hydronic-loops: the primary and supply dots have the pipe\'s colour from load', async ({ page }) => {
    const ids = ['d3-primary-loop', 'd3-system-supply', 'd3-load-a-supply', 'd3-load-b-supply'];
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/education/hydronic-loops.html');
    expect(await holdDots(page, ids)).toEqual({ strays: 0, unclaimed: 0 });
    const atLoad = await dotFills(page);
    for (const id of ids) {
        expect(atLoad[id].length, id + ' has dots').toBeGreaterThan(0);
        expect(new Set(atLoad[id]), id).toEqual(new Set([await page.locator('#' + id).getAttribute('stroke')]));
    }
    // There and back, so the page colours the dots again for the same speed.
    const slider = page.locator('#d3-w-slider');
    const hz = await slider.inputValue();
    await slider.press('ArrowRight');
    expect(await slider.inputValue()).not.toBe(hz);
    await slider.press('ArrowLeft');
    expect(await slider.inputValue()).toBe(hz);
    expect(await dotFills(page)).toEqual(atLoad);
});

test('reduced motion: zero particles, zero flow-active', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/education/hydronic-loops.html');
    await expect(page.locator('g.flow-particles circle')).toHaveCount(0);
    await expect(page.locator('svg.flow-active')).toHaveCount(0);
});

test('air-handlers: air-type pools inherit each duct\'s stroke', async ({ page }) => {
    // data-flow="air" has no fixed fill constant — the particle color is
    // read from the element's stroke attribute at pool build (one type
    // serves OA/RA/SA/EA). Pin (1) every diagram on the page pools up,
    // (2) the stroke-derived fills actually land on particles (teal OA,
    // text-dim EA — colors no water/current type produces), and (3) the
    // engine's count formula holds across the mixed-density air paths of
    // the main air-path diagram.
    await page.goto('/education/air-handlers.html');
    await expect(page.locator('main svg.flow-active')).toHaveCount(4);

    const oa = await page.locator('main g.flow-particles circle[fill="var(--teal)"]').count();
    const ea = await page.locator('main g.flow-particles circle[fill="var(--text-dim)"]').count();
    expect(oa, 'OA duct particles carry the teal stroke').toBeGreaterThan(0);
    expect(ea, 'EA duct particles carry the text-dim stroke').toBeGreaterThan(0);

    const d1 = await page.evaluate((SPACING) => {
        const probe = document.querySelector('main [id^="ah-d1"]');
        if (!probe) return { found: false };
        const svg = probe.ownerSVGElement;
        let expected = 0;
        svg.querySelectorAll('[data-flow]').forEach((el) => {
            let density = parseFloat(el.getAttribute('data-flow-density'));
            if (!isFinite(density) || density <= 0 || density > 1) density = 1;
            expected += Math.floor(el.getTotalLength() / (SPACING / density));
        });
        return {
            found: true,
            expected,
            circles: svg.querySelectorAll('g.flow-particles circle').length,
        };
    }, SPACING);
    expect(d1.found, 'the air-path diagram ids exist').toBe(true);
    expect(d1.circles).toBe(d1.expected);
});

test('refrigerant hot-side particles keep their colour and count across a resize', async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 900 });
    await page.goto('/education/refrigerant-cycle-basics.html');
    const hot = page.locator('main g.flow-particles circle[fill="var(--heat)"]');
    const before = await hot.count();
    expect(before).toBeGreaterThan(0);
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(hot).toHaveCount(before);
});

test('the rAF loop starts on a visible diagram and animates particles (#113)', async ({ page }) => {
    // The loop now only runs while there's visible work (it suspends when
    // idle and resumes via the IO 'intersecting' callback / firePulse). The
    // load-bearing risk is that the IO-gated startLoop never fires — so pin
    // that a visible diagram's particle actually MOVES over a short window.
    await page.goto('/education/hydronic-loops.html');
    await expect(page.locator('main g.flow-particles circle').first()).toBeAttached();
    // The first diagram can start below the first screen, where its loop
    // is asleep by design: bring it into view before sampling.
    await page.locator('main g.flow-particles circle').first()
        .evaluate((c) => c.ownerSVGElement.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(300);

    const posAt = () => page.evaluate(() => {
        const c = document.querySelector('main g.flow-particles circle');
        return c ? [parseFloat(c.getAttribute('cx')), parseFloat(c.getAttribute('cy'))] : null;
    });
    const a = await posAt();
    await page.waitForTimeout(350);              // 30 px/s → ~10 px of travel
    const b = await posAt();
    expect(a, 'a particle exists on a visible diagram').not.toBeNull();
    const moved = Math.hypot(b[0] - a[0], b[1] - a[1]);
    expect(moved, 'the particle moved → the loop is running').toBeGreaterThan(0.5);
});

// ── Education content pools, now tabled too (codebase-issues #202) ──
// Education lessons opt into the point table via
// `data-flow-static="true"`. A wrong or stale table strands particles beside
// the pipe, and counts / colours / movement all still assert green while
// it does. `flowStaticGuard` (.eleventy.js) pins that the ATTRIBUTE is
// present; this pins that the resulting geometry is right.
//
// Measured by sampling each element's LIVE geometry with
// getPointAtLength, including orthogonal `<path>` runs. The cost is a quantisation
// floor: a 0.5-unit sample pitch puts a point that is exactly ON the
// geometry up to 0.25 units from its nearest sample, so the threshold
// covers that plus the engine's own 0.1-unit coordinate rounding.
const SAMPLE_PITCH = 0.5;

test('education flow particles sit ON their tabled path (#202)', async ({ page }) => {
    await page.goto('/education/hydronic-loops.html');
    await expect(page.locator('main g.flow-particles circle').first()).toBeAttached();

    const probe = await page.evaluate((pitch) => {
        const distTo = (el, x, y) => {
            const len = el.getTotalLength();
            const n = Math.max(1, Math.ceil(len / pitch));
            let best = Infinity;
            for (let i = 0; i <= n; i++) {
                const p = el.getPointAtLength((i / n) * len);
                const d = Math.hypot(p.x - x, p.y - y);
                if (d < best) best = d;
            }
            return best;
        };
        const flows = Array.from(document.querySelectorAll('main [data-flow]'));
        let checked = 0;
        let maxDist = 0;
        document.querySelectorAll('main svg.flow-active').forEach((svg) => {
            const mine = flows.filter((el) => el.ownerSVGElement === svg);
            if (!mine.length) return;
            svg.querySelectorAll('g.flow-particles circle[r="3"]').forEach((c) => {
                const x = c.cx.baseVal.value;
                const y = c.cy.baseVal.value;
                let best = Infinity;
                mine.forEach((el) => { best = Math.min(best, distTo(el, x, y)); });
                checked++;
                if (best > maxDist) maxDist = best;
            });
        });
        return {
            checked,
            maxDist,
            flow: flows.length,
            tabled: flows.filter((el) => el.getAttribute('data-flow-static') === 'true').length,
        };
    }, SAMPLE_PITCH);

    // Anti-vacuity, both halves: the page must still HAVE content flow
    // paths, and they must still be opted in. If the flag is ever
    // dropped here this test would otherwise keep passing on the live
    // read and quietly stop testing the table.
    expect(probe.flow, 'the page still has content flow paths').toBeGreaterThan(0);
    expect(probe.tabled, 'and every one is still opted into the point table').toBe(probe.flow);
    expect(probe.checked, 'a meaningful number of particles were measured').toBeGreaterThan(50);
    expect(probe.maxDist, 'every particle is on one of its own SVG flow paths').toBeLessThan(0.3);
});
