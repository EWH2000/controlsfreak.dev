// A quiz opens at the top of the page. Later questions start in view.
//
// Why this file exists: the browser used to scroll the first answer
// control into view when the engine gave it focus. That could move the
// page on load, and a figure between the prompt and the choices could
// leave the prompt behind whatever is pinned over the top of the window.
//
// The wiresheet drill samples its questions, so check several loads and
// walk a whole run. After each advance, test what is painted near the
// start of the prompt. When the answers and the progress row cannot fit
// together, the progress row should land just below what is pinned there.
//
// Those walks press Next on a page that stands still. The last tests press
// it while the page still glides to the answer, which is where an engine
// that measures a moving page can leave the next question under the strips.

const { test, expect } = require('@playwright/test');

const PAGES = ['/practice/wiresheet-traces.html', '/practice/modbus-decoding.html'];
const SIZES = [
    { width: 1024, height: 768 },
    { width: 1366, height: 768 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
];

// Focus runs on a timer and the site scrolls smoothly. Wait for a
// stretch of still frames before reading the window or clicking again.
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

async function locateQuestion(page) {
    return page.evaluate(() => {
        const prompt = document.querySelector('#quiz .quiz-prompt');
        const rect = prompt.getBoundingClientRect();
        const x = rect.left + 20;
        const y = rect.top + 8;
        const hit = document.elementFromPoint(x, y);
        const progress = document.querySelector('#quiz .quiz-progress');
        const last = document.querySelector('#quiz .quiz-choice:last-child') ||
            document.querySelector('#quiz input.quiz-numeric-input');
        const top = parseFloat(getComputedStyle(progress).scrollMarginTop) * (progress.currentCSSZoom || 1);
        const bottom = window.innerHeight - parseFloat(getComputedStyle(last).scrollMarginBottom) * (last.currentCSSZoom || 1);
        const row = progress.getBoundingClientRect().top;
        return {
            inWindow: x >= 0 && x < window.innerWidth && y >= 0 && y < window.innerHeight,
            hitIsPrompt: prompt.contains(hit),
            tooTall: last.getBoundingClientRect().bottom - row > bottom - top,
            offset: Math.abs(row - top),
        };
    });
}

for (const path of PAGES) {
    for (const size of SIZES) {
        const name = `${path} (${size.width}x${size.height})`;

        test(`${name}: opening the quiz keeps the page at the top with the first answer focused`, async ({ page }) => {
            await page.setViewportSize(size);
            const positions = [];
            for (let i = 0; i < 6; i++) {
                if (i) await page.goto('about:blank');
                await page.goto(path);
                await waitForStillPage(page);
                const load = await page.evaluate(() => {
                    const first = document.querySelector('#quiz .quiz-choice') ||
                        document.querySelector('#quiz input.quiz-numeric-input');
                    return { y: window.scrollY, focused: document.activeElement === first };
                });
                positions.push(load.y);
                expect.soft(load.focused, `load ${i + 1}`).toBe(true);
            }
            console.log(name, 'scrollY', positions);
            expect(positions).toEqual(Array(6).fill(0));
        });

        test(`${name}: each later question starts in view`, async ({ page }) => {
            test.slow();
            const errors = [];
            page.on('pageerror', (error) => errors.push(error.message));
            await page.setViewportSize(size);
            await page.goto(path);
            const numeric = page.locator('#quiz input.quiz-numeric-input');
            const action = page.locator('#quiz .quiz-action-primary');
            const restart = page.locator('#quiz .quiz-restart-btn');
            let question = 1;
            await waitForStillPage(page);
            while (true) {
                if (await numeric.isVisible()) {
                    await numeric.fill('1');
                } else {
                    await page.locator('#quiz .quiz-choice').first().click();
                }
                await action.click();
                await expect(page.locator('#quiz p.quiz-reveal-status')).toBeVisible();
                await waitForStillPage(page);
                await action.click();
                await waitForStillPage(page);
                if (await restart.count()) break;

                const where = await locateQuestion(page);
                question += 1;
                expect.soft(where.inWindow, `question ${question}: prompt outside window`).toBe(true);
                expect.soft(where.hitIsPrompt, `question ${question}: prompt obscured`).toBe(true);
                if (where.tooTall) {
                    expect.soft(where.offset, `question ${question}: progress row off its margin`).toBeLessThanOrEqual(2);
                }
            }
            expect(question).toBeGreaterThan(1);
            expect(errors).toEqual([]);
        });
    }
}

// Next pressed while the page still glides to the answer. The bank is this
// file's own: a long explanation, so the reveal is taller than the window
// and the page glides well past the question, then a True/False short
// enough to look on screen when the glide has only begun. The press comes
// from the glide's own first scroll event, not from a clock.
const LONG_THEN_SHORT = [
    {
        type: 'mcq',
        id: 'qview-long',
        prompt: 'Fixture: which reading proves the fan is turning?',
        explain: '<p>Fixture explanation. A command is a request, and proof comes back from the fan.</p>'.repeat(40),
        choices: [
            { id: 'right', text: 'A current switch on the motor lead', correct: true },
            { id: 'wrong-one', text: 'The start command' },
            { id: 'wrong-two', text: 'The schedule' },
        ],
    },
    { type: 'tf', id: 'qview-short', prompt: 'Fixture: a command is proof.', explain: 'Fixture explanation.', answer: false },
];
const ROOM = 100;   // the most the progress row starts below its margin (less where the page's top is nearer): the glide has not covered it at its first event

for (const size of SIZES) {
    test(`Next pressed while the page glides to the answer: the next question starts in view (${size.width}x${size.height})`, async ({ page }) => {
        await page.setViewportSize(size);
        await page.goto('/practice/modbus-decoding.html');
        await waitForStillPage(page);
        // The card has risen into place (fadeUp): a scroll worked out while it
        // is still low lands the row that much too high.
        await page.evaluate(() => Promise.all(document.getAnimations()
            .filter((a) => a instanceof CSSAnimation && a.effect.getComputedTiming().endTime !== Infinity)
            .map((a) => a.finished.catch(() => null))));
        // A copy of the page's own mount point, emptied, so the fixture
        // stands where every shipped quiz does. The room under <main> keeps
        // the page's end from stopping the glide short.
        expect(await page.evaluate((bank) => {
            const own = document.getElementById('quiz');
            const fresh = own.cloneNode(false);
            own.replaceWith(fresh);
            document.getElementById('main').style.paddingBottom = '1500px';
            return Boolean(window.Quiz.mount(fresh, bank, { slug: 'qview-fixture' }));
        }, LONG_THEN_SHORT)).toBe(true);
        await expect(page.locator('#quiz .quiz-choice').first()).toBeFocused();
        await page.evaluate((room) => {
            const row = document.querySelector('#quiz .quiz-progress');
            const clearance = () => row.getBoundingClientRect().top -
                parseFloat(getComputedStyle(row).scrollMarginTop) * (row.currentCSSZoom || 1);
            window.scrollTo({ top: window.scrollY + clearance() - room, behavior: 'instant' });
            const start = window.scrollY;
            window.addEventListener('scroll', function press() {
                if (window.scrollY <= start + 1) return;
                window.removeEventListener('scroll', press);
                window.qviewAtPress = clearance();
                document.querySelector('#quiz .quiz-action-primary').click();
            });
        }, ROOM);
        await page.keyboard.press('Enter');
        await expect(page.locator('#quiz .quiz-progress-text')).toHaveText('Question 2 of 2');
        await waitForStillPage(page);

        expect(await page.evaluate(() => window.qviewAtPress), 'the row was still clear of the strips at the press').toBeGreaterThan(0);
        const row = await page.evaluate(() => {
            const el = document.querySelector('#quiz .quiz-progress');
            return {
                top: el.getBoundingClientRect().top,
                margin: parseFloat(getComputedStyle(el).scrollMarginTop) * (el.currentCSSZoom || 1),
            };
        });
        expect(row.top, 'the progress row is clear of the strips').toBeGreaterThanOrEqual(row.margin - 2);
        expect((await locateQuestion(page)).hitIsPrompt, 'the prompt is not covered').toBe(true);
    });
}
