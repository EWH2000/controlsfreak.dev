const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');

// Shared with the other specs: capture pageerror + console.error.
function watchErrors(page) {
    const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    return errors;
}

test('hero quick-tools strip links to the top tools', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    const strip = page.locator('.hero-quicktools');
    await expect(strip.locator('a[href="/tools/signal-scaling.html"]')).toBeVisible();
    await expect(strip.locator('a[href="/tools/bacnet-ip-converter.html"]')).toBeVisible();
    await expect(strip.locator('a[href="/tools/thermistor-calculator.html"]')).toBeVisible();
    await expect(strip.locator('a[href="/tools/psychrometric-chart.html"]')).toBeVisible();
    await expect(strip.locator('a[href="/tools/"]')).toBeVisible();
    expect(errors, 'quick-tools should log no errors').toEqual([]);
});

test('hero interactive loop — the field drives the setpoint and the loop chases it', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');

    const field = page.locator('#hd-sp');
    await field.fill('58');
    await field.press('Enter');
    await expect(page.locator('#hd-loop-sp')).toHaveText('58.0 °F');
    await expect(page.locator('#hd-chip-sp')).toHaveText('58.0 °F');
    await expect(field).toHaveValue('58.0');
    await expect(field).toHaveAttribute('aria-label', /^SA-SP, supply-air setpoint, °F, from 52\.0 to 58\.0$/);

    // The supply-air PV must climb beyond the automatic demo's range
    // as it follows the visitor's setpoint.
    await expect.poll(async () => {
        const t = await page.locator('#wk-st-live').textContent();
        const m = t.match(/supply air ([\d.]+)/);
        return m ? parseFloat(m[1]) : 0;
    }, { timeout: 15000, message: 'PV should climb toward the 58 °F setpoint' }).toBeGreaterThan(57.3);

    expect(errors, 'interactive loop should log no errors').toEqual([]);
});

test('hero setpoint field is labelled by the point name its block shows', async ({ page }) => {
    // The field's only visible name is its block head's point name, "SA-SP"
    // (the head reads "AV · SA-SP").
    // The point name is the field's <label>, and its accessible name begins
    // with it, so "click SA-SP" finds the field, in either unit system.
    await page.goto('/');
    const field = page.locator('#hd-sp');
    const label = page.locator('label[for="hd-sp"]');
    await expect(label).toBeVisible();
    await expect(label).toHaveText('SA-SP');
    await expect(label.locator('xpath=..')).toHaveClass(/\bwb-h\b/);
    await expect(field).toHaveAccessibleName(/^SA-SP, supply-air setpoint, °F, from 52\.0 to 58\.0$/);
    await label.click();
    await expect(field).toBeFocused();
    await page.click('.wk-tool .units-btn[data-units="metric"]');
    await expect(field).toHaveAccessibleName(/^SA-SP, supply-air setpoint, °C, from /);
});

test('hero PID Tuner link resolves to the simulator', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await page.click('.hseam-tuner-link');
    await expect(page).toHaveURL(/\/simulators\/pid-tuner\.html$/);
    expect(errors, 'tuner link should log no errors').toEqual([]);
});

test('Tools-by-category card deep-links into the pre-filtered Tools page', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await page.click('.card-grid a[href="/tools/#hvac"]');
    await expect(page).toHaveURL(/\/tools\/#hvac$/);
    // The Tools landing reads the hash and applies the filter on load.
    await expect(page.locator('.filter-chip[data-category="hvac"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.nav-card:not([hidden])')).toHaveCount(8);
    expect(errors, 'category deep-link should log no errors').toEqual([]);
});

test('hero converts every surface for a metric visitor', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('cf_units', 'metric'));
    await page.goto('/');
    const field = page.locator('#hd-sp');
    const readSetpoint = () => field.evaluate((el) => ({
        entry: el.value + ' ' + document.getElementById('hd-sp-unit').textContent,
        loop: document.getElementById('hd-loop-sp').textContent,
    }));
    const surfaces = ['hd-ai-out', 'hd-loop-pv', 'hd-loop-sp', 'hd-chip-sp', 'hd-chip-sat',
        'hd-sp-unit', 'hd-hint', 'wk-st-live'];
    for (const id of surfaces) {
        await expect(page.locator('#' + id)).toContainText('°C');
        await expect(page.locator('#' + id)).not.toContainText('°F');
    }
    await expect(field).toHaveAttribute('aria-label', /°C/);
    const metric = await readSetpoint();
    expect(metric.entry).toBe(metric.loop);

    // Mid-visit flip back to US repaints everything.
    await page.click('.wk-tool .units-btn[data-units="us"]');
    for (const id of surfaces) {
        await expect(page.locator('#' + id)).toContainText('°F');
        await expect(page.locator('#' + id)).not.toContainText('°C');
    }
    await expect(field).toHaveAttribute('aria-label', /°F/);
    const us = await readSetpoint();
    expect(us.entry).toBe(us.loop);
});

// Drift guard — codebase-issues #148 / #150. The home page carries two
// hand-maintained count surfaces: the "Tools by Category" pills and the
// Browse pills. Both drifted silently before (category pills were −1/−1/−2
// and two whole categories had no card at all). Rather than pin fresh
// hardcoded numbers that rot the same way, derive the authoritative counts
// at runtime — the /tools/ filter chips for per-category totals (each
// cross-checked against the cards it actually filters to) and the nav-card
// count on each section landing for the Browse totals — and assert every
// home pill matches.
test('home count pills stay in sync with the landings (drift guard)', async ({ page }) => {
    const errors = watchErrors(page);

    // Last "N …" pill on a card → integer.
    const pillNum = async (card) => {
        const txt = (await card.locator('.nav-card-pill').last().textContent()) || '';
        const m = txt.match(/\d+/);
        expect(m, `pill "${txt}" should carry a number`).not.toBeNull();
        return parseInt(m[0], 10);
    };

    // Authoritative per-category tool counts: the /tools/ filter chips,
    // each cross-checked against the cards it actually filters to (so a
    // wrong chip can't quietly validate a wrong home pill).
    await page.goto('/tools/');
    const cats = [];
    for (const chip of await page.locator('.filter-chip[data-category]').all()) {
        const cat = await chip.getAttribute('data-category');
        if (cat === 'all') continue;
        cats.push([cat, parseInt((await chip.locator('.filter-chip-count').textContent()).trim(), 10)]);
    }
    for (const [cat, n] of cats) {
        await page.click(`.filter-chip[data-category="${cat}"]`);
        await expect(page.locator('.nav-card:not([hidden])'),
            `chip "${cat}" count should equal the cards it filters to`).toHaveCount(n);
    }
    const toolsTotal = await page.locator('.nav-card').count();
    expect(cats.reduce((s, [, n]) => s + n, 0),
        'category counts should partition all tool cards').toBe(toolsTotal);

    // Authoritative section totals: nav-card count on each landing.
    await page.goto('/simulators/');
    const simTotal = await page.locator('.nav-card').count();
    await page.goto('/education/');
    const eduTotal = await page.locator('.nav-card').count();
    await page.goto('/practice/');
    const practiceTotal = await page.locator('.nav-card').count();

    // Home page — every pill must match its authoritative source.
    await page.goto('/');

    // Tools-by-Category cards, keyed by their #cat href. Each /tools/
    // category must appear here (catches a category with no home card).
    for (const [cat, n] of cats) {
        const card = page.locator(`.nav-card[href="/tools/#${cat}"]`);
        await expect(card, `home should carry a "${cat}" category card`).toHaveCount(1);
        expect(await pillNum(card), `home "${cat}" pill should read ${n}`).toBe(n);
    }

    // Browse cards, keyed by section-landing href.
    const browse = (href) => page.locator(`.card-grid.two .nav-card[href="${href}"]`);
    expect(await pillNum(browse('/tools/')), 'Browse Tools pill').toBe(toolsTotal);
    expect(await pillNum(browse('/simulators/')), 'Browse Simulators pill').toBe(simTotal);
    expect(await pillNum(browse('/education/')), 'Browse Education pill').toBe(eduTotal);
    expect(await pillNum(browse('/practice/')), 'Browse Practice pill').toBe(practiceTotal);

    expect(errors, 'count-guard should log no page errors').toEqual([]);
});

// Drift guard — codebase-issues #177. The home nav-card descs are the
// other hand-maintained surface on this page: alongside the counts
// guarded above, the Practice Browse card's desc NAMES a page ("New to
// the field? Surviving Your First Months is the gentlest place to
// start."). The owner wants that concrete hand-hold kept (2026-07-20
// decision) — it does work a kind-level characterization can't — so the
// name needs a guard instead of a rewrite: rename or retire the drill
// and the home copy otherwise goes stale silently, with a green build.
//
// ── Why this derives instead of asserting the string ─────────────────
// Writing "Surviving Your First Months" as a literal here would just
// move the stale string from the page into the test. So BOTH sides are
// read at runtime: candidate page names are extracted from the built
// home page's descs by SHAPE (a run of two or more Title-Case words),
// and each must match some page's `title` frontmatter. Rename the drill
// and the desc's phrase stops matching any title → red. Retire it and
// the title disappears → red. Reword the desc away from any Title-Case
// phrase and no candidate is produced → the guard falls silent.
//
// ── Which side is read from where ────────────────────────────────────
// Descs come from the BUILT home page (_site/index.html) because
// navCard() is a Nunjucks macro — the source is a macro call, not
// markup. Titles come from the SOURCE tree (html/**/*.html frontmatter
// `title:`), NOT from _site, for exactly the reason spelled out in
// landing-completeness.spec.js: Eleventy does not clean its output dir,
// so a retired page survives in _site as an orphan across an
// incremental build. Reading both sides from _site made the retire case
// — the one this guard's whole reason for existing — pass green locally
// while the home desc still named the dead page. (CI is a fresh
// checkout, so it was a local-only false green; that is worse, not
// better, since local is where the retire actually happens.)
//
// ── Why the name-word rule is this strict, and what it still gets wrong
// A word counts toward a run only if it is Capitalized-then-lowercase
// and at least three characters. That drops the acronym-shaped words
// that otherwise manufacture false candidates out of ordinary prose in
// the Tools-by-Category descs: "Valve Cv" ("Cv", 2 chars), "Everything
// BACnet" (internal caps), "Control-transformer VA" (all caps). Runs are
// also cut at sentence punctuation so a name ending one sentence can't
// fuse with a name starting the next. On the current home page the rule
// yields exactly one candidate across all 14 descs.
//
// It is still only a SHAPE heuristic, and it errs in both directions:
//   - False negatives: an acronym-shaped page name ("VFD Mock") is
//     invisible to it. Accepted — this guard is a net, not a proof.
//   - False positives: any 2+ Title-Case run reads as a page claim even
//     when the author meant a section heading, a proper noun, or a
//     capitalized term of art ("Field Drills", "Ohm's Law"). If you hit
//     a red on a phrase you did NOT intend as a page reference, that is
//     expected behavior, not a bug in your copy — add the phrase to
//     NON_PAGE_NAMES below with a one-line note and move on.
//
// ── Sanity floors ────────────────────────────────────────────────────
// Like landing-completeness.spec.js, this reads truth from markup shape
// (`class="nav-card-desc"`). If nav-card.njk is restyled and that class
// changes, zero descs parse, zero candidates are found, and the guard
// passes vacuously — so the desc count and the title-index size are
// floored, and a red floor beats a green hollow guard.
//
// Pure Node, no browser — the `page` fixture is deliberately unused, as
// in landing-completeness.spec.js and worker.spec.js.
test('home nav-card descs only name pages that still exist (drift guard)', () => {
    const SITE = path.join(__dirname, '..', '_site');
    const SRC = path.join(__dirname, '..', 'html');

    // Title-Case phrases that legitimately appear in a desc without
    // naming a page — section headings, proper nouns, terms of art.
    // Empty today; add here (with a note) rather than contorting copy
    // to dodge the heuristic.
    const NON_PAGE_NAMES = new Set([]);

    const decode = (s) => s
        .replace(/&#39;/g, "'").replace(/&quot;/g, '"')
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&');

    const home = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8');
    const descs = [...home.matchAll(/<div class="nav-card-desc">([\s\S]*?)<\/div>/g)]
        .map((m) => decode(m[1]).trim());
    expect(descs.length, 'sanity: home page yielded nav-card descs').toBeGreaterThanOrEqual(10);

    // A page name is a run of 2+ adjacent name-words within one sentence.
    const isNameWord = (w) => w.length >= 3 && /^[A-Z][a-z][A-Za-z'’-]*$/.test(w);
    const candidates = new Set();
    for (const desc of descs) {
        for (const sentence of desc.split(/[.!?;:—]/)) {
            let run = [];
            for (const word of sentence.match(/[A-Za-z][A-Za-z'’-]*/g) || []) {
                if (isNameWord(word)) {
                    run.push(word);
                    continue;
                }
                if (run.length >= 2) candidates.add(run.join(' '));
                run = [];
            }
            if (run.length >= 2) candidates.add(run.join(' '));
        }
    }

    // Every SOURCE page's title frontmatter, minus the site suffix — the
    // authority on what a page is called today. Source, not _site: see
    // the orphaned-build-output note above. Directories starting with
    // `_` are 11ty's (_includes / _data), never pages.
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true })
        .flatMap((entry) => (entry.isDirectory()
            ? (entry.name.startsWith('_') ? [] : walk(path.join(dir, entry.name)))
            : (entry.name.endsWith('.html') ? [path.join(dir, entry.name)] : [])));
    const titles = walk(SRC)
        .map((file) => fs.readFileSync(file, 'utf8').match(/^title:[ \t]*(.+?)[ \t]*$/m))
        .filter(Boolean)
        .map((m) => m[1].replace(/\s*—\s*controlsfreak\.dev$/, '').trim());
    expect(titles.length, 'sanity: source tree yielded page titles').toBeGreaterThanOrEqual(50);

    const offenders = [...candidates]
        .filter((name) => !NON_PAGE_NAMES.has(name))
        .filter((name) => !titles.some((title) => title.includes(name)))
        .map((name) => `  home desc names "${name}" but no page carries that title `
            + '(if it was never meant as a page name, add it to NON_PAGE_NAMES)');
    expect(offenders, 'a page named in a home nav-card desc must still exist under that name')
        .toEqual([]);
});

async function openHeroLoop(page) {
    const start = Date.UTC(2026, 0, 1);
    await page.clock.install({ time: start });
    await page.addInitScript(() => {
        let seed = 42;
        Math.random = () => {
            seed = (seed * 16807) % 2147483647;
            return seed / 2147483647;
        };
    });
    await page.goto('/');
    await page.clock.pauseAt(start + 10000);
    const tick = await page.evaluate(() => window.HeroLoop.TICK_MS);
    return {
        setSp: value => page.evaluate(v => window.HeroLoop.setSp(v), value),
        async scan(count) {
            await page.clock.runFor(count * tick);
            return page.evaluate(() => window.HeroLoop.state());
        },
        valve: page.locator('#hd-ao-state'),
    };
}

test('hero coil modulates at rest', async ({ page }) => {
    const loop = await openHeroLoop(page);
    await loop.setSp(54);
    const { sat, ao } = await loop.scan(16);
    expect(Math.abs(sat - 54)).toBeLessThanOrEqual(0.15);
    expect(Math.abs(ao - 71.2)).toBeLessThanOrEqual(3);
    await expect(loop.valve).toHaveText('Modulating');
});

test('hero coil follows the valve at both limits', async ({ page }) => {
    const loop = await openHeroLoop(page);
    const { AO_MIN, AO_MAX, SAT_COLD, SAT_WARM, COIL_RATE } = await page.evaluate(() => ({
        AO_MIN: window.HeroLoop.AO_MIN, AO_MAX: window.HeroLoop.AO_MAX,
        SAT_COLD: window.HeroLoop.SAT_COLD, SAT_WARM: window.HeroLoop.SAT_WARM, COIL_RATE: window.HeroLoop.COIL_RATE,
    }));
    await test.step('Max cools toward the cold limit and then releases', async () => {
        await loop.setSp(58);
        const { sat: sat0 } = await loop.scan(30);
        await loop.setSp(52);
        const { sat: sat1, ao } = await loop.scan(1);
        expect(ao).toBe(AO_MAX);
        await expect(loop.valve).toHaveText('Max');
        expect.soft(Math.abs(sat0 - sat1 - (sat0 - SAT_COLD) * COIL_RATE)).toBeLessThanOrEqual(0.07);
        const { sat } = await loop.scan(30);
        expect(Math.abs(sat - 52)).toBeLessThanOrEqual(0.15);
        await expect(loop.valve).toHaveText('Modulating');
    });
    await test.step('Min warms toward the warm limit', async () => {
        await loop.setSp(52);
        const { sat: sat0 } = await loop.scan(30);
        await loop.setSp(58);
        const { sat: sat1, ao } = await loop.scan(1);
        expect(ao).toBe(AO_MIN);
        await expect(loop.valve).toHaveText('Min');
        const target = sat0 + (sat1 - sat0) / COIL_RATE;
        expect(Math.abs(target - SAT_WARM)).toBeLessThan(1);
    });
});

test('hero coil snaps to either setpoint limit under reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const loop = await openHeroLoop(page);
    for (const sp of [58, 52]) {
        await loop.setSp(sp);
        expect(await page.evaluate(() => window.HeroLoop.state().sat)).toBe(sp);
    }
});

// ── the live demo's value chips, scripts/hero-demo.js ─────────────────────
const CHIPS = ['hd-chip-sat', 'hd-chip-sp', 'hd-chip-ao'];

test('hero value chips are not drawn with scripts off', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1366, height: 800 }, baseURL });
    const page = await context.newPage();
    await page.goto('/');
    for (const width of [1366, 1024]) {
        await page.setViewportSize({ width, height: 800 });
        // the drawn sheet, not the stacked one, where the style sheet hides the chips anyway
        await expect(page.locator('.ws-links'), `${width} px: the sheet is the drawn one`).toBeVisible();
        await expect(page.locator('#hd-ai-out')).toBeVisible();
        for (const id of CHIPS) await expect(page.locator('#' + id), `${width} px: ${id}`).toBeHidden();
    }
    await context.close();
});

for (const from of [1366, 390]) {
    // 1366 px: a width where the link to the AO block is long enough to hold its chip
    test(`hero value chips are placed on the sheet at 1366 px, loaded at ${from} px`, async ({ page }) => {
        await page.setViewportSize({ width: from, height: 800 });
        await page.goto('/');
        await expect(page.locator('#wk-st-live')).toContainText('supply air');     // the script has run
        await page.setViewportSize({ width: 1366, height: 800 });
        for (const id of CHIPS) {
            await expect(page.locator('#' + id), id).toBeVisible();
            await expect.poll(() => page.evaluate((chip) => {
                const c = document.getElementById(chip).getBoundingClientRect();
                const s = document.getElementById('hd-ws').getBoundingClientRect();
                return c.width > 0 && c.left >= s.left && c.right <= s.right && c.top >= s.top && c.bottom <= s.bottom;
            }, id), { message: `${id} is wholly inside the sheet` }).toBe(true);
        }
    });
}

test('hero value chips each ring once on every scan', async ({ page }) => {
    // A zero-delay timeout is run before the browser can draw a frame, so a
    // ring that needs a frame to fall between two lines of the script is
    // missed on every run and not only on some.
    await page.addInitScript(() => {
        const later = window.setTimeout;
        window.setTimeout = (fn, ms, ...args) => (ms ? later(fn, ms, ...args) : queueMicrotask(() => fn(...args)));
    });
    await page.setViewportSize({ width: 1366, height: 800 });
    await page.goto('/');
    await expect(page.locator('#hd-chip-ao')).toBeVisible();
    // Counting starts inside a scan, before that scan's rings, and stops
    // inside the sixth, before its rings: five whole scans, late ring included.
    const rings = await page.evaluate((ids) => new Promise((resolve) => {
        const count = Object.fromEntries(ids.map((id) => [id, 0]));
        let scans = 0;
        window.HeroLoop.onTick(() => {
            scans += 1;
            if (scans === 1) {
                document.addEventListener('animationstart', (e) => {
                    if (e.animationName === 'wk-home-tick' && e.target.id in count) count[e.target.id] += 1;
                });
            }
            if (scans === 6) resolve({ ...count });
        });
    }), CHIPS);
    expect(rings).toEqual({ 'hd-chip-sat': 5, 'hd-chip-sp': 5, 'hd-chip-ao': 5 });
});

// ── the setpoint field's arrow keys ───────────────────────────────────────
test('hero setpoint arrows step from the number typed in the field', async ({ page }) => {
    await page.goto('/');
    const field = page.locator('#hd-sp');
    const loopSp = page.locator('#hd-loop-sp');
    const from = async (start, typed, key) => {
        await field.fill(start);
        await field.press('Enter');
        await expect(field).toHaveValue(start);
        await field.fill(typed);
        await field.press(key);
    };
    for (const [typed, key, want] of [
        ['57', 'ArrowUp', '57.5'],
        ['57', 'ArrowDown', '56.5'],
        ['70', 'ArrowDown', '57.5'],    // held to the range first, then stepped
        ['abc', 'ArrowUp', '55.5'],     // not a number: the step is from the setpoint
    ]) {
        await from('55.0', typed, key);
        await expect(field, `${typed}, ${key}`).toHaveValue(want);
        await expect(loopSp, `${typed}, ${key}`).toHaveText(want + ' °F');
    }
    await page.click('.wk-tool .units-btn[data-units="metric"]');
    await from('12.8', '14', 'ArrowUp');
    await expect(field).toHaveValue('14.2');
    await expect(loopSp).toHaveText('14.2 °C');
});

test('hero setpoint arrow on an untouched metric field steps from the model', async ({ page }) => {
    // Reduced motion: no scans run, so the model paints only when it is set.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => localStorage.setItem('cf_units', 'metric'));
    await page.goto('/');
    const field = page.locator('#hd-sp');
    await page.evaluate(() => {
        window.HeroLoop.setSp(55);
        window.setpoints = [];
        window.HeroLoop.onPaint(() => window.setpoints.push(window.HeroLoop.state().sp));
    });
    await expect(field).toHaveValue('12.8');
    await field.focus();
    await field.press('ArrowUp');
    await expect(field).toHaveValue('13.1');
    // one move, from 55: the rounded 12.8 on show was never taken as a setpoint of its own
    expect(await page.evaluate(() => window.setpoints)).toEqual([55.5]);
});
