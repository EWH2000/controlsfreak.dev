// After an answer, the verdict is on screen.
//
// Why this file exists: the engine focuses the action key once a
// question is answered, and a browser scrolls a focused control into
// view. For a reader who answers by keyboard that scroll carried the
// key to the middle of the window, and the verdict line above it went
// under the sticky bar or off the top of a phone. For a reader who
// clicked Submit the key already held focus, so the call scrolled
// nothing: the reveal opened where the keys had been, and one that
// opened low in the window could run off its bottom edge with the key
// below it. quiz-engine.js's showReveal() now makes the one scroll
// itself, between the scroll margins the stylesheet gives .quiz-reveal
// and the key, which is how a page with something pinned over its edges
// says how much each one covers.
//
// What is asserted, for every question a run deals, at two laptop sizes
// and a phone size, answering by mouse and by keyboard only: after
// Submit, the verdict line's mid-height (p.quiz-reveal-status) is
// inside the window AND the element painted on that line, 40px in
// from its left edge (or at its middle if it is narrower), belongs to
// the reveal. The second half is what catches a verdict that is "in
// the window" but covered by one of the frame strips.
//
// Two banks: the drill whose questions carry figures (the tallest
// questions on the site) and a text bank with a numeric question type.
// Which questions a run deals is the engine's sampling, so this walks
// whatever comes. Run against the engine as it was before showReveal(),
// some of the keyboard walks fail (the figure drill's did at all three
// sizes when this was checked); the mouse walks can pass there,
// depending on where the page happened to stand.
//
// Those walks answer on a page that stands still. The last tests answer
// while the page still glides to the question.

const { test, expect } = require('@playwright/test');

const PAGES = ['/practice/wiresheet-traces.html', '/practice/modbus-decoding.html'];
const SIZES = [
    { name: 'laptop', width: 1366, height: 768 },
    { name: 'small laptop', width: 1024, height: 768 },
    { name: 'phone', width: 390, height: 844 },
];

// Wait until the page has stood still for a moment: the engine moves it
// a few frames after a press, and the site scrolls smoothly.
async function waitForStillPage(page) {
    await page.evaluate(() => new Promise((done) => {
        let last = window.scrollY;
        let still = 0;
        const tick = () => {
            still = window.scrollY === last ? still + 1 : 0;
            last = window.scrollY;
            if (still >= 12) done(); else requestAnimationFrame(tick);
        };
        requestAnimationFrame(() => requestAnimationFrame(tick));
    }));
}

// Answer the question in front (any answer: right or wrong both reveal)
// and report where the verdict line ended up. `how` is 'mouse' or
// 'keys'. The keyboard walk never touches the mouse: the engine has
// already put focus on the first choice or the numeric box, Space picks
// the choice and Enter submits. That reader's Submit moves focus to the
// action key, which is where a browser's own focus scroll used to carry
// the verdict under the sticky bar.
async function answerAndLocateVerdict(page, how) {
    const numeric = page.locator('#quiz input.quiz-numeric-input');
    const isNumeric = await numeric.isVisible();
    if (how === 'keys') {
        if (isNumeric) await page.keyboard.type('1'); else await page.keyboard.press('Space');
        await page.keyboard.press('Enter');
    } else {
        if (isNumeric) await numeric.fill('1'); else await page.locator('#quiz .quiz-choice').first().click();
        await page.locator('#quiz .quiz-action-primary').click();
    }
    await expect(page.locator('#quiz p.quiz-reveal-status')).toBeVisible();
    await waitForStillPage(page);
    return locateVerdict(page);
}

async function locateVerdict(page) {
    return page.evaluate(() => {
        const line = document.querySelector('#quiz p.quiz-reveal-status');
        const r = line.getBoundingClientRect();
        const x = r.left + Math.min(r.width / 2, 40);
        const y = r.top + r.height / 2;
        const hit = document.elementFromPoint(x, y);
        return {
            prompt: (document.querySelector('#quiz .quiz-prompt') || {}).textContent || '',
            y: Math.round(y),
            windowHeight: window.innerHeight,
            inWindow: y > 0 && y < window.innerHeight,
            hitIsReveal: !!(hit && hit.closest('.quiz-reveal')),
            hitTag: hit ? hit.tagName.toLowerCase() + (hit.id ? '#' + hit.id : '') : null,
        };
    });
}

for (const path of PAGES) {
    for (const size of SIZES) {
        for (const how of ['mouse', 'keys']) {
            test(`${path} (${size.name}, ${how}): the verdict is on screen after every answer`, async ({ page }) => {
                await page.setViewportSize({ width: size.width, height: size.height });
                await page.goto(path, { waitUntil: 'domcontentloaded' });
                await expect(page.locator('#quiz .quiz-action-primary')).toBeVisible();
                // The first control takes focus on a timer; the keyboard
                // walk types into whatever holds it.
                await waitForStillPage(page);

                const seen = [];
                // A run deals ten questions by default; the loop ends at the
                // results card, where the primary key becomes Restart.
                for (let i = 0; i < 20; i++) {
                    if (await page.locator('#quiz .quiz-restart-btn').count()) break;
                    const where = await answerAndLocateVerdict(page, how);
                    seen.push(where);
                    expect(where.inWindow, `question ${i + 1}: verdict at y=${where.y} of ${where.windowHeight} ("${where.prompt.slice(0, 60)}")`).toBe(true);
                    expect(where.hitIsReveal, `question ${i + 1}: verdict is covered by ${where.hitTag} ("${where.prompt.slice(0, 60)}")`).toBe(true);
                    // Next question, or the results card after the last one.
                    // After an answer the action key holds focus, so Enter
                    // presses it for the keyboard walk.
                    if (how === 'keys') await page.keyboard.press('Enter');
                    else await page.locator('#quiz .quiz-action-primary').click();
                    await waitForStillPage(page);
                }
                // The walk really answered a run's worth of questions.
                expect(seen.length).toBeGreaterThanOrEqual(5);
            });
        }
    }
}

// Answered while the page still glides to the question. The bank is this
// file's own: two questions of one height, each taller than the window. The
// first answer leaves the page low, with its verdict and key on screen; Next
// starts a long glide up to the second question's top, and the answer given
// at the start of that glide opens its reveal where the first one stood. It
// looks on screen there, and is not once the glide has run its course. The
// second explanation is the shorter one, so its key has room to spare below
// it. The answer comes from the glide's own first scroll event, not from a
// clock.
const TALL = 'Fixture: read the whole prompt first.' + '<br>One more line of it.'.repeat(40);
const TWO_TALL = [12, 1].map((lines, i) => ({
    type: 'tf',
    id: `qreveal-tall-${i + 1}`,
    prompt: TALL,
    explain: Array(lines).fill('Fixture explanation.').join('<br>'),
    answer: true,
}));

for (const size of SIZES) {
    test(`answered by key while the page glides to the question: the verdict is on screen (${size.name})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.goto('/practice/modbus-decoding.html', { waitUntil: 'domcontentloaded' });
        await waitForStillPage(page);
        // A copy of the page's own mount point, emptied, so the fixture
        // stands where every shipped quiz does. The room under <main> keeps
        // the page's end from stopping the glide short.
        expect(await page.evaluate((bank) => {
            const own = document.getElementById('quiz');
            const fresh = own.cloneNode(false);
            own.replaceWith(fresh);
            document.getElementById('main').style.paddingBottom = '1500px';
            return Boolean(window.Quiz.mount(fresh, bank, { slug: 'qreveal-fixture' }));
        }, TWO_TALL)).toBe(true);
        await expect(page.locator('#quiz .quiz-choice').first()).toBeFocused();
        const first = await answerAndLocateVerdict(page, 'keys');
        expect(first.hitIsReveal, 'the first verdict is on screen').toBe(true);

        await page.evaluate(() => {
            const start = window.scrollY;
            window.addEventListener('scroll', function answer() {
                if (window.scrollY >= start - 1) return;
                window.removeEventListener('scroll', answer);
                // Enter on the focused choice picks it and submits it.
                document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
                const box = document.querySelector('#quiz .quiz-reveal').getBoundingClientRect();
                window.qrevealAtAnswer = box.top > 0 && box.bottom < window.innerHeight;
            });
        });
        await page.keyboard.press('Enter');
        await expect(page.locator('#quiz .quiz-progress-text')).toHaveText('Question 2 of 2');
        await expect(page.locator('#quiz p.quiz-reveal-status')).toHaveText('Correct.');
        await waitForStillPage(page);
        expect(await page.evaluate(() => window.qrevealAtAnswer), 'the reveal opened inside the window, mid-glide').toBe(true);
        const where = await locateVerdict(page);
        expect(where.inWindow, `verdict at y=${where.y} of ${where.windowHeight}`).toBe(true);
        expect(where.hitIsReveal, `verdict is covered by ${where.hitTag}`).toBe(true);
    });
}
