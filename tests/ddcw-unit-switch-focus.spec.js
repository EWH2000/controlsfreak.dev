'use strict';
// The focus ring of the DDC Workbench's unit switch, the FCU / AHU keys, on
// both unit pages.
//
// The two keys share a seam, and the second is painted over the first, so a
// ring outside the first key loses its right side. The ring is therefore drawn
// inside the focused key's own box (assets/frame/sims.css). Held here, at one
// width in each of the pane line's layouts and in both themes:
//   - a key reached with Tab carries a 2px solid ring that lies wholly inside
//     its box: --focus on the other unit's key, --sel-text on the current one;
//   - that colour is at least 3 to 1 against the key under it, the floor WCAG
//     1.4.11 sets for a mark that is not text;
//   - a mouse click draws no ring.

const { test, expect } = require('@playwright/test');

const PAGES = [
    { url: '/simulators/ddc-workbench.html', current: 'AHU' },
    { url: '/simulators/ddc-workbench-fcu.html', current: 'FCU' },
];
const SIZES = [[1366, 768], [768, 1024], [390, 844]];
const KEYS = ['FCU', 'AHU'];

// The focused element, its ring, and the two ring tokens as this page
// resolves them.
const readFocused = (page) => page.evaluate(() => {
    const el = document.activeElement;
    const cs = getComputedStyle(el);
    const probe = el.parentElement.appendChild(document.createElement('i'));
    const token = (name) => {
        probe.style.color = `var(${name})`;
        return getComputedStyle(probe).color;
    };
    const tokens = { focus: token('--focus'), selText: token('--sel-text') };
    probe.remove();
    return {
        key: el.matches('a.ddcw-unit-link') ? el.textContent.trim() : null,
        current: el.getAttribute('aria-current') === 'page',
        seen: el.matches(':focus-visible'),
        ring: { style: cs.outlineStyle, width: cs.outlineWidth, offset: cs.outlineOffset },
        color: cs.outlineColor,
        background: cs.backgroundColor,
        image: cs.backgroundImage,
        tokens,
    };
});

function contrast(a, b) {
    const luminance = (rgb) => {
        const [r, g, bl] = rgb.match(/[\d.]+/g).slice(0, 3).map((n) => {
            const v = Number(n) / 255;
            return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    };
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
}

for (const { url, current } of PAGES) {
    for (const theme of ['dark', 'light']) {
        for (const [width, height] of SIZES) {
            test(`${current} page, ${theme}, ${width}x${height}: Tab rings each unit key inside its own box, a click does not`, async ({ page }) => {
                await page.setViewportSize({ width, height });
                await page.emulateMedia({ colorScheme: theme });
                await page.addInitScript((t) => localStorage.setItem('cf_theme', t), theme);
                await page.goto(url);
                await expect(page.locator('html')).toHaveAttribute('data-theme', theme);

                // Step back out of the switch, then walk into it with Tab.
                await page.locator('a.ddcw-unit-link').first().focus();
                await page.keyboard.press('Shift+Tab');
                for (const key of KEYS) {
                    await page.keyboard.press('Tab');
                    const got = await readFocused(page);
                    expect(got.key, 'the key Tab reached').toBe(key);
                    expect(got.current, `${key} is the current page's key`).toBe(key === current);
                    expect(got.seen, `${key} shows its focus`).toBe(true);
                    expect(got.ring, `${key}: a ring inside the key`).toEqual({ style: 'solid', width: '2px', offset: '-2px' });
                    expect(got.color, `${key}: the ring's colour`).toBe(got.current ? got.tokens.selText : got.tokens.focus);

                    // The ring lies on the key's own fill, so the fill's
                    // computed colour is what it is read against, as long as
                    // that fill is one opaque colour.
                    expect(got.image, `${key}: no gradient under the ring`).toBe('none');
                    expect(got.background, `${key}: an opaque fill`).toMatch(/^rgb\(/);
                    expect(contrast(got.color, got.background), `${key}: ring ${got.color} on ${got.background}`).toBeGreaterThanOrEqual(3);
                }

                // The keys are links, so hold the page still for the click.
                await page.evaluate(() => {
                    document.activeElement.blur();
                    document.addEventListener('click', (e) => e.preventDefault(), true);
                });
                for (const key of KEYS) {
                    await page.locator('a.ddcw-unit-link', { hasText: key }).click();
                    const got = await readFocused(page);
                    expect(got.key, 'the click focused the key').toBe(key);
                    expect(got.ring.style, `${key}: no ring after a click`).toBe('none');
                }
            });
        }
    }
}
