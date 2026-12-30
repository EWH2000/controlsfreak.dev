'use strict';
const { test, expect } = require('@playwright/test');

// Text is measured with font hinting off. With hinting on, glyph advances
// are fitted to the pixel grid, so a monospace paragraph can wrap at a
// different word at 1.25 times than at 1 and a tall page comes out lines
// taller. These tests hold the layout's scaling, not the rasteriser's.
test.use({ launchOptions: { args: ['--font-render-hinting=none'] } });

const PSY = '/tools/psychrometric-chart.html';
const CONTROL = { width: 1524, height: 858 };
const WIDE = { width: 1905, height: 1072 };

async function openPage(page, path, zoomed) {
    await page.setViewportSize(zoomed ? WIDE : CONTROL);
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.currentCSSZoom)).toBe(zoomed ? 1.25 : 1);
}

test('Home, landing, quiz and plain pages ship the wide scale', async ({ page }) => {
    for (const url of ['/', '/tools/', '/practice/modbus-decoding.html', '/privacy.html']) {
        await openPage(page, url, true);
    }
});

test('Wide frame scales without sideways scrolling', async ({ page }) => {
    await openPage(page, PSY, true);
    const overflow = await page.evaluate(() => {
        const root = document.documentElement;
        return root.scrollWidth - Math.min(root.clientWidth, window.innerWidth);
    });
    expect(overflow).toBeLessThanOrEqual(0);
});

async function dragOutdoorAir(page, zoomed) {
    await openPage(page, PSY, zoomed);
    const canvas = page.locator('#psy-canvas');
    await canvas.scrollIntoViewIfNeeded();
    const field = page.locator('#oa-tdb');
    expect(Number(await field.inputValue())).toBe(92);

    // Start at the seeded OA node on drawPsychChart's standard axes.
    const start = await canvas.evaluate(c => {
        const state = Psychro.solveState('wb', 92, 76, pressFromAltitude(0));
        const base = Math.round(Math.max(10, Math.min(16, c.clientWidth / 52)));
        const w = c.clientWidth - 14 - 5 * base;
        const h = c.clientHeight - 16 - 3 * base;
        return {
            x: (14 + (state.tdb - 30) / (120 - 30) * w) / c.clientWidth,
            y: (16 + h - state.W / 0.025 * h) / c.clientHeight
        };
    });
    const box = await canvas.boundingBox();
    await page.mouse.move(box.x + start.x * box.width, box.y + start.y * box.height);
    await page.mouse.down();
    await page.mouse.move(box.x + 0.52 * box.width, box.y + 0.55 * box.height);
    await page.mouse.up();
    const value = await field.evaluate(el => el.valueAsNumber);
    expect.soft(value).not.toBe(92);
    return value;
}

test('Dragging outdoor air to the same chart position gives the same dry-bulb reading', async ({ page }) => {
    const control = await dragOutdoorAir(page, false);
    const zoomed = await dragOutdoorAir(page, true);
    expect(Math.abs(zoomed - control)).toBeLessThanOrEqual(0.1);
});

test('Canvas coordinates match native pointer offsets without zoom', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    // Record the local helper's result on the event only in this test's response.
    await page.route(PSY, async route => {
        const response = await route.fetch();
        const body = (await response.text()).replace('const point = canvasPoint(ev);',
            '$&\n            ev.chartPoint = point;');
        await route.fulfill({ response, body });
    });
    await page.goto(PSY);
    const samples = await page.locator('#psy-canvas').evaluate(c => {
        const rect = c.getBoundingClientRect();
        const points = [];
        c.addEventListener('pointermove', ev => {
            points.push({ point: ev.chartPoint, x: ev.offsetX, y: ev.offsetY });
        });
        for (const [x, y] of [[0.1, 0.1], [0.9, 0.1], [0.5, 0.5], [0.1, 0.9], [0.9, 0.9]]) {
            c.dispatchEvent(new PointerEvent('pointermove', {
                clientX: rect.left + x * rect.width, clientY: rect.top + y * rect.height
            }));
        }
        return points;
    });
    expect(samples).toHaveLength(5);
    for (const { point, x, y } of samples) {
        expect(point).toBeDefined();
        expect(Math.abs(point.x - x)).toBeLessThanOrEqual(0.01);
        expect(Math.abs(point.y - y)).toBeLessThanOrEqual(0.01);
    }
});

for (const zoomed of [false, true]) {
    const mode = zoomed ? 'zoomed' : 'control';
    for (const path of [PSY, '/education/pid-basics.html']) {
        test(`Chart backing widths match displayed pixels on ${path} (${mode})`, async ({ page }) => {
            await openPage(page, path, zoomed);
            const charts = await page.locator('canvas').evaluateAll(nodes => nodes.map(c => ({
                id: c.id, width: c.width, pixels: c.clientWidth * window.devicePixelRatio
            })));
            expect(charts).toHaveLength(path === PSY ? 1 : 3);
            for (const chart of charts) {
                const expected = chart.pixels * (zoomed ? 1.25 : 1);
                expect.soft(Math.abs(chart.width - expected), chart.id).toBeLessThanOrEqual(1);
            }
        });
    }

    test(`Thermistor lookup scrolls the matching row fully into view (${mode})`, async ({ page }) => {
        await openPage(page, '/tools/thermistor-calculator.html', zoomed);
        const box = page.locator('#th-rt-scroll');
        await box.evaluate(el => { el.scrollTop = 0; });
        await page.locator('#th-temp').fill('180');
        const row = box.locator('tr.th-rt-now');
        await expect(row.locator('td').first()).toHaveText('180');
        const bounds = await box.boundingBox();
        const header = await box.locator('thead th').first().boundingBox();
        const match = await row.boundingBox();
        expect(match.y).toBeGreaterThanOrEqual(Math.max(bounds.y, header.y + header.height));
        expect(match.y + match.height).toBeLessThanOrEqual(bounds.y + bounds.height);
    });
}

test('Zoomed glossary tip stays in the window and near its trigger', async ({ page }) => {
    await openPage(page, '/forced-air/', true);
    const trigger = page.locator('button[data-gloss]').first();
    await trigger.click();
    const tip = page.locator('#' + await trigger.getAttribute('aria-describedby'));
    await expect(tip).toBeVisible();
    const t = await trigger.boundingBox();
    const p = await tip.boundingBox();
    expect.soft(p.x).toBeGreaterThanOrEqual(0);
    expect.soft(p.y).toBeGreaterThanOrEqual(0);
    expect.soft(p.x + p.width).toBeLessThanOrEqual(WIDE.width);
    expect.soft(p.y + p.height).toBeLessThanOrEqual(WIDE.height);
    expect(p.x).toBeLessThan(t.x + t.width);
    expect(p.x + p.width).toBeGreaterThan(t.x);
    expect(Math.max(p.y - (t.y + t.height), t.y - (p.y + p.height))).toBeLessThanOrEqual(24);
});

const scaledSims = [
    'refrigerant-loop', 'staging-sequencer', 'pid-tuner', 'vfd-mock',
    'controller-wiring', 'hydronic-loop-builder', 'function-block-editor'
];
const workbenches = ['ddc-workbench', 'ddc-workbench-fcu'];
const workbenchAndFaultSims = [
    ...workbenches, 'ddc-workbench-ahu-mockup', 'find-a-fault'
];

async function openSim(page, name, viewport) {
    await page.setViewportSize(viewport);
    await page.goto('/simulators/' + name + '.html');
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => Promise.all(document.getAnimations()
        .filter(animation => animation.animationName === 'fadeUp')
        .map(animation => animation.finished)));
}

test('Simulator pages use the wide frame', async ({ page }) => {
    await page.setViewportSize(WIDE);
    for (const name of [...scaledSims, ...workbenchAndFaultSims]) {
        await page.goto('/simulators/' + name + '.html', { waitUntil: 'domcontentloaded' });
        const root = await page.locator('html').evaluate(el => ({
            enabled: el.hasAttribute('data-scale'), zoom: el.currentCSSZoom
        }));
        expect.soft(root, name).toEqual({ enabled: true, zoom: 1.25 });
    }
});

async function simLayout(page, name, viewport) {
    await openSim(page, name, viewport);
    return readLayout(page);
}

// The one part of a layout that cannot scale: a border is drawn in whole
// device px, so a 1px one is still one device px at 1.25, and takes a fifth
// of a layout px off everything around and below it. How many hairlines a
// box holds is the page's design and not its scaling, so while the boxes are
// read each border across the page is given as padding of the same width,
// which does scale. That leaves the layout as it was, but for a table whose
// cells share their borders, which shifts a little, alike at both sizes.
async function swapHairlines(page, swap) {
    await page.evaluate(swap => {
        if (!swap) {
            for (const [el, style] of window.hairlineStyles) {
                if (style === null) el.removeAttribute('style'); else el.setAttribute('style', style);
            }
            return;
        }
        const found = [...document.body.querySelectorAll('*')].filter(el => el instanceof HTMLElement).map(el => {
            const css = getComputedStyle(el);
            // Read back under the zoom a 1px border is 0.8: take the px it was written as.
            const sides = ['Top', 'Bottom'].map(side => [side, Math.ceil(parseFloat(css['border' + side + 'Width'])), parseFloat(css['padding' + side])]);
            return { el, sides: sides.filter(([, border]) => border) };
        }).filter(({ sides }) => sides.length);
        window.hairlineStyles = found.map(({ el }) => [el, el.getAttribute('style')]);
        for (const { el, sides } of found) {
            for (const [side, border, padding] of sides) {
                el.style.setProperty('border-' + side.toLowerCase() + '-width', '0', 'important');
                el.style.setProperty('padding-' + side.toLowerCase(), padding + border + 'px', 'important');
            }
        }
    }, swap);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function readLayout(page) {
    await swapHairlines(page, true);
    const layout = await page.evaluate(() => {
        const root = document.documentElement;
        const frame = ['#wk-top', '#wk-side', '#wk-view', '#wk-status', 'main'];
        const elements = [
            ...frame.map(sel => document.querySelector(sel)),
            ...document.querySelectorAll('main > *, main > * > *, main svg, main canvas, ' +
                '#nfi-game, .nfi-pane, #tab-unit, .ahu-console, .ahu-controls, .ahu-controls-lead, .ahu-controls-rest, ' +
                '.fcu-controls, .fbe-workspace, .fbe-canvas')
        ];
        const boxes = elements.filter(el => !el.closest('.fbe-canvas-inner')).map(el => {
            const { left, top, width, height } = el.getBoundingClientRect();
            return { key: el.id || el.classList[0] || el.tagName, left, top, width, height };
        });

        // A scrollable drawing surface can extend beyond its canvas. Check the
        // part that can actually reach the right edge of the window.
        const overflow = [];
        for (const el of document.querySelectorAll('main, main *')) {
            const r = el.getBoundingClientRect();
            if (!r.width || r.right <= innerWidth) continue;
            let right = r.right;
            for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
                if (getComputedStyle(p).overflowX !== 'visible') {
                    right = Math.min(right, p.getBoundingClientRect().right);
                }
            }
            if (right > innerWidth) overflow.push(el.id || el.tagName);
        }
        return { boxes, overflow, scroll: root.scrollWidth - Math.min(root.clientWidth, innerWidth) };
    });
    await swapHairlines(page, false);
    expect.soft(layout.scroll).toBeLessThanOrEqual(0);
    expect.soft(layout.overflow).toEqual([]);
    return layout.boxes;
}

function compareLayout(control, wide) {
    expect(wide.map(box => box.key)).toEqual(control.map(box => box.key));
    control.forEach((box, i) => {
        for (const prop of ['left', 'width', 'top', 'height']) {
            // With the hairlines swapped out (swapHairlines), what is left down the page
            // is rounding, in the lines of text and the browser's own form
            // controls. It does not grow with a box's size or its offset, so
            // the allowance does not either: a viewport unit, a length or a
            // breakpoint left unconverted has to stay inside three px.
            // Keep short boxes on the tighter horizontal tolerance.
            const short = prop === 'height' && box.height <= 12;
            const limit = prop === 'left' || prop === 'width' || short ? 1.5 : 3;
            expect.soft(Math.abs(wide[i][prop] / 1.25 - box[prop]), box.key + ' ' + prop).toBeLessThanOrEqual(limit);
        }
    });
}

for (const name of scaledSims) {
    test(`Simulator layout scales proportionally on ${name}`, async ({ page }) => {
        const control = await simLayout(page, name, CONTROL);
        const wide = await simLayout(page, name, WIDE);
        compareLayout(control, wide);
    });
}

// The visible path and its wider hit target must both end on the same pin dots.
// `fan` is for the wiring simulator, which sets the wires landed on one
// terminal side by side on it: the px (unzoomed) between two of them, and the
// width a wider fan is squeezed into. Each end is then held to its own place.
async function checkConnections(plane, pathSelector, pinSelector, wireCount, fan) {
    const paths = await plane.evaluate((el, { pathSelector, pinSelector }) => {
        const pins = [...el.querySelectorAll(pinSelector)].filter(pin => pin.getClientRects().length)
            .map(pin => pin.getBoundingClientRect());
        const [visible, hit] = pathSelector.split(', ');
        const paths = [...el.querySelectorAll(pathSelector)];
        return paths.map((path, i) => {
            if (!path.matches(i % 2 ? visible : hit)) throw new Error('Expected a hit path followed by its visible wire');
            const matrix = path.getScreenCTM();
            return [0, path.getTotalLength()].map(length => {
                const pt = path.getPointAtLength(length).matrixTransform(matrix);
                const off = pins.map(pin => ({
                    x: pt.x - pin.left - pin.width / 2, y: pt.y - pin.top - pin.height / 2
                }));
                const distances = off.map(({ x, y }) => {
                    const dx = Math.abs(x);
                    const dy = Math.abs(y);
                    // The loop's control ports are inset by the component border on both axes.
                    return pinSelector === '.hlb-port' ? Math.max(dx, dy) : Math.hypot(dx, dy);
                });
                const gap = Math.min(...distances);
                const pin = distances.indexOf(gap);
                return { gap, pin, off: off[pin] };
            });
        });
    }, { pathSelector, pinSelector });
    // All three editors append the hit path immediately before its visible twin.
    expect(paths).toHaveLength(wireCount * 2);
    for (let i = 0; i < paths.length; i += 2) {
        expect.soft(paths[i].map(end => end.pin)).toEqual(paths[i + 1].map(end => end.pin));
    }
    let gaps = paths.flat().map(end => end.gap);
    if (fan) {
        const zoom = await plane.evaluate(el => el.currentCSSZoom);
        gaps = [0, 1].flatMap(kind => {
            const ends = paths.filter((path, i) => i % 2 === kind).flat();
            return [...new Set(ends.map(end => end.pin))].flatMap(pin => {
                const here = ends.filter(end => end.pin === pin).sort((a, b) => a.off.x - b.off.x);
                const step = Math.min(fan.step, fan.widest / Math.max(1, here.length - 1)) * zoom;
                return here.map((end, i) => Math.hypot(end.off.x - (i - (here.length - 1) / 2) * step, end.off.y));
            });
        });
    }
    expect(gaps).toHaveLength(wireCount * 2 * 2);
    expect.soft(Math.max(...gaps), pathSelector).toBeLessThanOrEqual(1.5);
}

// Both editors follow continuous pointer deltas. Start on the title bar
// using integral window coordinates to avoid fractional event rounding.
async function dragBox(page, box, handle, dx, dy, tolerance, otherView) {
    const head = box.locator(handle);
    await head.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
    const before = await box.boundingBox();
    const otherBefore = otherView && await otherView.boundingBox();
    const r = await head.boundingBox();
    const x = Math.round(r.x + r.width / 2);
    const y = Math.round(r.y + r.height / 2);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 5 });
    await page.mouse.up();
    const after = await box.boundingBox();
    expect(after.x).not.toBe(before.x);
    expect(after.y).not.toBe(before.y);
    expect.soft(Math.abs(after.x - before.x - dx)).toBeLessThanOrEqual(tolerance);
    expect.soft(Math.abs(after.y - before.y - dy)).toBeLessThanOrEqual(tolerance);
    if (otherView) {
        const otherAfter = await otherView.boundingBox();
        expect(otherAfter.y).not.toBe(otherBefore.y);
        expect.soft(Math.abs(otherAfter.y - otherBefore.y - dy)).toBeLessThanOrEqual(tolerance);
    }
}

// A wiring card slides along its DIN rail: a drag of dx, dy moves it dx along
// the rail and leaves it on the rail's line.
async function dragCard(page, card, dx, dy, tolerance) {
    const head = card.locator('.cw-dev-head');
    await head.evaluate(el => el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
    const before = await card.boundingBox();
    const r = await head.boundingBox();
    const x = Math.round(r.x + r.width / 2);
    const y = Math.round(r.y + r.height / 2);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 5 });
    await page.mouse.up();
    const after = await card.boundingBox();
    expect.soft(Math.abs(after.x - before.x - dx), 'along the rail').toBeLessThanOrEqual(tolerance);
    expect.soft(after.y, 'across the rail').toBe(before.y);
}

async function checkFullscreenPlane(plane, layer, retainedHeight = 0) {
    const bounds = await plane.evaluate((el, layer) => {
        const r = el.getBoundingClientRect();
        const canvas = el.parentElement.getBoundingClientRect();
        const svg = el.querySelector(layer).getBoundingClientRect();
        const workspace = el.closest('.fbe-workspace, .hlb-workspace');
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        const reserve = workspace.matches('.fbe-workspace') ? 23 : 22;
        const z = workspace.currentCSSZoom;
        const expected = Math.max(30 * rem, innerHeight / z - reserve * rem);
        return {
            workspaceError: workspace.getBoundingClientRect().height / z - expected,
            edges: [r.left - canvas.left, r.top - canvas.top, canvas.right - r.right, canvas.bottom - r.bottom],
            width: svg.width - r.width, height: svg.height, planeHeight: r.height
        };
    }, layer);
    for (const edge of bounds.edges) expect.soft(Math.abs(edge)).toBeLessThanOrEqual(1);
    expect.soft(Math.abs(bounds.width)).toBeLessThanOrEqual(1);
    const expectedHeight = Math.max(bounds.planeHeight, retainedHeight);
    expect.soft(Math.abs(bounds.height - expectedHeight)).toBeLessThanOrEqual(1);
    expect.soft(Math.abs(bounds.workspaceError)).toBeLessThanOrEqual(1);
}

async function toggleFullscreen(page, on) {
    const button = page.locator('.tool-card-fullscreen-btn');
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', String(on));
}

for (const [mode, viewport, zoom] of [['control', CONTROL, 1], ['zoomed', WIDE, 1.25]]) {
    for (const [name, selector] of [
        ['refrigerant-loop', '#rl-plot'], ['staging-sequencer', '#stg-canvas'],
        ['pid-tuner', '#pid-canvas, #pid-day-canvas']
    ]) {
        test(`Simulator canvas backing widths on ${name} (${mode})`, async ({ page }) => {
            await openSim(page, name, viewport);
            if (name === 'pid-tuner') {
                await page.locator('#pid-settings > summary').click();
                await page.selectOption('#pid-day-select', '20');
                await page.locator('#pid-day').scrollIntoViewIfNeeded();
            }
            const charts = page.locator(selector);
            await expect(charts).toHaveCount(name === 'pid-tuner' ? 2 : 1);
            for (const chart of await charts.all()) {
                await expect(chart).toBeVisible();
                await expect.poll(() => chart.evaluate((c, zoom) =>
                    Math.abs(c.width - c.clientWidth * devicePixelRatio * zoom), zoom)
                ).toBeLessThanOrEqual(1);
            }
        });
    }

    test(`Simulator controller wires follow a dragged device (${mode})`, async ({ page }) => {
        await openSim(page, 'controller-wiring', viewport);
        await page.selectOption('#cw-panel', 'ahu');
        const plane = page.locator('#cw-inner');
        const wires = () => checkConnections(plane, '.cw-wire, .cw-wire-hit', '.cw-pin-dot', 11,
            { step: 6, widest: 12 });
        await wires();
        await dragCard(page, plane.locator('.cw-dev').first(), 60, 40, 1.5);
        await wires();
    });

    test(`Simulator editor preserves the unscaled plane and pin alignment (${mode})`, async ({ page }) => {
        await openSim(page, 'function-block-editor', viewport);
        await page.locator('#fbe-examples [data-example="freeze"]').click();
        const plane = page.locator('#fbe-inner');
        const wires = () => checkConnections(plane, '.fbe-wire, .fbe-wire-hit', '.fbe-pin-dot', 5);
        const start = await plane.boundingBox();
        expect.soft(await plane.evaluate(el => el.currentCSSZoom)).toBe(1);
        await wires();
        await dragBox(page, plane.locator('.fbe-block[data-id="fz"]'), '.fbe-block-head', 40, 60, 1);
        await wires();
        await toggleFullscreen(page, true);
        await checkFullscreenPlane(plane, '.fbe-wire-layer', start.height);
        await wires();
        await toggleFullscreen(page, false);
        const end = await plane.boundingBox();
        expect.soft(end.width).toBeGreaterThanOrEqual(start.width);
        expect.soft(end.height).toBeGreaterThanOrEqual(start.height);
        await wires();
    });
}

async function loopPlanes(page, viewport) {
    await openSim(page, 'hydronic-loop-builder', viewport);
    await page.locator('#hlb-examples [data-example="single"]').click();
    const north = page.locator('#hlb-inner-n');
    const east = page.locator('#hlb-inner-e');
    const pipes = plane => checkConnections(plane, '.hlb-pipe, .hlb-pipe-hit', '.hlb-port', 4);
    await pipes(north);
    await pipes(east);
    const pump = north.locator('.hlb-comp:has(#hlb-body-n-p1)');
    const eastPump = east.locator('.hlb-comp:has(#hlb-body-e-p1)');
    await dragBox(page, pump, '.hlb-comp-head', 60, -80, 1, eastPump);
    await pipes(north);
    await pipes(east);

    const sizes = () => page.locator('.hlb-canvas-inner').evaluateAll(nodes => nodes.flatMap(el => {
        const r = el.getBoundingClientRect();
        return [r.width / el.currentCSSZoom, r.height / el.currentCSSZoom];
    }));
    const initial = await sizes();
    const originalHeight = (await east.boundingBox()).height;
    const maximize = page.locator('#hlb-max-n');
    await maximize.click();
    await expect(east).toBeHidden();
    await pipes(north);
    await toggleFullscreen(page, true);
    await checkFullscreenPlane(north, '.hlb-pipe-layer');
    await pipes(north);
    await maximize.click();
    await expect(east).toBeVisible();
    for (const plane of [north, east]) {
        // On split restore north is measured while east still has its initial height.
        await checkFullscreenPlane(plane, '.hlb-pipe-layer', plane === north ? originalHeight : 0);
        await pipes(plane);
    }
    await toggleFullscreen(page, false);
    await pipes(north);
    await pipes(east);
    const restored = await sizes();
    expect(restored).toHaveLength(initial.length);
    initial.forEach((size, i) => expect.soft(Math.abs(restored[i] - size)).toBeLessThanOrEqual(1));
    return restored;
}

test('Simulator loop views share elevation and restore their plane sizes', async ({ page }) => {
    const control = await loopPlanes(page, CONTROL);
    const wide = await loopPlanes(page, WIDE);
    expect(control).toHaveLength(4);
    expect(wide).toHaveLength(4);
    control.forEach((size, i) => expect.soft(Math.abs(wide[i] - size)).toBeLessThanOrEqual(1));
});

const sizePairs = [
    ['wide', CONTROL, WIDE],
    ['wider', { width: 1920, height: 1080 }, { width: 2400, height: 1350 }]
];

async function openAtScale(page, name, viewport, zoom) {
    // The larger control would itself zoom. Use the unscaled fallback
    // before the page scripts take any measurements.
    if (zoom === 1 && viewport.width > CONTROL.width) {
        await page.route('/simulators/' + name + '.html', async route => {
            const response = await route.fetch();
            const body = (await response.text()).replace('<html lang="en" data-scale', '<html lang="en"');
            await route.fulfill({ response, body });
        }, { times: 1 });
    }
    await openSim(page, name, viewport);
    expect(await page.locator('html').evaluate(el => el.currentCSSZoom)).toBe(zoom);
}

async function openWiresheet(page) {
    await expect(page.locator('#tab-unit')).toBeVisible();
    await page.locator('[data-tab="wiresheet"]').click();
    await expect(page.locator('#ddcw-fbe-inner .fbe-block').first()).toBeVisible();
}

async function pickController(page) {
    await expect(page.locator('#nfi-level-1')).toHaveAttribute('aria-pressed', 'true');
    const device = page.locator('#nfi-dev-111');
    await expect(device).toHaveAttribute('aria-pressed', 'false');
    await device.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const r = await device.boundingBox();
    await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
    await expect(device).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#nfi-act')).toHaveText('Stop at 111');
    await expect(page.locator('#nfi-readout b')).toContainText('111');
}

async function layouts(page, name, viewport, zoom, treeOpen) {
    await openAtScale(page, name, viewport, zoom);
    const states = {};
    async function capture(state) {
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
        states[state] = await readLayout(page);
    }
    if (name === 'find-a-fault') {
        const fold = page.locator('#wk-pane-fold');
        await expect(fold).toHaveAttribute('aria-expanded', 'false');
        if (treeOpen) {
            await fold.click();
            await expect(fold).toHaveAttribute('aria-expanded', 'true');
            await expect(page.locator('#wk-side #wk-nav')).toBeVisible();
        }
        // The desktop navigator shows All floors beside the opening call.
        await expect(page.locator('#nfi-ov-frame #nfi-view-all')).toBeVisible();
        await expect(page.locator('#nfi-devs-f1')).toBeVisible();
        await capture('opening');
        await pickController(page);
        await page.locator('#nfi-act').click();
        await expect(page.locator('#nfi-result')).toHaveText(/^Found it\./);
        await capture('stop');
        await page.locator('#nfi-level-4').click();
        await expect(page.locator('#nfi-view-depot')).toBeVisible();
        await capture('depot');
    } else if (workbenches.includes(name)) {
        await expect(page.locator('#tab-unit')).toBeVisible();
        await capture('unit');
        await openWiresheet(page);
        await capture('wiresheet');
    } else {
        await capture('mockup');
    }
    return states;
}

async function planFonts(page) {
    return page.locator('#nfi-lvl-svg').evaluate(svg => ['id', 'lbl', 'tag'].map(cls =>
        parseFloat(getComputedStyle(svg.querySelector('.nfi-t-' + cls)).fontSize)));
}

function compareFonts(control, actual) {
    control.forEach((size, i) => expect.soft(Math.abs(actual[i] / size - 1)).toBeLessThanOrEqual(0.02));
}

for (const [size, control, wide] of sizePairs) {
    for (const name of workbenchAndFaultSims) {
        const trees = name === 'find-a-fault' && control === CONTROL ? [false, true] : [false];
        for (const treeOpen of trees) {
            test(`Layout on ${name} (${size}${treeOpen ? ', open tree' : ''})`, async ({ page, context }) => {
                const before = await layouts(page, name, control, 1, treeOpen);
                // Keep the tree preference and workbench sessions independent.
                const after = await layouts(await context.newPage(), name, wide, 1.25, treeOpen);
                for (const state of Object.keys(before)) {
                    await test.step(state, () => compareLayout(before[state], after[state]));
                }
            });
        }
    }

    test(`Find a Fault plan type scales with the frame (${size})`, async ({ page }) => {
        await openAtScale(page, 'find-a-fault', control, 1);
        const fonts = await planFonts(page);
        await openAtScale(page, 'find-a-fault', wide, 1.25);
        compareFonts(fonts, await planFonts(page));
    });

    test(`Find a Fault registers the controller under the pointer (${size})`, async ({ page }) => {
        await openAtScale(page, 'find-a-fault', control, 1);
        await pickController(page);
        const result = await page.locator('#nfi-readout').innerText();
        await openAtScale(page, 'find-a-fault', wide, 1.25);
        await pickController(page);
        await expect(page.locator('#nfi-readout')).toHaveText(result);
    });

    for (const name of workbenches) {
        for (const [mode, viewport, zoom] of [['control', control, 1], ['zoomed', wide, 1.25]]) {
            test(`Wiresheet drag and fullscreen on ${name} (${size}, ${mode})`, async ({ page }) => {
                await openAtScale(page, name, viewport, zoom);
                await openWiresheet(page);
                const plane = page.locator('#ddcw-fbe-inner');
                const count = name === 'ddc-workbench' ? 56 : 27;
                const wires = () => checkConnections(plane, '.fbe-wire, .fbe-wire-hit', '.fbe-pin-dot', count);
                const start = await plane.boundingBox();
                expect(await plane.evaluate(el => el.currentCSSZoom)).toBe(1);
                await wires();
                await dragBox(page, plane.locator('[data-id="space-temp"].fbe-block'), '.fbe-block-head', 40, 60, 1);
                await wires();
                await toggleFullscreen(page, true);
                const edges = await plane.evaluate(el => {
                    const r = el.getBoundingClientRect();
                    const canvas = el.parentElement.getBoundingClientRect();
                    return [r.left - canvas.left, r.top - canvas.top, canvas.right - r.right, canvas.bottom - r.bottom];
                });
                for (const edge of edges) expect.soft(Math.abs(edge)).toBeLessThanOrEqual(1);
                await wires();
                await toggleFullscreen(page, false);
                const end = await plane.boundingBox();
                expect.soft(end.width).toBeGreaterThanOrEqual(start.width);
                expect.soft(end.height).toBeGreaterThanOrEqual(start.height);
                await wires();
            });
        }
    }
}

test('Find a Fault retains fitted type through a zoom-only resize', async ({ page }) => {
    await openAtScale(page, 'find-a-fault', WIDE, 1.25);
    const fonts = await planFonts(page);
    for (const viewport of [CONTROL, { width: 1700, height: 957 }, WIDE]) {
        await page.setViewportSize(viewport);
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const expected = Math.min(1.25, viewport.width / CONTROL.width);
        expect(await page.locator('html').evaluate(el => el.currentCSSZoom)).toBeCloseTo(expected);
        compareFonts(fonts, await planFonts(page));
    }
});

for (const name of workbenches) {
    test(`Fullscreen unit verdict and last control are reachable on ${name}`, async ({ page }) => {
        await openAtScale(page, name, WIDE, 1.25);
        await toggleFullscreen(page, true);
        const pane = page.locator('.tool-card.is-fullscreen #tab-unit');
        // The control drawn lowest: fullscreen does not draw them all in the document's order.
        const controls = pane.locator(':is(.ahu-controls, .fcu-controls) :is(button, input, select)');
        const last = controls.nth(await controls.evaluateAll((els) => {
            const bottoms = els.map((el) => el.getBoundingClientRect().bottom);
            return bottoms.indexOf(Math.max(...bottoms));
        }));
        for (const target of [pane.locator('.status-pill'), last]) {
            await expect(target).toBeVisible();
            await target.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
            await expect(target).toBeInViewport({ ratio: 1 });
        }
    });
}
