'use strict';

const { test, expect } = require('@playwright/test');
const PAGES = require('./pages.js');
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
        // A figure without the mark keeps its name in its strip.
        const name = (await page.locator('#asn-lz > title').textContent()).trim();
        expect(name).not.toBe('');
        const named = page.locator('.wk-fig-head:has(+ #asn-lz) > span');
        await expect(named).toBeVisible();
        await expect(named).toHaveText(name);
        const numbered = page.locator('.wk-fig-head:has(+ svg[data-wk-caption="number"])');
        await expect(numbered).toHaveCount(1);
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

test('Every lesson outline links each part to a unique heading in the document', async ({ page }) => {
    test.setTimeout(120000);
    for (const { url } of PAGES.filter(p => p.url.startsWith('/education/') && p.url.endsWith('.html'))) {
        await page.goto(url);
        const faults = await page.evaluate(() => {
            const rows = [...document.querySelectorAll('#wk-outline a[data-part]')];
            if (!rows.length) return ['no part links'];
            const targets = [...document.querySelectorAll('[id]')];
            return rows.map(row => row.getAttribute('href')).filter(href => {
                const matches = targets.filter(el => '#' + el.id === href);
                return matches.length !== 1 || !matches[0].matches('main .tool-body > h2.subhead');
            });
        });
        expect(faults, url).toEqual([]);
    }
});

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
    await expect(key).toHaveAttribute('aria-expanded', 'false');
    await expect(pane).toBeHidden();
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

// head.njk sets the side before the first paint and frame-lesson.js keeps
// it true afterwards. Each chooses the threshold from html[data-scale].
for (const threshold of [1880, 1600]) {
    test(`The pane's side (html[data-dockside]) turns right from ${threshold === 1880 ? 'an' : 'a'} ${threshold} px window, before the page script runs and through a resize`, async ({ page }) => {
        const html = page.locator('html');
        if (threshold === 1600) {
            await page.route(LESSON, async route => {
                const response = await route.fetch();
                const body = (await response.text()).replace(/(<html[^>]*) data-scale\b/, '$1');
                await route.fulfill({ response, body });
            });
        }
        async function placement(right) {
            await expect.poll(() => page.evaluate(() => {
                const dock = document.querySelector('#wk-dock').getBoundingClientRect();
                const main = document.querySelector('main').getBoundingClientRect();
                if (!dock.width || !dock.height) return 'hidden';
                if (dock.left >= main.right - 0.5) return 'right';
                if (dock.right <= main.left + 0.5) return 'left';
                return 'overlap';
            })).toBe(right ? 'right' : 'left');
        }

        // head.njk alone, with the page's own script held back.
        await page.route('**/scripts/frame-lesson.js*', route => route.abort());
        for (const width of [threshold - 1, threshold, 1920]) {
            await page.setViewportSize({ width, height: 1080 });
            await page.goto(LESSON);
            const right = width >= threshold;
            expect(await html.getAttribute('data-dockside'), 'before the page script, at ' + width).toBe(right ? 'right' : null);
            await placement(right);
        }
        await page.unroute('**/scripts/frame-lesson.js*');
        for (const width of [threshold - 1, threshold]) {
            await page.setViewportSize({ width, height: 1080 });
            await page.goto(LESSON);
            await expect(page.locator('#wk-st-live')).toBeVisible();
            const right = width >= threshold;
            expect(await html.getAttribute('data-dockside'), 'with the page script, at ' + width).toBe(right ? 'right' : null);
            await placement(right);
        }
        await page.setViewportSize({ width: threshold - 1, height: 1080 });
        await expect(html).not.toHaveAttribute('data-dockside', 'right');
        await placement(false);
        await page.setViewportSize({ width: 1920, height: 1080 });
        await expect(html).toHaveAttribute('data-dockside', 'right');
        await placement(true);
        await page.setViewportSize({ width: threshold, height: 1080 });
        await expect(html).toHaveAttribute('data-dockside', 'right');
        await placement(true);
    });
}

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

// ── The reading position after a change of layout that is not a scroll ──
// Folding or unfolding the tree changes the page's width, and with it the
// length of the lesson, while the window stays at the same scroll offset.
const LONG_LESSON = '/education/economizers.html';

// Scroll part-way down with the browser's scroll anchoring off, so that no
// layout change below can send a scroll event of its own, and start
// counting the scroll events there are.
async function partWayDown(page, share) {
    // The card has risen into place (fadeUp). The rise is no scroll and no
    // resize, so a position painted during it is not painted again after it.
    await page.evaluate(() => Promise.all(document.getAnimations()
        .filter((a) => a instanceof CSSAnimation && a.effect.getComputedTiming().endTime !== Infinity)
        .map((a) => a.finished.catch(() => null))));
    await page.evaluate(async (part) => {
        document.documentElement.style.overflowAnchor = 'none';
        document.body.style.overflowAnchor = 'none';
        const frame = () => new Promise((done) => requestAnimationFrame(done));
        window.scrollTo({ top: (document.documentElement.scrollHeight - innerHeight) * part, behavior: 'instant' });
        await frame();
        await frame();
        window.__scrolls = 0;
        window.addEventListener('scroll', () => { window.__scrolls += 1; });
    }, share);
}

// What the pane and the status strip show, and what the page's own boxes
// say they should: the figure, the part, and the length of the page.
function readingPlace(page) {
    return page.evaluate(() => {
        const bodies = [...document.querySelectorAll('main .tool-body')];
        const probe = document.createElement('div');
        probe.style.cssText = 'position:fixed;height:var(--nav-h)';
        document.body.appendChild(probe);
        const offset = probe.getBoundingClientRect().height;
        probe.remove();
        const view = innerHeight - offset - 24;
        const top = bodies[0].getBoundingClientRect().top;
        const bottom = bodies.at(-1).getBoundingClientRect().bottom;
        const percent = Math.round(100 * (offset + view * 0.75 - top) / (bottom - top)) + ' %';
        const parts = [...document.querySelectorAll('main .tool-body > h2.subhead')];
        const here = parts.filter((h) => h.getBoundingClientRect().top < offset + view * 0.3).length;
        const row = document.querySelector('#wk-outline a[aria-current="location"]');
        const text = (id) => document.getElementById(id).textContent;
        return {
            shown: { live: text('wk-st-live'), percent: text('wk-read-pct'), row: row && row.getAttribute('href') },
            due: {
                live: (here ? `Part ${here} of ${parts.length}: ${parts[here - 1].textContent}` : 'Opening') + ` · ${percent} read`,
                percent,
                row: here ? '#' + parts[here - 1].id : null
            },
            height: document.documentElement.scrollHeight,
            scrolls: window.__scrolls
        };
    });
}

// The reading place once what is shown is what is due. Under reduced motion
// every property has a 0.01 ms transition (styles.css), so the width an
// unfold gives the page reaches the layout some frames later, and the
// position is painted again a frame after that.
async function truePlace(page, what) {
    // Any transition an earlier change started has run out.
    await page.evaluate(() => Promise.all(document.getAnimations()
        .filter((a) => a instanceof CSSTransition).map((a) => a.finished.catch(() => null))));
    let place;
    await expect.poll(async () => {
        place = await readingPlace(page);
        return JSON.stringify(place.shown) === JSON.stringify(place.due) ? 'true' : `shown ${JSON.stringify(place.shown)}, due ${JSON.stringify(place.due)}`;
    }, { message: 'the reading position ' + what }).toBe('true');
    return place;
}

// The page has a new length, and what is shown is what is due.
async function expectTruePlace(page, before, what) {
    // Any transition the change started has run out.
    await page.evaluate(() => Promise.all(document.getAnimations()
        .filter((a) => a instanceof CSSTransition).map((a) => a.finished.catch(() => null))));
    await expect.poll(async () => (await readingPlace(page)).height, { message: 'the page changes length, ' + what }).not.toBe(before.height);
    await expect.poll(async () => {
        const now = await readingPlace(page);
        return JSON.stringify(now.shown) === JSON.stringify(now.due) ? 'true' : `shown ${JSON.stringify(now.shown)}, due ${JSON.stringify(now.due)}`;
    }, { message: 'the reading position ' + what }).toBe('true');
    const after = await readingPlace(page);
    expect(after.due.live, 'the reading position moved, ' + what).not.toBe(before.due.live);
    expect(after.scrolls, 'scroll events, ' + what).toBe(0);
    return after;
}

for (const width of [701, 1024]) {
    test(`Folding and unfolding the tree by keyboard at ${width} leaves the reading position true`, async ({ page }) => {
        await page.setViewportSize({ width, height: 768 });
        await page.goto(LONG_LESSON);
        await page.evaluate(() => document.fonts.ready);
        const html = page.locator('html');
        // The tree starts folded at these widths.
        await expect(html).toHaveAttribute('data-tree', 'shut');
        const fold = page.locator('#wk-pane-fold');
        await fold.press('Enter');
        await expect(html).not.toHaveAttribute('data-tree', 'shut');
        await expect(page.locator('#wk-outline')).toBeVisible();
        await partWayDown(page, 0.6);
        const open = await truePlace(page, 'before the fold');

        // Folded, the lesson's pane is not drawn: the live cell says it.
        await fold.press('Enter');
        await expect(html).toHaveAttribute('data-tree', 'shut');
        await expect(page.locator('#wk-st-live')).toBeVisible();
        const shut = await expectTruePlace(page, open, 'after the fold');

        // Unfolded with the [ key, the pane and its outline are back.
        await page.keyboard.press('[');
        await expect(html).not.toHaveAttribute('data-tree', 'shut');
        await expect(page.locator('#wk-read-pct')).toBeVisible();
        await expect(page.locator('#wk-outline a[aria-current="location"]')).toBeVisible();
        await expectTruePlace(page, shut, 'after the unfold');
    });
}

test('Folding the tree by mouse at 1920, with motion on, leaves the reading position true in the pane on the right', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.setViewportSize({ width: 1920, height: 768 });
    await page.goto(LONG_LESSON);
    await page.evaluate(() => document.fonts.ready);
    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-dockside', 'right');
    await expect(html).not.toHaveAttribute('data-tree', 'shut');
    await partWayDown(page, 0.6);
    const open = await truePlace(page, 'before the fold');
    await page.locator('#wk-pane-fold').click();
    await expect(html).toHaveAttribute('data-tree', 'shut');
    await expect(page.locator('#wk-read-pct')).toBeVisible();
    await expectTruePlace(page, open, 'after the fold');
});

test('A window made narrower without a reload, the tree folding with it, leaves the reading position true', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(LONG_LESSON);
    await page.evaluate(() => document.fonts.ready);
    await partWayDown(page, 0.6);
    const wide = await truePlace(page, 'before the resize');
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(page.locator('html')).toHaveAttribute('data-tree', 'shut');
    await expectTruePlace(page, wide, 'after the resize');
});

test('Scrolling inside one step of the reading percentage does not rewrite it', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto(LONG_LESSON);
    await page.evaluate(() => document.fonts.ready);
    await partWayDown(page, 0.3);
    const seen = await page.evaluate(async () => {
        const frame = () => new Promise((done) => requestAnimationFrame(done));
        const pct = document.getElementById('wk-read-pct');
        const start = pct.textContent;
        const written = [];
        const note = (records) => records.forEach((r) => r.addedNodes.forEach((n) => written.push(n.data)));
        const observer = new MutationObserver(note);
        observer.observe(pct, { childList: true });
        for (let i = 0; i < 60; i += 1) {
            window.scrollBy({ top: 4, behavior: 'instant' });
            await frame();
        }
        await frame();
        note(observer.takeRecords());
        return { start, written, scrolls: window.__scrolls };
    });
    // Each write is of a new figure, and there were many more scroll events
    // than figures, so most of them fell inside a step.
    expect(seen.written.length, 'the figure changed on the way').toBeGreaterThan(0);
    const steps = new Set([seen.start, ...seen.written]).size - 1;
    expect(seen.scrolls, 'scroll events against steps').toBeGreaterThan(steps * 2);
    expect(seen.written.length, 'writes of the figure against changes of it').toBe(steps);
});

test('A part heading is named by its title alone, and its strip still draws the number and the count', async ({ page }) => {
    // The browser's own computed name, read over the DevTools protocol.
    const cdp = await page.context().newCDPSession(page);
    const names = async () => {
        const { nodes } = await cdp.send('Accessibility.getFullAXTree');
        return nodes.filter((n) => !n.ignored && n.role && n.role.value === 'heading'
            && (n.properties || []).some((p) => p.name === 'level' && p.value.value === 2)).map((n) => n.name.value);
    };
    await page.setViewportSize(DESKTOP);
    await page.goto(LESSON);
    await page.evaluate(() => document.fonts.ready);
    // The card has risen into place (fadeUp): the boxes below are compared
    // between two readings.
    await page.evaluate(() => Promise.all(document.getAnimations()
        .filter((a) => a instanceof CSSAnimation && a.effect.getComputedTiming().endTime !== Infinity)
        .map((a) => a.finished.catch(() => null))));
    const parts = page.locator('main .tool-body > h2.subhead');
    const titles = await parts.allTextContents();
    expect(titles.length).toBeGreaterThan(1);

    // The strip as drawn, then with the generated content written plainly,
    // without an alternative text: the same boxes.
    const drawn = () => parts.evaluateAll((els) => els.map((el) => {
        const r = el.getBoundingClientRect();
        const before = getComputedStyle(el, '::before');
        const after = getComputedStyle(el, '::after');
        return {
            box: [r.left, r.top, r.width, r.height], number: before.width, count: after.width,
            counters: [before.content.includes('counter(wkpart)'), after.content.includes('counter(wkpart)'), after.content.includes('counter(wktotal)')]
        };
    }));
    const strips = await drawn();
    for (const strip of strips) {
        expect(strip.counters, 'the number, and the count').toEqual([true, true, true]);
        expect(parseFloat(strip.count), 'the count line has a width').toBeGreaterThan(0);
    }
    const plain = await page.addStyleTag({ content: `
        .wk-lesson main .tool-body > h2.subhead::before { content: counter(wkpart); }
        .wk-lesson main .tool-body > h2.subhead::after { content: "part " counter(wkpart) " of " counter(wktotal); }` });
    expect(await drawn(), 'the strips with plain generated content').toEqual(strips);
    await plain.evaluate((el) => el.remove());

    const found = await names();
    expect(titles.filter((title) => !found.includes(title)), `titles that are not a heading's whole name, among ${JSON.stringify(found)}`).toEqual([]);
});
