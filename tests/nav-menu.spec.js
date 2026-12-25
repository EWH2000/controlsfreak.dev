'use strict';
const { test, expect } = require('@playwright/test');
const fs = require('fs');

// Shared with the other specs: capture pageerror + console.error.
function watchErrors(page) {
    const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    return errors;
}

test('the tree and phone sheet list every indexed page under its section and category', async ({ page }) => {
    const errors = watchErrors(page);
    const index = JSON.parse(fs.readFileSync('_site/search-index.json', 'utf8'));
    await page.goto('/');
    for (const section of ['guides', 'tools', 'simulators', 'education', 'practice']) {
        const landing = '/' + section + '/';
        const pages = index.filter((e) => e.section === section && e.url !== landing);
        expect(pages.length, section).toBeGreaterThan(section === 'tools' ? 10 : 0);
        const tree = page.locator('#wk-nav #nt-' + section);
        await expect(page.locator('#wk-nav a.nt-lnk[href="' + landing + '"]')).toHaveCount(1);
        const rows = tree.locator('a.nt-row[href]');
        await expect(rows).toHaveCount(pages.length);

        // The index has no category field. Read the page's own filing key.
        const expected = pages.map(({ url }) => {
            let branch = 'nt-' + section;
            if (section !== 'guides' && section !== 'simulators') {
                const source = fs.readFileSync('html' + url, 'utf8');
                const category = /^category:\s*([\w-]+)$/m.exec(source);
                expect(category, url).not.toBeNull();
                branch += '-' + category[1];
            }
            return [url, branch];
        });
        const actual = await rows.evaluateAll((links) => links.map((a) =>
            [a.getAttribute('href'), a.closest('ul').id]));
        expect(actual.sort(), section).toEqual(expected.sort());

        // Phone folds use the tree's category labels in place of branch ids.
        const categories = await tree.locator('button.nt-row[aria-controls]').evaluateAll(buttons =>
            Object.fromEntries(buttons.map(b => [b.getAttribute('aria-controls'), b.querySelector('.nt-lbl').textContent])));
        const sheet = page.locator('#wk-sheet #sh-' + section);
        const links = await sheet.locator('a.wk-sh-page').evaluateAll(as => as.map(a => {
            const group = a.closest('details.wk-sh-fld');
            return [a.getAttribute('href'), group && group.querySelector('summary span').textContent];
        }));
        expect(links.sort(), section).toEqual(expected.map(([url, branch]) =>
            [url, branch === 'nt-' + section ? null : categories[branch]]));
    }
    expect(errors).toEqual([]);
});

test('section and category buttons expand and fold their own lists', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/privacy.html');
    const tools = page.locator('button.nt-fold[aria-controls="nt-tools"]');
    const signals = page.locator('button.nt-row[aria-controls="nt-tools-signals"]');
    const list = page.locator('#nt-tools');
    const group = page.locator('#nt-tools-signals');
    await expect(tools).toHaveAttribute('aria-expanded', 'false');
    await expect(list).toBeHidden();
    await tools.click();
    await expect(tools).toHaveAttribute('aria-expanded', 'true');
    await expect(list).toBeVisible();
    await expect(signals).toHaveAttribute('aria-expanded', 'false');
    await expect(group).toBeHidden();
    await signals.click();
    await expect(signals).toHaveAttribute('aria-expanded', 'true');
    await expect(group).toBeVisible();
    await expect(group.locator('a.nt-row[href="/tools/signal-scaling.html"]')).toBeVisible();
    await signals.click();
    await expect(signals).toHaveAttribute('aria-expanded', 'false');
    await expect(group).toBeHidden();
    await tools.click();
    await expect(tools).toHaveAttribute('aria-expanded', 'false');
    await expect(list).toBeHidden();
    expect(errors).toEqual([]);
});

test('the current page opens its branch on load even after folding everything', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await page.click('#wk-foldall');
    await expect(page.locator('#wk-nav button[aria-expanded="true"]')).toHaveCount(0);
    await page.goto('/tools/signal-scaling.html');
    const current = page.locator('#wk-nav a.nt-row[aria-current="page"]');
    await expect(current).toHaveAttribute('href', '/tools/signal-scaling.html');
    await expect(current).toBeVisible();
    for (const id of ['nt-tools', 'nt-tools-signals']) {
        await expect(page.locator('#wk-nav button[aria-controls="' + id + '"]')).toHaveAttribute('aria-expanded', 'true');
        await expect(page.locator('#' + id)).toBeVisible();
    }
    expect(errors).toEqual([]);
});

test('tree arrows follow visible rows, enter and leave branches, and stop at Home and End', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/privacy.html');
    const home = page.locator('#wk-nav a[href="/"]');
    const contact = page.locator('#wk-nav a[href="/contact.html"]');
    const guides = page.locator('#wk-nav a.nt-lnk[href="/guides/"]');
    const tools = page.locator('#wk-nav a.nt-lnk[href="/tools/"]');
    const fold = page.locator('button.nt-fold[aria-controls="nt-tools"]');
    const category = page.locator('#nt-tools > li > button.nt-row').first();
    const firstPage = page.locator('#nt-tools a.nt-row').first();
    const step = async (key, target) => {
        await page.keyboard.press(key);
        await expect(target, key).toBeFocused();
    };

    await tools.focus();
    await step('End', contact);
    await step('ArrowDown', contact);
    await step('Home', home);
    await step('ArrowUp', home);
    await step('ArrowDown', guides);
    await step('ArrowDown', tools);
    await step('ArrowUp', guides);
    await step('ArrowDown', tools);
    await step('ArrowRight', tools);
    await expect(fold).toHaveAttribute('aria-expanded', 'true');
    await step('ArrowRight', category);
    await step('ArrowRight', category);
    await expect(category).toHaveAttribute('aria-expanded', 'true');
    await step('ArrowRight', firstPage);
    await step('ArrowRight', firstPage);
    await step('ArrowLeft', category);
    await step('ArrowLeft', category);
    await expect(category).toHaveAttribute('aria-expanded', 'false');
    await expect(firstPage).toBeHidden();
    await step('ArrowLeft', tools);
    await step('ArrowLeft', tools);
    await expect(fold).toHaveAttribute('aria-expanded', 'false');
    await expect(category).toBeHidden();
    await step('ArrowLeft', tools);
    expect(errors).toEqual([]);
});

test('clicking a tree row navigates to the tool', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await page.click('button.nt-row[aria-controls="nt-tools-hydronics"]');
    await page.click('#nt-tools-hydronics a.nt-row[href="/tools/valve-cv.html"]');
    await expect(page).toHaveURL(/\/tools\/valve-cv\.html$/);
    expect(errors).toEqual([]);
});

test('the tree navigates across sections from an inner page', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/tools/signal-scaling.html');
    await page.click('button.nt-fold[aria-controls="nt-education"]');
    await expect(page.locator('#nt-education')).toBeVisible();
    await page.click('button.nt-row[aria-controls="nt-education-fundamentals"]');
    await page.click('#nt-education-fundamentals a.nt-row[href="/education/pid-basics.html"]');
    await expect(page).toHaveURL(/\/education\/pid-basics\.html$/);
    expect(errors).toEqual([]);
});

test('phone menu toggles the sheet and its section folds', async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize({ width: 412, height: 883 });
    await page.goto('/');
    const menu = page.locator('#wk-menu');
    const sheet = page.locator('#wk-sheet');
    await expect(menu).toBeVisible();
    await expect(menu).toHaveAttribute('aria-controls', 'wk-sheet');
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(sheet).toBeHidden();
    const navH = await page.locator('header#wk-top').evaluate((el) => el.getBoundingClientRect().height);
    expect(navH, 'the closed phone header stays compact').toBeLessThan(100);

    await menu.click();
    await expect(sheet).toBeVisible();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    const fold = sheet.locator('button.wk-sh-fold[aria-controls="sh-tools"]');
    await fold.click();
    await expect(fold).toHaveAttribute('aria-expanded', 'true');
    await expect(sheet.locator('#sh-tools')).toBeVisible();
    await fold.click();
    await expect(fold).toHaveAttribute('aria-expanded', 'false');
    await expect(sheet.locator('#sh-tools')).toBeHidden();
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(sheet).toBeHidden();
    expect(errors).toEqual([]);
});

test('mobile: the top-bar search icon opens the palette', async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize({ width: 412, height: 883 });
    await page.goto('/');
    // The labelled search is hidden on mobile; the compact icon covers it.
    await page.click('#wk-menu');
    await expect(page.locator('#wk-sheet')).toBeVisible();
    await page.click('#wk-psearch');
    await expect(page.locator('#wk-sheet')).toBeHidden();
    await expect(page.locator('#palette')).toBeVisible();
    expect(errors, 'mobile search icon should log no errors').toEqual([]);
});

test('mobile: open sheet locks page scroll and scrolls internally on long lists', async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize({ width: 412, height: 640 });   // short enough to force overflow
    await page.goto('/');
    await page.click('#wk-menu');
    await expect(page.locator('#wk-sheet')).toBeVisible();

    // Page scroll is locked while the sheet is open.
    await expect(page.locator('body')).toHaveClass(/wk-sheet-open/);

    // Unfold Practice and a populated category to overflow the sheet.
    await page.click('button.wk-sh-fold[aria-controls="sh-practice"]');
    await expect(page.locator('#sh-practice')).toBeVisible();
    const group = page.locator('#sh-practice details.wk-sh-fld').filter({ hasText: 'Hydronics' });
    await group.locator('summary').click();
    await expect(group.locator('ul')).toBeVisible();
    const m = await page.locator('#wk-sheet').evaluate((el) => ({
        client: el.clientHeight, scroll: el.scrollHeight, vh: window.innerHeight,
        clientW: el.clientWidth, scrollW: el.scrollWidth,
        docW: document.documentElement.scrollWidth, innerW: window.innerWidth
    }));
    expect(m.client, 'sheet is capped under the viewport').toBeLessThan(m.vh);
    expect(m.scroll, 'a long list overflows the cap → internal scroll').toBeGreaterThan(m.client);
    // No sideways scroll: the capped column must not wrap into a second
    // column off to the right (regression guard for the flex-wrap bug).
    expect(m.scrollW, 'sheet must not overflow horizontally').toBeLessThanOrEqual(m.clientW + 1);
    expect(m.docW, 'document must not widen past the viewport').toBeLessThanOrEqual(m.innerW + 1);

    // Closing releases the lock.
    await page.click('#wk-menu');
    await expect(page.locator('body')).not.toHaveClass(/wk-sheet-open/);
    expect(errors, 'mobile sheet scroll should log no errors').toEqual([]);
});

test('Tab enters the phone sheet and Escape closes it and restores menu focus', async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize({ width: 412, height: 883 });
    await page.goto('/');
    const menu = page.locator('#wk-menu');
    const sheet = page.locator('#wk-sheet');
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await expect(sheet).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(sheet.locator('a, button').first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(sheet).toHaveJSProperty('hidden', true);
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(menu).toBeFocused();
    expect(errors).toEqual([]);
});

test('the phone sheet draws the focus ring whole, inside the sheet, on each kind of row, and readable on the Tools rows and the current page', async ({ page }) => {
    // The sheet clips outside rings. Selected rows use the selection text
    // colour for the ring, including the single-link Home and Contact rows.
    await page.addInitScript(() => localStorage.setItem('cf_theme', 'light'));
    await page.setViewportSize({ width: 412, height: 883 });
    const open = async url => {
        await page.goto(url, { waitUntil: url === '/contact.html' ? 'domcontentloaded' : 'load' });
        await page.locator('#wk-menu').press('Enter');
        await expect(page.locator('#wk-sheet')).toBeVisible();
    };
    const checkRing = async (name, sel, blue) => {
        const el = page.locator(sel).first();
        await el.evaluate((node) => { node.scrollIntoView({ block: 'center' }); node.focus(); });
        const r = await el.evaluate((node) => {
            const cs = getComputedStyle(node);
            const box = node.getBoundingClientRect();
            const sh = document.getElementById('wk-sheet');
            const sb = sh.getBoundingClientRect();
            const reach = parseFloat(cs.outlineOffset) + parseFloat(cs.outlineWidth);
            const row = node.closest('.wk-sh-row') || node;
            // Composite the ring over the first painted surface behind it.
            const rgb = value => value.match(/[\d.]+/g).map(Number);
            let surface = node;
            while (getComputedStyle(surface).backgroundColor === 'rgba(0, 0, 0, 0)') surface = surface.parentElement;
            const bg = rgb(getComputedStyle(surface).backgroundColor);
            const [red, green, blue, alpha = 1] = rgb(cs.outlineColor);
            const fg = [red, green, blue].map((v, i) => v * alpha + bg[i] * (1 - alpha));
            const luminance = channels => {
                const [r, g, b] = channels.map(v => {
                    const s = v / 255;
                    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
                });
                return 0.2126 * r + 0.7152 * g + 0.0722 * b;
            };
            const a = luminance(fg), b = luminance(bg);
            return {
                contrast: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
                top: box.top - reach, bottom: box.bottom + reach,
                clipTop: sb.top + sh.clientTop, clipBottom: sb.top + sh.clientTop + sh.clientHeight,
                visible: node.matches(':focus-visible'),
                style: cs.outlineStyle,
                left: box.left - reach, right: box.right + reach,
                clipLeft: sb.left + sh.clientLeft, clipRight: sb.left + sh.clientLeft + sh.clientWidth,
                ring: cs.outlineColor, ink: getComputedStyle(row).color,
            };
        });
        expect(r.visible, `${name} shows a focus ring`).toBe(true);
        expect(r.style, `${name}'s ring`).toBe('solid');
        expect(r.left, `${name}'s ring starts inside the sheet`).toBeGreaterThanOrEqual(r.clipLeft - 0.01);
        expect(r.right, `${name}'s ring ends inside the sheet`).toBeLessThanOrEqual(r.clipRight + 0.01);
        expect(r.top, `${name}'s ring top`).toBeGreaterThanOrEqual(r.clipTop - 0.01);
        expect(r.bottom, `${name}'s ring bottom`).toBeLessThanOrEqual(r.clipBottom + 0.01);
        if (blue) expect(r.ring, `${name}'s ring is the blue row's text colour`).toBe(r.ink);
        expect(r.contrast, `${name}'s ring against its background`).toBeGreaterThanOrEqual(3);
    };

    await open('/tools/signal-scaling.html');
    const kids = page.locator('#sh-tools');
    if (await kids.isHidden()) await page.locator('#wk-sheet .wk-sh-fold[aria-controls="sh-tools"]').click();
    await expect(kids).toBeVisible();
    const targets = [
        ['Home', '#wk-sheet .wk-sh-list > li > a.wk-sh-row[href="/"]', false],
        ['the Tools row', '#wk-sheet .wk-sh-row.is-here > a[href="/tools/"]', true],
        ['the Tools arrow', '#wk-sheet .wk-sh-row.is-here > .wk-sh-fold', true],
        ['a category', '#sh-tools details > summary', false],
        ['the page you are on', '#sh-tools a.wk-sh-page[aria-current="page"]', true],
    ];
    await page.keyboard.press('Tab');   // the last input is the keyboard, so a focus below shows its ring
    for (const target of targets) await checkRing(...target);

    for (const url of ['/', '/contact.html']) {
        await open(url);
        await page.keyboard.press('Tab');
        await checkRing(url, `#wk-sheet a.wk-sh-row.is-here[href="${url}"]`, true);
    }
});

test('on Home, Contact and a landing the phone sheet and the rail mark the page you are on', async ({ page }) => {
    // The sheet is the only menu on a phone. Its highlighted row has to be
    // announced as the current page too, as the tree's rows are. The rail
    // stands in for the folded tree; its Home and Contact are links, and
    // they say the same.
    for (const [url, row, rail] of [
        ['/', 'a.wk-sh-row[href="/"]', 'a.wk-rail-btn[href="/"]'],
        ['/contact.html', 'a.wk-sh-row[href="/contact.html"]', 'a.wk-rail-btn[href="/contact.html"]'],
        ['/tools/', '.wk-sh-split > a[href="/tools/"]', null],
    ]) {
        await page.setViewportSize({ width: 412, height: 883 });
        await page.goto(url, { waitUntil: url === '/contact.html' ? 'domcontentloaded' : 'load' });
        await page.click('#wk-menu');
        const sheet = page.locator('#wk-sheet');
        await expect(sheet).toBeVisible();
        await expect(sheet.locator(row), `${url}: its sheet row is the current page`).toHaveAttribute('aria-current', 'page');
        await expect(sheet.locator('[aria-current="page"]'), `${url}: one current page in the sheet`).toHaveCount(1);
        if (rail) {
            await expect(page.locator(rail), `${url}: its rail key is the current page`).toHaveAttribute('aria-current', 'page');
            await expect(page.locator('#wk-rail [aria-current]'), `${url}: one current page in the rail`).toHaveCount(1);
        }
    }
    // A deep page marks its own sheet row and no section's landing.
    await page.goto('/tools/signal-scaling.html');
    await page.click('#wk-menu');
    await expect(page.locator('#wk-sheet [aria-current="page"]')).toHaveCount(1);
    await expect(page.locator('#wk-sheet a.wk-sh-page[aria-current="page"]')).toHaveAttribute('href', '/tools/signal-scaling.html');
    await expect(page.locator('#wk-rail [aria-current]')).toHaveCount(0);
});

test('Tools sorts entries by title within each category', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    const groups = page.locator('#nt-tools .nt-fld');
    const n = await groups.count();
    expect(n, 'tools has several categories').toBeGreaterThan(2);
    for (let i = 0; i < n; i++) {
        const labels = await groups.nth(i).locator('a.nt-row .nt-lbl').allTextContents();
        expect(labels.length).toBeGreaterThan(0);
        expect(labels).toHaveLength(await groups.nth(i).locator('a.nt-row').count());
        const sorted = [...labels].sort((a, b) => a.localeCompare(b));
        expect(labels, 'category ' + i + ' should be title-sorted').toEqual(sorted);
    }
    expect(errors, 'title-order check should log no errors').toEqual([]);
});

test('Guides and Simulators expose pages directly without category groups', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    for (const [id, url] of [['nt-guides', '/bacnet/'], ['nt-simulators', '/simulators/pid-tuner.html']]) {
        await page.click('button.nt-fold[aria-controls="' + id + '"]');
        const list = page.locator('#' + id);
        await expect(list).toBeVisible();
        await expect(list.locator('.nt-fld')).toHaveCount(0);
        await expect(list.locator('a.nt-row[href="' + url + '"]')).toBeVisible();
    }
    expect(errors).toEqual([]);
});

test('the frame does not print and still shows on screen', async ({ page }) => {
    for (const url of ['/simulators/find-a-fault.html', '/simulators/staging-sequencer.html']) {
        await page.goto(url);
        await page.evaluate(() => window.scrollTo(0, 600));
        const parts = ['#wk-top', '#wk-side', '#wk-view', '#wk-status'].map((sel) => page.locator(sel));
        for (const part of parts) await expect(part, url + ' on screen').toBeVisible();
        await page.emulateMedia({ media: 'print' });
        expect(await page.evaluate(() => matchMedia('print').matches), 'printing').toBe(true);
        for (const part of parts) await expect(part, url + ' on paper').toBeHidden();
        await page.emulateMedia({ media: 'screen' });
        for (const part of parts) await expect(part, url + ' back on screen').toBeVisible();
    }
});

test('status strip resolves a link in the AHU graphic', async ({ page }) => {
    await page.goto('/simulators/ddc-workbench.html');
    await page.locator('#ahu-graphic a[href="/simulators/vfd-mock.html"]').focus();
    await expect(page.locator('#wk-st-msg')).toHaveText('controlsfreak.dev/simulators/vfd-mock');
});

test('tree focus returns to the pane fold key when its control disappears', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 800 });
    await page.goto('/tools/');
    const link = page.locator('#wk-nav .nt-lnk[aria-current="page"]');
    const rail = page.locator('.wk-rail-btn[data-rail="nt-tools"]');
    const fold = page.locator('#wk-pane-fold');
    await link.focus();
    await page.setViewportSize({ width: 900, height: 800 });
    await expect(rail).toBeVisible();
    await expect.soft(fold).toBeFocused();
    await rail.focus();
    await page.setViewportSize({ width: 1366, height: 800 });
    await expect(link).toBeVisible();
    await expect.soft(fold).toBeFocused();

    for (const control of [link, rail]) {
        await control.focus();
        await page.keyboard.press('[');
        await expect(control).toBeHidden();
        await expect.soft(fold).toBeFocused();
    }
});

test('phone sheet closes on outside click and every search trigger', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 900 });
    await page.goto('/');
    const menu = page.locator('#wk-menu');
    const sheet = page.locator('#wk-sheet');
    const palette = page.locator('#palette');
    for (const trigger of ['outside', '/', 'Control+k', 'button']) {
        await menu.click();
        await expect(sheet).toBeVisible();
        if (trigger === 'outside') {
            const box = await sheet.boundingBox();
            await page.mouse.click(5, box.y + box.height + 5);
        } else {
            if (trigger === 'button') await page.locator('#wk-psearch').click();
            else await page.keyboard.press(trigger);
            await expect(palette).toBeVisible();
            expect.soft(await sheet.isHidden(), trigger).toBe(true);
            await page.keyboard.press('Escape');
            await expect(palette).toBeHidden();
        }
        expect.soft(await sheet.isHidden(), trigger).toBe(true);
        expect.soft(await menu.getAttribute('aria-expanded'), trigger).toBe('false');
        expect.soft(await page.locator('body').getAttribute('class'), trigger).not.toContain('wk-sheet-open');
        await page.reload();
    }
});

test('current split row uses selection text for both focus rings', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/tools/');
    const row = page.locator('#wk-nav .nt-split:has(.nt-lnk[aria-current="page"])');
    const ink = await row.evaluate(el => getComputedStyle(el).color);
    await row.locator('.nt-lnk').focus();
    await page.keyboard.press('Shift+Tab');
    for (const selector of ['.nt-fold', '.nt-lnk']) {
        const control = row.locator(selector);
        await expect(control).toBeFocused();
        expect.soft(await control.evaluate(el => getComputedStyle(el).outlineColor)).toBe(ink);
        await page.keyboard.press('Tab');
    }
});

test('the tree follows the width band until a visitor folds it with storage blocked', async ({ page }) => {
    await page.addInitScript(() => {
        Storage.prototype.setItem = () => { throw new Error('Storage blocked'); };
    });
    const fold = page.locator('#wk-pane-fold');
    const resize = async (width) => {
        await page.setViewportSize({ width, height: 900 });
        // Let the media query change run even when the fold state should stay the same.
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    };
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.goto('/');
    await resize(1000);
    await expect(fold).toHaveAttribute('aria-expanded', 'false');
    await resize(1400);
    await expect(fold).toHaveAttribute('aria-expanded', 'true');

    await fold.click();
    await expect(fold).toHaveAttribute('aria-expanded', 'false');
    await resize(1000);
    await resize(1400);
    await expect(fold).toHaveAttribute('aria-expanded', 'false');
});

test('hover preserves the keyboard focus ring on a Tools card', async ({ page }) => {
    await page.goto('/tools/');
    const card = page.locator('.nav-card').first();
    await page.locator('.filter-chip').last().focus();
    await page.keyboard.press('Tab');
    await expect(card).toBeFocused();
    const outline = () => card.evaluate(el => {
        const style = getComputedStyle(el);
        return [style.outlineWidth, style.outlineStyle, style.outlineColor, style.outlineOffset];
    });
    const focused = await outline();
    await card.hover();
    expect(await outline()).toEqual(focused);
});

test('leaving the phone layout moves sheet or menu focus to the pane fold key', async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 883 });
    await page.goto('/');
    const menu = page.locator('#wk-menu');
    await menu.click();
    await page.keyboard.press('Tab');
    await expect(page.locator('#wk-sheet a, #wk-sheet button').first()).toBeFocused();
    await page.setViewportSize({ width: 1400, height: 900 });
    await expect(page.locator('#wk-pane-fold')).toBeFocused();

    await page.setViewportSize({ width: 412, height: 883 });
    await menu.focus();
    await page.setViewportSize({ width: 1400, height: 900 });
    await expect(page.locator('#wk-pane-fold')).toBeFocused();
});

test('the pane fold key receives focus if the browser drops sheet or menu focus before widening', async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 883 });
    await page.goto('/');
    const menu = page.locator('#wk-menu');
    const dropFocus = async () => {
        await page.evaluate(() => document.activeElement.blur());
        expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
    };
    await menu.click();
    await page.keyboard.press('Tab');
    await expect(page.locator('#wk-sheet a, #wk-sheet button').first()).toBeFocused();
    await dropFocus();
    await page.setViewportSize({ width: 1400, height: 900 });
    await expect(page.locator('#wk-pane-fold')).toBeFocused();

    await page.setViewportSize({ width: 412, height: 883 });
    await menu.focus();
    await dropFocus();
    await page.setViewportSize({ width: 1400, height: 900 });
    await expect(page.locator('#wk-pane-fold')).toBeFocused();
});

test('a press elsewhere clears menu focus before widening', async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 883 });
    await page.goto('/');
    const menu = page.locator('#wk-menu');
    await menu.focus();
    await page.locator('h1').click();
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(page.locator('#wk-pane-fold')).not.toBeFocused();
});

test('moving focus to another control clears menu focus before widening', async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 883 });
    await page.goto('/');
    await page.locator('#wk-menu').focus();
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator('#wk-psearch')).toBeFocused();
    await page.evaluate(() => document.activeElement.blur());
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(page.locator('#wk-pane-fold')).not.toBeFocused();
});

for (const [from, name, selector] of [
    [1366, 'a tree row', '#wk-nav a[aria-current="page"]'],
    [1366, 'the search key', '#nav-search-btn'],
    [1366, 'a title strip link', '.wk-title-right a'],
    [1024, 'a rail key', '.wk-rail-btn[data-rail]'],
    [701, 'the pane fold key', '#wk-pane-fold'],
]) {
    test(`entering the phone layout from ${from} moves focus from ${name} to the Menu key`, async ({ page }) => {
        await page.setViewportSize({ width: from, height: 800 });
        await page.goto('/tools/signal-scaling.html');
        const control = page.locator(selector).first();
        const menu = page.locator('#wk-menu');
        await control.focus();
        await expect(control).toBeFocused();
        await page.setViewportSize({ width: 390, height: 800 });
        await expect(menu).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(page.locator('#wk-sheet')).toBeVisible();

        // The browser may drop the focus before it announces the change.
        await page.setViewportSize({ width: from, height: 800 });
        // The Menu key had the focus, so frame.js moves it to the pane's fold
        // key on the media query's change event, which comes after the resize.
        await expect(page.locator('#wk-pane-fold')).toBeFocused();
        await control.focus();
        await expect(control).toBeFocused();
        await page.evaluate(() => document.activeElement.blur());
        expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
        await page.setViewportSize({ width: 390, height: 800 });
        await expect(menu).toBeFocused();
    });
}

test('entering the phone layout leaves focus alone when it had left the tree and strips', async ({ page }) => {
    const narrow = async () => {
        await page.setViewportSize({ width: 390, height: 800 });
        await expect(page.locator('#wk-menu')).toBeVisible();
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    };
    await page.setViewportSize({ width: 1366, height: 800 });
    await page.goto('/tools/signal-scaling.html');
    const row = page.locator('#wk-nav a[aria-current="page"]');
    await row.focus();
    await page.locator('h1').click();
    await narrow();
    await expect(page.locator('#wk-menu')).not.toBeFocused();

    await page.setViewportSize({ width: 1366, height: 800 });
    await row.focus();
    const field = page.locator('main input:visible').first();
    await field.focus();
    await narrow();
    await expect(field).toBeFocused();
});
