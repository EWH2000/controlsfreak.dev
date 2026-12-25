// frame-bus.js — the bus on a section landing. Classic script. layouts/
// page.njk loads it after frame.js, before the page's own {% block scripts %},
// on a page whose front matter says `trunk: true` AND whose kind names this
// file in the `trunkScript` column of FRAME_KINDS (.eleventy.js): a section
// landing with the key. The home page's trunk is drawn by CSS alone and does
// not load it; a landing without the key does not load it either.
//
// ── What it draws ─────────────────────────────────────────────────────────
// A daisy chain, the way a trunk is pulled: ONE conductor that passes every
// card on show exactly once, with an end-of-line mark at each end and no
// tee, no stub and no way back to the start.
//
//   - It starts at an end-of-line mark in the left margin, level with the
//     top of the head pane, and runs down the margin beside the pane. The
//     pane is not on the bus: the wire passes it and touches nothing.
//   - It turns into the left side of the first card and leaves by the
//     right side; a short jumper crosses the gap to the next card, and so
//     on along the row. A card is never drawn over: the wire stops at one
//     edge and starts again at the other, and each landing is marked with a
//     terminal (half of the home page's junction dot, flat against the
//     card's edge, outside it).
//   - At the end of a row it steps out into the page's margin, runs down
//     to the next row, and comes back along that row THE OTHER WAY
//     (a serpentine: rows 1, 3, 5 ... run left to right, rows 2, 4, 6 ...
//     right to left). With one column, a phone's, that is the right
//     margin after the first card, the left after the second, and so on.
//     A row with fewer cards than the columns hold is reached, or left,
//     straight across its empty places, which hold nothing.
//   - Past the far side of the last card it steps out, turns down and ends
//     in the second end-of-line mark: in the margin, or in the first empty
//     place of a short row.
// A row is every card on show with the same top, whichever grid it stands
// in, so a page with two grids (Practice) gets one bus: the wire leaves the
// upper grid's last row by a margin, passes the heading between them in that
// margin, and enters the lower grid's first row.
// The wire runs level with the middle of a card's title strip. A margin
// run stands 10 px out from the cards, where the home page's trunk stands.
// Where the margin is narrower than 20 px it stands in the margin's
// middle, and never nearer than 8 px (half an end mark). It is always on a
// whole pixel, rounded away from the cards, so that a mark never lies over
// a card. The two end-of-line marks are the glyphs
// _includes/frame-trunk.njk wrote into the element at build time (the home
// page's own), which this file only places; the wire and the terminals are
// one <svg> this file adds.
//
// ── Where it draws ────────────────────────────────────────────────────────
// Into `main > .wk-trunk`, the element frame-trunk.njk writes (aria-hidden).
// landings.css part 6 lays it over <main>'s whole box, UNDER what <main>
// holds, and clips it; frame.css keeps the pointer off it and keeps it off
// paper. Every coordinate is <main>'s own CSS px: a measured box is divided
// by <main>'s currentCSSZoom (the wide-screen scale, frame.css WIDE
// SCREENS). Nothing here changes a box in the page's flow, so drawing moves
// nothing.
//
// ── When it draws ─────────────────────────────────────────────────────────
// Once as soon as it loads, then whenever the layout it reads changes:
//   - a ResizeObserver on <main>'s border box, on each thing directly
//     inside it and on every card. A filter key hides a card with the
//     `hidden` attribute, which takes its box away, and that is a size
//     change the observer reports; so is a card growing, a row reflowing,
//     a web font landing, and a tree fold that moves the cards inside
//     <main> (it widens or narrows <main>, and so its border box; where
//     <main>'s margins are at their cap the fold only slides <main>
//     sideways, which moves nothing in <main>'s own px). The wide-screen
//     scale comes with a window resize. The landing's own filter script
//     is not touched and nothing about it is known here.
//   - the window's `resize` and `load` events and document.fonts.ready, as
//     a second route to the same draw. In a browser without ResizeObserver
//     they are the only route, so a filter key or a tree fold leaves the
//     old wire standing until the next resize.
// A draw that finds the geometry it last wrote writes nothing. There is no
// timer, no requestAnimationFrame and no animation: between layout changes
// this file does not run. The cards watched are the ones in the page when
// it loads; a card added later is not watched.
//
// With no card on show it draws nothing and takes `is-drawn` off the
// element, which hides the two end marks again. A reader without scripts
// gets the element as the build wrote it: both marks hidden, no wire.
(function () {
    'use strict';

    const main = document.querySelector('main');
    const layer = main && main.querySelector(':scope > .wk-trunk');
    if (!layer) return;
    const marks = layer.querySelectorAll(':scope > svg.wk-i');
    if (marks.length < 2) return;

    const SVG_NS = 'http://www.w3.org/2000/svg';
    const TERMINAL = 4;     // a terminal's radius: half of the home page's 8 px junction dot
    const TAIL = 6;         // the drop from the last turn to the lower end mark
    const MARK = 16;        // an end-of-line glyph's box
    const OUT = 10;         // a margin run's distance from the cards, where the margin has room
    const SAME_ROW = 2;     // cards whose tops differ by less than this stand in one row

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'wk-bus');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const line = document.createElementNS(SVG_NS, 'path');
    line.setAttribute('class', 'wk-bus-line');
    const terminals = document.createElementNS(SVG_NS, 'path');
    terminals.setAttribute('class', 'wk-bus-term');
    svg.appendChild(line);
    svg.appendChild(terminals);
    layer.appendChild(svg);

    // two decimals: enough to meet a card's edge, short enough to compare
    const n = (v) => String(Math.round(v * 100) / 100);

    let drawn = '';

    function clear() {
        if (drawn === 'none') return;
        drawn = 'none';
        layer.classList.remove('is-drawn');
        line.setAttribute('d', '');
        terminals.setAttribute('d', '');
    }

    function draw() {
        const zoom = main.currentCSSZoom || 1;
        const frame = main.getBoundingClientRect();
        const local = (el) => {
            const b = el.getBoundingClientRect();
            return {
                left: (b.left - frame.left) / zoom, right: (b.right - frame.left) / zoom,
                top: (b.top - frame.top) / zoom, bottom: (b.bottom - frame.top) / zoom,
            };
        };

        // the cards on show, in rows from the top, each row left to right
        const cards = [];
        main.querySelectorAll('.nav-card').forEach((card) => {
            if (!card.getClientRects().length) return;
            const box = local(card);
            if (box.right - box.left <= 0 || box.bottom - box.top <= 0) return;
            box.el = card;
            cards.push(box);
        });
        if (!cards.length) { clear(); return; }
        cards.sort((a, b) => a.top - b.top);
        const rows = [];
        cards.forEach((card) => {
            const row = rows[rows.length - 1];
            if (row && card.top - row.top < SAME_ROW) row.cards.push(card);
            else rows.push({ top: card.top, cards: [card] });
        });
        rows.forEach((row) => {
            row.cards.sort((a, b) => a.left - b.left);
            // the wire's height in this row: the middle of a card's title strip
            const strip = row.cards[0].el.querySelector('.nav-card-titlebar');
            const box = strip ? local(strip) : null;
            row.y = Math.round(box ? (box.top + box.bottom) / 2 : row.top + 14);
        });

        // the margins the turns run in: <main>'s own padding, either side
        const style = getComputedStyle(main);
        const padLeft = parseFloat(style.paddingLeft) || 0;
        const padRight = parseFloat(style.paddingRight) || 0;
        const width = frame.width / zoom;
        const out = Math.max(MARK / 2, Math.min(OUT, Math.min(padLeft, padRight) / 2));
        // on a whole px, rounded away from the cards, so half a mark never reaches one
        const leftRun = Math.floor(padLeft - out);
        const rightRun = Math.ceil(width - padRight + out);

        // the upper end mark: in the left margin, level with the head pane's top
        const head = main.querySelector(':scope > .section-header');
        const startTop = Math.round(head ? local(head).top : rows[0].y - TAIL - MARK);

        const runs = [];
        const dots = [];
        const terminal = (x, y, side) => {
            dots.push('M' + n(x) + ' ' + n(y - TERMINAL) + 'A' + TERMINAL + ' ' + TERMINAL + ' 0 0 ' + (side > 0 ? 1 : 0)
                + ' ' + n(x) + ' ' + n(y + TERMINAL) + 'Z');
        };
        // the run in hand: from the upper mark, down the margin, to the first row's height
        let run = [[leftRun, startTop + MARK], [leftRun, rows[0].y]];
        const land = (x, y) => {
            run.push([x, y]);
            runs.push('M' + run.map((p) => n(p[0]) + ' ' + n(p[1])).join('L'));
        };
        let endX = 0;
        let endTop = 0;
        rows.forEach((row, i) => {
            const way = i % 2 === 0 ? 1 : -1;                    // 1: left to right
            const order = way > 0 ? row.cards : row.cards.slice().reverse();
            order.forEach((card, k) => {
                const inEdge = way > 0 ? card.left : card.right;
                const outEdge = way > 0 ? card.right : card.left;
                land(inEdge, row.y);
                terminal(inEdge, row.y, -way);
                terminal(outEdge, row.y, way);
                run = [[outEdge, row.y]];
                if (k < order.length - 1) return;                // the next card in the row takes it from here
                const next = rows[i + 1];
                if (next) {
                    const margin = way > 0 ? rightRun : leftRun;
                    run.push([margin, row.y], [margin, next.y]);
                    return;
                }
                // the last card of all: step out, turn down, end in the lower mark
                endX = way > 0 ? Math.ceil(outEdge + out) : Math.floor(outEdge - out);
                endTop = row.y + TAIL;
                run.push([endX, row.y]);
                land(endX, endTop);
            });
        });

        const lineD = runs.join('');
        const dotsD = dots.join('');
        const key = [leftRun, startTop, endX, endTop, lineD, dotsD].join('|');
        if (key === drawn) return;
        drawn = key;
        line.setAttribute('d', lineD);
        terminals.setAttribute('d', dotsD);
        marks[0].style.left = (leftRun - MARK / 2) + 'px';
        marks[0].style.top = startTop + 'px';
        marks[1].style.left = (endX - MARK / 2) + 'px';
        marks[1].style.top = endTop + 'px';
        layer.classList.add('is-drawn');
    }

    draw();
    if (typeof ResizeObserver === 'function') {
        const watch = new ResizeObserver(draw);
        watch.observe(main, { box: 'border-box' });
        Array.prototype.forEach.call(main.children, (child) => { if (child !== layer) watch.observe(child); });
        main.querySelectorAll('.nav-card').forEach((card) => watch.observe(card));
    }
    window.addEventListener('resize', draw);
    window.addEventListener('load', draw);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
})();
