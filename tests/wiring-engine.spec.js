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

// ── contact sets and the two safeties ───────────────────────────────

function safety(Wiring, type, id, alarm) {
    const d = Wiring.createDevice(type, id);
    d.field.alarm = alarm;
    return d;
}

const FED = [W(['ctlr', 'boc'], ['ctlr', '24v'])];      // BO-C fed hot
const fan = (Wiring, id) => Wiring.createDevice('relayFan', id);

test.describe('wiring-engine: contact sets and the two safeties', () => {

    test('the two safeties are in the catalog, and contactSets says how each set stands', () => {
        const Wiring = loadEngine();
        for (const type of ['lowLimit', 'ductSmoke']) {
            expect(Array.from(Wiring.CATALOG_ORDER)).toContain(type);
            expect(Wiring.DEVICES[type].terminals.map((t) => t.label), type).toEqual(['1', '2', '3', '4']);
            expect(Wiring.DEVICES[type].sets, type).toHaveLength(2);
            for (const alarm of [false, true]) {
                expect(Wiring.contactSets(safety(Wiring, type, 's1', alarm)), type + ', alarm ' + alarm).toEqual([
                    { a: 'a', b: 'b', label: '1-2', closed: !alarm },
                    { a: 'c', b: 'd', label: '3-4', closed: !alarm },
                ]);
            }
        }
        for (const closed of [true, false]) {
            expect(Wiring.contactSets(contact(Wiring, 'k1', closed))).toEqual([
                { a: 'a', b: 'b', label: '1-2', closed },
            ]);
        }
        expect(Wiring.contactSets(fan(Wiring, 'f1'))).toEqual([]);
    });

    test('a safety\'s first set on an input reads CLOSED while normal and OPEN in alarm, with no fault', () => {
        const Wiring = loadEngine();
        for (const type of ['lowLimit', 'ductSmoke']) {
            for (const [alarm, display, led] of [[false, 'CLOSED', 'run'], [true, 'OPEN', 'off']]) {
                const r = Wiring.evaluate(poweredPanel(Wiring, [safety(Wiring, type, 's1', alarm)], [
                    W(['s1', 'a'], ['ctlr', 'bi1']), W(['s1', 'b'], ['ctlr', 'com-a']),
                ]), {});
                expect(r.points.bi1, type + ', alarm ' + alarm).toEqual({ state: 'ok', display, led });
                expect(faultIds(r), type + ', alarm ' + alarm).toEqual([]);
            }
        }
    });

    test('a safety\'s second set in a contactor\'s feed cuts it in alarm', () => {
        const Wiring = loadEngine();
        for (const type of ['lowLimit', 'ductSmoke']) {
            for (const alarm of [false, true]) {
                const r = Wiring.evaluate(poweredPanel(Wiring, [safety(Wiring, type, 's1', alarm), fan(Wiring, 'f1')], [
                    W(['x1', 'hot'], ['s1', 'c']), W(['s1', 'd'], ['ctlr', 'boc']),
                    W(['f1', 'l1'], ['ctlr', 'bo1']), W(['f1', 'l2'], ['ctlr', '24com']),
                ]), { bo: { bo1: true } });
                expect(r.driven.f1.energized, type + ', alarm ' + alarm).toBe(!alarm);
            }
        }
    });

    test('a safety\'s two sets are not joined to each other', () => {
        const Wiring = loadEngine();
        // In on terminal 1, out on terminal 4: no path, though both sets are closed.
        const r = Wiring.evaluate(poweredPanel(Wiring, [safety(Wiring, 'lowLimit', 's1', false)], [
            W(['s1', 'a'], ['ctlr', 'bi1']), W(['s1', 'd'], ['ctlr', 'com-a']),
        ]), {});
        expect(r.points.bi1).toEqual({ state: 'open', display: 'OPEN', led: 'warn' });
        expect(faultIds(r)).toEqual(['bi-open-bi1']);
    });
});

// ── a thermistor has no polarity ────────────────────────────────────

test.describe('wiring-engine: a thermistor has no polarity', () => {

    const therm = (Wiring) => Wiring.createDevice('therm10k', 't1');
    const NONE = { state: 'idle', display: 'no sensor', led: 'off' };

    test('turned round it reads exactly as the right way round, whatever else joins an input to COM', () => {
        const Wiring = loadEngine();
        const benches = {
            'on its own': [[], []],
            'beside a closed contact from UI2 to COM': [[contact(Wiring, 'k1', true)],
                [W(['k1', 'a'], ['ctlr', 'ui2']), W(['k1', 'b'], ['ctlr', 'com-b'])]],
            'beside a jumper from UI2 to COM': [[], [W(['ctlr', 'ui2'], ['ctlr', 'com-b'])]],
        };
        for (const [at, [devices, wires]] of Object.entries(benches)) {
            const read = (onUi, onCom) => Wiring.evaluate(poweredPanel(Wiring, [...devices, therm(Wiring)], [
                ...wires, W(['t1', onUi], ['ctlr', 'ui1']), W(['t1', onCom], ['ctlr', 'com-a']),
            ]), {});
            const right = read('l1', 'l2');
            const turned = read('l2', 'l1');
            expect(right.points.ui1, 'sanity, ' + at).toEqual({ state: 'ok', display: '72.4°F', led: 'run' });
            expect.soft(turned.points, at).toEqual(right.points);
            expect.soft(turned.faults, at).toEqual(right.faults);
            expect.soft(turned.power, at).toEqual(right.power);
        }
    });

    test('one lead on an input and nothing on the other is OPEN with its fault, whichever lead it is', () => {
        const Wiring = loadEngine();
        for (const lead of ['l1', 'l2']) {
            const r = Wiring.evaluate(poweredPanel(Wiring, [therm(Wiring)], [W(['t1', lead], ['ctlr', 'ui1'])]), {});
            expect(r.points.ui1, 'lead ' + lead).toEqual({ state: 'open', display: 'OPEN', led: 'alarm' });
            expect(faultIds(r), 'lead ' + lead).toEqual(['ui-open-ui1']);
        }
    });

    test('an input joined to COM by a closed contact does not make a return on COM a sensor', () => {
        const Wiring = loadEngine();
        const r = Wiring.evaluate(poweredPanel(Wiring, [contact(Wiring, 'k1', true), therm(Wiring)], [
            W(['k1', 'a'], ['ctlr', 'ui1']), W(['k1', 'b'], ['ctlr', 'com-b']),
            W(['t1', 'l2'], ['ctlr', 'com-a']),          // S not landed
        ]), {});
        expect(r.points.ui1).toEqual(NONE);
        expect(faultIds(r)).toEqual([]);
    });

    // A good transmitter on UI1, with a thermistor ahead of it in the list.
    const VOLTS = [W(['v1', 'pwr'], ['ctlr', '24v']), W(['v1', 'com'], ['ctlr', '24com']), W(['v1', 'sig'], ['ctlr', 'ui1'])];
    const LOOP = [W(['m1', 'plus'], ['ctlr', 'loop']), W(['m1', 'minus'], ['ctlr', 'ui1'])];

    test('a thermistor with only its C lead on an input does not hide the sensor that is home there', () => {
        const Wiring = loadEngine();
        const loose = [W(['t1', 'l2'], ['ctlr', 'ui1'])];
        const volts = Wiring.evaluate(poweredPanel(Wiring,
            [therm(Wiring), Wiring.createDevice('xmtr010', 'v1')], [...loose, ...VOLTS]), { uiMode: { ui1: 'v' } });
        expect.soft(volts.points.ui1).toEqual({ state: 'ok', display: '4.6 V', led: 'run' });
        expect.soft(faultIds(volts)).toEqual([]);
        const loop = Wiring.evaluate(poweredPanel(Wiring,
            [therm(Wiring), Wiring.createDevice('xmtr420', 'm1')], [...loose, ...LOOP]), { uiMode: { ui1: 'ma' } });
        expect.soft(loop.points.ui1).toEqual({ state: 'ok', display: '13.9 mA', led: 'run' });
        expect.soft(faultIds(loop)).toEqual([]);
    });

    // Known behaviour, not a rule to defend: where two sensors are home on
    // one input, the first in the device list answers for it. A thermistor
    // counts as home there by its S lead alone, or wholly landed either way
    // round.
    test('two sensors on one input: the first in the list answers', () => {
        const Wiring = loadEngine();
        const read = (wires) => Wiring.evaluate(poweredPanel(Wiring,
            [therm(Wiring), Wiring.createDevice('xmtr010', 'v1')], [...wires, ...VOLTS]), { uiMode: { ui1: 'v' } });
        const half = read([W(['t1', 'l1'], ['ctlr', 'ui1'])]);
        expect.soft(half.points.ui1.display).toBe('OPEN');
        expect.soft(faultIds(half)).toEqual(['ui-open-ui1']);
        const turned = read([W(['t1', 'l2'], ['ctlr', 'ui1']), W(['t1', 'l1'], ['ctlr', 'com-a'])]);
        expect.soft(turned.points.ui1.state).toBe('fault');
        expect.soft(faultIds(turned)).toEqual(['ui-mode-ui1']);
    });
});

// ── a relay is a dry contact between BO-C and its BO terminal ────────

test.describe('wiring-engine: an output is a dry contact, fed from either side and either leg', () => {

    const OFF = { state: 'ok', display: 'OFF', led: 'off' };
    const ON = { state: 'ok', display: 'ON', led: 'run' };

    // One contactor f1, solved with BO1 OFF and then ON.
    function both(Wiring, wires, more) {
        const panel = poweredPanel(Wiring, [...(more || []), fan(Wiring, 'f1')], wires);
        return [false, true].map((on) => Wiring.evaluate(panel, { bo: { bo1: on } }));
    }

    function expectSwitched(Wiring, wires, at, more) {
        const [off, on] = both(Wiring, wires, more);
        expect.soft(off.points.bo1, at + ', OFF').toEqual(OFF);
        expect.soft(on.points.bo1, at + ', ON').toEqual(ON);
        expect.soft(faultIds(off).concat(faultIds(on)), at).toEqual([]);
        expect.soft([off.power.vaUsed, on.power.vaUsed], at + ', VA').toEqual([8, 18]);
        expect.soft([off.driven.f1.energized, on.driven.f1.energized], at + ', energized').toEqual([false, true]);
    }

    test('a contactor switched on its common side reads right, and runs only while the output is ON', () => {
        const Wiring = loadEngine();
        expectSwitched(Wiring, [
            W(['ctlr', 'boc'], ['ctlr', '24com']), W(['f1', 'l1'], ['ctlr', 'bo1']), W(['f1', 'l2'], ['ctlr', '24v']),
        ], 'BO-C on 24COM, contactor from BO1 to 24V~');
    });

    test('a relay fed at its own terminal, from either leg, reads OFF and ON and never idle', () => {
        const Wiring = loadEngine();
        for (const [leg, back] of [['24v', 'com-a'], ['24com', '24v']]) {
            expectSwitched(Wiring, [
                W(['ctlr', 'bo1'], ['ctlr', leg]), W(['f1', 'l1'], ['ctlr', 'boc']), W(['f1', 'l2'], ['ctlr', back]),
            ], 'BO1 on ' + leg + ', contactor from BO-C to ' + back);
        }
    });

    test('a circuit that cannot complete is a fault in both commands', () => {
        const Wiring = loadEngine();
        const second = () => [Wiring.createDevice('xfmr', 'x2')];
        const onBo1 = W(['f1', 'l1'], ['ctlr', 'bo1']);
        const benches = [
            ['BO-C not landed', ['bo-unpwr-bo1', 'bo-unpwr-bo1'], [onBo1, W(['f1', 'l2'], ['ctlr', 'com-a'])]],
            ['both sides on common', ['bo-unpwr-bo1', 'bo-unpwr-bo1'],
                [W(['ctlr', 'boc'], ['ctlr', '24com']), onBo1, W(['f1', 'l2'], ['ctlr', 'com-a'])]],
            ['BO-C on an untied second common, contactor to the first 24V~', ['bo-noret-bo1', 'bo-unpwr-bo1'],
                [W(['ctlr', 'boc'], ['x2', 'com']), onBo1, W(['f1', 'l2'], ['ctlr', '24v'])], second()],
            ['BO-C on 24COM, contactor to a floating second hot', ['bo-noret-bo1', 'bo-unpwr-bo1'],
                [W(['ctlr', 'boc'], ['ctlr', '24com']), onBo1, W(['f1', 'l2'], ['x2', 'hot'])], second()],
        ];
        for (const [at, ids, wires, more] of benches) {
            const [off, on] = both(Wiring, wires, more);
            expect.soft([off.points.bo1.state, on.points.bo1.state], at).toEqual(['fault', 'fault']);
            expect.soft([...faultIds(off), ...faultIds(on)], at).toEqual(ids);
            expect.soft([off.power.vaUsed, on.power.vaUsed], at + ', VA').toEqual([8, 8]);
            expect.soft([off.driven.f1.energized, on.driven.f1.energized], at).toEqual([false, false]);
        }
        // Both contactor leads on one net is no circuit, however BO-C is fed.
        // (ON, this bench shorts the transformer, so only OFF is asked.)
        const [off] = both(Wiring, [
            W(['ctlr', 'boc'], ['ctlr', '24com']), W(['ctlr', 'bo1'], ['ctlr', '24v']),
            onBo1, W(['f1', 'l2'], ['ctlr', 'bo1']),
        ]);
        expect.soft(off.points.bo1).toEqual({ state: 'fault', display: 'DEAD', led: 'warn' });
        expect.soft(faultIds(off)).toEqual(['bo-noret-bo1']);
    });

    test('two transformers with their commons tied switch a common side like one', () => {
        const Wiring = loadEngine();
        expectSwitched(Wiring, [
            W(['ctlr', 'boc'], ['x2', 'com']), W(['x2', 'com'], ['ctlr', '24com']),
            W(['f1', 'l1'], ['ctlr', 'bo1']), W(['f1', 'l2'], ['x2', 'hot']),
        ], 'BO-C on the tied commons, contactor to the second hot', [Wiring.createDevice('xfmr', 'x2')]);
    });

    test('a coil that has power is never told it has none', () => {
        const Wiring = loadEngine();
        for (const [leg, back] of [['24v', 'com-a'], ['24com', '24v']]) {
            const at = 'BO1 on ' + leg + ', contactor from BO1 to ' + back + ', BO-C empty';
            const [off, on] = both(Wiring, [
                W(['ctlr', 'bo1'], ['ctlr', leg]), W(['f1', 'l1'], ['ctlr', 'bo1']), W(['f1', 'l2'], ['ctlr', back]),
            ]);
            expect.soft([off.points.bo1, on.points.bo1], at).toEqual([OFF, ON]);
            expect.soft(faultIds(off).concat(faultIds(on)), at).toEqual([]);
            expect.soft([off.driven.f1.energized, on.driven.f1.energized], at).toEqual([true, true]);
        }
    });

    test('a contactor between the two outputs, one of them fed, runs when the other comes ON', () => {
        const Wiring = loadEngine();
        const r = Wiring.evaluate(poweredPanel(Wiring, [fan(Wiring, 'f1'), contact(Wiring, 'k1', true)], [
            W(['ctlr', 'boc'], ['ctlr', '24com']), W(['f1', 'l1'], ['ctlr', 'bo1']), W(['f1', 'l2'], ['ctlr', 'bo2']),
            W(['k1', 'a'], ['ctlr', 'bo1']), W(['k1', 'b'], ['ctlr', '24v']),
        ]), { bo: { bo2: true } });
        expect.soft(r.points.bo2).toEqual(ON);
        expect.soft(faultIds(r)).toEqual([]);
        expect.soft(r.driven.f1).toEqual({ energized: true });
    });

    // Known behaviour, the first open note of codebase-issues #422: the first
    // contactor in the device list answers for the output.
    test('two contactors on one output: the first in the list answers, and each says what it does', () => {
        const Wiring = loadEngine();
        const r = Wiring.evaluate(poweredPanel(Wiring, [fan(Wiring, 'bad'), fan(Wiring, 'good')], [
            ...FED, W(['bad', 'l1'], ['ctlr', 'bo1']),           // no return
            W(['good', 'l1'], ['ctlr', 'bo1']), W(['good', 'l2'], ['ctlr', '24com']),
        ]), { bo: { bo1: true } });
        expect(r.points.bo1).toEqual({ state: 'fault', display: 'DEAD', led: 'warn' });
        expect(faultIds(r)).toEqual(['bo-noret-bo1']);
        expect(r.driven).toEqual({ bad: { energized: false }, good: { energized: true } });
    });
});

// ── what each load gets ─────────────────────────────────────────────

test.describe('wiring-engine: `driven` says what each load gets', () => {

    const LANDS = { pwr: '24v', com: '24com', sig: 'ao1', scom: 'com-b' };

    // An actuator landed right, less the leads in `not`.
    function actuator(Wiring, not, more) {
        const wires = Object.keys(LANDS).filter((t) => t !== not).map((t) => W(['a1', t], ['ctlr', LANDS[t]]));
        const panel = poweredPanel(Wiring, [Wiring.createDevice('act010', 'a1')], [...wires, ...(more || [])]);
        return Wiring.evaluate(panel, { ao: { ao1: 40 } }).driven.a1;
    }

    test('an actuator: its 24 VAC, the output its Y lead is on, and its signal common', () => {
        const Wiring = loadEngine();
        const good = { powered: true, ao: 'ao1', refOk: true };
        expect.soft(actuator(Wiring)).toEqual(good);
        expect.soft(actuator(Wiring, 'pwr'), 'no 24V~').toEqual({ ...good, powered: false });
        expect.soft(actuator(Wiring, 'com'), 'no 24COM').toEqual({ ...good, powered: false });
        expect.soft(actuator(Wiring, 'sig'), 'Y not landed').toEqual({ ...good, ao: null });
        expect.soft(actuator(Wiring, 'sig', [W(['a1', 'sig'], ['ctlr', 'ao2'])]), 'Y on AO2').toEqual({ ...good, ao: 'ao2' });
        expect.soft(actuator(Wiring, 'scom'), 'signal common not landed').toEqual({ ...good, refOk: false });
    });

    test('a blown fuse powers nothing', () => {
        const Wiring = loadEngine();
        const r = Wiring.evaluate(poweredPanel(Wiring, [
            Wiring.createDevice('xfmr', 'x2'), Wiring.createDevice('act010', 'a1'), fan(Wiring, 'f1'),
        ], [
            ...Object.keys(LANDS).map((t) => W(['a1', t], ['ctlr', LANDS[t]])),
            W(['f1', 'l1'], ['x1', 'hot']), W(['f1', 'l2'], ['x1', 'com']),
            W(['x2', 'hot'], ['x2', 'com']),         // the short is on the second transformer
        ]), {});
        expect(r.power.blownFuse, 'sanity').toBe(true);
        expect(r.driven.a1.powered).toBe(false);
        expect(r.driven.f1.energized).toBe(false);
    });

    test('a dead controller\'s relays are open: it runs no contactor, and one across the transformer runs', () => {
        const Wiring = loadEngine();
        const r = Wiring.evaluate({
            devices: [Wiring.createDevice('xfmr', 'x1'), fan(Wiring, 'f1'), fan(Wiring, 'f2')],
            wires: [
                W(['x1', 'com'], ['ctlr', '24com']),     // 24V~ not landed
                W(['x1', 'hot'], ['ctlr', 'boc']),
                W(['f1', 'l1'], ['ctlr', 'bo1']), W(['f1', 'l2'], ['ctlr', '24com']),
                W(['f2', 'l1'], ['x1', 'hot']), W(['f2', 'l2'], ['x1', 'com']),
            ],
        }, { bo: { bo1: true } });
        expect(r.power.powered, 'sanity').toBe(false);
        expect(r.driven).toEqual({ f1: { energized: false }, f2: { energized: true } });
    });
});

// ── two transformers ────────────────────────────────────────────────
// x1 powers the controller, except in the last test. x2 stands beside it,
// its common tied to x1's or not. One transformer has to be across a load for
// the load to have power.

test.describe('wiring-engine: a power circuit is complete only across one transformer', () => {

    const TIE = W(['x2', 'com'], ['x1', 'com']);
    const second = (Wiring, devices, wires, tied) => poweredPanel(Wiring,
        [Wiring.createDevice('xfmr', 'x2'), ...devices], tied ? [...wires, TIE] : wires);
    // A load's hot and common leads on two transformers, one way and the other.
    const SPLITS = [[['x2', 'hot'], ['ctlr', '24com']], [['ctlr', '24v'], ['x2', 'com']]];

    test('an actuator with its supply leads on two transformers has no power, and its point says so', () => {
        const Wiring = loadEngine();
        for (const [hot, com] of SPLITS) {
            const read = (tied) => Wiring.evaluate(second(Wiring, [Wiring.createDevice('act010', 'a1')], [
                W(['a1', 'pwr'], hot), W(['a1', 'com'], com),
                W(['a1', 'sig'], ['ctlr', 'ao1']), W(['a1', 'scom'], ['ctlr', 'com-a']),
            ], tied), { ao: { ao1: 40 } });
            const at = hot.join(' ') + ' and ' + com.join(' ');
            const apart = read(false);
            expect.soft(apart.driven.a1.powered, at).toBe(false);
            expect.soft(apart.points.ao1, at).toEqual({ state: 'fault', display: 'DEAD', led: 'alarm' });
            expect.soft(faultIds(apart), at).toEqual(['ao-unpwr-ao1']);
            const tied = read(true);
            expect.soft(tied.driven.a1.powered, at + ', commons tied').toBe(true);
            expect.soft(tied.points.ao1.state, at + ', commons tied').toBe('ok');
            expect.soft(faultIds(tied), at + ', commons tied').toEqual([]);
        }
    });

    test('a contactor fed from one transformer and returned to another is a fault in both commands', () => {
        const Wiring = loadEngine();
        const SPLIT = 'BO1: the load is fed from one transformer and returns to another — ' +
            'their commons are not tied, so the circuit never completes.';
        const NO_RETURN = 'BO1: the load has no return to COM — the circuit never completes.';
        const read = (wires, on, tied) => Wiring.evaluate(second(Wiring, [fan(Wiring, 'f1')], wires, tied), { bo: { bo1: on } });
        const BO1 = ['ctlr', 'bo1'], BOC = ['ctlr', 'boc'];
        const benches = SPLITS.flatMap(([hot, com]) => [
            // fed at BO-C, contactor on BO1; and fed at BO1, contactor on BO-C
            [SPLIT, [W(BOC, hot), W(['f1', 'l1'], BO1), W(['f1', 'l2'], com)]],
            [SPLIT, [W(BO1, hot), W(['f1', 'l1'], BOC), W(['f1', 'l2'], com)]],
        ]);
        // x2's hot on 24COM: that net is hot and a common at once.
        const SERIES = [W(['x2', 'hot'], ['ctlr', '24com']), W(BOC, ['ctlr', '24com']), W(['f1', 'l1'], BO1)];
        benches.push([SPLIT, [...SERIES, W(['f1', 'l2'], ['ctlr', 'com-a'])]]);
        benches.push([NO_RETURN, SERIES]);
        benches.push([NO_RETURN, [W(BOC, ['x2', 'hot']), W(['f1', 'l1'], BO1)]]);
        for (const [text, wires] of benches) {
            const at = wires.map((w) => w.a.join('.') + '=' + w.b.join('.')).join(' ');
            for (const on of [false, true]) {
                const r = read(wires, on);
                expect.soft(r.points.bo1, at + ', ' + on).toEqual({ state: 'fault', display: 'DEAD', led: 'warn' });
                expect.soft(r.faults.map((f) => [f.id, f.text]), at + ', ' + on).toEqual([['bo-noret-bo1', text]]);
                expect.soft([r.driven.f1.energized, r.power.vaUsed], at + ', ' + on).toEqual([false, 8]);
            }
        }
        for (const [, wires] of benches.slice(0, 4)) {
            const r = read(wires, true, true);
            expect.soft(faultIds(r), 'commons tied').toEqual([]);
            expect.soft([r.points.bo1.display, r.driven.f1.energized], 'commons tied').toEqual(['ON', true]);
        }
        // A coil across x2 as it stands has power, whatever feeds BO-C.
        const has = read([W(BOC, ['ctlr', '24v']), W(BO1, ['x2', 'hot']), W(['f1', 'l1'], BO1), W(['f1', 'l2'], ['x2', 'com'])], false);
        expect.soft([faultIds(has), has.driven.f1.energized], 'coil with power').toEqual([[], true]);
    });

    test('a 0-10 V transmitter with its supply leads on two transformers has no power', () => {
        const Wiring = loadEngine();
        for (const [hot, com] of SPLITS) {
            const read = (tied) => Wiring.evaluate(second(Wiring, [Wiring.createDevice('xmtr010', 'v1')], [
                W(['v1', 'pwr'], hot), W(['v1', 'com'], com), W(['v1', 'sig'], ['ctlr', 'ui1']),
            ], tied), { uiMode: { ui1: 'v' } });
            const at = hot.join(' ') + ' and ' + com.join(' ');
            expect.soft(read(false).points.ui1, at).toEqual({ state: 'fault', display: '0.0 V', led: 'alarm' });
            expect.soft(faultIds(read(false)), at).toEqual(['ui-unpwr-ui1']);
            expect.soft(read(true).points.ui1, at + ', commons tied').toEqual({ state: 'ok', display: '4.6 V', led: 'run' });
            expect.soft(faultIds(read(true)), at + ', commons tied').toEqual([]);
        }
    });

    test('a controller with its supply leads on two transformers is not powered', () => {
        const Wiring = loadEngine();
        const read = (on24v, on24com, tied) => Wiring.evaluate({
            devices: ['x1', 'x2'].map((id) => Wiring.createDevice('xfmr', id)),
            wires: [W(['x1', on24v], ['ctlr', '24v']), W(['x2', on24com], ['ctlr', '24com']), ...(tied ? [TIE] : [])],
        }, {});
        const right = read('hot', 'com');
        expect.soft([right.power.powered, right.power.openCommon]).toEqual([false, true]);
        expect.soft(faultIds(right)).toEqual(['open-common']);
        const reversed = read('com', 'hot');
        expect.soft([reversed.power.powered, reversed.power.reversed], 'leads swapped').toEqual([false, false]);
        expect.soft(faultIds(reversed), 'leads swapped').toEqual(['no-hot']);
        expect.soft([read('hot', 'com', true), read('com', 'hot', true)].map((r) => [r.power.powered, faultIds(r)]),
            'commons tied').toEqual([[true, []], [true, ['reversed']]]);
    });
});

// ── the outputs against the circuit itself ──────────────────────────
// Random benches of one actuator and one or two contactors, on one or two
// transformers. The nets, and which of them a transformer is across, are
// worked out here. Two things are taken from the solver: whether the
// controller has power, so that its relays can close, and whether the fuse
// is whole.

test.describe('wiring-engine: outputs against an independent circuit check', () => {

    const at = (end) => end.join('|');

    // Which net each terminal is on: wires, the COM terminals bonded to
    // 24COM, and BO-C bonded to each output in `closed`.
    function netsOf(wires, closed) {
        const up = {};
        const find = (x) => { while (up[x] !== undefined) x = up[x]; return x; };
        const join = (a, b) => { const p = find(a), q = find(b); if (p !== q) up[p] = q; };
        wires.forEach((w) => join(at(w.a), at(w.b)));
        ['com-a', 'com-b'].forEach((t) => join('ctlr|24com', 'ctlr|' + t));
        closed.forEach((t) => join('ctlr|boc', 'ctlr|' + t));
        return find;
    }

    // One transformer's hot is on the first lead and its common on the second.
    const across = (find, xfmrs, id, hot, com) => xfmrs.some((x) =>
        find(x + '|hot') === find(id + '|' + hot) && find(x + '|com') === find(id + '|' + com));
    // A coil runs either way round.
    const runs = (find, xfmrs, id) => across(find, xfmrs, id, 'l1', 'l2') || across(find, xfmrs, id, 'l2', 'l1');

    test('a contactor or an actuator has power exactly when its circuit is complete, and its point never argues with that', () => {
        const Wiring = loadEngine();
        let seed = 20261229;
        const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
        const pick = (list) => list[Math.floor(rnd() * list.length)];

        const bad = { circuit: [], command: [], reading: [] };
        const seen = { energized: 0, stopped: 0, powered: 0, unpowered: 0, live: 0, two: 0, on: 0, fault: 0 };
        for (let n = 0; n < 5000; n++) {
            const xfmrs = rnd() < 0.25 ? ['x1', 'x2'] : ['x1'];
            const fans = rnd() < 0.75 ? ['f1'] : ['f1', 'f2'];
            const legs = [['ctlr', '24v'], ['ctlr', '24com'], ['ctlr', 'com-a']];
            const wires = [W(['x1', 'hot'], ['ctlr', '24v']), W(['x1', 'com'], ['ctlr', '24com'])];
            if (xfmrs.length > 1) {
                legs.push(['x2', 'hot'], ['x2', 'com']);
                if (rnd() < 0.5) wires.push(W(['x2', 'com'], ['ctlr', '24com']));
            }
            const outs = [['ctlr', 'boc'], ['ctlr', 'bo1'], ['ctlr', 'bo2']];
            outs.forEach((o) => { if (rnd() < 0.5) wires.push(W(o, pick(legs))); });
            fans.forEach((id) => ['l1', 'l2'].forEach((t) => {
                const r = rnd();
                if (r < 0.9) wires.push(W([id, t], pick(r < 0.45 ? outs : legs)));
            }));
            wires.push(W(['a1', 'pwr'], pick(legs)), W(['a1', 'com'], pick(legs)),
                W(['a1', 'sig'], ['ctlr', 'ao1']), W(['a1', 'scom'], ['ctlr', 'com-a']));
            const panel = {
                devices: xfmrs.map((id) => Wiring.createDevice('xfmr', id))
                    .concat(fans.map((id) => fan(Wiring, id)), Wiring.createDevice('act010', 'a1')),
                wires,
            };
            const bench = wires.slice(2).map((w) => at(w.a) + '=' + at(w.b)).join(' ');

            const results = [false, true].map((on) => {
                const r = Wiring.evaluate(panel, { bo: { bo1: on } });
                const find = netsOf(wires, on && r.power.powered ? ['bo1'] : []);
                fans.forEach((id) => {
                    const want = !r.power.blownFuse && runs(find, xfmrs, id);
                    seen[want ? 'energized' : 'stopped'] += 1;
                    if (r.driven[id].energized !== want) bad.circuit.push(id + ' with BO1 ' + on + ': ' + bench);
                });
                const fed = !r.power.blownFuse && across(find, xfmrs, 'a1', 'pwr', 'com');
                seen[fed ? 'powered' : 'unpowered'] += 1;
                if (r.driven.a1.powered !== fed) bad.circuit.push('a1 with BO1 ' + on + ': ' + bench);
                if (r.power.powered && (r.points.ao1.state === 'ok') !== fed) {
                    bad.reading.push('AO1 ' + r.points.ao1.state + ', actuator ' + (fed ? 'fed' : 'dead') + ': ' + bench);
                }
                return r;
            });
            if (results.some((r) => !r.power.powered)) continue;

            seen.live += 1;
            if (xfmrs.length > 1) seen.two += 1;
            const [off, on] = results;
            if (off.points.bo1.state !== on.points.bo1.state) {
                bad.command.push(off.points.bo1.state + ' then ' + on.points.bo1.state + ': ' + bench);
            }
            if (fans.length > 1) continue;
            results.forEach((r) => ['bo1', 'bo2'].forEach((t) => {
                const p = r.points[t];
                if (p.state === 'ok' && p.display === 'ON') {
                    seen.on += 1;
                    if (!r.driven.f1.energized) bad.reading.push(t + ' ON, contactor stopped: ' + bench);
                } else if (p.state === 'fault') {
                    seen.fault += 1;
                    if (r.driven.f1.energized) bad.reading.push(t + ' in fault, contactor running: ' + bench);
                }
            }));
        }
        for (const [what, count] of Object.entries(seen)) {
            expect(count, 'sanity: the benches reach "' + what + '"').toBeGreaterThan(100);
        }
        const first = (list) => [list.length, ...list.slice(0, 3)];
        expect.soft(first(bad.circuit), 'power is what the circuit says').toEqual([0]);
        expect.soft(first(bad.command), 'BO1\'s state does not change with its own command').toEqual([0]);
        expect.soft(first(bad.reading), 'one contactor: ON means it runs, a fault means it does not').toEqual([0]);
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
