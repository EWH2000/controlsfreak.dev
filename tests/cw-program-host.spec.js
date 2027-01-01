// Engine-direct tests for /scripts/cw-program-host.js, the program inside
// the controller on /simulators/controller-wiring.html and the room it works
// on. Same vm loader as wiring-engine.spec.js: Playwright workers are Node
// processes, the `page` fixture is unused. The three scripts are the shipped
// ones, each evaluated in a sandbox with no window and no Util.
//
// The page drives the host with a half-second clock. Here the test is the
// clock: host.step(CWProgram.TICK), as many times as it takes.

const fs   = require('node:fs');
const path = require('node:path');
const vm   = require('node:vm');
const { test, expect } = require('@playwright/test');
const { SAMPLES, JOB_LANDINGS, wire } = require('./cw-samples');

function script(file, name) {
    const src = fs.readFileSync(path.join(__dirname, '..', 'html', 'scripts', file), 'utf8');
    return vm.runInNewContext(src + '\n; ' + name + ';', {});
}
const FBE = script('fbe-engine.js', 'FBE');
const Wiring = script('wiring-engine.js', 'Wiring');
const CWProgram = script('cw-program-host.js', 'CWProgram');
const TICK = CWProgram.TICK;

const create = () => CWProgram.create({ FBE, Wiring });

// A sample panel, on fresh objects. Its devices are D0, D1, … in order.
function sample(key) {
    return {
        devices: SAMPLES[key].devices.map((d, i) => Wiring.createDevice(d.type, 'D' + i)),
        wires: SAMPLES[key].wires.map(wire),
    };
}

// A host with a sample on it. `edit` may change the panel before it loads.
function bench(key, edit) {
    const host = create();
    const panel = sample(key);
    if (edit) edit(panel);
    host.load(panel, SAMPLES[key].uiMode);
    host.takeEvents();
    return { host, panel };
}

// Add a device, run wires (written as in cw-samples.js), lift the one wire
// that starts at `a`.
const add = (panel, type, id) => { panel.devices.push(Wiring.createDevice(type, id)); };
const run = (panel, ...pairs) => pairs.forEach((p) => panel.wires.push(wire(p, panel.wires.length)));
const lift = (panel, a) => {
    const was = panel.wires.length;
    panel.wires = panel.wires.filter((w) => w.a.join('.') !== a && !(w.a[0] === 'ctlr' && w.a[1] === a));
    if (panel.wires.length !== was - 1) throw new Error('no single wire from ' + a);
};
const device = (panel, id) => panel.devices.find((d) => d.id === id);

// Step until `done(snapshot)`; returns that snapshot and the ticks it took.
function until(host, done, limit) {
    for (let ticks = 1; ticks <= (limit || 1200); ticks++) {
        const snap = host.step(TICK);
        if (done(snap)) return { snap, ticks };
    }
    throw new Error('never happened in ' + (limit || 1200) + ' ticks');
}
const steps = (host, n) => { let s; for (let i = 0; i < n; i++) s = host.step(TICK); return s; };

const reading = (s) => parseFloat(s.result.points.ui1.display);     // what the program is given
const fanTold = (s) => s.outputs.bo1.sent;
const damperTold = (s) => s.outputs.ao1.sent;
const texts = (host) => Array.from(host.takeEvents(), (e) => e.text);
const statuses = (s) => Array.from(s.rows, (r) => r.status);
const TEN_SECONDS = 10 / TICK;

test.describe('cw-program-host: loading', () => {

    test('it needs neither window nor Util, and a solver without `driven` fails loudly', () => {
        // script() above has already loaded all three in an empty sandbox.
        const host = create();
        expect(host.program).toBe(CWProgram.PROGRAM);
        const without = {
            ...Wiring,
            evaluate: (panel, state) => ({ ...Wiring.evaluate(panel, state), driven: undefined }),
        };
        expect(() => CWProgram.create({ FBE, Wiring: without }).load(sample('ahu'))).toThrow();
    });

    test('an empty bench: no power, and nothing to say about the wiring', () => {
        const host = create();
        const s = host.snapshot();
        expect(s.phase).toBe('dead');
        expect(s.now).toEqual(['No power. The program is not running.']);
        expect(s.bar).toBe('Program stopped: no power');
        expect(s.supply).toBe('wired');
        expect(s.jobLanded).toBe(false);
        expect(s.fedLines).toEqual([]);
        expect(s.jobLines).toEqual([]);
        expect(s.alarms).toEqual([]);
    });

    test('a transformer is live the moment it is landed, and the program starts', () => {
        const { host, panel } = bench('ahu', (p) => lift(p, 'D0.com'));
        expect(host.snapshot().phase).toBe('dead');
        run(panel, ['D0.com', '24com']);
        const s = host.step(0);
        expect(s.phase).toBe('live');
        expect(s.jobLanded).toBe(true);
        expect(texts(host)).toEqual(['The program is starting.']);
    });
});

// The safeties sample is two transformers whose commons are not tied. Its
// actuator and its fan are fed from the second one, and one lead landed on the
// controller's 24COM instead leaves the circuit open.
test.describe('cw-program-host: a load returned to the wrong transformer', () => {

    const moved = (lead) => {
        const { host } = bench('safeties', (p) => { lift(p, lead); run(p, [lead, '24com']); });
        return steps(host, 60 / TICK);
    };

    test('the actuator: a fault, a closed damper and no "landed" row', () => {
        const s = moved('D4.com');
        expect(Array.from(s.faults, (f) => f.id)).toEqual(['ao-unpwr-ao1']);
        expect(s.captions.D4).toBe('no 24 VAC: closed');
        expect(s.room.damper).toBe(0);
        expect(s.rows[1]).toMatchObject({ id: 'ao1', status: 'check wiring: see Faults below' });
        expect(s.jobLanded).toBe(false);
    });

    test('the fan: a fault, a stopped fan and no "landed" row', () => {
        const s = moved('D5.l2');
        expect(fanTold(s), 'sanity: the program calls for it').toBe(true);
        expect(Array.from(s.faults, (f) => f.id)).toEqual(['bo-noret-bo1']);
        expect(s.faults[0].text).toContain('returns to another');
        expect(s.captions.D5).toBe('fan stopped');
        expect(s.room.fan).toBe(false);
        expect(s.rows[2]).toMatchObject({ id: 'bo1', status: 'check wiring: see Faults below' });
        expect(s.jobLanded).toBe(false);
    });
});

// One test per sentence of the page's WHAT IT DOES.
test.describe('cw-program-host: the program does what the page says', () => {

    test('room above 78: it opens the outdoor air damper', () => {
        const { host } = bench('ahu');
        until(host, (s) => damperTold(s) === 0);
        let before = host.snapshot();
        const { snap } = until(host, (s) => {
            if (damperTold(s) > 0) return true;
            before = s;
            return false;
        });
        expect(reading(before), 'still shut').toBeLessThanOrEqual(78);
        expect(reading(snap), 'open').toBeGreaterThan(78);
        expect(reading(snap), 'open at once').toBeLessThan(78.3);
    });

    test('ten seconds later: it starts the fan, and not sooner', () => {
        const { host } = bench('ahu');
        until(host, (s) => damperTold(s) === 0);
        until(host, (s) => damperTold(s) > 0);
        expect(fanTold(host.snapshot())).toBe(false);
        const { ticks } = until(host, fanTold);
        expect(ticks).toBeGreaterThanOrEqual(TEN_SECONDS - 1);
        expect(ticks).toBeLessThanOrEqual(TEN_SECONDS);
    });

    test('the warmer the room the wider the damper, never under 30 % while the fan runs', () => {
        const { host } = bench('ahu');
        until(host, fanTold);
        const told = new Map();
        const { snap } = until(host, (s) => {
            if (fanTold(s)) told.set(reading(s), damperTold(s));
            return !fanTold(s);
        });
        expect(snap.phase).toBe('live');
        const byTemp = Array.from(told).sort((a, b) => a[0] - b[0]);
        byTemp.slice(1).forEach(([f, pct], i) => {
            expect(pct, f + ' °F against ' + byTemp[i][0] + ' °F').toBeGreaterThanOrEqual(byTemp[i][1]);
        });
        const pcts = byTemp.map(([, pct]) => pct);
        expect(Math.min(...pcts)).toBe(30);
        expect(Math.max(...pcts)).toBe(100);
        expect(new Set(pcts).size, 'sanity: it moves in steps between them').toBeGreaterThan(10);
    });

    test('room below 74: it stops the fan, and ten seconds later closes the damper', () => {
        const { host } = bench('ahu');
        until(host, fanTold);
        let before = host.snapshot();
        const { snap } = until(host, (s) => {
            if (!fanTold(s)) return true;
            before = s;
            return false;
        });
        expect(reading(before), 'still running').toBeGreaterThanOrEqual(74);
        expect(reading(snap), 'stopped').toBeLessThan(74);
        expect(reading(snap), 'stopped at once').toBeGreaterThan(73.7);
        expect(damperTold(snap)).toBe(30);
        const { ticks } = until(host, (s) => damperTold(s) === 0);
        expect(ticks).toBeGreaterThanOrEqual(TEN_SECONDS - 1);
        expect(ticks).toBeLessThanOrEqual(TEN_SECONDS);
    });

    test('no reading from the room sensor: the fan stops, ten seconds later the damper closes, and it carries on when the reading is back', () => {
        const { host, panel } = bench('ahu');
        until(host, fanTold);
        until(host, (s) => reading(s) < 76);
        host.takeEvents();
        lift(panel, 'D1.l2');
        const lost = host.step(0);
        expect(lost.now[0]).toBe('No room temperature on UI1.');
        expect(texts(host)).toEqual(['No room temperature on UI1.']);
        expect(fanTold(lost)).toBe(false);
        expect(damperTold(lost)).toBeGreaterThan(0);
        const { ticks } = until(host, (s) => damperTold(s) === 0);
        expect(ticks).toBeGreaterThanOrEqual(TEN_SECONDS - 1);
        expect(ticks).toBeLessThanOrEqual(TEN_SECONDS);

        run(panel, ['D1.l2', 'com-a']);
        const back = host.step(0);
        expect(texts(host)).toEqual(['Room temperature is back on UI1.']);
        // Between Stop At and Start At, so only the kept call can ask for this.
        expect(reading(back)).toBeGreaterThan(74);
        expect(reading(back)).toBeLessThan(78);
        expect(back.now[0]).toBe('Calling for cooling.');
        expect(damperTold(back)).toBeGreaterThanOrEqual(30);
        until(host, fanTold, TEN_SECONDS);
    });
});

test.describe('cw-program-host: HAND and AUTO', () => {

    test('BO1 and AO1 go to HAND and back, and the program carries on behind them', () => {
        const { host } = bench('ahu');
        expect(host.snapshot().outputs.bo1).toEqual({ mode: 'AUTO', painted: false, sent: false, program: false });
        const on = host.press('bo1');
        expect(on.outputs.bo1).toEqual({ mode: 'HAND', painted: true, sent: true, program: false });
        expect(on.now[1]).toBe('BO1 in HAND: fan told ON.');
        expect(host.press('bo1').outputs.bo1.sent).toBe(false);
        const auto = host.toAuto('bo1');
        expect(auto.outputs.bo1).toEqual({ mode: 'AUTO', painted: false, sent: false, program: false });
        expect(texts(host)).toEqual(['BO1 in HAND, ON.', 'BO1 in HAND, OFF.', 'BO1 back to AUTO.']);

        const told = host.snapshot().outputs.ao1.program;
        expect(host.setHand('ao1', 35).outputs.ao1).toEqual({ mode: 'HAND', painted: 35, sent: 35, program: told });
        expect(host.setHand('ao1', 150).outputs.ao1.sent, 'held to 0-100').toBe(100);
        expect(host.setHand('ao1', -5).outputs.ao1.sent, 'held to 0-100').toBe(0);
        expect(host.toAuto('ao1').outputs.ao1).toEqual({ mode: 'AUTO', painted: told, sent: told, program: told });
    });

    test('the AUTO / HAND key takes the output at the value it is painted with', () => {
        const { host } = bench('ahu');
        const { snap } = until(host, (s) => fanTold(s) && damperTold(s) < 100);
        const pct = damperTold(snap);
        expect(host.toggleMode('ao1').outputs.ao1).toMatchObject({ mode: 'HAND', painted: pct, sent: pct });
        expect(host.toggleMode('bo1').outputs.bo1).toMatchObject({ mode: 'HAND', painted: true, sent: true });
        // The room goes on cooling, so the program's own command moves away.
        const later = steps(host, 4).outputs.ao1;
        expect(later).toMatchObject({ mode: 'HAND', painted: pct, sent: pct });
        expect(later.program).toBeLessThan(pct);
        expect(host.toggleMode('ao1').outputs.ao1.mode).toBe('AUTO');
        expect(host.toggleMode('bo1').outputs.bo1.mode).toBe('AUTO');
    });

    test('AO2 and BO2 are worked by hand and have no program', () => {
        const { host } = bench('ahu');
        expect(host.setHand('ao2', 60).outputs.ao2).toEqual({ mode: null, painted: 60, sent: 60, program: null });
        expect(host.press('bo2').outputs.bo2).toEqual({ mode: null, painted: true, sent: true, program: null });
        const later = steps(host, 100);
        expect([later.outputs.ao2.sent, later.outputs.bo2.sent]).toEqual([60, true]);
        for (const out of ['ao2', 'bo2']) {
            expect(() => host.toAuto(out)).toThrow();
            expect(() => host.toggleMode(out)).toThrow();
        }
    });

    test('a dead controller drives nothing, HAND included', () => {
        const { host, panel } = bench('ahu', (p) => lift(p, 'D0.com'));
        host.setHand('ao1', 80);
        const dead = host.press('bo1');
        expect(dead.phase).toBe('dead');
        expect(dead.outputs.bo1).toEqual({ mode: 'HAND', painted: true, sent: false, program: null });
        expect(dead.outputs.ao1).toEqual({ mode: 'HAND', painted: 80, sent: 0, program: null });
        expect(dead.captions.D3).toBe('fan stopped');
        // The HAND values are kept, and count once the controller is live.
        run(panel, ['D0.com', '24com']);
        expect(host.step(0).outputs.bo1.sent).toBe(true);
    });
});

test.describe('cw-program-host: a blown fuse', () => {

    test('it stops the program and holds its last command, and removing the short clears it', () => {
        const { host, panel } = bench('ahu');
        const { snap } = until(host, (s) => fanTold(s) && damperTold(s) < 100);
        const pct = damperTold(snap);
        host.takeEvents();
        run(panel, ['D0.hot', 'D0.com']);
        const blown = host.step(0);
        expect(blown.phase).toBe('blown');
        expect(blown.fuse).toEqual({ blown: true, text: 'FUSE BLOWN' });
        expect(texts(host)).toEqual(['Fuse blown. The program has stopped.']);
        expect(blown.now).toEqual(['Fuse blown. The program has stopped.']);
        expect(blown.getGraph()).toBeNull();
        const later = steps(host, 40);
        expect([later.outputs.bo1.sent, later.outputs.ao1.sent], 'held').toEqual([true, pct]);
        expect(statuses(later)).toEqual(['fuse blown', 'fuse blown', 'fuse blown']);
        expect(texts(host), 'said once').toEqual([]);

        panel.wires.pop();
        const back = host.step(0);
        expect(back.phase).toBe('live');
        expect(back.fuse).toEqual({ blown: false, text: 'FUSE OK' });
        expect(texts(host)).toEqual(['Fuse cleared.', 'The program is starting.']);
        expect(back.outputs.bo1.sent, 'the program starts over').toBe(false);
    });
});

test.describe('cw-program-host: a safety in alarm', () => {

    const LIMIT = 'D6';

    test('it is listed as an alarm and not as a fault, it cuts the fan and the damper, and reset brings them back', () => {
        const { host, panel } = bench('safeties');
        expect(host.snapshot().captions.D5, 'at load the fan is still waiting').toBe('fan stopped');
        until(host, (s) => s.captions.D5 === 'fan RUNNING');

        device(panel, LIMIT).field.alarm = true;
        const tripped = host.step(0);
        expect(tripped.alarms).toEqual([
            { id: LIMIT, text: 'LOW LIMIT STAT in alarm: contacts 1-2 open, contacts 3-4 open.' },
        ]);
        expect(tripped.faults).toEqual([]);
        expect(tripped.fedLines).toEqual([]);
        expect(tripped.result.points.bi1.display).toBe('OPEN');
        expect(tripped.result.points.bi2.display).toBe('CLOSED');
        expect(statuses(tripped).slice(1)).toEqual(['safety in alarm', 'safety in alarm']);
        expect(tripped.captions.D5).toBe('fan stopped');
        expect(tripped.captions.D4).toBe('no power: fail position');
        expect(host.safetyLine(device(panel, LIMIT))).toBe(tripped.alarms[0].text);
        expect(steps(host, 60).faults, 'nor does it become one').toEqual([]);

        device(panel, LIMIT).field.alarm = false;
        const reset = host.step(0);
        expect(reset.alarms).toEqual([]);
        expect(reset.faults).toEqual([]);
        expect(statuses(reset).slice(1)).toEqual(['landed', 'landed']);
        expect(reset.jobLanded).toBe(true);
        expect(host.safetyLine(device(panel, LIMIT)))
            .toBe('LOW LIMIT STAT normal: contacts 1-2 closed, contacts 3-4 closed.');
        until(host, (s) => s.captions.D5 === 'fan RUNNING');
    });

    test('either safety does it, and a true wiring fault is still listed beside the alarm', () => {
        const { host, panel } = bench('safeties', (p) => lift(p, 'D4.scom'));
        until(host, (s) => s.captions.D5 === 'fan RUNNING');
        const before = Array.from(host.snapshot().faults, (f) => f.id);
        expect(before).toEqual(['ao-scom-ao1']);
        device(panel, 'D7').field.alarm = true;
        const s = host.step(0);
        expect(Array.from(s.alarms, (a) => a.text))
            .toEqual(['DUCT SMOKE DET in alarm: contacts 1-2 open, contacts 3-4 open.']);
        expect(Array.from(s.faults, (f) => f.id)).toEqual(before);
        expect(s.captions.D5).toBe('fan stopped');
    });
});

test.describe('cw-program-host: a fan no output switches', () => {

    const LINE = {
        id: 'fan-fed', severity: 'fault',
        text: 'Fan: a fan contactor runs even with BO1 and BO2 both OFF. Neither output is switching it.',
    };
    const TICKS = 1200;

    // The AHU sample with its fan landed some other way.
    const fanAs = (...pairs) => bench('ahu', (p) => {
        ['boc', 'D3.l1', 'D3.l2'].forEach((a) => lift(p, a));
        run(p, ...pairs);
    });

    // Runs the bench and says how often the line was listed, and with what
    // BO1 row. The program starts and stops its fan more than once meanwhile.
    function listed(host) {
        const seen = { listed: 0, rows: new Set(), landed: 0, starts: 0 };
        let was = false;
        for (let i = 0; i < TICKS; i++) {
            const s = host.step(TICK);
            if (s.fedLines.length) {
                seen.listed += 1;
                expect(s.fedLines).toEqual([LINE]);
            }
            seen.rows.add(s.rows[2].status);
            if (s.jobLanded) seen.landed += 1;
            if (fanTold(s) && !was) seen.starts += 1;
            was = fanTold(s);
        }
        return { ...seen, rows: Array.from(seen.rows) };
    }

    test('the line stands the whole time the contactor is fed past the outputs', () => {
        test.slow();        // many whole solves
        const across = bench('ahu', (p) => {
            add(p, 'relayFan', 'K');
            run(p, ['K.l1', 'D0.hot'], ['K.l2', 'D0.com']);
        });
        const benches = [
            ['a contactor across the transformer', across, 'landed'],
            ['24V~ landed on BO1 in place of BO-C', fanAs(['bo1', '24v'], ['D3.l1', 'bo1'], ['D3.l2', '24com']), 'landed'],
            ['its mirror, 24COM landed on BO1', fanAs(['bo1', '24com'], ['D3.l1', 'bo1'], ['D3.l2', '24v']), 'landed'],
            ['the fan landed on BO-C', fanAs(['boc', '24v'], ['D3.l1', 'boc'], ['D3.l2', '24com']), 'nothing landed'],
        ];
        for (const [at, { host }, row] of benches) {
            const seen = listed(host);
            expect.soft(seen.listed, at).toBe(TICKS);
            expect.soft(seen.rows, at).toEqual([row]);
            expect.soft(seen.starts, 'sanity, ' + at + ': the program ran its fan output').toBeGreaterThan(0);
        }
    });

    test('it never stands for a contactor an output switches', () => {
        test.slow();
        for (const key of Object.keys(SAMPLES)) {
            expect.soft(listed(bench(key).host).listed, 'sample ' + key).toBe(0);
        }
        const second = bench('ahu', (p) => {
            add(p, 'relayFan', 'K');
            run(p, ['K.l1', 'bo1'], ['K.l2', '24com']);
        });
        const benches = [
            ['a second good contactor on BO1', second],
            ['a fan switched on its common side', fanAs(['boc', '24com'], ['D3.l1', 'bo1'], ['D3.l2', '24v'])],
            ['a relay fed from 24V~ at BO1', fanAs(['bo1', '24v'], ['D3.l1', 'boc'], ['D3.l2', '24com'])],
            ['a relay fed from 24COM at BO1', fanAs(['bo1', '24com'], ['D3.l1', 'boc'], ['D3.l2', '24v'])],
        ];
        for (const [at, { host }] of benches) {
            const seen = listed(host);
            expect.soft(seen.listed, at).toBe(0);
            expect.soft(seen.rows, at).toEqual(['landed']);
            expect.soft(seen.landed, at).toBe(TICKS);
            expect.soft(seen.starts, 'sanity, ' + at + ': the fan cycled').toBeGreaterThan(2);
        }
    });

    // Known behaviour: the line is worked out on the panel as it stands, so
    // an alarm that stops that fan takes it away until the reset.
    test('fed through a safety, the line leaves while that safety is in alarm', () => {
        const { host, panel } = bench('ahu', (p) => {
            add(p, 'lowLimit', 'L');
            add(p, 'relayFan', 'K');
            run(p, ['D0.hot', 'L.a'], ['L.b', 'K.l1'], ['K.l2', '24com']);
        });
        const look = () => { const s = host.step(0); return [s.fedLines.length, s.captions.K, s.alarms.length]; };
        expect(look()).toEqual([1, 'fan RUNNING', 0]);
        device(panel, 'L').field.alarm = true;
        expect(look()).toEqual([0, 'fan stopped', 1]);
        device(panel, 'L').field.alarm = false;
        expect(look()).toEqual([1, 'fan RUNNING', 0]);
    });
});

// The page uses 'wired' only. These two keep the rest of setSupply() working.
test.describe('cw-program-host: the supply modes the page does not use', () => {

    test('\'off\' hides the transformer, lets go of every hand value and holds the room', () => {
        const { host } = bench('ahu');
        steps(host, 100);
        host.setHand('ao2', 60);
        host.press('bo1');
        host.setSupply('off');
        const s = host.step(0);
        expect([s.supply, s.phase]).toEqual(['off', 'dead']);
        expect(s.result.power.hasXfmr).toBe(false);
        expect([s.outputs.bo1.mode, s.outputs.ao2.painted]).toEqual(['AUTO', 0]);
        expect(s.fedLines).toEqual([]);
        expect(steps(host, 200).room.tempF).toBe(CWProgram.ROOM.startF);
        host.setSupply('wired');
        expect(host.step(0).phase).toBe('live');
        expect(() => host.setSupply('sometimes')).toThrow();
    });

    test('\'on\' holds a blown fuse until the supply changes or a panel is loaded', () => {
        // The short runs through a contact, so opening it would mend a fuse
        // that is not held.
        const shorted = (p) => {
            add(p, 'dryContact', 'K');
            run(p, ['K.a', 'D0.hot'], ['K.b', 'D0.com']);
        };
        const { host, panel } = bench('ahu', shorted);
        host.setSupply('on');
        expect(host.step(0).phase).toBe('blown');
        device(panel, 'K').field.closed = false;
        expect(host.step(0).phase, 'the contact opens').toBe('blown');
        expect(host.press('bo1').phase, 'a HAND press').toBe('blown');
        expect(host.snapshot().outputs.bo1.mode, 'and it takes nothing').toBe('AUTO');
        expect(steps(host, 20).phase).toBe('blown');
        host.setSupply('wired');
        expect(host.step(0).phase, 'the supply changes').toBe('live');

        host.setSupply('on');
        device(panel, 'K').field.closed = true;
        expect(host.step(0).phase).toBe('blown');
        expect(host.load(sample('ahu')).phase, 'a panel is loaded').toBe('live');
        expect(host.snapshot().supply).toBe('on');
    });
});

// The free bench leaves the supply 'wired', and that picks the solver: the
// free-bench one there, the job one with the supply 'off' or 'on'.
test.describe('cw-program-host: the free bench and a job', () => {

    // [drawing, called, ownCommon, loadsOnBo]: the last two are for a job with
    // a safety in it, AHU-3.
    test('the solver is told it is on a drawing unless the supply is \'wired\', and what that job\'s drawing allows', () => {
        const FREE = '[false,[],false,false]';
        for (const [job, onIt] of [['ahu-1', '[true,["bo1"],false,false]'], ['ahu-2', '[true,["bo1"],false,false]'],
            ['ahu-3', '[true,["bo1"],true,true]']]) {
            const asked = [];
            const spy = { ...Wiring, evaluate: (panel, state) => { asked.push(state); return Wiring.evaluate(panel, state); } };
            const host = CWProgram.create({ FBE, Wiring: spy, job });
            const told = (mode) => {
                host.setSupply(mode);
                asked.length = 0;
                host.step(0);
                return Array.from(new Set(asked.map((s) => JSON.stringify([s.drawing, s.called, s.ownCommon, s.loadsOnBo]))));
            };
            host.load(sample('ahu'));
            expect.soft([told('wired'), told('off'), told('on')], job).toEqual([[FREE], [onIt], [onIt]]);
        }
    });

    test('an actuator fed through BO1 has the solver\'s own no-power line on the free bench, and the host\'s on a job', () => {
        const { host } = bench('ahu', (p) => {
            lift(p, 'D2.pwr');
            run(p, ['D2.pwr', 'bo1']);
        });
        const said = () => Array.from(host.step(0).faults, (f) => [f.id, f.text]).filter(([id]) => id.startsWith('ao-'));
        expect(said()).toEqual([['ao-unpwr-ao1', 'AO1: actuator has no 24 VAC power — it sees the signal but can\'t drive.']]);
        host.setSupply('on');
        expect(said()).toEqual([['ao-unpwr-ao1',
            'AO1: the actuator has no 24 VAC supply of its own — its power runs through BO1\'s relay.']]);
    });

    test('a lead that does not belong is named on a job and not on the free bench', () => {
        const { host } = bench('ahu', (p) => {
            add(p, 'dryContact', 'K');
            run(p, ['K.a', 'ui2'], ['K.b', 'com-a']);
        });
        const ids = () => Array.from(host.step(0).faults, (f) => f.id);
        expect(ids()).toEqual([]);
        host.setSupply('on');
        expect(ids()).toEqual(['land-ui2']);
        host.setSupply('wired');
        expect(ids()).toEqual([]);
    });

    test('a thermistor on an input set to mA is named on the free bench', () => {
        const host = create();
        const s = host.load(sample('ahu'), { ui1: 'ma' });
        expect(Array.from(s.faults, (f) => [f.id, f.text])).toEqual([['ui-mode-ui1',
            'UI1 is set to Current but a 10K thermistor is a resistance sensor — set the input to Resistance.']]);
        expect(s.rows[0].status).toBe('wrong input type: set it to R');
    });

    test('what only a job returns is not there on the free bench, and a fan fed past BO1 has each one\'s own words', () => {
        const { host } = bench('ahu', (p) => run(p, ['D3.l1', '24v']));
        const has = (s) => [...['job', 'trip'].map((k) => k in s), ...['contacts', 'sets', 'loopMa'].map((k) => k in s.result)];
        const fed = (s) => Array.from(s.jobLines, (l) => l.text);
        const free = host.step(0);
        expect(has(free)).toEqual([false, false, false, false, false]);
        expect(fed(free)).toEqual(['Fan: a fan contactor is running with BO1 and BO2 both OFF. ' +
            'It is fed from somewhere other than an output.']);
        host.setSupply('on');
        const job = host.step(0);
        expect(has(job)).toEqual([true, true, true, true, true]);
        expect(fed(job)).toEqual(['Fan: a fan contactor runs even with BO1 and BO2 both OFF. Neither output is switching it.']);
    });

    // The page's free bench is AHU-1's host, but the default supply is 'wired',
    // so every job's host is a free bench until it is told otherwise.
    test('the hosts of AHU-2 and AHU-3 read their input and run their fan as free benches too', () => {
        for (const [landing, mode] of [[JOB_LANDINGS['job-ahu-2'], 'ma'], [JOB_LANDINGS['job-ahu-3']['stat-after-output'], 'r']]) {
            const types = { 'ahu-2': ['xfmr', 'xmtr420', 'act010', 'relayFan'],
                'ahu-3': ['xfmr', 'therm10k', 'act010', 'relayFan', 'lowLimit', 'dryContact'] }[landing.job];
            const host = CWProgram.create({ FBE, Wiring, job: landing.job });
            let s = host.load({ devices: types.map((t, i) => Wiring.createDevice(t, 'D' + i)), wires: landing.wires.map(wire) }, { ui1: mode });
            for (let i = 0; i < 30; i++) s = host.step(TICK);
            expect.soft([s.room.fan, s.jobLanded, s.faults.length, s.jobLines.length], landing.job).toEqual([true, true, 0, 0]);
        }
    });
});

test.describe('cw-program-host: the room, the captions and the clock', () => {

    test('the room starts at 79.5, warms to about 88 with no ventilation, and starts over on a load', () => {
        const host = create();
        expect(host.snapshot().room.tempF).toBe(79.5);
        expect(Math.abs(steps(host, 600 / TICK).room.tempF - 88)).toBeLessThan(0.2);
        expect(host.load(sample('ahu')).room.tempF).toBe(79.5);
        steps(host, 100);
        expect(host.reset().room.tempF).toBe(79.5);
        expect(host.panel()).toEqual({ devices: [], wires: [] });
    });

    test('no caption is longer than the 23 characters a card has room for', () => {
        const seen = new Set();
        const look = (s) => Object.values(s.captions).forEach((c) => seen.add(c));
        for (const key of Object.keys(SAMPLES)) {
            const wires = sample(key).wires;
            // whole, and with each wire lifted in turn, in steps of 2 s
            for (let skip = -1; skip < wires.length; skip++) {
                const { host, panel } = bench(key, (p) => { p.wires = p.wires.filter((w, i) => i !== skip); });
                for (let i = 0; i < 10; i++) look(host.step(2));
                host.setHand('ao1', 100);
                panel.devices.filter((d) => d.field && 'alarm' in d.field).forEach((d) => { d.field.alarm = true; });
                for (let i = 0; i < 10; i++) look(host.step(2));
                look(host.setHand('ao1', 0));
                for (let i = 0; i < 12; i++) look(host.step(2));
            }
        }
        expect(Array.from(seen).filter((c) => c.length > 23)).toEqual([]);
        for (const words of ['fan RUNNING', 'fan stopped', 'damper closed', 'damper 100% open',
            'no power: fail position', 'no 24 VAC: closed', 'no signal: closed', 'no signal COM: closed']) {
            expect(Array.from(seen), 'sanity: the sweep reaches it').toContain(words);
        }
    });

    test('the same steps give the same snapshots', () => {
        const once = () => {
            const { host, panel } = bench('safeties');
            const out = [];
            const keep = (s) => out.push(JSON.stringify(s));
            for (let i = 0; i < 300; i++) keep(host.step(TICK));
            keep(host.press('bo1'));
            device(panel, 'D7').field.alarm = true;
            for (let i = 0; i < 100; i++) keep(host.step(TICK));
            keep(host.toAuto('bo1'));
            out.push(JSON.stringify(host.takeEvents()));
            return out;
        };
        expect(once()).toEqual(once());
    });
});
