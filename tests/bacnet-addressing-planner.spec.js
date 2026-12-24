'use strict';
// The BACnet addressing planner, driven on the built page.
//
// WHY A FILE OF ITS OWN: the page is a LISTED tool (a `canonical`, in the
// sitemap, the search index and the Tools tree under Protocols, with a
// card on the Tools landing and on the BACnet hub), so it is in
// tests/pages.js, and smoke.spec.js, responsive.spec.js and
// contrast-sweep.spec.js walk it like every other page: a load and
// console check, an overflow check at 375px and the blocking contrast
// sweep in both themes. Those sweeps see the page as it loads, though,
// with the box empty. The findings, the checked table and the exports
// exist only once a list is in the box, so they are reached only here:
// a clean console through every control, nothing scrolling sideways at
// 360px with the example loaded, the findings and the table clearing
// WCAG AA in both themes, and every control reachable by keyboard and
// labelled. The page's listed state is pinned in the first block below,
// from the build output: one clean canonical, the structured data
// head.njk emits for a tool, its place in the sitemap, the search index,
// the manifest and the tree, and the pages that link to it.
//
// The checks and every sentence the page shows are the engine's
// (tests/bacnet-addressing-engine.spec.js holds those to an oracle). This
// file checks that the page paints them faithfully: the findings and the
// rows here are compared with the engine's own output for the same text,
// loaded in Node, rather than with copies of the sentences.

const fs   = require('node:fs');
const path = require('node:path');
const vm   = require('node:vm');
const { test, expect } = require('@playwright/test');

const URL_PATH = '/tools/bacnet-addressing-planner.html';
const SLUG = 'bacnet-addressing-planner';
// The canonical as the frontmatter writes it (.html, the source of truth)
// and as head.njk, the sitemap and the JSON-LD render it (clean).
const SOURCE_URL = 'https://controlsfreak.dev' + URL_PATH;
const CLEAN_URL = SOURCE_URL.replace(/\.html$/, '');
const ROOT = path.join(__dirname, '..');
const SITE = path.join(ROOT, '_site');
const SOURCE = path.join(ROOT, 'html', 'tools', 'bacnet-addressing-planner.html');
const ENGINE = path.join(ROOT, 'html', 'scripts', 'bacnet-addressing-engine.js');

const B = vm.runInNewContext(fs.readFileSync(ENGINE, 'utf8') + '\n; BacnetAddressing;', {});
const plain = (v) => JSON.parse(JSON.stringify(v));

// The theme comes from prefers-color-scheme, which the head bootstrap uses
// when nothing is stored — so no test writes cf_theme, and the storage
// test below can demand an untouched store.
async function open(page, opts) {
    const o = Object.assign({ theme: 'dark', width: 1280, height: 900 }, opts);
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('requestfailed', (r) => { if (!r.url().startsWith('blob:')) errors.push('requestfailed: ' + r.url()); });
    await page.setViewportSize({ width: o.width, height: o.height });
    await page.emulateMedia({ colorScheme: o.theme });
    const response = await page.goto(URL_PATH);
    await expect(page.locator('html')).toHaveAttribute('data-theme', o.theme);
    return { errors, response };
}

const loadExample = (page) => page.locator('#bap-example').click();

// ══════════════════════════════════════════════════════════════════════
test.describe('bacnet addressing planner: listed', () => {

    function walk(dir) {
        const out = [];
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
            const p = path.join(dir, e.name);
            if (e.isDirectory()) out.push(...walk(p));
            else if (e.name.endsWith('.html')) out.push(p);
        }
        return out;
    }
    const navOf = (html) => {
        const m = /<nav class="nt" id="wk-nav"[\s\S]*?<\/nav>/.exec(html);
        return m ? m[0] : '';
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
        // descriptionLengthGuard now reaches the page through the
        // collections as well; the rule stays pinned here, on the page.
        const desc = /^description: (.*)$/m.exec(fm)[1];
        expect(desc.length).toBeGreaterThanOrEqual(140);
        expect(desc.length).toBeLessThanOrEqual(160);
    });

    // What head.njk emits for a listed tool: one canonical and one og:url,
    // both in the clean form, no robots meta, and two JSON-LD blocks — a
    // BreadcrumbList (Home, Tools, the page) and a SoftwareApplication —
    // each addressed by the clean canonical.
    test('it is built with one clean canonical, no noindex, and the JSON-LD head.njk emits for a tool', () => {
        const built = path.join(SITE, 'tools', SLUG + '.html');
        expect(fs.existsSync(built)).toBe(true);
        const html = fs.readFileSync(built, 'utf8');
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
            [3, 'BACnet Addressing Planner', CLEAN_URL],
        ]);
        expect(app.name).toBe('BACnet Addressing Planner');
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
        expect(hits[0].title).toBe('BACnet Addressing Planner');
        expect(hits[0].section).toBe('tools');
        expect(hits[0].keywords, 'the search-only keywords reach the index').toContain('max_master');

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
        const pages = walk(SITE);
        expect(pages.length, 'sanity: the build has pages').toBeGreaterThan(100);
        let navs = 0;
        const wrong = [];
        for (const p of pages) {
            const nav = navOf(fs.readFileSync(p, 'utf8'));
            if (!nav) continue;
            navs += 1;
            const sub = (/<ul class="nt-kids" id="nt-tools-protocols"[^>]*>([\s\S]*?)<\/ul>/.exec(nav) || [])[1] || '';
            const inNav = [...nav.matchAll(entry)].map((m) => m[1]);
            const inSub = [...sub.matchAll(entry)].map((m) => m[1]);
            if (inNav.length !== 1 || inSub.length !== 1 || inSub[0] !== 'BACnet Addressing Planner') {
                wrong.push(`${path.relative(SITE, p)}: ${inNav.length} in the nav, ${inSub.length} under Protocols`);
            }
        }
        expect(navs, 'sanity: the nav was found on the pages').toBeGreaterThan(100);
        expect(wrong).toEqual([]);
    });

    // Where the page is linked from, in page content (inside <main>; the
    // nav tree on every page is the test above). A page may grow a link
    // later, so this is "at least these", not "only these".
    test('linked from the Tools landing, filed under Protocols, the BACnet hub and the pages it pairs with', () => {
        const needle = `href="${URL_PATH}"`;
        const linkedIn = {};
        for (const p of walk(SITE)) {
            const main = /<main\b[^>]*\sid="main"[\s\S]*?<\/main>/.exec(fs.readFileSync(p, 'utf8'));
            if (!main) continue;
            const n = main[0].split(needle).length - 1;
            if (n) linkedIn[path.relative(SITE, p)] = n;
        }
        const expected = {
            'tools/index.html': 1,     // the landing card
            'bacnet/index.html': 1,    // the hub's card, under Addresses & commands
            // The related-tools column of the pages that teach or quiz the
            // addressing it checks, and of the other address tool.
            'tools/bacnet-ip-converter.html': 1,
            'education/bacnet-basics.html': 1,
            'education/bacnet-networking.html': 1,
            'education/bacnet-mstp.html': 1,
            'practice/bacnet-networking.html': 1,
            'practice/bacnet-mstp.html': 1,
        };
        for (const [file, n] of Object.entries(expected)) {
            expect(linkedIn[file], `${file} links the tool in its content`).toBe(n);
        }
        // The landing card carries the category its filter chip counts.
        const landing = fs.readFileSync(path.join(SITE, 'tools', 'index.html'), 'utf8');
        expect(landing).toContain(`data-category="protocols" href="${URL_PATH}"`);
    });
});

// ══════════════════════════════════════════════════════════════════════
test.describe('bacnet addressing planner: the page works', () => {

    test('200, one h1, the house skeleton, and a clean console through every control', async ({ page }) => {
        await page.addInitScript(() => {
            window.print = () => {};
            navigator.clipboard.writeText = () => Promise.resolve();
        });
        const { errors, response } = await open(page);
        expect(response.status()).toBe(200);
        await expect(page.locator('h1')).toHaveCount(1);
        await expect(page.locator('h1.tool-card-title')).toContainText('BACnet Addressing Planner');
        await expect(page.locator('main#main')).toHaveCount(1);
        await expect(page.locator('.section-label')).toHaveText('Tools · BACnet Addressing Planner');
        await expect(page.locator('main a.back-link[href="/tools/"]')).toHaveCount(1);
        await expect(page.locator('main .related-links a[href="/bacnet/"]')).toHaveCount(1);
        // The tool card ends with the scope line.
        const last = await page.evaluate(() => {
            const card = document.getElementById('bap-card');
            const notes = card.querySelectorAll('p.ref-note');
            const n = notes[notes.length - 1];
            return { text: n.textContent.trim().replace(/\s+/g, ' '), isLast: !n.nextElementSibling && n.parentElement === card.lastElementChild };
        });
        expect(last).toEqual({ isLast: true, text: 'This tool checks only the list it is given. It cannot see the ' +
            'network, and a device that is not on the list can still collide with one that is.' });

        await loadExample(page);
        await page.locator('#bap-list').press('Control+End');
        await page.locator('#bap-list').pressSequentially('\nZZ-1,7001,9,4');
        await page.fill('#bap-job', 'Example job');
        await page.locator('#bap-copy').click();
        const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#bap-csv').click()]);
        expect(download.suggestedFilename()).toMatch(/^bacnet-addressing-check-\d{4}-\d{2}-\d{2}\.csv$/);
        await page.locator('#bap-print').click();
        await page.fill('#bap-list', '');
        expect(errors).toEqual([]);
    });

    test('an empty box mutes every output, and a line brings them back', async ({ page }) => {
        await open(page);
        const muted = async () => {
            for (const id of ['#bap-count', '#bap-delim', '#bap-header']) {
                await expect(page.locator(id)).toHaveText('—');
                await expect(page.locator(id)).toHaveClass('ps-value muted');
            }
            await expect(page.locator('#bap-verdict')).toBeHidden();
            await expect(page.locator('#bap-findings')).toBeHidden();
            await expect(page.locator('#bap-findings li')).toHaveCount(0);
            await expect(page.locator('#bap-findings-empty')).toBeVisible();
            await expect(page.locator('#bap-table-wrap')).toBeHidden();
            await expect(page.locator('#bap-rows tr')).toHaveCount(0);
            await expect(page.locator('#bap-table-empty')).toBeVisible();
            // Nothing to save or copy: the two export buttons are disabled,
            // so a keyboard and a screen reader meet them as unavailable.
            await expect(page.locator('#bap-csv')).toBeDisabled();
            await expect(page.locator('#bap-copy')).toBeDisabled();
        };
        await expect(page.locator('#bap-list')).toHaveValue('');
        await muted();

        await page.fill('#bap-list', 'AHU-1\t1001\t1\t10.0.5.20');
        await expect(page.locator('#bap-csv')).toBeEnabled();
        await expect(page.locator('#bap-copy')).toBeEnabled();
        await expect(page.locator('#bap-count')).toHaveText('1');
        await expect(page.locator('#bap-count')).toHaveClass('ps-value live');
        await expect(page.locator('#bap-delim')).toHaveText('Tab');
        await expect(page.locator('#bap-header')).toHaveText('None');
        await expect(page.locator('#bap-verdict')).toHaveClass('status-pill bap-verdict ok');
        await expect(page.locator('#bap-verdict')).toHaveText('Nothing found in this list: no errors or warnings.');
        await expect(page.locator('#bap-findings-empty')).toBeVisible();
        await expect(page.locator('#bap-rows tr')).toHaveCount(1);

        // A header row alone is still nothing to check.
        await page.fill('#bap-list', 'Name,Device instance,Network number,MAC address');
        await muted();
        await page.fill('#bap-list', '');
        await muted();
    });

    test('it re-checks on every input event', async ({ page }) => {
        await open(page);
        const list = page.locator('#bap-list');
        const verdict = page.locator('#bap-verdict');
        const code = (c) => page.locator(`#bap-findings li[data-code="${c}"]`);

        // Key by key: every keystroke is one input event and one re-check.
        await list.fill('AHU-1,1001,1,5\nAHU-2,100');
        await list.press('Control+End');
        await expect(code('missing-cell')).toHaveCount(2);           // no network, no MAC
        await expect(verdict).toHaveClass(/\bwarn\b/);
        await list.press('1');                                         // instance 100 → 1001
        await expect(code('instance-duplicate')).toHaveCount(1);
        await expect(verdict).toHaveClass(/\berror\b/);
        await list.pressSequentially(',2,');
        await expect(code('missing-cell')).toHaveCount(1);           // the MAC is still missing
        await list.press('5');
        // Same MAC as line 1, on a different network: not a collision.
        await expect(code('missing-cell')).toHaveCount(0);
        await expect(code('mac-duplicate')).toHaveCount(0);
        await list.press('Backspace');
        await list.press('Backspace');
        await list.press('Backspace');
        await list.pressSequentially('1,5');
        // Same MAC, same network: a collision.
        await expect(list).toHaveValue('AHU-1,1001,1,5\nAHU-2,1001,1,5');
        await expect(code('mac-duplicate')).toHaveCount(1);
        // And one digit fixes the instance again.
        await list.fill('AHU-1,1001,1,5\nAHU-2,1002,1,6');
        await expect(verdict).toHaveClass(/\bok\b/);
        await expect(code('instance-duplicate')).toHaveCount(0);
    });

    test('the example paints exactly what the engine reports, in words', async ({ page }) => {
        await open(page);
        await loadExample(page);
        await expect(page.locator('#bap-list')).toHaveValue(B.EXAMPLE);
        const r = B.check(B.EXAMPLE);

        await expect(page.locator('#bap-count')).toHaveText(String(r.devices.length));
        await expect(page.locator('#bap-delim')).toHaveText('Comma');
        await expect(page.locator('#bap-header')).toHaveText('Line 1, skipped');
        await expect(page.locator('#bap-verdict')).toHaveClass('status-pill bap-verdict error');
        await expect(page.locator('#bap-verdict')).toHaveText(r.verdictText);
        await expect(page.locator('#bap-verdict')).toHaveAttribute('role', 'status');

        const painted = await page.evaluate(() => Array.from(document.querySelectorAll('#bap-findings li')).map((li) => ({
            code: li.dataset.code,
            cls: li.className,
            text: li.textContent,
        })));
        const word = { error: 'Error:', warning: 'Warning:', note: 'Note:' };
        expect(painted).toEqual(r.findings.map((f) => ({
            code: f.code,
            cls: 'bap-f bap-f-' + f.severity,
            text: word[f.severity] + ' ' + f.text,
        })));
        // Every kind of finding is on screen.
        expect([...new Set(painted.map((p) => p.code))].sort()).toEqual([...B.CODES].sort());

        // The table: a real one, with a header row of column headers, one
        // row per device, a status in words.
        await expect(page.locator('#bap-table-wrap table thead th[scope="col"]')).toHaveText(
            ['Line', 'Name', 'Device instance', 'Network', 'MAC address', 'Status']);
        const rows = await page.evaluate(() => Array.from(document.querySelectorAll('#bap-rows tr'))
            .map((tr) => Array.from(tr.cells).map((td) => td.textContent)));
        expect(rows).toEqual(r.devices.map((d) => [String(d.line)].concat(d.cells, [d.status])));
        for (const row of rows) expect(row[5]).toMatch(/^(OK|(Error|Warning|Note): .+)$/);
    });

    test('the MS/TP notes say only what the lesson says, and link it', async ({ page }) => {
        await open(page);
        await loadExample(page);
        const notes = page.locator('#bap-findings li[data-code="mstp-summary"]');
        await expect(notes).toHaveCount(2);
        for (const t of await notes.allTextContents()) {
            expect(t).toContain('The BACnet MS/TP lesson explains that a token holder polls the addresses between ' +
                'itself and the next known master for newcomers, and that it never polls above its own Max_Master.');
        }
        await expect(page.locator('main a[href="/education/bacnet-mstp.html#token-ring"]')).toHaveCount(1);
        // The note under the findings says the same as the finding: it
        // draws on the lesson, in other words, and does not quote it.
        const credit = (await page.locator('p.bap-noprint').textContent()).replace(/\s+/g, ' ').trim();
        expect(credit).toBe('The MS/TP notes draw on the BACnet MS/TP lesson, which explains the token ring and Max_Master.');
    });

    test('the page copy says no more than the engine does', async ({ page }) => {
        await open(page);
        const say = async (sel) => (await page.locator(sel).textContent()).replace(/\s+/g, ' ').trim();
        // The preamble: findings about a device name it by line; the
        // per-network MS/TP note names no line, and is not about one device.
        expect(await say('p.bap-instructions')).toBe('Paste a device list from a spreadsheet, or type one: one ' +
            'device per line, four columns in this order — name, device instance, network number, MAC address. ' +
            'The list is checked as you type, and a finding about a device names it by its line number.');
        const r = B.check(B.EXAMPLE);
        const summaries = r.findings.filter((f) => f.code === 'mstp-summary');
        expect(summaries.length, 'sanity: the example has MS/TP notes').toBeGreaterThan(0);
        // Any space between the word and the figure, a no-break one too.
        for (const f of summaries) expect(f.text).not.toMatch(/\bline\s*\d/i);
        // The reading rules: a blank instance cell on the first line is a
        // device missing its instance, not a header.
        const rules = await say('.bap-input p.ref-note');
        expect(rules).toContain('Blank lines are skipped. A first line whose device-instance cell is not a number ' +
            'is read as a header row, unless that cell is blank: then the line is checked as a device.');
        const blank = B.check('AHU-1,,1,5\nAHU-2,1002,1,6');
        expect(blank.header).toBe(null);
        expect(blank.devices.map((d) => d.line)).toEqual([1, 2]);
        expect(blank.findings.filter((f) => f.code === 'missing-cell').map((f) => f.text))
            .toEqual(['Line 1 (AHU-1) has no device instance, so that cell was not checked.']);
    });
});

// ══════════════════════════════════════════════════════════════════════
test.describe('bacnet addressing planner: phone width', () => {

    for (const theme of ['dark', 'light']) {
        test(`${theme}: at 360px with the example loaded, nothing scrolls sideways`, async ({ page }) => {
            const { errors } = await open(page, { theme, width: 360, height: 780 });
            await loadExample(page);
            await page.fill('#bap-job', 'A job name long enough to need wrapping on a narrow phone screen');
            await expect(page.locator('#bap-rows tr')).toHaveCount(B.check(B.EXAMPLE).devices.length);
            const report = await page.evaluate(() => {
                const vw = document.documentElement.clientWidth;
                const over = [];
                for (const el of document.querySelectorAll('body *')) {
                    const cs = getComputedStyle(el);
                    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
                    if (el.closest('[hidden], .skip-link, .palette, #wk-nav, #wk-sheet, .gloss-tip')) continue;
                    const r = el.getBoundingClientRect();
                    if (r.width === 0 && r.height === 0) continue;
                    if (r.right > vw + 0.5 || r.left < -0.5) {
                        over.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${el.className} ${Math.round(r.left)}..${Math.round(r.right)}`);
                    }
                    const scrollsX = /(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1;
                    if (scrollsX) over.push(`scrolls: ${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''} ${el.scrollWidth}>${el.clientWidth}`);
                }
                return {
                    vw,
                    doc: document.documentElement.scrollWidth,
                    body: document.body.scrollWidth,
                    over,
                    theadShown: getComputedStyle(document.querySelector('.bap-table thead')).display !== 'none',
                    label: getComputedStyle(document.querySelector('#bap-rows td[data-label]'), '::before').content,
                };
            });
            expect(report.vw).toBe(360);
            expect(report.doc).toBeLessThanOrEqual(360);
            expect(report.body).toBeLessThanOrEqual(360);
            expect(report.over).toEqual([]);
            // Stacked rows: the header row is gone, so each cell names itself.
            expect(report.theadShown).toBe(false);
            expect(report.label).toBe('"Line "');
            expect(errors).toEqual([]);
        });
    }
});

// ══════════════════════════════════════════════════════════════════════
test.describe('bacnet addressing planner: the ink is readable in both themes', () => {

    // Measured the way contrast-sweep.spec.js and bus-section-isolation.spec.js
    // measure: opacity composited up the ancestor chain, backdrop found by
    // walking out from the element itself to the first opaque background.
    // The shared contrast-sweep.spec.js walks this page too, but only as it
    // loads, with the box empty; this is the only measurement its findings
    // and table get. At 360px the stacked table's ::before cell labels are
    // text too, and are measured.
    async function sweep(page) {
        return page.evaluate(async () => {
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
            const measure = (el, pseudo) => {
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
                const cs = getComputedStyle(el, pseudo);
                const raw = parse(cs.color);
                const ink = over(Object.assign({}, raw, { a: raw.a * opacity }), backdrop);
                const label = pseudo ? cs.content : el.textContent.trim().slice(0, 28);
                return {
                    what: (el.id || el.className || el.tagName) + (pseudo || '') + ' "' + label + '"',
                    ratio: Math.round(ratio(ink, backdrop) * 100) / 100,
                    ink: hex(ink),
                    backdrop: hex(backdrop),
                    px: parseFloat(cs.fontSize),
                };
            };
            const shown = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
            const owners = Array.from(document.querySelectorAll(
                '#bap-verdict, #bap-findings li, #bap-findings li *, .bap-table th, .bap-table td'))
                .filter((el) => shown(el) &&
                    Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim() !== ''));
            const rows = owners.map((el) => measure(el, null));
            for (const td of document.querySelectorAll('.bap-table td[data-label]')) {
                const c = getComputedStyle(td, '::before').content;
                if (c && c !== 'none' && c !== 'normal' && /[A-Za-z]/.test(c)) rows.push(measure(td, '::before'));
            }
            return {
                theme: document.documentElement.getAttribute('data-theme'),
                sanity: ratio({ r: 255, g: 255, b: 255, a: 1 }, { r: 0, g: 0, b: 0, a: 1 }),
                rows,
            };
        });
    }

    for (const theme of ['dark', 'light']) {
        for (const width of [1280, 360]) {
            test(`${theme} at ${width}px: the verdict, every finding and every table cell clear 4.5:1`, async ({ page }) => {
                await open(page, { theme, width, height: 900 });
                await loadExample(page);
                const s = await sweep(page);
                expect(s.theme).toBe(theme);
                expect(s.sanity).toBeCloseTo(21, 5);
                const r = B.check(B.EXAMPLE);
                // Anti-vacuity: the verdict, each finding's text and severity
                // word, and every body cell were all measured.
                const minimum = 1 + r.findings.length * 2 + r.devices.length * 5;
                expect(s.rows.length).toBeGreaterThanOrEqual(minimum);
                const seen = new Set(s.rows.map((row) => row.what.split(' ')[0]));
                for (const cls of ['bap-verdict', 'bap-f', 'bap-sev', 'bap-status']) {
                    expect([...seen].some((w) => w.includes(cls)), 'measured ' + cls).toBe(true);
                }
                if (width === 360) {
                    expect(s.rows.some((row) => row.what.includes('::before')), 'the stacked cell labels were measured').toBe(true);
                }
                // One floor for everything: nothing here is large text.
                const failures = s.rows.filter((row) => !(row.ratio >= 4.5))
                    .map((row) => `${row.what} ${row.ratio}:1 (${row.ink} on ${row.backdrop}, ${row.px}px)`);
                expect(failures).toEqual([]);
            });
        }
    }
});

// ══════════════════════════════════════════════════════════════════════
test.describe('bacnet addressing planner: keyboard and labels', () => {

    const CONTROLS = [
        'Device list', 'bap-list', 'bap-example', 'bap-job', 'bap-building', 'bap-by',
        'Result', 'Findings', 'Checked list', 'Print or save', 'bap-print', 'bap-csv', 'bap-copy',
    ];

    // Download CSV and Copy table are disabled while the box is empty, and
    // a disabled button takes no focus, so a device row goes in first, set
    // without moving the focus from the top of the page.
    async function oneRow(page) {
        await page.evaluate(() => {
            const list = document.getElementById('bap-list');
            list.value = 'AHU-1,1001,1,5';
            list.dispatchEvent(new Event('input'));
        });
        await expect(page.locator('#bap-copy')).toBeEnabled();
    }

    test('every control in the tool is reachable with Tab, in reading order', async ({ page }) => {
        await open(page);
        await oneRow(page);
        const inMain = await page.evaluate(() => Array.from(document.querySelectorAll(
            'main input, main textarea, main select, main button')).map((el) =>
            el.matches('.wk-grp') ? el.textContent.trim() : el.id));
        // The list is exact, so a control added later has to be added here
        // and gets this check.
        expect(inMain).toEqual(CONTROLS);

        const reached = [];
        for (let i = 0; i < 150 && reached.length < CONTROLS.length; i++) {
            await page.keyboard.press('Tab');
            const id = await page.evaluate(() => {
                const el = document.activeElement;
                return el.matches('main .wk-grp') ? el.textContent.trim() : el.id;
            });
            if (CONTROLS.includes(id) && !reached.includes(id)) reached.push(id);
        }
        expect(reached).toEqual(CONTROLS);
    });

    test('every control has a name: a label for= on each field, words on each button', async ({ page }) => {
        await open(page);
        await oneRow(page);
        const fields = await page.evaluate(() => Array.from(document.querySelectorAll('main input, main textarea'))
            .map((el) => ({
                id: el.id,
                labels: Array.from(el.labels).map((l) => ({ for: l.htmlFor, text: l.textContent.trim() })),
            })));
        for (const f of fields) {
            expect(f.labels.length, f.id).toBe(1);
            expect(f.labels[0].for, f.id).toBe(f.id);
            expect(f.labels[0].text.length, f.id).toBeGreaterThan(0);
        }
        await expect(page.getByLabel('Job', { exact: true })).toHaveAttribute('id', 'bap-job');
        await expect(page.getByLabel('Building', { exact: true })).toHaveAttribute('id', 'bap-building');
        await expect(page.getByLabel('Prepared by', { exact: true })).toHaveAttribute('id', 'bap-by');
        await expect(page.getByLabel(/^Devices — name, device instance, network number, MAC address/)).toHaveAttribute('id', 'bap-list');

        for (const name of CONTROLS.filter(key => !key.startsWith('bap-'))) {
            await expect(page.getByRole('button', { name, exact: true })).toHaveClass('wk-grp');
        }
        for (const [id, name] of [['bap-example', 'Load example'], ['bap-print', 'Print / Save as PDF'],
            ['bap-csv', 'Download CSV'], ['bap-copy', 'Copy table']]) {
            const btn = page.getByRole('button', { name, exact: true });
            await expect(btn).toHaveAttribute('id', id);
            await expect(btn).toHaveAttribute('type', 'button');
            await expect(btn).toHaveClass('copy-btn');
            // The shared focus ring applies.
            await btn.focus();
            await page.keyboard.press('Shift+Tab');
            await page.keyboard.press('Tab');
            const ring = await btn.evaluate((el) => document.activeElement === el && getComputedStyle(el).outlineStyle);
            expect(ring, id).not.toBe('none');
            expect(ring, id).toBeTruthy();
        }
    });
});

// ══════════════════════════════════════════════════════════════════════
test.describe('bacnet addressing planner: export', () => {

    const FIXED = new Date('2026-11-29T09:30:00');

    test('Download CSV: the checked list, BOM and CRLF, named for the day, and the URL let go after', async ({ page }) => {
        await page.clock.install({ time: FIXED });
        await page.addInitScript(() => {
            window.__made = [];
            window.__revoked = [];
            const make = URL.createObjectURL.bind(URL);
            const revoke = URL.revokeObjectURL.bind(URL);
            URL.createObjectURL = (b) => { const u = make(b); window.__made.push(u); return u; };
            URL.revokeObjectURL = (u) => { window.__revoked.push(u); return revoke(u); };
        });
        await open(page);

        // Nothing to save while the box is empty: the button is disabled,
        // and a click forced onto it makes no file.
        await expect(page.locator('#bap-csv')).toBeDisabled();
        await page.locator('#bap-csv').click({ force: true });
        expect(await page.evaluate(() => window.__made.length)).toBe(0);

        await loadExample(page);
        const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#bap-csv').click()]);
        expect(download.suggestedFilename()).toBe('bacnet-addressing-check-2026-11-29.csv');
        const bytes = fs.readFileSync(await download.path());
        expect([...bytes.subarray(0, 3)]).toEqual([0xEF, 0xBB, 0xBF]);
        const text = bytes.toString('utf8');
        expect(text).toBe(B.toCsv(B.check(B.EXAMPLE)));
        expect(text.split('\r\n')[0]).toBe('\uFEFFLine,Name,Device instance,Network number,MAC address,Status');
        expect(text).toContain('\r\n6,"EF-1, roof",1005,1,10.0.5.22,OK\r\n');
        // The temporary link is gone, and the URL is revoked on a delay.
        await expect(page.locator('a[download]')).toHaveCount(0);
        const made = await page.evaluate(() => window.__made.slice());
        expect(made.length).toBe(1);
        expect(await page.evaluate(() => window.__revoked.slice())).toEqual([]);
        await page.clock.runFor(10000);
        expect(await page.evaluate(() => window.__revoked.slice())).toEqual(made);
    });

    test('Copy table: the same rows, tab-separated, through the shared copyText', async ({ page }) => {
        await page.addInitScript(() => {
            window.__clip = [];
            navigator.clipboard.writeText = (t) => { window.__clip.push(t); return Promise.resolve(); };
        });
        await open(page);
        await expect(page.locator('#bap-copy')).toBeDisabled();
        await page.locator('#bap-copy').click({ force: true });
        expect(await page.evaluate(() => window.__clip.length)).toBe(0);
        await loadExample(page);
        await page.locator('#bap-copy').click();
        expect(await page.evaluate(() => window.__clip.slice())).toEqual([B.toTsv(B.check(B.EXAMPLE))]);
        await expect(page.locator('#bap-copy')).toHaveText('copied!');
        await expect(page.locator('#bap-copy')).toHaveText('Copy table', { timeout: 5000 });
    });

    test('the note under the buttons says what each one does', async ({ page }) => {
        await open(page);
        const note = (await page.locator('.bap-export p.ref-note').textContent()).replace(/\s+/g, ' ').trim();
        expect(note).toContain('Save as PDF is one of the choices');
        expect(note).toContain('Download CSV');
        expect(note).toContain('Copy table');
    });

    test('Print: the button prints, and the print layout is the report', async ({ page }) => {
        await page.clock.install({ time: FIXED });
        await page.addInitScript(() => {
            window.__printed = 0;
            window.print = () => { window.__printed += 1; };
        });
        await open(page);
        await loadExample(page);
        // The print header follows the fields on every input event, so the
        // browser's own Print menu gets the same page as the button.
        await page.fill('#bap-job', 'Example job');
        await page.fill('#bap-building', 'Building A');
        await expect(page.locator('#bap-print-job')).toHaveText('Example job');
        await expect(page.locator('#bap-print-building')).toHaveText('Building A');
        await expect(page.locator('#bap-print-date')).toHaveText('2026-11-29');
        await expect(page.locator('#bap-print-by-row')).toHaveAttribute('hidden', '');
        await expect(page.locator('#bap-print-head')).toBeHidden();          // not on screen

        await page.locator('#bap-print').click();
        expect(await page.evaluate(() => window.__printed)).toBe(1);

        await page.emulateMedia({ media: 'print' });
        const layout = await page.evaluate(() => {
            // Rendered boxes, not computed display: the text box is gone
            // because its section is, and its own display never changes.
            const boxes = (sel) => Array.from(document.querySelectorAll(sel)).map((el) => el.getClientRects().length);
            const top = (sel) => document.querySelector(sel).getBoundingClientRect().top;
            const pageRule = Array.from(document.styleSheets).some((s) => {
                try { return Array.from(s.cssRules).some((r) => r.constructor.name === 'CSSPageRule' && /margin/.test(r.cssText)); }
                catch (e) { return false; }
            });
            return {
                gone: ['#wk-top', '#wk-side', '#wk-view', '#wk-status', '.skip-link', 'body > footer', '.section-header', '.back-link', '.related-links',
                    '#bap-list', '.bap-instructions', '.bap-input', '.bap-export', '.bap-noprint', 'main button']
                    .map((sel) => [sel, boxes(sel)]),
                head: getComputedStyle(document.getElementById('bap-print-head')).display,
                headText: document.getElementById('bap-print-head').innerText.trim().split('\n').map((l) => l.trim()).filter(Boolean),
                verdict: getComputedStyle(document.getElementById('bap-verdict')).display,
                findings: getComputedStyle(document.getElementById('bap-findings')).display,
                table: getComputedStyle(document.querySelector('.bap-table')).display,
                thead: getComputedStyle(document.querySelector('.bap-table thead')).display,
                trBreak: getComputedStyle(document.querySelector('.bap-table tbody tr')).breakInside,
                order: [top('#bap-print-head'), top('#bap-verdict'), top('#bap-findings'), top('.bap-table')],
                scope: getComputedStyle(document.querySelector('#bap-card > .tool-body-row:last-child p.ref-note')).display,
                pageRule,
            };
        });
        for (const [sel, rendered] of layout.gone) {
            expect(rendered.length, 'sanity: ' + sel + ' exists').toBeGreaterThan(0);
            expect(rendered.every((n) => n === 0), sel + ' is not on paper').toBe(true);
        }
        expect(layout.head).toBe('block');
        expect(layout.headText).toEqual(['Job: Example job', 'Building: Building A', 'Date: 2026-11-29']);
        expect(layout.verdict).not.toBe('none');
        expect(layout.findings).not.toBe('none');
        expect(layout.table).toBe('table');
        expect(layout.thead).toBe('table-header-group');
        expect(layout.trBreak).toBe('avoid');
        expect([...layout.order].sort((a, b) => a - b)).toEqual(layout.order);
        expect(layout.scope).not.toBe('none');
        expect(layout.pageRule).toBe(true);
    });

    // The date on paper is the day the page is printed, not the day it was
    // opened: the page refreshes the header on `beforeprint`. The date is
    // the reader's LOCAL day, so the context fixes the time zone and
    // the clock is pinned to two instants that fall on different local
    // days and on the same UTC day:
    // the test depends on neither the machine's zone nor the day it runs.
    test('Print: beforeprint puts the local day of printing in the header', async ({ browser, baseURL }) => {
        // Auckland keeps UTC+13 in late November: 10:30 UTC on the 29th is
        // 23:30 there, and 11:01 UTC is 00:01 on the 30th there while it is
        // still the 29th in UTC.
        const ctx = await browser.newContext({ baseURL, timezoneId: 'Pacific/Auckland' });
        const page = await ctx.newPage();
        await page.clock.install({ time: new Date('2026-11-29T10:30:00Z') });
        await open(page);
        await expect(page.locator('#bap-print-date')).toHaveText('2026-11-29');

        // Past local midnight, with nothing typed, the header still shows
        // the day the page was opened...
        await page.clock.setSystemTime(new Date('2026-11-29T11:01:00Z'));
        expect(await page.evaluate(() => new Date().toISOString().slice(0, 10)), 'sanity: still the 29th in UTC')
            .toBe('2026-11-29');
        await expect(page.locator('#bap-print-date')).toHaveText('2026-11-29');
        // ...until the browser says it is about to print.
        await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
        await expect(page.locator('#bap-print-date')).toHaveText('2026-11-30');
        await ctx.close();
    });
});

// ══════════════════════════════════════════════════════════════════════
test.describe('bacnet addressing planner: what the page keeps', () => {

    test('using every control writes nothing to localStorage, sessionStorage or cookies', async ({ page }) => {
        await page.addInitScript(() => {
            window.__writes = [];
            for (const method of ['setItem', 'removeItem', 'clear']) {
                const real = Storage.prototype[method];
                Storage.prototype[method] = function (...args) {
                    window.__writes.push((this === window.sessionStorage ? 'session.' : 'local.') +
                        method + '(' + (args[0] === undefined ? '' : args[0]) + ')');
                    return real.apply(this, args);
                };
            }
            window.print = () => {};
            navigator.clipboard.writeText = () => Promise.resolve();
        });
        await open(page);
        await loadExample(page);
        await page.fill('#bap-job', 'J');
        await page.fill('#bap-building', 'B');
        await page.fill('#bap-by', 'P');
        await page.locator('#bap-copy').click();
        await Promise.all([page.waitForEvent('download'), page.locator('#bap-csv').click()]);
        await page.locator('#bap-print').click();
        const kept = await page.evaluate(() => ({
            hooked: Array.isArray(window.__writes),
            writes: window.__writes,
            local: Object.keys(localStorage),
            session: Object.keys(sessionStorage),
            cookie: document.cookie,
        }));
        expect(kept).toEqual({ hooked: true, writes: [], local: [], session: [], cookie: '' });
        // Anti-vacuity: the hook does see a write when one happens.
        await page.evaluate(() => sessionStorage.setItem('bap-probe', '1'));
        expect(await page.evaluate(() => window.__writes)).toEqual(['session.setItem(bap-probe)']);

        // And the page's script asks for none.
        const code = fs.readFileSync(SOURCE, 'utf8').split('{% block scripts %}')[1];
        for (const banned of ['localStorage', 'sessionStorage', 'indexedDB', 'cookie']) {
            expect(code.includes(banned), 'the page script must not use ' + banned).toBe(false);
        }
    });

    test('a reload starts over: nothing was remembered', async ({ page }) => {
        await open(page);
        await loadExample(page);
        await page.fill('#bap-job', 'J');
        await page.reload();
        await expect(page.locator('#bap-list')).toHaveValue('');
        await expect(page.locator('#bap-job')).toHaveValue('');
        await expect(page.locator('#bap-count')).toHaveText('—');
    });
});
