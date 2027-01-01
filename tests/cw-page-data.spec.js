// The data and the host facts that the Controller Wiring simulator's page
// (/simulators/controller-wiring.html) stands on, read with no browser: the
// devices each job opens with, the lesson parts its card links to, and what the
// host says of a right bench and of one that has just opened. Also the words in
// metric units, the words in the page's markup against the host's, and two inks
// no walk of the page can read. tests/cw-jobs.spec.js holds the jobs themselves
// and tests/controller-wiring-jobs.spec.js the page, whose verdict is its own.
// Same vm loader as cw-program-host.spec.js; the `page` fixture is unused.

const fs   = require('node:fs');
const path = require('node:path');
const vm   = require('node:vm');
const { test, expect } = require('@playwright/test');
const { SAMPLES, JOB_LANDINGS, eachLanding, wire } = require('./cw-samples');
const { ratio } = require('./cw-page');

const script = (file, name) => vm.runInNewContext(fs.readFileSync(
    path.join(__dirname, '..', 'html', 'scripts', file), 'utf8') + '\n; ' + name + ';', { window: {} });
const FBE = script('fbe-engine.js', 'FBE');
const Wiring = script('wiring-engine.js', 'Wiring');
const CWProgram = script('cw-program-host.js', 'CWProgram');
const { f2c } = script('util.js', 'window.Util');
const JOBS = CWProgram.JOBS;
const TICK = CWProgram.TICK;
const SECONDS = (n) => n / TICK;

// Devices ({ type }) on a bench with the ids D0, D1, …, and wires on them.
const bench = (devices, wires = []) => ({
    devices: devices.map((d, i) => Wiring.createDevice(d.type, 'D' + i)),
    wires: wires.map(wire),
});
const host = (job) => CWProgram.create({ FBE, Wiring, job });
function run(h, ticks) {
    let s;
    for (let i = 0; i < ticks; i++) s = h.step(TICK);
    return s;
}

test.describe('cw-page-data: the devices each job opens with', () => {

    test('each job has its own kit, the transformer first, and each card has a place to itself', () => {
        const types = Object.fromEntries(Object.keys(JOBS).map((job) => [job, Array.from(JOBS[job].kit, (d) => d.type)]));
        expect(types).toEqual({
            'ahu-1': ['xfmr', 'therm10k', 'act010', 'relayFan'],
            'ahu-2': ['xfmr', 'xmtr420', 'act010', 'relayFan'],
            'ahu-3': ['xfmr', 'therm10k', 'act010', 'relayFan', 'lowLimit', 'dryContact'],
        });
        for (const [job, { kit }] of Object.entries(JOBS)) {
            const places = [];
            for (const d of kit) {
                const at = job + ' ' + d.type;
                expect(Object.keys(Wiring.DEVICES), at).toContain(d.type);
                expect(['top', 'bottom'], at).toContain(d.rail);
                // A new card goes to the first free fifth of its rail: a kit card
                // that stands on a fifth leaves the rest of them open.
                expect([0, 0.2, 0.4, 0.6, 0.8, 1], at).toContain(d.at);
                places.push(d.rail + ' ' + d.at);
            }
            expect(new Set(places).size, job + ': ' + places).toBe(kit.length);
        }
    });

    test('a reference landing uses every device of its job\'s kit, and no other', () => {
        const landings = eachLanding();
        expect([...new Set(landings.map((l) => l.job))], 'sanity: every job has a landing').toEqual(Object.keys(JOBS));
        for (const { name, panel, job, wires } of landings) {
            expect(panel, name).toBe('job-' + job);
            const used = wires.map(wire).flatMap((w) => [w.a[0], w.b[0]]).filter((n) => n !== 'ctlr');
            expect([...new Set(used)].sort(), name).toEqual(Array.from(JOBS[job].kit, (d, i) => 'D' + i));
        }
    });
});

// The job card's links. Each is written out here, so that two lessons changed
// over, or a point sent to another part, fails. tests/link-integrity.spec.js
// holds that each address is real and that `in` is the lesson's title.
test.describe('cw-page-data: the lesson part each name on a job card opens', () => {

    const WIRING = (id) => ['/education/controller-wiring.html#' + id, 'Controller Wiring'];
    const FREEZE_STAT = ['/education/coil-freeze-protection.html#freeze-stat', 'Coil Freeze Protection'];
    const THERMISTOR = WIRING('landing-thermistor');
    const ACTUATOR = WIRING('landing-actuator');
    const OUTPUT = WIRING('landing-binary-output');
    const OPENS = {
        'ahu-1': { ui1: THERMISTOR, ao1: ACTUATOR, bo1: OUTPUT },
        'ahu-2': { ui1: WIRING('landing-loop-transmitter'), ao1: ACTUATOR, bo1: OUTPUT },
        'ahu-3': {
            bi1: FREEZE_STAT, bi2: ['/education/status-and-proof.html#sap-sources', 'Status & Proof'],
            ui1: THERMISTOR, ao1: ACTUATOR, bo1: OUTPUT,
        },
    };
    const IN_WORDS = {
        'ahu-3': [
            ['line', 'in series with the fan contactor', ...FREEZE_STAT],
            ['footnote', 'The check has a step for you', '/education/controls-commissioning.html#ccx-interlocks', 'Controls Commissioning'],
        ],
    };

    test('each point of each job opens its own lesson part, on the job and in the host\'s snapshot', () => {
        const opens = (rows) => Object.fromEntries(Array.from(rows, (r) => [r.id, [r.lesson.href, r.lesson.in]]));
        expect(Object.keys(JOBS)).toEqual(Object.keys(OPENS));
        for (const job of Object.keys(JOBS)) {
            expect(opens(JOBS[job].rows), job).toEqual(OPENS[job]);
            expect(opens(host(job).snapshot().rows), job + ', as the page reads it').toEqual(OPENS[job]);
        }
    });

    test('the words of a job\'s sentences that open a lesson stand once in them, and hold no number', () => {
        for (const job of Object.keys(JOBS)) {
            const { text } = JOBS[job];
            const links = Array.from(text.links || [], (l) => [l.part, l.words, l.lesson.href, l.lesson.in]);
            expect(links, job).toEqual(IN_WORDS[job] || []);
            for (const [part, words] of links) {
                expect(text[part].split(words).length - 1, job + ': ' + words).toBe(1);
                expect(words, job + ': a number would change with the units').not.toMatch(/\d|°/);
            }
        }
    });
});

test.describe('cw-page-data: what the page\'s check reads of a job', () => {

    const facts = (s) => [s.phase, s.jobLanded, Array.from(s.faults, (f) => f.id), Array.from(s.jobLines, (l) => l.id)];
    const RIGHT = ['live', true, [], []];

    test('a reference landing on the kit is live with every point landed and nothing listed, and stays so', () => {
        for (const { name, job, wires, uiMode } of eachLanding()) {
            const h = host(job);
            const panel = bench(JOBS[job].kit, wires);
            h.setSupply('off');
            h.load(panel, uiMode);
            h.setSupply('on');
            expect.soft(facts(h.step(0)), name + ', at Ready').toEqual(RIGHT);
            for (let i = 1; i <= SECONDS(200); i++) {
                const s = h.step(TICK);
                if (String(facts(s)) !== String(RIGHT)) expect.soft(facts(s), name + ', tick ' + i).toEqual(RIGHT);
            }
            expect.soft(h.snapshot().room.fan, name + ', the fan runs').toBe(true);
            if (!JOBS[job].safety) continue;

            const stat = panel.devices.find((d) => d.type === 'lowLimit');
            stat.field.alarm = true;
            const t = h.step(0);
            expect.soft([t.trip.seen, t.trip.stops, t.trip.shut, t.outputs.bo1.sent, t.room.fan], name + ', at the trip')
                .toEqual([true, true, true, true, false]);
            expect.soft(facts(run(h, SECONDS(20))).slice(2), name + ', tripped').toEqual([[], []]);
            stat.field.alarm = false;
            h.step(0);
            const back = run(h, SECONDS(60));
            expect.soft([...facts(back), back.room.fan], name + ', reset').toEqual([...RIGHT, true]);
        }
    });

    test('a kit with no wire on it does not: under power no point is landed', () => {
        for (const [job, { kit }] of Object.entries(JOBS)) {
            const h = host(job);
            h.setSupply('off');
            h.load(bench(kit));
            h.setSupply('on');
            h.step(0);
            const s = run(h, SECONDS(200));
            expect.soft([s.phase, s.jobLanded, s.room.fan], job).toEqual(['dead', false, false]);
        }
    });
});

// The free bench and job AHU-1 are one host, and the two have a solver each. What
// the page does between them is setSupply(), then load(), reading nothing until
// then: no travel, event, command or program state may come across.
test.describe('cw-page-data: from the free bench to a job on one host, and back', () => {

    // All a page can read of a host: its snapshot, the running program (null with
    // the controller dead) and the events.
    const plain = (s, h) => JSON.parse(JSON.stringify({ ...s, graph: s.getGraph(), events: h.takeEvents() }));
    const AHU1 = JOB_LANDINGS['job-ahu-1'];
    const PANELS = {
        'free bench': { supply: 'wired', panel: () => bench(SAMPLES.ahu.devices, SAMPLES.ahu.wires) },
        'job, unwired': { supply: 'off', panel: () => bench(JOBS['ahu-1'].kit) },
        'job, wired': { supply: 'off', panel: () => bench(JOBS['ahu-1'].kit, AHU1.wires) },
    };
    // A host worked on one of them until the damper travels and the fan has
    // started, with an output in HAND and an event not yet taken.
    function worked(from) {
        const h = host();
        h.setSupply(PANELS[from].supply);
        const panel = PANELS[from].panel();
        h.load(panel);
        if (PANELS[from].supply === 'off') h.setSupply('on');
        run(h, SECONDS(12));
        h.takeEvents();
        h.setHand('ao1', 0);
        const [was, now] = [run(h, 1), run(h, 1)].map((s) => Object.values(s.room.positions)[0]);
        expect(now, 'sanity: the damper is on its way down').toBeLessThan(was);
        panel.wires = panel.wires.filter((w) => !w.b.includes('ui1'));
        h.step(0);
        return h;
    }
    const WAYS = [['free bench', 'job, unwired'], ['free bench', 'job, wired'], ['job, wired', 'free bench']];

    test('the first snapshot, and every one after it, is a fresh host\'s on the same panel', () => {
        for (const [from, to] of WAYS) {
            const at = from + ' to ' + to;
            const arrive = (h) => { h.setSupply(PANELS[to].supply); return plain(h.load(PANELS[to].panel()), h); };
            const [crossed, fresh] = [worked(from), host()];
            expect(arrive(crossed), at).toEqual(arrive(fresh));
            // A job goes on to its check.
            const on = (h) => {
                if (PANELS[to].supply === 'off') h.setSupply('on');
                return [0, ...Array(SECONDS(15)).fill(TICK)].map((dt) => plain(h.step(dt), h));
            };
            expect(on(crossed), at + ', running').toEqual(on(fresh));
        }
    });

    test('sanity: without the load, the bench left behind does come across', () => {
        for (const [from, to] of WAYS) {
            const h = worked(from);
            h.setSupply(PANELS[to].supply);
            const [left, fresh] = [h, host()];
            fresh.setSupply(PANELS[to].supply);
            fresh.load(h.panel());
            expect(plain(left.step(0), left), from + ' to ' + to).not.toEqual(plain(fresh.step(0), fresh));
        }
    });
});

// The page paints every sentence through CWProgram.metric() when the visitor
// reads in metric. It works from the number on screen, never from the model's.
test.describe('cw-page-data: the words in metric units', () => {

    const metric = (t) => CWProgram.metric(t, f2c);
    const US_UNIT = /°F|in\. w\.c\./;

    test('each kind of sentence that has a unit, word for word', () => {
        const SAYS = {
            '72.0°F': '22.2°C',
            'sensing 72.0°F': 'sensing 22.2°C',
            'sensing 1.8 in. w.c.': 'sensing 450 Pa',
            'Waiting for the room to reach 78 °F.': 'Waiting for the room to reach 25.6 °C.',
            // the dot of w.c. was the sentence's too
            'Duct at 1.8 in. w.c.': 'Duct at 450 Pa.',
            'Mixed air at 72.0 °F.': 'Mixed air at 22.2 °C.',
            // either side of freezing, no '-0.0', and where the scales meet
            '32.0°F': '0.0°C', '31.9°F': '-0.1°C', '-40.0°F': '-40.0°C',
        };
        for (const [us, want] of Object.entries(SAYS)) expect(metric(us), us).toBe(want);
    });

    test('each job\'s own sentences', () => {
        const { 'ahu-1': one, 'ahu-2': two, 'ahu-3': three } = JOBS;
        expect(metric(one.text.does[0])).toBe('Room above 25.6 °C: opens the outdoor air damper.');
        expect(metric(one.text.does[3])).toBe('Room below 23.3 °C: stops the fan. Ten seconds later: closes the damper.');
        expect(metric(one.text.footnote)).toMatch(/^Outdoor air is 12\.8 °C here\. The delays /);
        expect(metric(two.text.does[1]))
            .toBe('After those ten seconds, duct above 375 Pa: opens the bypass damper, wider the higher the pressure.');
        expect(metric(two.text.footnote)).toContain('a 2-wire 4-20 mA loop that reads 0 to 625 Pa as 4 to 20 mA. ' +
            'The fan here builds 550 Pa against a closed bypass damper.');
        expect(metric(three.text.does[1])).toMatch(/, wider the warmer the mixed air is above 12\.8 °C\.$/);
        expect(metric(three.text.footnote)).toContain('Outdoor air is 4.4 °C and return air 22.2 °C here; ');
    });

    test('every tenth of an inch the duct can show is 25 Pa', () => {
        for (let tenth = 0; tenth <= 25; tenth++) {
            expect(metric('sensing ' + (tenth / 10).toFixed(1) + ' in. w.c.')).toBe('sensing ' + tenth * 25 + ' Pa');
        }
    });

    test('nothing a job says in its first 200 s keeps a US unit, and words without one are left alone', () => {
        for (const { name, job, wires, uiMode } of eachLanding()) {
            const h = host(job);
            h.setSupply('off');
            h.load(bench(JOBS[job].kit, wires), uiMode);
            h.setSupply('on');
            const { text } = JOBS[job];
            const said = new Set([text.line, text.footnote, text.sheetNote, ...text.does]);
            let withUnit = 0;
            for (let i = 0; i <= SECONDS(200); i++) {
                const s = h.step(i ? TICK : 0);
                [...s.now, s.bar, ...Object.values(s.captions), ...s.rows.map((r) => r.status),
                    ...Object.values(s.result.points).map((p) => p.display)].forEach((t) => said.add(t));
            }
            for (const t of said) {
                if (!US_UNIT.test(t)) expect(metric(t), name).toBe(t);
                else {
                    withUnit++;
                    expect(metric(t), name + ': ' + t).not.toMatch(US_UNIT);
                }
            }
            expect(withUnit, name + ', sanity: there were units to change').toBeGreaterThan(10);
        }
        for (const t of ['Damper told 100 %.', '2-wire loop · 50% of range', '4 to 20 mA', '40 VA · hot + common', '—']) expect(metric(t)).toBe(t);
    });
});

test('cw-page-data: the words in the page\'s markup are the host\'s words for AHU-1', () => {
    const html = fs.readFileSync(path.join(__dirname, '..', 'html', 'simulators', 'controller-wiring.html'), 'utf8');
    const inside = (open, close) => html.split(open)[1].split(close)[0];
    const { text } = JOBS['ahu-1'];
    expect(inside('id="cw-job-title">', '</h2>')).toBe(text.title);
    expect(inside('id="cw-job-line">', '</p>')).toBe(text.line);
    expect(Array.from(inside('id="cw-does-list">', '</ol>').matchAll(/<li>(.*)<\/li>/g), (m) => m[1])).toEqual(Array.from(text.does));
    expect(inside('id="cw-does-foot">', '</p>')).toBe(text.footnote);
    expect(inside('id="cw-sheet-note">', '</p>')).toBe(text.sheetNote);
});

// A browser does not tell a script that a link is visited, and the contrast sweep
// reads no outline. So these two are worked out from the tokens. The job card and
// its keys stand on --surface, WHAT IT DOES and the Faults box on --surface-3.
test('cw-page-data: a visited lesson link and the focus ring can be seen on both grounds, in both themes', () => {
    expect([ratio('#ffffff', '#000000'), ratio('rgb(255, 255, 255)', '#ffffff')], 'sanity').toEqual([21, 1]);
    const css = fs.readFileSync(path.join(__dirname, '..', 'html', 'styles.css'), 'utf8');
    for (const [theme, open] of [['dark', '\n:root {'], ['light', '\n:root[data-theme="light"] {']]) {
        const block = css.split(open)[1].split('\n}')[0];
        const token = (name) => new RegExp('^ *' + name + ': *(#[0-9a-f]{6});', 'm').exec(block)[1];
        for (const ground of ['--surface', '--surface-3']) {
            const at = theme + ', on ' + ground;
            expect.soft(ratio(token('--link-visited'), token(ground)), at + ': the visited link').toBeGreaterThanOrEqual(4.5);
            expect.soft(ratio(token('--focus'), token(ground)), at + ': the ring').toBeGreaterThanOrEqual(3);
        }
    }
});
