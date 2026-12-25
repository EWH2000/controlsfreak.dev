// hero-demo.js — draws the home page's live demo: the small wiresheet in
// _includes/hero-wiresheet.njk. Classic script, loaded by index.html alone,
// from its {% block scripts %}, AFTER the page's inline loop model.
//
// This file only DRAWS. It holds no number of its own: every value comes
// from window.HeroLoop, the loop model in index.html's inline script
// (the setpoint steps, the first-order chase, the valve formula, the scan
// time, the limits). A setpoint the visitor enters goes back into that
// model through HeroLoop.setSp(), and the model calls back here to paint.
//
// ── What it reads from the page ──────────────────────────────────────────
//   window.HeroLoop     the model: N, VMIN, VMAX, TICK_MS, reduce, SP_MIN,
//                       SP_MAX, SP_STEP, AO_MIN, AO_MAX, state(), setSp(v),
//                       onPaint(fn), onTick(fn). See index.html.
//   window.Units        the visitor's units. The model runs in °F; every
//                       string here converts at paint time, and a units
//                       flip repaints (the model itself never moves).
//   window.SiteFrame    the frame's status strip (scripts/frame.js). Its
//                       live cell mirrors the loop's read-out line.
//
// ── What it writes ───────────────────────────────────────────────────────
//   [data-hd="key"]     text sinks. Keys: sat-u, sp-u, ao-u (a value with
//                       its unit), tu (the temperature unit), ao-state,
//                       who, sp-min, sp-max, scan, n.
//   #hd-sp              the setpoint field: type a value and press Enter
//                       (or leave the field), Escape puts the model's value
//                       back, Up / Down step from the number in it. Its
//                       value is in the visitor's units; its aria-label
//                       starts with the point name its block shows, and
//                       names unit and range.
//   [data-hd-step]      the two step keys beside it.
//   #hd-ao-bar          the valve bar's width.
//   #hd-trend           the trend's two lines, its area and its grid lines.
//   .ws-links           one link per <g data-from data-to>, routed from pin
//                       to pin by measuring the blocks, with the value
//                       parked on it (.ws-chip; none on a link too short
//                       to hold it) and, each scan, one pulse along it.
//                       No pulse under prefers-reduced-motion.
//
// When the hd container is 548px wide or narrower, home.css stacks
// the blocks and hides the links. In that layout route() draws none.
(function () {
    'use strict';

    const L = window.HeroLoop;
    const U = window.Units;
    const ws = document.getElementById('hd-ws');
    if (!L || !U || !ws) return;

    const all = (sel, el) => Array.prototype.slice.call((el || document).querySelectorAll(sel));
    const MINUS = '−';
    const temp = (f) => U.display.temp(f).toFixed(1);      // a temperature, in the visitor's units
    const unit = () => U.suffix.temp();

    /* ── text sinks: every element with data-hd="key" shows that key ── */
    const sinks = {};
    all('[data-hd]', ws.closest('.hd') || ws).forEach((el) => {
        const key = el.getAttribute('data-hd');
        (sinks[key] = sinks[key] || []).push(el);
    });
    function put(key, text) {
        const els = sinks[key];
        if (!els) return;
        els.forEach((el) => { if (el.textContent !== text) el.textContent = text; });
    }

    /* ── the trend, drawn over the model's own value range ── */
    const trend = document.getElementById('hd-trend');
    const box = trend ? trend.viewBox.baseVal : null;
    const TW = box ? box.width : 0;
    const TH = box ? box.height : 0;
    const PAD = 4;
    // a value's height on the plot, held inside it
    const yOf = (v) => Math.max(1.5, Math.min(TH - 1.5, TH - PAD - ((v - L.VMIN) / (L.VMAX - L.VMIN)) * (TH - 2 * PAD)));
    const pointsOf = (arr) => arr.map((v, i) => ((i / (arr.length - 1)) * TW).toFixed(1) + ',' + yOf(v).toFixed(1)).join(' ');
    const linePv = document.getElementById('hd-trend-pv');
    const lineSp = document.getElementById('hd-trend-sp');
    const area = document.getElementById('hd-trend-area');
    // the grid lines sit at the setpoint's own limits and midpoint
    if (trend) {
        const marks = { min: L.SP_MIN, mid: (L.SP_MIN + L.SP_MAX) / 2, max: L.SP_MAX };
        all('[data-hd-y]', trend).forEach((line) => {
            const y = yOf(marks[line.getAttribute('data-hd-y')]).toFixed(1);
            line.setAttribute('y1', y);
            line.setAttribute('y2', y);
        });
    }

    const bar = document.getElementById('hd-ao-bar');
    const field = document.getElementById('hd-sp');

    function paint() {
        const s = L.state();
        const u = unit();
        const satS = temp(s.sat);
        const spS = temp(s.sp);
        put('sat-u', satS + ' ' + u);
        put('sp-u', spS + ' ' + u);
        put('ao-u', s.ao + ' %');
        put('tu', u);
        // the valve's limits are the model's own clamp
        put('ao-state', s.ao <= L.AO_MIN ? 'Min' : (s.ao >= L.AO_MAX ? 'Max' : 'Modulating'));
        put('who', s.userControl ? 'set by you' : 'auto demo');
        put('sp-min', temp(L.SP_MIN));
        put('sp-max', temp(L.SP_MAX));
        put('scan', (L.TICK_MS / 1000) + ' s');
        put('n', String(L.N));

        if (bar) bar.style.width = s.ao + '%';
        if (trend && s.satHist.length > 1) {
            const pv = pointsOf(s.satHist);
            linePv.setAttribute('points', pv);
            lineSp.setAttribute('points', pointsOf(s.spHist));
            area.setAttribute('points', pv + ' ' + TW + ',' + TH + ' 0,' + TH);
        }
        if (field) {
            // never under the visitor's fingers: a field being typed in keeps its text
            if (document.activeElement !== field) field.value = spS;
            field.setAttribute('aria-label', 'SA-SP, supply-air setpoint, ' + u + ', from ' + temp(L.SP_MIN) + ' to ' + temp(L.SP_MAX));
        }
        // The status strip's live cell is aria-hidden and only mirrors what
        // the blocks above already show.
        if (window.SiteFrame) window.SiteFrame.live('AHU-1: supply air ' + satS + ' ' + u + ' · valve ' + s.ao + ' %');
    }

    /* ── the setpoint: a typed field with two step keys ── */
    const shown = () => temp(L.state().sp);
    function commit() {
        const v = parseFloat(String(field.value).replace(',', '.').replace(MINUS, '-'));
        if (isFinite(v)) L.setSp(U.toCanonical.temp(v));    // the model holds it to its limits
        field.value = shown();                               // what was taken
    }
    function step(dir) {
        const sp = L.state().sp;
        L.setSp(Math.round((sp + dir * L.SP_STEP) / L.SP_STEP) * L.SP_STEP);
        if (field) field.value = shown();
    }
    if (field) {
        // Takes the number in the field, unless it is the model's setpoint
        // as shown. That one is left alone because the text is rounded: in °C,
        // taking it back would move the model off the setpoint it stands for.
        const take = () => { if (field.value !== shown()) commit(); };
        // Leaving the field takes what was typed. An arrow key takes it too,
        // before it steps, so the step starts from the number in the field.
        field.addEventListener('change', take);
        field.addEventListener('focus', () => field.select());
        field.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { commit(); field.select(); e.preventDefault(); }
            else if (e.key === 'Escape') { field.value = shown(); field.select(); }
            else if (e.key === 'ArrowUp') { take(); step(1); field.select(); e.preventDefault(); }
            else if (e.key === 'ArrowDown') { take(); step(-1); field.select(); e.preventDefault(); }
        });
    }
    all('button[data-hd-step]', ws).forEach((btn) => {
        btn.addEventListener('click', () => step(parseFloat(btn.getAttribute('data-hd-step'))));
    });

    /* ── the links: routed from pin to pin, a value parked on each ──
       A measured box is in the window's px and the sheet's own lengths in
       the page's px; z is the factor between them (1 unless the frame's
       wide-screen scale is on: frame.css, WIDE SCREENS). */
    const svg = ws.querySelector('.ws-links');
    const links = all('g[data-from][data-to]', svg).map((g) => {
        const from = g.getAttribute('data-from');
        return {
            from: ws.querySelector('[data-pin="' + from + '"]'),
            to: ws.querySelector('[data-pin="' + g.getAttribute('data-to') + '"]'),
            line: g.querySelector('.ws-l'),
            head: g.querySelector('.ws-a'),
            pulse: g.querySelector('.ws-p'),
            chip: ws.querySelector('[data-chip="' + from + '"]'),
            late: g.hasAttribute('data-late'),   // the loop's output leaves after its inputs arrive
            len: 0,
        };
    }).filter((k) => k.from && k.to);

    const CHIP_ROOM = 46;   // px of link the AO chip needs (its widest text, "100 %", plus padding); the
                            // temperature chips need more, and their links are fixed on the drawn sheet or hidden
    function route() {
        const drawn = svg.getClientRects().length > 0;   // false where home.css stacks the blocks
        if (!drawn) { links.forEach((k) => { k.len = 0; }); return; }
        const z = ws.currentCSSZoom || 1;
        const boxOf = (el) => {
            const r = el.getBoundingClientRect();
            return { left: r.left / z, right: r.right / z, top: r.top / z, width: r.width / z, height: r.height / z };
        };
        const o = boxOf(ws);
        svg.setAttribute('viewBox', '0 0 ' + o.width + ' ' + o.height);
        links.forEach((k) => {
            const a = boxOf(k.from);
            const b = boxOf(k.to);
            const x1 = Math.round(a.right - o.left);
            const y1 = Math.round(a.top + a.height / 2 - o.top);
            const x2 = Math.round(b.left - o.left) - 6;      // the arrow head takes the last 6
            const y2 = Math.round(b.top + b.height / 2 - o.top);
            const mx = Math.round((x1 + x2 + 6) / 2);
            const d = y1 === y2
                ? 'M' + x1 + ' ' + y1 + ' H' + x2
                : 'M' + x1 + ' ' + y1 + ' H' + mx + ' V' + y2 + ' H' + x2;
            k.line.setAttribute('d', d);
            k.pulse.setAttribute('d', d);
            k.head.setAttribute('d', 'M' + (x2 + 6) + ' ' + y2 + ' l-7 -4 v8 Z');
            k.len = k.line.getTotalLength();
            k.pulse.style.strokeDasharray = '10 ' + Math.ceil(k.len + 20);
            if (k.chip) {
                // A link too short to hold its value carries none: both
                // blocks at its ends show the number anyway.
                k.chip.hidden = (x2 + 6 - x1) < CHIP_ROOM;
                k.chip.style.left = mx + 'px';
                k.chip.style.top = Math.round((y1 + y2) / 2) + 'px';
            }
        });
    }

    // Each scan a value travels its link once, and the chip on the link
    // rings as it sets off. Motion stands for the scan; none without it.
    const LATE_MS = 420;
    function pulse() {
        if (L.reduce) return;
        links.forEach((k) => {
            if (!k.len || !k.pulse.animate) return;
            k.pulse.animate([
                { strokeDashoffset: 10, opacity: 0 },
                { strokeDashoffset: 0, opacity: 1, offset: 0.1 },
                { strokeDashoffset: -(k.len - 10), opacity: 1, offset: 0.9 },
                { strokeDashoffset: -k.len, opacity: 0 },
            ], { duration: 520, delay: k.late ? LATE_MS : 0, easing: 'linear' });
            if (k.chip) {
                k.chip.classList.remove('is-tick');
                setTimeout(() => {
                    // The ring starts again only if the browser has worked out the
                    // chip's style without the class. Reading a size makes it do so
                    // now: a short timeout can end before the next frame would.
                    void k.chip.offsetWidth;
                    k.chip.classList.add('is-tick');
                }, k.late ? LATE_MS : 0);
            }
        });
    }

    /* ── wiring to the page's loop ── */
    L.onPaint(paint);
    L.onTick(pulse);
    U.onChange(() => {
        paint();
        if (field && document.activeElement === field) field.value = shown();   // the typed number was in the other units
    });
    paint();

    // The blocks move when the sheet's width does (the window, the tree
    // folding to its rail), so the links follow the sheet's own box.
    route();
    if (window.ResizeObserver) new ResizeObserver(route).observe(ws);
    else window.addEventListener('resize', route);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(route);
})();
