// The drawn hardware's FACE follows the theme.
//
// The equipment register (`.device`, its keys and its inks; the EQUIPMENT
// REGISTER block of styles.css) has a dark face in the dark theme and a
// light, warm one in the light theme and on paper. The face tokens
// are declared three times: in `:root` (dark), in
// `:root[data-theme="light"]`, and in the first `@media print` block, which
// is the light set again because print follows light.
//
// What this spec pins, and why it is a separate file:
//   1. On the PID tuner and the drive simulator, the computed face colour
//      in each theme IS the token that theme declares (read out of
//      styles.css, not typed here), and the light face is actually light
//      (L* over 60) while the dark one is actually dark (L* under 20). The
//      lightness bar is what stops a token that merely exists from passing:
//      before the light face existed, the light block declared no
//      `--dev-face`, and the light page painted the dark face.
//   2. The drive simulator's keys follow the face too (cap and legend).
//   3. Printing from the DARK theme renders the light face, and the print
//      block declares every `--dev-*` token the light block does, with the
//      same value. fill-token-misuse.spec.js already holds the whole light
//      and print blocks to one set; this arm names the hardware so a
//      reader of this file sees the claim, and the rendered check proves
//      the print block actually wins over `:root` on paper.
//   4. Check the computed ink against the face and both ends of a
//      gradient, including keys under a held pointer. The general
//      contrast walk excludes these painted surfaces.
'use strict';
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const CSS = fs.readFileSync(path.join(__dirname, '..', 'html', 'styles.css'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, (s) => s.replace(/[^\n]/g, ' '));

function block(re, label) {
    const m = CSS.match(re);
    if (!m) throw new Error(`sanity: the ${label} token block was not found in styles.css`);
    const out = new Map();
    for (const d of m[1].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) out.set(d[1], d[2].trim());
    return out;
}
const DARK = block(/:root\s*\{([\s\S]*?)\n\}/, 'dark (:root)');
const LIGHT = block(/:root\[data-theme="light"\]\s*\{([\s\S]*?)\n\}/, 'light');
const PRINT = block(/@media print \{\s*:root, :root\[data-theme="dark"\]\s*\{([\s\S]*?)\n {4}\}/, 'print');
const DECLARED = { dark: DARK, light: LIGHT };

const hexToRgb = (h) => {
    const m = /^#([0-9a-f]{6})$/i.exec(String(h || '').trim());
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};
const lstar = (rgb) => {
    const c = String(rgb).match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
    const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const y = 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
    return y > 216 / 24389 ? 116 * Math.cbrt(y) - 16 : y * 24389 / 27;
};

const PAGES = [
    { url: '/simulators/pid-tuner.html', face: '.pid-eq-controller .device' },
    { url: '/simulators/vfd-mock.html', face: '.vfdm-device' },
];

async function load(page, theme, url) {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await page.addInitScript((t) => { try { localStorage.setItem('cf_theme', t); } catch (e) { /* none */ } }, theme);
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.dataset.theme), 'the page took the theme').toBe(theme);
}

for (const theme of ['dark', 'light']) {
    for (const p of PAGES) {
        test(`${p.url}: in the ${theme} theme the device face is the ${theme} --dev-face`, async ({ page }) => {
            const want = hexToRgb(DECLARED[theme].get('--dev-face'));
            expect(want, `styles.css declares a #rrggbb --dev-face in the ${theme} token block`).toBeTruthy();
            await load(page, theme, p.url);
            const got = await page.evaluate((sel) => {
                const el = document.querySelector(sel);
                return el ? {
                    face: getComputedStyle(el).backgroundColor,
                    inner: getComputedStyle(el.querySelector('.device-inner')).backgroundColor,
                } : null;
            }, p.face);
            expect(got, `${p.face} is on the page`).toBeTruthy();
            expect(got.face, 'the shell paints the theme\'s --dev-face').toBe(want);
            expect(got.inner, 'the inner face paints it too').toBe(want);
            if (theme === 'light') expect(lstar(got.face), 'the light face is light').toBeGreaterThan(60);
            else expect(lstar(got.face), 'the dark face is dark').toBeLessThan(20);
        });
    }

    test(`/simulators/vfd-mock.html: in the ${theme} theme the keys follow the face`, async ({ page }) => {
        const T = DECLARED[theme];
        const top = hexToRgb(T.get('--dev-key-top'));
        const bottom = hexToRgb(T.get('--dev-key-bottom'));
        const ink = hexToRgb(T.get('--dev-key-ink'));
        expect(top && bottom && ink, `styles.css declares the ${theme} key cap and legend as #rrggbb`).toBeTruthy();
        await load(page, theme, '/simulators/vfd-mock.html');
        const got = await page.evaluate(() => {
            const cs = getComputedStyle(document.getElementById('vfdm-key-up'));
            const sub = getComputedStyle(document.querySelector('#vfdm-key-up .sub'));
            return { img: cs.backgroundImage, color: cs.color, sub: sub.color };
        });
        expect(got.img).toBe(`linear-gradient(${top}, ${bottom})`);
        expect(got.sub).toBe(hexToRgb(T.get('--dev-key-sub')));
        expect(got.color, 'the legend is the theme\'s key ink').toBe(ink);
        if (theme === 'light') expect(lstar(bottom), 'a light-theme key is grey, not black').toBeGreaterThan(50);
    });
}

test('the print block carries the light face, and paper renders it from the dark theme', async ({ page }) => {
    const keys = tokens => [...tokens.keys()].filter(k => k.startsWith('--dev-')).sort();
    const dev = keys(DARK);
    expect(keys(LIGHT)).toEqual(dev);
    expect(keys(PRINT)).toEqual(dev);
    for (const k of ['--dev-face', '--dev-bezel', '--dev-edge', '--dev-hi', '--dev-key-top', '--dev-key-ink', '--dev-socket']) {
        expect(keys(LIGHT), `the light block declares ${k}`).toContain(k);
    }
    const drift = dev.filter((k) => PRINT.get(k) !== LIGHT.get(k)).map((k) => `${k}: light ${LIGHT.get(k)} vs print ${PRINT.get(k)}`);
    expect(drift, 'every light --dev-* token is in @media print with the same value').toEqual([]);
    expect(PRINT.get('--dev-face'), 'the print face is not the dark face').not.toBe(DARK.get('--dev-face'));

    // Print is emulated BEFORE the page loads. Switching the medium on a
    // page already loaded updated --dev-face, but the face's computed
    // background read straight after was still the dark value (seen in
    // headless Chromium), so this reads a page loaded under print.
    await page.emulateMedia({ media: 'print' });
    await load(page, 'dark', '/simulators/vfd-mock.html');
    const face = await page.evaluate(() => getComputedStyle(document.querySelector('.vfdm-device')).backgroundColor);
    expect(face, 'printing from the dark theme paints the light face').toBe(hexToRgb(LIGHT.get('--dev-face')));
});

// The face and key gradients each have two stops. Composite their
// translucent layers and the ink in sRGB before linearising for WCAG,
// as in contrast-sweep. The side words sit above the opaque dial circles
// on the device face and its sheen.
function contrast({ ink, background, gradient, opacity, size, weight, symbol }) {
    const parse = rgb => rgb.match(/[\d.]+/g).map(Number);
    const over = ([r, g, b, a = 1], bg, alpha = 1) =>
        [r, g, b].map((c, i) => c * a * alpha + bg[i] * (1 - a * alpha));
    const lum = rgb => {
        const [r, g, b] = rgb.map(c => {
            const s = c / 255;
            return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const base = parse(background).slice(0, 3);
    const stops = gradient.match(/rgba?\([^)]+\)/g);
    const floor = symbol || size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : 4.5;
    return (stops ? stops.map(stop => over(parse(stop), base)) : [base]).map(bg => {
        const fg = over(parse(ink), bg, opacity);
        const a = lum(fg), b = lum(bg);
        return { fg, bg, floor, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
    });
}

async function checkInk(page, selector, state) {
    if (state) await page.addStyleTag({ content: '.ahu-lls-word, .cw-fuse .tag { transition: none !important }' });
    // Read the settled card and cap, including the transition into :active.
    await page.evaluate(() => {
        for (const animation of document.getAnimations()) {
            try { animation.finish(); } catch (e) { animation.cancel(); }
        }
    });
    const samples = await page.locator(selector).evaluateAll((nodes, state) => nodes.map(el => {
        // The wiring simulator's controller is a .device with no .device-inner.
        const face = el.closest('.device-inner') || el.closest('.device');
        // Read transient status words synchronously, before the simulator
        // can repaint its live state.
        const device = el.closest('.ahu-lls, .cw-fuse');
        if (state) device.classList.add(state);
        const dial = el.closest('.rl-gauge');
        const cap = el.closest('.vfdm-key, .ahu-lls-btn, .ahu-lls-jumper, .cw-mode, .cw-bo-toggle, .cw-hand-key');
        const onDial = dial && !el.matches('.rl-gauge-side');
        const surface = getComputedStyle(onDial ? dial.querySelector('.rl-gauge-face') : cap || face);
        const matrix = dial && el.getScreenCTM();
        const scale = matrix ? Math.hypot(matrix.c, matrix.d) : 1;
        const cs = getComputedStyle(el);
        const tick = el.matches('.rl-gauge-ttick-minor');
        let opacity = 1;
        for (let n = el; n; n = n.parentElement) opacity *= Number(getComputedStyle(n).opacity);
        const sample = {
            ink: dial ? (tick ? cs.stroke : cs.fill) : cs.color,
            background: onDial ? surface.fill : surface.backgroundColor,
            gradient: surface.backgroundImage,
            opacity, size: parseFloat(cs.fontSize) * scale, weight: Number(cs.fontWeight),
            symbol: tick || el.matches('.glyph'),
        };
        if (state) device.classList.remove(state);
        return sample;
    }), state);
    expect(samples.length, selector).toBeGreaterThan(0);
    const hex = rgb => '#' + rgb.map(c => Math.round(c).toString(16).padStart(2, '0')).join('');
    for (const sample of samples) {
        for (const pair of contrast(sample)) {
            expect.soft(pair.ratio, `${selector} ${state || ''} ${hex(pair.fg)} on ${hex(pair.bg)}`).toBeGreaterThanOrEqual(pair.floor);
        }
    }
}

for (const theme of ['dark', 'light']) {
    const drive = '/simulators/vfd-mock.html';
    test(`device titles, lamps and output gauge in ${theme}`, async ({ page }) => {
        await load(page, theme, drive);
        await checkInk(page, '.vfdm-device .title');
        await checkInk(page, '.dev-leds > span');
        await page.goto('/simulators/pid-tuner.html');
        await checkInk(page, '.pid-eq-controller .gauge-label');
        await checkInk(page, '.pid-eq-controller .pct');
    });

    test(`device badges in ${theme}`, async ({ page }) => {
        await load(page, theme, drive);
        await checkInk(page, '.vfdm-device .badge');
        await page.goto('/simulators/pid-tuner.html');
        await checkInk(page, '.pid-eq-controller .badge');
    });

    test(`terminal captions and fuse states in ${theme}`, async ({ page }) => {
        await load(page, theme, '/simulators/controller-wiring.html');
        await checkInk(page, '.cw-group-label');
        await checkInk(page, '.cw-term:not(.cw-term--disabled) .cw-term-label');
        await checkInk(page, '.cw-mode, .cw-bo-toggle, .cw-hand-key');
        await checkInk(page, '.cw-fuse .tag');
        await checkInk(page, '.cw-fuse .tag', 'cw-fuse--blown');
    });

    test(`dial numerals, captions and ticks in ${theme}`, async ({ page }) => {
        await load(page, theme, '/simulators/refrigerant-loop.html');
        for (const side of ['low', 'high']) {
            const gauge = '.rl-gauge-' + side;
            await checkInk(page, gauge + ' :is(.rl-gauge-plabel, .rl-gauge-tlabel, .rl-gauge-val, .rl-gauge-val-unit, .rl-gauge-side)');
            await checkInk(page, gauge + ' .rl-gauge-ttick-minor');
        }
    });

    test(`low-limit stat words and keys in ${theme}`, async ({ page }) => {
        await load(page, theme, '/simulators/ddc-workbench.html');
        await checkInk(page, '.ahu-lls-word, .ahu-lls-btn, .ahu-lls-jumper');
        await checkInk(page, '.ahu-lls-word-stat', 'is-tripped');
        await checkInk(page, '.ahu-lls-word-jumper', 'is-defeated');
    });

    for (const pressed of [false, true]) {
        const action = pressed ? 'held' : 'at rest';
        async function checkKey(page, key, legend) {
            const selector = '#vfdm-key-' + key;
            if (pressed) {
                await page.locator(selector).hover();
                await page.mouse.down();
                await expect(page.locator(selector + ':active')).toBeVisible();
            }
            await checkInk(page, selector + ' ' + legend);
            if (pressed) await page.mouse.up();
        }

        test(`drive key symbols and RUN legend ${action} in ${theme}`, async ({ page }) => {
            await load(page, theme, drive);
            await checkKey(page, 'up', '.glyph');
            await checkKey(page, 'run', ':is(.glyph, .sub)');
            await checkKey(page, 'stop', '.glyph');
        });

        test(`drive key secondary legends ${action} in ${theme}`, async ({ page }) => {
            await load(page, theme, drive);
            for (const key of ['up', 'stop']) {
                await checkKey(page, key, '.sub');
            }
        });
    }
}
