// The dividers between two of a lesson's panes that share a side column
// (frame-dock.njk writes them; lessons.css, THE DIVIDERS, draws them and
// sizes the panes from the split; scripts/frame-lesson.js wires them).
//
//   #wk-sash-side   the line between the tree (#wk-tree) and the lesson's
//                   pane (#wk-dock), in the left column
//   #wk-sash-dock   the line between the outline (#wk-outline) and the
//                   Related pane (.wk-dock-rel), with the pane docked on
//                   the right
//
// The line itself is the lower pane's top edge. Every length below is in
// window px, as a pointer moves; at the wide-screen scale (frame.css, WIDE
// SCREENS) the page's own px are the zoom times smaller, and the line must
// still follow the pointer.
//
// What this holds:
//   1. under the tree at 1366 x 768, a drag of N px moves the line N px:
//      the tree's box changes by N px and the pane's by -N px; no text is
//      selected
//   2. neither pane goes under its floor, by drag or by Home / End: 96 px
//      (page px) for the tree; for the lesson pane under it, its head,
//      reading bar and links plus 96 px for its outline and its top
//      border, so its links stay in the column, above the status strip
//   3. ArrowUp / ArrowDown move the line 16 px; Enter, and a double-click,
//      put the default split back and clear the stored value; a plain
//      click changes nothing
//   4. a split survives a reload and carries to another lesson, and the
//      before-paint script in head.njk restores it on its own
//   5. the line follows the pointer docked on the right at 1920 x 1080
//      (zoom 1.25) and under the tree at 1728 x 972 (zoom about 1.13); in
//      a short window on the right, where the default layout leaves the
//      Related pane under its floor, aria-valuenow is within -min..-max
//      before any press and a drag has no dead zone; from a start like
//      that, on either divider, ArrowDown, End and a drag down leave the
//      line where it is, and ArrowUp and a drag up move it up
//   6. aria-valuenow (and -min, -max) follow the split
//   7. no divider is drawn on a phone, on a tool page, with the pane folded,
//      with the tree folded to its rail (under the tree), in print or on a
//      touch screen; on a touch screen a stored split is ignored, and a
//      split never reaches a folded pane
//   8. with no split set, the panes' boxes are the ones the frame drew
//      before the dividers existed (recorded at that commit, below)
//
// Two things the drags here are shaped to catch. They move in eight steps
// of up to about 75 px, so the line carries a link (a tree row, an outline
// row, the "Next lesson" link) under the point where the press began: the
// browser looks there again once the line has moved, and unless the
// divider refuses every other drag while its own is under way, it starts
// dragging that link and cancels the pointer, and the line stops after the
// first step (2, 5a). And they run under reduced motion, where the
// site's sheet gives every property a 0.01 ms transition: a pane's size
// must not transition, or the panes are read (and painted) at their old
// share for a moment (3a), and on the right the drag lost its pointer (5a).
'use strict';

const { test, expect } = require('@playwright/test');

const LESSON = '/education/analog-sensing.html';
const OTHER = '/education/duct-static-control.html';
const LAPTOP = { width: 1366, height: 768 };
const MID = { width: 1728, height: 972 };
const WIDE = { width: 1920, height: 1080 };
const SHORT_WIDE = { width: 1920, height: 600 };
const PHONE = { width: 390, height: 844 };
const FLOOR = 96;   // page px

const SIDE = { sash: '#wk-sash-side', upper: '#wk-tree', lower: '#wk-dock', key: 'cf_split_side', attr: 'data-split-side', prop: '--split-side' };
const DOCK = { sash: '#wk-sash-dock', upper: '#wk-outline', lower: '#wk-dock-body > .wk-dock-rel', key: 'cf_split_dock', attr: 'data-split-dock', prop: '--split-dock' };

test.use({ reducedMotion: 'reduce' });

async function open(page, path, view) {
    await page.setViewportSize(view);
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
}

// A divider's own computed display. On a phone and in print the frame
// already hides the whole side column (display: none on both, frame.css),
// so "hidden" alone would pass with the divider's own rule gone;
// this asks the divider's rule itself.
function ownDisplay(page, selector) {
    return page.locator(selector).evaluate((el) => getComputedStyle(el).display);
}

// The two panes' heights and the line between them, in window px.
function panes(page, place) {
    return page.evaluate(({ upper, lower }) => {
        const u = document.querySelector(upper).getBoundingClientRect();
        const l = document.querySelector(lower).getBoundingClientRect();
        return { upper: u.height, lower: l.height, line: l.top, zoom: document.documentElement.currentCSSZoom || 1 };
    }, place);
}

// The divider's middle, in window px.
function middle(page, place) {
    return page.locator(place.sash).evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
}

// Press on the divider, move to y (window px) in steps, let go.
async function dragTo(page, place, y) {
    const at = await middle(page, place);
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.move(at.x, y, { steps: 8 });
    await page.mouse.up();
}
async function dragBy(page, place, dy) {
    const at = await middle(page, place);
    await dragTo(page, place, at.y + dy);
}

const stored = (page, place) => page.evaluate((key) => sessionStorage.getItem(key), place.key);
const splitOf = (page, place) => page.evaluate(({ attr, prop }) => {
    const root = document.documentElement;
    return root.hasAttribute(attr) ? parseFloat(root.style.getPropertyValue(prop)) : null;
}, place);
const aria = (page, place) => page.locator(place.sash).evaluate((el) => ({
    now: Number(el.getAttribute('aria-valuenow')),
    min: Number(el.getAttribute('aria-valuemin')),
    max: Number(el.getAttribute('aria-valuemax')),
}));

function near(actual, expected, within, what) {
    expect(Math.abs(actual - expected), `${what}: ${actual} against ${expected}`).toBeLessThanOrEqual(within);
}

test('1. Under the tree at 1366 x 768, a drag of N px moves the line N px, and selects no text', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await open(page, LESSON, LAPTOP);
    await expect(page.locator(SIDE.sash)).toBeVisible();
    for (const dy of [-120, 70, 140]) {
        const before = await panes(page, SIDE);
        await dragBy(page, SIDE, dy);
        const after = await panes(page, SIDE);
        near(after.line - before.line, dy, 2, `the line after a drag of ${dy} px`);
        near(after.upper - before.upper, dy, 2, `the tree after a drag of ${dy} px`);
        near(after.lower - before.lower, -dy, 2, `the pane after a drag of ${dy} px`);
        expect(await page.evaluate(() => String(window.getSelection())), `text selected by a drag of ${dy} px`).toBe('');
    }
    expect(await stored(page, SIDE), 'the split is kept for the tab').not.toBeNull();
    expect(errors).toEqual([]);
});

// The lesson pane's floor under the tree, in window px: its head, reading
// bar and links, which do not shrink, plus FLOOR page px for its outline
// and its top border.
function paneFloor(page) {
    return page.evaluate((floor) => {
        const z = document.documentElement.currentCSSZoom || 1;
        return ['#wk-dock > .wk-pane-head', '#wk-dock-body > .wk-read', '#wk-dock-body > .wk-dock-links']
            .reduce((sum, sel) => { const el = document.querySelector(sel); return sum + (el ? el.getBoundingClientRect().height : 0); }, floor * z);
    }, FLOOR);
}

// The lesson pane's links block ends at or above the status strip, inside
// the side column.
async function expectLinksInColumn(page, what) {
    const b = await page.evaluate(() => {
        const box = (s) => document.querySelector(s).getBoundingClientRect();
        const links = box('#wk-dock-body > .wk-dock-links');
        const side = box('.wk-side');
        return { top: links.top, bottom: links.bottom, status: box('#wk-status').top, sideTop: side.top, sideBottom: side.bottom };
    });
    expect(b.bottom, `${what}: the links' bottom (${b.bottom}) against the status strip's top (${b.status})`).toBeLessThanOrEqual(b.status + 0.5);
    expect(b.bottom, `${what}: the links' bottom (${b.bottom}) against the column's (${b.sideBottom})`).toBeLessThanOrEqual(b.sideBottom + 0.5);
    expect(b.top, `${what}: the links' top (${b.top}) against the column's (${b.sideTop})`).toBeGreaterThanOrEqual(b.sideTop - 0.5);
}

test('2. Neither pane goes under its floor, by drag or by Home and End', async ({ page }) => {
    await open(page, LESSON, LAPTOP);
    const sash = page.locator(SIDE.sash);
    const floor = await paneFloor(page);
    await dragTo(page, SIDE, 2);
    near((await panes(page, SIDE)).upper, FLOOR, 0.5, 'the tree, dragged to the top');
    await dragTo(page, SIDE, LAPTOP.height - 2);
    near((await panes(page, SIDE)).lower, floor, 0.5, 'the pane, dragged to the bottom');
    await expectLinksInColumn(page, 'the pane, dragged to the bottom');
    await sash.focus();
    await page.keyboard.press('Home');
    near((await panes(page, SIDE)).upper, FLOOR, 0.5, 'the tree after Home');
    await page.keyboard.press('ArrowUp');
    near((await panes(page, SIDE)).upper, FLOOR, 0.5, 'the tree after Home and ArrowUp');
    await page.keyboard.press('End');
    near((await panes(page, SIDE)).lower, floor, 0.5, 'the pane after End');
    await expectLinksInColumn(page, 'the pane after End');
    await page.keyboard.press('ArrowDown');
    near((await panes(page, SIDE)).lower, floor, 0.5, 'the pane after End and ArrowDown');
});

test('3a. ArrowUp and ArrowDown move the line 16 px', async ({ page }) => {
    await open(page, LESSON, LAPTOP);
    const start = await panes(page, SIDE);
    await page.locator(SIDE.sash).focus();
    await page.keyboard.press('ArrowUp');
    near((await panes(page, SIDE)).line, start.line - 16, 1, 'the line after ArrowUp');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    near((await panes(page, SIDE)).line, start.line + 16, 1, 'the line after ArrowUp and two ArrowDown');
    expect(await stored(page, SIDE), 'a key press is kept for the tab').not.toBeNull();
});

test('3b. Enter puts the default split back and clears the stored value', async ({ page }) => {
    await open(page, LESSON, LAPTOP);
    const start = await panes(page, SIDE);
    await dragBy(page, SIDE, -100);
    expect(await stored(page, SIDE)).not.toBeNull();
    await page.locator(SIDE.sash).focus();
    await page.keyboard.press('Enter');
    near((await panes(page, SIDE)).line, start.line, 0.5, 'the line after Enter');
    expect(await splitOf(page, SIDE), 'no split on <html>').toBeNull();
    expect(await stored(page, SIDE), 'nothing stored').toBeNull();
});

test('3c. A double-click puts the default split back and clears the stored value', async ({ page }) => {
    await open(page, LESSON, LAPTOP);
    const start = await panes(page, SIDE);
    await dragBy(page, SIDE, 90);
    expect(await stored(page, SIDE)).not.toBeNull();
    await page.locator(SIDE.sash).dblclick();
    near((await panes(page, SIDE)).line, start.line, 0.5, 'the line after a double-click');
    expect(await splitOf(page, SIDE), 'no split on <html>').toBeNull();
    expect(await stored(page, SIDE), 'nothing stored').toBeNull();
});

test('3d. A plain click without movement changes nothing, and draws no keyboard focus mark', async ({ page }) => {
    await open(page, LESSON, LAPTOP);
    const start = await panes(page, SIDE);
    await page.locator(SIDE.sash).click();
    near((await panes(page, SIDE)).line, start.line, 0, 'the line after a click');
    expect(await splitOf(page, SIDE), 'no split on <html>').toBeNull();
    expect(await stored(page, SIDE), 'nothing stored').toBeNull();
    expect(await page.evaluate(() => document.activeElement.id)).toBe('wk-sash-side');
    expect(await page.locator(SIDE.sash).evaluate((el) => el.matches(':focus-visible')), 'a focus mark after a mouse press').toBe(false);
});

test('4. A split survives a reload and carries to another lesson; head.njk alone restores it', async ({ page }) => {
    await open(page, LESSON, LAPTOP);
    await dragBy(page, SIDE, -110);
    const set = await panes(page, SIDE);
    await page.reload();
    await page.evaluate(() => document.fonts.ready);
    near((await panes(page, SIDE)).line, set.line, 1, 'the line after a reload');
    await open(page, OTHER, LAPTOP);
    near((await panes(page, SIDE)).line, set.line, 1, 'the line on another lesson');
    // The before-paint script alone: the page's own script is held back.
    await page.route('**/scripts/frame-lesson.js*', (route) => route.abort());
    await open(page, LESSON, LAPTOP);
    expect(await page.locator('html').getAttribute(SIDE.attr), 'html[data-split-side] before any page script').toBe('');
    near((await panes(page, SIDE)).line, set.line, 1, 'the line with frame-lesson.js held back');
    await expect(page.locator(SIDE.sash), 'an unwired divider stays hidden').toBeHidden();
});

test('5a. Docked on the right at 1920 x 1080 (zoom 1.25), the line follows the pointer', async ({ page }) => {
    await open(page, LESSON, WIDE);
    await expect(page.locator('html')).toHaveAttribute('data-dockside', 'right');
    expect((await panes(page, DOCK)).zoom).toBe(1.25);
    await expect(page.locator(SIDE.sash)).toBeHidden();
    await expect(page.locator(DOCK.sash)).toBeVisible();
    for (const dy of [-80, 150, -40]) {
        const before = await panes(page, DOCK);
        await dragBy(page, DOCK, dy);
        const after = await panes(page, DOCK);
        near(after.line - before.line, dy, 2, `the line after a drag of ${dy} px`);
        near(after.upper - before.upper, dy, 2, `the outline after a drag of ${dy} px`);
        near(after.lower - before.lower, -dy, 2, `the Related pane after a drag of ${dy} px`);
    }
    expect(await stored(page, DOCK)).not.toBeNull();
    expect(await stored(page, SIDE), 'the other split is left alone').toBeNull();
});

test('5b. Under the tree at 1728 x 972 (zoom about 1.13), the line follows the pointer', async ({ page }) => {
    await open(page, LESSON, MID);
    const zoom = (await panes(page, SIDE)).zoom;
    expect(zoom).toBeGreaterThan(1.13);
    expect(zoom).toBeLessThan(1.14);
    await expect(page.locator(SIDE.sash)).toBeVisible();
    for (const dy of [-150, 90, 60]) {
        const before = await panes(page, SIDE);
        await dragBy(page, SIDE, dy);
        const after = await panes(page, SIDE);
        near(after.line - before.line, dy, 2, `the line after a drag of ${dy} px`);
    }
    const floor = await paneFloor(page);
    await page.locator(SIDE.sash).press('End');
    near((await panes(page, SIDE)).lower, floor, 0.5, 'the scaled pane after End');
});

test('5c. Docked on the right in a short window, aria-valuenow starts within range and a drag has no dead zone', async ({ page }) => {
    await open(page, LESSON, SHORT_WIDE);
    await expect(page.locator('html')).toHaveAttribute('data-dockside', 'right');
    await expect(page.locator(DOCK.sash)).toBeVisible();
    // The state this holds: the default layout leaves the Related pane
    // under its floor, by more than the drag below travels.
    const start = await panes(page, DOCK);
    expect(FLOOR * start.zoom - start.lower, 'how far the Related pane starts under its floor, in window px').toBeGreaterThan(20);
    const first = await aria(page, DOCK);
    expect(first.now, 'aria-valuenow against -min before any press').toBeGreaterThanOrEqual(first.min);
    expect(first.now, 'aria-valuenow against -max before any press').toBeLessThanOrEqual(first.max);
    // One drag, two stops: past the first step the line follows the pointer.
    const at = await middle(page, DOCK);
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.move(at.x, at.y - 5, { steps: 2 });
    const one = (await panes(page, DOCK)).line;
    await page.mouse.move(at.x, at.y - 20, { steps: 4 });
    const two = (await panes(page, DOCK)).line;
    await page.mouse.up();
    near(two - one, -15, 2, 'the line between two points of one drag');
});

// Where the lower pane starts under its floor, the line starts below the
// lowest place a split may put it: every clamped split is above it.
const LOW_STARTS = [
    { name: 'on the right at 1920 x 600', place: DOCK, view: SHORT_WIDE },
    { name: 'on the right at 1920 x 600, made short without a reload', place: DOCK, view: WIDE, then: SHORT_WIDE },
    { name: 'under the tree at 1366 x 420', place: SIDE, view: { width: 1366, height: 420 } },
];
for (const { name, place, view, then } of LOW_STARTS) {
    test(`5d. With the lower pane under its floor, no key and no drag moves the line against its own direction: ${name}`, async ({ page }) => {
        await open(page, LESSON, view);
        const sash = page.locator(place.sash);
        await expect(sash).toBeVisible();
        if (then) {
            await page.setViewportSize(then);
            await expect.poll(async () => {
                const box = await panes(page, place);
                return Math.abs((await aria(page, place)).now - 100 * box.upper / (box.upper + box.lower));
            }, { message: 'aria-valuenow against the panes after the resize' }).toBeLessThanOrEqual(1);
        }
        const start = await panes(page, place);
        const floor = place === DOCK ? FLOOR * start.zoom : await paneFloor(page);
        expect(floor - start.lower, 'how far the lower pane starts under its floor, in window px').toBeGreaterThan(20);
        const first = await aria(page, place);

        const unmoved = async (what) => {
            near((await panes(page, place)).line, start.line, 0, 'the line after ' + what);
            expect((await aria(page, place)).now, 'aria-valuenow after ' + what).toBe(first.now);
            expect(await stored(page, place), 'nothing stored after ' + what).toBeNull();
        };
        await sash.focus();
        for (const key of ['ArrowDown', 'End']) {
            await page.keyboard.press(key);
            await unmoved(key);
        }
        // Down by 5 px: nothing. On up past the start, in the same press:
        // the line goes up.
        const at = await middle(page, place);
        await page.mouse.move(at.x, at.y);
        await page.mouse.down();
        await page.mouse.move(at.x, at.y + 5, { steps: 5 });
        await unmoved('a drag down');
        await page.mouse.move(at.x, at.y - 5, { steps: 5 });
        expect((await panes(page, place)).line, 'the line after a drag up').toBeLessThan(start.line);
        await page.mouse.up();
        await sash.press('Enter');
        await unmoved('Enter');

        await page.keyboard.press('ArrowUp');
        expect((await panes(page, place)).line, 'the line after ArrowUp').toBeLessThan(start.line);
        expect(await stored(page, place), 'ArrowUp is kept').not.toBeNull();
    });
}

test('6. aria-valuenow, -min and -max follow the split, in whole per cent', async ({ page }) => {
    await open(page, LESSON, LAPTOP);
    const sash = page.locator(SIDE.sash);
    await expect(sash).toHaveAttribute('role', 'separator');
    await expect(sash).toHaveAttribute('aria-orientation', 'horizontal');
    await expect(sash).toHaveAttribute('aria-controls', 'wk-tree');
    await expect(sash).toHaveAttribute('aria-label', /Nav.*This lesson/);
    // No split set: the tree's share of the two panes' height, measured.
    const start = await panes(page, SIDE);
    const first = await aria(page, SIDE);
    near(first.now, 100 * start.upper / (start.upper + start.lower), 1, 'aria-valuenow with no split');
    expect(first.min).toBeLessThan(first.now);
    expect(first.max).toBeGreaterThan(first.now);
    near(first.min, 100 * FLOOR / ((start.upper + start.lower) / start.zoom), 1, 'aria-valuemin');
    // A drag, a key, Home and End: valuenow is the split in whole per cent.
    await dragBy(page, SIDE, -100);
    const dragged = await aria(page, SIDE);
    expect(dragged.now).toBe(Math.round(100 * await splitOf(page, SIDE)));
    expect(dragged.now).toBeLessThan(first.now);
    await sash.focus();
    await page.keyboard.press('ArrowDown');
    const keyed = await aria(page, SIDE);
    expect(keyed.now).toBe(Math.round(100 * await splitOf(page, SIDE)));
    expect(keyed.now).toBeGreaterThan(dragged.now);
    await page.keyboard.press('Home');
    expect((await aria(page, SIDE)).now).toBe(first.min);
    await page.keyboard.press('End');
    expect((await aria(page, SIDE)).now).toBe(first.max);
    await page.keyboard.press('Enter');
    expect((await aria(page, SIDE)).now).toBe(first.now);
    // On the right: the outline's share, and its own name.
    await open(page, LESSON, WIDE);
    const dock = page.locator(DOCK.sash);
    await expect(dock).toHaveAttribute('aria-controls', 'wk-outline');
    await expect(dock).toHaveAttribute('aria-label', /This lesson.*Related/);
    await dragBy(page, DOCK, 60);
    expect((await aria(page, DOCK)).now).toBe(Math.round(100 * await splitOf(page, DOCK)));
});

test.describe('7. Where no divider is drawn', () => {
    test('on a phone', async ({ page }) => {
        await page.addInitScript(() => { try { sessionStorage.setItem('cf_split_side', '0.3'); } catch (e) { /* storage blocked */ } });
        await open(page, LESSON, PHONE);
        await expect(page.locator(SIDE.sash)).toBeHidden();
        await expect(page.locator(DOCK.sash)).toBeHidden();
        expect(await ownDisplay(page, SIDE.sash), 'the divider\'s own display on a phone').toBe('none');
    });

    test('on a tool page', async ({ page }) => {
        await open(page, '/tools/signal-scaling.html', LAPTOP);
        await expect(page.locator('.wk-sash')).toHaveCount(0);
    });

    test('with the pane folded, under the tree and on the right, and the split does not reach a folded pane', async ({ page }) => {
        await open(page, LESSON, LAPTOP);
        await page.locator('#wk-dock-fold').click();
        await expect(page.locator('html')).toHaveAttribute('data-dock', 'shut');
        await expect(page.locator(SIDE.sash)).toBeHidden();
        const folded = await panes(page, SIDE);
        await page.locator('#wk-dock-fold').click();
        await expect(page.locator(SIDE.sash)).toBeVisible();
        await dragBy(page, SIDE, -100);
        await page.locator('#wk-dock-fold').click();
        await expect(page.locator(SIDE.sash)).toBeHidden();
        const foldedWithSplit = await panes(page, SIDE);
        near(foldedWithSplit.lower, folded.lower, 0, 'the folded pane, with a split set');
        near(foldedWithSplit.upper, folded.upper, 0, 'the tree beside the folded pane, with a split set');
        await page.locator('#wk-dock-fold').click();   // the fold is kept for the tab: open it again before the next page
        await expect(page.locator(SIDE.sash)).toBeVisible();
        await open(page, LESSON, WIDE);
        await expect(page.locator(DOCK.sash)).toBeVisible();
        await page.locator('#wk-dock-fold').click();
        await expect(page.locator(DOCK.sash)).toBeHidden();
    });

    test('with the tree folded to its rail', async ({ page }) => {
        await open(page, LESSON, LAPTOP);
        await expect(page.locator(SIDE.sash)).toBeVisible();
        await page.locator('#wk-pane-fold').click();
        await expect(page.locator('html')).toHaveAttribute('data-tree', 'shut');
        await expect(page.locator(SIDE.sash)).toBeHidden();
    });

    test('in print', async ({ page }) => {
        await open(page, LESSON, LAPTOP);
        await page.emulateMedia({ media: 'print' });
        await expect(page.locator(SIDE.sash)).toBeHidden();
        expect(await ownDisplay(page, SIDE.sash), 'the divider\'s own display in print').toBe('none');
        await open(page, LESSON, WIDE);
        await page.emulateMedia({ media: 'print' });
        await expect(page.locator(DOCK.sash)).toBeHidden();
        expect(await ownDisplay(page, DOCK.sash), 'the divider\'s own display in print').toBe('none');
    });

    // A touch screen: isMobile + hasTouch make Chromium match (hover: none),
    // as tests/touch-floor-frame.spec.js does; the check below says so.
    test('on a touch screen, where a stored split is ignored', async ({ browser }) => {
        const boxesWith = async (split) => {
            const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
            const page = await context.newPage();
            await page.addInitScript((value) => {
                try {
                    sessionStorage.setItem('cf_tree', 'open');
                    if (value) sessionStorage.setItem('cf_split_side', value);
                } catch (e) { /* storage blocked */ }
            }, split);
            await page.goto(LESSON);
            await page.evaluate(() => document.fonts.ready);
            expect(await page.evaluate(() => matchMedia('(hover: none)').matches), 'the touch context matches (hover: none)').toBe(true);
            await expect(page.locator('html')).not.toHaveAttribute('data-tree', 'shut');
            await expect(page.locator(SIDE.sash)).toBeHidden();
            const result = { panes: await panes(page, SIDE), split: await page.locator('html').getAttribute(SIDE.attr) };
            await context.close();
            return result;
        };
        const plain = await boxesWith(null);
        const seeded = await boxesWith('0.3');
        expect(seeded.split, 'head.njk still restores the number').toBe('');
        near(seeded.panes.upper, plain.panes.upper, 0, 'the tree with a stored split');
        near(seeded.panes.lower, plain.panes.lower, 0, 'the pane with a stored split');
    });
});

// Recorded at the commit before the dividers existed: getBoundingClientRect
// [left, top, width, height], window px, in a fresh tab (no split, the tree
// open, reduced motion). null: the element has no box (the Related pane is
// drawn only with the pane docked on the right).
const BEFORE = {
    '1366x768': {
        [LESSON]: { '.wk-tree': [0, 66, 245, 361.75], '.wk-dock': [0, 427.75, 245, 316.25], '#wk-outline': [0, 477.25, 245, 196], '.wk-dock-rel': null },
        [OTHER]: { '.wk-tree': [0, 66, 245, 311.89], '.wk-dock': [0, 377.89, 245, 366.11], '#wk-outline': [0, 427.39, 245, 245.86], '.wk-dock-rel': null },
    },
    '1728x972': {
        [LESSON]: { '.wk-tree': [0, 74.83, 277.92, 511.84], '.wk-dock': [0, 586.67, 277.92, 358.13], '#wk-outline': [0, 642.63, 277.92, 222.13], '.wk-dock-rel': null },
        [OTHER]: { '.wk-tree': [0, 74.83, 277.92, 421.16], '.wk-dock': [0, 495.98, 277.92, 448.81], '#wk-outline': [0, 551.94, 277.92, 312.81], '.wk-dock-rel': null },
    },
    '1920x1080': {
        [LESSON]: { '.wk-tree': [0, 82.5, 306.5, 967.5], '.wk-dock': [1590, 82.5, 330, 967.5], '#wk-outline': [1591, 143.13, 329, 245], '.wk-dock-rel': [1591, 486.31, 329, 563.69] },
        [OTHER]: { '.wk-tree': [0, 82.5, 306.5, 967.5], '.wk-dock': [1590, 82.5, 330, 967.5], '#wk-outline': [1591, 143.13, 329, 325], '.wk-dock-rel': [1591, 566.31, 329, 483.69] },
    },
};

for (const [size, lessons] of Object.entries(BEFORE)) {
    const [width, height] = size.split('x').map(Number);
    test(`8. With no split set at ${size}, the panes are where they were before the dividers`, async ({ page }) => {
        for (const [lesson, expected] of Object.entries(lessons)) {
            await open(page, lesson, { width, height });
            await page.waitForTimeout(300);
            const now = await page.evaluate((selectors) => Object.fromEntries(selectors.map((sel) => {
                const el = document.querySelector(sel);
                if (!el || !el.getClientRects().length) return [sel, null];
                const r = el.getBoundingClientRect();
                return [sel, [r.left, r.top, r.width, r.height]];
            })), Object.keys(expected));
            for (const [sel, box] of Object.entries(expected)) {
                if (box === null) {
                    expect(now[sel], `${sel} on ${lesson}`).toBeNull();
                    continue;
                }
                expect(now[sel], `${sel} on ${lesson}`).not.toBeNull();
                box.forEach((value, i) => near(now[sel][i], value, 0.5, `${sel} on ${lesson}, ${['left', 'top', 'width', 'height'][i]}`));
            }
        }
    });
}
