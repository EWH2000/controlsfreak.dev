// ──────────────────────────────────────────────────────────────────────
// cw-wire-router.js — chooses the wires' paths on
// /simulators/controller-wiring.html.
//
// Classic script, no DOM, no storage, no clock and no randomness. It needs
// no other script. The page measures where things are, this file answers
// with corner points, and the page paints them.
//
// THE BENCH IT ROUTES ON. Cards sit on an upper and a lower rail, the
// controller lies between them, and every terminal faces one of the two
// open channels:
//
//     upper rail  ┌──┐ ┌──┐ ┌──┐
//     ───────────  │    │    │     top channel
//     gutter │ ┌───────────────┐
//            │ │  controller   │
//            │ └───────────────┘
//     ───────────  │    │    │     bottom channel
//     lower rail  └──┘ └──┘ └──┘
//
// A wire leaves its terminal vertically, runs along ONE horizontal lane,
// and enters the other terminal vertically. A wire from one channel to
// the other uses a lane in each and passes the controller's left end in
// the gutter.
//
//     const router = CWRouter.create();
//     const routes = router.route(geo, wires, { retouch, movable });
//
//   geo      { top: [y0, y1], bottom: [y0, y1], gutterX }
//            the free height of each channel; gutterX is the controller's
//            left edge
//   wires    [{ id, a: { x, y, side: 'top' | 'bottom', key }, b: {…} }]
//            key names the terminal: wires with one key fan out on it
//   retouch  ids whose lanes are chosen afresh, or 'all'
//   movable  ids tried first when two wires would run together. If two still
//            do, every wire in that clash is moved, movable or not. Given on
//            every step of a drag: a call with it never starts the full solve
//            that a clash would otherwise start.
//   returns  [{ id, points: [[x, y], …] }] in the order given
//
//     router.forget()
//
//   Drops every lane and the last answer, so the next route() starts from
//   nothing. For a panel whose wires use ids this router has already seen.
//
//     CWRouter.distance(points, x, y)
//
//   How far the point (x, y) is from a route, given that route's `points`.
//
// A drawn wire KEEPS its lane from call to call. Lanes are numbers, not
// heights, so a taller window spreads them and changes no choice. The wires
// just added or retouched and the movable ones shift first; others are moved
// only when that does not keep two wires off each other.
//
// What a lane costs: running along another wire, then crossings, then
// closeness to a neighbour. Everything is seeded, so the same steps
// always draw the same way.
// ──────────────────────────────────────────────────────────────────────

'use strict';

const CWRouter = (function () {
    'use strict';

    const LANES = 11;           // per channel, evenly spaced
    const INSET = 13;           // first and last lane, in from the channel's edges
    const FAN = 6;              // between two wires on one terminal
    const FAN_MAX = 12;         // a fan, shifts included, is never wider than the terminal's dot
    const GUTTER_NEAR = 14;     // the gutter lane nearest the controller
    const GUTTER_STEP = 10;
    const GUTTER_WIDE = 36;     // more than four wires share this width
    const NUDGE = [0, 3, -3, 4.5, -4.5];
    const onDot = (off) => Math.max(-FAN_MAX / 2, Math.min(FAN_MAX / 2, off));
    const TOGETHER = 1000;      // the price of two wires running together
    const TOGETHER_SHARED = 400;    // the same, for two wires on one terminal
    const CROSSING = 100;
    const STRAIGHT = 4;         // ends this nearly in line are drawn as one line

    // The price of one straight piece against another. Pieces: v (vertical),
    // p (its fixed coordinate), a..b (its extent).
    function pair(s, t, shared) {
        if (s.v !== t.v) {
            const v = s.v ? s : t;
            const h = s.v ? t : s;
            return v.p > h.a + 0.5 && v.p < h.b - 0.5 && h.p > v.a + 0.5 && h.p < v.b - 0.5 ? CROSSING : 0;
        }
        if (Math.min(s.b, t.b) - Math.max(s.a, t.a) <= -4) return 0;
        const d = Math.abs(s.p - t.p);
        if (d < (s.v ? 2.7 : 3)) return shared ? TOGETHER_SHARED : TOGETHER;
        return s.v ? (d < 8 ? 3 : 0) : (d < 20 ? (20 - d) / 3 : 0);
    }

    function create() {
        let mem = {};           // wire id -> { shape, top, bottom, slot, na, nb }
        let last = null;        // { asked, routes }: the same question twice has one answer

        function route(geo, wires, opts) {
            const o = opts || {};
            const asked = JSON.stringify([geo, wires]);
            if (!o.retouch && last && last.asked === asked) return last.routes;
            const n = wires.length;
            const shape = (w) => w.a.side + w.b.side;
            const next = {};
            const fresh = [];
            wires.forEach((w, i) => {
                const kept = mem[w.id];
                if (kept && kept.shape === shape(w)) next[w.id] = kept;
                else {
                    next[w.id] = { shape: shape(w), top: 0, bottom: 0, slot: 0, na: 0, nb: 0 };
                    fresh.push(i);
                }
            });
            mem = next;
            const st = wires.map((w) => mem[w.id]);
            const passes = wires.map((w) => w.a.side !== w.b.side);
            const uses = (i, ch) => passes[i] || wires[i].a.side === ch;

            // ── fixed for this call: the fans and the lanes' heights ────
            const onKey = {};
            wires.forEach((w, i) => ['a', 'b'].forEach((e) => {
                (onKey[w[e].key] = onKey[w[e].key] || []).push({ i: i, e: e });
            }));
            const fan = wires.map(() => ({ a: 0, b: 0 }));
            Object.keys(onKey).forEach((k) => {
                const list = onKey[k];
                const step = Math.min(FAN, FAN_MAX / Math.max(1, list.length - 1));
                const goes = (q) => (passes[q.i] ? -1e6 : wires[q.i][q.e === 'a' ? 'b' : 'a'].x);
                list.sort((p, q) => goes(p) - goes(q) || p.i - q.i);
                list.forEach((q, at) => { fan[q.i][q.e] = (at - (list.length - 1) / 2) * step; });
            });
            const laneY = (ch, lane) => {
                const y0 = geo[ch][0] + INSET;
                return y0 + lane * (geo[ch][1] - INSET - y0) / (LANES - 1);
            };
            const slots = Math.max(4, passes.filter(Boolean).length, ...st.map((q, i) => (passes[i] ? q.slot + 1 : 0)));
            const slotStep = Math.min(GUTTER_STEP, GUTTER_WIDE / (slots - 1));

            function points(i) {
                const w = wires[i];
                const s = st[i];
                const ax = w.a.x + onDot(fan[i].a + s.na);
                const bx = w.b.x + onDot(fan[i].b + s.nb);
                const ya = laneY(w.a.side, s[w.a.side]);
                if (!passes[i]) {
                    const bs = Math.abs(bx - ax) <= STRAIGHT ? ax : bx;
                    return [[ax, w.a.y], [ax, ya], [bs, ya], [bs, w.b.y]];
                }
                const gx = geo.gutterX - GUTTER_NEAR - s.slot * slotStep;
                const yb = laneY(w.b.side, s[w.b.side]);
                return [[ax, w.a.y], [ax, ya], [gx, ya], [gx, yb], [bx, yb], [bx, w.b.y]];
            }
            function pieces(i) {
                const p = points(i);
                const out = [];
                for (let k = 0; k < p.length - 1; k++) {
                    const v = k % 2 === 0;
                    const q = v ? 1 : 0;
                    out.push({ v: v, p: p[k][1 - q], a: Math.min(p[k][q], p[k + 1][q]), b: Math.max(p[k][q], p[k + 1][q]) });
                }
                return out;
            }
            const shared = wires.map((w) => wires.map((x) =>
                w.a.key === x.a.key || w.a.key === x.b.key || w.b.key === x.a.key || w.b.key === x.b.key));

            // ── choosing ────────────────────────────────────────────────
            const placed = wires.map((w, i) => fresh.indexOf(i) === -1);
            let drawn = wires.map((w, i) => pieces(i));

            function priceOf(i, mine) {
                const s = st[i];
                let sum = (s.na ? 1 : 0) + (s.nb ? 1 : 0);
                if (uses(i, 'top')) sum += Math.abs(s.top - (LANES - 1) / 2) * 0.01;
                if (uses(i, 'bottom')) sum += Math.abs(s.bottom - (LANES - 1) / 2) * 0.01;
                for (let j = 0; j < n; j++) {
                    if (j === i || !placed[j]) continue;
                    for (let k = 0; k < mine.length; k++) {
                        for (let m = 0; m < drawn[j].length; m++) sum += pair(mine[k], drawn[j][m], shared[i][j]);
                    }
                }
                return sum;
            }
            // Settle one wire: try each value of each of its choices in turn.
            function settle(i, nudge) {
                let best = priceOf(i, pieces(i));
                const start = best;
                const tryAll = (name, values) => {
                    let keep = st[i][name];
                    values.forEach((v) => {
                        st[i][name] = v;
                        const c = priceOf(i, pieces(i));
                        if (c < best - 1e-9) { best = c; keep = v; }
                    });
                    st[i][name] = keep;
                };
                const lanes = Array.from({ length: LANES }, (x, k) => k);
                if (uses(i, 'top')) tryAll('top', lanes);
                if (uses(i, 'bottom')) tryAll('bottom', lanes);
                if (passes[i]) {
                    tryAll('slot', Array.from({ length: slots }, (x, k) => k));
                    tryAll('top', lanes);
                    tryAll('bottom', lanes);
                }
                if (nudge) {
                    tryAll('na', NUDGE);
                    tryAll('nb', NUDGE);
                }
                drawn[i] = pieces(i);
                placed[i] = true;
                return best < start - 1e-9;
            }
            function sweep(list, nudge) {
                for (let r = 0; r < 6; r++) {
                    if (!list.map((i) => settle(i, nudge)).some(Boolean)) break;
                }
            }
            const total = () => wires.reduce((sum, w, i) => sum + priceOf(i, drawn[i]), 0) / 2;
            const clash = () => wires.map((w, i) => i).filter((i) => priceOf(i, drawn[i]) >= TOGETHER &&
                drawn.some((d, j) => j !== i && !shared[i][j] &&
                    drawn[i].some((p) => d.some((q) => pair(p, q, false) === TOGETHER))));

            function solveAll(tries) {
                let seed = 7;
                const pick = (k) => { seed = (seed * 16807) % 2147483647; return seed % k; };
                let best = null;
                const every = wires.map((w, i) => i);
                for (let r = 0; r < tries; r++) {
                    every.forEach((i) => {
                        Object.assign(st[i], { top: pick(LANES), bottom: pick(LANES), slot: pick(slots), na: 0, nb: 0 });
                        placed[i] = true;
                        drawn[i] = pieces(i);
                    });
                    sweep(every, false);
                    const c = total();
                    if (!best || c < best.c) best = { c: c, s: st.map((s) => Object.assign({}, s)) };
                }
                every.forEach((i) => { Object.assign(st[i], best.s[i]); drawn[i] = pieces(i); });
            }

            const redo = o.retouch === 'all' || fresh.length === n
                ? null
                : wires.map((w, i) => i).filter((i) => fresh.indexOf(i) !== -1 || (o.retouch || []).indexOf(wires[i].id) !== -1);
            if (n && !redo) solveAll(24);
            else if (redo) {
                redo.forEach((i) => { placed[i] = false; });
                redo.forEach((i) => settle(i, false));
                sweep(redo, false);
            }
            // Two wires still running together: let the ones just touched
            // shift on their terminals, then whoever is in the way move.
            if (clash().length) {
                const may = (redo || []).concat(wires.map((w, i) => i).filter((i) => (o.movable || []).indexOf(wires[i].id) !== -1));
                sweep(may, true);
                if (clash().length) sweep(clash(), true);
                if (clash().length && !o.movable) { solveAll(8); sweep(clash(), true); }
            }
            last = { asked: asked, routes: wires.map((w, i) => ({ id: w.id, points: points(i) })) };
            return last.routes;
        }

        return { route: route, forget: () => { mem = {}; last = null; } };
    }

    // How far a point is from a route.
    function distance(points, x, y) {
        let best = Infinity;
        for (let k = 0; k < points.length - 1; k++) {
            const p = points[k];
            const q = points[k + 1];
            const dx = Math.max(Math.min(p[0], q[0]) - x, 0, x - Math.max(p[0], q[0]));
            const dy = Math.max(Math.min(p[1], q[1]) - y, 0, y - Math.max(p[1], q[1]));
            best = Math.min(best, Math.hypot(dx, dy));
        }
        return best;
    }

    return { create: create, distance: distance };
})();

if (typeof window !== 'undefined') window.CWRouter = CWRouter;
