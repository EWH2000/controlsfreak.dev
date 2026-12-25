// The tool pages' group folds (frame-tool.js, groupFolds) and what a fold
// must not break.
//
// Each property-sheet group's first title strip carries a fold key: a
// button.wk-grp that holds the heading's text, with the count of the rows
// the group's dense tables show beside it (span.wk-grp-n). frame.css hides
// a folded group on screen, and on paper every group prints open.
//
// What this holds:
//   1. every fold key on a sample of tool pages folds something: after a
//      click its group shows the heading that holds the key and nothing
//      else (a second title strip included), aria-expanded is "false", and
//      a second click puts back exactly what was there;
//   2. a heading the page writes afresh (the thermistor table's, on a new
//      sensor type or a units switch; Identify's "Per-point fit") keeps
//      its key and its group's state, folded or open;
//   3. on paper (print media) a folded group's content is displayed, the
//      key's arrow is not, and on the addressing planner, whose own print
//      rule hides its buttons, the section names are still visible text;
//   4. a group's "N rows" is the number of rows its tables show: not a
//      table's "nothing matches" placeholder, and it follows a filter.
//      Signal Scaling's live-zero cells keep their text inside yes/no flags;
//   5. the psychrometric chart, folded, changed and opened again, or with
//      the tree folded to its rail, shows what the page itself draws for
//      that state (its picture, and its bitmap matched to its box). While
//      it is folded an edit or a units switch already redraws it, at the
//      size it had, so that paper gets the current state;
//   6. two simulators' canvases follow the tree folded to its rail, with
//      motion reduced (the staging sequencer then stays paused);
//   7. folding a results group leaves the status strip's live cell
//      mirroring the result;
//   8. the PID lesson's three small charts follow the tree folded to its
//      rail and, at 1920 px, the lesson pane folded on the right. The open
//      pane leaves room for the full column at 2000 px. The PID
//      tuner's trend and its day chart, paused under reduced motion, follow
//      the tree folded to its rail;
//   9. the live cell reads the psychrometric chart's empty sheet the same
//      with its Air handler group open or folded: the editors of the stages
//      not in front do not count, and each stage button shows its own.
// page.emulateMedia({ media: 'print' }) applies the print style sheets
// and fires no beforeprint event, so 3. holds the style sheets alone.
'use strict';

const { test, expect } = require('@playwright/test');

const VIEW = { width: 1366, height: 768 };

// Every rendered fold key in main, as element handles.
async function visibleKeys(page) {
    const keys = await page.locator('main button.wk-grp').all();
    const out = [];
    for (const key of keys) if (await key.isVisible()) out.push(key);
    return out;
}

// The key's state: its name, aria-expanded, whether its heading is drawn,
// and which of its group's other children are drawn.
function keyState(key) {
    return key.evaluate((btn) => {
        const heading = btn.parentElement;
        const group = heading.parentElement;
        return {
            name: btn.textContent.trim(),
            expanded: btn.getAttribute('aria-expanded'),
            heading: heading.getClientRects().length > 0,
            others: [...group.children].filter((c) => c !== heading).map((c) => c.getClientRects().length > 0),
        };
    });
}

// The page's top-level tabs (none: one pass with no click).
async function eachTab(page, run) {
    const tabs = await page.locator('main .tool-card > .tabs .tab-btn').all();
    if (!tabs.length) { await run('(no tabs)'); return; }
    for (const tab of tabs) {
        await tab.click();
        await run((await tab.textContent()).trim());
    }
}

const twoFrames = (page) => page.evaluate(() =>
    new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

test('1. every fold key on a sample of tool pages folds its group, and a second click restores it', async ({ page }) => {
    await page.setViewportSize(VIEW);
    const SAMPLE = [
        '/tools/signal-scaling.html',
        '/tools/thermistor-calculator.html',
        '/tools/bacnet-error-codes.html',
        '/tools/psychrometric-chart.html',
        '/tools/bacnet-addressing-planner.html',
        '/tools/trend-capacity-planner.html',
    ];
    const problems = [];
    let checked = 0;
    for (const url of SAMPLE) {
        await page.goto(url);
        if (url.includes('addressing-planner')) await page.locator('#bap-example').click();
        await eachTab(page, async (tab) => {
            for (const key of await visibleKeys(page)) {
                const before = await keyState(key);
                const where = `${url} [${tab}] "${before.name}"`;
                checked++;
                if (!before.others.some(Boolean)) problems.push(`${where}: nothing in the group to fold`);
                await key.click();
                const folded = await keyState(key);
                if (folded.expanded !== 'false') problems.push(`${where}: aria-expanded is ${folded.expanded} when folded`);
                if (!folded.heading) problems.push(`${where}: its heading is gone when folded`);
                if (folded.others.some(Boolean)) problems.push(`${where}: ${folded.others.filter(Boolean).length} other part(s) still shown when folded`);
                await key.click();
                const open = await keyState(key);
                if (open.expanded !== 'true') problems.push(`${where}: aria-expanded is ${open.expanded} when opened again`);
                if (JSON.stringify(open.others) !== JSON.stringify(before.others)) problems.push(`${where}: opened again, it does not show what it showed`);
            }
        });
    }
    expect(checked, 'sanity: the sample has fold keys').toBeGreaterThan(25);
    expect(problems).toEqual([]);
});

test('2. the thermistor headings keep their keys when the page rewrites them, folded and open', async ({ page }) => {
    await page.setViewportSize(VIEW);
    await page.goto('/tools/thermistor-calculator.html');
    const key = page.locator('#th-rt-title > button.wk-grp');
    const table = page.locator('#th-rt-scroll');
    await expect(key).toHaveText('R / T Table — 10K Type II');

    // folded, then another sensor type: the page writes the heading afresh
    await key.click();
    await expect(table).toBeHidden();
    await page.selectOption('#th-type', '3k');
    await expect(key).toHaveText('R / T Table — 3K NTC');
    await expect(key).toHaveAttribute('aria-expanded', 'false');
    await expect(table).toBeHidden();
    await expect(page.locator('#th-rt-title')).toBeVisible();

    // opened with the same key: the table and its count are back
    await key.click();
    await expect(key).toHaveAttribute('aria-expanded', 'true');
    await expect(table).toBeVisible();
    const rows = await page.locator('#th-rt-body tr').count();
    await expect(page.locator('#th-rt-title > .wk-grp-n')).toHaveText(rows + ' rows');

    // a units switch writes it again, open and then folded
    await page.locator('.units-btn[data-units="metric"]:visible').first().click();
    await expect(page.locator('#th-rt-head')).toContainText('°C');
    await expect(key).toHaveText('R / T Table — 3K NTC');
    await expect(key).toHaveAttribute('aria-expanded', 'true');
    await expect(table).toBeVisible();
    await expect(page.locator('#th-rt-title > .wk-grp-n')).toHaveText(rows + ' rows');
    await key.click();
    await page.locator('.units-btn[data-units="us"]:visible').first().click();
    await expect(page.locator('#th-rt-head')).toContainText('°F');
    await expect(key).toHaveAttribute('aria-expanded', 'false');
    await expect(table).toBeHidden();
    await key.click();
    await expect(table).toBeVisible();

    // Identify: two points name the best match in "Per-point fit"
    await page.locator('#th-tab-identify').click();
    const fit = page.locator('#th-id-resid-title > button.wk-grp');
    await expect(fit).toHaveText('Per-point fit');
    await fit.click();
    await expect(page.locator('#th-id-resid-body')).toBeHidden();
    const t = page.locator('#th-id-rows .th-id-t');
    const r = page.locator('#th-id-rows .th-id-r');
    await t.nth(0).fill('77');
    await r.nth(0).fill('10000');
    await t.nth(1).fill('32');
    await r.nth(1).fill('32650');
    await expect(fit).toHaveText(/^Per-point fit — /);
    await expect(fit).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#th-id-resid-body')).toBeHidden();
    await fit.click();
    await expect(page.locator('#th-id-resid-body tr').first()).toBeVisible();
});

test('3. on paper every group prints open, and the planner prints its section names', async ({ page }) => {
    await page.setViewportSize(VIEW);
    await page.goto('/tools/bacnet-addressing-planner.html');
    await page.locator('#bap-example').click();
    await expect(page.locator('.bap-table tbody tr').first()).toBeVisible();
    for (const key of await visibleKeys(page)) await key.click();
    await expect(page.locator('#bap-findings')).toBeHidden();
    await expect(page.locator('.bap-table')).toBeHidden();

    await page.emulateMedia({ media: 'print' });
    const paper = await page.evaluate(() => {
        const drawn = (sel) => document.querySelector(sel).getClientRects().length > 0;
        return {
            content: ['#bap-verdict', '#bap-findings', '.bap-table'].map((sel) => [sel, drawn(sel)]),
            names: [['bap-result-title', 'Result'], ['bap-findings-title', 'Findings'], ['bap-table-title', 'Checked list']]
                .map(([id, name]) => [name, document.getElementById(id).innerText.trim().startsWith(name)]),
            arrows: [...document.querySelectorAll('main .wk-grp .wk-i')].filter((i) => i.getClientRects().length).length,
        };
    });
    for (const [sel, drawn] of paper.content) expect(drawn, sel + ' is on paper').toBe(true);
    for (const [name, printed] of paper.names) expect(printed, `"${name}" is on paper`).toBe(true);
    expect(paper.arrows, 'no fold arrow on paper').toBe(0);

    // a page with no print rules of its own
    await page.emulateMedia({ media: 'screen' });
    await page.goto('/tools/signal-scaling.html');
    for (const key of await visibleKeys(page)) await key.click();
    await page.emulateMedia({ media: 'print' });
    const ref = await page.evaluate(() => {
        const table = [...document.querySelectorAll('main .tool-body-row table.ref-table-dense')][0];
        return {
            table: table.getClientRects().length > 0,
            heading: table.closest('.tool-body-row').querySelector('.ps-section-label').innerText.trim(),
        };
    });
    expect(ref.table, 'the reference table is on paper').toBe(true);
    expect(ref.heading.startsWith('Common Signal Types'), 'its heading is on paper').toBe(true);
});

test('Signal Scaling flags each live-zero answer without changing the cell text', async ({ page }) => {
    await page.goto('/tools/signal-scaling.html');
    const cells = page.locator('main table.ref-table-dense tbody td:nth-child(2)');
    const answers = await cells.evaluateAll(nodes => nodes.map(cell => {
        const flag = cell.querySelector(':scope > span.wk-flag:only-child');
        return [cell.textContent, flag?.textContent, flag?.classList.contains(cell.textContent)];
    }));
    expect(answers).toEqual(['yes', 'no', 'no', 'yes', 'no', 'yes'].map(text => [text, text, true]));
});

// The rows a table shows on screen, counted by what is drawn, with its group open.
const drawnRows = (page, sel) => page.evaluate((sel) =>
    [...document.querySelectorAll(sel + ' tbody tr')].filter((tr) => tr.getClientRects().length > 0).length, sel);

test('4. a group\'s "N rows" is the number of rows its tables show', async ({ page }) => {
    await page.setViewportSize(VIEW);

    // four tables in tabs inside one group: the sum of what each tab shows
    await page.goto('/tools/bacnet-error-codes.html');
    let sum = 0;
    for (const tab of ['codes', 'classes', 'reject', 'abort']) {
        await page.locator(`.tab-btn[data-tab="${tab}"]`).click();
        sum += await drawnRows(page, '#bec-table-' + tab);
    }
    expect(sum, 'sanity: the reference has rows').toBeGreaterThan(200);
    await expect(page.locator('#reference > .wk-grp-n')).toHaveText(sum + ' rows');

    // one table, and a filter
    await page.goto('/tools/bacnet-vendor-ids.html');
    const vendors = page.locator('main .tool-body-row:has(table.ref-table-dense) > .ps-section-label > .wk-grp-n');
    const all = await page.evaluate(() => [...document.querySelectorAll('main .tool-body-row table.ref-table-dense tbody tr')]
        .filter((tr) => tr.getClientRects().length > 0).length);
    expect(all, 'sanity: the vendor list has rows').toBeGreaterThan(1000);
    await expect(vendors).toHaveText(all + ' rows');
    await page.fill('#bvid-search', 'siemens');
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('main .tool-body-row table.ref-table-dense tbody tr')]
        .filter((tr) => tr.getClientRects().length > 0).length)).toBeLessThan(all);
    const some = await page.evaluate(() => [...document.querySelectorAll('main .tool-body-row table.ref-table-dense tbody tr')]
        .filter((tr) => tr.getClientRects().length > 0).length);
    expect(some, 'sanity: the filter matches').toBeGreaterThan(0);
    await expect(vendors).toHaveText(some === 1 ? '1 row' : some + ' rows');
    await page.fill('#bvid-search', 'no-such-vendor-for-this-filter');
    await expect(page.locator('main table.ref-table-dense .ref-empty')).toBeVisible();
    await expect(vendors).toHaveCount(0);

    // every counted group on these pages, tab by tab: its count is what it draws
    const problems = [];
    for (const url of ['/tools/bacnet-units.html', '/tools/bacnet-objects.html', '/tools/power-energy-converter.html',
        '/tools/signal-scaling.html', '/tools/thermistor-calculator.html']) {
        await page.goto(url);
        let badges = 0;
        await eachTab(page, async (tab) => {
            const found = await page.evaluate(() => [...document.querySelectorAll('main .wk-grp-n')]
                .filter((n) => n.getClientRects().length > 0)
                .map((n) => {
                    const group = n.parentElement.parentElement;
                    const drawn = [...group.querySelectorAll('table.ref-table-dense tbody tr')].filter((tr) => tr.getClientRects().length > 0).length;
                    return { name: n.parentElement.querySelector('.wk-grp').textContent.trim(), count: n.textContent, drawn };
                }));
            badges += found.length;
            for (const f of found) {
                const want = f.drawn === 1 ? '1 row' : f.drawn + ' rows';
                if (f.count !== want) problems.push(`${url} [${tab}] "${f.name}": reads "${f.count}", shows ${f.drawn}`);
            }
        });
        expect(badges, url + ' shows row counts').toBeGreaterThan(0);
    }
    expect(problems).toEqual([]);
});

// The chart's picture, and the same state as the page draws it on a window resize.
async function chartNowAndRedrawn(page) {
    await twoFrames(page);
    const now = await page.evaluate(() => {
        const c = document.getElementById('psy-canvas');
        return { url: c.toDataURL(), width: c.width, box: Math.round(c.clientWidth * devicePixelRatio * (c.currentCSSZoom || 1)) };
    });
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    await twoFrames(page);
    const redrawn = await page.evaluate(() => document.getElementById('psy-canvas').toDataURL());
    return { now, redrawn };
}

test('5. the psychrometric chart shows the state after a fold, a change and an unfold, and after the tree folds', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/tools/psychrometric-chart.html');
    const canvas = page.locator('#psy-canvas');
    const key = page.locator('main section:has(#psy-canvas) > .ps-section-label > button.wk-grp');
    await expect(key).toHaveText('Chart');
    await expect(canvas).toBeVisible();
    await twoFrames(page);
    const first = await canvas.evaluate((c) => c.toDataURL());

    await key.click();
    await expect(canvas).toBeHidden();
    await page.fill('#oa-tdb', '80');
    await key.click();
    await expect(canvas).toBeVisible();
    const after = await chartNowAndRedrawn(page);
    expect(after.redrawn, 'sanity: the new outside air changes the chart').not.toBe(first);
    expect(after.now.url === after.redrawn, 'opened again, the chart is drawn for the new state').toBe(true);

    // the tree folded to its rail widens the page with no window resize
    const wide = await canvas.evaluate((c) => c.clientWidth);
    await page.locator('#wk-pane-fold').click();
    await expect.poll(() => canvas.evaluate((c) => c.clientWidth)).toBeGreaterThan(wide);
    const shut = await chartNowAndRedrawn(page);
    expect(Math.abs(shut.now.width - shut.now.box), 'the bitmap matches the wider box').toBeLessThanOrEqual(1);
    expect(shut.now.url === shut.redrawn, 'with the tree folded, the chart is drawn for its box').toBe(true);
});

// No emulateMedia here: print media give the canvas a box, which redraws it.
for (const { width, how } of [
    { width: 390, how: 'mouse' }, { width: 768, how: 'keyboard' },
    { width: 1280, how: 'mouse' }, { width: 1920, how: 'keyboard' },
]) {
    test(`5. folded, the psychrometric chart is redrawn for an edit and a units switch (${width}, ${how})`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto('/tools/psychrometric-chart.html');
        await page.evaluate(() => document.fonts.ready);
        const canvas = page.locator('#psy-canvas');
        const key = page.locator('main section:has(#psy-canvas) > .ps-section-label > button.wk-grp');
        const press = async () => {
            if (how === 'mouse') { await key.click(); return; }
            await key.focus();
            await page.keyboard.press('Enter');
        };
        const { redrawn: first } = await chartNowAndRedrawn(page);
        const picture = () => canvas.evaluate((c) => c.toDataURL());

        await press();
        await expect(canvas).toBeHidden();
        await page.fill('#oa-tdb', '80');
        const edited = await picture();
        expect(edited === first, 'folded, an edit leaves the old picture').toBe(false);
        // the phone's units switch is in its sheet; its click is all this needs
        await page.locator('.units-btn[data-units="metric"]').first().evaluate((b) => b.click());
        const metric = await picture();
        expect(metric === edited, 'folded, a units switch leaves the old picture').toBe(false);
        await expect(canvas).toBeHidden();

        // what was drawn while folded is what the page draws for that state open
        await press();
        await expect(canvas).toBeVisible();
        const open = await chartNowAndRedrawn(page);
        expect(metric === open.redrawn, 'the picture drawn while folded is the one for the open chart').toBe(true);
        expect(Math.abs(open.now.width - open.now.box), 'the bitmap matches its box').toBeLessThanOrEqual(1);
    });
}

test('6. two simulators\' canvases follow the tree folded to its rail', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 800 });
    for (const [url, sel] of [['/simulators/refrigerant-loop.html', '#rl-plot'], ['/simulators/staging-sequencer.html', '#stg-canvas']]) {
        await page.goto(url);
        const canvas = page.locator(sel);
        await canvas.scrollIntoViewIfNeeded();
        await expect(canvas).toBeVisible();
        const fit = () => canvas.evaluate((c) => Math.abs(c.width - c.clientWidth * devicePixelRatio * (c.currentCSSZoom || 1)));
        await expect.poll(fit).toBeLessThanOrEqual(1);
        const wide = await canvas.evaluate((c) => c.clientWidth);
        await page.locator('#wk-pane-fold').click();
        await expect.poll(() => canvas.evaluate((c) => c.clientWidth), { message: url + ': the tree fold widens it' }).toBeGreaterThan(wide);
        await expect.poll(fit, { message: url + ': its bitmap follows its box' }).toBeLessThanOrEqual(1);
        await page.locator('#wk-pane-fold').click();   // the tree's state is kept between pages
    }
});

test('7. folding the results group leaves the live cell mirroring the result', async ({ page }) => {
    await page.setViewportSize(VIEW);
    await page.goto('/tools/signal-scaling.html');
    const live = page.locator('#wk-st-live');
    await expect(live).toContainText('Eng. value');
    const before = (await live.textContent()).trim();
    const output = page.locator('#tab-scaling section:has(#scaling-out) > .ps-section-label > button.wk-grp');
    await output.click();
    await expect(page.locator('#scaling-out')).toBeHidden();
    await expect(live).toHaveText(before);
    // and it follows a new result while folded
    await page.fill('#sig-val', '20');
    await expect(live).not.toHaveText(before);
    await expect(live).toContainText('Eng. value');
    await output.click();
    const open = (await live.textContent()).trim();
    await output.click();
    await expect(live).toHaveText(open);
});

test('8. PID lesson and paused tuner charts follow pane folds', async ({ page }) => {
    const view = { width: 1280, height: 800 };
    const tree = page.locator('#wk-pane-fold');
    const checkFit = expect.configure({ soft: true });

    async function checkFold(key, selectors) {
        const charts = [];
        for (const sel of selectors) {
            const canvas = page.locator(sel);
            const width = () => canvas.evaluate((c) => c.clientWidth);
            const fit = () => canvas.evaluate((c) => Math.abs(c.width - c.clientWidth * devicePixelRatio * (c.currentCSSZoom || 1)));
            await expect(canvas).toBeVisible();
            await expect.poll(fit, { message: sel + ' fits before folding' }).toBeLessThanOrEqual(1);
            charts.push({ sel, width, fit, before: await width() });
        }
        await key.click();
        try {
            for (const { sel, width, before } of charts) {
                await expect.poll(width, { message: 'folding widens ' + sel }).toBeGreaterThan(before);
            }
            await Promise.all(charts.map(({ sel, fit }) =>
                checkFit.poll(fit, { message: sel + ' bitmap follows its wider box' }).toBeLessThanOrEqual(1)));
        } finally {
            await key.click();
            await twoFrames(page);
        }
    }

    await page.setViewportSize(view);
    await page.goto('/education/pid-basics.html');
    const minis = ['#m1-canvas', '#m2-canvas', '#m3-canvas'];
    await checkFold(tree, minis);
    // The open pane leaves only the minimum padding at 1920. At 2000
    // the column reaches --content-w, less any space lost to a scrollbar.
    async function checkColumn(width) {
        await expect.poll(() => page.evaluate((width) => {
            const main = document.querySelector('main');
            const zoom = main.currentCSSZoom || 1;
            const scrollbar = innerWidth - document.documentElement.clientWidth;
            const available = document.querySelector('#wk-dock').getBoundingClientRect().left
                - document.querySelector('#wk-side').getBoundingClientRect().right;
            const pad = width === 1920 ? 12 : ((available + scrollbar) / zoom - 1056) / 2;
            const column = width === 1920 ? available - 2 * pad * zoom : 1056 * zoom - scrollbar;
            const style = getComputedStyle(main);
            return Math.max(Math.abs(parseFloat(style.paddingLeft) - pad),
                Math.abs(parseFloat(style.paddingRight) - pad),
                Math.abs(main.querySelector('.tool-card').getBoundingClientRect().width - column));
        }, width), { message: 'open pane padding and column at ' + width }).toBeLessThan(0.5);
    }
    await page.setViewportSize({ width: 1920, height: 800 });
    await expect(page.locator('html')).toHaveAttribute('data-dockside', 'right');
    await checkColumn(1920);
    await checkFold(page.locator('#wk-dock-fold'), minis);
    await page.setViewportSize({ width: 2000, height: 800 });
    await checkColumn(2000);

    await page.setViewportSize(view);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/simulators/pid-tuner.html');
    const sim = page.locator('#pid-sim');
    await expect(sim).toHaveAttribute('data-run', 'paused');
    await checkFold(tree, ['#pid-canvas']);
    if (await page.locator('#pid-settings').getAttribute('open') === null) {
        await page.locator('#pid-settings > summary').click();
    }
    await page.selectOption('#pid-day-select', '20');
    await page.locator('#pid-day').scrollIntoViewIfNeeded();
    await expect(sim).toHaveAttribute('data-run', 'paused');
    await checkFold(tree, ['#pid-day-canvas']);
});

for (const { width, how } of [{ width: 1366, how: 'mouse' }, { width: 768, how: 'keyboard' }, { width: 390, how: 'mouse' }]) {
    test(`9. an emptied psychrometric sheet leaves the live cell blank, open or folded (${width}, ${how})`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto('/tools/psychrometric-chart.html');
        const live = page.locator('#wk-st-live');
        await expect(live).toContainText('Dry-bulb');
        for (const id of ['#psy-alt', '#psy-cfm', '#oa-tdb', '#oa-second']) await page.fill(id, '');
        await expect(live).toHaveText('');

        const key = page.locator('main button.wk-grp', { hasText: 'Air handler' });
        const press = async () => {
            if (how === 'mouse') { await key.click(); return; }
            await key.focus();
            await page.keyboard.press('Enter');
        };
        await press();
        await expect(key).toHaveAttribute('aria-expanded', 'false');
        await expect(page.locator('#oa-tdb')).toBeHidden();
        await twoFrames(page);
        expect(await live.textContent(), 'folded, the cell stays blank').toBe('');
        // a value typed before the fold still counts
        await press();
        await page.fill('#psy-alt', '0');
        await press();
        await expect(live).toHaveText('—');
        await press();

        const shownEditors = () => page.locator('.psy-editor').evaluateAll((nodes) =>
            nodes.filter((n) => n.getClientRects().length > 0).map((n) => n.dataset.step));
        for (const step of ['ra', 'ma', 'cc', 'hc', 'hum', 'sa', 'oa']) {
            await page.locator(`.psy-pill[data-step="${step}"]`).click();
            expect(await shownEditors(), step + ' shows its own editor').toEqual([step]);
        }
    });
}
