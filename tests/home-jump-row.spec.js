// The home page's Jump-to row on a phone.
//
// At phone width the row is ONE line that slides sideways. The script at
// the foot of html/index.html stands an arrow key at its right end while
// the row holds more than fits, and home.css (part 8) stops the row with
// a key at its left edge. What these tests hold, at rest:
//
//   - no key is drawn cut off: each is wholly between the row's left
//     cover and the arrow key's backing, or it shows nothing at all;
//   - the arrow key starts one row gap after the last key wholly in view;
//   - a tap moves on to keys that were not in view, the last stop points
//     the arrow back, and a tap there returns to the start;
//   - a key that takes focus is wholly in view;
//   - a key under the left cover takes no tap or click, and every key
//     does again while the row moves and above the phone band;
//   - above the phone band no arrow key is drawn.
//
// "At rest" is read off the page, never slept for: the row's position
// has stopped changing and the script has sized the arrow key again.
const { test, expect } = require('@playwright/test');

const GAP = 6;          // between keys, px (home.css, part 8)
const COVER = 10;       // the left cover's width, px (home.css, part 8)

// Resolves once the row has stood still, with the arrow key sized, for 20 frames.
const atRest = (page) => page.evaluate(() => new Promise((resolve) => {
    const strip = document.getElementById('hero-jump');
    const more = document.getElementById('hero-jump-more');
    let last = strip.scrollLeft;
    let quiet = 0;
    const tick = () => {
        const now = strip.scrollLeft;
        quiet = (now === last && more.style.width !== '') ? quiet + 1 : 0;
        last = now;
        if (quiet >= 20) resolve(); else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
}));

// What is drawn where, in page pixels.
const look = (page) => page.evaluate((cover) => {
    const strip = document.getElementById('hero-jump');
    const more = document.getElementById('hero-jump-more');
    const wrap = strip.parentElement.getBoundingClientRect();
    const cap = more.getBoundingClientRect();
    const key = more.querySelector('i').getBoundingClientRect();
    const left = wrap.left + cover;
    const kids = Array.from(strip.children).map((el) => {
        const r = el.getBoundingClientRect();
        return { name: el.textContent.trim(), l: r.left, r: r.right };
    });
    const shows = (k) => Math.min(k.r, cap.left) - Math.max(k.l, left);     // px of the key that are drawn
    return {
        // a pixel of slack: the row's position is a whole number of pixels, a key's edge is not
        cut: kids.filter((k) => shows(k) > 1 && shows(k) < (k.r - k.l) - 1).map((k) => k.name),
        whole: kids.filter((k) => shows(k) >= (k.r - k.l) - 1).map((k) => k.name),
        lastWholeRight: Math.max.apply(null, kids.filter((k) => shows(k) >= (k.r - k.l) - 1).map((k) => k.r)),
        keyLeft: key.left,
        keyWidth: key.width,
        capHeight: cap.height,
        capWidth: cap.width,
        rowRight: strip.getBoundingClientRect().right,
        wrapRight: wrap.right,
        scrollLeft: strip.scrollLeft,
        back: more.classList.contains('is-back'),
        label: more.getAttribute('aria-label'),
        sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
}, COVER);

for (const width of [360, 390, 430]) {
    for (const reducedMotion of ['no-preference', 'reduce']) {
        test.describe(`Jump-to row at ${width} px, motion ${reducedMotion}`, () => {
            test.use({ viewport: { width, height: 844 }, reducedMotion });

            test('no key is drawn cut off at any stop, and the arrow leads to every key', async ({ page }) => {
                await page.goto('/');
                const wrap = page.locator('.hero-qt-wrap');
                const more = page.locator('#hero-jump-more');
                await expect(wrap).toHaveClass(/has-more/);
                await expect(more).toBeVisible();
                await atRest(page);

                const names = await page.locator('#hero-jump > *').evaluateAll((els) => els.map((el) => el.textContent.trim()));
                const seen = new Set();
                let s = await look(page);
                let stops = 0;
                for (;;) {
                    expect(s.cut, `stop ${stops}: keys drawn cut off`).toEqual([]);
                    expect(s.whole.length, `stop ${stops}: at least one key is wholly in view`).toBeGreaterThan(0);
                    expect(Math.abs(s.keyLeft - s.lastWholeRight - GAP), `stop ${stops}: the arrow key starts one gap after the last whole key`).toBeLessThanOrEqual(1);
                    expect(s.keyWidth, `stop ${stops}: the arrow key keeps its narrowest width`).toBeGreaterThanOrEqual(35.5);
                    expect(s.capWidth, `stop ${stops}: a finger's width to tap`).toBeGreaterThanOrEqual(44);
                    expect(s.capHeight, `stop ${stops}: a finger's height to tap`).toBeGreaterThanOrEqual(44);
                    expect(s.rowRight, `stop ${stops}: the row stays inside its frame`).toBeLessThanOrEqual(s.wrapRight + 0.5);
                    expect(s.sideways, `stop ${stops}: the page does not scroll sideways`).toBeLessThanOrEqual(0);
                    s.whole.forEach((n) => seen.add(n));
                    if (s.back) break;
                    expect(s.label).toBe('More tools');
                    const before = s.scrollLeft;
                    await more.click();
                    await expect.poll(() => page.locator('#hero-jump').evaluate((el) => el.scrollLeft)).toBeGreaterThan(before);
                    await atRest(page);
                    s = await look(page);
                    stops += 1;
                    expect(stops, 'the arrow reaches the end of the row').toBeLessThan(names.length);
                }
                expect(Array.from(seen).sort(), 'every key was wholly in view at some stop').toEqual(names.slice().sort());

                // the last stop points back, and a tap there returns to the start
                expect(s.label).toBe('Back to the first tools');
                await more.click();
                await expect.poll(() => page.locator('#hero-jump').evaluate((el) => el.scrollLeft)).toBe(0);
                await atRest(page);
                s = await look(page);
                expect(s.cut).toEqual([]);
                expect(s.back).toBe(false);
            });

            test('a key that takes focus is wholly in view', async ({ page }) => {
                await page.goto('/');
                await expect(page.locator('.hero-qt-wrap')).toHaveClass(/has-more/);
                await atRest(page);
                const keys = page.locator('#hero-jump .hero-qt');
                const n = await keys.count();
                for (let i = 0; i < n; i += 1) {
                    await keys.nth(i).focus();
                    await atRest(page);
                    const name = (await keys.nth(i).textContent()).trim();
                    const s = await look(page);
                    expect(s.whole, `${name} is wholly in view when it has focus`).toContain(name);
                    expect(s.cut, `${name} in focus: keys drawn cut off`).toEqual([]);
                }
            });
        });
    }
}

test('Tab and Shift+Tab keep every focused Jump-to key whole', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.locator('.hero-qt-wrap')).toHaveClass(/has-more/);
    await atRest(page);
    const keys = page.locator('#hero-jump .hero-qt');
    const names = await keys.allTextContents();
    expect(names.length).toBeGreaterThan(1);
    await page.locator('#wk-menu').focus();
    const step = async (key, index) => {
        await page.keyboard.press(key);
        await atRest(page);
        const name = names[index].trim();
        await expect(keys.nth(index)).toBeFocused();
        const s = await look(page);
        expect(s.whole, `${key} to ${name}`).toContain(name);
        expect(s.cut, `${key} to ${name}`).toEqual([]);
    };
    for (let i = 0; i < names.length; i++) await step('Tab', i);
    for (let i = names.length - 2; i >= 0; i--) await step('Shift+Tab', i);
});

test.describe('Jump-to row on a touch screen', () => {
    test.use({ viewport: { width: 360, height: 844 }, hasTouch: true, isMobile: true });

    test('a key under the left cover takes no tap, and only at rest', async ({ page }) => {
        await page.goto('/');
        const strip = page.locator('#hero-jump');
        const wrap = page.locator('.hero-qt-wrap');
        const more = page.locator('#hero-jump-more');
        await expect(wrap).toHaveClass(/has-more/);
        await atRest(page);
        // each key: does it start under the cover (or further left), and does it take a tap?
        const keys = () => page.evaluate((cover) => {
            const left = document.querySelector('.hero-qt-wrap').getBoundingClientRect().left + cover;
            return Array.from(document.querySelectorAll('#hero-jump .hero-qt')).map((el) => ({
                name: el.textContent.trim(),
                covered: el.getBoundingClientRect().left < left - 1,
                takes: getComputedStyle(el).pointerEvents,
            }));
        }, COVER);
        const wanted = (list) => list.map((k) => ({ ...k, takes: k.covered ? 'none' : 'auto' }));

        // On every scroll event, after the page's own listener: the keys that take no tap.
        await strip.evaluate((el) => {
            window.moves = { events: 0, dead: [] };
            el.addEventListener('scroll', () => {
                window.moves.events += 1;
                el.querySelectorAll('.hero-qt').forEach((k) => {
                    if (getComputedStyle(k).pointerEvents !== 'auto') window.moves.dead.push(k.textContent.trim());
                });
            });
        });

        let list = await keys();
        expect(list.filter((k) => k.covered), 'nothing is covered at the start').toEqual([]);
        expect(list).toEqual(wanted(list));
        for (const stop of [1, 2]) {
            const before = await strip.evaluate((el) => el.scrollLeft);
            await more.tap();
            await expect.poll(() => strip.evaluate((el) => el.scrollLeft)).toBeGreaterThan(before);
            await atRest(page);
            list = await keys();
            expect(list.filter((k) => k.covered).length, `stop ${stop}: a key is under the cover`).toBeGreaterThan(0);
            expect(list, `stop ${stop}`).toEqual(wanted(list));

            // the far left of the row: no key is hit, and a click there leaves the row where it is
            const at = await strip.evaluate((el) => el.scrollLeft);
            const box = await wrap.boundingBox();
            const y = box.y + box.height / 2;
            const hit = await page.evaluate(([x, top]) => [1, 2, 3].map((dx) => {
                const key = document.elementFromPoint(x + dx, top).closest('.hero-qt');
                return key && key.textContent.trim();
            }), [box.x, y]);
            expect(hit, `stop ${stop}: keys hit at the row's far left`).toEqual([null, null, null]);
            await page.mouse.click(box.x + 2, y);
            await atRest(page);
            expect(await strip.evaluate((el) => el.scrollLeft), `stop ${stop}: the row stays`).toBe(at);
        }
        const moves = await page.evaluate(() => window.moves);
        expect(moves.events).toBeGreaterThan(0);
        expect(moves.dead, 'keys that take no tap while the row moves').toEqual([]);

        // wider than a phone, without a reload, from a stop with a covered key
        await page.setViewportSize({ width: 768, height: 844 });
        await expect(wrap).not.toHaveClass(/has-more/);
        list = await keys();
        expect(list.map((k) => k.takes), 'every key at 768 px').toEqual(list.map(() => 'auto'));
    });
});

test.describe('Jump-to row above the phone band', () => {
    for (const width of [621, 1366]) {
        test(`no arrow key at ${width} px`, async ({ page }) => {
            await page.setViewportSize({ width, height: 800 });
            await page.goto('/');
            await expect(page.locator('#hero-jump')).toBeVisible();
            await expect(page.locator('#hero-jump-more')).toBeHidden();
            await expect(page.locator('.hero-qt-wrap')).not.toHaveClass(/has-more/);
        });
    }
});
