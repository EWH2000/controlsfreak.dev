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

const TYPES = { x: 'xfmr', t: 'therm10k', c: 'dryContact', s: 'lowLimit', a: 'act010', f: 'relayFan' };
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
});

test.describe('wiring-engine, a job: readings that differ from the free bench', () => {

    test('an input wired straight to COM reads CLOSED, and another input\'s contact does not count for it', () => {
        // BI1 is jumpered to COM with no contact on it: its path to COM is made.
        const panel = panelOf(POWER + 'bi1>com-a c.a>bi2 c.b>com-b');
        panel.devices.find((d) => d.id === 'c').field.closed = false;
        const r = Wiring.evaluate(panel, { drawing: true });
        expect(r.points.bi1).toEqual({ state: 'ok', display: 'CLOSED', led: 'run' });
        expect(r.points.bi2).toEqual({ state: 'ok', display: 'OPEN', led: 'off' });
        expect(faultIds(r)).toEqual([]);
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
    });
});
