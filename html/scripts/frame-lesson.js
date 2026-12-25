// frame-lesson.js — the run-time state of a lesson's own pane. Classic
// script, loaded on lessons only (FRAME_KINDS in .eleventy.js), after
// frame.js and before the page's own {% block scripts %}.
//
// The pane's MARKUP is written at build time: frame-dock.njk emits it and
// the `frameFacts` transform (eleventy/frame-facts.js) fills in its outline
// from the lesson's own headings. Nothing here builds chrome. This file
// holds only what cannot be known until the page is being read:
//
//   reading bar     #wk-read-fill and #wk-read-pct: how far down the
//                   lesson's body the window has got, 0 to 100 %. The body
//                   is the span from the top of the first .tool-body in
//                   <main> to the bottom of the last one.
//   current part    the outline row (#wk-outline a[data-part]) of the part
//                   being read gets .is-here and aria-current="location";
//                   the rows above it get .is-done. The outline scrolls to
//                   keep that row in view (SiteFrame.reveal).
//   live cell       the status strip's live cell says the same thing in
//                   words (SiteFrame.live): "Part 2 of 6: Title · 34 % read",
//                   or "Opening" above the first part. On a phone, where
//                   the pane is not drawn, that line is the only place it
//                   shows, and it is one line wide: there the figure comes
//                   first ("34 % read · Part 2 of 6: Title"), so a long
//                   part title is what runs off the end, never the figure.
//                   The cell is aria-hidden. Where the outline is drawn,
//                   its row's aria-current carries the position for a
//                   screen reader; where it is not, no reading position
//                   is exposed.
//   the pane's fold #wk-dock-fold folds the pane to its head
//                   (html[data-dock="shut"]) and remembers it for the tab.
//   its side        html[data-dockside="right"] when the window is wide
//                   enough for the pane to dock on the right: 1600 px, or
//                   1880 px on a page with the wide-screen scale on
//                   (html[data-scale]). A script and
//                   not a media query, because the threshold depends on
//                   that attribute. head.njk sets the same thing before the
//                   first paint; this keeps it true when the window resizes.
//   the dividers    the line between two panes that share a column
//                   (div.wk-sash, written at build time: frame-dock.njk
//                   says where; lessons.css, THE DIVIDERS, says where one
//                   is drawn): #wk-sash-side between the tree (#wk-tree)
//                   and this pane (#wk-dock) in the left column,
//                   #wk-sash-dock between the outline (#wk-outline) and
//                   the Related pane (.wk-dock-rel) on the right. This
//                   file wires each one that is on the page, then takes
//                   [hidden] off it. The split is the upper pane's share
//                   of the height the two have between them (their
//                   heights less their own padding and borders), a
//                   number from 0 to 1, written on <html> as
//                   data-split-side / data-split-dock and --split-side /
//                   --split-dock; with none set the column keeps its own
//                   layout. Dragging (pointer events, with the pointer
//                   captured) moves the line with the pointer, and a press
//                   that does not move changes nothing; ArrowUp / ArrowDown
//                   move it STEP px, Home / End to the limits, and Enter
//                   or a double-click puts the column's own layout back.
//                   The column's own layout can leave the line outside the
//                   limits; a key, or the start of a drag, that would then
//                   take it the other way from the one asked for does nothing.
//                   Neither pane goes under its floor: FLOOR px, but under
//                   the tree the lesson pane's head, reading bar and links
//                   do not shrink, so its floor is those plus FLOOR px for
//                   its outline and its top border; where the column cannot
//                   hold both floors the upper pane's wins. The split is
//                   clamped again whenever
//                   either pane's size changes (the window, a fold, the
//                   pane's side), while the number the visitor chose is
//                   kept, so a window made short and then tall again gets
//                   it back. aria-valuenow / -min / -max follow,
//                   in whole per cent. Lengths are layout px: a pointer's
//                   travel and a measured box are divided by the page's
//                   zoom (frame.css, WIDE SCREENS). Where a divider is not
//                   drawn (lessons.css) it gets no events and its number
//                   is not used.
//   opening note    the note on what the page assumes (.callout.wk-before,
//                   lessons.css CALLOUTS) sits in the sheet's margin beside
//                   the block it shares the sheet's first row with (the
//                   opening paragraph) while it fits there: while it ends no
//                   more than NOTE_SLACK px below that block. A note that
//                   does not fit gets .is-in-column, which puts it in the
//                   reading column above part 1, where the sheet puts every
//                   note under 1240 px anyway. Decided per page from
//                   measurement: when this script runs (at the end of the
//                   body, not at DOMContentLoaded), when a font face finishes
//                   loading, when the window resizes, and when the sheet's
//                   width changes (a ResizeObserver; folding the tree is one
//                   thing that changes it). The observer and not the
//                   attributes that cause it, because under reduced motion
//                   the site's sheet gives every property a 0.01 ms
//                   transition (styles.css), so a new width reaches the
//                   layout some frames after the attribute; the observer
//                   reports it after the layout that has it, before that
//                   frame is painted. Each decision takes the class off,
//                   measures the note in the margin under .is-measuring (no
//                   transitions on the note) and puts the class back if it
//                   is needed, all in one go, so no frame is painted in
//                   between.
//   short captions  a lesson figure whose <svg> carries
//                   data-wk-caption="number" shows its number only in its
//                   caption strip ("Diagram 1"), without the name the build
//                   wrote after it. For a figure whose accessible name spells
//                   out units in one system: the strip cannot follow the
//                   page's units switch. The name itself (the <title> and
//                   whatever points at it) is not touched. The build writes
//                   the name as the strip's <span>; this file removes that
//                   span, and lessons.css hides it until this file has run.
//
// The outline's arrow keys and the rail's key for this pane are wired by
// frame.js, which owns the tree they belong with.
//
// ── Browser storage ──────────────────────────────────────────────────────
//   cf_lesson_pane  sessionStorage, 'open' | 'shut': the pane's fold. It
//                   dies with the tab. head.njk reads it before paint; this
//                   file is the only writer. privacy.html lists it.
//   cf_split_side   sessionStorage, a number from 0 to 1: the split under
//   cf_split_dock   the tree, and the split on the right (see the
//                   dividers, above). Each dies with the tab; with storage
//                   blocked a split lasts for the page. head.njk reads
//                   them before paint; this file is the only writer, and
//                   removes the key when the split is put back.
//                   privacy.html lists both.
(function () {
    'use strict';

    const root = document.documentElement;
    const byId = (id) => document.getElementById(id);
    const set = (key, value) => { try { sessionStorage.setItem(key, value); } catch (e) { /* storage blocked: the choice lasts for this page only */ } };

    // The pane docks on the right in a wide window: from 1600 px, or from
    // 1880 px on a page with the wide-screen scale (lessons.css, THE
    // RIGHT-HAND PANE, says what each width leaves the page column).
    function dockSide() {
        const right = root.hasAttribute('data-has-dock') && window.innerWidth >= (root.hasAttribute('data-scale') ? 1880 : 1600);
        if (right) root.setAttribute('data-dockside', 'right');
        else root.removeAttribute('data-dockside');
    }

    function wireFold() {
        const fold = byId('wk-dock-fold');
        if (!fold) return;
        const setDock = (open) => {
            fold.setAttribute('aria-expanded', String(open));
            if (open) root.removeAttribute('data-dock'); else root.setAttribute('data-dock', 'shut');
            set('cf_lesson_pane', open ? 'open' : 'shut');
        };
        // head.njk has already set html[data-dock] from storage; bring the
        // key's own state into line with it.
        if (root.getAttribute('data-dock') === 'shut') fold.setAttribute('aria-expanded', 'false');
        fold.addEventListener('click', () => setDock(fold.getAttribute('aria-expanded') !== 'true'));
    }

    // The dividers between two panes that share a column (see the header).
    const FLOOR = 96;   // layout px: the least either pane of a pair is given
    const STEP = 16;    // layout px: how far an arrow key moves the line
    const SASHES = [
        { id: 'wk-sash-side', name: 'side', upper: () => byId('wk-tree'), lower: () => byId('wk-dock') },
        { id: 'wk-sash-dock', name: 'dock', upper: () => byId('wk-outline'), lower: () => document.querySelector('#wk-dock-body > .wk-dock-rel') },
    ];
    const zoomOf = () => root.currentCSSZoom || 1;
    // A box's padding and borders, in layout px: the part of its height the
    // two panes do not share out between them.
    const edgesOf = (el) => {
        const cs = getComputedStyle(el);
        return parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
    };

    // Wire one divider; returns the function that brings it up to date
    // with the layout, or null when the page does not have it.
    function wireSash(place) {
        const sash = byId(place.id);
        const upper = place.upper();
        const lower = place.lower();
        if (!sash || !upper || !lower) return null;
        const key = 'cf_split_' + place.name;
        const attr = 'data-split-' + place.name;
        const prop = '--split-' + place.name;
        // The visitor's number, as head.njk put it back (null for none),
        // and the number on screen, which is that one clamped.
        let chosen = root.hasAttribute(attr) ? parseFloat(root.style.getPropertyValue(prop)) : null;
        if (!(chosen > 0 && chosen < 1)) chosen = null;
        let shown = chosen;

        // The height the two panes share, the upper one's share of it now,
        // and the shares that leave each pane its floor.
        const measure = () => {
            const z = zoomOf();
            const upperEdges = edgesOf(upper);
            const lowerEdges = edgesOf(lower);
            const up = upper.getBoundingClientRect().height / z - upperEdges;
            const free = Math.max(1, up + lower.getBoundingClientRect().height / z - lowerEdges);
            let lo = (FLOOR - upperEdges) / free;
            // Under the tree the lesson pane's head, reading bar and links do
            // not shrink: its floor is those, plus FLOOR px for its outline and its top border.
            const fixed = place.name === 'side'
                ? ['#wk-dock > .wk-pane-head', '#wk-dock-body > .wk-read', '#wk-dock-body > .wk-dock-links']
                    .reduce((sum, sel) => { const el = document.querySelector(sel); return sum + (el ? el.getBoundingClientRect().height / z : 0); }, 0)
                : 0;
            let hi = 1 - (FLOOR + fixed - lowerEdges) / free;
            if (lo > hi) lo = hi = Math.min(lo, 1);   // too short for both floors: the upper pane's floor wins, as far as the height goes
            return { free, now: up / free, lo, hi };
        };
        const clampTo = (f, m) => Math.min(m.hi, Math.max(m.lo, f));
        // Would putting the split at f, clamped, move the line from `at` the
        // other way from the one asked for (down, or else up)?
        const against = (down, f, at, m) => (down ? clampTo(f, m) < at : clampTo(f, m) > at);
        const percent = (f) => String(Math.round(f * 100));
        // Put a split on screen (null: the column's own layout) and say so.
        const show = (f, m) => {
            shown = f;
            if (f === null) {
                root.removeAttribute(attr);
                root.style.removeProperty(prop);
            } else {
                root.setAttribute(attr, '');
                root.style.setProperty(prop, String(f));
            }
            const now = f === null ? measure().now : f;
            sash.setAttribute('aria-valuemin', percent(Math.min(m.lo, now)));
            sash.setAttribute('aria-valuemax', percent(Math.max(m.hi, now)));
            sash.setAttribute('aria-valuenow', percent(now));
        };
        const choose = (f, m, keep) => {
            chosen = Math.round(clampTo(f, m) * 1e6) / 1e6;
            show(chosen, m);
            if (keep) set(key, String(chosen));
        };
        const putBack = () => {
            chosen = null;
            try { sessionStorage.removeItem(key); } catch (e) { /* storage blocked: nothing was kept */ }
            show(null, measure());
        };
        const refresh = () => {
            if (!sash.getClientRects().length) return;   // not drawn here: nothing to keep true
            const m = measure();
            show(chosen === null ? null : clampTo(chosen, m), m);
        };

        // While a drag is under way no text is selected and nothing else is
        // dragged. The second matters: once the line has moved, the browser
        // looks again at the point where the press began, and a link the
        // move has brought under it (a tree row, the next lesson) would
        // start a drag of its own and cancel the pointer. The press keeps
        // its own default, so the divider takes focus as a pointer focus
        // (no focus mark), for the keys that may follow.
        let drag = null;
        const refuse = (e) => e.preventDefault();
        sash.addEventListener('pointerdown', (e) => {
            if (e.button !== 0 || !e.isPrimary) return;
            const m = measure();
            const at = shown === null ? m.now : shown;
            sash.setPointerCapture(e.pointerId);
            drag = { id: e.pointerId, y: e.clientY, at, from: clampTo(at, m), m, moved: false };
            sash.classList.add('is-dragging');
            document.addEventListener('selectstart', refuse);
            document.addEventListener('dragstart', refuse);
        });
        sash.addEventListener('pointermove', (e) => {
            if (!drag || e.pointerId !== drag.id) return;
            const travel = (e.clientY - drag.y) / zoomOf();
            if (!travel && !drag.moved) return;
            const f = drag.from + travel / drag.m.free;
            // From outside the limits the nearest limit can lie against the
            // pointer's direction: the drag has not begun until it does not.
            if (!drag.moved && against(travel > 0, f, drag.at, drag.m)) return;
            drag.moved = true;
            choose(f, drag.m, false);
        });
        const stop = (e) => {
            if (!drag || e.pointerId !== drag.id) return;
            if (drag.moved) set(key, String(chosen));
            drag = null;
            sash.classList.remove('is-dragging');
            document.removeEventListener('selectstart', refuse);
            document.removeEventListener('dragstart', refuse);
        };
        sash.addEventListener('pointerup', stop);
        sash.addEventListener('pointercancel', stop);
        sash.addEventListener('lostpointercapture', stop);
        sash.addEventListener('dblclick', putBack);
        sash.addEventListener('keydown', (e) => {
            if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
            if (e.key === 'Enter') {
                e.preventDefault();
                putBack();
                return;
            }
            const m = measure();
            const at = shown === null ? m.now : shown;
            const from = clampTo(at, m);
            let f;
            if (e.key === 'ArrowUp') f = from - STEP / m.free;
            else if (e.key === 'ArrowDown') f = from + STEP / m.free;
            else if (e.key === 'Home') f = m.lo;
            else if (e.key === 'End') f = m.hi;
            else return;
            e.preventDefault();
            if (against(e.key === 'ArrowDown' || e.key === 'End', f, at, m)) return;
            choose(f, m, true);
        });
        sash.hidden = false;
        refresh();
        return refresh;
    }

    function wireSashes() {
        const refreshers = SASHES.map(wireSash).filter(Boolean);
        if (!refreshers.length) return;
        // Brought up to date in the next frame, never inside the observer's
        // own callback: a split clamped there would resize what it observes.
        let queued = false;
        const queue = () => {
            if (queued) return;
            queued = true;
            window.requestAnimationFrame(() => { queued = false; refreshers.forEach((refresh) => refresh()); });
        };
        window.addEventListener('resize', queue);
        if (window.ResizeObserver) {
            const observer = new ResizeObserver(queue);
            SASHES.forEach((place) => [place.upper(), place.lower()].forEach((el) => { if (el) observer.observe(el); }));
        }
    }

    function wireReading() {
        const outline = byId('wk-outline');
        const fill = byId('wk-read-fill');
        const pct = byId('wk-read-pct');
        const bodies = document.querySelectorAll('main .tool-body');
        if (!outline || !bodies.length) return;
        const first = bodies[0];
        const last = bodies[bodies.length - 1];
        const rows = Array.prototype.slice.call(outline.querySelectorAll('a[data-part]'));
        const heads = rows.map((a) => byId(a.getAttribute('href').slice(1)));
        const frame = window.SiteFrame;
        // The frame's phone breakpoint (frame.css): below it the live line
        // is the phone's one-line strip under the top bar.
        const phone = window.matchMedia('(max-width: 620px)');

        // How much of the window the frame's fixed strips cover at the top:
        // the same length the deep-link offset uses (--nav-h). Measured off
        // a box of that height, because a custom property that is a calc()
        // reads back as text, not as a number.
        const probe = document.createElement('div');
        probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:var(--nav-h);visibility:hidden;pointer-events:none';
        document.body.appendChild(probe);

        let lastHere = -2;
        let lastPercent = -1;
        let queued = false;
        const paint = () => {
            queued = false;
            const top = probe.getBoundingClientRect().height;
            const view = window.innerHeight - top - 24;
            const bodyTop = first.getBoundingClientRect().top;
            const bodyHeight = last.getBoundingClientRect().bottom - bodyTop;
            // Read is how far the window's lower three-quarters line has
            // travelled down the body. A page scrolled to its very end has
            // been read through, whatever is left under that line.
            let done = bodyHeight > 0 ? Math.max(0, Math.min(1, (top + view * 0.75 - bodyTop) / bodyHeight)) : 0;
            if (window.scrollY < 4) done = 0;
            else if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4) done = 1;
            const percent = Math.round(done * 100);
            // Written only when the figure changes: a write, even of the same
            // figure, makes the boxes read below cost another layout.
            if (percent !== lastPercent) {
                lastPercent = percent;
                if (fill) fill.style.width = percent + '%';
                if (pct) pct.textContent = percent + ' %';
            }

            let here = -1;
            heads.forEach((head, i) => { if (head && head.getBoundingClientRect().top < top + view * 0.3) here = i; });
            if (here !== lastHere) {
                lastHere = here;
                rows.forEach((a, i) => {
                    a.classList.toggle('is-here', i === here);
                    a.classList.toggle('is-done', i < here);
                    if (i === here) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
                });
                if (here >= 0 && frame && frame.reveal) frame.reveal(rows[here], outline);
            }
            if (frame && frame.live) {
                const label = here >= 0 ? rows[here].querySelector('.nt-lbl') : null;
                const place = here < 0 ? 'Opening' : 'Part ' + (here + 1) + ' of ' + rows.length + (label ? ': ' + label.textContent : '');
                frame.live(phone.matches ? percent + ' % read · ' + place : place + ' · ' + percent + ' % read');
            }
        };
        const queue = () => { if (!queued) { queued = true; window.requestAnimationFrame(paint); } };
        window.addEventListener('scroll', queue, { passive: true });
        window.addEventListener('resize', queue);
        // The lesson can change length with no scroll and no resize of the
        // window: folding the tree does it.
        if (window.ResizeObserver) new ResizeObserver(queue).observe(first.closest('main'));
        paint();
    }

    // The opening note: in the margin while it fits beside the opening, in
    // the reading column when it does not (see the header).
    const NOTE_SLACK = 12;   // layout px the note may run on below the block beside it
    function wireNote() {
        const note = document.querySelector('main .tool-body > .callout.wk-before');
        if (!note) return;
        // The block the note shares the sheet's first row with. lessons.css
        // never stretches a block to its row, so its box is its own height.
        const beside = Array.prototype.find.call(note.parentElement.children, (el) => el !== note);
        if (!beside) return;
        const place = () => {
            // .is-measuring holds off every transition on the note, so the
            // size read is the margin's size, not one still on its way there.
            note.classList.add('is-measuring');
            note.classList.remove('is-in-column');
            // Under 1240 px, and on paper, the sheet has no margin: nothing to decide.
            if (getComputedStyle(note).gridColumnStart === '2') {
                const zoom = root.currentCSSZoom || 1;
                const over = (note.getBoundingClientRect().height - beside.getBoundingClientRect().height) / zoom;
                if (over > NOTE_SLACK) note.classList.add('is-in-column');
            }
            note.classList.remove('is-measuring');
        };
        place();
        window.addEventListener('resize', place);
        // The margin's width follows the sheet's: decide again whenever the
        // sheet's width has changed in the layout (see the header). Its
        // height changes too when the note moves, so only the width counts.
        if (window.ResizeObserver) {
            let width = note.parentElement.getBoundingClientRect().width;
            new ResizeObserver(() => {
                const now = note.parentElement.getBoundingClientRect().width;
                if (now === width) return;
                width = now;
                place();
            }).observe(note.parentElement);
        }
        // A face that arrives after this first decision changes both heights.
        if (document.fonts) {
            document.fonts.ready.then(place);
            document.fonts.addEventListener('loadingdone', place);
        }
    }

    // A figure marked data-wk-caption="number" keeps only its number in its
    // caption strip (see the header).
    function trimCaptions() {
        document.querySelectorAll('main .tool-body > svg.wk-fig[data-wk-caption="number"]').forEach((fig) => {
            const head = fig.previousElementSibling;
            const name = head && head.classList.contains('wk-fig-head') ? head.querySelector(':scope > span') : null;
            if (name) name.remove();
        });
    }

    // These two change the layout of the page's top, so they run as soon as
    // the script does (it loads at the end of the body), not at
    // DOMContentLoaded, to land before the first paint as often as they can.
    trimCaptions();
    wireNote();

    function start() {
        if (!byId('wk-dock')) return;
        dockSide();
        window.addEventListener('resize', dockSide);
        wireFold();
        wireSashes();
        wireReading();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
