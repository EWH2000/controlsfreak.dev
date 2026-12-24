'use strict';

const { test, expect } = require('@playwright/test');
const LESSON = '/education/analog-sensing.html';
const DESKTOP = { width: 1366, height: 768 };
const PHONE = { width: 390, height: 844 };

test.use({ reducedMotion: 'reduce' });

for (const viewport of [DESKTOP, PHONE]) {
    test(`The outline and live reading position follow the lesson at ${viewport.width}`, async ({ page }) => {
        const phone = viewport === PHONE;
        await page.setViewportSize(viewport);
        await page.goto(LESSON);
        await page.evaluate(() => document.fonts.ready);
        const live = page.locator('#wk-st-live');
        await expect(live).toBeVisible();
        await expect(live).toHaveText(phone ? '0 % read · Opening' : 'Opening · 0 % read');

        const parts = page.locator('main .tool-body > h2.subhead');
        const rows = page.locator('#wk-outline a[data-part]');
        const titles = await parts.allTextContents();
        await expect(rows.locator('.nt-lbl')).toHaveText(titles);
        const figures = await page.locator('main .tool-body > svg.wk-fig').count();
        await expect(page.locator('#wk-outline .wk-ol-sub')).toHaveCount(figures);
        await expect(page.locator('#wk-view')).toContainText(titles.length + ' parts');
        await expect(page.locator('#wk-view')).toContainText(figures + ' diagrams');
        const numbered = page.locator('.wk-fig-head:has(+ svg[data-wk-caption="number"])');
        await expect(numbered).toHaveCount(2);
        await expect(numbered.locator('span')).toHaveCount(0);

        await page.locator('#live-zero').evaluate(el => el.scrollIntoView({ behavior: 'instant' }));
        await expect(rows.filter({ hasText: titles[1] })).toHaveAttribute('aria-current', 'location');
        await expect(page.locator('#wk-outline .is-here[aria-current="location"]')).toHaveAttribute('href', '#live-zero');
        await expect(page.locator('#wk-outline .is-done')).toHaveAttribute('href', '#ranges-scaling');

        // The reading line is three quarters down the view defined by frame-lesson.js.
        const percent = await page.locator('main .tool-body').evaluateAll(bodies => {
            const top = bodies[0].getBoundingClientRect().top;
            const bottom = bodies.at(-1).getBoundingClientRect().bottom;
            const probe = document.createElement('div');
            probe.style.cssText = 'position:fixed;height:var(--nav-h)';
            document.body.appendChild(probe);
            const offset = probe.getBoundingClientRect().height;
            probe.remove();
            const line = offset + (innerHeight - offset - 24) * 0.75;
            return Math.round(100 * (line - top) / (bottom - top));
        });
        await expect(page.locator('#wk-read-pct')).toHaveText(percent + ' %');
        expect(await page.locator('#wk-read-fill').evaluate(el => el.style.width)).toBe(percent + '%');
        const place = `Part 2 of ${titles.length}: ${titles[1]}`;
        const read = percent + ' % read';
        await expect(live).toHaveText(phone ? read + ' · ' + place : place + ' · ' + read);
    });
}

test('Balancing counts every drawing it shows, the boxed valve figures included', async ({ page }) => {
    // Balancing draws its riser bare in the sheet and its three valves each
    // in a box with a caption line (.bal-valve-fig). All four are figures:
    // the view strip counts them, the outline lists them, and each has a strip.
    await page.setViewportSize(DESKTOP);
    await page.goto('/education/balancing.html');
    const drawn = await page.evaluate(() => [...document.querySelectorAll('main .tool-body > svg[role="img"], main .tool-body > .bal-valve-fig > svg[role="img"]')]
        .map((svg) => ({ marked: svg.classList.contains('wk-fig'), title: svg.querySelector('title').textContent })));
    expect(drawn.length, 'the riser and the three valves').toBe(4);
    expect(drawn.filter((d) => !d.marked).map((d) => d.title), 'drawings not marked as figures').toEqual([]);
    await expect(page.locator('#wk-view')).toContainText('4 diagrams');
    const rows = page.locator('#wk-outline .wk-ol-sub');
    await expect(rows).toHaveCount(4);
    const strips = page.locator('main .tool-body > .wk-fig-head');
    await expect(strips).toHaveCount(4);
    expect(await rows.evaluateAll((as) => as.map((a) => a.getAttribute('href'))))
        .toEqual(await strips.evaluateAll((ds) => ds.map((d) => '#' + d.id)));
    // A boxed figure's strip stands right before its box, touching it.
    const gaps = await page.locator('main .tool-body > .wk-fig-head + .bal-valve-fig').evaluateAll((boxes) => boxes.map((box) =>
        box.getBoundingClientRect().top - box.previousElementSibling.getBoundingClientRect().bottom));
    expect(gaps.length, 'three boxed figures').toBe(3);
    for (const gap of gaps) expect(Math.abs(gap)).toBeLessThan(0.5);
});

test('The lesson fold survives reload and a trip through the phone layout', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(LESSON);
    const key = page.locator('#wk-dock-fold');
    const pane = page.locator('#wk-dock-body');
    await expect(pane).toBeVisible();
    await key.click();
    await expect(key).toHaveAttribute('aria-expanded', 'false');
    await expect(pane).toBeHidden();
    expect(await page.evaluate(() => sessionStorage.getItem('cf_lesson_pane'))).toBe('shut');
    await page.reload();
    await expect(key).toHaveAttribute('aria-expanded', 'false');
    await expect(pane).toBeHidden();
    await page.setViewportSize(PHONE);
    await expect(key).toBeHidden();
    await page.setViewportSize(DESKTOP);
    await key.click();
    await expect(key).toHaveAttribute('aria-expanded', 'true');
    await expect(pane).toBeVisible();
});

test('A long opening note moves into the column while a short note stays in the margin', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    for (const lesson of ['reading-a-wiresheet', 'duct-static-control']) {
        await page.goto('/education/' + lesson + '.html');
        await page.evaluate(() => document.fonts.ready);
        const note = page.locator('main .wk-before');
        await expect(note).toBeVisible();
        expect(await note.evaluate(el => el.classList.contains('is-in-column'))).toBe(lesson === 'reading-a-wiresheet');
    }
});

// The pane's side. A lesson carries the wide-screen scale, so its pane docks
// on the right from an 1880 px window (lessons.css, THE RIGHT-HAND PANE).
// head.njk sets the side before the first paint and frame-lesson.js keeps it
// true afterwards; the two hold the same number separately.
test('The pane\'s side (html[data-dockside]) turns right from an 1880 px window, before the page script runs and through a resize', async ({ page }) => {
    const html = page.locator('html');
    // head.njk alone: the page's own script is held back.
    await page.route('**/scripts/frame-lesson.js*', (route) => route.abort());
    for (const [width, right] of [[1879, false], [1880, true], [1920, true]]) {
        await page.setViewportSize({ width, height: 1080 });
        await page.goto(LESSON);
        expect(await html.getAttribute('data-dockside'), 'before the page script, at ' + width).toBe(right ? 'right' : null);
    }
    await page.unroute('**/scripts/frame-lesson.js*');
    // The page script: the same answer on load, and it follows the window
    // without a reload.
    for (const [width, right] of [[1879, false], [1880, true]]) {
        await page.setViewportSize({ width, height: 1080 });
        await page.goto(LESSON);
        await expect(page.locator('#wk-st-live')).toBeVisible();
        expect(await html.getAttribute('data-dockside'), 'with the page script, at ' + width).toBe(right ? 'right' : null);
    }
    await page.setViewportSize({ width: 1879, height: 1080 });
    await expect(html).not.toHaveAttribute('data-dockside', 'right');
    await page.setViewportSize({ width: 1920, height: 1080 });
    await expect(html).toHaveAttribute('data-dockside', 'right');
});

test('With the pane on the right at 1880 and 1920 px, tree, page and pane stand side by side and the sheet keeps both its columns', async ({ page }) => {
    const columns = () => page.locator('main .tool-body').first().evaluate((el) =>
        getComputedStyle(el).gridTemplateColumns.split(' ').map(parseFloat));
    // The narrowest sheet with margin notes a visitor can already reach:
    // a 1240 px window (lessons.css folds margin notes into the text under
    // that) with the tree opened by hand (it starts folded under 1280 px).
    await page.setViewportSize({ width: 1240, height: 800 });
    await page.goto(LESSON);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('html')).toHaveAttribute('data-tree', 'shut');
    await page.locator('#wk-pane-fold').click();
    await expect(page.locator('html')).not.toHaveAttribute('data-tree', 'shut');
    // The page's padding moves on a (near-instant) transition: two frames
    // let it land before the baseline is read.
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    const narrow = await columns();
    expect(narrow.length, 'a text column and a margin column at 1240').toBe(2);
    await page.evaluate(() => sessionStorage.clear());

    for (const width of [1880, 1920]) {
        await page.setViewportSize({ width, height: 1080 });
        await page.goto(LESSON);
        await page.evaluate(() => document.fonts.ready);
        await expect(page.locator('html')).toHaveAttribute('data-dockside', 'right');
        await expect(page.locator('html')).not.toHaveAttribute('data-tree', 'shut');
        await expect(page.locator('#wk-outline')).toBeVisible();
        const box = await page.evaluate(() => {
            const edges = (id) => { const r = document.getElementById(id).getBoundingClientRect(); return { left: r.left, right: r.right }; };
            const root = document.documentElement;
            return {
                tree: edges('wk-side'), main: edges('main'), dock: edges('wk-dock'),
                overflow: root.scrollWidth - Math.min(root.clientWidth, window.innerWidth)
            };
        });
        expect(box.main.left, 'the page starts where the tree ends, at ' + width).toBeGreaterThanOrEqual(box.tree.right - 0.5);
        expect(box.dock.left, 'the pane starts where the page ends, at ' + width).toBeGreaterThanOrEqual(box.main.right - 0.5);
        expect(box.overflow, 'no sideways scrolling at ' + width).toBeLessThanOrEqual(0);
        const wide = await columns();
        expect(wide.length, 'two columns at ' + width).toBe(2);
        expect(wide[0], 'the text column at ' + width).toBeGreaterThanOrEqual(narrow[0] - 0.5);
        expect(wide[1], 'the margin column at ' + width).toBeGreaterThanOrEqual(narrow[1] - 0.5);
    }
});
