// Engine-direct tests for /scripts/wiring-engine.js (codebase-issues
// #95). Same vm loader trick as fbe-engine.spec.js / psychro-engine.spec.js:
// Playwright workers are Node processes, the `page` fixture is unused.
//
// wiring-engine.js ends with `const Wiring = (function(){…})();` plus
// window/module guards. A trailing `; Wiring;` makes runInNewContext
// return the engine; the guards skip (no window/module in the vm).
//
// Before this spec the engine — a 542-line union-find circuit solver with
// a large fault tree — was exercised only by two UI presets in
// smoke.spec.js (clean AHU + broken-fuse short). The reversed / open-common
// / overload branches and the union-find merge logic were reachable nowhere,
// and the engine fails soft (no console error), so a fault-class mislabel or
// threshold drift produced no CI signal.

const fs   = require('node:fs');
const path = require('node:path');
const vm   = require('node:vm');
const { test, expect } = require('@playwright/test');

function loadEngine() {
    const src = fs.readFileSync(
        path.join(__dirname, '..', 'html', 'scripts', 'wiring-engine.js'),
        'utf8',
    );
    return vm.runInNewContext(src + '\n; Wiring;', {});
}

// A wire joins two [node, terminal] endpoints. `node` is 'ctlr' or a
// device id; `term` is a terminal id on that node.
const W = (a, b) => ({ a, b });

// Convenience: collect the fault ids an evaluation produced.
const faultIds = (r) => r.faults.map((f) => f.id);

// Minimal clean landing: a transformer powering the controller, plus a
// thermistor read correctly on UI1. Built fresh per call so a test can
// mutate it without bleed.
function cleanPanel(Wiring) {
    return {
        devices: [
            Wiring.createDevice('xfmr', 'x1'),
            Wiring.createDevice('therm10k', 't1'),
        ],
        wires: [
            W(['x1', 'hot'], ['ctlr', '24v']),
            W(['x1', 'com'], ['ctlr', '24com']),
            W(['t1', 'l1'],  ['ctlr', 'ui1']),
            W(['t1', 'l2'],  ['ctlr', 'com-a']),
        ],
    };
}

test.describe('wiring-engine: catalog + device factory', () => {

    test('createDevice copies the default field; unknown type → null', () => {
        const Wiring = loadEngine();
        const t = Wiring.createDevice('therm10k', 't1');
        expect(t).toEqual({ type: 'therm10k', id: 't1', field: { tempF: 72.4 } });
        // Deep copy — mutating the instance can't reach the catalog default.
        t.field.tempF = 0;
        expect(Wiring.createDevice('therm10k', 't2').field.tempF).toBe(72.4);
        // A transformer has no field; createDevice omits it.
        expect(Wiring.createDevice('xfmr', 'x1')).toEqual({ type: 'xfmr', id: 'x1' });
        // Unknown type fails soft (the same null contract evaluate's deref lacks).
        expect(Wiring.createDevice('no-such-device', 'z')).toBeNull();
    });

    test('the catalog and controller model expose the documented shape', () => {
        const Wiring = loadEngine();
        expect(Wiring.CONTROLLER.id).toBe('ctlr');
        expect(Wiring.CONTROLLER.terminals.length).toBeGreaterThan(0);
        for (const type of Wiring.CATALOG_ORDER) {
            expect(Wiring.DEVICES[type], type + ' in DEVICES').toBeTruthy();
            expect(Array.isArray(Wiring.DEVICES[type].terminals), type + ' terminals').toBe(true);
        }
    });
});

test.describe('wiring-engine: power solver', () => {

    test('a correct landing powers the controller and reads its sensor', () => {
        const Wiring = loadEngine();
        const r = Wiring.evaluate(cleanPanel(Wiring), { uiMode: { ui1: 'r' } });
        expect(r.power.powered).toBe(true);
        expect(r.power.shorted).toBe(false);
        expect(r.power.reversed).toBe(false);
        expect(r.power.openCommon).toBe(false);
        expect(r.power.overload).toBe(false);
        expect(r.faults).toEqual([]);
        expect(r.points.ui1.state).toBe('ok');
        expect(r.points.ui1.led).toBe('run');
    });

    test('dead short across the transformer blows the fuse', () => {
        const Wiring = loadEngine();
        const panel = {
            devices: [Wiring.createDevice('xfmr', 'x1')],
            wires: [W(['x1', 'hot'], ['x1', 'com'])],  // hot tied straight to com
        };
        const r = Wiring.evaluate(panel, {});
        expect(r.power.shorted).toBe(true);
        expect(r.power.powered).toBe(false);
        expect(faultIds(r)).toContain('short-xfmr');
        expect(r.cues.blownFuse).toBe(true);
    });

    test('a lone reversed controller runs (no spark) with a warn advisory (#40)', () => {
        const Wiring = loadEngine();
        const panel = {
            devices: [Wiring.createDevice('xfmr', 'x1')],
            wires: [
                W(['x1', 'com'], ['ctlr', '24v']),    // R/C swapped
                W(['x1', 'hot'], ['ctlr', '24com']),
            ],
        };
        const r = Wiring.evaluate(panel, {});
        expect(r.power.reversed).toBe(true);
        expect(r.power.powered).toBe(true);            // 24 VAC has no polarity — it just runs
        expect(r.power.shorted).toBe(false);
        expect(faultIds(r)).toContain('reversed');
        expect(r.faults.find((f) => f.id === 'reversed').severity).toBe('warn');
        expect(r.cues.spark).not.toContain('24v');     // no spark on a lone reversal
    });

    test('a reversed controller sharing a common back to the true COM leg dead-shorts (#40)', () => {
        const Wiring = loadEngine();
        // Reversed at the controller (24V~/24COM swapped), then a "common" wire
        // run back to the transformer's real COM leg ties HOT to COM: a dead short.
        const panel = {
            devices: [Wiring.createDevice('xfmr', 'x1')],
            wires: [
                W(['x1', 'com'], ['ctlr', '24v']),
                W(['x1', 'hot'], ['ctlr', '24com']),
                W(['ctlr', 'com-a'], ['x1', 'com']),   // shared common bridges the legs
            ],
        };
        const r = Wiring.evaluate(panel, {});
        expect(r.power.shorted).toBe(true);
        expect(faultIds(r)).toContain('short-xfmr');
        expect(r.cues.blownFuse).toBe(true);
    });

    test('hot landed but common floating is an open common', () => {
        const Wiring = loadEngine();
        const panel = {
            devices: [Wiring.createDevice('xfmr', 'x1')],
            wires: [W(['x1', 'hot'], ['ctlr', '24v'])],  // 24com never landed
        };
        const r = Wiring.evaluate(panel, {});
        expect(r.power.openCommon).toBe(true);
        expect(r.power.powered).toBe(false);
        expect(faultIds(r)).toContain('open-common');
    });

    test('no transformer at all is an unpowered warning, not a crash', () => {
        const Wiring = loadEngine();
        const r = Wiring.evaluate({ devices: [], wires: [] }, {});
        expect(r.power.hasXfmr).toBe(false);
        expect(r.power.powered).toBe(false);
        expect(faultIds(r)).toContain('no-power');
    });
});

test.describe('wiring-engine: union-find nets', () => {

    // A thermistor reads OK only if its return lead (l2) reaches the
    // transformer common. Here l2 reaches COM only TRANSITIVELY — through an
    // intermediate terminal (ui4) wired on to com-a — so the point reads OK
    // only when the union-find merges the whole chain into one net. Drop the
    // last hop and the same panel reads OPEN.
    function chainPanel(Wiring, joinReturnToCom) {
        const wires = [
            W(['x1', 'hot'], ['ctlr', '24v']),
            W(['x1', 'com'], ['ctlr', '24com']),
            W(['t1', 'l1'],  ['ctlr', 'ui1']),
            W(['t1', 'l2'],  ['ctlr', 'ui4']),   // return parked on a spare terminal
        ];
        if (joinReturnToCom) wires.push(W(['ctlr', 'ui4'], ['ctlr', 'com-a']));
        return {
            devices: [Wiring.createDevice('xfmr', 'x1'), Wiring.createDevice('therm10k', 't1')],
            wires,
        };
    }

    test('a transitive wire chain merges into one net (return reaches COM)', () => {
        const Wiring = loadEngine();
        const r = Wiring.evaluate(chainPanel(Wiring, true), { uiMode: { ui1: 'r' } });
        expect(r.points.ui1.state).toBe('ok');          // l2 → ui4 → com-a → COM
    });

    test('removing the last hop splits the nets (return floats → OPEN)', () => {
        const Wiring = loadEngine();
        const r = Wiring.evaluate(chainPanel(Wiring, false), { uiMode: { ui1: 'r' } });
        expect(r.points.ui1.state).toBe('open');         // chain no longer reaches COM
        expect(faultIds(r)).toContain('ui-open-ui1');
    });
});

test.describe('wiring-engine: fault classification', () => {

    test('a 10K thermistor on a Voltage input is a wrong-mode fault', () => {
        const Wiring = loadEngine();
        const r = Wiring.evaluate(cleanPanel(Wiring), { uiMode: { ui1: 'v' } });  // should be 'r'
        expect(r.points.ui1.state).toBe('fault');
        expect(faultIds(r)).toContain('ui-mode-ui1');
    });

    test('both thermistor leads on one input reads as a short', () => {
        const Wiring = loadEngine();
        const panel = {
            devices: [Wiring.createDevice('xfmr', 'x1'), Wiring.createDevice('therm10k', 't1')],
            wires: [
                W(['x1', 'hot'], ['ctlr', '24v']),
                W(['x1', 'com'], ['ctlr', '24com']),
                W(['t1', 'l1'],  ['ctlr', 'ui1']),
                W(['t1', 'l2'],  ['ctlr', 'ui1']),   // both leads on ui1
            ],
        };
        const r = Wiring.evaluate(panel, { uiMode: { ui1: 'r' } });
        expect(r.points.ui1.state).toBe('fault');
        expect(faultIds(r)).toContain('ui-short-ui1');
    });
});

test.describe('wiring-engine: 4-20 mA DC loop power (#38)', () => {

    // A 2-wire loop: + on the controller's DC LOOP+ terminal, - into the UI
    // (current mode). `plusTerm` lets a test mis-land the + leg.
    function loopPanel(Wiring, plusTerm) {
        return {
            devices: [
                Wiring.createDevice('xfmr', 'x1'),
                Wiring.createDevice('xmtr420', 'm1'),
            ],
            wires: [
                W(['x1', 'hot'], ['ctlr', '24v']),
                W(['x1', 'com'], ['ctlr', '24com']),
                W(['m1', 'plus'],  ['ctlr', plusTerm]),
                W(['m1', 'minus'], ['ctlr', 'ui2']),
            ],
        };
    }

    test('loop powered from LOOP+ reads live in current mode', () => {
        const Wiring = loadEngine();
        const r = Wiring.evaluate(loopPanel(Wiring, 'loop'), { uiMode: { ui2: 'ma' } });
        expect(r.points.ui2.state).toBe('ok');
        expect(r.points.ui2.display).toMatch(/mA$/);
        expect(faultIds(r)).not.toContain('ui-loop-ui2');
    });

    test('loop + landed on the 24V~ AC hot leg faults — needs DC loop power', () => {
        const Wiring = loadEngine();
        const r = Wiring.evaluate(loopPanel(Wiring, '24v'), { uiMode: { ui2: 'ma' } });
        expect(r.points.ui2.state).toBe('fault');
        expect(r.points.ui2.display).toBe('0.0 mA');
        expect(faultIds(r)).toContain('ui-loop-ui2');
        // The AC-hot mis-landing gets its own teaching message.
        expect(r.faults.find((f) => f.id === 'ui-loop-ui2').text).toMatch(/hot leg/);
    });

    test('loop + on an unpowered terminal faults — points at LOOP+', () => {
        const Wiring = loadEngine();
        // plus on BI1 (neither loop-power nor hot).
        const r = Wiring.evaluate(loopPanel(Wiring, 'bi1'), { uiMode: { ui2: 'ma' } });
        expect(r.points.ui2.state).toBe('fault');
        expect(faultIds(r)).toContain('ui-loop-ui2');
        expect(r.faults.find((f) => f.id === 'ui-loop-ui2').text).toMatch(/LOOP\+/);
    });

    test('a powered loop on a UI in the wrong mode is a mode fault', () => {
        const Wiring = loadEngine();
        const r = Wiring.evaluate(loopPanel(Wiring, 'loop'), { uiMode: { ui2: 'v' } });
        expect(r.points.ui2.state).toBe('fault');
        expect(faultIds(r)).toContain('ui-mode-ui2');
    });
});

test.describe('wiring-engine: VA budget', () => {

    // Build a fully-loaded, CORRECTLY-wired panel: 4 0-10V transmitters on
    // the UIs (1.5 VA each), 2 actuators on the AOs (4 VA), and `fans` relay
    // contactors on the BOs (10 VA). The controller itself draws 8 VA on a
    // 40 VA transformer. One fan → 32 VA (under budget); two → 42 VA (over).
    function loadedPanel(Wiring, fans) {
        const devices = [Wiring.createDevice('xfmr', 'x1')];
        const wires = [
            W(['x1', 'hot'], ['ctlr', '24v']),
            W(['x1', 'com'], ['ctlr', '24com']),
            W(['ctlr', 'boc'], ['ctlr', '24v']),     // BO-C fed hot so relays pass power
        ];
        const uiMode = {}, ao = {}, bo = {};
        ['ui1', 'ui2', 'ui3', 'ui4'].forEach((ui, i) => {
            const id = 'xv' + i;
            devices.push(Wiring.createDevice('xmtr010', id));
            wires.push(W([id, 'pwr'], ['ctlr', '24v']));
            wires.push(W([id, 'com'], ['ctlr', '24com']));
            wires.push(W([id, 'sig'], ['ctlr', ui]));
            uiMode[ui] = 'v';
        });
        ['ao1', 'ao2'].forEach((aoT) => {
            const id = 'act-' + aoT;
            devices.push(Wiring.createDevice('act010', id));
            wires.push(W([id, 'pwr'],  ['ctlr', '24v']));
            wires.push(W([id, 'com'],  ['ctlr', '24com']));
            wires.push(W([id, 'sig'],  ['ctlr', aoT]));
            wires.push(W([id, 'scom'], ['ctlr', '24com']));
            ao[aoT] = 50;
        });
        ['bo1', 'bo2'].slice(0, fans).forEach((boT) => {
            const id = 'fan-' + boT;
            devices.push(Wiring.createDevice('relayFan', id));
            wires.push(W([id, 'l1'], ['ctlr', boT]));
            wires.push(W([id, 'l2'], ['ctlr', '24com']));
            bo[boT] = true;
        });
        return { panel: { devices, wires }, state: { uiMode, ao, bo } };
    }

    test('a load under the transformer budget runs clean', () => {
        const Wiring = loadEngine();
        const { panel, state } = loadedPanel(Wiring, 1);   // 32 VA on a 40 VA xfmr
        const r = Wiring.evaluate(panel, state);
        expect(r.power.vaUsed).toBeLessThanOrEqual(r.power.vaBudget);
        expect(r.power.overload).toBe(false);
        expect(r.power.powered).toBe(true);
        expect(r.cues.blownFuse).toBe(false);
    });

    test('a load over the budget trips overload and blows the fuse', () => {
        const Wiring = loadEngine();
        const { panel, state } = loadedPanel(Wiring, 2);   // 42 VA on a 40 VA xfmr
        const r = Wiring.evaluate(panel, state);
        expect(r.power.vaUsed).toBeGreaterThan(r.power.vaBudget);
        expect(r.power.overload).toBe(true);
        expect(faultIds(r)).toContain('overload');
        expect(r.cues.blownFuse).toBe(true);
    });
});

// ── points that share a net ─────────────────────────────────────────
// A closed contact ties its input to COM, and a relay that is ON ties its
// output to BO-C, so two points can end up on one net. Each still answers
// for its own landing.

// A powered controller, plus the given devices and wires.
function poweredPanel(Wiring, devices, wires) {
    return {
        devices: [Wiring.createDevice('xfmr', 'x1'), ...devices],
        wires: [
            W(['x1', 'hot'], ['ctlr', '24v']),
            W(['x1', 'com'], ['ctlr', '24com']),
            ...wires,
        ],
    };
}

function contact(Wiring, id, closed) {
    const d = Wiring.createDevice('dryContact', id);
    d.field.closed = closed;
    return d;
}

test.describe('wiring-engine: binary inputs read their own path to COM', () => {

    test('two contacts sharing COM each read their own state, in either order', () => {
        const Wiring = loadEngine();
        const wires = [
            W(['k1', 'a'], ['ctlr', 'bi1']), W(['k1', 'b'], ['ctlr', 'com-a']),
            W(['k2', 'a'], ['ctlr', 'bi2']), W(['k2', 'b'], ['ctlr', 'com-b']),
        ];
        for (const c1 of [true, false]) {
            for (const c2 of [true, false]) {
                const pair = [contact(Wiring, 'k1', c1), contact(Wiring, 'k2', c2)];
                for (const devices of [pair, pair.slice().reverse()]) {
                    const r = Wiring.evaluate(poweredPanel(Wiring, devices, wires), {});
                    const at = devices.map((d) => d.id + (d.field.closed ? ' closed' : ' open')).join(', ');
                    expect(r.points.bi1, 'BI1 with ' + at).toEqual(
                        { state: 'ok', display: c1 ? 'CLOSED' : 'OPEN', led: c1 ? 'run' : 'off' });
                    expect(r.points.bi2, 'BI2 with ' + at).toEqual(
                        { state: 'ok', display: c2 ? 'CLOSED' : 'OPEN', led: c2 ? 'run' : 'off' });
                    expect(faultIds(r), at).toEqual([]);
                }
            }
        }
    });

    test('contacts in series make only when both are closed, and an open one is not a landing fault', () => {
        const Wiring = loadEngine();
        const wires = [
            W(['k1', 'a'], ['ctlr', 'bi1']), W(['k1', 'b'], ['k2', 'a']), W(['k2', 'b'], ['ctlr', 'com-a']),
        ];
        for (const c1 of [true, false]) {
            for (const c2 of [true, false]) {
                const pair = [contact(Wiring, 'k1', c1), contact(Wiring, 'k2', c2)];
                for (const devices of [pair, pair.slice().reverse()]) {
                    const r = Wiring.evaluate(poweredPanel(Wiring, devices, wires), {});
                    const at = 'k1 ' + c1 + ', k2 ' + c2 + ', first ' + devices[0].id;
                    expect(r.points.bi1.display, at).toBe(c1 && c2 ? 'CLOSED' : 'OPEN');
                    expect(r.points.bi1.state, at).toBe('ok');
                    expect(faultIds(r), at).toEqual([]);
                }
            }
        }
    });

    test('contacts in parallel make when either is closed', () => {
        const Wiring = loadEngine();
        const wires = [
            W(['k1', 'a'], ['ctlr', 'bi1']), W(['k1', 'b'], ['ctlr', 'com-a']),
            W(['k2', 'a'], ['ctlr', 'bi1']), W(['k2', 'b'], ['ctlr', 'com-a']),
        ];
        for (const [c1, c2] of [[true, false], [false, true], [false, false]]) {
            const devices = [contact(Wiring, 'k1', c1), contact(Wiring, 'k2', c2)];
            const r = Wiring.evaluate(poweredPanel(Wiring, devices, wires), {});
            expect(r.points.bi1.display, 'k1 ' + c1 + ', k2 ' + c2).toBe(c1 || c2 ? 'CLOSED' : 'OPEN');
        }
    });

    test('"no input" is about what is landed: another input\'s contact on COM does not count', () => {
        const Wiring = loadEngine();
        // BI1 is jumpered to COM with no contact on it; k2 belongs to BI2.
        const r = Wiring.evaluate(poweredPanel(Wiring, [contact(Wiring, 'k2', false)], [
            W(['ctlr', 'bi1'], ['ctlr', 'com-a']),
            W(['k2', 'a'], ['ctlr', 'bi2']), W(['k2', 'b'], ['ctlr', 'com-b']),
        ]), {});
        expect(r.points.bi1).toEqual({ state: 'idle', display: 'no input', led: 'off' });
        expect(r.points.bi2).toEqual({ state: 'ok', display: 'OPEN', led: 'off' });
    });

    test('a contact with no return is the bi-open fault, open or closed, beside a good one', () => {
        const Wiring = loadEngine();
        for (const c1 of [true, false]) {
            const r = Wiring.evaluate(poweredPanel(Wiring,
                [contact(Wiring, 'k2', true), contact(Wiring, 'k1', c1)], [
                    W(['k1', 'a'], ['ctlr', 'bi1']),
                    W(['k2', 'a'], ['ctlr', 'bi2']), W(['k2', 'b'], ['ctlr', 'com-a']),
                ]), {});
            expect(r.points.bi1).toEqual({ state: 'open', display: 'OPEN', led: 'warn' });
            expect(r.points.bi2.display).toBe('CLOSED');
            expect(r.faults).toEqual([{
                id: 'bi-open-bi1', term: 'bi1', severity: 'fault',
                text: 'BI1: contact return not landed on COM — the input can never make. Stuck OPEN.',
            }]);
        }
    });

    test('on a reversed controller a return on its COM terminal is on the hot leg: OPEN, with the fault', () => {
        const Wiring = loadEngine();
        const r = Wiring.evaluate({
            devices: [Wiring.createDevice('xfmr', 'x1'), contact(Wiring, 'k1', true)],
            wires: [
                W(['x1', 'com'], ['ctlr', '24v']), W(['x1', 'hot'], ['ctlr', '24com']),
                W(['k1', 'a'], ['ctlr', 'bi1']), W(['k1', 'b'], ['ctlr', 'com-a']),
            ],
        }, {});
        expect(r.points.bi1).toEqual({ state: 'open', display: 'OPEN', led: 'warn' });
        expect(faultIds(r)).toEqual(['reversed', 'bi-open-bi1']);
    });
});

test.describe('wiring-engine: outputs answer for their own load', () => {

    // One contactor per output, BO-C fed hot unless told otherwise.
    function twoFans(Wiring, opts) {
        const devices = ['f1', 'f2'].map((id) => Wiring.createDevice('relayFan', id));
        if (opts.reverse) devices.reverse();
        const wires = [W(['f1', 'l1'], ['ctlr', 'bo1']), W(['f2', 'l1'], ['ctlr', 'bo2'])];
        if (opts.feed) wires.push(W(['ctlr', 'boc'], ['ctlr', '24v']));
        if (opts.ret1) wires.push(W(['f1', 'l2'], ['ctlr', '24com']));
        if (opts.ret2) wires.push(W(['f2', 'l2'], ['ctlr', '24com']));
        return poweredPanel(Wiring, devices, wires);
    }

    test('with both relays on, each output is what it is when it is on alone', () => {
        const Wiring = loadEngine();
        const flags = [true, false];
        for (const feed of flags) for (const ret1 of flags) for (const ret2 of flags) for (const reverse of flags) {
            const panel = twoFans(Wiring, { feed, ret1, ret2, reverse });
            const at = JSON.stringify({ feed, ret1, ret2, reverse });
            const none = Wiring.evaluate(panel, {});
            const one = Wiring.evaluate(panel, { bo: { bo1: true } });
            const two = Wiring.evaluate(panel, { bo: { bo2: true } });
            const both = Wiring.evaluate(panel, { bo: { bo1: true, bo2: true } });
            const faultOn = (r, term) => r.faults.filter((f) => f.term === term);
            expect(both.points.bo1, 'BO1 ' + at).toEqual(one.points.bo1);
            expect(both.points.bo2, 'BO2 ' + at).toEqual(two.points.bo2);
            expect(faultOn(both, 'bo1'), 'BO1 faults ' + at).toEqual(faultOn(one, 'bo1'));
            expect(faultOn(both, 'bo2'), 'BO2 faults ' + at).toEqual(faultOn(two, 'bo2'));
            expect(both.power.vaUsed - none.power.vaUsed, 'VA ' + at).toBe(
                (one.power.vaUsed - none.power.vaUsed) + (two.power.vaUsed - none.power.vaUsed));
        }
    });

    test('a load with no return stays faulted when the other output comes on', () => {
        const Wiring = loadEngine();
        const r = Wiring.evaluate(twoFans(Wiring, { feed: true, ret1: true, ret2: false }),
            { bo: { bo1: true, bo2: true } });
        expect(r.points.bo1.display).toBe('ON');
        expect(r.points.bo2).toEqual({ state: 'fault', display: 'DEAD', led: 'warn' });
        expect(faultIds(r)).toEqual(['bo-noret-bo2']);
        expect(r.power.vaUsed).toBe(18);          // the controller's 8 and one contactor's 10
    });

    test('closed contacts across both relays do not swap the outputs\' loads, in either order', () => {
        const Wiring = loadEngine();
        for (const ids of [['f1', 'f2'], ['f2', 'f1']]) {
            const devices = ids.map((id) => Wiring.createDevice('relayFan', id));
            devices.push(contact(Wiring, 'k1', true), contact(Wiring, 'k2', true));
            const r = Wiring.evaluate(poweredPanel(Wiring, devices, [
                W(['ctlr', 'boc'], ['ctlr', '24v']),
                W(['f1', 'l1'], ['ctlr', 'bo1']), W(['f1', 'l2'], ['ctlr', '24com']),
                W(['f2', 'l1'], ['ctlr', 'bo2']),     // no return
                W(['k1', 'a'], ['ctlr', 'boc']), W(['k1', 'b'], ['ctlr', 'bo1']),
                W(['k2', 'a'], ['ctlr', 'boc']), W(['k2', 'b'], ['ctlr', 'bo2']),
            ]), { bo: { bo1: true, bo2: true } });
            const at = 'first ' + ids[0];
            expect.soft(r.points.bo1.display, at).toBe('ON');
            expect.soft(r.points.bo2, at).toEqual({ state: 'fault', display: 'DEAD', led: 'warn' });
            expect.soft(faultIds(r), at).toEqual(['bo-noret-bo2']);
            expect.soft(r.power.vaUsed, at).toBe(18);
        }
    });

    test('an output with nothing landed does not borrow the other output\'s load', () => {
        const Wiring = loadEngine();
        const r = Wiring.evaluate(poweredPanel(Wiring, [Wiring.createDevice('relayFan', 'f1')], [
            W(['ctlr', 'boc'], ['ctlr', '24v']),
            W(['f1', 'l1'], ['ctlr', 'bo1']), W(['f1', 'l2'], ['ctlr', '24com']),
        ]), { bo: { bo1: true, bo2: true } });
        expect(r.points.bo1.state).toBe('ok');
        expect(r.points.bo2.state).toBe('idle');
        expect(r.power.vaUsed).toBe(18);          // one contactor, counted once
    });

    test('a load behind a closed contact is still the output\'s load', () => {
        const Wiring = loadEngine();
        for (const closed of [true, false]) {
            const r = Wiring.evaluate(poweredPanel(Wiring,
                [contact(Wiring, 'k1', closed), Wiring.createDevice('relayFan', 'f1')], [
                    W(['ctlr', 'boc'], ['ctlr', '24v']),
                    W(['ctlr', 'bo1'], ['k1', 'a']), W(['k1', 'b'], ['f1', 'l1']),
                    W(['f1', 'l2'], ['ctlr', '24com']),
                ]), { bo: { bo1: true } });
            expect(r.points.bo1.state, 'contact closed: ' + closed).toBe(closed ? 'ok' : 'idle');
            expect(r.power.vaUsed, 'contact closed: ' + closed).toBe(closed ? 18 : 8);
        }
    });

    test('a relay fed at its own terminal answers for the load on BO-C', () => {
        const Wiring = loadEngine();
        const feed = [W(['ctlr', 'bo1'], ['ctlr', '24v']), W(['ctlr', 'boc'], ['f1', 'l1'])];
        const read = (wires) => Wiring.evaluate(
            poweredPanel(Wiring, [Wiring.createDevice('relayFan', 'f1')], wires), { bo: { bo1: true } });
        const good = read([...feed, W(['f1', 'l2'], ['ctlr', '24com'])]);
        expect.soft(good.points.bo1).toEqual({ state: 'ok', display: 'ON', led: 'run' });
        expect.soft(good.power.vaUsed).toBe(18);
        expect.soft(faultIds(good)).toEqual([]);
        const noReturn = read(feed);
        expect.soft(noReturn.points.bo1).toEqual({ state: 'fault', display: 'DEAD', led: 'warn' });
        expect.soft(faultIds(noReturn)).toEqual(['bo-noret-bo1']);
    });

    test('an analog output answers for the actuator whose signal lands on it, in either order', () => {
        const Wiring = loadEngine();
        // a2's signal common is landed on AO1 by mistake; a1 is landed right.
        const land = (id, sig, scom) => [
            W([id, 'pwr'], ['ctlr', '24v']), W([id, 'com'], ['ctlr', '24com']),
            W([id, 'sig'], ['ctlr', sig]), W([id, 'scom'], ['ctlr', scom]),
        ];
        const wires = land('a1', 'ao1', 'com-a').concat(land('a2', 'ao2', 'ao1'));
        for (const ids of [['a1', 'a2'], ['a2', 'a1']]) {
            const devices = ids.map((id) => Wiring.createDevice('act010', id));
            const r = Wiring.evaluate(poweredPanel(Wiring, devices, wires), { ao: { ao1: 50, ao2: 50 } });
            expect(r.points.ao1, 'first ' + ids[0]).toEqual({ state: 'ok', display: '50%', led: 'run', drive: 50 });
            expect(faultIds(r), 'first ' + ids[0]).toEqual(['ao-scom-ao2']);
        }
    });
});

test.describe('wiring-engine: malformed-input guards', () => {

    test('an unknown device type is skipped, not crashed on (#99)', () => {
        // deviceOn() dereferences DEVICES[d.type].terminals; an unknown type
        // would throw and abort the whole public evaluate(). The top-of-
        // evaluate filter drops it, mirroring createDevice's null contract.
        const Wiring = loadEngine();
        const panel = {
            devices: [
                Wiring.createDevice('xfmr', 'x1'),
                { type: 'gremlin', id: 'g1' },        // not in the catalog
            ],
            wires: [
                W(['x1', 'hot'], ['ctlr', '24v']),
                W(['x1', 'com'], ['ctlr', '24com']),
            ],
        };
        expect(() => Wiring.evaluate(panel, {})).not.toThrow();
        expect(Wiring.evaluate(panel, {}).power.powered).toBe(true);  // the valid xfmr still powers it
    });

    test('a NaN AO command clamps to 0%, not "NaN%" (#100)', () => {
        // clampPct now uses isFinite: typeof NaN === 'number' let NaN slip
        // through the old type check and an AO point rendered 'NaN%'.
        const Wiring = loadEngine();
        const panel = {
            devices: [Wiring.createDevice('xfmr', 'x1'), Wiring.createDevice('act010', 'a1')],
            wires: [
                W(['x1', 'hot'],  ['ctlr', '24v']),
                W(['x1', 'com'],  ['ctlr', '24com']),
                W(['a1', 'pwr'],  ['ctlr', '24v']),
                W(['a1', 'com'],  ['ctlr', '24com']),
                W(['a1', 'sig'],  ['ctlr', 'ao1']),
                W(['a1', 'scom'], ['ctlr', '24com']),
            ],
        };
        const r = Wiring.evaluate(panel, { ao: { ao1: NaN } });
        expect(r.points.ao1.display).toBe('0%');
    });
});
