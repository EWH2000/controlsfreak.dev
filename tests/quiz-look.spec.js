// Pins how the quiz LOOKS where it ships: inside a practice page's
// .tool-card .tool-body, which carries two broad rules that used to beat
// the quiz block's own (codebase-issues #343), plus the edge marker on a
// snippet that scrolls sideways (#341).
//
// Why this file exists. `.tool-body p` (0,1,1) out-ranked the quiz
// block's single-class paragraph rules (0,1,0), and the global
// `input[type="text"]` block (0,1,1) out-ranked `.quiz-numeric-input`.
// So the progress line and the reveal status drew at 0.95rem where their
// rules asked for 0.72rem / 0.78rem (the progress line in --text where
// its rule asks for --text-dim), the learn-more line and the results
// sub-line lost size AND colour, and the answer box shipped at
// width: 100% with a 0.9rem font — under 16px, so iOS Safari zoomed the
// page whenever the box took focus. Nothing failed: every one of those
// declarations sat in styles.css looking correct. The rules are
// element-qualified now (p.quiz-*, input.quiz-numeric-input) and these
// tests read the COMPUTED style, so a rule that stops winning goes red
// here instead of quietly not applying.
//
// Expected px are the rule's rem figure times the root font size, and
// expected colours are the token's value on <html>, never a hex. A test
// therefore follows a token retune, and fails when the rule loses the
// cascade or its rem figure changes.
//
// The snippet marker. A snippet keeps its lines (white-space: pre), so a
// wide one scrolls inside its box, and at 375px most do. A 3px bar marks
// each side with more to scroll to, painted from background layers on
// .quiz-snippet (styles.css explains the layers). It is checked by
// pixels, because what it does is paint: a strip of the snippet's inner
// edge is screenshotted, then screenshotted again with the snippet's
// background-image switched off — the PLAIN background, same scroll,
// same text. Equal buffers mean no bar on that edge; different buffers
// mean a bar. No PNG decoding is needed: the encoder is deterministic,
// so identical pixels give identical bytes.
//
// Same harness as quiz-numeric-input.spec.js: the BUILT engine on a real
// practice page, fixture banks mounted with window.Quiz.mount into a
// scratch target inside the host page's own .tool-card .tool-body, and
// the theme set the way that spec sets it (data-theme on <html>, then
// every finite animation allowed to finish before anything is read).

const { test, expect } = require('@playwright/test');
const { expectTouchFloorHeight } = require('./touch-floor.js');

const HOST_PAGE = '/practice/modbus-decoding.html';
const SLUG      = 'qlook-fixture';
const MOUNT_ID  = 'qlook-fixture-mount';
const HOST      = '#' + MOUNT_ID;
const BAR_PX    = 3;   // the marker's width in styles.css (.quiz-snippet)

const LEARN = { href: '/practice/modbus-decoding.html', label: 'Fixture lesson' };

const MCQ = {
    type: 'mcq',
    id: 'qlook-mcq',
    prompt: 'Fixture: which reading proves the fan is turning?',
    explain: 'Fixture explanation — a command is a request; proof comes back from the fan.',
    learnMore: LEARN,
    choices: [
        { id: 'right', text: 'A current switch on the motor lead', correct: true },
        { id: 'wrong-one', text: 'The start command' },
        { id: 'wrong-two', text: 'The schedule' }
    ]
};

const NUMERIC = {
    type: 'numeric',
    id: 'qlook-numeric',
    prompt: 'Fixture: a 0–2.5 in. w.c. transducer reads 6.0 V on 0–10 V. What static?',
    explain: 'Fixture explanation — 6.0 / 10 × 2.5 = 1.5.',
    answer: 1.5,
    tolerance: 0.05,
    unit: 'in. w.c.'
};

// Wide: about 85 characters on its first line, so it overflows at 375px
// (about 33 fit) and at any phone width. Short: fits at 375px.
const WIDE = {
    type: 'gotcha',
    id: 'qlook-wide',
    prompt: 'Fixture: what is wrong with this trunk?',
    snippet: '<pre class="quiz-snippet">segment 1 trunk:   MAC 0-31 at 38400 baud   terminators: both ends   bias: none\n'
        + 'segment 2 trunk:   MAC 32-63 at 76800 baud  terminators: one end   bias: panel</pre>',
    explain: 'Fixture explanation — the two segments run at different baud rates.',
    choices: [
        { id: 'w-right', text: 'The baud rates differ', correct: true },
        { id: 'w-wrong', text: 'Nothing' }
    ]
};
const SHORT = {
    type: 'gotcha',
    id: 'qlook-short',
    prompt: 'Fixture: what does this line do when the sensor fails open?',
    snippet: '<pre class="quiz-snippet">IF OAT &lt; 40 THEN HEAT</pre>',
    explain: 'Fixture explanation — an open thermistor reads cold.',
    choices: [
        { id: 's-right', text: 'It calls for heat', correct: true },
        { id: 's-wrong', text: 'It turns the heat off' }
    ]
};

async function openHost(page) {
    await page.goto(HOST_PAGE);
    // The host page's own quiz focuses in a setTimeout(0) at boot; one more
    // tick lets that land before a fixture mount schedules its own.
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 0)));
}

async function cleanUp(page) {
    await page.evaluate(({ slug, mountId }) => {
        const host = document.getElementById(mountId);
        if (host) host.remove();
        try {
            Object.keys(localStorage)
                .filter((k) => k.indexOf('cf_quiz_' + slug + '_') === 0)
                .forEach((k) => localStorage.removeItem(k));
        } catch (_) { /* opaque origin after a failed navigation */ }
    }, { slug: SLUG, mountId: MOUNT_ID });
}

// Mount a fixture bank where every shipped quiz lives: inside the host
// page's .tool-card .tool-body, after its own #quiz. Sequential, no
// defaultCount, so the questions come in the order given.
async function mountFixture(page, questions) {
    return page.evaluate(({ qs, slug, mountId }) => {
        const prior = document.getElementById(mountId);
        if (prior) prior.remove();
        const own = document.getElementById('quiz');
        const body = own && own.closest('.tool-card .tool-body');
        if (!body) return false;
        const host = document.createElement('div');
        host.id = mountId;
        body.appendChild(host);
        return Boolean(window.Quiz.mount('#' + mountId, qs, { slug: slug }));
    }, { qs: questions, slug: SLUG, mountId: MOUNT_ID });
}

// Set the theme the way quiz-numeric-input.spec.js does, then let every
// finite animation in the document finish (a theme switch can transition
// colours, and the card fades up on load).
async function setTheme(page, theme) {
    await page.evaluate(async (t) => {
        document.documentElement.dataset.theme = t;
        await Promise.all(document.getAnimations()
            .filter((a) => a.effect && a.effect.getComputedTiming().endTime !== Infinity)
            .map((a) => a.finished.catch(() => null)));
    }, theme);
    expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme'))).toBe(theme);
}

// An element's computed size and colour beside what a rule declaring
// `rem` and `token` resolves to: px from the root font size, the colour
// from the token's own value on <html> (a 6-digit hex in both themes —
// anything else fails the test rather than being guessed at).
async function lookOf(page, sel, rem, token) {
    return page.evaluate(({ sel, rem, token }) => {
        const el = document.querySelector(sel);
        const root = getComputedStyle(document.documentElement);
        const raw = root.getPropertyValue(token).trim();
        const m = /^#([0-9a-f]{6})$/i.exec(raw);
        const n = m ? parseInt(m[1], 16) : null;
        const cs = getComputedStyle(el);
        return {
            inToolBody: Boolean(el.closest('.tool-card .tool-body')),
            tag: el.tagName.toLowerCase(),
            fontSize: parseFloat(cs.fontSize),
            wantFontSize: rem * parseFloat(root.fontSize),
            color: cs.color,
            token: raw,
            wantColor: m ? `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})` : null,
        };
    }, { sel, rem, token });
}

async function expectLook(page, sel, rem, token, label) {
    const r = await lookOf(page, sel, rem, token);
    expect(r.inToolBody, `${label}: measured inside .tool-card .tool-body`).toBe(true);
    expect(r.tag, `${label} is a paragraph, the element .tool-body p reaches`).toBe('p');
    expect(r.wantColor, `${label}: ${token} resolves to a 6-digit hex (got "${r.token}")`).not.toBeNull();
    expect(Math.abs(r.fontSize - r.wantFontSize), `${label}: ${r.fontSize}px, rule asks ${rem}rem = ${r.wantFontSize}px`)
        .toBeLessThanOrEqual(0.01);
    expect(r.color, `${label}: colour is ${token}`).toBe(r.wantColor);
}

const pick = (page, id) => page.locator(`${HOST} .quiz-choice[data-choice-id="${id}"]`);
const submit = (page) => page.locator(`${HOST} .quiz-action-primary`);

test.describe('quiz look — the quiz block\'s own rules apply inside .tool-body', () => {

    test.beforeEach(async ({ page }) => { await openHost(page); });
    test.afterEach(async ({ page }) => { await cleanUp(page); });

    for (const theme of ['dark', 'light']) {
        test(`progress, reveal, learn-more and results lines draw as declared (${theme})`, async ({ page }) => {
            await setTheme(page, theme);
            expect(await mountFixture(page, [MCQ, MCQ])).toBe(true);

            await expectLook(page, `${HOST} .quiz-progress-text`, 0.72, '--text-dim', 'progress line');

            // Wrong first: the status takes its state rule's red, and the
            // "Right answer" line appears.
            await pick(page, 'wrong-one').click();
            await submit(page).click();
            await expect(page.locator(`${HOST} .quiz-reveal-status`)).toHaveText('Not quite.');
            await expectLook(page, `${HOST} .quiz-reveal-status`, 0.78, '--red', 'reveal status (wrong)');
            await expectLook(page, `${HOST} .quiz-reveal-right`, 0.9, '--text', '"Right answer" line');
            await expectLook(page, `${HOST} .quiz-reveal-learn-more`, 0.78, '--text-dim', 'learn-more line');

            // Right second: the status takes the accent.
            await submit(page).click();   // "Next question →"
            await pick(page, 'right').click();
            await submit(page).click();
            await expect(page.locator(`${HOST} .quiz-reveal-status`)).toHaveText('Correct.');
            await expectLook(page, `${HOST} .quiz-reveal-status`, 0.78, '--accent', 'reveal status (right)');

            // Results, with the first question in the Review table.
            await submit(page).click();   // "See results →"
            await expect(page.locator(`${HOST} .quiz-results`)).toBeVisible();
            await expect(page.locator(`${HOST} .quiz-results-misses tbody tr`)).toHaveCount(1);
            await expectLook(page, `${HOST} .quiz-results-sub`, 0.82, '--text-dim', 'results sub-line');
        });
    }
});

test.describe('quiz look — the answer box at 320px', () => {
    test.use({ viewport: { width: 320, height: 800 } });

    test.beforeEach(async ({ page }) => { await openHost(page); });
    test.afterEach(async ({ page }) => { await cleanUp(page); });

    test('the box is 9rem with a 16px font, a two-word unit on its line, in the site field look', async ({ page }) => {
        expect(await mountFixture(page, [NUMERIC])).toBe(true);
        const r = await page.evaluate((sel) => {
            const host = document.querySelector(sel);
            const box = host.querySelector('.quiz-numeric-input');
            const unit = host.querySelector('.quiz-numeric-unit');
            const root = getComputedStyle(document.documentElement);
            const cs = getComputedStyle(box);
            const b = box.getBoundingClientRect();
            const u = unit.getBoundingClientRect();
            const range = document.createRange();
            range.selectNodeContents(unit);
            const probe = (v) => {
                const d = document.createElement('div');
                d.style.color = v;
                document.body.appendChild(d);
                const c = getComputedStyle(d).color;
                d.remove();
                return c;
            };
            return {
                rem: parseFloat(root.fontSize),
                width: parseFloat(cs.width),
                fontSize: parseFloat(cs.fontSize),
                bg: cs.backgroundColor,
                color: cs.color,
                wantBg: probe('var(--bg)'),
                wantColor: probe('var(--text-bright)'),
                unitText: unit.textContent,
                unitLines: range.getClientRects().length,
                box: { top: b.top, bottom: b.bottom, right: b.right },
                unit: { top: u.top, bottom: u.bottom, left: u.left },
            };
        }, HOST);

        expect(r.width, `box width ${r.width}px = 9rem`).toBeCloseTo(9 * r.rem, 2);
        // iOS Safari zooms the page on focus into any field under 16px.
        expect(r.fontSize, 'box font size').toBeGreaterThanOrEqual(16);
        // The site-wide field look: the --bg well and --text-bright entry
        // of the global input block, not a background of the quiz's own.
        expect(r.bg, 'box background is --bg').toBe(r.wantBg);
        expect(r.color, 'box text is --text-bright').toBe(r.wantColor);

        expect(r.unitText).toBe('in. w.c.');
        expect(r.unitLines, 'the unit is one line').toBe(1);
        expect(r.unit.left, 'the unit follows the box').toBeGreaterThan(r.box.right);
        expect(r.unit.top, 'the unit sits on the box\'s line').toBeGreaterThanOrEqual(r.box.top);
        expect(r.unit.bottom, 'the unit sits on the box\'s line').toBeLessThanOrEqual(r.box.bottom);
    });

    test('the box keeps its compact height under a pointer', async ({ page }) => {
        // (hover: none) does not match here, so the touch floor is off.
        expect(await mountFixture(page, [NUMERIC])).toBe(true);
        const box = await page.locator(`${HOST} .quiz-numeric-input`).boundingBox();
        expect(box.height, 'pointer height').toBeLessThan(44);
    });
});

test.describe('quiz look — the answer box on touch (hover: none, 320px)', () => {
    test.use({ isMobile: true, hasTouch: true, viewport: { width: 320, height: 800 } });

    test.beforeEach(async ({ page }) => { await openHost(page); });
    test.afterEach(async ({ page }) => { await cleanUp(page); });

    test('the box clears the 44px touch floor', async ({ page }) => {
        expect(await mountFixture(page, [NUMERIC])).toBe(true);
        expect(await page.evaluate(() => matchMedia('(hover: none)').matches), '(hover: none) matches').toBe(true);
        expectTouchFloorHeight(await page.locator(`${HOST} .quiz-numeric-input`).boundingBox(), 'quiz answer box');
    });
});

test.describe('quiz look — the snippet edge marker at 375px', () => {
    test.use({ viewport: { width: 375, height: 900 } });

    test.beforeEach(async ({ page }) => { await openHost(page); });
    test.afterEach(async ({ page }) => { await cleanUp(page); });

    // The snippet's geometry, viewport coordinates, after scrolling it to
    // `where` ('start' | 'middle' | 'end').
    async function scrollSnippet(page, where) {
        // Everything that can still move the snippet settles first: the
        // mount's setTimeout(0) focus (it scrolls), a font face the new
        // text is the first to use (it reflows), and the host card's
        // fade-up (styles.css, fadeUp), which repaints every pixel under
        // it while opacity moves. Any of them lands between two strips
        // and reads as a bar.
        await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 0)));
        await page.evaluate(() => document.fonts.ready);
        await page.evaluate(() => Promise.all(document.getAnimations()
            .filter((a) => a.effect && a.effect.getComputedTiming().endTime !== Infinity)
            .map((a) => a.finished.catch(() => null))));
        return page.evaluate(async ({ sel, where }) => {
            const p = document.querySelector(sel);
            // <html> scrolls smoothly site-wide; a shot taken mid-glide
            // would clip the wrong pixels. Scroll instantly, then wait
            // until the box holds still for a frame.
            document.documentElement.style.scrollBehavior = 'auto';
            p.scrollIntoView({ block: 'center' });
            const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
            let last = NaN;
            for (let i = 0; i < 60; i++) {
                await frame();
                const top = p.getBoundingClientRect().top;
                if (top === last) break;
                last = top;
            }
            const max = p.scrollWidth - p.clientWidth;
            p.scrollLeft = where === 'start' ? 0 : where === 'middle' ? Math.round(max / 2) : max;
            const r = p.getBoundingClientRect();
            const cs = getComputedStyle(p);
            return {
                scrollLeft: p.scrollLeft, max,
                left: r.left + parseFloat(cs.borderLeftWidth),
                right: r.right - parseFloat(cs.borderRightWidth),
                top: r.top + parseFloat(cs.borderTopWidth),
                height: p.clientHeight,
                whiteSpace: cs.whiteSpace,
                fontSize: parseFloat(cs.fontSize),
                rem: parseFloat(getComputedStyle(document.documentElement).fontSize),
            };
        }, { sel: `${HOST} .quiz-snippet`, where });
    }

    // A strip as wide as the bar along one inner edge, as drawn and with
    // the snippet's background-image off (the plain background).
    async function strips(page, g, side) {
        const clip = {
            x: side === 'left' ? g.left : g.right - BAR_PX,
            y: g.top,
            width: BAR_PX,
            height: g.height,
        };
        const drawn = await page.screenshot({ clip });
        await page.locator(`${HOST} .quiz-snippet`).evaluate((p) => { p.style.backgroundImage = 'none'; });
        const plain = await page.screenshot({ clip });
        await page.locator(`${HOST} .quiz-snippet`).evaluate((p) => { p.style.backgroundImage = ''; });
        return { drawn, plain };
    }
    const hasBar = (s) => !s.drawn.equals(s.plain);

    for (const theme of ['dark', 'light']) {
        test(`an overflowing snippet shows a bar on each side with more to scroll to (${theme})`, async ({ page }) => {
            await setTheme(page, theme);
            expect(await mountFixture(page, [WIDE])).toBe(true);

            const start = await scrollSnippet(page, 'start');
            expect(start.max, 'the wide snippet really overflows').toBeGreaterThan(50);
            // The fix is a cue, not a reflow: the type and the line
            // breaks are what they were.
            expect(start.whiteSpace).toBe('pre');
            expect(start.fontSize).toBeCloseTo(0.82 * start.rem, 2);
            const startRight = await strips(page, start, 'right');
            const startLeft = await strips(page, start, 'left');
            expect(hasBar(startRight), 'at rest: a bar on the right').toBe(true);
            expect(hasBar(startLeft), 'at rest: no bar on the left').toBe(false);

            const mid = await scrollSnippet(page, 'middle');
            expect(mid.scrollLeft).toBeGreaterThan(0);
            expect(mid.scrollLeft).toBeLessThan(mid.max);
            expect(hasBar(await strips(page, mid, 'left')), 'part-way: a bar on the left').toBe(true);
            expect(hasBar(await strips(page, mid, 'right')), 'part-way: a bar on the right').toBe(true);

            const end = await scrollSnippet(page, 'end');
            expect(end.scrollLeft).toBe(end.max);
            const endRight = await strips(page, end, 'right');
            expect(endRight.drawn.equals(startRight.drawn), 'the right edge changes between rest and end').toBe(false);
            expect(hasBar(endRight), 'at the end: the right edge is plain background').toBe(false);
            expect(hasBar(await strips(page, end, 'left')), 'at the end: a bar on the left').toBe(true);
        });
    }

    test('a snippet that fits shows no bar on either side', async ({ page }) => {
        expect(await mountFixture(page, [SHORT])).toBe(true);
        const g = await scrollSnippet(page, 'start');
        expect(g.max, 'the short snippet fits').toBe(0);
        expect(hasBar(await strips(page, g, 'left')), 'no bar on the left').toBe(false);
        expect(hasBar(await strips(page, g, 'right')), 'no bar on the right').toBe(false);
    });

    // WCAG 1.4.11: drawn geometry needs 3:1 against what it sits on. The
    // bar is --amber-fill (object paint, never ink) on the snippet's
    // --surface-3, measured from the tokens as they resolve in each theme.
    test('the bar colour clears 3:1 on the snippet background in both themes', async ({ page }) => {
        const seen = {};
        for (const theme of ['dark', 'light']) {
            await setTheme(page, theme);
            const r = await page.evaluate(() => {
                const probe = (v) => {
                    const d = document.createElement('div');
                    d.style.color = v;
                    document.body.appendChild(d);
                    const c = getComputedStyle(d).color.match(/\d+/g).map(Number);
                    d.remove();
                    return c;
                };
                const lum = (c) => {
                    const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
                    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
                };
                const ratio = (a, b) => {
                    const la = lum(a), lb = lum(b);
                    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
                };
                const bar = probe('var(--amber-fill)');
                const bg = probe('var(--surface-3)');
                return { sanity: ratio([255, 255, 255], [0, 0, 0]), ratio: ratio(bar, bg), bar: bar.join(','), bg: bg.join(',') };
            });
            expect(Math.round(r.sanity * 100) / 100, 'white on black is 21:1').toBe(21);
            expect(r.ratio, `${theme}: bar rgb(${r.bar}) on rgb(${r.bg})`).toBeGreaterThanOrEqual(3);
            seen[theme] = r.bar;
        }
        expect(seen.dark, 'the theme switch changed what was measured').not.toBe(seen.light);
    });
});
