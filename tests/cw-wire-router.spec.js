// Engine-direct tests for /scripts/cw-wire-router.js, which chooses the
// wires' paths on /simulators/controller-wiring.html. Plain Node: the `page`
// fixture is unused.
//
// The router is loaded with new Function, not in a vm sandbox like the
// solver and the program host: its search reads globals in its inner loop,
// and a sandbox makes each of those reads slow enough to stall the test.

const fs   = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');
const { SAMPLES, eachLanding, wire } = require('./cw-samples');
const { wiresTogether } = require('./cw-wires-together');

const script = (file, name) => new Function(fs.readFileSync(
    path.join(__dirname, '..', 'html', 'scripts', file), 'utf8') + '\nreturn ' + name + ';')();
const CWRouter = script('cw-wire-router.js', 'CWRouter');
const CWProgram = script('cw-program-host.js', 'CWProgram');

// What is routed here: the sample panels, and each job as it opens (its own kit,
// in its own places) with a reference landing on it.
const PANELS = { ...SAMPLES };
eachLanding().forEach((l) => { PANELS[l.name] = { devices: CWProgram.JOBS[l.job].kit, wires: l.wires }; });

// ── the bench, as numbers ───────────────────────────────────────────
// Three sizes of it, read off the page: where the rails and the controller
// lie, and the x of each controller terminal.
const UPPER_PINS = 120.5;       // y of the terminals on the upper rail's cards
const RAIL_END = 130;           // the upper rail's lower edge
const LEFT = 52;                // both rails' and the controller's left edge
const CARD = 144;
const BENCHES = {
    '1366 x 768': {
        right: 964, bar: [228.5, 397.4], lower: 525.4,
        x: { bi1: 115.6, bi2: 236.9, ui1: 365.1, ui2: 493.7, ui3: 622.3, ui4: 750.8, 'com-a': 846.3, loop: 905.5,
            '24v': 83, '24com': 139, boc: 210.2, bo1: 291.5, bo2: 398.1, ao1: 533.3, ao2: 653.3, 'com-b': 749.8 },
    },
    '1280 x 800': {
        right: 1214, bar: [226, 394.8], lower: 519.6,
        x: { bi1: 115.6, bi2: 236.9, ui1: 448.4, ui2: 577, ui3: 705.6, ui4: 834.2, 'com-a': 1013, loop: 1155.5,
            '24v': 83, '24com': 139, boc: 272.7, bo1: 354, bo2: 460.6, ao1: 658.3, ao2: 778.3, 'com-b': 937.3 },
    },
    '1905 x 1000': {
        right: 1122.4, bar: [243.7, 410.4], lower: 558.2,
        x: { bi1: 115.8, bi2: 237.7, ui1: 419.1, ui2: 548.3, ui3: 677.7, ui4: 807.5, 'com-a': 956.2, loop: 1068.1,
            '24v': 82.8, '24com': 138.8, boc: 249, bo1: 330.6, bo2: 437.8, ao1: 612.8, ao2: 733.7, 'com-b': 869.5 },
    },
};
const TOP_EDGE = ['bi1', 'bi2', 'ui1', 'ui2', 'ui3', 'ui4', 'com-a', 'loop'];
// Each card's terminals, in px from the card's left edge.
const TWO = [36.5, 107.5];
const PINS = {
    xfmr: { hot: TWO[0], com: TWO[1] },
    therm10k: { l1: TWO[0], l2: TWO[1] },
    xmtr420: { plus: TWO[0], minus: TWO[1] },
    dryContact: { a: TWO[0], b: TWO[1] },
    relayFan: { l1: TWO[0], l2: TWO[1] },
    act010: { pwr: 18.75, com: 54.25, sig: 89.75, scom: 125.25 },
    lowLimit: { a: 20, b: 50, c: 94, d: 124 },
    ductSmoke: { a: 20, b: 50, c: 94, d: 124 },
};

// A panel's wires as the page hands them to route(), and the bench's shape.
function measured(key, size, moved) {
    const b = BENCHES[size];
    const at = ([node, term]) => {
        const name = node + '|' + term;
        if (node === 'ctlr') {
            const top = TOP_EDGE.includes(term);
            return { x: b.x[term], y: b.bar[top ? 0 : 1], side: top ? 'top' : 'bottom', key: name };
        }
        const d = { ...PANELS[key].devices[+node.slice(1)], ...(moved && moved[node]) };
        return {
            x: LEFT + d.at * (b.right - LEFT - CARD) + PINS[d.type][term],
            y: d.rail === 'top' ? UPPER_PINS : b.lower + 9.5,
            side: d.rail, key: name,
        };
    };
    return {
        geo: { top: [RAIL_END, b.bar[0]], bottom: [b.bar[1], b.lower], gutterX: LEFT },
        wires: PANELS[key].wires.map(wire).map((w) => ({ id: w.id, a: at(w.a), b: at(w.b) })),
    };
}

// Four wires dragged to a column where three already stand: more than can be
// drawn apart there, so the clash cannot be settled and the full solve, with
// its seeded shuffles, runs to its end. Four others stand well clear of it.
const channel = { top: [130, 230], bottom: [400, 525], gutterX: 52 };
const inTop = (id, x1, x2) => ({
    id,
    a: { x: x1, y: 120.5, side: 'top', key: id + 'a' },
    b: { x: x2, y: 230, side: 'top', key: id + 'b' },
});
const clear = [inTop('c1', 600, 760), inTop('c2', 640, 720), inTop('c3', 700, 860), inTop('c4', 800, 900)];
const standing = [...clear, inTop('w1', 300, 100), inTop('w2', 300.4, 140), inTop('w3', 300.8, 180)];
const dragged = (x, gap) => ['m1', 'm2', 'm3', 'm4'].map((id, i) => inTop(id, x + i * gap, 220 + i * 45));
const apart = [...standing, ...dragged(420, 40)];
const crowded = [...standing, ...dragged(300.2, 0.4)];

const plain = (x) => JSON.parse(JSON.stringify(x));
const every = Object.keys(PANELS).flatMap((key) => Object.keys(BENCHES).map((size) => [key, size]));

// The height or heights at which a wire runs its lanes.
const lanes = (r) => (r.points.length === 4 ? [r.points[1][1]] : [r.points[1][1], r.points[3][1]]);

test.describe('cw-wire-router: the measure of two wires running together', () => {

    test('it flags two wires on one lane, and neither two a little apart nor two that cross', () => {
        const run = (id, y) => ({ id, points: [[100, 0], [100, y], [300, y], [300, 200]] });
        const beside = (id, dx, y) => ({ id, points: [[100 + dx, 0], [100 + dx, y], [300 + dx, y], [300 + dx, 200]] });
        // one lane, their ends well apart
        expect(wiresTogether([run('a', 80), beside('b', 40, 80)])).toEqual([['a', 'b']]);
        // the same two, 3px apart
        expect(wiresTogether([run('a', 80), beside('b', 40, 83)])).toEqual([]);
        // one column, on two lanes
        expect(wiresTogether([run('a', 80), run('b', 120)])).toEqual([['a', 'b']]);
        // two that only cross
        expect(wiresTogether([
            { id: 'a', points: [[0, 50], [200, 50]] },
            { id: 'b', points: [[100, 0], [100, 100]] },
        ])).toEqual([]);
        // two on one line, end to end
        expect(wiresTogether([
            { id: 'a', points: [[0, 50], [100, 50]] },
            { id: 'b', points: [[95, 50], [200, 50]] },
        ])).toEqual([]);
    });
});

test.describe('cw-wire-router: the sample panels and the jobs', () => {

    test('each wire leaves and enters vertically on a lane, and passes the controller in the gutter', () => {
        let passing = 0;
        for (const [key, size] of every) {
            const { geo, wires } = measured(key, size);
            const routes = CWRouter.create().route(geo, wires);
            expect(routes.map((r) => r.id), key).toEqual(wires.map((w) => w.id));
            routes.forEach((r, i) => {
                const at = key + ' ' + size + ' ' + r.id;
                const { a, b } = wires[i];
                const p = r.points;
                const passes = a.side !== b.side;
                expect(p, at).toHaveLength(passes ? 6 : 4);
                // vertical, horizontal, vertical, …
                p.slice(1).forEach((q, k) => {
                    expect(q[k % 2], at + ', piece ' + k).toBe(p[k][k % 2]);
                });
                // from terminal to terminal, on each terminal's dot (6 is half
                // of it, and 4 the most a nearly straight wire is pulled over)
                [[p[0], a], [p[p.length - 1], b]].forEach(([q, t]) => {
                    expect(q[1], at).toBe(t.y);
                    expect(Math.abs(q[0] - t.x), at).toBeLessThanOrEqual(6 + 4);
                });
                // each lane inside the channel its terminal faces
                const inside = (y, side) => {
                    expect(y, at).toBeGreaterThan(geo[side][0]);
                    expect(y, at).toBeLessThan(geo[side][1]);
                };
                inside(p[1][1], a.side);
                inside(p[p.length - 2][1], b.side);
                if (passes) {
                    passing += 1;
                    expect(p[2][0], at + ' in the gutter').toBeLessThan(geo.gutterX);
                    expect(p[2][0], at + ' on the bench').toBeGreaterThan(0);
                }
            });
        }
        expect(passing, 'sanity: some wires go round the controller').toBeGreaterThan(0);
    });

    test('no two wires run together', () => {
        for (const [key, size] of every) {
            const { geo, wires } = measured(key, size);
            expect.soft(wiresTogether(CWRouter.create().route(geo, wires)), key + ' ' + size).toEqual([]);
        }
    });

    test('the same steps draw the same way', () => {
        for (const [key, size] of every) {
            const { geo, wires } = measured(key, size);
            const [one, two] = [CWRouter.create(), CWRouter.create()];
            for (const n of [1, 5, wires.length]) {
                expect(plain(one.route(geo, wires.slice(0, n))), key + ' ' + size)
                    .toEqual(plain(two.route(geo, wires.slice(0, n))));
            }
            const before = plain(one.route(geo, wires));
            expect(plain(one.route(geo, wires)), key + ' ' + size + ', asked again').toEqual(before);
        }
        const hard = () => plain(CWRouter.create().route(channel, crowded));
        expect(hard(), 'where the full solve runs').toEqual(hard());
    });
});

test.describe('cw-wire-router: what is kept from call to call', () => {

    test('where no two wires run together, a wire not in retouch keeps its lane', () => {
        const router = CWRouter.create();
        const before = measured('safeties', '1366 x 768');
        const was = plain(router.route(before.geo, before.wires));
        // the fan's card slides along its rail, and its two wires are retouched
        const after = measured('safeties', '1366 x 768', { D5: { at: 0.42 } });
        const own = after.wires.filter((w) => /^D5\|/.test(w.a.key) || /^D5\|/.test(w.b.key)).map((w) => w.id);
        expect(own, 'sanity').toHaveLength(2);
        const now = plain(router.route(after.geo, after.wires, { retouch: own }));
        expect(wiresTogether(now), 'sanity: nothing had to move out of the way').toEqual([]);
        now.forEach((r, i) => {
            if (!own.includes(r.id)) expect(lanes(r), r.id).toEqual(lanes(was[i]));
        });
        // and a wire that is added leaves the others where they are
        const more = [...after.wires, {
            id: 'new',
            a: { x: 440.6, y: after.wires[0].b.y, side: 'bottom', key: 'ctlr|spare' },
            b: { x: 900, y: 534.9, side: 'bottom', key: 'spare' },
        }];
        const added = plain(router.route(after.geo, more));
        now.forEach((r, i) => expect(lanes(added[i]), r.id + ', after one is added').toEqual(lanes(r)));
    });

    test('forget() drops the lanes', () => {
        const { geo, wires } = measured('safeties', '1366 x 768');
        const fresh = plain(CWRouter.create().route(geo, wires));
        // wired one at a time, each wire keeps the lane it first took
        const router = CWRouter.create();
        wires.forEach((w, i) => router.route(geo, wires.slice(0, i + 1)));
        const kept = plain(router.route(geo, wires));
        expect(kept, 'sanity: the kept lanes are not the ones a fresh start picks').not.toEqual(fresh);
        router.forget();
        expect(plain(router.route(geo, wires))).toEqual(fresh);
    });

    test('a call that gives `movable` never starts the full solve', () => {
        const drag = (opts) => {
            const router = CWRouter.create();
            clear.forEach((c, i) => router.route(channel, clear.slice(0, i + 1)));
            const was = plain(router.route(channel, apart));
            expect(wiresTogether(was), 'sanity: no clash before the drag').toEqual([]);
            const now = plain(router.route(channel, crowded, opts));
            const clashing = new Set(wiresTogether(now).flat());
            expect(clashing.size, 'sanity: the column still clashes').toBeGreaterThan(0);
            clear.forEach((c) => expect(clashing.has(c.id), 'sanity: ' + c.id + ' is clear of it').toBe(false));
            return clear.map((c, i) => [lanes(was[i]), lanes(now[i])]);
        };
        drag({ movable: ['m1', 'm2', 'm3', 'm4'] }).forEach(([was, now], i) => expect(now, clear[i].id).toEqual(was));
        // Without it the full solve runs, and it does move them.
        expect(drag().some(([was, now]) => String(was) !== String(now)), 'sanity: the full solve moves a clear wire').toBe(true);
    });
});

test.describe('cw-wire-router: ends and distances', () => {

    test('wires landed on one terminal fan out on it', () => {
        const { geo, wires } = measured('ahu', '1366 x 768');
        const routes = CWRouter.create().route(geo, wires);
        const startsOn = {};
        wires.forEach((w, i) => {
            const p = routes[i].points;
            [[w.a, p[0]], [w.b, p[p.length - 1]]].forEach(([t, q]) => {
                (startsOn[t.key] = startsOn[t.key] || []).push({ off: q[0] - t.x });
            });
        });
        const shared = Object.entries(startsOn).filter(([, list]) => list.length > 1);
        expect(shared.map(([key]) => key).sort()).toEqual(['ctlr|24com', 'ctlr|24v']);
        for (const [key, list] of shared) {
            const xs = list.map((q) => q.off).sort((a, b) => a - b);
            xs.slice(1).forEach((x, i) => expect(x - xs[i], key).toBeGreaterThan(3));
            expect(xs[xs.length - 1] - xs[0], key + ', no wider than the dot').toBeLessThanOrEqual(12);
        }
    });

    test('distance() is 0 on a route and the straight-line distance off it', () => {
        const points = [[100, 0], [100, 50], [300, 50], [300, 120]];
        expect(CWRouter.distance(points, 100, 20)).toBe(0);
        expect(CWRouter.distance(points, 210, 50)).toBe(0);
        expect(CWRouter.distance(points, 210, 58)).toBe(8);
        expect(CWRouter.distance(points, 90, 20)).toBe(10);
        expect(CWRouter.distance(points, 303, 124)).toBe(5);        // past the end: 3 across, 4 down
    });
});
