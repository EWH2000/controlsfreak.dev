// Engine-direct tests for the job solver of /scripts/wiring-engine.js: a panel
// that is wired to a drawing, `state.drawing` true. The free-bench solver, which
// answers without it, has wiring-engine.spec.js. Same vm loader as that one; the
// `page` fixture is unused.

const fs   = require('node:fs');
const path = require('node:path');
const vm   = require('node:vm');
const { test, expect } = require('@playwright/test');

const Wiring = vm.runInNewContext(fs.readFileSync(
    path.join(__dirname, '..', 'html', 'scripts', 'wiring-engine.js'), 'utf8') + '\n; Wiring;', {});

const TYPES = { x: 'xfmr', t: 'therm10k', v: 'xmtr010', m: 'xmtr420', c: 'dryContact', s: 'lowLimit', a: 'act010', f: 'relayFan' };
const end = (s) => (s.includes('.') ? s.split('.') : ['ctlr', s]);

// 'c.a>ui1' is a wire from terminal a of device c to UI1. The first letter of a
// device's id is its type, and a device is on the panel because a wire names it.
// `order` puts those ids first in the device list, in its own order.
function panelOf(text, order) {
    const wires = text.trim().split(/\s+/).map((w) => { const [a, b] = w.split('>').map(end); return { a, b }; });
    const ids = Array.from(new Set([...(order || []), ...wires.flatMap((w) => [w.a[0], w.b[0]])])).filter((id) => id !== 'ctlr');
    return { devices: ids.map((id) => Wiring.createDevice(TYPES[id[0]], id)), wires };
}
const POWER = 'x.hot>24v x.com>24com ';
// A powered controller with `more` wired to it, solved as a job.
const solve = (more, state, order) => Wiring.evaluate(panelOf(POWER + more, order), { drawing: true, ...state });

const faultIds = (r) => r.faults.map((f) => f.id);
const lines = (r) => r.faults.map((f) => [f.id, f.text]);

test.describe('wiring-engine, a job: which solver answers', () => {

    test('`drawing` picks it, and only the job solver returns what a job needs', () => {
        const panel = panelOf(POWER + 'c.a>ui1 c.b>com-a');
        const own = (r) => ['contacts', 'sets', 'loopMa'].map((k) => k in r);
        for (const state of [undefined, null, {}, { drawing: false, called: ['bo1'], ownCommon: true, loadsOnBo: true }]) {
            const r = Wiring.evaluate(panel, state);
            expect.soft(faultIds(r), JSON.stringify(state)).toEqual([]);
            expect.soft(own(r), JSON.stringify(state)).toEqual([false, false, false]);
        }
        const job = Wiring.evaluate(panel, { drawing: true });
        expect(faultIds(job)).toEqual(['land-ui1']);
        expect(own(job)).toEqual([true, true, true]);
    });
});

test.describe('wiring-engine, a job: what is named', () => {

    const TIED = ' are tied together by wire. Take off the wire that joins them.';

    test('a wrong lead, a second device on an input and a tie are named, and their points are crossed', () => {
        const benches = [
            ['a dry contact on UI1', 'c.a>ui1 c.b>com-a', ['ui1'], 'land-ui1'],
            ['two thermistors on UI1', 't.l1>ui1 t.l2>com-a t2.l1>ui1 t2.l2>com-a', ['ui1'], 'ui-two-ui1'],
            ['one thermistor on two inputs', 't.l1>ui1 t.l2>com-a ui1>ui2', ['ui1', 'ui2'], 'cross-ui1-ui2'],
            ['BO1 to BO2', '24v>boc bo1>bo2', ['bo1', 'bo2'], 'cross-bo1-bo2'],
            ['UI1 to COM', 'ui1>com-a', ['ui1'], 'cross-com-a-ui1'],
            ['BO1 and BO-C both on 24V~', '24v>boc 24v>bo1', ['bo1'], 'cross-24v-boc-bo1'],
            ['BO-C, BO2 and BI1 on COM', 'boc>24com bo2>com-a bi1>com-a', ['bi1', 'bo2'], 'cross-com-a-bi1-bo2'],
            ['UI4 and BO2 on COM, BO-C loose', 'ui4>com-a bo2>com-a', ['ui4', 'bo2'], 'cross-com-a-ui4-bo2'],
        ];
        for (const [at, wires, terms, id] of benches) {
            const r = solve(wires);
            expect.soft(faultIds(r), at).toEqual([id]);
            expect.soft(terms.map((t) => r.points[t].crossed), at).toEqual(terms.map(() => true));
        }
    });

    test('a terminal fed from the wrong side is named in its own words', () => {
        const benches = [
            ['24v>ui2', ['cross-24v-ui2', '24V~ and UI2' + TIED]],
            ['ao1>com-a', ['cross-com-a-ao1', 'COM and AO1' + TIED]],
            ['loop>bi1', ['cross-loop-bi1', 'LOOP+ and BI1' + TIED]],
            ['24v>ui1 ui1>ui2', ['cross-24v-ui1-ui2',
                '24V~, UI1 and UI2 are tied together by wire. Take off the wires that join them.']],
            // No cure by transmitter: a thermistor's input takes none.
            ['t.l1>ui1 t.l2>com-a loop>ui1', ['ui-loopdirect-ui1', 'UI1: LOOP+ is wired straight to the input — loop power ' +
                'with no transmitter in its path. Take off the wire that joins them. Reads pinned at one end.']],
        ];
        for (const [wires, line] of benches) expect.soft(lines(solve(wires)), wires).toEqual([line]);
    });

    test('an output the program calls is not named for a wire to COM: the call blows the fuse', () => {
        const wires = '24v>boc bo1>24com';
        expect.soft(faultIds(solve(wires, { called: [] }))).toEqual(['cross-24com-bo1']);
        expect.soft(faultIds(solve(wires, { called: ['bo1'] }))).toEqual([]);
        expect.soft(faultIds(solve(wires, { called: ['bo1'], bo: { bo1: true } }))).toEqual(['short-xfmr']);
    });

    test('`loadsOnBo` lets a switched output feed an actuator that has its Y lead on an analog output', () => {
        const JOB = { called: ['bo1'] };
        const land = (wires, state) => lines(solve('24v>boc a.com>24com a.scom>com-b ' + wires, state))
            .filter(([id]) => id.startsWith('land-'));
        const SAFE = { ...JOB, loadsOnBo: true };
        const stray = (bo, lead) => bo.toUpperCase() + ' has a lead on it that does not belong there: ' + lead + '. On this job ';
        const ANY = 'a binary output takes a contactor or a contact.';
        const BO1 = 'BO1 takes a contactor, a contact, or a 24 VAC supply lead of an actuator that has its Y lead on an analog output.';

        expect.soft(land('a.sig>ao1 a.pwr>bo1', JOB)).toEqual([['land-bo1', stray('bo1', '0-10V ACTUATOR 24V~') + ANY]]);
        expect.soft(land('a.sig>ao1 a.pwr>bo1', SAFE)).toEqual([]);
        // BO2 is an output no program switches.
        expect.soft(land('a.sig>ao1 a.pwr>bo2', JOB)).toEqual([['land-bo2', stray('bo2', '0-10V ACTUATOR 24V~') + ANY]]);
        expect.soft(land('a.sig>ao1 a.pwr>bo2', SAFE)).toEqual([['land-bo2', stray('bo2', '0-10V ACTUATOR 24V~') +
            'BO2 takes a contactor or a contact.']]);
        // A spare actuator: its Y lead is on nothing.
        expect.soft(land('a.pwr>bo1', SAFE)).toEqual([['land-bo1', stray('bo1', '0-10V ACTUATOR 24V~') + BO1]]);
        expect.soft(land('t.l1>bo1 t.l2>com-a', JOB)).toEqual([['land-bo1', stray('bo1', '10K THERMISTOR S') + ANY]]);
        expect.soft(land('t.l1>bo1 t.l2>com-a', SAFE)).toEqual([['land-bo1', stray('bo1', '10K THERMISTOR S') + BO1]]);
    });

    test('of that actuator\'s leads only its 24V~ and its 24COM may be on the output', () => {
        const on = (bo) => faultIds(solve(bo + ' a.sig>ao1', { called: ['bo1'], loadsOnBo: true })).filter((id) => id.startsWith('land-'));
        expect.soft(on('24v>boc a.pwr>bo1 a.com>24com a.scom>com-b'), '24V~').toEqual([]);
        expect.soft(on('24com>boc a.com>bo1 a.pwr>24v a.scom>com-b'), '24COM').toEqual([]);
        expect.soft(on('24v>boc a.scom>bo1 a.pwr>24v a.com>24com'), 'its signal common').toEqual(['land-bo1']);
        // The Y lead joins the output to AO1 by wire, so that tie is named.
        expect.soft(faultIds(solve('24v>boc a.sig>ao1 a.sig>bo1 a.pwr>24v a.com>24com a.scom>com-b', { called: ['bo1'], loadsOnBo: true })),
            'its Y lead').toEqual(['cross-ao1-bo1']);
    });

    test('a lead of the wrong kind is named in the words of the terminal it is on', () => {
        const benches = [
            ['t.l1>ao1 t.l2>com-a', 'AO1 has a lead on it that does not belong there: 10K THERMISTOR S. ' +
                'On this controller an analog output takes an actuator\'s Y lead.'],
            ['a.scom>ao1', 'AO1 has a lead on it that does not belong there: 0-10V ACTUATOR COM. ' +
                'On this controller an analog output takes an actuator\'s Y lead.'],
            ['v.pwr>ui1', 'UI1 has a lead on it that does not belong there: 0-10V XMTR +24. ' +
                'On this controller a universal input takes a sensor\'s signal lead.'],
            ['t.l1>bi1 a.scom>bi1', 'BI1 has leads on it that do not belong there: 0-10V ACTUATOR COM, 10K THERMISTOR S. ' +
                'On this controller a binary input takes a contact.'],
            ['t.l1>loop t.l2>com-a', 'LOOP+ has a lead on it that does not belong there: 10K THERMISTOR S. ' +
                'On this controller LOOP+ takes a 4-20 mA transmitter\'s +.'],
        ];
        for (const [wires, text] of benches) {
            expect.soft(lines(solve(wires)).filter(([id]) => id.startsWith('land-')).map(([, t]) => t), wires).toEqual([text]);
        }
        // A contact may stand in a loop, between LOOP+ and the transmitter.
        expect.soft(faultIds(solve('c.a>loop c.b>m.plus m.minus>ui1', { uiMode: { ui1: 'ma' } }))).toEqual([]);
    });

    // A relay is a dry contact: it may be fed at its BO terminal, the load on BO-C.
    test('a leg on a BO terminal is a feed where nothing else could feed the relay, and a tie where something does', () => {
        for (const wires of ['24v>bo1 f.l1>boc f.l2>24com', '24com>bo1 f.l1>boc f.l2>24v', 'x2.hot>bo1 x2.com>24com f.l1>boc f.l2>24com']) {
            const r = solve(wires);
            expect.soft([faultIds(r), r.points.bo1.display], wires).toEqual([[], 'OFF']);
        }
        // BO-C is on the other leg, so the load is not judged: the tie is what is wrong.
        expect.soft(faultIds(solve('boc>24com 24v>bo1 f.l1>bo1'))).toEqual(['cross-24v-bo1']);
        expect.soft(faultIds(solve('boc>24com 24v>bo1 f.l1>bo1', { called: ['bo1'] })), 'left for the call to show').toEqual([]);
        // Each output on a leg of its own.
        expect.soft(faultIds(solve('24v>bo1 24com>bo2 f.l1>boc f.l2>24com'))).toEqual(['bo-unpwr-bo2', 'cross-24v-bo1', 'cross-24com-bo2']);
    });
});

test.describe('wiring-engine, a job: two devices on one input', () => {

    const TWO = (ui) => ['ui-two-' + ui.toLowerCase(), ui + ': more than one device is on this input. One input reads one device.'];
    const two = (wires, state) => lines(solve(wires, state)).filter(([id]) => id.startsWith('ui-two-'));

    test('by wire: a lead of each is landed there, though the second device is home on another input', () => {
        expect(two('t.l1>ui1 t.l2>com-a m.plus>ui1 m.minus>ui2')).toEqual([TWO('UI1')]);
    });

    test('through a closed contact: each input has one device wired to it, and the contact joins the two', () => {
        const wires = 't.l1>ui1 t.l2>com-a c.a>ui1 c.b>ui2 t2.l1>ui2 t2.l2>com-a';
        expect(two(wires)).toEqual([TWO('UI1'), TWO('UI2')]);
        const panel = panelOf(POWER + wires);
        panel.devices.find((d) => d.id === 'c').field.closed = false;
        expect(faultIds(Wiring.evaluate(panel, { drawing: true })), 'the contact open').toEqual(['land-ui1', 'land-ui2']);
    });

    test('a thermistor with one lead on the input and nothing on the other does not count beside another', () => {
        const one = solve('t.l1>ui1 t.l2>com-a t2.l2>ui1');
        expect([faultIds(one), one.points.ui1.display]).toEqual([[], '72.4°F']);
        expect(two('t.l1>ui1 t.l2>com-a t2.l2>ui1 t2.l1>c.a'), 'its other lead on something').toEqual([TWO('UI1')]);
    });
});

test.describe('wiring-engine, a job: the 4-20 mA loop', () => {

    const MA = { uiMode: { ui1: 'ma' } };
    const LINE = '4-20mA loop: the transmitter\'s − ';
    const LAND = ' Land − on a universal input.';
    const LOOP_SHORT = ['loop-short', 'LOOP+ is tied to COM — the loop supply is shorted. Take LOOP+ off COM.'];
    const ON_HOT = ['loop-ac', 'LOOP+ is on a transformer\'s 24 VAC hot leg — that puts AC on the DC loop supply. Take it off.'];
    const AROUND = ['ui-loopshort-ui1', 'UI1: the input is tied to COM — the loop current goes straight home around the input, ' +
        'which reads nothing. Take the input off COM. Reads 0 mA.'];

    test('landed right it reads, and `loopMa` has its current unrounded', () => {
        const panel = panelOf(POWER + 'm.plus>loop m.minus>ui1');
        panel.devices.find((d) => d.id === 'm').field.pct = 61.7;
        const r = Wiring.evaluate(panel, { drawing: true, ...MA });
        expect([faultIds(r), r.points.ui1.display]).toEqual([[], '13.9 mA']);
        expect(Object.keys(r.loopMa)).toEqual(['ui1']);
        expect(r.loopMa.ui1).toBeCloseTo(13.872, 9);
    });

    test('landed wrong with a lead on its input, it has one line, and the input reads 0.0 mA', () => {
        const benches = [
            ['m.plus>loop m.minus>ui1 loop>com-a', LOOP_SHORT],
            ['m.plus>loop m.minus>ui1 loop>24v', ['loop-ac',
                'LOOP+ is tied to 24V~ — that puts AC on the DC loop supply. Take LOOP+ off 24V~.']],
            ['m.plus>loop m.minus>ui1 x2.hot>loop x2.com>com-a', ON_HOT],
            ['m.plus>loop m.minus>ui1 ui1>com-a', AROUND],
            ['m.plus>ui1 m.minus>loop', ['ui-looprev-ui1', 'UI1: the 4-20mA transmitter is landed backwards — ' +
                'its + is on the input and its − is on LOOP+. Swap the two leads.']],
            ['m.plus>ui1 m.minus>com-a', ['ui-looprev-ui1', 'UI1: the 4-20mA transmitter\'s + is on the input — ' +
                '+ takes loop power from LOOP+, and − comes back to the input.']],
            ['m.plus>24v m.minus>ui1', ['ui-loop-ui1', 'UI1: a 4-20mA loop needs DC loop power — ' +
                'land + on LOOP+, not the 24 VAC hot leg. Reads 0 mA.']],
            ['m.minus>ui1', ['ui-loop-ui1', 'UI1: 4-20mA loop has no power — ' +
                'the + leg must come from the LOOP+ (DC loop-power) terminal. Reads 0 mA.']],
        ];
        for (const [wires, line] of benches) {
            const r = solve(wires, MA);
            expect.soft(lines(r), wires).toEqual([line]);
            expect.soft([r.points.ui1.state, r.points.ui1.display, r.loopMa.ui1], wires).toEqual(['fault', '0.0 mA', undefined]);
        }
    });

    // The header's list of what a job still reads loosely.
    test('LOOP+ counts as on COM or on 24 VAC, and an input with a loop on it as on COM, at an untied transformer\'s leg', () => {
        const ON_UI1 = ['land-ui1', 'UI1 has a lead on it that does not belong there: 24 VAC XFMR COM. ' +
            'On this controller a universal input takes a sensor\'s signal lead.'];
        const LOOP = 'm.plus>loop m.minus>ui1 ';
        expect.soft(lines(solve(LOOP + 'x2.com>loop x2.hot>c.a', MA))).toEqual([LOOP_SHORT]);
        expect.soft(lines(solve(LOOP + 'x2.hot>loop x2.com>c.a', MA))).toEqual([ON_HOT]);
        expect.soft(lines(solve(LOOP + 'x2.com>ui1 x2.hot>c.a', MA))).toEqual([AROUND, ON_UI1]);
    });

    test('a wrong input type is named beside the loop\'s own fault, and 0 mA is claimed only where it can show', () => {
        const r = solve('m.plus>24v m.minus>ui1');
        expect(lines(r)).toEqual([
            ['ui-loop-ui1', 'UI1: a 4-20mA loop needs DC loop power — land + on LOOP+, not the 24 VAC hot leg.'],
            ['ui-mode-ui1', 'UI1 is set to Resistance but this is a 4-20mA loop — set the input to Current.'],
        ]);
        expect([r.faults[1].want, r.points.ui1.display]).toEqual(['ma', 'FAULT']);
        expect(solve('', MA).points.ui1, 'an empty input set to mA').toEqual({ state: 'idle', display: '0.0 mA', led: 'off' });
        expect(solve('').points.ui1, 'and one set to R').toEqual({ state: 'idle', display: 'no sensor', led: 'off' });
    });

    test('a transmitter whose − is on no input has a line of its own, by where its two leads are', () => {
        const benches = [
            ['m.plus>loop', 'loop-open-m', 'is not landed — no input reads this loop.'],
            ['m.plus>loop m.minus>c.a', 'loop-open-m', 'is not on an input — no input reads this loop.'],
            ['m.plus>loop m.minus>com-a', 'loop-bypass-m', 'is on COM — no input is in the loop, so nothing reads it.'],
            ['m.plus>loop m.minus>24v', 'loop-wrongterm-m', 'is on 24V~, the 24 VAC hot leg — no input is in the loop.'],
            ['m.plus>loop m.minus>ao1', 'loop-wrongterm-m', 'is on AO1 — only a universal input reads a loop.'],
            ['m.plus>24v m.minus>com-a', 'loop-bypass-m', 'is on COM — no input is in the loop, so nothing reads it. ' +
                'Its + is on the 24 VAC hot leg: land + on LOOP+.'],
            ['m.plus>c.a m.minus>com-a', 'loop-bypass-m', 'is on COM — no input is in the loop, so nothing reads it. ' +
                'Its + is not on LOOP+: land + there.'],
        ];
        for (const [wires, id, says] of benches) expect.soft(lines(solve(wires)), wires).toEqual([[id, LINE + says + LAND]]);
    });
});

test.describe('wiring-engine, a job: what its points read', () => {

    // x2 is a second transformer with nothing tying it to the first.
    test('a return counts on the controller\'s own common only: a thermistor\'s, an actuator\'s signal common, and a contact\'s if asked', () => {
        const OTHER = 'x2.hot>s.a ';
        const therm = solve(OTHER + 't.l1>ui1 t.l2>x2.com');
        expect.soft([faultIds(therm), therm.points.ui1.display]).toEqual([['ui-open-ui1'], 'OPEN']);

        const act = solve(OTHER + 'a.sig>ao1 a.pwr>24v a.com>24com a.scom>x2.com');
        expect.soft([faultIds(act), act.points.ao1.display]).toEqual([['ao-scom-ao1'], '~~~']);
        expect.soft(act.driven.a).toEqual({ powered: true, ao: 'ao1', refOk: false });

        const contact = (state) => solve(OTHER + 'c.a>bi1 c.b>x2.com', state);
        expect.soft([faultIds(contact()), contact().points.bi1.display]).toEqual([[], 'CLOSED']);
        const own = contact({ ownCommon: true });
        expect.soft([faultIds(own), own.points.bi1.display], 'ownCommon').toEqual([['bi-open-bi1'], 'OPEN']);

        // Tied, the two commons are one.
        const TIED = 'x2.com>24com ';
        expect.soft(faultIds(solve(TIED + 't.l1>ui1 t.l2>x2.com a.sig>ao1 a.pwr>24v a.com>24com a.scom>x2.com c.a>bi1 c.b>x2.com',
            { ownCommon: true }))).toEqual([]);
    });

    test('a crossed input on 24 VAC reads pinned, two on LOOP+ claim no reading, and a crossed AO drives nothing', () => {
        expect.soft(solve('24v>ui2').points.ui2).toEqual({ state: 'fault', display: '∞ Ω', led: 'alarm', crossed: true });
        const pair = solve('loop>ui1 loop>ui2');
        expect.soft([faultIds(pair), pair.points.ui1.display, pair.points.ui2.display]).toEqual([['cross-loop-ui1-ui2'], 'CROSSED', 'CROSSED']);
        const ao = solve('ao1>ao2 a.sig>ao1 a.pwr>24v a.com>24com a.scom>com-a');
        expect.soft([ao.points.ao1.display, ao.driven.a]).toEqual(['CROSSED', { powered: true, ao: null, refOk: true }]);
    });

    test('a tie that another line already names gets no second one', () => {
        expect.soft(faultIds(solve('loop>com-a'))).toEqual(['loop-short']);
        expect.soft(faultIds(solve('loop>24v'))).toEqual(['loop-ac']);
        expect.soft(faultIds(solve('t.l1>ui1 t.l2>ui1 ui1>com-a'))).toEqual(['ui-short-ui1']);
    });

    test('two actuators on one output: the worst one answers, in either order', () => {
        const GOOD = 'a-good.sig>ao1 a-good.pwr>24v a-good.com>24com a-good.scom>com-a ';
        for (const order of [['a-good', 'a-bad'], ['a-bad', 'a-good']]) {
            const dark = solve(GOOD + 'a-bad.sig>ao1', {}, order);
            expect.soft([faultIds(dark), dark.points.ao1.display], 'first ' + order[0]).toEqual([['ao-unpwr-ao1'], 'DEAD']);
            const floats = solve(GOOD + 'a-bad.sig>ao1 a-bad.pwr>24v a-bad.com>24com', {}, order);
            expect.soft([faultIds(floats), floats.points.ao1.display], 'first ' + order[0]).toEqual([['ao-scom-ao1'], '~~~']);
        }
        const both = solve('a.sig>ao1 a2.sig>ao1 a2.pwr>24v a2.com>24com');
        expect([faultIds(both), both.points.ao1.display], 'no power is worse than no reference').toEqual([['ao-unpwr-ao1', 'ao-scom-ao1'], 'DEAD']);
    });

    test('a load behind a closed contact is judged beside one wired straight to the output', () => {
        const wires = 'boc>24v f.l1>bo1 f.l2>24com c.a>bo1 c.b>f2.l1';
        const r = solve(wires, { bo: { bo1: true } });
        expect([faultIds(r), r.points.bo1.display]).toEqual([['bo-noret-bo1'], 'DEAD']);
    });

    test('an output whose circuit cannot complete is DEAD or has no power, in the words of what is missing', () => {
        const OTHER = 'x2.com>c.a ';
        const benches = [
            ['boc>24v f.l1>bo1', 'DEAD', 'bo-noret-bo1', 'BO1: the load has no return to COM — the circuit never completes.'],
            [OTHER + 'x2.hot>boc f.l1>bo1 f.l2>24com', 'DEAD', 'bo-noret-bo1', 'BO1: the load is fed from one transformer and ' +
                'returns to another — their commons are not tied, so the circuit never completes.'],
            ['boc>24com f.l1>bo1', 'DEAD', 'bo-nohot-bo1', 'BO1: BO-C is on COM, so this relay switches the load\'s common side, ' +
                'and no 24V~ reaches the load\'s other lead.'],
            ['f.l1>bo1 f.l2>24com', 'NO PWR', 'bo-unpwr-bo1', 'BO1: BO-C is not fed from 24V~ — the relay clicks but no power ' +
                'reaches the load. Commands but stays dead.'],
        ];
        for (const [wires, reads, id, text] of benches) {
            const r = solve(wires, { bo: { bo1: true } });
            expect.soft([r.points.bo1.display, lines(r), r.driven.f], wires).toEqual([reads, [[id, text]], { energized: false }]);
        }
    });

    test('closed contacts across both relays do not swap the outputs\' loads, in either order', () => {
        for (const order of [['f', 'f2'], ['f2', 'f']]) {
            const r = solve('boc>24v f.l1>bo1 f.l2>24com f2.l1>bo2 c.a>boc c.b>bo1 c2.a>boc c2.b>bo2',
                { bo: { bo1: true, bo2: true } }, order);
            expect.soft([r.points.bo1.display, r.points.bo2.display, faultIds(r)], 'first ' + order[0])
                .toEqual(['ON', 'DEAD', ['bo-noret-bo2']]);
        }
    });

    test('a load on two outputs that are both ON draws its VA once', () => {
        const ON = { bo: { bo1: true, bo2: true } };
        const alone = solve('boc>24v f.l1>bo1 f.l2>24com', ON).power.vaUsed;
        expect(solve('boc>24v f.l1>bo1 f.l2>24com bo1>bo2', ON).power.vaUsed).toBe(alone);
        expect(alone, 'sanity: the contactor draws').toBeGreaterThan(solve('').power.vaUsed);
    });

    test('an input wired straight to COM reads CLOSED, and another input\'s contact does not count for it', () => {
        // BI1 is jumpered to COM with no contact on it: its path to COM is made.
        const panel = panelOf(POWER + 'bi1>com-a c.a>bi2 c.b>com-b');
        panel.devices.find((d) => d.id === 'c').field.closed = false;
        const r = Wiring.evaluate(panel, { drawing: true });
        expect(r.points.bi1).toEqual({ state: 'ok', display: 'CLOSED', led: 'run' });
        expect(r.points.bi2).toEqual({ state: 'ok', display: 'OPEN', led: 'off' });
        expect(faultIds(r)).toEqual([]);
        // Nor does one that only a closed relay joins to it: the tie is the one line.
        expect(faultIds(solve('bi1>bo1 c.a>boc', { bo: { bo1: true } }))).toEqual(['cross-bi1-bo1']);
    });

    test('a return on COM is no signal, though a closed contact has another input on COM too', () => {
        const r = solve('t.l2>ui1 t.l1>com-a c.a>ui2 c.b>com-b');
        expect([r.points.ui1.display, faultIds(r)]).toEqual(['72.4°F', ['land-ui2']]);
    });

    test('a device of an unknown type is skipped', () => {
        const panel = panelOf(POWER + 't.l1>ui1 t.l2>com-a');
        panel.devices.push({ type: 'nope', id: 'z' });
        expect(Wiring.evaluate(panel, { drawing: true }).points.ui1.display).toBe('72.4°F');
    });

    test('two contactors on one output: the worst one answers, in either order, and each says what it does', () => {
        for (const order of [['f-bad', 'f-good'], ['f-good', 'f-bad']]) {
            const r = solve('boc>24v f-bad.l1>bo1 f-good.l1>bo1 f-good.l2>24com', { bo: { bo1: true } }, order);
            expect(r.points.bo1, 'first ' + order[0]).toEqual({ state: 'fault', display: 'DEAD', led: 'warn' });
            expect(faultIds(r), 'first ' + order[0]).toEqual(['bo-noret-bo1']);
            expect(r.driven, 'first ' + order[0]).toEqual({ 'f-bad': { energized: false }, 'f-good': { energized: true } });
        }
    });

    test('a lone reversed controller runs, with a warn advisory', () => {
        const r = Wiring.evaluate(panelOf('x.hot>24com x.com>24v'), { drawing: true });
        expect(r.power.powered).toBe(true);
        expect(r.power.shorted).toBe(false);
        expect(r.faults.map((f) => [f.id, f.severity])).toEqual([['reversed', 'warn']]);
        expect(r.cues).toEqual({ blownFuse: false, dead: [] });
        // Its COM terminals are then on the hot leg, so an actuator returned to one has no reference.
        const act = Wiring.evaluate(panelOf('x.hot>24com x.com>24v a.sig>ao1 a.pwr>24com a.com>24v a.scom>com-b'), { drawing: true });
        expect([faultIds(act), act.points.ao1.display]).toEqual([['reversed', 'ao-scom-ao1'], '~~~']);
    });
});

// The two solvers share the tables, the contact sets, the union-find and the
// formatters. Each has its own copy of the nets and the power pass, and rules of
// its own for the points. None of these benches meets a rule that is stricter on
// a job.
test.describe('wiring-engine, a job: what it has in common with the free bench', () => {

    test('on these benches the two solvers give the same supply, points, lines and loads', () => {
        const ALL_ON = { bo: { bo1: true, bo2: true }, ao: { ao1: 40, ao2: 100 } };
        const type = (ui1) => ({ uiMode: { ui1 } });
        const ACT = 'a.sig>ao1 a.pwr>24v a.com>24com a.scom>com-b';
        // One load on every point that takes one: more than one transformer carries.
        const FULL = ['ui1', 'ui2', 'ui3', 'ui4'].map((ui) => `v${ui}.pwr>24v v${ui}.com>24com v${ui}.sig>${ui}`).join(' ') +
            ` boc>24v f.l1>bo1 f.l2>24com f2.l1>bo2 f2.l2>24com ${ACT} a2.sig>ao2 a2.pwr>24v a2.com>24com a2.scom>com-b`;
        const benches = [
            // the supply
            ['c.a>bi1'], ['x.hot>24v'], ['x.com>24com'], ['x.hot>24com x.com>24v'], ['x.hot>24v x2.com>24com'],
            [POWER + '24v>24com'], [POWER + 'x2.hot>24v x2.com>c.a'], [POWER + 'x2.hot>s.a x2.com>24com'],
            [POWER + FULL, { ...ALL_ON, uiMode: { ui1: 'v', ui2: 'v', ui3: 'v', ui4: 'v' } }],
            // the inputs
            [POWER + 't.l1>ui1 t.l2>com-a'], [POWER + 't.l2>ui1 t.l1>com-a'], [POWER + 't.l1>ui1'], [POWER + 't.l1>ui1 t.l2>ui1'],
            [POWER + 't2.l2>ui1 t.l1>ui1 t.l2>com-a'],
            [POWER + 't.l1>ui1 t.l2>com-a', type('v')], [POWER + 't.l1>ui1 t.l2>com-a', type('ma')],
            [POWER + 'v.pwr>24v v.com>24com v.sig>ui1', type('v')], [POWER + 'v.pwr>24v v.com>24com v.sig>ui1', type('r')],
            [POWER + 'v.pwr>24v v.sig>ui1', type('v')],
            [POWER + 'm.plus>loop m.minus>ui1', type('ma')], [POWER + 'm.plus>loop m.minus>ui1', type('v')],
            [POWER + 'c.a>bi1 c.b>com-a s.a>bi2'], [POWER + 's.a>bi1 s.b>c.a c.b>com-a'],
            // the outputs
            [POWER + ACT, ALL_ON], [POWER + 'a.sig>ao1', ALL_ON], [POWER + 'a.sig>ao1 a.pwr>24v a.com>24com', ALL_ON],
            [POWER + 'boc>24v f.l1>bo1 f.l2>24com', ALL_ON], [POWER + 'boc>24com f.l1>bo1 f.l2>24v', ALL_ON],
            [POWER + 'boc>24v bo1>s.c s.d>f.l1 f.l2>24com', ALL_ON], [POWER + 'f.l1>bo1 f.l2>24com'],
            [POWER + 'boc>24v f.l1>bo1 f2.l1>bo2 f2.l2>24com', ALL_ON],
            [POWER + '24v>bo1 f.l1>boc f.l2>24com', ALL_ON], [POWER + '24v>bo1 f.l1>bo1 f.l2>24com'],
            ['x.hot>boc f.l1>bo1 f.l2>x.com', ALL_ON],
        ];
        const ids = new Set();
        for (const [wires, state] of benches) {
            const [job, free] = [true, false].map((drawing) => {
                const r = Wiring.evaluate(panelOf(wires), { ...state, drawing });
                r.faults.forEach((f) => ids.add(f.id.replace(/-(?:ui|ao|bo|bi)\d$/, '')));
                return { power: r.power, points: r.points, lines: lines(r), driven: r.driven };
            });
            expect.soft(job, wires).toEqual(free);
        }
        expect(Array.from(ids).sort(), 'sanity: the faults they reach').toEqual([
            'ao-scom', 'ao-unpwr', 'bi-open', 'bo-noret', 'bo-unpwr', 'no-hot', 'no-power', 'open-common', 'overload', 'reversed',
            'short-xfmr', 'ui-mode', 'ui-open', 'ui-short', 'ui-unpwr', 'xfmr-fight']);
    });
});
