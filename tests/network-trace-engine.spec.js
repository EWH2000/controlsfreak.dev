// Engine-direct tests for /scripts/network-trace-engine.js — Level 4,
// "Trace it out", of the find-the-fault game on the page
// /simulators/find-a-fault.html, and the facade that hands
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
// The manifest sweeps load the page but do not play it, and every
// sentence the level prints is instructional prose. This file is where
// Level 4's rules and words are held: the words to a copy written out
// here, apart from the engine, and the rules to measurements made here
// against the hidden deal.
//
// THE SECOND VERSION. The six calls of a shift are a ladder of depots, each
// with its own row of odds, its own card and its own rules; a boss can be
// called for the price of one stop, and he either names a controller
// (calls 1, 3 and 5) or draws up to three places of the wire (2, 4 and 6);
// marks(view) says what the plan may show; the careful trace's figure (the
// par) is worked out by settle() and nowhere else while a call is open or
// as it closes. Call 5 is the level as it first shipped, draw for draw:
// test 5 holds it to a digest worked out from that engine.
//
// THE ONE DOOR. NetworkTrace.truth(shift) hands this file a copy of the
// call in play's hidden deal: the wire `W` (box indices, panel end first;
// SPEC_IDS below names them), the replaced rooms `ip` ({ ring position:
// { hidden } }), `mac`, the break's two finding places `lNode` / `fNode`
// and the splice `at` that came apart (or null), what is said with what
// it asserts, and the deal's other draws (`d`, `k`, `later`, `noRhyme`,
// ...). A shift is plain data ({ level: 4, seed, index, calls: [{ deal,
// stops, stopped, log, solved, found, last, par, boss, paid, nudged }] }),
// so the sweeps also build shifts by hand from a dealt call: oneCall()
// below holds the dealt call six times (the facade checks a Level 4
// shift's shape, six calls and an index from 0 to 5) and plays the one at
// the call's own place, since a call's number sets its rules, its boss
// and the careful trace's odds. A call whose par is -1 is a reading copy:
// nothing works out a par for it (the engine plays its own on one).
//
// THE PLAYERS. Two walk the calls here, and neither is the engine's:
//   FOLLOWER  rules 1 to 8 of the design's frozen program: the lowest MAC
//             offline first; then the newest line that still names a box
//             not stopped at, an offline one if it names any, the nearest
//             on the plan; after a call to the boss, his name, or the first
//             offline place of his drawing and back along it, or its last
//             place with a MAC. It reads lines with this file's own reader
//             (place(), below), never the engine's.
//   a random walker, from the old engine's own seeded generator.
//
// SEEDS, CHECK BY CHECK. Each test's seed range is named above it. The
// costly part of the engine is the careful trace that settle() replays (a
// few ms a call, up to about a third of a second on the worst seeds of
// call 6), so settle() is asked for on small ranges only (tests 2, 3, 5,
// and 10 to 13). On the owner's box the whole file takes about half a
// minute with two workers; tests 6, 7 and 8 are the heavy ones, several
// seconds each here and more on CI's slower machine.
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
// pinned digests in tests 2 and 5 are made with.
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
// truth() speaks in those numbers; SPEC_IDS names them, in list order.
const SPEC_IDS = [];
for (let p = 0; p < 16; p++) SPEC_IDS.push(String(101 + p));
SPEC_IDS.push('UH-1', 'UH-2', 'UH-3', 'AH-1', 'AH-2', 'AH-3', 'AH-4');
const idOf = (n) => SPEC_IDS[n];
const LIST_INDEX = {};
SPEC_IDS.forEach((id, i) => { LIST_INDEX[id] = i; });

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
// The boxes a place fits, in list order.
const fitsFor = (fromId, ph) => place(fromId, ph).rel.slice().sort((a, b) => LIST_INDEX[a] - LIST_INDEX[b]);

// A miss's line read back from its words: live, dead or nothing; which
// way the cable runs from the box (out: the wire goes on to the place;
// in: it comes in from it); the place's words; whether the trunk ends.
function readMiss(text) {
    let m;
    const state = /so the break is further along\./.test(text) ? 'live'
        : /so the break is back toward the panel\./.test(text) ? 'dead'
            : /Nothing of the trunk shows above the ceiling here/.test(text) ? 'nothing' : null;
    if ((m = / Above the ceiling the wire goes on (.+)\.$/.exec(text))) return { state, dir: 'out', place: m[1], end: false };
    if ((m = / Above the ceiling the wire comes in (.+)\.$/.exec(text))) return { state, dir: 'in', place: m[1], end: false };
    if ((m = / The cable comes in (.+)\.$/.exec(text))) return { state, dir: 'in', place: m[1], end: true };
    return { state, dir: null, place: null, end: false };
}

// The rules' ring, numbering and later job, written out here.
// The route: from a first room k, one way round (d = +1 or -1), room by room.
function ringWalk(k, d) {
    const a = [];
    for (let i = 0; i < 16; i++) a.push((((k + d * i) % 16) + 16) % 16);
    return a;
}
// A later job's stretch (starting at walk place s, len rooms) goes after
// all the other rooms, in its own order or reversed.
function specRoomOrder(k, d, later) {
    const walk = ringWalk(k, d);
    if (!later) return walk;
    const moved = walk.slice(later.s, later.s + later.len);
    if (later.rev) moved.reverse();
    return walk.slice(0, later.s).concat(walk.slice(later.s + later.len), moved);
}
// The numbers: the rooms are MAC 5 to 20 round the ring from a seam (the
// air handlers have 1 to 4). Edge e sits between ring positions e and
// e + 1. Numbering up the ring (nd = +1) gives position e + 1 MAC 5;
// numbering down it (nd = -1) gives position e MAC 5.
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
        const body = m[1];
        // the score is settle()'s, never the find's
        R.clause('a find carries no score', !/ (One stop|\d+ stops)\./.test(body) && !/careful trace/.test(body), body);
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
// The intro, and for each call its card, its rules (a bank of paragraphs,
// each written out once and listed on the calls that show it), its
// headings and its groups, word for word. These are the strings as the
// design's rulings of 2026-12-10 (section 2) left them, not its Appendix A
// where the two differ.
const R_LIST_MAC = 'The list is each depot\'s supervisor report, every controller offline now, with its MAC, its address on the trunk, then how many are online. ' +
    'The panel in the bay, where the trunk starts, is not listed.';
const R_DEPOT_SAID = 'Every depot has the same plan and its own wire. What is said here is for depots like this one only. Real sites differ.';
const R_ROUTE_CREW = 'From the panel every trunk goes up to the mezzanine first, to the four air handlers, then comes down to the rooms. ' +
    'The crew took the rooms in ring order: from any room, one way round, to the room beside it. No later job has changed that.';
const R_UNITS_LAST = 'The four air handlers are wired one after another along the mezzanine (the bank), from either end. ' +
    'The trunk also takes the three hall heaters, one after another along the hall ceiling (the heater run), wired from either end. ' +
    'The heater run comes after the last room.';
const R_NUMBERS_IN_ORDER = 'The air handlers are MAC 1 to 4. ' +
    'The rooms are MAC 5 to 20 in order round the ring, starting at the trunk\'s first room (it is MAC 5) and rising the way the wire runs. ' +
    'The heaters are MAC 21 to 23. The air handlers\' numbers and the heaters\' each rise along the wire.';
const R_BREAK = 'A break takes every controller past it on the trunk offline and none before it. ' +
    'At least three on the trunk stay online and three go offline, and no break is between two hall heaters or two air handlers. ' +
    'So the air handlers, the first four on every trunk, are always online.';
const R_STOP_PLAIN = 'A stop, one trip to one box, costs one; looking is free. ' +
    'It finds a break in the cable from that box to the next on the trunk, on either side. ' +
    'A miss says whether the trunk is live or dead there, and where the wire goes on if live or comes in from if dead. ' +
    'That is a place on the plan (a side, the hall, the mezzanine), never a box\'s name; sometimes only one box fits. ' +
    'Where the trunk ends, a miss says so.';
const R_NO_ODDS_1 = 'Where no odds are given, every choice is as likely as any other: ' +
    'the first room, which way round, from which end the heaters and the bank are wired, and which two controllers side by side on the trunk the broken cable lies between.';
const R_BOSS_NAME = 'The boss has never been here. Once a call, for one stop, he names one controller: ' +
    'a stop there reads the trunk and misses, and no such place you have not stopped at is nearer the break along the wire.';
const R_UNITS_ANY = 'The four air handlers are wired one after another along the mezzanine (the bank), from either end. ' +
    'The trunk also takes the three hall heaters, one after another along the hall ceiling (the heater run), wired from either end. ' +
    'The heater run always comes after a room: between two rooms or after the last. ' +
    'Nearly three times in four the last room before the heaters is on the side of the first heater reached. Otherwise it is any other room.';
const R_NO_ODDS_2 = 'Where no odds are given, every choice is as likely as any other: ' +
    'the first room, which way round, where the heaters sit, from which end they and the bank are wired, and which two controllers side by side on the trunk the broken cable lies between.';
const R_BOSS_WIRE = 'The boss knows this depot. For one stop he draws up to three places on the trunk as it really runs: ' +
    'on from your live stop furthest along it, and no further than a stop that read dead. ' +
    'With no live stop, the three that lead in to your dead stop nearest the panel; with neither, the first three after the air handlers. ' +
    'He never says where the break is, though the wire he draws can run past it. A call that would add nothing to your plan costs nothing.';
const R_LIST = 'The list is each depot\'s supervisor report, every controller offline now, with its address, then how many are online. ' +
    'An address is a MAC on the trunk, or an IP address where a failed controller was replaced. The panel in the bay, where the trunk starts, is not listed.';
const R_DEPOT_ODDS = 'Every depot has the same plan and its own wire. The odds here are for depots like this one only. Real sites differ: ' +
    'tidier work hides more splices and keeps its numbers in better order.';
const R_UNITS_REPLACED = 'The four air handlers are wired one after another along the mezzanine (the bank), from either end. ' +
    'The trunk also takes the three hall heaters, one after another along the hall ceiling (the heater run), wired from either end. ' +
    'The heater run always comes after a room: between two rooms (replaced rooms too) or after the last. ' +
    'Nearly three times in four the last room before the heaters is on the side of the first heater reached. Otherwise it is any other room.';
const R_NUMBERS_3 = 'The air handlers are MAC 1 to 4. ' +
    'The rooms are MAC 5 to 20 in order round the ring, starting at the trunk\'s first room and rising the way the wire runs, but a replaced room has no MAC: ' +
    'the trunk\'s first room is MAC 5 unless it was replaced. The heaters are MAC 21 to 23. ' +
    'The air handlers\' numbers and the heaters\' each rise along the wire.';
const R_REPLACED = 'Three depots in ten have one room with an IP controller, four have two, three have three. Each is off the trunk and stays online. ' +
    'Above such a room the old trunk is spliced through, or ends if nothing came after. ' +
    'Three times in four a stop there shows the splice or the end. Otherwise it is well hidden: the stop shows nothing.';
const R_SPLICES = 'A splice is a likely place for a break. A well-hidden splice is good work and never comes apart. ' +
    'A splice that shows can come apart only where that leaves at least three on the trunk online and three offline. ' +
    'On one call in three with such a splice, one has come apart: only a stop at that room finds the break.';
const R_STOP = 'A stop, one trip to one box, costs one; looking is free. ' +
    'Where the trunk shows, it finds a break in the cable from that box to the next place the trunk shows, on either side. ' +
    'A miss there says whether the trunk is live or dead, and where the wire goes on if live or comes in from if dead. ' +
    'That is a place on the plan (a side, the hall, the mezzanine), never a box\'s name; sometimes only one box fits. ' +
    'Where the trunk ends, a miss says so, unless the end is well hidden.';
const R_NO_ODDS_3 = 'Where no odds are given, every choice is as likely as any other: ' +
    'the first room, which way round, where the heaters sit, from which end they and the bank are wired, the rooms replaced, the splice that came apart, which two controllers side by side on the trunk a broken cable lies between, then which cable where splices that show divide it.';
const R_NUMBERS_4 = 'The air handlers are MAC 1 to 4. The rooms are MAC 5 to 20 in order round the ring, with two exceptions. A replaced room has no MAC. ' +
    'In one depot in four a stretch of four or five rooms has its own numbers out of order, if at least three of them still have a MAC. ' +
    'The rooms\' numbering starts at the trunk\'s first room (it is MAC 5, exceptions aside) and rises the way the wire runs. ' +
    'The heaters are MAC 21 to 23. The air handlers\' numbers and the heaters\' each rise along the wire three times in four.';
const R_NO_ODDS_4 = 'Where no odds are given, every choice is as likely as any other: ' +
    'the first room, which way round, where the heaters sit, from which end they and the bank are wired, the stretch out of order, the rooms replaced, the splice that came apart, which two controllers side by side on the trunk a broken cable lies between, then which cable where splices that show divide it.';
const R_ROUTE_FIRST_CREW = 'From the panel every trunk goes up to the mezzanine first, to the four air handlers, then comes down to the rooms. ' +
    'The first crew took the rooms in ring order: from any room, one way round, to the room beside it.';
const R_UNITS_REFED = 'The four air handlers are wired one after another along the mezzanine (the bank), from either end. ' +
    'The trunk also takes the three hall heaters, one after another along the hall ceiling (the heater run), wired from either end. ' +
    'The heater run always comes after a room: between two rooms (re-fed or replaced rooms too) or after the last. ' +
    'Nearly three times in four the last room before the heaters is on the side of the first heater reached. Otherwise it is any other room.';
const R_NUMBERS_5 = 'The air handlers are MAC 1 to 4. The rooms are MAC 5 to 20 in order round the ring, with two exceptions. A replaced room has no MAC. ' +
    'In one depot in four a stretch of four or five rooms has its own numbers out of order, if at least three of them still have a MAC. ' +
    'Over half the time the rooms\' numbering starts at the trunk\'s first room (it is MAC 5, or 20 if the numbers run against the wire, exceptions aside); ' +
    'otherwise at any other room. Three times in four the rooms\' numbers rise the way the wire runs. The heaters are MAC 21 to 23. ' +
    'The air handlers\' numbers and the heaters\' each rise along the wire three times in four.';
const R_LATER_HALF = 'In half the depots a later job re-fed a stretch of three, four or five rooms, never the first crew\'s first room or last: ' +
    'the trunk takes them after all the other rooms, from either end, numbers as they were.';
const R_PEOPLE = 'The owner, or a tech who has been here, says one thing. It is true unless they say "I think": ' +
    'then they are right nine times in ten, and when wrong they name any other side. ' +
    'A tech says which side of rooms the trunk comes down to from the mezzanine: ' +
    'one who remembers it says so outright, and one who is less sure says "I think".';
const R_TRADE = 'Sometimes the owner says another trade had the ceiling open along one side (the mezzanine is not a side). ' +
    'He names only a side where a room, or the heater in its hall (the south side has none), is offline. Three times in four that side is right: ' +
    'a stop at some room on it, online or offline, or at that heater, finds the break. ' +
    'He says this only where at least one such side is right and another is wrong, and then on one call in four, in place of the call\'s other sentence.';
const R_NO_ODDS_5 = 'Where no odds are given, every choice is as likely as any other: ' +
    'the first room, which way round, where the heaters sit, from which end they and the bank are wired, a later job\'s length, then its rooms, the stretch out of order, the rooms replaced, the splice that came apart, which two controllers side by side on the trunk a broken cable lies between, then which cable where splices that show divide it, which right or wrong side the owner names, and otherwise what the person on site happens to know.';
const R_NUMBERS_6 = 'The air handlers are MAC 1 to 4. The rooms are MAC 5 to 20 in order round the ring, with two exceptions. A replaced room has no MAC. ' +
    'In one depot in four a stretch of four or five rooms has its own numbers out of order, if at least three of them still have a MAC. ' +
    'The rooms\' numbering starts at any room, and half the time the numbers rise the way the wire runs. The heaters are MAC 21 to 23. ' +
    'The air handlers\' numbers and the heaters\' each rise along the wire three times in four.';
const R_LATER = 'A later job has re-fed a stretch of three, four or five rooms, never the first crew\'s first room or last: ' +
    'the trunk takes them after all the other rooms, from either end, numbers as they were.';
const R_REPLACED_THREE = 'Three rooms have an IP controller. Each is off the trunk and stays online. ' +
    'Above such a room the old trunk is spliced through, or ends if nothing came after. ' +
    'Nine times in ten a stop there shows the splice or the end. Otherwise it is well hidden: the stop shows nothing.';
const R_SPLICES_HALF = 'A splice is a likely place for a break. A well-hidden splice is good work and never comes apart. ' +
    'A splice that shows can come apart only where that leaves at least three on the trunk online and three offline. ' +
    'On half the calls with such a splice, one has come apart: only a stop at that room finds the break.';
const SPEC_CALLS = [
    { // call 1
        card: 'Depot A is a year old and clean. The crew numbered the controllers as they wired them, so the MACs run in wire order: ' +
            'up to the four air handlers, round the rooms, then along the three hall heaters. The boss has never been here: ' +
            'for one stop he names a controller to read the trunk at, never the one that finds the break.',
        heads: ['The list', 'This depot', 'The route', 'Air handlers, heaters', 'The numbers', 'The break', 'A stop', 'Everything else', 'The boss'],
        rules: [R_LIST_MAC, R_DEPOT_SAID, R_ROUTE_CREW, R_UNITS_LAST, R_NUMBERS_IN_ORDER, R_BREAK, R_STOP_PLAIN, R_NO_ODDS_1, R_BOSS_NAME],
        groups: [['The list and this depot', 2], ['How this depot was wired and numbered', 3], ['A break, and what a stop shows', 2], ['Where no odds are given', 1], ['The boss', 1]],
    },
    { // call 2
        card: 'Depot B is a few years older, and other techs say its owner spends what it needs. New: the heater run can come after any room. ' +
            'Nearly three times in four the last room before the heaters is on the side of the first heater reached; otherwise it is any other room. ' +
            'Every set of numbers still rises along the wire. The boss knows this depot: for one stop he draws up to three places on the trunk.',
        heads: ['The list', 'This depot', 'The route', 'Air handlers, heaters', 'The numbers', 'The break', 'A stop', 'Everything else', 'The boss'],
        rules: [R_LIST_MAC, R_DEPOT_SAID, R_ROUTE_CREW, R_UNITS_ANY, R_NUMBERS_IN_ORDER, R_BREAK, R_STOP_PLAIN, R_NO_ODDS_2, R_BOSS_WIRE],
        groups: [['The list and this depot', 2], ['How this depot was wired and numbered', 3], ['A break, and what a stop shows', 2], ['Where no odds are given', 1], ['The boss', 1]],
    },
    { // call 3
        card: 'Depot C is older and it shows: controllers have failed over the years. New: one to three rooms have an IP controller: ' +
            'online, off the trunk, no MAC. Above each the old trunk is spliced through, or ends, and one time in four that is well hidden: ' +
            'a stop there shows nothing. A splice that shows is a likely place for a break. The boss has never been here: ' +
            'for one stop he names where to read the trunk.',
        heads: ['The list', 'This depot', 'The route', 'Air handlers, heaters', 'The numbers', 'Replaced rooms', 'The break', 'Splices', 'A stop', 'Everything else', 'The boss'],
        rules: [R_LIST, R_DEPOT_ODDS, R_ROUTE_CREW, R_UNITS_REPLACED, R_NUMBERS_3, R_REPLACED, R_BREAK, R_SPLICES, R_STOP, R_NO_ODDS_3, R_BOSS_NAME],
        groups: [['The list and this depot', 2], ['How this depot was wired and numbered', 4], ['A break, and what a stop shows', 3], ['Where no odds are given', 1], ['The boss', 1]],
    },
    { // call 4
        card: 'Depot D has been through several contractors, and other techs say it has a bad reputation. New: ' +
            'in one depot in four like it a stretch of four or five rooms is numbered out of order. ' +
            'The air handlers\' numbers, and the heaters\', each rise along the wire three times in four. The boss knows this depot: ' +
            'for one stop he draws up to three places on the trunk.',
        heads: ['The list', 'This depot', 'The route', 'Air handlers, heaters', 'The numbers', 'Replaced rooms', 'The break', 'Splices', 'A stop', 'Everything else', 'The boss'],
        rules: [R_LIST, R_DEPOT_ODDS, R_ROUTE_CREW, R_UNITS_REPLACED, R_NUMBERS_4, R_REPLACED, R_BREAK, R_SPLICES, R_STOP, R_NO_ODDS_4, R_BOSS_WIRE],
        groups: [['The list and this depot', 2], ['How this depot was wired and numbered', 4], ['A break, and what a stop shows', 3], ['Where no odds are given', 1], ['The boss', 1]],
    },
    { // call 5
        card: 'Depot E has changed owners, and nobody tracked what each contractor did. New: ' +
            'in half the depots like it a later job re-fed a stretch of rooms. ' +
            'Over half the time the rooms\' numbering starts at the trunk\'s first room (it is MAC 5, or 20 if the numbers run against the wire, exceptions aside), ' +
            'otherwise at any other room, and three times in four it rises the way the wire runs. ' +
            'Someone on site says one thing. The boss has never been here: for one stop he names where to read the trunk.',
        heads: ['The list', 'This depot', 'The route', 'Air handlers, heaters', 'The numbers', 'A later job', 'Replaced rooms', 'The break', 'Splices', 'A stop', 'People on site', 'Another trade', 'Everything else', 'The boss'],
        rules: [R_LIST, R_DEPOT_ODDS, R_ROUTE_FIRST_CREW, R_UNITS_REFED, R_NUMBERS_5, R_LATER_HALF, R_REPLACED, R_BREAK, R_SPLICES, R_STOP, R_PEOPLE, R_TRADE, R_NO_ODDS_5, R_BOSS_NAME],
        groups: [['The list and this depot', 2], ['How this depot was wired and numbered', 5], ['A break, and what a stop shows', 3], ['What people say', 2], ['Where no odds are given', 1], ['The boss', 1]],
    },
    { // call 6
        card: 'The boss warned you about Depot F: old, cheaply run, passed from contractor to contractor. A later job has re-fed a stretch of rooms. ' +
            'The rooms\' numbering starts at any room and rises along the wire only half the time. Three rooms were replaced, poorly: ' +
            'nine splices in ten show, and one has come apart on half the calls where one can. The boss knows this depot: ' +
            'for one stop he draws up to three places on the trunk.',
        heads: ['The list', 'This depot', 'The route', 'Air handlers, heaters', 'The numbers', 'A later job', 'Replaced rooms', 'The break', 'Splices', 'A stop', 'People on site', 'Another trade', 'Everything else', 'The boss'],
        rules: [R_LIST, R_DEPOT_ODDS, R_ROUTE_FIRST_CREW, R_UNITS_REFED, R_NUMBERS_6, R_LATER, R_REPLACED_THREE, R_BREAK, R_SPLICES_HALF, R_STOP, R_PEOPLE, R_TRADE, R_NO_ODDS_5, R_BOSS_WIRE],
        groups: [['The list and this depot', 2], ['How this depot was wired and numbered', 5], ['A break, and what a stop shows', 3], ['What people say', 2], ['Where no odds are given', 1], ['The boss', 1]],
    },
];
const SPEC_INTRO = 'Six calls at six depots built from one set of plans. Each has a break in its trunk, and nobody has a drawing of the wire. ' +
    'When a stop misses, look above the ceiling: where the trunk shows, the stop says where the wire goes on if live, or comes in from if dead. ' +
    'Your stops are set against a careful trace: the game\'s own reading of the same screen. ' +
    'The depots get rougher call by call, and each call\'s card says what is new.';

// The boss, and the lines around him.
const SPEC_BOSS_KNOWS = [false, true, false, true, false, true];
const SPEC_PRICE = 1;
const SPEC_REACH = 3;
const SPEC_FIVE = 'Five stops and no find. A call to the boss costs one stop.';
const SPEC_FIVE_CALLED = 'Five stops and no find.';
const SPEC_BOSS_NOTHING = 'The boss has nothing to add to your plan from there. Make another stop first.';
const SPEC_BOSS_NAMED = 'The boss has said what he would do. He does not know this depot.';
const SPEC_BOSS_NOWHERE = 'The boss: "I do not know that depot, and you have stopped everywhere I would send you."';
const SPEC_ADVICE = 'Sketch the likeliest wire, stop where it puts the break, and redraw it after each line.';
const specNameText = (id) => 'The boss: "I do not know that depot. I would read the trunk at ' + id + ' and go by what it shows."';
const specRepeatText = (id) => 'The boss: "' + id + '. That is where I would read the trunk."';
// A drawing in words. run: the places in wire order, the anchor first
// (on a lead-in the anchor is last, the dead stop, and the drawing is
// worded from its first place all the same); a replaced room is "above N".
function specWireText(run, ipOf, toDead) {
    const at = (id) => (ipOf(id) ? 'above ' : '') + id;
    const places = run.slice(1).map((id, j) => (ipOf(id) ? 'above ' + id : (j === 0 ? 'to ' : '') + id));
    return 'The boss: "From ' + at(run[0]) + ' the trunk runs ' + places.join(', then ') +
        (toDead ? ', where you read it dead' : '') + '."';
}
// A call's score line, and the shift's, as the rules of the design word them.
function specScore(m, b, p) {
    const stops = m === 1 ? 'One stop' : m + ' stops';
    if (b > 0) {
        return stops + ' and ' + (b === 1 ? 'a call to the boss' : b + ' calls to the boss') + ': ' + (m + SPEC_PRICE * b) +
            ' in all. A careful trace takes ' + p + ' here and never calls.';
    }
    if (m === p) return stops + '. A careful trace takes the same here.';
    if (m < p) return stops + '. A careful trace takes ' + p + ' here.';
    return stops + '. A careful trace takes ' + p + ' here. ' + SPEC_ADVICE;
}
// recs: six { m (stops), b (counted calls to the boss), p (par) }
function specShift(recs) {
    const pair = (f) => [0, 2, 4].map((i) => f(recs[i]) + f(recs[i + 1]));
    const S = recs.reduce((a, r) => a + r.m, 0);
    const B = recs.reduce((a, r) => a + r.b, 0);
    const P = recs.reduce((a, r) => a + r.p, 0);
    const pp = pair((r) => r.p);
    const three = (v) => v[0] + ' on calls 1 and 2, ' + v[1] + ' on calls 3 and 4, ' + v[2] + ' on calls 5 and 6.';
    if (B === 0) {
        return 'Shift done: 6 calls in ' + S + ' stops. ' + three(pair((r) => r.m)) +
            ' A careful trace of these six takes ' + P + ': ' + pp[0] + ', ' + pp[1] + ' and ' + pp[2] + '.';
    }
    return 'Shift done: 6 calls in ' + S + ' stops and ' + (B === 1 ? 'a call to the boss' : B + ' calls to the boss') + ', ' + (S + SPEC_PRICE * B) + ' in all: ' +
        three(pair((r) => r.m + SPEC_PRICE * r.b)) +
        ' A careful trace of these six takes ' + P + ' and never calls: ' + pp[0] + ', ' + pp[1] + ' and ' + pp[2] + '.';
}

// One line of every shape a stop can print under the ladder, each from a
// named seed, call and box: [seed, call, box, code, line]. A find's line
// carries no score: the score is settle()'s.
const SHAPE_LINES = [
    [1, 1, '102', 'dead',          // dead box
        '102 has power. The trunk is dead on both sides of it, so the break is back toward the panel. Above the ceiling the wire comes in from the west side.'],
    [1, 4, '103', 'dead',          // dead ip
        'Room 103 has an IP controller, so it is not on the trunk. The old trunk is spliced through above the ceiling here and it is dead, so the break is back toward the panel. Above the ceiling the wire comes in from a room further toward the north end of the west hall.'],
    [1, 1, 'UH-1', 'dead',          // end box
        'UH-1 has power. One cable comes into it above the ceiling and none goes on: the trunk ends at this box. It is dead, so the break is back toward the panel. The cable comes in along the hall ceiling from the north hall.'],
    [1, 5, '103', 'dead',          // end ip
        'Room 103 has an IP controller, so it is not on the trunk. The old trunk comes in above the ceiling here and stops: one cable in, and none goes on. It is dead, so the break is back toward the panel. The cable comes in from the south side.'],
    [1, 3, '109', 'found',          // found apart
        'Found it. Room 109 has an IP controller, so it is not on the trunk. The old trunk was spliced through above the ceiling here, and the splice has come apart. The cable that comes in from the mezzanine is live, and the cable that goes on to a room further toward the west end of the north hall is dead. The break is at the splice above 109.'],
    [1, 1, '104', 'found',          // found dead end, here box, other box, hidden 0
        'Found it. 104 has power. The trunk is dead here, and the cable that comes in from a room further toward the north end of the west hall is live at its other end. The break is between 105 and 104.'],
    [9, 5, '104', 'found',          // found dead end, here box, other box, hidden 1
        'Found it. 104 has power. The trunk is dead here. The cable that comes in from a room further toward the south end of the west hall runs back above 103, where the splice is well hidden, to 102, and it is live there. The break is between 102 and 104.'],
    [767, 5, '112', 'found',          // found dead end, here box, other box, hidden 2+
        'Found it. 112 has power. The trunk is dead here. The cable that comes in from the north side runs back above 111 and 110, where the splices are well hidden, to 109, and it is live there. The break is between 109 and 112.'],
    [3, 6, '105', 'found',          // found dead end, here box, other ip, hidden 0
        'Found it. 105 has power. The trunk is dead here, and the cable that comes in from the north side is live at its other end. The break is between the splice above 106 and 105.'],
    [405, 3, '104', 'found',          // found dead end, here box, other ip, hidden 1
        'Found it. 104 has power. The trunk is dead here. The cable that comes in from a room further toward the south end of the west hall runs back above 103, where the splice is well hidden, to the splice above 102, and it is live there. The break is between the splice above 102 and 104.'],
    [3, 3, '109', 'found',          // found dead end, here ip, other box, hidden 0
        'Found it. Room 109 has an IP controller, so it is not on the trunk. The old trunk is spliced through above the ceiling here. It is dead, and the cable that comes in from a room further toward the west end of the north hall is live at its other end. The break is between 108 and the splice above 109.'],
    [739, 6, '115', 'found',          // found dead end, here ip, other box, hidden 1
        'Found it. Room 115 has an IP controller, so it is not on the trunk. The old trunk is spliced through above the ceiling here. It is dead. The cable that comes in from the east side runs back above 114, where the splice is well hidden, to 110, and it is live there. The break is between 110 and the splice above 115.'],
    [11, 5, '114', 'found',          // found dead end, here ip, other ip, hidden 0
        'Found it. Room 114 has an IP controller, so it is not on the trunk. The old trunk is spliced through above the ceiling here. It is dead, and the cable that comes in from the west side is live at its other end. The break is between the splice above 104 and the splice above 114.'],
    [1, 1, '105', 'found',          // found live end, here box, other box, hidden 0
        'Found it. Live trunk comes into 105, and the cable that goes on to a room further toward the south end of the west hall is dead at its other end. The break is between 105 and 104.'],
    [9, 5, '102', 'found',          // found live end, here box, other box, hidden 1
        'Found it. Live trunk comes into 102, and the cable that goes on over to the west side runs above 103, where the splice is well hidden, to 104, and it is dead there. The break is between 102 and 104.'],
    [767, 5, '109', 'found',          // found live end, here box, other box, hidden 2+
        'Found it. Live trunk comes into 109, and the cable that goes on to a room further toward the east end of the north hall runs above 110 and 111, where the splices are well hidden, to 112, and it is dead there. The break is between 109 and 112.'],
    [3, 3, '108', 'found',          // found live end, here box, other ip, hidden 0
        'Found it. Live trunk comes into 108, and the cable that goes on to a room further toward the east end of the north hall is dead at its other end. The break is between 108 and the splice above 109.'],
    [739, 6, '110', 'found',          // found live end, here box, other ip, hidden 1
        'Found it. Live trunk comes into 110, and the cable that goes on over to the east side runs above 114, where the splice is well hidden, to the splice above 115, and it is dead there. The break is between 110 and the splice above 115.'],
    [3, 6, '106', 'found',          // found live end, here ip, other box, hidden 0
        'Found it. Room 106 has an IP controller, so it is not on the trunk. The old trunk is spliced through above the ceiling here. It comes in live, and the cable that goes on over to the west side is dead at its other end. The break is between the splice above 106 and 105.'],
    [405, 3, '102', 'found',          // found live end, here ip, other box, hidden 1
        'Found it. Room 102 has an IP controller, so it is not on the trunk. The old trunk is spliced through above the ceiling here. It comes in live, and the cable that goes on over to the west side runs above 103, where the splice is well hidden, to 104, and it is dead there. The break is between the splice above 102 and 104.'],
    [11, 5, '104', 'found',          // found live end, here ip, other ip, hidden 0
        'Found it. Room 104 has an IP controller, so it is not on the trunk. The old trunk is spliced through above the ceiling here. It comes in live, and the cable that goes on over to the east side is dead at its other end. The break is between the splice above 104 and the splice above 114.'],
    [1, 1, '101', 'live',          // live box
        '101 is online and the trunk is live on both sides of it, so the break is further along. Above the ceiling the wire goes on to a room further toward the east end of the south hall.'],
    [1, 5, '106', 'live',          // live ip
        'Room 106 has an IP controller, so it is not on the trunk. The old trunk is spliced through above the ceiling here and it is live, so the break is further along. Above the ceiling the wire goes on to a room further toward the east end of the north hall.'],
    [1, 3, '111', 'nothing',          // nothing
        'Room 111 has an IP controller, so it is not on the trunk. Nothing of the trunk shows above the ceiling here: the splice, or the trunk\'s end, is well hidden.'],
];

// One answer of every shape the boss gives, each from a named seed and
// call after the moves listed (a box id is a stop, 'boss' a call to him):
// [seed, call, moves, code, the last call's words]. A drawing is worded
// "From X the trunk runs to P1, then P2, then P3", a replaced room as
// "above N", the drawing's first place and its anchor included.
const BOSS_LINES = [
    [1, 1, [], 'boss',          // name
        'The boss: "I do not know that depot. I would read the trunk at 103 and go by what it shows."'],
    [1, 1, ['boss', 'boss', '103'], 'boss-same',          // name after
        'The boss has said what he would do. He does not know this depot.'],
    [1, 1, ['boss'], 'boss-same',          // name repeat
        'The boss: "103. That is where I would read the trunk."'],
    [1, 2, ['boss'], 'boss-same',          // wire again
        'The boss has nothing to add to your plan from there. Make another stop first.'],
    [1, 2, [], 'boss',          // wire bank n3
        'The boss: "From AH-4 the trunk runs to 104, then 105, then 106."'],
    [1, 6, [], 'boss',          // wire bank n3 firstAbove
        'The boss: "From AH-4 the trunk runs above 102, then 101, then 116."'],
    [2, 4, [], 'boss',          // wire bank n3 firstAbove midAbove
        'The boss: "From AH-4 the trunk runs above 108, then 107, then above 106."'],
    [2, 6, [], 'boss',          // wire bank n3 midAbove
        'The boss: "From AH-1 the trunk runs to 111, then 115, then above 116."'],
    [2, 4, ['106'], 'boss',          // wire lead n3 firstAbove midAbove toDead
        'The boss: "From AH-4 the trunk runs above 108, then 107, then above 106, where you read it dead."'],
    [1, 4, ['101'], 'boss',          // wire lead n3 firstAbove toDead
        'The boss: "From 104 the trunk runs above 103, then 102, then 101, where you read it dead."'],
    [51, 6, ['110'], 'boss',          // wire lead n3 fromAbove firstAbove midAbove toDead
        'The boss: "From above 104 the trunk runs above 105, then 106, then above 110, where you read it dead."'],
    [3, 6, ['104'], 'boss',          // wire lead n3 fromAbove firstAbove toDead
        'The boss: "From above 107 the trunk runs above 106, then 105, then 104, where you read it dead."'],
    [1, 4, ['103'], 'boss',          // wire lead n3 fromAbove midAbove toDead
        'The boss: "From above 106 the trunk runs to 105, then 104, then above 103, where you read it dead."'],
    [1, 4, ['UH-2'], 'boss',          // wire lead n3 fromAbove toDead
        'The boss: "From above 116 the trunk runs to 115, then UH-3, then UH-2, where you read it dead."'],
    [1, 4, ['102'], 'boss',          // wire lead n3 midAbove toDead
        'The boss: "From 105 the trunk runs to 104, then above 103, then 102, where you read it dead."'],
    [1, 2, ['UH-2'], 'boss',          // wire lead n3 toDead
        'The boss: "From 102 the trunk runs to 103, then UH-1, then UH-2, where you read it dead."'],
    [52, 6, ['115', '101'], 'boss',          // wire live n2 firstAbove midAbove toDead
        'The boss: "From 115 the trunk runs above 116, then above 101, where you read it dead."'],
    [2, 4, ['AH-4', '107'], 'boss',          // wire live n2 firstAbove toDead
        'The boss: "From AH-4 the trunk runs above 108, then 107, where you read it dead."'],
    [9, 4, ['114', '112'], 'boss',          // wire live n2 fromAbove firstAbove toDead
        'The boss: "From above 114 the trunk runs above 113, then 112, where you read it dead."'],
    [1, 2, ['101'], 'boss',          // wire live n3
        'The boss: "From 101 the trunk runs to 102, then 103, then UH-1."'],
    [1, 4, ['107'], 'boss',          // wire live n3 firstAbove
        'The boss: "From 107 the trunk runs above 106, then 105, then 104."'],
    [2, 4, ['AH-4'], 'boss',          // wire live n3 firstAbove midAbove
        'The boss: "From AH-4 the trunk runs above 108, then 107, then above 106."'],
    [2, 4, ['AH-4', '106'], 'boss',          // wire live n3 firstAbove midAbove toDead
        'The boss: "From AH-4 the trunk runs above 108, then 107, then above 106, where you read it dead."'],
    [2, 6, ['102', '105'], 'boss',          // wire live n3 firstAbove toDead
        'The boss: "From 102 the trunk runs above 103, then 104, then 105, where you read it dead."'],
    [1, 6, ['108'], 'boss',          // wire live n3 fromAbove
        'The boss: "From above 108 the trunk runs to 107, then 106, then 105."'],
    [3, 6, ['107'], 'boss',          // wire live n3 fromAbove firstAbove
        'The boss: "From above 107 the trunk runs above 106, then 105, then 104."'],
    [51, 6, ['104'], 'boss',          // wire live n3 fromAbove firstAbove midAbove
        'The boss: "From above 104 the trunk runs above 105, then 106, then above 110."'],
    [51, 6, ['104', '110'], 'boss',          // wire live n3 fromAbove firstAbove midAbove toDead
        'The boss: "From above 104 the trunk runs above 105, then 106, then above 110, where you read it dead."'],
    [3, 6, ['107', '104'], 'boss',          // wire live n3 fromAbove firstAbove toDead
        'The boss: "From above 107 the trunk runs above 106, then 105, then 104, where you read it dead."'],
    [2, 6, ['116'], 'boss',          // wire live n3 fromAbove midAbove
        'The boss: "From above 116 the trunk runs to 101, then 102, then above 103."'],
    [18, 4, ['103', '116'], 'boss',          // wire live n3 fromAbove midAbove toDead
        'The boss: "From above 103 the trunk runs to 102, then above 101, then 116, where you read it dead."'],
    [15, 6, ['106', '116'], 'boss',          // wire live n3 fromAbove toDead
        'The boss: "From above 106 the trunk runs to 105, then 115, then 116, where you read it dead."'],
    [1, 4, ['108'], 'boss',          // wire live n3 midAbove
        'The boss: "From 108 the trunk runs to 107, then above 106, then 105."'],
    [2, 4, ['AH-3', '107'], 'boss',          // wire live n3 midAbove toDead
        'The boss: "From AH-3 the trunk runs to AH-4, then above 108, then 107, where you read it dead."'],
    [1, 2, ['102', 'UH-2'], 'boss',          // wire live n3 toDead
        'The boss: "From 102 the trunk runs to 103, then UH-1, then UH-2, where you read it dead."'],
];

// Seed 3440, Level 4's opening seed, played by hand: [move, box, code,
// moves, line, note] for a stop, a call to the boss or Next; ['settle',
// null, par, score, shift] for settle(). Call 1: the boss names a place,
// repeats it free, says he has said what he would do once that stop is
// made; a score line with a call. Call 2: settle while the call is open
// (nulls); a find in two stops where a careful trace takes one, with the
// advice. Call 3: a find in one where it takes two. Call 4: a drawing
// that ends on a replaced room, a free call, a score with a call. Call 5:
// five misses after a counted call (the short five-stops line). Call 6:
// five misses and none (the long line), two drawings that lead in to a
// dead stop, the shift's line with calls.
const TOUR_3440 = [
    ['boss', null, 'boss', 1,
        'The boss: "I do not know that depot. I would read the trunk at 114 and go by what it shows."'],
    ['boss', null, 'boss-same', 1,
        'The boss: "114. That is where I would read the trunk."'],
    ['next', null, 'not-yet', null,
        'Close this call first.'],
    ['act', '114', 'dead', 2,
        '114 has power. The trunk is dead on both sides of it, so the break is back toward the panel. Above the ceiling the wire comes in from a room further toward the north end of the east hall.'],
    ['boss', null, 'boss-same', 2,
        'The boss has said what he would do. He does not know this depot.'],
    ['act', '114', 'repeat', 2,
        'You already stopped at 114. 114 has power. The trunk is dead on both sides of it, so the break is back toward the panel. Above the ceiling the wire comes in from a room further toward the north end of the east hall.'],
    ['act', '113', 'found', 3,
        'Found it. 113 has power. The trunk is dead here, and the cable that comes in from a room further toward the north end of the east hall is live at its other end. The break is between 112 and 113.'],
    ['settle', null, 1,
        '2 stops and a call to the boss: 3 in all. A careful trace takes 1 here and never calls.', null],
    ['boss', null, 'done', 3,
        'This call is closed. The break is between 112 and 113.'],
    ['act', '101', 'done', 3,
        'This call is closed. The break is between 112 and 113.'],
    ['next', null, 'next', null,
        'Call 2 of 6, Depot B. 7 controllers are offline.'],
    ['settle', null, null,
        null, null],
    ['act', '113', 'dead', 1,
        '113 has power. One cable comes into it above the ceiling and none goes on: the trunk ends at this box. It is dead, so the break is back toward the panel. The cable comes in from a room further toward the south end of the east hall.'],
    ['act', '103', 'found', 2,
        'Found it. 103 has power. The trunk is dead here, and the cable that comes in from a room further toward the north end of the west hall is live at its other end. The break is between 104 and 103.'],
    ['settle', null, 1,
        '2 stops. A careful trace takes 1 here. Sketch the likeliest wire, stop where it puts the break, and redraw it after each line.', null],
    ['next', null, 'next', null,
        'Call 3 of 6, Depot C. 11 controllers are offline.'],
    ['act', '110', 'found', 1,
        'Found it. Room 110 has an IP controller, so it is not on the trunk. The old trunk was spliced through above the ceiling here, and the splice has come apart. The cable that comes in from a room further toward the east end of the north hall is live, and the cable that goes on to a room further toward the west end of the north hall is dead. The break is at the splice above 110.'],
    ['settle', null, 2,
        'One stop. A careful trace takes 2 here.', null],
    ['next', null, 'next', null,
        'Call 4 of 6, Depot D. 15 controllers are offline.'],
    ['boss', null, 'boss', 1,
        'The boss: "From AH-1 the trunk runs to 103, then 102, then above 101."'],
    ['boss', null, 'boss-same', 1,
        'The boss has nothing to add to your plan from there. Make another stop first.'],
    ['act', '101', 'found', 2,
        'Found it. Room 101 has an IP controller, so it is not on the trunk. The old trunk was spliced through above the ceiling here, and the splice has come apart. The cable that comes in from a room further toward the west end of the south hall is live, and the cable that goes on to a room further toward the east end of the south hall is dead. The break is at the splice above 101.'],
    ['settle', null, 1,
        'One stop and a call to the boss: 2 in all. A careful trace takes 1 here and never calls.', null],
    ['next', null, 'next', null,
        'Call 5 of 6, Depot E. 5 controllers are offline.'],
    ['act', '105', 'dead', 1,
        '105 has power. One cable comes into it above the ceiling and none goes on: the trunk ends at this box. It is dead, so the break is back toward the panel. The cable comes in from the north side.'],
    ['boss', null, 'boss', 2,
        'The boss: "I do not know that depot. I would read the trunk at 108 and go by what it shows."'],
    ['act', '108', 'dead', 3,
        '108 has power. The trunk is dead on both sides of it, so the break is back toward the panel. Above the ceiling the wire comes in from a room further toward the east end of the north hall.'],
    ['act', '107', 'dead', 4,
        '107 has power. The trunk is dead on both sides of it, so the break is back toward the panel. Above the ceiling the wire comes in from a room further toward the east end of the north hall.'],
    ['act', '108', 'repeat', 4,
        'You already stopped at 108. 108 has power. The trunk is dead on both sides of it, so the break is back toward the panel. Above the ceiling the wire comes in from a room further toward the east end of the north hall.'],
    ['act', '106', 'dead', 5,
        '106 has power. The trunk is dead on both sides of it, so the break is back toward the panel. Above the ceiling the wire comes in from a room further toward the east end of the north hall.'],
    ['act', '110', 'live', 6,
        '110 is online and the trunk is live on both sides of it, so the break is further along. Above the ceiling the wire goes on out into the hall to one end of the heater run.',
        'Five stops and no find.'],
    ['act', '109', 'found', 7,
        'Found it. 109 has power. The trunk is dead here, and the cable that comes in from a room further toward the east end of the north hall is live at its other end. The break is between 111 and 109.'],
    ['settle', null, 3,
        '6 stops and a call to the boss: 7 in all. A careful trace takes 3 here and never calls.', null],
    ['next', null, 'next', null,
        'Call 6 of 6, Depot F. 13 controllers are offline.'],
    ['act', '113', 'dead', 1,
        '113 has power. The trunk is dead on both sides of it, so the break is back toward the panel. Above the ceiling the wire comes in from a room further toward the south end of the east hall.'],
    ['act', '114', 'dead', 2,
        '114 has power. The trunk is dead on both sides of it, so the break is back toward the panel. Above the ceiling the wire comes in from the south side.'],
    ['act', '101', 'dead', 3,
        '101 has power. The trunk is dead on both sides of it, so the break is back toward the panel. Above the ceiling the wire comes in from a room further toward the west end of the south hall.'],
    ['act', '102', 'dead', 4,
        '102 has power. The trunk is dead on both sides of it, so the break is back toward the panel. Above the ceiling the wire comes in from the west side.'],
    ['act', '103', 'dead', 5,
        '103 has power. The trunk is dead on both sides of it, so the break is back toward the panel. Above the ceiling the wire comes in from a room further toward the north end of the west hall.',
        'Five stops and no find. A call to the boss costs one stop.'],
    ['boss', null, 'boss', 6,
        'The boss: "From UH-2 the trunk runs to UH-3, then 104, then 103, where you read it dead."'],
    ['act', '104', 'dead', 7,
        '104 has power. The trunk is dead on both sides of it, so the break is back toward the panel. Above the ceiling the wire comes in from one end of the heater run in the hall.'],
    ['boss', null, 'boss', 8,
        'The boss: "From UH-1 the trunk runs to UH-2, then UH-3, then 104, where you read it dead."'],
    ['act', '105', 'found', 9,
        'Found it. Room 105 has an IP controller, so it is not on the trunk. The old trunk was spliced through above the ceiling here, and the splice has come apart. The cable that comes in from the north side is live, and the cable that goes on out into the hall to one end of the heater run is dead. The break is at the splice above 105.'],
    ['settle', null, 2,
        '7 stops and 2 calls to the boss: 9 in all. A careful trace takes 2 here and never calls.',
        'Shift done: 6 calls in 19 stops and 5 calls to the boss, 24 in all: 5 on calls 1 and 2, 3 on calls 3 and 4, 16 on calls 5 and 6. A careful trace of these six takes 10 and never calls: 2, 3 and 5.'],
    ['next', null, 'shift-done', null,
        'Shift done: 6 calls in 19 stops and 5 calls to the boss, 24 in all: 5 on calls 1 and 2, 3 on calls 3 and 4, 16 on calls 5 and 6. A careful trace of these six takes 10 and never calls: 2, 3 and 5.'],
    ['boss', null, 'done', 9,
        'This call is closed. The break is at the splice above 105.'],
];

// ── Pins ───────────────────────────────────────────────────────────────
// CALL 5 IS TODAY'S DEAL. Worked out on 2026-12-10 from the engine as it
// was on main before the ladder (git show origin/main:html/scripts/
// network-trace-engine.js, at merge 7ccc16e), seeds 1 to 200, each seed's
// call 5 in turn: canon(truth) + canon(view.devices) + canon(view.lists)
// + canon(view.says), then for each of the 23 boxes in SPEC_IDS order a
// stop on its own reading copy of the call (par -1), as code + '|' + text
// + '\n', a find's text cut before its score (main's find carried one;
// this engine's carries none); FNV-1a of the whole. CALL5_PARS is the
// careful trace's stops on call 5 of the same seeds, as main worked them
// out when call 5 opened. To rebuild the pin, run that loop (test 5 is
// it) against main's file and read the digest, its length and the finds.
const CALL5_DIGEST = '128a93d9';
const CALL5_LENGTH = 1894842;
const CALL5_FINDS = 350;
const CALL5_PARS = [
    4, 1, 1, 2, 1, 1, 1, 1, 3, 1, 2, 1, 1, 1, 3, 1, 1, 1, 1, 2, 1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1, 1,
    1, 1, 2, 1, 3, 1, 2, 1, 1, 1, 2, 1, 2, 2, 2, 1, 1, 1, 2, 1, 1, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1, 1, 1, 1,
    1, 2, 2, 1, 1, 1, 1, 1, 1, 2, 2, 1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1, 1, 1, 3, 1, 1, 1, 1, 3, 1, 1, 1, 2, 1, 1, 2, 1, 1,
    1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 3, 1, 2, 1, 1, 1, 1, 1, 1, 3, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 3,
    2, 1, 3, 1, 2, 1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 2, 1, 2, 1, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 1, 1, 1, 1, 1, 1, 2, 1, 3,
];
// The yardstick (test 12): the careful trace's six-call totals at seeds
// 1 to 60, and, call by call over the same seeds, its stops summed and
// what calling the boss first and then following the FOLLOWER costs in
// all, price included. Written out from a run of the engine when the
// ladder was measured; never read from the engine while the test runs.
const PERSON_TOTALS = [9, 6, 7, 7, 6, 7, 7, 7, 12, 6, 7, 7, 7, 9, 10, 7, 6, 7, 6, 7, 6, 9, 7, 6, 8, 6, 7, 6, 11, 6,
    6, 6, 6, 6, 6, 8, 7, 7, 7, 6, 6, 7, 9, 8, 8, 7, 7, 7, 7, 9, 8, 7, 7, 7, 10, 8, 9, 8, 7, 6];
const PERSON_TOTAL = 436;
const PERSON_BY_CALL = [60, 64, 67, 64, 82, 99];
const CALLING_FIRST_BY_CALL = [180, 357, 207, 434, 242, 424];
// The pinned digest of test 2's plays of seeds 1 to 10.
const DIGEST_1_10 = '99c4db5e';

// ── Shifts built here ──────────────────────────────────────────────────
// The six dealt calls of a seed, from truth(), worked out once per worker.
const DEALS = {};
function dealsOf(seed) {
    if (DEALS[seed]) return DEALS[seed];
    const shift = NT.newShift(4, seed);
    const deals = [];
    for (let c = 0; c < 6; c++) { shift.index = c; deals.push(NT.truth(shift)); }
    DEALS[seed] = deals;
    return deals;
}
const freshCall = (deal, par) => ({ deal, stops: 0, stopped: [], log: [], solved: false, found: null, last: null,
    par: par === undefined ? -1 : par, boss: [], paid: 0, nudged: false });
// A dealt call as a shift of its own: the call six times over, played at
// its own place (index c). par -1 (the default) makes it a reading copy;
// null makes it a call like any in play. A stop never changes the deal,
// so the copies share it.
const oneCall = (seed, deal, c, par) => ({ level: 4, seed, index: c, calls: [0, 1, 2, 3, 4, 5].map(() => freshCall(deal, par)) });
const callOf = (s) => s.calls[s.index];

// ── The FOLLOWER (see the header), from the view and this file's reader ─
function follower(view) {
    const dev = {};
    view.devices.forEach((d) => { dev[d.id] = d; });
    const visited = {};
    view.log.forEach((e) => { visited[e.device] = true; });
    const calls = view.boss.calls;
    const boss = calls.length ? calls[calls.length - 1] : null;
    if (boss && boss.kind === 'name') {
        if (!visited[boss.name]) return boss.name;                               // rule 8
    } else if (boss) {
        const ids = boss.stretch;
        const iOff = ids.findIndex((id) => dev[id].status === 'offline');
        if (iOff >= 0) { for (let i = iOff; i >= 0; i--) if (!visited[ids[i]]) return ids[i]; }     // rule 6
        else if (view.log.length === boss.after) {                                // rule 7
            for (let i = ids.length - 1; i >= 0; i--) if (dev[ids[i]].mac !== null && !visited[ids[i]]) return ids[i];
        }
    }
    const lowestOffline = () => {
        let best = null;
        view.devices.forEach((d) => { if (d.status === 'offline' && !visited[d.id] && (best === null || d.mac < best.mac)) best = d; });
        return best;
    };
    if (view.log.length === 0) return lowestOffline().id;                         // rule 1
    const dist = (a, b) => Math.hypot(dev[a].x - dev[b].x, dev[a].y - dev[b].y);
    for (let j = view.log.length - 1; j >= 0; j--) {                              // rules 2 to 4
        const e = view.log[j];
        const r = readMiss(e.text);
        if (r.place === null) continue;
        const cand = fitsFor(e.device, r.place).filter((id) => !visited[id]);
        if (!cand.length) continue;
        const off = cand.filter((id) => dev[id].status === 'offline');
        const pool = off.length ? off : cand;
        let best = pool[0];
        for (const id of pool) if (dist(e.device, id) < dist(e.device, best) - 1e-9) best = id;   // a tie keeps the one higher up the list
        return best;
    }
    const lo = lowestOffline();
    if (lo) return lo.id;
    return view.devices.find((d) => !visited[d.id]).id;
}
// A random walker: any box not stopped at.
const randomPick = (view, rnd) => { const left = view.devices.filter((d) => !d.stopped); return left[Math.floor(rnd() * left.length)].id; };

// ── marks(view), rebuilt here from the view's words alone ──────────────
function specMarks(view) {
    const out = { stops: [], hops: [], named: [], drawn: [], found: null };
    const seen = new Set();
    const hop = (a, b, by) => { const k = a + '>' + b; if (!seen.has(k)) { seen.add(k); out.hops.push({ from: a, to: b, by }); } };
    view.log.forEach((e) => {
        const r = readMiss(e.text);
        const fits = r.place === null ? [] : fitsFor(e.device, r.place);
        out.stops.push({ id: e.device, state: r.state, end: r.end, dir: r.dir, place: r.place, fits });
        if (fits.length === 1) { if (r.dir === 'out') hop(e.device, fits[0], 'line'); else hop(fits[0], e.device, 'line'); }
    });
    view.boss.calls.forEach((b) => {
        if (b.kind === 'wire') {
            const run = (b.from ? [b.from] : []).concat(b.stretch, b.to ? [b.to] : []);
            out.drawn.push({ run });
            for (let i = 1; i < run.length; i++) hop(run[i - 1], run[i], 'boss');
        } else out.named.push(b.name);
    });
    if (view.marks.length) {
        const f = view.marks[0];
        out.found = { up: f.up, down: f.down, at: f.at };
        if (f.at === null) hop(f.up, f.down, 'find');
    }
    return out;
}

// ── The boss, rebuilt here from the wire and the log ───────────────────
// What a call would return on call c as it stands: the boss's rule of the
// design, read off truth() and the call's own log, stops and earlier calls.
function specBoss(T, call, c, marksBefore) {
    const W = T.W;
    if (SPEC_BOSS_KNOWS[c]) {
        let a = -1; let dead = -1;
        call.log.forEach((e) => {
            const i = W.indexOf(e.device);
            if (e.code === 'live') a = Math.max(a, i);
            if (e.code === 'dead' && (dead === -1 || i < dead)) dead = i;
        });
        let lo; let hi; let lead = false; let toDead = false;
        if (a === -1 && dead !== -1) { lo = dead - SPEC_REACH; hi = dead; lead = true; toDead = true; }
        else {
            lo = a === -1 ? 3 : a;                                       // the bank's last air handler, before any stop has read the trunk
            hi = Math.min(lo + SPEC_REACH, W.length - 1);
            if (dead !== -1 && dead > lo && dead <= hi) { hi = dead; toDead = true; }
        }
        const run = W.slice(lo, hi + 1);
        const have = new Set(marksBefore.hops.map((h) => h.from + '>' + h.to));
        let fresh = false;
        for (let i = 1; i < run.length; i++) if (!have.has(run[i - 1] + '>' + run[i])) fresh = true;
        const want = { kind: 'wire', run, from: lead ? null : run[0], to: lead ? run[run.length - 1] : null,
            stretch: lead ? run.slice(0, -1) : run.slice(1), lead, toDead, counted: fresh };
        want.text = fresh ? specWireText(run, (id) => !!T.ip[id], toDead) : SPEC_BOSS_NOTHING;
        return want;
    }
    if (call.boss.length) {
        const named = call.boss[call.boss.length - 1].name;
        return { kind: 'name', name: named, counted: false, text: call.stopped.indexOf(named) === -1 ? specRepeatText(named) : SPEC_BOSS_NAMED };
    }
    const iL = W.indexOf(T.L); const iF = W.indexOf(T.F);
    let best = null; let bd = 99; let bDead = false;
    W.forEach((id, i) => {
        if (i >= iL && i <= iF) return;
        if (T.ip[id] && T.ip[id].hidden) return;
        if (call.stopped.indexOf(id) !== -1) return;
        const isDead = i > iF;
        const hops = isDead ? i - iF : iL - i;
        if (hops < bd || (hops === bd && isDead && !bDead)) { best = id; bd = hops; bDead = isDead; }
    });
    if (best === null) return { kind: 'name', name: null, counted: false, text: SPEC_BOSS_NOWHERE };
    return { kind: 'name', name: best, counted: true, text: specNameText(best), hops: bd };
}

// The keys a Level 4 view may carry while its call is open, at any depth
// outside `notes` (earlier calls, closed, whose finds are on the table).
const OPEN_KEYS = new Set([
    'level', 'title', 'seed', 'intro', 'card', 'rules', 'heads', 'ruleGroups', 'chip', 'call', 'calls', 'depot', 'phase', 'jobText', 'unit',
    'evidence', 'says', 'devices', 'lists', 'log', 'notes', 'moves', 'boss', 'par', 'score', 'last', 'marks',
    'label', 'count',                                                               // ruleGroups
    'who', 'text',                                                                  // says
    'id', 'kind', 'side', 'x', 'y', 'short', 'address', 'ip', 'mac', 'status', 'stopped',   // devices
    'offline', 'online', 'head', 'items',                                           // lists
    'device', 'code',                                                               // log
    'stops', 'total',                                                               // moves (and boss)
    'knows', 'price', 'name', 'after', 'from', 'stretch', 'to', 'nowhere',          // boss
    'counted', 'solved', 'note', 'reason',                                          // last
]);
const NOTE_KEYS = new Set(['depot', 'offline', 'log', 'found', 'device', 'code', 'text', 'type', 'net', 'up', 'down', 'at']);
const ACT_KEYS = ['code', 'counted', 'text', 'device', 'moves', 'solved', 'note'];
const BOSS_KEYS = ['code', 'counted', 'kind', 'text', 'moves', 'solved', 'name', 'from', 'stretch', 'to'];
function keysOf(o, out) {
    if (Array.isArray(o)) { o.forEach((x) => keysOf(x, out)); return out; }
    if (o && typeof o === 'object') Object.keys(o).forEach((k) => { out.add(k); keysOf(o[k], out); });
    return out;
}
// The keys of a dealt call that no open view may carry (says, ip and mac
// have names a view shares for other things).
const hiddenKeys = (deal) => Object.keys(deal).filter((k) => ['says', 'ip', 'mac'].indexOf(k) === -1);

test.describe('network-trace engine', () => {

    // ── 1 ──────────────────────────────────────────────────────────────
    // Levels 1 to 3: newShift and the opening view at seeds 1 to 200 a
    // level; whole shifts played by the old engine's evidence player at
    // seeds 1 to 20 a level, every result compared.
    test('1: one global, pure, and Levels 1 to 3 untouched through the facade', () => {
        // Pure, and one global, as the old engine.
        const codeLines = src.split('\n').filter((l) => !/^\s*\/\//.test(l));
        const code = codeLines.join('\n');
        expect(code.length, 'sanity: the engine source was read').toBeGreaterThan(2000);
        expect(code.includes('/*'), 'comments are // lines, so the scan below sees all code').toBe(false);
        for (const banned of ['document', 'localStorage', 'sessionStorage', 'indexedDB', 'cookie',
            'setTimeout', 'setInterval', 'requestAnimationFrame', 'Math.random', 'Date', 'navigator', 'fetch', 'LAB']) {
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
        expect(Object.keys(NT).sort()).toEqual(['BUILDING', 'LEVELS', 'OPENING', 'PLAN', 'act', 'againText', 'boss', 'describe',
            'marks', 'name', 'newShift', 'nextCall', 'nextShift', 'notes', 'printText', 'settle', 'truth', 'view'].sort());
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
        expect(plain(NT.OPENING)).toEqual({ 1: 9, 2: 36, 3: 291, 4: 3440 });
        expect(isDeepFrozen(NT.OPENING)).toBe(true);
        expect(NT.OPENING[1]).toBe(NI.OPENING[1]);
        // The boss and settle are Level 4's alone.
        for (const level of [1, 2, 3]) {
            const s = NT.newShift(level, NT.OPENING[level]);
            const before = JSON.stringify(s);
            expect(() => NT.boss(s), 'boss on level ' + level).toThrow('NetworkTrace: the boss is on Level 4 only');
            expect(() => NT.settle(s), 'settle on level ' + level).toThrow('NetworkTrace: settle is for Level 4');
            expect(JSON.stringify(s)).toBe(before);
        }

        // Levels 1 to 3: the same shifts and opening views, seed for seed.
        const c = checker();
        for (const level of [1, 2, 3]) {
            for (let seed = 1; seed <= 200; seed++) {
                const a = NT.newShift(level, seed); const b = NI.newShift(level, seed);
                c.check(canon(a) === canon(b), () => 'level ' + level + ' seed ' + seed + ': shift');
                c.check(canon(NT.view(a)) === canon(NI.view(b)), () => 'level ' + level + ' seed ' + seed + ': view');
            }
        }
        finish(c, 3 * 200 * 2);

        // Whole shifts, played by the old engine's evidence player, every
        // move made through both and every result, readout and view compared.
        const p = checker();
        let moves = 0;
        for (const level of [1, 2, 3]) {
            for (let seed = 1; seed <= 20; seed++) {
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
        expect(moves, 'moves made through both engines').toBeGreaterThan(3 * 20 * 6);
        finish(p);
        // A Level 4 shift as prev has no first screen a Level 1 to 3 shift
        // can be compared with: nextShift reads it as no prev.
        const four = NT.newShift(4, 1);
        expect(canon(NT.nextShift(2, 36, four))).toBe(canon(NI.newShift(2, 36)));
        // A bad level is still the old engine's error.
        expect(() => NT.newShift(5, 1)).toThrow('NetworkIsolation: no level 5 in this game');
        // A level that is not a number is this engine's own error, and never
        // reaches the old engine: '4' is not Level 4, nor any other level.
        expect(() => NT.newShift('4', 1)).toThrow('NetworkTrace: no level "4" in this game');
        expect(() => NT.newShift('1', 9)).toThrow('NetworkTrace: no level "1" in this game');
        expect(() => NT.newShift(undefined, 1)).toThrow('NetworkTrace: no level undefined in this game');
        expect(() => NT.nextShift('4', 1, null)).toThrow('NetworkTrace: no level "4" in this game');
    });

    // ── 2 ──────────────────────────────────────────────────────────────
    // The words of every call; one line of every shape a stop prints and
    // one answer of every shape the boss gives, word for word and against
    // the wire; seed 3440 played by hand; determinism, and a digest of
    // seeds 1 to 10 played by the FOLLOWER with calls to the boss.
    test('2: determinism, and the words held to a written-out copy', () => {
        // The Level 4 row: call 1's rules, for a page that has no shift yet.
        const groupsOf = (g) => g.map(([label, count]) => ({ label, count }));
        expect(plain(NT.LEVELS[3])).toEqual({
            id: 4, title: 'Trace it out', button: 'Level 4 · Trace it out', names: [], chip: 'Offline',
            evidence: ['list', 'addresses', 'says'], intro: SPEC_INTRO, heads: SPEC_CALLS[0].heads, rules: SPEC_CALLS[0].rules, plan: 'depot',
            ruleGroups: groupsOf(SPEC_CALLS[0].groups),
        });
        // Each call's card, rules, headings and groups; the intro the same on every call.
        const s = NT.newShift(4, 1);
        SPEC_CALLS.forEach((w, ci) => {
            s.index = ci;
            const v = plain(NT.view(s));
            const where = 'call ' + (ci + 1);
            expect(v.intro, where).toBe(SPEC_INTRO);
            expect(v.card, where).toBe(w.card);
            expect(v.rules, where).toEqual(w.rules);
            expect(v.heads, where).toEqual(w.heads);
            expect(v.ruleGroups, where).toEqual(groupsOf(w.groups));
            expect(w.heads, where).toHaveLength(w.rules.length);
            expect(w.groups.reduce((a, g) => a + g[1], 0), where + ': the groups fold every paragraph').toBe(w.rules.length);
            expect(w.groups.every((g) => g[1] >= 1)).toBe(true);
            // The card's last sentence says which boss the call has.
            // (card 1's says too that the controller he names never finds the break)
            expect(w.card.endsWith(SPEC_BOSS_KNOWS[ci]
                ? ' The boss knows this depot: for one stop he draws up to three places on the trunk.'
                : ci === 0 ? ' The boss has never been here: for one stop he names a controller to read the trunk at, never the one that finds the break.'
                    : ' The boss has never been here: for one stop he names where to read the trunk.'), where).toBe(true);
            expect(v.boss).toEqual({ knows: SPEC_BOSS_KNOWS[ci], price: SPEC_PRICE, calls: [], nowhere: false });
            expect(v.title).toBe('Trace it out');
        });
        // The rules grow down the ladder: every heading of a call is on the next.
        for (let ci = 1; ci < 6; ci++) expect(SPEC_CALLS[ci - 1].heads.every((h) => SPEC_CALLS[ci].heads.indexOf(h) !== -1), 'call ' + (ci + 1)).toBe(true);
        // The opening screen of seed 3440.
        const o = plain(NT.view(NT.newShift(4, 3440)));
        expect(o.jobText).toBe('Call 1 of 6, Depot A. 14 controllers are offline.');
        expect(o.lists.offline.head).toBe('Supervisor: offline now (14)');
        expect(o.lists.online).toBe('9 controllers are online.');
        expect(o.says).toEqual([]);
        expect(o.devices.find((d) => d.id === '113')).toEqual({ id: '113', kind: 'room', side: 'E', x: 7, y: 2, label: 'Room 113', short: '113',
            address: 'MAC 10', ip: false, mac: 10, status: 'offline', stopped: false });
        expect(o.moves).toEqual({ stops: 0, boss: 0, total: 0 });

        // One line of every shape, from its named seed, call and box, word
        // for word; and clause by clause against the hidden wire, with the
        // box's status on the screen.
        const c = checker();
        const kinds = new Set();
        SHAPE_LINES.forEach(([seed, call, box, code, line]) => {
            const deal = dealsOf(seed)[call - 1];
            const r = NT.act(oneCall(seed, deal, call - 1), box);
            const where = 'seed ' + seed + ' call ' + call + ' at ' + box;
            c.check(r.code === code && r.text === line, () => where + ': ' + r.text);
            const status = NT.view(oneCall(seed, deal, call - 1)).devices.find((d) => d.id === box).status;
            const R = checkLine(truthOf(deal), box, r.text, status);
            c.check(R.n > 0 && R.bad.length === 0, () => where + ' (' + R.kind + '): ' + R.bad.join('; '));
            kinds.add(R.kind);
        });
        finish(c, 2 * SHAPE_LINES.length);
        expect(SHAPE_LINES).toHaveLength(24);
        expect(kinds.size, 'the 24 shapes fall into 16 kinds of line to the line reader').toBe(16);

        // One answer of every shape the boss gives, word for word, and
        // rebuilt here from the wire and the log.
        const b = checker();
        const shapes = new Set();
        BOSS_LINES.forEach(([seed, call, moves, code, line]) => {
            const deal = dealsOf(seed)[call - 1];
            const sh = oneCall(seed, deal, call - 1, null);
            moves.forEach((m) => { if (m === 'boss') NT.boss(sh); else NT.act(sh, m); });
            const before = NT.marks(NT.view(sh));
            const want = specBoss(truthOf(deal), plain(callOf(sh)), call - 1, before);
            const r = NT.boss(sh);
            const where = 'seed ' + seed + ' call ' + call + ' after ' + moves.join(' ');
            b.check(r.code === code && r.text === line, () => where + ': ' + r.text);
            b.check(r.text === want.text, () => where + ': rebuilt here as ' + want.text);
            shapes.add(r.text.replace(/\d{3}|AH-\d|UH-\d/g, 'X'));
        });
        finish(b, 2 * BOSS_LINES.length);
        expect(BOSS_LINES.length).toBeGreaterThanOrEqual(35);
        expect(shapes.has('The boss: "From above X the trunk runs to X, then X, then X."'), 'a drawing from a replaced room').toBe(true);
        expect(shapes.has('The boss: "From X the trunk runs above X, then X, then X."'), 'a drawing whose first place is a replaced room').toBe(true);

        // Seed 3440 played by hand: every line.
        const t = NT.newShift(4, 3440);
        TOUR_3440.forEach((step, i) => {
            const where = 'move ' + (i + 1) + ' (' + step[0] + (step[1] ? ' ' + step[1] : '') + ')';
            if (step[0] === 'settle') {
                expect(plain(NT.settle(t)), where).toEqual({ par: step[2], score: step[3], shift: step[4] });
                return;
            }
            const r = plain(step[0] === 'act' ? NT.act(t, step[1]) : step[0] === 'boss' ? NT.boss(t) : NT.nextCall(t));
            expect(r.code, where).toBe(step[2]);
            expect(r.text, where).toBe(step[4]);
            if (step[0] !== 'next') expect(r.moves, where).toBe(step[3]);
            expect(r.note, where).toBe(step.length > 5 ? step[5] : undefined);
        });

        // Determinism: the same seed deals the same shift, and the same
        // moves print the same words; and a digest of seeds 1 to 10 played
        // by the FOLLOWER, with a call to the boss before the first stop on
        // a third of the calls and after the second on another third, and
        // settle() after each find, so a changed deal, a changed word or a
        // changed figure fails here even where no other test looks.
        for (let seed = 1; seed <= 3; seed++) {
            expect(canon(NT.newShift(4, seed)), 'seed ' + seed + ' deals the same shift twice').toBe(canon(NT.newShift(4, seed)));
        }
        const play = (seed) => {
            const sh = NT.newShift(4, seed);
            let out = '';
            for (let ci = 0; ci < 6; ci++) {
                const when = (seed + ci) % 3;                 // 0: call first; 1: call after the second stop; 2: no call
                out += canon(NT.view(sh));
                let k = 0;
                for (;;) {
                    if ((when === 0 && k === 0) || (when === 1 && k === 2)) out += canon(NT.boss(sh)) + canon(NT.view(sh));
                    const r = NT.act(sh, follower(NT.view(sh)));
                    k++;
                    out += canon(r) + canon(NT.view(sh)) + canon(NT.marks(NT.view(sh)));
                    if (r.code === 'found') break;
                    if (k > 30) throw new Error('runaway');
                }
                out += canon(NT.settle(sh)) + canon(NT.view(sh)) + canon(NT.nextCall(sh));
            }
            return out;
        };
        let digest = '';
        for (let seed = 1; seed <= 10; seed++) {
            const a = play(seed);
            if (seed <= 3) expect(play(seed) === a, 'seed ' + seed + ' plays the same twice').toBe(true);
            digest += a;
        }
        expect(digest.length, 'sanity: the digest covers the plays').toBeGreaterThan(100000);
        expect(fnv1a(digest)).toBe(DIGEST_1_10);
    });

    // ── 3 ──────────────────────────────────────────────────────────────
    // Seeds 1 to 60: every call opened, played by the FOLLOWER with a call
    // to the boss after its first stop, and closed; the view, every result
    // of a stop and of a call, marks(view) and settle() on the open call
    // looked at as they come. Views after a miss at every box, seeds 1 to
    // 8, and on those seeds each call that replaced a room beside a twin
    // whose hidden flags are turned over. Scribbling on what is handed
    // out, seeds 1 to 3.
    test('3: the view hides the deal while a call is open, and reveals it once closed', () => {
        test.setTimeout(60_000);
        const c = checker();
        const ORDER = SPEC_IDS.join(',');
        const checkOpen = (v, deal, where) => {
            c.check(v.reveal === undefined, () => where + ': a reveal while open');
            c.check(v.par === null && v.score === null && Array.isArray(v.marks) && v.marks.length === 0, () => where + ': par, score or marks while open');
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
            c.check(v.boss.calls.every((b) => Object.keys(b).join(',') === (b.kind === 'wire' ? 'kind,from,stretch,to,after,text' : 'kind,name,after,text')),
                () => where + ': what the boss said carries more than what he said');
            // marks(view): the same from a view that has been through JSON,
            // and from a view with nothing but the lines, what the boss said
            // and the find, so it reads nothing else the view carries.
            const m = canon(NT.marks(v));
            c.check(canon(NT.marks(plain(v))) === m, () => where + ': marks through JSON');
            c.check(canon(NT.marks({ log: plain(v.log), boss: plain(v.boss), marks: [] })) === m, () => where + ': marks reads more than the lines and the boss');
            const mk = keysOf(NT.marks(v), new Set());
            c.check([...mk].every((k) => ['stops', 'hops', 'named', 'drawn', 'found', 'id', 'state', 'end', 'dir', 'place', 'fits', 'from', 'to', 'by', 'run'].indexOf(k) !== -1),
                () => where + ': marks keys');
        };
        const checkResult = (r, keys, where) => {
            c.check(Object.keys(r).every((k) => keys.indexOf(k) !== -1), () => where + ': result keys ' + Object.keys(r).join(','));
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
            c.check(at === null || (v.reveal.splices.some((sp) => sp.id === at && !sp.hidden) && v.reveal.break.up === at && v.reveal.break.down === at),
                () => where + ': break.at is not a splice in view');
            c.check(canon(v.marks) === canon([{ type: 'break', net: 'D', up: want.break.up, down: want.break.down, at: want.break.at }]), () => where + ': marks');
        };
        let opens = 0; let closes = 0; let bossCalls = 0;
        for (let seed = 1; seed <= 60; seed++) {
            const sh = NT.newShift(4, seed);
            for (let ci = 0; ci < 6; ci++) {
                const where = 'seed ' + seed + ' call ' + (ci + 1);
                const deal = NT.truth(sh);
                checkOpen(NT.view(sh), deal, where + ' at open'); opens++;
                // settle in idle time while the call is open: the figure is kept, and nothing shows
                const st = NT.settle(sh);
                c.check(canon(st) === canon({ par: null, score: null, shift: null }), () => where + ': settle on an open call');
                checkOpen(NT.view(sh), deal, where + ' after settle');
                let k = 0;
                for (;;) {
                    const r = NT.act(sh, follower(NT.view(sh)));
                    k++;
                    checkResult(r, ACT_KEYS, where + ' stop ' + k);
                    if (r.code === 'found') break;
                    checkOpen(NT.view(sh), deal, where + ' after stop ' + k);
                    if (k === 1) {
                        const b = NT.boss(sh);
                        bossCalls++;
                        checkResult(b, BOSS_KEYS, where + ' boss');
                        c.check(!/break is|the break/.test(b.text), () => where + ': the boss speaks of the break: ' + b.text);
                        checkOpen(NT.view(sh), deal, where + ' after a call to the boss');
                    }
                    if (k > 30) throw new Error('runaway');
                }
                const v = NT.view(sh);
                checkClosed(v, deal, where); closes++;
                c.check(v.par === callOf(sh).par && Number.isInteger(v.par), () => where + ': the par worked out while open shows once closed');
                NT.nextCall(sh);
            }
        }
        // after a miss at every box, still nothing
        let misses = 0;
        for (let seed = 1; seed <= 8; seed++) {
            dealsOf(seed).forEach((deal, ci) => {
                SPEC_IDS.forEach((id) => {
                    const s = oneCall(seed, deal, ci, null);
                    const r = NT.act(s, id);
                    if (r.code === 'found') return;
                    checkOpen(NT.view(s), deal, 'seed ' + seed + ' call ' + (ci + 1) + ' after ' + id);
                    misses++;
                });
            });
        }
        // Hidden by value as well as by key: whatever an open call shows
        // must not depend on what the player cannot know yet. Each call of
        // seeds 1 to 8 that replaced a room is played beside a twin, the
        // same deal with every replaced room's hidden flag turned over
        // (truth() hands out a copy, so the twin is a deal of its own and
        // no shift is touched). Both are stopped in step at the trunk boxes
        // in the plan's order up to the find, a boss who draws called after
        // each stop, and every view, line and drawing must match. What
        // reads the flag by rule is left out: a stop AT a replaced room (it
        // shows nothing where the splice is hidden), what a boss who names
        // would name (he skips a hidden splice), and the view's
        // boss.nowhere, which says before the press that he has nobody
        // left to name, an answer he gives free. The stop at a replaced
        // room is the probe that the twin is read at all: one twin of the
        // pair shows nothing there and the other does not.
        let twinned = 0; let probes = 0;
        for (let seed = 1; seed <= 8; seed++) {
            dealsOf(seed).forEach((deal, ci) => {
                const rooms = Object.keys(deal.ip).map(Number);
                if (!rooms.length) return;
                const turned = plain(deal);
                rooms.forEach((n) => { turned.ip[n].hidden = !turned.ip[n].hidden; });
                const where = 'seed ' + seed + ' call ' + (ci + 1);
                rooms.forEach((n) => {
                    const codes = [deal, turned].map((d) => NT.act(oneCall(seed, d, ci, null), idOf(n)).code);
                    c.check(codes.filter((x) => x === 'nothing').length === 1, () => where + ': ' + idOf(n) + ' reads ' + codes.join(' and ') + ' with its flag either way');
                    probes++;
                });
                twinned++;
                const a = oneCall(seed, deal, ci, null);
                const b = oneCall(seed, turned, ci, null);
                const knows = NT.view(a).boss.knows;
                const same = (x, y, what) => c.check(canon(x) === canon(y), () => where + ': ' + what + ' changes with the hidden flags');
                same(NT.view(a), NT.view(b), 'the view at open');
                for (const id of SPEC_IDS) {
                    if (deal.ip[LIST_INDEX[id]]) continue;
                    const r = NT.act(a, id);
                    same(r, NT.act(b, id), 'the line at ' + id);
                    if (r.code === 'found') break;
                    const va = plain(NT.view(a)); const vb = plain(NT.view(b));
                    if (!knows) { delete va.boss.nowhere; delete vb.boss.nowhere; }
                    same(va, vb, 'the view after a stop at ' + id);
                    if (knows) same(NT.boss(a), NT.boss(b), 'the boss\'s drawing after a stop at ' + id);
                }
            });
        }
        expect(opens).toBe(60 * 6);
        expect(closes).toBe(60 * 6);
        // the FOLLOWER finds on its first stop on many calls; a call to the boss comes on the rest
        expect(bossCalls).toBeGreaterThan(100);
        expect(misses).toBeGreaterThan(8 * 6 * 18);
        // calls 3 to 6 always replace a room (the ladder), so every seed
        // gives four twins at least, each with a probe
        expect(twinned).toBeGreaterThanOrEqual(8 * 4);
        expect(probes).toBeGreaterThanOrEqual(twinned);
        finish(c);

        // Nothing handed out reaches back into the shift: scribble on every
        // view, result, readout, mark and hidden-deal copy, and the next
        // view is the one before.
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
                scribble(NT.marks(NT.view(s))); scribble(NT.settle(s));
                scribble(NT.name(s, 'break'));
                const named = canon(NT.view(s));
                expect(JSON.parse(named).last.code, where).toBe('no-names');
                expect(Object.assign(JSON.parse(named), { last: null }), where + ': a scribbled open view, deal, readout or mark').toEqual(JSON.parse(open));
                const deal = NT.truth(s);
                const miss = SPEC_IDS.find((id) => id !== idOf(deal.lNode) && id !== idOf(deal.fNode));
                const r1 = NT.act(s, miss);
                const afterMiss = canon(NT.view(s));
                scribble(r1); scribble(NT.view(s)); scribble(NT.marks(NT.view(s)));
                expect(canon(NT.view(s)), where + ': a scribbled miss').toBe(afterMiss);
                const b = NT.boss(s);
                const afterBoss = canon(NT.view(s));
                scribble(b); scribble(NT.view(s)); scribble(NT.marks(NT.view(s)));
                expect(canon(NT.view(s)), where + ': a scribbled call to the boss').toBe(afterBoss);
                const r2 = NT.act(s, idOf(deal.lNode));
                const settled = NT.settle(s);
                const closed = canon(NT.view(s));
                scribble(r2); scribble(settled); scribble(NT.view(s)); scribble(NT.truth(s)); scribble(NT.marks(NT.view(s)));
                expect(canon(NT.view(s)), where + ': a scribbled find, score or reveal').toBe(closed);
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
    // Seeds 1 to 200, every call, a stop at every box (27,600 lines), each
    // on its own reading copy at the call's own place; the reading copies
    // against the call in play at seeds 1 to 20, every call.
    test('4: every line true, clause by clause, against the hidden wire, on every call', () => {
        test.setTimeout(90_000);
        const c = checker();
        const kinds = {};
        const byCall = [0, 1, 2, 3, 4, 5].map(() => ({}));
        let lines = 0; let endLines = 0; let endShown = 0; let blanks = 0; let hiddenRooms = 0; let finds = 0; let calls = 0;
        for (let seed = 1; seed <= 200; seed++) {
            dealsOf(seed).forEach((deal, ci) => {
                const T = truthOf(deal);
                const status = {};
                NT.view(oneCall(seed, deal, ci)).devices.forEach((d) => { status[d.id] = d.status; });
                const last = T.W[T.W.length - 1];
                if (!(T.ip[last] && T.ip[last].hidden)) endShown++;
                hiddenRooms += Object.keys(T.ip).filter((id) => T.ip[id].hidden).length;
                calls++;
                let callFinds = 0;
                SPEC_IDS.forEach((id) => {
                    const r = NT.act(oneCall(seed, deal, ci), id);
                    const R = checkLine(T, id, r.text, status[id]);
                    lines++;
                    kinds[R.kind] = (kinds[R.kind] || 0) + 1;
                    byCall[ci][R.kind] = (byCall[ci][R.kind] || 0) + 1;
                    R.bad.forEach((bad) => c.check(false, 'seed ' + seed + ' call ' + (ci + 1) + ' at ' + id + ': ' + bad + ' :: ' + r.text));
                    c.check((r.code === 'found') === /^found/.test(R.kind), () => 'code and words disagree at seed ' + seed + ' ' + id);
                    c.check(r.counted === true && r.moves === 1, () => 'a first stop that is not one stop, seed ' + seed + ' ' + id);
                    if (/none goes on/.test(r.text)) {
                        endLines++;
                        c.check(id === last, () => 'an end-of-trunk line away from the trunk\'s last box: seed ' + seed + ' call ' + (ci + 1) + ' at ' + id);
                    }
                    if (r.code === 'nothing') {
                        blanks++;
                        c.check(!!T.ip[id] && T.ip[id].hidden, () => 'a blank stop away from a well-hidden replaced room: seed ' + seed + ' ' + id);
                    }
                    if (r.code === 'found') { finds++; callFinds++; }
                });
                c.check(callFinds > 0, () => 'a call with no box that finds: seed ' + seed + ' call ' + (ci + 1));
                // A stop, and a call to the boss, on the closed call say where the break is, free.
                const s = oneCall(seed, deal, ci);
                NT.act(s, T.L);
                const where = T.at !== null ? 'at the splice above ' + T.at : 'between ' + nameOf(T, T.L) + ' and ' + nameOf(T, T.F);
                const line = 'This call is closed. The break is ' + where + '.';
                const done = NT.act(s, SPEC_IDS.find((id) => id !== T.L));
                c.check(done.code === 'done' && done.counted === false && done.text === line, () => 'the closed-call line at seed ' + seed + ': ' + done.text);
                const bd = NT.boss(s);
                // kind: null, as every other answer of his carries a kind
                c.check(canon(bd) === canon({ code: 'done', counted: false, kind: null, text: line, moves: 1, solved: true }), () => 'a call to the boss on a closed call at seed ' + seed + ': ' + canon(bd));
            });
        }
        expect(lines).toBe(200 * 6 * 23);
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
        // Calls 1 and 2 have no replaced room, so no line of theirs is about one.
        for (const ci of [0, 1]) expect(Object.keys(byCall[ci]).filter((k) => /replaced|nothing|splice/.test(k)), 'call ' + (ci + 1)).toEqual([]);
        finish(c);

        // The reading copies print what the call in play prints: each call
        // of the real shift, a stop at every box on its own copy, against
        // the sweep's line.
        const s = checker();
        for (let seed = 1; seed <= 20; seed++) {
            const real = NT.newShift(4, seed);
            for (let ci = 0; ci < 6; ci++) {
                real.index = ci;
                const deal = dealsOf(seed)[ci];
                SPEC_IDS.forEach((id) => {
                    const a = NT.act(plain(real), id);
                    const b = NT.act(oneCall(seed, deal, ci), id);
                    s.check(a.text === b.text && a.code === b.code, () => 'seed ' + seed + ' call ' + (ci + 1) + ' ' + id);
                });
            }
        }
        finish(s, 20 * 6 * 23);
    });

    // ── 5 ──────────────────────────────────────────────────────────────
    // Call 5 against the engine before the ladder (see CALL5_DIGEST):
    // seeds 1 to 200.
    test('5: call 5 is the first version\'s deal, line for line, and its careful trace', () => {
        test.setTimeout(60_000);
        let digest = ''; let finds = 0;
        const pars = [];
        for (let seed = 1; seed <= 200; seed++) {
            const sh = plain(NT.newShift(4, seed));
            sh.index = 4;
            sh.calls[4].par = -1;
            const v = NT.view(sh);
            digest += canon(NT.truth(sh)) + canon(v.devices) + canon(v.lists) + canon(v.says);
            SPEC_IDS.forEach((id) => {
                const r = NT.act(plain(sh), id);
                if (r.code === 'found') finds++;
                digest += r.code + '|' + r.text + '\n';
            });
            const s = plain(NT.newShift(4, seed));
            s.index = 4;
            NT.settle(s);
            pars.push(s.calls[4].par);
        }
        expect(digest.length).toBe(CALL5_LENGTH);
        expect(finds).toBe(CALL5_FINDS);
        expect(fnv1a(digest)).toBe(CALL5_DIGEST);
        expect(pars).toEqual(CALL5_PARS);
        // And call 5 is dealt from DEFAULTS: its odds row is empty, so its
        // rules are the old panel's (test 2) and its deal is the old deal.
        expect(SPEC_CALLS[4].rules.indexOf(R_NUMBERS_5)).toBe(4);
    });

    // ── 6 ──────────────────────────────────────────────────────────────
    // Each numeric odd a call's rules or card state, measured on that call
    // against the dealt wire over seeds 1 to 4,000 (the "as likely as any
    // other" statements are not measured). A count of x successes in n
    // trials is held to within four standard deviations of the binomial
    // (or, where the chance differs trial by trial, of the sum of
    // Bernoullis): |x - sum p| <= 4 * sqrt(sum p(1 - p)). The seeds are
    // fixed, so nothing here can flake. Two odds are also held to within 3
    // points of the figure the rulings of 2026-12-10 give as the player sees
    // it: the heaters' side (72.9%: two in three by the rule, plus the
    // third of calls where "any other room" lands on that side, 3 of 16),
    // on each of calls 2 to 6; the rooms' numbering starting at the trunk's
    // first room on call 5 (53.1%: a half, plus a half times 1 of 16); and
    // card 4's "in one depot in four like it a stretch ... out of order".
    // The never-events are counted over the same calls, call by call, and
    // each must be an exact zero. The deal is read from truth() and the
    // view; what a stop at a box prints is test 4's, which holds that a
    // stop finds exactly at the break's two places and shows nothing
    // exactly at a well-hidden replaced room.
    test('6: each call\'s stated odds hold on its dealt wire, and each never-event counts zero over the calls dealt here', () => {
        test.setTimeout(120_000);
        const SEEDS = 4000;
        const tally = {};
        const odd = (call, name, p, success) => {
            const key = 'call ' + call + ': ' + name;
            const t = tally[key] || (tally[key] = { n: 0, x: 0, ex: 0, v: 0 });
            t.n += 1; if (success) t.x += 1; t.ex += p; t.v += p * (1 - p);
        };
        const never = {};
        const bump = (call, k, cond) => { const key = 'call ' + call + ': ' + k; if (!(key in never)) never[key] = 0; if (cond) never[key] += 1; };
        let calls = 0;
        for (let seed = 1; seed <= SEEDS; seed++) {
            const sh = NT.newShift(4, seed);
            for (let ci = 0; ci < 6; ci++) {
                const call = ci + 1;
                sh.index = ci;
                const deal = NT.truth(sh);
                const v = NT.view(sh);
                calls++;
                const W = deal.W.map(idOf);
                const ip = {}; Object.keys(deal.ip).forEach((p) => { ip[idOf(Number(p))] = deal.ip[p]; });
                const dev = {}; v.devices.forEach((d) => { dev[d.id] = d; });
                const trunk = W.filter((id) => !ip[id]);
                const finders = deal.at !== null ? [idOf(deal.at)] : [idOf(deal.lNode), idOf(deal.fNode)];

                // The route, the bank, the heater run
                const hIdx = W.map((id, i) => (isHeaterId(id) ? i : -1)).filter((i) => i >= 0);
                const aIdx = W.map((id, i) => (isAHId(id) ? i : -1)).filter((i) => i >= 0);
                bump(call, 'the three hall heaters not one after another (the heater run), or the four air handlers not (the bank)', hIdx[2] - hIdx[0] !== 2 || aIdx[3] - aIdx[0] !== 3);
                bump(call, 'a depot whose first four on the wire are not the four air handlers', !W.slice(0, 4).every(isAHId));
                const afterBank = W[aIdx[3] + 1];
                bump(call, 'a depot where the box after the bank is not a room', !isRoomId(afterBank));
                const sideFirst = HEATER_HALL[W[hIdx[0]]];
                let j = hIdx[0] - 1; while (j >= 0 && !isRoomId(W[j])) j--;
                const sideHeld = j >= 0 && ROOM[W[j]].side === sideFirst;
                if (call === 1) bump(call, 'the heater run not after the last room', hIdx[0] !== W.length - 3);
                else {
                    // two in three by the rule, otherwise any of the sixteen rooms, that side's three included
                    odd(call, 'nearly three times in four the last room before the heaters is on the side of the first heater reached', 2 / 3 + 1 / 3 * roomsOn(sideFirst).length / 16, sideHeld);
                }

                // The first crew's walk, and a later job
                const rooms = W.filter(isRoomId).map((id) => Number(id) - 101);
                bump(call, 'the rooms not in the first crew\'s ring order, one way round, with a re-fed stretch after all the other rooms', rooms.join() !== specRoomOrder(deal.k, deal.d, deal.later).join());
                if (call === 5) odd(call, 'in half the depots a later job re-fed a stretch of three, four or five rooms', 1 / 2, deal.later !== null);
                else bump(call, call === 6 ? 'no later job' : 'a later job', (deal.later !== null) !== (call === 6));
                if (deal.later) {
                    const walk = ringWalk(deal.k, deal.d);
                    const moved = walk.slice(deal.later.s, deal.later.s + deal.later.len);
                    bump(call, 'a later job re-fed the first crew\'s first room or last, or not three to five rooms', moved.indexOf(deal.k) !== -1 || moved.indexOf(walk[15]) !== -1 || moved.length < 3 || moved.length > 5);
                }

                // The numbers, read off the list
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
                bump(call, 'the rooms not MAC 5 to 20 in order round the ring, outside one stretch of four or five', !oneStretch || (offFit.length > 0) !== (deal.noRhyme !== null));
                bump(call, 'a room on the trunk whose MAC is not 5 to 20', trunk.filter(isRoomId).some((id) => !(dev[id].mac >= 5 && dev[id].mac <= 20)));
                const k = rooms[0];
                const kMac = seamMac(k, best.e, best.nd);
                const startsAtFirst = best.nd === deal.d ? kMac === 5 : kMac === 20;
                const risesWithWire = best.nd === deal.d;
                if (call <= 4) bump(call, 'the rooms\' numbering not starting at the trunk\'s first room and rising the way the wire runs', !startsAtFirst || !risesWithWire);
                if (call === 5) {
                    odd(call, 'over half the time the rooms\' numbering starts at the trunk\'s first room; otherwise at any other room', 1 / 2 + 1 / 2 * 1 / 16, startsAtFirst);
                    odd(call, 'three times in four the rooms\' numbers rise the way the wire runs', 3 / 4, risesWithWire);
                }
                if (call === 6) odd(call, 'half the time the rooms\' numbers rise the way the wire runs', 1 / 2, risesWithWire);
                // The first room's MAC, as each call's rules put it
                if (call <= 2) bump(call, 'the trunk\'s first room is not MAC 5', dev[idOf(k)].mac !== 5);
                if (call === 3) bump(call, 'the trunk\'s first room is neither MAC 5 nor replaced', dev[idOf(k)].mac !== 5 && !dev[idOf(k)].ip);
                const hMacs = W.filter(isHeaterId).map((id) => dev[id].mac).join();
                const aMacs = W.filter(isAHId).map((id) => dev[id].mac).join();
                bump(call, 'the heaters not MAC 21 to 23, or the air handlers not 1 to 4, in order along the wire',
                    ['21,22,23', '23,22,21'].indexOf(hMacs) === -1 || ['1,2,3,4', '4,3,2,1'].indexOf(aMacs) === -1);
                bump(call, 'an air handler whose MAC is not 1 to 4', AHS.some((id) => !(dev[id].mac >= 1 && dev[id].mac <= 4)));
                if (call <= 3) bump(call, 'the heaters\' or the air handlers\' numbers not rising along the wire, or a stretch out of order', hMacs !== '21,22,23' || aMacs !== '1,2,3,4' || offFit.length > 0);
                else {
                    odd(call, 'the heaters are MAC 21 to 23, rising along the wire three times in four', 3 / 4, hMacs === '21,22,23');
                    odd(call, 'the air handlers are MAC 1 to 4, rising along the wire three times in four', 3 / 4, aMacs === '1,2,3,4');
                    let keep = 0;
                    for (let len = 4; len <= 5; len++) for (let st = 0; st < 16; st++) {
                        let left = 0; for (let q = 0; q < len; q++) if (!dev[idOf((st + q) % 16)].ip) left++;
                        if (left >= 3) keep++;
                    }
                    odd(call, 'in one depot in four a stretch of four or five rooms has its own numbers out of order, if at least three of them still have a MAC', 1 / 4 * keep / 32, offFit.length > 0);
                    if (call === 4) odd(call, 'card 4: in one depot in four like it a stretch is numbered out of order (within 3 points of one in four)', 1 / 4, offFit.length > 0);
                }
                if (call === 1) {
                    let lm = 0; let inOrder = true;
                    W.forEach((id) => { if (dev[id].mac <= lm) inOrder = false; lm = dev[id].mac; });
                    bump(call, 'the MACs not in wire order', !inOrder);
                }

                // Replaced rooms
                const ipIds = Object.keys(ip);
                bump(call, 'a depot whose replaced rooms are not as many as its rules say', call <= 2 ? ipIds.length !== 0 : (call === 6 ? ipIds.length !== 3 : ipIds.length < 1 || ipIds.length > 3));
                bump(call, 'a replaced room the list does not show as one', v.devices.filter((d) => d.ip).length !== ipIds.length);
                if (call <= 2) bump(call, 'an address on the list that is not a MAC', v.devices.some((d) => !/^MAC \d+$/.test(d.address)));
                if (call >= 3 && call <= 5) {
                    odd(call, 'three depots in ten have one room with an IP controller', 0.3, ipIds.length === 1);
                    odd(call, 'four depots in ten have two rooms with an IP controller', 0.4, ipIds.length === 2);
                    odd(call, 'three depots in ten have three rooms with an IP controller', 0.3, ipIds.length === 3);
                }
                ipIds.forEach((id) => {
                    bump(call, 'a replaced room with a MAC, or one that does not stay online', dev[id].status !== 'online' || dev[id].mac !== null);
                    odd(call, call === 6 ? 'nine times in ten a stop at a room with an IP controller shows the splice or the end' : 'three times in four a stop at a room with an IP controller shows the splice or the end',
                        call === 6 ? 0.9 : 0.75, !ip[id].hidden);
                });

                // The break's limits, from the statuses on the screen
                const st = trunk.map((id) => dev[id].status);
                const nOn = st.filter((x) => x === 'online').length;
                bump(call, 'a controller past the break on the trunk online, or one before it offline', st.join(',') !== st.slice().sort((a, b) => (a === b ? 0 : (a === 'online' ? -1 : 1))).join(','));
                bump(call, 'fewer than three on the trunk stay online, or fewer than three go offline', nOn < 3 || st.length - nOn < 3);
                bump(call, 'a break between two hall heaters or two air handlers', finders.length === 2 && (finders.every(isHeaterId) || finders.every(isAHId)));
                bump(call, 'an air handler offline', AHS.some((id) => dev[id].status !== 'online'));

                // Splices
                bump(call, 'a well-hidden splice came apart', deal.at !== null && deal.ip[deal.at].hidden);
                const canTake = ipIds.filter((id) => !ip[id].hidden).filter((id) => {
                    const before = W.slice(0, W.indexOf(id)).filter((x) => !ip[x]).length;
                    return before >= 3 && trunk.length - before >= 3;
                });
                const apart = deal.at !== null;
                bump(call, 'a splice that shows came apart where that leaves fewer than three on the trunk online, or offline', apart && canTake.indexOf(idOf(deal.at)) === -1);
                if (canTake.length) odd(call, call === 6 ? 'on half the calls with a splice that shows and can come apart, one has come apart' : 'on one call in three with a splice that shows and can come apart, one has come apart',
                    call === 6 ? 1 / 2 : 1 / 3, apart);

                // What is said
                bump(call, 'a sentence said where nobody speaks, or none where someone does', v.says.length !== (call <= 4 ? 0 : 1));
                const offSides = ['N', 'E', 'S', 'W'].filter((sd) => v.devices.some((d) => d.status === 'offline' && !isAHId(d.id) && sideOfId(d.id) === sd));
                const findSides = finders.map(sideOfId).filter((sd) => sd !== 'M');
                const rightOff = offSides.filter((sd) => findSides.indexOf(sd) !== -1);
                const wrongOff = offSides.filter((sd) => findSides.indexOf(sd) === -1);
                const both = rightOff.length > 0 && wrongOff.length > 0;
                let trade = null;
                v.says.forEach((q) => {
                    let m;
                    const t = q.text;
                    if ((m = /^I think the trunk comes off the mezzanine and down to the (north|east|south|west) side, but do not hold me to it\.$/.exec(t))) {
                        if (isRoomId(afterBank)) odd(call, 'when they say "I think", they are right nine times in ten', 0.9, SIDEOF[m[1]] === ROOM[afterBank].side);
                        return;
                    }
                    if ((m = /^Another trade had the ceiling open along the (north|east|south|west) side not long ago\.$/.exec(t))) { trade = SIDEOF[m[1]]; return; }
                    let ok;
                    if (t === 'An outfit came back a few years in and re-fed some of the rooms. I could not tell you which ones.') ok = deal.later !== null && call !== 6;
                    else if (t === 'Other than replacing what failed, no outfit has come back and re-fed any of the rooms.') ok = deal.later === null && call !== 6;
                    else if ((m = /^I remember the trunk coming off the mezzanine and down to the (north|east|south|west) side\.$/.exec(t))) ok = isRoomId(afterBank) && ROOM[afterBank].side === SIDEOF[m[1]];
                    else ok = false;   // a sentence of no shape above is one nobody on site says
                    // on call 6 nobody speaks of the later job: a sentence about one is a never-event there
                    bump(call, 'a sentence without "I think" that is not true, or one about a later job on call 6', !ok);
                });
                if (call >= 5) {
                    if (both) odd(call, 'where at least one such side is right and another is wrong, the owner says another trade had the ceiling open along one side on one call in four', 1 / 4, trade !== null);
                    if (trade !== null) {
                        bump(call, 'the owner named a side where no room, or the heater in its hall, is offline', offSides.indexOf(trade) === -1);
                        bump(call, 'the owner said another trade had the ceiling open where no such side is right, or none is wrong', !both);
                        odd(call, 'three times in four the side the owner names is right', 3 / 4, rightOff.indexOf(trade) !== -1);
                    }
                }
            }
        }
        expect(calls).toBe(SEEDS * 6);
        expect(Object.keys(never).length, 'never-events counted').toBeGreaterThan(100);
        expect(Object.keys(never).filter((k) => never[k] !== 0).map((k) => k + ': ' + never[k])).toEqual([]);
        const report = Object.keys(tally).map((name) => {
            const t = tally[name];
            const sd = Math.sqrt(t.v);
            return { name, n: t.n, seen: t.x, rate: t.x / t.n, stated: t.ex / t.n, sd, ok: Math.abs(t.x - t.ex) <= 4 * sd };
        });
        // every numeric odd stated, on every call it is stated on
        expect(report.length).toBe(42);
        expect([1, 2, 3, 4, 5, 6].map((c) => report.filter((r) => r.name.startsWith('call ' + c + ': ')).length), 'odds measured, call by call').toEqual([0, 1, 6, 10, 15, 10]);
        report.forEach((r) => expect(r.n, r.name + ': trials').toBeGreaterThan(150));
        expect(report.filter((r) => !r.ok).map((r) => r.name + ': ' + r.seen + ' of ' + r.n + ' against ' + (r.stated * 100).toFixed(1) + '%')).toEqual([]);
        // The three held to within 3 points as the player sees them.
        const rate = (k) => report.find((r) => r.name === k).rate;
        for (let call = 2; call <= 6; call++) {
            const r = rate('call ' + call + ': nearly three times in four the last room before the heaters is on the side of the first heater reached');
            expect(Math.abs(r - 0.729), 'call ' + call + ': the heaters\' side, ' + (r * 100).toFixed(1) + '%').toBeLessThanOrEqual(0.03);
        }
        const seam = rate('call 5: over half the time the rooms\' numbering starts at the trunk\'s first room; otherwise at any other room');
        expect(Math.abs(seam - 0.531), 'the rooms\' numbering, ' + (seam * 100).toFixed(1) + '%').toBeLessThanOrEqual(0.03);
        const card4 = rate('call 4: card 4: in one depot in four like it a stretch is numbered out of order (within 3 points of one in four)');
        expect(Math.abs(card4 - 0.25), 'card 4, ' + (card4 * 100).toFixed(1) + '%').toBeLessThanOrEqual(0.03);
    });

    // ── 7 ──────────────────────────────────────────────────────────────
    // Seeds 1 to 80, every call: after 0 to 6 stops of each walker, a call
    // to the boss (the call's own kind), his answer rebuilt here from the
    // wire and the log; a second call at once; a further stop and a third.
    // Then, on every call where he names, the nowhere-left case built by
    // hand; and on each call played, a boss who names is counted at most
    // once.
    test('7: the boss: his answer is the wire\'s, he costs his price, and a free call is free', () => {
        test.setTimeout(90_000);
        const c = checker();
        const n = { ends: 0, name: 0, wire: 0, free: 0, counted: 0, nothing: 0, repeat: 0, named: 0, nowhere: 0, fromAbove: 0, firstAbove: 0, lead: 0, bank: 0, toDead: 0, places: {} };
        const compare = (r, want, s, before, where) => {
            const call = callOf(s);
            c.check(r.kind === want.kind && r.counted === want.counted && r.text === want.text,
                () => where + ': got ' + r.kind + ' ' + r.counted + ' ' + r.text + ' | want ' + want.kind + ' ' + want.counted + ' ' + want.text);
            c.check(r.code === (want.counted ? 'boss' : 'boss-same') && r.solved === false, () => where + ': code');
            if (want.kind === 'wire') {
                c.check(r.from === want.from && r.to === want.to && canon(r.stretch) === canon(want.stretch), () => where + ': the drawing is not the wire');
                c.check(want.stretch.length >= 1 && want.stretch.length <= SPEC_REACH, () => where + ': a drawing of ' + want.stretch.length + ' places');
            } else {
                c.check(r.name === want.name, () => where + ': named ' + r.name + ', want ' + want.name);
                if (want.counted) {
                    const T = truthOf(call.deal);
                    c.check(want.name !== T.L && want.name !== T.F && !(T.ip[want.name] && T.ip[want.name].hidden), () => where + ': he named a box that finds, or one that shows nothing');
                }
            }
            c.check(!/the break|break is/.test(r.text), () => where + ': he speaks of the break');
            // what is free is free, and a counted call costs the price
            c.check(call.paid === before.paid + (want.counted ? 1 : 0) && r.moves === call.stops + SPEC_PRICE * call.paid && call.stops === before.stops,
                () => where + ': the count after a call');
            const v = NT.view(s);
            c.check(v.moves.total === call.stops + SPEC_PRICE * call.paid && v.moves.boss === call.paid && v.boss.calls.length === call.paid, () => where + ': the view\'s count');
            // no sentence of his says the trunk "ends there", and nothing he
            // said carries an `ends`: not his answer, not what the view keeps
            // of it, not a drawing marks(view) gives
            const has = (o) => Object.prototype.hasOwnProperty.call(o, 'ends');
            if (/ends there/.test(r.text) || has(r) || v.boss.calls.some(has) || NT.marks(v).drawn.some(has)) n.ends++;
            if (want.counted) {
                const said = v.boss.calls[v.boss.calls.length - 1];
                c.check(said.text === r.text && said.after === before.log, () => where + ': the view does not keep what he said');
            }
            n[want.kind]++;
            if (want.counted) n.counted++; else n.free++;
            if (r.text === SPEC_BOSS_NOTHING) n.nothing++;
            if (r.text === SPEC_BOSS_NAMED) n.named++;
            if (r.text === SPEC_BOSS_NOWHERE) n.nowhere++;
            if (/That is where I would read the trunk/.test(r.text)) n.repeat++;
            if (/^The boss: "From above /.test(r.text)) n.fromAbove++;
            if (/ the trunk runs above /.test(r.text)) n.firstAbove++;
            if (want.kind === 'wire' && want.counted) {
                n.places[want.stretch.length] = (n.places[want.stretch.length] || 0) + 1;
                if (want.lead) n.lead++; if (want.toDead) n.toDead++;
                if (!want.lead && (want.from === AHS[0] || want.from === AHS[3])) n.bank++;
            }
        };
        // A boss who names is counted at most once a call, read off his
        // answers alone, not off the call's own record of them that
        // specBoss reads. `twice` lists where a second naming answer was
        // counted on one call; `afterNamed` counts his answers given after
        // a counted one, so the check is not empty.
        const namedPaid = new Map();
        const twice = [];
        let afterNamed = 0;
        const callBoss = (s, c0, where) => {
            const call = callOf(s);
            const before = { paid: call.paid, stops: call.stops, log: call.log.length };
            const want = specBoss(truthOf(call.deal), plain(call), c0, NT.marks(NT.view(s)));
            const r = NT.boss(s);
            compare(r, want, s, before, where);
            if (r.kind === 'name') {
                const paid = namedPaid.get(s) || 0;
                if (paid) afterNamed++;
                if (r.counted) {
                    namedPaid.set(s, paid + 1);
                    if (paid) twice.push(where);
                }
            }
            return r;
        };
        for (let seed = 1; seed <= 80; seed++) {
            const deals = dealsOf(seed);
            const knows = [];
            deals.forEach((deal, ci) => {
                knows.push(NT.view(oneCall(seed, deal, ci, null)).boss.knows);
                ['follower', 'random'].forEach((who, wi) => {
                    for (let k = 0; k <= 6; k++) {
                        const s = oneCall(seed, deal, ci, null);
                        const rnd = NI.rng((seed * 131 + ci * 17 + k * 7 + wi * 1009) >>> 0);
                        const step = () => { const v = NT.view(s); return NT.act(s, who === 'follower' ? follower(v) : randomPick(v, rnd)); };
                        for (let q = 0; q < k && !callOf(s).solved; q++) step();
                        if (callOf(s).solved) continue;
                        const where = 'seed ' + seed + ' call ' + (ci + 1) + ' ' + who + ' after ' + k;
                        callBoss(s, ci, where + ', first call');
                        callBoss(s, ci, where + ', at once again');
                        const r = step();
                        if (r.code === 'found') continue;
                        callBoss(s, ci, where + ', after a further stop');
                        // and the stop he named, then a call
                        const named = callOf(s).boss.filter((b) => b.kind === 'name');
                        if (named.length && callOf(s).stopped.indexOf(named[0].name) === -1) {
                            const r2 = NT.act(s, named[0].name);
                            c.check(r2.code === 'live' || r2.code === 'dead', () => where + ': the named stop did not read the trunk: ' + r2.code);
                            callBoss(s, ci, where + ', after the named stop');
                        }
                    }
                });
                // Nowhere left: on a call where he names, a stop at every place
                // that shows the trunk and does not find, then a call: free,
                // and only where he has not named before.
                if (!SPEC_BOSS_KNOWS[ci]) {
                    const T = truthOf(deal);
                    const iL = T.W.indexOf(T.L); const iF = T.W.indexOf(T.F);
                    const everywhere = T.W.filter((id, i) => (i < iL || i > iF) && !(T.ip[id] && T.ip[id].hidden));
                    const s = oneCall(seed, deal, ci, null);
                    everywhere.forEach((id) => NT.act(s, id));
                    const where = 'seed ' + seed + ' call ' + (ci + 1) + ', nowhere left';
                    const r = callBoss(s, ci, where);
                    c.check(r.text === SPEC_BOSS_NOWHERE && r.name === null && r.counted === false, () => where + ': ' + r.text);
                    callBoss(s, ci, where + ', again');
                    // the same stops with a name first: the old sentence, never the new one
                    const s2 = oneCall(seed, deal, ci, null);
                    const first = callBoss(s2, ci, where + ' (named first)');
                    everywhere.forEach((id) => NT.act(s2, id));
                    const r2 = callBoss(s2, ci, where + ' (named first), after every stop');
                    c.check(first.counted && r2.text === SPEC_BOSS_NAMED, () => where + ' (named first): ' + r2.text);
                }
            });
            // both kinds in every shift, by the call's own number
            c.check(canon(knows) === canon(SPEC_BOSS_KNOWS), () => 'seed ' + seed + ': who knows the depot ' + canon(knows));
        }
        expect(twice.slice(0, 25), 'a boss who names, counted a second time on one call').toEqual([]);
        expect(afterNamed, 'calls to a boss who names, made after one was counted').toBeGreaterThan(2000);
        finish(c);
        // Every answer came up, and a drawing never shows more than three places.
        expect(n.name).toBeGreaterThan(1000);
        expect(n.wire).toBeGreaterThan(1000);
        for (const k of ['free', 'counted', 'nothing', 'repeat', 'named', 'fromAbove', 'firstAbove', 'lead', 'bank', 'toDead']) expect(n[k], k).toBeGreaterThan(20);
        expect(n.nowhere).toBe(80 * 3 * 2);
        // Three places, or two where the drawing stops at a dead stop next to
        // a splice that came apart: a live stop and a dead one are never
        // neighbours on the wire (the break is between them), so a drawing
        // never shows one place.
        expect(Object.keys(n.places).map(Number).sort()).toEqual([2, 3]);
        // No answer of his says the trunk "ends there", and no call he made
        // or drawing of his carries an `ends`: a drawing from a live stop
        // reaches at most the place before the trunk's last (three on the trunk
        // are offline past the break), and one that leads in ends on a dead stop.
        expect(n.ends).toBe(0);
    });

    // ── 8 ──────────────────────────────────────────────────────────────
    // Seeds 1 to 60, every call, each walker with a call to the boss after
    // a random number of stops: marks(view) after every move.
    test('8: marks(view): every hop two neighbours on the wire, from the view\'s words alone', () => {
        test.setTimeout(60_000);
        const c = checker();
        let hops = 0; const by = { line: 0, boss: 0, find: 0 }; let marked = 0; let manyFits = 0; let findPastHidden = 0;
        const look = (s, T, where) => {
            const v = NT.view(s);
            const m = NT.marks(v);
            marked++;
            c.check(canon(m) === canon(specMarks(v)), () => where + ': marks differ from the view\'s words read here: ' + canon(m) + ' | ' + canon(specMarks(v)));
            c.check(canon(NT.marks(plain(v))) === canon(m), () => where + ': marks through JSON');
            m.hops.forEach((h) => {
                hops++; by[h.by]++;
                const a = T.W.indexOf(h.from); const b = T.W.indexOf(h.to);
                if (h.by === 'find') {
                    c.check(h.from === T.L && h.to === T.F && T.at === null, () => where + ': a find hop that is not the broken cable');
                    c.check(T.W.slice(a + 1, b).every((x) => T.ip[x] && T.ip[x].hidden), () => where + ': a find hop past more than well-hidden splices');
                    if (b > a + 1) findPastHidden++;
                } else c.check(a >= 0 && b === a + 1, () => where + ': a hop by ' + h.by + ' that is not two neighbours on the wire, in order: ' + h.from + '>' + h.to);
            });
            // a hop from a line only where its place fits one box
            m.stops.forEach((st) => {
                const hasHop = m.hops.some((h) => h.by === 'line' && (st.dir === 'out' ? h.from === st.id && h.to === st.fits[0] : h.to === st.id && h.from === st.fits[0]));
                if (st.fits.length === 1) c.check(hasHop || m.hops.some((h) => (h.from === st.id || h.to === st.id) && h.by === 'boss'), () => where + ': a one-box place with no hop');
                else { c.check(!m.hops.some((h) => h.by === 'line' && (h.from === st.id || h.to === st.id) && !m.stops.some((o) => o !== st && o.fits.length === 1 && (o.id === h.from || o.id === h.to))), () => where + ': a hop from a line whose place fits ' + st.fits.length); if (st.fits.length > 1) manyFits++; }
                // the true neighbour is among the boxes the place fits
                if (st.dir) {
                    const i = T.W.indexOf(st.id);
                    c.check(st.fits.indexOf(st.dir === 'out' ? T.W[i + 1] : T.W[i - 1]) !== -1, () => where + ': the true neighbour is not among the fits');
                }
            });
            c.check(m.named.every((id) => id !== T.L && id !== T.F), () => where + ': a named box that finds');
        };
        for (let seed = 1; seed <= 60; seed++) {
            dealsOf(seed).forEach((deal, ci) => {
                const T = truthOf(deal);
                ['follower', 'random'].forEach((who, wi) => {
                    const s = oneCall(seed, deal, ci, null);
                    const rnd = NI.rng((seed * 977 + ci * 31 + wi) >>> 0);
                    const callAt = Math.floor(rnd() * 5);
                    const where = 'seed ' + seed + ' call ' + (ci + 1) + ' ' + who;
                    look(s, T, where + ' at open');
                    for (let k = 0; k < 30; k++) {
                        if (k === callAt || k === callAt + 2) { NT.boss(s); look(s, T, where + ' after a call'); }
                        const v = NT.view(s);
                        const r = NT.act(s, who === 'follower' ? follower(v) : randomPick(v, rnd));
                        look(s, T, where + ' after stop ' + (k + 1));
                        if (r.code === 'found') break;
                    }
                });
            });
        }
        finish(c);
        expect(marked).toBeGreaterThan(3000);
        expect(by.line).toBeGreaterThan(100);
        expect(by.boss).toBeGreaterThan(100);
        expect(by.find).toBeGreaterThan(100);
        expect(manyFits).toBeGreaterThan(100);
        expect(findPastHidden, 'a find hop past a well-hidden splice came up').toBeGreaterThan(0);
    });

    // ── 9 ──────────────────────────────────────────────────────────────
    // Seeds 1 to 150, every call, a random walker that calls the boss at a
    // random stop or never: the five-stops line.
    test('9: the five-stops line comes once a call, with the fifth miss, in the right form', () => {
        test.setTimeout(60_000);
        const c = checker();
        const n = { long: 0, short: 0, past5: 0 };
        for (let seed = 1; seed <= 150; seed++) {
            dealsOf(seed).forEach((deal, ci) => {
                const s = oneCall(seed, deal, ci, null);
                const call = callOf(s);
                const rnd = NI.rng((seed * 7919 + ci) >>> 0);
                const callAt = Math.floor(rnd() * 9);          // 0 to 5: a call after that many stops; 6 to 8: none
                const where = 'seed ' + seed + ' call ' + (ci + 1);
                let notes = 0;
                for (let k = 0; k < 40 && !call.solved; k++) {
                    if (k === callAt) NT.boss(s);
                    const v = NT.view(s);
                    // now and then a repeat stop, which is free and says nothing more
                    if (k > 0 && rnd() < 0.15) {
                        const rr = NT.act(s, v.log[0].device);
                        c.check(rr.code === 'repeat' && rr.note === undefined, () => where + ': a repeat with a note');
                    }
                    const r = NT.act(s, randomPick(NT.view(s), rnd));
                    if (r.note !== undefined) {
                        notes++;
                        c.check(call.stops === 5 && r.code !== 'found' && r.counted, () => where + ': the line came with stop ' + call.stops + ' (' + r.code + ')');
                        const would = NT.boss(plain(s)).counted;
                        const want = call.paid === 0 && would ? SPEC_FIVE : SPEC_FIVE_CALLED;
                        c.check(r.note === want, () => where + ': the line in the wrong form: ' + r.note);
                        if (r.note === SPEC_FIVE) n.long++; else n.short++;
                        c.check(NT.view(s).last.note === r.note, () => where + ': the view\'s last result lost the note');
                    } else if (call.stops === 5 && r.code !== 'found' && r.counted) c.check(false, () => where + ': no line with the fifth miss');
                }
                c.check(notes <= 1, () => where + ': the line came ' + notes + ' times');
                c.check((notes === 1) === (call.stops >= 6 || (call.stops === 5 && !(call.found))), () => where + ': a call past five stops without the line, or the line without one');
                if (call.stops >= 6) n.past5++;
            });
        }
        finish(c);
        expect(n.long).toBeGreaterThan(50);
        expect(n.short).toBeGreaterThan(50);
        // The short line where no call has been counted but one made now
        // would not be (every hop he would draw already on the plan) does not
        // come up here, nor on any of seeds 1 to 400 by hand: the lines would
        // have to place both neighbours of a splice that came apart. Its form
        // is held by `want` above wherever it would.
        // A reading copy (the careful trace's) never gets the line: it is never asked.
        const deal = dealsOf(1)[5];
        const copy = oneCall(1, deal, 5);
        copy.calls[5].nudged = true;
        const T = truthOf(deal);
        T.W.filter((id) => id !== T.L && id !== T.F).slice(0, 6).forEach((id) => expect(NT.act(copy, id).note).toBeUndefined());
    });

    // ── 10 ─────────────────────────────────────────────────────────────
    // Seeds 1 to 40: each call played by the FOLLOWER with a call to the
    // boss at a random stop (or none, or two), settle() after each find.
    // Seeds 41 to 52: the same with no call at all. Then, seeds 1 to 60 by
    // hand: a call to the boss and a find in one stop, against each side of
    // the careful trace's figure and level with it.
    test('10: the score lines and the shift line, with and without calls to the boss', () => {
        test.setTimeout(90_000);
        const c = checker();
        const shapes = {};
        const BANNED = /this screen|pointed|somewhere else|put the break|likeliest wire on/;
        const playShift = (seed, policy) => {
            const sh = NT.newShift(4, seed);
            const rnd = NI.rng((seed * 104729) >>> 0);
            const recs = [];
            for (let ci = 0; ci < 6; ci++) {
                const where = 'seed ' + seed + ' call ' + (ci + 1);
                const when = policy === 'none' ? -1 : Math.floor(rnd() * 8);        // 0 to 5: a call after that many stops; 6, 7: none
                const twice = rnd() < 0.3;
                let k = 0;
                for (;;) {
                    if (k === when || (twice && k === when + 2)) NT.boss(sh);
                    const r = NT.act(sh, follower(NT.view(sh)));
                    k++;
                    if (r.code === 'found') {
                        c.check(!/ (One stop|\d+ stops)\./.test(r.text) && !/careful trace|boss/.test(r.text), () => where + ': a find that carries a score');
                        break;
                    }
                }
                const call = callOf(sh);
                const st = NT.settle(sh);
                const rec = { m: call.stops, b: call.paid, p: st.par };
                recs.push(rec);
                c.check(Number.isInteger(st.par) && st.par >= 1 && st.par <= 23, () => where + ': par ' + st.par);
                c.check(st.score === specScore(rec.m, rec.b, rec.p), () => where + ': ' + st.score + ' | want ' + specScore(rec.m, rec.b, rec.p));
                c.check(NT.view(sh).score === st.score && NT.view(sh).par === st.par, () => where + ': the view\'s score');
                c.check(!BANNED.test(st.score), () => where + ': a claim about what a sketch or the screen showed');
                if (rec.b > 0) {
                    // a call that used the boss is never set level with the careful trace, and never called clean
                    c.check(!/the same|clean|level/i.test(st.score) && /never calls\.$/.test(st.score), () => where + ': ' + st.score);
                    shapes[(rec.b === 1 ? 'a call' : 'calls') + (rec.m + rec.b === rec.p ? ', total equal to par' : (rec.m + rec.b < rec.p ? ', total under par' : ''))] = true;
                } else {
                    c.check(!/boss|never calls/.test(st.score), () => where + ': a score with no call that names the boss');
                    shapes[(rec.m === 1 ? 'One stop' : 'N stops') + (rec.m === rec.p ? ', the same' : (rec.m < rec.p ? ', fewer' : ', more (advice)'))] = true;
                }
                if (ci < 5) {
                    c.check(st.shift === null, () => where + ': a shift line before the sixth call');
                    c.check(NT.nextCall(sh).code === 'next', () => where + ': Next');
                } else {
                    const want = specShift(recs);
                    c.check(st.shift === want, () => 'seed ' + seed + ': ' + st.shift + ' | want ' + want);
                    const nx = NT.nextCall(sh);
                    c.check(nx.code === 'shift-done' && nx.text === want, () => 'seed ' + seed + ': the shift-done line');
                    // the three pair figures add up to the total the line gives
                    const m = /^Shift done: 6 calls in (\d+) stops(?: and (?:a call|(\d+) calls) to the boss, (\d+) in all:|\.) (\d+) on calls 1 and 2, (\d+) on calls 3 and 4, (\d+) on calls 5 and 6\. A careful trace of these six takes (\d+)(?: and never calls)?: (\d+), (\d+) and (\d+)\.$/.exec(st.shift || '');
                    if (c.check(!!m, () => 'seed ' + seed + ': a shift line in no known shape: ' + st.shift)) {
                        const total = m[3] !== undefined ? Number(m[3]) : Number(m[1]);
                        c.check(Number(m[4]) + Number(m[5]) + Number(m[6]) === total, () => 'seed ' + seed + ': the pairs do not add up to ' + total);
                        c.check(Number(m[8]) + Number(m[9]) + Number(m[10]) === Number(m[7]), () => 'seed ' + seed + ': the careful trace\'s pairs do not add up');
                        const boss = recs.reduce((a, r) => a + r.b, 0);
                        c.check((m[3] !== undefined) === (boss > 0) && /never calls/.test(st.shift) === (boss > 0), () => 'seed ' + seed + ': the shift line and the calls to the boss');
                        shapes['shift ' + (boss ? 'with calls' : 'without calls')] = true;
                    }
                }
            }
        };
        for (let seed = 1; seed <= 40; seed++) playShift(seed, 'random');
        for (let seed = 41; seed <= 52; seed++) playShift(seed, 'none');
        finish(c);
        expect(Object.keys(shapes).sort()).toEqual(['N stops, fewer', 'N stops, more (advice)', 'N stops, the same', 'One stop, fewer', 'One stop, the same',
            'a call', 'a call, total under par', 'calls', 'shift with calls', 'shift without calls'].sort());
        // A call that used the boss, built by hand on either side of the
        // careful trace and level with it: a call to the boss, then a stop at
        // the break's live end, a total of 2 in all. Never "the same".
        const sides = {};
        for (let seed = 1; seed <= 60 && Object.keys(sides).length < 3; seed++) {
            dealsOf(seed).slice(0, 5).forEach((deal, ci) => {
                const s = oneCall(seed, deal, ci, null);
                NT.boss(s);
                NT.act(s, idOf(deal.lNode));
                const st = NT.settle(s);
                const side = st.par > 2 ? 'under' : st.par === 2 ? 'level' : 'over';
                if (sides[side]) return;
                sides[side] = true;
                expect(st.score, 'seed ' + seed + ' call ' + (ci + 1) + ', ' + side).toBe(specScore(1, 1, st.par));
                expect(st.score).toBe('One stop and a call to the boss: 2 in all. A careful trace takes ' + st.par + ' here and never calls.');
            });
        }
        expect(Object.keys(sides).sort()).toEqual(['level', 'over', 'under']);
    });

    // ── 11 ─────────────────────────────────────────────────────────────
    // Seeds 1 to 12.
    test('11: no figure before settle(), and nextCall on call 6 fills them', () => {
        test.setTimeout(60_000);
        const c = checker();
        const pars = (sh) => sh.calls.map((x) => x.par);
        for (let seed = 1; seed <= 12; seed++) {
            const where = 'seed ' + seed;
            // Played to the end with no settle(): no par is worked out by
            // newShift, a stop, a call to the boss or nextCall on calls 1 to 5.
            const sh = NT.newShift(4, seed);
            c.check(pars(sh).every((p) => p === null), () => where + ': a par at newShift');
            for (let ci = 0; ci < 6; ci++) {
                if (ci === 2) NT.boss(sh);
                for (let k = 0; k < 30; k++) {
                    const r = NT.act(sh, follower(NT.view(sh)));
                    c.check(callOf(sh).par === null, () => where + ' call ' + (ci + 1) + ': a par worked out by a stop');
                    if (r.code === 'found') break;
                }
                const v = NT.view(sh);
                c.check(v.par === null && v.score === null, () => where + ' call ' + (ci + 1) + ': a figure on a closed call nobody settled');
                if (ci < 5) { NT.nextCall(sh); c.check(pars(sh).every((p) => p === null), () => where + ': a par worked out by nextCall'); }
            }
            const done = NT.nextCall(sh);
            c.check(pars(sh).every((p) => Number.isInteger(p) && p >= 1), () => where + ': nextCall on call 6 left a figure out');
            // the figures it filled are the ones settle() works out
            const ref = NT.newShift(4, seed);
            const want = [];
            for (let ci = 0; ci < 6; ci++) { ref.index = ci; NT.settle(ref); want.push(ref.calls[ci].par); }
            c.check(canon(pars(sh)) === canon(want), () => where + ': nextCall filled other figures');
            c.check(done.code === 'shift-done' && done.text.indexOf('A careful trace of these six takes ' + want.reduce((a, b) => a + b, 0)) !== -1, () => where + ': ' + done.text);
            // after it, every closed call's view shows its figure and its score
            for (let ci = 0; ci < 6; ci++) { sh.index = ci; const v = NT.view(sh); c.check(v.par === want[ci] && typeof v.score === 'string', () => where + ' call ' + (ci + 1) + ': no figure after nextCall'); }
            // settle() while open keeps the figure and shows nothing; the find then shows it with no second settle()
            const t = NT.newShift(4, seed);
            t.index = 4;
            const st = NT.settle(t);
            c.check(canon(st) === canon({ par: null, score: null, shift: null }) && t.calls[4].par === want[4], () => where + ': settle on an open call');
            c.check(NT.view(t).par === null && NT.view(t).score === null, () => where + ': the figure shows while the call is open');
            NT.act(t, idOf(NT.truth(t).lNode));
            c.check(NT.view(t).par === want[4] && NT.view(t).score === specScore(1, 0, want[4]), () => where + ': the figure kept from the open call does not show once closed');
            // settle() on call 6 fills any figure not asked for
            const u = NT.newShift(4, seed);
            u.index = 5;
            NT.act(u, idOf(NT.truth(u).lNode));
            const s6 = NT.settle(u);
            c.check(canon(pars(u)) === canon(want) && typeof s6.shift === 'string', () => where + ': settle on call 6 did not fill the shift\'s figures');
        }
        finish(c);
    });

    // ── 12 ─────────────────────────────────────────────────────────────
    // Seeds 1 to 60.
    test('12: the yardstick: a careful trace\'s totals, and calling the boss first costs more', () => {
        test.setTimeout(60_000);
        const totals = []; const byCall = [0, 0, 0, 0, 0, 0]; const first = [0, 0, 0, 0, 0, 0];
        for (let seed = 1; seed <= 60; seed++) {
            const sh = NT.newShift(4, seed);
            let t = 0;
            for (let ci = 0; ci < 6; ci++) { sh.index = ci; NT.settle(sh); t += sh.calls[ci].par; byCall[ci] += sh.calls[ci].par; }
            totals.push(t);
            // calling first: one call to the boss before the first stop, then the FOLLOWER (which goes by what he said)
            const a = NT.newShift(4, seed);
            for (let ci = 0; ci < 6; ci++) {
                a.index = ci;
                const r = NT.boss(a);
                expect(r.counted, 'seed ' + seed + ' call ' + (ci + 1) + ': a first call is always taken').toBe(true);
                for (let k = 0; k < 30; k++) if (NT.act(a, follower(NT.view(a))).code === 'found') break;
                first[ci] += callOf(a).stops + SPEC_PRICE * callOf(a).paid;
            }
        }
        expect(totals).toEqual(PERSON_TOTALS);
        expect(totals.reduce((a, b) => a + b, 0)).toBe(PERSON_TOTAL);
        expect(byCall).toEqual(PERSON_BY_CALL);
        expect(first).toEqual(CALLING_FIRST_BY_CALL);
        // On every call of the ladder, calling first costs more than the careful trace takes.
        for (let ci = 0; ci < 6; ci++) expect(first[ci], 'call ' + (ci + 1)).toBeGreaterThan(byCall[ci]);
    });

    // ── 13 ─────────────────────────────────────────────────────────────
    test('13: describe, name, nextShift, the opening seed, and a shift of the wrong shape', () => {
        test.setTimeout(60_000);
        const s = NT.newShift(4, 3440);
        // describe: the old readout's shape and words, for a depot box.
        expect(plain(NT.describe(s, null))).toEqual({ id: null, act: { label: 'Pick a controller', enabled: false } });
        expect(plain(NT.describe(s, 'UH-1'))).toEqual({ id: 'UH-1', level: null, strong: 'Hall heater UH-1', rest: ' · MAC 21 · ', status: 'offline',
            act: { label: 'Stop at UH-1', enabled: true } });
        expect(plain(NT.describe(s, '108'))).toEqual({ id: '108', level: null, strong: 'Room 108', rest: ' · MAC 5 · ', status: 'online',
            act: { label: 'Stop at 108', enabled: true } });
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
        const unworded = [['Object.create(null)', Object.create(null)],
            ['toString and valueOf return objects', { toString() { return {}; }, valueOf() { return {}; } }]];
        for (const [what, id] of unworded) {
            const before = JSON.stringify(s);
            expect(() => NT.act(s, id), 'act ' + what).toThrow(/^NetworkTrace: no device /);
            expect(() => NT.describe(s, id), 'describe ' + what).toThrow(/^NetworkTrace: no device /);
            expect(() => NT.name(s, id), 'name ' + what).toThrow(/^NetworkTrace: no name /);
            expect(JSON.stringify(s), 'the shift after ' + what).toBe(before);
        }
        // name: as on Level 1, in Level 4's own sentence; free; the closed call's line once closed.
        const level1 = NI.name(NI.newShift(1, NI.OPENING[1]), 'break');
        const r = NT.name(s, 'break');
        expect(plain(r)).toEqual({ code: 'no-names', counted: false, text: 'This level has one kind of problem, a break in the trunk. Go and find it.', reason: '' });
        expect(level1.text, 'Level 1 keeps its own sentence').toBe('This level has one kind of problem, a break in a cable. Go and find it.');
        // Every name in the game has that answer here, the whole-trunk
        // name Level 3 offers among them (codebase-issues #360).
        const ids = plain(NI.NAMES).map((n) => n.id);
        expect(ids, 'the whole-trunk name is one of them').toContain('whole');
        for (const id of ids) expect(plain(NT.name(s, id)), 'name ' + id).toEqual(plain(r));
        expect(NT.view(s).moves.total).toBe(0);
        expect(plain(NT.view(s).last)).toEqual(plain(r));
        expect(() => NT.name(s, 'nonsense')).toThrow('NetworkTrace: no name nonsense in this game');
        // a call to the boss is not kept as the last result
        NT.boss(s);
        expect(plain(NT.view(s).last)).toEqual(plain(r));
        NT.act(s, '113');
        expect(plain(NT.name(s, 'alone'))).toEqual({ code: 'done', counted: false, text: 'This call is closed. The break is between 112 and 113.', reason: '' });
        expect(plain(NT.describe(s, null)).act).toEqual({ label: 'This call is closed', enabled: false });
        expect(plain(NT.describe(s, '101')).act).toEqual({ label: 'This call is closed', enabled: false });
        // nextShift: never the first screen just played; null or another kind of prev is no prev; no figure worked out.
        const first = NT.newShift(4, 5);
        const again = NT.nextShift(4, 5, first);
        expect(again.seed).not.toBe(5);
        expect(canon(NT.view(again).devices)).not.toBe(canon(NT.view(first).devices));
        expect(canon(NT.nextShift(4, 5, null))).toBe(canon(first));
        expect(canon(NT.nextShift(4, 5, NI.newShift(1, 9)))).toBe(canon(first));
        expect(canon(again)).toBe(canon(NT.newShift(4, again.seed)));
        expect(again.calls.every((x) => x.par === null), 'nextShift works out no figure').toBe(true);

        // The opening seed shows the ladder. The FOLLOWER takes 1, 1, 2, 3,
        // 5 and 8 stops on its six calls and the careful trace 1, 1, 2, 1, 3
        // and 2; what each card says is new is on that call's wire.
        const fol = []; const per = [];
        const f = NT.newShift(4, NT.OPENING[4]);
        for (let ci = 0; ci < 6; ci++) {
            let k = 0;
            for (;;) { k++; if (NT.act(f, follower(NT.view(f))).code === 'found') break; }
            fol.push(k);
            per.push(NT.settle(f).par);
            if (ci < 5) NT.nextCall(f);
        }
        expect(fol).toEqual([1, 1, 2, 3, 5, 8]);
        expect(per).toEqual([1, 1, 2, 1, 3, 2]);
        const d = dealsOf(NT.OPENING[4]);
        const hi = (deal) => deal.W.map(idOf).findIndex(isHeaterId);
        expect(hi(d[0]), 'call 1: the heater run after the last room').toBe(20);
        expect(hi(d[1]) < 20 && isRoomId(idOf(d[1].W[hi(d[1]) + 3])), 'call 2: the heater run between two rooms').toBe(true);
        const ips = Object.keys(d[2].ip).map((p) => d[2].ip[p].hidden);
        expect(ips.length >= 2 && ips.some((h) => h) && ips.some((h) => !h), 'call 3: a replaced room in view and one well hidden').toBe(true);
        expect(d[3].noRhyme, 'call 4: a stretch of rooms numbered out of order').not.toBeNull();
        expect(d[4].later, 'call 5: a later job').not.toBeNull();
        expect(d[5].later !== null && Object.keys(d[5].ip).length === 3, 'call 6: a later job and three replaced rooms').toBe(true);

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
        expect(plain(NT.PLAN.panel)).toEqual({ id: 'PANEL', x: 3.5, y: 3.2, label: 'the panel in the bay' });
        expect(plain(NT.PLAN.sides)).toEqual({ N: 'north', E: 'east', S: 'south', W: 'west' });

        // A Level 4 shift of the wrong shape is refused by name, by every
        // entry that takes one; nextShift reads one as no prev.
        const bad = [{ level: 4 }, { level: 4, index: 9, calls: [] }, { level: 4, index: 0, calls: [1, 2, 3] }, { level: 4, index: 0.5, calls: [0, 1, 2, 3, 4, 5] }];
        bad.forEach((x) => {
            expect(() => NT.view(x)).toThrow('NetworkTrace: not a shift');
            expect(() => NT.act(x, '101')).toThrow('NetworkTrace: not a shift');
            expect(() => NT.boss(x)).toThrow('NetworkTrace: not a shift');
            expect(() => NT.settle(x)).toThrow('NetworkTrace: not a shift');
            expect(() => NT.nextCall(x)).toThrow('NetworkTrace: not a shift');
            expect(() => NT.describe(x, '101')).toThrow('NetworkTrace: not a shift');
            expect(() => NT.name(x, 'break')).toThrow('NetworkTrace: not a shift');
            expect(() => NT.truth(x)).toThrow('NetworkTrace: not a shift');
            expect(canon(NT.nextShift(4, 1, x))).toBe(canon(NT.newShift(4, 1)));
        });
        // A shift that passes the check but is broken inside is outside the
        // contract, and when act throws on it the shift is as it was. Here
        // call 1 has lost its deal.
        const broken = NT.newShift(4, 1);
        delete broken.calls[0].deal;
        const before = JSON.stringify(broken);
        expect(() => NT.act(broken, '101')).toThrow();
        expect(JSON.stringify(broken), 'the shift after act threw').toBe(before);
    });

    // ── 14 ─────────────────────────────────────────────────────────────
    // The rule "The list" against what the list holds, on every call of
    // seeds 1 to 60: the controllers offline now, each with its address,
    // in the view's list, and the rest only counted, so a replaced room
    // (always online) is never listed. And card 5's start of the rooms'
    // numbering in the numbers rule's own words, held against the deal of
    // call 5 at seeds 1 to 2,000: where the numbering starts at the
    // trunk's first room, that room is MAC 5 when the numbers rise the way
    // the wire runs and 20 when they run against it, but where the room
    // was replaced or is in the stretch out of order.
    test('14: the list rule says what the list holds, and card 5 gives the first room\'s MAC as the numbers rule does', () => {
        test.setTimeout(60_000);
        const c = checker();
        for (let seed = 1; seed <= 60; seed++) {
            const sh = NT.newShift(4, seed);
            for (let ci = 0; ci < 6; ci++) {
                sh.index = ci;
                const v = plain(NT.view(sh));
                const where = 'seed ' + seed + ' call ' + (ci + 1);
                const rule = v.rules[v.heads.indexOf('The list')];
                c.check(rule === (ci < 2 ? R_LIST_MAC : R_LIST), () => where + ': ' + rule);
                c.check(!/online or offline/.test(rule) && /every controller offline now/.test(rule) && /then how many are online/.test(rule),
                    () => where + ': the rule says the list holds more than it does: ' + rule);
                const off = v.devices.filter((d) => d.status === 'offline');
                c.check(canon(v.lists.offline.items) === canon(off.map((d) => ({ id: d.id, short: d.short, address: d.address }))),
                    () => where + ': the list is not every controller offline, with its address');
                c.check(v.lists.online === (v.devices.length - off.length) + ' controllers are online.', () => where + ': the count of the rest');
                c.check(v.lists.offline.items.every((x) => /^MAC \d+$/.test(x.address)), () => where + ': a listed address that is not a MAC');
                c.check(v.devices.filter((d) => d.ip).every((d) => d.status === 'online'), () => where + ': a replaced room offline');
            }
        }
        finish(c, 60 * 6 * 6);

        const paren = '(it is MAC 5, or 20 if the numbers run against the wire, exceptions aside)';
        expect(R_NUMBERS_5).toContain('starts at the trunk\'s first room ' + paren);
        expect(SPEC_CALLS[4].card).toContain('starts at the trunk\'s first room ' + paren + ', otherwise at any other room');
        const s5 = NT.newShift(4, 1);
        s5.index = 4;
        expect(NT.view(s5).card).toBe(SPEC_CALLS[4].card);
        const n = { first: 0, with: 0, against: 0, replaced: 0, outOfOrder: 0 };
        const d = checker();
        for (let seed = 1; seed <= 2000; seed++) {
            const deal = dealsOf(seed)[4];
            const first = deal.k;
            d.check(deal.R[0] === first, () => 'seed ' + seed + ': the trunk\'s first room is not the first crew\'s first room');
            // the numbering starts at the first room: the seam is the edge the trunk enters it by
            const entry = deal.d === 1 ? (first + 15) % 16 : first;
            if (deal.seamEdge !== entry) continue;
            n.first++;
            if (deal.ip[first]) { n.replaced++; continue; }
            if (deal.noRhyme && deal.noRhyme.indexOf(first) !== -1) { n.outOfOrder++; continue; }
            const want = deal.numDir === deal.d ? 5 : 20;
            if (want === 5) n.with++; else n.against++;
            d.check(deal.mac[first] === want, () => 'seed ' + seed + ': the first room is MAC ' + deal.mac[first] + ', not ' + want);
        }
        finish(d, 2000 + n.with + n.against);
        // each case the card's words cover is dealt
        expect(n.with).toBeGreaterThan(100);
        expect(n.against).toBeGreaterThan(50);
        expect(n.replaced + n.outOfOrder, 'the exceptions are dealt').toBeGreaterThan(20);
    });

    // ── 15 ─────────────────────────────────────────────────────────────
    // view().boss.nowhere is true exactly when a call to the boss now
    // would be his free BOSS_NOWHERE: seeds 1 to 40, every call, stops at
    // every box where a stop does not find (but a replaced room whose
    // splice is well hidden), in list order, with the view read before
    // each stop and after the last; a call to the boss made on a copy of
    // the shift, so the shift itself is not changed. And nowhere is false
    // on a closed call, and (seed 1) once he has named someone.
    test('15: the view says when the boss has nobody left to name, and only then', () => {
        test.setTimeout(60_000);
        const c = checker();
        let seen = 0;
        for (let seed = 1; seed <= 40; seed++) {
            const sh = NT.newShift(4, seed);
            for (let ci = 0; ci < 6; ci++) {
                const deal = NT.truth(sh);
                const miss = SPEC_IDS.filter((id, i) => i !== deal.lNode && i !== deal.fNode && !(deal.ip[i] && deal.ip[i].hidden) &&
                    !(deal.at !== null && i === deal.at));
                const look = (where) => {
                    const v = plain(NT.view(sh));
                    const r = NT.boss(plain(sh));
                    const free = !r.counted && r.text === SPEC_BOSS_NOWHERE;
                    c.check(typeof v.boss.nowhere === 'boolean' && v.boss.nowhere === free, () => where + ': nowhere ' + v.boss.nowhere + ', the boss says ' + r.text);
                    if (free) seen++;
                    return v.boss.nowhere;
                };
                const where = 'seed ' + seed + ' call ' + (ci + 1);
                for (const id of miss) {
                    look(where + ' before a stop at ' + id);
                    const r = NT.act(sh, id);
                    if (r.code === 'found') break;
                }
                const last = look(where + ' after the misses');
                c.check(last === !SPEC_BOSS_KNOWS[ci], () => where + ': after every miss, nowhere is ' + last);
                if (!SPEC_BOSS_KNOWS[ci] && seed === 1) {
                    // a counted name first: from then on he has named someone
                    const fresh = plain(NT.newShift(4, 1));
                    fresh.index = ci;
                    NT.boss(fresh);
                    c.check(plain(NT.view(fresh)).boss.nowhere === false, () => where + ': nowhere after a counted name');
                }
                NT.act(sh, SPEC_IDS[deal.lNode]);
                c.check(plain(NT.view(sh)).boss.nowhere === false, () => where + ': nowhere on a closed call');
                // not past call 6: nextCall there works out every call's careful trace
                if (ci < 5) NT.nextCall(sh);
            }
        }
        finish(c);
        expect(seen, 'the boss with nobody left was reached').toBeGreaterThanOrEqual(40 * 3);
    });
});
