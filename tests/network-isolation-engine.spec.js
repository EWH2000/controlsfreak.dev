// Engine-direct tests for /scripts/network-isolation-engine.js — the rules
// of the find-the-fault game on the hidden page
// /simulators/network-fault-isolation.html. Lives under tests/*.spec.js so
// the same `npm test` (Playwright) runner picks it up: Playwright workers
// are Node processes, and the `page` fixture is simply unused here. Same vm
// loader as bus-isolation-engine.spec.js: the engine ends in
// `const NetworkIsolation = (function () { … })();` plus a window guard,
// so a trailing `; NetworkIsolation;` makes runInNewContext hand it back.
//
// The page is hidden (noindex, no canonical), so no manifest sweep walks
// it, and every sentence the game prints is instructional prose. This file
// is where the rules and the words are held to the build spec.
//
// THE NUMBERS. Tests are numbered as the build spec's engine-test table
// numbers them, so each build step adds its own in order. The pinned
// figures (34 and 109 deals, the opening shifts, the repair-loop counts,
// the reach seeds, the largest step) are the build spec's. Where a test
// re-derives something, it does so from the spec's own rules written out
// here, never by calling back into the function under test.
//
// check(cond, message) is expect()'s cheap cousin for sweeps: it counts
// checks and collects failures, and every sweep ends on real expect()s
// against the failure list and the counters, which is what proves the
// loop ran at all. Playwright's expect() records every call as a test
// step, which is ruinous in a sweep (bus-isolation-engine.spec.js has the
// measurement).

const fs   = require('node:fs');
const path = require('node:path');
const vm   = require('node:vm');
const { test, expect } = require('@playwright/test');

const ENGINE = path.join(__dirname, '..', 'html', 'scripts', 'network-isolation-engine.js');
const src = fs.readFileSync(ENGINE, 'utf8');
const NI = vm.runInNewContext(src + '\n; NetworkIsolation;', {});

// Objects made inside the vm carry that realm's prototypes, which
// toEqual's type check would trip on. Everything the engine returns is
// plain data, so a JSON round trip normalises it.
const plain = (v) => JSON.parse(JSON.stringify(v));

// Key-sorted JSON, for deep equality inside a sweep.
const canon = (v) => JSON.stringify(v, (key, val) => (
    val && typeof val === 'object' && !Array.isArray(val)
        ? Object.keys(val).sort().reduce((o, k) => { o[k] = val[k]; return o; }, {})
        : val));

function checker() {
    const state = { checks: 0, failed: 0, failures: [] };
    state.check = (cond, message) => {
        state.checks += 1;
        if (cond) return true;
        state.failed += 1;
        if (state.failures.length < 25) state.failures.push(typeof message === 'function' ? message() : String(message));
        return false;
    };
    return state;
}

function finish(c, checks) {
    expect(c.failures).toEqual([]);
    expect(c.failed).toBe(0);
    if (checks === undefined) expect(c.checks).toBeGreaterThan(0);
    else expect(c.checks).toBe(checks);
}

function isDeepFrozen(o) {
    if (!o || typeof o !== 'object') return true;
    if (!Object.isFrozen(o)) return false;
    return Object.keys(o).every((k) => isDeepFrozen(o[k]));
}

const SEEDS = 2000;
const TRUNKS = ['A', 'B', 'C'];
const fault = (kind, net, at) => ({ kind, net, at });
const faultText = (f) => f.kind + ' ' + f.net + ' ' + f.at;

// The spec's DECKS and range(), written out here so the derived lists and
// the raw draws are the spec's, not the engine's.
const SPEC_DECKS = {
    1: [{ kind: 'break', net: 'A' }, { kind: 'break', net: 'A' }, { kind: 'break', net: 'B' },
        { kind: 'break', net: 'B' }, { kind: 'break', net: 'C' }, { kind: 'break', net: 'IPC' }],
    2: [{ kind: 'break', net: 'trunk' }, { kind: 'break', net: 'trunk' }, { kind: 'trunk-dark', net: 'trunk' },
        { kind: 'unpowered', net: 'trunk' }, { kind: 'talker', net: 'trunk' }, { kind: 'router', net: null }],
};
const ROUTE_LENGTH = { A: 12, B: 20, C: 6, IPC: 4, IPR: 4 };
function specRange(kind, net) {
    if (kind === 'router') return null;
    const n = ROUTE_LENGTH[net];
    if (kind === 'break') return [1, n - 2];
    if (kind === 'trunk-dark') return [0, 0];
    if (kind === 'unpowered') return [0, n - 2];
    return [0, n - 1];
}

// ── 2.2's controller table, row by row ─────────────────────────────────
const CELLS = [['N', 0], ['N', 1], ['N', 2], ['S', 2], ['S', 1], ['S', 0]];
function expectedControllers() {
    const rows = [];
    const unit = (id, net, wing, row, col, address, tag) => rows.push(
        { id, net, level: 'R', wing, row, col, kind: 'unit', label: id, short: id, address, tag, added: 1 });
    unit('RTU-1', 'IPC', 'W', 'N', 0, '10.0.9.11', '.11');
    unit('RTU-2', 'IPC', 'W', 'N', 1, '10.0.9.12', '.12');
    unit('RTU-3', 'IPC', 'W', 'S', 1, '10.0.9.13', '.13');
    unit('RTU-4', 'IPC', 'W', 'S', 0, '10.0.9.14', '.14');
    unit('AHU-1', 'IPR', 'E', 'N', 0, '10.0.9.21', '.21');
    unit('AHU-2', 'IPR', 'E', 'N', 1, '10.0.9.22', '.22');
    unit('AHU-3', 'IPR', 'E', 'S', 1, '10.0.9.23', '.23');
    unit('AHU-4', 'IPR', 'E', 'S', 0, '10.0.9.24', '.24');
    const wing = (first, net, level, w, macs, added) => {
        for (let i = 0; i < 6; i++) {
            const id = String(first + i);
            const mac = 'MAC ' + macs[i];
            rows.push({ id, net, level, wing: w, row: CELLS[i][0], col: CELLS[i][1], kind: 'room',
                label: 'Room ' + id, short: id, address: mac, tag: mac, added });
        }
    };
    wing(301, 'C', 'F3', 'W', [1, 2, 3, 4, 5, 6], 1);
    wing(307, 'A', 'F3', 'E', [7, 8, 9, 10, 11, 12], 1);
    wing(201, 'B', 'F2', 'W', [7, 8, 9, 10, 11, 12], 1);
    wing(207, 'B', 'F2', 'E', [13, 14, 15, 16, 17, 18], 2);
    wing(101, 'B', 'F1', 'W', [1, 2, 3, 4, 5, 6], 1);
    wing(107, 'A', 'F1', 'E', [6, 5, 4, 3, 2, 1], 1);
    rows.push({ id: 'B-1', net: 'B', level: 'B', wing: 'W', row: 'S', col: 0, kind: 'panel',
        label: 'Panel B-1', short: 'B-1', address: 'MAC 30', tag: 'MAC 30', added: 2 });
    rows.push({ id: 'B-2', net: 'B', level: 'B', wing: 'E', row: 'S', col: 0, kind: 'panel',
        label: 'Panel B-2', short: 'B-2', address: 'MAC 31', tag: 'MAC 31', added: 2 });
    return rows;
}

test.describe('network-isolation engine', () => {

    // ── 1 ──────────────────────────────────────────────────────────────
    test('1: one global, pure', () => {
        const lines = src.split('\n');
        const codeLines = lines.filter((l) => !/^\s*\/\//.test(l));
        const code = codeLines.join('\n');
        expect(code.length, 'sanity: the engine source was read').toBeGreaterThan(2000);
        expect(code.includes('/*'), 'comments are // lines, so the scan below sees all code').toBe(false);
        for (const banned of ['document', 'localStorage', 'sessionStorage', 'indexedDB', 'cookie',
            'setTimeout', 'setInterval', 'requestAnimationFrame', 'Math.random', 'Date', 'navigator', 'fetch']) {
            expect(code.includes(banned), 'the engine must not reference ' + banned).toBe(false);
        }
        // The one sanctioned mention of `window` is the export guard, the last line.
        expect(code.match(/\bwindow\b/g)).toHaveLength(2);
        const nonBlank = codeLines.filter((l) => l.trim() !== '');
        const last = nonBlank[nonBlank.length - 1];
        expect(last.match(/\bwindow\b/g)).toHaveLength(2);
        expect(last).toBe("if (typeof window !== 'undefined') { window.NetworkIsolation = NetworkIsolation; }");
        expect(nonBlank[0], "'use strict' is the first statement").toBe("'use strict';");

        const bare = {};
        vm.runInNewContext(src, bare);
        expect(Object.keys(bare), 'nothing leaks onto a bare global').toEqual([]);

        const ctx = { window: {} };
        vm.runInNewContext(src, ctx);
        expect(Object.keys(ctx.window)).toEqual(['NetworkIsolation']);
        expect(Object.keys(ctx), 'no property leaks onto the global object').toEqual(['window']);
    });

    // ── 2 ──────────────────────────────────────────────────────────────
    test('2: the building', () => {
        const B = NI.BUILDING;
        expect(B.controllers).toHaveLength(46);
        expect(B.nets).toHaveLength(5);
        expect(B.heads).toHaveLength(2);
        expect(B.levels).toHaveLength(5);
        expect(plain(B.eras)).toEqual([{ id: 1, name: 'Original build' }, { id: 2, name: 'East wing job' }]);
        expect(plain(B.levels)).toEqual([
            { id: 'R',  name: 'Roof',     lower: 'the roof' },
            { id: 'F3', name: 'Floor 3',  lower: 'floor 3' },
            { id: 'F2', name: 'Floor 2',  lower: 'floor 2' },
            { id: 'F1', name: 'Floor 1',  lower: 'floor 1' },
            { id: 'B',  name: 'Basement', lower: 'the basement' },
        ]);
        expect(plain(B.heads)).toEqual([
            { id: 'ROUTER', kind: 'router', level: 'F1', label: 'Router', short: 'the router', cap: 'The router', detail: 'trunks A, B and C' },
            { id: 'SWITCH', kind: 'switch', level: 'R',  label: 'Switch', short: 'the switch', cap: 'The switch', detail: 'the IP runs' },
        ]);
        expect(plain(B.nets)).toEqual([
            { id: 'A',   kind: 'mstp', topology: 'chain', head: 'ROUTER', title: 'Trunk A',  name: 'Trunk A',      wire: 'trunk', era: 1,
              route: ['112', '111', '110', '109', '108', '107', '307', '308', '309', '310', '311', '312'], history: {} },
            { id: 'B',   kind: 'mstp', topology: 'chain', head: 'ROUTER', title: 'Trunk B',  name: 'Trunk B',      wire: 'trunk', era: 2,
              route: ['101', '102', '103', '104', '105', '106', 'B-1', 'B-2',
                      '212', '211', '210', '209', '208', '207', '201', '202', '203', '204', '205', '206'],
              history: { 1: ['101', '102', '103', '104', '105', '106', '201', '202', '203', '204', '205', '206'] } },
            { id: 'C',   kind: 'mstp', topology: 'chain', head: 'ROUTER', title: 'Trunk C',  name: 'Trunk C',      wire: 'trunk', era: 1,
              route: ['301', '302', '303', '304', '305', '306'], history: {} },
            { id: 'IPC', kind: 'ip',   topology: 'chain', head: 'SWITCH', title: 'IP chain', name: 'the IP chain', wire: 'cable', era: 1,
              route: ['RTU-1', 'RTU-2', 'RTU-3', 'RTU-4'], history: {} },
            { id: 'IPR', kind: 'ip',   topology: 'ring',  head: 'SWITCH', title: 'IP ring',  name: 'the IP ring',  wire: 'cable', era: 1,
              route: ['AHU-1', 'AHU-2', 'AHU-3', 'AHU-4'], history: {} },
        ]);
        expect(B.nets.map((n) => n.route.length)).toEqual([12, 20, 6, 4, 4]);

        // Every row of 2.2's table, field by field and in building order:
        // the MAC rows included (Trunk A's follow its wire, so 112 is MAC 1).
        expect(plain(B.controllers)).toEqual(expectedControllers());

        const c = checker();
        const onRoutes = {};
        B.nets.forEach((n) => n.route.forEach((id) => { (onRoutes[id] = onRoutes[id] || []).push(n.id); }));
        const cells = new Set();
        const addresses = {};
        for (const row of B.controllers) {
            c.check((onRoutes[row.id] || []).length === 1, () => row.id + ' is on ' + (onRoutes[row.id] || []).length + ' routes');
            c.check(onRoutes[row.id] && onRoutes[row.id][0] === row.net, () => row.id + ' says net ' + row.net + ' but its route is ' + onRoutes[row.id]);
            const cell = [row.level, row.wing, row.row, row.col].join(' ');
            c.check(!cells.has(cell), () => row.id + ' shares the cell ' + cell);
            cells.add(cell);
            const addr = row.net + ' ' + row.address;
            c.check(!addresses[addr], () => row.id + ' shares ' + row.address + ' on ' + row.net + ' with ' + addresses[addr]);
            addresses[addr] = row.id;
        }
        // Nothing on a route that is not a controller row.
        const ids = new Set(B.controllers.map((r) => r.id));
        Object.keys(onRoutes).forEach((id) => c.check(ids.has(id), () => id + ' is on a route and is not a controller'));
        finish(c, 46 * 4 + 46);

        // The same MAC on more than one trunk is the point (2.2's notes).
        const mac3 = B.controllers.filter((r) => r.address === 'MAC 3').map((r) => r.id).sort();
        expect(mac3).toEqual(['103', '110', '303']);

        expect(isDeepFrozen(B), 'BUILDING is deep-frozen').toBe(true);
        expect(Object.isFrozen(B.nets[1].history[1])).toBe(true);
    });

    // ── 3 ──────────────────────────────────────────────────────────────
    test('3: eras', () => {
        expect(plain(NI.routeAt('B', 1))).toEqual(['101', '102', '103', '104', '105', '106',
            '201', '202', '203', '204', '205', '206']);
        for (const net of NI.BUILDING.nets) {
            expect(plain(NI.routeAt(net.id, 2)), net.id + ' in era 2').toEqual(plain(net.route));
        }
        // Era 1 routes hold only controllers that went in in era 1.
        const added = {};
        NI.BUILDING.controllers.forEach((r) => { added[r.id] = r.added; });
        let seen = 0;
        for (const net of NI.BUILDING.nets) {
            for (const id of NI.routeAt(net.id, 1)) {
                expect(added[id], id + ' is on ' + net.id + ' in era 1').toBe(1);
                seen += 1;
            }
        }
        expect(seen, 'era 1 is the 46 less the eight the east wing job added').toBe(38);
        // routeAt hands back a copy: a caller cannot reach the frozen data.
        const r = NI.routeAt('A', 2);
        r.push('x');
        expect(NI.routeAt('A', 2)).toHaveLength(12);
    });

    // ── 4 ──────────────────────────────────────────────────────────────
    test('4: prints', () => {
        expect(plain(NI.BUILDING.prints)).toEqual({
            'asbuilt-a': { title: 'Trunk A drawing', legend: 'Trunk A, as built', style: 'a', drawnIn: 1,
                runs: [{ net: 'A', stations: ['ROUTER', '112', '111', '110', '109', '108', '107',
                                              '307', '308', '309', '310', '311', '312', 'END'] }] },
            'asbuilt-b': { title: 'Trunk B drawing', legend: 'Trunk B, as built after the east wing job', style: 'b', drawnIn: 2,
                runs: [{ net: 'B', stations: ['ROUTER', '101', '102', '103', '104', '105', '106', 'B-1', 'B-2',
                                              '212', '211', '210', '209', '208', '207',
                                              '201', '202', '203', '204', '205', '206', 'END'] }] },
            'asbuilt-c': { title: 'Trunk C drawing', legend: 'Trunk C, as built', style: 'c', drawnIn: 1,
                runs: [{ net: 'C', stations: ['ROUTER', '301', '302', '303', '304', '305', '306', 'END'] }] },
            'ip':        { title: 'IP drawing', legend: 'IP chain and IP ring, as built', style: 'ip', drawnIn: 1,
                runs: [{ net: 'IPC', stations: ['SWITCH', 'RTU-1', 'RTU-2', 'RTU-3', 'RTU-4', 'END'] },
                       { net: 'IPR', stations: ['SWITCH', 'AHU-1', 'AHU-2', 'AHU-3', 'AHU-4', 'SWITCH'] }] },
            'orig-b':    { title: 'Original drawing', legend: 'Original controls drawing (before the east wing job)', style: 'orig', drawnIn: 1,
                runs: [{ net: 'B', stations: ['ROUTER', '101', '102', '103', '104', '105', '106',
                                              '201', '202', '203', '204', '205', '206', 'END'] }] },
            'retro-b':   { title: 'Retrofit sketch', legend: 'Retrofit sketch (east wing and boiler room)', style: 'retro', drawnIn: 2,
                runs: [{ net: 'B', stations: [{ open: 'from existing trunk' }, 'B-1', 'B-2',
                                              '212', '211', '210', '209', '208', '207', { open: 'to existing trunk' }] }] },
        });

        // 5.4's table.
        const table = {
            'asbuilt-a': [true, true], 'asbuilt-b': [true, true], 'asbuilt-c': [true, true], 'ip': [true, true],
            'orig-b': [true, false], 'retro-b': [true, false],
        };
        expect(Object.keys(NI.BUILDING.prints).sort()).toEqual(Object.keys(table).sort());
        for (const [id, [honest, complete]] of Object.entries(table)) {
            expect(NI.printHonest(id), id + ' honest').toBe(honest);
            expect(NI.printComplete(id), id + ' complete').toBe(complete);
            // A print object answers the same as its id.
            expect(NI.printHonest(plain(NI.BUILDING.prints[id])), id + ' honest, as an object').toBe(honest);
            expect(NI.printComplete(plain(NI.BUILDING.prints[id])), id + ' complete, as an object').toBe(complete);
        }

        // No level may offer a print that is not honest. Levels 1 and 2
        // offer only complete ones. Every print a level offers is a print.
        let offered = 0;
        for (const level of NI.LEVELS) {
            const prints = level.evidence.filter((e) => e !== 'list' && e !== 'addresses');
            expect(prints.length, 'level ' + level.id + ' offers prints').toBeGreaterThan(0);
            for (const id of prints) {
                expect(Object.prototype.hasOwnProperty.call(NI.BUILDING.prints, id), id + ' is a print').toBe(true);
                expect(NI.printHonest(id), 'level ' + level.id + ' offers ' + id + ', which must be honest').toBe(true);
                if (level.id === 1 || level.id === 2) {
                    expect(NI.printComplete(id), 'level ' + level.id + ' offers ' + id + ', which must be complete').toBe(true);
                }
                offered += 1;
            }
        }
        expect(offered).toBe(8);
    });

    // ── 5 ──────────────────────────────────────────────────────────────
    test('5: probes on honesty', () => {
        // 6.4 probe 2. Each probe is a doctored copy that must fail, so a
        // check that always said "honest" could not pass this test.
        const asbuiltB = plain(NI.BUILDING.prints['asbuilt-b']);
        expect(NI.printHonest(asbuiltB), 'the copy is honest before it is doctored').toBe(true);

        // Two stations swapped: every swap of two controller stations.
        const st = asbuiltB.runs[0].stations;
        const c = checker();
        for (let i = 1; i < st.length - 1; i++) {
            for (let j = i + 1; j < st.length - 1; j++) {
                const copy = plain(asbuiltB);
                const s = copy.runs[0].stations;
                const t = s[i]; s[i] = s[j]; s[j] = t;
                c.check(NI.printHonest(copy) === false, () => 'asbuilt-b with ' + st[i] + ' and ' + st[j] + ' swapped is honest');
                c.check(NI.printComplete(copy) === false, () => 'asbuilt-b with ' + st[i] + ' and ' + st[j] + ' swapped is complete');
            }
        }
        // Every pair of the 20 controller stations, two checks each.
        finish(c, 190 * 2);

        // A run of one controller between two open markers, on the wrong net.
        const lone = { title: 'Probe', legend: 'Probe', style: 'probe', drawnIn: 2,
            runs: [{ net: 'B', stations: [{ open: 'x' }, '305', { open: 'y' }] }] };
        expect(NI.printHonest(lone), '305 is not on Trunk B').toBe(false);
        // The same shape with a controller that is on Trunk B is honest and not complete.
        const fair = plain(lone);
        fair.runs[0].stations[1] = '209';
        expect(NI.printHonest(fair)).toBe(true);
        expect(NI.printComplete(fair)).toBe(false);

        // An 'END' that is not straight after the run's last controller.
        const shortEnd = plain(NI.BUILDING.prints['asbuilt-c']);
        shortEnd.runs[0].stations = ['ROUTER', '301', '302', '303', 'END'];
        expect(NI.printHonest(shortEnd), 'Trunk C does not end at 303').toBe(false);

        // orig-b: honest, and not complete.
        expect(NI.printHonest('orig-b')).toBe(true);
        expect(NI.printComplete('orig-b')).toBe(false);
        // The same stations dated era 2 are not honest: 106 does not lead to 201 now.
        const redated = plain(NI.BUILDING.prints['orig-b']);
        redated.drawnIn = 2;
        expect(NI.printHonest(redated)).toBe(false);

        // The quote, and a copy with room 106 added to its list.
        expect(plain(NI.BUILDING.quotes)).toEqual({
            'owner-east-wing': {
                who: 'Building owner',
                text: 'The east wing boxes went in the same winter as the new boilers. Same crew did both.',
                asserts: [{ sameEra: ['207', '208', '209', '210', '211', '212', 'B-1', 'B-2'] }],
            },
        });
        expect(NI.quoteHolds('owner-east-wing')).toBe(true);
        const quote = plain(NI.BUILDING.quotes['owner-east-wing']);
        expect(NI.quoteHolds(quote)).toBe(true);
        quote.asserts[0].sameEra.push('106');
        expect(NI.quoteHolds(quote), 'room 106 went in in era 1').toBe(false);
    });

    // ── 6 ──────────────────────────────────────────────────────────────
    test('6: rng, splitsFor', () => {
        const next = NI.rng(1);
        expect(next()).toBe(0.6270739405881613);
        expect(next()).toBe(0.002735721180215478);
        expect(next()).toBe(0.5274470399599522);
        expect([1, 2, 6, 12, 20].map((n) => NI.splitsFor(n))).toEqual([0, 1, 3, 4, 5]);
        // seed >>> 0: a seed is read as an unsigned 32-bit value.
        expect(NI.rng(4294967297)()).toBe(0.6270739405881613);
    });

    // ── 7 ──────────────────────────────────────────────────────────────
    test('7: listText', () => {
        const table = [
            [['209', '208', '207', '201', '202', '203', '204', '205', '206'], '209 to 207 and 201 to 206'],
            [['101', '102', '103', '104', '105', '106', 'B-1', 'B-2', '212'], '101 to 106, B-1, B-2 and 212'],
            [['208', '207'], '208 and 207'],
            [['RTU-3', 'RTU-4'], 'RTU-3 and RTU-4'],
            [['311'], '311'],
        ];
        for (const [ids, text] of table) expect(NI.listText(ids), ids.join(' ')).toBe(text);
    });

    // ── 8 ──────────────────────────────────────────────────────────────
    test('8: printText, notes', () => {
        expect(NI.printText('asbuilt-a')).toBe(
            'Trunk A drawing: the router, 112 to 107, up the riser to floor 3, 307 to 312, end of run.');
        expect(NI.printText('asbuilt-b')).toBe(
            'Trunk B drawing: the router, 101 to 106, down the riser to the basement, B-1, B-2, up the riser to floor 2, 212 to 207, 201 to 206, end of run.');
        expect(NI.printText('asbuilt-c')).toBe(
            'Trunk C drawing: the router, up the riser to floor 3, 301 to 306, end of run.');
        expect(NI.printText('ip')).toBe(
            'IP drawing: the switch, RTU-1 to RTU-4, end of run. Then the switch, AHU-1 to AHU-4, back to the switch.');
        expect(NI.printText('retro-b')).toBe(
            'Retrofit sketch: from existing trunk, B-1, B-2, up the riser to floor 2, 212 to 207, to existing trunk.');
        // A drawing's words join with commas only: no 'and' anywhere.
        for (const id of Object.keys(NI.BUILDING.prints)) {
            expect(NI.printText(id), id).not.toMatch(/\band\b/);
        }

        const all = ['asbuilt-a', 'asbuilt-b', 'asbuilt-c', 'ip'];
        expect(plain(NI.notes('F1', all))).toEqual([
            'Trunk A drawing: goes up the riser to floor 3.',
            'Trunk B drawing: goes down the riser to the basement.',
            'Trunk B drawing: also passes up the riser here, from the basement to floor 2.',
            'Trunk C drawing: goes up the riser to floor 3.',
            'IP drawing: nothing on this level.',
        ]);
        expect(plain(NI.notes('F2', all))).toEqual([
            'Trunk A drawing: only passes through the riser on this level.',
            'Trunk B drawing: comes up the riser from the basement.',
            'Trunk C drawing: only passes through the riser on this level.',
            'IP drawing: nothing on this level.',
        ]);
        expect(plain(NI.notes('R', all))).toEqual([
            'Trunk A drawing: nothing on this level.',
            'Trunk B drawing: nothing on this level.',
            'Trunk C drawing: nothing on this level.',
        ]);
        // In the order of printIds, and nothing for a print not named.
        expect(plain(NI.notes('F2', ['ip', 'asbuilt-b']))).toEqual([
            'IP drawing: nothing on this level.',
            'Trunk B drawing: comes up the riser from the basement.',
        ]);
        expect(plain(NI.notes('F1', []))).toEqual([]);
    });

    // ── 9 ──────────────────────────────────────────────────────────────
    test('9: deals', () => {
        const d1 = plain(NI.deals(1));
        const d2 = plain(NI.deals(2));
        expect(d1).toHaveLength(34);
        expect(d2).toHaveLength(109);

        // By kind, in the order 3.4 says, written out from its prose.
        const want1 = [];
        for (const [net, hi] of [['A', 10], ['B', 18], ['C', 4], ['IPC', 2]]) {
            for (let at = 1; at <= hi; at++) want1.push(fault('break', net, at));
        }
        expect(d1).toEqual(want1);
        const want2 = [];
        for (const [kind, lo, his] of [['break', 1, [10, 18, 4]], ['trunk-dark', 0, [0, 0, 0]],
            ['unpowered', 0, [10, 18, 4]], ['talker', 0, [11, 19, 5]]]) {
            TRUNKS.forEach((net, i) => { for (let at = lo; at <= his[i]; at++) want2.push(fault(kind, net, at)); });
        }
        want2.push(fault('router', null, null));
        expect(d2).toEqual(want2);
        const byKind = (list) => list.reduce((o, f) => { o[f.kind] = (o[f.kind] || 0) + 1; return o; }, {});
        expect(byKind(d2)).toEqual({ 'break': 32, 'trunk-dark': 3, 'unpowered': 35, 'talker': 38, 'router': 1 });

        // Equal to the list derived from DECKS by 3.4's rule.
        for (const level of [1, 2]) {
            const derived = [];
            const seen = [];
            for (const card of SPEC_DECKS[level]) {
                if (seen.some((c) => c.kind === card.kind && c.net === card.net)) continue;
                seen.push(card);
                for (const net of card.net === 'trunk' ? TRUNKS : [card.net]) {
                    const rg = specRange(card.kind, net);
                    if (!rg) { derived.push(fault(card.kind, net, null)); continue; }
                    for (let at = rg[0]; at <= rg[1]; at++) derived.push(fault(card.kind, net, at));
                }
            }
            expect(plain(NI.deals(level)), 'level ' + level + ' from DECKS').toEqual(derived);
        }

        // Every `at` in range, read against the building's own routes.
        const c = checker();
        const len = {};
        NI.BUILDING.nets.forEach((n) => { len[n.id] = n.route.length; });
        for (const f of d1.concat(d2)) {
            const n = len[f.net];
            if (f.kind === 'router') c.check(f.net === null && f.at === null, () => faultText(f));
            else if (f.kind === 'break') c.check(f.at >= 1 && f.at <= n - 2, () => faultText(f));
            else if (f.kind === 'trunk-dark') c.check(f.at === 0, () => faultText(f));
            else if (f.kind === 'unpowered') c.check(f.at >= 0 && f.at <= n - 2, () => faultText(f));
            else if (f.kind === 'talker') c.check(f.at >= 0 && f.at <= n - 1, () => faultText(f));
            else c.check(false, () => 'unknown kind ' + faultText(f));
        }
        finish(c, 34 + 109);
        // No IP fault at Level 2, and Level 1 holds only breaks.
        expect(d2.some((f) => f.net === 'IPC' || f.net === 'IPR')).toBe(false);
        expect(d1.every((f) => f.kind === 'break')).toBe(true);
    });

    // ── 10 ─────────────────────────────────────────────────────────────
    test('10: newShift', () => {
        expect(plain(NI.OPENING)).toEqual({ 1: 36, 2: 291 });

        // The two opening shifts, written out in full.
        const call = (kind, net, at, named) => ({
            faults: [{ kind, net, at }], named, wrong: [], stops: 0, splits: 0, idle: 0, stopped: [],
            split: null, lastSplit: null, suspects: null, solved: false, found: null, last: null,
        });
        expect(plain(NI.newShift(1, NI.OPENING[1]))).toEqual({
            level: 1, seed: 36, index: 0,
            calls: [
                call('break', 'B', 11, true),       // between 210 and 209, the mockup's own job
                call('break', 'B', 14, true),       // between 207 and 201
                call('break', 'A', 6, true),        // between 107 and 307
                call('break', 'A', 1, true),        // between 112 and 111
                call('break', 'C', 1, true),        // between 301 and 302
                call('break', 'IPC', 2, true),      // between RTU-2 and RTU-3
            ],
        });
        expect(plain(NI.newShift(2, NI.OPENING[2]))).toEqual({
            level: 2, seed: 291, index: 0,
            calls: [
                call('unpowered', 'B', 2, false),   // room 103
                call('trunk-dark', 'A', 0, false),
                call('router', null, null, false),
                call('break', 'B', 13, false),      // between 208 and 207
                call('break', 'A', 10, false),      // between 310 and 311
                call('talker', 'B', 14, false),     // room 201
            ],
        });
        // The parenthetical rooms above, read off the routes.
        const route = (net) => NI.routeAt(net, 2);
        expect([route('B')[10], route('B')[11]]).toEqual(['210', '209']);
        expect([route('B')[13], route('B')[14]]).toEqual(['207', '201']);
        expect([route('A')[5], route('A')[6]]).toEqual(['107', '307']);
        expect(route('B')[2]).toBe('103');
        expect(route('B')[14]).toBe('201');

        // seed >>> 0
        expect(canon(NI.newShift(1, 36 + 4294967296))).toBe(canon(NI.newShift(1, 36)));
        expect(NI.newShift(2, -1).seed).toBe(4294967295);

        const c = checker();
        const deals = { 1: NI.deals(1).map(faultText), 2: NI.deals(2).map(faultText) };
        const stepped = { 1: 0, 2: 0 };
        const steppedSeeds = { 1: 0, 2: 0 };
        const rotated = { 1: 0, 2: 0 };
        const reach = { 1: new Set(), 2: new Set() };
        const reachedBy = { 1: null, 2: null };
        for (const level of [1, 2]) {
            for (let seed = 0; seed < SEEDS; seed++) {
                const shift = NI.newShift(level, seed);
                if (seed < 4) c.check(canon(shift) === canon(NI.newShift(level, seed)), () => 'L' + level + ' seed ' + seed + ' twice');
                c.check(shift.level === level && shift.seed === seed && shift.index === 0 && shift.calls.length === 6,
                    () => 'L' + level + ' seed ' + seed + ' shape');
                const faults = shift.calls.map((k) => k.faults);
                c.check(faults.every((list) => list.length === 1), () => 'L' + level + ' seed ' + seed + ' one fault a call');
                const fs1 = faults.map((list) => list[0]);
                const texts = fs1.map(faultText);
                c.check(new Set(texts).size === 6, () => 'L' + level + ' seed ' + seed + ' repeats a fault: ' + texts);
                c.check(texts.every((t) => deals[level].indexOf(t) !== -1), () => 'L' + level + ' seed ' + seed + ' deals outside deals(): ' + texts);
                c.check(fs1.every((f) => f.net !== 'IPC' && f.net !== 'IPR') || level === 1,
                    () => 'L2 seed ' + seed + ' puts a fault on an IP run');
                c.check(shift.calls.every((k) => k.named === (level === 1)), () => 'L' + level + ' seed ' + seed + ' named');

                // The deck's make-up.
                const count = (pred) => fs1.filter(pred).length;
                if (level === 1) {
                    c.check(count((f) => f.kind === 'break') === 6 &&
                        count((f) => f.net === 'A') === 2 && count((f) => f.net === 'B') === 2 &&
                        count((f) => f.net === 'C') === 1 && count((f) => f.net === 'IPC') === 1,
                        () => 'L1 seed ' + seed + ' make-up: ' + texts);
                } else {
                    const breaks = fs1.filter((f) => f.kind === 'break');
                    c.check(breaks.length === 2 && count((f) => f.kind === 'trunk-dark') === 1 &&
                        count((f) => f.kind === 'unpowered') === 1 && count((f) => f.kind === 'talker') === 1 &&
                        count((f) => f.kind === 'router') === 1,
                        () => 'L2 seed ' + seed + ' make-up: ' + texts);
                    c.check(fs1.every((f) => f.kind === 'router' || TRUNKS.indexOf(f.net) !== -1),
                        () => 'L2 seed ' + seed + ' off the trunks: ' + texts);
                    c.check(breaks.length === 2 && breaks[0].net !== breaks[1].net,
                        () => 'L2 seed ' + seed + ' two breaks on one trunk: ' + texts);
                }

                // Reach: which seed first completes the level's deals.
                texts.forEach((t) => reach[level].add(t));
                if (reachedBy[level] === null && reach[level].size === deals[level].length) reachedBy[level] = seed;

                // The two repair loops: re-derive each card's raw draw.
                const next = NI.rng(seed);
                const deck = SPEC_DECKS[level].slice();
                for (let i = deck.length - 1; i >= 1; i--) {
                    const j = Math.floor(next() * (i + 1));
                    const t = deck[i]; deck[i] = deck[j]; deck[j] = t;
                }
                let seedStepped = false;
                deck.forEach((card, k) => {
                    const r1 = next();
                    const r2 = next();
                    const got = fs1[k];
                    c.check(got.kind === card.kind, () => 'L' + level + ' seed ' + seed + ' call ' + (k + 1) + ' is not its card');
                    if (card.net === 'trunk') {
                        if (got.net !== TRUNKS[Math.floor(r1 * 3)]) rotated[level] += 1;
                    } else {
                        c.check(got.net === card.net, () => 'L' + level + ' seed ' + seed + ' call ' + (k + 1) + ' net');
                    }
                    const rg = specRange(got.kind, got.net);
                    if (rg && got.at !== rg[0] + Math.floor(r2 * (rg[1] - rg[0] + 1))) {
                        stepped[level] += 1;
                        seedStepped = true;
                    }
                });
                if (seedStepped) steppedSeeds[level] += 1;
            }
        }
        finish(c);

        // Seeds 0 to 37 between them deal every Level 1 fault and 0 to 36
        // do not. Seeds 0 to 171 deal every Level 2 fault and 0 to 170 do not.
        expect(reachedBy[1]).toBe(37);
        expect(reachedBy[2]).toBe(171);

        // Both repair loops ran, each on its own level only.
        expect(stepped[1]).toBeGreaterThan(0);
        expect(rotated[2]).toBeGreaterThan(0);
        expect(stepped[1]).toBe(310);
        expect(steppedSeeds[1]).toBe(303);
        expect(rotated[2]).toBe(673);
        expect(stepped[2]).toBe(0);
        expect(rotated[1]).toBe(0);
    });

    // ── 11 ─────────────────────────────────────────────────────────────
    test('11: nextShift', () => {
        const c = checker();
        const largest = { 1: 0, 2: 0 };
        for (const level of [1, 2]) {
            for (let seed = 0; seed < SEEDS; seed++) {
                const prev = NI.newShift(level, seed);
                c.check(canon(NI.nextShift(level, seed, null)) === canon(prev), () => 'L' + level + ' seed ' + seed + ' with prev null');
                const got = NI.nextShift(level, seed, prev);
                c.check(faultText(got.calls[0].faults[0]) !== faultText(prev.calls[0].faults[0]),
                    () => 'L' + level + ' seed ' + seed + ' opens on the same call');
                c.check(got.seed > seed, () => 'L' + level + ' seed ' + seed + ' did not step: ' + got.seed);
                // It carries the seed it was really dealt from.
                c.check(canon(got) === canon(NI.newShift(level, got.seed)), () => 'L' + level + ' seed ' + seed + ' carries the wrong seed');
                largest[level] = Math.max(largest[level], got.seed - seed);
            }
        }
        finish(c, 2 * SEEDS * 4);
        expect(largest[1]).toBe(3);
        expect(largest[2]).toBe(4);

        const open1 = NI.newShift(1, NI.OPENING[1]);
        const open2 = NI.newShift(2, NI.OPENING[2]);
        expect(NI.nextShift(1, 36, open1).seed).toBe(37);
        expect(NI.nextShift(1, 54, open1).seed).toBe(55);
        expect(NI.nextShift(2, 291, open2).seed).toBe(292);
        expect(NI.nextShift(1, 7, open1).seed).toBe(7);
        expect(NI.nextShift(2, 7, open2).seed).toBe(7);
        expect(canon(NI.nextShift(1, 36, open1))).toBe(canon(NI.newShift(1, 37)));
    });
});
