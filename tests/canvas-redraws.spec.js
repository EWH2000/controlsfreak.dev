// When three pages repaint their canvas: the Psychrometric Chart
// (#psy-canvas), the staging sequencer (#stg-canvas) and the refrigerant
// loop (#rl-plot).
//
// Each page repaints from a window `resize` listener, once per animation
// frame, and from a ResizeObserver on the canvas, which skips a box that is
// already painted. Each also repaints once when the web fonts have arrived.
//
// What this holds:
//   1. while the window is resized in steps, no frame paints a canvas twice,
//      every step paints it, and its bitmap ends matched to its box;
//   2. a canvas painted before the web fonts arrived is painted again with
//      them, and shows what a repaint for the same state shows;
//   3. the chart's floating state-point chip keeps its place beside its node
//      when the chart's box changes under a mouse that stays still: the tree
//      folded or opened with its key, and a window resize.
// 1. and 2. run with reduced motion, where the staging sequencer stays
// paused and paints only when something asks it to.
'use strict';

const { test, expect } = require('@playwright/test');

const CANVASES = [
    ['/tools/psychrometric-chart.html', 'psy-canvas'],
    ['/simulators/staging-sequencer.html', 'stg-canvas'],
    ['/simulators/refrigerant-loop.html', 'rl-plot'],
];

const twoFrames = (page) => page.evaluate(() =>
    new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

for (const [url, id] of CANVASES) {
    test(`1. ${url} paints its canvas once per frame while the window is resized`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        // Each full paint starts with one clearRect: log the frame it ran in.
        // The counter's callback is always the first of its frame, and an
        // observer runs later in the same frame, so both get one number.
        await page.addInitScript(() => {
            window.__paints = [];
            let frame = 0;
            const tick = () => { frame++; requestAnimationFrame(tick); };
            requestAnimationFrame(tick);
            const clearRect = CanvasRenderingContext2D.prototype.clearRect;
            CanvasRenderingContext2D.prototype.clearRect = function (...args) {
                window.__paints.push([this.canvas.id, frame]);
                return clearRect.apply(this, args);
            };
        });
        await page.setViewportSize({ width: 1366, height: 800 });
        await page.goto(url);
        await page.evaluate(() => document.fonts.ready);
        // four runs of steps, all below the widths where the page is zoomed
        for (const [from, to] of [[1366, 1326], [1000, 920], [768, 728], [420, 360]]) {
            await page.setViewportSize({ width: from, height: 800 });
            await twoFrames(page);
            await twoFrames(page);
            await page.evaluate(() => { window.__paints = []; });
            let steps = 0;
            for (let width = from - 8; width >= to; width -= 8) {
                await page.setViewportSize({ width, height: 800 });
                await twoFrames(page);
                steps++;
            }
            const run = await page.evaluate((id) => {
                const perFrame = {};
                window.__paints.filter((p) => p[0] === id).forEach((p) => { perFrame[p[1]] = (perFrame[p[1]] || 0) + 1; });
                const c = document.getElementById(id);
                const scale = devicePixelRatio * (c.currentCSSZoom || 1);
                return {
                    counts: Object.values(perFrame),
                    off: Math.max(Math.abs(c.width - c.clientWidth * scale), Math.abs(c.height - c.clientHeight * scale)),
                };
            }, id);
            const where = `${from} to ${to}`;
            expect(run.counts.length, `${where}: every step paints`).toBeGreaterThanOrEqual(steps);
            expect(Math.max(...run.counts), `${where}: most paints in one frame`).toBe(1);
            expect(run.off, `${where}: the bitmap matches its box`).toBeLessThanOrEqual(1);
        }
    });

    test(`2. ${url} repaints its canvas when the web fonts arrive after the first paint`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.setViewportSize({ width: 1366, height: 800 });
        // The fonts are held until the page has painted without them.
        let release;
        const held = new Promise((r) => { release = r; });
        await page.route('**/assets/fonts/**', async (route) => { await held; await route.continue(); });
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        const picture = () => page.evaluate((id) => document.getElementById(id).toDataURL(), id);
        await twoFrames(page);
        await twoFrames(page);
        expect(await page.evaluate(() => document.fonts.status), 'sanity: the fonts are held').toBe('loading');
        const without = await picture();

        release();
        await page.waitForFunction(() => document.readyState === 'complete' && document.fonts.status === 'loaded');
        await twoFrames(page);
        const settled = await picture();
        await page.evaluate(() => window.dispatchEvent(new Event('resize')));
        await twoFrames(page);
        const repainted = await picture();
        expect(repainted === without, 'sanity: the web font changes the picture').toBe(false);
        expect(settled === repainted, 'settled, the canvas is painted in the web font').toBe(true);
    });
}

// The chip's gaps from the outside-air node: its left edge, and whichever of
// its foot and its top is nearer (the page puts it under the node where there
// is no room above, as on a small chart). The node is placed in the
// chart's own geometry (drawPsychChart's axes, for the seeded state).
const chipGap = (page) => page.evaluate(() => {
    const c = document.getElementById('psy-canvas');
    const chip = document.getElementById('psy-chip');
    const state = Psychro.solveState('wb', 92, 76, pressFromAltitude(0));
    const base = Math.round(Math.max(10, Math.min(16, c.clientWidth / 52)));
    const w = c.clientWidth - 14 - 5 * base;
    const h = c.clientHeight - 16 - 3 * base;
    const x = 14 + (state.tdb - 30) / (120 - 30) * w;
    const y = 16 + h - state.W / 0.025 * h;
    const nodeY = c.offsetTop + y;
    return {
        shown: !chip.hidden,
        width: c.clientWidth,
        node: { x: x / c.clientWidth, y: y / c.clientHeight },
        left: chip.offsetLeft - c.offsetLeft - x,
        updown: Math.min(Math.abs(nodeY - chip.offsetTop - chip.offsetHeight), Math.abs(chip.offsetTop - nodeY)),
    };
});

for (const [name, width, change] of [
    ['the tree folded with its key at 1366', 1366, (page) => page.keyboard.press('[')],
    ['the tree folded with its key at 1280', 1280, (page) => page.keyboard.press('[')],
    ['the tree opened with its key at 1024', 1024, (page) => page.keyboard.press('[')],
    ['the tree opened with its key at 768', 768, (page) => page.keyboard.press('[')],
    ['the window narrowed from 1366 to 1290', 1366, (page) => page.setViewportSize({ width: 1290, height: 800 })],
]) {
    test(`3. the chart's chip stays beside its node: ${name}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto('/tools/psychrometric-chart.html');
        await page.evaluate(() => document.fonts.ready);
        const canvas = page.locator('#psy-canvas');
        await canvas.evaluate((c) => c.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await twoFrames(page);
        const { node } = await chipGap(page);
        const box = await canvas.boundingBox();
        await page.mouse.move(box.x + node.x * box.width, box.y + node.y * box.height);
        await expect(page.locator('#psy-chip')).toBeVisible();
        const before = await chipGap(page);

        await change(page);
        await expect.poll(async () => Math.abs((await chipGap(page)).width - before.width), { message: 'sanity: the chart changes width' })
            .toBeGreaterThan(20);
        await twoFrames(page);
        const after = await chipGap(page);
        expect(after.shown, 'sanity: the chip is still shown').toBe(true);
        expect(Math.abs(after.left - before.left), 'its left edge, from the node').toBeLessThanOrEqual(1);
        expect(Math.abs(after.updown - before.updown), 'its nearer edge above or below, from the node').toBeLessThanOrEqual(1);
    });
}
