// Engine-direct tests for /scripts/network-isolation-engine.js — the rules
// of the find-the-fault game on the page
// /simulators/find-a-fault.html. Lives under tests/*.spec.js so
// the same `npm test` (Playwright) runner picks it up: Playwright workers
// are Node processes, and the `page` fixture is simply unused here. Same vm
// loader as bus-isolation-engine.spec.js: the engine ends in
// `const NetworkIsolation = (function () { … })();` plus a window guard,
// so a trailing `; NetworkIsolation;` makes runInNewContext hand it back.
//
// The manifest sweeps load the page but do not play it, and every
// sentence the game prints is instructional prose. This file is where
// the rules and the words are held to a copy written out here, apart
// from the engine.
//
// THE NUMBERS. Tests are numbered in the order the engine was built, so
// each build step added its own in order. The pinned figures (34 and 147
// deals, the opening shifts, the repair-loop counts, the reach seeds, the
// largest step, and the totals for the three scripted players) are
// written out here as literals, and the engine is held to them. Level 3
// had 109 deals before the quiet comm card (the 'card' kind) joined it,
// then 144, and 147 once the failed port on the router (the 'port' kind,
// one a trunk) joined it. Every figure that counts Level 3's deals is
// written as the old figure plus the 35 card deals and the 3 port deals,
// or is pinned on the 109 alone, so a reader can see what each added.
// The rooms were renumbered odd and even the same day with the wire left
// where it was, and test 26 pins each wire's places so the two can never
// be confused again.
// Where a test re-derives something, it does so from the rules written
// out here. These oracles lean on an engine helper that another test
// pins on its own: specPar, and test 20's bound on a troublemaker call,
// call NI.splitsFor (pinned in test 6; test 20 also pins the bound's
// largest values as the literals 4, 5 and 3); the split model builds its
// sets with specSetText, written out here (test 7 holds NI.listText to
// it, and the literal split sentences in tests 16 and 19 hold both); and
// test 10 re-derives the raw draws
// with NI.rng (pinned in test 6) and reads the rooms its comments name
// off NI.routeAt (pinned in test 3). Test 19's scripted player with
// mistakes also draws its choices from NI.rng, as a source of choices
// and not as an oracle.
//
// check(cond, message) is expect()'s cheap cousin for sweeps: it counts
// checks and collects failures, and every sweep ends on real expect()s
// against the failure list and the counters, which is what proves the
// loop ran at all. Playwright's expect() records every call as a test
// step, which is ruinous in a sweep (bus-isolation-engine.spec.js has the
// measurement).

const fs   = require('node:fs');
const path = require('node:path');
const vm   = require('node:vm');
const { test, expect } = require('@playwright/test');

const ENGINE = path.join(__dirname, '..', 'html', 'scripts', 'network-isolation-engine.js');
const src = fs.readFileSync(ENGINE, 'utf8');
const NI = vm.runInNewContext(src + '\n; NetworkIsolation;', {});

// Objects made inside the vm carry that realm's prototypes, which
// toEqual's type check would trip on. Everything the engine returns is
// plain data, so a JSON round trip normalises it.
const plain = (v) => JSON.parse(JSON.stringify(v));

// Key-sorted JSON, for deep equality inside a sweep.
const canon = (v) => JSON.stringify(v, (key, val) => (
    val && typeof val === 'object' && !Array.isArray(val)
        ? Object.keys(val).sort().reduce((o, k) => { o[k] = val[k]; return o; }, {})
        : val));

function checker() {
    const state = { checks: 0, failed: 0, failures: [] };
    state.check = (cond, message) => {
        state.checks += 1;
        if (cond) return true;
        state.failed += 1;
        if (state.failures.length < 25) state.failures.push(typeof message === 'function' ? message() : String(message));
        return false;
    };
    return state;
}

function finish(c, checks) {
    expect(c.failures).toEqual([]);
    expect(c.failed).toBe(0);
    if (checks === undefined) expect(c.checks).toBeGreaterThan(0);
    else expect(c.checks).toBe(checks);
}

function isDeepFrozen(o) {
    if (!o || typeof o !== 'object') return true;
    if (!Object.isFrozen(o)) return false;
    return Object.keys(o).every((k) => isDeepFrozen(o[k]));
}

const SEEDS = 2000;
const TRUNKS = ['A', 'B', 'C'];
const fault = (kind, net, at) => ({ kind, net, at });
const faultText = (f) => f.kind + ' ' + f.net + ' ' + f.at;

// The decks and range(), written out here so the derived lists and the
// raw draws come from this file, not from the engine.
// The lone-controller card deals one of two kinds, by draw 18:
// 'unpowered' below one half, 'card' from one half. The whole-trunk card
// deals one of two kinds, by draw 19: 'port' below one half, 'trunk-dark'
// from one half.
const SPEC_DECKS = {
    1: [{ kind: 'break', net: 'A' }, { kind: 'break', net: 'A' }, { kind: 'break', net: 'A' },
        { kind: 'break', net: 'A' }, { kind: 'break', net: 'A' }, { kind: 'break', net: 'A' }],
    2: [{ kind: 'break', net: 'A' }, { kind: 'break', net: 'A' }, { kind: 'break', net: 'B' },
        { kind: 'break', net: 'B' }, { kind: 'break', net: 'C' }, { kind: 'break', net: 'IPC' }],
    3: [{ kind: 'break', net: 'trunk' }, { kind: 'break', net: 'trunk' }, { kind: 'whole', net: 'trunk' },
        { kind: 'alone', net: 'trunk' }, { kind: 'talker', net: 'trunk' }, { kind: 'router', net: null }],
};
const LEVEL_IDS = [1, 2, 3];
const ALONE = ['unpowered', 'card'];
const isAlone = (kind) => ALONE.indexOf(kind) !== -1;
const WHOLE = ['trunk-dark', 'port'];
const isWhole = (kind) => WHOLE.indexOf(kind) !== -1;
// The trunk a whole trunk offline is swapped with at the router: the
// next in port order, the last with the first.
const swapPartner = (net) => TRUNKS[(TRUNKS.indexOf(net) + 1) % TRUNKS.length];
const ROUTE_LENGTH = { A: 12, B: 20, C: 6, IPC: 4, IPR: 4 };
function specRange(kind, net) {
    if (kind === 'router') return null;
    const n = ROUTE_LENGTH[net];
    if (kind === 'break') return [1, n - 2];
    if (kind === 'whole' || isWhole(kind)) return [0, 0];
    if (kind === 'alone' || isAlone(kind)) return [0, n - 2];
    return [0, n - 1];
}

// ── The controller table, row by row ───────────────────────────────────
// Rooms in id order on each wing: odd on the north row and even on the
// south, col 0 nearest the core (x01 north 0, x02 south 0, x03 north 1,
// and so on; x07 to x12 the same on the East wing).
const CELLS = [['N', 0], ['S', 0], ['N', 1], ['S', 1], ['N', 2], ['S', 2]];
function expectedControllers() {
    const rows = [];
    const unit = (id, net, wing, row, col, address, tag) => rows.push(
        { id, net, level: 'R', wing, row, col, kind: 'unit', label: id, short: id, address, tag, added: 1 });
    unit('RTU-1', 'IPC', 'W', 'N', 0, '10.0.9.11', '.11');
    unit('RTU-2', 'IPC', 'W', 'N', 1, '10.0.9.12', '.12');
    unit('RTU-3', 'IPC', 'W', 'S', 1, '10.0.9.13', '.13');
    unit('RTU-4', 'IPC', 'W', 'S', 0, '10.0.9.14', '.14');
    unit('AHU-1', 'IPR', 'E', 'N', 0, '10.0.9.21', '.21');
    unit('AHU-2', 'IPR', 'E', 'N', 1, '10.0.9.22', '.22');
    unit('AHU-3', 'IPR', 'E', 'S', 1, '10.0.9.23', '.23');
    unit('AHU-4', 'IPR', 'E', 'S', 0, '10.0.9.24', '.24');
    const wing = (first, net, level, w, macs, added) => {
        for (let i = 0; i < 6; i++) {
            const id = String(first + i);
            const mac = 'MAC ' + macs[i];
            rows.push({ id, net, level, wing: w, row: CELLS[i][0], col: CELLS[i][1], kind: 'room',
                label: 'Room ' + id, short: id, address: mac, tag: mac, added });
        }
    };
    wing(301, 'C', 'F3', 'W', [1, 2, 3, 4, 5, 6], 1);
    wing(307, 'A', 'F3', 'E', [7, 8, 9, 10, 11, 12], 1);
    wing(201, 'B', 'F2', 'W', [7, 8, 9, 10, 11, 12], 1);
    wing(207, 'B', 'F2', 'E', [13, 14, 15, 16, 17, 18], 2);
    wing(101, 'B', 'F1', 'W', [1, 2, 3, 4, 5, 6], 1);
    wing(107, 'A', 'F1', 'E', [1, 2, 3, 4, 5, 6], 1);
    rows.push({ id: 'B-1', net: 'B', level: 'B', wing: 'W', row: 'S', col: 0, kind: 'panel',
        label: 'Panel B-1', short: 'B-1', address: 'MAC 30', tag: 'MAC 30', added: 2 });
    rows.push({ id: 'B-2', net: 'B', level: 'B', wing: 'E', row: 'S', col: 0, kind: 'panel',
        label: 'Panel B-2', short: 'B-2', address: 'MAC 31', tag: 'MAC 31', added: 2 });
    return rows;
}

// ── The rules and the words, written out ───────────────────────────────
// Who drops, the view, the readout, and every name, stop, find, score and
// split sentence, in their latest wording, written out here apart from
// the engine. The building's data is read from NI.BUILDING, which test 2
// pins row by row against the controller table above, so reading it here
// is reading that table.
const ROW = {};
NI.BUILDING.heads.forEach((h) => { ROW[h.id] = h; });
NI.BUILDING.controllers.forEach((c) => { ROW[c.id] = c; });
const NETS = {};
NI.BUILDING.nets.forEach((n) => { NETS[n.id] = n; });
const isHeadId = (id) => id === 'ROUTER' || id === 'SWITCH';
const routeOf = (net) => NETS[net].route;
const shortOf = (id) => ROW[id].short;
const capFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const moveWord = (m) => m + (m === 1 ? ' move' : ' moves');
const callWord = (k) => k + (k === 1 ? ' call' : ' calls');

// Building order with each head first on its own level.
const DEVICE_ORDER = ['SWITCH', 'RTU-1', 'RTU-2', 'RTU-3', 'RTU-4', 'AHU-1', 'AHU-2', 'AHU-3', 'AHU-4'];
for (let r = 301; r <= 312; r++) DEVICE_ORDER.push(String(r));
for (let r = 201; r <= 212; r++) DEVICE_ORDER.push(String(r));
DEVICE_ORDER.push('ROUTER');
for (let r = 101; r <= 112; r++) DEVICE_ORDER.push(String(r));
DEVICE_ORDER.push('B-1', 'B-2');
const CONTROLLER_IDS = DEVICE_ORDER.filter((id) => !isHeadId(id));

// The five names, in button order.
const SPEC_NAMES = [
    { id: 'break',  label: 'A break in the cable' },
    { id: 'whole',  label: 'One whole trunk offline: its port or its cable' },
    { id: 'alone',  label: 'One controller offline on its own' },
    { id: 'talker', label: 'A controller transmitting when it should not' },
    { id: 'router', label: 'The router without power' },
];

// Room order: rooms by ascending number, then the rest in building order.
// The order of the supervisor's lists, and of every set a sentence names.
const ROOM_ORDER = CONTROLLER_IDS.filter((id) => /^\d+$/.test(id)).sort((a, b) => Number(a) - Number(b))
    .concat(CONTROLLER_IDS.filter((id) => !/^\d+$/.test(id)));
const inRoomOrder = (ids) => ids.slice().sort((a, b) => ROOM_ORDER.indexOf(a) - ROOM_ORDER.indexOf(b));
// A set of controllers as a sentence names it, written out here apart
// from NI.listText: room order, a run of three or more that goes up by
// one as "{first} to {last}", commas and a final " and ".
function specSetText(ids) {
    const sorted = inRoomOrder(ids);
    const parts = (id) => { const m = /^(.*?)(\d+)$/.exec(id); return { stem: m[1], num: Number(m[2]) }; };
    const pieces = [];
    for (let i = 0; i < sorted.length;) {
        let j = i;
        while (j + 1 < sorted.length && parts(sorted[j + 1]).stem === parts(sorted[j]).stem &&
            parts(sorted[j + 1]).num === parts(sorted[j]).num + 1) j += 1;
        if (j - i + 1 >= 3) pieces.push(sorted[i] + ' to ' + sorted[j]);
        else for (let k = i; k <= j; k++) pieces.push(sorted[k]);
        i = j + 1;
    }
    return pieces.length <= 1 ? pieces.join('') : pieces.slice(0, -1).join(', ') + ' and ' + pieces[pieces.length - 1];
}

// The level table, every string written out in its latest wording.
// Test 18 deep-compares NI.LEVELS with it. Level 1 went in front on
// 2026-12-01: the two rows after it are the two levels there were
// before, moved up one with the number in `button`. Their words also
// changed on this branch, against main: both their drawing rules tell
// the room numbering, Level 3 names a lone controller 'alone' and its
// rules on a lone controller and on stops changed with the comm card.
// On 2026-12-03 Level 3 gained its fifth name, 'whole', and a rule of its
// own on a whole trunk offline (rules[4]), and its count words went from
// four to five.
const SPEC_LEVELS = [
    { id: 1, title: 'One trunk', button: 'Level 1 · One trunk',
      names: [],
      chip: 'Offline',
      evidence: ['list', 'addresses', 'asbuilt-a'],
      intro: 'Six calls, all on one trunk. On each one, Trunk A in this made-up building has a break in its cable. ' +
             'The list says which controllers are offline. The drawing says where each one sits on the wire.',
      rules: [
          'The list is what the supervisor in this made-up building reports for each controller: online or offline. ' +
              "MAC is a controller's address on its trunk. " +
              'The router and the switch are not on the list.',
          'Every call on this level is on Trunk A. ' +
              'It starts at the router on Floor 1 and serves the east wing of Floor 1 and of Floor 3. ' +
              'Its drawing is complete and right. Turn it on to see its line. ' +
              'In this building room numbers are odd on one side of a wing and even on the other, ' +
              'and on each trunk the MACs go up with the room numbers. ' +
              'Neither is the order on the wire. Only the drawing shows that.',
          'In this building a break takes every controller past it on the trunk offline, and none before it.',
          'A stop is one trip to one controller, or to the router or the switch. ' +
              'A stop finds the break when the break is in Trunk A between that spot and the next device, on either side. ' +
              'When it does not, it shows the trunk or cable on both sides as far as the next device each way: ' +
              'live (the router or the switch reaches it) or dead (it does not). ' +
              'At an offline controller it also says whether the controller has power.',
          'Looking is free. A stop at a new spot costs one move.',
      ] },
    { id: 2, title: 'Which network', button: 'Level 2 · Which network',
      names: [],
      chip: 'Offline',
      evidence: ['list', 'addresses', 'asbuilt-a', 'asbuilt-b', 'asbuilt-c', 'ip'],
      intro: 'Six calls. On each one, one cable in this made-up building has a break in it. ' +
             'The list says which controllers are offline. The drawings say which network they are on.',
      rules: [
          "The list is what the supervisor in this made-up building reports for each controller: online or offline. " +
              "MAC is a controller's address on its own trunk, and two trunks in this building can use the same number. " +
              "The router and the switch are not on the list.",
          'Every network has a drawing of its route, and every drawing is complete and right. ' +
              'Turn a drawing on to see its line. ' +
              'In this building room numbers are odd on one side of a wing and even on the other, ' +
              'and on each trunk the MACs go up with the room numbers. ' +
              'Neither is the order on the wire. Only the drawing shows that.',
          'In this building every run starts at the router or the switch, and a break takes every controller past it ' +
              'on its run offline, and none before it. The break is never on the IP ring.',
          'A stop is one trip to one controller, or to the router or the switch. ' +
              'A stop finds the break when the break is in the cable between that spot and the next device, on either side. ' +
              'When it does not, it shows the trunk or cable on both sides as far as the next device each way: ' +
              'live (the router or the switch reaches it) or dead (it does not). ' +
              'At an offline controller it also says whether the controller has power.',
          'Looking is free. A stop at a new spot costs one move.',
      ] },
    { id: 3, title: 'Name it first', button: 'Level 3 · Name it first',
      names: ['break', 'whole', 'alone', 'talker', 'router'],
      chip: 'Offline and flaky',
      evidence: ['list', 'addresses', 'asbuilt-a', 'asbuilt-b', 'asbuilt-c', 'ip'],
      intro: 'Six calls, and not all of them are breaks. One thing is wrong on each call, and it is one of five things. ' +
             'Name it from the list and the drawings before you go anywhere. A wrong name costs a move.',
      rules: [
          "The list is what the supervisor in this made-up building reports for each controller: online, offline or flaky. " +
              "Flaky means dropping offline and coming back. MAC is a controller's address on its own trunk, and two trunks " +
              "in this building can use the same number. The router and the switch are not on the list.",
          'Every network has a drawing of its route, and every drawing is complete and right. ' +
              'Turn a drawing on to see its line. ' +
              'In this building room numbers are odd on one side of a wing and even on the other, ' +
              'and on each trunk the MACs go up with the room numbers. ' +
              'Neither is the order on the wire. Only the drawing shows that.',
          'One of five things is wrong on a call: a break in a cable, one whole trunk offline, one controller offline on its own, ' +
              'a controller transmitting when it should not (the troublemaker), or the router without power. ' +
              'The fault is never on an IP run. ' +
              'Name it first, from the list and the drawings. The right name is free and a wrong name costs one move.',
          'In this building a break takes every controller past it on its trunk offline, and none before it. ' +
              'Here a controller offline on its own has no power, or has power and a comm card that has failed quietly. ' +
              'Either way the trunk passes through it, so only that controller is offline. A stop there says which. ' +
              'No call starts with only the last controller on a trunk offline.',
          'In this building each trunk has its own port on the router. ' +
              'One whole trunk offline, with the other trunks online, is one of two things: ' +
              'its port has failed, or its cable has a break before the first controller. ' +
              'The list and the drawings cannot say which, so it has a name of its own. ' +
              'Naming it a break costs no move, and the answer is maybe. ' +
              "A stop at the router can say which. There the trunk is swapped with another, each onto the other's port, " +
              'and the trouble stays with the port or follows the trunk. ' +
              'On one whole trunk offline make the router your first stop: a stop at its first controller finds a break before it, and cannot find a failed port.',
          'In this building a troublemaker makes every controller on its trunk flaky and takes none offline. ' +
              'Every trunk in this building starts at the router, and with the router without power the trunks are offline and the IP runs are online.',
          'For a break, one whole trunk offline, a controller offline on its own or the router, you make stops. ' +
              'A stop is one trip to one controller, or to the router or the switch. ' +
              'It finds a break when the break is in the cable between that spot and the next device, on either side. ' +
              'When it does not, it shows the trunk or cable on both sides as far as the next device each way: ' +
              'live (the router or the switch reaches it) or dead (it does not). ' +
              'At an offline controller it also says whether the controller has power.',
          'For a troublemaker you split its trunk. A split past a controller leaves that controller and everything ' +
              'before it on its trunk connected, and cuts off everything past it. Only one split is open at a time. ' +
              'A new one joins the trunk again and splits it at the new spot.',
          'The list then shows the connected part as online, which means stable, or as flaky. ' +
              'Stable means the troublemaker is in the part cut off. Flaky means it is in the connected part. ' +
              'Keep splitting until only one controller may still hold the fault. ' +
              'The game counts your moves against splitting what is left at the middle each time.',
          'Looking is free. A stop at a new spot costs one move. A split costs one move unless it repeats the last one.',
      ] },
];

// Who drops, by fault kind, and who is offline or flaky under an open split.
function specStatus(f, id, split) {
    if (isHeadId(id)) return null;
    const c = ROW[id];
    if (f.kind === 'router') return TRUNKS.indexOf(c.net) !== -1 ? 'offline' : 'online';
    if (c.net !== f.net) return 'online';
    const i = routeOf(f.net).indexOf(id);
    if (f.kind === 'break') return i >= f.at ? 'offline' : 'online';
    if (isWhole(f.kind)) return 'offline';
    if (isAlone(f.kind)) return i === f.at ? 'offline' : 'online';
    if (split === null || split === undefined) return 'flaky';
    if (i > split) return 'offline';
    return f.at <= split ? 'flaky' : 'online';
}

const statusString = (devices) => devices.map((d) => d.id + '=' + d.status).join(' ');

// Par, and the middle-split target.
function specPar(f) { return f.kind === 'talker' ? NI.splitsFor(routeOf(f.net).length) : 1; }
function specTarget(f) {
    if (f.kind !== 'talker') return 1;
    let lo = 0;
    let hi = routeOf(f.net).length - 1;
    let k = 0;
    while (lo !== hi) {
        const s = lo + Math.floor((hi - lo) / 2);
        if (f.at > s) lo = s + 1; else hi = s;
        k += 1;
    }
    return k;
}

// The score sentences. A talker call quotes its par, never its target,
// and the shift line quotes P, the sum of the calls' pars. A whole trunk
// offline closed in more than one move says one stop at the router
// settles it when it took more than one stop, and that one stop settled
// it when it took one (its other moves were wrong names). `stops` is the
// call's stops, and only a whole trunk offline reads it.
function specCallScore(f, m, stops) {
    if (f.kind === 'talker') {
        return moveWord(m) + '. Splitting what is left at the middle each time never needs more than ' + specPar(f) +
            ' on ' + NETS[f.net].name + '.';
    }
    if (m === 1) return 'One move.';
    if (isWhole(f.kind)) {
        return stops > 1
            ? m + ' moves. Here one stop at the router settles a whole trunk offline.'
            : m + ' moves. One stop settled it. The rest went on naming it wrong.';
    }
    return m + ' moves. The list and the drawings pointed here in one move.';
}
function specShiftDone(k, M, c, P, talker) {
    const head = 'Shift done: ' + callWord(k) + ' in ' + moveWord(M) + '.';
    if (c === k) return head + ' That is a clean shift.';
    if (!talker) return head + ' ' + c + ' of the ' + callWord(k) + ' had no wasted move. Reading every call right takes ' + P + '.';
    return head + ' ' + c + ' of the ' + callWord(k) + ' had no wasted move. ' +
        'Reading every call right and splitting at the middle each time never needs more than ' + P + '.';
}
// What a find on a one-call shift ends with.
function specOneCallClose(f, m, clean, stops) {
    return specCallScore(f, m, stops === undefined ? m : stops) + ' ' +
        specShiftDone(1, m, clean ? 1 : 0, specPar(f), f.kind === 'talker');
}

// The found object and the find's words before the score, as
// textAt(finder). A break found AT a controller the list shows offline
// (specStatus) opens with that controller's power line. Found at an
// online controller or at the router, it has none. A controller without
// power, one with a failed comm card and the router read the same at
// their one finder. The comm card's find opens with its power line too,
// power first: "has power, and the trunk is live on both sides of it".
// A whole trunk offline found at the router opens with the swap: the
// trunk and its partner each onto the other's port, what the two then do,
// and each put back on its own port. A failed port is found there alone.
const swapLine = (net) => NETS[net].name + ' is swapped with ' + NETS[swapPartner(net)].name +
    " at the router, each onto the other's port. ";
function specFound(f) {
    const route = f.net ? routeOf(f.net) : null;
    const powerAt = (finder) => (!isHeadId(finder) && specStatus(f, finder, null) === 'offline' ? shortOf(finder) + ' has power. ' : '');
    if (f.kind === 'break') {
        const net = NETS[f.net];
        const up = route[f.at - 1];
        const down = route[f.at];
        const head = shortOf(net.head);
        const reason = 'Follow ' + net.name + ' on its drawing from ' + head + ': every controller as far as ' + shortOf(up) +
            ' is online, and every one from ' + shortOf(down) + ' to the end of the run is offline. In this building a break ' +
            'cuts off everything past it and nothing before it, so it had to be between those two.';
        return { found: { type: 'break', net: f.net, up, down }, finders: [up, down],
            textAt: (finder) => 'Found it. ' + powerAt(finder) + 'The break is between ' + shortOf(up) + ' and ' + shortOf(down) + '. ' + reason,
            reason, summary: 'Break between ' + shortOf(up) + ' and ' + shortOf(down) };
    }
    if (f.kind === 'trunk-dark') {
        const down = route[0];
        const reason = 'Follow ' + NETS[f.net].name + ' on its drawing from the router: every controller on it is offline, from ' +
            shortOf(down) + ' to the end of the run. In this building a break cuts off everything past it and nothing before it, ' +
            'so it had to be between the router and ' + shortOf(down) + '.';
        const swap = swapLine(f.net) + NETS[f.net].name + ' stays offline and ' + NETS[swapPartner(f.net)].name +
            ' stays online, so the trouble follows the trunk: the port is good, and in this building that leaves the cable. ' +
            'Each trunk is put back on its own port. ';
        return { found: { type: 'break', net: f.net, up: 'ROUTER', down }, finders: [down, 'ROUTER'],
            textAt: (finder) => 'Found it. ' + powerAt(finder) + (finder === 'ROUTER' ? swap : '') +
                'The break is between the router and ' + shortOf(down) + '. ' + reason,
            reason, summary: 'Break between the router and ' + shortOf(down) };
    }
    if (f.kind === 'port') {
        const name = NETS[f.net].name;
        const reason = 'Every trunk in this building starts at its own port on the router, ' +
            'so a failed port takes its whole trunk offline and no other.';
        return { found: { type: 'port', net: f.net, device: 'ROUTER' }, finders: ['ROUTER'],
            textAt: () => 'Found it. ' + swapLine(f.net) + name + ' comes online and ' + NETS[swapPartner(f.net)].name +
                ' goes offline, so the trouble stays with the port: ' + name + "'s port on the router has failed. " +
                'Each trunk is put back on its own port. ' + reason,
            reason, summary: name + "'s port on the router failed" };
    }
    if (f.kind === 'unpowered') {
        const id = route[f.at];
        const reason = 'In this building a controller without power on a trunk still passes the trunk through, so only ' +
            shortOf(id) + ' is offline.';
        return { found: { type: 'unpowered', net: f.net, device: id }, finders: [id],
            textAt: () => 'Found it. ' + shortOf(id) + ' has no power. ' + reason, reason, summary: shortOf(id) + ' without power' };
    }
    if (f.kind === 'card') {
        const id = route[f.at];
        const reason = 'In this building a controller whose comm card fails that way still passes the trunk through, ' +
            'so only ' + shortOf(id) + ' is offline.';
        return { found: { type: 'card', net: f.net, device: id }, finders: [id],
            textAt: () => 'Found it. ' + shortOf(id) + ' has power, and the trunk is live on both sides of it. ' +
                'Its comm card has failed quietly. ' + reason,
            reason, summary: shortOf(id) + ' with a failed comm card' };
    }
    if (f.kind === 'router') {
        const reason = 'Every trunk in this building starts at the router, so trunks A, B and C are all offline.';
        return { found: { type: 'router', device: 'ROUTER' }, finders: ['ROUTER'],
            textAt: () => 'Found it. The router has no power. ' + reason, reason, summary: 'The router without power' };
    }
    const id = route[f.at];
    return { found: { type: 'talker', net: f.net, device: id }, finders: [],
        summary: shortOf(id) + ' transmitting when it should not' };
}

// Span states, the sides line and every miss.
function specSpan(f, net, j) {
    if ((f.kind === 'break' || f.kind === 'trunk-dark') && f.net === net) {
        if (j < f.at) return 'live';
        return j === f.at ? 'broken' : 'dead';
    }
    if (f.kind === 'port' && f.net === net) return 'dead';
    if (f.kind === 'router' && TRUNKS.indexOf(net) !== -1) return 'dead';
    return 'live';
}
function specSides(f, id) {
    const c = ROW[id];
    const net = NETS[c.net];
    const route = net.route;
    const i = route.indexOf(id);
    const n = route.length;
    if (net.topology === 'chain' && i === 0) {
        // a trunk's router side is worded as the other side is; the IP chain's switch is named alone
        const head = TRUNKS.indexOf(net.id) !== -1 ? specSpan(f, net.id, 0) + ' ' + net.wire + ' to ' + shortOf(net.head) : shortOf(net.head);
        return c.short + ' is the first controller on ' + net.name + ': ' + head + ' on one side, ' +
            specSpan(f, net.id, 1) + ' ' + net.wire + ' to ' + shortOf(route[1]) + ' on the other.';
    }
    if (net.topology === 'chain' && i === n - 1) {
        return c.short + ' is the end of the run: ' + specSpan(f, net.id, i) + ' ' + net.wire + ' toward ' +
            shortOf(route[i - 1]) + ', and nothing past it.';
    }
    const word = specSpan(f, net.id, i);
    // Both sides are the same on every stop that misses (the dealt ranges).
    const other = specSpan(f, net.id, i + 1);
    if (word !== other) throw new Error('sides differ at ' + id + ' for ' + faultText(f));
    return capFirst(word) + ' ' + net.wire + ' on both sides of ' + c.short + '.';
}
const HEAD_SPANS = {
    ROUTER: 'Trunk A is live to 108. Trunk B is live to 101. Trunk C is live to 301.',
    SWITCH: 'The IP chain is live to RTU-1. The IP ring is live to AHU-1 and to AHU-4.',
};
// The first stop at `id` on a fresh, named, one-call shift.
function specStop(f, id) {
    const fd = specFound(f);
    if (fd.finders.indexOf(id) !== -1) {
        return { code: 'found', text: fd.textAt(id) + ' ' + specOneCallClose(f, 1, true), reason: fd.reason, found: fd.found, miss: null };
    }
    let miss;
    if (isHeadId(id)) {
        const reason = 'Nothing is wrong at ' + shortOf(id) + '.';
        miss = { code: 'head-fine', text: ROW[id].cap + ' has power. ' + HEAD_SPANS[id] + ' ' + reason, reason };
    } else {
        const c = ROW[id];
        const net = NETS[c.net];
        const head = shortOf(net.head);
        const sides = specSides(f, id);
        const P = specStatus(f, id, null) === 'offline' ? c.short + ' has power. ' : '';
        let reason;
        if (f.kind === 'router' && TRUNKS.indexOf(c.net) !== -1) {
            reason = 'The ' + net.wire + ' was already dead when it got to ' + c.short + ', so the trouble is back along the route, toward the router.';
            miss = { code: 'router-dark', text: P + sides + ' ' + reason, reason };
        } else if (f.kind === 'router' || c.net !== f.net) {
            reason = 'Nothing on ' + net.name + ' is offline. The trouble is on another network.';
            miss = { code: 'other-network', text: sides + ' ' + reason, reason };
        } else if (isAlone(f.kind)) {
            reason = 'One controller on ' + net.name + ' is offline, and it is not this one.';
            miss = { code: 'not-this-one', text: sides + ' Nothing is wrong at ' + c.short + '. ' + reason, reason };
        } else if (f.kind === 'port' && net.route.indexOf(id) === 0) {
            reason = 'There is no break between the router and ' + c.short + ', and the trunk is dead all the way from the router. ' +
                'In this building that leaves ' + net.name + "'s port on the router. Go and check it.";
            miss = { code: 'cable-fine', text: P + sides + ' ' + reason, reason };
        } else if (isWhole(f.kind)) {
            // The same words for both whole kinds: a stop here cannot know which.
            reason = 'The ' + net.wire + ' was already dead when it got to ' + c.short + ', so the trouble is back along the route, toward the router.';
            miss = { code: 'downstream', text: P + sides + ' ' + reason, reason };
        } else if (net.route.indexOf(id) < f.at) {
            reason = 'The ' + net.wire + ' is live through ' + c.short + ', so the break is further along the route, away from ' + head + '.';
            miss = { code: 'upstream', text: sides + ' The break is not here. ' + reason, reason };
        } else {
            reason = 'The ' + net.wire + ' was already dead when it got to ' + c.short + ', so the break is back along the route, toward ' + head + '.';
            miss = { code: 'downstream', text: P + sides + ' The break is not here. ' + reason, reason };
        }
    }
    return { code: miss.code, text: miss.text, reason: miss.reason, found: null, miss };
}

// The right name, the twenty-six wrong pairs (a name picked against a
// fault kind: the fifteen there were before the comm card, the card
// against the three names that are not 'alone', and the eight the failed
// port added: 'whole' on the five kinds that are not a whole trunk, and
// 'alone', 'talker' and 'router' on 'port') and the two maybe pairs
// ('break' on 'trunk-dark' and on 'port', the same words for both).
const PLAIN_REPORTS = [
    'A break is on one trunk, and controllers on three trunks are offline.',
    'Nothing is offline. A whole trunk is flaky.',
    'The offline controllers are on one trunk, and the rest of that trunk is online.',
    'One controller is offline, and the rest of its trunk is online.',
    'Every controller on all three trunks is offline.',
];
function specRightName(f) {
    if (isWhole(f.kind)) return 'whole';
    return isAlone(f.kind) ? 'alone' : f.kind;
}
// 'break' named on a whole trunk offline: free, a maybe, not a wrong name.
const specIsMaybe = (picked, f) => picked === 'break' && isWhole(f.kind);
function specRight(f) {
    const alone = ['One controller is offline, and the controllers past it on its trunk are online.',
        'Of the five, that is one controller offline on its own. Go and check it.'];
    const whole = ['Every controller on one trunk is offline and the other trunks are online.',
        'Of the five, that is one whole trunk offline. Check its port on the router first.'];
    const table = {
        'break': ['The offline controllers run to the end of their trunk on its drawing, with nothing online past them and at least one online before them.',
            'Of the five, that is a break. Go and find it.'],
        'trunk-dark': whole,
        'port': whole,
        'unpowered': alone,
        'card': alone,
        'talker': ['Nothing is offline, and every controller on one trunk is flaky.',
            'Of the five, that is a controller transmitting when it should not. Split the trunk to find it.'],
        'router': ['Trunks A, B and C are all offline, and the IP runs are online.',
            'Of the five, that is the router without power. Go and check it.'],
    };
    const [why, what] = table[f.kind];
    return { text: 'Right. ' + why + ' ' + what, reason: why };
}
// The words of a wrong pair, and of a maybe pair (specIsMaybe).
function specWrong(picked, f) {
    const offline = CONTROLLER_IDS.filter((id) => specStatus(f, id, null) === 'offline').length;
    const routerWhy = 'Every trunk in this building starts at the router, so with the router without power all three trunks would be offline. They are not.';
    const rows = [
        ['break', ['unpowered', 'card'], 'Not a break', 'In this building a break takes every controller past it offline, and the controllers past the offline one on its trunk are online.'],
        ['break', ['talker'], 'Not a break', 'In this building a break takes controllers offline, and nothing is offline. A whole trunk is flaky.'],
        ['break', ['router'], 'Not a break', 'A break is on one trunk, and controllers on three trunks are offline.'],
        ['break', ['trunk-dark', 'port'], 'Maybe a break', 'In this building one whole trunk offline is one of two things: ' +
            'its port on the router has failed, or its cable has a break before the first controller. ' +
            'The list and the drawings cannot say which, so a whole trunk offline has a name of its own. ' +
            'Naming it a break costs no move.'],
        ['whole', ['break'], 'Not a whole trunk', 'The offline controllers are on one trunk, and the rest of that trunk is online.'],
        ['whole', ['unpowered', 'card'], 'Not a whole trunk', 'One controller is offline, and the rest of its trunk is online.'],
        ['whole', ['talker'], 'Not a whole trunk offline', 'Nothing is offline. A whole trunk is flaky.'],
        ['whole', ['router'], 'Not one trunk', 'Every controller on all three trunks is offline.'],
        ['alone', ['break', 'trunk-dark', 'port', 'router'], 'Not one controller', offline + ' controllers are offline, and in this building a controller without power or with a quietly failed comm card on a trunk takes only itself offline.'],
        ['alone', ['talker'], 'Not one controller offline on its own', 'Nothing is offline. A whole trunk is flaky.'],
        ['talker', ['break', 'trunk-dark', 'port', 'unpowered', 'card', 'router'], 'Not a controller transmitting when it should not', 'In this building that shows as a whole trunk flaky with nothing offline. Here the offline list is not empty.'],
        ['router', ['break', 'unpowered', 'card'], 'Not the router', routerWhy],
        ['router', ['trunk-dark', 'port'], 'Not the router without power', routerWhy + ' One whole trunk offline has a name of its own.'],
        ['router', ['talker'], 'Not the router', 'Nothing is offline. A whole trunk is flaky.'],
    ];
    const row = rows.find((r) => r[0] === picked && r[1].indexOf(f.kind) !== -1);
    if (!row) return null;
    return { text: row[2] + '. ' + row[3], reason: row[3] };
}

// A model of one talker call, the lesson's arithmetic, kept beside the
// engine's shift. act(id) returns what the split rules say the result is,
// for a one-call shift with no wrong name. The main split sentence reads
// "{Net} split past {short}. Connected: ... Cut off: ... {verdict}".
function specTalkerModel(f) {
    const route = routeOf(f.net);
    const n = route.length;
    const net = NETS[f.net];
    const st = { lo: 0, hi: n - 1, narrowedOnce: false, split: null, lastSplit: null, splits: 0, idle: 0, solved: false };
    const holding = () => ' May still hold the fault: ' + specSetText(route.slice(st.lo, st.hi + 1)) + '.';
    st.suspects = () => (st.narrowedOnce ? route.slice(st.lo, st.hi + 1) : null);
    st.act = (id) => {
        if (st.solved) {
            return { code: 'done', counted: false, text: 'This call is closed. ' + shortOf(route[f.at]) + ' transmitting when it should not.', reason: '' };
        }
        if (isHeadId(id)) {
            return { code: 'split-at-head', counted: false, text: 'A split needs a controller to split past. Pick a controller on the flaky trunk.', reason: '' };
        }
        const c = ROW[id];
        const s = c.net === f.net ? route.indexOf(id) : -1;
        if (st.lastSplit === id) {
            let text;
            if (s === -1) text = 'You already split ' + NETS[c.net].name + ' past ' + c.short + '. It told you nothing.';
            else if (s === n - 1) text = c.short + ' is the last controller on ' + net.name + ', so nothing is cut off past it.' + holding();
            else text = capFirst(net.name) + ' is already split past ' + c.short + '.' + holding();
            return { code: 'repeat', counted: false, text, reason: '' };
        }
        st.splits += 1;
        st.lastSplit = id;
        if (s === -1) {
            st.split = null;
            st.idle += 1;
            const reason = 'Nothing on ' + NETS[c.net].name + ' is flaky, so that split told you nothing.';
            return { code: 'split-steady', counted: true, text: capFirst(NETS[c.net].name) + ' split past ' + c.short + ' and joined again. ' + reason, reason };
        }
        if (s === n - 1) {
            st.split = null;
            st.idle += 1;
            return { code: 'nothing-past', counted: true, text: c.short + ' is the last controller on ' + net.name +
                ', so a split past it cuts nothing off. All ' + n + ' controllers are connected and flaky.' + holding(), reason: '' };
        }
        st.split = s;
        const stable = f.at > s;
        let narrowed;
        if (stable) { narrowed = s + 1 > st.lo; st.lo = Math.max(st.lo, s + 1); } else { narrowed = s < st.hi; st.hi = Math.min(st.hi, s); }
        if (narrowed) st.narrowedOnce = true; else st.idle += 1;
        const verdict = stable
            ? (narrowed ? 'The connected part is stable, so the troublemaker is in the part cut off.' : 'The connected part is stable, which the earlier splits already told you.')
            : (narrowed ? 'The connected part is flaky, so the troublemaker is in it.' : 'The connected part is flaky, which the earlier splits already told you.');
        const text = capFirst(net.name) + ' split past ' + c.short + '. Connected: ' + specSetText(route.slice(0, s + 1)) +
            '. Cut off: ' + specSetText(route.slice(s + 1)) + '. ' + verdict;
        if (st.lo === st.hi) {
            st.solved = true;
            const clean = st.idle === 0 && st.splits <= specPar(f);
            return { code: 'found', counted: true, reason: verdict,
                text: text + ' One controller left: ' + shortOf(route[st.lo]) + ' is the troublemaker. ' + specOneCallClose(f, st.splits, clean) };
        }
        const code = stable ? (narrowed ? 'cut-off-part' : 'known-stable') : (narrowed ? 'connected-part' : 'known-flaky');
        return { code, counted: true, text: text + holding(), reason: verdict };
    };
    return st;
}

// A fresh one-call shift with its call named right (Level 3), ready for moves.
function namedShift(level, f) {
    const shift = NI.shiftFrom(level, [[f]]);
    if (level === 3) NI.name(shift, specRightName(f));
    return shift;
}

const sameResult = (got, want) => got.code === want.code && got.counted === want.counted &&
    got.text === want.text && got.reason === want.reason;
const resultText = (r) => r.code + ' / ' + r.counted + ' / ' + r.text + ' / reason: ' + r.reason;

// Every key anywhere in a value.
function allKeys(v, out) {
    if (Array.isArray(v)) v.forEach((x) => allKeys(x, out));
    else if (v && typeof v === 'object') Object.keys(v).forEach((k) => { out.add(k); allKeys(v[k], out); });
    return out;
}

// Overwrite everything inside a value the engine handed back, in place:
// every leaf, and one more entry on every array. A frozen value is left
// alone, since nothing can change it.
function trample(v) {
    if (!v || typeof v !== 'object' || Object.isFrozen(v)) return;
    Object.keys(v).forEach((k) => {
        if (v[k] && typeof v[k] === 'object') trample(v[k]);
        else v[k] = 'trampled';
    });
    if (Array.isArray(v)) v.push('trampled');
}

// The sweeps 15 to 17 run, as functions, so test 18 can read every
// result they produce without depending on another test having run.
function sweepStops() {
    const out = [];
    for (const level of [2, 3]) {
        for (const f of NI.deals(level)) {
            if (f.kind === 'talker') continue;
            for (const id of DEVICE_ORDER) {
                const shift = namedShift(level, f);
                const first = NI.act(shift, id);
                const second = NI.act(shift, id);
                out.push({ level, f, id, first, second, shift });
            }
        }
    }
    return out;
}
function sweepSplitPairs() {
    const out = [];
    for (const f of NI.deals(3)) {
        if (f.kind !== 'talker') continue;
        for (const a of routeOf(f.net)) {
            for (const b of routeOf(f.net)) {
                const shift = namedShift(3, f);
                const model = specTalkerModel(f);
                const results = [];
                for (const id of [a, b]) results.push({ id, got: NI.act(shift, id), want: model.act(id) });
                out.push({ f, a, b, results });
            }
        }
    }
    return out;
}
function sweepNames() {
    const out = [];
    for (const f of NI.deals(3)) {
        for (const picked of SPEC_NAMES.map((n) => n.id)) {
            const shift = NI.shiftFrom(3, [[f]]);
            const first = NI.name(shift, picked);
            const again = NI.name(shift, picked);
            out.push({ f, picked, first, again, shift });
        }
    }
    return out;
}

// ── The scripted players ───────────────────────────────────────────────
// A call is played through view() only: the player is handed the view and
// nothing else.
function playCall(kind, shift, opts) {          // until the call in play is closed
    for (let guard = 0; guard < 500; guard++) {
        const v = NI.view(shift);
        if (v.phase === 'closed' || v.phase === 'done') return v;
        const m = NI.player(kind, v, opts);
        if (m.type === 'name') NI.name(shift, m.id); else NI.act(shift, m.device);
    }
    throw new Error('player never closed the call');
}

// playCall with a log of every move: the move, its result, and from the
// view it was made on only the unit and the offline ids (whole views would
// cost a few hundred megabytes over every deal and player).
function playLogged(kind, shift, opts) {
    const log = [];
    for (let guard = 0; guard < 500; guard++) {
        const v = NI.view(shift);
        if (v.phase === 'closed' || v.phase === 'done') return { v, log };
        const m = NI.player(kind, v, opts);
        const r = m.type === 'name' ? NI.name(shift, m.id) : NI.act(shift, m.device);
        log.push({ m, r, unit: v.unit, offline: v.devices.filter((d) => d.status === 'offline').map((d) => d.id) });
    }
    throw new Error('player never closed the call');
}

// The four players the totals compare: the walker, the walker with
// Level 2's idea, the lesson's method and the one who uses all the
// evidence.
const PLAYERS = [
    { key: 'walker',      kind: 'walker',   opts: undefined },
    { key: 'walkerReads', kind: 'walker',   opts: { readsNetwork: true } },
    { key: 'method',      kind: 'method',   opts: undefined },
    { key: 'evidence',    kind: 'evidence', opts: undefined },
];

// Every player on every deal, each deal a one-call shift from shiftFrom.
// "Moves" is view().shift.moves once the shift is done. Worked out once a
// worker, then deep-frozen, so no test can change a record and sharing
// them cannot couple two tests.
let PLAYS = null;
function allPlays() {
    if (PLAYS) return PLAYS;
    PLAYS = { 1: [], 2: [], 3: [] };
    for (const level of LEVEL_IDS) {
        for (const f of NI.deals(level)) {
            const by = {};
            for (const p of PLAYERS) {
                const { v, log } = playLogged(p.kind, NI.shiftFrom(level, [[f]]), p.opts);
                by[p.key] = {
                    phase: v.phase, moves: v.shift.moves, wrong: v.moves.wrongNames, stops: v.moves.stops,
                    splits: v.moves.splits, par: v.shift.par, target: v.shift.target,
                    score: v.score, text: v.shift.text, log,
                };
            }
            PLAYS[level].push({ f, key: faultText(f), by });
        }
    }
    return deepFreeze(PLAYS);
}

// A player's moves on a call depend only on the call's fault, so the seed
// sweeps play each player once a deal, keep the counts in a map keyed by
// the fault, and sum them per seed, which keeps the sweeps cheap. Test
// 23 replays whole shifts on a slice of seeds to prove that premise
// rather than assume it.
function playsByFault(level) {
    const map = {};
    allPlays()[level].forEach((p) => { map[p.key] = p.by; });
    return map;
}
function seedSums(level) {
    const map = playsByFault(level);
    const out = [];
    for (let seed = 0; seed < SEEDS; seed++) {
        const faults = NI.newShift(level, seed).calls.map((k) => k.faults[0]);
        const sum = { seed, faults, par: 0, target: 0, clean: true };
        PLAYERS.forEach((p) => { sum[p.key] = 0; });
        for (const f of faults) {
            const by = map[faultText(f)];
            PLAYERS.forEach((p) => { sum[p.key] += by[p.key].moves; });
            sum.par += by.evidence.par;
            sum.target += by.evidence.target;
            sum.clean = sum.clean && by.evidence.score.every((s) => s.clean);
        }
        out.push(sum);
    }
    return out;
}

// The walker's order, written out from its rule: the router, Trunk A's
// route, Trunk B's, Trunk C's, the switch, the IP chain's route and the
// IP ring's.
const SPEC_WALK = ['ROUTER'].concat(routeOf('A'), routeOf('B'), routeOf('C'), ['SWITCH'], routeOf('IPC'), routeOf('IPR'));

// A copy of a view with one more controller offline, its row, its spoken
// name and both list groups made to agree, so a reading taken from either
// the rows or the lists sees the doctoring.
function doctorOffline(view, id) {
    const v = plain(view);
    const d = v.devices.find((x) => x.id === id);
    d.status = 'offline';
    d.aria = d.label + ', ' + d.address + ', offline';
    const items = v.devices.filter((x) => x.status === 'offline').map((x) => ({ id: x.id, short: ROW[x.id].short, address: x.address }));
    v.lists.offline = { head: 'Supervisor: offline now (' + items.length + ')', items };
    v.lists.online = v.devices.filter((x) => x.status === 'online').length + ' controllers are online.';
    return v;
}

function deepFreeze(o) {
    if (o && typeof o === 'object' && !Object.isFrozen(o)) {
        Object.keys(o).forEach((k) => deepFreeze(o[k]));
        Object.freeze(o);
    }
    return o;
}

// The result codes of a name, a stop, nextCall and a split, table by table.
const CODE_TABLES = {
    name:  ['done', 'no-names', 'named-already', 'name-repeat', 'name-right', 'name-maybe', 'name-wrong'],
    stop:  ['done', 'name-first', 'repeat', 'found', 'head-fine', 'other-network', 'upstream', 'downstream', 'cable-fine', 'not-this-one', 'router-dark'],
    next:  ['next', 'not-yet', 'shift-done'],
    split: ['done', 'split-at-head', 'repeat', 'split-steady', 'nothing-past', 'cut-off-part', 'known-stable', 'connected-part', 'known-flaky', 'found'],
};

test.describe('network-isolation engine', () => {

    // ── 1 ──────────────────────────────────────────────────────────────
    test('1: one global, pure', () => {
        const lines = src.split('\n');
        const codeLines = lines.filter((l) => !/^\s*\/\//.test(l));
        const code = codeLines.join('\n');
        expect(code.length, 'sanity: the engine source was read').toBeGreaterThan(2000);
        expect(code.includes('/*'), 'comments are // lines, so the scan below sees all code').toBe(false);
        for (const banned of ['document', 'localStorage', 'sessionStorage', 'indexedDB', 'cookie',
            'setTimeout', 'setInterval', 'requestAnimationFrame', 'Math.random', 'Date', 'navigator', 'fetch']) {
            expect(code.includes(banned), 'the engine must not reference ' + banned).toBe(false);
        }
        // The one sanctioned mention of `window` is the export guard, the last line.
        expect(code.match(/\bwindow\b/g)).toHaveLength(2);
        const nonBlank = codeLines.filter((l) => l.trim() !== '');
        const last = nonBlank[nonBlank.length - 1];
        expect(last.match(/\bwindow\b/g)).toHaveLength(2);
        expect(last).toBe("if (typeof window !== 'undefined') { window.NetworkIsolation = NetworkIsolation; }");
        expect(nonBlank[0], "'use strict' is the first statement").toBe("'use strict';");

        const bare = {};
        vm.runInNewContext(src, bare);
        expect(Object.keys(bare), 'nothing leaks onto a bare global').toEqual([]);

        // A top-level const, let or class is a binding every later script
        // on the page shares, but not a property of the global object, so
        // the key check above cannot see it. Such a binding is named by a
        // word in the source, so every word in the source is tried as a
        // name: one that resolves after the engine has run, and not in a
        // fresh context, is a global the engine made. So is a word that
        // names one of the global object's own properties (a built-in such
        // as escape) but, after the engine has run, no longer reads it. The
        // engine's own const NetworkIsolation is the one it is allowed.
        const ran = vm.createContext({});
        vm.runInContext(src, ran);
        const fresh = vm.createContext({});
        const resolves = (context, name) => {
            try {
                return vm.runInContext('(() => { try { void ' + name + '; return true; } ' +
                    'catch (e) { if (e instanceof ReferenceError) return false; throw e; } })()', context);
            } catch (e) {
                if (e && e.name === 'SyntaxError') return false;   // a keyword, not a name
                throw e;
            }
        };
        const words = [...new Set(src.match(/[A-Za-z_$][\w$]*/g))];
        expect(words.length, 'sanity: the source was split into words').toBeGreaterThan(100);
        const builtIns = vm.runInContext('Object.getOwnPropertyNames(globalThis)', ran);
        const shadows = (name) => builtIns.includes(name) &&
            !vm.runInContext('Object.is(' + name + ', globalThis.' + name + ')', ran);
        const made = words.filter((w) => (resolves(ran, w) && !resolves(fresh, w)) || shadows(w)).sort();
        expect(made, 'no lexical global but the export').toEqual(['NetworkIsolation']);

        const ctx = { window: {} };
        vm.runInNewContext(src, ctx);
        expect(Object.keys(ctx.window)).toEqual(['NetworkIsolation']);
        expect(Object.keys(ctx), 'no property leaks onto the global object').toEqual(['window']);
    });

    // ── 2 ──────────────────────────────────────────────────────────────
    test('2: the building', () => {
        const B = NI.BUILDING;
        expect(B.controllers).toHaveLength(46);
        expect(B.nets).toHaveLength(5);
        expect(B.heads).toHaveLength(2);
        expect(B.levels).toHaveLength(5);
        expect(plain(B.eras)).toEqual([{ id: 1, name: 'Original build' }, { id: 2, name: 'East wing job' }]);
        expect(plain(B.levels)).toEqual([
            { id: 'R',  name: 'Roof',     lower: 'the roof' },
            { id: 'F3', name: 'Floor 3',  lower: 'floor 3' },
            { id: 'F2', name: 'Floor 2',  lower: 'floor 2' },
            { id: 'F1', name: 'Floor 1',  lower: 'floor 1' },
            { id: 'B',  name: 'Basement', lower: 'the basement' },
        ]);
        expect(plain(B.heads)).toEqual([
            { id: 'ROUTER', kind: 'router', level: 'F1', label: 'Router', short: 'the router', cap: 'The router', detail: 'trunks A, B and C' },
            { id: 'SWITCH', kind: 'switch', level: 'R',  label: 'Switch', short: 'the switch', cap: 'The switch', detail: 'the IP runs' },
        ]);
        expect(plain(B.nets)).toEqual([
            { id: 'A',   kind: 'mstp', topology: 'chain', head: 'ROUTER', title: 'Trunk A',  name: 'Trunk A',      wire: 'trunk', era: 1,
              route: ['108', '110', '112', '111', '109', '107', '307', '309', '311', '312', '310', '308'], history: {} },
            { id: 'B',   kind: 'mstp', topology: 'chain', head: 'ROUTER', title: 'Trunk B',  name: 'Trunk B',      wire: 'trunk', era: 2,
              route: ['101', '103', '105', '106', '104', '102', 'B-1', 'B-2',
                      '208', '210', '212', '211', '209', '207', '201', '203', '205', '206', '204', '202'],
              history: { 1: ['101', '103', '105', '106', '104', '102', '201', '203', '205', '206', '204', '202'] } },
            { id: 'C',   kind: 'mstp', topology: 'chain', head: 'ROUTER', title: 'Trunk C',  name: 'Trunk C',      wire: 'trunk', era: 1,
              route: ['301', '303', '305', '306', '304', '302'], history: {} },
            { id: 'IPC', kind: 'ip',   topology: 'chain', head: 'SWITCH', title: 'IP chain', name: 'the IP chain', wire: 'cable', era: 1,
              route: ['RTU-1', 'RTU-2', 'RTU-3', 'RTU-4'], history: {} },
            { id: 'IPR', kind: 'ip',   topology: 'ring',  head: 'SWITCH', title: 'IP ring',  name: 'the IP ring',  wire: 'cable', era: 1,
              route: ['AHU-1', 'AHU-2', 'AHU-3', 'AHU-4'], history: {} },
        ]);
        expect(B.nets.map((n) => n.route.length)).toEqual([12, 20, 6, 4, 4]);

        // Every row of the controller table, field by field and in building
        // order: the MAC rows included (on every trunk the MAC goes up with
        // the room number, so 107 is MAC 1 on Trunk A).
        expect(plain(B.controllers)).toEqual(expectedControllers());

        const c = checker();
        const onRoutes = {};
        B.nets.forEach((n) => n.route.forEach((id) => { (onRoutes[id] = onRoutes[id] || []).push(n.id); }));
        const cells = new Set();
        const addresses = {};
        for (const row of B.controllers) {
            c.check((onRoutes[row.id] || []).length === 1, () => row.id + ' is on ' + (onRoutes[row.id] || []).length + ' routes');
            c.check(onRoutes[row.id] && onRoutes[row.id][0] === row.net, () => row.id + ' says net ' + row.net + ' but its route is ' + onRoutes[row.id]);
            const cell = [row.level, row.wing, row.row, row.col].join(' ');
            c.check(!cells.has(cell), () => row.id + ' shares the cell ' + cell);
            cells.add(cell);
            const addr = row.net + ' ' + row.address;
            c.check(!addresses[addr], () => row.id + ' shares ' + row.address + ' on ' + row.net + ' with ' + addresses[addr]);
            addresses[addr] = row.id;
        }
        // Nothing on a route that is not a controller row.
        const ids = new Set(B.controllers.map((r) => r.id));
        Object.keys(onRoutes).forEach((id) => c.check(ids.has(id), () => id + ' is on a route and is not a controller'));
        finish(c, 46 * 4 + 46);

        // The same MAC on more than one trunk is the point.
        const mac3 = B.controllers.filter((r) => r.address === 'MAC 3').map((r) => r.id).sort();
        expect(mac3).toEqual(['103', '109', '303']);
        // On each trunk the MAC goes up with the room number, the boiler
        // panels last, so a MAC says no more about the wire than a number.
        for (const net of TRUNKS) {
            const rows = B.controllers.filter((r) => r.net === net);
            const byRoom = inRoomOrder(rows.map((r) => r.id)).map((id) => Number(ROW[id].address.replace('MAC ', '')));
            expect(byRoom, net + ': MACs in room order').toEqual(byRoom.slice().sort((a, b) => a - b));
        }

        expect(isDeepFrozen(B), 'BUILDING is deep-frozen').toBe(true);
        expect(Object.isFrozen(B.nets[1].history[1])).toBe(true);
    });

    // ── 3 ──────────────────────────────────────────────────────────────
    test('3: eras', () => {
        expect(plain(NI.routeAt('B', 1))).toEqual(['101', '103', '105', '106', '104', '102',
            '201', '203', '205', '206', '204', '202']);
        for (const net of NI.BUILDING.nets) {
            expect(plain(NI.routeAt(net.id, 2)), net.id + ' in era 2').toEqual(plain(net.route));
        }
        // Era 1 routes hold only controllers that went in in era 1.
        const added = {};
        NI.BUILDING.controllers.forEach((r) => { added[r.id] = r.added; });
        let seen = 0;
        for (const net of NI.BUILDING.nets) {
            for (const id of NI.routeAt(net.id, 1)) {
                expect(added[id], id + ' is on ' + net.id + ' in era 1').toBe(1);
                seen += 1;
            }
        }
        expect(seen, 'era 1 is the 46 less the eight the east wing job added').toBe(38);
        // routeAt hands back a copy: a caller cannot reach the frozen data.
        const r = NI.routeAt('A', 2);
        r.push('x');
        expect(NI.routeAt('A', 2)).toHaveLength(12);
    });

    // ── 4 ──────────────────────────────────────────────────────────────
    test('4: prints', () => {
        expect(plain(NI.BUILDING.prints)).toEqual({
            'asbuilt-a': { title: 'Trunk A drawing', legend: 'Trunk A, as built', style: 'a', drawnIn: 1,
                runs: [{ net: 'A', stations: ['ROUTER', '108', '110', '112', '111', '109', '107',
                                              '307', '309', '311', '312', '310', '308', 'END'] }] },
            'asbuilt-b': { title: 'Trunk B drawing', legend: 'Trunk B, as built after the east wing job', style: 'b', drawnIn: 2,
                runs: [{ net: 'B', stations: ['ROUTER', '101', '103', '105', '106', '104', '102', 'B-1', 'B-2',
                                              '208', '210', '212', '211', '209', '207',
                                              '201', '203', '205', '206', '204', '202', 'END'] }] },
            'asbuilt-c': { title: 'Trunk C drawing', legend: 'Trunk C, as built', style: 'c', drawnIn: 1,
                runs: [{ net: 'C', stations: ['ROUTER', '301', '303', '305', '306', '304', '302', 'END'] }] },
            'ip':        { title: 'IP drawing', legend: 'IP chain and IP ring, as built', style: 'ip', drawnIn: 1,
                runs: [{ net: 'IPC', stations: ['SWITCH', 'RTU-1', 'RTU-2', 'RTU-3', 'RTU-4', 'END'] },
                       { net: 'IPR', stations: ['SWITCH', 'AHU-1', 'AHU-2', 'AHU-3', 'AHU-4', 'SWITCH'] }] },
            'orig-b':    { title: 'Original drawing', legend: 'Original controls drawing (before the east wing job)', style: 'orig', drawnIn: 1,
                runs: [{ net: 'B', stations: ['ROUTER', '101', '103', '105', '106', '104', '102',
                                              '201', '203', '205', '206', '204', '202', 'END'] }] },
            'retro-b':   { title: 'Retrofit sketch', legend: 'Retrofit sketch (east wing and boiler room)', style: 'retro', drawnIn: 2,
                runs: [{ net: 'B', stations: [{ open: 'from existing trunk' }, 'B-1', 'B-2',
                                              '208', '210', '212', '211', '209', '207', { open: 'to existing trunk' }] }] },
        });

        // Each print: whether it is honest, and whether it is complete.
        const table = {
            'asbuilt-a': [true, true], 'asbuilt-b': [true, true], 'asbuilt-c': [true, true], 'ip': [true, true],
            'orig-b': [true, false], 'retro-b': [true, false],
        };
        expect(Object.keys(NI.BUILDING.prints).sort()).toEqual(Object.keys(table).sort());
        for (const [id, [honest, complete]] of Object.entries(table)) {
            expect(NI.printHonest(id), id + ' honest').toBe(honest);
            expect(NI.printComplete(id), id + ' complete').toBe(complete);
            // A print object answers the same as its id.
            expect(NI.printHonest(plain(NI.BUILDING.prints[id])), id + ' honest, as an object').toBe(honest);
            expect(NI.printComplete(plain(NI.BUILDING.prints[id])), id + ' complete, as an object').toBe(complete);
        }

        // No level may offer a print that is not honest. Levels 1 to 3
        // offer only complete ones. Every print a level offers is a print.
        let offered = 0;
        for (const level of NI.LEVELS) {
            const prints = level.evidence.filter((e) => e !== 'list' && e !== 'addresses');
            expect(prints.length, 'level ' + level.id + ' offers prints').toBeGreaterThan(0);
            for (const id of prints) {
                expect(Object.prototype.hasOwnProperty.call(NI.BUILDING.prints, id), id + ' is a print').toBe(true);
                expect(NI.printHonest(id), 'level ' + level.id + ' offers ' + id + ', which must be honest').toBe(true);
                if (LEVEL_IDS.indexOf(level.id) !== -1) {
                    expect(NI.printComplete(id), 'level ' + level.id + ' offers ' + id + ', which must be complete').toBe(true);
                }
                offered += 1;
            }
        }
        expect(offered, 'one drawing at Level 1, four at Levels 2 and 3').toBe(1 + 4 + 4);
    });

    // ── 5 ──────────────────────────────────────────────────────────────
    test('5: probes on honesty', () => {
        // Probe 2. Each probe is a doctored copy that must fail, so a
        // check that always said "honest" could not pass this test.
        const asbuiltB = plain(NI.BUILDING.prints['asbuilt-b']);
        expect(NI.printHonest(asbuiltB), 'the copy is honest before it is doctored').toBe(true);

        // Two stations swapped: every swap of two controller stations.
        const st = asbuiltB.runs[0].stations;
        const c = checker();
        for (let i = 1; i < st.length - 1; i++) {
            for (let j = i + 1; j < st.length - 1; j++) {
                const copy = plain(asbuiltB);
                const s = copy.runs[0].stations;
                const t = s[i]; s[i] = s[j]; s[j] = t;
                c.check(NI.printHonest(copy) === false, () => 'asbuilt-b with ' + st[i] + ' and ' + st[j] + ' swapped is honest');
                c.check(NI.printComplete(copy) === false, () => 'asbuilt-b with ' + st[i] + ' and ' + st[j] + ' swapped is complete');
            }
        }
        // Every pair of the 20 controller stations, two checks each.
        finish(c, 190 * 2);

        // A run of one controller between two open markers, on the wrong net.
        const lone = { title: 'Probe', legend: 'Probe', style: 'probe', drawnIn: 2,
            runs: [{ net: 'B', stations: [{ open: 'x' }, '305', { open: 'y' }] }] };
        expect(NI.printHonest(lone), '305 is not on Trunk B').toBe(false);
        // The same shape with a controller that is on Trunk B is honest and not complete.
        const fair = plain(lone);
        fair.runs[0].stations[1] = '209';
        expect(NI.printHonest(fair)).toBe(true);
        expect(NI.printComplete(fair)).toBe(false);

        // An 'END' that is not straight after the run's last controller.
        const shortEnd = plain(NI.BUILDING.prints['asbuilt-c']);
        shortEnd.runs[0].stations = ['ROUTER', '301', '303', '305', 'END'];
        expect(NI.printHonest(shortEnd), 'Trunk C does not end at 305').toBe(false);
        // The same stations without the END are honest: the probe fails on the END alone.
        shortEnd.runs[0].stations = ['ROUTER', '301', '303', '305'];
        expect(NI.printHonest(shortEnd)).toBe(true);

        // orig-b: honest, and not complete.
        expect(NI.printHonest('orig-b')).toBe(true);
        expect(NI.printComplete('orig-b')).toBe(false);
        // The same stations dated era 2 are not honest: 102 does not lead to 201 now.
        const redated = plain(NI.BUILDING.prints['orig-b']);
        redated.drawnIn = 2;
        expect(NI.printHonest(redated)).toBe(false);

        // The quote, and a copy with room 106 added to its list.
        expect(plain(NI.BUILDING.quotes)).toEqual({
            'owner-east-wing': {
                who: 'Building owner',
                text: 'The east wing boxes went in the same winter as the new boilers. Same crew did both.',
                asserts: [{ sameEra: ['207', '208', '209', '210', '211', '212', 'B-1', 'B-2'] }],
            },
        });
        expect(NI.quoteHolds('owner-east-wing')).toBe(true);
        const quote = plain(NI.BUILDING.quotes['owner-east-wing']);
        expect(NI.quoteHolds(quote)).toBe(true);
        quote.asserts[0].sameEra.push('106');
        expect(NI.quoteHolds(quote), 'room 106 went in in era 1').toBe(false);
    });

    // ── 6 ──────────────────────────────────────────────────────────────
    test('6: rng, splitsFor', () => {
        const next = NI.rng(1);
        expect(next()).toBe(0.6270739405881613);
        expect(next()).toBe(0.002735721180215478);
        expect(next()).toBe(0.5274470399599522);
        expect([1, 2, 6, 12, 20].map((n) => NI.splitsFor(n))).toEqual([0, 1, 3, 4, 5]);
        // seed >>> 0: a seed is read as an unsigned 32-bit value.
        expect(NI.rng(4294967297)()).toBe(0.6270739405881613);
    });

    // ── 7 ──────────────────────────────────────────────────────────────
    test('7: listText', () => {
        // A set, in room order whatever order it is given in: rooms by
        // ascending number, then the units and panels in building order.
        const table = [
            [['209', '207', '201', '203', '205', '206', '204', '202'], '201 to 207 and 209'],
            [['101', '103', '105', '106', '104', '102', 'B-1', 'B-2', '208'], '101 to 106, 208, B-1 and B-2'],
            [['B-2', '208', '210', '212', '211', '209', '207', '201', '203', '205', '206', '204', '202'], '201 to 212 and B-2'],
            [['101', '103', '105', '106', '104'], '101 and 103 to 106'],
            [['208', '207'], '207 and 208'],
            [['RTU-4', 'RTU-3'], 'RTU-3 and RTU-4'],
            [['311'], '311'],
        ];
        for (const [ids, text] of table) {
            expect(NI.listText(ids), ids.join(' ')).toBe(text);
            expect(specSetText(ids), 'the written-out rule, ' + ids.join(' ')).toBe(text);
        }
        // Every stretch of every trunk's wire, the sets a split sentence
        // names, reads as the written-out rule has it.
        const c = checker();
        let stretches = 0;
        for (const net of TRUNKS) {
            const route = routeOf(net);
            for (let lo = 0; lo < route.length; lo++) {
                for (let hi = lo; hi < route.length; hi++) {
                    const ids = route.slice(lo, hi + 1);
                    stretches += 1;
                    c.check(NI.listText(ids) === specSetText(ids), () => net + ' ' + ids.join(' ') + ': ' + NI.listText(ids));
                }
            }
        }
        finish(c, stretches);
        expect(stretches).toBe(78 + 210 + 21);
    });

    // ── 8 ──────────────────────────────────────────────────────────────
    test('8: printText, notes', () => {
        // A drawing read out gives the wire's ORDER, so it stays in wire
        // order: with rooms numbered odd and even, a wing reads out one
        // room at a time (no run of three goes up or down by one).
        expect(NI.printText('asbuilt-a')).toBe(
            'Trunk A drawing: the router, 108, 110, 112, 111, 109, 107, up the riser to floor 3, 307, 309, 311, 312, 310, 308, end of run.');
        expect(NI.printText('asbuilt-b')).toBe(
            'Trunk B drawing: the router, 101, 103, 105, 106, 104, 102, down the riser to the basement, B-1, B-2, up the riser to floor 2, ' +
            '208, 210, 212, 211, 209, 207, 201, 203, 205, 206, 204, 202, end of run.');
        expect(NI.printText('asbuilt-c')).toBe(
            'Trunk C drawing: the router, up the riser to floor 3, 301, 303, 305, 306, 304, 302, end of run.');
        expect(NI.printText('ip')).toBe(
            'IP drawing: the switch, RTU-1 to RTU-4, end of run. Then the switch, AHU-1 to AHU-4, back to the switch.');
        expect(NI.printText('retro-b')).toBe(
            'Retrofit sketch: from existing trunk, B-1, B-2, up the riser to floor 2, 208, 210, 212, 211, 209, 207, to existing trunk.');
        // A drawing's words join with commas only: no 'and' anywhere.
        for (const id of Object.keys(NI.BUILDING.prints)) {
            expect(NI.printText(id), id).not.toMatch(/\band\b/);
        }

        // A storey is "this floor", never "this level", which the page
        // keeps for the game's levels.
        const all = ['asbuilt-a', 'asbuilt-b', 'asbuilt-c', 'ip'];
        expect(plain(NI.notes('F1', all))).toEqual([
            'Trunk A drawing: goes up the riser to floor 3.',
            'Trunk B drawing: goes down the riser to the basement.',
            'Trunk B drawing: also passes up the riser here, from the basement to floor 2.',
            'Trunk C drawing: goes up the riser to floor 3.',
            'IP drawing: nothing on this floor.',
        ]);
        expect(plain(NI.notes('F2', all))).toEqual([
            'Trunk A drawing: only passes through the riser on this floor.',
            'Trunk B drawing: comes up the riser from the basement.',
            'Trunk C drawing: only passes through the riser on this floor.',
            'IP drawing: nothing on this floor.',
        ]);
        expect(plain(NI.notes('R', all))).toEqual([
            'Trunk A drawing: nothing on this floor.',
            'Trunk B drawing: nothing on this floor.',
            'Trunk C drawing: nothing on this floor.',
        ]);
        // No note on any floor, for any set of the four prints, says "level".
        let noteSets = 0;
        let noteLines = 0;
        let floorLines = 0;
        for (const L of NI.BUILDING.levels.map((l) => l.id)) {
            for (let mask = 1; mask < 16; mask++) {
                const ids = all.filter((id, i) => mask & (1 << i));
                const words = plain(NI.notes(L, ids));
                expect(words.filter((t) => /\blevel\b/i.test(t)), L + ' ' + ids.join(' ')).toEqual([]);
                noteSets += 1;
                noteLines += words.length;
                floorLines += words.filter((t) => / on this floor\.$/.test(t)).length;
            }
        }
        expect(noteSets).toBe(5 * 15);
        expect(noteLines).toBeGreaterThan(0);
        expect(floorLines, 'notes that say "on this floor"').toBeGreaterThan(0);
        // In the order of printIds, and nothing for a print not named.
        expect(plain(NI.notes('F2', ['ip', 'asbuilt-b']))).toEqual([
            'IP drawing: nothing on this floor.',
            'Trunk B drawing: comes up the riser from the basement.',
        ]);
        expect(plain(NI.notes('F1', []))).toEqual([]);
    });

    // ── 9 ──────────────────────────────────────────────────────────────
    test('9: deals', () => {
        // (d1 and d2 are the deals of Levels 2 and 3, the two levels there
        // were before Level 1 went in front; test 29 has Level 1's.)
        const d1 = plain(NI.deals(2));
        const d2 = plain(NI.deals(3));
        expect(d1).toHaveLength(34);
        expect(d2).toHaveLength(109 + 35 + 3);
        expect(plain(NI.deals(1))).toHaveLength(10);

        // By kind, in deck order, each kind's range written out by hand.
        // The next block derives the same list with specRange.
        const want1 = [];
        for (const [net, hi] of [['A', 10], ['B', 18], ['C', 4], ['IPC', 2]]) {
            for (let at = 1; at <= hi; at++) want1.push(fault('break', net, at));
        }
        expect(d1).toEqual(want1);
        const want2 = [];
        for (const [kind, lo, his] of [['break', 1, [10, 18, 4]], ['trunk-dark', 0, [0, 0, 0]], ['port', 0, [0, 0, 0]],
            ['unpowered', 0, [10, 18, 4]], ['card', 0, [10, 18, 4]], ['talker', 0, [11, 19, 5]]]) {
            TRUNKS.forEach((net, i) => { for (let at = lo; at <= his[i]; at++) want2.push(fault(kind, net, at)); });
        }
        want2.push(fault('router', null, null));
        expect(d2).toEqual(want2);
        const byKind = (list) => list.reduce((o, f) => { o[f.kind] = (o[f.kind] || 0) + 1; return o; }, {});
        expect(byKind(d2)).toEqual({ 'break': 32, 'trunk-dark': 3, 'port': 3, 'unpowered': 35, 'card': 35, 'talker': 38, 'router': 1 });
        // The card added exactly its own 35 and the failed port its own 3:
        // without them, the 109 there were before, in the order they were
        // in. The ports sit at the trunk-dark faults' places, one a trunk.
        expect(d2.filter((f) => f.kind !== 'card' && f.kind !== 'port')).toHaveLength(109);
        expect(d2.filter((f) => f.kind === 'card').map((f) => f.net + ' ' + f.at))
            .toEqual(d2.filter((f) => f.kind === 'unpowered').map((f) => f.net + ' ' + f.at));
        expect(d2.filter((f) => f.kind === 'port').map((f) => f.net + ' ' + f.at))
            .toEqual(d2.filter((f) => f.kind === 'trunk-dark').map((f) => f.net + ' ' + f.at));
        expect(d2.filter((f) => f.kind === 'port').map((f) => f.net + ' ' + f.at)).toEqual(['A 0', 'B 0', 'C 0']);

        // Equal to the list derived from DECKS by the range rule: the
        // 'alone' card made its two kinds, 'unpowered' then 'card', and the
        // 'whole' card its two, 'trunk-dark' then 'port'.
        for (const level of LEVEL_IDS) {
            const derived = [];
            const seen = [];
            for (const card of SPEC_DECKS[level]) {
                if (seen.some((c) => c.kind === card.kind && c.net === card.net)) continue;
                seen.push(card);
                for (const kind of card.kind === 'alone' ? ALONE : card.kind === 'whole' ? WHOLE : [card.kind]) {
                    for (const net of card.net === 'trunk' ? TRUNKS : [card.net]) {
                        const rg = specRange(kind, net);
                        if (!rg) { derived.push(fault(kind, net, null)); continue; }
                        for (let at = rg[0]; at <= rg[1]; at++) derived.push(fault(kind, net, at));
                    }
                }
            }
            expect(plain(NI.deals(level)), 'level ' + level + ' from DECKS').toEqual(derived);
        }

        // Every `at` in range, read against the building's own routes.
        const c = checker();
        const len = {};
        NI.BUILDING.nets.forEach((n) => { len[n.id] = n.route.length; });
        for (const f of d1.concat(d2)) {
            const n = len[f.net];
            if (f.kind === 'router') c.check(f.net === null && f.at === null, () => faultText(f));
            else if (f.kind === 'break') c.check(f.at >= 1 && f.at <= n - 2, () => faultText(f));
            else if (isWhole(f.kind)) c.check(f.at === 0, () => faultText(f));
            else if (isAlone(f.kind)) c.check(f.at >= 0 && f.at <= n - 2, () => faultText(f));
            else if (f.kind === 'talker') c.check(f.at >= 0 && f.at <= n - 1, () => faultText(f));
            else c.check(false, () => 'unknown kind ' + faultText(f));
        }
        finish(c, 34 + 109 + 35 + 3);
        // No IP fault at Level 3, and Level 2 holds only breaks.
        expect(d2.some((f) => f.net === 'IPC' || f.net === 'IPR')).toBe(false);
        expect(d1.every((f) => f.kind === 'break')).toBe(true);

        // Two of the rules are claims about what the game deals, so
        // each is swept over every deal of its level and over every call
        // the first SEEDS shifts deal, by the fault and by what the
        // opening view shows. Level 2's rule 3: "The break is never on the
        // IP ring." Level 3's rule 3: "The fault is never on an IP run."
        expect(NI.LEVELS[1].rules[2]).toContain('The break is never on the IP ring.');
        expect(NI.LEVELS[2].rules[2]).toContain('The fault is never on an IP run.');
        const IP_RING = routeOf('IPR');
        const IP_RUNS = routeOf('IPC').concat(IP_RING);
        const ring = checker();
        const runs = checker();
        let ringDeals = 0;
        let runDeals = 0;
        const sweep = (level, f, where) => {
            const v = NI.view(NI.shiftFrom(level, [[f]]));
            const status = {};
            v.devices.forEach((d) => { status[d.id] = d.status; });
            if (level === 2) {
                ringDeals += 1;
                ring.check(f.kind === 'break' && f.net !== 'IPR', () => where + ': a break on the IP ring');
                ring.check(IP_RING.every((id) => status[id] === 'online'), () => where + ': an IP ring controller is not online');
            } else {
                runDeals += 1;
                runs.check(f.net !== 'IPC' && f.net !== 'IPR', () => where + ': a fault on an IP run');
                runs.check(IP_RUNS.every((id) => status[id] === 'online'), () => where + ': an IP run controller is not online');
            }
        };
        for (const level of [2, 3]) {
            NI.deals(level).forEach((f) => sweep(level, f, 'L' + level + ' deal ' + faultText(f)));
            for (let seed = 0; seed < SEEDS; seed++) {
                NI.newShift(level, seed).calls.forEach((k, i) => sweep(level, k.faults[0], 'L' + level + ' seed ' + seed + ' call ' + (i + 1)));
            }
        }
        expect(ringDeals, 'Level 2 deals and dealt calls swept').toBe(34 + SEEDS * 6);
        expect(runDeals, 'Level 3 deals and dealt calls swept').toBe(109 + 35 + 3 + SEEDS * 6);
        finish(ring, 2 * ringDeals);
        finish(runs, 2 * runDeals);

        // Level 3's rules 3 and 5 are claims about every deal too. Rule 3:
        // every fault is one of the five things named, and its right name
        // is one of the level's names. Rule 5: one whole trunk offline,
        // the other trunks online, is a failed port or a break before the
        // first controller, and every deal that opens on that picture is
        // one of the two; a stop at the trunk's first controller finds
        // every such break and no failed port.
        expect(NI.LEVELS[2].rules[2]).toContain('One of five things is wrong on a call');
        expect(NI.LEVELS[2].rules[4]).toContain('is one of two things: its port has failed, or its cable has a break before the first controller.');
        expect(NI.LEVELS[2].rules[4]).toContain('On one whole trunk offline make the router your first stop: a stop at its first controller finds a break before it, and cannot find a failed port.');
        const r5 = checker();
        let wholePictures = 0;
        for (const f of d2) {
            r5.check(NI.LEVELS[2].names.indexOf(specRightName(f)) !== -1, () => faultText(f) + ': its right name is not offered');
            const v = NI.view(NI.shiftFrom(3, [[f]]));
            const off = v.devices.filter((d) => d.status === 'offline').map((d) => d.id);
            const flaky = v.devices.some((d) => d.status === 'flaky');
            const wholeTrunk = TRUNKS.find((t) => off.length === routeOf(t).length && routeOf(t).every((id) => off.indexOf(id) !== -1));
            const isWholePicture = !flaky && wholeTrunk !== undefined;
            r5.check(isWholePicture === isWhole(f.kind), () => faultText(f) + ': one whole trunk offline is ' + isWholePicture);
            if (!isWholePicture) continue;
            wholePictures += 1;
            r5.check(f.net === wholeTrunk && f.at === 0, () => faultText(f) + ': not on the trunk the picture shows');
            const first = NI.act(namedShift(3, f), routeOf(f.net)[0]);
            r5.check(first.code === (f.kind === 'trunk-dark' ? 'found' : 'cable-fine'), () => faultText(f) + ': the first controller says ' + first.code);
        }
        finish(r5, 147 + 147 + 6 * 2);
        expect(wholePictures, 'three trunk-dark deals and three port deals').toBe(6);
    });

    // ── 10 ─────────────────────────────────────────────────────────────
    test('10: newShift', () => {
        expect(plain(NI.OPENING)).toEqual({ 1: 9, 2: 36, 3: 291 });

        // The three opening shifts, written out in full. Level 1's seed is
        // the smallest whose first call is the break between 112 and 111
        // on Trunk A: the first offline controller on the wire is 111,
        // while the lowest room offline is 107 and the highest 312, so
        // neither number points at the break (test 29 proves 9 is the
        // smallest). Levels 2 and 3 keep the seeds they opened on as
        // Levels 1 and 2. A call on Level 3, the level with names, also
        // carries `maybe`; a call on Levels 1 and 2 does not.
        const call = (kind, net, at, named) => ({
            faults: [{ kind, net, at }], named, wrong: [], stops: 0, splits: 0, idle: 0, stopped: [],
            split: null, lastSplit: null, suspects: null, solved: false, found: null, last: null,
        });
        const call3 = (kind, net, at) => Object.assign(call(kind, net, at, false), { maybe: false });
        expect(plain(NI.newShift(1, NI.OPENING[1]))).toEqual({
            level: 1, seed: 9, index: 0,
            calls: [
                call('break', 'A', 3, true),        // between 112 and 111
                call('break', 'A', 2, true),        // between 110 and 112
                call('break', 'A', 7, true),        // between 307 and 309
                call('break', 'A', 4, true),        // between 111 and 109
                call('break', 'A', 5, true),        // between 109 and 107
                call('break', 'A', 8, true),        // between 309 and 311
            ],
        });
        expect(plain(NI.newShift(2, NI.OPENING[2]))).toEqual({
            level: 2, seed: 36, index: 0,
            calls: [
                call('break', 'B', 11, true),       // between 212 and 211, the mockup's own place on the wire
                call('break', 'B', 14, true),       // between 207 and 201
                call('break', 'A', 6, true),        // between 107 and 307
                call('break', 'A', 1, true),        // between 108 and 110
                call('break', 'C', 1, true),        // between 301 and 303
                call('break', 'IPC', 2, true),      // between RTU-2 and RTU-3
            ],
        });
        expect(plain(NI.newShift(3, NI.OPENING[3]))).toEqual({
            level: 3, seed: 291, index: 0,
            calls: [
                call3('unpowered', 'B', 2),         // room 105, without power
                call3('port', 'A', 0),              // Trunk A's port: draw 19 is below one half
                call3('router', null, null),
                call3('break', 'B', 13),            // between 209 and 207
                call3('break', 'A', 10),            // between 312 and 310
                call3('talker', 'B', 14),           // room 201
            ],
        });
        // The parenthetical rooms above, read off the routes.
        const route = (net) => NI.routeAt(net, 2);
        expect([route('B')[10], route('B')[11]]).toEqual(['212', '211']);
        expect([route('B')[13], route('B')[14]]).toEqual(['207', '201']);
        expect([route('A')[5], route('A')[6]]).toEqual(['107', '307']);
        expect([route('A')[0], route('A')[1]]).toEqual(['108', '110']);
        expect([route('C')[0], route('C')[1]]).toEqual(['301', '303']);
        expect([route('B')[12], route('B')[13]]).toEqual(['209', '207']);
        expect([route('A')[9], route('A')[10]]).toEqual(['312', '310']);
        expect(route('B')[2]).toBe('105');
        expect(route('B')[14]).toBe('201');

        // seed >>> 0
        expect(canon(NI.newShift(2, 36 + 4294967296))).toBe(canon(NI.newShift(2, 36)));
        expect(NI.newShift(3, -1).seed).toBe(4294967295);

        const c = checker();
        const deals = { 2: NI.deals(2).map(faultText), 3: NI.deals(3).map(faultText) };
        const stepped = { 2: 0, 3: 0 };
        const steppedSeeds = { 2: 0, 3: 0 };
        const rotated = { 2: 0, 3: 0 };
        const reach = { 2: new Set(), 3: new Set() };
        const reachedBy = { 2: null, 3: null };
        const pictures = { 2: new Set(), 3: new Set() };
        const picturedBy = { 2: null, 3: null };
        const pictureCount = { 2: 34, 3: 109 };
        const lone = {};
        const whole = {};
        for (const level of [2, 3]) {
            for (let seed = 0; seed < SEEDS; seed++) {
                const shift = NI.newShift(level, seed);
                if (seed < 4) c.check(canon(shift) === canon(NI.newShift(level, seed)), () => 'L' + level + ' seed ' + seed + ' twice');
                c.check(shift.level === level && shift.seed === seed && shift.index === 0 && shift.calls.length === 6,
                    () => 'L' + level + ' seed ' + seed + ' shape');
                const faults = shift.calls.map((k) => k.faults);
                c.check(faults.every((list) => list.length === 1), () => 'L' + level + ' seed ' + seed + ' one fault a call');
                const fs1 = faults.map((list) => list[0]);
                const texts = fs1.map(faultText);
                c.check(new Set(texts).size === 6, () => 'L' + level + ' seed ' + seed + ' repeats a fault: ' + texts);
                c.check(texts.every((t) => deals[level].indexOf(t) !== -1), () => 'L' + level + ' seed ' + seed + ' deals outside deals(): ' + texts);
                c.check(fs1.every((f) => f.net !== 'IPC' && f.net !== 'IPR') || level === 2,
                    () => 'L3 seed ' + seed + ' puts a fault on an IP run');
                c.check(shift.calls.every((k) => k.named === (level === 2)), () => 'L' + level + ' seed ' + seed + ' named');

                // The deck's make-up.
                const count = (pred) => fs1.filter(pred).length;
                if (level === 2) {
                    c.check(count((f) => f.kind === 'break') === 6 &&
                        count((f) => f.net === 'A') === 2 && count((f) => f.net === 'B') === 2 &&
                        count((f) => f.net === 'C') === 1 && count((f) => f.net === 'IPC') === 1,
                        () => 'L2 seed ' + seed + ' make-up: ' + texts);
                } else {
                    const breaks = fs1.filter((f) => f.kind === 'break');
                    c.check(breaks.length === 2 && count((f) => isWhole(f.kind)) === 1 &&
                        count((f) => isAlone(f.kind)) === 1 && count((f) => f.kind === 'talker') === 1 &&
                        count((f) => f.kind === 'router') === 1,
                        () => 'L3 seed ' + seed + ' make-up: ' + texts);
                    c.check(fs1.every((f) => f.kind === 'router' || TRUNKS.indexOf(f.net) !== -1),
                        () => 'L3 seed ' + seed + ' off the trunks: ' + texts);
                    c.check(breaks.length === 2 && breaks[0].net !== breaks[1].net,
                        () => 'L3 seed ' + seed + ' two breaks on one trunk: ' + texts);
                }

                // Reach: which seed first completes the level's deals, and,
                // with a comm card counted as the controller without power
                // it looks like and a failed port as the break before the
                // first controller it looks like, its pictures.
                texts.forEach((t) => reach[level].add(t));
                if (reachedBy[level] === null && reach[level].size === deals[level].length) reachedBy[level] = seed;
                const asPictured = (f) => (f.kind === 'card' ? fault('unpowered', f.net, f.at)
                    : f.kind === 'port' ? fault('trunk-dark', f.net, f.at) : f);
                fs1.forEach((f) => pictures[level].add(faultText(asPictured(f))));
                if (picturedBy[level] === null && pictures[level].size === pictureCount[level]) picturedBy[level] = seed;

                // The two repair loops: re-derive each card's raw draw. Then
                // the eighteenth draw, the lone card's kind, and the
                // nineteenth, the whole-trunk card's kind, made after the
                // seventeen that set every net and `at`.
                const next = NI.rng(seed);
                const deck = SPEC_DECKS[level].slice();
                for (let i = deck.length - 1; i >= 1; i--) {
                    const j = Math.floor(next() * (i + 1));
                    const t = deck[i]; deck[i] = deck[j]; deck[j] = t;
                }
                const raw = deck.map((card) => ({ card, r1: next(), r2: next() }));
                const loneKind = next() < 0.5 ? 'unpowered' : 'card';
                const wholeKind = next() < 0.5 ? 'port' : 'trunk-dark';
                let seedStepped = false;
                raw.forEach(({ card, r1, r2 }, k) => {
                    const got = fs1[k];
                    const kind = card.kind === 'alone' ? loneKind : card.kind === 'whole' ? wholeKind : card.kind;
                    if (card.kind === 'alone') lone[got.kind] = (lone[got.kind] || 0) + 1;
                    if (card.kind === 'whole') whole[got.kind] = (whole[got.kind] || 0) + 1;
                    c.check(got.kind === kind, () => 'L' + level + ' seed ' + seed + ' call ' + (k + 1) + ' is not its card');
                    if (card.net === 'trunk') {
                        if (got.net !== TRUNKS[Math.floor(r1 * 3)]) rotated[level] += 1;
                    } else {
                        c.check(got.net === card.net, () => 'L' + level + ' seed ' + seed + ' call ' + (k + 1) + ' net');
                    }
                    const rg = specRange(got.kind, got.net);
                    if (rg && got.at !== rg[0] + Math.floor(r2 * (rg[1] - rg[0] + 1))) {
                        stepped[level] += 1;
                        seedStepped = true;
                    }
                });
                if (seedStepped) steppedSeeds[level] += 1;
            }
        }
        finish(c);

        // Seeds 0 to 37 between them deal every Level 2 fault and 0 to 36
        // do not. Seeds 0 to 171 deal every Level 3 picture (109 of them,
        // a comm card counted as the controller without power it looks
        // like, and a failed port as the break before the first controller)
        // and 0 to 170 do not, as they dealt every Level 3 fault before the
        // card. With the card's 35 and the port's 3 their own faults, seeds
        // 0 to 496 deal all 147 and 0 to 495 do not.
        expect(reachedBy[2]).toBe(37);
        expect(picturedBy[2]).toBe(37);
        expect(picturedBy[3]).toBe(171);
        expect(reachedBy[3]).toBe(496);
        // The eighteenth draw: about half and half over 2000 shifts. The
        // nineteenth, the whole-trunk card's kind, the same.
        expect(lone).toEqual({ unpowered: 952, card: 1048 });
        expect(whole).toEqual({ port: 1002, 'trunk-dark': 998 });

        // Both repair loops ran, each on its own level only.
        expect(stepped[2]).toBeGreaterThan(0);
        expect(rotated[3]).toBeGreaterThan(0);
        expect(stepped[2]).toBe(310);
        expect(steppedSeeds[2]).toBe(303);
        expect(rotated[3]).toBe(673);
        expect(stepped[3]).toBe(0);
        expect(rotated[2]).toBe(0);
    });

    // ── 11 ─────────────────────────────────────────────────────────────
    test('11: nextShift', () => {
        // "New shift" never opens on the picture the player just saw first:
        // a controller without power and one with a failed comm card at the
        // same spot are the same picture, and so are a failed port and a
        // break before the first controller on one trunk, so each pair
        // counts as the same call.
        const picture = (f) => faultText(f.kind === 'card' ? fault('unpowered', f.net, f.at)
            : f.kind === 'port' ? fault('trunk-dark', f.net, f.at) : f);
        const c = checker();
        const largest = { 2: 0, 3: 0 };
        for (const level of [2, 3]) {
            for (let seed = 0; seed < SEEDS; seed++) {
                const prev = NI.newShift(level, seed);
                c.check(canon(NI.nextShift(level, seed, null)) === canon(prev), () => 'L' + level + ' seed ' + seed + ' with prev null');
                const got = NI.nextShift(level, seed, prev);
                c.check(picture(got.calls[0].faults[0]) !== picture(prev.calls[0].faults[0]),
                    () => 'L' + level + ' seed ' + seed + ' opens on the same call');
                c.check(got.seed > seed, () => 'L' + level + ' seed ' + seed + ' did not step: ' + got.seed);
                // It carries the seed it was really dealt from.
                c.check(canon(got) === canon(NI.newShift(level, got.seed)), () => 'L' + level + ' seed ' + seed + ' carries the wrong seed');
                largest[level] = Math.max(largest[level], got.seed - seed);
            }
        }
        finish(c, 2 * SEEDS * 4);
        expect(largest[2]).toBe(3);
        expect(largest[3]).toBe(4);

        const open1 = NI.newShift(2, NI.OPENING[2]);
        const open2 = NI.newShift(3, NI.OPENING[3]);
        expect(NI.nextShift(2, 36, open1).seed).toBe(37);
        expect(NI.nextShift(2, 54, open1).seed).toBe(55);
        expect(NI.nextShift(3, 291, open2).seed).toBe(292);
        expect(NI.nextShift(2, 7, open1).seed).toBe(7);
        expect(NI.nextShift(3, 7, open2).seed).toBe(7);
        expect(canon(NI.nextShift(2, 36, open1))).toBe(canon(NI.newShift(2, 37)));
        // The picture, not the fault: seed 625 opens Level 3 on C 2 without
        // power and seed 626 on C 2 with a failed comm card, a different
        // fault and the same picture, so New shift from 625 steps over 626.
        expect(faultText(NI.newShift(3, 625).calls[0].faults[0])).toBe('unpowered C 2');
        expect(faultText(NI.newShift(3, 626).calls[0].faults[0])).toBe('card C 2');
        expect(NI.nextShift(3, 625, NI.newShift(3, 625)).seed).toBe(627);
        // The same for the two whole kinds: seed 337 opens Level 3 on Trunk
        // C's failed port and seed 338 on a break before 301, the same
        // picture, so New shift from 337 steps over 338.
        expect(faultText(NI.newShift(3, 337).calls[0].faults[0])).toBe('port C 0');
        expect(faultText(NI.newShift(3, 338).calls[0].faults[0])).toBe('trunk-dark C 0');
        expect(NI.nextShift(3, 337, NI.newShift(3, 337)).seed).toBe(339);
    });

    // ── 12 ─────────────────────────────────────────────────────────────
    test('12: the view hides', () => {
        const c = checker();
        // Plain data, exactly: same types, same keys, nothing JSON would
        // drop or change (undefined, a function, NaN).
        const samePlain = (a, b) => {
            if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => samePlain(x, b[i]));
            if (a && typeof a === 'object') {
                if (!b || typeof b !== 'object' || Array.isArray(b)) return false;
                const ka = Object.keys(a);
                return ka.length === Object.keys(b).length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && samePlain(a[k], b[k]));
            }
            return a === b;
        };
        let views = 0;
        // `earned` is the suspects the player has earned so far, worked out
        // here from the split rules, not read from the view: none before a
        // split that narrows. A device carries a mark, and its spoken name a
        // mark's suffix, exactly when it is one of those, and that mark is
        // 'suspect': no found mark before the call is closed, and no
        // suspect mark before the first split that narrows.
        const hides = (v, where, earned) => {
            views += 1;
            const own = earned || [];
            const keys = allKeys(v, new Set());
            c.check(!keys.has('fault') && !keys.has('faults') && !keys.has('at'), () => where + ': a key that names the fault');
            c.check(v.marks.length === 0, () => where + ': marks before the call is closed');
            c.check(v.shift.par === null && v.shift.target === null, () => where + ': par or target before the shift is done');
            const unearned = v.devices.filter((d) => d.mark !== (own.indexOf(d.id) !== -1 ? 'suspect' : null) ||
                /, (suspect|found)$/.test(d.aria) !== (own.indexOf(d.id) !== -1));
            c.check(unearned.length === 0, () => where + ': marks the player has not earned (or earned and not shown): ' +
                unearned.map((d) => d.id + ' ' + d.mark + ' "' + d.aria + '"').join('; '));
            c.check(samePlain(v, JSON.parse(JSON.stringify(v))), () => where + ': not plain data');
        };
        // What the engine hands back is a copy. unchanged() tramples every
        // view, readout and truth() list it gets, and kept() tramples a
        // result, so a value the engine shares with the shift shows up as a
        // changed shift.
        const unchanged = (shift, where) => {
            const before = canon(shift);
            trample(NI.view(shift));
            DEVICE_ORDER.forEach((id) => trample(NI.describe(shift, id)));
            trample(NI.describe(shift, null));
            trample(NI.truth(shift));
            c.check(canon(shift) === before, () => where + ': view, describe or truth changed the shift, or shares a value with it');
        };
        let kept = 0;
        const keeps = (shift, r, where) => {
            kept += 1;
            const after = canon(shift);
            trample(r);
            c.check(canon(shift) === after, () => where + ': the result shares a value with the shift');
        };
        const opening = { 2: [], 3: [] };
        const talkerViews = { A: new Set(), B: new Set(), C: new Set() };
        for (const level of [2, 3]) {
            for (const f of NI.deals(level)) {
                const where = 'L' + level + ' ' + faultText(f);
                const input = [[fault(f.kind, f.net, f.at)]];
                const shift = NI.shiftFrom(level, input);
                const dealt = canon(shift);
                trample(input);
                c.check(canon(shift) === dealt, () => where + ": the shift shares a value with shiftFrom's input");
                const v0 = NI.view(shift);
                hides(v0, where + ' opening');
                unchanged(shift, where + ' opening');
                opening[level].push({ f, s: statusString(v0.devices) });
                c.check(v0.suspects === null, () => where + ': suspects at the opening');
                if (level === 3) {
                    const wrong = SPEC_NAMES.map((n) => n.id).find((id) => id !== specRightName(f));
                    keeps(shift, NI.name(shift, wrong), where + ' wrong name');
                    hides(NI.view(shift), where + ' after a wrong name');
                    keeps(shift, NI.name(shift, specRightName(f)), where + ' right name');
                    hides(NI.view(shift), where + ' after the right name');
                    unchanged(shift, where + ' named');
                }
                if (f.kind === 'talker') {
                    talkerViews[f.net].add(canon(plain(NI.view(NI.shiftFrom(3, [[f]])))));
                    const route = routeOf(f.net);
                    keeps(shift, NI.act(shift, route[route.length - 1]), where + ' nothing-past');   // narrows nothing
                    const v1 = NI.view(shift);
                    hides(v1, where + ' after nothing-past');
                    c.check(v1.suspects === null, () => where + ': suspects after a split that did not narrow');
                    const mid = Math.floor((route.length - 1) / 2);
                    keeps(shift, NI.act(shift, route[mid]), where + ' middle split');                 // always narrows
                    const v2 = NI.view(shift);
                    const want = f.at > mid ? route.slice(mid + 1) : route.slice(0, mid + 1);
                    hides(v2, where + ' after a middle split', want);
                    unchanged(shift, where + ' split');
                    c.check(canon(plain(v2.suspects)) === canon(want), () => where + ': suspects ' + v2.suspects);
                    // Split the suspects at the middle until the find.
                    for (let guard = 0; guard < 10 && NI.view(shift).phase === 'work'; guard++) {
                        const left = NI.view(shift).suspects;
                        keeps(shift, NI.act(shift, left[Math.floor((left.length - 1) / 2)]), where + ' a later split');
                    }
                } else {
                    keeps(shift, NI.act(shift, 'SWITCH'), where + ' miss');                          // never a find in part one
                    hides(NI.view(shift), where + ' after a miss');
                    unchanged(shift, where + ' after a miss');
                    c.check(NI.view(shift).suspects === null, () => where + ': suspects on a call that is not a talker');
                    keeps(shift, NI.act(shift, specFound(f).finders[0]), where + ' find');
                }
                // After the find, marks and last hold the found object: still copies.
                c.check(NI.view(shift).phase === 'done' && NI.view(shift).marks.length === 1, () => where + ': never found');
                unchanged(shift, where + ' found');
            }
        }
        finish(c);
        const L2 = 109 + 35 + 3;
        expect(views).toBe(34 * 2 + L2 * 3 + L2 - 38 + 38 * 2);
        // Every name and act above went through keeps(): two names on each
        // Level 3 deal, a miss and a find on each other deal, and on each
        // talker deal a nothing-past, a middle split and the later splits.
        expect(kept).toBeGreaterThan(L2 * 2 + (105 + 35 + 3) * 2 + 38 * 2);

        // H4: at each level, every opening picture but a troublemaker's
        // and a lone controller's names its fault: no two of those deals
        // open on the same picture. A troublemaker's names only its trunk:
        // a trunk's troublemakers share one picture, and no other deal
        // opens on it. A lone controller's names the controller and not
        // its cause: each comm card deal opens on exactly the picture of
        // the controller without power at the same spot, and on no other.
        // A whole trunk offline names the trunk and not its cause: each
        // failed port opens on exactly the picture of the break before the
        // first controller on its trunk, and on no other. So Level 3 still
        // has the 74 pictures it had before the card and the port.
        expect(new Set(opening[2].map((o) => o.s)).size).toBe(34);
        expect(new Set(opening[3].map((o) => o.s)).size).toBe(74);
        const nonTalker = opening[3].filter((o) => o.f.kind !== 'talker' && o.f.kind !== 'card' && o.f.kind !== 'port').map((o) => o.s);
        const talker = opening[3].filter((o) => o.f.kind === 'talker').map((o) => o.s);
        expect(new Set(nonTalker).size).toBe(71);
        expect(nonTalker).toHaveLength(71);
        expect(new Set(talker).size).toBe(3);
        expect(nonTalker.some((s) => talker.indexOf(s) !== -1)).toBe(false);
        const pictureOf = (kind, net, at) => opening[3].find((o) => o.f.kind === kind && o.f.net === net && o.f.at === at).s;
        const cards = opening[3].filter((o) => o.f.kind === 'card');
        expect(cards).toHaveLength(35);
        expect(cards.every((o) => o.s === pictureOf('unpowered', o.f.net, o.f.at))).toBe(true);
        expect(cards.every((o) => opening[3].filter((x) => x.s === o.s).length === 2)).toBe(true);
        const ports = opening[3].filter((o) => o.f.kind === 'port');
        expect(ports.map((o) => o.f.net)).toEqual(['A', 'B', 'C']);
        expect(ports.every((o) => o.s === pictureOf('trunk-dark', o.f.net, 0))).toBe(true);
        expect(ports.every((o) => opening[3].filter((x) => x.s === o.s).length === 2)).toBe(true);

        // Two talker calls on the same trunk have deep-equal opening views.
        expect([talkerViews.A.size, talkerViews.B.size, talkerViews.C.size]).toEqual([1, 1, 1]);
    });

    // ── 13 ─────────────────────────────────────────────────────────────
    test("13: the view's fields", () => {
        // A filled view: Level 2, the opening shift, before any move.
        const s1 = NI.newShift(2, NI.OPENING[2]);
        const f1 = fault('break', 'B', 11);
        const rowFor = (f, id, split, extra) => {
            const d = ROW[id];
            const head = isHeadId(id);
            const status = specStatus(f, id, split);
            const address = head ? d.detail : d.address;
            return Object.assign({ id, kind: d.kind, level: d.level, label: d.label, address, status, stopped: false, mark: null,
                aria: d.label + ', ' + address + (status ? ', ' + status : '') }, extra || {});
        };
        const items = (ids) => ids.map((id) => ({ id, short: ROW[id].short, address: ROW[id].address }));
        expect(plain(NI.view(s1))).toEqual({
            level: 2, title: 'Which network',
            seed: 36,
            intro: SPEC_LEVELS[1].intro,
            rules: SPEC_LEVELS[1].rules,
            chip: 'Offline',
            startText: 'Level 2, Which network. Call 1 of 6. 9 controllers are offline.',
            call: 1, calls: 6,
            phase: 'work',
            jobText: 'Call 1 of 6. 9 controllers are offline.',
            names: [],
            unit: 'stop',
            evidence: ['list', 'addresses', 'asbuilt-a', 'asbuilt-b', 'asbuilt-c', 'ip'],
            devices: DEVICE_ORDER.map((id) => rowFor(f1, id, null)),
            // in room order, not building order and not wire order
            lists: {
                offline: { head: 'Supervisor: offline now (9)', items: items(['201', '202', '203', '204', '205', '206', '207', '209', '211']) },
                flaky: { head: '', items: [] },
                online: '37 controllers are online.',
            },
            marks: [],
            split: null,
            suspects: null,
            moves: { stops: 0, splits: 0, wrongNames: 0, total: 0 },
            par: 1,
            last: null,
            score: [],
            shift: { moves: 0, done: false, clean: 0, par: null, target: null, text: '' },
        });
        const v1 = plain(NI.view(s1));
        expect(v1.devices).toHaveLength(48);
        expect(v1.devices[0]).toEqual({ id: 'SWITCH', kind: 'switch', level: 'R', label: 'Switch', address: 'the IP runs',
            status: null, stopped: false, mark: null, aria: 'Switch, the IP runs' });
        expect(v1.devices[1]).toEqual({ id: 'RTU-1', kind: 'unit', level: 'R', label: 'RTU-1', address: '10.0.9.11',
            status: 'online', stopped: false, mark: null, aria: 'RTU-1, 10.0.9.11, online' });
        expect(v1.devices.find((d) => d.id === '209')).toEqual({ id: '209', kind: 'room', level: 'F2', label: 'Room 209', address: 'MAC 15',
            status: 'offline', stopped: false, mark: null, aria: 'Room 209, MAC 15, offline' });
        expect(v1.devices.find((d) => d.id === 'ROUTER').aria).toBe('Router, trunks A, B and C');

        // seed: the seed really dealt from, stepped by nextShift, null from shiftFrom.
        expect(NI.view(NI.nextShift(2, 36, s1)).seed).toBe(37);
        expect(NI.view(NI.nextShift(3, 291, NI.newShift(3, 291))).seed).toBe(292);
        expect(NI.view(NI.shiftFrom(2, [[f1]])).seed).toBe(null);

        // rules, intro, chip and title from the level row, at every level.
        for (const level of LEVEL_IDS) {
            const v = plain(NI.view(NI.newShift(level, NI.OPENING[level])));
            const row = SPEC_LEVELS[level - 1];
            expect(v.intro).toBe(row.intro);
            expect(v.rules).toEqual(row.rules);
            expect(v.chip).toBe(row.chip);
            expect(v.title).toBe(row.title);
            expect(v.evidence).toEqual(row.evidence);
        }

        // startText is the same string for the whole shift; jobText follows the call.
        const route = (net) => routeOf(net);
        for (let i = 0; i < 6; i++) {
            const v = NI.view(s1);
            expect(v.startText).toBe('Level 2, Which network. Call 1 of 6. 9 controllers are offline.');
            expect(v.call).toBe(i + 1);
            const f = NI.truth(s1)[0];
            const n = CONTROLLER_IDS.filter((id) => specStatus(f, id, null) === 'offline').length;
            expect(v.jobText).toBe('Call ' + (i + 1) + ' of 6. ' + n + ' controllers are offline.');
            expect(v.phase).toBe('work');
            NI.act(s1, route(f.net)[f.at]);
            expect(NI.view(s1).phase).toBe(i === 5 ? 'done' : 'closed');
            expect(NI.view(s1).unit).toBe('stop');
            if (i < 5) {
                expect(NI.nextCall(s1).code).toBe('next');
                expect(NI.view(s1).last, 'last is null after nextCall').toBe(null);
            }
        }

        // Level 3: names and their three states, unit before and after the name, last.
        const s2 = NI.newShift(3, NI.OPENING[3]);
        let v2 = plain(NI.view(s2));
        expect(v2.startText).toBe('Level 3, Name it first. Call 1 of 6. 1 controller is offline.');
        expect(v2.jobText).toBe('Call 1 of 6. 1 controller is offline.');
        expect(v2.lists.online).toBe('45 controllers are online.');
        expect(v2.phase).toBe('name');
        expect(v2.unit).toBe(null);
        expect(v2.last).toBe(null);
        expect(v2.names).toEqual(SPEC_NAMES.map((n) => ({ id: n.id, label: n.label, state: 'open' })));
        const wrong = NI.name(s2, 'talker');
        v2 = plain(NI.view(s2));
        expect(v2.names.map((n) => n.state)).toEqual(['open', 'open', 'open', 'wrong', 'open']);
        expect(v2.last).toEqual(plain(wrong));
        expect(v2.moves).toEqual({ stops: 0, splits: 0, wrongNames: 1, total: 1 });
        const repeat = NI.name(s2, 'talker');
        expect(plain(NI.view(s2).last), 'a free result is the last one too').toEqual(plain(repeat));
        const right = NI.name(s2, 'alone');
        v2 = plain(NI.view(s2));
        expect(v2.names.map((n) => n.state)).toEqual(['open', 'open', 'right', 'wrong', 'open']);
        expect(v2.phase).toBe('work');
        expect(v2.unit).toBe('stop');
        expect(v2.last).toEqual(plain(right));
        // A stop that misses: stopped, and its aria suffix.
        const miss = NI.act(s2, '104');
        v2 = plain(NI.view(s2));
        expect(v2.last).toEqual(plain(miss));
        expect(v2.devices.find((d) => d.id === '104')).toEqual(rowFor(fault('unpowered', 'B', 2), '104', null,
            { stopped: true, aria: 'Room 104, MAC 4, online, stopped here' }));
        expect(v2.devices.filter((d) => d.stopped).map((d) => d.id)).toEqual(['104']);
        // The find: an unpowered mark.
        NI.act(s2, '105');
        v2 = plain(NI.view(s2));
        expect(v2.marks).toEqual([{ type: 'unpowered', net: 'B', device: '105' }]);
        expect(v2.devices.find((d) => d.id === '105').mark).toBe('found');
        expect(v2.devices.find((d) => d.id === '105').aria).toBe('Room 105, MAC 5, offline, found');
        expect(v2.devices.filter((d) => d.mark !== null).map((d) => d.id)).toEqual(['105']);
        expect(v2.phase).toBe('closed');
        expect(v2.moves).toEqual({ stops: 2, splits: 0, wrongNames: 1, total: 3 });
        expect(v2.score).toEqual([{ call: 1, moves: 3, par: 1, clean: false, text: 'Call 1: 3 moves. 105 without power.' }]);
        // The same call with a quietly failed comm card: a card mark, on
        // the same box, and its own score row.
        const sc = NI.shiftFrom(3, [[fault('card', 'B', 2)]]);
        NI.name(sc, 'alone');
        NI.act(sc, '105');
        const vc = plain(NI.view(sc));
        expect(vc.marks).toEqual([{ type: 'card', net: 'B', device: '105' }]);
        expect(vc.devices.filter((d) => d.mark !== null).map((d) => [d.id, d.mark, d.aria]))
            .toEqual([['105', 'found', 'Room 105, MAC 5, offline, found']]);
        expect(vc.score).toEqual([{ call: 1, moves: 1, par: 1, clean: true, text: 'Call 1: 1 move. 105 with a failed comm card.' }]);
        expect(v2.shift).toEqual({ moves: 3, done: false, clean: 0, par: null, target: null, text: '' });
        // Call 2, Trunk A's failed port: 'break' first is a maybe, free and
        // not a wrong name, then the whole-trunk name. The port find marks
        // the router found, and once the call is closed the maybe still
        // reads maybe.
        NI.nextCall(s2);
        expect(NI.view(s2).last).toBe(null);
        expect(NI.view(s2).names.map((n) => n.state)).toEqual(['open', 'open', 'open', 'open', 'open']);
        expect(NI.name(s2, 'break').code).toBe('name-maybe');
        v2 = plain(NI.view(s2));
        expect(v2.names.map((n) => n.state)).toEqual(['maybe', 'open', 'open', 'open', 'open']);
        expect(v2.moves).toEqual({ stops: 0, splits: 0, wrongNames: 0, total: 0 });
        expect(v2.phase).toBe('name');
        NI.name(s2, 'whole');
        expect(NI.view(s2).names.map((n) => n.state)).toEqual(['maybe', 'right', 'open', 'open', 'open']);
        NI.act(s2, 'ROUTER');
        v2 = plain(NI.view(s2));
        expect(v2.marks).toEqual([{ type: 'port', net: 'A', device: 'ROUTER' }]);
        expect(v2.devices.filter((d) => d.mark !== null).map((d) => [d.id, d.mark, d.aria]))
            .toEqual([['ROUTER', 'found', 'Router, trunks A, B and C, found']]);
        expect(v2.names.map((n) => n.state)).toEqual(['maybe', 'right', 'open', 'open', 'open']);
        expect(v2.score[1]).toEqual({ call: 2, moves: 1, par: 1, clean: true, text: "Call 2: 1 move. Trunk A's port on the router failed." });
        // The trunk-dark find is a break mark with the router as `up`, and
        // there the maybe reads right: two names show 'right'.
        const sd = NI.shiftFrom(3, [[fault('trunk-dark', 'A', 0)]]);
        NI.name(sd, 'break');
        NI.name(sd, 'whole');
        NI.act(sd, 'ROUTER');
        expect(plain(NI.view(sd).marks)).toEqual([{ type: 'break', net: 'A', up: 'ROUTER', down: '108' }]);
        expect(NI.view(sd).devices.some((d) => d.mark === 'found'), 'a break names no device').toBe(false);
        expect(NI.view(sd).names.map((n) => n.state)).toEqual(['right', 'right', 'open', 'open', 'open']);
        // Without the maybe, a closed whole-trunk call shows one name right.
        const sn = NI.shiftFrom(3, [[fault('trunk-dark', 'A', 0)]]);
        NI.name(sn, 'whole');
        NI.act(sn, '108');
        expect(NI.view(sn).names.map((n) => n.state)).toEqual(['open', 'right', 'open', 'open', 'open']);
        // The router find.
        NI.nextCall(s2);
        NI.name(s2, 'router');
        NI.act(s2, 'ROUTER');
        v2 = plain(NI.view(s2));
        expect(v2.marks).toEqual([{ type: 'router', device: 'ROUTER' }]);
        expect(v2.devices.find((d) => d.id === 'ROUTER').mark).toBe('found');
        expect(v2.devices.find((d) => d.id === 'ROUTER').aria).toBe('Router, trunks A, B and C, found');
        expect(v2.shift.moves).toBe(5);
        // The break find, on Level 2's opening call.
        const s1b = NI.newShift(2, NI.OPENING[2]);
        NI.act(s1b, '211');
        expect(plain(NI.view(s1b).marks)).toEqual([{ type: 'break', net: 'B', up: '212', down: '211' }]);
        expect(NI.view(s1b).devices.some((d) => d.mark === 'found')).toBe(false);

        // A talker call: unit, split (past is a device id) set, replaced, cleared
        // by split-steady and by nothing-past, kept after the find; suspects in
        // route order; both list groups; the suspect suffix.
        const ft = fault('talker', 'B', 14);
        const rB = route('B');
        const st = NI.shiftFrom(3, [[ft]]);
        let vt = plain(NI.view(st));
        expect(vt.jobText).toBe('Call 1 of 1. 20 controllers are flaky.');
        expect(vt.par).toBe(5);
        expect(vt.unit).toBe(null);
        expect(vt.lists.offline).toEqual({ head: 'Supervisor: nothing is offline', items: [] });
        expect(vt.lists.flaky.head).toBe('Supervisor: flaky now (20)');
        expect(vt.lists.flaky.items.map((x) => x.id)).toEqual(ROOM_ORDER.filter((id) => ROW[id].net === 'B'));
        NI.name(st, 'talker');
        expect(NI.view(st).unit).toBe('split');
        NI.act(st, '102');                                  // index 5, stable
        vt = plain(NI.view(st));
        expect(vt.split).toEqual({ net: 'B', past: '102', connected: rB.slice(0, 6), cutOff: rB.slice(6) });
        expect(vt.suspects).toEqual(rB.slice(6));
        expect(vt.devices.find((d) => d.id === 'B-1').aria).toBe('Panel B-1, MAC 30, offline, suspect');
        expect(vt.devices.filter((d) => d.mark === 'suspect').map((d) => d.id))
            .toEqual(DEVICE_ORDER.filter((id) => rB.slice(6).indexOf(id) !== -1));
        expect(vt.lists.offline.head).toBe('Supervisor: offline now (14)');
        expect(vt.lists.flaky).toEqual({ head: '', items: [] });
        expect(vt.lists.online).toBe('32 controllers are online.');
        NI.act(st, '205');                                  // index 16, flaky: replaces the split
        vt = plain(NI.view(st));
        expect(vt.split).toEqual({ net: 'B', past: '205', connected: rB.slice(0, 17), cutOff: rB.slice(17) });
        expect(vt.suspects).toEqual(rB.slice(6, 17));
        // Both lists in room order: rooms by number, the panels last.
        expect(vt.lists.offline).toEqual({ head: 'Supervisor: offline now (3)', items: items(['202', '204', '206']) });
        expect(vt.lists.flaky).toEqual({ head: 'Supervisor: flaky now (17)',
            items: items(['101', '102', '103', '104', '105', '106', '201', '203', '205', '207', '208', '209', '210', '211', '212', 'B-1', 'B-2']) });
        expect(vt.lists.online).toBe('26 controllers are online.');
        expect(vt.devices.find((d) => d.id === '207').aria).toBe('Room 207, MAC 13, flaky, suspect');
        NI.act(st, '304');                                  // split-steady clears it
        vt = plain(NI.view(st));
        expect(vt.last.code).toBe('split-steady');
        expect(vt.split).toBe(null);
        expect(vt.suspects).toEqual(rB.slice(6, 17));
        expect(vt.lists.flaky.items).toHaveLength(20);
        NI.act(st, '107');                                  // split-steady on Trunk A
        NI.act(st, '202');                                  // nothing-past clears it too
        vt = plain(NI.view(st));
        expect(vt.last.code).toBe('nothing-past');
        expect(vt.split).toBe(null);
        expect(vt.moves).toEqual({ stops: 0, splits: 5, wrongNames: 0, total: 5 });
        NI.act(st, '208');                                  // index 8, stable
        expect(plain(NI.view(st).split.past)).toBe('208');
        NI.act(st, '209');                                  // index 12, stable
        NI.act(st, '201');                                  // index 14, flaky: 13 and 14 left
        expect(plain(NI.view(st).suspects)).toEqual(['207', '201']);
        const found = NI.act(st, '207');                    // index 13, stable: found
        expect(found.code).toBe('found');
        vt = plain(NI.view(st));
        expect(vt.split, 'kept as it stood after the find').toEqual({ net: 'B', past: '207', connected: rB.slice(0, 14), cutOff: rB.slice(14) });
        expect(vt.suspects).toEqual(['201']);
        expect(vt.marks).toEqual([{ type: 'talker', net: 'B', device: '201' }]);
        expect(vt.devices.find((d) => d.id === '201').mark).toBe('found');
        expect(vt.devices.find((d) => d.id === '201').aria).toBe('Room 201, MAC 7, offline, found');
        expect(vt.devices.filter((d) => d.mark !== null).map((d) => d.id)).toEqual(['201']);
        expect(vt.unit).toBe('split');
        expect(vt.phase).toBe('done');
        expect(vt.moves.total).toBe(9);
        // par on each trunk's talker call
        expect(['A', 'B', 'C'].map((net) => NI.view(NI.shiftFrom(3, [[fault('talker', net, 0)]])).par)).toEqual([4, 5, 3]);

        // describe: the readout and the act button.
        const d1 = NI.newShift(2, NI.OPENING[2]);
        expect(plain(NI.describe(d1, '203'))).toEqual({ id: '203', level: 'F2', strong: 'Room 203', rest: ' · MAC 9 · ',
            status: 'offline', act: { label: 'Stop at 203', enabled: true } });
        expect(plain(NI.describe(d1, 'B-1'))).toEqual({ id: 'B-1', level: 'B', strong: 'Panel B-1', rest: ' · MAC 30 · ',
            status: 'online', act: { label: 'Stop at B-1', enabled: true } });
        expect(plain(NI.describe(d1, 'RTU-2'))).toEqual({ id: 'RTU-2', level: 'R', strong: 'RTU-2', rest: ' · 10.0.9.12 · ',
            status: 'online', act: { label: 'Stop at RTU-2', enabled: true } });
        expect(plain(NI.describe(d1, 'ROUTER'))).toEqual({ id: 'ROUTER', level: 'F1', strong: 'Router', rest: ' · trunks A, B and C',
            status: '', act: { label: 'Stop at the router', enabled: true } });
        expect(plain(NI.describe(d1, 'SWITCH'))).toEqual({ id: 'SWITCH', level: 'R', strong: 'Switch', rest: ' · the IP runs',
            status: '', act: { label: 'Stop at the switch', enabled: true } });
        expect(plain(NI.describe(d1, null))).toEqual({ id: null, act: { label: 'Pick a controller', enabled: false } });
        NI.act(d1, '211');
        expect(plain(NI.describe(d1, '203').act)).toEqual({ label: 'This call is closed', enabled: false });
        expect(plain(NI.describe(d1, null))).toEqual({ id: null, act: { label: 'This call is closed', enabled: false } });
        const d2 = NI.shiftFrom(3, [[ft]]);
        expect(plain(NI.describe(d2, '203').act)).toEqual({ label: 'Name the problem first', enabled: false });
        expect(plain(NI.describe(d2, null))).toEqual({ id: null, act: { label: 'Name the problem first', enabled: false } });
        NI.name(d2, 'talker');
        expect(plain(NI.describe(d2, '203').act)).toEqual({ label: 'Split the trunk past 203', enabled: true });
        expect(plain(NI.describe(d2, 'RTU-2').act)).toEqual({ label: 'Split the cable past RTU-2', enabled: true });
        expect(plain(NI.describe(d2, 'ROUTER').act)).toEqual({ label: 'Pick a controller to split past', enabled: false });
        expect(plain(NI.describe(d2, null))).toEqual({ id: null, act: { label: 'Pick a controller', enabled: false } });
        NI.act(d2, '102');
        expect(NI.describe(d2, 'B-1').status, 'the readout shows the status under the split').toBe('offline');
        expect(NI.describe(d2, '101').status).toBe('online');
        // done: every act label says the call is closed
        const d3 = NI.newShift(2, NI.OPENING[2]);
        for (let i = 0; i < 6; i++) {
            const f = NI.truth(d3)[0];
            NI.act(d3, route(f.net)[f.at]);
            if (i < 5) NI.nextCall(d3);
        }
        expect(NI.view(d3).phase).toBe('done');
        expect(plain(NI.describe(d3, '101').act)).toEqual({ label: 'This call is closed', enabled: false });
        expect(plain(NI.describe(d3, null).act)).toEqual({ label: 'This call is closed', enabled: false });
    });

    // ── 14 ─────────────────────────────────────────────────────────────
    test('14: statuses', () => {
        const c = checker();
        for (const level of [2, 3]) {
            for (const f of NI.deals(level)) {
                const v = NI.view(NI.shiftFrom(level, [[f]]));
                const where = 'L' + level + ' ' + faultText(f);
                c.check(v.devices.map((d) => d.id).join(' ') === DEVICE_ORDER.join(' '), () => where + ': device order');
                for (const d of v.devices) {
                    c.check(d.status === specStatus(f, d.id, null), () => where + ': ' + d.id + ' is ' + d.status);
                }
                // Both lists in room order.
                const offline = ROOM_ORDER.filter((id) => specStatus(f, id, null) === 'offline');
                const flaky = ROOM_ORDER.filter((id) => specStatus(f, id, null) === 'flaky');
                c.check(canon(v.lists.offline.items.map((x) => x.id)) === canon(offline), () => where + ': offline list');
                c.check(canon(v.lists.flaky.items.map((x) => x.id)) === canon(flaky), () => where + ': flaky list');
                c.check(v.lists.online === (46 - offline.length - flaky.length) + ' controllers are online.', () => where + ': ' + v.lists.online);
                const n = f.kind === 'talker' ? flaky.length : offline.length;
                const word = f.kind === 'talker' ? 'flaky' : 'offline';
                c.check(v.jobText === 'Call 1 of 1. ' + (n === 1 ? '1 controller is ' : n + ' controllers are ') + word + '.',
                    () => where + ': ' + v.jobText);
            }
        }
        // 34 + 147 deals: 48 statuses, the order, two lists, online and the job line.
        finish(c, (34 + 109 + 35 + 3) * (48 + 5));

        // Heads are never on the list.
        const v = NI.view(NI.shiftFrom(3, [[fault('router', null, null)]]));
        expect(v.devices.filter((d) => isHeadId(d.id)).map((d) => d.status)).toEqual([null, null]);
        expect(v.lists.offline.items).toHaveLength(38);
        expect(v.lists.online).toBe('8 controllers are online.');

        // Level 3's rule 4: "No call starts with only the last
        // controller on a trunk offline." Swept over every Level 3 deal and
        // every call the first SEEDS shifts deal, by the opening list the
        // player reads. The last controller on a trunk is its route's last
        // id (test 2 pins the routes).
        expect(NI.LEVELS[2].rules[3]).toContain('No call starts with only the last controller on a trunk offline.');
        const lone = checker();
        let opened = 0;
        let oneOffline = 0;
        const sweepOpening = (f, where) => {
            const items = NI.view(NI.shiftFrom(3, [[f]])).lists.offline.items;
            opened += 1;
            if (items.length !== 1) return;
            oneOffline += 1;
            const id = items[0].id;
            const route = routeOf(ROW[id].net);
            lone.check(TRUNKS.indexOf(ROW[id].net) !== -1, () => where + ': the one offline controller ' + id + ' is not on a trunk');
            lone.check(route[route.length - 1] !== id, () => where + ': the call opens with only ' + id + ', the last on its trunk, offline');
        };
        NI.deals(3).forEach((f) => sweepOpening(f, 'deal ' + faultText(f)));
        for (let seed = 0; seed < SEEDS; seed++) {
            NI.newShift(3, seed).calls.forEach((k, i) => sweepOpening(k.faults[0], 'seed ' + seed + ' call ' + (i + 1)));
        }
        expect(opened, 'Level 3 openings read').toBe(109 + 35 + 3 + SEEDS * 6);
        // Every lone controller opens with exactly one offline, and nothing
        // else does (35 deals without power, 35 with a failed comm card,
        // and one call a shift), so the case the rule speaks of is really met.
        expect(oneOffline, 'openings with exactly one controller offline').toBe(35 + 35 + SEEDS);
        finish(lone, 2 * oneOffline);
    });

    // ── 15 ─────────────────────────────────────────────────────────────
    test('15: a stop, everywhere', () => {
        const c = checker();
        const codes = {};
        let acts = 0;
        let finds = 0;
        for (const { level, f, id, first, second, shift } of sweepStops()) {
            const want = specStop(f, id);
            const where = () => 'L' + level + ' ' + faultText(f) + ' at ' + id;
            acts += 2;
            codes[first.code] = (codes[first.code] || 0) + 1;
            codes[second.code] = (codes[second.code] || 0) + 1;
            c.check(sameResult(first, { code: want.code, counted: true, text: want.text, reason: want.reason }),
                () => where() + ': ' + resultText(first) + ' // want ' + want.code + ' / ' + want.text + ' / reason: ' + want.reason);
            c.check(first.device === id && first.solved === (want.code === 'found'), () => where() + ': device or solved');
            const v = NI.view(shift);
            const m = v.moves;
            c.check(m.total === m.stops + m.splits + m.wrongNames && m.stops === 1 && m.total === 1, () => where() + ': moves ' + canon(m));
            c.check(first.moves === 1 && second.moves === 1, () => where() + ': the move count on the results');
            if (want.code === 'found') {
                finds += 1;
                const fd = specFound(f);
                c.check(sameResult(second, { code: 'done', counted: false, text: 'This call is closed. ' + fd.summary + '.', reason: '' }),
                    () => where() + ': second act ' + resultText(second));
                c.check(canon(plain(v.marks)) === canon([fd.found]), () => where() + ': marks ' + canon(v.marks));
                c.check(v.phase === 'done', () => where() + ': phase ' + v.phase);
            } else {
                c.check(sameResult(second, { code: 'repeat', counted: false,
                    text: 'You already stopped at ' + shortOf(id) + '. ' + want.miss.text, reason: want.miss.reason }),
                    () => where() + ': second act ' + resultText(second));
                c.check(v.devices.find((d) => d.id === id).stopped === true, () => where() + ': not marked stopped');
                c.check(v.phase === 'work' && v.marks.length === 0, () => where() + ': phase ' + v.phase);
            }
        }
        // Seven checks a stop: the result, device and solved, the view's
        // moves, the results' moves, then three on the second act. 105
        // deals that are not a troublemaker, the 35 comm cards and the 3
        // failed ports.
        const stopDeals = 105 + 35 + 3;
        finish(c, stopDeals * 48 * 7);
        expect(acts).toBe(stopDeals * 48 * 2);
        // The finders: two for a break (either side), two for a break
        // before the first controller (that controller and the router),
        // one for a failed port (the router), one for a controller without
        // power, one for a failed comm card, one for the router.
        // 68 + 64 + 6 + 35 + 35 + 1, and the ports' 3.
        expect(finds).toBe(174 + 35 + 3);
        expect(codes.found).toBe(174 + 35 + 3);
        expect(codes.done).toBe(174 + 35 + 3);
        expect(codes.repeat).toBe(stopDeals * 48 - (174 + 35 + 3));
        // A stop at the first controller of a trunk whose port has failed,
        // once on each of the three.
        expect(codes['cable-fine']).toBe(3);
        expect(Object.keys(codes).sort()).toEqual(['cable-fine', 'done', 'downstream', 'found', 'head-fine', 'not-this-one',
            'other-network', 'repeat', 'router-dark', 'upstream']);
    });

    // ── 16 ─────────────────────────────────────────────────────────────
    test('16: a split, everywhere', () => {
        const c = checker();
        const talkers = NI.deals(3).filter((f) => f.kind === 'talker');
        expect(talkers).toHaveLength(38);

        // (a) every controller as a first split, then midpoint splits to the end.
        let aActs = 0;
        let aCalls = 0;
        for (const f of talkers) {
            const route = routeOf(f.net);
            for (let i = 0; i < route.length; i++) {
                const shift = namedShift(3, f);
                const model = specTalkerModel(f);
                let next = route[i];
                for (let guard = 0; guard < 30 && !model.solved; guard++) {
                    const got = NI.act(shift, next);
                    const want = model.act(next);
                    aActs += 1;
                    const where = () => faultText(f) + ' first ' + route[i] + ', split at ' + next;
                    c.check(sameResult(got, want), () => where() + ': ' + resultText(got) + ' // want ' + resultText(want));
                    c.check(got.moves === model.splits && got.solved === model.solved && got.device === next, () => where() + ': moves or solved');
                    const v = NI.view(shift);
                    c.check(v.devices.every((d) => d.status === specStatus(f, d.id, model.split)), () => where() + ': statuses under the split');
                    const wantSplit = model.split === null ? null
                        : { net: f.net, past: route[model.split], connected: route.slice(0, model.split + 1), cutOff: route.slice(model.split + 1) };
                    c.check(canon(plain(v.split)) === canon(wantSplit), () => where() + ': split ' + canon(v.split));
                    c.check(canon(plain(v.suspects)) === canon(model.suspects()), () => where() + ': suspects ' + canon(v.suspects));
                    const marked = v.devices.filter((d) => d.mark === 'suspect').map((d) => d.id).sort();
                    const wantMarked = model.solved || !model.suspects() ? [] : model.suspects().slice().sort();
                    c.check(canon(marked) === canon(wantMarked), () => where() + ': suspect marks ' + marked);
                    next = route[model.lo + Math.floor((model.hi - model.lo) / 2)];
                }
                aCalls += 1;
                c.check(model.solved, () => faultText(f) + ' first ' + route[i] + ': never found');
                const v = NI.view(shift);
                c.check(canon(plain(v.marks)) === canon([{ type: 'talker', net: f.net, device: route[f.at] }]), () => faultText(f) + ': marks');
            }
        }
        expect(aCalls).toBe(12 * 12 + 20 * 20 + 6 * 6);
        expect(aActs).toBeGreaterThan(aCalls);

        // (b) every ordered pair of controllers as the first and second split.
        const counts = {};
        let acts = 0;
        for (const { f, a, b, results } of sweepSplitPairs()) {
            for (const { id, got, want } of results) {
                acts += 1;
                counts[got.code] = (counts[got.code] || 0) + 1;
                c.check(sameResult(got, want), () => faultText(f) + ' pair ' + a + ', ' + b + ' at ' + id + ': ' + resultText(got) + ' // want ' + resultText(want));
            }
        }
        finish(c);
        expect(acts).toBe(19888);
        expect(counts).toEqual({
            'cut-off-part': 7608, 'connected-part': 7608, 'known-stable': 1348, 'known-flaky': 1348,
            'nothing-past': 1116, 'repeat': 574, 'found': 210, 'done': 76,
        });

        // (c) every ordered triple of controllers on Trunk C. A pair never
        // splits again at the edge of the suspects (that needs an earlier
        // split repeated with a different one in between), and that is
        // where a split is known-stable or known-flaky by a hair: s + 1 is
        // lo, or s is hi. The idle count is checked after every act.
        const c3 = checker();
        const edge = { 'known-stable': 0, 'known-flaky': 0 };
        let tActs = 0;
        for (const f of talkers.filter((x) => x.net === 'C')) {
            const route = routeOf(f.net);
            for (const a of route) {
                for (const b of route) {
                    for (const x of route) {
                        const shift = namedShift(3, f);
                        const model = specTalkerModel(f);
                        [a, b, x].forEach((id, k) => {
                            const got = NI.act(shift, id);
                            const want = model.act(id);
                            tActs += 1;
                            const where = () => faultText(f) + ' triple ' + [a, b, x].join(', ') + ' at ' + id;
                            c3.check(sameResult(got, want), () => where() + ': ' + resultText(got) + ' // want ' + resultText(want));
                            c3.check(shift.calls[0].idle === model.idle, () => where() + ': idle ' + shift.calls[0].idle + ' // want ' + model.idle);
                            if (k === 2 && x === a && b !== a && Object.prototype.hasOwnProperty.call(edge, got.code)) edge[got.code] += 1;
                        });
                    }
                }
            }
        }
        finish(c3, 6 * 216 * 3 * 2);
        expect(tActs).toBe(6 * 216 * 3);
        expect(edge['known-stable'], 'a split repeated at the low edge of the suspects').toBeGreaterThan(0);
        expect(edge['known-flaky'], 'a split repeated at the high edge of the suspects').toBeGreaterThan(0);

        // The same edge on Trunk B, and on Trunk A where the wasted split
        // decides the score: four splits is inside the par of 4, so only
        // the idle count keeps the call from reading as clean.
        const edgeCase = (f, ids, codes, idle, clean) => {
            const shift = namedShift(3, f);
            const got = ids.map((id) => NI.act(shift, id));
            expect(got.map((r) => r.code), faultText(f) + ' ' + ids.join(', ')).toEqual(codes);
            expect(got.map((r) => r.counted)).toEqual(ids.map(() => true));
            expect(shift.calls[0].idle).toBe(idle);
            const v = plain(NI.view(shift));
            expect(v.score.map((s) => s.clean)).toEqual(clean === null ? [] : [clean]);
            return v;
        };
        // (205 is index 16 on Trunk B and 102 index 5. On Trunk A 109 is
        // index 4, 107 index 5 and 307 index 6.)
        edgeCase(fault('talker', 'B', 14), ['205', '102', '205'], ['connected-part', 'cut-off-part', 'known-flaky'], 1, null);
        edgeCase(fault('talker', 'B', 14), ['102', '205', '102'], ['cut-off-part', 'connected-part', 'known-stable'], 1, null);
        let ve = edgeCase(fault('talker', 'A', 5), ['109', '307', '109', '107'], ['cut-off-part', 'connected-part', 'known-stable', 'found'], 1, false);
        expect(ve.score[0]).toEqual({ call: 1, moves: 4, par: 4, clean: false, text: 'Call 1: 4 moves. 107 transmitting when it should not.' });
        expect(ve.shift.clean).toBe(0);
        expect(ve.shift.text).not.toContain('clean shift');
        ve = edgeCase(fault('talker', 'A', 6), ['307', '109', '307', '107'], ['connected-part', 'cut-off-part', 'known-flaky', 'found'], 1, false);
        expect(ve.score[0]).toEqual({ call: 1, moves: 4, par: 4, clean: false, text: 'Call 1: 4 moves. 307 transmitting when it should not.' });

        // The three wordings of repeat, split-steady on another trunk and on
        // the IP runs, split-at-head free.
        const st = namedShift(3, fault('talker', 'B', 14));
        let r = NI.act(st, 'ROUTER');
        expect(plain(r)).toEqual({ code: 'split-at-head', counted: false,
            text: 'A split needs a controller to split past. Pick a controller on the flaky trunk.', reason: '',
            device: 'ROUTER', moves: 0, solved: false });
        expect(NI.act(st, 'SWITCH').code).toBe('split-at-head');
        expect(NI.view(st).moves.total).toBe(0);
        r = NI.act(st, '303');
        expect(plain(r)).toEqual({ code: 'split-steady', counted: true,
            text: 'Trunk C split past 303 and joined again. Nothing on Trunk C is flaky, so that split told you nothing.',
            reason: 'Nothing on Trunk C is flaky, so that split told you nothing.', device: '303', moves: 1, solved: false });
        r = NI.act(st, '303');
        expect(plain(r)).toEqual({ code: 'repeat', counted: false, text: 'You already split Trunk C past 303. It told you nothing.',
            reason: '', device: '303', moves: 1, solved: false });
        expect(NI.act(st, 'RTU-2').text).toBe('The IP chain split past RTU-2 and joined again. Nothing on the IP chain is flaky, so that split told you nothing.');
        expect(NI.act(st, 'AHU-3').text).toBe('The IP ring split past AHU-3 and joined again. Nothing on the IP ring is flaky, so that split told you nothing.');
        expect(NI.act(st, '110').text).toBe('Trunk A split past 110 and joined again. Nothing on Trunk A is flaky, so that split told you nothing.');
        // Every set a split sentence names is in room order (test 7): the
        // whole of Trunk B reads "101 to 106, 201 to 212, B-1 and B-2".
        r = NI.act(st, '202');
        expect(r.code).toBe('nothing-past');
        expect(r.text).toBe('202 is the last controller on Trunk B, so a split past it cuts nothing off. All 20 controllers are connected and flaky. ' +
            'May still hold the fault: 101 to 106, 201 to 212, B-1 and B-2.');
        expect(r.reason).toBe('');
        r = NI.act(st, '202');
        expect(r.code).toBe('repeat');
        expect(r.text).toBe('202 is the last controller on Trunk B, so nothing is cut off past it. May still hold the fault: 101 to 106, 201 to 212, B-1 and B-2.');
        r = NI.act(st, '102');
        expect(r.code).toBe('cut-off-part');
        expect(r.text).toBe('Trunk B split past 102. Connected: 101 to 106. Cut off: 201 to 212, B-1 and B-2. ' +
            'The connected part is stable, so the troublemaker is in the part cut off. May still hold the fault: 201 to 212, B-1 and B-2.');
        expect(r.reason).toBe('The connected part is stable, so the troublemaker is in the part cut off.');
        r = NI.act(st, '102');
        expect(plain(r)).toEqual({ code: 'repeat', counted: false,
            text: 'Trunk B is already split past 102. May still hold the fault: 201 to 212, B-1 and B-2.',
            reason: '', device: '102', moves: 6, solved: false });
        r = NI.act(st, '104');
        expect(r.code).toBe('known-stable');
        expect(r.text).toBe('Trunk B split past 104. Connected: 101 and 103 to 106. Cut off: 102, 201 to 212, B-1 and B-2. ' +
            'The connected part is stable, which the earlier splits already told you. May still hold the fault: 201 to 212, B-1 and B-2.');
        r = NI.act(st, '205');
        expect(r.code).toBe('connected-part');
        expect(r.reason).toBe('The connected part is flaky, so the troublemaker is in it.');
        r = NI.act(st, '206');
        expect(r.code).toBe('known-flaky');
        expect(r.reason).toBe('The connected part is flaky, which the earlier splits already told you.');
        // idle counts every counted split that did not narrow: four steady
        // (303, RTU-2, AHU-3, 110), one nothing-past, one known-stable and
        // one known-flaky. Nine counted splits in all.
        expect(st.calls[0].idle).toBe(7);
        expect(NI.view(st).moves.total).toBe(9);

        // The split sentence's worked example, word for word.
        const ex = namedShift(3, fault('talker', 'B', 14));
        r = NI.act(ex, 'B-1');
        expect(r.code).toBe('cut-off-part');
        expect(r.text).toBe('Trunk B split past B-1. Connected: 101 to 106 and B-1. Cut off: 201 to 212 and B-2. ' +
            'The connected part is stable, so the troublemaker is in the part cut off. May still hold the fault: 201 to 212 and B-2.');
    });

    // ── 17 ─────────────────────────────────────────────────────────────
    test('17: names', () => {
        const c = checker();
        let rights = 0;
        let wrongs = 0;
        let maybes = 0;
        const pairs = new Set();
        const maybePairs = new Set();
        const stateOf = (shift, id) => NI.view(shift).names.find((n) => n.id === id).state;
        for (const { f, picked, first, again, shift } of sweepNames()) {
            const where = () => faultText(f) + ' named ' + picked;
            const v = NI.view(shift);
            if (picked === specRightName(f)) {
                rights += 1;
                const want = specRight(f);
                c.check(sameResult(first, { code: 'name-right', counted: false, text: want.text, reason: want.reason }), () => where() + ': ' + resultText(first));
                c.check(sameResult(again, { code: 'named-already', counted: false, text: 'This call is already named.', reason: '' }), () => where() + ': again ' + resultText(again));
                c.check(v.moves.total === 0 && v.phase === 'work', () => where() + ': the right name is free');
                c.check(stateOf(shift, picked) === 'right', () => where() + ': state ' + stateOf(shift, picked));
            } else if (specIsMaybe(picked, f)) {
                // 'break' on a whole trunk offline: free the first time and
                // again, not a wrong name, the call still to be named.
                maybes += 1;
                maybePairs.add(picked + ' ' + f.kind);
                const want = specWrong(picked, f);
                c.check(sameResult(first, { code: 'name-maybe', counted: false, text: want.text, reason: want.reason }), () => where() + ': ' + resultText(first));
                c.check(sameResult(again, { code: 'name-repeat', counted: false, text: 'You already tried that name. ' + want.text, reason: want.reason }),
                    () => where() + ': again ' + resultText(again));
                c.check(v.moves.total === 0 && v.moves.wrongNames === 0 && v.phase === 'name', () => where() + ': a maybe costs nothing');
                c.check(stateOf(shift, picked) === 'maybe', () => where() + ': state ' + stateOf(shift, picked));
                const early = NI.act(shift, '101');
                c.check(early.code === 'name-first' && early.counted === false, () => where() + ': act before the name ' + resultText(early));
                const right = NI.name(shift, specRightName(f));
                c.check(right.code === 'name-right', () => where() + ': then the right name');
                c.check(stateOf(shift, picked) === 'maybe', () => where() + ': the maybe holds while the call is open');
            } else {
                wrongs += 1;
                pairs.add(picked + ' ' + f.kind);
                const want = specWrong(picked, f);
                c.check(want !== null, () => where() + ': no wrong-name row for this pair');
                if (!want) continue;
                c.check(sameResult(first, { code: 'name-wrong', counted: true, text: want.text, reason: want.reason }), () => where() + ': ' + resultText(first));
                c.check(sameResult(again, { code: 'name-repeat', counted: false, text: 'You already tried that name. ' + want.text, reason: want.reason }),
                    () => where() + ': again ' + resultText(again));
                c.check(v.moves.total === 1 && v.moves.wrongNames === 1 && v.phase === 'name', () => where() + ': a wrong name costs one, once');
                c.check(stateOf(shift, picked) === 'wrong', () => where() + ': state ' + stateOf(shift, picked));
                // act before the right name: free.
                const early = NI.act(shift, '101');
                c.check(sameResult(early, { code: 'name-first', counted: false, text: 'Name the problem first. The list and the drawings are enough to do it.', reason: '' }),
                    () => where() + ': act before the name ' + resultText(early));
                const right = NI.name(shift, specRightName(f));
                c.check(right.code === 'name-right', () => where() + ': then the right name');
            }
            // Any name after the right one is named-already, and free.
            for (const n of SPEC_NAMES) {
                const r = NI.name(shift, n.id);
                c.check(r.code === 'named-already' && r.counted === false, () => where() + ': ' + n.id + ' after the right name');
            }
            // Close the call, then a name is done.
            if (f.kind === 'talker') {
                const model = specTalkerModel(f);
                const route = routeOf(f.net);
                while (!model.solved) {
                    const id = route[model.lo + Math.floor((model.hi - model.lo) / 2)];
                    NI.act(shift, id);
                    model.act(id);
                }
            } else {
                NI.act(shift, specFound(f).finders[0]);
            }
            const before = NI.view(shift).moves.total;
            const done = NI.name(shift, picked);
            c.check(sameResult(done, { code: 'done', counted: false, text: 'This call is closed. ' + specFound(f).summary + '.', reason: '' }),
                () => where() + ': a name on a closed call ' + resultText(done));
            c.check(NI.view(shift).moves.total === before, () => where() + ': done is free');
            // Once the call is closed a maybe reads right where the find was
            // a break and stays a maybe where it was a failed port. Every
            // other state is as it was.
            const closed = specIsMaybe(picked, f) ? (f.kind === 'trunk-dark' ? 'right' : 'maybe')
                : picked === specRightName(f) ? 'right' : 'wrong';
            c.check(stateOf(shift, picked) === closed, () => where() + ': state on the closed call ' + stateOf(shift, picked));
        }
        finish(c);
        expect(rights).toBe(109 + 35 + 3);
        expect(maybes).toBe(6);
        expect(wrongs).toBe((109 + 35 + 3) * 4 - 6);
        expect(pairs.size, 'all twenty-six wrong pairs').toBe(15 + 3 + 8);
        expect([...maybePairs].sort()).toEqual(['break port', 'break trunk-dark']);
        expect([...pairs].filter((p) => / card$/.test(p)).sort()).toEqual(['break card', 'router card', 'talker card', 'whole card']);
        expect([...pairs].filter((p) => / port$/.test(p)).sort()).toEqual(['alone port', 'router port', 'talker port']);
        expect([...pairs].filter((p) => /^whole /.test(p)).sort())
            .toEqual(['whole break', 'whole card', 'whole router', 'whole talker', 'whole unpowered']);
        // Both whole kinds give one text for each name, word for word.
        for (const net of TRUNKS) {
            for (const n of SPEC_NAMES) {
                const a = NI.name(NI.shiftFrom(3, [[fault('trunk-dark', net, 0)]]), n.id);
                const b = NI.name(NI.shiftFrom(3, [[fault('port', net, 0)]]), n.id);
                expect(plain(a), net + ' ' + n.id).toEqual(plain(b));
            }
        }

        // Levels 1 and 2 have no names.
        for (const f of NI.deals(1).map((x) => [1, x]).concat(NI.deals(2).map((x) => [2, x]))) {
            const shift = NI.shiftFrom(f[0], [[f[1]]]);
            for (const n of SPEC_NAMES) {
                expect(plain(NI.name(shift, n.id))).toEqual({ code: 'no-names', counted: false,
                    text: 'This level has one kind of problem, a break in a cable. Go and find it.', reason: '' });
            }
            expect(NI.view(shift).moves.total).toBe(0);
            expect(NI.view(shift).names).toHaveLength(0);
        }
        expect(plain(NI.NAMES)).toEqual(SPEC_NAMES);
        expect(isDeepFrozen(NI.NAMES)).toBe(true);
    });

    // ── 18 ─────────────────────────────────────────────────────────────
    test('18: sentences', () => {
        test.setTimeout(30000);
        const c = checker();
        // Every result the sweeps of 15 to 17 produce, plus every view text
        // and readout label of a full shift on each level.
        const results = [];                     // { kind: 'stop' | 'split' | 'name' | 'next', r, id, f (stops) }
        for (const { f, id, first, second } of sweepStops()) {
            results.push({ kind: 'stop', r: first, id, f }, { kind: 'stop', r: second, id, f });
        }
        for (const { results: rs } of sweepSplitPairs()) rs.forEach(({ id, got }) => results.push({ kind: 'split', r: got, id }));
        for (const { f, first, again, shift } of sweepNames()) {
            results.push({ kind: 'name', r: first }, { kind: 'name', r: again });
            if (!shift.calls[0].named) {
                results.push({ kind: 'stop', r: NI.act(shift, '101'), id: '101', f });
                NI.name(shift, specRightName(f));
            }
            results.push({ kind: 'name', r: NI.name(shift, 'break') });
            if (f.kind !== 'talker') {
                NI.act(shift, specFound(f).finders[0]);
                results.push({ kind: 'name', r: NI.name(shift, 'router') });
            }
        }
        results.push({ kind: 'name', r: NI.name(NI.shiftFrom(2, [[fault('break', 'A', 3)]]), 'break') });
        const others = [];
        for (const level of LEVEL_IDS) {
            const row = NI.LEVELS[level - 1];
            others.push(row.intro, row.title, row.button, row.chip, ...row.rules);
            const shift = NI.newShift(level, NI.OPENING[level]);
            for (let i = 0; i < 6; i++) {
                results.push({ kind: 'next', r: NI.nextCall(shift) });
                const f = NI.truth(shift)[0];
                if (level === 3) { NI.name(shift, specRightName(f)); }
                if (f.kind === 'talker') {
                    const model = specTalkerModel(f);
                    const route = routeOf(f.net);
                    while (!model.solved) {
                        const id = route[model.lo + Math.floor((model.hi - model.lo) / 2)];
                        results.push({ kind: 'split', r: NI.act(shift, id), id });
                        model.act(id);
                    }
                } else {
                    results.push({ kind: 'stop', r: NI.act(shift, 'SWITCH'), id: 'SWITCH', f });
                    results.push({ kind: 'stop', r: NI.act(shift, specFound(f).finders[0]), id: specFound(f).finders[0], f });
                }
                const v = NI.view(shift);
                others.push(v.startText, v.jobText, v.lists.offline.head, v.lists.flaky.head, v.lists.online, v.shift.text,
                    ...v.score.map((s) => s.text), ...v.devices.map((d) => d.aria), ...v.names.map((n) => n.label));
                DEVICE_ORDER.forEach((id) => {
                    const d = NI.describe(shift, id);
                    others.push(d.strong + d.rest + d.status, d.act.label);
                });
                results.push({ kind: 'next', r: NI.nextCall(shift) });
            }
        }
        expect(results.length).toBeGreaterThan(19888 + (105 + 35 + 3) * 48 * 2 + (109 + 35 + 3) * 5 * 2);

        // No dash, no semicolon, none of the banned words: everywhere.
        const BANNED = ['usually', 'typically', 'in the field', 'meter', 'volt', 'ohm', 'plain english', 'ms/tp', 'rstp'];
        const clean = (s) => !/[‒-―;]/.test(s) && BANNED.every((w) => s.toLowerCase().indexOf(w) === -1);
        const texts = results.map((x) => x.r.text).concat(others);
        texts.forEach((s) => c.check(typeof s === 'string' && clean(s), () => 'banned: ' + s));

        // reason is a piece of text, and is there exactly where a name, a
        // stop or a split gives one.
        const NO_REASON = ['done', 'name-first', 'no-names', 'named-already', 'split-at-head', 'nothing-past', 'next', 'not-yet', 'shift-done'];
        for (const { kind, r } of results) {
            c.check(r.text.indexOf(r.reason) !== -1, () => 'reason is not in the text: ' + resultText(r));
            const empty = NO_REASON.indexOf(r.code) !== -1 || (kind === 'split' && r.code === 'repeat');
            c.check(empty ? r.reason === '' : r.reason !== '', () => kind + ' ' + r.code + ': reason ' + JSON.stringify(r.reason));
        }

        // Split sentences: no still, stays or went once the lesson's clause is out.
        const splits = results.filter((x) => x.kind === 'split');
        splits.forEach(({ r }) => c.check(!/\b(still|stays|went)\b/i.test(r.text.split('May still hold the fault').join('')),
            () => 'continuity word in a split sentence: ' + r.text));

        // Name sentences.
        const names = results.filter((x) => x.kind === 'name');
        const plainSeen = new Set();
        for (const { r } of names) {
            // A name on a closed call answers with the call's summary, and
            // the summary of a failed port names its trunk ("Trunk A's port
            // on the router failed"): the find has already shown it. Every
            // other name sentence names none.
            const portSummary = r.code === 'done' && /^This call is closed\. Trunk [ABC]'s port on the router failed\.$/.test(r.text);
            c.check(portSummary || (!/Trunk [ABC]\b/.test(r.text) && r.text.indexOf("router's end") === -1),
                () => 'a name sentence names a trunk: ' + r.text);
            if (r.code === 'name-right') c.check(r.text.indexOf('Of the five, that is') !== -1, () => 'right: ' + r.text);
            // A wrong name, and a maybe, give a plain report or this
            // building's rule, never both.
            if (r.code === 'name-wrong' || r.code === 'name-maybe') {
                const isPlain = PLAIN_REPORTS.indexOf(r.reason) !== -1;
                if (isPlain) plainSeen.add(r.reason);
                c.check(isPlain !== (r.text.indexOf('this building') !== -1), () => r.code + ': ' + r.text);
            }
        }
        expect([...plainSeen].sort()).toEqual(PLAIN_REPORTS.slice().sort());
        expect(names.some(({ r }) => r.code === 'name-maybe'), 'the sweep reached a maybe').toBe(true);

        // A stop before a find names only the controller's own net, or at a
        // head only the nets that start there.
        const NET_WORDS = [[/\bTrunk A\b/, 'A'], [/\bTrunk B\b/, 'B'], [/\bTrunk C\b/, 'C'], [/\bIP chain\b/, 'IPC'], [/\bIP ring\b/, 'IPR'],
            [/\btrunks A, B and C\b/i, 'A'], [/\btrunks A, B and C\b/i, 'B'], [/\btrunks A, B and C\b/i, 'C']];
        let stopChecks = 0;
        for (const { kind, r, id } of results) {
            if (kind !== 'stop' || r.code === 'found' || r.code === 'done' || r.code === 'name-first') continue;
            const allowed = isHeadId(id) ? NI.BUILDING.nets.filter((n) => n.head === id).map((n) => n.id) : [ROW[id].net];
            const named = NET_WORDS.filter(([re]) => re.test(r.text)).map(([, net]) => net);
            stopChecks += 1;
            c.check(named.every((net) => allowed.indexOf(net) !== -1), () => 'a stop at ' + id + ' names ' + named + ': ' + r.text);
        }
        expect(stopChecks).toBeGreaterThan(105 * 48);

        // Every counted stop at a controller the list shows offline opens
        // with that controller's own power line (after "Found it. " on a
        // find), whether it finds or misses: "has power." or "has no
        // power.", or, on the find of a quietly failed comm card, "has
        // power, and the trunk is live on both sides of it." The status is
        // specStatus's (held to the view's list by test 14). A stop never
        // changes a status, so it is the status the stop was made under.
        let offlineStops = 0;
        let offlineFinds = 0;
        let cardFinds = 0;
        for (const { kind, r, id, f } of results) {
            if (kind !== 'stop' || !r.counted || isHeadId(id)) continue;
            if (specStatus(f, id, null) !== 'offline') continue;
            offlineStops += 1;
            if (r.code === 'found') offlineFinds += 1;
            const line = (r.code === 'found' ? 'Found it. ' : '') + shortOf(id) + ' has ';
            const card = r.code === 'found' && f.kind === 'card';
            if (card) cardFinds += 1;
            const opens = card ? r.text.startsWith(line + 'power, and the trunk is live on both sides of it. ')
                : r.text.startsWith(line + 'power. ') || r.text.startsWith(line + 'no power. ');
            c.check(opens, () => 'a stop at offline ' + id + ' (' + faultText(f) + ') says no power line first: ' + r.text);
        }
        expect(offlineStops, 'counted stops at an offline controller').toBeGreaterThan(0);
        expect(offlineFinds, 'finds among them').toBeGreaterThan(0);
        expect(cardFinds, 'comm card finds among them').toBeGreaterThan(0);
        finish(c);

        // Worked lines for a stop, word for word.
        const s = NI.newShift(2, NI.OPENING[2]);
        expect(NI.act(s, '202').text).toBe('202 has power. 202 is the end of the run: dead trunk toward 204, and nothing past it. ' +
            'The break is not here. The trunk was already dead when it got to 202, so the break is back along the route, toward the router.');
        expect(NI.act(s, '303').text).toBe('Live trunk on both sides of 303. Nothing on Trunk C is offline. The trouble is on another network.');

        // The finds, word for word: the power line at the offline
        // controller, none at the online one or at the router. A break's
        // find gives the wire's order, so it names the two rooms either
        // side of the break, not the lowest and highest numbers.
        const breakReason = 'Follow Trunk B on its drawing from the router: every controller as far as 212 is online, and every one ' +
            'from 211 to the end of the run is offline. In this building a break cuts off everything past it and nothing before it, ' +
            'so it had to be between those two.';
        expect(NI.act(NI.newShift(2, NI.OPENING[2]), '211').text).toBe(
            'Found it. 211 has power. The break is between 212 and 211. ' + breakReason + ' One move.');
        expect(NI.act(NI.newShift(2, NI.OPENING[2]), '212').text).toBe(
            'Found it. The break is between 212 and 211. ' + breakReason + ' One move.');
        // A lone controller's two finds, word for word: power first in both.
        const unpowered = NI.act(namedShift(3, fault('unpowered', 'B', 2)), '105');
        expect(unpowered.text).toBe('Found it. 105 has no power. In this building a controller without power on a trunk still passes ' +
            'the trunk through, so only 105 is offline. One move. Shift done: 1 call in 1 move. That is a clean shift.');
        const card = NI.act(namedShift(3, fault('card', 'B', 2)), '105');
        const cardReason = 'In this building a controller whose comm card fails that way still passes the trunk through, ' +
            'so only 105 is offline.';
        expect(plain(card)).toEqual({ code: 'found', counted: true,
            text: 'Found it. 105 has power, and the trunk is live on both sides of it. Its comm card has failed quietly. ' + cardReason +
                ' One move. Shift done: 1 call in 1 move. That is a clean shift.',
            reason: cardReason, device: '105', moves: 1, solved: true });
        const darkReason = 'Follow Trunk C on its drawing from the router: every controller on it is offline, from 301 to the end of ' +
            'the run. In this building a break cuts off everything past it and nothing before it, so it had to be between the router and 301.';
        const oneCall = ' One move. Shift done: 1 call in 1 move. That is a clean shift.';
        const dark = NI.act(namedShift(3, fault('trunk-dark', 'C', 0)), '301');
        expect(dark.text).toBe('Found it. 301 has power. The break is between the router and 301. ' + darkReason + oneCall);
        expect(dark.reason).toBe(darkReason);
        // At the router a whole trunk offline opens with the swap. Trunk C
        // swaps with Trunk A, the next in port order counted round.
        const darkAtRouter = NI.act(namedShift(3, fault('trunk-dark', 'C', 0)), 'ROUTER');
        expect(darkAtRouter.text).toBe(
            "Found it. Trunk C is swapped with Trunk A at the router, each onto the other's port. " +
            'Trunk C stays offline and Trunk A stays online, so the trouble follows the trunk: the port is good, ' +
            'and in this building that leaves the cable. Each trunk is put back on its own port. ' +
            'The break is between the router and 301. ' + darkReason + oneCall);
        expect(darkAtRouter.reason).toBe(darkReason);
        // Trunk C's failed port, at its three kinds of stop: the router
        // finds it, the first controller sends the player to the port, and
        // the next controller says only that the trouble is back toward
        // the router, as it does for the break.
        const portReason = 'Every trunk in this building starts at its own port on the router, so a failed port takes its whole trunk ' +
            'offline and no other.';
        const portAtRouter = NI.act(namedShift(3, fault('port', 'C', 0)), 'ROUTER');
        expect(plain(portAtRouter)).toEqual({ code: 'found', counted: true,
            text: "Found it. Trunk C is swapped with Trunk A at the router, each onto the other's port. " +
                "Trunk C comes online and Trunk A goes offline, so the trouble stays with the port: Trunk C's port on the router has failed. " +
                'Each trunk is put back on its own port. ' + portReason + oneCall,
            reason: portReason, device: 'ROUTER', moves: 1, solved: true });
        const cableFineReason = 'There is no break between the router and 301, and the trunk is dead all the way from the router. ' +
            "In this building that leaves Trunk C's port on the router. Go and check it.";
        const portAtFirst = NI.act(namedShift(3, fault('port', 'C', 0)), '301');
        expect(plain(portAtFirst)).toEqual({ code: 'cable-fine', counted: true,
            text: '301 has power. 301 is the first controller on Trunk C: dead trunk to the router on one side, dead trunk to 303 on the other. ' +
                cableFineReason,
            reason: cableFineReason, device: '301', moves: 1, solved: false });
        const nextReason = 'The trunk was already dead when it got to 303, so the trouble is back along the route, toward the router.';
        for (const kind of WHOLE) {
            const r = NI.act(namedShift(3, fault(kind, 'C', 0)), '303');
            expect(plain(r), kind).toEqual({ code: 'downstream', counted: true,
                text: '303 has power. Dead trunk on both sides of 303. ' + nextReason,
                reason: nextReason, device: '303', moves: 1, solved: false });
        }
        // Trunk A's and Trunk B's partners: B and C.
        expect(NI.act(namedShift(3, fault('port', 'A', 0)), 'ROUTER').text).toContain(
            "Trunk A is swapped with Trunk B at the router, each onto the other's port. Trunk A comes online and Trunk B goes offline");
        expect(NI.act(namedShift(3, fault('port', 'B', 0)), 'ROUTER').text).toContain(
            "Trunk B is swapped with Trunk C at the router, each onto the other's port. Trunk B comes online and Trunk C goes offline");
        // The maybe and the router name on a whole trunk offline, word for
        // word, and the closed call's summary of a failed port.
        const maybeWhy = 'In this building one whole trunk offline is one of two things: its port on the router has failed, ' +
            'or its cable has a break before the first controller. The list and the drawings cannot say which, so a whole trunk offline ' +
            'has a name of its own. Naming it a break costs no move.';
        const mp = NI.shiftFrom(3, [[fault('port', 'A', 0)]]);
        expect(plain(NI.name(mp, 'break'))).toEqual({ code: 'name-maybe', counted: false, text: 'Maybe a break. ' + maybeWhy, reason: maybeWhy });
        expect(NI.name(mp, 'router').text).toBe('Not the router without power. Every trunk in this building starts at the router, ' +
            'so with the router without power all three trunks would be offline. They are not. One whole trunk offline has a name of its own.');
        NI.name(mp, 'whole');
        NI.act(mp, 'ROUTER');
        expect(NI.name(mp, 'break').text).toBe("This call is closed. Trunk A's port on the router failed.");

        // Whole stop lines of the kinds the lines above do not spell out
        // whole, word for word as the page shows them on the opening shifts
        // of Levels 2 and 3: a stop short of the break, the router with
        // nothing wrong at it, a repeat, a lone controller's neighbour, and
        // the router without power, from a trunk and at the router. Each is
        // copied from the page, never built from the engine's pieces.
        const at = (shift, id) => { const r = NI.act(shift, id); return [r.code, r.text]; };
        const l2 = NI.newShift(2, NI.OPENING[2]);
        expect(at(l2, '208')).toEqual(['upstream', 'Live trunk on both sides of 208. The break is not here. ' +
            'The trunk is live through 208, so the break is further along the route, away from the router.']);
        expect(at(l2, 'ROUTER')).toEqual(['head-fine', 'The router has power. Trunk A is live to 108. Trunk B is live to 101. ' +
            'Trunk C is live to 301. Nothing is wrong at the router.']);
        NI.act(l2, '303');
        expect(at(l2, '303')).toEqual(['repeat', 'You already stopped at 303. Live trunk on both sides of 303. ' +
            'Nothing on Trunk C is offline. The trouble is on another network.']);
        const l3 = NI.newShift(3, NI.OPENING[3]);
        NI.name(l3, 'alone');
        expect(at(l3, '103')).toEqual(['not-this-one', 'Live trunk on both sides of 103. Nothing is wrong at 103. ' +
            'One controller on Trunk B is offline, and it is not this one.']);
        expect(at(l3, '103')).toEqual(['repeat', 'You already stopped at 103. Live trunk on both sides of 103. ' +
            'Nothing is wrong at 103. One controller on Trunk B is offline, and it is not this one.']);
        NI.act(l3, '105');
        NI.nextCall(l3);
        NI.name(l3, 'whole');
        NI.act(l3, 'ROUTER');
        NI.nextCall(l3);
        expect(plain(NI.truth(l3))).toEqual([fault('router', null, null)]);
        NI.name(l3, 'router');
        expect(at(l3, '110')).toEqual(['router-dark', '110 has power. Dead trunk on both sides of 110. ' +
            'The trunk was already dead when it got to 110, so the trouble is back along the route, toward the router.']);
        expect(at(l3, 'ROUTER')).toEqual(['found', 'Found it. The router has no power. Every trunk in this building starts at ' +
            'the router, so trunks A, B and C are all offline. 2 moves. The list and the drawings pointed here in one move.']);

        // The talker sentence on the Level 3 opening shift's troublemaker
        // call, split at the middle each time. The troublemaker at room 201
        // on Trunk B takes 4 middle splits and its par is 5: the sentence
        // prints the 4 moves and the bound 5, and never the target.
        const op = NI.newShift(3, NI.OPENING[3]);
        let talkerCalls = 0;
        let talkerText = null;
        let talkerSplits = 0;
        for (let i = 0; i < 6; i++) {
            const f = NI.truth(op)[0];
            NI.name(op, specRightName(f));
            if (f.kind === 'talker') {
                talkerCalls += 1;
                expect([f.net, routeOf(f.net)[f.at]], 'the opening shift\'s troublemaker').toEqual(['B', '201']);
                expect([specTarget(f), specPar(f)], 'its target and par, by the arithmetic worked out here').toEqual([4, 5]);
                for (let guard = 0; guard < 12 && NI.view(op).phase === 'work'; guard++) {
                    const sus = NI.view(op).suspects || routeOf(f.net);
                    const r = NI.act(op, sus[Math.floor((sus.length - 1) / 2)]);
                    talkerSplits += 1;
                    talkerText = r.text;
                }
            } else {
                NI.act(op, specFound(f).finders[0]);
            }
            if (i < 5) expect(NI.nextCall(op).code).toBe('next');
        }
        expect(talkerCalls, 'the opening shift has one troublemaker call').toBe(1);
        expect(talkerSplits).toBe(4);
        expect(talkerText).toContain(' One controller left: 201 is the troublemaker. 4 moves. Splitting what is left at the middle ' +
            'each time never needs more than 5 on Trunk B.');
        expect(/(\d+) moves\. Splitting what is left at the middle each time never needs more than (\d+) on Trunk B\./.exec(talkerText)
            .slice(1).map(Number)).toEqual([4, 5]);
        expect(talkerText, 'no sentence quotes the target').not.toMatch(/can do it in/);

        // LEVELS deep-equals the level table written out above.
        expect(plain(NI.LEVELS)).toEqual(SPEC_LEVELS);
        for (const i of [0, 1, 2]) expect(plain(NI.LEVELS[i].rules)).toEqual(SPEC_LEVELS[i].rules);
    });

    // ── 19 ─────────────────────────────────────────────────────────────
    test('19: scores', () => {
        const route = (net) => routeOf(net);
        // A shift played clean: Level 2's opening, one stop a call.
        const clean = NI.newShift(2, NI.OPENING[2]);
        for (let i = 0; i < 6; i++) {
            const f = NI.truth(clean)[0];
            const r = NI.act(clean, route(f.net)[f.at]);
            if (i < 5) {
                expect(r.text.endsWith(' One move.')).toBe(true);
                expect(NI.nextCall(clean).code).toBe('next');
            } else {
                expect(r.text.endsWith(' One move. Shift done: 6 calls in 6 moves. That is a clean shift.')).toBe(true);
            }
        }
        let v = plain(NI.view(clean));
        expect(v.shift).toEqual({ moves: 6, done: true, clean: 6, par: 6, target: 6,
            text: 'Shift done: 6 calls in 6 moves. That is a clean shift.' });
        expect(v.score.map((s) => s.text)).toEqual([
            'Call 1: 1 move. Break between 212 and 211.',
            'Call 2: 1 move. Break between 207 and 201.',
            'Call 3: 1 move. Break between 107 and 307.',
            'Call 4: 1 move. Break between 108 and 110.',
            'Call 5: 1 move. Break between 301 and 303.',
            'Call 6: 1 move. Break between RTU-2 and RTU-3.',
        ]);
        expect(v.score.every((s) => s.clean && s.moves === 1 && s.par === 1)).toBe(true);
        expect(v.score.map((s) => s.call)).toEqual([1, 2, 3, 4, 5, 6]);

        // One over: a missed stop at 202, the end of the run, before the find.
        const over = NI.newShift(2, NI.OPENING[2]);
        expect(NI.act(over, '202').code).toBe('downstream');
        let r = NI.act(over, '211');
        expect(r.text.endsWith(' 2 moves. The list and the drawings pointed here in one move.')).toBe(true);
        for (let i = 1; i < 6; i++) {
            NI.nextCall(over);
            const f = NI.truth(over)[0];
            r = NI.act(over, route(f.net)[f.at - 1]);       // the controller before the break finds it too
        }
        expect(r.text.endsWith(' One move. Shift done: 6 calls in 7 moves. 5 of the 6 calls had no wasted move. Reading every call right takes 6.')).toBe(true);
        v = plain(NI.view(over));
        expect(v.shift).toEqual({ moves: 7, done: true, clean: 5, par: 6, target: 6,
            text: 'Shift done: 6 calls in 7 moves. 5 of the 6 calls had no wasted move. Reading every call right takes 6.' });
        expect(v.score[0]).toEqual({ call: 1, moves: 2, par: 1, clean: false, text: 'Call 1: 2 moves. Break between 212 and 211.' });
        expect(plain(NI.nextCall(over))).toEqual({ code: 'shift-done', counted: false, text: v.shift.text, reason: '' });

        // A talker found in fewer splits than the midpoint path: luck, said honestly.
        const lucky = namedShift(3, fault('talker', 'A', 0));
        r = NI.act(lucky, '108');
        expect(r.code).toBe('found');
        expect(r.text).toBe('Trunk A split past 108. Connected: 108. Cut off: 107, 109 to 112 and 307 to 312. The connected part is flaky, so the troublemaker is in it. ' +
            'One controller left: 108 is the troublemaker. 1 move. Splitting what is left at the middle each time ' +
            'never needs more than 4 on Trunk A. Shift done: 1 call in 1 move. That is a clean shift.');
        v = plain(NI.view(lucky));
        expect(v.shift).toEqual({ moves: 1, done: true, clean: 1, par: 4, target: 4, text: 'Shift done: 1 call in 1 move. That is a clean shift.' });
        expect(v.score).toEqual([{ call: 1, moves: 1, par: 4, clean: true, text: 'Call 1: 1 move. 108 transmitting when it should not.' }]);

        // A troublemaker call and a call closed by stops on one shift: the
        // shift line quotes the sum of the pars (3 + 1 = 4), never the sum
        // of the targets (2 + 1 = 3).
        const drafted = NI.shiftFrom(3, [[fault('talker', 'C', 2)], [fault('unpowered', 'A', 3)]]);
        NI.name(drafted, 'talker');
        expect(NI.act(drafted, '305').code).toBe('connected-part');     // the middle of Trunk C (index 2 of 0 to 5)
        r = NI.act(drafted, '303');                                       // the middle of 301, 303 and 305 (index 1)
        expect(r.code).toBe('found');
        expect(r.text.endsWith(' 2 moves. Splitting what is left at the middle each time never needs more than 3 on Trunk C.')).toBe(true);
        // A closed call that is not the shift's last: every player's next
        // move is { type: 'next' }.
        expect(NI.view(drafted).phase).toBe('closed');
        for (const kind of ['walker', 'method', 'evidence']) {
            expect(plain(NI.player(kind, NI.view(drafted))), kind + ' on a closed call').toEqual({ type: 'next' });
        }
        expect(plain(NI.player('walker', NI.view(drafted), { readsNetwork: true }))).toEqual({ type: 'next' });
        expect(plain(NI.nextCall(drafted))).toEqual({ code: 'next', counted: false, text: 'Call 2 of 2. 1 controller is offline.', reason: '' });
        expect(NI.name(drafted, 'break').code).toBe('name-wrong');
        expect(NI.name(drafted, 'alone').code).toBe('name-right');
        r = NI.act(drafted, '111');
        expect(r.code).toBe('found');
        v = plain(NI.view(drafted));
        expect(v.shift.moves).toBe(4);
        expect(v.shift.par).toBe(4);
        expect(v.shift.target).toBe(3);
        // The line quotes the sum of the pars (3 and 1), never the target.
        expect(v.shift.text).toBe('Shift done: 2 calls in 4 moves. 1 of the 2 calls had no wasted move. Reading every call right and splitting at the middle each time never needs more than 4.');
        expect(v.shift.text).not.toContain('clean shift');
        expect(r.text.endsWith(' 2 moves. The list and the drawings pointed here in one move. ' + v.shift.text)).toBe(true);
        expect(v.score.map((s) => s.clean)).toEqual([true, false]);
        // A score row's par is the call's par, never its target: here the
        // talker's target is 2 and its par 3.
        expect(v.score).toEqual([
            { call: 1, moves: 2, par: 3, clean: true, text: 'Call 1: 2 moves. 305 transmitting when it should not.' },
            { call: 2, moves: 2, par: 1, clean: false, text: 'Call 2: 2 moves. 111 without power.' },
        ]);

        // The Level 3 opening shift read right and split at the middle, by
        // hand: 9 moves, par 10, target 9, a clean shift. The evidence
        // player plays the same shift below.
        const best = NI.newShift(3, NI.OPENING[3]);
        for (let i = 0; i < 6; i++) {
            const f = NI.truth(best)[0];
            NI.name(best, specRightName(f));
            if (f.kind === 'talker') {
                const model = specTalkerModel(f);
                while (!model.solved) {
                    const id = route(f.net)[model.lo + Math.floor((model.hi - model.lo) / 2)];
                    NI.act(best, id);
                    model.act(id);
                }
            } else {
                NI.act(best, specFound(f).finders[0]);
            }
            const n = NI.nextCall(best);
            expect(n.code).toBe(i < 5 ? 'next' : 'shift-done');
        }
        v = plain(NI.view(best));
        expect(v.shift).toEqual({ moves: 9, done: true, clean: 6, par: 10, target: 9, text: 'Shift done: 6 calls in 9 moves. That is a clean shift.' });

        // The Level 3 opening shift played by the evidence player: 9 moves,
        // shift.par 10, shift.target 9, a clean shift. Its score and shift
        // line are the ones played by hand above (by hand a break was found
        // from the controller before it, the player finds it from the first
        // one offline, so the stops differ by device and by nothing else).
        const played = NI.newShift(3, NI.OPENING[3]);
        for (let i = 0; i < 6; i++) {
            playCall('evidence', played);
            NI.nextCall(played);
        }
        const vp = plain(NI.view(played));
        expect(vp.shift.moves).toBe(9);
        expect(vp.shift.par).toBe(10);
        expect(vp.shift.target).toBe(9);
        expect(vp.shift.text.endsWith('That is a clean shift.')).toBe(true);
        expect(vp.shift).toEqual(v.shift);
        expect(vp.score).toEqual(v.score);
        expect(NI.player('evidence', NI.view(played)), 'a done shift has no next move').toBe(null);

        // What the talker sentence claims, played out on every troublemaker
        // deal. "never needs more than {par}": with EITHER middle at every
        // step (both whenever an odd number of suspects is left, every
        // combination of them), no path takes more than the call's par. The
        // numbers are read back out of the sentence the find prints, so the
        // sentence is held to the play itself, and to the par worked out
        // here beside it. The target is quoted by no sentence and is data:
        // the engine's own middle path (split past route[lo + floor((hi -
        // lo) / 2)]) closes the call in exactly view().shift.target, and on
        // some deals the other middle takes more than that, on some fewer.
        // worst[deal] keeps the most any middle path takes, for the sweep
        // after this one.
        const SAYS = /(\d+) moves?\. Splitting what is left at the middle each time never needs more than (\d+) on (Trunk [ABC])\./;
        const mid = checker();
        let talkerDeals = 0;
        let paths = 0;
        let ownPaths = 0;
        let forks = 0;
        const overTarget = new Set();
        const underTarget = new Set();
        const worst = {};
        const walk = (shift, f, route, trail, own, deal) => {
            const vw = NI.view(shift);
            const where = () => deal + ', ' + (own ? "the engine's own middle path" : 'path') + ' ' + trail.join(' ');
            if (vw.phase !== 'work') {
                paths += 1;
                if (own) ownPaths += 1;
                mid.check(vw.phase === 'done' && vw.last.code === 'found', () => where() + ': not closed by a find, ' + vw.phase);
                // The find names the real troublemaker, in its mark, on its
                // box and in its words, whichever middles led there.
                const talker = route[f.at];
                mid.check(canon(plain(vw.marks)) === canon([{ type: 'talker', net: f.net, device: talker }]),
                    () => where() + ': the find is marked ' + canon(plain(vw.marks)) + ', not ' + talker);
                mid.check(vw.devices.filter((d) => d.mark === 'found').map((d) => d.id).join(' ') === talker,
                    () => where() + ': the found box is not on ' + talker);
                mid.check(vw.last.text.indexOf(' One controller left: ' + shortOf(talker) + ' is the troublemaker. ') !== -1,
                    () => where() + ': the find does not name ' + talker + ': ' + vw.last.text);
                const said = SAYS.exec(vw.last.text);
                if (!mid.check(!!said, () => where() + ': no talker sentence in ' + vw.last.text)) return;
                const [m, par] = said.slice(1, 3).map(Number);
                mid.check(m === trail.length && m === vw.moves.total, () => where() + ': the sentence says ' + m + ' moves');
                mid.check(par === specPar(f) && par === vw.par, () => where() + ': the sentence says par ' + par);
                mid.check(said[3] === NETS[f.net].name, () => where() + ': the sentence names ' + said[3]);
                mid.check(m <= par, () => where() + ': needs ' + m + ', more than the ' + par + ' the sentence promises');
                mid.check(!/can do it in/.test(vw.last.text), () => where() + ': a sentence quotes the target');
                const target = specTarget(f);
                mid.check(vw.shift.target === target, () => where() + ': shift.target ' + vw.shift.target + ', not ' + target);
                if (own) mid.check(m === target, () => where() + ': takes ' + m + ', not the target ' + target);
                if (m > target) overTarget.add(deal);
                if (m < target) underTarget.add(deal);
                worst[deal] = Math.max(worst[deal] || 0, m);
                return;
            }
            const sus = vw.suspects || route;
            const lo = route.indexOf(sus[0]);
            const hi = lo + sus.length - 1;
            mid.check(route.slice(lo, hi + 1).join(' ') === sus.join(' '), () => where() + ': the suspects are not one stretch of the route');
            const engines = lo + Math.floor((hi - lo) / 2);
            const choices = [engines];
            if (sus.length % 2 === 1) { choices.push(engines - 1); forks += 1; }
            choices.forEach((s, k) => {
                // Both are middles: the two parts of the suspects differ by one at most.
                mid.check(Math.abs((s - lo + 1) - (hi - s)) <= 1 && s >= lo && s < hi, () => where() + ': ' + route[s] + ' is not a middle');
                const next = plain(shift);
                const r = NI.act(next, route[s]);
                mid.check(r.counted && (r.code === 'cut-off-part' || r.code === 'connected-part' || r.code === 'found'),
                    () => where() + ' then ' + route[s] + ': ' + r.code);
                walk(next, f, route, trail.concat(route[s]), own && k === 0, deal);
            });
        };
        for (const f of NI.deals(3)) {
            if (f.kind !== 'talker') continue;
            talkerDeals += 1;
            walk(namedShift(3, f), f, route(f.net), [], true, faultText(f));
        }
        expect(talkerDeals, 'troublemaker deals played').toBe(38);
        expect(ownPaths, "one engine's own middle path a deal").toBe(38);
        expect(paths, 'paths played, every choice of middle').toBeGreaterThan(talkerDeals);
        expect(forks, 'steps with two middles').toBeGreaterThan(0);
        // The target depends on which middle is taken: on some deals a
        // middle path takes more than it, and on 14 of the 38 one takes a
        // move fewer. That is why no sentence quotes it.
        expect(overTarget.size, 'deals where a middle path takes more than the target').toBeGreaterThan(0);
        expect(underTarget.size, 'deals where a middle path takes fewer than the target').toBe(14);
        expect(Object.keys(worst)).toHaveLength(38);
        finish(mid);

        // The shift line adds up from the call lines. A scripted player that
        // makes mistakes plays every shift of seeds 0 to 1999 at each level:
        // on some calls a wrong name first, on some a stop that misses
        // before the find, on some a first split that is not a middle, on
        // some a split that tells nothing (idle). From the printed lines a
        // reader can count the calls that lost nothing: a stop call whose
        // line is "One move.", and a troublemaker call whose moves are no
        // more than the bound its line prints, with no wrong name and no
        // idle split (the player knows both, having made them). The shift
        // line's count must be that number and its moves the sum of the
        // call lines' moves. Its bound P must be the sum of the pars, and a
        // shift with every call read right never exceeds it: a stop call
        // read right takes one stop, and a troublemaker call split at a
        // middle every time takes at most worst[deal].
        // A stop call's line: "One move.", or its moves and what pointed
        // there. On a whole trunk offline instead, one stop at the router
        // settles it when more than one stop was made, and one stop settled
        // it, the rest on wrong names, when one was.
        const POINTED = 'The list and the drawings pointed here in one move';
        const BY_ROUTER = 'Here one stop at the router settles a whole trunk offline';
        const ONE_STOP = 'One stop settled it. The rest went on naming it wrong';
        const STOP_LINE = new RegExp('(?:^|\\. )(?:One move|(\\d+) moves\\. (' + POINTED + '|' + BY_ROUTER + '|' +
            ONE_STOP.replace('.', '\\.') + '))\\.$');
        const TALK_LINE = /\. (\d+) moves?\. Splitting what is left at the middle each time never needs more than (\d+) on (Trunk [ABC])\.$/;
        const SHIFT_LINE = new RegExp('^Shift done: (\\d+) calls? in (\\d+) moves?\\. (?:That is a clean shift\\.|' +
            '(\\d+) of the (\\d+) calls? had no wasted move\\. Reading every call right ' +
            '(takes|and splitting at the middle each time never needs more than) (\\d+)\\.)$');
        const isMiddle = (s, lo, hi) => s >= lo && s < hi && Math.abs((s - lo + 1) - (hi - s)) <= 1;
        const adds = checker();
        const seen = { shifts: 0, lines: 0, clean: 0, notClean: 0, boundChecked: 0, readRight: 0,
            offMiddleWithin: 0, offMiddleOver: 0, wrongWithinBound: 0, idleWithinBound: 0, extraStops: 0,
            maybes: 0, maybeOneMove: 0, byRouter: 0, oneStop: 0 };
        // One call, played with the mistakes `r` picks. Returns what the
        // player did and the call's closing line as printed. On a whole
        // trunk offline it also names 'break' first half the time, a
        // maybe, which is free and is no mistake.
        const sloppyCall = (shift, level, r, where) => {
            const f = NI.truth(shift)[0];
            const did = { wrong: false, extraStop: false, offMiddle: false, idle: false, maybe: false };
            if (level === 3) {
                if (isWhole(f.kind) && r() < 0.5) {
                    const res = NI.name(shift, 'break');
                    adds.check(res.code === 'name-maybe' && !res.counted, () => where + ': a maybe was ' + res.code);
                    did.maybe = true;
                }
                if (r() < 0.2) {
                    const wrongs = SPEC_NAMES.map((n) => n.id).filter((id) => id !== specRightName(f) && !specIsMaybe(id, f));
                    const res = NI.name(shift, wrongs[Math.floor(r() * wrongs.length)]);
                    adds.check(res.code === 'name-wrong' && res.counted, () => where + ': a wrong name was ' + res.code);
                    did.wrong = true;
                }
                NI.name(shift, specRightName(f));
            }
            let last;
            if (f.kind !== 'talker') {
                const finders = specFound(f).finders;
                if (r() < 0.25) {
                    const misses = DEVICE_ORDER.filter((id) => finders.indexOf(id) === -1);
                    const res = NI.act(shift, misses[Math.floor(r() * misses.length)]);
                    adds.check(res.counted && res.code !== 'found', () => where + ': the missed stop was ' + res.code);
                    did.extraStop = true;
                }
                last = NI.act(shift, finders[Math.floor(r() * finders.length)]);
            } else {
                const route = routeOf(f.net);
                const n = route.length;
                const pick = r();
                if (pick < 0.15) {
                    // Past a controller on another trunk, or past the last one.
                    const other = TRUNKS.filter((t) => t !== f.net)[Math.floor(r() * 2)];
                    const res = NI.act(shift, r() < 0.5 ? routeOf(other)[0] : route[n - 1]);
                    adds.check(res.counted && (res.code === 'split-steady' || res.code === 'nothing-past'), () => where + ': the idle split was ' + res.code);
                    did.idle = true;
                } else if (pick < 0.4) {
                    adds.check(!isMiddle(0, 0, n - 1), () => where + ': the first controller is a middle of ' + f.net);
                    last = NI.act(shift, route[0]);
                    did.offMiddle = true;
                }
                for (let guard = 0; guard < 12 && !shift.calls[shift.index].solved; guard++) {
                    const sus = shift.calls[shift.index].suspects;
                    const lo = sus ? sus.lo : 0;
                    const hi = sus ? sus.hi : n - 1;
                    last = NI.act(shift, route[lo + Math.floor((hi - lo) / 2)]);
                }
            }
            adds.check(last && last.code === 'found' && shift.calls[shift.index].solved, () => where + ': the call did not close');
            return { f, did, text: last ? last.text : '' };
        };
        for (const level of [2, 3]) {
            for (let seed = 0; seed < SEEDS; seed++) {
                const shift = NI.newShift(level, seed);
                const calls = [];
                let shiftText = null;
                for (let i = 0; i < 6; i++) {
                    const where = 'L' + level + ' seed ' + seed + ' call ' + (i + 1);
                    const r = NI.rng(((((level - 1) * 100000) + seed) * 8 + i) >>> 0);
                    const c = sloppyCall(shift, level, r, where);
                    // The last call's find ends with the shift line.
                    let text = c.text;
                    const cut = text.indexOf(' Shift done: ');
                    adds.check((cut !== -1) === (i === 5), () => where + ': the shift line in the wrong place');
                    if (cut !== -1) { shiftText = text.slice(cut + 1); text = text.slice(0, cut); }
                    if (c.f.kind === 'talker') {
                        const said = TALK_LINE.exec(text);
                        if (!adds.check(!!said, () => where + ': no troublemaker line in ' + text)) continue;
                        const m = Number(said[1]);
                        const bound = Number(said[2]);
                        const within = m <= bound;
                        if (c.did.offMiddle) seen[within ? 'offMiddleWithin' : 'offMiddleOver'] += 1;
                        if (c.did.wrong && within) seen.wrongWithinBound += 1;
                        if (c.did.idle && within) seen.idleWithinBound += 1;
                        if (!c.did.wrong && !c.did.idle && !c.did.offMiddle) adds.check(within, () => where + ': split at the middle and still over the bound');
                        calls.push({ f: c.f, did: c.did, m, noLoss: within && !c.did.wrong && !c.did.idle });
                    } else {
                        const said = STOP_LINE.exec(text);
                        if (!adds.check(!!said, () => where + ': no stop line in ' + text)) continue;
                        const m = said[1] === undefined ? 1 : Number(said[1]);
                        adds.check(m > 1 || said[1] === undefined, () => where + ': "' + m + ' moves" for one');
                        if (c.did.extraStop) seen.extraStops += 1;
                        // "One move." is exactly a call read right, a maybe
                        // or none: a maybe is never counted in the line.
                        adds.check((m === 1) === (!c.did.wrong && !c.did.extraStop), () => where + ': ' + m + ' move(s) after ' + JSON.stringify(c.did));
                        if (c.did.maybe) seen.maybes += 1;
                        if (c.did.maybe && m === 1) seen.maybeOneMove += 1;
                        // What pointed there: the list and the drawings on
                        // every kind but a whole trunk offline, and there the
                        // router when more than one stop was made, the one
                        // stop when it was not.
                        if (m > 1) {
                            const wantWhy = !isWhole(c.f.kind) ? POINTED : c.did.extraStop ? BY_ROUTER : ONE_STOP;
                            adds.check(said[2] === wantWhy, () => where + ': ' + faultText(c.f) + ' says "' + said[2] + '" after ' + JSON.stringify(c.did));
                            if (said[2] === BY_ROUTER) seen.byRouter += 1;
                            if (said[2] === ONE_STOP) seen.oneStop += 1;
                        }
                        calls.push({ f: c.f, did: c.did, m, noLoss: m === 1 });
                    }
                    seen.lines += 1;
                    if (i < 5) adds.check(NI.nextCall(shift).code === 'next', () => where + ': no next call');
                }
                const where = 'L' + level + ' seed ' + seed;
                seen.shifts += 1;
                if (!adds.check(calls.length === 6 && shiftText !== null, () => where + ': not every line read')) continue;
                const done = NI.nextCall(shift);
                adds.check(done.code === 'shift-done' && done.text === shiftText, () => where + ': the shift line differs: ' + done.text);
                const said = SHIFT_LINE.exec(shiftText);
                if (!adds.check(!!said, () => where + ': no shift line in ' + shiftText)) continue;
                const k = Number(said[1]);
                const M = Number(said[2]);
                const noLoss = calls.filter((c) => c.noLoss).length;
                const P = calls.reduce((a, c) => a + specPar(c.f), 0);
                const readRight = calls.every((c) => !c.did.wrong && !c.did.extraStop && !c.did.offMiddle && !c.did.idle);
                adds.check(k === 6 && M === calls.reduce((a, c) => a + c.m, 0), () => where + ': ' + shiftText + ' against lines of ' + calls.map((c) => c.m).join(', '));
                if (said[3] === undefined) {
                    seen.clean += 1;
                    adds.check(noLoss === k, () => where + ': a clean shift, but ' + noLoss + ' of ' + k + ' lines show no loss');
                } else {
                    seen.notClean += 1;
                    const c = Number(said[3]);
                    const printedP = Number(said[6]);
                    adds.check(c === noLoss, () => where + ': the shift line counts ' + c + ', the lines show ' + noLoss + ': ' + shiftText);
                    adds.check(Number(said[4]) === k, () => where + ': ' + said[4] + ' calls');
                    adds.check(said[5] === (level === 3 ? 'and splitting at the middle each time never needs more than' : 'takes'),
                        () => where + ': the wrong form, ' + said[5]);
                    adds.check(printedP === P, () => where + ': P is ' + printedP + ', the pars sum to ' + P);
                    // Every call read right: one stop a stop call, and the
                    // most any middle path takes on each troublemaker call.
                    const right = calls.reduce((a, x) => a + (x.f.kind === 'talker' ? worst[faultText(x.f)] : 1), 0);
                    const evidence = calls.reduce((a, x) => a + specTarget(x.f), 0);
                    adds.check(right <= printedP && evidence <= printedP, () => where + ': read right takes up to ' + right + ', over the printed ' + printedP);
                    seen.boundChecked += 1;
                }
                if (readRight) {
                    seen.readRight += 1;
                    adds.check(said[3] === undefined && M <= P, () => where + ': read right, but ' + shiftText);
                }
            }
        }
        finish(adds);
        expect(seen.shifts).toBe(2 * SEEDS);
        expect(seen.lines).toBe(2 * SEEDS * 6);
        for (const key of Object.keys(seen)) expect(seen[key], key).toBeGreaterThan(0);

        // nextCall's three codes.
        const nc = NI.newShift(3, NI.OPENING[3]);
        expect(plain(NI.nextCall(nc))).toEqual({ code: 'not-yet', counted: false, text: 'Close this call first.', reason: '' });
        NI.name(nc, 'alone');
        expect(NI.nextCall(nc).code, 'work is not closed either').toBe('not-yet');
        NI.act(nc, '105');
        expect(plain(NI.nextCall(nc))).toEqual({ code: 'next', counted: false, text: 'Call 2 of 6. 12 controllers are offline.', reason: '' });
        expect(NI.view(nc).call).toBe(2);
        expect(NI.view(nc).phase).toBe('name');

        // againText's forms.
        expect(NI.againText(9, null)).toBe('');
        expect(NI.againText(9, undefined)).toBe('');
        expect(NI.againText(9, 12)).toBe('Last time on this shift: 12 moves. This time: 9. Better.');
        expect(NI.againText(9, 9)).toBe('Last time on this shift: 9 moves. This time: the same.');
        expect(NI.againText(14, 9)).toBe('Last time on this shift: 9 moves. This time: 14.');
    });

    // ── 20 ─────────────────────────────────────────────────────────────
    test('20: honest, no coin toss', () => {
        test.setTimeout(30000);
        const plays = allPlays();
        const c = checker();
        let nonTalker = 0;
        let firstStopFinds = 0;
        let level2 = 0;
        let talkers = 0;
        const needs = { A: [], B: [], C: [] };
        for (const level of [2, 3]) {
            for (const { f, by } of plays[level]) {
                const e = by.evidence;
                const where = () => 'L' + level + ' ' + faultText(f) + ', evidence player';
                c.check(e.phase === 'done' && e.score.length === 1, () => where() + ': the call never closed');
                // H2: on all 147 Level 3 deals, never a name-wrong.
                if (level === 3) {
                    level2 += 1;
                    c.check(e.wrong === 0 && e.log.every((x) => x.r.code !== 'name-wrong'), () => where() + ': a wrong name');
                    c.check(e.log[0].m.type === 'name' && e.log[0].r.code === 'name-right', () => where() + ': the first move is not the right name');
                }
                if (f.kind !== 'talker') {
                    // H1: the first act is a find. One stop, every time.
                    nonTalker += 1;
                    const acts = e.log.filter((x) => x.m.type === 'act');
                    if (c.check(acts.length === 1 && acts[0].r.code === 'found' && e.stops === 1 && e.moves === 1,
                        () => where() + ': ' + acts.map((x) => x.m.device + ' ' + x.r.code).join(', '))) firstStopFinds += 1;
                } else {
                    // H3: closed in at most splitsFor(n) splits.
                    talkers += 1;
                    const bound = NI.splitsFor(routeOf(f.net).length);
                    c.check(e.splits <= bound && e.moves === e.splits && e.stops === 0, () => where() + ': ' + e.splits + ' splits against ' + bound);
                    needs[f.net].push(e.splits);
                }
                // H5 on every deal: moves equal the target, the row is clean,
                // and the shift line says so.
                c.check(e.moves === e.target && e.score.every((s) => s.clean) && e.text.endsWith('That is a clean shift.'),
                    () => where() + ': ' + e.moves + ' moves, target ' + e.target + ', ' + e.text);
            }
        }
        finish(c);
        expect(nonTalker, '34 at Level 2 and 71 + 35 + 3 at Level 3').toBe(105 + 35 + 3);
        expect(firstStopFinds).toBe(105 + 35 + 3);
        expect(level2).toBe(109 + 35 + 3);
        expect(talkers).toBe(38);
        // H3's second half: on each trunk some talker needs exactly the bound.
        expect([needs.A.length, needs.B.length, needs.C.length]).toEqual([12, 20, 6]);
        expect([Math.max(...needs.A), Math.max(...needs.B), Math.max(...needs.C)])
            .toEqual([NI.splitsFor(12), NI.splitsFor(20), NI.splitsFor(6)]);
        expect([Math.max(...needs.A), Math.max(...needs.B), Math.max(...needs.C)]).toEqual([4, 5, 3]);

        // H5 on every seed from 0 to 1999, through the map: the evidence
        // player's moves are the shift's target, and every call is clean.
        const h5 = checker();
        for (const level of [2, 3]) {
            for (const s of seedSums(level)) {
                h5.check(s.evidence === s.target && s.clean, () => 'L' + level + ' seed ' + s.seed + ': ' + s.evidence + ' moves, target ' + s.target);
            }
        }
        finish(h5, 2 * SEEDS);

        // H5 on whole shifts, read off view() itself: the opening shifts and
        // seeds 0 to 199 on both levels, played call by call.
        const whole = checker();
        for (const level of [2, 3]) {
            const seeds = [NI.OPENING[level]];
            for (let seed = 0; seed < 200; seed++) seeds.push(seed);
            for (const seed of seeds) {
                const shift = NI.newShift(level, seed);
                for (let i = 0; i < 6; i++) {
                    playCall('evidence', shift);
                    NI.nextCall(shift);
                }
                const v = NI.view(shift);
                whole.check(v.phase === 'done' && v.shift.done && v.shift.moves === v.shift.target && v.score.length === 6 &&
                    v.score.every((s) => s.clean) && v.shift.clean === 6 && v.shift.text.endsWith('That is a clean shift.'),
                () => 'L' + level + ' seed ' + seed + ': ' + v.shift.moves + ' moves, target ' + v.shift.target + ', ' + v.shift.text);
            }
        }
        finish(whole, 2 * 201);
    });

    // ── 21 ─────────────────────────────────────────────────────────────
    test("21: Level 2's idea", () => {
        const plays = allPlays();
        // The devices the walk order holds on nets ahead of the faulted one:
        // everything before the net's last controller that is neither on its
        // route nor its head (with readsNetwork the walker keeps the head).
        const ahead = (net) => {
            const route = routeOf(net);
            const end = SPEC_WALK.indexOf(route[route.length - 1]);
            return SPEC_WALK.slice(0, end + 1).filter((id) => id !== NETS[net].head && route.indexOf(id) === -1).length;
        };
        const AHEAD = { A: ahead('A'), B: ahead('B'), C: ahead('C'), IPC: ahead('IPC') };
        expect(AHEAD).toEqual({ A: 0, B: 12, C: 32, IPC: 39 });

        // L1a: walker minus walker with readsNetwork is exactly that, deal by deal.
        const c = checker();
        let above = 0;
        for (const { f, by } of plays[2]) {
            const d = by.walker.moves - by.walkerReads.moves;
            c.check(d === AHEAD[f.net], () => faultText(f) + ': walker ' + by.walker.moves + ', with readsNetwork ' + by.walkerReads.moves);
            c.check(by.walker.phase === 'done' && by.walkerReads.phase === 'done', () => faultText(f) + ': a walker never closed the call');
            if (d > 0) above += 1;
        }
        finish(c, 34 * 2);
        expect(above).toBe(24);

        // L1b: on every seed the Level 2 shift costs the walker exactly 95
        // more: two calls on Trunk B, one on Trunk C, one on the IP chain.
        expect(AHEAD.A * 2 + AHEAD.B * 2 + AHEAD.C + AHEAD.IPC).toBe(95);
        const b = checker();
        for (const s of seedSums(2)) {
            b.check(s.walker - s.walkerReads === 95, () => 'seed ' + s.seed + ': walker ' + s.walker + ', with readsNetwork ' + s.walkerReads);
        }
        finish(b, SEEDS);

        // L1c: the evidence and method players never stop on a net with
        // nothing offline. Checked on every stop they make on either level.
        const stops = checker();
        let level2Stops = 0;
        for (const level of [2, 3]) {
            for (const { f, by } of plays[level]) {
                for (const key of ['method', 'evidence']) {
                    for (const x of by[key].log) {
                        if (x.m.type !== 'act' || x.unit !== 'stop') continue;
                        const id = x.m.device;
                        const nets = isHeadId(id) ? NI.BUILDING.nets.filter((n) => n.head === id).map((n) => n.id) : [ROW[id].net];
                        const offNets = new Set(x.offline.map((o) => ROW[o].net));
                        stops.check(nets.some((n) => offNets.has(n)), () => 'L' + level + ' ' + faultText(f) + ', ' + key + ' stopped at ' + id);
                        if (level === 2) level2Stops += 1;
                    }
                }
            }
        }
        finish(stops, 2 * (105 + 35 + 3));
        expect(level2Stops, 'one stop each, both players, all 34 deals').toBe(68);
    });

    // ── 22 ─────────────────────────────────────────────────────────────
    test("22: Level 3's idea", () => {
        const plays = allPlays();
        // L2a: method minus evidence is the method player's wrong names.
        // It names break first on anything not flaky, then the first open
        // name: on a lone controller break and whole are wrong (2), on the
        // router break, whole, alone and talker (4), and on a whole trunk
        // offline break is a maybe, free, and whole is the next open name.
        const c = checker();
        const buckets = {};
        for (const { f, by } of plays[3]) {
            const d = by.method.moves - by.evidence.moves;
            c.check(d === by.method.wrong, () => faultText(f) + ': method ' + by.method.moves + ', evidence ' + by.evidence.moves + ', ' + by.method.wrong + ' wrong');
            const want = isAlone(f.kind) ? 2 : f.kind === 'router' ? 4 : 0;
            c.check(by.method.wrong === want, () => faultText(f) + ': ' + by.method.wrong + ' wrong names');
            buckets[d] = (buckets[d] || 0) + 1;
        }
        finish(c, (109 + 35 + 3) * 2);
        expect(buckets, '35 unpowered and 35 comm cards, the router, the other 76').toEqual({ 0: 76, 2: 35 + 35, 4: 1 });
        expect(plays[3].filter((p) => p.f.kind === 'unpowered')).toHaveLength(35);
        expect(plays[3].filter((p) => p.f.kind === 'card')).toHaveLength(35);
        // On a whole trunk offline the method player's maybe is in its log,
        // free: its first name is break, its second whole.
        for (const p of plays[3].filter((x) => isWhole(x.f.kind))) {
            const names = p.by.method.log.filter((x) => x.m.type === 'name').map((x) => x.m.id + ' ' + x.r.code);
            expect(names, p.key).toEqual(['break name-maybe', 'whole name-right']);
        }

        // L2b: on every seed the Level 3 shift costs the method player
        // exactly 6 more than the evidence player (2 on its lone controller
        // and 4 on its router), and the Level 2 shift costs them the same.
        const s = checker();
        for (const level of [2, 3]) {
            for (const x of seedSums(level)) {
                s.check(x.method - x.evidence === (level === 3 ? 6 : 0), () => 'L' + level + ' seed ' + x.seed + ': method ' + x.method + ', evidence ' + x.evidence);
            }
        }
        finish(s, 2 * SEEDS);
    });

    // ── 23 ─────────────────────────────────────────────────────────────
    test('23: the pinned totals', () => {
        test.setTimeout(30000);
        const plays = allPlays();
        const totals = (level, keep) => {
            const list = plays[level].filter(keep || (() => true));
            const total = (fn) => list.reduce((a, p) => a + fn(p), 0);
            return {
                deals: list.length,
                walker: total((p) => p.by.walker.moves),
                walkerReads: total((p) => p.by.walkerReads.moves),
                method: total((p) => p.by.method.moves),
                evidence: total((p) => p.by.evidence.moves),
                par: total((p) => p.by.evidence.par),
                wrong: ['walker', 'method', 'evidence'].map((k) => total((p) => p.by[k].wrong)),
            };
        };
        expect(totals(2)).toEqual({ deals: 34, walker: 695, walkerReads: 273, method: 34, evidence: 34, par: 34, wrong: [0, 0, 0] });
        // Level 3's 109 deals from before the comm card and the failed
        // port. The card moved none of their totals (walker 2162,
        // walkerReads 998, method 257, evidence 219, par 237, wrong
        // [114, 38, 0] before the port). The port's name moved the two
        // players who name in button order: 'whole' sits second, so where
        // 'break' was wrong they try it next, one wrong name more on each
        // such deal. That is 74 more for the walker (the 35 lone
        // controllers, the 38 talkers and the router) and 36 for the method
        // player (the lone controllers and the router: it names a talker
        // right). On the three trunk-dark deals 'break' is now a free
        // maybe and 'whole' the next name, and nothing moved. The evidence
        // player and the par did not move either.
        expect(totals(3, (p) => p.f.kind !== 'card' && p.f.kind !== 'port')).toEqual({ deals: 109,
            walker: 2162 + 74, walkerReads: 998 + 74, method: 257 + 36, evidence: 219, par: 237, wrong: [114 + 74, 38 + 36, 0] });
        // And each comm card deal costs every player exactly what the
        // controller without power at the same spot costs, move for move:
        // nothing a player reads tells them apart. So the card deals total
        // the 35 unpowered deals' figures.
        const loneTwin = checker();
        for (const p of plays[3].filter((x) => x.f.kind === 'card')) {
            const twin = plays[3].find((x) => x.f.kind === 'unpowered' && x.f.net === p.f.net && x.f.at === p.f.at);
            for (const { key } of PLAYERS) {
                const a = p.by[key];
                const b = twin.by[key];
                loneTwin.check(a.moves === b.moves && a.wrong === b.wrong && a.stops === b.stops && a.splits === b.splits &&
                    canon(a.log.map((x) => x.m)) === canon(b.log.map((x) => x.m)),
                () => p.key + ' ' + key + ': ' + a.moves + ' moves against ' + b.moves + ' without power');
            }
        }
        finish(loneTwin, 35 * PLAYERS.length);
        expect(totals(3, (p) => p.f.kind === 'card')).toEqual(totals(3, (p) => p.f.kind === 'unpowered'));
        // The same for the failed port: each port deal costs every player
        // what the break before the first controller on its trunk costs,
        // move for move. Every player's first stop is the router, which
        // finds both, and its maybe is free: one move each.
        const portTwin = checker();
        for (const p of plays[3].filter((x) => x.f.kind === 'port')) {
            const twin = plays[3].find((x) => x.f.kind === 'trunk-dark' && x.f.net === p.f.net);
            for (const { key } of PLAYERS) {
                const a = p.by[key];
                const b = twin.by[key];
                portTwin.check(a.moves === b.moves && a.wrong === b.wrong && a.stops === b.stops && a.splits === b.splits &&
                    canon(a.log.map((x) => x.m)) === canon(b.log.map((x) => x.m)),
                () => p.key + ' ' + key + ': ' + a.moves + ' moves against ' + b.moves + ' on the break');
            }
        }
        finish(portTwin, 3 * PLAYERS.length);
        expect(totals(3, (p) => p.f.kind === 'port')).toEqual(totals(3, (p) => p.f.kind === 'trunk-dark'));
        expect(totals(3, (p) => p.f.kind === 'port')).toEqual({ deals: 3, walker: 3, walkerReads: 3, method: 3, evidence: 3, par: 3, wrong: [0, 0, 0] });
        // Every player closed every call, and the par is every player's.
        const closed = checker();
        for (const level of [2, 3]) {
            for (const p of plays[level]) {
                for (const { key } of PLAYERS) {
                    closed.check(p.by[key].phase === 'done' && p.by[key].par === p.by.evidence.par && p.by[key].score.length === 1,
                        () => 'L' + level + ' ' + p.key + ' ' + key + ': ' + p.by[key].phase + ', par ' + p.by[key].par);
                }
            }
        }
        finish(closed, (34 + 109 + 35 + 3) * PLAYERS.length);

        const seedTotals = (level) => {
            const out = { walker: 0, method: 0, evidence: 0, par: 0, target: 0, under: 0, byTarget: {} };
            for (const s of seedSums(level)) {
                out.walker += s.walker;
                out.method += s.method;
                out.evidence += s.evidence;
                out.par += s.par;
                out.target += s.target;
                if (s.target < s.par) out.under += 1;
                out.byTarget[s.target] = (out.byTarget[s.target] || 0) + 1;
            }
            return out;
        };
        expect(seedTotals(2)).toEqual({ walker: 270170, method: 12000, evidence: 12000, par: 12000, target: 12000, under: 0, byTarget: { 6: 2000 } });
        // Level 3: the walker 3 a shift more than before the port (its lone
        // controller, its talker and its router each cost one wrong name
        // more) and the method player 2 (its lone controller and its
        // router). The evidence player, the par and the target as before.
        expect(seedTotals(3)).toEqual({ walker: 189137 + 3 * SEEDS, method: 25226 + 2 * SEEDS, evidence: 17226, par: 18046, target: 17226, under: 820,
            byTarget: { 7: 208, 8: 641, 9: 868, 10: 283 } });

        // The first seed by which every deal has been dealt, and every
        // picture (a comm card counted as the controller without power it
        // looks like, a failed port as the break before the first
        // controller): 171 is the seed it was before the card.
        const asPicture = (f) => (f.kind === 'card' ? fault('unpowered', f.net, f.at)
            : f.kind === 'port' ? fault('trunk-dark', f.net, f.at) : f);
        for (const [level, want, pictures] of [[2, 37, false], [3, 496, false], [3, 171, true]]) {
            const see = pictures ? asPicture : (f) => f;
            const left = new Set(NI.deals(level).map((f) => faultText(see(f))));
            let seed = 0;
            for (; seed < SEEDS; seed++) {
                NI.newShift(level, seed).calls.forEach((k) => left.delete(faultText(see(k.faults[0]))));
                if (left.size === 0) break;
            }
            expect(seed, 'level ' + level + (pictures ? ', pictures' : '')).toBe(want);
        }

        // The premise behind the map: whole shifts played call by call cost
        // each player exactly the sum of its one-call deals, and the shift's
        // own par and target are the sums too. Seeds 0 to 24, both levels.
        const premise = checker();
        for (const level of [2, 3]) {
            const sums = seedSums(level);
            for (let seed = 0; seed < 25; seed++) {
                for (const p of PLAYERS) {
                    const shift = NI.newShift(level, seed);
                    for (let i = 0; i < 6; i++) {
                        playCall(p.kind, shift, p.opts);
                        NI.nextCall(shift);
                    }
                    const v = NI.view(shift);
                    premise.check(v.shift.done && v.shift.moves === sums[seed][p.key] && v.shift.par === sums[seed].par &&
                        v.shift.target === sums[seed].target,
                    () => 'L' + level + ' seed ' + seed + ' ' + p.key + ': ' + v.shift.moves + ' against ' + sums[seed][p.key]);
                }
            }
        }
        finish(premise, 2 * 25 * PLAYERS.length);

        // The order between the players. method never costs less than
        // evidence. walker never does on a call that is not a talker. On
        // talkers it held in total but not deal by deal until the fifth
        // name: the walker's very first split finds the talker at Trunk A's
        // first controller, 3 moves against 4, and 'whole', a wrong name
        // the walker now tries before 'talker', makes it 4 against 4.
        const order = checker();
        const walkerUnder = [];
        let talkerWalker = 0;
        let talkerEvidence = 0;
        for (const level of [2, 3]) {
            for (const { f, key, by } of plays[level]) {
                order.check(by.method.moves >= by.evidence.moves, () => 'L' + level + ' ' + key + ': method under evidence');
                if (f.kind !== 'talker') {
                    order.check(by.walker.moves >= by.evidence.moves, () => 'L' + level + ' ' + key + ': walker under evidence');
                } else {
                    talkerWalker += by.walker.moves;
                    talkerEvidence += by.evidence.moves;
                    if (by.walker.moves < by.evidence.moves) walkerUnder.push(key + ': ' + by.walker.moves + ' against ' + by.evidence.moves);
                }
            }
        }
        finish(order, (34 + 109 + 35 + 3) + (105 + 35 + 3));
        expect(talkerWalker).toBeGreaterThan(talkerEvidence);
        expect(walkerUnder).toEqual([]);
        const tie = plays[3].find((p) => p.key === 'talker A 0');
        expect([tie.by.walker.moves, tie.by.walker.wrong, tie.by.walker.splits, tie.by.evidence.moves]).toEqual([4, 3, 1, 4]);
        expect(routeOf('A')[0]).toBe('108');
    });

    // ── 24 ─────────────────────────────────────────────────────────────
    test('24: probes', () => {
        test.setTimeout(30000);
        const plays = allPlays();

        // Probe 1: the reading discriminates. Each lone controller's
        // opening view reads alone, without power or with a failed comm
        // card alike. The same view with the next controller along the
        // trunk offline as well must not: break when the doctored stretch
        // runs to the end of the run, null otherwise.
        const p1 = checker();
        const outcomes = { 'break': 0, 'null': 0 };
        for (const f of NI.deals(3).filter((x) => isAlone(x.kind))) {
            const route = routeOf(f.net);
            const v = NI.view(NI.shiftFrom(3, [[f]]));
            p1.check(canon(plain(NI.read(v))) === canon({ name: 'alone', first: route[f.at] }), () => faultText(f) + ': ' + canon(NI.read(v)));
            const doctored = doctorOffline(v, route[f.at + 1]);
            const got = NI.read(doctored);
            const toEnd = f.at + 1 === route.length - 1;
            const want = toEnd ? { name: 'break', first: route[f.at] } : null;
            p1.check(canon(plain(got)) === canon(want), () => faultText(f) + ' doctored: ' + canon(got) + ', want ' + canon(want));
            outcomes[got === null ? 'null' : got.name] = (outcomes[got === null ? 'null' : got.name] || 0) + 1;
        }
        finish(p1, (35 + 35) * 2);
        expect(outcomes, 'one stretch to the end of the run on each trunk, for each lone kind').toEqual({ 'break': 3 * 2, 'null': 32 * 2 });
        // And the half of rule 3 no deal reaches: one controller offline at
        // the end of a run (a break or a lone offline controller, never
        // dealt) is no reading at all.
        for (const net of TRUNKS) {
            const route = routeOf(net);
            const healthy = plain(NI.view(NI.shiftFrom(3, [[fault('talker', net, 0)]])));
            healthy.devices.forEach((d) => { if (d.status === 'flaky') d.status = 'online'; });
            healthy.lists.flaky = { head: '', items: [] };
            expect(NI.read(doctorOffline(healthy, route[route.length - 1])), net + ': one offline at the end').toBe(null);
            expect(plain(NI.read(doctorOffline(healthy, route[route.length - 2]))), net + ': one offline before the end')
                .toEqual({ name: 'alone', first: route[route.length - 2] });
        }

        // Probe 3: the players are blind to the fault. Talker deals on one
        // trunk open on deep-equal views, and every player's moves agree up
        // to and including its first act. A player handed a deep-frozen
        // plain copy of a view moves as it does on the view itself, and
        // writes none of it: the engine runs in strict mode, so a write to
        // the frozen copy would throw. That alone does not show a player
        // reads only the view, since both calls follow the same
        // NI.view(shift), and state the engine kept from that call would
        // steer both alike. And reading or playing never changes a shift.
        const p3 = checker();
        for (const net of TRUNKS) {
            const deals = NI.deals(3).filter((x) => x.kind === 'talker' && x.net === net);
            const views = new Set(deals.map((f) => canon(plain(NI.view(NI.shiftFrom(3, [[f]]))))));
            p3.check(views.size === 1, () => net + ': ' + views.size + ' different opening views');
            for (const p of PLAYERS) {
                const seqs = new Set(deals.map((f) => {
                    const shift = NI.shiftFrom(3, [[f]]);
                    const moves = [];
                    for (let guard = 0; guard < 10; guard++) {
                        const v = NI.view(shift);
                        const m = NI.player(p.kind, v, p.opts);
                        moves.push(canon(plain(m)));
                        if (m.type === 'act') break;
                        NI.name(shift, m.id);
                    }
                    return moves.join(' ');
                }));
                p3.check(seqs.size === 1, () => net + ' ' + p.key + ': first moves differ: ' + [...seqs].join(' | '));
            }
        }
        let blind = 0;
        for (const level of [2, 3]) {
            for (const f of NI.deals(level)) {
                const shift = NI.shiftFrom(level, [[f]]);
                for (let step = 0; step < 3; step++) {
                    const v = NI.view(shift);
                    if (v.phase === 'done') break;
                    const before = canon(shift);
                    const viewBefore = canon(plain(v));
                    const frozen = deepFreeze(plain(v));
                    p3.check(canon(plain(NI.read(v))) === canon(plain(NI.read(frozen))), () => faultText(f) + ': read differs on a copy');
                    for (const p of PLAYERS) {
                        p3.check(canon(plain(NI.player(p.kind, v, p.opts))) === canon(plain(NI.player(p.kind, frozen, p.opts))),
                            () => faultText(f) + ' ' + p.key + ': a different move on a copy');
                    }
                    p3.check(canon(shift) === before && canon(plain(v)) === viewBefore, () => faultText(f) + ': read or player changed something');
                    blind += 1;
                    const m = NI.player('evidence', v);
                    if (m.type === 'name') NI.name(shift, m.id); else NI.act(shift, m.device);
                }
            }
        }
        finish(p3, 3 + 3 * PLAYERS.length + blind * (2 + PLAYERS.length));
        expect(blind).toBeGreaterThan(34 + 109 + 35 + 3);
        // The source of the players reads no shift, no call and no fault.
        const start = src.indexOf('// ── The scripted players');
        const end = src.indexOf('\n    return {\n', start);           // the module's own return
        expect(start).toBeGreaterThan(0);
        expect(end).toBeGreaterThan(start);
        const playerCode = src.slice(start, end).split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
        expect(playerCode).toContain('function read(view)');
        expect(playerCode).toContain('function player(kind, view, opts)');
        for (const word of ['truth', 'shift', 'faults', 'faultOf', 'callOf', 'checkShift', 'statusOf', '.calls', 'solved', '.found']) {
            expect(playerCode.includes(word), 'the players must not touch ' + word).toBe(false);
        }

        // Probe 4: the sweeps counted something, and between them every
        // result code of a name, a stop, nextCall and a split turned up.
        const seen = { name: new Set(), stop: new Set(), next: new Set(), split: new Set() };
        const tally = { deals: { 2: 0, 3: 0 }, firstStopFinds: 0, talkerCalls: 0, stopActs: 0, pairActs: 0, names: 0, extras: 0 };
        // (a) every player on every deal.
        for (const level of [2, 3]) {
            for (const { f, by } of plays[level]) {
                tally.deals[level] += 1;
                if (f.kind === 'talker') tally.talkerCalls += 1;
                for (const { key } of PLAYERS) {
                    for (const x of by[key].log) seen[x.m.type === 'name' ? 'name' : x.unit].add(x.r.code);
                }
                if (f.kind !== 'talker') {
                    const first = by.evidence.log.find((x) => x.m.type === 'act');
                    if (first && first.r.code === 'found') tally.firstStopFinds += 1;
                }
            }
        }
        // (b) test 15's sweep: every device as a first stop, then again.
        for (const { first, second } of sweepStops()) {
            seen.stop.add(first.code);
            seen.stop.add(second.code);
            tally.stopActs += 2;
        }
        // (c) test 16's sweep of every ordered pair of splits: the only home
        // of known-stable and known-flaky.
        for (const { results } of sweepSplitPairs()) {
            results.forEach(({ got }) => { seen.split.add(got.code); tally.pairActs += 1; });
        }
        // (d) test 17's names: each name twice, an act before the right
        // name, then a name on the closed call.
        for (const { f, picked, first, again, shift } of sweepNames()) {
            seen.name.add(first.code);
            seen.name.add(again.code);
            tally.names += 2;
            if (!shift.calls[0].named) {
                seen.stop.add(NI.act(shift, '101').code);
                NI.name(shift, specRightName(f));
            }
            if (f.kind === 'talker') {
                seen.split.add(NI.act(shift, 'ROUTER').code);
                playCall('evidence', shift);
                seen.split.add(NI.act(shift, routeOf(f.net)[f.at]).code);
            } else {
                playCall('evidence', shift);
            }
            seen.name.add(NI.name(shift, picked).code);
        }
        for (const f of NI.deals(2)) {
            seen.name.add(NI.name(NI.shiftFrom(2, [[f]]), 'break').code);
            tally.extras += 1;
        }
        // (e) test 19's nextCall codes, on both opening shifts.
        const nextCodes = { 'next': 0, 'not-yet': 0, 'shift-done': 0 };
        for (const level of [2, 3]) {
            const shift = NI.newShift(level, NI.OPENING[level]);
            for (let i = 0; i < 6; i++) {
                const early = NI.nextCall(shift);
                nextCodes[early.code] += 1;
                playCall('evidence', shift);
                nextCodes[NI.nextCall(shift).code] += 1;
            }
        }
        Object.keys(nextCodes).forEach((code) => { if (nextCodes[code]) seen.next.add(code); });

        expect(tally).toEqual({ deals: { 2: 34, 3: 109 + 35 + 3 }, firstStopFinds: 105 + 35 + 3, talkerCalls: 38,
            stopActs: (105 + 35 + 3) * 48 * 2, pairActs: 19888, names: (109 + 35 + 3) * 5 * 2, extras: 34 });
        expect(nextCodes).toEqual({ 'next': 10, 'not-yet': 12, 'shift-done': 2 });
        for (const table of Object.keys(CODE_TABLES)) {
            expect([...seen[table]].sort(), table).toEqual(CODE_TABLES[table].slice().sort());
        }
        // 25 codes before the failed port, and its two: name-maybe and
        // cable-fine.
        const union = new Set([].concat(...Object.values(CODE_TABLES)));
        expect(union.size).toBe(25 + 2);
        expect(new Set([].concat(...Object.values(seen).map((s) => [...s]))).size).toBe(25 + 2);

        // Probe 5: the idea is not free. L1a's difference is zero on the 10
        // Trunk A deals and above zero on the other 24, so a test comparing a
        // player with itself would fail here.
        const zero = plays[2].filter((p) => p.by.walker.moves === p.by.walkerReads.moves);
        const above = plays[2].filter((p) => p.by.walker.moves > p.by.walkerReads.moves);
        expect(zero.map((p) => p.f.net)).toEqual(Array(10).fill('A'));
        expect(above).toHaveLength(24);
        expect(above.every((p) => p.f.net !== 'A')).toBe(true);
        expect(zero.length + above.length).toBe(34);
    });

    // ── 25 ─────────────────────────────────────────────────────────────
    test('25: bad input', () => {
        // An unknown level throws, naming it.
        expect(() => NI.newShift(4, 0)).toThrow(/level 4/);
        expect(() => NI.newShift(0, 0)).toThrow(/level 0/);
        expect(() => NI.nextShift(7, 0, null)).toThrow(/level 7/);
        expect(() => NI.deals(5)).toThrow(/level 5/);
        expect(() => NI.shiftFrom(4, [[fault('break', 'A', 3)]])).toThrow(/level 4/);
        // A level is a number: one passed as a string is named in quotes,
        // so the message tells it from the number.
        expect(() => NI.newShift('1', 0), 'a level is a number').toThrow('NetworkIsolation: no level "1" in this game');
        expect(() => NI.newShift(4, 0)).toThrow('NetworkIsolation: no level 4 in this game');
        expect(() => NI.newShift('4', 0)).toThrow('NetworkIsolation: no level "4" in this game');
        const forged = plain(NI.newShift(2, 36));
        forged.level = 9;
        expect(() => NI.view(forged)).toThrow(/level 9/);
        expect(() => NI.act(forged, '101')).toThrow(/level 9/);

        // An unknown device id throws, naming it.
        const s1 = NI.newShift(2, 36);
        expect(() => NI.act(s1, '999')).toThrow(/999/);
        expect(() => NI.act(s1, 'END')).toThrow(/END/);
        expect(() => NI.describe(s1, 'room-209')).toThrow(/room-209/);
        expect(() => NI.act(s1, undefined)).toThrow(/undefined/);
        // An unknown name id throws, naming it, on both levels.
        const s2 = NI.newShift(3, 291);
        expect(() => NI.name(s2, 'fuse')).toThrow(/fuse/);
        expect(() => NI.name(s1, 'trunk-dark')).toThrow(/trunk-dark/);
        // A fault kind is not a name: the lone controller's name is 'alone',
        // and a whole trunk offline's is 'whole'.
        expect(() => NI.name(s2, 'unpowered')).toThrow(/no name unpowered/);
        expect(() => NI.name(s2, 'card')).toThrow(/no name card/);
        expect(() => NI.name(s2, 'port')).toThrow(/no name port/);
        expect(() => NI.name(s2, 'trunk-dark')).toThrow(/no name trunk-dark/);
        // A card is not a fault: Level 3 deals 'port' and never 'whole', and
        // Level 2 never deals a port.
        expect(() => NI.shiftFrom(3, [[fault('whole', 'A', 0)]])).toThrow(/never deals/);
        expect(() => NI.shiftFrom(2, [[fault('port', 'A', 0)]])).toThrow(/never deals/);
        expect(() => NI.shiftFrom(3, [[fault('port', 'A', 1)]])).toThrow(/never deals/);
        expect(NI.view(NI.shiftFrom(3, [[fault('port', 'A', 0)]])).call).toBe(1);
        // A name a level does not offer, on a level with no names, is
        // answered as any name is there.
        expect(NI.name(NI.newShift(2, 36), 'whole').code).toBe('no-names');
        // An unknown player kind, or a value that is not a view, throws.
        expect(() => NI.player('x', NI.view(s1))).toThrow(/no player x/);
        expect(() => NI.player(undefined, NI.view(s1))).toThrow(/no player undefined/);
        expect(() => NI.player('evidence', {})).toThrow(/not a view/);
        expect(() => NI.player('walker', s1), 'a shift is not a view').toThrow(/not a view/);
        expect(() => NI.read({})).toThrow(/not a view/);
        expect(() => NI.read(null)).toThrow(/not a view/);
        // A throw changes nothing.
        expect(canon(s1)).toBe(canon(NI.newShift(2, 36)));
        expect(canon(s2)).toBe(canon(NI.newShift(3, 291)));

        // shiftFrom: a call with no fault, a call with two, a fault the level never deals.
        expect(() => NI.shiftFrom(3, [[]])).toThrow(/holds 0 faults/);
        expect(() => NI.shiftFrom(3, [[fault('break', 'A', 3), fault('break', 'B', 3)]])).toThrow(/holds 2 faults/);
        expect(() => NI.shiftFrom(3, [[fault('break', 'A', 11)]])).toThrow(/never deals/);
        expect(() => NI.shiftFrom(3, [[fault('break', 'IPC', 1)]])).toThrow(/never deals/);
        expect(() => NI.shiftFrom(2, [[fault('talker', 'A', 0)]])).toThrow(/never deals/);
        expect(() => NI.shiftFrom(3, [[fault('unpowered', 'B', 19)]])).toThrow(/never deals/);
        expect(() => NI.shiftFrom(3, [[fault('card', 'B', 19)]])).toThrow(/never deals/);
        expect(() => NI.shiftFrom(3, [[fault('card', 'IPC', 1)]])).toThrow(/never deals/);
        expect(() => NI.shiftFrom(2, [[fault('card', 'A', 3)]])).toThrow(/never deals/);
        expect(() => NI.shiftFrom(3, [[fault('alone', 'A', 3)]]), 'the deck card is not a fault').toThrow(/never deals/);
        expect(() => NI.shiftFrom(3, [])).toThrow(/one or more calls/);
        // A call that is not exactly one fault long also throws when played.
        const two = NI.shiftFrom(3, [[fault('break', 'A', 3)]]);
        two.calls[0].faults.push({ kind: 'break', net: 'B', at: 3 });
        expect(() => NI.view(two)).toThrow(/holds 2 faults/);
        expect(() => NI.act(two, '101')).toThrow(/holds 2 faults/);
    });

    // ── 26 ─────────────────────────────────────────────────────────────
    test("26: the wire's places", () => {
        // Every net's route as the places it visits (level, wing, row,
        // col; col 0 nearest the core), written out here. The rooms were
        // renumbered odd north and even south with every wire left where
        // it was, so this test did not change when they were: it pins the
        // wire itself, and a later renumbering can never move one by
        // accident. A renumbering changes the ids on the routes and leaves
        // these places alone.
        const place = (id) => { const r = ROW[id]; return [r.level, r.wing, r.row, r.col].join(' '); };
        const PLACES = {
            A: ['F1 E S 0', 'F1 E S 1', 'F1 E S 2', 'F1 E N 2', 'F1 E N 1', 'F1 E N 0',
                'F3 E N 0', 'F3 E N 1', 'F3 E N 2', 'F3 E S 2', 'F3 E S 1', 'F3 E S 0'],
            B: ['F1 W N 0', 'F1 W N 1', 'F1 W N 2', 'F1 W S 2', 'F1 W S 1', 'F1 W S 0',
                'B W S 0', 'B E S 0',
                'F2 E S 0', 'F2 E S 1', 'F2 E S 2', 'F2 E N 2', 'F2 E N 1', 'F2 E N 0',
                'F2 W N 0', 'F2 W N 1', 'F2 W N 2', 'F2 W S 2', 'F2 W S 1', 'F2 W S 0'],
            C: ['F3 W N 0', 'F3 W N 1', 'F3 W N 2', 'F3 W S 2', 'F3 W S 1', 'F3 W S 0'],
            IPC: ['R W N 0', 'R W N 1', 'R W S 1', 'R W S 0'],
            IPR: ['R E N 0', 'R E N 1', 'R E S 1', 'R E S 0'],
        };
        const B_ERA_1 = ['F1 W N 0', 'F1 W N 1', 'F1 W N 2', 'F1 W S 2', 'F1 W S 1', 'F1 W S 0',
            'F2 W N 0', 'F2 W N 1', 'F2 W N 2', 'F2 W S 2', 'F2 W S 1', 'F2 W S 0'];
        expect(Object.keys(PLACES)).toEqual(NI.BUILDING.nets.map((n) => n.id));
        for (const net of NI.BUILDING.nets) {
            expect(net.route.map(place), net.id + ' now').toEqual(PLACES[net.id]);
            expect(NI.routeAt(net.id, 2).map(place), net.id + ' in era 2').toEqual(PLACES[net.id]);
            expect(NI.routeAt(net.id, 1).map(place), net.id + ' in era 1').toEqual(net.id === 'B' ? B_ERA_1 : PLACES[net.id]);
        }
        // Each complete drawing draws those places, head first.
        for (const id of ['asbuilt-a', 'asbuilt-b', 'asbuilt-c', 'ip']) {
            for (const run of NI.BUILDING.prints[id].runs) {
                const drawn = run.stations.filter((s) => typeof s === 'string' && s !== 'END' && !isHeadId(s));
                expect(drawn.map(place), id + ' ' + run.net).toEqual(PLACES[run.net]);
            }
        }
        // 46 places, one controller each.
        const all = [].concat(...Object.values(PLACES));
        expect(all).toHaveLength(46);
        expect(new Set(all).size).toBe(46);
        // And the numbering the page shows on those places: odd north,
        // even south, out from the core.
        const label = (lvl, wing, row, col) => NI.BUILDING.controllers.find((c) => c.level === lvl && c.wing === wing &&
            c.row === row && c.col === col).id;
        expect(['N', 'S'].map((row) => [0, 1, 2].map((col) => label('F1', 'W', row, col)))).toEqual([['101', '103', '105'], ['102', '104', '106']]);
        expect(['N', 'S'].map((row) => [0, 1, 2].map((col) => label('F2', 'E', row, col)))).toEqual([['207', '209', '211'], ['208', '210', '212']]);
        // The rule says it as "odd along one side of a wing and even along
        // the other": true of every wing on every floor. The roof units
        // and the boiler panels are not rooms, and the rule says nothing
        // of them.
        let wings = 0;
        for (const lvl of ['F1', 'F2', 'F3']) {
            for (const wing of ['W', 'E']) {
                const rooms = NI.BUILDING.controllers.filter((r) => r.level === lvl && r.wing === wing);
                const rowsOf = (odd) => new Set(rooms.filter((r) => (Number(r.id) % 2 === 1) === odd).map((r) => r.row));
                expect(rooms.every((r) => r.kind === 'room' && /^\d+$/.test(r.id)), lvl + ' ' + wing).toBe(true);
                expect([...rowsOf(true)].length, lvl + ' ' + wing + ': the odd rooms on one side').toBe(1);
                expect([...rowsOf(false)].length, lvl + ' ' + wing + ': the even rooms on one side').toBe(1);
                expect([...rowsOf(true)][0], lvl + ' ' + wing + ': the two on different sides').not.toBe([...rowsOf(false)][0]);
                wings += 1;
            }
        }
        expect(wings).toBe(6);
        expect(NI.BUILDING.controllers.filter((r) => !/^\d+$/.test(r.id)).every((r) => r.kind !== 'room')).toBe(true);
        // "on each trunk the MACs go up with the room numbers" (test 2
        // proves it trunk by trunk) needs its "on each trunk": across two
        // trunks it is false, room 212 being MAC 18 on Trunk B and room 301
        // MAC 1 on Trunk C.
        expect([ROW['212'].address, ROW['301'].address]).toEqual(['MAC 18', 'MAC 1']);
        const told = NI.LEVELS.map((l) => l.rules.find((t) => /room numbers are odd/.test(t)));
        expect(told.every((t) => typeof t === 'string'), 'every level tells the numbering').toBe(true);
        for (const row of told) {
            expect(row).toContain('In this building room numbers are odd on one side of a wing and even on the other, ' +
                'and on each trunk the MACs go up with the room numbers. ' +
                'Neither is the order on the wire. Only the drawing shows that.');
        }
    });

    // ── 27 ─────────────────────────────────────────────────────────────
    test('27: a failed comm card hides until the stop', () => {
        // The owner's fact: a controller can have power and still be
        // offline on its own, its comm card having failed quietly. The list
        // cannot tell it from a controller without power, so nothing may:
        // for each spot a lone controller can be dealt, a call without
        // power and a call with a failed comm card give deep-equal views,
        // readouts and results at every move short of the stop at that
        // controller, which is the move that closes the call and the one
        // place they differ.
        const c = checker();
        let pairs = 0;
        let moves = 0;
        const same = (a, b, where) => c.check(canon(plain(a)) === canon(plain(b)), () => where + ':\n' + canon(plain(a)) + '\n' + canon(plain(b)));
        const sameEverywhere = (u, k, where) => {
            same(NI.view(u), NI.view(k), where + ', the view');
            same(NI.describe(u, null), NI.describe(k, null), where + ', the readout with nothing picked');
            DEVICE_ORDER.forEach((id) => same(NI.describe(u, id), NI.describe(k, id), where + ', the readout at ' + id));
        };
        for (const f of NI.deals(3).filter((x) => x.kind === 'unpowered')) {
            pairs += 1;
            const where = faultText(f);
            const u = NI.shiftFrom(3, [[f]]);
            const k = NI.shiftFrom(3, [[fault('card', f.net, f.at)]]);
            sameEverywhere(u, k, where + ' opening');
            // Every name, the wrong ones again, the right one last.
            for (const id of ['break', 'whole', 'talker', 'router', 'break', 'whole', 'alone', 'router']) {
                moves += 1;
                same(NI.name(u, id), NI.name(k, id), where + ' named ' + id);
                sameEverywhere(u, k, where + ' after ' + id);
            }
            // A stop at every other device, and each one again.
            const finder = routeOf(f.net)[f.at];
            for (const id of DEVICE_ORDER.filter((x) => x !== finder)) {
                moves += 2;
                same(NI.act(u, id), NI.act(k, id), where + ' stop at ' + id);
                same(NI.act(u, id), NI.act(k, id), where + ' stop at ' + id + ' again');
            }
            sameEverywhere(u, k, where + ' after every miss');
            same(NI.nextCall(u), NI.nextCall(k), where + ' next call before the find');
            // The stop at the controller tells them apart, and only it.
            const ru = NI.act(u, finder);
            const rk = NI.act(k, finder);
            c.check(ru.code === 'found' && rk.code === 'found' && ru.text !== rk.text, () => where + ': the finds read the same');
            c.check(ru.text.startsWith('Found it. ' + shortOf(finder) + ' has no power. ') &&
                rk.text.startsWith('Found it. ' + shortOf(finder) + ' has power, and the trunk is live on both sides of it. '),
            () => where + ': power first, ' + ru.text + ' / ' + rk.text);
        }
        expect(pairs).toBe(35);
        expect(moves).toBe(35 * (8 + 47 * 2));
        finish(c);
    });

    // ── 28 ─────────────────────────────────────────────────────────────
    test('28: the lowest-number habit no longer pays: six list rules are bounded, and what still finds the break is pinned', () => {
        test.setTimeout(30000);
        // The owner, after playing: on the early levels most players
        // instinctively pick the lowest-numbered offline controller, and
        // on main (rooms numbered round each wing in the wire's own order,
        // MACs mostly along the wire) the lowest MAC found the break on the
        // first stop on 86% of the break calls of what is now Level 2. With
        // rooms numbered odd and even and MACs going up with the room
        // number, and the list in room order, none of the six rules below
        // that read numbers off the offline list does that, at any level.
        // That is all this test bounds. What still finds the break is
        // measured and pinned at the end of it, NOT bounded: a seventh
        // list rule, a rule that assumes each room's trunk is known, and
        // the plan itself read with no numbers.
        //
        // Six players who never turn a drawing on. Each reads view() only
        // and stops once, at the offline controller that is: first in the
        // list as shown, last in it, the lowest room number, the highest,
        // the lowest MAC, the highest. The room rules skip ids that are no
        // room number (B-1, RTU-2) unless nothing else is offline, and then
        // go by the number at the id's end. A MAC rule reads an IP unit's
        // address by its last number. Over the break calls of seeds 1 to
        // 2000 at each level, none finds the break on its stop on more than
        // 45% of calls, and no two-guess pair (lowest then highest of one
        // number, top then bottom of the list) finds it within two stops on
        // more than 70%. What a player reads, the offline list, depends
        // only on the call's fault (test 14 holds every Level 2 and 3
        // deal's list to the statuses its fault gives, test 29 every Level
        // 1 deal's, and the end of this test checks it on whole dealt
        // shifts), so each break is played once and counted by the seeds
        // that deal it.
        const roomNum = (id) => (/^\d+$/.test(id) ? Number(id) : null);
        const endNum = (s) => Number(/(\d+)$/.exec(s)[1]);
        const pickBy = (arr, f, dir) => arr.reduce((best, x) => (best === null || dir * (f(x) - f(best)) < 0 ? x : best), null).id;
        const picks = (items) => {
            const rooms = items.filter((x) => roomNum(x.id) !== null);
            const pool = rooms.length ? rooms : items;
            const num = (x) => (rooms.length ? roomNum(x.id) : endNum(x.id));
            return {
                top: items[0].id,
                bottom: items[items.length - 1].id,
                lowRoom: pickBy(pool, num, 1),
                highRoom: pickBy(pool, num, -1),
                lowMac: pickBy(items, (x) => endNum(x.address), 1),
                highMac: pickBy(items, (x) => endNum(x.address), -1),
            };
        };
        const RULES = ['top', 'bottom', 'lowRoom', 'highRoom', 'lowMac', 'highMac'];
        const PAIRS = { room: ['lowRoom', 'highRoom'], mac: ['lowMac', 'highMac'], list: ['top', 'bottom'] };
        const fresh = (level, f) => {
            const shift = NI.shiftFrom(level, [[f]]);
            if (level === 3) NI.name(shift, 'break');
            return shift;
        };
        // The list as the page shows it, and, as a probe, the same
        // controllers in building order (view().devices), the order the
        // list ran in before.
        const listOf = {
            shown: (v) => v.lists.offline.items,
            building: (v) => v.devices.filter((d) => d.status === 'offline').map((d) => ({ id: d.id, address: d.address })),
        };
        const play = (level, f, order) => {
            const p = picks(listOf[order](NI.view(fresh(level, f))));
            const out = {};
            RULES.forEach((rule) => { out[rule] = NI.act(fresh(level, f), p[rule]).code === 'found'; });
            Object.keys(PAIRS).forEach((pair) => {
                const shift = fresh(level, f);
                const [a, b] = PAIRS[pair].map((rule) => p[rule]);
                out[pair] = NI.act(shift, a).code === 'found' || NI.act(shift, b).code === 'found';
            });
            return out;
        };
        const measure = (order) => {
            const out = {};
            for (const level of LEVEL_IDS) {
                const memo = {};
                const n = { calls: 0 };
                for (let seed = 1; seed <= SEEDS; seed++) {
                    for (const k of NI.newShift(level, seed).calls) {
                        const f = k.faults[0];
                        if (f.kind !== 'break') continue;
                        const key = faultText(f);
                        if (!memo[key]) memo[key] = play(level, f, order);
                        n.calls += 1;
                        Object.keys(memo[key]).forEach((rule) => { n[rule] = (n[rule] || 0) + (memo[key][rule] ? 1 : 0); });
                    }
                }
                out[level] = n;
            }
            return out;
        };
        const got = measure('shown');
        const share = (level, rule) => got[level][rule] / got[level].calls;
        for (const level of LEVEL_IDS) {
            for (const rule of RULES) expect(share(level, rule), 'L' + level + ' ' + rule).toBeLessThanOrEqual(0.45);
            for (const pair of Object.keys(PAIRS)) expect(share(level, pair), 'L' + level + ' pair ' + pair).toBeLessThanOrEqual(0.70);
        }
        // The counts as measured. In room order the top of the list is the
        // lowest room and the bottom the highest MAC. On Level 1 (Trunk A
        // alone, where MACs go up with the room number all along the trunk)
        // the two room rules and the two MAC rules pick the same rooms.
        expect(got).toEqual({
            1: { calls: 12000, top: 2333, bottom: 2418, lowRoom: 2333, highRoom: 2418, lowMac: 2333, highMac: 2418,
                room: 4751, mac: 4751, list: 4751 },
            2: { calls: 12000, top: 3268, bottom: 3392, lowRoom: 3268, highRoom: 3185, lowMac: 3268, highMac: 3392,
                room: 6453, mac: 6660, list: 6660 },
            3: { calls: 4000, top: 405, bottom: 1454, lowRoom: 405, highRoom: 1388, lowMac: 405, highMac: 1454,
                room: 1793, mac: 1859, list: 1859 },
        });
        // The probe: with the same controllers listed in building order,
        // the bottom of the list finds Level 3's break on 1980 of 4000
        // calls, over the bound. That is why the list runs in room order,
        // and it shows this test can fail.
        const before = measure('building');
        expect(before[3].bottom).toBe(1980);
        expect(before[3].bottom / before[3].calls).toBeGreaterThan(0.45);
        // On Level 1 building order would be worse still: Floor 3 above
        // Floor 1 puts Trunk A's first offline room at the bottom of the
        // list on 7220 of 12000 calls.
        expect(before[1].bottom).toBe(7220);
        // And the drawing beats every one of them: the evidence player,
        // which reads the drawings, finds every break on its first stop
        // (test 20, and test 29 for Level 1).

        // The premise, on whole dealt shifts: the offline list each call
        // opens on is the list its fault opens on alone. Seeds 1 to 100,
        // every call, every level.
        const premise = checker();
        for (const level of LEVEL_IDS) {
            for (let seed = 1; seed <= 100; seed++) {
                const shift = NI.newShift(level, seed);
                for (let i = 0; i < 6; i++) {
                    const f = NI.truth(shift)[0];
                    const alone = NI.view(NI.shiftFrom(level, [[f]])).lists;
                    const here = NI.view(shift).lists;
                    premise.check(canon(plain(here.offline)) === canon(plain(alone.offline)) &&
                        canon(plain(here.flaky)) === canon(plain(alone.flaky)), () => 'L' + level + ' seed ' + seed + ' call ' + (i + 1));
                    for (let guard = 0; guard < 30; guard++) {
                        const phase = NI.view(shift).phase;
                        if (phase !== 'name' && phase !== 'work') break;
                        const m = NI.player('evidence', NI.view(shift));
                        if (m.type === 'name') NI.name(shift, m.id); else NI.act(shift, m.device);
                    }
                    NI.nextCall(shift);
                }
            }
        }
        finish(premise, 3 * 100 * 6);

        // What still finds the break. Measured and pinned here, NOT held
        // to the 45% bound, left in on purpose and the owner's to judge.
        // Both number rules read room numbers only (B-1, RTU-2 and the like
        // are not rooms). They work because each wire runs out along one
        // side of a wing with the numbers going up and back along the other
        // with them going down.
        //   lowFloor     a SEVENTH rule that reads only the offline list:
        //                the highest room on the lowest floor in the list
        //                (a room's floor is its hundreds digit; floors B,
        //                F1, F2, F3, R). It is over the bound at every
        //                level.
        //   highOnline   the highest-numbered room still online on the
        //                trunk the offline list is on. It ASSUMES the
        //                player knows each room's trunk (read here from
        //                BUILDING): at Levels 2 and 3 only a drawing tells
        //                a player that.
        //   both         highOnline, then lowFloor if that missed.
        const FLOORS = ['B', 'F1', 'F2', 'F3', 'R'];
        const isRoom = (id) => /^\d+$/.test(id);
        const shortcuts = (v) => {
            const off = v.devices.filter((d) => d.status === 'offline').map((d) => d.id);
            const nets = new Set(off.map((id) => ROW[id].net));
            let highOnline = null;
            if (nets.size === 1) {
                const net = [...nets][0];
                const on = v.devices.filter((d) => d.status === 'online' && ROW[d.id].net === net && isRoom(d.id)).map((d) => Number(d.id));
                if (on.length) highOnline = String(Math.max(...on));
            }
            let lowFloor = null;
            for (const L of FLOORS) {
                const here = off.filter((id) => isRoom(id) && ROW[id].level === L).map(Number);
                if (here.length) { lowFloor = String(Math.max(...here)); break; }
            }
            return { highOnline, lowFloor };
        };
        const cuts = {};
        for (const level of LEVEL_IDS) {
            const memo = {};
            const n = { calls: 0, highOnline: 0, lowFloor: 0, both: 0 };
            for (let seed = 1; seed <= SEEDS; seed++) {
                for (const k of NI.newShift(level, seed).calls) {
                    const f = k.faults[0];
                    if (f.kind !== 'break') continue;
                    const key = faultText(f);
                    if (!memo[key]) {
                        const p = shortcuts(NI.view(fresh(level, f)));
                        const at = (id) => id !== null && NI.act(fresh(level, f), id).code === 'found';
                        const two = fresh(level, f);
                        const first = p.highOnline !== null && NI.act(two, p.highOnline).code === 'found';
                        memo[key] = { highOnline: at(p.highOnline), lowFloor: at(p.lowFloor),
                            both: first || (p.lowFloor !== null && NI.act(two, p.lowFloor).code === 'found') };
                    }
                    n.calls += 1;
                    Object.keys(memo[key]).forEach((rule) => { n[rule] += memo[key][rule] ? 1 : 0; });
                }
            }
            cuts[level] = n;
        }
        expect(cuts).toEqual({
            1: { calls: 12000, highOnline: 8481, lowFloor: 7220, both: 10831 },
            2: { calls: 12000, highOnline: 6331, lowFloor: 5501, both: 8297 },
            3: { calls: 4000, highOnline: 2812, lowFloor: 2157, both: 3444 },
        });
        for (const level of LEVEL_IDS) expect(cuts[level].lowFloor / cuts[level].calls, 'L' + level + ' lowFloor over 45%').toBeGreaterThan(0.45);

        // The plan itself, read with no number, no MAC and no drawing. A
        // reader who sees only which boxes are hatched (the page hatches an
        // offline roof unit exactly as it does a room) stops at the online
        // side of an edge between an online and an offline box inside a
        // wing. A box is a room or one of the roof's units (RTU-n, AHU-n);
        // the boiler panels are left out, and would change nothing, each
        // being alone in its wing.
        //   1. two boxes side by side along one row of a wing (same floor,
        //      wing and row, cols one apart), one online and one offline:
        //      the online one;
        //   2. otherwise the two boxes across the far end of a wing (same
        //      floor and wing, each at the highest col of that floor's
        //      wing, on different rows), one online and one offline: the
        //      online one;
        //   3. otherwise there is no edge inside a wing, and it misses.
        // There is never more than one edge of either kind, and the edge
        // it stops at is always the break: the wire runs along the wing,
        // so neighbours on the plan are neighbours on the wire. It misses
        // the breaks where the wire goes to another floor or wing, or
        // through the basement (A 6, B 6, B 7, B 8, B 14), and no others.
        // No renumbering changes this reader, and the first build's two
        // levels (now Levels 2 and 3) score as here.
        const BOXES = NI.BUILDING.controllers.filter((r) => isRoom(r.id) || /^(RTU|AHU)-\d+$/.test(r.id));
        const farCol = (r) => Math.max(...BOXES.filter((x) => x.level === r.level && x.wing === r.wing).map((x) => x.col));
        const edgesOf = (v) => {
            const status = {};
            v.devices.forEach((d) => { status[d.id] = d.status; });
            const along = [];
            const across = [];
            for (const a of BOXES) {
                for (const b of BOXES) {
                    if (a.id >= b.id || a.level !== b.level || a.wing !== b.wing) continue;
                    const side = a.row === b.row && Math.abs(a.col - b.col) === 1;
                    const end = a.row !== b.row && a.col === farCol(a) && b.col === farCol(b);
                    if (!side && !end) continue;
                    if ((status[a.id] === 'offline') === (status[b.id] === 'offline')) continue;
                    (side ? along : across).push(status[a.id] === 'offline' ? b.id : a.id);
                }
            }
            return { along, across };
        };
        const plan = {};
        const missed = {};
        const edge = checker();
        for (const level of LEVEL_IDS) {
            const memo = {};
            const n = { calls: 0, found: 0, noEdge: 0 };
            missed[level] = new Set();
            for (let seed = 1; seed <= SEEDS; seed++) {
                for (const k of NI.newShift(level, seed).calls) {
                    const f = k.faults[0];
                    if (f.kind !== 'break') continue;
                    const key = f.net + ' ' + f.at;
                    if (!memo[key]) {
                        const e = edgesOf(NI.view(fresh(level, f)));
                        const stops = e.along.length ? e.along : e.across;
                        edge.check(e.along.length + e.across.length <= 1,
                            () => 'L' + level + ' ' + key + ': ' + (e.along.length + e.across.length) + ' edges of both kinds');
                        const finds = stops.map((id) => NI.act(fresh(level, f), id).code === 'found');
                        edge.check(finds.every(Boolean), () => 'L' + level + ' ' + key + ': an edge stop that misses');
                        memo[key] = { found: stops.length > 0 && finds.every(Boolean), noEdge: stops.length === 0 };
                    }
                    n.calls += 1;
                    if (memo[key].found) n.found += 1;
                    if (memo[key].noEdge) { n.noEdge += 1; missed[level].add(key); }
                }
            }
            plan[level] = n;
        }
        finish(edge);
        expect(plan).toEqual({
            1: { calls: 12000, found: 10831, noEdge: 1169 },
            2: { calls: 12000, found: 10759, noEdge: 1241 },
            3: { calls: 4000, found: 3569, noEdge: 431 },
        });
        // It misses the breaks where the wire goes to another floor or
        // wing, or through the basement, and no others: A 6 (Floor 1 up to
        // Floor 3), B 6 to B 8 (Floor 1 down to the basement's two panels,
        // and up to Floor 2), B 14 (Floor 2 east to west). The IP chain's
        // breaks are found: it runs round the roof's west wing.
        const sorted = (set) => [...set].sort();
        expect(sorted(missed[1])).toEqual(['A 6']);
        expect(sorted(missed[2])).toEqual(['A 6', 'B 14', 'B 6', 'B 7', 'B 8']);
        expect(sorted(missed[3])).toEqual(['A 6', 'B 14', 'B 6', 'B 7', 'B 8']);
        for (const level of LEVEL_IDS) expect(plan[level].found + plan[level].noEdge).toBe(plan[level].calls);
    });

    // ── 29 ─────────────────────────────────────────────────────────────
    test('29: Level 1, one trunk', () => {
        test.setTimeout(30000);
        // The owner: start with a one-network building and work up. Level
        // 1 deals six breaks, all on Trunk A, and offers one drawing.
        const row = NI.LEVELS[0];
        const route = routeOf('A');

        // The deals: the ten breaks on Trunk A, from the derivation (test
        // 9 holds deals(1) to SPEC_DECKS by the range rule as well).
        const want = [];
        for (let at = 1; at <= 10; at++) want.push(fault('break', 'A', at));
        expect(plain(NI.deals(1))).toEqual(want);

        // The opening: the smallest seed whose first call is the break
        // between 112 and 111. Offline then: 111, 109, 107 and Floor 3's
        // six. The lowest room offline is 107, the highest 312, and the
        // first one on the wire, the one the drawing points at, is 111.
        expect([route[2], route[3]]).toEqual(['112', '111']);
        let smallest = 0;
        while (faultText(NI.newShift(1, smallest).calls[0].faults[0]) !== 'break A 3') smallest += 1;
        expect(smallest).toBe(9);
        expect(NI.OPENING[1]).toBe(smallest);
        const v0 = plain(NI.view(NI.newShift(1, NI.OPENING[1])));
        expect(v0.startText).toBe('Level 1, One trunk. Call 1 of 6. 9 controllers are offline.');
        expect(v0.lists.offline.items.map((x) => x.id)).toEqual(['107', '109', '111', '307', '308', '309', '310', '311', '312']);
        expect(v0.lists.online).toBe('37 controllers are online.');
        expect(route.slice(3)).toEqual(['111', '109', '107', '307', '309', '311', '312', '310', '308']);
        expect(v0.names).toEqual([]);
        expect(v0.unit).toBe('stop');
        expect(v0.evidence).toEqual(['list', 'addresses', 'asbuilt-a']);

        // Rule 2's claims, against BUILDING. "Every call on this level is
        // on Trunk A." "It starts at the router on Floor 1 and serves the
        // east wing of Floor 1 and of Floor 3." "Its drawing is complete
        // and right."
        expect(row.rules[1]).toContain('Every call on this level is on Trunk A.');
        expect(row.rules[1]).toContain('It starts at the router on Floor 1 and serves the east wing of Floor 1 and of Floor 3.');
        expect(row.rules[1]).toContain('Its drawing is complete and right.');
        expect(NETS.A.head).toBe('ROUTER');
        expect(ROW.ROUTER.level).toBe('F1');
        expect(NI.BUILDING.levels.find((l) => l.id === 'F1').name).toBe('Floor 1');
        const east = NI.BUILDING.controllers.filter((r) => r.wing === 'E' && (r.level === 'F1' || r.level === 'F3')).map((r) => r.id).sort();
        expect(east).toHaveLength(12);
        expect(route.slice().sort()).toEqual(east);
        const prints = row.evidence.filter((e) => Object.prototype.hasOwnProperty.call(NI.BUILDING.prints, e));
        expect(prints).toEqual(['asbuilt-a']);
        expect(NI.printComplete('asbuilt-a')).toBe(true);
        expect(NI.BUILDING.prints['asbuilt-a'].runs.map((r) => r.net)).toEqual(['A']);

        // "Every call on this level is on Trunk A", over every deal and
        // every call of seeds 0 to 1999, by the fault and by the opening
        // view: every controller offline is on Trunk A, every one off it is
        // online. Rule 3, "a break takes every controller past it on the
        // trunk offline, and none before it", by the same view. And each
        // shift's make-up: six breaks on Trunk A at six different spots.
        const c = checker();
        let swept = 0;
        const sweep = (f, where) => {
            swept += 1;
            const v = NI.view(NI.shiftFrom(1, [[f]]));
            c.check(f.kind === 'break' && f.net === 'A', () => where + ': not a break on Trunk A');
            const wrong = v.devices.filter((d) => d.status !== null &&
                d.status !== (ROW[d.id].net === 'A' && route.indexOf(d.id) >= f.at ? 'offline' : 'online'));
            c.check(wrong.length === 0, () => where + ': ' + wrong.map((d) => d.id + '=' + d.status).join(' '));
            // and the offline list itself, in room order: route[at] to the end
            const list = v.lists.offline.items.map((x) => x.id);
            c.check(canon(list) === canon(inRoomOrder(route.slice(f.at))) && v.lists.flaky.items.length === 0,
                () => where + ': the list ' + list.join(' '));
        };
        NI.deals(1).forEach((f) => sweep(f, 'deal ' + faultText(f)));
        const tally = { stepped: 0, steppedSeeds: 0, reachedBy: null, largest: 0 };
        const reach = new Set();
        for (let seed = 0; seed < SEEDS; seed++) {
            const shift = NI.newShift(1, seed);
            const fs1 = shift.calls.map((k) => k.faults[0]);
            fs1.forEach((f, i) => sweep(f, 'seed ' + seed + ' call ' + (i + 1)));
            c.check(new Set(fs1.map((f) => f.at)).size === 6 && shift.calls.every((k) => k.named), () => 'seed ' + seed + ' make-up');
            fs1.forEach((f) => reach.add(f.at));
            if (tally.reachedBy === null && reach.size === 10) tally.reachedBy = seed;
            // The repair loop, re-derived from the raw draws: it runs often
            // here, six cards on ten spots.
            const next = NI.rng(seed);
            for (let i = 5; i >= 1; i--) next();
            let stepped = false;
            for (let k = 0; k < 6; k++) {
                next();
                const r2 = next();
                if (fs1[k].at !== 1 + Math.floor(r2 * 10)) { tally.stepped += 1; stepped = true; }
            }
            if (stepped) tally.steppedSeeds += 1;
            tally.largest = Math.max(tally.largest, NI.nextShift(1, seed, shift).seed - seed);
        }
        finish(c, 10 * 3 + SEEDS * 6 * 3 + SEEDS);
        expect(swept).toBe(10 + SEEDS * 6);
        expect(tally).toEqual({ stepped: 2990, steppedSeeds: 1690, reachedBy: 4, largest: 5 });

        // Every stop at every device on every deal reads as the stop rules
        // worked out here have it, and no word in it or in the level's own
        // words is wrong with one drawing on offer: no "drawings", no
        // "which network". A call closed in two stops says "the drawing".
        const s = checker();
        const UNFIT = /\bdrawings\b|which network/i;
        for (const f of NI.deals(1)) {
            for (const id of DEVICE_ORDER) {
                const shift = namedShift(1, f);
                const first = NI.act(shift, id);
                const second = NI.act(shift, id);
                const want1 = specStop(f, id);
                const where = () => faultText(f) + ' at ' + id;
                s.check(sameResult(first, { code: want1.code, counted: true, text: want1.text, reason: want1.reason }),
                    () => where() + ': ' + resultText(first) + ' // want ' + want1.text);
                const want2 = want1.code === 'found'
                    ? { code: 'done', counted: false, text: 'This call is closed. ' + specFound(f).summary + '.', reason: '' }
                    : { code: 'repeat', counted: false, text: 'You already stopped at ' + shortOf(id) + '. ' + want1.miss.text, reason: want1.miss.reason };
                s.check(sameResult(second, want2), () => where() + ': again ' + resultText(second));
                s.check(!UNFIT.test(first.text + ' ' + second.text), () => where() + ': ' + first.text);
            }
        }
        finish(s, 10 * 48 * 3);
        const words = [row.intro, row.title, row.button, row.chip, ...row.rules];
        expect(words.filter((t) => UNFIT.test(t))).toEqual([]);
        expect(words.filter((t) => /[‒-―;]/.test(t))).toEqual([]);
        const two = namedShift(1, fault('break', 'A', 3));
        expect(NI.act(two, 'SWITCH').code).toBe('head-fine');
        expect(NI.act(two, '111').text.endsWith(' 2 moves. The list and the drawing pointed here in one move. ' +
            'Shift done: 1 call in 2 moves. 0 of the 1 call had no wasted move. Reading every call right takes 1.')).toBe(true);
        const twoAt2 = namedShift(2, fault('break', 'A', 3));
        NI.act(twoAt2, 'SWITCH');
        expect(NI.act(twoAt2, '111').text).toContain(' 2 moves. The list and the drawings pointed here in one move. ');

        // Level 1's idea: the drawing alone finds the break. The evidence
        // player, which reads it, finds every break with one stop. The
        // lesson's method plays exactly as it does (no names here). The
        // walker, who walks Trunk A from the router, needs the router and
        // every controller up to the one before the break: at + 1 stops.
        // Reading which network is down saves him nothing, since Trunk A
        // is the first net on his walk.
        const plays = allPlays();
        const idea = checker();
        for (const { f, by } of plays[1]) {
            const where = () => faultText(f);
            idea.check(by.evidence.moves === 1 && by.evidence.stops === 1 && by.evidence.log.filter((x) => x.m.type === 'act').length === 1,
                () => where() + ': evidence ' + by.evidence.moves);
            idea.check(canon(by.method.log.map((x) => x.m)) === canon(by.evidence.log.map((x) => x.m)), () => where() + ': method');
            idea.check(by.walker.moves === f.at + 1 && by.walkerReads.moves === by.walker.moves, () => where() + ': walker ' + by.walker.moves);
            idea.check(by.walker.log[0].m.device === 'ROUTER' &&
                canon(by.walker.log.slice(1).map((x) => x.m.device)) === canon(route.slice(0, f.at)), () => where() + ': the walk');
        }
        finish(idea, 10 * 4);

        // The ladder over 2000 shifts a level (seeds 0 to 1999): moves a
        // shift for the walker, the lesson's method and the evidence
        // player. Measured, and asserted only where it holds: the walker's
        // gap widens from Level 1 to Level 2 and narrows from Level 2 to
        // Level 3 (Level 3's breaks are fewer and its router call is one
        // stop away). The method player's gap is 0, 0 and 6 a shift, every
        // shift: it costs the wrong names of Level 3 and nothing else.
        const ladder = {};
        for (const level of LEVEL_IDS) {
            const t = { walker: 0, method: 0, evidence: 0 };
            const gaps = new Set();
            for (const x of seedSums(level)) {
                t.walker += x.walker;
                t.method += x.method;
                t.evidence += x.evidence;
                gaps.add(x.method - x.evidence);
            }
            ladder[level] = { walker: t.walker, method: t.method, evidence: t.evidence, methodGaps: [...gaps] };
        }
        expect(ladder).toEqual({
            1: { walker: 77891, method: 12000, evidence: 12000, methodGaps: [0] },
            2: { walker: 270170, method: 12000, evidence: 12000, methodGaps: [0] },
            3: { walker: 189137 + 3 * SEEDS, method: 25226 + 2 * SEEDS, evidence: 17226, methodGaps: [6] },
        });
        const walkerGap = (level) => ladder[level].walker - ladder[level].evidence;
        expect(walkerGap(1)).toBeLessThan(walkerGap(2));
        expect(walkerGap(3)).toBeLessThan(walkerGap(2));
    });

    // ── 30 ─────────────────────────────────────────────────────────────
    test('30: a failed port hides until the router or the first controller', () => {
        // The owner's practice: with one whole trunk offline the first
        // check is the trunk's port on the router. A failed port and a
        // break before the trunk's first controller take the same trunk
        // offline, so nothing may tell them apart short of the two stops
        // that can: for each trunk, a call with the break and a call with
        // the failed port give deep-equal views, readouts, results and
        // shifts (the fault aside) through every name, the maybe among
        // them, and through a stop, twice, at every other device. Then
        // the stop at the router tells them apart (a find on both, with
        // the swap's two outcomes), and so does the stop at the first
        // controller (a find on the break, cable-fine on the port).
        const c = checker();
        let pairs = 0;
        let moves = 0;
        const same = (a, b, where) => c.check(canon(plain(a)) === canon(plain(b)), () => where + ':\n' + canon(plain(a)) + '\n' + canon(plain(b)));
        const withoutFault = (s) => { const x = plain(s); x.calls.forEach((k) => { delete k.faults; }); return x; };
        const sameEverywhere = (d, p, where) => {
            same(NI.view(d), NI.view(p), where + ', the view');
            same(NI.describe(d, null), NI.describe(p, null), where + ', the readout with nothing picked');
            DEVICE_ORDER.forEach((id) => same(NI.describe(d, id), NI.describe(p, id), where + ', the readout at ' + id));
            same(withoutFault(d), withoutFault(p), where + ', the shift without its fault');
        };
        for (const net of TRUNKS) {
            pairs += 1;
            const first = routeOf(net)[0];
            const fresh = () => [NI.shiftFrom(3, [[fault('trunk-dark', net, 0)]]), NI.shiftFrom(3, [[fault('port', net, 0)]])];
            const [d, p] = fresh();
            sameEverywhere(d, p, net + ' opening');
            // The maybe, each wrong name, the maybe again, the right name.
            for (const id of ['break', 'router', 'alone', 'talker', 'break', 'whole']) {
                moves += 1;
                same(NI.name(d, id), NI.name(p, id), net + ' named ' + id);
                sameEverywhere(d, p, net + ' after ' + id);
            }
            // A stop at every device that is not the router or the first
            // controller, and each one again.
            for (const id of DEVICE_ORDER.filter((x) => x !== 'ROUTER' && x !== first)) {
                moves += 2;
                same(NI.act(d, id), NI.act(p, id), net + ' stop at ' + id);
                same(NI.act(d, id), NI.act(p, id), net + ' stop at ' + id + ' again');
                sameEverywhere(d, p, net + ' after the stops at ' + id);
            }
            same(NI.nextCall(d), NI.nextCall(p), net + ' next call before the find');
            // The router tells them apart: both find, by the swap.
            const rd = NI.act(d, 'ROUTER');
            const rp = NI.act(p, 'ROUTER');
            c.check(rd.code === 'found' && rp.code === 'found' && rd.text !== rp.text, () => net + ': the router finds read the same');
            c.check(rd.text.indexOf('stays offline') !== -1 && rp.text.indexOf('comes online') !== -1, () => net + ': the swap, ' + rd.text + ' / ' + rp.text);
            // So does the first controller, on a fresh pair.
            const [d2, p2] = fresh();
            NI.name(d2, 'whole');
            NI.name(p2, 'whole');
            const fd = NI.act(d2, first);
            const fp = NI.act(p2, first);
            c.check(fd.code === 'found' && fp.code === 'cable-fine', () => net + ': the first controller, ' + fd.code + ' / ' + fp.code);
        }
        expect(pairs).toBe(3);
        expect(moves, 'six names and 46 devices twice, on each trunk').toBe(3 * (6 + 46 * 2));
        finish(c);
    });

    // ── 31 ─────────────────────────────────────────────────────────────
    // A stop that misses at a trunk's first controller says both sides,
    // the router's as the other is worded: live or dead trunk to the
    // router on one side. Every deal of Levels 1 to 3 but a talker, at the
    // first controller of each trunk. The IP chain's first controller
    // still names the switch alone, pinned word for word.
    test('31: a trunk\'s first controller says live or dead on the router\'s side too', () => {
        const c = checker();
        const seen = new Set();
        for (const level of [1, 2, 3]) {
            for (const f of NI.deals(level)) {
                if (f.kind === 'talker') continue;
                for (const t of TRUNKS) {
                    const route = NETS[t].route;
                    const r = NI.act(namedShift(level, f), route[0]);
                    if (r.code === 'found') continue;
                    const where = 'Level ' + level + ', ' + faultText(f) + ', a stop at ' + route[0];
                    const near = specSpan(f, t, 0);
                    const far = specSpan(f, t, 1);
                    const line = route[0] + ' is the first controller on ' + NETS[t].name + ': ' + near + ' trunk to the router on one side, ' +
                        far + ' trunk to ' + route[1] + ' on the other.';
                    c.check(r.text.indexOf(line) !== -1, () => where + ': ' + r.text);
                    c.check(near === far && (near === 'live' || near === 'dead'), () => where + ': the two sides are ' + near + ' and ' + far);
                    seen.add(near);
                }
            }
        }
        finish(c);
        expect([...seen].sort(), 'both a live and a dead router side are said').toEqual(['dead', 'live']);
        const ip = NI.act(NI.shiftFrom(2, [[fault('break', 'IPC', 2)]]), 'RTU-1');
        expect(ip.text.startsWith('RTU-1 is the first controller on the IP chain: the switch on one side, live cable to RTU-2 on the other. ')).toBe(true);
    });

    // ── 32 ─────────────────────────────────────────────────────────────
    // A closed whole-trunk call shows as many wrong names as it counts. A
    // maybe ('break' named on one whole trunk offline) is never one of the
    // call's wrong names, so where a stop at the router finds a failed port
    // it stays a maybe, and where one finds a break before the first
    // controller it reads right. Each trunk, each whole kind, with the
    // maybe named first, after a wrong name, and not at all.
    test('32: a maybe stays a maybe once a failed port is found, so the wrong names shown are the wrong names counted', () => {
        const c = checker();
        let maybesKept = 0;
        for (const t of TRUNKS) {
            for (const kind of WHOLE) {
                for (const names of [['break', 'whole'], ['alone', 'break', 'whole'], ['break', 'router', 'whole'], ['talker', 'whole']]) {
                    const f = fault(kind, t, 0);
                    const sh = NI.shiftFrom(3, [[f]]);
                    names.forEach((id) => NI.name(sh, id));
                    const r = NI.act(sh, 'ROUTER');
                    const where = faultText(f) + ', named ' + names.join(' then ');
                    c.check(r.code === 'found', () => where + ': the router did not find it, ' + r.code);
                    const v = plain(NI.view(sh));
                    const shown = v.names.filter((n) => n.state === 'wrong').map((n) => n.id);
                    c.check(shown.length === v.moves.wrongNames && v.moves.total === v.moves.stops + v.moves.wrongNames,
                        () => where + ': ' + shown.length + ' shown wrong (' + shown.join(', ') + '), ' + v.moves.wrongNames + ' counted');
                    const brk = v.names.find((n) => n.id === 'break').state;
                    const want = names.indexOf('break') === -1 ? 'open' : kind === 'port' ? 'maybe' : 'right';
                    c.check(brk === want, () => where + ': the break name reads ' + brk + ', not ' + want);
                    if (want === 'maybe') maybesKept++;
                }
            }
        }
        finish(c, 3 * 2 * 4 * 3);
        expect(maybesKept).toBe(3 * 3);
    });
});
