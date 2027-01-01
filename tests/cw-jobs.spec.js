// Engine-direct tests for the jobs of /scripts/cw-program-host.js: each
// controller program with its process, wired to its drawing. Same vm loader as
// cw-program-host.spec.js, which holds the free bench; the scripts are the
// shipped ones and the `page` fixture is unused.
//
// Everything here is read at the host: the program, its NOW lines and events,
// the rows, the captions, the facts of a trip, the jobs' words, and `faults` and
// `jobLines`, the lines a job's page is to list. Whether a check passes is the
// page's to say.

const fs   = require('node:fs');
const path = require('node:path');
const vm   = require('node:vm');
const { test, expect } = require('@playwright/test');
const { JOB_LANDINGS, wire } = require('./cw-samples');
const { WORDS, anyOf, literals, jobsLiteral } = require('./cw-words');

const source = (file) => fs.readFileSync(path.join(__dirname, '..', 'html', 'scripts', file), 'utf8');
const script = (file, name) => vm.runInNewContext(source(file) + '\n; ' + name + ';', {});
const FBE = script('fbe-engine.js', 'FBE');
const Wiring = script('wiring-engine.js', 'Wiring');
const CWProgram = script('cw-program-host.js', 'CWProgram');
const TICK = CWProgram.TICK;
const SECONDS = (n) => n / TICK;

const AHU1 = JOB_LANDINGS['job-ahu-1'];
const AHU2 = JOB_LANDINGS['job-ahu-2'];
const AFTER = JOB_LANDINGS['job-ahu-3']['stat-after-output'];
const AHEAD = JOB_LANDINGS['job-ahu-3']['stat-ahead-of-output'];
const REFERENCE = [['AHU-1', AHU1], ['AHU-2', AHU2], ['AHU-3, stat after the output', AFTER],
    ['AHU-3, stat ahead of the output', AHEAD]];

// A landing with wires taken off ('D3.l1>bo1'), wires put on, and spare cards
// (D6 is the first spare on AHU-3, D4 on the others).
function rewire(landing, { off = [], on = [], spare = [] }) {
    const wires = landing.wires.filter(([a, b]) => !off.includes(a + '>' + b));
    if (wires.length !== landing.wires.length - off.length) throw new Error('not every wire of ' + off + ' is there');
    return { ...landing, wires: [...wires, ...on], spare };
}
// The damper's 24V~ lead fed from another point.
const damperFrom = (landing, point) => rewire(landing, { off: ['D2.pwr>24v'], on: [['D2.pwr', point]] });
// On AHU-3: the contactor straight on BO1, past the stat.
const STRAIGHT = { off: ['bo1>D4.c', 'D4.d>D3.l1'], on: [['bo1', 'D3.l1']] };

// A host with a landing on it and its power off. The devices are the job's own
// (its kit), D0, D1, … in the kit's order, then the spares. `seen` maps the id of every
// line listed at any step since to its text; `stood` holds the ids listed at the
// end of each part of play().
function open(landing) {
    const host = CWProgram.create({ FBE, Wiring, job: landing.job });
    const panel = {
        devices: [...CWProgram.JOBS[landing.job].kit.map((d) => d.type), ...(landing.spare || [])].map((t, i) => Wiring.createDevice(t, 'D' + i)),
        wires: landing.wires.map(wire),
    };
    const seen = new Map();
    const keep = (s) => { listed(s).forEach(([id, text]) => seen.set(id, text)); return s; };
    host.setSupply('off');
    const off = host.load(panel, landing.uiMode);
    const stat = panel.devices.find((d) => d.type === 'lowLimit');
    const stood = {};
    const mark = (part, s) => { stood[part] = listed(s).map(([id]) => id).sort(); };
    const b = {
        host, panel, off, seen, stood,
        ready: () => { host.setSupply('on'); return keep(host.step(0)); },
        run: (ticks) => { let s; for (let i = 0; i < ticks; i++) s = keep(host.step(TICK)); return s; },
        untilFan: () => {
            for (let i = 0; i < SECONDS(60); i++) { const s = keep(host.step(TICK)); if (s.room.fan) return s; }
            throw new Error('the fan never ran');
        },
        trip: () => { stat.field.alarm = true; return keep(host.step(0)); },
        reset: () => { stat.field.alarm = false; return keep(host.step(0)); },
        // Ready, the fan running, TRIP, RESET and the fan running again.
        play: () => {
            mark('ready', b.ready());
            mark('running', b.run(SECONDS(20)));
            if (stat) {
                mark('trip', b.trip());
                mark('tripped', b.run(SECONDS(3)));
                mark('reset', b.reset());
                mark('again', b.run(SECONDS(20)));
            }
            return Array.from(seen.keys()).sort();
        },
    };
    return b;
}
const listed = (s) => [...s.faults, ...s.jobLines].map((f) => [f.id, f.text]);
const lineIds = (s) => listed(s).map(([id]) => id).sort();
const row = (s, id) => s.rows.find((r) => r.id === id).status;
const WAITS = 'no 24 VAC while BO1 is OFF';

test.describe('cw-jobs: a right landing', () => {

    test('each reference landing runs its fan and its damper, with nothing named once the power is on', () => {
        for (const [at, landing] of REFERENCE) {
            const b = open(landing);
            expect.soft([b.off.phase, ...listed(b.off).map(([id]) => id)], at + ', power off').toEqual(['dead', 'no-power']);
            expect.soft(b.ready().phase, at).toBe('live');
            const s = b.untilFan();
            expect.soft([s.outputs.bo1.program, s.outputs.bo1.sent], at).toEqual([true, true]);
            const t = b.run(SECONDS(5));
            expect.soft([t.jobLanded, t.room.fan, t.result.points.bo1.state, t.result.points.ao1.state], at)
                .toEqual([true, true, 'ok', 'ok']);
            expect.soft(t.result.driven.D2, at).toEqual({ powered: true, ao: 'ao1', refOk: true });
            expect.soft(t.room.damper, at + ', the damper moves').toBeGreaterThan(0);
            expect.soft([...b.seen], at + ', lines').toEqual([]);
        }
    });

    test('with the stat on either side of the output a trip stops the fan, reads OPEN and has the damper told closed', () => {
        for (const [at, landing] of REFERENCE.slice(2)) {
            const b = open(landing);
            b.ready();
            b.untilFan();
            b.run(SECONDS(3));
            const t = b.trip();
            expect.soft([t.room.fan, t.outputs.bo1.sent, t.result.points.bi1.display], at).toEqual([false, true, 'OPEN']);
            expect.soft(t.trip, at).toEqual({ stats: ['D4'], alarms: 1, id: 'D4', other: null, stops: true, seen: true, shut: true });
            b.reset();
            expect.soft(b.run(SECONDS(15)).room.fan, at + ', after RESET').toBe(true);
            expect.soft([...b.seen], at + ', lines').toEqual([]);
        }
    });

    // Fed through the output, the actuator has no 24 VAC until the program
    // calls it; fed through the stat as well, it loses it again on a trip.
    test('on AHU-3 the damper\'s 24V~ may come through the output and through the stat', () => {
        const landings = [
            // [where the 24V~ lead lands, its row at Ready, tripped at Ready
            //  with BO1 still OFF, and tripped with the fan running]
            ['stat after the output', AFTER, [
                ['D4.d', WAITS, WAITS, 'safety in alarm'],  // stat 4
                ['D3.l1', WAITS, WAITS, 'safety in alarm'], // contactor A
                ['bo1', WAITS, WAITS, 'landed'],            // ahead of the stat
                ['D4.c', WAITS, WAITS, 'landed'],           // stat 3, ahead of its contacts
            ]],
            ['stat ahead of the output', AHEAD, [
                ['D4.d', 'landed', 'safety in alarm', 'safety in alarm'],   // hot whenever the stat is normal
                ['boc', 'landed', 'safety in alarm', 'safety in alarm'],
                ['D3.l1', WAITS, WAITS, 'safety in alarm'],
                ['bo1', WAITS, WAITS, 'safety in alarm'],
            ]],
        ];
        for (const [which, landing, points] of landings) {
            for (const [point, atReady, early, atTrip] of points) {
                const at = which + ', damper 24V~ on ' + point;
                const b = open(damperFrom(landing, point));
                expect.soft(row(b.ready(), 'ao1'), at + ', at Ready').toBe(atReady);
                expect.soft(row(b.trip(), 'ao1'), at + ', tripped at Ready').toBe(early);
                expect.soft(row(b.reset(), 'ao1'), at + ', and reset').toBe(atReady);
                b.untilFan();
                expect.soft(row(b.run(SECONDS(2)), 'ao1'), at + ', fan running').toBe('landed');
                expect.soft(row(b.trip(), 'ao1'), at + ', at TRIP').toBe(atTrip);
                b.run(SECONDS(1));
                b.reset();
                b.run(SECONDS(15));
                expect.soft([...b.seen], at + ', lines').toEqual([]);
            }
        }
    });

    test('a second damper on AO2 may be fed through the stat too', () => {
        const b = open(rewire(damperFrom(AFTER, 'D4.d'), {
            on: [['D6.pwr', 'D4.d'], ['D6.com', '24com'], ['D6.sig', 'ao2'], ['D6.scom', 'com-b']], spare: ['act010'],
        }));
        expect(b.play()).toEqual([]);
    });
});

// What a page makes its proof from, so each fact has to be false where the
// wiring, or the alarm, proves nothing.
test.describe('cw-jobs: the facts of a trip', () => {

    const facts = ({ trip: t }) => [t.stats.join(), t.alarms, t.id, t.other, t.stops, t.seen, t.shut];
    const running = (b) => { b.ready(); b.run(SECONDS(20)); };
    const calledByHand = (b) => { b.ready(); b.host.setHand('bo2', true); };

    test('a trip that stops no fan, that BI1 does not show or that is not the job\'s own says so', () => {
        const SMOKE = { on: [['D6.c', 'com-a']], spare: ['ductSmoke'] };
        const benches = [
            // [the bench, its landing, how it is brought to the trip,
            //  the facts on the trip's own step: stats, alarms, id, other, stops, seen, shut]
            ['right', AFTER, running, ['D4', 1, 'D4', null, true, true, true]],
            ['the contactor straight on BO1', rewire(AFTER, STRAIGHT), running, ['D4', 1, 'D4', null, false, true, true]],
            ['BI1 on COM', rewire(AFTER, { on: [['bi1', 'com-a']] }), running, ['D4', 1, 'D4', null, true, false, false]],
            ['the contactor\'s return lifted: no fan to stop', rewire(AFTER, { off: ['D3.l2>24com'] }), running,
                ['D4', 1, 'D4', null, false, true, true]],
            ['the fan on BO2, with BO1 still OFF', rewire(AFTER, { on: [['bo2', 'D4.c']] }), calledByHand,
                ['D4', 1, 'D4', null, false, true, true]],
            ['BI1 already OPEN through the status contact',
                rewire(AFTER, { off: ['D4.b>com-a'], on: [['D4.b', 'bi2']] }), (b) => b.ready(), ['D4', 1, 'D4', null, false, false, true]],
            ['the stat not on BI1', rewire(AFTER, { off: ['D4.a>bi1'] }), running, ['', 1, null, 'stat', false, false, true]],
        ];
        for (const [at, landing, bring, want] of benches) {
            const b = open(landing);
            bring(b);
            expect.soft(facts(b.trip()), at).toEqual(want);
        }

        // Another safety's alarm is not the stat's, and two at once prove neither.
        const b = open(rewire(AFTER, SMOKE));
        running(b);
        expect.soft(facts(b.host.snapshot()), 'no alarm').toEqual(['D4', 0, null, null, false, false, false]);
        b.panel.devices[6].field.alarm = true;
        expect.soft(facts(b.run(1)), 'the smoke detector').toEqual(['D4', 1, null, 'safety', false, false, false]);
        expect.soft(facts(b.trip()), 'both').toEqual(['D4', 2, null, null, false, false, true]);
    });

    test('the damper counts as told closed once the program closes it, or while AO1 is in HAND', () => {
        const b = open(rewire(AFTER, { on: [['bi1', 'com-a']] }));
        running(b);
        expect(b.trip().trip.shut, 'BI1 reads CLOSED and the fan status is a step behind').toBe(false);
        expect(b.run(1).trip.shut, 'the fan status has opened').toBe(true);

        const right = open(AFTER);
        running(right);
        expect(right.host.snapshot().trip.shut).toBe(false);
        const s = right.host.setHand('ao1', 50);
        expect([s.outputs.ao1.program > 0, s.trip.shut]).toEqual([true, true]);
    });
});

test.describe('cw-jobs: what the damper\'s feed does not excuse', () => {

    test('a damper with no 24 VAC, one fed from the stat\'s other set, and one on an output the program does not switch, are named', () => {
        const bare = open(rewire(AFTER, { off: ['D2.pwr>24v'] }));
        expect.soft(listed(bare.ready())).toEqual([['ao-unpwr-ao1',
            'AO1: actuator has no 24 VAC power — it sees the signal but can\'t drive.']]);

        const onInput = open(damperFrom(AFTER, 'D4.a'));
        expect.soft(onInput.play(), 'on stat 1, which is BI1\'s').toEqual(['ao-unpwr-ao1', 'land-bi1']);

        const onBo2 = open(damperFrom(AFTER, 'bo2'));
        const s = onBo2.ready();
        expect.soft(listed(s)).toEqual([
            ['ao-unpwr-ao1', 'AO1: the actuator has no 24 VAC supply of its own — its power runs through BO2\'s relay.'],
            ['land-bo2', 'BO2 has a lead on it that does not belong there: 0-10V ACTUATOR 24V~. ' +
                'On this job BO2 takes a contactor or a contact.'],
        ]);
        expect.soft(row(s, 'ao1')).toBe('check wiring: see Faults below');
    });

    test('a fault of the contactor\'s own is the only line while the damper waits', () => {
        const b = open(rewire(damperFrom(AFTER, 'D4.d'), { off: ['D3.l2>24com'] }));
        expect.soft(row(b.ready(), 'ao1')).toBe(WAITS);
        expect.soft(b.play()).toEqual(['bo-noret-bo1']);
    });

    test('an actuator with no feed is not told that its power runs through BO1, where BO1 ON only blows the fuse', () => {
        const b = open(rewire(AHU1, { off: ['D2.pwr>24v'], on: [['bo1', '24com']] }));
        expect.soft(listed(b.ready())).toEqual([['ao-unpwr-ao1',
            'AO1: actuator has no 24 VAC power — it sees the signal but can\'t drive.']]);
        expect.soft(b.run(SECONDS(20)).phase).toBe('blown');
    });

    // The damper is returned through contacts 3-4, which with BO1 ON would short
    // the transformer if they closed. So the host compares this trip with the
    // same panel, those contacts closed and BO1 OFF.
    test('a return the alarm opened is the alarm\'s doing, though those contacts would blow the fuse if they closed', () => {
        const b = open(rewire(AFTER, {
            off: [...STRAIGHT.off, 'D2.com>24com'], on: [...STRAIGHT.on, ['D2.com', 'bo1'], ['D4.c', 'bo1'], ['D4.d', '24com']],
        }));
        b.ready();
        b.trip();
        const s = b.run(SECONDS(15));
        expect([s.phase, s.outputs.bo1.sent, row(s, 'ao1')]).toEqual(['live', true, 'safety in alarm']);
        expect(listed(s).map(([id]) => id)).toEqual(['stat-nostop']);
    });

    test('on a job with no safety the same feed is named, in words that hold with the fan running', () => {
        const b = open(damperFrom(AHU1, 'D3.l1'));
        const s = b.ready();
        const lines = [
            ['ao-unpwr-ao1', 'AO1: the actuator has no 24 VAC supply of its own — its power runs through BO1\'s relay.'],
            ['land-bo1', 'BO1 has a lead on it that does not belong there: 0-10V ACTUATOR 24V~. ' +
                'On this job a binary output takes a contactor or a contact.'],
        ];
        expect.soft(listed(s)).toEqual(lines);
        expect.soft(row(s, 'ao1')).toBe('check wiring: see Faults below');
        b.untilFan();
        b.run(SECONDS(5));
        expect.soft([...b.seen], 'nothing else, and no other words').toEqual(lines);
    });
});

test.describe('cw-jobs: the host\'s own lines', () => {

    const STAT = 'LOW LIMIT STAT: ';
    const NOSTOP = 'a trip leaves a fan contactor with power. Land one of its sets in series with that coil, ' +
        'with nothing wired across it.';
    const POWER = AFTER.wires.filter(([a]) => a === 'D0.hot' || a === 'D0.com');

    test('a point with nothing on it is missing, and so is one with something else on it', () => {
        for (const [landing, points] of [[AHU1, ['ui1', 'ao1', 'bo1']], [AHU2, ['ui1', 'ao1', 'bo1']],
            [AFTER, ['bi1', 'bi2', 'ui1', 'ao1', 'bo1']]]) {
            const b = open({ ...landing, wires: POWER });
            expect.soft(listed(b.ready()), landing.job).toEqual(
                points.map((p) => ['missing-' + p, p.toUpperCase() + ': nothing landed.']));
        }
        const crossed = open(rewire(AFTER, { off: ['D4.a>bi1', 'D5.a>bi2'], on: [['D4.a', 'bi2'], ['D5.a', 'bi1']] }));
        expect.soft(listed(crossed.ready())).toEqual([
            ['missing-bi1', 'BI1: no low limit stat found here.'],
            ['missing-bi2', 'BI2: no status contact found here.'],
        ]);
    });

    // Each bench lists `ids` over the whole play, and the line after them is one of
    // them. Where contacts 1-2 are jumped out that line stands throughout, and
    // BI1 stays CLOSED only while the stat is tripped.
    test('mistakes with the stat, the inputs and the fan are each named in their own words', () => {
        const JUMPED = ['stat-jumped-D4-1-2'];
        const STUCK = ['bi-stuck-bi1', ...JUMPED];
        const AT_TRIP = { ready: JUMPED, running: JUMPED, trip: STUCK, tripped: STUCK, reset: JUMPED, again: JUMPED };
        const benches = [
            ['a wire across contacts 1-2', rewire(AFTER, { on: [['D4.a', 'D4.b']] }), STUCK,
                ['stat-jumped-D4-1-2', STAT + 'contacts 1-2 are jumped out — a wire joins terminal 1 to terminal 2. Take that wire off.']],
            ['both leads of 1-2 on BI1', rewire(AFTER, { off: ['D4.b>com-a'], on: [['D4.b', 'bi1']] }),
                ['bi-open-bi1', 'stat-jumped-D4-1-2'],
                ['stat-jumped-D4-1-2', STAT + 'contacts 1-2 are jumped out — both of its leads are landed on BI1. ' +
                    'A set goes between two points, one lead on each.']],
            ['BI1 on COM as well, the stat between them', rewire(AFTER, { on: [['bi1', 'com-a']] }), STUCK,
                ['stat-jumped-D4-1-2', STAT + 'contacts 1-2 are jumped out — BI1 and COM are joined by wire around the set.']],
            ['the same with the stat\'s two leads swapped',
                rewire(AFTER, { off: ['D4.a>bi1', 'D4.b>com-a'], on: [['D4.b', 'bi1'], ['D4.a', 'com-a'], ['bi1', 'com-a']] }),
                STUCK,
                ['stat-jumped-D4-1-2', STAT + 'contacts 1-2 are jumped out — COM and BI1 are joined by wire around the set.']],
            ['BO1 to the contactor, round contacts 3-4', rewire(AFTER, { on: [['bo1', 'D3.l1']] }),
                ['stat-jumped-D4-3-4', 'stat-nostop'],
                ['stat-jumped-D4-3-4', STAT + 'contacts 3-4 are jumped out — BO1 and FAN CONTACTOR A are joined by wire around the set.']],
            ['the contactor straight on BO1', rewire(AFTER, STRAIGHT), ['stat-nostop'], ['stat-nostop', STAT + NOSTOP]],
            ['stat 1 on a second COM', rewire(AFTER, { on: [['D4.a', 'com-b']] }), STUCK,
                ['stat-jumped-D4-1-2', STAT + 'contacts 1-2 are jumped out — both of its leads are landed on the controller\'s common. ' +
                    'A set goes between two points, one lead on each.']],
            ['the contactor on BO2 as well', rewire(AFTER, { on: [['bo2', 'D3.l1']] }), ['stat-nostop-bo2'],
                ['stat-nostop-bo2', STAT + 'with BO2 ON, ' + NOSTOP]],
            ['both leads of contacts 3-4 on a common, the contactor on BO1',
                rewire(AFTER, { off: STRAIGHT.off, on: [...STRAIGHT.on, ['D4.c', 'com-a'], ['D4.d', 'com-b']] }),
                ['stat-jumped-D4-3-4', 'stat-nostop'],
                ['stat-jumped-D4-3-4', STAT + 'contacts 3-4 are jumped out — both of its leads are landed on the controller\'s common. ' +
                    'A set goes between two points, one lead on each.']],
            ['the controller fed through the stat',
                rewire(AFTER, { off: ['D0.hot>24v', ...STRAIGHT.off], on: [['D0.hot', 'D4.c'], ['D4.d', '24v'], ...STRAIGHT.on] }),
                ['stat-dark'], ['stat-dark', STAT + 'its alarm takes power off the controller, so nothing reads the trip on BI1. ' +
                    'Feed the controller ahead of the stat.']],
            ['the sensor returned through the stat',
                rewire(AFTER, { off: ['D1.l2>com-a', ...STRAIGHT.off], on: [['D1.l2', 'D4.c'], ['D4.d', 'com-a'], ...STRAIGHT.on] }),
                ['stat-reading-ui1'], ['stat-reading-ui1', STAT + 'its alarm takes the reading off UI1 — its contacts belong in the ' +
                    'fan\'s circuit and on BI1, not in the sensor\'s.']],
            ['another closed contact beside the stat\'s on BI1',
                rewire(AFTER, { on: [['D6.a', 'bi1'], ['D6.b', 'com-b']], spare: ['ductSmoke'] }), ['bi-stuck-bi1'],
                ['bi-stuck-bi1', 'BI1: stays CLOSED when the low limit stat landed on it trips — a path to COM goes around that stat\'s contacts.']],
            ['BI2 wired to COM', rewire(AFTER, { on: [['bi2', 'com-b']] }), ['bi-stuck-bi2'],
                ['bi-stuck-bi2', 'BI2: stays CLOSED when the fan status contact opens — a path to COM goes around that contact.']],
            ['the stat returned through the status contact', rewire(AFTER, { off: ['D4.b>com-a'], on: [['D4.b', 'bi2']] }),
                ['bi-held-bi1'], ['bi-held-bi1', 'BI1: can read OPEN with its low limit stat normal — something else in its path to COM opens it.']],
            ['the status contact returned through the stat', rewire(AFTER, { off: ['D5.b>com-a'], on: [['D5.b', 'bi1']] }),
                ['bi-held-bi2'], ['bi-held-bi2', 'BI2: can read OPEN with the fan status contact closed — something else in its path to COM opens it.']],
            ['the stat returned through BO1\'s relay',
                rewire(AFTER, { off: ['D4.b>com-a', 'boc>24v'], on: [['boc', '24com'], ['D4.b', 'bo1']] }),
                ['bi-held-bi1', 'bo-unpwr-bo1'],
                ['bi-held-bi1', 'BI1: can read OPEN with its low limit stat normal — something else in its path to COM opens it.']],
            ['the contactor on 24V~ as well', rewire(AFTER, { on: [['D3.l1', '24v']] }), ['fan-fed', 'stat-nostop'],
                ['fan-fed', 'Fan: a fan contactor runs even with BO1 and BO2 both OFF. Neither output is switching it.']],
        ];
        for (const [at, landing, ids, [id, text]] of benches) {
            const b = open(landing);
            expect.soft(b.play(), at).toEqual(ids);
            if (ids === STUCK) expect.soft(b.stood, at).toEqual(AT_TRIP);
            expect.soft(b.seen.get(id), at).toBe(text);
        }
    });

    test('a fan fed past the outputs is named whatever BO1 is doing, and a trip that does not stop it only while it stands', () => {
        const b = open(rewire(AFTER, { on: [['D3.l1', '24v']] }));
        b.play();
        const fed = ['fan-fed'], tripped = ['fan-fed', 'stat-nostop'];
        expect(b.stood).toEqual({ ready: fed, running: fed, trip: tripped, tripped, reset: fed, again: fed });
    });

    test('a trip is blamed for a lost reading only where UI1 read until the trip', () => {
        const benches = [
            // [the bench, its lines at Ready and after RESET, its lines at the trip]
            ['UI1 on type mA', { ...AFTER, uiMode: { ui1: 'ma' } }, ['ui-mode-ui1'], ['ui-mode-ui1']],
            ['the sensor\'s return lifted', rewire(AFTER, { off: ['D1.l2>com-a'] }), ['ui-open-ui1'], ['ui-open-ui1']],
            ['the sensor returned through the stat',
                rewire(AFTER, { off: ['D1.l2>com-a', ...STRAIGHT.off], on: [['D1.l2', 'D4.c'], ['D4.d', 'com-a'], ...STRAIGHT.on] }),
                [], ['stat-reading-ui1']],
        ];
        for (const [at, landing, normal, tripped] of benches) {
            const b = open(landing);
            const ids = (s) => listed(s).map(([id]) => id);
            expect.soft(ids(b.ready()), at + ', at Ready').toEqual(normal);
            expect.soft(ids(b.trip()), at + ', at TRIP').toEqual(tripped);
            expect.soft(ids(b.reset()), at + ', after RESET').toEqual(normal);
        }
    });

    test('a reading lost through another safety is not called the stat\'s doing, with the stat normal or tripped', () => {
        const b = open(rewire(AFTER, { off: ['D1.l2>com-a'], on: [['D1.l2', 'D6.c'], ['D6.d', 'com-a']], spare: ['ductSmoke'] }));
        b.ready();
        b.run(SECONDS(20));
        b.panel.devices[6].field.alarm = true;
        const smoke = b.host.step(0);
        expect.soft([smoke.now[0], ...lineIds(smoke)]).toEqual(['No mixed air temperature on UI1.']);
        const both = b.trip();
        expect.soft([both.now[0], ...lineIds(both)]).toEqual(['No mixed air temperature on UI1.']);
    });

    // BO-C is on COM in both, so the relay makes the input's return when it
    // closes, and the contactor on BO1 has no feed.
    test('an input returned through an output\'s open relay is told that something else opens it, not that it can never make', () => {
        const DEAD = 'bo-unpwr-bo1';
        const lines = (s) => listed(s).filter(([id]) => id.startsWith('bi-'));

        const status = open(rewire(AFTER, { off: ['boc>24v', 'D5.b>com-a'], on: [['boc', '24com'], ['D5.b', 'bo1']] }));
        const s = status.ready();
        expect.soft(lineIds(s), 'BI2 through BO1, BO1 OFF').toEqual(['bi-held-bi2', DEAD]);
        expect.soft(lines(s)).toEqual([['bi-held-bi2',
            'BI2: can read OPEN with the fan status contact closed — something else in its path to COM opens it.']]);
        const on = status.run(SECONDS(20));
        expect.soft([on.outputs.bo1.sent, ...lineIds(on)], 'BI2 through BO1, BO1 ON').toEqual([true, DEAD]);

        const stat = open(rewire(AFTER, { off: ['boc>24v', 'D4.b>com-a'], on: [['boc', '24com'], ['D4.b', 'bo2']] }));
        const t = stat.ready();
        expect.soft([t.result.points.bi1.display, ...lineIds(t)], 'BI1 through BO2, BO2 OFF').toEqual(['OPEN', 'bi-held-bi1', DEAD]);
        expect.soft(lines(t)).toEqual([['bi-held-bi1',
            'BI1: can read OPEN with its low limit stat normal — something else in its path to COM opens it.']]);
        const made = stat.host.setHand('bo2', true);
        expect.soft([made.result.points.bi1.display, ...lineIds(made)], 'BI1 through BO2, BO2 ON').toEqual(['CLOSED', DEAD]);
    });

    test('an input with no return keeps its own line where BO2 ON would only blow the fuse', () => {
        for (const [lead, id] of [['D4.b>com-a', 'bi-open-bi1'], ['D5.b>com-a', 'bi-open-bi2']]) {
            const b = open(rewire(AFTER, { off: [lead], on: [['bo2', '24com']] }));
            expect.soft(lineIds(b.ready()), lead).toEqual([id, 'cross-24com-bo2']);
        }
    });

    test('BO2 on COM is named though BO-C is fed through a contact that is open', () => {
        const b = open(rewire(AFTER, { off: ['boc>24v'], on: [['24v', 'D6.a'], ['D6.b', 'boc'], ['bo2', '24com']], spare: ['dryContact'] }));
        expect(lineIds(b.ready())).toEqual(['bo-unpwr-bo1', 'bo-unpwr-bo2', 'cross-24com-bo2']);
    });

    test('a smoke detector on BI2 is not called the fan status contact', () => {
        const b = open(rewire(AFTER, { off: ['boc>24v', 'D5.a>bi2', 'D5.b>com-a'],
            on: [['boc', '24com'], ['D6.a', 'bi2'], ['D6.b', 'bo2']], spare: ['ductSmoke'] }));
        expect(lineIds(b.ready())).not.toContain('bi-held-bi2');
    });

    test('a controller with no common keeps that line when a trip takes its hot leg as well', () => {
        const b = open(rewire(AFTER, { off: ['D0.hot>24v', 'D0.com>24com', ...STRAIGHT.off],
            on: [['D0.hot', 'D4.c'], ['D4.d', '24v'], ...STRAIGHT.on] }));
        const line = ['open-common', '24COM is not landed back to the transformer — the controller has no common reference. Nothing reads.'];
        expect(listed(b.ready())).toEqual([line]);
        expect(listed(b.trip())).toEqual([line]);
    });

    // A wire on, a wire off, a short, and a contact jumped out or lifted.
    test('with the power off none of these wrong benches can be told from the right one', () => {
        // All but `driven`, which the host's header says not to paint then.
        const view = (landing) => {
            const s = open(landing).off;
            return JSON.stringify({ ...s, result: { ...s.result, driven: null } });
        };
        for (const [landing, back] of [[AHU1, 'D3.l2>24com'], [AFTER, 'D3.l2>24com'], [AFTER, 'D4.b>com-a']]) {
            const right = view(landing);
            const edits = [{ off: [back] }, { on: [['24v', '24com']] }, { on: [['ui2', '24v']] }];
            if (landing === AFTER) edits.push({ on: [['D4.a', 'D4.b']] }, { off: ['D4.a>bi1'] });
            for (const edit of edits) {
                expect.soft(view(rewire(landing, edit)), landing.job + ' ' + JSON.stringify(edit)).toBe(right);
            }
        }
        const s = open(AHU1).off;
        expect(s.phase).toBe('dead');
        expect(listed(s).map(([id]) => id)).toEqual(['no-power']);
        expect(Array.from(s.rows, (r) => r.status)).toEqual(['no power', 'no power', 'no power']);
    });
});

test.describe('cw-jobs: a fixed set of wrong benches, each with its own lines', () => {

    // Most of them are close to a landing that is right work. Each lists exactly
    // these ids over the play.
    test('each wrong bench lists its own lines and no others', () => {
        const benches = [
            ['a spare actuator across BO1\'s relay',
                rewire(AFTER, { on: [['D6.pwr', 'boc'], ['D6.com', 'bo1']], spare: ['act010'] }), ['land-bo1']],
            ['a spare actuator across contacts 3-4',
                rewire(AFTER, { on: [['D6.pwr', 'D4.c'], ['D6.com', 'D4.d']], spare: ['act010'] }), ['land-bo1']],
            ['the damper\'s 24V~ on BO2', damperFrom(AFTER, 'bo2'), ['ao-unpwr-ao1', 'land-bo2']],
            ['the stat in the damper\'s feed only', rewire(AFTER, {
                off: ['bo1>D4.c', 'D4.d>D3.l1', 'D2.pwr>24v'], on: [['D3.l1', 'bo1'], ['D4.c', '24v'], ['D2.pwr', 'D4.d']],
            }), ['stat-nostop']],
            ['the stat returned to a second transformer\'s common, not tied',
                rewire(AFTER, { off: ['D4.b>com-a'], on: [['D4.b', 'D6.com']], spare: ['xfmr'] }), ['bi-open-bi1']],
            ['the damper\'s 24V~ on stat 4 and on 24V~', rewire(AFTER, { on: [['D2.pwr', 'D4.d']] }), ['fan-fed', 'stat-nostop']],
            ['the damper\'s 24V~ not landed', rewire(AFTER, { off: ['D2.pwr>24v'] }), ['ao-unpwr-ao1']],
            ['the damper on stat 4, the contactor\'s return lifted',
                rewire(damperFrom(AFTER, 'D4.d'), { off: ['D3.l2>24com'] }), ['bo-noret-bo1']],
            ['contacts 1-2 in the damper\'s feed, BI1 empty', rewire(AFTER, {
                off: ['D4.a>bi1', 'D4.b>com-a', 'D2.pwr>24v'], on: [['D4.a', '24v'], ['D2.pwr', 'D4.b']],
            }), ['missing-bi1']],
            ['the damper\'s 24COM on stat 1', rewire(AFTER, { off: ['D2.com>24com'], on: [['D2.com', 'D4.a']] }), ['land-bi1']],
            ['the controller\'s 24V~ through contacts 3-4', rewire(AFTER, {
                off: ['D0.hot>24v', 'bo1>D4.c', 'D4.d>D3.l1'], on: [['D0.hot', 'D4.c'], ['D4.d', '24v'], ['D3.l1', 'bo1']],
            }), ['stat-dark']],
            ['the status contact returned through contacts 1-2',
                rewire(AFTER, { off: ['D5.b>com-a'], on: [['D5.b', 'bi1']] }), ['bi-held-bi2']],
            ['AHU-1, the damper\'s 24V~ on contactor A', damperFrom(AHU1, 'D3.l1'), ['ao-unpwr-ao1', 'land-bo1']],
            ['AHU-1, UI1 and UI2 joined', rewire(AHU1, { on: [['ui1', 'ui2']] }), ['cross-ui1-ui2']],
        ];
        for (const [at, landing, ids] of benches) expect.soft(open(landing).play(), at).toEqual(ids);
    });

    test('24V~ on a binary input, BO2 tied to BO1 or to COM, and two inputs tied together, are named at Ready and the point reads CROSSED', () => {
        const benches = [
            ['AHU-1, 24V~ on BI1', rewire(AHU1, { on: [['24v', 'bi1']] }), 'cross-24v-bi1-boc', 'bi1'],
            ['AHU-3, 24V~ on BI2', rewire(AFTER, { on: [['24v', 'bi2']] }), 'cross-24v-bi2-boc', 'bi2'],
            ['AHU-1, the contactor on BO1 and on BO2', rewire(AHU1, { on: [['D3.l1', 'bo2']] }), 'cross-bo1-bo2', 'bo2'],
            ['AHU-3, stat ahead of the output, BO2 on COM', rewire(AHEAD, { on: [['bo2', '24com']] }), 'cross-24com-bo2', 'bo2'],
            ['AHU-1, BI1 tied to BI2', rewire(AHU1, { on: [['bi1', 'bi2']] }), 'cross-bi1-bi2', 'bi1'],
            ['AHU-3, BI1 tied to BI2', rewire(AFTER, { on: [['bi1', 'bi2']] }), 'cross-bi1-bi2', 'bi2'],
        ];
        for (const [at, landing, id, point] of benches) {
            const s = open(landing).ready();
            expect.soft([s.phase, ...listed(s).map(([line]) => line)], at).toEqual(['live', id]);
            expect.soft(s.result.points[point].display, at).toBe('CROSSED');
        }
        const onBi2 = open(benches[1][1]).ready();
        expect(row(onBi2, 'bi2')).toBe('check wiring: see Faults below');
    });

    // The relay fed at BO1, with the contactor on BO-C, is right work. With BO2 on
    // the same feed, an output the program never calls runs the fan.
    test('with the relay fed at BO1, BO2 on the same feed is named, and without it nothing is', () => {
        const hot = rewire(AHU1, { off: ['boc>24v', 'D3.l1>bo1'], on: [['bo1', '24v'], ['D3.l1', 'boc']] });
        const stat = rewire(AFTER, { off: ['boc>24v', 'bo1>D4.c'], on: [['bo1', '24v'], ['boc', 'D4.c']] });
        const com = rewire(AHU1, { off: ['boc>24v', 'D3.l1>bo1', 'D3.l2>24com'],
            on: [['bo1', '24com'], ['D3.l1', 'boc'], ['D3.l2', '24v']] });
        const TIED = ' are tied together by wire. Take off the ';
        const benches = [
            ['AHU-1, 24V~ on BO1', hot, ['bo1', 'bo2'],
                ['cross-24v-bo1-bo2', '24V~, BO1 and BO2' + TIED + 'wires that join them.']],
            ['AHU-3, 24V~ on BO1 and the stat on BO-C', stat, ['bo1', 'bo2'],
                ['cross-24v-bo1-bo2', '24V~, BO1 and BO2' + TIED + 'wires that join them.']],
            ['AHU-1, BO1 on COM', com, ['bo1', 'bo2'],
                ['cross-24com-bo1-bo2', 'COM, BO1 and BO2' + TIED + 'wires that join them.']],
            ['AHU-1, BO1 on COM and BO2 on another COM', com, ['bo2', 'com-a'],
                ['cross-com-a-bo2', 'COM and BO2' + TIED + 'wire that joins them.']],
        ];
        for (const [at, landing, also, line] of benches) {
            const right = open(landing);
            right.play();
            expect.soft([...right.seen], at + ', right work').toEqual([]);
            expect.soft(right.host.snapshot().room.fan, at + ', sanity: its fan runs').toBe(true);

            const b = open(rewire(landing, { on: [also] }));
            expect.soft(listed(b.ready()), at).toEqual([line]);
            b.play();
            expect.soft([...b.seen], at + ', over the play').toEqual([line]);
            expect.soft(b.host.setHand('bo1', false).room.fan, at + ', BO1 OFF').toBe(false);
            expect.soft(b.host.setHand('bo2', true).room.fan, at + ', BO2 ON').toBe(true);
        }
    });

    test('with the stat ahead of the output, BO2 on COM is named at each part of the play, until BO2 ON blows the fuse', () => {
        const b = open(rewire(AHEAD, { on: [['bo2', '24com']] }));
        b.play();
        const tie = ['cross-24com-bo2'];
        expect(b.stood).toEqual({ ready: tie, running: tie, trip: tie, tripped: tie, reset: tie, again: tie });
        const s = b.host.setHand('bo2', true);
        expect([s.phase, ...listed(s).map(([id]) => id)]).toEqual(['blown', 'short-xfmr']);
    });

    test('a tie on an input that is also on the wrong type sends the row to Faults, and the sensor is not called missing', () => {
        const b = open({ ...rewire(AHU1, { on: [['ui1', 'ui2']] }), uiMode: { ui1: 'ma' } });
        const s = b.ready();
        expect(listed(s).map(([id]) => id).sort()).toEqual(['cross-ui1-ui2', 'ui-mode-ui1']);
        expect(row(s, 'ui1')).toBe('check wiring: see Faults below');
    });

    // On AHU-2 the input is a 4-20 mA loop. Each bench lists these ids at Ready
    // and no others over the play; the reading and the row are UI1's at Ready.
    test('on AHU-2 each of these wrong loops lists its own lines, with what UI1 reads and what its row says', () => {
        const LOOP = { off: ['D1.plus>loop', 'D1.minus>ui1'] };
        const loop = (...on) => rewire(AHU2, { ...LOOP, on });
        const asType = (landing, ui1) => ({ ...landing, uiMode: { ui1 } });
        const CHECK = 'check wiring: see Faults below';
        const NONE = 'no 4-20 mA loop found here';
        const benches = [
            ['LOOP+ on COM', rewire(AHU2, { on: [['loop', 'com-a']] }), ['loop-short'], '0.0 mA', CHECK],
            ['LOOP+ on 24V~', rewire(AHU2, { on: [['loop', '24v']] }), ['loop-ac'], '0.0 mA', CHECK],
            ['UI1 on COM as well', rewire(AHU2, { on: [['ui1', 'com-a']] }), ['ui-loopshort-ui1'], '0.0 mA', CHECK],
            ['the transmitter backwards', loop(['D1.plus', 'ui1'], ['D1.minus', 'loop']), ['ui-looprev-ui1'], '0.0 mA', CHECK],
            ['+ on 24V~', loop(['D1.plus', '24v'], ['D1.minus', 'ui1']), ['ui-loop-ui1'], '0.0 mA', CHECK],
            ['+ on 24V~, type R', asType(loop(['D1.plus', '24v'], ['D1.minus', 'ui1']), 'r'),
                ['ui-loop-ui1', 'ui-mode-ui1'], 'FAULT', CHECK],
            ['a right loop, type R', asType(AHU2, 'r'), ['ui-mode-ui1'], '∞ Ω', 'wrong input type: set it to mA'],
            ['− not landed', rewire(AHU2, { off: ['D1.minus>ui1'] }), ['loop-open-D1', 'missing-ui1'], '0.0 mA', 'nothing landed'],
            ['− on COM', loop(['D1.plus', 'loop'], ['D1.minus', 'com-a']), ['loop-bypass-D1', 'missing-ui1'], '0.0 mA', 'nothing landed'],
            ['− on AO2', loop(['D1.plus', 'loop'], ['D1.minus', 'ao2']), ['loop-wrongterm-D1', 'missing-ui1'], '0.0 mA', 'nothing landed'],
            ['LOOP+ straight on UI1', loop(['loop', 'ui1']), ['ui-loopdirect-ui1'], '20.0 mA', CHECK],
            // The card asks for a loop, so no line tells the visitor to set type R.
            ['a thermistor in its place', rewire(AHU2, { ...LOOP, on: [['D4.l1', 'ui1'], ['D4.l2', 'com-a']], spare: ['therm10k'] }),
                ['missing-ui1'], '20.0 mA', NONE],
            ['a thermistor in its place, and LOOP+ on COM', rewire(AHU2, { ...LOOP,
                on: [['D4.l1', 'ui1'], ['D4.l2', 'com-a'], ['loop', 'com-b']], spare: ['therm10k'] }),
            ['loop-short', 'missing-ui1'], '20.0 mA', NONE],
        ];
        for (const [at, landing, ids, reads, status] of benches) {
            const b = open(landing);
            const s = b.ready();
            expect.soft([listed(s).map(([id]) => id).sort(), s.result.points.ui1.display, row(s, 'ui1')], at).toEqual([ids, reads, status]);
            expect.soft(b.play(), at + ', over the play').toEqual(ids);
            expect.soft(b.host.snapshot().room.fan, at + ': no reading, no fan').toBe(false);
        }
    });
});

// Numbers and rules the two cards give, read off the program and its process.
test.describe('cw-jobs: what the cards of AHU-2 and AHU-3 say of the program and the air', () => {

    const held = (s) => s.getGraph().blocks.find((x) => x.id === 'ui1').params.value;
    // Ready, then the ten seconds the input has to read well. Returns the step
    // the fan is called on.
    function start(b) {
        b.ready();
        expect.soft(b.run(SECONDS(10) - 1).outputs.bo1.sent, b.host.job.name + ', a tick short of ten seconds').toBe(false);
        const s = b.run(1);
        expect.soft(s.outputs.bo1.sent, b.host.job.name + ', ten seconds').toBe(true);
        return s;
    }
    // Every tick of a run: what the program read, and what it told the damper.
    const told = (b, ticks) => Array.from({ length: ticks }, () => {
        const s = b.run(1);
        return [held(s), s.outputs.ao1.program];
    });

    test('AHU-2 starts its fan after ten seconds, reads 4 to 20 mA as 0 to 2.5 in. w.c. and opens above 1.5', () => {
        const b = open(AHU2);
        expect(AHU2.uiMode).toEqual({ ui1: 'ma' });
        start(b);

        // The program's number is the pressure the step before left in the duct.
        let was = b.host.snapshot().room.ductIn;
        for (let i = 0; i < SECONDS(5); i++) {
            const s = b.run(1);
            expect.soft(held(s)).toBeCloseTo(was, 9);
            expect.soft(s.result.points.ui1.display).toBe((4 + 16 * was / 2.5).toFixed(1) + ' mA');
            was = s.room.ductIn;
        }

        b.host.setHand('ao1', 0);
        const shut = b.run(SECONDS(40));
        expect(shut.room.ductIn, 'against a closed bypass damper').toBeCloseTo(2.2, 3);
        expect(shut.now[0]).toBe('Duct at 2.2 in. w.c.');
        b.host.setHand('ao1', 100);
        const swept = told(b, SECONDS(40));
        expect(swept.map(([inches, out]) => [inches, out > 0]).filter(([inches, opens]) => opens !== (inches > 1.5))).toEqual([]);
        expect(new Set(swept.map(([, out]) => out > 0)).size, 'sanity: it read both sides of 1.5').toBe(2);

        b.host.toAuto('ao1');
        expect(b.run(SECONDS(60)).now, 'where the loop settles').toEqual(
            ['Duct at 1.8 in. w.c.', 'Fan told ON.', 'Damper told 29 %.']);
    });

    test('AHU-3 starts its fan after ten seconds and opens above 55 °F, between return air at 72 and outdoor air at 40', () => {
        const b = open(AFTER);
        const s = start(b);
        expect([held(s), s.room.mixF], 'return air').toEqual([72, 72]);
        b.host.setHand('ao1', 100);
        const swept = told(b, SECONDS(60));
        expect(b.host.snapshot().room.mixF, 'outdoor air').toBeCloseTo(40, 3);
        expect(swept.map(([deg, out]) => [deg, out > 0]).filter(([deg, opens]) => opens !== (deg > 55))).toEqual([]);
        expect(new Set(swept.map(([, out]) => out > 0)).size, 'sanity: it read both sides of 55').toBe(2);

        b.host.toAuto('ao1');
        const [air, fan, damper] = b.run(SECONDS(60)).now;
        // It swings a little about the point where it balances.
        expect(air, 'where the loop settles').toMatch(/^Mixed air at 61\.[3-7] °F\.$/);
        expect([fan, /^Damper told 3[1-4] %\.$/.test(damper)], damper).toEqual(['Fan told ON.', true]);
    });

    test('on AHU-3 the damper stays closed with the fan running until BI2 reads CLOSED', () => {
        const b = open(rewire(AFTER, { off: ['D5.a>bi2'] }));
        b.ready();
        b.untilFan();
        const s = b.run(SECONDS(10));
        expect([s.room.fan, s.result.points.bi1.display, s.outputs.ao1.sent, s.now[0]]).toEqual([true, 'CLOSED', 0, 'No fan status on BI2.']);
        b.panel.wires.push(wire(['D5.a', 'bi2'], 99));
        expect(b.run(1).outputs.ao1.sent).toBeGreaterThan(0);
    });

    test('an actuator on AO2 is not the job\'s damper: it moves, and the air does not', () => {
        for (const [landing, number, still] of [[AHU2, 'ductIn', 2.2], [AFTER, 'mixF', 72]]) {
            const b = open(rewire(landing, { off: ['D2.sig>ao1'], on: [['D2.sig', 'ao2']] }));
            b.ready();
            b.untilFan();
            b.host.setHand('ao2', 100);
            const s = b.run(SECONDS(40));
            expect.soft([s.room.fan, s.room.damper], landing.job).toEqual([true, 100]);
            expect.soft(s.room[number], landing.job).toBeCloseTo(still, 3);
        }
    });
});

// The three NOW lines, the events and the captions of AHU-2 and AHU-3.
test.describe('cw-jobs: what the host says as AHU-2 and AHU-3 run', () => {

    const atReady = (b) => b.ready();
    const running = (b) => { b.ready(); return b.run(SECONDS(20)); };
    const tripped = (b) => { running(b); return b.trip(); };

    test('the NOW lines name what the program is without, or what it reads, and what it told the fan and the damper', () => {
        const WRONG_TYPE = { ...AFTER, uiMode: { ui1: 'ma' } };
        const NO_STAT = rewire(AFTER, { off: ['D4.a>bi1'] });
        const STARTS = 'Fan told OFF. Starts in 10 s.';
        const CLOSED = 'Damper told closed.';
        const steps = [
            ['AHU-2, at Ready', AHU2, atReady, ['Duct at 0.0 in. w.c.', STARTS, CLOSED]],
            ['AHU-2, type R at Ready', { ...AHU2, uiMode: { ui1: 'r' } }, atReady, ['No pressure reading on UI1.', 'Fan told OFF.', CLOSED]],
            ['AHU-2, type R after 40 s', AHU2, (b) => { b.ready(); b.run(SECONDS(40)); return b.host.setUiMode('ui1', 'r'); },
                ['No pressure reading on UI1.', 'Fan told OFF.', CLOSED]],
            ['AHU-3, at Ready', AFTER, atReady, ['Mixed air at 72.0 °F.', STARTS, CLOSED]],
            ['AHU-3, type mA', WRONG_TYPE, atReady, ['No mixed air temperature on UI1.', 'Fan told OFF.', CLOSED]],
            ['AHU-3, BI1 empty', NO_STAT, atReady, ['No low limit input on BI1.', STARTS, CLOSED]],
            ['AHU-3, BI1 empty, fan running', NO_STAT, running, ['No low limit input on BI1.', 'Fan told ON.', CLOSED]],
            ['AHU-3, at TRIP', AFTER, tripped, ['Low limit input BI1 is OPEN.', 'Fan told ON.', CLOSED]],
            ['AHU-3, at RESET, before BI2 closes', AFTER, (b) => { tripped(b); b.run(SECONDS(3)); return b.reset(); },
                ['No fan status on BI2.', 'Fan told ON.', CLOSED]],
            ['AHU-3, three seconds after TRIP, BI2 open too', AFTER, (b) => { tripped(b); return b.run(SECONDS(3)); },
                ['Low limit input BI1 is OPEN.', 'Fan told ON.', CLOSED]],
            ['AHU-3, BI1 tied to BI2', rewire(AFTER, { on: [['bi1', 'bi2']] }), atReady, ['No low limit input on BI1.', STARTS, CLOSED]],
            ['AHU-3, type mA, TRIP at Ready', WRONG_TYPE, (b) => { b.ready(); return b.trip(); },
                ['No mixed air temperature on UI1.', 'Fan told OFF.', CLOSED]],
        ];
        for (const [at, landing, bring, now] of steps) expect.soft(bring(open(landing)).now, at).toEqual(now);
    });

    test('a reading lost and a reading back are each said once, in the job\'s own words', () => {
        for (const [landing, good, bad, lost, back] of [
            [AHU2, 'ma', 'r', 'No pressure reading on UI1.', 'Pressure reading is back on UI1.'],
            [AFTER, 'r', 'ma', 'No mixed air temperature on UI1.', 'Mixed air temperature is back on UI1.'],
        ]) {
            const b = open(landing);
            running(b);
            b.host.takeEvents();
            const said = () => { b.run(SECONDS(2)); return Array.from(b.host.takeEvents(), (e) => e.text); };
            b.host.setUiMode('ui1', bad);
            expect.soft(said(), landing.job).toEqual([lost]);
            b.host.setUiMode('ui1', good);
            expect.soft(said(), landing.job).toEqual([back]);
        }
    });

    test('the captions follow the air, the fan, its status contact and the damper', () => {
        const duct = open(AHU2);
        expect.soft(duct.ready().captions, 'AHU-2, at Ready').toEqual(
            { D1: 'sensing 0.0 in. w.c.', D2: 'damper closed', D3: 'fan stopped' });
        expect.soft(duct.run(SECONDS(40)).captions, 'AHU-2, running').toEqual(
            { D1: 'sensing 1.8 in. w.c.', D2: 'damper 29% open', D3: 'fan RUNNING' });

        // The program's own loop never stands quite still on AHU-3. So AO1 is in
        // HAND until the air has settled, and back in AUTO before the trip.
        // At the trip the damper on 24V~ still has power and is on its way shut.
        // The one fed through the stat has lost it.
        for (const [at, landing, ready, trip, shut] of [
            ['the damper on 24V~', AFTER, 'damper closed', 'damper 40% open', 'damper closed'],
            ['the damper on stat 4', damperFrom(AFTER, 'D4.d'), 'no 24 VAC: closed', 'no power: fail position', 'no power: fail position'],
        ]) {
            const b = open(landing);
            expect.soft(b.ready().captions, at + ', at Ready').toEqual(
                { D1: 'sensing 72.0°F', D2: ready, D3: 'fan stopped', D5: 'fan status: OPEN' });
            b.host.setHand('ao1', 40);
            expect.soft(b.run(SECONDS(60)).captions, at + ', running').toEqual(
                { D1: 'sensing 59.2°F', D2: 'damper 40% open', D3: 'fan RUNNING', D5: 'fan status: CLOSED' });
            b.host.toAuto('ao1');
            const s = b.trip();
            expect.soft(s.result.driven.D2.powered, at + ', at TRIP').toBe(trip !== 'no power: fail position');
            // The status contact follows its contactor one step behind.
            expect.soft(s.captions, at + ', at TRIP').toEqual(
                { D1: 'sensing 59.2°F', D2: trip, D3: 'fan stopped', D5: 'fan status: CLOSED' });
            const later = b.run(SECONDS(10)).captions;
            expect.soft([later.D2, later.D3, later.D5], at + ', ten seconds on').toEqual([shut, 'fan stopped', 'fan status: OPEN']);
        }
    });

    test('a damper that had no 24 VAC before the trip keeps its own caption at the trip', () => {
        for (const [at, landing] of [['not landed', rewire(AFTER, { off: ['D2.pwr>24v'] })], ['on stat 4, BO1 OFF', damperFrom(AFTER, 'D4.d')]]) {
            const b = open(landing);
            b.ready();
            expect.soft(b.trip().captions.D2, at).toBe('no 24 VAC: closed');
        }
    });

    test('with the fan stopped by hand the duct falls to nothing, and the mixed air goes back to return air with the damper open', () => {
        const duct = open(AHU2);
        duct.ready();
        expect(duct.run(SECONDS(40)).now[0]).toBe('Duct at 1.8 in. w.c.');
        duct.host.setHand('bo1', false);
        const d = duct.run(SECONDS(40));
        expect([d.room.fan, d.now[0], d.captions.D1]).toEqual([false, 'Duct at 0.0 in. w.c.', 'sensing 0.0 in. w.c.']);

        const mix = open(AFTER);
        mix.ready();
        mix.host.setHand('ao1', 100);
        expect(mix.run(SECONDS(60)).now[0]).toBe('Mixed air at 40.0 °F.');
        mix.host.setHand('bo1', false);
        const m = mix.run(SECONDS(40));
        expect([m.room.fan, m.room.damper, m.now[0], m.captions.D1, m.captions.D5, m.result.points.bi2.display])
            .toEqual([false, 100, 'Mixed air at 72.0 °F.', 'sensing 72.0°F', 'fan status: OPEN', 'OPEN']);
    });

    test('with BO1 still ON the air follows the contactor the stat stopped', () => {
        const mix = open(AFTER);
        mix.ready();
        mix.host.setHand('ao1', 100);
        expect.soft(mix.run(SECONDS(60)).captions.D1).toBe('sensing 40.0°F');
        mix.trip();
        const m = mix.run(SECONDS(40));
        expect.soft([m.outputs.bo1.sent, m.room.fan, m.captions.D1, m.captions.D2]).toEqual([true, false, 'sensing 72.0°F', 'damper 100% open']);

        const duct = open(rewire(AHU2, { off: ['D3.l1>bo1'], on: [['bo1', 'D4.c'], ['D4.d', 'D3.l1']], spare: ['lowLimit'] }));
        duct.ready();
        expect.soft(duct.run(SECONDS(40)).captions.D1).toBe('sensing 1.8 in. w.c.');
        duct.trip();
        const d = duct.run(SECONDS(40));
        expect.soft([d.outputs.bo1.sent, d.room.fan, d.captions.D1]).toEqual([true, false, 'sensing 0.0 in. w.c.']);
    });

    test('at Ready after Kill power the air has started over and the status contact is open', () => {
        const again = (landing) => {
            const b = open(landing);
            b.ready();
            expect.soft(b.run(SECONDS(40)).room.fan, landing.job + ', sanity: it ran').toBe(true);
            b.host.setSupply('off');
            b.host.step(0);
            return b.ready();
        };
        const d = again(AHU2);
        expect([d.room.fan, d.now[0], d.captions.D1]).toEqual([false, 'Duct at 0.0 in. w.c.', 'sensing 0.0 in. w.c.']);
        const m = again(AFTER);
        expect([m.room.fan, m.now[0], m.captions.D1, m.captions.D5, m.result.points.bi2.display])
            .toEqual([false, 'Mixed air at 72.0 °F.', 'sensing 72.0°F', 'fan status: OPEN', 'OPEN']);
    });
});

test.describe('cw-jobs: the words of the jobs', () => {

    const GONE = anyOf(WORDS);
    // A number, or a word that fixes how many jobs there are or which is last.
    const COUNTED = /\b(?:\d+|one|two|three|four|five|six|both|all|first|second|third|next|last|other)\s+(?:\w+\s+)?jobs?\b/i;

    test('none counts the jobs or names a thing the page does not have', () => {
        for (const hit of ['all three jobs', 'the last job', '3 jobs']) expect(hit).toMatch(COUNTED);
        for (const miss of ['The air in this job never trips the stat.', 'Job: AHU-1']) expect(miss).not.toMatch(COUNTED);

        const words = [];
        const walk = (o) => Object.values(o).forEach((v) => {
            if (typeof v === 'string') words.push(v);
            else if (v && typeof v === 'object') walk(v);
        });
        walk(CWProgram.JOBS);
        expect(words, 'sanity: the walk reaches the cards').toContain('Job: AHU-3');
        // The walk has each sentence whole; the source has those a stateLine
        // function makes, in the pieces they are written in.
        words.push(...literals(jobsLiteral(source('cw-program-host.js'))));
        for (const made of ['Room is cool.', 'Duct at ', 'No fan status on BI2.']) {
            expect(words, 'sanity: the source is read inside the functions').toContain(made);
        }
        expect(words.filter((w) => GONE.test(w) || COUNTED.test(w))).toEqual([]);
    });
});
