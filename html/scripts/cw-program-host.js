// ──────────────────────────────────────────────────────────────────────
// cw-program-host.js — the program inside the controller on
// /simulators/controller-wiring.html, the process it works on, and the one
// step that ties them to wiring-engine.js. It holds more than one JOB: a
// program, its process, its devices and the words for all three.
//
// Classic script, no DOM, no storage, no clock and no randomness of its
// own. Load it after fbe-engine.js and wiring-engine.js. Besides the solver's
// power, points and faults it reads the `driven` map and contactSets(), and on
// a job what only the job solver returns: the `contacts`, `sets` and `loopMa`
// maps, the `crossed` mark on a point and the `want` of a wrong-type fault.
//
//     const host = CWProgram.create({ FBE: FBE, Wiring: Wiring, job: 'ahu-2' });
//     host.load(panel, { ui2: 'ma' });     // a preset, on a fresh panel object
//     paint(host.step(0));                 // after ANY visitor edit
//     setInterval(() => paint(host.step(CWProgram.TICK)), CWProgram.TICK * 1000);
//
// `job` is a key of CWProgram.JOBS and defaults to 'ahu-1'. Each host keeps
// its own panel, program and process, so a page may hold one per job.
// CWProgram.PROGRAM, SHEET and ROOM are AHU-1's; the actuator travel in ROOM is
// every job's.
//
// UNITS. Everything here is in °F and in. w.c. CWProgram.metric(text, toC) gives
// one of these strings in °C and Pa, worked out from the number the string shows,
// so that two places that show one US number show one metric number. `toC` is the
// page's °F to °C. The page calls it as it paints: no method takes or returns a
// metric value.
//
// THE FREE BENCH AND A JOB. A host whose supply is 'wired' (setSupply, below)
// is a free bench: the program runs, but the panel is not being wired to its
// drawing, so the solver is its free-bench solver and no rule of a job applies,
// not the ones that follow `safety` either. With the supply 'off' or 'on' the
// host is on its job, and the panel goes to the job solver. The page's free
// bench is the default job's host, AHU-1.
//
// A JOB (CWProgram.JOBS[key], frozen):
//   key, name      'ahu-1', 'AHU-1'
//   program, sheet the blocks and wires, and the size of the sheet they fit
//   kit            the devices a page puts on its rails when the job opens, in
//                  the order that gives them their ids: [{ type, rail, at }].
//                  rail is 'top' or 'bottom', at is the place along it, 0 to 1.
//                  No method here reads it: the page builds the panel.
//   called         the binary outputs the program switches, told to the job
//                  solver
//   keys           the outputs with an AUTO/HAND key
//   rows           the points it uses: { id, label, name, none, lesson }.
//                  lesson is { href, in }: the part of a lesson that explains
//                  the landing, and that lesson's title. The input's
//                  row also has accepts(point), a reading the program can
//                  use; cure, the input type the row tells; checkIds, the
//                  solver faults that mean "check wiring" there; and
//                  deadLoopIds, the same while the input shows a dead loop.
//                  A binary input the program reads has block, the block that
//                  is true while the input reads CLOSED, and wants, the device
//                  type that must have a lead on it.
//   reading        { block, ok, toValue(result), lost, back }: the block that
//                  takes the value, the block that says it is good, and the
//                  two event sentences. On a job AHU-2 takes the loop's current
//                  itself: the read-out's rounding would keep its damper hunting.
//   process()      makes the thing the program works on: { reset(),
//                  step(sec, { fanRuns, result, positions }), write(device),
//                  caption(device), room() }
//   stateLine(block, sent, points)
//                  NOW line 1, from the blocks, the commands that were sent
//                  and what the solver's points read
//   fanIn(block), damperIn(block)
//                  the seconds until the fan starts or the damper closes, null
//                  when nothing is counting
//   safety         only on a job whose check has a safety tripped in it:
//                  { type, input, status }, the safety's device type, the
//                  binary input that must report it and the one the fan's
//                  status contact is on. It turns on what is under A JOB WITH
//                  A SAFETY, below.
//   sheetUnits     { block: 'temp' | 'duct' }: the blocks whose number on the sheet
//                  is a temperature or a duct pressure
//   text           the job's words for a page to print: { option, title, line, does[],
//                  footnote, sheetNote, links }. links, where a job has any, are
//                  words of its line or footnote that open a lesson part:
//                  [{ part: 'line' | 'footnote', words, lesson }]. The words
//                  stand once in their sentence and hold no number.
//
// THE PANEL is the solver's { devices, wires } object. The host keeps the
// reference it is given: the page may push to, or reassign, panel.devices
// and panel.wires, and must then call step(0). A NEW panel object goes in
// through load(). The host writes only what the job's process puts in a
// card's field: the value a sensor senses, and on AHU-3 whether a dry contact
// is closed (there it is the contactor's own, and is written on every step).
// A safety's field.alarm is the page's to set (its TRIP and RESET keys),
// followed by step(0) like any other edit.
//
// Nothing is ever painted from a bare Wiring.evaluate(): every method
// below that changes something runs the host step itself and returns
// snapshot(), except setSupply() and a panel edit made by the page, which
// the page follows with step(0).
//
//   load(panel, uiMode?)  a preset. Drops the program, every command and
//                         hand value, the fuse state and the process, sets
//                         the UI types (default all 'r'), then one step(0).
//   reset()               load() with an empty panel. Read the new panel off
//                         host.panel(). The page's Clear calls load() itself,
//                         so that a job gets its kit back.
//   step(dt)              the ONE host step. dt = TICK from the clock, 0
//                         after an edit.
//   setSupply(mode)       who owns the power. A free bench leaves it 'wired'
//                         (the default); a job uses 'off' and 'on'.
//                         'wired': a transformer is live the moment it is
//                         landed, and the panel is solved as a free bench.
//                         'off': the solver is given the panel WITHOUT its
//                         transformers, so no point, fault, caption or
//                         row it gives can tell a right bench from a wrong
//                         one (only result.driven still says which AO an
//                         actuator's Y is on; do not paint it while power
//                         is off); AO1 and BO1 go back to AUTO, AO2 to 0,
//                         BO2 to OFF, and the process is held at its start.
//                         'on': power is applied, and a blown fuse is HELD
//                         until the supply changes or a panel is loaded.
//                         It runs no step and returns nothing: follow it
//                         with step(0) or load().
//                         load() and reset() leave it as it is.
//   setUiMode(ui, mode)   'r' | 'v' | 'ma'
//   setHand(out, value)   take 'ao1' | 'bo1' to HAND at a value (0-100, or
//                         true / false). 'ao2' and 'bo2' have no program
//                         and are plain hand controls: same call.
//   press(bo)             the ON/OFF key: flips what is PAINTED.
//   toAuto(out)           'ao1' | 'bo1' back to the program.
//   toggleMode(out)       the AUTO/HAND key: HAND at the painted value, or
//                         back to AUTO.
//   snapshot()            everything the page paints, as plain data:
//     job         the job's key. Not there on a free bench
//     phase       'live' | 'dead' | 'blown'
//     result      the solver's result { power, points, faults, cues, driven },
//                 and on a job also { contacts, sets, loopMa }
//     alarms      [{ id, text }] one plain line per safety in alarm
//     faults      the wiring faults. What is there only because a safety
//                 is in alarm is left out (A SAFETY IN ALARM, below). On a
//                 job (supply not 'wired') so is the job input's wrong-type
//                 line where it asks for another type than the job's card,
//                 and on a job with a safety so are the line of a contact
//                 whose return goes through an output (relayReturns) and the
//                 no-power line of an actuator that is fed through the output
//                 the program switches (relayFeeds). Any other actuator's
//                 no-power line that turning one output ON would clear, with
//                 every safety normal, stays on a job, in words of the host's
//                 own that hold with that output ON too.
//     supply      'wired' | 'off' | 'on', as setSupply() left it
//     jobLines    [{ id, severity, text }] beside `faults`: a point of the
//                 program with nothing found on it, and a fan that runs
//                 while both binary outputs are OFF; on a job with a safety
//                 that fan is listed whatever the outputs are doing
//                 (fedLines). Both only while the phase is 'live'. Such a
//                 job adds what safetyLines() finds, some of it on a dead
//                 controller too.
//     jobLanded   true when every point the program uses is landed right
//     trip        what a trip of the job's safety shows on this step
//                 (tripFacts). Null on a job without one, with power off and
//                 with the fuse blown. Not there on a free bench
//     fedLines    [{ id, severity, text }] one line while a contactor runs
//                 that no output switches, whatever BO1 and BO2 are doing
//     power       { powered, vaUsed, vaBudget }
//     fuse        { blown, text }           the page does the edge detection
//     uiMode      { ui1..ui4 }
//     outputs     { ao1, ao2, bo1, bo2 }, each { mode, painted, sent, program }
//                 mode     'AUTO' | 'HAND', null on ao2 / bo2 (no key)
//                 painted  what the slider or ON/OFF key shows
//                 sent     what went to the solver
//                 program  the program's own command, null when it is not
//                          running, and on ao2 / bo2
//     now         one line, or three while the program runs
//     rows        [{ id, label, name, status, lesson }] for each point of the job,
//                 in the job's order. Trouble that is there only because a
//                 safety is in alarm reads 'safety in alarm'. AO1's reads
//                 'no 24 VAC while BO1 is OFF' while its actuator's no-power
//                 line is left out because BO1 feeds it.
//     captions    { deviceId: words } for actuators, contactors, thermistors
//                 and whatever other card the process writes to
//     bar         the sheet's top line: NOW line 1, or why it is stopped
//     room        { damper, fan, positions: { deviceId: 0-100 } } and the
//                 process's own number: tempF on AHU-1, ductIn on AHU-2,
//                 mixF on AHU-3
//     program     the fixed literal, for the sheet's geometry
//     getGraph()  the running graph, or null. Read only; ask every time.
//   program / getGraph()  the same two, without a snapshot
//   job                   the job object
//   panel()               the panel object in use
//   safetyLine(device)    what one safety and its contact sets are doing,
//                         as one plain line; the page says it on TRIP and
//                         RESET
//   takeEvents()          [{ kind, text }] since the last call, for the
//                         page's one live region. load() clears the queue
//                         first; its own step may add 'start' or 'blown'.
//
// THREE VALUES PER OUTPUT, never mixed: the program's command (prog), the
// visitor's (hand, null in AUTO) and what the solver is given (sent).
//
// A SAFETY IN ALARM is not a wiring fault. While one stands the host
// solves the panel again with every open safety contact set closed,
// except a set that would short a transformer (calmResult). A fault that
// is only in the real result is the alarm's doing and is left out; a
// point fault that is only in the comparison is still listed while the
// controller is live, unless that point now reads right. Not while a
// blown fuse is held (setSupply 'on'): its faults are then listed as they
// are. The programs of AHU-1 and AHU-2 read no binary input and do not
// change. AHU-3's reads two: with BI1 open it closes the damper and leaves
// the fan told ON, so that only the wiring can stop it.
//
// A JOB WITH A SAFETY. The safeties it judges are those of its type with a
// lead on its input by the wires alone; any other is a spare card. The host
// names what the wiring does with a judged one in alarm (safetyLines), and
// says on every step what a trip shows (tripFacts). Each line says what the
// wiring does, not what is on screen, so it holds after RESET and with power
// off. A line raised through BO2's relay may hold only with BO2 as it was
// then: the line for a fan that a trip leaves with power, raised with BO2 ON,
// is one (with BO2 OFF the 'with BO2 ON' line takes its place), and a line
// for an input that stays CLOSED can be another. An actuator
// may take its 24 VAC through the output the program switches, and so through
// the safety's contacts in the fan's circuit: that is right work. No program
// calls BO2, so a way round the safety through it is looked for with the
// panel solved once more, BO2 ON. Which steps make a proof, and when a check
// has seen enough, is the page's.
//
// All numbers in ROOM, DUCT and MIX are the model's, none is field practice.
// ──────────────────────────────────────────────────────────────────────

'use strict';

const CWProgram = (function () {
    'use strict';

    const TICK = 0.5;               // real seconds per clock tick

    // ── the room (model constants) ──────────────────────────────────
    const ROOM = {
        startF: 79.5,               // on page load, panel load and Clear
        settleF: 88,                // where it ends up with no ventilation
        outdoorF: 55,
        warmSeconds: 120,           // time constant of the warming
        coolRate: 0.03,             // per second, fan on, damper wide open
        strokePerSecond: 5,         // actuator travel, % (full stroke 20 s)
    };

    // ── the duct (model constants) ──────────────────────────────────
    const DUCT = {
        closedIn: 2.2,              // in. w.c., fan on, bypass damper closed
        bleedIn: 1.4,               // what a wide open bypass damper takes off
        lagSeconds: 2,
        rangeIn: 2.5,               // the transmitters' full scale
    };

    // ── the mixed air (model constants) ─────────────────────────────
    const MIX = {
        returnF: 72,                // fan off, or fan on and damper closed
        outdoorF: 40,               // fan on, damper wide open
        lagSeconds: 2,
    };

    // ── the programs ────────────────────────────────────────────────
    // Fixed. A block named ui1 / ao1 / bo1 IS that terminal; ui1-ok is the
    // controller's own check on UI1. The literal sits at 8-space depth and
    // in a registry so that the sweep in tests/fbe-engine.spec.js can read
    // it. Each job's x / y are for a sheet of its own. AHU-1's is SHEET, seven
    // columns, checked against measured blocks and the editor's own wire route:
    // no wire passes behind a block. Its two constants sit 12 px left of their
    // column so their wires get a lane of their own beside Room Temp's.
    const SHEET = { w: 1140, h: 400 };
    const SHEET_2 = { w: 660, h: 290 };         // four columns
    const SHEET_3 = { w: 660, h: 450 };         // four columns, five rows

    function readPrograms() {
        const CW_PROGRAMS = {
            'ahu-1': {
                blocks: [
                    { id: 'start',    type: 'const',  name: 'Start At',    x: 8,   y: 30,  params: { value: 78 } },
                    { id: 'ui1',      type: 'ai',     name: 'Room Temp',   x: 20,  y: 135, params: { value: 0 } },
                    { id: 'stop',     type: 'const',  name: 'Stop At',     x: 8,   y: 235, params: { value: 74 } },
                    { id: 'ui1-ok',   type: 'bi',     name: 'Sensor OK',   x: 20,  y: 320, params: { state: false } },
                    { id: 'warm',     type: 'gt',     name: 'Too Warm',    x: 180, y: 10,  params: {} },
                    { id: 'cool',     type: 'lt',     name: 'Cool Enough', x: 180, y: 135, params: {} },
                    { id: 'loop',     type: 'pid',    name: 'Dmpr Loop',   x: 180, y: 235, params: { kc: 20, ti: 0, td: 0, action: 'direct' } },
                    { id: 'call',     type: 'sr',     name: 'Cool Call',   x: 340, y: 120, params: {} },
                    { id: 'min',      type: 'limit',  name: 'Min Open',    x: 340, y: 235, params: { lo: 30, hi: 100 } },
                    { id: 'run',      type: 'and',    name: 'Run',         x: 500, y: 175, params: {} },
                    { id: 'fan-dly',  type: 'ton',    name: 'Fan Delay',   x: 660, y: 75,  params: { pt: 10 } },
                    { id: 'dmp-hold', type: 'tof',    name: 'Dmpr Hold',   x: 660, y: 175, params: { pt: 10 } },
                    { id: 'bo1',      type: 'bo',     name: 'Fan',         x: 820, y: 75,  params: {} },
                    { id: 'sel',      type: 'select', name: 'Dmpr Cmd',    x: 820, y: 200, params: {} },
                    { id: 'ao1',      type: 'ao',     name: 'Damper',      x: 980, y: 200, params: {} },
                ],
                wires: [
                    { from: ['ui1', 'O'],      to: ['warm', 'A'] },
                    { from: ['start', 'O'],    to: ['warm', 'B'] },
                    { from: ['ui1', 'O'],      to: ['cool', 'A'] },
                    { from: ['stop', 'O'],     to: ['cool', 'B'] },
                    { from: ['warm', 'Q'],     to: ['call', 'S'] },
                    { from: ['cool', 'Q'],     to: ['call', 'R'] },
                    { from: ['call', 'Q'],     to: ['run', 'A'] },
                    { from: ['ui1-ok', 'O'],   to: ['run', 'B'] },
                    { from: ['run', 'Q'],      to: ['fan-dly', 'IN'] },
                    { from: ['fan-dly', 'Q'],  to: ['bo1', 'IN'] },
                    { from: ['run', 'Q'],      to: ['dmp-hold', 'IN'] },
                    { from: ['dmp-hold', 'Q'], to: ['sel', 'SEL'] },
                    { from: ['stop', 'O'],     to: ['loop', 'SP'] },
                    { from: ['ui1', 'O'],      to: ['loop', 'PV'] },
                    { from: ['loop', 'OUT'],   to: ['min', 'IN'] },
                    { from: ['min', 'O'],      to: ['sel', 'IN1'] },   // IN0 unwired: 0, closed
                    { from: ['sel', 'O'],      to: ['ao1', 'IN'] },
                ],
            },
            'ahu-2': {
                blocks: [
                    { id: 'ui1-ok',  type: 'bi',     name: 'Loop OK',     x: 20,  y: 10,  params: { state: false } },
                    { id: 'open-at', type: 'const',  name: 'Open At',     x: 20,  y: 110, params: { value: 1.5 } },
                    { id: 'ui1',     type: 'ai',     name: 'Duct Press',  x: 20,  y: 200, params: { value: 0 } },
                    { id: 'fan-dly', type: 'ton',    name: 'Start Delay', x: 180, y: 10,  params: { pt: 10 } },
                    { id: 'loop',    type: 'pid',    name: 'Bypass Loop', x: 180, y: 154, params: { kc: 100, ti: 0, td: 0, action: 'direct' } },
                    { id: 'sel',     type: 'select', name: 'Dmpr Cmd',    x: 340, y: 120, params: {} },
                    { id: 'bo1',     type: 'bo',     name: 'Fan',         x: 500, y: 10,  params: {} },
                    { id: 'ao1',     type: 'ao',     name: 'Bypass Dmpr', x: 500, y: 120, params: {} },
                ],
                wires: [
                    { from: ['ui1-ok', 'O'],  to: ['fan-dly', 'IN'] },
                    { from: ['fan-dly', 'Q'], to: ['bo1', 'IN'] },
                    { from: ['fan-dly', 'Q'], to: ['sel', 'SEL'] },
                    { from: ['open-at', 'O'], to: ['loop', 'SP'] },
                    { from: ['ui1', 'O'],     to: ['loop', 'PV'] },
                    { from: ['loop', 'OUT'],  to: ['sel', 'IN1'] },   // IN0 unwired: 0, closed
                    { from: ['sel', 'O'],     to: ['ao1', 'IN'] },
                ],
            },
            'ahu-3': {
                blocks: [
                    { id: 'ui1-ok',  type: 'bi',     name: 'Sensor OK',   x: 20,  y: 10,  params: { state: false } },
                    { id: 'bi1',     type: 'bi',     name: 'Stat Normal', x: 20,  y: 100, params: { state: false } },
                    { id: 'bi2',     type: 'bi',     name: 'Fan Status',  x: 20,  y: 190, params: { state: false } },
                    { id: 'mix-sp',  type: 'const',  name: 'Mix SP',      x: 20,  y: 280, params: { value: 55 } },
                    { id: 'ui1',     type: 'ai',     name: 'Mixed Air',   x: 20,  y: 360, params: { value: 0 } },
                    { id: 'fan-dly', type: 'ton',    name: 'Start Delay', x: 180, y: 10,  params: { pt: 10 } },
                    { id: 'open-ok', type: 'and',    name: 'Open OK',     x: 180, y: 130, params: {} },
                    { id: 'loop',    type: 'pid',    name: 'OA Loop',     x: 180, y: 310, params: { kc: 5, ti: 0, td: 0, action: 'direct' } },
                    { id: 'sel',     type: 'select', name: 'Dmpr Cmd',    x: 340, y: 220, params: {} },
                    { id: 'bo1',     type: 'bo',     name: 'Fan',         x: 500, y: 10,  params: {} },
                    { id: 'ao1',     type: 'ao',     name: 'OA Damper',   x: 500, y: 220, params: {} },
                ],
                wires: [
                    { from: ['ui1-ok', 'O'],  to: ['fan-dly', 'IN'] },
                    { from: ['fan-dly', 'Q'], to: ['bo1', 'IN'] },    // BI1 does not gate the fan: see the header
                    { from: ['bi1', 'O'],     to: ['open-ok', 'A'] },
                    { from: ['bi2', 'O'],     to: ['open-ok', 'B'] },
                    { from: ['open-ok', 'Q'], to: ['sel', 'SEL'] },
                    { from: ['mix-sp', 'O'],  to: ['loop', 'SP'] },
                    { from: ['ui1', 'O'],     to: ['loop', 'PV'] },
                    { from: ['loop', 'OUT'],  to: ['sel', 'IN1'] },   // IN0 unwired: 0, closed
                    { from: ['sel', 'O'],     to: ['ao1', 'IN'] },
                ],
            },
        };
        return CW_PROGRAMS;
    }

    function deepFreeze(o) {
        Object.keys(o).forEach((k) => { if (o[k] && typeof o[k] === 'object') deepFreeze(o[k]); });
        return Object.freeze(o);
    }
    const PROGRAMS = deepFreeze(readPrograms());
    const PROGRAM = PROGRAMS['ahu-1'];

    const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

    // ── the processes ───────────────────────────────────────────────
    function makeRoom() {
        let tempF = ROOM.startF;
        return {
            reset: () => { tempF = ROOM.startF; },
            write: (d) => { if (d.type === 'therm10k') d.field.tempF = tempF; },
            step: (sec, now) => {
                const widest = Object.keys(now.positions).reduce((m, id) => Math.max(m, now.positions[id]), 0);
                const cooling = now.fanRuns ? ROOM.coolRate * widest / 100 * (tempF - ROOM.outdoorF) : 0;
                tempF += sec * ((ROOM.settleF - tempF) / ROOM.warmSeconds - cooling);
            },
            caption: () => null,
            room: () => ({ tempF: tempF }),
        };
    }
    // On AHU-2 and AHU-3 only an actuator with its Y lead on AO1 is the damper.
    const openOnAo1 = (now) => Object.keys(now.positions).reduce((m, id) =>
        ((now.result.driven[id] || {}).ao === 'ao1' ? Math.max(m, now.positions[id]) : m), 0);
    function makeDuct() {
        const reads = (d) => d.type === 'xmtr420' || d.type === 'xmtr010';
        let ductIn = 0;
        return {
            reset: () => { ductIn = 0; },
            write: (d) => { if (reads(d)) d.field.pct = clamp(ductIn / DUCT.rangeIn * 100, 0, 100); },
            step: (sec, now) => {
                const target = now.fanRuns ? DUCT.closedIn - DUCT.bleedIn * openOnAo1(now) / 100 : 0;
                ductIn += (target - ductIn) * Math.min(1, sec / DUCT.lagSeconds);
            },
            caption: (d) => (reads(d) ? 'sensing ' + ductIn.toFixed(1) + ' in. w.c.' : null),
            room: () => ({ ductIn: ductIn }),
        };
    }

    // Every dry contact on this bench is the contactor's auxiliary contact. It
    // takes the contactors' state as the host step before left it, so BI2
    // follows the fan one step late.
    function makeMix() {
        let mixF = MIX.returnF;
        let pulledIn = false;
        return {
            reset: () => { mixF = MIX.returnF; pulledIn = false; },
            write: (d) => {
                if (d.type === 'therm10k') d.field.tempF = mixF;
                else if (d.type === 'dryContact') d.field.closed = pulledIn;
            },
            step: (sec, now) => {
                pulledIn = now.fanRuns;
                const target = now.fanRuns ? MIX.returnF - (MIX.returnF - MIX.outdoorF) * openOnAo1(now) / 100 : MIX.returnF;
                mixF += (target - mixF) * Math.min(1, sec / MIX.lagSeconds);
            },
            caption: (d) => (d.type === 'dryContact' ? 'fan status: ' + (d.field.closed ? 'CLOSED' : 'OPEN') : null),
            room: () => ({ mixF: mixF }),
        };
    }

    // ── the jobs ────────────────────────────────────────────────────
    const startAt = PROGRAM.blocks.find((b) => b.id === 'start').params.value;
    const left = (b) => Math.ceil(b.params.pt - b.out.ET);
    // The current of a loop that reads. The free-bench solver gives it only as
    // the point's read-out.
    const loopMa = (res, ui) => (res.loopMa ? res.loopMa[ui] : parseFloat(res.points[ui].display));
    // The lesson part each name on a job card opens, and the lesson's own title.
    const LESSON = deepFreeze({
        thermistor: { href: '/education/controller-wiring.html#landing-thermistor', in: 'Controller Wiring' },
        loop: { href: '/education/controller-wiring.html#landing-loop-transmitter', in: 'Controller Wiring' },
        actuator: { href: '/education/controller-wiring.html#landing-actuator', in: 'Controller Wiring' },
        contactor: { href: '/education/controller-wiring.html#landing-binary-output', in: 'Controller Wiring' },
        stat: { href: '/education/coil-freeze-protection.html#freeze-stat', in: 'Coil Freeze Protection' },
        status: { href: '/education/status-and-proof.html#sap-sources', in: 'Status & Proof' },
        handStep: { href: '/education/controls-commissioning.html#ccx-interlocks', in: 'Controls Commissioning' },
    });
    const JOBS = deepFreeze({
        'ahu-1': {
            key: 'ahu-1',
            name: 'AHU-1',
            program: PROGRAMS['ahu-1'],
            sheet: SHEET,
            kit: [
                { type: 'xfmr', rail: 'bottom', at: 0 }, { type: 'therm10k', rail: 'top', at: 0.4 },
                { type: 'act010', rail: 'bottom', at: 0.6 }, { type: 'relayFan', rail: 'bottom', at: 0.2 },
            ],
            called: ['bo1'],
            keys: ['ao1', 'bo1'],
            rows: [
                { id: 'ui1', label: 'UI1', name: 'Room sensor, 10K, type R', none: 'no room sensor found here',
                    lesson: LESSON.thermistor,
                    accepts: (p) => p.state === 'ok' && /°F$/.test(p.display),
                    cure: 'r', checkIds: ['ui-open-ui1', 'ui-short-ui1'], deadLoopIds: [] },
                { id: 'ao1', label: 'AO1', name: 'Damper actuator, 0-10 V',  none: 'no actuator found here',
                    lesson: LESSON.actuator },
                { id: 'bo1', label: 'BO1', name: 'Fan contactor',            none: 'no contactor found here',
                    lesson: LESSON.contactor },
            ],
            reading: {
                block: 'ui1', ok: 'ui1-ok', toValue: (res) => parseFloat(res.points.ui1.display),
                lost: 'No room temperature on UI1.', back: 'Room temperature is back on UI1.',
            },
            process: makeRoom,
            stateLine: (block) => (!block('ui1-ok').params.state ? 'No room temperature on UI1.'
                : block('run').out.Q ? 'Calling for cooling.'
                    : block('dmp-hold').out.Q ? 'Room is cool.'
                        : 'Waiting for the room to reach ' + startAt + ' °F.'),
            fanIn: (block) => (block('run').out.Q && !block('fan-dly').out.Q ? left(block('fan-dly')) : null),
            damperIn: (block) => (!block('run').out.Q && block('dmp-hold').out.Q ? left(block('dmp-hold')) : null),
            sheetUnits: { start: 'temp', stop: 'temp', ui1: 'temp' },
            text: {
                option: 'Job: AHU-1',
                title: 'PROGRAMMED FOR: AHU-1',
                line: 'Cools an equipment room with outdoor air. The room and every number here are this simulator\'s.',
                does: [
                    'Room above 78 °F: opens the outdoor air damper.',
                    'Ten seconds later: starts the fan.',
                    'The warmer the room, the wider the damper, never under 30 % while the fan runs.',
                    'Room below 74 °F: stops the fan. Ten seconds later: closes the damper.',
                    'No reading from the room sensor: stops the fan, and ten seconds later closes the damper. ' +
                        'When the reading comes back it carries on where it was.',
                ],
                footnote: 'Outdoor air is 55 °F here. The delays are real seconds; the room is far faster than a real one. ' +
                    'Every sensor, actuator and contactor on this bench is in the same room.',
                sheetNote: 'Sensor OK is the controller\'s own check on UI1, not a terminal.',
            },
        },
        'ahu-2': {
            key: 'ahu-2',
            name: 'AHU-2',
            program: PROGRAMS['ahu-2'],
            sheet: SHEET_2,
            kit: [
                { type: 'xfmr', rail: 'bottom', at: 0 }, { type: 'xmtr420', rail: 'top', at: 0.4 },
                { type: 'act010', rail: 'bottom', at: 0.6 }, { type: 'relayFan', rail: 'bottom', at: 0.2 },
            ],
            called: ['bo1'],
            keys: ['ao1', 'bo1'],
            rows: [
                { id: 'ui1', label: 'UI1', name: 'Pressure xmtr, type mA', none: 'no 4-20 mA loop found here',
                    lesson: LESSON.loop,
                    accepts: (p) => p.state === 'ok' && / mA$/.test(p.display),
                    cure: 'ma', checkIds: ['ui-loop-ui1', 'ui-looprev-ui1', 'ui-loopshort-ui1', 'ui-loopdirect-ui1'],
                    deadLoopIds: ['loop-short', 'loop-ac'] },
                { id: 'ao1', label: 'AO1', name: 'Bypass damper, 0-10 V', none: 'no actuator found here',
                    lesson: LESSON.actuator },
                { id: 'bo1', label: 'BO1', name: 'Fan contactor',         none: 'no contactor found here',
                    lesson: LESSON.contactor },
            ],
            reading: {
                block: 'ui1', ok: 'ui1-ok', toValue: (res) => (loopMa(res, 'ui1') - 4) / 16 * DUCT.rangeIn,
                lost: 'No pressure reading on UI1.', back: 'Pressure reading is back on UI1.',
            },
            process: makeDuct,
            stateLine: (block) => (!block('ui1-ok').params.state ? 'No pressure reading on UI1.'
                : 'Duct at ' + block('ui1').params.value.toFixed(1) + ' in. w.c.'),
            fanIn: (block) => (block('ui1-ok').params.state && !block('fan-dly').out.Q ? left(block('fan-dly')) : null),
            damperIn: () => null,
            sheetUnits: { 'open-at': 'duct', ui1: 'duct' },
            text: {
                option: 'Job: AHU-2',
                title: 'PROGRAMMED FOR: AHU-2',
                line: 'Bleeds off duct pressure with a bypass damper. The duct and every number here are this simulator\'s.',
                does: [
                    'A good pressure reading for ten seconds: starts the fan.',
                    'After those ten seconds, duct above 1.5 in. w.c.: opens the bypass damper, wider the higher the pressure.',
                    'No reading from the pressure transmitter: stops the fan and closes the bypass damper. ' +
                        'When the reading comes back the ten seconds start over.',
                ],
                footnote: 'The zone dampers here are nearly shut, so the fan\'s surplus goes back to the return through ' +
                    'the bypass damper. The transmitter is a 2-wire 4-20 mA loop that reads 0 to 2.5 in. w.c. as 4 to 20 mA. ' +
                    'The fan here builds 2.2 in. w.c. against a closed bypass damper. The delay is real seconds; the duct is ' +
                    'far faster than a real one. Every pressure transmitter and contactor on this bench is on the same duct; ' +
                    'only an actuator on AO1 is the bypass damper.',
                sheetNote: 'Loop OK is this controller\'s own check on UI1, not a terminal.',
            },
        },
        'ahu-3': {
            key: 'ahu-3',
            name: 'AHU-3',
            program: PROGRAMS['ahu-3'],
            sheet: SHEET_3,
            kit: [
                { type: 'xfmr', rail: 'bottom', at: 0 }, { type: 'therm10k', rail: 'top', at: 0.4 },
                { type: 'act010', rail: 'bottom', at: 0.6 }, { type: 'relayFan', rail: 'bottom', at: 0.2 },
                { type: 'lowLimit', rail: 'top', at: 0 }, { type: 'dryContact', rail: 'top', at: 0.2 },
            ],
            called: ['bo1'],
            keys: ['ao1', 'bo1'],
            // In the order of the controller's top edge, then the outputs.
            rows: [
                { id: 'bi1', label: 'BI1', name: 'Low limit stat',          none: 'no low limit stat found here',
                    lesson: LESSON.stat,
                    block: 'bi1', wants: 'lowLimit' },
                { id: 'bi2', label: 'BI2', name: 'Fan status, dry contact', none: 'no status contact found here',
                    lesson: LESSON.status,
                    block: 'bi2', wants: 'dryContact' },
                { id: 'ui1', label: 'UI1', name: 'Mixed air, 10K, type R',  none: 'no mixed air sensor found here',
                    lesson: LESSON.thermistor,
                    accepts: (p) => p.state === 'ok' && /°F$/.test(p.display),
                    cure: 'r', checkIds: ['ui-open-ui1', 'ui-short-ui1'], deadLoopIds: [] },
                { id: 'ao1', label: 'AO1', name: 'OA damper, 0-10 V',       none: 'no actuator found here',
                    lesson: LESSON.actuator },
                { id: 'bo1', label: 'BO1', name: 'Fan contactor',           none: 'no contactor found here',
                    lesson: LESSON.contactor },
            ],
            reading: {
                block: 'ui1', ok: 'ui1-ok', toValue: (res) => parseFloat(res.points.ui1.display),
                lost: 'No mixed air temperature on UI1.', back: 'Mixed air temperature is back on UI1.',
            },
            safety: { type: 'lowLimit', input: 'bi1', status: 'bi2' },
            process: makeMix,
            // BI1, BI2 and the fan are taken from what the inputs read and
            // what was sent, not from a block; the sensor's state and value
            // are the blocks'.
            stateLine: (block, sent, points) => (!block('ui1-ok').params.state ? 'No mixed air temperature on UI1.'
                : points.bi1.display === 'OPEN' ? 'Low limit input BI1 is OPEN.'
                    : points.bi1.display !== 'CLOSED' ? 'No low limit input on BI1.'
                        : sent.bo.bo1 && points.bi2.display !== 'CLOSED' ? 'No fan status on BI2.'
                            : 'Mixed air at ' + block('ui1').params.value.toFixed(1) + ' °F.'),
            fanIn: (block) => (block('ui1-ok').params.state && !block('fan-dly').out.Q ? left(block('fan-dly')) : null),
            damperIn: () => null,
            sheetUnits: { 'mix-sp': 'temp', ui1: 'temp' },
            text: {
                option: 'Job: AHU-3',
                title: 'PROGRAMMED FOR: AHU-3',
                line: 'Fan and outdoor air damper. Low limit stat: one set of contacts in series with the fan contactor, one on BI1.',
                does: [
                    'A good mixed air reading for ten seconds: starts the fan.',
                    'Fan status closed on BI2 and the low limit stat closed on BI1: opens the outdoor air damper, ' +
                        'wider the warmer the mixed air is above 55 °F.',
                    'BI1 open, the stat in alarm: closes the damper. Some programs also stop the fan here. ' +
                        'This one leaves it told ON, so you can see the stat\'s own contacts stop it.',
                    'BI2 open with the fan told ON: closes the damper.',
                    'No reading from the mixed air sensor: stops the fan, and the damper closes when BI2 opens. ' +
                        'When the reading comes back the ten seconds start over.',
                ],
                footnote: 'The check has a step for you. Once the fan is running, press TRIP on the low limit stat: ' +
                    'the fan has to stop while the NOW line still says Fan told ON, the damper is told closed, and BI1 ' +
                    'has to read OPEN. Then press RESET. The fan has to be running first: a stat already in alarm when ' +
                    'the fan is called proves nothing. TRIP is your test. The air in this job never trips the stat. ' +
                    'On a real unit, find out why it tripped before you reset it. The low limit stat is the unit\'s ' +
                    'freeze stat. Each set of its contacts is closed while it is normal and open in alarm, and it stays ' +
                    'in alarm until RESET. A coil\'s heating valve would open on the same trip; there is none on this ' +
                    'bench. The dry contact is the contactor\'s auxiliary contact here: it closes when a contactor on ' +
                    'this bench pulls in, so it proves the contactor and nothing past it. A safety\'s TRIP and RESET ' +
                    'keys work with power on. Outdoor air is 40 °F and return air 72 °F here; the air and every number ' +
                    'are this simulator\'s. The delay is real seconds; the air is far faster than real air. Every ' +
                    'contactor here is the fan\'s, and only an actuator on AO1 is the outdoor air damper. A real freeze ' +
                    'stat\'s safety circuit runs through the starter or the drive, and it is proven on the equipment, not here.',
                sheetNote: 'Sensor OK is the controller\'s own check on UI1, not a terminal. ' +
                    'Stat Normal and Fan Status are true while BI1 and BI2 read CLOSED.',
                links: [
                    { part: 'line', words: 'in series with the fan contactor', lesson: LESSON.stat },
                    { part: 'footnote', words: 'The check has a step for you', lesson: LESSON.handStep },
                ],
            },
        },
    });

    // ── units ───────────────────────────────────────────────────────
    // A temperature goes to one decimal from the tenth that is shown, and a duct
    // pressure to 25 Pa for each tenth of an inch. The dot of 'w.c.' may be the
    // sentence's own as well: then it stays.
    function metric(text, toC) {
        const s = String(text);
        const sentence = /^[A-Z]/.test(s);
        return s
            .replace(/(-?\d+(?:\.\d+)?)(\s?)°F/g, (m, n, gap) => {
                const c = Math.round(toC(parseFloat(n)) * 10) / 10;
                return (c === 0 ? 0 : c).toFixed(1) + gap + '°C';      // never '-0.0'
            })
            .replace(/(\d+(?:\.\d+)?) in\. w\.c\./g, (m, n, at, whole) => {
                const rest = whole.slice(at + m.length);
                const closes = rest === '' ? sentence : /^\s+[A-Z]/.test(rest);
                return Math.round(parseFloat(n) * 10) * 25 + ' Pa' + (closes ? '.' : '');
            });
    }

    // ── words ───────────────────────────────────────────────────────
    const CHECK = 'check wiring: see Faults below';
    const NOTHING = 'nothing landed';
    const FAN_FED = 'Fan: a fan contactor is running with BO1 and BO2 both OFF. ' +
        'It is fed from somewhere other than an output.';
    const FAN_FED_ALWAYS = 'Fan: a fan contactor runs even with BO1 and BO2 both OFF. ' +
        'Neither output is switching it.';
    // How a set of contacts is jumped out, by the solver's word for it.
    const JUMPED = {
        wire: (s) => 'a wire joins terminal ' + s.label.split('-').join(' to terminal ') + '. Take that wire off.',
        same: (s) => 'both of its leads are landed on ' + s.jumped.at + '. A set goes between two points, one lead on each.',
        joined: (s) => s.jumped.a + ' and ' + s.jumped.b + ' are joined by wire around the set.',
    };
    // The solver's faults for a controller with no supply.
    const SUPPLY_IDS = ['open-common', 'no-hot', 'no-power'];
    const TYPE_KEY = { r: 'R', v: 'V', ma: 'mA' };      // as the input type list prints them
    const onOff = (v) => (v ? 'ON' : 'OFF');
    const closedOr = (n) => (n === 0 ? 'closed' : n + ' %');

    function create(deps) {
        const FBE = deps.FBE;
        const Wiring = deps.Wiring;
        const JOB = JOBS[deps.job || 'ahu-1'];
        if (!JOB) throw new Error('no such job: ' + deps.job);
        const process = JOB.process();
        const INPUT = JOB.rows.find((r) => r.accepts);
        const READING = JOB.reading;
        const SAFETY = JOB.safety || null;
        const BI_ROWS = JOB.rows.filter((r) => r.block);

        let panel, uiMode, graph, phase, prog, hand, sent, positions, result, events;
        let edited = null;          // the output whose control was just touched
        let sensorLost = false;     // the input went bad while this program ran
        let supply = 'wired';       // 'wired' | 'off' | 'on': see setSupply()
        let held = null;            // the blown result, kept while supply is 'on'

        // A free bench is not on its job (setSupply), so no rule of a job holds.
        const onJob = () => supply !== 'wired';
        const withSafety = () => !!SAFETY && onJob();

        // The panel as the solver sees it: no transformer while power is off.
        const seen = () => (supply !== 'off' ? panel
            : { devices: panel.devices.filter((d) => d.type !== 'xfmr'), wires: panel.wires });

        const say = (kind, text) => events.push({ kind: kind, text: text });
        const block = (id) => graph.blocks.find((b) => b.id === id);
        const getGraph = () => graph;

        // ── commands ────────────────────────────────────────────────
        const wanted = () => ({
            ao: { ao1: hand.ao1 === null ? prog.ao1 : hand.ao1, ao2: hand.ao2 },
            bo: { bo1: hand.bo1 === null ? prog.bo1 : hand.bo1, bo2: hand.bo2 },
        });
        const noHands = () => ({ ao1: null, bo1: null, ao2: 0, bo2: false });
        const allOff = () => ({ ao: { ao1: 0, ao2: 0 }, bo: { bo1: false, bo2: false } });

        // What the solver is told beside the commands. On a free bench: nothing.
        // On a job: that the panel is wired to a drawing, and which outputs the
        // program switches (a short or a feed behind one of those is left for
        // the program's call to show). On a job with a safety a binary input's
        // return has to reach the controller's own common, since another
        // transformer's proves nothing there, and the switched output may feed
        // an actuator too.
        const asks = (modes, bo) => ({
            uiMode: modes || uiMode, ao: sent.ao, bo: bo || sent.bo,
            called: onJob() ? JOB.called : [], drawing: onJob(), ownCommon: withSafety(), loadsOnBo: withSafety(),
        });
        const evaluate = (modes) => Wiring.evaluate(seen(), asks(modes));

        // Send a set of commands; solve again only if one of them moved.
        function send(next) {
            const moved = next.ao.ao1 !== sent.ao.ao1 || next.ao.ao2 !== sent.ao.ao2 ||
                next.bo.bo1 !== sent.bo.bo1 || next.bo.bo2 !== sent.bo.bo2;
            sent = next;
            if (moved) result = evaluate();
        }

        // ── safeties ────────────────────────────────────────────────
        const inAlarm = (d) => !!(Wiring.DEVICES[d.type] || {}).safety && !!d.field && d.field.alarm === true;
        // Which safety, its state, and what each set of contacts is doing.
        function safetyLine(d) {
            const sets = Wiring.contactSets(d).map((s) =>
                'contacts ' + s.label + ' ' + (s.closed ? 'closed' : 'open'));
            return Wiring.DEVICES[d.type].label + (inAlarm(d) ? ' in alarm: ' : ' normal: ') +
                sets.join(', ') + '.';
        }
        // Null when no safety is in alarm, or while a blown fuse is held (a
        // short is then listed whatever a safety does). While an alarm
        // stands the host solves the panel again with every open safety
        // contact set closed, except a set that would short a transformer
        // (calmResult). A fault that is only in the real result is the
        // alarm's doing and is left out; a point fault that is only in the
        // comparison is still listed while the controller is live, unless
        // that point now reads right.
        // On a job with a safety, a set that would short only because BO1 is
        // ON is compared with BO1 OFF: left open, it would have the comparison
        // blame the wiring for power the alarm took away.
        function calmResult() {
            if (held || !panel.devices.some(inAlarm)) return null;
            const solve = (wires, bo) => Wiring.evaluate({ devices: seen().devices, wires: wires }, asks(null, bo));
            let wires = panel.wires;
            let calm = solve(wires);
            panel.devices.filter(inAlarm).forEach((d) => Wiring.contactSets(d).forEach((s) => {
                const next = wires.concat([{ a: [d.id, s.a], b: [d.id, s.b] }]);
                let res = solve(next);
                if (res.power.shorted && !calm.power.shorted) {
                    if (withSafety()) res = solve(next, { bo1: false, bo2: sent.bo.bo2 });
                    if (res.power.shorted) return;
                }
                wires = next;
                calm = res;
            }));
            return calm;
        }
        function wiringFaults(calm) {
            if (!calm) return result.faults;
            const has = (list, f) => list.some((x) => x.id === f.id);
            return result.faults.filter((f) => has(calm.faults, f)).concat(phase !== 'live' ? []
                : calm.faults.filter((f) => f.severity !== 'short' && !has(result.faults, f) &&
                    (result.points[f.term] || {}).state !== 'ok'));
        }
        // On a job, a wrong-type line that asks for a type the job's card does
        // not ask for would argue with the card. The job's own line, that the
        // device it needs is not there, says it.
        const arguesWithCard = (f) => onJob() && f.id === 'ui-mode-' + INPUT.id && f.want !== INPUT.cure;

        function dropProgram() { graph = null; }
        function zeroProgram() { graph = null; prog = { ao1: 0, bo1: false }; }

        // ── the one host step ───────────────────────────────────────
        function step(dt) {
            const sec = isFinite(dt) && dt > 0 ? dt : 0;

            panel.devices.forEach(process.write);
            // A held fuse is not worked out again: no contact, no safety and
            // no HAND value mends it. setSupply() or load() lets it go.
            if (held) {
                result = held;
                edited = null;
                moveProcess(sec);
                return snapshot();
            }
            result = evaluate();

            // Blown: the program is gone. With supply 'on' the result itself
            // is held (above). With 'wired' the command the program last gave
            // an AUTO output is HELD. The solver works the fuse out afresh from
            // wiring and commands every time, so letting go of the command
            // would mend the fuse and the program would blow it again, for
            // ever. There a HAND value always gets through and may clear it.
            if (result.power.blownFuse) {
                if (phase !== 'blown') say('blown', 'Fuse blown. The program has stopped.');
                phase = 'blown';
                dropProgram();
                if (supply === 'on') held = result;
                else {
                    send(wanted());
                    if (!result.power.blownFuse) sayCleared(edited);
                }
            } else if (phase === 'blown') {
                sayCleared(null);
            }

            if (!result.power.blownFuse) {
                // Whatever was held is no longer needed.
                if (phase === 'blown') zeroProgram();
                if (!result.power.powered) {
                    // A dead controller drives nothing, HAND included: this
                    // HAND is a command inside it, not a switch on the door.
                    if (phase !== 'dead') say('dead', 'No power. The program is not running.');
                    phase = 'dead';
                    zeroProgram();
                    send(allOff());
                } else {
                    runProgram(sec);
                }
            }
            edited = null;

            moveProcess(sec);
            return snapshot();
        }

        function runProgram(sec) {
            if (!graph) {
                zeroProgram();
                graph = FBE.makeGraph(JOB.program);
                sensorLost = false;
                say('start', 'The program is starting.');
            }
            phase = 'live';

            // Bind the input. A failed one feeds the program no number: the
            // block keeps its last good one and the "OK" block goes false.
            const was = block(READING.ok).params.state;
            const ok = reads(result);
            if (ok) block(READING.block).params.value = READING.toValue(result);
            block(READING.ok).params.state = ok;
            if (was && !ok) {
                sensorLost = true;
                say('sensor-lost', READING.lost);
            } else if (ok && sensorLost) {
                sensorLost = false;
                say('sensor-back', READING.back);
            }

            // A binary input the program reads is true while it reads CLOSED.
            BI_ROWS.forEach((r) => { block(r.block).params.state = readsAs(result, r.id, 'CLOSED'); });

            FBE.tick(graph, sec);
            prog = {
                ao1: Math.round(block('ao1').in.IN),
                bo1: block('bo1').in.IN === true,
            };
            send(wanted());
            if (result.power.blownFuse) {
                phase = 'blown';
                dropProgram();
                say('blown', 'Fuse blown. The program has stopped.');
                if (supply === 'on') held = result;
            }
        }

        // Does the job's input give a reading the program can use?
        const reads = (res) => INPUT.accepts(res.points[INPUT.id]);
        const readsAs = (res, id, word) => res.points[id].state === 'ok' && res.points[id].display === word;

        function sayCleared(out) {
            if (!out) { say('cleared', 'Fuse cleared.'); return; }
            const v = hand[out];
            const label = out.toUpperCase();
            if (v === null) say('cleared', 'Fuse cleared: ' + label + ' is back in AUTO.');
            else {
                say('cleared', 'Fuse cleared: ' + label + ' is now ' +
                    (typeof v === 'boolean' ? onOff(v) : v + ' %') + (hasKey(out) ? ' in HAND.' : '.'));
            }
        }

        // ── the process ─────────────────────────────────────────────
        // It never looks at the program, only at what the nets really
        // drive: the solver's `driven` map.
        const drive = (d) => result.driven[d.id] || {};     // {} until a new device's first step
        function signalAt(d) {
            const q = drive(d);
            return phase === 'live' && q.powered && q.ao && q.refOk ? sent.ao[q.ao] : 0;
        }
        const anyFan = (res) => panel.devices.some((d) => d.type === 'relayFan' && (res.driven[d.id] || {}).energized === true);
        const fanRuns = () => anyFan(result);
        function widest() {
            return Object.keys(positions).reduce((m, id) => Math.max(m, positions[id]), 0);
        }

        function moveProcess(sec) {
            const next = {};
            const reach = ROOM.strokePerSecond * sec;
            panel.devices.forEach((d) => {
                if (d.type !== 'act010') return;
                const at = positions[d.id] || 0;
                next[d.id] = at + clamp(signalAt(d) - at, -reach, reach);
            });
            positions = next;
            if (supply !== 'off') process.step(sec, { fanRuns: fanRuns(), result: result, positions: positions });
        }

        // ── what the page paints ────────────────────────────────────
        function output(id) {
            const isAo = id === 'ao1' || id === 'ao2';
            const off = isAo ? 0 : false;
            const inAuto = hand[id] === null;
            return {
                mode: hasKey(id) ? (inAuto ? 'AUTO' : 'HAND') : null,
                painted: inAuto ? (phase === 'live' ? prog[id] : off) : hand[id],
                sent: isAo ? sent.ao[id] : sent.bo[id],
                program: graph && hasKey(id) ? prog[id] : null,
            };
        }

        function stateLine() {
            if (phase === 'blown') return 'Fuse blown. The program has stopped.';
            if (phase === 'dead') return 'No power. The program is not running.';
            return JOB.stateLine(block, sent, result.points);
        }

        // Lines 2 and 3 say what was SENT, never what a block holds.
        function nowLines() {
            const lines = [stateLine()];
            if (phase !== 'live') return lines;
            const until = (word, seconds) => (seconds === null ? '' : ' ' + word + ' in ' + seconds + ' s.');

            const fan = 'told ' + onOff(sent.bo.bo1) + '.';
            if (hand.bo1 !== null) lines.push('BO1 in HAND: fan ' + fan);
            else lines.push('Fan ' + fan + until('Starts', JOB.fanIn(block)));

            const dmp = 'told ' + closedOr(sent.ao.ao1) + '.';
            if (hand.ao1 !== null) lines.push('AO1 in HAND: damper ' + dmp);
            else lines.push('Damper ' + dmp + until('Closes', JOB.damperIn(block)));
            return lines;
        }

        function rowStatus(row, calm) {
            if (phase === 'blown') return 'fuse blown';
            if (phase === 'dead') return 'no power';
            const here = (end) => end[0] === 'ctlr' && end[1] === row.id;
            if (!panel.wires.some((w) => here(w.a) || here(w.b))) return NOTHING;
            const s = statusFrom(row, result);
            // Trouble that is not in the comparison (calmResult) is the alarm's.
            if (calm && (s === CHECK || s === row.none) && statusFrom(row, calm) !== s) return 'safety in alarm';
            return s;
        }

        function statusFrom(row, res) {
            const p = res.points[row.id];
            if (row === INPUT) {
                if (reads(res)) return p.display;
                // A tie, a wrong lead or a second device is the trouble here,
                // whatever the point shows.
                if (p.crossed) return CHECK;
                const has = (id) => res.faults.some((f) => f.id === id);
                // The solver raises the same wrong-type fault for a device
                // the job has no use for: ask it whether the job's type cures it.
                if (has('ui-mode-' + row.id) && reads(evaluate(Object.assign({}, uiMode, { [row.id]: row.cure })))) {
                    return 'wrong input type: set it to ' + TYPE_KEY[row.cure];
                }
                const deadLoop = p.state === 'fault' && (p.display === '0.0 mA' || p.display === 'FAULT');
                return row.checkIds.some(has) || (deadLoop && row.deadLoopIds.some(has)) ? CHECK : row.none;
            }
            if (p.state === 'idle') return row.none;
            // On a job the input has a device of its own. Which devices are on it
            // is the wires' to say, so it is read from the real result: the
            // comparison adds wires of its own.
            if (onJob() && row.wants && p.state === 'ok' && !landedOn(row.id, row.wants).length) return row.none;
            return p.state === 'ok' ? 'landed' : CHECK;
        }

        // 23 characters at most: the page gives each one line, the
        // card's width less its left padding. An actuator still on its way
        // shut says where it is; why it is shut comes once it is. One whose
        // 24 VAC a safety in alarm has cut says only that, at once, and not
        // which way it fails.
        function captions(calm) {
            const out = {};
            panel.devices.forEach((d) => {
                const says = process.caption(d);
                if (says) out[d.id] = says;
                else if (d.type === 'therm10k') out[d.id] = 'sensing ' + d.field.tempF.toFixed(1) + '°F';
                else if (d.type === 'relayFan') {
                    out[d.id] = drive(d).energized ? 'fan RUNNING' : 'fan stopped';
                } else if (d.type === 'act010') {
                    const q = drive(d);
                    const at = Math.round(positions[d.id] || 0);
                    const cut = !!calm && !q.powered && (calm.driven[d.id] || {}).powered === true;
                    out[d.id] = cut ? 'no power: fail position'
                        : at > 0 ? 'damper ' + at + '% open'
                            : !q.powered ? 'no 24 VAC: closed'
                                : phase !== 'live' || !q.ao ? 'no signal: closed'
                                    : !q.refOk ? 'no signal COM: closed' : 'damper closed';
                }
            });
            return out;
        }

        // Beside the solver's faults: a point the program uses with nothing
        // found on it, and a fan that runs while both outputs are OFF. On a job
        // with a safety that fan is looked for on every live step, whatever the
        // outputs are doing: a stat in alarm hides it, and by the time the stat
        // is reset the program may have called the fan.
        function jobLines(rows) {
            if (phase !== 'live') return [];
            const lines = rows
                .filter((r, i) => r.status === NOTHING || r.status === JOB.rows[i].none)
                .map((r) => ({ id: 'missing-' + r.id, severity: 'fault', text: r.label + ': ' + r.status + '.' }));
            if (fanRuns() && !sent.bo.bo1 && !sent.bo.bo2) lines.push({ id: 'fan-fed', severity: 'fault', text: onJob() ? FAN_FED_ALWAYS : FAN_FED });
            else if (withSafety()) lines.push(...fedLines());
            return lines;
        }

        // A contactor that is energized with both binary outputs off is one no
        // output switches. Solved apart from the live result, so the line does
        // not come and go as the program starts and stops its own fan. It is
        // worked out on the panel as it stands: a safety in alarm that stops
        // the fan takes the line away until it is reset.
        function fedLines() {
            if (supply === 'off' || result.power.blownFuse) return [];
            const off = Wiring.evaluate(seen(), asks(null, { bo1: false, bo2: false }));
            if (off.power.blownFuse) return [];
            return panel.devices.some((d) => d.type === 'relayFan' && off.driven[d.id].energized)
                ? [{ id: 'fan-fed', severity: 'fault', text: FAN_FED_ALWAYS }] : [];
        }

        // ── a job with a safety in its check ────────────────────────
        // The devices of one type with a lead on a binary input, by the wires.
        function landedOn(input, type) {
            const on = ((result.contacts || {})[input] || []).map((c) => c.device);
            return panel.devices.filter((d) => d.type === type && on.indexOf(d.id) !== -1);
        }
        const judged = () => landedOn(SAFETY.input, SAFETY.type);
        const safetyOff = () => !withSafety() || supply === 'off' || phase === 'blown';

        // The facts of this step, for the page to make its proof from. `calm`
        // is the same panel under the same commands with the open sets closed,
        // so what differs is the alarm's doing. A set that would short only
        // because BO1 is ON is compared with BO1 OFF, and one that would short
        // anyway stays open (calmResult).
        //   stats   the ids of the judged safeties
        //   alarms  how many safeties are in alarm, of any type
        //   id      the judged one in alarm, when it is the only alarm
        //   other   when the only alarm is not a judged one: 'stat' if it is of
        //           the job's type, else 'safety'
        //   stops   BO1 is ON, no contactor has power, and one would have
        //   seen    the safety's input reads OPEN, and would read CLOSED
        //           Both are false unless the judged safety is the only alarm
        //           and the program runs.
        //   shut    the program tells the damper closed, or AO1 is in HAND
        function tripFacts(calm) {
            if (safetyOff()) return null;
            const stats = judged();
            const alarms = panel.devices.filter(inAlarm);
            const only = alarms.length === 1 ? alarms[0] : null;
            const mine = !!only && stats.indexOf(only) !== -1;
            const live = phase === 'live';
            return {
                stats: stats.map((d) => d.id),
                alarms: alarms.length,
                id: mine ? only.id : null,
                other: !only || mine ? null : only.type === SAFETY.type ? 'stat' : 'safety',
                stops: live && mine && sent.bo.bo1 && !fanRuns() && anyFan(calm),
                seen: live && mine && readsAs(result, SAFETY.input, 'OPEN') && readsAs(calm, SAFETY.input, 'CLOSED'),
                shut: hand.ao1 !== null || prog.ao1 === 0,
            };
        }

        // The job's binary inputs whose return goes through an output's relay.
        // While the relay is open the solver says such an input can never make,
        // and the line would stand after the output closed it: safetyLines()
        // says instead what opens the input.
        function relayReturns() {
            if (safetyOff() || phase !== 'live') return [];
            const stuckIn = (res, input) => res.faults.some((f) => f.id === 'bi-open-' + input);
            const makesWith = (input, bo) => {
                const res = Wiring.evaluate(seen(), asks(null, bo));
                return res.power.powered && !stuckIn(res, input);
            };
            return [[SAFETY.input, SAFETY.type], [SAFETY.status, 'dryContact']]
                .filter(([input, type]) => stuckIn(result, input) && landedOn(input, type).length &&
                    (makesWith(input, { bo1: true, bo2: false }) || makesWith(input, { bo1: false, bo2: true })))
                .map(([input]) => input);
        }

        // What the wiring does with a judged safety, and with the fan status
        // contact. A page may keep a line after RESET and after Kill power,
        // so each says what the wiring does, never what is on screen. A line
        // raised through BO2's relay may hold only with BO2 as it was then:
        // stat-nostop raised with BO2 ON is one, and a bi-stuck line can be
        // another.
        function safetyLines(calm, relayed) {
            if (safetyOff()) return [];
            const lines = [];
            const add = (id, text) => lines.push({ id: id, severity: 'fault', text: text });
            const STAT = Wiring.DEVICES[SAFETY.type].label + ': ';
            const IN = SAFETY.input.toUpperCase();
            const ST = SAFETY.status.toUpperCase();
            const stats = judged();
            const alarms = panel.devices.filter(inAlarm);
            const tripped = stats.filter(inAlarm);
            const alone = tripped.length === 1 && alarms.length === 1;

            stats.forEach((d) => result.sets[d.id].filter((s) => s.jumped).forEach((s) =>
                add('stat-jumped-' + d.id + '-' + s.label, STAT + 'contacts ' + s.label + ' are jumped out — ' + JUMPED[s.jumped.how](s))));

            // BO2 is the visitor's own key, so a way round the stat through it
            // shows only with it ON: solved once more that way.
            if (tripped.length && fanRuns()) {
                add('stat-nostop', STAT + 'a trip leaves a fan contactor with power. ' +
                    'Land one of its sets in series with that coil, with nothing wired across it.');
            } else if (tripped.length && anyFan(Wiring.evaluate(seen(), asks(null, { bo1: sent.bo.bo1, bo2: true })))) {
                add('stat-nostop-bo2', STAT + 'with BO2 ON, a trip leaves a fan contactor with power. ' +
                    'Land one of its sets in series with that coil, with nothing wired across it.');
            }

            // It took the controller's power with it, or the controller had none
            // to take: then the supply's own fault, which the alarm had hidden.
            if (alone && phase === 'dead') {
                if (calm.power.powered) {
                    add('stat-dark', STAT + 'its alarm takes power off the controller, so nothing reads the trip on ' + IN +
                        '. Feed the controller ahead of the stat.');
                } else {
                    calm.faults.filter((f) => SUPPLY_IDS.indexOf(f.id) !== -1 && !result.faults.some((x) => x.id === f.id))
                        .forEach((f) => lines.push({ id: f.id, severity: f.severity, text: f.text }));
                }
            }
            if (phase !== 'live') return lines;

            if (alone && !reads(result) && reads(calm)) {
                add('stat-reading-' + INPUT.id, STAT + 'its alarm takes the reading off ' + INPUT.label +
                    ' — its contacts belong in the fan\'s circuit and on ' + IN + ', not in the sensor\'s.');
            }

            // Each input has to follow its own device's contacts and nothing else.
            if (tripped.length && readsAs(result, SAFETY.input, 'CLOSED')) {
                add('bi-stuck-' + SAFETY.input, IN + ': stays CLOSED when the low limit stat landed on it trips — ' +
                    'a path to COM goes around that stat\'s contacts.');
            }
            const viaRelay = (input) => relayed.indexOf(input) !== -1;
            if (viaRelay(SAFETY.input) || (stats.length && !alarms.length && readsAs(result, SAFETY.input, 'OPEN'))) {
                add('bi-held-' + SAFETY.input, IN + ': can read OPEN with its low limit stat normal — ' +
                    'something else in its path to COM opens it.');
            }
            const made = landedOn(SAFETY.status, 'dryContact').map((d) => d.field.closed);
            if (made.length && !made.some(Boolean) && readsAs(result, SAFETY.status, 'CLOSED')) {
                add('bi-stuck-' + SAFETY.status, ST + ': stays CLOSED when the fan status contact opens — ' +
                    'a path to COM goes around that contact.');
            }
            // The status contact opens one step after its contactor drops, so on
            // a right bench this input still reads CLOSED as the stat trips.
            if (viaRelay(SAFETY.status) ||
                (made.length && made.every(Boolean) && (!alarms.length || alone) && readsAs(result, SAFETY.status, 'OPEN'))) {
                add('bi-held-' + SAFETY.status, ST + ': can read OPEN with the fan status contact closed — ' +
                    'something else in its path to COM opens it.');
            }
            return lines;
        }

        // An actuator whose 24 VAC comes through an output's relay has none
        // while that output is OFF. Which no-power lines are of that kind, and
        // through which output: { 'ao-unpwr-ao1': 'bo1' }. On a job only, and
        // worked out with every safety normal: power that an alarm took away
        // is the alarm's doing (calmResult) and is not counted here.
        function relayFeeds(calm) {
            const out = {};
            if (!onJob() || phase !== 'live') return out;
            const dark = (res) => res.faults.filter((f) => /^ao-unpwr-/.test(f.id)).map((f) => f.id);
            const still = dark(calm || result);
            const now = dark(result).filter((id) => still.indexOf(id) !== -1);
            if (!now.length) return out;
            const devices = seen().devices.map((d) => (inAlarm(d) ? Object.assign({}, d, { field: { alarm: false } }) : d));
            ['bo1', 'bo2'].filter((b) => !sent.bo[b]).forEach((b) => {
                const on = Wiring.evaluate({ devices: devices, wires: panel.wires }, asks(null, Object.assign({}, sent.bo, { [b]: true })));
                if (!on.power.powered) return;
                const lit = dark(on);
                now.forEach((id) => { if (!out[id] && lit.indexOf(id) === -1) out[id] = b; });
            });
            return out;
        }

        function snapshot() {
            const now = nowLines();
            const calm = calmResult();
            const relayed = relayReturns();
            // On a job with a safety, an actuator fed through the output the
            // program switches is right work: its no-power line is not listed,
            // and its row says what it waits for. Anywhere else on a job the line
            // stays, in words that hold whatever that output is doing.
            const feeds = relayFeeds(calm);
            const waits = (id) => !!SAFETY && JOB.called.indexOf(feeds[id]) !== -1;
            const rows = JOB.rows.map((r) => ({ id: r.id, label: r.label, name: r.name, status: waits('ao-unpwr-' + r.id) ? 'no 24 VAC while ' + feeds['ao-unpwr-' + r.id].toUpperCase() + ' is OFF' : rowStatus(r, calm), lesson: r.lesson || null }));
            const snap = {
                job: JOB.key,
                phase: phase,
                result: result,
                alarms: panel.devices.filter(inAlarm).map((d) => ({ id: d.id, text: safetyLine(d) })),
                faults: wiringFaults(calm).filter((f) => !arguesWithCard(f) &&
                    !relayed.some((input) => f.id === 'bi-open-' + input) && !waits(f.id))
                    .map((f) => (!feeds[f.id] ? f : Object.assign({}, f, { text: f.term.toUpperCase() +
                        ': the actuator has no 24 VAC supply of its own — its power runs through ' +
                        feeds[f.id].toUpperCase() + '\'s relay.' }))),
                supply: supply,
                jobLines: jobLines(rows).concat(safetyLines(calm, relayed)),
                trip: tripFacts(calm),
                fedLines: fedLines(),
                power: {
                    powered: result.power.powered,
                    vaUsed: result.power.vaUsed,
                    vaBudget: result.power.vaBudget,
                },
                fuse: {
                    blown: result.power.blownFuse,
                    text: result.power.blownFuse ? 'FUSE BLOWN' : 'FUSE OK',
                },
                uiMode: Object.assign({}, uiMode),
                outputs: { ao1: output('ao1'), ao2: output('ao2'), bo1: output('bo1'), bo2: output('bo2') },
                now: now,
                rows: rows,
                // Every point the program uses is landed: the input by its reading.
                jobLanded: rows.every((r) => (r.id === INPUT.id ? reads(result) : r.status === 'landed')),
                captions: captions(calm),
                bar: phase === 'live' ? now[0]
                    : 'Program stopped: ' + (phase === 'blown' ? 'fuse blown' : 'no power'),
                room: Object.assign(process.room(), {
                    damper: widest(), fan: fanRuns(),
                    positions: Object.assign({}, positions),
                }),
                program: JOB.program,
                getGraph: getGraph,
            };
            if (!onJob()) {
                delete snap.job;
                delete snap.trip;
            }
            return snap;
        }

        // ── controls ────────────────────────────────────────────────
        function hasKey(out) { return JOB.keys.indexOf(out) !== -1; }
        function mustBe(out, list) {
            if (list.indexOf(out) === -1) throw new Error('no such output here: ' + out);
        }

        function setHand(out, value) {
            mustBe(out, ['ao1', 'ao2', 'bo1', 'bo2']);
            if (held) return snapshot();
            const wasAuto = hand[out] === null;
            const isBo = out === 'bo1' || out === 'bo2';
            hand[out] = isBo ? value === true
                : isFinite(value) ? clamp(Math.round(value), 0, 100) : 0;
            if (hasKey(out) && (wasAuto || isBo)) {
                say('hand', out.toUpperCase() + ' in HAND, ' +
                    (isBo ? onOff(hand[out]) : hand[out] + ' %') + '.');
            }
            edited = out;
            return step(0);
        }

        function press(out) {
            mustBe(out, ['bo1', 'bo2']);
            return setHand(out, !output(out).painted);
        }

        function toAuto(out) {
            mustBe(out, JOB.keys);
            if (held) return snapshot();
            if (hand[out] !== null) {
                hand[out] = null;
                say('auto', out.toUpperCase() + ' back to AUTO.');
            }
            edited = out;
            return step(0);
        }

        function toggleMode(out) {
            mustBe(out, JOB.keys);
            return hand[out] === null ? setHand(out, output(out).painted) : toAuto(out);
        }

        // No step and no event in here: the page follows it with step(0) or
        // load(), and that step finds the power gone or back.
        function setSupply(mode) {
            if (['wired', 'off', 'on'].indexOf(mode) === -1) throw new Error('no such supply: ' + mode);
            if (mode === supply) return;
            supply = mode;
            held = null;
            if (mode === 'off') {
                hand = noHands();
                process.reset();
            }
        }

        function setUiMode(ui, mode) {
            uiMode[ui] = mode;
            return step(0);
        }

        function load(nextPanel, modes) {
            panel = nextPanel;
            uiMode = Object.assign({ ui1: 'r', ui2: 'r', ui3: 'r', ui4: 'r' }, modes);
            graph = null;
            phase = 'dead';
            prog = { ao1: 0, bo1: false };
            hand = noHands();
            held = null;
            sent = allOff();
            process.reset();
            positions = {};
            events = [];
            edited = null;
            return step(0);
        }

        function reset() { return load({ devices: [], wires: [] }); }

        function takeEvents() {
            const out = events;
            events = [];
            return out;
        }

        reset();

        return {
            load: load,
            reset: reset,
            step: step,
            setSupply: setSupply,
            setUiMode: setUiMode,
            setHand: setHand,
            press: press,
            toAuto: toAuto,
            toggleMode: toggleMode,
            snapshot: snapshot,
            takeEvents: takeEvents,
            panel: () => panel,
            safetyLine: safetyLine,
            job: JOB,
            program: JOB.program,
            getGraph: getGraph,
        };
    }

    return { create: create, metric: metric, JOBS: JOBS, PROGRAM: PROGRAM, SHEET: SHEET, ROOM: ROOM, TICK: TICK };
})();

if (typeof window !== 'undefined') window.CWProgram = CWProgram;
