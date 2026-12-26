'use strict';

// The colour key under the Refrigerant Loop's P-T plot. The card clips what
// runs past its edge, so a label that does not fit is lost, not scrolled to:
// on a narrow phone the labels wrap to another row instead, and on a wide
// window they stay on one.

const { test, expect } = require('@playwright/test');

const URL = '/simulators/refrigerant-loop.html';

test.use({ reducedMotion: 'reduce' });

async function open(page, viewport) {
    await page.setViewportSize(viewport);
    await page.goto(URL);
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => Promise.all(document.getAnimations()
        .filter((a) => a instanceof CSSAnimation && Number.isFinite(a.effect.getComputedTiming().endTime))
        .map((a) => a.finished.catch(() => null))));
}

// Each label of the key: its words, how many lines they are drawn on, and how
// far they run past the card's right edge (0 or less: inside).
function readLegend(page) {
    return page.evaluate(() => {
        const legend = document.querySelector('.rl-plot-legend');
        const edge = legend.closest('.tool-card').getBoundingClientRect().right;
        return [...legend.children].map((label) => {
            const rects = [];
            const texts = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
            while (texts.nextNode()) {
                const range = document.createRange();
                range.selectNodeContents(texts.currentNode);
                rects.push(...[...range.getClientRects()].filter((r) => r.width && r.height));
            }
            const lines = [];
            for (const r of rects) {
                const mid = (r.top + r.bottom) / 2;
                if (!lines.some((y) => Math.abs(y - mid) < r.height / 2)) lines.push(mid);
            }
            return {
                text: label.textContent.trim().replace(/\s+/g, ' '),
                top: Math.round(label.getBoundingClientRect().top),
                lines: lines.length,
                past: Math.max(label.getBoundingClientRect().right, ...rects.map((r) => r.right)) - edge,
            };
        });
    });
}

for (const [mode, button, word] of [['cooling', '#rl-mode-cool', 'freeze'], ['heating', '#rl-mode-heat', 'frost']]) {
    test(`every plot legend label reads whole on a 320 px phone in ${mode}`, async ({ page }) => {
        await open(page, { width: 320, height: 800 });
        await page.locator(button).click();
        await expect(page.locator('#rl-plot-freeze-word')).toHaveText(word);
        const labels = await readLegend(page);
        expect(labels.length).toBeGreaterThan(1);
        expect(labels.at(-1).text).toContain(word);
        for (const label of labels) {
            expect(label.past, `how far "${label.text}" runs past the card's edge`).toBeLessThanOrEqual(0);
        }
        for (const label of labels) {
            expect(label.lines, `"${label.text}" is drawn on one line`).toBe(1);
        }
    });
}

test('the plot legend is one row on a wide window', async ({ page }) => {
    await open(page, { width: 1366, height: 768 });
    const labels = await readLegend(page);
    expect(labels.length).toBeGreaterThan(1);
    expect(new Set(labels.map((label) => label.top)).size).toBe(1);
    for (const label of labels) expect(label.lines, label.text).toBe(1);
});
