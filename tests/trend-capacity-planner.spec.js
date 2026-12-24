'use strict';
// Trend Capacity Planner — the page's own coverage.
//
// WHY A FILE OF ITS OWN: the page is a LISTED tool (a `canonical`, in the
// sitemap, the search index and the Tools tree under Protocols, with a
// card on the Tools landing), so it is in tests/pages.js, and
// smoke.spec.js, responsive.spec.js and contrast-sweep.spec.js walk it
// like every other page: a load and console check, an overflow check at
// 375px and the blocking contrast sweep in both themes. Those sweeps see
// the page as it loads, with the seeded example on screen. This file
// drives it through every state the inputs can put it in — no sideways
// scroll at phone width and AA contrast in both themes, in each verdict
// state and in the failure callout — plus what only a behavioural spec
// can: every control labelled and reachable by keyboard, the arithmetic
// on screen for cases worked by hand here, the validate-and-mute path,
// and that nothing the reader types into it survives a reload in browser storage.
// The frame keeps tree state in sessionStorage. The first
// block pins the listed state, from the build output: one clean
// canonical, the structured data head.njk emits for a tool, its place in
// the sitemap, the search index, the manifest and the tree, and the
// landing card that links to it.
//
// The figures in the worked cases are computed in the comments beside
// them from 86,400 seconds and 24 hours a day — never by calling the
// engine, which tests/trend-capacity-engine.spec.js checks on its own.

const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');

const URL_PATH = '/tools/trend-capacity-planner.html';
const SLUG = 'trend-capacity-planner';
// The canonical as the frontmatter writes it (.html, the source of truth)
// and as head.njk, the sitemap and the JSON-LD render it (clean).
const SOURCE_URL = 'https://controlsfreak.dev' + URL_PATH;
const CLEAN_URL = SOURCE_URL.replace(/\.html$/, '');
const SITE = path.join(__dirname, '..', '_site');
const BUILT = path.join(SITE, 'tools', SLUG + '.html');
const SOURCE = path.join(__dirname, '..', 'html', 'tools', SLUG + '.html');

// Fields and group folds in Tab order. The mode select comes
// before the capacity number: the reader says which record limit the
// number is before typing it.
const CONTROLS = [
    'Points',
    'tcp-interval-count', 'tcp-interval', 'tcp-interval-unit',
    'tcp-cov-count', 'tcp-cov-rate',
    'tcp-capacity-mode', 'tcp-capacity', 'tcp-target', 'Records per day', 'Scope',
];

// The capacity field's caption and hint in each mode, typed here, never
// read off the page. The per-log pair is also the static markup.
const CAPACITY_TEXT = {
    'per-log': {
        label: 'Records per log',
        hint: 'The most records one trend log keeps. If you set that count yourself on each trend, ' +
            'type the count you plan to set: “Capacity needed” shows the count that holds your target. ' +
            'If the controller fixes it, look it up in its documentation. The tool carries no device’s figure.',
    },
    shared: {
        label: 'Records in the shared total',
        hint: 'One total for the whole device, shared by every log on it. ' +
            'It is not the record count set on a single trend. ' +
            'Look it up in the device’s own documentation; the tool carries no device’s figure.',
    },
};

// The caption and hint follow the select, and the hint stays attached to
// the field (its accessible description), in whichever mode is asked.
async function expectCapacityText(page, mode, why) {
    const t = CAPACITY_TEXT[mode];
    await expect(page.locator('#tcp-capacity-mode'), why).toHaveValue(mode);
    await expect(page.locator('#tcp-capacity-label'), why).toHaveText(t.label);
    await expect(page.locator('#tcp-capacity-hint'), why).toHaveText(t.hint);
    await expect(page.locator('#tcp-capacity'), why).toHaveAccessibleName(t.label);
    await expect(page.locator('#tcp-capacity'), why).toHaveAccessibleDescription(t.hint);
}
const FIELD = {
    intervalCount: '#tcp-interval-count', intervalValue: '#tcp-interval', intervalUnit: '#tcp-interval-unit',
    covCount: '#tcp-cov-count', covRate: '#tcp-cov-rate',
    capacity: '#tcp-capacity', mode: '#tcp-capacity-mode', targetDays: '#tcp-target',
};

async function open(page, opts) {
    const o = Object.assign({ theme: 'dark', width: 1280, height: 900 }, opts);
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()));
    await page.addInitScript((t) => {
        try { localStorage.setItem('cf_theme', t); } catch (e) { /* private mode */ }
    }, o.theme);
    await page.setViewportSize({ width: o.width, height: o.height });
    await page.emulateMedia({ colorScheme: o.theme, reducedMotion: 'reduce' });
    const response = await page.goto(URL_PATH);
    // Headless Chromium and the dark default disagree, so neither theme
    // can be assumed: assert what actually rendered before measuring it.
    await expect(page.locator('html')).toHaveAttribute('data-theme', o.theme);
    await expect(page.locator('#tcp-verdict')).toBeVisible();
    return { errors, response };
}

// Type values in the way a reader does: fill() fires `input`, and
// selectOption() fires `input` and `change`. The page recalculates on
// `input`, from every field.
async function set(page, values) {
    for (const [key, v] of Object.entries(values)) {
        const sel = FIELD[key];
        if (key === 'intervalUnit' || key === 'mode') await page.selectOption(sel, String(v));
        else await page.fill(sel, String(v));
    }
}

const SEED = {
    intervalCount: 20, intervalValue: 15, intervalUnit: 'min',
    covCount: 5, covRate: 6, capacity: 1000, mode: 'per-log', targetDays: 30,
};

// Per-log buffers only: the interval cannot help a change-of-value log.
const COV_NOTE = 'In this tool, no logging interval changes a change-of-value log, so those logs fall short at any interval; ' +
    'the capacity needed above holds them.';

// Every output, as the reader sees it. A hidden row reads as null.
async function screen(page) {
    return page.evaluate(() => {
        const text = (id) => {
            const el = document.getElementById(id);
            const row = el.closest('.ps-row');
            if ((row && row.hidden) || el.hidden) return null;
            return el.textContent.trim();
        };
        const pill = document.getElementById('tcp-verdict');
        const callout = document.getElementById('tcp-callout');
        return {
            rateInterval: text('tcp-rate-interval'),
            rateCov: text('tcp-rate-cov'),
            rateAll: text('tcp-rate-all'),
            daysInterval: text('tcp-days-interval'),
            daysCov: text('tcp-days-cov'),
            daysShared: text('tcp-days-shared'),
            verdict: pill.hidden ? null : pill.textContent.trim(),
            verdictClass: pill.hidden ? null : pill.className,
            needCapacity: text('tcp-need-capacity'),
            needInterval: text('tcp-need-interval'),
            needIntervalLabel: text('tcp-need-interval-label'),
            needIntervalNote: text('tcp-need-interval-note'),
            formula: document.getElementById('tcp-formula').textContent.trim(),
            callout: callout.hidden ? null : callout.textContent.trim(),
        };
    });
}

// ══════════════════════════════════════════════════════════════════════
test.describe('trend capacity planner: listed', () => {

    const builtPages = () => {
        const pages = [];
        const walk = (dir) => {
            for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
                const p = path.join(dir, ent.name);
                if (ent.isDirectory()) walk(p);
                else if (ent.name.endsWith('.html')) pages.push(p);
            }
        };
        walk(SITE);
        return pages;
    };
    const frontmatter = () => /^---\n([\s\S]*?)\n---/.exec(fs.readFileSync(SOURCE, 'utf8'))[1];

    test('the source frontmatter is the listed-page shape', () => {
        const fm = frontmatter();
        // The canonical keeps the .html form: it is the source of truth,
        // and only the rendered crawl signals are clean.
        expect(fm.split('\n')).toContain('canonical: ' + SOURCE_URL);
        expect(fm).toMatch(/^nav: tools$/m);
        expect(fm).toMatch(/^category: protocols$/m);
        expect(fm).toMatch(/^keywords: \S/m);
        expect(fm).not.toMatch(/^noindex:/m);
        expect(fm).not.toMatch(/^eleventyExcludeFromCollections:/m);
        // descriptionLengthGuard reaches the page through the collections
        // now; the rule is pinned here on the page as well.
        const desc = /^description: (.*)$/m.exec(fm)[1];
        expect(desc.length).toBeGreaterThanOrEqual(140);
        expect(desc.length).toBeLessThanOrEqual(160);
    });

    // What head.njk emits for a listed tool: one canonical and one og:url,
    // both in the clean form, no robots meta, and two JSON-LD blocks — a
    // BreadcrumbList (Home, Tools, the page) and a SoftwareApplication —
    // each addressed by the clean canonical.
    test('the page is built with one clean canonical, no noindex, and the JSON-LD head.njk emits for a tool', () => {
        expect(fs.existsSync(BUILT), 'built at _site/tools/trend-capacity-planner.html').toBe(true);
        const html = fs.readFileSync(BUILT, 'utf8');
        const all = (re) => [...html.matchAll(re)].map((m) => m[1]);
        // head.njk passes the canonical through cleanCanonical, so the
        // crawl-facing address has no .html (CLAUDE.md, Conventions).
        expect(all(/<link rel="canonical" href="([^"]*)">/g)).toEqual([CLEAN_URL]);
        expect(all(/<meta property="og:url" content="([^"]*)">/g)).toEqual([CLEAN_URL]);
        // No robots meta and no keywords meta, matched on the attribute
        // whatever its quotes or spacing, so a change in how head.njk writes
        // a tag cannot let one through unseen (codebase-issues #291).
        expect(html).not.toMatch(/name\s*=\s*["']?robots\b/i);
        // `keywords` feeds the search index only, never a meta tag.
        expect(html).not.toMatch(/name\s*=\s*["']?keywords\b/i);

        const blocks = all(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g).map((s) => JSON.parse(s));
        expect(blocks.map((b) => b['@type'])).toEqual(['BreadcrumbList', 'SoftwareApplication']);
        const [crumb, app] = blocks;
        expect(crumb.itemListElement.map((i) => [i.position, i.name, i.item])).toEqual([
            [1, 'Home', 'https://controlsfreak.dev/'],
            [2, 'Tools', 'https://controlsfreak.dev/tools/'],
            [3, 'Trend Capacity Planner', CLEAN_URL],
        ]);
        expect(app.name).toBe('Trend Capacity Planner');
        expect(app.description).toBe(/^description: (.*)$/m.exec(frontmatter())[1]);
        expect(app.url).toBe(CLEAN_URL);
        expect(app.applicationCategory).toBe('UtilityApplication');
        expect(app.operatingSystem).toBe('Web');
        expect(app.offers).toEqual({ '@type': 'Offer', price: '0', priceCurrency: 'USD' });
    });

    test('in the sitemap, the search index, the page manifest and the Tools tree under Protocols', () => {
        // The sitemap carries the clean form; the search index the .html
        // form (client-side navigation, not a crawl signal).
        const sitemap = fs.readFileSync(path.join(SITE, 'sitemap.xml'), 'utf8');
        const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
        expect(locs.length, 'sanity: the sitemap was read').toBeGreaterThan(100);
        expect(locs.filter((u) => u === CLEAN_URL), 'one sitemap entry, clean form').toHaveLength(1);
        expect(locs.filter((u) => u.includes(SLUG)), 'no second form of the address').toHaveLength(1);

        const index = JSON.parse(fs.readFileSync(path.join(SITE, 'search-index.json'), 'utf8'));
        const hits = index.filter((e) => e.url.includes(SLUG));
        expect(hits, 'one search-index entry').toHaveLength(1);
        expect(hits[0].url).toBe(URL_PATH);
        expect(hits[0].title).toBe('Trend Capacity Planner');
        expect(hits[0].section).toBe('tools');
        expect(hits[0].keywords, 'the search-only keywords reach the index').toContain('retention');

        // The manifest holds { name, url } objects, so the address is
        // compared. Being in it is what puts the page through smoke,
        // responsive and contrast-sweep.
        const PAGES = require('./pages');
        expect(PAGES.length, 'sanity: the manifest was loaded').toBeGreaterThan(100);
        expect(PAGES.filter((p) => p.url === URL_PATH), 'tests/pages.js lists the page once').toHaveLength(1);

        // The tree is built from the collections into every page's nav, so
        // every built page that has a nav carries the entry: once, filed
        // under Protocols, named by its title.
        const entry = new RegExp(`<a class="nt-row" href="${URL_PATH.replace(/\./g, '\\.')}"[^>]*>.*?<span class="nt-lbl">([^<]*)</span></a>`, 'g');
        const pages = builtPages();
        expect(pages.length, 'sanity: the built site has pages').toBeGreaterThan(100);
        let navs = 0;
        const wrong = [];
        for (const p of pages) {
            const m = /<nav class="nt" id="wk-nav"[\s\S]*?<\/nav>/.exec(fs.readFileSync(p, 'utf8'));
            if (!m) continue;
            navs += 1;
            const sub = (/<ul class="nt-kids" id="nt-tools-protocols"[^>]*>([\s\S]*?)<\/ul>/.exec(m[0]) || [])[1] || '';
            const inNav = [...m[0].matchAll(entry)].map((x) => x[1]);
            const inSub = [...sub.matchAll(entry)].map((x) => x[1]);
            if (inNav.length !== 1 || inSub.length !== 1 || inSub[0] !== 'Trend Capacity Planner') {
                wrong.push(`${path.relative(SITE, p)}: ${inNav.length} in the nav, ${inSub.length} under Protocols`);
            }
        }
        expect(navs, 'sanity: the nav was found on the pages').toBeGreaterThan(100);
        expect(wrong).toEqual([]);
    });

    // Where the page is linked from, in page content (inside <main>; the
    // nav tree on every page is the test above). A page may grow a link
    // later, so this is "at least these", not "only these".
    test('linked from the Tools landing, filed under Protocols, and from the commissioning lesson', () => {
        const needle = `href="${URL_PATH}"`;
        const linkedIn = {};
        for (const p of builtPages()) {
            const main = /<main\b[^>]*\sid="main"[\s\S]*?<\/main>/.exec(fs.readFileSync(p, 'utf8'));
            if (!main) continue;
            const n = main[0].split(needle).length - 1;
            if (n) linkedIn[path.relative(SITE, p)] = n;
        }
        const expected = {
            'tools/index.html': 1,     // the landing card
            // Its related-tools column: the lesson whose trend-logs section
            // stands up change-of-value or short-interval logs and reads
            // them back across real operating swings.
            'education/controls-commissioning.html': 1,
        };
        for (const [file, n] of Object.entries(expected)) {
            expect(linkedIn[file], `${file} links the tool in its content`).toBe(n);
        }
        // The landing card carries the category its filter chip counts.
        const landing = fs.readFileSync(path.join(SITE, 'tools', 'index.html'), 'utf8');
        expect(landing).toContain(`data-category="protocols" href="${URL_PATH}"`);
    });

    test('the page links only to pages that exist', () => {
        const html = fs.readFileSync(BUILT, 'utf8');
        const main = /<main id="main">([\s\S]*?)<\/main>/.exec(html)[1];
        const hrefs = [...main.matchAll(/href="([^"#]+)"/g)].map((m) => m[1]);
        expect(hrefs).toEqual(expect.arrayContaining(['/education/controls-commissioning.html', '/tools/']));
        for (const h of hrefs) {
            const file = h.endsWith('/') ? path.join(SITE, h, 'index.html') : path.join(SITE, h);
            expect(fs.existsSync(file), h).toBe(true);
        }
    });
});

// ══════════════════════════════════════════════════════════════════════
test.describe('trend capacity planner: loads clean', () => {

    for (const theme of ['dark', 'light']) {
        test(`${theme}: 200, one h1, the house shape, no console or page errors`, async ({ page }) => {
            const { errors, response } = await open(page, { theme });
            expect(response.status()).toBe(200);
            await expect(page.locator('h1')).toHaveCount(1);
            await expect(page.locator('h1.tool-card-title')).toContainText('Trend Capacity Planner');
            await expect(page.locator('.section-label').first()).toHaveText('Tools · Trend Capacity Planner');
            await expect(page.locator('main#main')).toHaveCount(1);
            // The current row belongs to Tools
            await expect(page.locator('#wk-nav .nt-sec:has(a.nt-row[aria-current="page"]) > .nt-split > a.nt-lnk')).toHaveAttribute('href', '/tools/');
            await expect(page.locator('a.back-link')).toHaveAttribute('href', '/tools/');
            await expect(page.locator('.tcp-card p.ref-note')).toHaveCount(1);
            // Drive every branch once so a runtime error anywhere surfaces.
            await set(page, { capacity: 3000 });
            await set(page, { mode: 'shared', capacity: 10000 });
            await set(page, { capacity: '' });
            await set(page, { capacity: 1000, mode: 'per-log' });
            expect(errors).toEqual([]);
        });
    }

    test('planner settings reset on reload with only frame session keys excluded', async ({ page }) => {
        await open(page);
        const storage = () => page.evaluate(() => {
            const frame = new Set(['cf_tree', 'cf_tree_folds', 'cf_tree_scroll', 'cf_lesson_pane']);
            return {
                local: Object.keys(localStorage).sort(),
                session: Object.keys(sessionStorage).filter((key) => !frame.has(key)).sort(),
                cookie: document.cookie,
            };
        });
        const before = await storage();
        await set(page, { intervalCount: 3, capacity: 777, mode: 'shared', intervalUnit: 'h', targetDays: 2 });
        await page.reload();
        const after = await storage();
        expect(after).toEqual(before);
        // and nothing survives a reload: the seeded example is back
        await expect(page.locator('#tcp-capacity')).toHaveValue('1000');
    });
});

// ══════════════════════════════════════════════════════════════════════
test.describe('trend capacity planner: the arithmetic on screen (worked by hand)', () => {

    test('case 1, the seeded example: per-log buffers, both kinds fall short', async ({ page }) => {
        await open(page);
        const s = await screen(page);
        expect(s).toEqual({
            rateInterval: '96 records/day',         // 86400 ÷ (15 × 60)
            rateCov: '144 records/day',             // 6 × 24
            rateAll: '2,640 records/day',           // 20 × 96 + 5 × 144 = 1920 + 720
            daysInterval: '10.4 days',              // 1000 ÷ 96 = 10.42, rounded down
            daysCov: '6.9 days',                    // 1000 ÷ 144 = 6.94, rounded down
            daysShared: null,                       // per-log: no shared figure
            verdict: 'Falls short: interval logs hold 10.4 days and change-of-value logs 6.9 days, of the 30 asked for.',
            verdictClass: 'status-pill error',
            needCapacity: '4,320 records per log',  // 30 × 144 (the faster-filling kind)
            needInterval: '43 min 12 s (2,592 s)',  // 30 × 86400 ÷ 1000 = 2592 = 43 × 60 + 12
            // per-log: that interval fixes only the interval logs, and the
            // change-of-value logs (6.9 days) fall short at any interval
            needIntervalLabel: 'Shortest interval for the interval logs',
            needIntervalNote: COV_NOTE,
            formula: '15 min = 900 s. Interval log: 1,000 ÷ (86,400 ÷ 900) ≈ 10.4 days. ' +
                'Change-of-value log: 1,000 ÷ (6 × 24) ≈ 6.9 days. ' +
                'Capacity needed: 30 × (6 × 24) = 4,320 records per log. ' +
                'Shortest interval: 30 × 86,400 ÷ 1,000 = 2,592 s.',
            callout: null,
        });
    });

    test('case 2, a shared capacity that holds the target', async ({ page }) => {
        await open(page);
        await set(page, { intervalCount: 20, intervalValue: 5, intervalUnit: 'min', covCount: 10, covRate: 2,
            capacity: 50000, mode: 'shared', targetDays: 7 });
        const s = await screen(page);
        expect(s).toEqual({
            rateInterval: '288 records/day',        // 86400 ÷ 300
            rateCov: '48 records/day',              // 2 × 24
            rateAll: '6,240 records/day',           // 20 × 288 + 10 × 48 = 5760 + 480
            daysInterval: null,
            daysCov: null,
            daysShared: '8.0 days',                 // 50000 ÷ 6240 = 8.01, rounded down
            verdict: 'Holds the target of 7 days.',
            verdictClass: 'status-pill ok',
            needCapacity: '43,680 records in all',  // 7 × 6240
            // change-of-value share 7 × 10 × 48 = 3360, leaving 46,640;
            // 20 × 86400 × 7 ÷ 46640 = 259.35 s, rounded up to 260 = 4 × 60 + 20
            needInterval: '4 min 20 s (260 s)',
            needIntervalLabel: 'Shortest logging interval that holds it', // shared: it holds the whole target
            needIntervalNote: null,
            formula: '5 min = 300 s. All logs: 50,000 ÷ (20 × 86,400 ÷ 300 + 10 × 2 × 24) ≈ 8.0 days. ' +
                'Capacity needed: 7 × (20 × 86,400 ÷ 300 + 10 × 2 × 24) = 43,680 records in all. ' +
                'Shortest interval: 20 × 86,400 × 7 ÷ (50,000 − 7 × 10 × 2 × 24) ≈ 260 s.',
            callout: null,
        });
    });

    test('case 3, mixed: interval logs hold it, change-of-value logs fall short (.warn)', async ({ page }) => {
        await open(page);
        await set(page, { capacity: 3000 });
        const s = await screen(page);
        expect(s.daysInterval).toBe('31.2 days');   // 3000 ÷ 96 = 31.25, rounded down
        expect(s.daysCov).toBe('20.8 days');        // 3000 ÷ 144 = 20.83
        expect(s.verdict).toBe('Interval logs hold it, change-of-value logs fall short: 20.8 days of the 30 asked for.');
        expect(s.verdictClass).toBe('status-pill warn');
        expect(s.needInterval).toBe('14 min 24 s (864 s)'); // 30 × 86400 ÷ 3000 = 864
        expect(s.needIntervalLabel).toBe('Shortest interval for the interval logs');
        expect(s.needIntervalNote, 'the change-of-value logs fall short at any interval').toBe(COV_NOTE);
        // 5000 records: 5000 ÷ 96 = 52.1 and 5000 ÷ 144 = 34.7 days, both
        // past 30, so the note goes
        await set(page, { capacity: 5000 });
        const t = await screen(page);
        expect(t.verdict).toBe('Holds the target of 30 days.');
        expect(t.needIntervalNote).toBeNull();
    });

    test('case 4, shared: the change-of-value points alone overrun the capacity', async ({ page }) => {
        await open(page);
        await set(page, { mode: 'shared', capacity: 10000 });
        const s = await screen(page);
        expect(s.daysShared).toBe('3.7 days');      // 10000 ÷ 2640 = 3.79
        expect(s.verdict).toBe('Falls short: holds 3.7 days of the 30 asked for.');
        expect(s.verdictClass).toBe('status-pill error');
        expect(s.needCapacity).toBe('79,200 records in all'); // 30 × 2640
        // 30 × 5 × 144 = 21,600 records over the target, against 10,000
        expect(s.needInterval).toBe('None: change-of-value points alone need 21,600 of the 10,000 records');
        expect(s.needIntervalNote, 'the per-log note stays out of shared mode').toBeNull();
    });

    test('case 5, under two days: hours too, and a zero count drops its rows', async ({ page }) => {
        await open(page);
        await set(page, { intervalCount: 1, intervalValue: 1, intervalUnit: 'min', covCount: 0, capacity: 2000, targetDays: 2 });
        const s = await screen(page);
        expect(s.rateInterval).toBe('1,440 records/day');        // 86400 ÷ 60
        expect(s.rateCov, 'the change-of-value row drops').toBeNull();
        expect(s.daysCov).toBeNull();
        expect(s.daysInterval).toBe('1.3 days (33.3 hours)');    // 2000 ÷ 1440 = 1.389 d = 33.33 h
        expect(s.verdict).toBe('Falls short: holds 1.3 days (33.3 hours) of the 2 asked for.');
        expect(s.needCapacity).toBe('2,880 records per log');    // 2 × 1440
        expect(s.needInterval).toBe('1 min 27 s (87 s)');        // 2 × 86400 ÷ 2000 = 86.4, up to 87
        expect(s.formula).not.toContain('Change-of-value');
        expect(s.needIntervalNote, 'no change-of-value logs, no note').toBeNull();
        // and the interval side drops the same way
        await set(page, { intervalCount: 0, covCount: 5 });
        const t = await screen(page);
        expect(t.rateInterval).toBeNull();
        expect(t.daysInterval).toBeNull();
        expect(t.needInterval, 'no interval points, no shortest interval').toBeNull();
        expect(t.rateCov).toBe('144 records/day');                // 6 × 24
        expect(t.daysCov).toBe('13.8 days');                      // 2000 ÷ 144 = 13.89, rounded down
        expect(t.verdict).toBe('Holds the target of 2 days.');
    });

    test('case 6, the boundary: one record short reads 29.9, never 30', async ({ page }) => {
        await open(page);
        // 1 point at 900 s: 96 records/day; 30 days needs exactly 2880.
        await set(page, { intervalCount: 1, intervalValue: 900, intervalUnit: 's', covCount: 0, targetDays: 30, capacity: 2879 });
        let s = await screen(page);
        expect(s.daysInterval).toBe('29.9 days');   // 2879 ÷ 96 = 29.990, rounded DOWN
        expect(s.verdict).toBe('Falls short: holds 29.9 days of the 30 asked for.');
        expect(s.needCapacity).toBe('2,880 records per log');
        await set(page, { capacity: 2880 });
        s = await screen(page);
        expect(s.daysInterval).toBe('30.0 days');
        expect(s.verdict).toBe('Holds the target of 30 days.');
        expect(s.verdictClass).toBe('status-pill ok');
        // A target in hundredths: 2,876 ÷ 96 = 29.958 holds 29.95, and the
        // row shows it to the target's places, not as 29.9 below it.
        await set(page, { capacity: 2876, targetDays: 29.95 });
        s = await screen(page);
        expect(s.daysInterval).toBe('29.95 days');
        expect(s.verdict).toBe('Holds the target of 29.95 days.');
    });
});

// ══════════════════════════════════════════════════════════════════════
test.describe('trend capacity planner: validate-and-mute', () => {

    const cases = [
        [{ capacity: '' }, 'tcp-capacity', 'Enter a capacity greater than 0 records.'],
        [{ capacity: '0' }, 'tcp-capacity', 'Enter a capacity greater than 0 records.'],
        [{ capacity: '99.5' }, 'tcp-capacity', 'Capacity counts records, so it must be a whole number.'],
        [{ intervalCount: '2.5' }, 'tcp-interval-count', 'Interval-logged points must be a whole number, 0 or more.'],
        [{ covCount: '-1' }, 'tcp-cov-count', 'Change-of-value points must be a whole number, 0 or more.'],
        [{ intervalValue: '0' }, 'tcp-interval', 'Enter a logging interval greater than 0.'],
        [{ covRate: '' }, 'tcp-cov-rate', 'Enter your estimate of changes per hour, per point.'],
        [{ targetDays: '-3' }, 'tcp-target', 'Enter a retention target greater than 0 days.'],
    ];
    for (const [edit, id, message] of cases) {
        test(`${JSON.stringify(edit)} mutes every output and names the field`, async ({ page }) => {
            await open(page);
            await set(page, edit);
            const s = await screen(page);
            expect(s.callout).toBe(message);
            expect(s.verdict).toBeNull();
            expect(s.formula).toBe('');
            for (const k of ['rateInterval', 'rateCov', 'rateAll', 'daysInterval', 'daysCov', 'needCapacity', 'needInterval']) {
                expect(s[k], k).toBe('—');
            }
            await expect(page.locator('#' + id)).toHaveAttribute('aria-invalid', 'true');
            const muted = await page.locator('.tcp-card .ps-value:not(.muted)').evaluateAll(
                (els) => els.filter((e) => !e.closest('.ps-row').hidden).map((e) => e.id));
            expect(muted, 'every visible value is muted').toEqual([]);
            // Fixing the field brings the outputs back and clears the mark.
            await set(page, SEED);
            await expect(page.locator('#tcp-days-interval')).toHaveText('10.4 days');
            await expect(page.locator('#' + id)).not.toHaveAttribute('aria-invalid', 'true');
            await expect(page.locator('#tcp-callout')).toBeHidden();
        });
    }

    test('both counts at 0 names both fields', async ({ page }) => {
        await open(page);
        await set(page, { intervalCount: 0, covCount: 0 });
        const s = await screen(page);
        expect(s.callout).toBe('Both point counts are 0. Enter at least one interval-logged or change-of-value point.');
        await expect(page.locator('#tcp-interval-count')).toHaveAttribute('aria-invalid', 'true');
        await expect(page.locator('#tcp-cov-count')).toHaveAttribute('aria-invalid', 'true');
    });
});

// ══════════════════════════════════════════════════════════════════════
test.describe('trend capacity planner: which record limit, asked first', () => {

    test('the built page carries the per-log caption and hint, the select first', () => {
        // First paint, before any script runs: the static markup must
        // already match the default option.
        const html = fs.readFileSync(BUILT, 'utf8');
        const label = /<label\b[^>]*\bid="tcp-capacity-label"[^>]*>([\s\S]*?)<\/label>/.exec(html);
        expect(label, 'the capacity label carries id="tcp-capacity-label"').not.toBeNull();
        expect(label[0]).toContain('for="tcp-capacity"');
        expect(label[1].trim()).toBe(CAPACITY_TEXT['per-log'].label);
        const hint = /<p\b[^>]*\bid="tcp-capacity-hint"[^>]*>([\s\S]*?)<\/p>/.exec(html);
        expect(hint, 'the capacity hint').not.toBeNull();
        expect(hint[1].trim()).toBe(CAPACITY_TEXT['per-log'].hint);
        expect(html).toContain('<option value="per-log" selected>');
        const select = html.indexOf('id="tcp-capacity-mode"');
        const number = html.indexOf('id="tcp-capacity"');
        expect(select, 'sanity: the select is in the page').toBeGreaterThan(-1);
        expect(number, 'sanity: the number is in the page').toBeGreaterThan(-1);
        expect(select, 'the select comes before the number').toBeLessThan(number);
        expect(number, 'the hint follows the number').toBeLessThan(hint.index);
    });

    test('the caption and hint switch with the select, and switch back', async ({ page }) => {
        await open(page);
        await expectCapacityText(page, 'per-log', 'seeded');
        await set(page, { mode: 'shared' });
        await expectCapacityText(page, 'shared', 'switched to shared');
        // the arithmetic itself is untouched: the seeded figures, shared
        expect((await screen(page)).daysShared).toBe('0.3 days (9.0 hours)'); // 1000 ÷ 2640 = 0.378 d = 9.09 h
        await set(page, { mode: 'per-log' });
        await expectCapacityText(page, 'per-log', 'switched back');
        expect((await screen(page)).daysInterval).toBe('10.4 days');
    });

    test('they follow the select while a different field is invalid', async ({ page }) => {
        await open(page);
        await set(page, { covRate: '' });
        await expect(page.locator('#tcp-callout')).toHaveText('Enter your estimate of changes per hour, per point.');
        await set(page, { mode: 'shared' });
        await expect(page.locator('#tcp-callout'), 'still invalid').toBeVisible();
        await expectCapacityText(page, 'shared', 'shared, another field invalid');
        await set(page, { mode: 'per-log' });
        await expect(page.locator('#tcp-callout'), 'still invalid').toBeVisible();
        await expectCapacityText(page, 'per-log', 'per-log, another field invalid');
    });
});

// ══════════════════════════════════════════════════════════════════════
test.describe('trend capacity planner: labels and keyboard', () => {

    test('every control has a label, and the visible captions are the ones named', async ({ page }) => {
        await open(page);
        const controls = await page.evaluate(() =>
            Array.from(document.querySelectorAll('.tcp-card input, .tcp-card select, .tcp-card textarea, .tcp-card button'))
                .map((el) => ({
                    id: el.matches('.wk-grp') ? el.textContent.trim() : el.id,
                    fold: el.matches('.wk-grp'),
                    label: el.labels && el.labels.length ? el.labels[0].textContent.trim() : null,
                    aria: el.getAttribute('aria-label'),
                })));
        expect(controls.map((c) => c.id)).toEqual(CONTROLS);
        for (const c of controls) {
            if (c.fold) {
                await expect(page.getByRole('button', { name: c.id, exact: true })).toHaveClass('wk-grp');
                continue;
            }
            expect(c.label || c.aria, c.id + ' is labelled').toBeTruthy();
        }
        // The accessible names, as a screen reader gets them.
        const named = [
            ['spinbutton', 'Interval-logged points', 'tcp-interval-count'],
            ['spinbutton', 'Logging interval', 'tcp-interval'],
            ['combobox', 'Logging interval unit', 'tcp-interval-unit'],
            ['spinbutton', 'Change-of-value points', 'tcp-cov-count'],
            ['spinbutton', 'Changes per hour, per point (your estimate)', 'tcp-cov-rate'],
            ['combobox', 'Which record limit', 'tcp-capacity-mode'],
            ['spinbutton', CAPACITY_TEXT['per-log'].label, 'tcp-capacity'],
            ['spinbutton', 'Retention target, in days', 'tcp-target'],
        ];
        for (const [role, name, id] of named) {
            await expect(page.getByRole(role, { name, exact: true })).toHaveAttribute('id', id);
        }
        // The capacity hint is attached to its field, not just near it.
        await expect(page.locator('#tcp-capacity')).toHaveAttribute('aria-describedby', 'tcp-capacity-hint');
        await expectCapacityText(page, 'per-log', 'seeded');
        // The number's name follows the select; the select's own name does not move.
        await set(page, { mode: 'shared' });
        await expect(page.getByRole('spinbutton', { name: CAPACITY_TEXT.shared.label, exact: true }))
            .toHaveAttribute('id', 'tcp-capacity');
        await expect(page.getByRole('spinbutton', { name: CAPACITY_TEXT['per-log'].label, exact: true })).toHaveCount(0);
        await expect(page.getByRole('combobox', { name: 'Which record limit', exact: true }))
            .toHaveAttribute('id', 'tcp-capacity-mode');
        await expectCapacityText(page, 'shared', 'shared');
    });

    test('Tab reaches every control in order, and typing recalculates', async ({ page }) => {
        await open(page);
        const reached = [];
        for (let i = 0; i < 120 && reached.length < CONTROLS.length; i++) {
            await page.keyboard.press('Tab');
            const id = await page.evaluate(() => {
                const el = document.activeElement;
                return el.matches('main .wk-grp') ? el.textContent.trim() : el.id;
            });
            if (CONTROLS.includes(id) && !reached.includes(id)) reached.push(id);
        }
        expect(reached).toEqual(CONTROLS);

        // Keyboard only: Shift+Tab back to the capacity field (the hint
        // under it takes no focus), retype it.
        await page.focus('#tcp-target');
        await page.keyboard.press('Shift+Tab');
        expect(await page.evaluate(() => document.activeElement.id)).toBe('tcp-capacity');
        await page.keyboard.press('Control+A');
        await page.keyboard.type('3000');
        await expect(page.locator('#tcp-days-interval')).toHaveText('31.2 days');
        // A select is operable from the keyboard too: one more Shift+Tab
        // reaches the mode select above the number.
        await page.keyboard.press('Shift+Tab');
        expect(await page.evaluate(() => document.activeElement.id)).toBe('tcp-capacity-mode');
        await page.keyboard.press('ArrowDown');
        await expect(page.locator('#tcp-capacity-mode')).toHaveValue('shared');
        await expect(page.locator('#tcp-days-shared')).toHaveText('1.1 days (27.2 hours)'); // 3000 ÷ 2640 = 1.136 d = 27.27 h
        await expectCapacityText(page, 'shared', 'changed from the keyboard');
        // and Tab leads from the select to the number it describes
        await page.keyboard.press('Tab');
        expect(await page.evaluate(() => document.activeElement.id)).toBe('tcp-capacity');
    });
});

// ══════════════════════════════════════════════════════════════════════
test.describe('trend capacity planner: phone width', () => {

    // Same clipping test as responsive.spec.js, which checks this page
    // only as it loads, at 375px: the document must not scroll sideways,
    // and no element may clip content it was not designed to clip.
    const INTENTIONAL = 'input, textarea, select, .sr-only';
    async function offenders(page) {
        // frame-tool.js fits the read-out rows a frame after their text changes.
        await page.evaluate(async () => {
            await document.fonts.ready;
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        });
        return page.evaluate((intentional) => {
            const out = [];
            const doc = document.documentElement;
            if (doc.scrollWidth > window.innerWidth + 1) {
                out.push(`document scrolls sideways (${doc.scrollWidth} > ${window.innerWidth})`);
            }
            for (const el of document.querySelectorAll('body *')) {
                if (el.clientWidth === 0 || el.scrollWidth <= el.clientWidth + 2) continue;
                if (el.matches(intentional) || el.closest('.table-scroll')) continue;
                // The phone status strip truncates its automatic readout with an ellipsis.
                if (el.matches('#wk-st-live > span.wk-st-auto') && getComputedStyle(el).textOverflow === 'ellipsis') continue;
                const ox = getComputedStyle(el).overflowX;
                if (ox !== 'hidden' && ox !== 'clip') continue;
                let name = el.tagName.toLowerCase();
                if (el.id) name += '#' + el.id;
                else if (el.classList.length) name += '.' + [...el.classList].slice(0, 3).join('.');
                out.push(`${name} clips ${el.scrollWidth}px into ${el.clientWidth}px`);
            }
            const card = document.querySelector('.tcp-card').getBoundingClientRect();
            if (card.right > window.innerWidth + 0.5) out.push(`tool card overruns: right ${card.right}`);
            return out;
        }, INTENTIONAL);
    }

    // A closed select clips its option text silently (selects are on the
    // intentional-overflow list above), so measure every option of every
    // select against the box it is drawn in.
    test('every select option fits its closed select at 360px', async ({ page }) => {
        await open(page, { width: 360, height: 740 });
        const clipped = await page.evaluate(async () => {
            await document.fonts.ready;
            const out = [];
            const ctx = document.createElement('canvas').getContext('2d');
            let n = 0;
            for (const sel of document.querySelectorAll('.tcp-card select')) {
                const cs = getComputedStyle(sel);
                ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
                const room = sel.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
                for (const opt of sel.options) {
                    n += 1;
                    // A 4px margin on a full-width select: headless Chromium
                    // rounds glyph advances, so a fit with no slack here can
                    // clip on a phone. The unit picker (.tcp-vu) is width:
                    // auto, sized to its own longest option, so it fits by
                    // construction and gets no slack.
                    const slack = sel.closest('.tcp-vu') ? 0 : 4;
                    const w = ctx.measureText(opt.text).width;
                    if (w > room - slack) out.push(`${sel.id}: "${opt.text}" ${w.toFixed(1)}px in ${room.toFixed(1)}px`);
                }
            }
            return { out, n };
        });
        expect(clipped.n, 'sanity: the options were measured').toBe(5);
        expect(clipped.out).toEqual([]);
    });

    for (const theme of ['dark', 'light']) {
        test(`${theme}: nothing scrolls sideways at 360px, in any state`, async ({ page }) => {
            await open(page, { theme, width: 360, height: 740 });
            await expectCapacityText(page, 'per-log', 'seeded');              // both modes' captions and hints are measured
            expect(await offenders(page), 'seeded').toEqual([]);
            await set(page, { mode: 'shared', capacity: 10000 });            // the long "None:" sentence
            await expectCapacityText(page, 'shared', 'shared');
            expect(await offenders(page), 'shared, no interval fits').toEqual([]);
            await set(page, { mode: 'per-log', intervalCount: 1, intervalValue: 1, covCount: 0, capacity: 2000, targetDays: 2 });
            expect(await offenders(page), 'days and hours').toEqual([]);
            await set(page, { capacity: 1000000003, targetDays: 36500 });   // big grouped figures
            expect(await offenders(page), 'large figures').toEqual([]);
            await set(page, { capacity: '' });                              // the failure callout
            expect(await offenders(page), 'muted').toEqual([]);
        });
    }
});

// ══════════════════════════════════════════════════════════════════════
test.describe('trend capacity planner: the ink is readable in both themes', () => {

    // Every element in the tool card that paints its own text, plus each
    // field's typed value, measured the way contrast-sweep.spec.js and
    // bus-section-isolation.spec.js measure: opacity composited up the
    // ancestor chain, backdrop found by walking out to the first opaque
    // background. contrast-sweep.spec.js sees this page only as it
    // loads; this walks every verdict state. As contrast-sweep.spec.js
    // does, it also measures the two ink sources a text-node scan cannot
    // see: `::before` / `::after` content that is a quoted string with a
    // letter or digit in it (in the pseudo-element's own colour, size,
    // opacity and background), and the `::placeholder` of a text-like
    // field that carries one (in the placeholder's colour, size and
    // opacity).
    async function sweep(page) {
        return page.evaluate(async () => {
            // Settle first: the card fades in on load, and a sample taken
            // mid-fade composites every ink at a partial opacity.
            await Promise.all(document.getAnimations()
                .filter((a) => a.effect && a.effect.getComputedTiming().endTime !== Infinity)
                .map((a) => a.finished.catch(() => null)));
            const parse = (s) => {
                const m = /rgba?\(([^)]+)\)/.exec(s || '');
                if (!m) return null;
                const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
                if (p.length < 3 || p.some((n) => !isFinite(n))) return null;
                return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
            };
            const over = (fg, bg) => ({
                r: fg.r * fg.a + bg.r * (1 - fg.a),
                g: fg.g * fg.a + bg.g * (1 - fg.a),
                b: fg.b * fg.a + bg.b * (1 - fg.a),
                a: 1,
            });
            const lum = (c) => {
                const f = (v) => {
                    const s = v / 255;
                    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
                };
                return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
            };
            const ratio = (a, b) => {
                const la = lum(a), lb = lum(b);
                return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
            };
            const hex = (c) => '#' + [c.r, c.g, c.b]
                .map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
            // One ink source on an element: `src` is '' for its own text or
            // value, else the pseudo-element; `cs` the style the ink is drawn
            // in; `own` a background the pseudo-element paints itself; `extra`
            // an opacity the pseudo-element carries on top of the element's.
            const measure = (el, src, text, cs, own, extra) => {
                const chain = [];
                for (let n = el; n; n = n.parentElement) chain.push(n);
                let opacity = 1;
                for (const n of chain) opacity *= parseFloat(getComputedStyle(n).opacity);
                const layers = [];
                for (const n of chain) {
                    const bg = parse(getComputedStyle(n).backgroundColor);
                    if (bg && bg.a > 0) { layers.push(bg); if (bg.a >= 1) break; }
                }
                let backdrop = { r: 255, g: 255, b: 255, a: 1 };
                for (let i = layers.length - 1; i >= 0; i--) backdrop = over(layers[i], backdrop);
                const ownBg = own ? parse(own) : null;
                if (ownBg && ownBg.a > 0) backdrop = over(Object.assign({}, ownBg, { a: ownBg.a * opacity }), backdrop);
                const raw = parse(cs.color);
                const ink = over(Object.assign({}, raw, { a: raw.a * opacity * extra }), backdrop);
                const px = parseFloat(cs.fontSize);
                const large = px >= 24 || (px >= 18.66 && parseInt(cs.fontWeight, 10) >= 700);
                return {
                    what: (el.id || el.className || el.tagName) + (src ? ' ' + src : '') + ' "' + text.slice(0, 32) + '"',
                    src,
                    ratio: Math.round(ratio(ink, backdrop) * 100) / 100,
                    floor: large ? 3 : 4.5,
                    ink: hex(ink),
                    backdrop: hex(backdrop),
                    px,
                };
            };
            // contrast-sweep.spec.js's two rules: pseudo content is text only
            // if it says something, and only these input types draw their text.
            const speaks = (t) => /[0-9A-Za-zÀ-ɏ]/.test(t);
            const TEXTUAL = ['text', 'number', 'search', 'email', 'tel', 'url', 'password'];
            const card = document.querySelector('.tcp-card');
            const rows = [];
            for (const el of card.querySelectorAll('*')) {
                if (el.getClientRects().length === 0 || getComputedStyle(el).visibility === 'hidden') continue;
                const own = el.matches('input, select')
                    ? el.value !== ''
                    : Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim() !== '');
                if (own) {
                    const shown = (el.matches('input, select') ? el.value : el.textContent).trim();
                    rows.push(measure(el, '', shown, getComputedStyle(el), null, 1));
                }
                for (const pe of ['::before', '::after']) {
                    const ps = getComputedStyle(el, pe);
                    const lit = /^(["'])(.*)\1$/.exec((ps.content || '').trim());
                    if (!lit || !speaks(lit[2])) continue;
                    const po = parseFloat(ps.opacity);
                    rows.push(measure(el, pe, lit[2].trim(), ps, ps.backgroundColor, isFinite(po) ? po : 1));
                }
                if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
                    const type = (el.getAttribute('type') || 'text').toLowerCase();
                    const ph = (el.getAttribute('placeholder') || '').trim();
                    if (ph && (el.tagName === 'TEXTAREA' || TEXTUAL.includes(type))) {
                        const ps = getComputedStyle(el, '::placeholder');
                        const po = parseFloat(ps.opacity);
                        rows.push(measure(el, '::placeholder', ph, ps, null, isFinite(po) ? po : 1));
                    }
                }
            }
            return {
                theme: document.documentElement.getAttribute('data-theme'),
                sanity: ratio({ r: 255, g: 255, b: 255, a: 1 }, { r: 0, g: 0, b: 0, a: 1 }),
                rows,
            };
        });
    }

    for (const theme of ['dark', 'light']) {
        test(`${theme}: every piece of text in the tool clears AA on its real background`, async ({ page }) => {
            await open(page, { theme });
            const failures = [];
            const seen = new Set();
            const sources = new Set();
            let measured = 0;
            const take = async (state) => {
                const s = await sweep(page);
                expect(s.theme, state).toBe(theme);
                expect(s.sanity).toBeCloseTo(21, 5);
                for (const row of s.rows) {
                    measured += 1;
                    seen.add(row.what.split(' ')[0]);
                    sources.add(row.src);
                    if (!(row.ratio >= row.floor)) {
                        failures.push(`${state}: ${row.what} ${row.ratio}:1 < ${row.floor} (${row.ink} on ${row.backdrop}, ${row.px}px)`);
                    }
                }
            };
            await expectCapacityText(page, 'per-log', 'seeded');
            await take('seeded, falls short (.error)');
            await set(page, { capacity: 3000 });
            await take('mixed (.warn)');
            await set(page, { capacity: 5000 });
            await take('holds (.ok)');
            await set(page, { mode: 'shared', capacity: 10000 });
            await expectCapacityText(page, 'shared', 'shared');
            await take('shared, no interval fits');
            await set(page, { capacity: '' });
            await take('muted, failure callout');
            await page.locator('#tcp-capacity').focus();
            await take('a field focused');

            expect(failures).toEqual([]);
            // Sanity floors: the walk reached every surface it exists for.
            for (const id of ['tcp-verdict', 'tcp-formula', 'tcp-callout', 'tcp-days-interval', 'tcp-days-shared',
                'tcp-need-capacity', 'tcp-need-interval', 'tcp-need-interval-note', 'tcp-capacity-hint', 'tcp-capacity',
                'tcp-capacity-mode', 'tcp-capacity-label']) {
                expect(seen.has(id), 'measured ' + id).toBe(true);
            }
            expect(measured).toBeGreaterThan(150);
            expect(sources.has('::placeholder'), 'the fields\' placeholders were measured').toBe(true);
        });
    }
});
