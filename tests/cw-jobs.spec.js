// Engine-direct tests for the jobs of /scripts/cw-program-host.js: each
// controller program with its process, wired to its drawing. Same vm loader as
// cw-program-host.spec.js, which holds the free bench; the scripts are the
// shipped ones and the `page` fixture is unused.
//
// Everything here is read at the host: the program, the rows, and `faults` and
// `jobLines`, the lines a job's page is to list. Whether a check passes is the
// page's to say.

const fs   = require('node:fs');
const path = require('node:path');
const vm   = require('node:vm');
const { test, expect } = require('@playwright/test');
const { JOB_LANDINGS, wire } = require('./cw-samples');

function script(file, name) {
    const src = fs.readFileSync(path.join(__dirname, '..', 'html', 'scripts', file), 'utf8');
    return vm.runInNewContext(src + '\n; ' + name + ';', {});
}
const FBE = script('fbe-engine.js', 'FBE');
const Wiring = script('wiring-engine.js', 'Wiring');
const CWProgram = script('cw-program-host.js', 'CWProgram');
const TICK = CWProgram.TICK;
const SECONDS = (n) => n / TICK;

// The devices each job needs, D0, D1, … in this order. The host does not hold
// them yet: once CWProgram.JOBS has each job's own list, this one goes.
const AHU = ['xfmr', 'therm10k', 'act010', 'relayFan'];
const DEVICES = {
    'ahu-1': AHU,
    'ahu-2': ['xfmr', 'xmtr420', 'act010', 'relayFan'],
    'ahu-3': [...AHU, 'lowLimit', 'dryContact'],
};

const AHU1 = JOB_LANDINGS['job-ahu-1'];
const AHU2 = JOB_LANDINGS['job-ahu-2'];
const AFTER = JOB_LANDINGS['job-ahu-3']['stat-after-output'];
const AHEAD = JOB_LANDINGS['job-ahu-3']['stat-ahead-of-output'];
const REFERENCE = [['AHU-1', AHU1], ['AHU-2', AHU2], ['AHU-3, stat after the output', AFTER],
    ['AHU-3, stat ahead of the output', AHEAD]];

// A landing with wires taken off ('D3.l1>bo1'), wires put on, and spare cards
// (D6 is the first spare on AHU-3).
function rewire(landing, { off = [], on = [], spare = [] }) {
    const wires = landing.wires.filter(([a, b]) => !off.includes(a + '>' + b));
    if (wires.length !== landing.wires.length - off.length) throw new Error('not every wire of ' + off + ' is there');
    return { ...landing, wires: [...wires, ...on], spare };
}
// The damper's 24V~ lead fed from another point.
const damperFrom = (landing, point) => rewire(landing, { off: ['D2.pwr>24v'], on: [['D2.pwr', point]] });

// A host with a landing on it and its power off. `seen` maps the id of every
// line listed at any step since to its text.
function open(landing) {
    const host = CWProgram.create({ FBE, Wiring, job: landing.job });
    const panel = {
        devices: [...DEVICES[landing.job], ...(landing.spare || [])].map((t, i) => Wiring.createDevice(t, 'D' + i)),
        wires: landing.wires.map(wire),
    };
    const seen = new Map();
    const keep = (s) => { listed(s).forEach(([id, text]) => seen.set(id, text)); return s; };
    host.setSupply('off');
    const off = host.load(panel, landing.uiMode);
    const stat = panel.devices.find((d) => d.type === 'lowLimit');
    const b = {
        host, panel, off, seen,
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
            b.ready();
            b.run(SECONDS(20));
            if (stat) {
                b.trip();
                b.run(SECONDS(3));
                b.reset();
                b.run(SECONDS(20));
            }
            return Array.from(seen.keys()).sort();
        },
    };
    return b;
}
const listed = (s) => [...s.faults, ...s.jobLines].map((f) => [f.id, f.text]);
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

    test('with the stat on either side of the output a trip stops the fan, reads OPEN and closes the damper', () => {
        for (const [at, landing] of REFERENCE.slice(2)) {
            const b = open(landing);
            b.ready();
            b.untilFan();
            b.run(SECONDS(3));
            const t = b.trip();
            expect.soft([t.room.fan, t.outputs.bo1.sent, t.result.points.bi1.display], at).toEqual([false, true, 'OPEN']);
            expect.soft([t.trip.stops, t.trip.seen], at).toEqual([true, true]);
            expect.soft(b.run(1).trip.shut, at).toBe(true);
            b.reset();
            expect.soft(b.run(SECONDS(15)).room.fan, at + ', after RESET').toBe(true);
            expect.soft([...b.seen], at + ', lines').toEqual([]);
        }
    });

    // Fed through the output, the actuator has no 24 VAC until the program
    // calls it; fed through the stat as well, it loses it again on a trip.
    test('on AHU-3 the damper\'s 24V~ may come through the output and through the stat', () => {
        const landings = [
            // [where the 24V~ lead lands, its row at Ready, its row at TRIP]
            ['stat after the output', AFTER, [
                ['D4.d', WAITS, 'safety in alarm'],         // stat 4
                ['D3.l1', WAITS, 'safety in alarm'],        // contactor A
                ['bo1', WAITS, 'landed'],                   // ahead of the stat
                ['D4.c', WAITS, 'landed'],                  // stat 3, ahead of its contacts
            ]],
            ['stat ahead of the output', AHEAD, [
                ['D4.d', 'landed', 'safety in alarm'],      // hot whenever the stat is normal
                ['boc', 'landed', 'safety in alarm'],
                ['D3.l1', WAITS, 'safety in alarm'],
                ['bo1', WAITS, 'safety in alarm'],
            ]],
        ];
        for (const [which, landing, points] of landings) {
            for (const [point, atReady, atTrip] of points) {
                const at = which + ', damper 24V~ on ' + point;
                const b = open(damperFrom(landing, point));
                expect.soft(row(b.ready(), 'ao1'), at + ', at Ready').toBe(atReady);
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
    const STRAIGHT = { off: ['bo1>D4.c', 'D4.d>D3.l1'], on: [['bo1', 'D3.l1']] };      // the contactor, past the stat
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

    // Each bench lists `ids` over the whole play, and `line` is one of them.
    test('each mistake with the stat, the inputs or the fan is named in its own words', () => {
        const benches = [
            ['a wire across contacts 1-2', rewire(AFTER, { on: [['D4.a', 'D4.b']] }), ['bi-stuck-bi1', 'stat-jumped-D4-1-2'],
                ['stat-jumped-D4-1-2', STAT + 'contacts 1-2 are jumped out — a wire joins terminal 1 to terminal 2. Take that wire off.']],
            ['both leads of 1-2 on BI1', rewire(AFTER, { off: ['D4.b>com-a'], on: [['D4.b', 'bi1']] }),
                ['bi-open-bi1', 'stat-jumped-D4-1-2'],
                ['stat-jumped-D4-1-2', STAT + 'contacts 1-2 are jumped out — both of its leads are landed on BI1. ' +
                    'A set goes between two points, one lead on each.']],
            ['BO1 to the contactor, round contacts 3-4', rewire(AFTER, { on: [['bo1', 'D3.l1']] }),
                ['stat-jumped-D4-3-4', 'stat-nostop'],
                ['stat-jumped-D4-3-4', STAT + 'contacts 3-4 are jumped out — BO1 and FAN CONTACTOR A are joined by wire around the set.']],
            ['the contactor straight on BO1', rewire(AFTER, STRAIGHT), ['stat-nostop'], ['stat-nostop', STAT + NOSTOP]],
            ['the contactor on BO2 as well', rewire(AFTER, { on: [['bo2', 'D3.l1']] }), ['stat-nostop-bo2'],
                ['stat-nostop-bo2', STAT + 'with BO2 ON, ' + NOSTOP]],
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
            ['the contactor on 24V~ as well', rewire(AFTER, { on: [['D3.l1', '24v']] }), ['fan-fed', 'stat-nostop'],
                ['fan-fed', 'Fan: a fan contactor runs even with BO1 and BO2 both OFF. Neither output is switching it.']],
        ];
        for (const [at, landing, ids, [id, text]] of benches) {
            const b = open(landing);
            expect.soft(b.play(), at).toEqual(ids);
            expect.soft(b.seen.get(id), at).toBe(text);
        }
    });

    test('with the power off a wrong bench shows exactly what the right one does', () => {
        // All but `driven`, which the host's header says not to paint then.
        const view = (landing) => {
            const s = open(landing).off;
            return JSON.stringify({ ...s, result: { ...s.result, driven: null } });
        };
        for (const [landing, back] of [[AHU1, 'D3.l2>24com'], [AFTER, 'D3.l2>24com'], [AFTER, 'D4.b>com-a']]) {
            const right = view(landing);
            for (const edit of [{ off: [back] }, { on: [['24v', '24com']] }, { on: [['ui2', '24v']] }]) {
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
        ];
        for (const [at, landing, ids] of benches) expect.soft(open(landing).play(), at).toEqual(ids);
    });
});

test.describe('cw-jobs: the words of the jobs', () => {

    // The list of tests/controller-wiring.spec.js, less 'job'. The page's own
    // scan leaves the host's JOBS literal to this one. This walk reads its
    // values, so a sentence made inside a stateLine function is read by neither.
    const GONE = new RegExp('(?<![\\w-])(?:' + ['mock-up', 'does nothing yet', 'commissioning', 'ready',
        'kill power', 'level', 'meter', 'layout test', 'free bench', 'no check yet', 'check\\s+\\d+'].join('|') + ')(?![\\w-])', 'i');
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
        expect(words.filter((w) => GONE.test(w) || COUNTED.test(w))).toEqual([]);
    });
});
