// Not a spec. The sample panels of /simulators/controller-wiring.html as
// plain data, for the engine-direct specs of the program host and the wire
// router. The page keeps its own literal: a sample changed there is changed
// here too.
//
// `at` is a card's place along its rail, 0 at the left end and 1 at the
// right. In a wire, 'D2.sig' is terminal sig of the third device, and a bare
// name is a terminal of the controller.
//
// JOB_LANDINGS are reference landings of the host's jobs (CWProgram.JOBS):
// one or more right ways to wire each. They are for the specs and never ship.
// eachLanding() lists them all, each with a name of its own.

const AHU = [
    { type: 'xfmr', rail: 'bottom', at: 0 },
    { type: 'therm10k', rail: 'top', at: 0.38 },
    { type: 'act010', rail: 'bottom', at: 0.72 },
    { type: 'relayFan', rail: 'bottom', at: 0.34 },
];

// The AHU landed right. `swap` moves one landing: { 'D1.l2': 'ui4' }.
const landed = (swap) => [
    ['D0.hot', '24v'], ['D0.com', '24com'],
    ['D1.l1', 'ui1'], ['D1.l2', 'com-a'],
    ['D2.pwr', '24v'], ['D2.com', '24com'], ['D2.sig', 'ao1'], ['D2.scom', 'com-b'],
    ['boc', '24v'],
    ['D3.l1', 'bo1'], ['D3.l2', '24com'],
].map(([a, b]) => [a, (swap && swap[a]) || b]);

const SAMPLES = {
    ahu: { devices: AHU, wires: landed() },
    loop: {
        devices: [...AHU,
            { type: 'xmtr420', rail: 'top', at: 0.64 },
            { type: 'dryContact', rail: 'top', at: 0.08 }],
        wires: [...landed(), ['D4.plus', 'loop'], ['D4.minus', 'ui2'], ['D5.a', 'bi1'], ['D5.b', 'com-a']],
        uiMode: { ui2: 'ma' },
    },
    safeties: {
        devices: [
            { type: 'xfmr', rail: 'bottom', at: 0 },
            { type: 'xfmr', rail: 'bottom', at: 0.2 },
            { type: 'therm10k', rail: 'top', at: 0.5 },
            { type: 'xmtr420', rail: 'top', at: 0.76 },
            { type: 'act010', rail: 'bottom', at: 0.8 },
            { type: 'relayFan', rail: 'bottom', at: 0.5 },
            { type: 'lowLimit', rail: 'top', at: 0 },
            { type: 'ductSmoke', rail: 'top', at: 0.25 },
        ],
        wires: [
            ['D0.hot', '24v'], ['D0.com', '24com'],
            ['D2.l1', 'ui1'], ['D2.l2', 'com-a'],
            ['D3.plus', 'loop'], ['D3.minus', 'ui2'],
            ['D4.sig', 'ao1'], ['D4.scom', 'com-b'],
            ['D6.a', 'bi1'], ['D6.b', 'com-a'],
            ['D7.a', 'bi2'], ['D7.b', 'com-a'],
            // the second transformer's hot, through contacts 3-4 of both, to
            // BO-C and the actuator
            ['D1.hot', 'D6.c'], ['D6.d', 'D7.c'], ['D7.d', 'boc'], ['boc', 'D4.pwr'],
            ['D4.com', 'D1.com'], ['bo1', 'D5.l1'], ['D5.l2', 'D1.com'],
        ],
        uiMode: { ui2: 'ma' },
    },
    'broken-fuse': { devices: AHU, wires: [...landed(), ['D0.hot', 'D0.com']] },
    'broken-sensor': { devices: AHU, wires: landed({ 'D1.l2': 'ui4' }) },
    'broken-cool': { devices: AHU, wires: landed({ 'D2.sig': 'ao2' }) },
};

// Wires only: 'Dn' is device n, counted from 0, of the job's own kit
// (CWProgram.JOBS[job].kit), and these follow its order. Each starts from the
// AHU landed right, less the wires in `off`.
const less = (...off) => landed().filter(([a, b]) => !off.includes(a + '>' + b));
const SAFETY_INPUTS = [['D4.a', 'bi1'], ['D4.b', 'com-a'], ['D5.a', 'bi2'], ['D5.b', 'com-a']];
const JOB_LANDINGS = {
    'job-ahu-1': { job: 'ahu-1', wires: landed() },
    'job-ahu-2': {
        job: 'ahu-2',
        wires: [...less('D1.l1>ui1', 'D1.l2>com-a'), ['D1.plus', 'loop'], ['D1.minus', 'ui1']],
        uiMode: { ui1: 'ma' },
    },
    // The stat's contacts 3-4 in series with the fan contactor, on either side
    // of the output.
    'job-ahu-3': {
        'stat-after-output': {
            job: 'ahu-3',
            wires: [...less('D3.l1>bo1'), ['bo1', 'D4.c'], ['D4.d', 'D3.l1'], ...SAFETY_INPUTS],
        },
        'stat-ahead-of-output': {
            job: 'ahu-3',
            wires: [...less('boc>24v'), ['D4.c', '24v'], ['D4.d', 'boc'], ...SAFETY_INPUTS],
        },
    },
};

// Every landing: { name, panel, job, wires, uiMode? }. `panel` is the job's value in
// the page's Panel list.
const eachLanding = () => Object.entries(JOB_LANDINGS).flatMap(([panel, l]) =>
    (l.wires ? [{ name: panel, panel, ...l }]
        : Object.entries(l).map(([way, one]) => ({ name: panel + ', ' + way, panel, ...one }))));

// 'D2.sig' -> ['D2', 'sig'], 'bo1' -> ['ctlr', 'bo1']
const end = (s) => (s.includes('.') ? s.split('.') : ['ctlr', s]);
const wire = ([a, b], i) => ({ id: 'w' + (i + 1), a: end(a), b: end(b) });

module.exports = { SAMPLES, JOB_LANDINGS, eachLanding, wire };
