// Engine-direct tests for /scripts/bus-isolation-engine.js — the rules of
// the find-the-fault game on /education/bus-section-isolation.html. Lives
// under tests/*.spec.js so the same `npm test` (Playwright) runner picks
// it up: Playwright workers are Node processes, and the `page` fixture is
// simply unused here. Same vm loader as psychro-engine.spec.js and
// point-arbitration.spec.js — the engine ends in
// `const BusIsolation = (function () { … })();` plus a window guard, so a
// trailing `; BusIsolation;` makes runInNewContext hand the engine back.
//
// WHY THIS FILE CARRIES SO MUCH OF THE WEIGHT. The page is a listed
// lesson, so smoke, responsive and contrast-sweep walk it through
// tests/pages.js, but they only load it; none of them plays a job. And
// every sentence the game prints is instructional prose: "Dead trunk on
// both sides of 212" is a claim about the model's state that a reader will
// act on. The engine writes those sentences beside the rule they report,
// which is what lets this file check them — not by comparing the engine to
// itself, but against an ORACLE written here in room terms, straight from
// the model as the page states it:
//
//   - the trunk visits the rooms in number order, starting at whichever
//     end the supervisor or router is on;
//   - a break puts every room past it, away from the supervisor or router,
//     offline, and leaves the rest online;
//   - a talker makes every connected controller flaky until it is cut off
//     from the supervisor or router's side.
//
// The sweeps are EXHAUSTIVE over the fault space where that is cheap (22
// breaks x 2 kinds, 32 talkers — every job the generator can deal) and
// then repeated over a few hundred seeds, which is the path the page
// actually takes to a job.
//
// The sentence checks PARSE the feedback rather than matching it against
// the template that produced it: a sentence that says "209 to 216 cut off"
// is tested by asking the oracle whether those are the rooms past the
// split. The wording itself is pinned once, by the hand-worked transcripts
// at the bottom.
//
// THE WHY. Every result on a break job also says why (the owner found the
// job 1 break first try by instinct and said that did not drive the point
// home). Job 1 argues from the drawn route; job 2 from the offline list,
// the plan and what the stop itself shows. Each reason is parsed back into
// what it claims — the rooms online as far as where, the way the break
// lies along the route, the rooms of the offline section, the trunk's two
// ends and which of them is the end of the trunk, the edge the break is at,
// the plan neighbour the trunk does not join — and every claim is decided
// by the oracle. The pair sweep
// plays every ordered pair of stops on every break job, so "true in every
// pick order" is checked, not assumed.
//
// THE PLAN. The page draws the rooms round a corridor loop with the
// numbers walking the ring, so 201 and 216 are plan neighbours and also the
// two ends of the trunk. Two job-2 sentences say so ("On the plan 201 is
// next to 216, but the trunk does not join them"). This file checks what
// the model decides about them: the room named is the other end of the
// numbering, the trunk does not join the pair, and that room is online at
// the end of the trunk and offline at the first controller on the trunk.
// That they share a wall on the drawn plan is a fact about the page, and
// tests/bus-section-isolation.spec.js pins it there.
//
// ONE SPLIT AT A TIME, AND WHAT THAT DOES TO THE WORDS. A new split
// rejoins the trunk and opens it at the new spot, so a room that was cut
// off one move ago can be connected now and a room that read online can
// read flaky. A sentence that says a room is "still connected", or that the
// connected part "went stable" or is "still flaky", is therefore false in
// most second-split states even when its conclusion is right (an earlier
// draft said exactly that on 28 of the 32 jobs played by the midpoint).
// checkSplitSentence() holds every split sentence to the trunk as it is NOW
// — each named room's status, from the oracle — and refuses the continuity
// words outright. The suspects are the one thing that does carry over, and
// "may still hold the fault" is checked as what it claims: the set only
// shrinks and always contains the talker.

const fs   = require('node:fs');
const path = require('node:path');
const vm   = require('node:vm');
const { test, expect } = require('@playwright/test');

const ENGINE = path.join(__dirname, '..', 'html', 'scripts', 'bus-isolation-engine.js');

function loadEngine() {
    return vm.runInNewContext(fs.readFileSync(ENGINE, 'utf8') + '\n; BusIsolation;', {});
}

// Objects made inside the vm carry that realm's prototypes, which
// toEqual's type check would trip on. Everything the engine returns is
// plain data, so a JSON round trip normalises it.
const plain = (v) => JSON.parse(JSON.stringify(v));

// ── check(): expect()'s shape, without expect()'s bookkeeping ──────────
// Playwright's expect() records every call as a test step and ships it to
// the reporter. That is free in a page spec and ruinous in a sweep: the
// first draft of this file made a few hundred thousand calls, and the
// minimax test below took 4.0 MINUTES with expect() against 1.1 seconds
// with check() (one measurement each, same box, same test body). Thinning
// the seeds until expect() is affordable is not the fix: a sweep cut down
// to fit its assertion library is the opposite of what this file is for.
//
// So the sweeps call check(), which has the same call shape for the
// handful of matchers used here and does nothing but compare and throw.
// A failure still fails the test, with the label naming the case. Each
// sweep then ends on real expect() calls against its own counters, which
// is what proves the loop ran at all.
//
// Equality is by a key-sorted JSON form: everything the engine returns is
// plain data, and this also sidesteps the vm-realm prototype mismatch
// that plain() exists for.
const canon = (v) => JSON.stringify(v, (key, val) => (
    val && typeof val === 'object' && !Array.isArray(val)
        ? Object.keys(val).sort().reduce((o, k) => { o[k] = val[k]; return o; }, {})
        : val));
const show = (v) => (v === undefined ? 'undefined' : canon(v));

// A plain structural comparison, tried first: two JSON passes per check is
// what the enumeration of every flaky state (214,272 picks) spent most of
// its half-minute on. It can only say "equal" where canon() would too, and
// anything it does not call equal still goes to canon(), so the answer is
// canon()'s either way — this is a fast path, not a second definition.
function same(a, b) {
    if (Object.is(a, b)) return true;
    if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    if (Array.isArray(a)) {
        if (a.length !== b.length) return false;
        for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false;
        return true;
    }
    const keys = Object.keys(a);
    if (keys.length !== Object.keys(b).length) return false;
    for (const k of keys) {
        if (!Object.prototype.hasOwnProperty.call(b, k) || !same(a[k], b[k])) return false;
    }
    return true;
}
const equal = (a, b) => same(a, b) || canon(a) === canon(b);

function check(actual, label) {
    // `label` may be a function, so a sweep does not build a string for
    // every one of its passing checks.
    const fail = (verb, expected) => {
        const name = typeof label === 'function' ? label() : label;
        throw new Error((name ? name + '\n' : '') +
            '  expected ' + verb + ': ' + show(expected) + '\n  actual: ' + show(actual));
    };
    const has = (item) => {
        if (typeof actual === 'string') return actual.includes(item);
        const items = Array.from(actual);
        return items.some((x) => same(x, item)) || items.some((x) => canon(x) === canon(item));
    };
    return {
        toBe(expected) { if (!Object.is(actual, expected)) fail('to be', expected); },
        toEqual(expected) { if (!equal(actual, expected)) fail('to equal', expected); },
        toBeNull() { if (actual !== null) fail('to be', null); },
        toContain(item) { if (!has(item)) fail('to contain', item); },
        toHaveLength(n) { if (actual.length !== n) fail('to have length', n); },
        toBeGreaterThan(n) { if (!(actual > n)) fail('to be greater than', n); },
        toBeGreaterThanOrEqual(n) { if (!(actual >= n)) fail('to be at least', n); },
        toBeLessThanOrEqual(n) { if (!(actual <= n)) fail('to be at most', n); },
        not: {
            toBeNull() { if (actual === null) fail('not to be', null); },
            toContain(item) { if (has(item)) fail('not to contain', item); },
        },
    };
}

const SEEDS = 400;
const HEADS = ['low', 'high'];
const BREAK_KINDS = ['layout', 'no-layout'];

// ── The oracle ─────────────────────────────────────────────────────────
// Rooms in the order the trunk reaches them, from the supervisor or router.
function route(headEnd) {
    const rooms = [];
    for (let r = 201; r <= 216; r++) rooms.push(r);
    return headEnd === 'low' ? rooms : rooms.reverse();
}

// What each room should report, from the model alone. `splitPast` is the
// room the trunk is split past on the flaky job (null: trunk whole).
function expectedStatuses(job, splitPast) {
    const order = route(job.headEnd);
    const out = {};
    if (job.fault.type === 'break') {
        order.forEach((room, i) => { out[room] = i >= job.fault.index ? 'offline' : 'online'; });
        return out;
    }
    const talker = order[job.fault.index];
    const cut = splitPast === null ? order.length : order.indexOf(splitPast) + 1;
    const talkerConnected = order.indexOf(talker) < cut;
    order.forEach((room, i) => {
        out[room] = i >= cut ? 'offline' : (talkerConnected ? 'flaky' : 'online');
    });
    return out;
}

function statuses(B, job) {
    const out = {};
    B.view(job).controllers.forEach((c) => { out[c.room] = c.status; });
    return out;
}

// Every fault the generator can deal, by kind.
function everyJob(B, kind) {
    const jobs = [];
    const flaky = kind === 'flaky';
    const lo = flaky ? 0 : B.BREAK_MIN;
    const hi = flaky ? B.ROOM_COUNT - 1 : B.BREAK_MAX;
    for (const headEnd of HEADS) {
        for (let at = lo; at <= hi; at++) jobs.push(() => B.makeJob(kind, headEnd, at));
    }
    return jobs;
}

const range = (text) => {
    const m = /^(\d+)(?: to (\d+))?$/.exec(text);
    if (!m) throw new Error('not a room range: "' + text + '"');
    const from = Number(m[1]);
    const to = m[2] === undefined ? from : Number(m[2]);
    const rooms = [];
    for (let r = from; r <= to; r++) rooms.push(r);
    return rooms;
};

// ── The feedback sentences, checked against the oracle ─────────────────
// Every result on a break job says what the stop shows AND why it matters
// (the owner, on the first draft: finding the job 1 break by instinct
// "doesn't drive home the point since one may not understand why picking
// that worked"). The why is a set of claims — which rooms are online as
// far as where, which way the break lies along the route, which rooms
// make up the offline section, which of the trunk's two end rooms is the end
// of the trunk and which edge the break is at — and each one is decided
// here by the oracle, never by the engine. Job 1 (the layout) argues from
// the drawn route; job 2 (no layout) argues from the offline list, the
// plan and what the stop shows, so its templates are separate and each is
// accepted only on its own kind of job.

// The offline rooms of a break job, low to high, from the oracle.
function offlineRooms(job) {
    const st = expectedStatuses(job, null);
    return Object.keys(st).map(Number).filter((r) => st[r] === 'offline').sort((a, b) => a - b);
}

// A room's neighbours on the TRUNK, in room order (there is no room 200 or
// 217): on this floor the trunk runs in room order. On the plan 201 and 216
// are neighbours as well, and the trunk never joins them, so they are not
// in each other's list here.
const besideRooms = (r) => [r - 1, r + 1].filter((n) => n >= 201 && n <= 216);

// The other end of the room numbering, the one plan neighbour that is not a
// trunk neighbour: 216 for 201 and 201 for 216. Any other room has none,
// and asking is a bug in this file, so it throws.
const otherEnd = (r) => {
    if (r === 201) return 216;
    if (r === 216) return 201;
    throw new Error('room ' + r + ' is not an end of the numbering');
};

// A room's neighbours on the PLAN: its trunk neighbours, and for 201 and
// 216 the other one as well, wall to wall with it.
const planBeside = (r) => besideRooms(r).concat(r === 201 || r === 216 ? [otherEnd(r)] : []);

// The WHY that a finding (and every pick after it) prints, checked against
// the oracle. `s` begins with the reason; returns { reason, rest }, `rest`
// being whatever follows it, unread. Throws on a reason it does not know.
const FOUND_REASON = {
    'layout': /^Follow the drawn route from the supervisor or router: every controller as far as (\d+) is online, and every one from (\d+) to the end of the trunk is offline\. On this floor a break cuts off everything past it on the trunk and nothing before it, so it had to be in the span between those two\./,
    'no-layout': /^On this made-up floor the trunk runs in room order, so the offline rooms, (\d+) to (\d+), are one section, and a break cuts off every controller past it, out to the end of the trunk\. The trunk ends at (\d+) or at (\d+), so the end of the trunk is the offline one, (\d+), and the break is at the section's other edge, at (\d+)\./,
};

// The offline rooms are a "section" in every sentence jobs 1 and 2 print,
// the lesson's own word (it is called Bus Section Isolation, and the job
// titles say "a dead section"). An earlier draft called them a "block";
// that word must not come back in any break-job result.
const NOT_ON_BREAK_JOBS = /\bblocks?\b/i;

function checkFoundReason(s, job, text) {
    const order = route(job.headEnd);
    const st = expectedStatuses(job, null);
    const liveSide = order[job.fault.index - 1];
    const deadSide = order[job.fault.index];
    const m = FOUND_REASON[job.kind].exec(s);
    check(m, `a ${job.kind} finding says why, in that job's terms: ${text}`).not.toBeNull();
    const rest = s.slice(m[0].length).replace(/^ /, '');
    if (job.kind === 'layout') {
        const asFar = Number(m[1]);
        const from = Number(m[2]);
        const a = order.indexOf(asFar);
        const b = order.indexOf(from);
        // "Between those two": neighbours along the drawn route.
        check(b, 'the two rooms named are next to each other on the route: ' + text).toBe(a + 1);
        // "Every controller as far as A is online": from the supervisor or
        // router out to A, every one. "Every one from B to the end of the
        // trunk is offline": B out to the end of the trunk, every one.
        check(order.slice(0, a + 1).every((r) => st[r] === 'online'), text).toBe(true);
        check(order.slice(b).every((r) => st[r] === 'offline'), text).toBe(true);
        // And the span between them is the open segment itself.
        check([asFar, from], text).toEqual([liveSide, deadSide]);
        return { reason: m[0], rest };
    }
    const block = offlineRooms(job);
    // "The offline rooms, A to B, are one section": exactly the offline rooms.
    check(range(m[1] + ' to ' + m[2]), 'the section named is the offline list: ' + text).toEqual(block);
    const ends = [Number(m[3]), Number(m[4])];
    const end = Number(m[5]);
    const last = Number(m[6]);
    const edges = [block[0], block[block.length - 1]];
    // "A break cuts off every controller past it, out to the end of the
    // trunk" is the oracle's own rule (expectedStatuses), true on every job
    // whatever the engine says, so nothing here checks it against the
    // oracle again: the section this sentence names is held to the offline
    // rooms above, and the engine's statuses to the rule in 'a break
    // darkens every room past it and no other' (codebase-issues #345).
    // "The trunk ends at A or at B": 201 and 216, in that order on
    // every job, whichever one the supervisor or router feeds; they are
    // the first and the last room on the route.
    check(ends, 'the two end rooms, 201 then 216: ' + text).toEqual([201, 216]);
    check([order[0], order[15]].sort((x, y) => x - y), 'they are the ends of the route: ' + text).toEqual(ends);
    // "So the end of the trunk is the offline one, E": exactly one of 201
    // and 216 is offline on this job, it is E, and it is the last room on
    // the route, chain index 15, at an edge of the section.
    check(ends.filter((r) => st[r] === 'offline'), 'exactly one end offline, the one named: ' + text).toEqual([end]);
    check(order.indexOf(end), 'the end of the trunk is chain index 15: ' + text).toBe(15);
    check(edges, 'the end of the trunk is an edge of the section: ' + text).toContain(end);
    // Never "inside" the section: that is the dead-both result's word for
    // a room strictly between its edges. Asked of the WHOLE result (the
    // find, or the done restatement, as `text` carries it), not of the
    // reason: FOUND_REASON matched the reason word for word, so the reason
    // cannot hold the word, and a check on it could never fail. The rest of
    // the result (the head of the sentence, and the score line, which
    // checkScoreLine reads only after this) is where it could slip in.
    check(/\binside\b/.test(text), 'the find does not say inside: ' + text).toBe(false);
    // "...and the break is at the section's other edge, at L": L is the
    // other edge, and it is one of the two rooms the break is between, the
    // offline one. (That the room across the break is online, and so
    // outside the section, is the oracle's own rule again, true on every
    // job, so it is not checked here.)
    const other = edges[0] === end ? edges[1] : edges[0];
    check(last, 'the last room named is the section\'s other edge: ' + text).toBe(other);
    check(last === end, 'two different edges: ' + text).toBe(false);
    check([liveSide, deadSide], 'the break is at the room named: ' + text).toContain(last);
    check(last, text).toBe(deadSide);
    return { reason: m[0], rest };
}

// Returns 'found' or 'miss' for a break-job sentence, after checking every
// fact it asserts against the oracle. Throws on a sentence it does not
// recognise, so a new template cannot slip past unchecked. With `reason`
// (the result's own reason field) it also checks that field is the WHY
// part of the sentence, verbatim.
function checkStopSentence(text, job, room, reason) {
    const order = route(job.headEnd);
    const pos = order.indexOf(room);
    const toward = pos === 0 ? null : order[pos - 1];
    const away = pos === order.length - 1 ? null : order[pos + 1];
    const st = expectedStatuses(job, null);
    const liveSide = order[job.fault.index - 1];
    const deadSide = order[job.fault.index];
    const layout = job.kind === 'layout';
    const block = offlineRooms(job);
    const edges = [block[0], block[block.length - 1]];
    const body = text.replace(/^You already stopped at (\d+)\. /, (all, r) => {
        check(Number(r), 'the repeat names the room picked').toBe(room);
        return '';
    });
    // Which way along the route the break lies from this room: both rooms
    // beside it are farther from the supervisor or router, or both nearer.
    const breakAway = () => order.indexOf(liveSide) > pos && order.indexOf(deadSide) > pos;
    const breakToward = () => order.indexOf(liveSide) < pos && order.indexOf(deadSide) < pos;
    // A miss ends on its reason.
    const why = (m, tail) => {
        if (reason !== undefined) check(reason, 'the reason field is the end of the sentence: ' + text).toBe(tail);
        return m;
    };
    const kindIs = (want) => check(job.kind, `a ${want} sentence on a ${job.kind} job: ${text}`).toBe(want);

    let m;
    if ((m = /^Found it\. The break is between (\d+) and (\d+)\. (.*)$/.exec(body))) {
        const pair = [Number(m[1]), Number(m[2])];
        check(pair, text).toEqual([Math.min(liveSide, deadSide), Math.max(liveSide, deadSide)]);
        check([liveSide, deadSide], 'a stop finds only a break on one of its own sides')
            .toContain(room);
        const said = checkFoundReason(m[3], job, text);
        if (reason !== undefined) check(reason, 'the reason field: ' + text).toBe(said.reason);
        checkScoreLine(said.rest, job, text);
        return 'found';
    }

    // ── Job 1: argued from the drawn route ──────────────────────────────
    if ((m = /^Live trunk on both sides of (\d+)\. The break is not here\. (The trunk is still live past (\d+), so the break is farther along the route, away from the supervisor or router\.)$/.exec(body))) {
        kindIs('layout');
        check(Number(m[1])).toBe(room);
        check(Number(m[3])).toBe(room);
        check(st[room], text).toBe('online');
        check(toward, 'a room with trunk on both sides is not first on the trunk').not.toBeNull();
        check(st[toward], text).toBe('online');
        // "Still live past it": the next room along the route is online.
        check(st[away], text).toBe('online');
        check(breakAway(), 'the break is farther along the route: ' + text).toBe(true);
        return why('miss', m[2]);
    }
    if ((m = /^(\d+) is the first controller on the trunk: the supervisor or router on one side, live trunk to (\d+) on the other\. The break is not here\. (The trunk is still live past (\d+), so the break is farther along the route, away from the supervisor or router\.)$/.exec(body))) {
        kindIs('layout');
        check(Number(m[1])).toBe(room);
        check(Number(m[4])).toBe(room);
        check(toward, text).toBeNull();
        check(Number(m[2]), text).toBe(away);
        check(st[room], text).toBe('online');
        check(st[away], text).toBe('online');
        check(breakAway(), 'the break is farther along the route: ' + text).toBe(true);
        return why('miss', m[3]);
    }
    if ((m = /^Dead trunk on both sides of (\d+)\. The break is not here\. (The trunk was already dead when it got to (\d+), so the break is back along the route, toward the supervisor or router\.)$/.exec(body))) {
        kindIs('layout');
        check(Number(m[1])).toBe(room);
        check(Number(m[3])).toBe(room);
        check(st[room], text).toBe('offline');
        // "Already dead when it got to it": the room before it on the
        // route is offline too, so the trunk arriving from there is dead.
        check(st[toward], text).toBe('offline');
        check(away, 'a room with trunk on both sides is not the end of the trunk').not.toBeNull();
        check(st[away], text).toBe('offline');
        check(breakToward(), 'the break is back along the route: ' + text).toBe(true);
        return why('miss', m[2]);
    }
    if ((m = /^(\d+) is the end of the trunk: dead trunk toward (\d+), and nothing past it\. (The trunk was already dead when it got to (\d+), so the break is back along the route, toward the supervisor or router, where the dead section starts\.)$/.exec(body))) {
        kindIs('layout');
        check(Number(m[1])).toBe(room);
        check(Number(m[4])).toBe(room);
        check(away, text).toBeNull();
        check(Number(m[2]), text).toBe(toward);
        check(st[room], text).toBe('offline');
        check(st[toward], text).toBe('offline');
        check(breakToward(), 'the break is back along the route: ' + text).toBe(true);
        // "Where the dead section starts" names no room. (That the first
        // offline room along the drawn route is the one beside the break
        // is the oracle's own rule, true on every job whatever the engine
        // says, so it is not checked here.)
        return why('miss', m[3]);
    }

    // ── Job 2: argued from the offline list, the plan and the stop ──────
    if ((m = /^Live trunk on both sides of (\d+)\. The break is not here\. (The break sits between an online room and an offline one, so it is at an edge of the offline section, (\d+) to (\d+)\. (\d+) is not next to that section\.)$/.exec(body))) {
        kindIs('no-layout');
        check(Number(m[1])).toBe(room);
        check(Number(m[5])).toBe(room);
        check(st[room], text).toBe('online');
        check(toward, 'a room with trunk on both sides is not first on the trunk').not.toBeNull();
        check(st[toward], text).toBe('online');
        check(st[away], text).toBe('online');
        // The section named is the offline list. (That the break is at an
        // edge of it, between an online room and an offline one, is the
        // oracle's own rule, true on every job whatever the engine says, so
        // it is not checked again here.)
        check(range(m[3] + ' to ' + m[4]), text).toEqual(block);
        // "Not next to that section": no neighbour of it is offline, along
        // the trunk or on the plan. On the plan 201 and 216 are wall to
        // wall, and one of them is always the end of the trunk, an offline
        // edge, so a live-both stop that ever landed on 201 or 216 would be
        // next to the section and fail here.
        check(besideRooms(room).some((n) => block.includes(n)), text).toBe(false);
        check(planBeside(room).some((n) => block.includes(n)), 'not next to it on the plan either: ' + text).toBe(false);
        return why('miss', m[2]);
    }
    if ((m = /^(\d+) is the first controller on the trunk: the supervisor or router on one side, live trunk to (\d+) on the other\. The break is not here\. (The trunk comes in at (\d+) and runs in room order\. On the plan (\d+) is next to (\d+), but the trunk does not join them\. The first offline room it reaches is (\d+), so the break is next to (\d+)\.)$/.exec(body))) {
        kindIs('no-layout');
        check(Number(m[1])).toBe(room);
        check(Number(m[4])).toBe(room);
        check(toward, text).toBeNull();
        check(Number(m[2]), text).toBe(away);
        check(st[room], text).toBe('online');
        check(st[away], text).toBe('online');
        // "Runs in room order" from this room: it is an end of the floor.
        check([201, 216], text).toContain(room);
        // "On the plan R is next to O, but the trunk does not join them": R
        // is this room, O the other end of the numbering, and on the trunk
        // they are its two ends, nowhere near each other. Here O is the end
        // of the trunk, so it is offline.
        check(Number(m[5]), 'the plan clause names the room picked: ' + text).toBe(room);
        check(Number(m[6]), 'the plan neighbour is the other end of the numbering: ' + text).toBe(otherEnd(room));
        check(Math.abs(order.indexOf(room) - order.indexOf(otherEnd(room))), 'the trunk does not join them: ' + text)
            .toBe(15);
        check(besideRooms(room), text).not.toContain(otherEnd(room));
        check(st[otherEnd(room)], 'the plan neighbour is offline, at the end of the trunk: ' + text).toBe('offline');
        check(order[order.length - 1], text).toBe(otherEnd(room));
        // "The first offline room it reaches", walking in room order away
        // from this end — and the break is beside that room.
        const walk = room === 201 ? route('low') : route('high');
        const first = walk.find((r) => st[r] === 'offline');
        check(Number(m[7]), text).toBe(first);
        check(Number(m[8]), text).toBe(first);
        check([liveSide, deadSide], 'the break is next to the room named: ' + text).toContain(first);
        return why('miss', m[3]);
    }
    if ((m = /^Dead trunk on both sides of (\d+)\. The break is not here\. (A stop inside the offline section cannot say which way the supervisor or router is\. A stop at either edge of it, (\d+) or (\d+), can\.)$/.exec(body))) {
        kindIs('no-layout');
        check(Number(m[1])).toBe(room);
        check(st[room], text).toBe('offline');
        check(st[toward], text).toBe('offline');
        check(away, 'a room with trunk on both sides is not the end of the trunk').not.toBeNull();
        check(st[away], text).toBe('offline');
        // "Inside the offline section": strictly between its two edges.
        check(room > edges[0] && room < edges[1], 'the room is inside the section: ' + text).toBe(true);
        // "Either edge of it, A or B": the two edges, low first. Each one
        // CAN say: one is beside the break (a stop there finds it), the
        // other is the end of the trunk (a stop there says the trunk reaches
        // it through the offline section). That the edges are those two
        // rooms is the oracle's own rule, true on every job, so only the
        // engine's two rooms are checked.
        check([Number(m[3]), Number(m[4])], text).toEqual(edges);
        return why('miss', m[2]);
    }
    if ((m = /^(\d+) is the end of the trunk: dead trunk toward (\d+), and nothing past it\. (On the plan (\d+) is next to (\d+), but the trunk does not join them\. The trunk reaches (\d+) through the offline section, so the break is at the other edge of the section, next to (\d+)\.)$/.exec(body))) {
        kindIs('no-layout');
        check(Number(m[1])).toBe(room);
        // The reason names the room picked, twice...
        check(Number(m[4]), 'the plan clause names the room picked: ' + text).toBe(room);
        check(Number(m[6]), 'the reason names the room picked: ' + text).toBe(room);
        check(away, text).toBeNull();
        check(Number(m[2]), text).toBe(toward);
        check(st[room], text).toBe('offline');
        check(st[toward], text).toBe('offline');
        // "The end of the trunk": the end of the trunk away from the
        // supervisor or router, which is an edge of the offline section.
        check(room, text).toBe(order[order.length - 1]);
        check(edges, text).toContain(room);
        // "On the plan R is next to O, but the trunk does not join them": O
        // is the other end of the numbering, which is the first controller
        // on the trunk, so it is online, and the trunk runs the whole floor
        // between them.
        check(Number(m[5]), 'the plan neighbour is the other end of the numbering: ' + text).toBe(otherEnd(room));
        check(order[0], 'the plan neighbour is first on the trunk: ' + text).toBe(otherEnd(room));
        check(st[otherEnd(room)], 'the plan neighbour is online: ' + text).toBe('online');
        check(besideRooms(room), text).not.toContain(otherEnd(room));
        // ...and "the other edge of the section, next to E": E is the other
        // edge, and it is the offline room beside the break.
        const other = edges[0] === room ? edges[1] : edges[0];
        check(Number(m[7]), text).toBe(other);
        check(deadSide, 'the reason names the room beside the break: ' + text).toBe(other);
        // "Reaches it through the offline section": the room the trunk
        // arrives from lies toward that edge, and every room from here to
        // that edge is offline, which is the whole section.
        check(Math.sign(toward - room), text).toBe(Math.sign(other - room));
        check(range(Math.min(room, other) + ' to ' + Math.max(room, other)), text).toEqual(block);
        return why('miss', m[3]);
    }
    throw new Error('unrecognised stop sentence: "' + text + '"');
}

// The same for the flaky job. `before` is the suspect set the reader could
// already have worked out before this split.
// Words that claim something carried over from the move before. With one
// split open at a time nothing about a room's connection or status does,
// so no split sentence may use them. ("May still hold the fault" is the
// suspects, which do carry over, and is checked on its own terms.)
const CONTINUITY = /\bstill (?:connected|flaky|stable)\b|\bstays?\b|\bstayed\b|\bwent\b|\bremains?\b|\bno longer\b/i;

function checkSplitSentence(text, job, room, before) {
    const order = route(job.headEnd);
    const talker = order[job.fault.index];
    const pos = order.indexOf(room);
    const connectedWant = order.slice(0, pos + 1).sort((a, b) => a - b);
    const cutWant = order.slice(pos + 1).sort((a, b) => a - b);
    check(CONTINUITY.test(text), 'no continuity word in a split sentence: ' + text).toBe(false);
    // The whole of what follows the split's own sentence, nothing before it
    // and nothing after: a template cannot grow a clause this does not read.
    const holding = (s) => {
        const m = /^May still hold the fault: ([\d to]+)\.$/.exec(s);
        check(m, 'an unsolved split ends on what may still hold the fault: ' + text).not.toBeNull();
        const rooms = range(m[1]);
        check(rooms, text).toContain(talker);
        return rooms;
    };
    // The trunk as it is after this pick, from the model alone.
    const now = (splitPast) => expectedStatuses(job, splitPast);

    let m;
    if ((m = /^(\d+) is the last controller on the trunk, so (?:a split past it cuts nothing off\. It still counts as a split\. All 16 controllers are connected and flaky|nothing is cut off past it)\. (.*)$/.exec(text))) {
        check(Number(m[1])).toBe(room);
        check(room, text).toBe(order[order.length - 1]);
        // "Connected and flaky", all sixteen: the trunk is whole, with the
        // talker on it, whatever split was open a move ago.
        check(job.split, text).toBeNull();
        check(Object.values(now(null)).every((st) => st === 'flaky'), text).toBe(true);
        return { after: holding(m[2]), solved: false };
    }
    if ((m = /^The trunk is already split past (\d+)\. (.*)$/.exec(text))) {
        check(Number(m[1])).toBe(room);
        // "Already": the split in place is the one past this room.
        check(job.split === null ? null : order[job.split], text).toBe(room);
        return { after: holding(m[2]), solved: false };
    }
    m = /^Trunk split past (\d+): ([\d to]+) connected, ([\d to]+) cut off\. The connected part is (stable|flaky), (so the troublemaker is in the part cut off|so the troublemaker is in it|which the earlier splits already told you)\. (.*)$/.exec(text);
    if (!m) throw new Error('unrecognised split sentence: "' + text + '"');
    check(Number(m[1])).toBe(room);
    check(range(m[2]), text).toEqual(connectedWant);
    check(range(m[3]), text).toEqual(cutWant);
    const stable = m[4] === 'stable';
    check(stable, text).toBe(cutWant.includes(talker));
    // Room by room, in the present tense: every room the sentence calls
    // connected reports what the sentence says the connected part is, and
    // every room it calls cut off reports offline.
    const st = now(room);
    check(range(m[2]).every((r) => st[r] === (stable ? 'online' : 'flaky')), text).toBe(true);
    check(range(m[3]).every((r) => st[r] === 'offline'), text).toBe(true);
    if (m[5] === 'so the troublemaker is in the part cut off') {
        check(stable, text).toBe(true);
    } else if (m[5] === 'so the troublemaker is in it') {
        check(stable, text).toBe(false);
    } else {
        // "which the earlier splits already told you": every room that
        // could still hold the talker was already on one side of this cut.
        const side = stable ? cutWant : connectedWant;
        check(before.every((r) => side.includes(r)), text).toBe(true);
    }
    const found = /^One controller left: (\d+) is the troublemaker\. (Found in .*)$/.exec(m[6]);
    if (found) {
        check(Number(found[1]), text).toBe(talker);
        checkScoreLine(found[2], job, text);
        return { after: [talker], solved: true };
    }
    const after = holding(m[6]);
    // What is left is exactly what the reader knew, cut down by this split.
    const side = stable ? cutWant : connectedWant;
    check(after, text).toEqual(before.filter((r) => side.includes(r)));
    return { after, solved: false };
}

// A pick after the job is solved. The page prints each result over the
// last, so this sentence has to say again where the fault is and what the
// score was — and say it truly. `first` is the sentence that found it.
const SCORE_TAILS = [
    ', the fewest this job takes.',
    '. Reading the layout first gets it in 1.',
    '. Reading the pattern first gets it in 1.',
    '. Splitting at the midpoint each time gets it in 4.',
    '. Splitting at the midpoint each time takes 4, wherever the troublemaker is.',
    ', on a lucky cut. Splitting at the midpoint each time takes 4, wherever the troublemaker is.',
];

// "Found in N stops…", wherever it is printed: the count is the job's own,
// the unit is the job's, and the rest of the line is the one that count
// earns — 1 is the floor on a break job, 4 is what the midpoint promises on
// the flaky one. Matched to the end of the line.
function checkScoreLine(line, job, text) {
    const m = /^Found in (\d+) (stops?|splits?)(.*)$/.exec(line);
    check(m, 'a score line: ' + text).not.toBeNull();
    const n = Number(m[1]);
    check(n, 'the count quoted is the count: ' + text).toBe(job.stops);
    const unit = job.fault.type === 'break' ? 'stop' : 'split';
    check(m[2], text).toBe(n === 1 ? unit : unit + 's');
    let tail;
    if (job.fault.type === 'break') {
        tail = n === 1 ? SCORE_TAILS[0] : (job.kind === 'layout' ? SCORE_TAILS[1] : SCORE_TAILS[2]);
    } else {
        tail = n > 4 ? SCORE_TAILS[3] : (n === 4 ? SCORE_TAILS[4] : SCORE_TAILS[5]);
    }
    check(m[3], 'the score line fits the count: ' + text).toBe(tail);
}

function checkDoneSentence(text, job, first, reason) {
    const order = route(job.headEnd);
    let m;
    let line;
    if (job.fault.type === 'break') {
        m = /^This job is finished\. The break is between (\d+) and (\d+)\. (.*) New job deals another\.$/.exec(text);
        check(m, 'a finished break job restates the break: ' + text).not.toBeNull();
        const liveSide = order[job.fault.index - 1];
        const deadSide = order[job.fault.index];
        check([Number(m[1]), Number(m[2])], text)
            .toEqual([Math.min(liveSide, deadSide), Math.max(liveSide, deadSide)]);
        // ...and WHY it had to be there, for as long as the finding is on
        // screen: the same reason the finding gave, checked again.
        const said = checkFoundReason(m[3], job, text);
        if (first !== undefined) {
            check(first.includes(' ' + said.reason + ' '), 'the reason is the finding\'s own: ' + text +
                '\n  vs: ' + first).toBe(true);
        }
        if (reason !== undefined) check(reason, 'the reason field: ' + text).toBe(said.reason);
        line = said.rest;
    } else {
        m = /^This job is finished\. (\d+) is the troublemaker\. (Found in .*) New job deals another\.$/.exec(text);
        check(m, 'a finished flaky job restates the troublemaker: ' + text).not.toBeNull();
        check(Number(m[1]), text).toBe(order[job.fault.index]);
        line = m[2];
    }
    checkScoreLine(line, job, text);
    // The whole score line is the one the finding sentence ended on.
    if (first !== undefined) check(first.endsWith(line), text + '\n  vs: ' + first).toBe(true);
    return 'done';
}

// ── Loading ────────────────────────────────────────────────────────────
test.describe('bus-isolation engine: a pure classic script', () => {

    test('loads in a bare vm context and exposes the documented API', () => {
        const B = loadEngine();
        for (const name of ['newJob', 'nextJob', 'makeJob', 'sameFault', 'roomAt', 'indexOf',
            'macOf', 'statusOf', 'view', 'pick', 'method']) {
            expect(typeof B[name], name).toBe('function');
        }
        expect(B.ROOM_COUNT).toBe(16);
        expect(B.FIRST_ROOM).toBe(201);
        expect(B.LAST_ROOM).toBe(216);
        expect(plain(B.KINDS)).toEqual(['layout', 'no-layout', 'flaky']);
        expect(B.HEAD_NAME).toBe('the supervisor or router');
        expect(plain(B.BEST)).toEqual({ 'layout': 1, 'no-layout': 1, 'flaky': 4 });
        expect(plain(B.METHOD_MAX)).toEqual({ 'layout': 1, 'no-layout': 2, 'flaky': 4 });
    });

    test('creates exactly one global on a window, and nothing else', () => {
        const ctx = { window: {} };
        vm.runInNewContext(fs.readFileSync(ENGINE, 'utf8'), ctx);
        expect(Object.keys(ctx.window)).toEqual(['BusIsolation']);
        expect(Object.keys(ctx), 'no property leaks onto the global object').toEqual(['window']);
    });

    // The header promises no DOM, no timers, no storage and no draw the
    // caller did not seed. A reference to any of them is one edit away
    // from a game that cannot be tested or that writes to a reader's
    // device, so the promise is checked against the code itself.
    test('touches no DOM, timer, storage or unseeded random source', () => {
        const code = fs.readFileSync(ENGINE, 'utf8')
            .split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
        expect(code.length, 'sanity: the engine source was read').toBeGreaterThan(2000);
        for (const banned of ['document', 'localStorage', 'sessionStorage', 'cookie', 'setTimeout',
            'setInterval', 'requestAnimationFrame', 'Math.random', 'Date', 'navigator', 'fetch']) {
            expect(code.includes(banned), 'the engine must not reference ' + banned).toBe(false);
        }
        // The one sanctioned mention of `window` is the export guard.
        expect(code.match(/\bwindow\b/g)).toHaveLength(2);
    });

    test('a room that is not on the floor is a RangeError, not a move', () => {
        const B = loadEngine();
        const job = B.newJob('layout', 1);
        for (const bad of [200, 217, 0, 209.5, '209', undefined]) {
            expect(() => B.pick(job, bad), String(bad)).toThrow(/no room/);
        }
        expect(job.stops, 'a bad room costs nothing').toBe(0);
        expect(() => B.newJob('nope', 1)).toThrow(/unknown job kind/);
        expect(() => B.makeJob('layout', 'low', 2)).toThrow(/outside/);
        expect(() => B.makeJob('layout', 'low', 14)).toThrow(/outside/);
        expect(() => B.makeJob('flaky', 'middle', 4)).toThrow(/headEnd/);
    });
});

// ── The generator ──────────────────────────────────────────────────────
test.describe('bus-isolation engine: the seeded generator', () => {

    test('the same kind and seed always deal the same job', () => {
        const B = loadEngine();
        let dealt = 0;
        for (const kind of B.KINDS) {
            for (let seed = 0; seed < SEEDS; seed++) {
                const a = B.newJob(kind, seed);
                const b = loadEngine().newJob(kind, seed);
                check(plain(a), `${kind} seed ${seed}`).toEqual(plain(b));
                check(a.seed).toBe(seed);
                check(a.stops).toBe(0);
                check(a.solved, 'no job starts solved').toBe(false);
                dealt += 1;
            }
        }
        expect(dealt, 'the sweep ran').toBe(3 * SEEDS);
    });

    test('faults stay inside the model, and every fault can be dealt', () => {
        const B = loadEngine();
        const reachable = {};
        for (const kind of B.KINDS) {
            const seen = new Set();
            for (let seed = 0; seed < 2000; seed++) {
                const job = B.newJob(kind, seed);
                check(HEADS).toContain(job.headEnd);
                if (kind === 'flaky') {
                    check(job.fault.type).toBe('talker');
                    check(job.fault.index).toBeGreaterThanOrEqual(0);
                    check(job.fault.index).toBeLessThanOrEqual(15);
                } else {
                    check(job.fault.type).toBe('break');
                    check(job.fault.index).toBeGreaterThanOrEqual(3);
                    check(job.fault.index).toBeLessThanOrEqual(13);
                }
                seen.add(job.headEnd + job.fault.index);
            }
            reachable[kind] = seen.size;
        }
        // Both ends, times eleven break positions or sixteen talkers.
        expect(reachable).toEqual({ 'layout': 22, 'no-layout': 22, 'flaky': 32 });
    });

    // Literal pins. If the generator changes, these move — and the page's
    // opening jobs with them, which the page spec plays by hand.
    test('the opening jobs are the ones the page was written against', () => {
        const B = loadEngine();
        expect(plain(B.OPENING)).toEqual({ 'layout': 8, 'no-layout': 5, 'flaky': 28 });

        const one = B.newJob('layout', B.OPENING.layout);
        expect([one.headEnd, one.fault.type, one.fault.index]).toEqual(['low', 'break', 9]);
        expect(B.view(one).prompt)
            .toBe('Rooms 210 to 216 are offline. Pick the controller where you would stop first.');

        const two = B.newJob('no-layout', B.OPENING['no-layout']);
        expect([two.headEnd, two.fault.type, two.fault.index]).toEqual(['high', 'break', 11]);
        expect(B.view(two).prompt)
            .toBe('Rooms 201 to 205 are offline. Pick the controller where you would stop first.');

        const three = B.newJob('flaky', B.OPENING.flaky);
        expect([three.headEnd, three.fault.type, three.fault.index]).toEqual(['low', 'talker', 11]);
        expect(B.roomAt(three, three.fault.index)).toBe(212);
        expect(B.view(three).prompt)
            .toBe('All 16 controllers are flaky. Pick a controller to split the trunk past it.');
    });

    test('"New job" never deals the fault that is already on the plan', () => {
        const B = loadEngine();
        let dealt = 0;
        for (const kind of B.KINDS) {
            let job = B.newJob(kind, 0);
            for (let seed = 0; seed < SEEDS; seed++) {
                const next = B.nextJob(kind, seed, job);
                check(B.sameFault(next, job), `${kind} seed ${seed}`).toBe(false);
                check(plain(next), 'deterministic for the same inputs')
                    .toEqual(plain(B.nextJob(kind, seed, job)));
                job = next;
                dealt += 1;
            }
            // With nothing on the plan it is newJob.
            expect(plain(B.nextJob(kind, 77, null))).toEqual(plain(B.newJob(kind, 77)));
        }
        expect(dealt, 'the sweep ran').toBe(3 * SEEDS);
    });

    test('rooms, MACs and chain positions convert both ways', () => {
        const B = loadEngine();
        for (const headEnd of HEADS) {
            const job = B.makeJob('flaky', headEnd, 0);
            const order = route(headEnd);
            for (let i = 0; i < 16; i++) {
                expect(B.roomAt(job, i)).toBe(order[i]);
                expect(B.indexOf(job, order[i])).toBe(i);
            }
        }
        // MACs were handed out in room order: MAC 1 in 201, MAC 16 in 216.
        for (let room = 201; room <= 216; room++) expect(B.macOf(room)).toBe(room - 200);
    });
});

// ── What the supervisor or router reports ──────────────────────────────
test.describe('bus-isolation engine: statuses match the fault', () => {

    test('a break darkens every room past it and no other', () => {
        const B = loadEngine();
        let jobs = 0;
        for (const kind of BREAK_KINDS) {
            for (const make of everyJob(B, kind)) {
                const job = make();
                const st = statuses(B, job);
                check(st, `${kind} ${job.headEnd} ${job.fault.index}`)
                    .toEqual(expectedStatuses(job, null));
                // In room terms, with no reference to chain positions: the
                // dead rooms are one run that reaches the far end of the
                // floor, and at least three rooms sit on each side.
                const dead = Object.keys(st).map(Number).filter((r) => st[r] === 'offline');
                const live = Object.keys(st).map(Number).filter((r) => st[r] === 'online');
                check(dead.length + live.length).toBe(16);
                check(dead.length).toBeGreaterThanOrEqual(3);
                check(live.length).toBeGreaterThanOrEqual(3);
                check(dead[dead.length - 1] - dead[0], 'the dead rooms are one run').toBe(dead.length - 1);
                check(dead).toContain(job.headEnd === 'low' ? 216 : 201);
                check(live).toContain(job.headEnd === 'low' ? 201 : 216);
                for (const room of Object.keys(st).map(Number)) {
                    check(B.statusOf(job, room)).toBe(st[room]);
                }
                jobs += 1;
            }
        }
        expect(jobs, 'every break on both break jobs').toBe(2 * 22);
    });

    test('a talker makes the whole trunk flaky, and a split sorts it', () => {
        const B = loadEngine();
        let splits = 0;
        for (const make of everyJob(B, 'flaky')) {
            const whole = make();
            check(Object.values(statuses(B, whole)).every((s) => s === 'flaky')).toBe(true);
            for (let room = 201; room <= 216; room++) {
                const job = make();
                B.pick(job, room);
                const lastRoom = route(job.headEnd)[15];
                check(statuses(B, job), `${job.headEnd} talker ${job.fault.index} split past ${room}`)
                    .toEqual(expectedStatuses(job, room === lastRoom ? null : room));
                splits += 1;
            }
        }
        expect(splits, 'every talker, every split').toBe(32 * 16);
    });

    test('the same holds for every job a seed can deal', () => {
        const B = loadEngine();
        let dealt = 0;
        for (const kind of B.KINDS) {
            for (let seed = 0; seed < SEEDS; seed++) {
                const job = B.newJob(kind, seed);
                check(statuses(B, job), `${kind} seed ${seed}`).toEqual(expectedStatuses(job, null));
                dealt += 1;
            }
        }
        expect(dealt, 'the sweep ran').toBe(3 * SEEDS);
    });
});

// ── What the page is allowed to draw ───────────────────────────────────
test.describe('bus-isolation engine: view()', () => {

    test('a no-layout job gives away neither end of the trunk until it is solved', () => {
        const B = loadEngine();
        for (const make of everyJob(B, 'no-layout')) {
            const job = make();
            const before = B.view(job);
            expect(before.routeShown).toBe(false);
            expect(before.headEnd).toBeNull();
            expect(before.links).toHaveLength(0);
            // Nothing else in the view names an end or a chain position.
            expect(Object.keys(before).sort()).toEqual(['best', 'controllers', 'found', 'headEnd',
                'kind', 'links', 'prompt', 'routeShown', 'solved', 'stops', 'suspects', 'unit']);
            expect(Object.keys(before.controllers[0]).sort()).toEqual(['besideBreak', 'checked',
                'cutOff', 'found', 'mac', 'room', 'status', 'suspect']);

            B.pick(job, B.method(job)[0]);
            if (!job.solved) B.pick(job, B.method(job)[0]);
            const after = B.view(job);
            expect(after.solved).toBe(true);
            expect(after.routeShown, 'the route is drawn once the break is found').toBe(true);
            expect(after.headEnd).toBe(job.headEnd);
            expect(after.links).toHaveLength(16);
        }
    });

    test('the drawn route runs from the supervisor or router through the rooms in order', () => {
        const B = loadEngine();
        for (const kind of ['layout', 'flaky']) {
            for (const make of everyJob(B, kind)) {
                const job = make();
                const v = B.view(job);
                const order = route(job.headEnd);
                expect(v.routeShown).toBe(true);
                expect(v.headEnd).toBe(job.headEnd);
                expect(v.links.map((l) => [l.a, l.b])).toEqual(
                    order.map((room, i) => [i === 0 ? 'head' : order[i - 1], room]));
                // Nothing is marked before the reader has done anything —
                // in particular, not the break.
                expect(v.links.every((l) => l.state === 'whole')).toBe(true);
                expect(v.controllers.map((c) => c.room)).toEqual(route('low'));
                expect(v.controllers.map((c) => c.mac)).toEqual(route('low').map((r) => r - 200));
            }
        }
    });

    test('marks appear only where something happened', () => {
        const B = loadEngine();

        // A found break: the open segment, and the two rooms beside it.
        const brk = B.makeJob('layout', 'high', 6);      // 216 … 211 | 210 … 201
        B.pick(brk, 204);                                // a miss, in the dead group
        let v = B.view(brk);
        expect(v.controllers.filter((c) => c.checked).map((c) => c.room)).toEqual([204]);
        expect(v.links.some((l) => l.state !== 'whole'), 'a miss marks no segment').toBe(false);
        B.pick(brk, 211);
        v = B.view(brk);
        expect(plain(v.found)).toEqual({ type: 'break', between: [210, 211] });
        expect(plain(v.links.filter((l) => l.state !== 'whole')))
            .toEqual([{ a: 211, b: 210, state: 'break' }]);
        expect(v.controllers.filter((c) => c.besideBreak).map((c) => c.room)).toEqual([210, 211]);

        // A split: one segment, the rooms past it cut off, suspects flagged.
        const flk = B.makeJob('flaky', 'low', 2);        // talker in 203
        B.pick(flk, 208);
        v = B.view(flk);
        expect(plain(v.links.filter((l) => l.state !== 'whole')))
            .toEqual([{ a: 208, b: 209, state: 'split' }]);
        expect(v.controllers.filter((c) => c.cutOff).map((c) => c.room))
            .toEqual([209, 210, 211, 212, 213, 214, 215, 216]);
        expect(v.controllers.filter((c) => c.suspect).map((c) => c.room))
            .toEqual([201, 202, 203, 204, 205, 206, 207, 208]);
        expect(plain(v.suspects)).toEqual({ from: 201, to: 208, count: 8 });
    });
});

// ── Break jobs: a stop ─────────────────────────────────────────────────
test.describe('bus-isolation engine: a stop never claims what it did not find', () => {

    test('every stop on every break job reports the trunk as it is', () => {
        const B = loadEngine();
        let stops = 0;
        let doubled = 0;
        for (const kind of BREAK_KINDS) {
            for (const make of everyJob(B, kind)) {
                for (let room = 201; room <= 216; room++) {
                    const job = make();
                    const order = route(job.headEnd);
                    const beside = [order[job.fault.index - 1], order[job.fault.index]];
                    const r = B.pick(job, room);
                    stops += 1;
                    const where = `${kind} ${job.headEnd} break ${beside.join('|')} stop ${room}`;

                    // Found if and only if the break is on one of this
                    // controller's own two sides.
                    check(r.code === 'found', where).toBe(beside.includes(room));
                    check(r.solved, where).toBe(beside.includes(room));
                    check(r.counted, where).toBe(true);
                    check(r.stops, where).toBe(1);
                    check(checkStopSentence(r.text, job, room, r.reason), where)
                        .toBe(beside.includes(room) ? 'found' : 'miss');

                    // The structured sides agree with the oracle too.
                    const pos = order.indexOf(room);
                    const seg = (s) => (s < job.fault.index ? 'live' : s === job.fault.index ? 'break' : 'dead');
                    check(plain(r.sides), where).toEqual({
                        toward: { to: pos === 0 ? 'head' : order[pos - 1], state: seg(pos) },
                        away: pos === 15
                            ? { to: null, state: 'none' }
                            : { to: order[pos + 1], state: seg(pos + 1) },
                    });
                    if (r.solved) {
                        check(plain(r.found), where).toEqual({
                            type: 'break',
                            between: beside.slice().sort((a, b) => a - b),
                        });
                        // The double click: the same controller again, and
                        // any other one, still say where the break is.
                        for (const again of [room, 201, 216]) {
                            const d = B.pick(job, again);
                            check(d.code, where).toBe('done');
                            check(d.counted, where).toBe(false);
                            check(job.stops, where).toBe(1);
                            checkDoneSentence(d.text, job, r.text, d.reason);
                            check(d.reason, where).toBe(r.reason);
                            doubled += 1;
                        }
                    } else {
                        check(r.found, where).toBeNull();
                    }
                }
            }
        }
        expect(stops, 'the sweep ran').toBe(2 * 22 * 16);
        // Two finding controllers on each of the 44 break jobs, three picks
        // after each find.
        expect(doubled, 'the double click was tried on every finding stop').toBe(2 * 22 * 2 * 3);
    });

    // The WHY on every result, in every pick order. A reason is meant to
    // depend on the fault and the room alone, so this plays every ordered
    // pair of stops (repeats included) on every break job either kind can
    // deal, and holds each result's reason to the oracle through
    // checkStopSentence / checkDoneSentence: the rooms it names, the way
    // it points along the route (job 1), the section, the room the trunk
    // ends at, the edge the break is at and the plan neighbour it names
    // (job 2). No result says "block" (NOT_ON_BREAK_JOBS). It also
    // holds counted picks apart: a pick that counts never prints the
    // sentence that is already on screen, so a screen reader never has to
    // tell two results apart by nothing. Free picks are not held to that,
    // and cannot be: a second pick after the find prints the same 'done'
    // sentence as the first.
    test('every pair of stops on every break job, in either order: each result says why, and it is true', () => {
        const B = loadEngine();
        let results = 0;
        let sections = 0;
        const reached = { 'layout': new Set(), 'no-layout': new Set() };
        for (const kind of BREAK_KINDS) {
            for (const make of everyJob(B, kind)) {
                for (let a = 201; a <= 216; a++) {
                    for (let b = 201; b <= 216; b++) {
                        const job = make();
                        const where = () => `${kind} ${job.headEnd} break ${job.fault.index}: ${a} then ${b}`;
                        const r1 = B.pick(job, a);
                        check(checkStopSentence(r1.text, job, a, r1.reason), where)
                            .toBe(r1.code === 'found' ? 'found' : 'miss');
                        reached[kind].add(r1.code);
                        const r2 = B.pick(job, b);
                        reached[kind].add(r2.code);
                        if (r2.code === 'done') {
                            checkDoneSentence(r2.text, job, r1.text, r2.reason);
                            // The reason is still the one the finding gave.
                            check(r2.reason, where).toBe(r1.reason);
                        } else {
                            checkStopSentence(r2.text, job, b, r2.reason);
                            check(r2.code === 'repeat', where).toBe(a === b);
                            if (r2.code === 'repeat') check(r2.reason, where).toBe(r1.reason);
                        }
                        // Every break result carries its reason, inside its
                        // text, and none of it calls the offline rooms a block.
                        for (const r of [r1, r2]) {
                            check(typeof r.reason === 'string' && r.reason.length > 0, where).toBe(true);
                            check(r.text.includes(r.reason), where).toBe(true);
                            check(NOT_ON_BREAK_JOBS.test(r.text), () => where() + ': ' + r.text).toBe(false);
                            if (kind === 'no-layout' && /\bsection\b/.test(r.text)) sections += 1;
                        }
                        // A counted pick never repeats the sentence before it.
                        if (r2.counted) check(r2.text === r1.text, where).toBe(false);
                        results += 2;
                    }
                }
            }
        }
        expect(results, 'every ordered pair on every break job').toBe(2 * 22 * 16 * 16 * 2);
        // Anti-vacuity for the word check: the sentences that name the
        // offline rooms as a group were in the sweep, in bulk, and the
        // pattern does catch the old wording.
        expect(sections, 'job 2 results naming the offline section').toBeGreaterThan(1000);
        for (const old of ['so the offline rooms, 201 to 205, are one block.',
            'A stop inside the offline block cannot say which way the supervisor or router is.',
            'it is at an edge of the offline Block, 201 to 205.']) {
            expect(NOT_ON_BREAK_JOBS.test(old), old).toBe(true);
        }
        // Anti-vacuity: both kinds reached every code a stop has.
        for (const kind of BREAK_KINDS) {
            expect([...reached[kind]].sort(), kind).toEqual(['dead-both', 'done', 'end-of-run',
                'first-on-trunk', 'found', 'live-both', 'repeat']);
        }
    });

    // The reason is the part of the sentence that says why, character for
    // character, at the end of a miss and before the score line on a find:
    // the page lays it out on its own line by finding it in the text.
    test('the reason field sits where the page looks for it, on every result', () => {
        const B = loadEngine();
        let seen = 0;
        for (const kind of BREAK_KINDS) {
            for (const make of everyJob(B, kind)) {
                for (let room = 201; room <= 216; room++) {
                    const job = make();
                    const r = B.pick(job, room);
                    const at = r.text.indexOf(r.reason);
                    check(at, `${kind} ${room}`).toBeGreaterThan(0);
                    check(r.text.indexOf(r.reason, at + 1), 'the reason appears once').toBe(-1);
                    // What comes before it ends a sentence; what follows is
                    // nothing (a miss) or the score line (a find).
                    check(r.text.slice(at - 2, at), `${kind} ${room}`).toBe('. ');
                    const rest = r.text.slice(at + r.reason.length);
                    if (r.solved) {
                        check(/^ Found in /.test(rest), `${kind} ${room}: ${rest}`).toBe(true);
                        const d = B.pick(job, room);
                        const dat = d.text.indexOf(d.reason);
                        check(d.text.slice(0, dat), `${kind} ${room}`).toBe(
                            'This job is finished. The break is between ' + r.found.between[0] + ' and ' +
                            r.found.between[1] + '. ');
                        check(d.text.slice(dat + d.reason.length), `${kind} ${room}`)
                            .toBe(rest + ' New job deals another.');
                    } else {
                        check(rest, `${kind} ${room}`).toBe('');
                    }
                    seen += 1;
                }
            }
        }
        expect(seen).toBe(2 * 22 * 16);
    });

    // The plan the page draws puts 201 and 216 side by side, and they are
    // the two ends of the trunk. On the no-layout job the stop at the end of
    // the trunk and the stop at the first controller are always those two, and
    // both say so. Every no-layout job: each of those stops, its repeat, the
    // other end of the numbering named, and whether that room is online
    // (the first controller on the trunk) or offline (the end of the trunk);
    // then every other stop, the find and a pick after it, none of which
    // carries the clause; and no result on the other two kinds ever does.
    test('no layout: the stops at 201 and 216 name each other on the plan, and nothing else does', () => {
        const B = loadEngine();
        const CLAUSE = /On the plan (\d+) is next to (\d+), but the trunk does not join them\./g;
        const clauses = (text) => [...text.matchAll(CLAUSE)].map((x) => [Number(x[1]), Number(x[2])]);
        let named = 0;
        let without = 0;
        for (const make of everyJob(B, 'no-layout')) {
            const st = expectedStatuses(make(), null);
            const order = route(make().headEnd);
            const job = make();
            for (const [room, code, other] of [[order[15], 'end-of-run', 'online'],
                [order[0], 'first-on-trunk', 'offline']]) {
                const where = `${job.headEnd} break ${job.fault.index}: stop at ${room}`;
                const r = B.pick(job, room);
                const again = B.pick(job, room);
                check([r.code, again.code], where).toEqual([code, 'repeat']);
                check(again.text, where).toBe('You already stopped at ' + room + '. ' + r.text);
                check(again.reason, where).toBe(r.reason);
                for (const res of [r, again]) {
                    check(clauses(res.text), where + ': ' + res.text).toEqual([[room, otherEnd(room)]]);
                    // The clause is part of the why, on its own line with it.
                    check(clauses(res.reason), where + ': the reason').toEqual([[room, otherEnd(room)]]);
                    named += 1;
                }
                check(st[otherEnd(room)], where + ': the room named across the wall').toBe(other);
                check(Math.abs(order.indexOf(room) - order.indexOf(otherEnd(room))), where).toBe(15);
            }
            // Every other stop, on a fresh job each, says nothing of the plan.
            for (let room = 201; room <= 216; room++) {
                if (room === order[0] || room === order[15]) continue;
                const r = B.pick(make(), room);
                check(clauses(r.text), `${job.headEnd} ${job.fault.index}: stop at ${room}`).toEqual([]);
                without += 1;
            }
            // The find, and a pick after it, restate the finding only.
            while (!job.solved) B.pick(job, B.method(job)[0]);
            check(clauses(job.last.text), 'the find: ' + job.last.text).toEqual([]);
            const done = B.pick(job, order[15]);
            check(done.code).toBe('done');
            check(clauses(done.text), 'a pick after the find: ' + done.text).toEqual([]);
            without += 2;
        }
        expect(named, 'two stops and their repeats on every no-layout job').toBe(22 * 2 * 2);
        expect(without).toBe(22 * (14 + 2));
        // Never on the job with the layout, and never on the flaky job.
        let elsewhere = 0;
        for (const kind of ['layout', 'flaky']) {
            for (const make of everyJob(B, kind)) {
                for (let room = 201; room <= 216; room++) {
                    const job = make();
                    for (const pick of [room, room]) {
                        check(B.pick(job, pick).text.includes('On the plan'), `${kind} ${room}`).toBe(false);
                        elsewhere += 1;
                    }
                    while (!job.solved) B.pick(job, B.method(job)[0]);
                    check(B.pick(job, room).text.includes('On the plan'), `${kind} ${room} done`).toBe(false);
                    elsewhere += 1;
                }
            }
        }
        expect(elsewhere).toBe((22 + 32) * 16 * 3);
    });

    // The flaky job carries no reason, on any result. Every talker the
    // generator can deal; on each, every first split, the same split again,
    // every second split, then the midpoint to the end and a pick after the
    // find. No result has a `reason` field at all, so the page never draws
    // a why line on job 3.
    test('the flaky job carries no reason, on any deal or any pick', () => {
        const B = loadEngine();
        let results = 0;
        let plays = 0;
        const codes = new Set();
        const none = (r, where) => {
            check(Object.prototype.hasOwnProperty.call(r, 'reason'), where).toBe(false);
            check(r.reason, where).toBe(undefined);
            codes.add(r.code);
            results += 1;
        };
        for (const make of everyJob(B, 'flaky')) {
            for (let a = 201; a <= 216; a++) {
                for (let b = 201; b <= 216; b++) {
                    const job = make();
                    const where = () => `${job.headEnd} talker ${job.fault.index}: ${a}, ${a}, ${b}`;
                    none(B.pick(job, a), where);
                    none(B.pick(job, a), where);
                    none(B.pick(job, b), where);
                    for (let guard = 0; guard < 16 && !job.solved; guard++) {
                        none(B.pick(job, B.method(job)[0]), where);
                    }
                    check(job.solved, where).toBe(true);
                    none(B.pick(job, a), where);
                    plays += 1;
                }
            }
        }
        // Every talker, every ordered pair of splits, and at least the
        // four fixed picks of each play.
        expect(plays).toBe(32 * 16 * 16);
        expect(results).toBeGreaterThanOrEqual(plays * 4);
        // Anti-vacuity: every code a split has was among the results.
        expect([...codes].sort()).toEqual(['connected-part', 'cut-off-part', 'done', 'found',
            'known-flaky', 'known-stable', 'nothing-past', 'repeat']);
    });

    test('a miss costs a stop; the same ceiling again does not; a finished job is finished', () => {
        const B = loadEngine();
        const job = B.makeJob('no-layout', 'low', 8);    // 201 … 208 | 209 … 216
        expect(B.pick(job, 212).code).toBe('dead-both');
        expect(job.stops).toBe(1);

        const again = B.pick(job, 212);
        expect(again.code).toBe('repeat');
        expect(again.counted).toBe(false);
        expect(job.stops, 'looking again is free').toBe(1);
        expect(again.text).toBe('You already stopped at 212. Dead trunk on both sides of 212. The break is not here. ' +
            'A stop inside the offline section cannot say which way the supervisor or router is. ' +
            'A stop at either edge of it, 209 or 216, can.');
        checkStopSentence(again.text, job, 212, again.reason);

        expect(B.pick(job, 203).code).toBe('live-both');
        expect(B.pick(job, 201).code).toBe('first-on-trunk');
        expect(B.pick(job, 216).code).toBe('end-of-run');
        expect(job.stops).toBe(4);
        expect(job.solved).toBe(false);

        const found = B.pick(job, 208);
        expect(found.code).toBe('found');
        expect(job.stops).toBe(5);
        const done = B.pick(job, 204);
        expect(done.code).toBe('done');
        expect(done.counted).toBe(false);
        // Printed over the "Found it" line, so it carries the finding, the
        // reason and the score line with it.
        expect(done.text).toBe('This job is finished. The break is between 208 and 209. ' +
            'On this made-up floor the trunk runs in room order, so the offline rooms, 209 to 216, ' +
            'are one section, and a break cuts off every controller past it, out to the end of the ' +
            'trunk. The trunk ends at 201 or at 216, so the end of the trunk is the offline one, ' +
            '216, and the break is at the section\'s other edge, at 209. ' +
            'Found in 5 stops. Reading the pattern first gets it in 1. New job deals another.');
        checkDoneSentence(done.text, job, found.text, done.reason);
        expect(done.reason).toBe(found.reason);
        expect(job.stops, 'nothing counts after the job is solved').toBe(5);
        expect(plain(done.found)).toEqual({ type: 'break', between: [208, 209] });
        // The finding controller itself, picked again: the same sentence.
        expect(B.pick(job, 208).text).toBe(done.text);
        expect(job.stops).toBe(5);
    });

    test('random play: whatever the reader picks, every sentence is true and the count is honest', () => {
        const B = loadEngine();
        let solved = 0;
        let sentences = 0;
        let mostStops = 0;
        for (const kind of BREAK_KINDS) {
            for (let seed = 0; seed < SEEDS; seed++) {
                const job = B.newJob(kind, seed);
                // A tiny LCG of our own — independent of the engine's.
                let x = (seed * 2654435761 + 17) >>> 0;
                const next = () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; };
                let counted = 0;
                for (let guard = 0; guard < 200 && !job.solved; guard++) {
                    const room = 201 + Math.floor(next() * 16);
                    const r = B.pick(job, room);
                    if (r.counted) counted += 1;
                    checkStopSentence(r.text, job, room, r.reason);
                    check(r.stops).toBe(counted);
                    sentences += 1;
                }
                check(job.solved, `${kind} seed ${seed} is always solvable`).toBe(true);
                // Sixteen rooms, two of them beside the break, and a
                // second look at a room is free: fifteen is the ceiling.
                check(counted).toBeLessThanOrEqual(15);
                // Whatever the count came to, a pick after the find
                // restates the break, its reason and that count.
                const finding = job.last.text;
                const done = B.pick(job, 201 + Math.floor(next() * 16));
                check(done.code).toBe('done');
                checkDoneSentence(done.text, job, finding, done.reason);
                check(done.stops, 'nothing counts after the job is solved').toBe(counted);
                solved += 1;
                mostStops = Math.max(mostStops, counted);
            }
        }
        expect(solved, 'every job dealt was played to the end').toBe(2 * SEEDS);
        // Anti-vacuity: random play really did wander before it found one.
        expect(sentences).toBeGreaterThan(4 * SEEDS);
        expect(mostStops).toBeGreaterThan(8);
    });
});

// ── The owner's method, and the numbers the score quotes ───────────────
test.describe('bus-isolation engine: the method solves at the stated best', () => {

    test('layout in hand: either controller at the start of the dead section finds it in one', () => {
        const B = loadEngine();
        for (const make of everyJob(B, 'layout')) {
            const picks = plain(B.method(make()));
            const order = route(make().headEnd);
            const firstDead = order[make().fault.index];
            const lastLive = order[make().fault.index - 1];
            expect(picks).toEqual([firstDead, lastLive].sort((a, b) => a - b));
            for (const room of picks) {
                const job = make();
                const r = B.pick(job, room);
                expect(r.solved).toBe(true);
                expect(job.stops).toBe(B.BEST.layout);
                expect(job.stops).toBeLessThanOrEqual(B.METHOD_MAX.layout);
                expect(r.text.endsWith('Found in 1 stop, the fewest this job takes.')).toBe(true);
                expect(plain(B.method(job)), 'no pick left once solved').toEqual([]);
            }
        }
    });

    test('no layout: the highest or the lowest offline room never needs more than two stops', () => {
        const B = loadEngine();
        for (const make of everyJob(B, 'no-layout')) {
            const st = statuses(B, make());
            const dead = Object.keys(st).map(Number).filter((r) => st[r] === 'offline');
            const lowest = Math.min(...dead);
            const highest = Math.max(...dead);
            expect(plain(B.method(make())), 'the method is the two ends of the offline list')
                .toEqual([lowest, highest]);

            let solvedInOne = 0;
            for (const [first, other] of [[lowest, highest], [highest, lowest]]) {
                const job = make();
                const r1 = B.pick(job, first);
                if (r1.solved) {
                    solvedInOne += 1;
                    expect(job.stops).toBe(1);
                    continue;
                }
                // The wrong end says what it is, truthfully, and the method
                // then has exactly one room left to try.
                expect(r1.code).toBe('end-of-run');
                expect(checkStopSentence(r1.text, job, first, r1.reason)).toBe('miss');
                // It names the room picked and its plan neighbour, the other
                // end of the numbering, which the trunk does not join; and
                // it points at the one room the method has left.
                expect(r1.reason).toBe(`On the plan ${first} is next to ${first === 201 ? 216 : 201}, but the ` +
                    `trunk does not join them. The trunk reaches ${first} through the offline section, so the ` +
                    `break is at the other edge of the section, next to ${other}.`);
                expect(plain(B.method(job))).toEqual([other]);
                const r2 = B.pick(job, other);
                expect(r2.solved).toBe(true);
                expect(job.stops).toBe(2);
                expect(r2.text.endsWith('Found in 2 stops. Reading the pattern first gets it in 1.')).toBe(true);
            }
            // One of the two ends is always the right one: BEST is real.
            expect(solvedInOne, 'exactly one end of the dead group is at the break').toBe(1);
            expect(B.BEST['no-layout']).toBe(1);
            expect(B.METHOD_MAX['no-layout']).toBe(2);
        }
    });

    test('no layout: a stop in the middle of the dead group finds dead trunk both ways and costs a stop', () => {
        const B = loadEngine();
        let middles = 0;
        for (const make of everyJob(B, 'no-layout')) {
            const st = statuses(B, make());
            const dead = Object.keys(st).map(Number).filter((r) => st[r] === 'offline');
            for (const room of dead.slice(1, -1)) {
                const job = make();
                const r = B.pick(job, room);
                middles += 1;
                expect(r.code, `${room} inside ${dead[0]}-${dead[dead.length - 1]}`).toBe('dead-both');
                // The two edges named are the two ends of the offline list.
                expect(r.text).toBe(`Dead trunk on both sides of ${room}. The break is not here. ` +
                    'A stop inside the offline section cannot say which way the supervisor or router is. ' +
                    `A stop at either edge of it, ${dead[0]} or ${dead[dead.length - 1]}, can.`);
                expect(r.solved).toBe(false);
                expect(job.stops).toBe(1);
            }
        }
        expect(middles, 'every dead group has a middle to get wrong').toBeGreaterThanOrEqual(22);
    });

    test('whole trunk flaky: the midpoint takes exactly four splits wherever the talker is', () => {
        const B = loadEngine();
        for (const make of everyJob(B, 'flaky')) {
            const job = make();
            const talker = route(job.headEnd)[job.fault.index];
            let known = route('low');
            const sizes = [];
            while (!job.solved) {
                const picks = B.method(job);
                expect(picks).toHaveLength(1);
                const r = B.pick(job, picks[0]);
                const facts = checkSplitSentence(r.text, job, picks[0], known);
                known = facts.after;
                sizes.push(known.length);
                expect(r.narrowed, 'a midpoint split always tells you something').toBe(true);
            }
            expect(sizes, `${job.headEnd} talker ${talker}: sixteen halve to one`).toEqual([8, 4, 2, 1]);
            expect(job.stops).toBe(4);
            expect(job.stops).toBe(B.BEST.flaky);
            expect(plain(job.found)).toEqual({ type: 'talker', room: talker });
            expect(job.last.text.endsWith('Found in 4 splits. Splitting at the midpoint each time ' +
                'takes 4, wherever the troublemaker is.')).toBe(true);
            // The last split again (the double click), then any other room.
            const finding = job.last.text;
            for (const again of [B.roomAt(job, job.lastPick), talker, 201]) {
                const d = B.pick(job, again);
                expect(d.code).toBe('done');
                expect(d.text).toBe(`This job is finished. ${talker} is the troublemaker. Found in 4 ` +
                    'splits. Splitting at the midpoint each time takes 4, wherever the troublemaker ' +
                    'is. New job deals another.');
                checkDoneSentence(d.text, job, finding);
                expect(job.stops).toBe(4);
            }
        }
    });

    // Halving n suspects leaves ceil(n/2) on one side and floor(n/2) on the
    // other, so the midpoint needs at most ceil(log2 n) more splits and at
    // least floor(log2 n) — the two agree exactly when n is a power of two,
    // which is why the opening sixteen always take four.
    test('from any point in a flaky job, the midpoint finishes within ceil(log2(suspects)) more', () => {
        const B = loadEngine();
        let played = 0;
        const counts = new Set();
        for (let seed = 0; seed < SEEDS; seed++) {
            const job = B.newJob('flaky', seed);
            let x = (seed * 40503 + 9) >>> 0;
            const next = () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; };
            // A few arbitrary splits first, then the method to the end.
            for (let i = 0; i < 3 && !job.solved; i++) B.pick(job, 201 + Math.floor(next() * 16));
            if (job.solved) continue;
            const left = B.view(job).suspects.count;
            const start = job.stops;
            for (let guard = 0; guard < 16 && !job.solved; guard++) B.pick(job, B.method(job)[0]);
            check(job.solved, `seed ${seed}: the method always finishes`).toBe(true);
            const took = job.stops - start;
            check(took, `seed ${seed}: ${left} suspects`).toBeLessThanOrEqual(Math.ceil(Math.log2(left)));
            check(took, `seed ${seed}: ${left} suspects`).toBeGreaterThanOrEqual(Math.floor(Math.log2(left)));
            played += 1;
            counts.add(left);
        }
        // Anti-vacuity: most seeds survive three arbitrary splits unsolved,
        // and they leave a spread of suspect counts, not one.
        expect(played).toBeGreaterThan(SEEDS / 2);
        expect(counts.size).toBeGreaterThan(4);
    });
});

test.describe('bus-isolation engine: the stated best cannot be beaten', () => {

    test('a break job is never solved before a stop is made', () => {
        const B = loadEngine();
        for (const kind of BREAK_KINDS) {
            for (const make of everyJob(B, kind)) {
                const job = make();
                expect(job.solved).toBe(false);
                expect(B.view(job).found).toBeNull();
                expect(B.BEST[kind], 'one stop is the floor, and the method reaches it').toBe(1);
            }
        }
    });

    // The flaky job's "4" is a promise, not a lucky minimum. This plays
    // EVERY plan through the engine: from each set of suspects, try every
    // split, sort the talkers by what the engine then says is left, and
    // take the plan whose worst case is smallest. If any plan could
    // promise three, this returns three.
    test('no plan of splits can promise fewer than four from sixteen suspects', () => {
        const B = loadEngine();
        const LAST = B.ROOM_COUNT - 1;
        for (const headEnd of HEADS) {
            const memo = new Map();
            // A job with talker t, driven to suspects [lo, hi] by the two
            // splits that pin those bounds.
            const jobAt = (t, lo, hi) => {
                const job = B.makeJob('flaky', headEnd, t);
                if (lo > 0) B.pick(job, B.roomAt(job, lo - 1));
                if (hi < LAST) B.pick(job, B.roomAt(job, hi));
                check(plain(job.suspects)).toEqual({ lo, hi });
                return job;
            };
            const worstCase = (lo, hi) => {
                if (lo === hi) return 0;
                const key = lo + ':' + hi;
                if (memo.has(key)) return memo.get(key);
                let best = Infinity;
                for (let j = 0; j <= LAST; j++) {
                    const outcomes = new Map();
                    for (let t = lo; t <= hi; t++) {
                        const job = jobAt(t, lo, hi);
                        B.pick(job, B.roomAt(job, j));
                        check(job.suspects.lo <= t && t <= job.suspects.hi,
                            'the talker is never dropped from the suspects').toBe(true);
                        outcomes.set(job.suspects.lo + ':' + job.suspects.hi,
                            [job.suspects.lo, job.suspects.hi]);
                    }
                    // A split that leaves some talker's suspects unchanged
                    // has promised nothing for that case.
                    if (outcomes.has(key)) continue;
                    let worst = 0;
                    for (const [a, b] of outcomes.values()) worst = Math.max(worst, worstCase(a, b));
                    best = Math.min(best, 1 + worst);
                }
                memo.set(key, best);
                return best;
            };
            expect(worstCase(0, LAST), `supervisor or router on the ${headEnd} end`).toBe(4);
            expect(B.BEST.flaky).toBe(4);
            // And the general shape, so the 4 is not a coincidence of 16.
            expect(worstCase(0, 7)).toBe(3);
            expect(worstCase(4, 6)).toBe(2);
            expect(worstCase(9, 10)).toBe(1);
            // Every stretch of the trunk that splits can leave you holding
            // was solved on the way: 16 x 15 / 2 of them.
            expect(memo.size, 'the search covered every run of suspects').toBe(120);
        }
    });

    test('fewer than four is luck, and the score line says so', () => {
        const B = loadEngine();
        // The fewest splits each talker CAN be found in, by breadth-first
        // search over real picks.
        for (const headEnd of HEADS) {
            for (let t = 0; t < 16; t++) {
                let frontier = [[]];
                let found = null;
                for (let depth = 1; depth <= 4 && found === null; depth++) {
                    const nextFrontier = [];
                    for (const picks of frontier) {
                        for (let room = 201; room <= 216 && found === null; room++) {
                            const job = B.makeJob('flaky', headEnd, t);
                            for (const p of picks) B.pick(job, p);
                            const r = B.pick(job, room);
                            if (!r.counted || !r.narrowed) continue;
                            if (job.solved) found = { depth, text: r.text, stops: job.stops };
                            else nextFrontier.push(picks.concat(room));
                        }
                    }
                    frontier = nextFrontier;
                }
                const atAnEnd = t === 0 || t === 15;
                expect(found.depth, `${headEnd} talker at index ${t}`).toBe(atAnEnd ? 1 : 2);
                expect(found.stops).toBe(found.depth);
                expect(found.text).toContain(found.depth === 1
                    ? 'Found in 1 split, on a lucky cut. Splitting at the midpoint each time takes 4, wherever the troublemaker is.'
                    : 'Found in 2 splits, on a lucky cut. Splitting at the midpoint each time takes 4, wherever the troublemaker is.');
            }
        }
    });
});

// ── Flaky job: a split ─────────────────────────────────────────────────
test.describe('bus-isolation engine: a split never claims what it did not show', () => {

    test('every first split on every flaky job reports the trunk as it is', () => {
        const B = loadEngine();
        let splits = 0;
        let foundInOne = 0;
        for (const make of everyJob(B, 'flaky')) {
            for (let room = 201; room <= 216; room++) {
                const job = make();
                const order = route(job.headEnd);
                const talker = order[job.fault.index];
                const r = B.pick(job, room);
                const where = `${job.headEnd} talker ${talker} split past ${room}`;
                const facts = checkSplitSentence(r.text, job, room, route('low'));
                splits += 1;
                if (job.solved) foundInOne += 1;
                check(r.counted, where).toBe(true);
                check(job.stops, where).toBe(1);
                if (room === order[15]) {
                    check(r.code, where).toBe('nothing-past');
                    check(r.narrowed, where).toBe(false);
                    check(B.view(job).links.every((l) => l.state === 'whole'), where).toBe(true);
                    continue;
                }
                // Stable if and only if the talker is past the split.
                const cut = order.slice(order.indexOf(room) + 1);
                check(r.stable, where).toBe(cut.includes(talker));
                check(facts.solved, where).toBe(job.solved);
                // Solved only when one room is left, and it is the talker.
                if (job.solved) {
                    check(facts.after, where).toEqual([talker]);
                    check(plain(r.found), where).toEqual({ type: 'talker', room: talker });
                } else {
                    check(facts.after.length, where).toBeGreaterThan(1);
                    check(r.found, where).toBeNull();
                }
            }
        }
        expect(splits, 'every talker, every split').toBe(32 * 16);
        // One split can only ever isolate a controller at an end of the
        // trunk: two ends, two places for the supervisor or router.
        expect(foundInOne).toBe(4);
    });

    // The enumeration. A flaky job's state is the split in place, the last
    // counted pick and the suspects; this walks EVERY such state each of the
    // 32 faults can reach, makes every pick from it, and holds the sentence
    // to the trunk as it is after that pick. Nothing here is sampled.
    test('every state a flaky job can reach, every pick from it: the sentence is true of the trunk as it is now', () => {
        // About six seconds on the old box this was written on; the
        // headroom is for a loaded CI runner, not for more work.
        test.setTimeout(120_000);
        const B = loadEngine();
        // pick() mutates the job and its suspects, and replaces the rest.
        const copy = (job) => Object.assign({}, job, {
            suspects: Object.assign({}, job.suspects), checked: job.checked.slice(), last: null,
        });
        const key = (j) => [j.split, j.lastPick, j.suspects.lo, j.suspects.hi].join(',');
        let states = 0;
        let transitions = 0;
        let finds = 0;
        let rejoins = 0;      // picks that reconnected a room the split in place had cut off
        let cutOffPicked = 0; // picks of a controller that was cut off when picked
        let views = 0;
        const codes = new Set();
        for (const make of everyJob(B, 'flaky')) {
            const start = make();
            const order = route(start.headEnd);
            const talker = order[start.fault.index];
            const seen = new Set([key(start)]);
            const reported = new Map([[null, statuses(B, start)]]);
            let frontier = [start];
            while (frontier.length) {
                const next = [];
                for (const state of frontier) {
                    states += 1;
                    const known = order.slice(state.suspects.lo, state.suspects.hi + 1).sort((a, b) => a - b);
                    const before = reported.get(state.split);
                    for (let room = 201; room <= 216; room++) {
                        const job = copy(state);
                        const r = B.pick(job, room);
                        transitions += 1;
                        codes.add(r.code);
                        const where = () => `${start.headEnd} talker ${talker}, state ${key(state)}, pick ${room}`;
                        const facts = checkSplitSentence(r.text, job, room, known);
                        check(facts.after, where).toContain(talker);
                        // One split open at a time, and it is past the room
                        // picked — or none at all, at the last controller.
                        const open = job.split === null ? null : order[job.split];
                        check(open, where).toBe(room === order[15] ? null : room);
                        // What the floor reports depends on the fault and
                        // the split in place and on nothing else, so it is
                        // read from the engine once per split and reused.
                        // (Inside the vm every room lookup pays a slow
                        // global read; 214,272 fresh views cost ~5 s here.)
                        let now = reported.get(job.split);
                        if (!now) {
                            const v = B.view(job);
                            now = {};
                            for (const c of v.controllers) {
                                now[c.room] = c.status;
                                check(c.cutOff, where).toBe(c.status === 'offline');
                            }
                            check(now, where).toEqual(expectedStatuses(job, open));
                            check(v.links.filter((l) => l.state === 'split').map((l) => [l.a, l.b]), where)
                                .toEqual(open === null ? [] : [[open, order[job.split + 1]]]);
                            reported.set(job.split, now);
                            views += 1;
                        }
                        if (before[room] === 'offline') cutOffPicked += 1;
                        for (let rm = 201; rm <= 216; rm++) {
                            if (before[rm] === 'offline' && now[rm] !== 'offline') { rejoins += 1; break; }
                        }
                        if (job.solved) {
                            finds += 1;
                            check(facts.solved, where).toBe(true);
                            check(job.found.room, where).toBe(talker);
                            checkDoneSentence(B.pick(job, room).text, job, r.text);
                            continue;
                        }
                        check(facts.solved, where).toBe(false);
                        if (!seen.has(key(job))) { seen.add(key(job)); next.push(job); }
                    }
                }
                frontier = next;
            }
        }
        // Pinned: the size of the space. A change to the rules moves these.
        expect({ states, transitions, finds }).toEqual({ states: 13392, transitions: 214272, finds: 4964 });
        // Fifteen places to split each of the 32 trunks (the whole trunk is
        // read before the walk starts).
        expect(views, 'every split of every trunk was read from the engine').toBe(32 * 15);
        // The states the old wording got wrong are in the walk, in bulk.
        expect(cutOffPicked).toBeGreaterThan(10000);
        expect(rejoins).toBeGreaterThan(10000);
        expect([...codes].sort()).toEqual(['connected-part', 'cut-off-part', 'found',
            'known-flaky', 'known-stable', 'nothing-past', 'repeat']);
    });

    test('random play: every sentence is true, suspects only shrink, and the right room is found', () => {
        const B = loadEngine();
        const seenCodes = new Set();
        let solved = 0;
        for (let seed = 0; seed < SEEDS; seed++) {
            const job = B.newJob('flaky', seed);
            const talker = route(job.headEnd)[job.fault.index];
            let x = (seed * 2246822519 + 3) >>> 0;
            const next = () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; };
            let known = route('low');
            let counted = 0;
            let lastRoom = null;
            for (let guard = 0; guard < 400 && !job.solved; guard++) {
                const room = 201 + Math.floor(next() * 16);
                const r = B.pick(job, room);
                seenCodes.add(r.code);
                // Only an exact repeat of the split in place is free.
                check(r.counted, `seed ${seed} pick ${room}`).toBe(room !== lastRoom);
                if (r.counted) counted += 1;
                lastRoom = room;
                const facts = checkSplitSentence(r.text, job, room, known);
                check(facts.after.every((rm) => known.includes(rm)), 'suspects only shrink').toBe(true);
                check(facts.after).toContain(talker);
                known = facts.after;
                // The view agrees with the sentence.
                const v = B.view(job);
                if (!job.solved) {
                    check(v.controllers.filter((c) => c.suspect).map((c) => c.room)).toEqual(known);
                    check(v.suspects.count).toBe(known.length);
                }
                check(r.stops).toBe(counted);
                check(statuses(B, job)).toEqual(expectedStatuses(job,
                    job.split === null ? null : B.roomAt(job, job.split)));
            }
            check(job.solved, `seed ${seed} is always solvable`).toBe(true);
            check(job.found.room).toBe(talker);
            check(B.view(job).controllers.filter((c) => c.found).map((c) => c.room)).toEqual([talker]);
            check(B.view(job).controllers.some((c) => c.suspect), 'no suspects once found').toBe(false);
            const finding = job.last.text;
            const done = B.pick(job, 205);
            check(done.code).toBe('done');
            checkDoneSentence(done.text, job, finding);
            check(job.stops, 'nothing counts after the job is solved').toBe(counted);
            solved += 1;
        }
        expect(solved, 'every job dealt was played to the end').toBe(SEEDS);
        // Anti-vacuity: the random walk reached every branch a split has.
        expect([...seenCodes].sort()).toEqual(['connected-part', 'cut-off-part', 'found',
            'known-flaky', 'known-stable', 'nothing-past', 'repeat']);
    });
});

// ── The wording, pinned once ───────────────────────────────────────────
// Hand-worked from the model, not copied from engine output: each line
// below was written by reading the fault off the job and asking what a
// stop or a split there must show. The page spec plays the same jobs
// through the built page.
test.describe('bus-isolation engine: hand-worked transcripts', () => {

    // Job 1's reasons walk the drawn route: a miss says which way along it
    // the break lies and why, and the find says why it had to be in that
    // one span.
    // The second sentence is scoped to the made-up floor ("On this floor"):
    // it is the rule of this game, not a claim about real trunks.
    const JOB1_WHY = 'Follow the drawn route from the supervisor or router: every controller as far as ' +
        '209 is online, and every one from 210 to the end of the trunk is offline. On this floor a ' +
        'break cuts off everything past it on the trunk and nothing before it, so it had to be in ' +
        'the span between those two.';

    test('job 1 opening — 201 to 209 live, break between 209 and 210, supervisor or router at 201', () => {
        const B = loadEngine();
        const job = B.newJob('layout', B.OPENING.layout);
        expect(B.pick(job, 204).text)
            .toBe('Live trunk on both sides of 204. The break is not here. ' +
                'The trunk is still live past 204, so the break is farther along the route, ' +
                'away from the supervisor or router.');
        expect(B.pick(job, 201).text)
            .toBe('201 is the first controller on the trunk: the supervisor or router on one side, ' +
                'live trunk to 202 on the other. The break is not here. ' +
                'The trunk is still live past 201, so the break is farther along the route, ' +
                'away from the supervisor or router.');
        expect(B.pick(job, 213).text)
            .toBe('Dead trunk on both sides of 213. The break is not here. ' +
                'The trunk was already dead when it got to 213, so the break is back along the ' +
                'route, toward the supervisor or router.');
        expect(B.pick(job, 216).text)
            .toBe('216 is the end of the trunk: dead trunk toward 215, and nothing past it. ' +
                'The trunk was already dead when it got to 216, so the break is back along the ' +
                'route, toward the supervisor or router, where the dead section starts.');
        const found = B.pick(job, 210);
        expect(found.text)
            .toBe('Found it. The break is between 209 and 210. ' + JOB1_WHY + ' ' +
                'Found in 5 stops. Reading the layout first gets it in 1.');
        expect(found.reason).toBe(JOB1_WHY);
        // A pick on the finished job keeps the reason.
        expect(B.pick(job, 204).text)
            .toBe('This job is finished. The break is between 209 and 210. ' + JOB1_WHY + ' ' +
                'Found in 5 stops. Reading the layout first gets it in 1. New job deals another.');

        // The owner's case: 209 first, by instinct. The result says why it
        // worked, in terms of the route he is looking at.
        const clean = B.newJob('layout', B.OPENING.layout);
        expect(B.pick(clean, 209).text)
            .toBe('Found it. The break is between 209 and 210. ' + JOB1_WHY + ' ' +
                'Found in 1 stop, the fewest this job takes.');
    });

    // The supervisor or router on the 216 end: the route runs 216 down to
    // 201, so "as far as" and "from" name the rooms in that order.
    test('job 1, mirrored — 216 to 211 live, break between 211 and 210, supervisor or router at 216', () => {
        const B = loadEngine();
        const job = B.makeJob('layout', 'high', 6);
        expect(B.pick(job, 213).text)
            .toBe('Live trunk on both sides of 213. The break is not here. ' +
                'The trunk is still live past 213, so the break is farther along the route, ' +
                'away from the supervisor or router.');
        expect(B.pick(job, 216).text)
            .toBe('216 is the first controller on the trunk: the supervisor or router on one side, ' +
                'live trunk to 215 on the other. The break is not here. ' +
                'The trunk is still live past 216, so the break is farther along the route, ' +
                'away from the supervisor or router.');
        expect(B.pick(job, 204).text)
            .toBe('Dead trunk on both sides of 204. The break is not here. ' +
                'The trunk was already dead when it got to 204, so the break is back along the ' +
                'route, toward the supervisor or router.');
        expect(B.pick(job, 201).text)
            .toBe('201 is the end of the trunk: dead trunk toward 202, and nothing past it. ' +
                'The trunk was already dead when it got to 201, so the break is back along the ' +
                'route, toward the supervisor or router, where the dead section starts.');
        expect(B.pick(job, 211).text)
            .toBe('Found it. The break is between 210 and 211. Follow the drawn route from the ' +
                'supervisor or router: every controller as far as 211 is online, and every one ' +
                'from 210 to the end of the trunk is offline. On this floor a break cuts off ' +
                'everything past it on the trunk and nothing before it, so it had to be in the ' +
                'span between those two. Found in 5 stops. Reading the layout first gets it in 1.');
    });

    // Job 2's reasons argue from the offline list and the plan: the rooms
    // as one section, the trunk's two end rooms 201 and 216, the offline one of
    // them the end of the trunk and so the break at the section's other edge,
    // what a stop at each kind of controller can
    // and cannot tell you, and, at 201 and 216, that the plan puts the two
    // side by side and the trunk does not join them. The find uses no
    // "next to": on the plan both edges of the section have an online room
    // next to them.
    const JOB2_WHY = 'On this made-up floor the trunk runs in room order, so the offline rooms, ' +
        '201 to 205, are one section, and a break cuts off every controller past it, out to the end ' +
        'of the trunk. The trunk ends at 201 or at 216, so the end of the trunk is the offline ' +
        'one, 201, and the break is at the section\'s other edge, at 205.';

    test('job 2 opening — 201 to 205 dark, break between 205 and 206, supervisor or router at 216', () => {
        const B = loadEngine();
        const job = B.newJob('no-layout', B.OPENING['no-layout']);
        expect(plain(B.method(job))).toEqual([201, 205]);
        const end = B.pick(job, 201);
        expect(end.text)
            .toBe('201 is the end of the trunk: dead trunk toward 202, and nothing past it. ' +
                'On the plan 201 is next to 216, but the trunk does not join them. ' +
                'The trunk reaches 201 through the offline section, so the break is at the other ' +
                'edge of the section, next to 205.');
        expect(end.reason)
            .toBe('On the plan 201 is next to 216, but the trunk does not join them. ' +
                'The trunk reaches 201 through the offline section, so the break is at the other ' +
                'edge of the section, next to 205.');
        // A second look restates it, word for word.
        expect(B.pick(job, 201).text).toBe('You already stopped at 201. ' + end.text);
        expect(B.pick(job, 203).text)
            .toBe('Dead trunk on both sides of 203. The break is not here. ' +
                'A stop inside the offline section cannot say which way the supervisor or router is. ' +
                'A stop at either edge of it, 201 or 205, can.');
        expect(B.pick(job, 210).text)
            .toBe('Live trunk on both sides of 210. The break is not here. ' +
                'The break sits between an online room and an offline one, so it is at an edge of ' +
                'the offline section, 201 to 205. 210 is not next to that section.');
        const first = B.pick(job, 216);
        expect(first.text)
            .toBe('216 is the first controller on the trunk: the supervisor or router on one side, ' +
                'live trunk to 215 on the other. The break is not here. ' +
                'The trunk comes in at 216 and runs in room order. On the plan 216 is next to 201, ' +
                'but the trunk does not join them. The first offline room it reaches is 205, so the ' +
                'break is next to 205.');
        expect(first.reason)
            .toBe('The trunk comes in at 216 and runs in room order. On the plan 216 is next to 201, ' +
                'but the trunk does not join them. The first offline room it reaches is 205, so the ' +
                'break is next to 205.');
        expect(B.pick(job, 216).text).toBe('You already stopped at 216. ' + first.text);
        const found = B.pick(job, 205);
        expect(found.text)
            .toBe('Found it. The break is between 205 and 206. ' + JOB2_WHY + ' ' +
                'Found in 5 stops. Reading the pattern first gets it in 1.');
        expect(found.reason).toBe(JOB2_WHY);
        expect(found.text, 'the find leans on no "next to"').not.toContain('next to');
        // A finished job restates the finding and its reason, not the plan
        // clause of the stops before it.
        const done = B.pick(job, 201);
        expect(done.text)
            .toBe('This job is finished. The break is between 205 and 206. ' + JOB2_WHY + ' ' +
                'Found in 5 stops. Reading the pattern first gets it in 1. New job deals another.');
        expect(done.text).not.toContain('On the plan');
        expect(done.text).not.toContain('next to');

        // Read the pattern first: of the trunk's two end rooms, 201 is the
        // offline one, so 205, the section's other edge, is at the break.
        const clean = B.newJob('no-layout', B.OPENING['no-layout']);
        expect(B.pick(clean, 205).text)
            .toBe('Found it. The break is between 205 and 206. ' + JOB2_WHY + ' ' +
                'Found in 1 stop, the fewest this job takes.');
        // The online room on the other side of the break finds it too, and
        // the reason is the same: it is about the section, not the pick.
        const other = B.newJob('no-layout', B.OPENING['no-layout']);
        expect(B.pick(other, 206).reason).toBe(JOB2_WHY);
    });

    test('job 2, mirrored — 209 to 216 dark, break between 208 and 209, supervisor or router at 201', () => {
        const B = loadEngine();
        const job = B.makeJob('no-layout', 'low', 8);
        expect(B.pick(job, 216).text)
            .toBe('216 is the end of the trunk: dead trunk toward 215, and nothing past it. ' +
                'On the plan 216 is next to 201, but the trunk does not join them. ' +
                'The trunk reaches 216 through the offline section, so the break is at the other ' +
                'edge of the section, next to 209.');
        expect(B.pick(job, 201).text)
            .toBe('201 is the first controller on the trunk: the supervisor or router on one side, ' +
                'live trunk to 202 on the other. The break is not here. ' +
                'The trunk comes in at 201 and runs in room order. On the plan 201 is next to 216, ' +
                'but the trunk does not join them. The first offline room it reaches is 209, so the ' +
                'break is next to 209.');
        expect(B.pick(job, 204).text)
            .toBe('Live trunk on both sides of 204. The break is not here. ' +
                'The break sits between an online room and an offline one, so it is at an edge of ' +
                'the offline section, 209 to 216. 204 is not next to that section.');
        expect(B.pick(job, 212).text)
            .toBe('Dead trunk on both sides of 212. The break is not here. ' +
                'A stop inside the offline section cannot say which way the supervisor or router is. ' +
                'A stop at either edge of it, 209 or 216, can.');
        expect(B.pick(job, 208).text)
            .toBe('Found it. The break is between 208 and 209. On this made-up floor the trunk ' +
                'runs in room order, so the offline rooms, 209 to 216, are one section, and a break ' +
                'cuts off every controller past it, out to the end of the trunk. The trunk ends at ' +
                '201 or at 216, so the end of the trunk is the offline one, 216, and the break is at ' +
                'the section\'s other edge, at 209. ' +
                'Found in 5 stops. Reading the pattern first gets it in 1.');
    });

    test('job 3 opening — talker in 212, supervisor or router at 201', () => {
        const B = loadEngine();
        const job = B.newJob('flaky', B.OPENING.flaky);
        expect(B.pick(job, 208).text)
            .toBe('Trunk split past 208: 201 to 208 connected, 209 to 216 cut off. ' +
                'The connected part is stable, so the troublemaker is in the part cut off. ' +
                'May still hold the fault: 209 to 216.');
        expect(B.pick(job, 203).text)
            .toBe('Trunk split past 203: 201 to 203 connected, 204 to 216 cut off. ' +
                'The connected part is stable, which the earlier splits already told you. ' +
                'May still hold the fault: 209 to 216.');
        // The trunk was split past 203 a move ago, with 204 to 216 cut off.
        // This pick rejoins it: all sixteen are connected, none "still".
        expect(B.pick(job, 216).text)
            .toBe('216 is the last controller on the trunk, so a split past it cuts nothing off. ' +
                'It still counts as a split. All 16 controllers are connected and flaky. ' +
                'May still hold the fault: 209 to 216.');
        expect(B.pick(job, 216).text)
            .toBe('216 is the last controller on the trunk, so nothing is cut off past it. ' +
                'May still hold the fault: 209 to 216.');
        expect(B.pick(job, 212).text)
            .toBe('Trunk split past 212: 201 to 212 connected, 213 to 216 cut off. ' +
                'The connected part is flaky, so the troublemaker is in it. ' +
                'May still hold the fault: 209 to 212.');
        expect(B.pick(job, 212).text)
            .toBe('The trunk is already split past 212. May still hold the fault: 209 to 212.');
        expect(B.pick(job, 214).text)
            .toBe('Trunk split past 214: 201 to 214 connected, 215 to 216 cut off. ' +
                'The connected part is flaky, which the earlier splits already told you. ' +
                'May still hold the fault: 209 to 212.');
        expect(B.pick(job, 210).text)
            .toBe('Trunk split past 210: 201 to 210 connected, 211 to 216 cut off. ' +
                'The connected part is stable, so the troublemaker is in the part cut off. ' +
                'May still hold the fault: 211 to 212.');
        expect(B.pick(job, 211).text)
            .toBe('Trunk split past 211: 201 to 211 connected, 212 to 216 cut off. ' +
                'The connected part is stable, so the troublemaker is in the part cut off. ' +
                'One controller left: 212 is the troublemaker. ' +
                'Found in 7 splits. Splitting at the midpoint each time gets it in 4.');
        expect(job.stops).toBe(7);
        expect(B.pick(job, 211).text)
            .toBe('This job is finished. 212 is the troublemaker. Found in 7 splits. ' +
                'Splitting at the midpoint each time gets it in 4. New job deals another.');
        expect(job.stops, 'the double click is free').toBe(7);
    });

    // The job-3 method on the opening job, which is where the old wording
    // went wrong: the second split picks a controller the first one had
    // cut off. Before 212 is picked the plan shows 201 to 208 online and
    // 209 to 216 offline; after it, 201 to 212 are connected and flaky.
    // "201 to 212 still connected" and "still flaky" were false of that.
    test('job 3 by the midpoint — a second split rejoins the trunk, and the words say only what is', () => {
        const B = loadEngine();
        const job = B.newJob('flaky', B.OPENING.flaky);
        B.pick(job, 208);
        expect(statuses(B, job)[208]).toBe('online');
        expect(statuses(B, job)[212], '212 is cut off by the first split').toBe('offline');
        const second = B.pick(job, 212);
        expect(second.text)
            .toBe('Trunk split past 212: 201 to 212 connected, 213 to 216 cut off. ' +
                'The connected part is flaky, so the troublemaker is in it. ' +
                'May still hold the fault: 209 to 212.');
        expect(statuses(B, job)[208], '208 read online a move ago').toBe('flaky');
        expect(statuses(B, job)[212], '212 was cut off a move ago').toBe('flaky');
        expect(CONTINUITY.test(second.text)).toBe(false);
        // Anti-vacuity for the word list: it does catch the old sentences.
        for (const old of ['201 to 212 still connected, 213 to 216 cut off.',
            'The connected part is still flaky, so the troublemaker is in it.',
            'The connected part went stable, so the troublemaker is in the part cut off.',
            'that controller and everything nearer stay connected']) {
            expect(CONTINUITY.test(old), old).toBe(true);
        }
    });

    // Every state the method can reach, and every state anything can: one
    // split open at a time is a rule of the floor, so it is pinned as one.
    test('only one split is ever open, and a pick past the last controller rejoins the trunk', () => {
        const B = loadEngine();
        let states = 0;
        let rejoined = 0;
        let regained = 0;
        for (const make of everyJob(B, 'flaky')) {
            for (let a = 201; a <= 216; a++) {
                for (let b = 201; b <= 216; b++) {
                    const job = make();
                    const order = route(job.headEnd);
                    const first = B.pick(job, a);
                    const known = checkSplitSentence(first.text, job, a, route('low')).after;
                    if (job.solved) continue;
                    const before = statuses(B, job);
                    const r = B.pick(job, b);
                    states += 1;
                    const v = B.view(job);
                    const open = v.links.filter((l) => l.state === 'split');
                    const last = order[15];
                    check(open.length, `${a} then ${b}`).toBe(b === last ? 0 : 1);
                    if (b !== last) {
                        // The open segment is the one on b's far side.
                        check([open[0].a, open[0].b], `${a} then ${b}`)
                            .toEqual([b, order[order.indexOf(b) + 1]]);
                    } else if (a !== last) {
                        rejoined += 1;
                    }
                    check(statuses(B, job), `${a} then ${b}`)
                        .toEqual(expectedStatuses(job, b === last ? null : b));
                    // The second split put back rooms the first had cut off.
                    if (Object.keys(before).some((room) =>
                        before[room] === 'offline' && statuses(B, job)[room] !== 'offline')) regained += 1;
                    check(r.code === 'repeat', `${a} then ${b}`).toBe(a === b);
                    checkSplitSentence(r.text, job, b, known);
                }
            }
        }
        // Every pair of picks, less the four jobs one split solves.
        expect(states).toBe(32 * 16 * 16 - 4 * 16);
        expect(rejoined, 'a pick past the last controller closed an open split').toBeGreaterThan(400);
        expect(regained, 'a later split reconnected rooms an earlier one cut off').toBeGreaterThan(3000);
    });

    test('the supervisor or router on the high end reads the same way, mirrored', () => {
        const B = loadEngine();
        const job = B.makeJob('flaky', 'high', 0);       // talker in 216, wired straight to it
        expect(B.pick(job, 209).text)
            .toBe('Trunk split past 209: 209 to 216 connected, 201 to 208 cut off. ' +
                'The connected part is flaky, so the troublemaker is in it. ' +
                'May still hold the fault: 209 to 216.');
        expect(B.pick(job, 216).text)
            .toBe('Trunk split past 216: 216 connected, 201 to 215 cut off. ' +
                'The connected part is flaky, so the troublemaker is in it. ' +
                'One controller left: 216 is the troublemaker. ' +
                'Found in 2 splits, on a lucky cut. Splitting at the midpoint each time takes 4, ' +
                'wherever the troublemaker is.');
    });
});
