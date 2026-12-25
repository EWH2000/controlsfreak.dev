// Pins how the quiz LOOKS where it ships: inside a practice page's
// .tool-card .tool-body, which carries two broad rules that used to beat
// the quiz block's own (codebase-issues #343), plus the box and edge
// marker of a snippet that scrolls sideways (#341, #349).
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
// The snippet box. A snippet keeps its lines (white-space: pre), so a
// wide one scrolls sideways, and at phone widths most do. Its box is the
// engine's .quiz-snippet-slot (border, background, 1rem of side padding)
// and the <pre class="quiz-snippet"> inside is a bare scroller with no
// side padding, so the scroller clips its text 1rem in from the border
// wherever the scroll stands. A 3px bar, the slot's ::before (left) or
// ::after (right), marks each side with more to scroll to; quiz-engine.js
// shows it by toggling .quiz-snippet-slot--more-left / --more-right.
// styles.css explains why it takes two boxes: a scroll box clips at the
// outside of its padding, so when the <pre> was both box and scroller its
// letters ran to the border, and over the old bar there (#349).
//
// What the snippet tests read, on a REAL question with a wide snippet
// (bacnet-basics / multistate-one-based, the one in the owner's report),
// reached through the quiz's own settings, at rest, part-way and at the
// end of the scroll:
//   - geometry: a Range rect for every character of the snippet's text,
//     cut to the scroller's clip, against the box (inside its border) and
//     the bars (from the pseudo-elements' computed position). No drawn
//     character may come nearer the border than the box's side padding,
//     and none may overlap a bar. Because each rect is cut to the clip
//     first, those two character checks follow from the zone checks
//     beside them (the width of each side padding, and each bar lying
//     between the border and the clip): they cannot fail unless one of
//     those fails too. The pixels are the independent guard.
//   - pixels: the side padding on each side is screenshotted and decoded
//     on a canvas. Every pixel there must be the box's background, except
//     the bar's columns while it shows, which must be the bar's colour.
//     Text drawn into the gap, a bar in the wrong place or a bar that does
//     not paint all fail here, whatever the computed styles claim.
//   - which bars show: right only at rest, both part-way, left only at the
//     end, none on a snippet that fits.
// Each state also proves the text really runs past the clip on the sides
// it should, so the gap is never passed by a snippet that happened to fit.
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
const BAR_PX    = 3;   // the marker's width in styles.css (.quiz-snippet-slot::before / ::after)

// The real wide snippet: its bank, read here so the question is found by
// id and its position, text and the bank's length are never hard-coded.
const BANK_SLUG = 'bacnet-basics';
const BANK_PAGE = `/practice/${BANK_SLUG}.html`;
const BANK      = require(`../html/_data/quizzes/${BANK_SLUG}.js`);
const WIDE_ID   = 'multistate-one-based';
const WIDE_AT   = BANK.findIndex((q) => q.id === WIDE_ID);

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
            await expectLook(page, `${HOST} .quiz-reveal-status`, 0.78, '--red-text', 'reveal status (wrong)');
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

    test('the box is 9rem with a 1rem font of at least 16px, a two-word unit on its line, in the site field look', async ({ page }) => {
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
                wantBg: probe('var(--field)'),
                wantColor: probe('var(--text-bright)'),
                unitText: unit.textContent,
                unitLines: range.getClientRects().length,
                box: { top: b.top, bottom: b.bottom, right: b.right },
                unit: { top: u.top, bottom: u.bottom, left: u.left },
            };
        }, HOST);

        expect(r.width, `box width ${r.width}px = 9rem`).toBeCloseTo(9 * r.rem, 2);
        // The rule's figure (input.quiz-numeric-input, font-size: 1rem)...
        expect(r.fontSize, `box font size ${r.fontSize}px = 1rem`).toBeCloseTo(1 * r.rem, 2);
        // ...and the floor it is there for: iOS Safari zooms the page on
        // focus into any field under 16px.
        expect(r.fontSize, 'box font size').toBeGreaterThanOrEqual(16);
        expect(r.bg, 'box background is --field').toBe(r.wantBg);
        expect(r.color, 'box text is --text-bright').toBe(r.wantColor);

        expect(r.unitText).toBe('in. w.c.');
        expect(r.unitLines, 'the unit is one line').toBe(1);
        expect(r.unit.left, 'the unit follows the box').toBeGreaterThan(r.box.right);
        expect(r.unit.top, 'the unit sits on the box\'s line').toBeGreaterThanOrEqual(r.box.top);
        expect(r.unit.bottom, 'the unit sits on the box\'s line').toBeLessThanOrEqual(r.box.bottom);
    });

    test('the hidden choices block leaves no box above it, before and after a resize', async ({ page }) => {
        expect(await mountFixture(page, [NUMERIC])).toBe(true);
        const read = () => page.evaluate((sel) => {
            const host = document.querySelector(sel);
            const choices = host.querySelector('.quiz-choices');
            const pane = host.querySelector('.quiz-question-pane');
            return {
                hidden: choices.hidden,
                boxes: choices.getClientRects().length,
                // The prompt is the part above the answer box here, so one
                // gap of the pane's stands between them.
                gap: host.querySelector('.quiz-numeric').getBoundingClientRect().top
                    - host.querySelector('.quiz-prompt').getBoundingClientRect().bottom,
                paneGap: parseFloat(getComputedStyle(pane).rowGap) * (pane.currentCSSZoom || 1),
            };
        }, HOST);
        for (const width of [320, 768, 1366]) {
            await page.setViewportSize({ width, height: 800 });
            const r = await read();
            expect(r.hidden, `${width}px: the engine hides the choices block`).toBe(true);
            expect(r.boxes, `${width}px: boxes the hidden choices block draws`).toBe(0);
            expect(Math.abs(r.gap - r.paneGap), `${width}px: ${r.gap}px from prompt to answer box, the pane's gap is ${r.paneGap}px`)
                .toBeLessThanOrEqual(0.5);
        }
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

// ── The snippet box and its edge marker (#341, #349) ─────────────────

// A bar shows on a side exactly when the text runs past the scroller's
// clip on that side.
const BARS_AT = {
    rest: { left: false, right: true },
    mid:  { left: true,  right: true },
    end:  { left: true,  right: false },
};
const NO_BARS = { left: false, right: false };

// Everything that can still move a snippet settles first: the engine's
// setTimeout(0) after a question appears (it gives the first control focus)
// and the two frames after it (past a mount's first question, the engine
// may then scroll the page), a font face
// the new text is the first to use (it reflows, and changes the scroll
// width), and the host card's
// fade-up (styles.css, fadeUp), which repaints every pixel under it while
// opacity moves. Then the box is scrolled into view instantly (<html>
// scrolls smoothly site-wide; a shot taken mid-glide would clip the wrong
// pixels) and held until it stands still for a frame.
async function settleSnippet(page, slotSel) {
    await page.evaluate(() => new Promise((resolve) => setTimeout(
        () => requestAnimationFrame(() => requestAnimationFrame(resolve)), 0)));
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => Promise.all(document.getAnimations()
        .filter((a) => a.effect && a.effect.getComputedTiming().endTime !== Infinity)
        .map((a) => a.finished.catch(() => null))));
    await page.evaluate(async (sel) => {
        const slot = document.querySelector(sel);
        document.documentElement.style.scrollBehavior = 'auto';
        slot.scrollIntoView({ block: 'center' });
        const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
        let last = NaN;
        for (let i = 0; i < 60; i++) {
            await frame();
            const top = slot.getBoundingClientRect().top;
            if (top === last) break;
            last = top;
        }
    }, slotSel);
}

// Scroll the snippet to `where` ('rest' | 'mid' | 'end'), let the scroll
// event land (it is dispatched on the next frame, and the bars follow it),
// then read in viewport px: the box inside its border, the scroller's clip
// (its padding box, where a scroll box clips), every drawn character cut
// to that clip, and each bar from its pseudo-element's computed position.
async function snippetAt(page, slotSel, where) {
    await settleSnippet(page, slotSel);
    return page.evaluate(async ({ sel, where }) => {
        const slot = document.querySelector(sel);
        const pre = slot.querySelector('.quiz-snippet');
        const max = pre.scrollWidth - pre.clientWidth;
        pre.scrollLeft = where === 'rest' ? 0 : where === 'mid' ? Math.round(max / 2) : max;
        const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
        await frame();
        await frame();

        const inner = (el) => {
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            return {
                left: r.left + parseFloat(cs.borderLeftWidth),
                right: r.right - parseFloat(cs.borderRightWidth),
                top: r.top + parseFloat(cs.borderTopWidth),
                bottom: r.bottom - parseFloat(cs.borderBottomWidth),
            };
        };
        const box = inner(slot);
        const clip = inner(pre);

        // One Range per character. `runs*` counts characters reaching more
        // than a pixel past the clip (the engine's own slack): hidden text,
        // so the side has more to scroll to. `chars` keeps what is drawn.
        const chars = [];
        let runsLeft = 0;
        let runsRight = 0;
        const walker = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            for (let i = 0; i < n.data.length; i++) {
                if (/\s/.test(n.data[i])) continue;
                const range = document.createRange();
                range.setStart(n, i);
                range.setEnd(n, i + 1);
                const cr = range.getBoundingClientRect();
                if (!(cr.width > 0)) continue;
                if (cr.left < clip.left - 1) runsLeft++;
                if (cr.right > clip.right + 1) runsRight++;
                const c = {
                    ch: n.data[i],
                    left: Math.max(cr.left, clip.left),
                    right: Math.min(cr.right, clip.right),
                    top: Math.max(cr.top, clip.top),
                    bottom: Math.min(cr.bottom, clip.bottom),
                };
                if (c.right > c.left && c.bottom > c.top) chars.push(c);
            }
        }

        const bars = {};
        for (const [side, pe] of [['left', '::before'], ['right', '::after']]) {
            const c = getComputedStyle(slot, pe);
            const shown = c.display !== 'none' && c.content !== 'none' && c.content !== 'normal';
            let rect = null;
            if (shown) {
                const w = parseFloat(c.width);
                const h = parseFloat(c.height);
                const left = c.left !== 'auto' ? box.left + parseFloat(c.left) : box.right - parseFloat(c.right) - w;
                const top = c.top !== 'auto' ? box.top + parseFloat(c.top) : box.bottom - parseFloat(c.bottom) - h;
                rect = { left, right: left + w, top, bottom: top + h };
            }
            bars[side] = { shown, rect, position: c.position, color: c.backgroundColor };
        }

        const probe = (v) => {
            const d = document.createElement('div');
            d.style.color = v;
            document.body.appendChild(d);
            const out = getComputedStyle(d).color;
            d.remove();
            return out;
        };
        const pcs = getComputedStyle(pre);
        return {
            max, scrollLeft: pre.scrollLeft, box, clip, chars, runsLeft, runsRight, bars,
            classes: {
                left: slot.classList.contains('quiz-snippet-slot--more-left'),
                right: slot.classList.contains('quiz-snippet-slot--more-right'),
            },
            slotPosition: getComputedStyle(slot).position,
            boxBg: getComputedStyle(slot).backgroundColor,
            barPaint: probe('var(--amber-fill)'),
            text: pre.textContent,
            whiteSpace: pcs.whiteSpace,
            fontSize: parseFloat(pcs.fontSize),
            lineHeight: parseFloat(pcs.lineHeight),
            // Where the scroller's first line starts: inside its top border
            // and its top padding.
            lineTop: pre.getBoundingClientRect().top + parseFloat(pcs.borderTopWidth) + parseFloat(pcs.paddingTop),
            rem: parseFloat(getComputedStyle(document.documentElement).fontSize),
        };
    }, { sel: slotSel, where });
}

// One side's padding zone, from the inside of the border to the scroller's
// clip, screenshotted and decoded on a canvas in the page. Whole pixels
// only: a row or column the zone covers in part could carry the border's
// or the text's antialiasing.
async function zonePixels(page, g, side) {
    const left = Math.ceil(side === 'left' ? g.box.left : g.clip.right);
    const right = Math.floor(side === 'left' ? g.clip.left : g.box.right);
    const top = Math.ceil(g.box.top);
    const bottom = Math.floor(g.box.bottom);
    const png = await page.screenshot({ clip: { x: left, y: top, width: right - left, height: bottom - top } });
    const img = await page.evaluate(async (b64) => {
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
        const canvas = document.createElement('canvas');
        canvas.width = bmp.width;
        canvas.height = bmp.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bmp, 0, 0);
        return { width: bmp.width, height: bmp.height, data: Array.from(ctx.getImageData(0, 0, bmp.width, bmp.height).data) };
    }, png.toString('base64'));
    expect(img.width, `${side} zone: one image pixel per CSS px`).toBe(right - left);
    return { left, top, ...img };
}

// Every pixel of a zone is the box's background, except the columns the
// bar covers while it shows, which are the bar's paint. A column the
// bar's edge covers only in part is skipped. Returns the bar columns seen
// and the first wrong pixel of each wrong column.
function readZone(z, bar, boxBg, barPaint) {
    const rgb = (s) => s.match(/\d+/g).slice(0, 3).map(Number);
    const want = { background: rgb(boxBg), bar: rgb(barPaint) };
    let barColumns = 0;
    const wrong = [];
    for (let i = 0; i < z.width; i++) {
        const x0 = z.left + i;
        const x1 = x0 + 1;
        let kind;
        if (bar && x0 >= bar.left - 0.01 && x1 <= bar.right + 0.01) kind = 'bar';
        else if (!bar || x1 <= bar.left + 0.01 || x0 >= bar.right - 0.01) kind = 'background';
        else continue;
        if (kind === 'bar') barColumns++;
        for (let j = 0; j < z.height; j++) {
            const k = (j * z.width + i) * 4;
            const got = [z.data[k], z.data[k + 1], z.data[k + 2]];
            if (got.some((v, c) => Math.abs(v - want[kind][c]) > 2)) {
                wrong.push(`(${x0}, ${z.top + j}) is rgb(${got}), the ${kind} is rgb(${want[kind]})`);
                break;
            }
        }
    }
    return { barColumns, wrong };
}

// Outcomes (1) to (3) of #349 at one scroll position, in geometry and in
// pixels. `want` names the sides that should carry a bar.
async function expectSnippetEdges(page, slotSel, where, want, label) {
    const g = await snippetAt(page, slotSel, where);
    const at = `${label}, ${where}`;
    expect(g.chars.length, `${at}: characters are drawn`).toBeGreaterThan(0);

    // The case under test is real: text runs past the clip on exactly the
    // sides that should have a bar.
    expect(g.runsLeft > 0, `${at}: text runs past the left of the clip (${g.runsLeft} characters)`).toBe(want.left);
    expect(g.runsRight > 0, `${at}: text runs past the right of the clip (${g.runsRight} characters)`).toBe(want.right);

    // (1) The gap: the box's 1rem side padding. No drawn character comes
    // nearer the border than that, on either side. (The characters are cut
    // to the clip, so this and the bar-overlap check below hold whenever
    // the zone-width and bar-position checks do; see the header.)
    const gapLeft = Math.min(...g.chars.map((c) => c.left - g.box.left));
    const gapRight = Math.min(...g.chars.map((c) => g.box.right - c.right));
    expect(gapLeft, `${at}: nearest drawn character to the left border`).toBeGreaterThanOrEqual(g.rem - 0.5);
    expect(gapRight, `${at}: nearest drawn character to the right border`).toBeGreaterThanOrEqual(g.rem - 0.5);

    // (3) Which bars show — by the engine's classes and by computed style.
    expect(g.classes, `${at}: the slot's state classes`).toEqual(want);
    expect({ left: g.bars.left.shown, right: g.bars.right.shown }, `${at}: bars shown`).toEqual(want);

    for (const side of ['left', 'right']) {
        const bar = g.bars[side];
        // The gap lies OUTSIDE the scroller, where no scroll can move text
        // into it: a side padding between the border and the clip.
        const zoneWidth = side === 'left' ? g.clip.left - g.box.left : g.box.right - g.clip.right;
        expect(zoneWidth, `${at}: the ${side} side padding, between the border and the scroller's clip`)
            .toBeGreaterThanOrEqual(g.rem - 0.5);
        if (bar.shown) {
            expect(bar.position, `${at}: the ${side} bar is placed on the box`).toBe('absolute');
            expect(g.slotPosition, `${at}: the box is the bars' containing block`).not.toBe('static');
            expect(bar.rect.right - bar.rect.left, `${at}: the ${side} bar's width`).toBeCloseTo(BAR_PX, 2);
            expect(bar.color, `${at}: the ${side} bar is --amber-fill`).toBe(g.barPaint);
            // In the side padding: between the inside of the border and the clip.
            const zoneL = side === 'left' ? g.box.left : g.clip.right;
            const zoneR = side === 'left' ? g.clip.left : g.box.right;
            expect(bar.rect.left, `${at}: the ${side} bar starts inside the box`).toBeGreaterThanOrEqual(zoneL - 0.01);
            expect(bar.rect.right, `${at}: the ${side} bar ends before the text's clip`).toBeLessThanOrEqual(zoneR + 0.01);
            // (2) No drawn character overlaps it.
            const over = g.chars.filter((c) => c.right > bar.rect.left + 0.01 && c.left < bar.rect.right - 0.01
                && c.bottom > bar.rect.top + 0.01 && c.top < bar.rect.bottom - 0.01);
            expect(over.map((c) => c.ch).join(''), `${at}: characters over the ${side} bar`).toBe('');
        }
        // The same three outcomes in paint: nothing but background in the
        // gap, and the bar where it says it is, top to bottom.
        const z = readZone(await zonePixels(page, g, side), bar.shown ? bar.rect : null, g.boxBg, g.barPaint);
        expect(z.wrong.slice(0, 5), `${at}: the ${side} side padding holds only background${bar.shown ? ' and the bar' : ''}`).toEqual([]);
        if (bar.shown) expect(z.barColumns, `${at}: the ${side} bar paints`).toBeGreaterThanOrEqual(BAR_PX - 1);
    }
    return g;
}

// The real question, reached the way a reader would: Questions set to
// All and order Sequential, then Skip to it. A whole-bank run is never
// sampled (quiz-engine.js, buildQueue), so it sits at its bank index.
async function walkToWide(page) {
    expect(WIDE_AT, `${WIDE_ID} is in the ${BANK_SLUG} bank`).toBeGreaterThanOrEqual(0);
    await page.selectOption(`#quiz-${BANK_SLUG}-count`, 'all');
    await expect(page.locator(`#quiz-${BANK_SLUG}-order`)).toHaveValue('sequential');
    await page.locator('#quiz .quiz-restart-now').click();
    for (let i = 0; i < WIDE_AT; i++) {
        await page.locator('#quiz .quiz-action-secondary').click();   // Skip
        await page.locator('#quiz .quiz-action-primary').click();     // Next question →
    }
    await expect(page.locator('#quiz .quiz-progress-text')).toHaveText(`Question ${WIDE_AT + 1} of ${BANK.length}`);
}

for (const width of [320, 412]) {
    test.describe(`quiz look — the snippet box at ${width}px`, () => {
        test.use({ viewport: { width, height: 900 } });

        test.afterEach(async ({ page }) => { await cleanUp(page); });

        for (const theme of ['dark', 'light']) {
            test(`a wide snippet keeps its gap, and its bars clear of the text, all the way across (${theme})`, async ({ page }) => {
                // A dozen Skips plus six decoded screenshots: measured at
                // 13 to 20s on a loaded six-core box, so room over the 30s
                // default.
                test.setTimeout(60000);
                await page.goto(BANK_PAGE);
                await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 0)));
                await setTheme(page, theme);
                await walkToWide(page);
                const slotSel = '#quiz .quiz-snippet-slot';

                const rest = await expectSnippetEdges(page, slotSel, 'rest', BARS_AT.rest, `${width}px ${theme}`);
                // The fix moves the box, not the type: the bank's own text,
                // its lines and its size are what they were.
                const bankText = await page.evaluate((html) => {
                    const d = document.createElement('div');
                    d.innerHTML = html;
                    return d.textContent;
                }, BANK[WIDE_AT].snippet);
                expect(rest.text, 'the snippet is the bank\'s, character for character').toBe(bankText);
                expect(rest.max, 'the snippet really overflows').toBeGreaterThan(50);
                expect(rest.whiteSpace).toBe('pre');
                expect(rest.fontSize).toBeCloseTo(0.82 * rest.rem, 2);
                expect(rest.scrollLeft).toBe(0);

                const mid = await expectSnippetEdges(page, slotSel, 'mid', BARS_AT.mid, `${width}px ${theme}`);
                expect(mid.scrollLeft).toBeGreaterThan(0);
                expect(mid.scrollLeft).toBeLessThan(mid.max);

                const end = await expectSnippetEdges(page, slotSel, 'end', BARS_AT.end, `${width}px ${theme}`);
                expect(end.scrollLeft).toBeGreaterThanOrEqual(end.max - 1);

                // Still reachable by keyboard: the scroller itself is the
                // next stop in the tab order after the settings row.
                await page.locator(`#quiz-${BANK_SLUG}-reset-best`).focus();
                await page.keyboard.press('Tab');
                expect(await page.evaluate((sel) => document.activeElement === document.querySelector(sel + ' .quiz-snippet'), slotSel),
                    'Tab from the settings row lands on the snippet').toBe(true);
            });

            test(`a snippet that fits shows no bar and sits where it always has (${theme})`, async ({ page }) => {
                await openHost(page);
                await setTheme(page, theme);
                expect(await mountFixture(page, [SHORT])).toBe(true);
                const g = await expectSnippetEdges(page, `${HOST} .quiz-snippet-slot`, 'rest', NO_BARS, `${width}px ${theme}, fits`);
                expect(g.max, 'the short snippet fits').toBe(0);
                // The look it had when the <pre> carried the padding: its
                // text starts 1rem inside the left border, and its line
                // 0.85rem below the top one. A glyph's box is not its line's
                // (the browser rounds where the glyph sits in the line), so
                // the line's top is read from the scroller, and every drawn
                // character is held inside that one line.
                const first = Math.min(...g.chars.map((c) => c.left));
                expect(first - g.box.left, 'text inset from the left border').toBeCloseTo(g.rem, 1);
                expect(g.lineTop - g.box.top, 'the line\'s inset from the top border').toBeCloseTo(0.85 * g.rem, 1);
                expect(g.lineHeight, 'sanity: the line height resolves to px').toBeGreaterThan(0);
                expect(Math.min(...g.chars.map((c) => c.top)), 'the text is on that line').toBeGreaterThanOrEqual(g.lineTop - 0.01);
                expect(Math.max(...g.chars.map((c) => c.bottom)), 'the text is on that line').toBeLessThanOrEqual(g.lineTop + g.lineHeight + 0.01);
            });
        }
    });
}

test.describe('quiz look — a snippet\'s bars and listeners end with its question', () => {
    test.use({ viewport: { width: 375, height: 900 } });

    test.beforeEach(async ({ page }) => { await openHost(page); });
    test.afterEach(async ({ page }) => { await cleanUp(page); });

    test('moving on drops the old scroller\'s listener and observer, and its bars', async ({ page }) => {
        // From here on: the scroll listeners each element holds, kept as
        // the browser keeps them, by function and capture flag (adding a
        // pair already held, or removing one not held, changes nothing),
        // and the net ResizeObserver observations per element.
        await page.evaluate(() => {
            const nets = new Map();
            const listeners = new Map();
            const bump = (el, d) => {
                const r = nets.get(el) || { observed: 0 };
                r.observed += d;
                nets.set(el, r);
            };
            const capture = (opts) => Boolean(typeof opts === 'object' && opts !== null ? opts.capture : opts);
            const held = (el) => { if (!listeners.has(el)) listeners.set(el, []); return listeners.get(el); };
            const add = EventTarget.prototype.addEventListener;
            const remove = EventTarget.prototype.removeEventListener;
            EventTarget.prototype.addEventListener = function (type, fn, opts) {
                if (type === 'scroll' && this instanceof Element && fn) {
                    const list = held(this);
                    const c = capture(opts);
                    if (!list.some((l) => l.fn === fn && l.capture === c)) list.push({ fn, capture: c });
                }
                return add.call(this, type, fn, opts);
            };
            EventTarget.prototype.removeEventListener = function (type, fn, opts) {
                if (type === 'scroll' && this instanceof Element) {
                    const list = held(this);
                    const c = capture(opts);
                    const at = list.findIndex((l) => l.fn === fn && l.capture === c);
                    if (at !== -1) list.splice(at, 1);
                }
                return remove.call(this, type, fn, opts);
            };
            const observe = ResizeObserver.prototype.observe;
            const unobserve = ResizeObserver.prototype.unobserve;
            ResizeObserver.prototype.observe = function (el, opts) { bump(el, 1); return observe.call(this, el, opts); };
            ResizeObserver.prototype.unobserve = function (el) { bump(el, -1); return unobserve.call(this, el); };
            window.qlookNet = (el) => ({
                scroll: listeners.has(el) ? listeners.get(el).length : 0,
                observed: nets.has(el) ? nets.get(el).observed : 0,
            });
        });
        expect(await mountFixture(page, [WIDE, NUMERIC, SHORT])).toBe(true);
        const slotSel = `${HOST} .quiz-snippet-slot`;
        const watched = { scroll: 1, observed: 1 };
        const dropped = { scroll: 0, observed: 0 };

        await expectSnippetEdges(page, slotSel, 'mid', BARS_AT.mid, 'fixture, wide');
        await page.evaluate((sel) => { window.qlookFirst = document.querySelector(sel + ' .quiz-snippet'); }, slotSel);
        expect(await page.evaluate(() => window.qlookNet(window.qlookFirst)), 'the wide snippet is watched').toEqual(watched);

        // A question with no snippet: the slot hides and carries no state.
        await page.locator(`${HOST} .quiz-action-secondary`).click();
        await page.locator(`${HOST} .quiz-action-primary`).click();
        await expect(page.locator(`${HOST} .quiz-numeric`)).toBeVisible();
        await expect(page.locator(slotSel)).toBeHidden();
        await expect(page.locator(slotSel)).not.toHaveClass(/quiz-snippet-slot--more-/);
        expect(await page.evaluate(() => window.qlookNet(window.qlookFirst)), 'the old scroller is let go').toEqual(dropped);

        // A snippet that fits, after one that was scrolled part-way.
        await page.locator(`${HOST} .quiz-action-secondary`).click();
        await page.locator(`${HOST} .quiz-action-primary`).click();
        const g = await expectSnippetEdges(page, slotSel, 'rest', NO_BARS, 'fixture, short after wide');
        expect(g.max).toBe(0);
        expect(await page.evaluate((sel) => window.qlookNet(document.querySelector(sel + ' .quiz-snippet')), slotSel),
            'the new scroller is watched once').toEqual(watched);
        expect(await page.evaluate(() => window.qlookNet(window.qlookFirst)), 'the old one stays let go').toEqual(dropped);
    });
});

// The engine also repaints the bars when the scroller changes size (its
// ResizeObserver) and when a web font finishes loading (`loadingdone` on
// document.fonts), not only on a scroll and on each render (#350). Each
// test below changes the overflow without scrolling: the first resizes
// the scroller and counts scroll events, the second widens the text and
// checks the scroller keeps its size.
test.describe('quiz look — a snippet\'s bars follow a resize and a font load', () => {
    test.use({ viewport: { width: 1280, height: 900 } });

    test.beforeEach(async ({ page }) => { await openHost(page); });
    test.afterEach(async ({ page }) => { await cleanUp(page); });

    const slotSel = `${HOST} .quiz-snippet-slot`;
    const overflow = (page) => page.evaluate((sel) => {
        const pre = document.querySelector(sel + ' .quiz-snippet');
        return pre.scrollWidth - pre.clientWidth;
    }, slotSel);

    test('the bars follow the scroller as the window narrows and widens (ResizeObserver)', async ({ page }) => {
        // A resize can fire loadingdone on document.fonts as well, and the
        // engine's font listener would repaint the bars on its own. A
        // listener added before the mount stops it hearing that, so the
        // repaint can only come from the observer.
        await page.evaluate(() => document.fonts.addEventListener('loadingdone', (e) => e.stopImmediatePropagation()));
        expect(await mountFixture(page, [WIDE])).toBe(true);
        const slot = page.locator(slotSel);
        await settleSnippet(page, slotSel);
        expect(await overflow(page), 'the wide fixture fits a desktop window').toBe(0);
        await expect(slot).not.toHaveClass(/quiz-snippet-slot--more-/);
        // The scroll stays at 0 through both resizes, so no scroll event
        // fires; counted, to show the repaint is not a scroll's.
        await page.evaluate((sel) => {
            window.qlookScrolls = 0;
            document.querySelector(sel + ' .quiz-snippet').addEventListener('scroll', () => { window.qlookScrolls += 1; });
        }, slotSel);

        await page.setViewportSize({ width: 375, height: 900 });
        await expect(slot).toHaveClass(/quiz-snippet-slot--more-right/);
        await expect(slot).not.toHaveClass(/quiz-snippet-slot--more-left/);
        expect(await overflow(page), 'the same snippet overflows a phone').toBeGreaterThan(0);

        await page.setViewportSize({ width: 1280, height: 900 });
        await expect(slot).not.toHaveClass(/quiz-snippet-slot--more-/);
        expect(await page.evaluate(() => window.qlookScrolls), 'no scroll event fired').toBe(0);
    });

    test('the bars follow when a font load leaves the text wider (loadingdone)', async ({ page }) => {
        await page.setViewportSize({ width: 375, height: 900 });
        expect(await mountFixture(page, [SHORT])).toBe(true);
        const slot = page.locator(slotSel);
        await settleSnippet(page, slotSel);
        expect(await overflow(page), 'the short fixture fits a phone').toBe(0);
        await expect(slot).not.toHaveClass(/quiz-snippet-slot--more-/);

        // Wider letter spacing stands in for a web font that draws wider
        // than the face it replaces: the text now runs past the clip, while
        // the scroller keeps its size (so its observer has nothing to
        // report) and nothing scrolls. Two frames give the observer its
        // chance to report; there is no event to wait for when it has none.
        const sameBox = await page.evaluate(async (sel) => {
            const pre = document.querySelector(sel + ' .quiz-snippet');
            const box = () => pre.clientWidth + ' × ' + pre.clientHeight;
            const was = box();
            pre.style.letterSpacing = '1em';
            const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
            await frame();
            await frame();
            return box() === was;
        }, slotSel);
        expect(sameBox, 'the scroller kept its size').toBe(true);
        expect(await overflow(page), 'the text overflows now').toBeGreaterThan(0);
        await expect(slot, 'nothing has repainted the bars yet').not.toHaveClass(/quiz-snippet-slot--more-/);

        await page.evaluate(() => document.fonts.dispatchEvent(new FontFaceSetLoadEvent('loadingdone')));
        await expect(slot).toHaveClass(/quiz-snippet-slot--more-right/);
        await expect(slot).not.toHaveClass(/quiz-snippet-slot--more-left/);
    });
});

test.describe('quiz look — the snippet bar colour', () => {
    test.beforeEach(async ({ page }) => { await openHost(page); });

    // WCAG 1.4.11: drawn geometry needs 3:1 against what it sits on. The
    // bar is --amber-fill (object paint, never ink) on the box's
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

// From laptop width the intro sits beside the quiz (assets/frame/quiz.css).
// A question shorter than the intro used to stretch to the pane's height,
// which left a band of empty card between its last choice and the keys
// that take the answer. A question's card now ends where its content
// ends, so the keys sit straight under it: the foot strip's auto top
// margin, the stretch's only outlet, is zero. The question is a real one,
// reached as walkToWide reaches its own.
const TF_SLUG = 'field-wiring-sensors';
const TF_BANK = require(`../html/_data/quizzes/${TF_SLUG}.js`);
const TF_AT   = TF_BANK.findIndex((q) => q.id === 'thermistor-non-linear');
const BAND_PX = 24;   // the card's own spacing above its keys is under this; the stretch left 70 to 90 px

for (const [width, height] of [[1280, 768], [1905, 1000]]) {
    test.describe(`quiz look — a short question at ${width}x${height}`, () => {
        test.use({ viewport: { width, height } });

        test('its card ends at its keys, with no empty band above them', async ({ page }) => {
            expect(TF_AT, 'the thermistor true/false is in its bank').toBeGreaterThanOrEqual(0);
            expect(TF_BANK[TF_AT].type, 'and it is a true/false').toBe('tf');
            await page.goto(`/practice/${TF_SLUG}.html`);
            await page.selectOption(`#quiz-${TF_SLUG}-count`, 'all');
            await expect(page.locator(`#quiz-${TF_SLUG}-order`)).toHaveValue('sequential');
            await page.locator('#quiz .quiz-restart-now').click();
            for (let i = 0; i < TF_AT; i++) {
                await page.locator('#quiz .quiz-action-secondary').click();   // Skip
                await page.locator('#quiz .quiz-action-primary').click();     // Next question →
            }
            await expect(page.locator('#quiz .quiz-progress-text')).toHaveText(`Question ${TF_AT + 1} of ${TF_BANK.length}`);
            const m = await page.evaluate(() => {
                const card = document.querySelector('#quiz .quiz-card');
                const keys = card.querySelector('.quiz-actions');
                // the last part above the keys that draws a box (the reveal is empty and may draw none)
                const parts = [...card.children].slice(0, [...card.children].indexOf(keys)).filter((el) => el.getClientRects().length);
                const bottom = Math.max(...parts.map((el) => el.getBoundingClientRect().bottom));
                const intro = document.querySelector('.tool-body > .page-intro');
                return {
                    introBeside: intro.getBoundingClientRect().left > card.getBoundingClientRect().right - 1,
                    // its own height: less any slack a stretch put above the keys
                    shorterThanIntro: card.getBoundingClientRect().height - parseFloat(getComputedStyle(keys).marginTop) < intro.getBoundingClientRect().height,
                    margin: parseFloat(getComputedStyle(keys).marginTop),
                    band: keys.getBoundingClientRect().top - bottom,
                    choices: card.querySelectorAll('.quiz-choice').length,
                };
            });
            expect(m.introBeside, 'the intro stands beside the quiz at this width').toBe(true);
            expect(m.choices, 'two choices, true and false').toBe(2);
            expect(m.shorterThanIntro, 'the question is shorter than the intro, the case that stretched').toBe(true);
            expect(m.margin, 'the foot strip takes no slack above it').toBeLessThanOrEqual(0.5);
            expect(m.band, 'no empty band between the question and its keys').toBeLessThanOrEqual(BAND_PX);
        });
    });
}

// A snippet too wide for its box is a tab stop of its own (the browser
// makes a scroller one). Before an answer the foot strip is pinned over the
// bottom of the window, so a snippet that takes focus while it sits in that
// band must be scrolled up clear of the keys, as a control is (quiz.css,
// rule 2). Reached as walkToWide reaches it; then the window is made short
// enough, and the page scrolled, that the whole snippet is inside the
// window but under the keys: the case where a browser that only asks "is
// it in the window?" does not scroll at all.
test.describe('quiz look — a wide snippet taking focus clears the pinned keys', () => {
    test.use({ viewport: { width: 412, height: 915 }, reducedMotion: 'reduce' });

    test('Tab onto the snippet from the settings row lifts it above the keys', async ({ page }) => {
        await page.goto(BANK_PAGE);
        await walkToWide(page);
        const snippet = page.locator('#quiz .quiz-snippet');
        const keys = page.locator('#quiz .quiz-card > .quiz-actions');
        expect(await snippet.evaluate((el) => el.scrollWidth > el.clientWidth + 50), 'the snippet overflows').toBe(true);
        // A window short enough that the page can be scrolled to put the
        // snippet's foot just above the window's bottom edge.
        const foot = await snippet.evaluate((el) => el.getBoundingClientRect().bottom + window.scrollY);
        await page.setViewportSize({ width: 412, height: Math.max(420, Math.round(foot) - 40) });
        const before = await page.evaluate(() => {
            const pre = document.querySelector('#quiz .quiz-snippet');
            const r = pre.getBoundingClientRect();
            window.scrollTo({ top: window.scrollY + r.bottom - (innerHeight - 8), behavior: 'instant' });
            const s = pre.getBoundingClientRect();
            const k = document.querySelector('#quiz .quiz-card > .quiz-actions').getBoundingClientRect();
            return { top: s.top, bottom: s.bottom, keysTop: k.top, inner: innerHeight };
        });
        expect(before.top, 'the snippet is inside the window').toBeGreaterThanOrEqual(0);
        expect(before.bottom, 'the snippet is inside the window').toBeLessThanOrEqual(before.inner);
        expect(before.bottom, 'the snippet sits under the pinned keys').toBeGreaterThan(before.keysTop + 1);
        await page.locator(`#quiz-${BANK_SLUG}-reset-best`).evaluate((el) => el.focus({ preventScroll: true }));
        await page.keyboard.press('Tab');
        await expect(snippet).toBeFocused();
        await expect.poll(async () => {
            const s = await snippet.boundingBox();
            const k = await keys.boundingBox();
            return k.y - (s.y + s.height);
        }, { message: 'the focused snippet ends above the keys' }).toBeGreaterThanOrEqual(0);
    });
});
