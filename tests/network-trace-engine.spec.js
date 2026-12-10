// Engine-direct tests for /scripts/network-trace-engine.js — Level 4,
// "Trace it out", of the find-the-fault game on the hidden page
// /simulators/network-fault-isolation.html, and the facade that hands
// Levels 1 to 3 to /scripts/network-isolation-engine.js. Lives under
// tests/*.spec.js so the same `npm test` (Playwright) runner picks it up:
// Playwright workers are Node processes, and the `page` fixture is simply
// unused here. The vm loader is network-isolation-engine.spec.js's, with
// one difference: the two engines are run into ONE context, the old one
// first, as the page loads them. Each ends in `const X = (function () {
// … })();` plus a window guard; scripts run into one context share its
// global scope, so the trace engine finds NetworkIsolation by name, and
// reading the two names back out of the context hands both over.
//
// The page is hidden (noindex, no canonical), so no manifest sweep walks
// it, and every sentence the level prints is instructional prose no other
// test reads. This file is where Level 4's rules and words are held: the
// words to a copy written out here, apart from the engine, and the rules
// to measurements made here against the hidden deal.
//
// THE ONE DOOR. NetworkTrace.truth(shift) hands this file a copy of the
// call in play's hidden deal: the wire `W` (box indices, panel end first;
// SPEC_IDS below names them), the replaced rooms `ip` ({ ring position:
// { hidden } }), `mac`, the break's two finding places `lNode` / `fNode`
// and the splice `at` that came apart (or null), what is said with what
// it asserts, and the deal's other draws (`d`, `k`, `later`, `noRhyme`,
// ...). A shift is plain data ({ level: 4, seed, index, calls: [{ deal,
// stops, stopped, log, solved, found, last, par }] }), so the sweeps also
// build shifts by hand from a dealt call (the facade checks a Level 4
// shift's shape, six calls and an index from 0 to 5, so a hand-built
// shift holds the dealt call six times and plays the first): a call whose
// par is -1 is the engine's own reading copy (the one it plays to work
// out par), whose find still ends "One stop." or "N stops." but without
// the sentence that sets the stops against a careful trace, so a stop at
// every box costs a stop and not a careful trace. Test 4 holds those
// hand-built calls' lines to the real call's: the same line, and for a
// find the same line up to its score.
//
// SEEDS, CHECK BY CHECK, AND TIME. Opening a call works out its par by
// replaying the careful trace, which re-reads the screen at every stop,
// so what an open costs depends on the seed: about 5 ms on average over
// seeds 1 to 2000 in Node on the owner's box. Timed over 24,000 opens on
// seeds spread over the whole 32-bit range on the same box: median under
// a millisecond, one in a hundred over about 0.08 s, 27 over 0.2 s, and
// the slowest 0.36 s, a bound on that sample only. That cost sets the
// seed ranges:
//   1  Levels 1 to 3 through the facade: newShift and the opening view at
//      seeds 1 to 200 a level; whole shifts played by the old engine's
//      evidence player at seeds 1 to 20 a level, every result compared.
//   2  words and determinism: the intro, the thirteen rules, their
//      thirteen headings and the rules' five groups; one line of
//      every shape a stop can print (24, each from a named seed), word
//      for word and clause by clause against the hidden wire; a
//      scripted play of seed 9, the opening seed; the same shift dealt
//      twice at seeds 1 to 3; seeds 1 to 10 along a careful trace's own
//      stops, the first five played twice, and a digest of all ten.
//   3  hiding: seeds 1 to 60 (every call open and closed); views after a
//      miss at every box, seeds 1 to 12; mutation on seeds 1 to 3.
//   4  every line true: seeds 1 to 200, every call, a stop at every box
//      (27,600 lines); the hand-built calls against the real one on call
//      1 of seeds 1 to 20.
//   5  the stated odds and the never-events: seeds 1 to 400 (2,400 calls).
//   6  the score lines: seeds 1 to 8, each call found four ways.
//   7  par reachable and honest: seeds 1 to 60 found in one stop a call,
//      and seeds 1 to 10 (the opening seed among them) along a careful
//      trace's own stops.
//   8  the yardstick: PERSON's six-call totals at seeds 1 to 60.
//   9  describe, name, nextShift and the opening seed on Level 4.
//  10  a Level 4 shift of the wrong shape, and one broken inside: seed 1.
// Three shared plays are worked out once per worker and reused: seeds 1
// to 60 found in one stop a call (tests 3, 6, 7, 8), the sweep of seeds 1
// to 400 (tests 3, 4, 5) and the plays along PERSON's stops (tests 2, 6,
// 7, 9). Measured on the owner's box in one worker: 13 to 16 seconds,
// with another project's browser tests running beside it on its six
// cores.
//
// check(cond, message) is expect()'s cheap cousin for sweeps (the old
// engine spec has the reasoning): it counts checks and collects failures,
// and every sweep ends on real expect()s against the failure list and the
// counters, which is what proves the loop ran at all.

const fs   = require('node:fs');
const path = require('node:path');
const vm   = require('node:vm');
const { test, expect } = require('@playwright/test');

const NI_PATH = path.join(__dirname, '..', 'html', 'scripts', 'network-isolation-engine.js');
const NT_PATH = path.join(__dirname, '..', 'html', 'scripts', 'network-trace-engine.js');
const niSrc = fs.readFileSync(NI_PATH, 'utf8');
const src = fs.readFileSync(NT_PATH, 'utf8');
const CTX = vm.createContext({});
vm.runInContext(niSrc, CTX);
vm.runInContext(src, CTX);
const NI = vm.runInContext('NetworkIsolation', CTX);
const NT = vm.runInContext('NetworkTrace', CTX);

// Objects made inside the vm carry that realm's prototypes, which
// toEqual's type check would trip on. Everything the engines return is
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

// FNV-1a, 32 bits, over a string's UTF-16 code units: the short hash the
// pinned digest in test 2 is made with.
function fnv1a(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
}

// ── The plan, read here from the rules and the plan's own data ─────────
// The engine numbers its 23 boxes 0 to 22: the rooms by ring position
// (position p is Room 101 + p), then UH-1 to UH-3, then AH-1 to AH-4.
// truth() speaks in those numbers; SPEC_IDS names them.
const SPEC_IDS = [];
for (let p = 0; p < 16; p++) SPEC_IDS.push(String(101 + p));
SPEC_IDS.push('UH-1', 'UH-2', 'UH-3', 'AH-1', 'AH-2', 'AH-3', 'AH-4');
const idOf = (n) => SPEC_IDS[n];

// The depot as a person reads the plan (x runs east, y runs south):
//   south side: 102 (x1.5), 101 (x2.5)  | lobby |  116 (x4.5), 115 (x5.5)      y = 4
//   west side : 105 (y1, north end), 104 (y2, middle), 103 (y3, south end)       x = 0
//   north side: 106 107 108 109 110 111, west to east, x = 1..6                    y = 0
//   east side : 112 (y1, north end), 113 (y2, middle), 114 (y3, south end)       x = 7
//   hall heaters: UH-1 in the west hall, UH-2 in the north hall, UH-3 in the east hall
//   mezzanine bank over the bay: AH-1 (west end) AH-2 AH-3 AH-4 (east end)
//   the panel in the bay (not listed)
const ROOM = {
    '101': { side: 'S', x: 2.5, y: 4 }, '102': { side: 'S', x: 1.5, y: 4 },
    '103': { side: 'W', x: 0, y: 3 }, '104': { side: 'W', x: 0, y: 2 }, '105': { side: 'W', x: 0, y: 1 },
    '106': { side: 'N', x: 1, y: 0 }, '107': { side: 'N', x: 2, y: 0 }, '108': { side: 'N', x: 3, y: 0 },
    '109': { side: 'N', x: 4, y: 0 }, '110': { side: 'N', x: 5, y: 0 }, '111': { side: 'N', x: 6, y: 0 },
    '112': { side: 'E', x: 7, y: 1 }, '113': { side: 'E', x: 7, y: 2 }, '114': { side: 'E', x: 7, y: 3 },
    '115': { side: 'S', x: 5.5, y: 4 }, '116': { side: 'S', x: 4.5, y: 4 },
};
const HEATER_HALL = { 'UH-1': 'W', 'UH-2': 'N', 'UH-3': 'E' };
const AHS = ['AH-1', 'AH-2', 'AH-3', 'AH-4'];           // west to east
const SIDEOF = { north: 'N', east: 'E', south: 'S', west: 'W' };
const isRoomId = (id) => !!ROOM[id];
const isHeaterId = (id) => !!HEATER_HALL[id];
const isAHId = (id) => AHS.indexOf(id) !== -1;
const sideOfId = (id) => (isRoomId(id) ? ROOM[id].side : (isHeaterId(id) ? HEATER_HALL[id] : 'M'));
const roomsOn = (s) => Object.keys(ROOM).filter((r) => ROOM[r].side === s);
const axis = (side) => (side === 'N' || side === 'S' ? 'x' : 'y');
// "further toward the X end": the room lies that way along its hall from the box you are at
function towardEnd(fromId, toId, end) {
    const a = axis(ROOM[toId].side);
    const d = ROOM[toId][a] - ROOM[fromId][a];
    if (end === 'east' || end === 'south') return d > 0;
    return d < 0;
}

// A place phrase, as a line words it, read as a person reading the plan
// would: { kind, rel: [the boxes it can mean] }. Never the engine's own
// table of phrases.
function place(fromId, ph) {
    let m;
    const res = (kind, rel) => ({ kind, rel });
    if ((m = /^(?:to|from) a room further toward the (north|east|south|west) end of the (north|east|south|west) hall$/.exec(ph))) {
        const s = SIDEOF[m[2]];
        const rooms = roomsOn(s).filter((r) => r !== fromId);
        return res('room-same-hall', isRoomId(fromId) && ROOM[fromId].side === s ? rooms.filter((r) => towardEnd(fromId, r, m[1])) : []);
    }
    if ((m = /^(?:over to the|from the) (north|east|south|west) side$/.exec(ph)) && isRoomId(fromId)) return res('room-other-side', roomsOn(SIDEOF[m[1]]).filter((r) => r !== fromId));
    if ((m = /^(?:into a room on the|from a room on the) (north|east|south|west) side$/.exec(ph)) && isHeaterId(fromId)) return res('heater-to-room', roomsOn(SIDEOF[m[1]]));
    if ((m = /^(?:down to the (north|east|south|west) side|from the (north|east|south|west) side below)$/.exec(ph)) && isAHId(fromId)) return res('bank-to-room', roomsOn(SIDEOF[m[1] || m[2]]));
    // "one end of the heater run": the rules call the three hall heaters,
    // one after another along the hall ceiling, the heater run, so a plain
    // reading is its two ends, the heaters in the west and east halls.
    if ((ph === 'out into the hall to one end of the heater run' || ph === 'from one end of the heater run in the hall') && isRoomId(fromId)) return res('room-to-heater', ['UH-1', 'UH-3']);
    if ((m = /^along the hall ceiling (?:to|from) the (north|east|south|west) hall$/.exec(ph)) && isHeaterId(fromId)) {
        return res('heater-to-heater', Object.keys(HEATER_HALL).filter((h) => h !== fromId && HEATER_HALL[h] === SIDEOF[m[1]]));
    }
    if ((ph === 'up to the mezzanine' || ph === 'from the mezzanine') && !isAHId(fromId)) return res('to-bank', AHS.slice());
    if ((m = /^(?:to|from) the next air handler along the bank, toward the (east|west) end$/.exec(ph)) && isAHId(fromId)) {
        const i = AHS.indexOf(fromId); const j = m[1] === 'east' ? i + 1 : i - 1;
        return res('ah-to-ah', j >= 0 && j < 4 ? [AHS[j]] : []);
    }
    return res('UNPARSED', []);
}

// The rules' ring, numbering and later job, written out here.
// Rule 3: from a first room k, one way round (d = +1 or -1), room by room.
function ringWalk(k, d) {
    const a = [];
    for (let i = 0; i < 16; i++) a.push((((k + d * i) % 16) + 16) % 16);
    return a;
}
// Rule 6: a later job's stretch (starting at walk place s, len rooms) goes
// after all the other rooms, in its own order or reversed.
function specRoomOrder(k, d, later) {
    const walk = ringWalk(k, d);
    if (!later) return walk;
    const moved = walk.slice(later.s, later.s + later.len);
    if (later.rev) moved.reverse();
    return walk.slice(0, later.s).concat(walk.slice(later.s + later.len), moved);
}
// Rule 5: the rooms are MAC 5 to 20 round the ring from a seam (the air
// handlers have 1 to 4). Edge e sits between ring positions e and e + 1.
// Numbering up the ring (nd = +1) gives position e + 1 MAC 5; numbering
// down it (nd = -1) gives position e MAC 5.
function seamMac(p, e, nd) {
    return nd === 1 ? ((p - e - 1 + 32) % 16) + 5 : ((e - p + 32) % 16) + 5;
}

// The hidden deal in ids, for the line checks.
function truthOf(deal) {
    const ip = {};
    Object.keys(deal.ip).forEach((p) => { ip[idOf(Number(p))] = { hidden: !!deal.ip[p].hidden }; });
    return { W: deal.W.map(idOf), ip, L: idOf(deal.lNode), F: idOf(deal.fNode), at: deal.at === null ? null : idOf(deal.at) };
}
const nameOf = (T, id) => (T.ip[id] ? 'the splice above ' + id : id);
const listOf = (s) => s.split(/, | and /);

// One place phrase against the box it should mean: the next place on the
// wire, out (the wire goes on) or in (it comes in).
function placeCheck(T, from, ph, out, tag, R) {
    const W = T.W; const i = W.indexOf(from);
    const want = out ? W[i + 1] : W[i - 1];
    const p = place(from, ph);
    R.clause(tag + ' names the next place on the wire', want !== undefined && p.rel.indexOf(want) !== -1, ph + ' [want ' + want + ']');
    if (p.kind === 'UNPARSED') R.clause('phrase parsed', false, ph);
}

// A stop's line, clause by clause, against the hidden wire. status is the
// box's status on the screen when the line was printed.
function checkLine(T, from, text, status) {
    const R = { kind: null, bad: [], n: 0,
        clause(c, ok, info) { this.n++; if (!ok) this.bad.push(c + (info ? ' :: ' + info : '')); } };
    const W = T.W; const i = W.indexOf(from); const last = W.length - 1;
    const iL = W.indexOf(T.L); const iF = W.indexOf(T.F);
    const ip = T.ip[from];
    let m;
    if ((m = /^(\S+) is online and the trunk is live on both sides of it, so the break is further along\. Above the ceiling the wire goes on (.+)\.$/.exec(text))) {
        R.kind = 'live, box';
        R.clause('right box', m[1] === from);
        R.clause('is a controller on the trunk', !ip);
        R.clause('online (and the screen agrees)', i < iL && status === 'online');
        R.clause('the break is further along', i < iL);
        placeCheck(T, from, m[2], true, 'goes on', R);
    } else if ((m = /^Room (\d{3}) has an IP controller, so it is not on the trunk\. The old trunk is spliced through above the ceiling here and it is (live|dead), so the break is (further along|back toward the panel)\. Above the ceiling the wire (goes on|comes in) (.+)\.$/.exec(text))) {
        R.kind = m[2] + ', replaced room in view';
        R.clause('right box', m[1] === from);
        R.clause('replaced, splice in view', !!ip && !ip.hidden);
        R.clause('spliced through (not the last place)', i < last);
        const live = m[2] === 'live';
        R.clause('live/dead', live ? i < iL : i > iF);
        R.clause('which way the break is', live === (m[3] === 'further along'));
        R.clause('goes on if live, comes in if dead', live === (m[4] === 'goes on'));
        placeCheck(T, from, m[5], live, live ? 'goes on' : 'comes in', R);
    } else if ((m = /^(\S+) has power\. The trunk is dead on both sides of it, so the break is back toward the panel\. Above the ceiling the wire comes in (.+)\.$/.exec(text))) {
        R.kind = 'dead, box';
        R.clause('right box', m[1] === from);
        R.clause('is a controller on the trunk', !ip);
        R.clause('the screen shows it offline', status === 'offline');
        R.clause('dead on both sides (two cables, both dead)', i > iF && i < last);
        placeCheck(T, from, m[2], false, 'comes in', R);
    } else if ((m = /^(\S+) has power\. One cable comes into it above the ceiling and none goes on: the trunk ends at this box\. It is dead, so the break is back toward the panel\. The cable comes in (.+)\.$/.exec(text))) {
        R.kind = 'end, box';
        R.clause('right box', m[1] === from);
        R.clause('is a controller', !ip);
        R.clause('last place on the wire', i === last);
        R.clause('dead, break back toward the panel', i > iF);
        placeCheck(T, from, m[2], false, 'comes in', R);
    } else if ((m = /^Room (\d{3}) has an IP controller, so it is not on the trunk\. The old trunk comes in above the ceiling here and stops: one cable in, and none goes on\. It is dead, so the break is back toward the panel\. The cable comes in (.+)\.$/.exec(text))) {
        R.kind = 'end, replaced room';
        R.clause('right box', m[1] === from);
        R.clause('replaced, in view', !!ip && !ip.hidden);
        R.clause('last place on the wire', i === last);
        R.clause('dead, break back toward the panel', i > iF);
        placeCheck(T, from, m[2], false, 'comes in', R);
    } else if ((m = /^Room (\d{3}) has an IP controller, so it is not on the trunk\. Nothing of the trunk shows above the ceiling here: the splice, or the trunk's end, is well hidden\.$/.exec(text))) {
        R.kind = 'nothing';
        R.clause('right box', m[1] === from);
        R.clause('replaced, well hidden', !!ip && ip.hidden);
    } else if ((m = /^Found it\. (.*)$/.exec(text))) {
        let body = m[1];
        const sc = / (One stop|\d+ stops)\./.exec(body);
        if (sc) body = body.slice(0, sc.index);
        const closing = (s) => {
            const c = /^The break is between (.+?) and (.+?)\.$/.exec(s);
            if (!c) { R.clause('closing parsed', false, s); return; }
            R.clause('break not at a splice', T.at === null);
            R.clause('the two names are the break\'s two ends', [c[1], c[2]].sort().join('|') === [nameOf(T, T.L), nameOf(T, T.F)].sort().join('|'), s);
        };
        const between = W.slice(iL + 1, iF);
        if ((m = /^Room (\d{3}) has an IP controller, so it is not on the trunk\. The old trunk was spliced through above the ceiling here, and the splice has come apart\. The cable that comes in (.+?) is live, and the cable that goes on (.+?) is dead\. The break is at the splice above (\d{3})\.$/.exec(body))) {
            R.kind = 'found, splice in view came apart';
            R.clause('right box', m[1] === from && m[4] === from);
            R.clause('this splice came apart, and it is in view', T.at === from && !!ip && !ip.hidden);
            placeCheck(T, from, m[2], false, 'comes in', R);
            placeCheck(T, from, m[3], true, 'goes on', R);
        } else if ((m = /^(?:Live trunk comes into (\S+), and|Room (\d{3}) has an IP controller, so it is not on the trunk\. The old trunk is spliced through above the ceiling here\. It comes in live, and) the cable that goes on (.+?)(?: is dead at its other end\.| runs above (.+?), where the splices? (?:is|are) well hidden, to (.+?), and it is dead there\.) (The .*)$/.exec(body))) {
            R.kind = 'found, live end' + (m[2] ? ' (replaced room)' : '') + (m[4] ? ', past hidden splice(s)' : '');
            R.clause('right box', (m[1] || m[2]) === from);
            R.clause('it is the live end of the break', from === T.L && T.at !== from);
            if (m[2]) R.clause('replaced, in view', !!ip && !ip.hidden);
            placeCheck(T, from, m[3], true, 'goes on', R);
            if (m[4]) {
                const hid = listOf(m[4]);
                R.clause('the hidden splices named are the ones the cable passes, in order', hid.join('>') === between.join('>') && between.every((x) => T.ip[x] && T.ip[x].hidden), m[4] + ' vs ' + between.join('>'));
                R.clause('"to ..., and it is dead there" names the dead end', m[5] === nameOf(T, T.F));
            } else {
                R.clause('no hidden splice passed and none named', between.length === 0, between.join('>'));
                R.clause('the cable\'s other end is dead (it is the break\'s dead end)', W[i + 1] === T.F);
            }
            closing(m[6]);
        } else if ((m = /^(?:(\S+) has power\. The trunk is dead here|Room (\d{3}) has an IP controller, so it is not on the trunk\. The old trunk is spliced through above the ceiling here\. It is dead)(?:, and the cable that comes in (.+?) is live at its other end\.|\. The cable that comes in (.+?) runs back above (.+?), where the splices? (?:is|are) well hidden, to (.+?), and it is live there\.) (The .*)$/.exec(body))) {
            R.kind = 'found, dead end' + (m[2] ? ' (replaced room)' : '') + (m[5] ? ', past hidden splice(s)' : '');
            R.clause('right box', (m[1] || m[2]) === from);
            R.clause('it is the dead end of the break', from === T.F && T.at !== from);
            if (m[2]) R.clause('replaced, in view', !!ip && !ip.hidden);
            if (m[3]) {
                placeCheck(T, from, m[3], false, 'comes in', R);
                R.clause('no hidden splice passed and none named', between.length === 0, between.join('>'));
                R.clause('the cable\'s other end is live', W[i - 1] === T.L);
            } else {
                placeCheck(T, from, m[4], false, 'comes in', R);
                const hid = listOf(m[5]);
                R.clause('the hidden splices named are the ones the cable passes, back from here', hid.join('>') === between.slice().reverse().join('>') && between.every((x) => T.ip[x] && T.ip[x].hidden), m[5]);
                R.clause('"to ..." names the live end', m[6] === nameOf(T, T.L));
            }
            closing(m[7]);
        } else { R.kind = 'found, UNPARSED'; R.clause('found line parsed', false, body); }
    } else {
        R.kind = 'UNPARSED';
        R.clause('line parsed', false, text);
    }
    return R;
}

// ── Written out here: the level's words ────────────────────────────────
// The intro and the thirteen rules, word for word.
const SPEC_INTRO = 'Six calls at six depots built from one set of plans. Each has a break in its trunk, and nobody has a drawing of the wire. The list, the MACs and the plan say where to start. When a stop misses, look above the ceiling: where the trunk shows, the stop says where the wire goes on if live, or comes in from if dead. Your stops are set against a careful trace: the game\'s own reading of the same screen, which sketches the likeliest wire, stops where that puts the break, and redraws after each stop\'s line.';
const SPEC_RULES = [
    'The list is each depot\'s supervisor report, every controller, online or offline, with its address: a MAC on the trunk, or an IP address where a failed controller was replaced. The panel in the bay, where the trunk starts, is not listed.',
    'Every depot has the same plan and its own wire. The odds here are for these depots only. Real sites differ: tidier work hides more splices and keeps its numbers in better order.',
    'From the panel every trunk goes up to the mezzanine first, to the four air handlers, then comes down to the rooms. The first crew took the rooms in ring order: from any room, one way round, to the room beside it. Interruptions and later changes follow.',
    'The four air handlers are wired one after another along the mezzanine (the bank), from either end. The trunk also takes the three hall heaters, one after another along the hall ceiling (the heater run), wired from either end. The heater run always comes after a room: between two rooms (re-fed or replaced rooms too) or after the last. Two times in three the last room before the heaters is on the side of the first heater reached. Otherwise the heater run comes after any room, one on that side included.',
    'The air handlers are MAC 1 to 4. The rooms are MAC 5 to 20 in order round the ring, with two exceptions. A replaced room has no MAC. In one depot in four a stretch of four or five rooms has its own numbers out of order, if at least three of them still have a MAC. Half the time the rooms\' numbering starts at the trunk\'s first room (it is MAC 5, or 20 if the numbers run against the wire, exceptions aside); otherwise at any room. Three times in four the rooms\' numbers rise the way the wire runs. The heaters are MAC 21 to 23. The air handlers\' numbers and the heaters\' each rise along the wire three times in four.',
    'In half the depots a later job re-fed a stretch of three, four or five rooms, never the first crew\'s first room or last: the trunk takes them after all the other rooms, from either end, numbers as they were.',
    'Three depots in ten have one room with an IP controller, four have two, three have three. Each is off the trunk and stays online. Above such a room the old trunk is spliced through, or ends if nothing came after. Three times in four a stop there shows the splice or the end. Otherwise it is well hidden: the stop shows nothing.',
    'A break takes every controller past it on the trunk offline and none before it. At least three on the trunk stay online and three go offline, and no break is between two hall heaters or two air handlers. So the air handlers, the first four on every trunk, are always online.',
    'A splice is a likely place for a break. A well-hidden splice is good work and never comes apart. A splice that shows can come apart only where that leaves at least three on the trunk online and three offline. On one call in three with such a splice, one has come apart: only a stop at that room finds the break.',
    'A stop, one trip to one box, costs one; looking is free. Where the trunk shows, it finds a break in the cable from that box to the next place the trunk shows, on either side. A miss there says whether the trunk is live or dead, and where the wire goes on if live or comes in from if dead. That is a place on the plan (a side, the hall, the mezzanine), never a box\'s name; sometimes only one box fits. Where the trunk ends, a miss says so, unless the end is well hidden.',
    'On every call the owner, or a tech who has been here, says one thing. It is true unless they say "I think": then they are right nine times in ten, and when wrong they name any other side. A tech says which side of rooms the trunk comes down to from the mezzanine: one who remembers it says so outright, and one who is less sure says "I think".',
    'Sometimes the owner says another trade had the ceiling open along one side (the mezzanine is not a side). He names only a side where a room, or the heater in its hall (the south side has none), is offline. Three times in four that side is right: a stop at some room on it, online or offline, or at that heater, finds the break. He says this only where at least one such side is right and another is wrong, and then on one call in four, in place of the call\'s other sentence.',
    'Where no odds are given, every choice is as likely as any other: the first room, which way round, where the heaters sit, from which end they and the bank are wired, a later job\'s length, then its rooms, the stretch out of order, the rooms replaced, the splice that came apart, which two controllers side by side on the trunk a broken cable lies between, then which cable where splices that show divide it, which right or wrong side the owner names, and otherwise what the person on site happens to know.',
];
// One short heading per rules paragraph, in the same order.
const SPEC_HEADS = ['The list', 'These depots', 'Start, rooms', 'Air handlers, heaters', 'The numbers', 'A later job', 'Replaced rooms', 'The break', 'Splices', 'A stop', 'People on site', 'Another trade', 'Everything else'];
// The rules panel's five groups (the page folds the panel into one
// disclosure per group, each taking the next `count` paragraphs in order).
const SPEC_RULE_GROUPS = [
    { label: 'The list and these depots', count: 2 },
    { label: 'How the depots were wired and numbered', count: 5 },
    { label: 'A break, and what a stop shows', count: 3 },
    { label: 'What people say', count: 2 },
    { label: 'Where no odds are given', count: 1 },
];
// One line of every shape a stop can print, each from a named seed, call
// and box: [seed, call, box, code, line]. A find's line is given without
// its closing "One stop.", which test 2 adds: it reads them off a reading
// copy of the call (par -1), whose find ends on its stops alone, without
// the sentence that sets them against a careful trace.
const SHAPE_LINES = [
    [1, 1, '105', 'nothing',
        'Room 105 has an IP controller, so it is not on the trunk. Nothing of the trunk shows above the ceiling here: the splice, or the trunk\'s end, is well hidden.'],
    [1, 2, '110', 'dead',
        '110 has power. One cable comes into it above the ceiling and none goes on: the trunk ends at this box. It is dead, so the break is back toward the panel. The cable comes in from a room further toward the east end of the north hall.'],
    [1, 1, '103', 'dead',
        '103 has power. The trunk is dead on both sides of it, so the break is back toward the panel. Above the ceiling the wire comes in from a room further toward the north end of the west hall.'],
    [1, 1, '102', 'dead',
        'Room 102 has an IP controller, so it is not on the trunk. The old trunk comes in above the ceiling here and stops: one cable in, and none goes on. It is dead, so the break is back toward the panel. The cable comes in from the west side.'],
    [2, 2, '115', 'dead',
        'Room 115 has an IP controller, so it is not on the trunk. The old trunk is spliced through above the ceiling here and it is dead, so the break is back toward the panel. Above the ceiling the wire comes in from the east side.'],
    [1, 1, '101', 'live',
        '101 is online and the trunk is live on both sides of it, so the break is further along. Above the ceiling the wire goes on to a room further toward the east end of the south hall.'],
    [1, 1, '111', 'live',
        'Room 111 has an IP controller, so it is not on the trunk. The old trunk is spliced through above the ceiling here and it is live, so the break is further along. Above the ceiling the wire goes on to a room further toward the west end of the north hall.'],
    [1, 1, '108', 'found',
        'Found it. 108 has power. The trunk is dead here, and the cable that comes in from a room further toward the east end of the north hall is live at its other end. The break is between 109 and 108.'],
    [3, 6, '105', 'found',
        'Found it. 105 has power. The trunk is dead here, and the cable that comes in from the north side is live at its other end. The break is between the splice above 106 and 105.'],
    [1, 4, '115', 'found',
        'Found it. 115 has power. The trunk is dead here. The cable that comes in from a room further toward the west end of the south hall runs back above 116, where the splice is well hidden, to 101, and it is live there. The break is between 101 and 115.'],
    [494, 1, '112', 'found',
        'Found it. 112 has power. The trunk is dead here. The cable that comes in from the south side runs back above 102, where the splice is well hidden, to the splice above 103, and it is live there. The break is between the splice above 103 and 112.'],
    [3359, 3, '103', 'found',
        'Found it. 103 has power. The trunk is dead here. The cable that comes in from a room further toward the north end of the west hall runs back above 104 and 105, where the splices are well hidden, to UH-3, and it is live there. The break is between UH-3 and 103.'],
    [1, 1, '109', 'found',
        'Found it. Live trunk comes into 109, and the cable that goes on to a room further toward the west end of the north hall is dead at its other end. The break is between 109 and 108.'],
    [42, 5, 'AH-4', 'found',
        'Found it. Live trunk comes into AH-4, and the cable that goes on down to the west side is dead at its other end. The break is between AH-4 and the splice above 104.'],
    [1, 4, '101', 'found',
        'Found it. Live trunk comes into 101, and the cable that goes on to a room further toward the east end of the south hall runs above 116, where the splice is well hidden, to 115, and it is dead there. The break is between 101 and 115.'],
    [61, 1, '102', 'found',
        'Found it. Live trunk comes into 102, and the cable that goes on to a room further toward the east end of the south hall runs above 101, where the splice is well hidden, to the splice above 116, and it is dead there. The break is between 102 and the splice above 116.'],
    [1186, 5, 'UH-3', 'found',
        'Found it. Live trunk comes into UH-3, and the cable that goes on into a room on the west side runs above 104 and 105, where the splices are well hidden, to 106, and it is dead there. The break is between UH-3 and 106.'],
    [3, 6, '106', 'found',
        'Found it. Room 106 has an IP controller, so it is not on the trunk. The old trunk is spliced through above the ceiling here. It comes in live, and the cable that goes on over to the west side is dead at its other end. The break is between the splice above 106 and 105.'],
    [11, 5, '104', 'found',
        'Found it. Room 104 has an IP controller, so it is not on the trunk. The old trunk is spliced through above the ceiling here. It comes in live, and the cable that goes on over to the east side is dead at its other end. The break is between the splice above 104 and the splice above 114.'],
    [1056, 3, '110', 'found',
        'Found it. Room 110 has an IP controller, so it is not on the trunk. The old trunk is spliced through above the ceiling here. It comes in live, and the cable that goes on to a room further toward the west end of the north hall runs above 109, where the splice is well hidden, to 115, and it is dead there. The break is between the splice above 110 and 115.'],
    [42, 5, '104', 'found',
        'Found it. Room 104 has an IP controller, so it is not on the trunk. The old trunk is spliced through above the ceiling here. It is dead, and the cable that comes in from the mezzanine is live at its other end. The break is between AH-4 and the splice above 104.'],
    [11, 5, '114', 'found',
        'Found it. Room 114 has an IP controller, so it is not on the trunk. The old trunk is spliced through above the ceiling here. It is dead, and the cable that comes in from the west side is live at its other end. The break is between the splice above 104 and the splice above 114.'],
    [2030, 3, '111', 'found',
        'Found it. Room 111 has an IP controller, so it is not on the trunk. The old trunk is spliced through above the ceiling here. It is dead. The cable that comes in from the east side runs back above 112, where the splice is well hidden, to 113, and it is live there. The break is between 113 and the splice above 111.'],
    [2, 2, '101', 'found',
        'Found it. Room 101 has an IP controller, so it is not on the trunk. The old trunk was spliced through above the ceiling here, and the splice has come apart. The cable that comes in from a room further toward the east end of the south hall is live, and the cable that goes on to a room further toward the west end of the south hall is dead. The break is at the splice above 101.'],
];
// Seed 9 (Level 4's opening seed), played by hand: [move, box, code,
// line]. Two dead stops and a repeat on call 1, Next refused, a find in
// three stops where a careful trace takes one (so the line gives advice),
// a stop on the closed call; finds in one stop on calls 2 to 4, the
// fourth at a splice come apart; on call 5 a live stop at a replaced room
// and a find past a well-hidden splice, two stops against a careful
// trace's three; on call 6 a find in one stop against four; the shift
// line.
const TOUR_9 = [
    ['act', '105', 'dead',
        '105 has power. The trunk is dead on both sides of it, so the break is back toward the panel. Above the ceiling the wire comes in from one end of the heater run in the hall.'],
    ['act', '105', 'repeat',
        'You already stopped at 105. 105 has power. The trunk is dead on both sides of it, so the break is back toward the panel. Above the ceiling the wire comes in from one end of the heater run in the hall.'],
    ['next', null, 'not-yet',
        'Close this call first.'],
    ['act', '103', 'dead',
        '103 has power. The trunk is dead on both sides of it, so the break is back toward the panel. Above the ceiling the wire comes in from the south side.'],
    ['act', '102', 'found',
        'Found it. 102 has power. The trunk is dead here, and the cable that comes in from a room further toward the east end of the south hall is live at its other end. The break is between 101 and 102. 3 stops. A careful trace takes 1 here. Sketch the likeliest wire, stop where it puts the break, and redraw it after each line.'],
    ['act', '105', 'done',
        'This call is closed. The break is between 101 and 102.'],
    ['next', null, 'next',
        'Call 2 of 6, Depot B. 3 controllers are offline.'],
    ['act', '105', 'found',
        'Found it. Live trunk comes into 105, and the cable that goes on to a room further toward the south end of the west hall is dead at its other end. The break is between 105 and 104. One stop. A careful trace takes the same here.'],
    ['next', null, 'next',
        'Call 3 of 6, Depot C. 7 controllers are offline.'],
    ['act', '103', 'found',
        'Found it. Live trunk comes into 103, and the cable that goes on over to the south side is dead at its other end. The break is between 103 and 102. One stop. A careful trace takes the same here.'],
    ['next', null, 'next',
        'Call 4 of 6, Depot D. 15 controllers are offline.'],
    ['act', '107', 'found',
        'Found it. Room 107 has an IP controller, so it is not on the trunk. The old trunk was spliced through above the ceiling here, and the splice has come apart. The cable that comes in from a room further toward the east end of the north hall is live, and the cable that goes on to a room further toward the west end of the north hall is dead. The break is at the splice above 107. One stop. A careful trace takes the same here.'],
    ['next', null, 'next',
        'Call 5 of 6, Depot E. 11 controllers are offline.'],
    ['act', '111', 'live',
        'Room 111 has an IP controller, so it is not on the trunk. The old trunk is spliced through above the ceiling here and it is live, so the break is further along. Above the ceiling the wire goes on over to the east side.'],
    ['act', '102', 'found',
        'Found it. Live trunk comes into 102, and the cable that goes on over to the west side runs above 103, where the splice is well hidden, to 104, and it is dead there. The break is between 102 and 104. 2 stops. A careful trace takes 3 here.'],
    ['next', null, 'next',
        'Call 6 of 6, Depot F. 6 controllers are offline.'],
    ['act', '111', 'found',
        'Found it. Live trunk comes into 111, and the cable that goes on to a room further toward the west end of the north hall is dead at its other end. The break is between 111 and 107. One stop. A careful trace takes 4 here. Shift done: 6 calls in 9 stops. A careful trace of these six takes 11.'],
    ['next', null, 'shift-done',
        'Shift done: 6 calls in 9 stops. A careful trace of these six takes 11.'],
];

// ── Written out here: PERSON, the careful trace, as figures ────────────
// PERSON is the engine's own reader (it reads a view and nothing else; the
// engine plays it on a copy of each call to work out par). It is not on
// the API, so it is held here as figures written out from a run of it
// when the level was measured, never read from the engine while the test
// runs: its stops, call by call, at seeds 1 to 10 (the opening seed, 9,
// among them), and its six-call totals at seeds 1 to 60.
const PERSON_PATHS = {
    1: [['109'], ['103', '113'], ['109'], ['116', '101'], ['110', '106', '107', '114'], ['102', '106']],
    2: [['106'], ['101'], ['113'], ['108'], ['106'], ['103']],
    3: [['AH-4'], ['113', '114'], ['109'], ['101'], ['115'], ['107', '106']],
    4: [['106', '109'], ['113'], ['109', '116', '114'], ['112', '103', '108'], ['101', '111'], ['114']],
    5: [['108', '104'], ['106'], ['109'], ['113'], ['101'], ['110']],
    6: [['116'], ['109', '110'], ['104'], ['105'], ['108'], ['106']],
    7: [['109'], ['111', '103', '105', '108'], ['108'], ['102'], ['114'], ['114']],
    8: [['116', '105'], ['105', 'UH-3'], ['104', 'UH-3'], ['107'], ['115'], ['109']],
    9: [['101'], ['105'], ['103'], ['107'], ['UH-3', '103', '102'], ['112', '106', 'UH-3', '111']],
    10: [['115'], ['105', '115'], ['104'], ['104'], ['107'], ['UH-1', '114', '107']],
};
const PERSON_TOTALS = [12, 6, 8, 12, 7, 7, 9, 9, 11, 9, 9, 6, 7, 7, 11, 11, 8, 7, 12, 7, 6, 7, 10, 7, 9, 7, 7, 7, 8, 8, 8, 9, 7, 8, 6, 11, 8, 9, 7, 6, 7, 6, 10, 8, 9, 7, 8, 6, 6, 6, 10, 13, 8, 9, 10, 8, 8, 7, 9, 12];
const PERSON_TOTAL = 497;

// The pinned digest of seeds 1 to 10 along PERSON's stops (test 2).
const DIGEST_1_10 = '6341db49';

const LEVEL_SEEDS = 200;
const PLAY_SEEDS = 20;
const HIDE_SEEDS = 60;
const MISS_VIEW_SEEDS = 12;
const LINE_SEEDS = 200;
const ODDS_SEEDS = 400;
const SCORE_SEEDS = 8;

// ── Shared plays, worked out once per worker ───────────────────────────
// A reading copy of one dealt call: par -1, so its find ends on its stops
// alone, without the sentence that sets them against a careful trace. A
// stop never changes the deal, so the copies share it. The facade checks
// a Level 4 shift's shape (six calls), so the copy holds the call six
// times over and plays the first.
const oneCall = (seed, deal) => ({ level: 4, seed, index: 0,
    calls: [0, 1, 2, 3, 4, 5].map(() => ({ deal, stops: 0, stopped: [], log: [], solved: false, found: null, last: null, par: -1 })) });

// sweep(seed): the six dealt calls, each with its opening view and the
// result of a stop at every box (each on its own reading copy).
const SWEEPS = {};
function sweep(seed) {
    if (SWEEPS[seed]) return SWEEPS[seed];
    const shift = NT.newShift(4, seed);
    const calls = [];
    for (let c = 0; c < 6; c++) {
        shift.index = c;
        const deal = NT.truth(shift);
        const results = {};
        SPEC_IDS.forEach((id) => { const r = NT.act(oneCall(seed, deal), id); results[id] = { code: r.code, text: r.text }; });
        calls.push({ deal, view: NT.view(oneCall(seed, deal)), results });
    }
    shift.index = 0;
    SWEEPS[seed] = { shift: plain(shift), calls };
    return SWEEPS[seed];
}

// liveEnd(seed): a whole shift, each call found in one stop at the break's
// live end, read from truth(). Every view, result and Next kept.
const LIVE = {};
function liveEnd(seed) {
    if (LIVE[seed]) return LIVE[seed];
    const shift = NT.newShift(4, seed);
    const calls = [];
    for (let c = 0; c < 6; c++) {
        const open = NT.view(shift);
        const deal = NT.truth(shift);
        const parAtOpen = shift.calls[c].par;
        const id = idOf(deal.lNode);
        const result = NT.act(shift, id);
        const closed = NT.view(shift);
        const next = NT.nextCall(shift);
        calls.push({ open, deal, parAtOpen, id, result, closed, next });
    }
    LIVE[seed] = { calls, end: NT.view(shift), again: NT.nextCall(shift) };
    return LIVE[seed];
}

// personPlay(seed): a whole shift along PERSON's pinned stops.
const PERSON = {};
function personPlay(seed) {
    if (PERSON[seed]) return PERSON[seed];
    const shift = NT.newShift(4, seed);
    const calls = PERSON_PATHS[seed].map((stops) => {
        const open = NT.view(shift);
        const results = stops.map((id) => ({ id, r: NT.act(shift, id), v: NT.view(shift) }));
        const next = NT.nextCall(shift);
        return { open, results, next };
    });
    PERSON[seed] = { calls };
    return PERSON[seed];
}

// The keys a Level 4 view may carry while its call is open, at any depth
// outside `notes` (earlier calls, closed, whose finds are on the table).
const OPEN_KEYS = new Set([
    'level', 'title', 'seed', 'intro', 'rules', 'heads', 'chip', 'call', 'calls', 'depot', 'phase', 'jobText', 'unit',
    'evidence', 'says', 'devices', 'lists', 'log', 'notes', 'moves', 'par', 'last', 'marks',
    'who', 'text',                                                                  // says
    'id', 'kind', 'side', 'x', 'y', 'label', 'short', 'address', 'ip', 'mac', 'status', 'stopped',   // devices
    'offline', 'online', 'head', 'items',                                           // lists
    'device', 'code',                                                               // log
    'stops', 'total',                                                               // moves
    'counted', 'solved',                                                            // last
]);
const NOTE_KEYS = new Set(['depot', 'offline', 'log', 'found', 'device', 'code', 'text', 'type', 'net', 'up', 'down', 'at']);
function keysOf(o, out) {
    if (Array.isArray(o)) { o.forEach((x) => keysOf(x, out)); return out; }
    if (o && typeof o === 'object') Object.keys(o).forEach((k) => { out.add(k); keysOf(o[k], out); });
    return out;
}

test.describe('network-trace engine', () => {

    // ── 1 ──────────────────────────────────────────────────────────────
    test('1: one global, pure, and Levels 1 to 3 untouched through the facade', () => {
        // Pure, and one global, as the old engine.
        const codeLines = src.split('\n').filter((l) => !/^\s*\/\//.test(l));
        const code = codeLines.join('\n');
        expect(code.length, 'sanity: the engine source was read').toBeGreaterThan(2000);
        expect(code.includes('/*'), 'comments are // lines, so the scan below sees all code').toBe(false);
        for (const banned of ['document', 'localStorage', 'sessionStorage', 'indexedDB', 'cookie',
            'setTimeout', 'setInterval', 'requestAnimationFrame', 'Math.random', 'Date', 'navigator', 'fetch']) {
            expect(code.includes(banned), 'the engine must not reference ' + banned).toBe(false);
        }
        expect(/\bvar\b/.test(code), 'no var').toBe(false);
        // `window` twice where the old engine is looked up, twice in the export guard, the last line.
        expect(code.match(/\bwindow\b/g)).toHaveLength(4);
        const nonBlank = codeLines.filter((l) => l.trim() !== '');
        expect(nonBlank[nonBlank.length - 1]).toBe("if (typeof window !== 'undefined') { window.NetworkTrace = NetworkTrace; }");
        expect(nonBlank[0], "'use strict' is the first statement").toBe("'use strict';");

        // It needs the old engine first, and says so.
        expect(() => vm.runInNewContext(src, {})).toThrow('NetworkTrace: load /scripts/network-isolation-engine.js first');
        const ctx = vm.createContext({ window: {} });
        vm.runInContext(niSrc, ctx);
        vm.runInContext(src, ctx);
        expect(Object.keys(ctx.window)).toEqual(['NetworkIsolation', 'NetworkTrace']);
        expect(Object.keys(ctx), 'no property leaks onto the global object').toEqual(['window']);

        // The old engine's file is not this one's business: the facade hands over its own objects.
        expect(Object.keys(NT).sort()).toEqual(['BUILDING', 'LEVELS', 'OPENING', 'PLAN', 'act', 'againText', 'describe',
            'name', 'newShift', 'nextCall', 'nextShift', 'notes', 'printText', 'truth', 'view'].sort());
        expect(NT.BUILDING).toBe(NI.BUILDING);
        expect(NT.againText).toBe(NI.againText);
        expect(NT.printText).toBe(NI.printText);
        expect(NT.notes).toBe(NI.notes);
        expect(NT.LEVELS).toHaveLength(4);
        for (let i = 0; i < 3; i++) expect(NT.LEVELS[i], 'row ' + (i + 1) + ' is the old engine\'s own object').toBe(NI.LEVELS[i]);
        expect(NI.LEVELS.some((r) => 'plan' in r), 'no old row has a plan field').toBe(false);
        expect(NI.LEVELS.some((r) => 'ruleGroups' in r || 'heads' in r), 'no old row has ruleGroups or heads').toBe(false);
        expect(NT.LEVELS[3].plan).toBe('depot');
        expect(isDeepFrozen(NT.LEVELS)).toBe(true);
        expect(plain(NT.OPENING)).toEqual({ 1: 9, 2: 36, 3: 291, 4: 9 });
        expect(isDeepFrozen(NT.OPENING)).toBe(true);
        expect(NT.OPENING[1]).toBe(NI.OPENING[1]);

        // Levels 1 to 3: the same shifts and opening views, seed for seed.
        const c = checker();
        for (const level of [1, 2, 3]) {
            for (let seed = 1; seed <= LEVEL_SEEDS; seed++) {
                const a = NT.newShift(level, seed); const b = NI.newShift(level, seed);
                c.check(canon(a) === canon(b), () => 'level ' + level + ' seed ' + seed + ': shift');
                c.check(canon(NT.view(a)) === canon(NI.view(b)), () => 'level ' + level + ' seed ' + seed + ': view');
            }
        }
        finish(c, 3 * LEVEL_SEEDS * 2);

        // Whole shifts, played by the old engine's evidence player, every
        // move made through both and every result, readout and view compared.
        const p = checker();
        let moves = 0;
        for (const level of [1, 2, 3]) {
            for (let seed = 1; seed <= PLAY_SEEDS; seed++) {
                const a = NT.newShift(level, seed); const b = NI.newShift(level, seed);
                for (let guard = 0; guard < 200; guard++) {
                    const m = NI.player('evidence', NI.view(b));
                    if (m === null) break;
                    let ra; let rb;
                    if (m.type === 'name') { ra = NT.name(a, m.id); rb = NI.name(b, m.id); }
                    else if (m.type === 'act') {
                        p.check(canon(NT.describe(a, m.device)) === canon(NI.describe(b, m.device)), () => 'level ' + level + ' seed ' + seed + ': describe');
                        ra = NT.act(a, m.device); rb = NI.act(b, m.device);
                    } else { ra = NT.nextCall(a); rb = NI.nextCall(b); }
                    moves += 1;
                    p.check(canon(ra) === canon(rb), () => 'level ' + level + ' seed ' + seed + ': ' + m.type + ' result');
                    p.check(canon(NT.view(a)) === canon(NI.view(b)), () => 'level ' + level + ' seed ' + seed + ': view after ' + m.type);
                    p.check(canon(NT.describe(a, null)) === canon(NI.describe(b, null)), () => 'level ' + level + ' seed ' + seed + ': describe(null)');
                }
                p.check(NI.view(b).shift.done, () => 'level ' + level + ' seed ' + seed + ': played to the end');
                p.check(canon(NT.nextShift(level, seed + 7, a)) === canon(NI.nextShift(level, seed + 7, b)), () => 'level ' + level + ' seed ' + seed + ': nextShift');
            }
        }
        expect(moves, 'moves made through both engines').toBeGreaterThan(3 * PLAY_SEEDS * 6);
        finish(p);
        // A Level 4 shift as prev has no first screen a Level 1 to 3 shift
        // can be compared with: nextShift reads it as no prev.
        const four = NT.newShift(4, 1);
        expect(canon(NT.nextShift(2, 36, four))).toBe(canon(NI.newShift(2, 36)));
        // A bad level is still the old engine's error.
        expect(() => NT.newShift(5, 1)).toThrow('NetworkIsolation: no level 5 in this game');
    });

    // ── 2 ──────────────────────────────────────────────────────────────
    test('2: determinism, and the words held to a written-out copy', () => {
        // The Level 4 row, every string.
        expect(plain(NT.LEVELS[3])).toEqual({
            id: 4, title: 'Trace it out', button: 'Level 4 · Trace it out', names: [], chip: 'Offline',
            evidence: ['list', 'addresses', 'says'], intro: SPEC_INTRO, heads: SPEC_HEADS, rules: SPEC_RULES, plan: 'depot',
            ruleGroups: SPEC_RULE_GROUPS,
        });
        // Thirteen rules, one heading for each, and five groups that fold
        // every paragraph, each group at least one.
        expect(SPEC_RULES).toHaveLength(13);
        expect(SPEC_HEADS).toHaveLength(SPEC_RULES.length);
        expect(NT.LEVELS[3].heads).toHaveLength(NT.LEVELS[3].rules.length);
        expect(SPEC_RULE_GROUPS.every((g) => Number.isInteger(g.count) && g.count >= 1)).toBe(true);
        expect(SPEC_RULE_GROUPS.reduce((a, g) => a + g.count, 0)).toBe(SPEC_RULES.length);
        expect(NT.LEVELS[3].ruleGroups.reduce((a, g) => a + g.count, 0)).toBe(NT.LEVELS[3].rules.length);
        const v = plain(NT.view(NT.newShift(4, 9)));
        expect(v.intro).toBe(SPEC_INTRO);
        expect(v.rules).toEqual(SPEC_RULES);
        expect(v.heads).toEqual(SPEC_HEADS);
        expect('ruleGroups' in v, 'the view does not carry the groups').toBe(false);
        expect(v.title).toBe('Trace it out');
        expect(v.jobText).toBe('Call 1 of 6, Depot A. 14 controllers are offline.');
        expect(v.lists.offline.head).toBe('Supervisor: offline now (14)');
        expect(v.lists.online).toBe('9 controllers are online.');
        expect(v.says).toEqual([{ who: 'Building owner', text: 'An outfit came back a few years in and re-fed some of the rooms. I could not tell you which ones.' }]);
        expect(v.devices.find((d) => d.id === '115')).toEqual({ id: '115', kind: 'room', side: 'S', x: 5.5, y: 4, label: 'Room 115', short: '115',
            address: 'IP 10.0.4.15', ip: true, mac: null, status: 'online', stopped: false });
        expect(v.devices.find((d) => d.id === 'UH-1')).toEqual({ id: 'UH-1', kind: 'heater', side: 'W', x: 1, y: 2, label: 'Hall heater UH-1', short: 'UH-1',
            address: 'MAC 21', ip: false, mac: 21, status: 'offline', stopped: false });

        // One line of every shape, from its named seed, call and box, word
        // for word; and clause by clause against the hidden wire, with the
        // box's status on the screen, so every shape is checked against the
        // wire at least once (test 4's sweep meets one of them, a find at a
        // replaced room's dead end past a well-hidden splice, too rarely to
        // rely on).
        const c = checker();
        const kinds = new Set();
        const shifts = {};
        SHAPE_LINES.forEach(([seed, call, box, code, line]) => {
            const shift = shifts[seed] || (shifts[seed] = NT.newShift(4, seed));
            shift.index = call - 1;
            const deal = NT.truth(shift);
            const r = NT.act(oneCall(seed, deal), box);
            const want = code === 'found' ? line + ' One stop.' : line;
            const where = 'seed ' + seed + ' call ' + call + ' at ' + box;
            c.check(r.code === code && r.text === want, () => where + ': ' + r.text);
            const status = NT.view(oneCall(seed, deal)).devices.find((d) => d.id === box).status;
            const R = checkLine(truthOf(deal), box, r.text, status);
            c.check(R.n > 0 && R.bad.length === 0, () => where + ' (' + R.kind + '): ' + R.bad.join('; '));
            kinds.add(R.kind);
        });
        finish(c, 2 * SHAPE_LINES.length);
        expect(kinds.size, 'the 24 shapes fall into 16 kinds of line to the line reader').toBe(16);

        // Seed 9 played by hand: every line.
        const t = NT.newShift(4, 9);
        TOUR_9.forEach(([move, box, code, line], i) => {
            const r = move === 'act' ? NT.act(t, box) : NT.nextCall(t);
            expect(plain(r).code, 'move ' + (i + 1)).toBe(code);
            expect(r.text, 'move ' + (i + 1)).toBe(line);
        });

        // Determinism: the same seed deals the same shift, and the same
        // moves print the same words; and a digest of seeds 1 to 10 along
        // PERSON's stops, so a changed deal or a changed word fails here
        // even where no other test looks.
        let digest = '';
        for (let seed = 1; seed <= 3; seed++) {
            expect(canon(NT.newShift(4, seed)), 'seed ' + seed + ' deals the same shift twice').toBe(canon(NT.newShift(4, seed)));
        }
        for (let seed = 1; seed <= 10; seed++) {
            const a = personPlay(seed);
            const b = seed <= 5 ? NT.newShift(4, seed) : null;           // played a second time
            PERSON_PATHS[seed].forEach((stops, ci) => {
                if (b) {
                    expect(canon(NT.view(b)), 'seed ' + seed + ' call ' + (ci + 1) + ' opens the same').toBe(canon(a.calls[ci].open));
                    stops.forEach((id, k) => expect(canon(NT.act(b, id))).toBe(canon(a.calls[ci].results[k].r)));
                    expect(canon(NT.nextCall(b))).toBe(canon(a.calls[ci].next));
                }
                digest += canon(a.calls[ci].open);
                a.calls[ci].results.forEach((x) => { digest += canon(x.r) + canon(x.v); });
                digest += canon(a.calls[ci].next);
            });
        }
        expect(digest.length, 'sanity: the digest covers the plays').toBeGreaterThan(100000);
        expect(fnv1a(digest)).toBe(DIGEST_1_10);
    });

    // ── 3 ──────────────────────────────────────────────────────────────
    test('3: the view hides the deal while a call is open, and reveals it once closed', () => {
        test.setTimeout(60_000);
        const c = checker();
        const hiddenKeys = (deal) => Object.keys(deal).filter((k) => ['says', 'ip', 'mac'].indexOf(k) === -1);
        const ORDER = SPEC_IDS.join(',');
        const checkOpen = (v, deal, where) => {
            c.check(v.reveal === undefined, () => where + ': a reveal while open');
            c.check(v.par === null && Array.isArray(v.marks) && v.marks.length === 0, () => where + ': par or marks while open');
            const keys = keysOf(Object.assign({}, v, { notes: [] }), new Set());
            const extra = [...keys].filter((k) => !OPEN_KEYS.has(k));
            c.check(extra.length === 0, () => where + ': keys outside the open view\'s set: ' + extra.join(', '));
            const leak = hiddenKeys(deal).filter((k) => keys.has(k));
            c.check(leak.length === 0, () => where + ': a key of the hidden deal: ' + leak.join(', '));
            c.check([...keysOf(v.notes, new Set())].every((k) => NOTE_KEYS.has(k)), () => where + ': notes keys');
            c.check(v.devices.map((d) => d.id).join(',') === ORDER, () => where + ': devices not in the plan\'s fixed order');
            c.check(v.devices.every((d) => typeof d.ip === 'boolean' && (d.ip ? d.mac === null : typeof d.mac === 'number')), () => where + ': ip and mac');
            const offIds = v.devices.filter((d) => d.status === 'offline').map((d) => d.id).join(',');
            c.check(v.lists.offline.items.map((x) => x.id).join(',') === offIds, () => where + ': the offline list is not in list order');
            c.check(v.says.every((q) => Object.keys(q).join(',') === 'who,text'), () => where + ': says carries more than words');
            c.check(v.log.every((e) => Object.keys(e).join(',') === 'device,code,text'), () => where + ': log carries more than words');
            if (v.last) c.check(Object.keys(v.last).every((k) => ['code', 'counted', 'text', 'device', 'moves', 'solved'].indexOf(k) !== -1), () => where + ': last');
        };
        const checkClosed = (v, deal, where) => {
            c.check(v.reveal !== undefined && Object.keys(v.reveal).join(',') === 'wire,splices,break', () => where + ': no reveal once closed');
            if (!v.reveal) return;
            const want = {
                wire: deal.W.map(idOf),
                splices: deal.W.filter((n) => deal.ip[n]).map((n) => ({ id: idOf(n), hidden: !!deal.ip[n].hidden })),
                break: { up: idOf(deal.lNode), down: idOf(deal.fNode), at: deal.at === null ? null : idOf(deal.at) },
            };
            c.check(canon(v.reveal) === canon(want), () => where + ': reveal is not the dealt wire, splices and break');
            const at = v.reveal.break.at;
            c.check(at === null || (v.reveal.splices.some((s) => s.id === at && !s.hidden) && v.reveal.break.up === at && v.reveal.break.down === at),
                () => where + ': break.at is not a splice in view');
            c.check(canon(v.marks) === canon([{ type: 'break', net: 'D', up: want.break.up, down: want.break.down, at: want.break.at }]), () => where + ': marks');
        };
        let opens = 0; let closes = 0;
        for (let seed = 1; seed <= HIDE_SEEDS; seed++) {
            const run = liveEnd(seed);
            run.calls.forEach((cl, ci) => {
                const where = 'seed ' + seed + ' call ' + (ci + 1);
                checkOpen(cl.open, cl.deal, where); opens++;
                checkClosed(cl.closed, cl.deal, where); closes++;
                c.check(Object.keys(cl.result).join(',') === 'code,counted,text,device,moves,solved', () => where + ': result keys');
                c.check(cl.closed.par === cl.parAtOpen, () => where + ': par shown once closed is the par worked out at open');
            });
        }
        // after a miss at every box, still nothing
        let misses = 0;
        for (let seed = 1; seed <= MISS_VIEW_SEEDS; seed++) {
            sweep(seed).calls.forEach((cl, ci) => {
                SPEC_IDS.forEach((id) => {
                    if (cl.results[id].code === 'found') return;
                    const s = oneCall(seed, cl.deal);
                    NT.act(s, id);
                    checkOpen(NT.view(s), cl.deal, 'seed ' + seed + ' call ' + (ci + 1) + ' after ' + id);
                    misses++;
                });
            });
        }
        expect(opens).toBe(HIDE_SEEDS * 6);
        expect(closes).toBe(HIDE_SEEDS * 6);
        expect(misses).toBeGreaterThan(MISS_VIEW_SEEDS * 6 * 20);
        finish(c);

        // Nothing handed out reaches back into the shift: scribble on every
        // view, result, readout and hidden-deal copy, and the next view is
        // the one before.
        const scribble = (o) => {
            if (Array.isArray(o)) { o.forEach(scribble); o.push('scribble'); return; }
            if (o && typeof o === 'object') {
                Object.keys(o).forEach((k) => { if (o[k] && typeof o[k] === 'object') scribble(o[k]); else o[k] = 'scribble'; });
                o.scribble = true;
            }
        };
        for (let seed = 1; seed <= 3; seed++) {
            const s = NT.newShift(4, seed);
            for (let ci = 0; ci < 6; ci++) {
                const where = 'seed ' + seed + ' call ' + (ci + 1);
                const open = canon(NT.view(s));
                scribble(NT.view(s)); scribble(NT.truth(s)); scribble(NT.describe(s, '101')); scribble(NT.describe(s, null));
                scribble(NT.name(s, 'break'));
                const named = canon(NT.view(s));
                expect(JSON.parse(named).last.code, where).toBe('no-names');
                expect(Object.assign(JSON.parse(named), { last: null }), where + ': a scribbled open view, deal or readout').toEqual(JSON.parse(open));
                const deal = NT.truth(s);
                const miss = SPEC_IDS.find((id) => id !== idOf(deal.lNode) && id !== idOf(deal.fNode));
                const r1 = NT.act(s, miss);
                const afterMiss = canon(NT.view(s));
                scribble(r1); scribble(NT.view(s));
                expect(canon(NT.view(s)), where + ': a scribbled miss').toBe(afterMiss);
                const r2 = NT.act(s, idOf(deal.lNode));
                const closed = canon(NT.view(s));
                scribble(r2); scribble(NT.view(s)); scribble(NT.truth(s));
                expect(canon(NT.view(s)), where + ': a scribbled find or reveal').toBe(closed);
                const r3 = NT.nextCall(s);
                const next = canon(NT.view(s));
                scribble(r3);
                expect(canon(NT.view(s)), where + ': a scribbled Next').toBe(next);
            }
        }
        expect(isDeepFrozen(NT.PLAN)).toBe(true);
        expect(isDeepFrozen(NT.LEVELS[3])).toBe(true);
    });

    // ── 4 ──────────────────────────────────────────────────────────────
    test('4: every line true, clause by clause, against the hidden wire', () => {
        test.setTimeout(60_000);
        const c = checker();
        const kinds = {};
        let lines = 0; let endLines = 0; let endShown = 0; let blanks = 0; let hiddenRooms = 0; let finds = 0; let calls = 0;
        for (let seed = 1; seed <= LINE_SEEDS; seed++) {
            const sw = sweep(seed);
            sw.calls.forEach((cl, ci) => {
                const T = truthOf(cl.deal);
                const status = {};
                cl.view.devices.forEach((d) => { status[d.id] = d.status; });
                const last = T.W[T.W.length - 1];
                if (!(T.ip[last] && T.ip[last].hidden)) endShown++;
                hiddenRooms += Object.keys(T.ip).filter((id) => T.ip[id].hidden).length;
                calls++;
                SPEC_IDS.forEach((id) => {
                    const r = cl.results[id];
                    const R = checkLine(T, id, r.text, status[id]);
                    lines++;
                    kinds[R.kind] = (kinds[R.kind] || 0) + 1;
                    R.bad.forEach((b) => c.check(false, 'seed ' + seed + ' call ' + (ci + 1) + ' at ' + id + ': ' + b + ' :: ' + r.text));
                    c.check((r.code === 'found') === /^found/.test(R.kind), () => 'code and words disagree at seed ' + seed + ' ' + id);
                    if (/none goes on/.test(r.text)) {
                        endLines++;
                        c.check(id === last, () => 'an end-of-trunk line away from the trunk\'s last box: seed ' + seed + ' call ' + (ci + 1) + ' at ' + id);
                    }
                    if (r.code === 'nothing') {
                        blanks++;
                        c.check(!!T.ip[id] && T.ip[id].hidden, () => 'a blank stop away from a well-hidden replaced room: seed ' + seed + ' ' + id);
                    }
                    if (r.code === 'found') finds++;
                });
                // A stop on the closed call says where the break is.
                const s = oneCall(seed, cl.deal);
                NT.act(s, T.L);
                const where = T.at !== null ? 'at the splice above ' + T.at : 'between ' + nameOf(T, T.L) + ' and ' + nameOf(T, T.F);
                const done = NT.act(s, SPEC_IDS.find((id) => id !== T.L));
                c.check(done.code === 'done' && done.text === 'This call is closed. The break is ' + where + '.', () => 'the closed-call line at seed ' + seed + ': ' + done.text);
            });
        }
        expect(lines).toBe(LINE_SEEDS * 6 * 23);
        // The end-of-trunk line comes at the trunk's last box wherever it
        // shows, and nowhere else; a blank stop at every well-hidden
        // replaced room, and nowhere else.
        expect(endLines, 'one end-of-trunk line per call whose last place shows').toBe(endShown);
        expect(blanks).toBe(hiddenRooms);
        // A cable's break is found from its two ends, a splice's from its own room.
        expect(finds).toBeGreaterThan(calls);
        expect(finds).toBeLessThan(2 * calls);
        for (const k of ['live, box', 'live, replaced room in view', 'dead, box', 'dead, replaced room in view', 'end, box', 'end, replaced room', 'nothing',
            'found, splice in view came apart', 'found, live end', 'found, dead end', 'found, live end, past hidden splice(s)', 'found, dead end, past hidden splice(s)',
            'found, live end (replaced room)', 'found, dead end (replaced room)']) {
            expect(kinds[k] || 0, 'lines of kind "' + k + '"').toBeGreaterThan(0);
        }
        finish(c);

        // The reading copies print what the real call prints: call 1 of the
        // real shift (its par worked out at open), a stop at every box, each
        // on its own copy, against the sweep's line; a find differs only by
        // its score.
        const s = checker();
        for (let seed = 1; seed <= 20; seed++) {
            const sw = sweep(seed);
            SPEC_IDS.forEach((id) => {
                const real = NT.act(plain(sw.shift), id);
                const copy = sw.calls[0].results[id];
                if (real.code === 'found') s.check(real.text.startsWith(copy.text.replace(/ One stop\.$/, ' ')), () => 'seed ' + seed + ' ' + id);
                else s.check(real.text === copy.text && real.code === copy.code, () => 'seed ' + seed + ' ' + id);
            });
        }
        finish(s, 20 * 23);
    });

    // ── 5 ──────────────────────────────────────────────────────────────
    // Each of the fifteen numeric odds the rules panel states, measured
    // against the dealt wire over seeds 1 to ODDS_SEEDS (the panel's "as
    // likely as any other" statements are not measured). A count of x
    // successes in n trials is held to within four standard deviations of
    // the binomial (or, where the chance differs call by call, of the sum of
    // Bernoullis): |x - sum p| <= 4 * sqrt(sum p(1 - p)). The seeds are
    // fixed, so nothing here can flake. At this width the test fails each
    // of the three changed constants named below; a smaller change could
    // pass. Over the 2,400 calls four standard deviations are 3.6 points
    // on the heaters' side share (2,400 trials; two in three moved to three
    // in five shifts it 5.4), 4.3 points on the splice share (1,945
    // calls with a splice that can come apart; a third to a quarter: 8)
    // and 7.4 on the owner's three in four (554 calls where he names a
    // side; to two in three: 8). The never-events are counted over the
    // same calls, and each must be an exact zero.
    test('5: the stated odds hold on the dealt wire, and the never-events never happen', () => {
        test.setTimeout(90_000);
        const tally = {};
        const odd = (name, p, success) => {
            const t = tally[name] || (tally[name] = { n: 0, x: 0, ex: 0, v: 0, p: 0 });
            t.n += 1; if (success) t.x += 1; t.ex += p; t.v += p * (1 - p);
        };
        const never = {};
        const NEVER = [
            'a well-hidden splice came apart, or a stop where it is well hidden found the break',
            'a call where no stop finds the break',
            'the owner named a side where no room, or the heater in its hall, is offline',
            'the owner said another trade had the ceiling open where no such side is right, or none is wrong',
            'fewer than three on the trunk stay online, or fewer than three go offline',
            'a break between two hall heaters or two air handlers',
            'a later job re-fed the first crew\'s first room or last',
            'a replaced room with a MAC, or one that does not stay online',
            'a controller past the break on the trunk online, or one before it offline',
            'the owner, or a tech who has been here, did not say one thing',
            'a sentence without "I think" that is not true',
            'the three hall heaters not one after another (the heater run), or the four air handlers not (the bank)',
            'a depot whose first four on the wire are not the four air handlers',
            'a depot where the box after the bank is not a room',
            'the rooms not in the first crew\'s ring order, one way round, with a re-fed stretch after all the other rooms',
            'the rooms not MAC 5 to 20 in order round the ring, outside one stretch of four or five',
            'a room on the trunk whose MAC is not 5 to 20',
            'the heaters not MAC 21 to 23, or the air handlers not 1 to 4, in order along the wire',
            'an air handler whose MAC is not 1 to 4',
            'an air handler offline',
            'a depot without one, two or three rooms with an IP controller',
            'a splice that shows came apart where that leaves fewer than three on the trunk online, or offline',
            'a person saying a sentence nobody says',
        ];
        // Sentences nobody says: each would claim what the rules state of
        // every depot, or what no depot can be.
        const NEVER_SAID = [
            'From the panel the trunk goes up to the mezzanine first.',
            'From the panel the trunk goes to the hall heaters first.',
            'The air handlers were the last thing on that trunk.',
            'I remember the trunk coming off the mezzanine and down into the hall heaters.',
            'From the mezzanine the trunk goes to the hall heaters first.',
        ];
        NEVER.forEach((k) => { never[k] = 0; });
        const bump = (k, cond) => { if (!(k in never)) throw new Error('unlisted never-event ' + k); if (cond) never[k] += 1; };

        let calls = 0;
        for (let seed = 1; seed <= ODDS_SEEDS; seed++) {
            sweep(seed).calls.forEach((cl) => {
                calls++;
                const deal = cl.deal; const v = cl.view; const res = cl.results;
                const W = deal.W.map(idOf);
                const ip = {}; Object.keys(deal.ip).forEach((p) => { ip[idOf(Number(p))] = deal.ip[p]; });
                const dev = {}; v.devices.forEach((d) => { dev[d.id] = d; });
                const trunk = W.filter((id) => !ip[id]);
                const finders = SPEC_IDS.filter((id) => res[id].code === 'found');

                // ¶3 and ¶4: the bank first, a room after it, the runs, the last room before the heaters
                const hIdx = W.map((id, i) => (isHeaterId(id) ? i : -1)).filter((i) => i >= 0);
                const aIdx = W.map((id, i) => (isAHId(id) ? i : -1)).filter((i) => i >= 0);
                bump('the three hall heaters not one after another (the heater run), or the four air handlers not (the bank)', hIdx[2] - hIdx[0] !== 2 || aIdx[3] - aIdx[0] !== 3);
                bump('a depot whose first four on the wire are not the four air handlers', !W.slice(0, 4).every(isAHId));
                const afterBank = W[aIdx[3] + 1];                   // the box the trunk comes down to from the mezzanine
                bump('a depot where the box after the bank is not a room', !isRoomId(afterBank));
                // Otherwise the heater run comes after any of the sixteen rooms, and the places that fit
                // the side rule are those after a room on the first heater's side.
                const sideFirst = HEATER_HALL[W[hIdx[0]]];
                const fit = W.filter((id) => isRoomId(id) && ROOM[id].side === sideFirst).length;
                let j = hIdx[0] - 1; while (j >= 0 && !isRoomId(W[j])) j--;
                odd('two times in three the last room before the heaters is on the side of the first heater reached; otherwise the heater run comes after any room, one on that side included', 2 / 3 + 1 / 3 * fit / 16,
                    j >= 0 && ROOM[W[j]].side === sideFirst);

                // ¶3 and ¶6: the first crew's walk, and a later job
                const rooms = W.filter(isRoomId).map((id) => Number(id) - 101);
                bump('the rooms not in the first crew\'s ring order, one way round, with a re-fed stretch after all the other rooms', rooms.join() !== specRoomOrder(deal.k, deal.d, deal.later).join());
                odd('in half the depots a later job re-fed a stretch of three, four or five rooms', 1 / 2, deal.later !== null);
                if (deal.later) {
                    const moved = ringWalk(deal.k, deal.d).slice(deal.later.s, deal.later.s + deal.later.len);
                    bump('a later job re-fed the first crew\'s first room or last', moved.indexOf(deal.k) !== -1 || moved.indexOf(ringWalk(deal.k, deal.d)[15]) !== -1);
                }

                // ¶5: the numbers, read off the list
                let best = null;
                for (let e = 0; e < 16; e++) for (const nd of [1, -1]) {
                    let hits = 0;
                    for (let p = 0; p < 16; p++) if (!dev[idOf(p)].ip && dev[idOf(p)].mac === seamMac(p, e, nd)) hits++;
                    if (!best || hits > best.hits) best = { e, nd, hits };
                }
                const offFit = [];
                for (let p = 0; p < 16; p++) if (!dev[idOf(p)].ip && dev[idOf(p)].mac !== seamMac(p, best.e, best.nd)) offFit.push(p);
                let oneStretch = offFit.length === 0;
                if (!oneStretch && offFit.length >= 2) {
                    for (let st = 0; st < 16 && !oneStretch; st++) {
                        const win = [0, 1, 2, 3, 4].map((q) => (st + q) % 16);
                        if (offFit.every((p) => win.indexOf(p) !== -1)) {
                            const have = offFit.map((p) => dev[idOf(p)].mac).sort((a, b) => a - b).join();
                            const want = offFit.map((p) => seamMac(p, best.e, best.nd)).sort((a, b) => a - b).join();
                            oneStretch = have === want;
                        }
                    }
                }
                bump('the rooms not MAC 5 to 20 in order round the ring, outside one stretch of four or five', !oneStretch || (offFit.length > 0) !== (deal.noRhyme !== null));
                bump('a room on the trunk whose MAC is not 5 to 20', trunk.filter(isRoomId).some((id) => !(dev[id].mac >= 5 && dev[id].mac <= 20)));
                const k = rooms[0];
                const kMac = seamMac(k, best.e, best.nd);
                odd('half the time the rooms\' numbering starts at the trunk\'s first room; otherwise at any room', 1 / 2 + 1 / 2 * 1 / 16,
                    best.nd === deal.d ? kMac === 5 : kMac === 20);
                odd('three times in four the rooms\' numbers rise the way the wire runs', 3 / 4, best.nd === deal.d);
                const hMacs = W.filter(isHeaterId).map((id) => dev[id].mac).join();
                const aMacs = W.filter(isAHId).map((id) => dev[id].mac).join();
                bump('the heaters not MAC 21 to 23, or the air handlers not 1 to 4, in order along the wire',
                    ['21,22,23', '23,22,21'].indexOf(hMacs) === -1 || ['1,2,3,4', '4,3,2,1'].indexOf(aMacs) === -1);
                bump('an air handler whose MAC is not 1 to 4', AHS.some((id) => !(dev[id].mac >= 1 && dev[id].mac <= 4)));
                odd('the heaters are MAC 21 to 23, rising along the wire three times in four', 3 / 4, hMacs === '21,22,23');
                odd('the air handlers are MAC 1 to 4, rising along the wire three times in four', 3 / 4, aMacs === '1,2,3,4');
                let keep = 0;
                for (let len = 4; len <= 5; len++) for (let st = 0; st < 16; st++) {
                    let left = 0; for (let q = 0; q < len; q++) if (!dev[idOf((st + q) % 16)].ip) left++;
                    if (left >= 3) keep++;
                }
                odd('in one depot in four a stretch of four or five rooms has its own numbers out of order, if at least three of them still have a MAC', 1 / 4 * keep / 32, offFit.length > 0);

                // ¶7: replaced rooms
                const ipIds = Object.keys(ip);
                bump('a depot without one, two or three rooms with an IP controller', ipIds.length < 1 || ipIds.length > 3 || v.devices.filter((d) => d.ip).length !== ipIds.length);
                odd('three depots in ten have one room with an IP controller', 0.3, ipIds.length === 1);
                odd('four depots in ten have two rooms with an IP controller', 0.4, ipIds.length === 2);
                odd('three depots in ten have three rooms with an IP controller', 0.3, ipIds.length === 3);
                ipIds.forEach((id) => {
                    bump('a replaced room with a MAC, or one that does not stay online', dev[id].status !== 'online' || dev[id].mac !== null);
                    odd('three times in four a stop at a room with an IP controller shows the splice or the end', 3 / 4, res[id].code !== 'nothing');
                });

                // ¶8: the break's limits, from the statuses on the screen
                const st = trunk.map((id) => dev[id].status);
                const nOn = st.filter((x) => x === 'online').length;
                bump('a controller past the break on the trunk online, or one before it offline', st.join(',') !== st.slice().sort((a, b) => (a === b ? 0 : (a === 'online' ? -1 : 1))).join(','));
                bump('fewer than three on the trunk stay online, or fewer than three go offline', nOn < 3 || st.length - nOn < 3);
                bump('a call where no stop finds the break', finders.length === 0);
                bump('a break between two hall heaters or two air handlers', finders.length === 2 && (finders.every(isHeaterId) || finders.every(isAHId)));
                bump('an air handler offline', AHS.some((id) => dev[id].status !== 'online'));

                // ¶9: a splice that shows takes the break on one call in three where one can
                bump('a well-hidden splice came apart, or a stop where it is well hidden found the break', finders.some((id) => ip[id] && ip[id].hidden) || (deal.at !== null && deal.ip[deal.at].hidden));
                const canTake = ipIds.filter((id) => res[id].code !== 'nothing').filter((id) => {
                    const before = W.slice(0, W.indexOf(id)).filter((x) => !ip[x]).length;
                    return before >= 3 && trunk.length - before >= 3;
                });
                const apart = finders.length === 1 && !!ip[finders[0]];
                bump('a splice that shows came apart where that leaves fewer than three on the trunk online, or offline', apart && canTake.indexOf(finders[0]) === -1);
                if (canTake.length) odd('on one call in three with a splice that shows and can come apart, one has come apart', 1 / 3, apart);

                // ¶11 and ¶12: what is said
                bump('the owner, or a tech who has been here, did not say one thing', v.says.length !== 1);
                bump('a person saying a sentence nobody says', v.says.some((q) => NEVER_SAID.indexOf(q.text) !== -1));
                const offSides = ['N', 'E', 'S', 'W'].filter((sd) => v.devices.some((d) => d.status === 'offline' && !isAHId(d.id) && sideOfId(d.id) === sd));
                const findSides = finders.map(sideOfId).filter((sd) => sd !== 'M');
                const rightOff = offSides.filter((sd) => findSides.indexOf(sd) !== -1);
                const wrongOff = offSides.filter((sd) => findSides.indexOf(sd) === -1);
                const both = rightOff.length > 0 && wrongOff.length > 0;
                let trade = null;
                v.says.forEach((q) => {
                    let m;
                    const t = q.text;
                    // The side of the first room after the bank, said with "I think" (a depot where that box is
                    // not a room is a never-event above, and is not measured here).
                    if ((m = /^I think the trunk comes off the mezzanine and down to the (north|east|south|west) side, but do not hold me to it\.$/.exec(t))) {
                        if (isRoomId(afterBank)) odd('when they say "I think", they are right nine times in ten', 0.9, SIDEOF[m[1]] === ROOM[afterBank].side);
                        return;
                    }
                    if ((m = /^Another trade had the ceiling open along the (north|east|south|west) side not long ago\.$/.exec(t))) { trade = SIDEOF[m[1]]; return; }
                    let ok;
                    if (t === 'An outfit came back a few years in and re-fed some of the rooms. I could not tell you which ones.') ok = deal.later !== null;
                    else if (t === 'Other than replacing what failed, no outfit has come back and re-fed any of the rooms.') ok = deal.later === null;
                    else if ((m = /^I remember the trunk coming off the mezzanine and down to the (north|east|south|west) side\.$/.exec(t))) ok = isRoomId(afterBank) && ROOM[afterBank].side === SIDEOF[m[1]];
                    else ok = false;
                    bump('a sentence without "I think" that is not true', !ok);
                });
                if (both) odd('where at least one such side is right and another is wrong, the owner says another trade had the ceiling open along one side on one call in four', 1 / 4, trade !== null);
                if (trade !== null) {
                    bump('the owner named a side where no room, or the heater in its hall, is offline', offSides.indexOf(trade) === -1);
                    bump('the owner said another trade had the ceiling open where no such side is right, or none is wrong', !both);
                    odd('three times in four the side the owner names is right', 3 / 4, rightOff.indexOf(trade) !== -1);
                }
            });
        }
        expect(calls).toBe(ODDS_SEEDS * 6);
        expect(never).toEqual(NEVER.reduce((o, k) => { o[k] = 0; return o; }, {}));
        const report = Object.keys(tally).map((name) => {
            const t = tally[name];
            const sd = Math.sqrt(t.v);
            return { name, n: t.n, seen: t.x, expected: Math.round(t.ex * 10) / 10, sd: Math.round(sd * 10) / 10, ok: Math.abs(t.x - t.ex) <= 4 * sd };
        });
        expect(report.length, 'every numeric odd the rules state measured (fifteen)').toBe(15);
        report.forEach((r) => expect(r.n, r.name + ': trials').toBeGreaterThan(400));
        expect(report.filter((r) => !r.ok)).toEqual([]);
    });

    // ── 6 ──────────────────────────────────────────────────────────────
    test('6: the score lines give the stops made and what a careful trace takes', () => {
        test.setTimeout(60_000);
        const RE = /(One stop\.|(\d+) stops\.)(?: A careful trace takes (the same|\d+) here\.)?( Sketch the likeliest wire, stop where it puts the break, and redraw it after each line\.)?(?: Shift done: 6 calls in (\d+) stops\. A careful trace of these six takes (\d+)\.)?$/;
        const BANNED = /this screen|pointed|somewhere else|put the break|likeliest wire on/;
        const c = checker();
        const shapes = {};
        // Each way gives, call by call: the stops made (m), the find's result
        // (r), the par the closed view shows, and what Next said after it.
        // 'in one stop' is the shared one-stop play and 'as PERSON plays' the
        // shared play along PERSON's stops; the two wasteful ways are played
        // here, their wasted stops at boxes on the wire that cannot find.
        function wasteful(seed, pars, how) {
            const shift = NT.newShift(4, seed);
            const out = [];
            for (let ci = 0; ci < 6; ci++) {
                const deal = NT.truth(shift);
                const waste = deal.W.filter((n) => n !== deal.lNode && n !== deal.fNode).map(idOf);
                const k = how === 'two wasted stops first' ? 2 : Math.max(0, pars[ci] - 2);
                for (let q = 0; q < k; q++) c.check(NT.act(shift, waste[q]).code !== 'found', 'a wasted stop found');
                const r = NT.act(shift, idOf(deal.lNode));
                out.push({ m: k + 1, r, par: NT.view(shift).par, next: NT.nextCall(shift) });
            }
            return out;
        }
        const WAYS = ['in one stop', 'as PERSON plays', 'one fewer than par where par is 2 or more', 'two wasted stops first'];
        for (let seed = 1; seed <= SCORE_SEEDS; seed++) {
            const pars = PERSON_PATHS[seed].map((p) => p.length);
            WAYS.forEach((how) => {
                let rec;
                if (how === 'in one stop') rec = liveEnd(seed).calls.map((cl) => ({ m: 1, r: cl.result, par: cl.closed.par, next: cl.next }));
                else if (how === 'as PERSON plays') {
                    rec = personPlay(seed).calls.map((cl) => {
                        const last = cl.results[cl.results.length - 1];
                        return { m: cl.results.length, r: last.r, par: last.v.par, next: cl.next };
                    });
                } else rec = wasteful(seed, pars, how);
                let total = 0;
                for (let ci = 0; ci < 6; ci++) {
                    const { m, r, par, next } = rec[ci];
                    total += m;
                    const where = 'seed ' + seed + ' call ' + (ci + 1) + ' (' + how + ')';
                    c.check(r.code === 'found', () => where + ': not found');
                    c.check(par === pars[ci], () => where + ': view.par');
                    const hit = RE.exec(r.text);
                    if (!c.check(!!hit, () => where + ': a score line in no known shape: ' + r.text)) continue;
                    const tail = r.text.slice(r.text.search(/(One stop\.|\d+ stops\.)/));
                    const said = hit[1] === 'One stop.' ? 1 : Number(hit[2]);
                    c.check(said === m, () => where + ': the stop count is not the stops made');
                    c.check((said === 1) === (hit[1] === 'One stop.'), () => where + ': "1 stops."');
                    c.check(hit[3] !== undefined, () => where + ': no careful-trace figure');
                    if (hit[3] === 'the same') c.check(m === pars[ci], () => where + ': "takes the same here" when it does not');
                    else c.check(Number(hit[3]) === pars[ci] && m !== pars[ci], () => where + ': the careful-trace figure is not what PERSON takes');
                    c.check(!!hit[4] === (m > pars[ci]), () => where + ': the advice sentence, and only when the player took more');
                    c.check(!BANNED.test(tail), () => where + ': a claim about what a sketch or the screen showed');
                    if (ci === 5) {
                        c.check(hit[5] !== undefined && Number(hit[5]) === total, () => where + ': the shift\'s stops');
                        c.check(hit[6] !== undefined && Number(hit[6]) === pars.reduce((a, b) => a + b, 0), () => where + ': the shift\'s careful trace');
                        c.check(next.code === 'shift-done' && next.text === 'Shift done: 6 calls in ' + total + ' stops. A careful trace of these six takes ' + pars.reduce((a, b) => a + b, 0) + '.', () => where + ': the shift-done line');
                    } else {
                        c.check(hit[5] === undefined, () => where + ': a shift line before the sixth call');
                        c.check(next.code === 'next', () => where + ': Next');
                    }
                    const shape = (hit[1] === 'One stop.' ? 'One stop.' : 'N stops.') + ' A careful trace takes ' + (hit[3] === 'the same' ? 'the same' : 'P') + ' here.' + (hit[4] ? ' (advice)' : '');
                    shapes[shape] = (shapes[shape] || 0) + 1;
                }
            });
        }
        finish(c);
        expect(Object.keys(shapes).sort(), 'every shape of score line came up').toEqual([
            'N stops. A careful trace takes P here.', 'N stops. A careful trace takes P here. (advice)', 'N stops. A careful trace takes the same here.',
            'One stop. A careful trace takes P here.', 'One stop. A careful trace takes the same here.',
        ]);
    });

    // ── 7 ──────────────────────────────────────────────────────────────
    test('7: par is reachable, worked out at open, and honest', () => {
        test.setTimeout(60_000);
        const c = checker();
        // Along PERSON's own stops a call is found on the last of them, no
        // box twice, in exactly par stops, and the line says so.
        Object.keys(PERSON_PATHS).map(Number).forEach((seed) => {
            const run = personPlay(seed);
            PERSON_PATHS[seed].forEach((stops, ci) => {
                const where = 'seed ' + seed + ' call ' + (ci + 1);
                const rs = run.calls[ci].results;
                c.check(new Set(stops).size === stops.length, () => where + ': a box twice');
                rs.forEach((x, k) => c.check(x.r.counted === true && (x.r.code === 'found') === (k === stops.length - 1), () => where + ': stop ' + (k + 1) + ' ' + x.r.code));
                const last = rs[rs.length - 1];
                c.check(/ A careful trace takes the same here\./.test(last.r.text), () => where + ': ' + last.r.text);
                c.check(last.v.par === stops.length && last.r.moves === stops.length, () => where + ': par is not the path\'s length');
                // What the engine's header tells a page: a closed call's stops
                // are its note's log length plus one (the find).
                c.check(canon(run.calls[ci].open.notes.map((n) => n.log.length + 1)) === canon(PERSON_PATHS[seed].slice(0, ci).map((p) => p.length)),
                    () => where + ': the notes do not count the earlier calls\' stops');
            });
        });
        // A call opens with its par worked out (newShift for call 1, nextCall
        // for the rest), hidden from the view until the call is closed; and
        // found in one stop a call, every par is between 1 and 23 and the
        // shift line adds them up.
        for (let seed = 1; seed <= HIDE_SEEDS; seed++) {
            const run = liveEnd(seed);
            let sum = 0;
            run.calls.forEach((cl, ci) => {
                const where = 'seed ' + seed + ' call ' + (ci + 1);
                c.check(Number.isInteger(cl.parAtOpen) && cl.parAtOpen >= 1 && cl.parAtOpen <= 23, () => where + ': par at open ' + cl.parAtOpen);
                c.check(cl.open.par === null && cl.closed.par === cl.parAtOpen, () => where + ': par shown before the call closed, or not after');
                const fig = /A careful trace takes (the same|\d+) here\./.exec(cl.result.text);
                c.check(!!fig && (fig[1] === 'the same' ? 1 : Number(fig[1])) === cl.parAtOpen, () => where + ': ' + cl.result.text);
                sum += cl.parAtOpen;
            });
            const line = 'Shift done: 6 calls in 6 stops. A careful trace of these six takes ' + sum + '.';
            c.check(run.calls[5].result.text.endsWith(' ' + line) && run.again.text === line && run.calls[5].next.text === line, () => 'seed ' + seed + ': the shift line');
        }
        finish(c);
        // PERSON reads only a view's boxes, what is said and the log, and
        // picks among the boxes not yet stopped at. A repeat leaves all three
        // as they were, so a reading copy that ever repeated would repeat
        // forever and the engine would throw ("par did not close") instead
        // of opening the call: every call that opened above is proof it
        // never stopped twice.
        const s = NT.newShift(4, 9);
        NT.act(s, '101'); NT.nextCall(s);
        NT.act(s, '114');
        const v1 = plain(NT.view(s));
        const r = NT.act(s, '114');
        expect(r.code).toBe('repeat');
        expect(r.counted).toBe(false);
        expect(r.moves).toBe(1);
        const v2 = plain(NT.view(s));
        expect([v2.devices, v2.says, v2.log]).toEqual([v1.devices, v1.says, v1.log]);
    });

    // ── 8 ──────────────────────────────────────────────────────────────
    test('8: the yardstick: a careful trace\'s totals at seeds 1 to 60', () => {
        test.setTimeout(60_000);
        const totals = [];
        for (let seed = 1; seed <= 60; seed++) {
            const m = / A careful trace of these six takes (\d+)\.$/.exec(liveEnd(seed).calls[5].result.text);
            totals.push(m ? Number(m[1]) : null);
        }
        expect(totals).toEqual(PERSON_TOTALS);
        expect(totals.reduce((a, b) => a + b, 0)).toBe(PERSON_TOTAL);
    });

    // ── 9 ──────────────────────────────────────────────────────────────
    test('9: describe, name, nextShift and the opening seed on Level 4', () => {
        const s = NT.newShift(4, 9);
        // describe: the old readout's shape and words, for a depot box.
        expect(plain(NT.describe(s, null))).toEqual({ id: null, act: { label: 'Pick a controller', enabled: false } });
        expect(plain(NT.describe(s, 'UH-1'))).toEqual({ id: 'UH-1', level: null, strong: 'Hall heater UH-1', rest: ' · MAC 21 · ', status: 'offline',
            act: { label: 'Stop at UH-1', enabled: true } });
        expect(plain(NT.describe(s, '115'))).toEqual({ id: '115', level: null, strong: 'Room 115', rest: ' · IP 10.0.4.15 · ', status: 'online',
            act: { label: 'Stop at 115', enabled: true } });
        expect(() => NT.describe(s, 'ROUTER')).toThrow('NetworkTrace: no device ROUTER at this depot');
        expect(() => NT.act(s, 'PANEL')).toThrow('NetworkTrace: no device PANEL at this depot');
        // An id that is not a string throws as an unknown one does, even one
        // that stringifies to a box's id, and leaves the shift as it was.
        for (const id of [101, ['101'], {}, true]) {
            const before = JSON.stringify(s);
            expect(() => NT.act(s, id), 'act ' + String(id)).toThrow('NetworkTrace: no device ' + String(id) + ' at this depot');
            expect(() => NT.describe(s, id), 'describe ' + String(id)).toThrow('NetworkTrace: no device ' + String(id) + ' at this depot');
            expect(JSON.stringify(s), 'the shift after ' + String(id)).toBe(before);
        }
        // An id that String() itself cannot turn into words (it has no
        // primitive form) throws the engine's own Error too, not a bare
        // TypeError, from act, describe and name, and leaves the shift as it
        // was.
        const unworded = [['Object.create(null)', Object.create(null)],
            ['toString and valueOf return objects', { toString() { return {}; }, valueOf() { return {}; } }]];
        for (const [what, id] of unworded) {
            const before = JSON.stringify(s);
            expect(() => NT.act(s, id), 'act ' + what).toThrow(/^NetworkTrace: no device /);
            expect(() => NT.describe(s, id), 'describe ' + what).toThrow(/^NetworkTrace: no device /);
            expect(() => NT.name(s, id), 'name ' + what).toThrow(/^NetworkTrace: no name /);
            expect(JSON.stringify(s), 'the shift after ' + what).toBe(before);
        }
        // name: as on Level 1, which has no names either, but in Level 4's
        // own sentence (a break here can be a splice come apart, not only a
        // cable); free; the closed call's line once closed.
        const level1 = NI.name(NI.newShift(1, NI.OPENING[1]), 'break');
        const r = NT.name(s, 'break');
        expect(plain(r)).toEqual({ code: 'no-names', counted: false, text: 'This level has one kind of problem, a break in the trunk. Go and find it.', reason: '' });
        expect(level1.code).toBe('no-names');
        expect(level1.text, 'Level 1 keeps its own sentence').toBe('This level has one kind of problem, a break in a cable. Go and find it.');
        expect(NT.view(s).moves.total).toBe(0);
        expect(plain(NT.view(s).last)).toEqual(plain(r));
        expect(() => NT.name(s, 'nonsense')).toThrow('NetworkTrace: no name nonsense in this game');
        NT.act(s, '101');
        expect(plain(NT.name(s, 'alone'))).toEqual({ code: 'done', counted: false, text: 'This call is closed. The break is between 101 and 102.', reason: '' });
        expect(plain(NT.describe(s, null)).act).toEqual({ label: 'This call is closed', enabled: false });
        expect(plain(NT.describe(s, '101')).act).toEqual({ label: 'This call is closed', enabled: false });
        // nextShift: never the first screen just played; null or another kind of prev is no prev.
        const first = NT.newShift(4, 5);
        const again = NT.nextShift(4, 5, first);
        expect(again.seed).not.toBe(5);
        expect(canon(NT.view(again).devices)).not.toBe(canon(NT.view(first).devices));
        expect(canon(NT.nextShift(4, 5, null))).toBe(canon(first));
        expect(canon(NT.nextShift(4, 5, NI.newShift(1, 9)))).toBe(canon(first));
        expect(again.calls[0].par, 'nextShift works out call 1\'s par too').toBe(NT.newShift(4, again.seed).calls[0].par);
        // The opening seed shows the level: along a careful trace's own stops
        // there is a miss on each side of a break, a stop that shows nothing,
        // a find past a well-hidden splice and a splice in view come apart,
        // and no call over four stops.
        const run = personPlay(NT.OPENING[4]);
        const codes = []; const texts = [];
        run.calls.forEach((cl) => cl.results.forEach((x) => { codes.push(x.r.code); texts.push(x.r.text); }));
        expect(codes).toContain('live');
        expect(codes).toContain('dead');
        expect(codes).toContain('nothing');
        expect(texts.some((t) => /where the splices? (is|are) well hidden/.test(t))).toBe(true);
        expect(texts.some((t) => /the splice has come apart/.test(t))).toBe(true);
        expect(Math.max(...PERSON_PATHS[NT.OPENING[4]].map((p) => p.length))).toBeLessThanOrEqual(4);
        // The plan the page draws.
        expect(NT.PLAN.boxes.map((b) => b.id)).toEqual(SPEC_IDS);
        NT.PLAN.boxes.forEach((b) => {
            const want = isRoomId(b.id) ? { kind: 'room', side: ROOM[b.id].side, x: ROOM[b.id].x, y: ROOM[b.id].y, label: 'Room ' + b.id }
                : isHeaterId(b.id) ? { kind: 'heater', side: HEATER_HALL[b.id], label: 'Hall heater ' + b.id }
                    : { kind: 'bank', side: 'M', label: 'Air handler ' + b.id };
            Object.keys(want).forEach((k) => expect(b[k], b.id + ' ' + k).toBe(want[k]));
            expect(b.short).toBe(b.id);
        });
        expect(plain(NT.PLAN.ring)).toEqual(SPEC_IDS.slice(0, 16));
        expect(plain(NT.PLAN.heaterHall)).toEqual(HEATER_HALL);
        expect(plain(NT.PLAN.mezzanine)).toEqual(AHS);
        expect(NT.PLAN.boxes.filter((b) => isAHId(b.id)).map((b) => b.x)).toEqual([...NT.PLAN.boxes.filter((b) => isAHId(b.id)).map((b) => b.x)].sort((a, b) => a - b));
        expect(plain(NT.PLAN.panel)).toEqual({ id: 'PANEL', x: 3.5, y: 3.2, label: 'the panel in the bay' });
        expect(plain(NT.PLAN.sides)).toEqual({ N: 'north', E: 'east', S: 'south', W: 'west' });
    });

    // ── 10 ─────────────────────────────────────────────────────────────
    test('10: a Level 4 shift of the wrong shape, and one broken inside', () => {
        // The Level 4 path checks a shift's shape (an integer index from 0
        // to 5 and six calls) and names the fault; nextShift reads a prev of
        // the wrong shape as no prev.
        expect(() => NT.view({ level: 4 })).toThrow('NetworkTrace: not a shift');
        expect(() => NT.act({ level: 4, index: 9, calls: [] }, '101')).toThrow('NetworkTrace: not a shift');
        expect(canon(NT.nextShift(4, 1, { level: 4 }))).toBe(canon(NT.newShift(4, 1)));
        // A shift that passes the check but is broken inside is outside the
        // contract, and when act throws on it the shift is as it was. Here
        // call 1 has lost its deal.
        const broken = NT.newShift(4, 1);
        delete broken.calls[0].deal;
        const before = JSON.stringify(broken);
        expect(() => NT.act(broken, '101')).toThrow();
        expect(JSON.stringify(broken), 'the shift after act threw').toBe(before);
    });
});
