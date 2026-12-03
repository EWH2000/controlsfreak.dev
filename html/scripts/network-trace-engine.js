// ──────────────────────────────────────────────────────────────────────
// network-trace-engine.js — Level 4, "Trace it out", of the find-the-fault
// game on /simulators/network-fault-isolation.html. Six calls at six
// made-up depots built from one set of plans. Each depot's trunk has one
// break, and nobody has a drawing of the wire. The player reads the
// supervisor's list (who is offline, and every address), the plan and the
// one thing someone on site says, then stops at boxes. A stop that misses
// says whether the trunk is live or dead there and, above the ceiling,
// where the wire goes on if live or comes in from if dead, as a place on
// the plan, never a box's name. Each call's score is set against a
// careful trace: the engine's own reading of the same screen (PERSON,
// below).
//
// Loaded as a *classic* script (no type="module"), AFTER the engine it
// stands on. The page adds, inside its {% block scripts %} and before its
// own inline IIFE,
//
//     <script src="/scripts/network-isolation-engine.js"></script>
//     <script src="/scripts/network-trace-engine.js"></script>
//
// and reaches the API through the window.NetworkTrace global, the only
// global this file creates. It is a FACADE over window.NetworkIsolation:
// newShift, nextShift, view, act, nextCall, describe and name handle a
// Level 4 shift here and pass every other level straight through, result
// untouched, but for one thing: on Levels 1 to 3, nextShift hands
// NetworkIsolation null in place of a prev whose level is 4 (that engine
// cannot read one). LEVELS is the old engine's three rows plus Level 4's,
// and OPENING its three seeds plus Level 4's; BUILDING, againText,
// printText and notes are the old engine's own. A page that calls
// NetworkTrace wherever it called NetworkIsolation plays all four levels.
// network-isolation-engine.js is not changed by this file and does not
// know it exists, so Levels 1 to 3 deal and play exactly as before. For
// Level 4 this file takes two things from it: rng(), the seeded
// generator, and NAMES, so that name() knows a name id.
//
// PURE: no DOM, no timers, no storage, no Math.random, no clock. A shift
// is a pure function of (level, seed). Every rule of Level 4 and every
// sentence it prints lives in this file.
//
// WHERE THE RULES WERE MEASURED. tests/network-trace-engine.spec.js holds
// them (a pure-Node vm loader that loads the two engines together, as the
// page does). It measures the sixteen numeric odds the rules panel states
// against the dealt wire; the panel's "as likely as any other" statements
// are not measured. It counts the never-events over the calls its test 5
// deals and requires zero. With its own reading of the plan it checks,
// clause by clause against the hidden wire, every line returned by a stop
// at every box over the seeds its test 4 sweeps; it pins one line of every
// shape a stop can print word for word, and checks that line's clauses
// too. It holds the score lines to PERSON's stops. The level's words (the
// intro, the thirteen rules, their thirteen headings, the rules' five
// groups and a set of whole lines) are held to the spec's own written-out
// copy, so a changed word fails there.
//
// ── THE DEPOT (made up) ──────────────────────────────────────────────
// One plan, built six times. A ring of sixteen rooms round a vehicle bay:
// ring positions 0 to 15 run clockwise from the lobby on the south side,
// west first, and position p is Room 101 + p. Grid x runs east and y runs
// south. Each room's `side` is the hall it opens off: S, W, N or E.
// Three hall heaters hang one in each of the west, north and east halls
// (UH-1, UH-2, UH-3; a heater's `side` is its hall), and four air
// handlers stand in a row on the mezzanine over the bay (AH-1 at the west
// end to AH-4 at the east; their `side` is M). The panel in the bay,
// where the trunk starts, is not a box and is not on the list. PLAN
// below is all of this as frozen data for the page to draw. Rule 2 tells
// the player that the odds are for these depots only and that real
// sites differ.
//
// ── THE WIRE (dealCall) ──────────────────────────────────────────────
// Each call is a depot with its own wire, dealt from the shift's seed
// through three generator streams: one for the wire, the numbers, the
// replaced rooms, the cable that broke and what the person on site says;
// a second for whether a splice in view took the break; a third for the
// owner's sentence about another trade, and nothing else. The draws in
// each stream come in a fixed order, used or not.
//   - The first crew took the rooms in ring order from a first room, one
//     way round. In half the depots a later job re-fed a stretch of three
//     to five rooms (never the first crew's first room or last): the
//     trunk takes them after all the other rooms, from either end.
//   - The three heaters run along the hall ceiling (the heater run) and
//     the four air handlers along the mezzanine (the bank), each before
//     the first room, between any two or after the last, wired from
//     either end. Two times in three the last room before the heaters is
//     on the side of the first heater reached; one time in four the bank
//     comes straight after the heaters; otherwise each sits anywhere.
//   - Numbers: rooms are MAC 1 to 16 round the ring from a seam (half the
//     time where the trunk starts), rising with the wire three times in
//     four; heaters MAC 21 to 23 and air handlers 31 to 34, each set
//     rising along the wire three times in four. In one depot in four a
//     stretch of four or five rooms has its numbers shuffled, if at least
//     three rooms of the stretch still have a MAC.
//   - One, two or three rooms (3, 4 and 3 depots in ten) have an IP
//     controller: off the trunk, online, no MAC. Above each the old trunk
//     is spliced through, or ends if nothing came after. One splice in
//     four is well hidden, and a stop there shows nothing.
//   - The break: at least three trunk boxes stay online and three go
//     offline, and never between two heaters or two air handlers. On one
//     call in three where a splice that shows can take it within those
//     limits, one such splice has come apart; otherwise a cable broke
//     between two places the trunk shows. A well-hidden splice never
//     comes apart (the owner, 2026-12-02: "A hidden splice should never
//     be the problem, if it's hidden, it's good workmanship and should
//     stay together.").
//   - Someone on site says one thing, and it is true: whether a later job
//     happened, where the trunk comes off the mezzanine, or where it goes
//     first. The one exception is a side of rooms first, which is said
//     only as "I think" and is right nine times in ten. On one
//     call in four that has both a right and a wrong side with a box
//     offline, the owner instead says another trade had the ceiling open
//     along a side, a right side three times in four (the owner,
//     2026-12-02: "I would say it's a 75% chance that's where the break
//     is if the devices there are offline").
// The rules panel (LEVEL4.rules) states each of these to the player.
//
// ── THE LINE (dirKey, phrase) ────────────────────────────────────────
// dirKey(from, to) names the PLACE the cable heads for from box `from`,
// as a key, and phrase(from, key, out) words it ("goes on" when out,
// "comes in" otherwise). Two boxes can share a place: "over to the north
// side" fits six rooms. That is the point: the line says where on the
// plan, and the MACs and the plan say which box.
//
// ── A STOP, act(shift, id) ───────────────────────────────────────────
// One trip to one box. Codes: done · repeat · nothing · found · live ·
// dead. A stop at a new box costs one; a repeat and a stop on a closed
// call are free. Where the trunk shows, a stop finds a break in the cable
// from that box to the next place the trunk shows, on either side; a
// splice that shows and has come apart is found only at its own room. A
// miss says live or dead, and where the wire goes on if live or comes in
// from if dead; where the trunk ends, a miss says so, unless the end is
// well hidden. A stop at a replaced room with a well-hidden splice (or
// end) shows nothing. A result is { code, counted, text, device, moves
// (the call's stops so far), solved }. Unlike Levels 1 to 3 there is no
// `reason`.
//
// ── THE SCORE: par is a careful trace ────────────────────────────────
// A call's par is the number of stops PERSON takes on it. It is worked
// out when the call opens (newShift for call 1, nextCall for the rest)
// by playing a copy of the call with PERSON, so a page waits on one
// call's reading at a time and never on a stop. How long that wait is
// depends on the seed, because the copy replays the careful trace, which
// re-reads the screen at every stop. A reviewer timed 24,000 opens on
// seeds spread over the whole 32-bit range, in Node on a desktop: median
// 5 ms, one in a hundred over about 0.2 s, 28 over half a second, and the
// slowest 1.5 s, a bound on that sample only. A phone is slower. The
// typed columns the reader grows for this (open(), below) are kept for
// the next open and never shrunk: about 16 MB of them after that sweep.
// A find's line ends with the score: "One stop." or "N stops.", then "A
// careful trace takes the same here." or "... takes P here." (plus a
// sentence of advice when the player took more). After call 6 the line
// adds the shift's total and the sum of the six pars.
//
// ── PERSON, the careful trace ────────────────────────────────────────
// PERSON takes a view() and nothing else: never a shift, never the hidden
// wire. open(view) lists every wire and break the opening screen allows,
// each weighted by the odds the rules state and nothing else. What a line
// or a person says is read back from its WORDS (readLine, readSays): the
// view carries no key and no meaning tag. Each stop's line re-weighs the
// list (update). PERSON then sketches the single likeliest wire and stops
// where that sketch puts the break: a replaced room in the sketch's gap
// first, else its last online box, else its first offline box (its first
// offline box first when, leaving out the stops that showed nothing, its
// last two stops both missed on the live side), and failing all of those
// the box most likely to find. It never stops twice at one box: every
// pick skips the boxes already stopped at. PERSON is a function of the
// view's devices, says and log. Every call has a box where a stop finds
// the break, so a par copy closes within 23 stops; parOf's guard, which
// throws once its loop has run more than 40 times, is a backstop that
// play cannot reach.
//
// ── THE VIEW, the hiding boundary ────────────────────────────────────
// view(shift) for Level 4 is built fresh as plain data each time. While a
// call is open it carries WORDS only: no wire, no break, no direction
// key on a line, no meaning tag on what a person says (the engine keeps
// its own copy of each meaning in the hidden call). Once a call is
// closed, view().reveal carries that call's wire, its splices and its
// break, so the page can draw how the trunk really ran. The fields:
//   level 4, title, seed, intro, rules (thirteen strings)
//   heads        thirteen short headings, one per rules paragraph, in
//                the same order (LEVEL4.heads)
//   chip
//   call (1 to 6), calls (6), depot ('A' to 'F'),
//   phase 'work' | 'closed' | 'done' (done: call 6 closed)
//   jobText      "Call N of 6, Depot X. N controllers are offline."
//   unit 'stop', evidence ['list', 'addresses', 'says'] (no drawing)
//   says         [{ who, text }], one a call
//   devices      23 rows in list order (rooms 101 to 116, UH-1 to UH-3,
//                AH-1 to AH-4): { id, kind, side, x, y, label, short,
//                address ('MAC n' or 'IP 10.0.4.n'), ip (boolean), mac
//                (number, or null when ip), status ('online' or
//                'offline'), stopped (boolean) }
//   lists        { offline: { head, items: [{ id, short, address }] },
//                  online: 'N controllers are online.' }
//   log          [{ device, code, text }], this call's stops that missed
//                (a find is not logged)
//   notes        earlier calls of the shift: [{ depot, offline: [ids],
//                log, found }]
//   moves        { stops, total } (the two are equal on this level)
//   par          null while the call is open, then the call's par
//   last         the last result on this call, or null
//   marks        [] while open, then [found]: { type: 'break', net: 'D',
//                up, down, at } (at: the room whose splice came apart, or
//                null)
//   reveal       only once the call is closed: { wire: [ids, panel end
//                first], splices: [{ id, hidden }] in wire order, break:
//                { up, down, at } }
// It has no `names`, `startText`, `score`, `shift`, `split` or `suspects`.
//
// ── API (window.NetworkTrace) ────────────────────────────────────────
//
//   Data (frozen)
//     LEVELS     NetworkIsolation.LEVELS' three rows (the same objects),
//                then the Level 4 row: { id: 4, title, button, names: [],
//                chip, evidence, intro, heads, rules, plan: 'depot',
//                ruleGroups }. `heads` is one short heading per rules
//                paragraph, in order (view() carries it too). `ruleGroups`
//                is [{ label, count }], five groups over the rules in
//                order, for the page to fold the panel into one disclosure
//                per group: each group takes the next `count` paragraphs,
//                and the counts sum to rules.length (2, 5, 3, 2, 1 of 13).
//                view() does not carry it. `plan` and `ruleGroups` are on
//                the Level 4 row only, so a page branches on the row, never
//                on a level number.
//     OPENING    { 1: 9, 2: 36, 3: 291, 4: 434 }, the seed each level
//                opens on (Levels 1 to 3 as NetworkIsolation.OPENING)
//     PLAN       the depot: { boxes: [{ id, kind ('room' | 'heater' |
//                'bank'), side, x, y, label, short }] in list order,
//                ring: room ids by ring position, heaterHall: { heater
//                id: side }, mezzanine: air handler ids west to east,
//                panel: { id, x, y, label }, sides: { N: 'north', ... } }
//     BUILDING   NetworkIsolation.BUILDING (Levels 1 to 3's building)
//
//   Playing. Level 4 below; any other level is NetworkIsolation's.
//     newShift(level, seed)      → shift. seed is read as an unsigned
//                                  32-bit value; the same arguments give
//                                  deep-equal shifts. Works out call 1's
//                                  par before it returns.
//     nextShift(level, seed, prev) → newShift(level, seed) when prev is
//                                  null or not a Level 4 shift (a prev
//                                  that fails the shape check below is
//                                  not one); otherwise steps the seed by
//                                  one, up to 64 times, while call 1 opens
//                                  on the same screen as prev's call 1
//                                  (every address and status, and what is
//                                  said). The shift carries the seed it
//                                  was dealt from.
//     view(shift)                → the view above
//     act(shift, id)             → a stop's result (above). An id that is
//                                  not a string, or names no box, throws
//                                  an Error that names it (as 'that' when
//                                  String() cannot turn it into words).
//     nextCall(shift)            → { code, counted, text }: next (works
//                                  out the new call's par) · not-yet ·
//                                  shift-done
//     describe(shift, id)        → the readout for a selected box: { id,
//                                  level: null (the depot has no floors),
//                                  strong: label, rest: ' · ' + address
//                                  + ' · ', status, act: { label:
//                                  'Stop at ' + short, enabled } }. With
//                                  id null: { id: null, act }. On a
//                                  closed call act is 'This call is
//                                  closed', not enabled. Any other id that
//                                  is not a string, or names no box,
//                                  throws as act's does.
//     name(shift, nameId)        → as on Level 1, which also has no
//                                  names: { code: 'no-names', counted:
//                                  false, text, reason: '' }, or code
//                                  'done' on a closed call. An unknown
//                                  name id throws. The no-names text is
//                                  Level 4's own: 'This level has one
//                                  kind of problem, a break in the trunk.
//                                  Go and find it.'
//     againText(moves, before)   → NetworkIsolation.againText, for every
//                                  level. A Level 4 view has no shift
//                                  total: a closed call's stops are its
//                                  note's log length plus one (its find),
//                                  and the call in play's are moves.total.
//     printText, notes           → NetworkIsolation's (drawings of Levels
//                                  1 to 3; Level 4 has none)
//
//   For the spec only
//     truth(shift)               → Level 4: a copy of the call in play's
//                                  hidden deal (the wire W as box indices,
//                                  ip, mac, the break lNode / fNode / at,
//                                  says with what each asserts, and the
//                                  deal's other draws). Levels 1 to 3:
//                                  NetworkIsolation.truth. The page must
//                                  never call it.
//
//   A shift is plain data: { level: 4, seed, index (the call in play),
//   calls: [ { deal, stops, stopped, log, solved, found, last, par } ] }.
//   view, act and nextCall read it; act, nextCall and name change it. A
//   call whose par is -1 is a reading copy (parOf's): its find still ends
//   "One stop." or "N stops.", but without the sentence that sets the
//   stops against a careful trace (or, on call 6, the shift's totals).
//   The shape check: view, act, nextCall, describe, name and truth, handed
//   a value whose level is 4, first check in constant time that it is an
//   object with an integer index from 0 to 5 and calls an array of 6, and
//   otherwise throw 'NetworkTrace: not a shift'. Failing that check is
//   what is refused by name. A shift that passes it but is broken inside
//   (a call that has lost its deal, say) is outside the contract: handed
//   one, the facade may throw, often a bare TypeError, and when act
//   throws on it the shift is as it was, since act makes every read
//   before its first change.
//
// Consumers: simulators/network-fault-isolation.html (a hidden page).
// Tests: tests/network-trace-engine.spec.js (pure-Node vm loader, with
// network-isolation-engine.js loaded first in the same context).
// ──────────────────────────────────────────────────────────────────────

'use strict';

const NetworkTrace = (function () {
    'use strict';

    // The engine this one stands on: loaded first, as a classic script, so
    // its global is in scope here (and on window in a browser).
    const NI = typeof NetworkIsolation !== 'undefined' ? NetworkIsolation
        : (typeof window !== 'undefined' ? window.NetworkIsolation : undefined);
    if (!NI) throw new Error('NetworkTrace: load /scripts/network-isolation-engine.js first');

    function deepFreeze(o) {
        Object.keys(o).forEach((k) => {
            const v = o[k];
            if (v && typeof v === 'object' && !Object.isFrozen(v)) deepFreeze(v);
        });
        return Object.freeze(o);
    }

    // ── The plan: one made-up depot, built six times ─────────────────
    // Nodes 0..15 are the rooms by ring position, 16..18 the hall heaters,
    // 19..22 the air handlers on the mezzanine over the bay.
    const NODES = [];
    function room(p, side, x, y) {
        NODES[p] = { n: p, id: String(101 + p), kind: 'room', side: side, x: x, y: y, short: String(101 + p), label: 'Room ' + (101 + p) };
    }
    room(0, 'S', 2.5, 4); room(1, 'S', 1.5, 4);
    room(2, 'W', 0, 3); room(3, 'W', 0, 2); room(4, 'W', 0, 1);
    for (let i = 0; i < 6; i++) room(5 + i, 'N', 1 + i, 0);
    room(11, 'E', 7, 1); room(12, 'E', 7, 2); room(13, 'E', 7, 3);
    room(14, 'S', 5.5, 4); room(15, 'S', 4.5, 4);
    [['W', 1, 2], ['N', 3.5, 1], ['E', 6, 2]].forEach((u, i) => {
        NODES[16 + i] = { n: 16 + i, id: 'UH-' + (i + 1), kind: 'heater', side: u[0], x: u[1], y: u[2], short: 'UH-' + (i + 1), label: 'Hall heater UH-' + (i + 1) };
    });
    for (let i = 0; i < 4; i++) {
        NODES[19 + i] = { n: 19 + i, id: 'AH-' + (i + 1), kind: 'bank', side: 'M', x: 2.6 + 0.6 * i, y: 2.4, short: 'AH-' + (i + 1), label: 'Air handler AH-' + (i + 1) };
    }
    const ROUTER = { id: 'PANEL', x: 3.5, y: 3.2, label: 'the panel in the bay' };
    const N_OF = {};
    NODES.forEach((d) => { N_OF[d.id] = d.n; });
    const SIDEWORD = { N: 'north', E: 'east', S: 'south', W: 'west' };
    const isRoom = (n) => n < 16;
    const isUH = (n) => n >= 16 && n <= 18;
    const isAH = (n) => n >= 19;

    // ── The line: which way the wire leaves a box ────────────────────
    // dirKey(from, to) is the PLACE the cable heads for, as a key. Two
    // different boxes can share a key: that is the point.
    //   R:<side>:<end>  a room further along the same hall, toward an end
    //   S:<side>        a room on another side (from a room), a room on
    //                   that side (from a heater or the bank)
    //   H               a hall heater, from a room or the bank
    //   HH:<side>       the next heater, along the hall ceiling
    //   M               the mezzanine, from a room or a heater
    //   B:<end>         the next air handler along the bank
    // endWord: along a south or north hall, or the bank, east or west; along
    // a west or east hall, north or south.
    function endWord(from, to) {
        const a = NODES[from];
        const b = NODES[to];
        if (a.side === 'N' || a.side === 'S' || a.side === 'M') return b.x > a.x ? 'east' : 'west';
        return b.y > a.y ? 'south' : 'north';
    }
    function dirKey(from, to) {
        if (isRoom(to)) {
            if (isRoom(from) && NODES[from].side === NODES[to].side) return 'R:' + NODES[to].side + ':' + endWord(from, to);
            return 'S:' + NODES[to].side;
        }
        if (isUH(to)) return isUH(from) ? 'HH:' + NODES[to].side : 'H';
        return isAH(from) ? 'B:' + endWord(from, to) : 'M';
    }
    // The words for a key, as seen from `from`. out: the wire goes on ...;
    // in: the wire comes in ...
    function phrase(from, key, out) {
        const p = key.split(':');
        const f = NODES[from];
        // "further toward": a direction from the box you are at, never where the room sits in its hall
        if (p[0] === 'R') return (out ? 'to' : 'from') + ' a room further toward the ' + p[2] + ' end of the ' + SIDEWORD[p[1]] + ' hall';
        if (p[0] === 'S') {
            if (f.kind === 'room') return (out ? 'over to the ' : 'from the ') + SIDEWORD[p[1]] + ' side';
            if (f.kind === 'heater') return (out ? 'into a room on the ' : 'from a room on the ') + SIDEWORD[p[1]] + ' side';
            return out ? 'down to the ' + SIDEWORD[p[1]] + ' side' : 'from the ' + SIDEWORD[p[1]] + ' side below';
        }
        if (p[0] === 'H') {
            // From a room or an air handler the wire only ever meets the
            // heater run at one of its two ends (UH-1 or UH-3), so the
            // phrase says so; "the hall" alone read as the heater in this
            // room's own hall. No comma: a find carries the same words
            // mid-sentence.
            if (f.kind === 'room') return out ? 'out into the hall to one end of the heater run' : 'from one end of the heater run in the hall';
            return out ? 'down into the hall to one end of the heater run' : 'from one end of the heater run in the hall below';
        }
        if (p[0] === 'HH') return 'along the hall ceiling ' + (out ? 'to the ' : 'from the ') + SIDEWORD[p[1]] + ' hall';
        if (p[0] === 'M') return out ? 'up to the mezzanine' : 'from the mezzanine';
        if (p[0] === 'B') return (out ? 'to' : 'from') + ' the next air handler along the bank, toward the ' + p[1] + ' end';
        throw new Error('NetworkTrace: no words for ' + key);
    }

    // ── The odds the rules state. The deal and PERSON use exactly these,
    // and nothing overrides them. ─────────────────────────────────────
    const DEFAULTS = Object.freeze({
        P_LATER: 0.5,         // a later job re-fed a stretch
        P_PATTERN: 0.25,      // the bank comes straight after the hall heaters
        P_UHSIDE: 2 / 3,      // the last room before the heaters is on the first heater's side (the bank can sit between them)
        P_SEAM: 0.5,          // the numbering starts at the trunk's first room
        P_NUMDIR: 0.75,       // the room numbers go up the way the wire runs
        P_UNITDIR: 0.75,      // the heaters' and air handlers' numbers go up along the wire
        P_NORHYME: 0.25,      // a stretch with its numbers in no order
        P_HIDDEN: 0.25,       // a splice that is well hidden
        P_SPLICE: 1 / 3,      // the break is AT a splice (it has come apart), on calls where a splice IN VIEW can take it
        P_TRADE: 0.25,        // the owner says another trade had the ceiling open along a side, on calls where he can
        P_TRADE_HIT: 0.75,    // the owner's own number: a stop at some room on that side, or the heater in its hall, finds the break
        P_IP: Object.freeze([0.3, 0.4, 0.3]), // one, two or three replaced rooms
        P_SAYS: 1,            // someone on site has something to say
        P_THINK: 0.9,         // someone who says "I think" is right
        MIN_SIDE: 3,          // at least this many controllers stay online, and at least this many go offline
    });

    // ── The deal ─────────────────────────────────────────────────────
    function ringWalk(k, d) {
        const a = [];
        for (let i = 0; i < 16; i++) a.push((((k + d * i) % 16) + 16) % 16);
        return a;
    }
    function roomOrder(k, d, later) {
        const base = ringWalk(k, d);
        if (!later) return base;
        const moved = base.slice(later.s, later.s + later.len);
        if (later.rev) moved.reverse();
        return base.slice(0, later.s).concat(base.slice(later.s + later.len), moved);
    }
    const U_RUN = { 1: [16, 17, 18], '-1': [18, 17, 16] };
    const M_RUN = { 1: [19, 20, 21, 22], '-1': [22, 21, 20, 19] };
    // The wire: the room order R with the heater run at gap gU and the bank
    // at gap gM (gap g sits before R[g]; gap 16 is after the last room).
    function wireOf(R, gU, dirU, gM, dirM, uFirst) {
        const W = [];
        for (let g = 0; g <= 16; g++) {
            const u = g === gU ? U_RUN[dirU] : null;
            const m = g === gM ? M_RUN[dirM] : null;
            if (u && m) { if (uFirst) { W.push.apply(W, u); W.push.apply(W, m); } else { W.push.apply(W, m); W.push.apply(W, u); } }
            else if (u) W.push.apply(W, u);
            else if (m) W.push.apply(W, m);
            if (g < 16) W.push(R[g]);
        }
        return W;
    }
    // MAC of the room at ring position p, numbered from the seam edge
    // (between positions e and e+1) going numDir.
    function ringMac(p, e, numDir) {
        return numDir === 1 ? ((p - (e + 1) + 32) % 16) + 1 : ((e - p + 32) % 16) + 1;
    }

    // next: the stream that deals the wire, the numbers, the replaced rooms,
    // the cable that broke and what the person on site says. next2: whether
    // a splice in view took the break. next3: the owner's sentence about
    // another trade, and nothing else. Every draw is taken in this order
    // whether or not it is used.
    function dealCall(next, next2, next3, opt) {
        const d = next() < 0.5 ? 1 : -1;
        const k = Math.floor(next() * 16);
        const rl = next(); const r1 = next(); const r2 = next(); const r3 = next();
        let later = null;
        if (rl < opt.P_LATER) {
            const len = 3 + Math.floor(r1 * 3);
            later = { s: 1 + Math.floor(r2 * (15 - len)), len: len, rev: r3 < 0.5 };
        }
        const R = roomOrder(k, d, later);
        const dirU = next() < 0.5 ? 1 : -1;
        const dirM = next() < 0.5 ? 1 : -1;
        const ru1 = next(); const ru2 = next(); const ru3 = next();
        let gU;
        if (ru1 < opt.P_UHSIDE) {
            const side = dirU === 1 ? 'W' : 'E';
            const gaps = [];
            for (let g = 1; g <= 16; g++) if (NODES[R[g - 1]].side === side) gaps.push(g);
            gU = gaps[Math.floor(ru2 * gaps.length)];
        } else gU = Math.floor(ru3 * 17);
        const rp = next(); const rm = next(); const ro = next();
        let gM; let uFirst = true;
        if (rp < opt.P_PATTERN) gM = gU;
        else { gM = Math.floor(rm * 17); if (gM === gU) uFirst = ro < 0.5; }
        const W = wireOf(R, gU, dirU, gM, dirM, uFirst);

        // numbers
        const entryEdge = d === 1 ? (k + 15) % 16 : k;
        const rs = next(); const rs2 = next();
        const seamEdge = rs < opt.P_SEAM ? entryEdge : Math.floor(rs2 * 16);
        const numDir = next() < opt.P_NUMDIR ? d : -d;
        const mac = {};
        for (let p = 0; p < 16; p++) mac[p] = ringMac(p, seamEdge, numDir);
        const uUp = next() < opt.P_UNITDIR;
        const mUp = next() < opt.P_UNITDIR;
        U_RUN[dirU].forEach((n, i) => { mac[n] = uUp ? 21 + i : 23 - i; });
        M_RUN[dirM].forEach((n, i) => { mac[n] = mUp ? 31 + i : 34 - i; });

        // replaced rooms
        const rc = next();
        const nIp = rc < opt.P_IP[0] ? 1 : (rc < opt.P_IP[0] + opt.P_IP[1] ? 2 : 3);
        const pool = [];
        for (let p = 0; p < 16; p++) pool.push(p);
        const ip = {};
        for (let i = 0; i < 3; i++) {
            const j = i + Math.floor(next() * (16 - i));
            const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
            const hidden = next() < opt.P_HIDDEN;
            if (i < nIp) ip[pool[i]] = { hidden: hidden };
        }

        // a stretch with its numbers in no order
        const rn = next(); const rn1 = next(); const rn2 = next();
        const draws = [next(), next(), next(), next(), next()];
        let noRhyme = null;
        if (rn < opt.P_NORHYME) {
            const len = 4 + Math.floor(rn1 * 2);
            const start = Math.floor(rn2 * 16);
            const ps = [];
            for (let i = 0; i < len; i++) { const p = (start + i) % 16; if (!ip[p]) ps.push(p); }
            if (ps.length >= 3) {
                const macs = ps.map((p) => mac[p]);
                const perm = macs.slice();
                for (let i = perm.length - 1; i >= 1; i--) { const j = Math.floor(draws[i] * (i + 1)); const t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
                if (perm.every((m, i) => m === macs[i])) perm.push(perm.shift());
                ps.forEach((p, i) => { mac[p] = perm[i]; });
                noRhyme = ps.slice();
            }
        }
        Object.keys(ip).forEach((p) => { mac[p] = null; });

        // the break
        const tb = W.filter((n) => !ip[n]);
        const gaps = [];
        for (let t = opt.MIN_SIDE; t <= tb.length - opt.MIN_SIDE; t++) {
            if (isUH(tb[t - 1]) && isUH(tb[t])) continue;
            if (isAH(tb[t - 1]) && isAH(tb[t])) continue;
            gaps.push(t);
        }
        let t = gaps[Math.floor(next() * gaps.length)];
        // A splice is a likely place for a break, and a well-hidden splice is
        // good workmanship and holds. So the splices that can take the break
        // are those IN VIEW with at least MIN_SIDE trunk boxes before them on
        // the wire and at least MIN_SIDE after.
        const spl = [];
        let seen = 0;
        W.forEach((n) => {
            if (!ip[n]) { seen++; return; }
            if (!ip[n].hidden && seen >= opt.MIN_SIDE && seen <= tb.length - opt.MIN_SIDE) spl.push({ n: n, t: seen });
        });
        const rx1 = next2(); const rx2 = next2();
        let at = null;
        if (spl.length && rx1 < opt.P_SPLICE) { const pk = spl[Math.floor(rx2 * spl.length)]; at = pk.n; t = pk.t; }
        const L = tb[t - 1];
        const F = tb[t];
        const between = W.slice(W.indexOf(L) + 1, W.indexOf(F));
        const shown = [L].concat(between.filter((n) => !ip[n].hidden), [F]);
        const sub = Math.floor(next() * (shown.length - 1));
        let lNode; let fNode;
        if (at === null) { lNode = shown[sub]; fNode = shown[sub + 1]; }           // a cable broke (it may run past a well-hidden splice, which holds)
        else { lNode = at; fNode = at; }                                            // the splice in view has come apart

        // what someone on site says: one true thing
        const rq = next(); const rq2 = next(); const draws2 = [next(), next()];
        const says = [];
        if (rq < opt.P_SAYS) {
            const kind = Math.floor(rq2 * 3);
            if (kind === 0) {
                says.push(later
                    ? { who: 'Building owner', text: 'An outfit came back a few years in and re-fed some of the rooms. I could not tell you which ones.', asserts: { type: 'later', value: true } }
                    // every depot has one to three replaced controllers, each with a splice (or the end) above
                    // it, so the owner sets those apart and says only what the deal means: no later job re-fed rooms
                    : { who: 'Building owner', text: 'Other than replacing what failed, no outfit has come back and re-fed any of the rooms.', asserts: { type: 'later', value: false } });
            } else if (kind === 1) {
                const i = W.indexOf(M_RUN[dirM][3]);
                const nx = i + 1 < W.length ? W[i + 1] : null;
                if (nx === null) says.push({ who: 'A tech who has been here', text: 'The air handlers were the last thing on that trunk.', asserts: { type: 'bankExit', to: 'end' } });
                else if (isUH(nx)) says.push({ who: 'A tech who has been here', text: 'I remember the trunk coming off the mezzanine and down into the hall heaters.', asserts: { type: 'bankExit', to: 'hall' } });
                else says.push({ who: 'A tech who has been here', text: 'I remember the trunk coming off the mezzanine and down to the ' + SIDEWORD[NODES[nx].side] + ' side.', asserts: { type: 'bankExit', to: NODES[nx].side } });
            } else {
                const f = W[0];
                const rq3 = draws2[0]; const rq4 = draws2[1];
                if (isUH(f)) says.push({ who: 'A tech who has been here', text: 'From the panel the trunk goes to the hall heaters first.', asserts: { type: 'first', to: 'hall' } });
                else if (isAH(f)) says.push({ who: 'A tech who has been here', text: 'From the panel the trunk goes up to the mezzanine first.', asserts: { type: 'first', to: 'bank' } });
                else {
                    // a memory, and worded as one: right P_THINK of the time (nine times in ten); wrong, any other side
                    let side = NODES[f].side;
                    if (rq3 >= opt.P_THINK) { const others = ['N', 'E', 'S', 'W'].filter((x) => x !== side); side = others[Math.floor(rq4 * 3)]; }
                    says.push({ who: 'A tech who has been here', text: 'I think the trunk drops into the ' + SIDEWORD[side] + ' side first, but do not hold me to it.', asserts: { type: 'thinkFirst', to: side } });
                }
            }
        }
        // Where another trade has been working: what happened in the building,
        // so it is said flat. The owner names only a side that has a
        // controller offline (a room on that side, or the heater in its hall),
        // and three times in four it is a RIGHT side: one where a stop finds
        // the break, the side of lNode or fNode (a room, a replaced room with
        // its splice in view, or a hall heater, which is on its hall's side;
        // the mezzanine is no side). Otherwise it is a WRONG side: one with a
        // controller offline where no stop finds. To be three in four exactly,
        // the sentence is dealt only on calls where both kinds of side exist,
        // then P_TRADE of the time, in place of the call's other sentence.
        const rt1 = next3(); const rt2 = next3(); const rt3 = next3();
        let trade = null;
        const offSides = [];                                    // sides with a controller offline, in plan order
        ['N', 'E', 'S', 'W'].forEach((sd) => { if (tb.some((n, i) => i >= t && NODES[n].side === sd)) offSides.push(sd); });
        const bs = [];
        [lNode, fNode].forEach((n) => { const sd = NODES[n].side; if (sd !== 'M' && bs.indexOf(sd) === -1) bs.push(sd); });
        const rightOff = offSides.filter((x) => bs.indexOf(x) !== -1);
        const wrongOff = offSides.filter((x) => bs.indexOf(x) === -1);
        const tradeCan = rightOff.length > 0 && wrongOff.length > 0;
        if (tradeCan && rt1 < opt.P_TRADE) {
            const pool = rt2 < opt.P_TRADE_HIT ? rightOff : wrongOff;
            const side = pool[Math.floor(rt3 * pool.length)];
            says.length = 0;
            says.push({ who: 'Building owner', text: 'Another trade had the ceiling open along the ' + SIDEWORD[side] + ' side not long ago.', asserts: { type: 'trade', to: side } });
            trade = { side: side, under: bs.indexOf(side) !== -1 };
        }
        // The hidden deal. The engine reads W, ip, mac, says, tb, t, lNode,
        // fNode and at; the rest is the deal's own record of its draws, which
        // truth() hands to the spec.
        return {
            trade: trade, tradeCan: tradeCan, offSides: offSides, uUp: uUp, mUp: mUp,
            d: d, k: k, later: later, R: R, gU: gU, dirU: dirU, gM: gM, dirM: dirM, uFirst: uFirst, W: W,
            seamEdge: seamEdge, numDir: numDir, mac: mac, ip: ip, noRhyme: noRhyme, tb: tb, t: t,
            L: L, F: F, lNode: lNode, fNode: fNode, at: at, canSplice: spl.length, says: says,
        };
    }

    // ── The level row. Every string exact: the spec holds the intro and
    // the rules to its own written-out copy. ──────────────────────────
    const LEVEL4 = deepFreeze({
        id: 4, title: 'Trace it out', button: 'Level 4 · Trace it out', names: [], chip: 'Offline',
        evidence: ['list', 'addresses', 'says'],
        // The intro's last sentence says once, before play, what "a careful
        // trace" in every score line is: par, PERSON on the same view. A
        // dead miss says where the wire comes IN from, so the intro says
        // both directions, not "which way the wire leaves".
        intro: 'Six calls at six depots built from one set of plans. Each has a break in its trunk, and nobody has a drawing of the wire. ' +
               'The list, the MACs and the plan say where to start. When a stop misses, look above the ceiling: ' +
               'where the trunk shows, the stop says where the wire goes on if live, or comes in from if dead. ' +
               'Your stops are set against a careful trace: the game\'s own reading of the same screen, which sketches the likeliest wire, stops where that puts the break, and redraws after each stop\'s line.',
        // A short heading for each rules paragraph, in the same order. One to
        // three words each, and no claim of their own: each names what its
        // paragraph is about. view() carries them as `heads`.
        heads: ['The list', 'These depots', 'The rooms', 'Heaters, air handlers', 'The numbers', 'A later job', 'Replaced rooms', 'The break',
                'Splices', 'A stop', 'People on site', 'Another trade', 'Everything else'],
        rules: [
            'The list is each depot\'s supervisor report, every controller, online or offline, with its address: a MAC on the trunk, or an IP address where a failed controller was replaced. ' +
                'The panel in the bay, where the trunk starts, is not listed.',
            'Every depot has the same plan and its own wire. ' +
                'The odds here are for these depots only. Real sites differ: tidier work hides more splices and keeps its numbers in better order.',
            // True where it stands: how the first crew ran the rooms. The
            // paragraphs after it say what interrupts that and what changed.
            'The first crew took the rooms in ring order: from any room, one way round, to the room beside it. ' +
                'Interruptions and later changes follow.',
            // "The heater run" is the three heaters and "the bank" the four
            // air handlers; "each" in the Otherwise sentence is those two.
            'The trunk also takes the three hall heaters, one after another along the hall ceiling (the heater run), and the four air handlers, likewise along the mezzanine (the bank). ' +
                'Each can sit before the first room, between any two (re-fed or replaced rooms too) or after the last, wired from either end. ' +
                'Two times in three the last room before the heaters is on the side of the first heater reached. One time in four the bank comes straight after the heaters. ' +
                'Otherwise each sits anywhere, those places included.',
            // The two exceptions are named before anything leans on them, so
            // the first room's number is claimed only with them set aside.
            // "Out of order", since a stretch can come out exactly reversed.
            'The rooms are MAC 1 to 16 in order round the ring, with two exceptions. A replaced room has no MAC. ' +
                'In one depot in four a stretch of four or five rooms has its own numbers out of order, if at least three of them still have a MAC. ' +
                'Half the time the numbering starts where the trunk does (its first room is MAC 1, or 16 if the numbers run against the wire, exceptions aside); otherwise at any room. ' +
                'Three times in four the numbers rise the way the wire runs. The heaters are MAC 21 to 23 and the air handlers 31 to 34; each set rises along the wire three times in four.',
            'In half the depots a later job re-fed a stretch of three, four or five rooms, never the first crew\'s first room or last: the trunk takes them after all the other rooms, from either end, numbers as they were.',
            // "Finds" is kept for finding the break: a stop at a replaced room
            // SHOWS the splice or the end.
            'Three depots in ten have one room with an IP controller, four have two, three have three. Each is off the trunk and stays online. ' +
                'Above such a room the old trunk is spliced through, or ends if nothing came after. ' +
                'Three times in four a stop there shows the splice or the end. Otherwise it is well hidden: the stop shows nothing.',
            'A break takes every controller past it on the trunk offline and none before it. At least three on the trunk stay online and three go offline, and no break is between two hall heaters or two air handlers.',
            // The owner: "A hidden splice should never be the problem, if it's
            // hidden, it's good workmanship and should stay together." The
            // share is stated over the splices that show.
            'A splice is a likely place for a break. A well-hidden splice is good work and never comes apart. ' +
                'A splice that shows can come apart only where that leaves at least three on the trunk online and three offline. ' +
                'On one call in three with such a splice, one has come apart: only a stop at that room finds the break.',
            // The places are named (the mezzanine is a place, four boxes);
            // the end is said where the trunk ends, unless that end is well
            // hidden.
            'A stop, one trip to one box, costs one; looking is free. Where the trunk shows, it finds a break in the cable from that box to the next place the trunk shows, on either side. ' +
                'A miss there says whether the trunk is live or dead, and where the wire goes on if live or comes in from if dead. ' +
                'That is a place on the plan (a side, the hall, the mezzanine), never a box\'s name; sometimes only one box fits. ' +
                'Where the trunk ends, a miss says so, unless the end is well hidden.',
            'On every call the owner, or a tech who has been here, says one thing. It is true unless they say "I think": then they are right nine times in ten, and when wrong they name any other side. ' +
                'They say "I think" only about which side of rooms the trunk drops into first. A tech who puts the heaters or the mezzanine first says so outright.',
            // The owner: "I would say it's a 75% chance that's where the break is
            // if the devices there are offline". The sentence is dealt only where
            // a side with a controller offline could be right and another could
            // be wrong, so that three in four is exact. Every condition the
            // readers use is said: which sides he can name, what "right" is,
            // when he has it to say, how often, and that it replaces the
            // call's other sentence.
            'Sometimes the owner says another trade had the ceiling open along one side (the mezzanine is not a side). ' +
                'He names only a side where a room, or the heater in its hall (the south side has none), is offline. ' +
                'Three times in four that side is right: a stop at some room on it, online or offline, or at that heater, finds the break. ' +
                'He says this only where at least one such side is right and another is wrong, and then on one call in four, in place of the call\'s other sentence.',
            'Where no odds are given, every choice is as likely as any other: the first room, which way round, where the heaters and the bank sit and from which end, ' +
                'a later job\'s length, then its rooms, the stretch out of order, the rooms replaced, the splice that came apart, ' +
                'which two controllers side by side on the trunk a broken cable lies between, then which cable where splices that show divide it, ' +
                'which right or wrong side the owner names, and otherwise what the person on site happens to know.',
        ],
        plan: 'depot',
        // How the page folds the rules panel: one disclosure per group, each
        // taking the next `count` paragraphs in order. The counts sum to
        // rules.length.
        ruleGroups: [
            { label: 'The list and these depots', count: 2 },
            { label: 'How the depots were wired and numbered', count: 5 },
            { label: 'A break, and what a stop shows', count: 3 },
            { label: 'What people say', count: 2 },
            { label: 'Where no odds are given', count: 1 },
        ],
    });
    if (LEVEL4.heads.length !== LEVEL4.rules.length) throw new Error('NetworkTrace: a heading for every rules paragraph');
    const LEVELS = Object.freeze(NI.LEVELS.concat([LEVEL4]));

    // The seed each level opens on. Level 4 opens on seed 434, picked to
    // show the level: along a careful trace's own stops it has a miss on
    // each side of a break, a stop that shows nothing, a find past a
    // well-hidden splice and a splice in view come apart, and no call over
    // four stops. The spec pins all of that.
    const OPENING = deepFreeze({ 1: NI.OPENING[1], 2: NI.OPENING[2], 3: NI.OPENING[3], 4: 434 });

    const isTrace = (shift) => shift !== null && typeof shift === 'object' && shift.level === 4;
    // The Level 4 path's one shape check, constant time (it walks nothing):
    // an object with level 4, an integer index 0 to 5 and six calls.
    const isShift4 = (shift) => isTrace(shift) && Number.isInteger(shift.index) && shift.index >= 0 && shift.index <= 5 &&
        Array.isArray(shift.calls) && shift.calls.length === 6;
    // true for a Level 4 shift, false for any other kind; a value whose
    // level is 4 but whose shape is not a shift's throws.
    function onTrace(shift) {
        if (!isTrace(shift)) return false;
        if (!isShift4(shift)) throw new Error('NetworkTrace: not a shift');
        return true;
    }

    // ── Shifts: six calls, six depots, six wires ─────────────────────
    // Three streams made from the seed with the old engine's rng.
    function dealShift4(seed) {
        const opt = DEFAULTS;
        const s = seed >>> 0;
        const next = NI.rng(s);
        const next2 = NI.rng((Math.imul(s, 0x9E3779B1) ^ 0x5bd1e995) >>> 0);
        const next3 = NI.rng((Math.imul(s, 0x85EBCA6B) ^ 0x27d4eb2f) >>> 0);
        const calls = [];
        for (let c = 0; c < 6; c++) {
            calls.push({ deal: dealCall(next, next2, next3, opt), stops: 0, stopped: [], log: [], solved: false, found: null, last: null, par: null });
        }
        return { level: 4, seed: s, index: 0, calls: calls };
    }
    // A new shift, with call 1's par worked out now: the call is open.
    function newShift4(seed) {
        const shift = dealShift4(seed);
        shift.calls[0].par = parOf(shift);
        return shift;
    }
    function newShift(level, seed) {
        return level === 4 ? newShift4(seed) : NI.newShift(level, seed);
    }

    // What call 1 shows before any stop: every box's address and status,
    // and what is said. "New shift" never opens on the screen just played.
    function pictureOf(dl) {
        return JSON.stringify([LIST_ORDER.map((n) => addressOf(dl, n) + '|' + statusOf(dl, n)), dl.says.map((q) => q.who + '|' + q.text)]);
    }
    function nextShift(level, seed, prev) {
        // A shift of the other kind has no first screen to compare: as no prev.
        if (level !== 4) return NI.nextShift(level, seed, isTrace(prev) ? null : prev);
        let shift = dealShift4(seed);
        // A prev that is not a Level 4 shift of the right shape is no prev.
        if (isShift4(prev)) {
            const first = pictureOf(prev.calls[0].deal);
            for (let step = 0; step < 64 && pictureOf(shift.calls[0].deal) === first; step++) {
                shift = dealShift4((shift.seed + 1) >>> 0);
            }
        }
        shift.calls[0].par = parOf(shift);
        return shift;
    }

    // ── The view: the hiding boundary ────────────────────────────────
    const LIST_ORDER = NODES.map((d) => d.n);       // rooms ascending, then UH-1..3, AH-1..4
    const statusOf = (deal, n) => (deal.ip[n] ? 'online' : (deal.tb.indexOf(n) >= deal.t ? 'offline' : 'online'));
    const addressOf = (deal, n) => (deal.ip[n] ? 'IP 10.0.4.' + (n + 1) : 'MAC ' + deal.mac[n]);
    const DEPOT = ['A', 'B', 'C', 'D', 'E', 'F'];

    function noteOf(call, i) {
        const dl = call.deal;
        return {
            depot: DEPOT[i],
            offline: LIST_ORDER.filter((n) => statusOf(dl, n) === 'offline').map((n) => NODES[n].id),
            log: call.log.map((e) => ({ device: e.device, code: e.code, text: e.text })),
            found: call.found ? JSON.parse(JSON.stringify(call.found)) : null,
        };
    }

    function view4(shift) {
        const call = shift.calls[shift.index];
        const dl = call.deal;
        const devices = LIST_ORDER.map((n) => {
            const d = NODES[n];
            return {
                id: d.id, kind: d.kind, side: d.side, x: d.x, y: d.y, label: d.label, short: d.short,
                address: addressOf(dl, n), ip: !!dl.ip[n], mac: dl.ip[n] ? null : dl.mac[n],
                status: statusOf(dl, n), stopped: call.stopped.indexOf(d.id) !== -1,
            };
        });
        const offline = devices.filter((d) => d.status === 'offline');
        const v = {
            level: 4, title: LEVEL4.title, seed: shift.seed, intro: LEVEL4.intro, rules: LEVEL4.rules.slice(), heads: LEVEL4.heads.slice(), chip: LEVEL4.chip,
            call: shift.index + 1, calls: shift.calls.length, depot: DEPOT[shift.index],
            phase: !call.solved ? 'work' : (shift.index === shift.calls.length - 1 ? 'done' : 'closed'),
            jobText: 'Call ' + (shift.index + 1) + ' of ' + shift.calls.length + ', Depot ' + DEPOT[shift.index] + '. ' +
                offline.length + (offline.length === 1 ? ' controller is' : ' controllers are') + ' offline.',
            unit: 'stop', evidence: LEVEL4.evidence.slice(),
            says: dl.says.map((q) => ({ who: q.who, text: q.text })),
            devices: devices,
            lists: { offline: { head: 'Supervisor: offline now (' + offline.length + ')',
                                items: offline.map((d) => ({ id: d.id, short: d.short, address: d.address })) },
                     online: (devices.length - offline.length) + ' controllers are online.' },
            log: call.log.map((e) => ({ device: e.device, code: e.code, text: e.text })),
            notes: shift.calls.slice(0, shift.index).map(noteOf),
            moves: { stops: call.stops, total: call.stops },
            par: call.solved ? call.par : null,
            last: call.last ? JSON.parse(JSON.stringify(call.last)) : null,
            marks: call.found ? [JSON.parse(JSON.stringify(call.found))] : [],
        };
        // Only once the call is closed: how the trunk really ran, for the page to draw.
        if (call.solved) v.reveal = revealOf(dl);
        return v;
    }
    function revealOf(dl) {
        return {
            wire: dl.W.map((n) => NODES[n].id),
            splices: dl.W.filter((n) => dl.ip[n]).map((n) => ({ id: NODES[n].id, hidden: !!dl.ip[n].hidden })),
            break: { up: NODES[dl.lNode].id, down: NODES[dl.fNode].id, at: dl.at === null ? null : NODES[dl.at].id },
        };
    }
    function view(shift) { return onTrace(shift) ? view4(shift) : NI.view(shift); }

    // ── Par: what the engine's own careful trace takes on this call ──
    // A copy of the call in play, played by PERSON from its views alone.
    // The copy's par is -1, so its find ends on its stops alone, without
    // the sentence that sets them against a careful trace, and it works
    // out no par of its own.
    function parOf(shift) {
        const copy = { level: 4, seed: shift.seed, index: 0,
            calls: [{ deal: shift.calls[shift.index].deal, stops: 0, stopped: [], log: [], solved: false, found: null, last: null, par: -1 }] };
        let guard = 0;
        while (!copy.calls[0].solved) {
            const id = person(view4(copy));
            act4(copy, id);
            if (++guard > 40) throw new Error('NetworkTrace: par did not close');
        }
        return copy.calls[0].stops;
    }

    // A score line says the par and nothing about what any sketch showed.
    // m is the call's stops, p its par: act works the line out before it
    // changes the call.
    function callScoreText4(m, p) {
        const head = m === 1 ? 'One stop.' : m + ' stops.';
        if (p < 0) return head;
        if (m === p) return head + ' A careful trace takes the same here.';
        if (m < p) return head + ' A careful trace takes ' + p + ' here.';
        // the advice is its own sentence: it tells the player what to do, and claims nothing about what any sketch showed on this call
        return head + ' A careful trace takes ' + p + ' here. Sketch the likeliest wire, stop where it puts the break, and redraw it after each line.';
    }
    // The shift's totals, with the call in play's stops and par taken as
    // given (act, again, works the line out before it changes the call).
    function shiftDoneText4(shift, stops, par) {
        const moves = shift.calls.reduce((s, c, j) => s + (j === shift.index ? stops : c.stops), 0);
        const pars = shift.calls.reduce((s, c, j) => s + (j === shift.index ? par : c.par), 0);
        return 'Shift done: 6 calls in ' + moves + ' stops. A careful trace of these six takes ' + pars + '.';
    }

    const nodeName = (dl, n) => (dl.ip[n] ? 'the splice above ' + NODES[n].short : NODES[n].short);
    const listWords = (a) => (a.length === 1 ? a[0] : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
    const whereWords = (dl) => (dl.at !== null && dl.lNode === dl.at ? 'at the splice above ' + NODES[dl.at].short
        : 'between ' + nodeName(dl, dl.lNode) + ' and ' + nodeName(dl, dl.fNode));

    // The words of a find at box n. The call is closed by it, so it may name
    // what the stretch runs past: a find whose cable passes a well-hidden
    // splice says which room that is, and a splice in view that has come
    // apart is named. No other splice comes apart.
    function foundWords(dl, n) {
        const W = dl.W;
        const i = W.indexOf(n);
        const d = NODES[n];
        const ipHere = dl.ip[n];
        const lead = ipHere ? d.label + ' has an IP controller, so it is not on the trunk. ' : '';
        if (dl.at !== null && dl.lNode === dl.at) {
            return lead + 'The old trunk was spliced through above the ceiling here, and the splice has come apart. The cable that comes in ' +
                phrase(n, dirKey(n, W[i - 1]), false) + ' is live, and the cable that goes on ' + phrase(n, dirKey(n, W[i + 1]), true) +
                ' is dead. The break is at the splice above ' + d.short + '.';
        }
        // From here on a cable broke. The stretch may run past a well-hidden
        // splice, which has held.
        const hid = W.slice(W.indexOf(dl.lNode) + 1, W.indexOf(dl.fNode)).map((x) => NODES[x].short);   // well-hidden splices the stretch passes
        const where = hid.length > 1 ? ', where the splices are well hidden,' : ', where the splice is well hidden,';
        const closing = 'The break is between ' + nodeName(dl, dl.lNode) + ' and ' + nodeName(dl, dl.fNode) + '.';
        let what;
        if (n === dl.lNode) {
            // The cable is never called dead flat. It is dead at its other end,
            // the next place the trunk shows; where it passes a well-hidden
            // splice the line says so and names that end.
            const goes = 'the cable that goes on ' + phrase(n, dirKey(n, W[i + 1]), true);
            what = (ipHere ? lead + 'The old trunk is spliced through above the ceiling here. It comes in live, and ' : 'Live trunk comes into ' + d.short + ', and ') + goes +
                (hid.length ? ' runs above ' + listWords(hid) + where + ' to ' + nodeName(dl, dl.fNode) + ', and it is dead there.' : ' is dead at its other end.');
        } else {
            const comes = 'the cable that comes in ' + phrase(n, dirKey(n, W[i - 1]), false);
            const head = ipHere ? lead + 'The old trunk is spliced through above the ceiling here. It is dead' : d.short + ' has power. The trunk is dead here';
            what = hid.length
                ? head + '. T' + comes.slice(1) + ' runs back above ' + listWords(hid.slice().reverse()) + where + ' to ' + nodeName(dl, dl.lNode) + ', and it is live there.'
                : head + ', and ' + comes + ' is live at its other end.';
        }
        return what + ' ' + closing;
    }

    // An id in an Error's words. String() itself throws on a value with no
    // primitive form (Object.create(null), or an object whose toString and
    // valueOf both return objects), so such an id is called 'that'.
    function idWords(id) {
        if (typeof id === 'string') return id;
        try { return String(id); } catch (e) { return 'that'; }
    }

    // Every read that can throw comes before the first change to the shift,
    // which is at the end: the call's new stopped list and log are built as
    // copies and swapped in there. So when a call broken inside makes act
    // throw, the shift is left as it was.
    function act4(shift, id) {
        if (typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(N_OF, id)) throw new Error('NetworkTrace: no device ' + idWords(id) + ' at this depot');
        const call = shift.calls[shift.index];
        const dl = call.deal;
        // newShift and nextCall work the par out as the call opens; a call
        // that reaches here without one works it out now.
        const par = call.par === null ? parOf(shift) : call.par;
        const n = N_OF[id];
        const d = NODES[n];
        let r;
        let stops = call.stops;
        let stopped = null;         // a counted stop: the stopped list with this box added
        let log = null;             // a counted stop that misses: the log with its line added
        let found = null;           // a find: the call's mark
        if (call.solved) {
            r = { code: 'done', counted: false, text: 'This call is closed. The break is ' + whereWords(dl) + '.' };
        } else if (call.stopped.indexOf(id) !== -1) {
            const e = call.log.find((x) => x.device === id);
            r = { code: 'repeat', counted: false, text: 'You already stopped at ' + d.short + '. ' + e.text };
        } else {
            stops = call.stops + 1;
            stopped = call.stopped.concat([id]);
            const W = dl.W;
            const i = W.indexOf(n);
            const live = i <= W.indexOf(dl.lNode);
            const ipHere = dl.ip[n];
            const lead = ipHere ? d.label + ' has an IP controller, so it is not on the trunk. ' : '';
            if (ipHere && ipHere.hidden) {
                // The blank stop says what is there: a splice, or the trunk's
                // end, well hidden. What follows from that (a well-hidden
                // splice never comes apart) is on the rules panel.
                r = { code: 'nothing', counted: true, key: null,
                    text: lead + 'Nothing of the trunk shows above the ceiling here: the splice, or the trunk\'s end, is well hidden.' };
            } else if (n === dl.lNode || n === dl.fNode) {
                found = { type: 'break', net: 'D', up: NODES[dl.lNode].id, down: NODES[dl.fNode].id, at: dl.at === null ? null : NODES[dl.at].id };
                const text = 'Found it. ' + foundWords(dl, n) + ' ' + callScoreText4(stops, par) +
                    (shift.index === shift.calls.length - 1 && par >= 0 ? ' ' + shiftDoneText4(shift, stops, par) : '');
                r = { code: 'found', counted: true, key: null, text: text };
            } else if (live) {
                const k = dirKey(n, W[i + 1]);
                r = { code: 'live', counted: true, key: 'out|' + k,
                    text: (ipHere ? lead + 'The old trunk is spliced through above the ceiling here and it is live, so the break is further along.'
                        : d.short + ' is online and the trunk is live on both sides of it, so the break is further along.') +
                        ' Above the ceiling the wire goes on ' + phrase(n, k, true) + '.' };
            } else {
                const k = dirKey(n, W[i - 1]);
                if (i === W.length - 1) {
                    // the end of the line shows itself: one cable in, none going on
                    r = { code: 'dead', counted: true, key: 'in|' + k, end: true,
                        text: (ipHere ? lead + 'The old trunk comes in above the ceiling here and stops: one cable in, and none goes on. It is dead, so the break is back toward the panel.'
                            : d.short + ' has power. One cable comes into it above the ceiling and none goes on: the trunk ends at this box. It is dead, so the break is back toward the panel.') +
                            ' The cable comes in ' + phrase(n, k, false) + '.' };
                } else {
                    r = { code: 'dead', counted: true, key: 'in|' + k,
                        text: (ipHere ? lead + 'The old trunk is spliced through above the ceiling here and it is dead, so the break is back toward the panel.'
                            : d.short + ' has power. The trunk is dead on both sides of it, so the break is back toward the panel.') +
                            ' Above the ceiling the wire comes in ' + phrase(n, k, false) + '.' };
                }
            }
            // the hidden call keeps the engine's own reading of the line (key, end); the player gets the words
            if (r.code !== 'found') log = call.log.concat([{ device: id, code: r.code, key: r.key, end: !!r.end, text: r.text }]);
            delete r.key;
            delete r.end;
        }
        r.device = id;
        r.moves = stops;
        r.solved = found !== null || call.solved;
        const last = JSON.parse(JSON.stringify(r));
        // Every read is made: now the changes.
        if (call.par === null) call.par = par;
        if (stopped !== null) { call.stops = stops; call.stopped = stopped; }
        if (found !== null) { call.solved = true; call.found = found; }
        if (log !== null) call.log = log;
        call.last = last;
        return r;
    }
    function act(shift, id) { return onTrace(shift) ? act4(shift, id) : NI.act(shift, id); }

    function nextCall(shift) {
        if (!onTrace(shift)) return NI.nextCall(shift);
        const call = shift.calls[shift.index];
        if (!call.solved) return { code: 'not-yet', counted: false, text: 'Close this call first.' };
        if (shift.index === shift.calls.length - 1) return { code: 'shift-done', counted: false, text: shiftDoneText4(shift, call.stops, call.par) };
        shift.index += 1;
        const opened = shift.calls[shift.index];
        if (opened.par === null) opened.par = parOf(shift);
        return { code: 'next', counted: false, text: view4(shift).jobText };
    }

    // ── The readout for the selected box ─────────────────────────────
    // The shape and the words of Levels 1 to 3's readout. The depot has
    // one floor, so `level` is null.
    function describe(shift, deviceId) {
        if (!onTrace(shift)) return NI.describe(shift, deviceId);
        const call = shift.calls[shift.index];
        if (deviceId === null) {
            return { id: null, act: { label: call.solved ? 'This call is closed' : 'Pick a controller', enabled: false } };
        }
        if (typeof deviceId !== 'string' || !Object.prototype.hasOwnProperty.call(N_OF, deviceId)) throw new Error('NetworkTrace: no device ' + idWords(deviceId) + ' at this depot');
        const n = N_OF[deviceId];
        const d = NODES[n];
        return {
            id: d.id,
            level: null,
            strong: d.label,
            rest: ' · ' + addressOf(call.deal, n) + ' · ',
            status: statusOf(call.deal, n),
            act: call.solved ? { label: 'This call is closed', enabled: false } : { label: 'Stop at ' + d.short, enabled: true },
        };
    }

    // ── A name ───────────────────────────────────────────────────────
    // Level 4 has one kind of problem, so no names, and it answers a name
    // as Level 1 does: free, or the closed call's own line once the call
    // is closed. Its sentence says "a break in the trunk", not Level 1's
    // "a break in a cable": here a break can also be a splice come apart.
    function name(shift, nameId) {
        if (!onTrace(shift)) return NI.name(shift, nameId);
        if (!NI.NAMES.some((row) => row.id === nameId)) {
            throw new Error('NetworkTrace: no name ' + idWords(nameId) + ' in this game');
        }
        const call = shift.calls[shift.index];
        let result;
        if (call.solved) {
            result = { code: 'done', counted: false, text: 'This call is closed. The break is ' + whereWords(call.deal) + '.', reason: '' };
        } else {
            result = { code: 'no-names', counted: false,
                text: 'This level has one kind of problem, a break in the trunk. Go and find it.', reason: '' };
        }
        call.last = JSON.parse(JSON.stringify(result));
        return result;
    }

    // For the spec only: a copy of the call in play's hidden deal, so a spec
    // can never change the shift through it.
    function truth(shift) {
        return onTrace(shift) ? JSON.parse(JSON.stringify(shift.calls[shift.index].deal)) : NI.truth(shift);
    }

    // ── Reading the words back ───────────────────────────────────────
    // view() and a stop's result carry words and nothing machine-readable
    // about the wire. PERSON gets what it knows the way a person would:
    // from the sentence. readLine reads a stop's line, readSays what a
    // person says.

    // phrase -> key, per box, per direction (out: the wire goes on; in: it comes in)
    let INV = null;
    function table() {
        if (INV) return INV;
        const t = [];
        for (let from = 0; from < NODES.length; from++) {
            const row = { out: {}, in: {} };
            const seen = { out: {}, in: {} };
            for (let to = 0; to < NODES.length; to++) {
                if (to === from) continue;
                const key = dirKey(from, to);
                for (const dir of ['out', 'in']) {
                    if (seen[dir][key]) continue;
                    seen[dir][key] = true;
                    row[dir][phrase(from, key, dir === 'out')] = key;
                }
            }
            t.push(row);
        }
        INV = t;
        return t;
    }

    // The sentence in a line that says which way the cable runs. Each lead is the engine's own.
    const LEADS = [
        { re: /Above the ceiling the wire goes on (.+?)\.(?: |$)/, dir: 'out' },
        { re: /Above the ceiling the wire comes in (.+?)\.(?: |$)/, dir: 'in' },
        { re: /The cable comes in (.+?)\.(?: |$)/, dir: 'in' },
    ];
    function readLine(device, text) {
        const from = N_OF[device];
        const out = { code: null, dir: null, key: null, end: false };
        if (/^Found it\./.test(text)) { out.code = 'found'; return out; }
        if (/Nothing of the trunk shows above the ceiling here/.test(text)) { out.code = 'nothing'; return out; }
        if (/so the break is further along\./.test(text)) out.code = 'live';
        else if (/so the break is back toward the panel\./.test(text)) out.code = 'dead';
        else return out;
        out.end = /none goes on/.test(text);
        const row = table()[from];
        for (const lead of LEADS) {
            const hit = lead.re.exec(text);
            if (!hit) continue;
            const key = row[lead.dir][hit[1]];
            if (key !== undefined) { out.dir = lead.dir; out.key = lead.dir + '|' + key; }
            break;
        }
        return out;
    }

    const SIDE_OF = { north: 'N', east: 'E', south: 'S', west: 'W' };
    function readSays(text) {
        let hit;
        if (/re-fed some of the rooms/.test(text)) return { type: 'later', value: true };
        if (/no outfit has come back and re-fed any of the rooms/.test(text)) return { type: 'later', value: false };
        if (/The air handlers were the last thing on that trunk/.test(text)) return { type: 'bankExit', to: 'end' };
        if (/coming off the mezzanine and down into the hall heaters/.test(text)) return { type: 'bankExit', to: 'hall' };
        if ((hit = /coming off the mezzanine and down to the (north|east|south|west) side/.exec(text))) return { type: 'bankExit', to: SIDE_OF[hit[1]] };
        if (/the trunk goes to the hall heaters first/.test(text)) return { type: 'first', to: 'hall' };
        if (/the trunk goes up to the mezzanine first/.test(text)) return { type: 'first', to: 'bank' };
        if ((hit = /I think the trunk drops into the (north|east|south|west) side first/.exec(text))) return { type: 'thinkFirst', to: SIDE_OF[hit[1]] };
        if ((hit = /had the ceiling open along the (north|east|south|west) side/.exec(text))) return { type: 'trade', to: SIDE_OF[hit[1]] };
        return null;
    }

    // ── PERSON: the careful trace ────────────────────────────────────
    // A wire is (room order, gU, dirU, gM, dirM, uFirst): a PARENT. A MICRO
    // adds which of the replaced rooms in the break's gap show their splice,
    // and where in that gap the break is: in one of the pieces of cable
    // between the places the trunk shows, or AT a splice in view that has
    // come apart (a micro with mL === mF: only a stop at that room finds it).
    // A micro's weight is the chance of its wire and break under the stated
    // odds, given the screen.
    //
    // Two of the stated rules need care. A well-hidden splice never comes
    // apart, and on one call in three where a splice IN VIEW can take the
    // break, one has. Whether a splice is in view is not on the opening
    // screen, so a micro's weight is the mean over the splices not yet
    // looked at (three in four are in view), and a stop at a replaced room
    // outside the break's stretch re-reads it with one more splice known.
    // And a side with a room, or its hall's heater, offline is "right" if a
    // stop at some room there, or that heater, finds the break, else
    // "wrong"; the owner's sentence about another trade is weighed at three
    // in four over the right sides and one in four over the wrong ones, a
    // wire without both kinds cannot have had it said, and a call where it
    // was NOT said counts a wire that has both kinds at three quarters.
    const SIDE = NODES.map((d) => d.side);

    // Every room order the rules allow, with its prior.
    const ROOMS = [];
    (function () {
        for (const d of [1, -1]) for (let k = 0; k < 16; k++) {
            const entryEdge = d === 1 ? (k + 15) % 16 : k;
            const add = (later, w) => {
                const R = roomOrder(k, d, later);
                const pos = new Int8Array(16);
                R.forEach((p, i) => { pos[p] = i; });
                ROOMS.push({ R: Int8Array.from(R), pos: pos, d: d, k: k, entryEdge: entryEdge, later: later, wLater: w });
            };
            add(null, 0);
            for (let len = 3; len <= 5; len++) for (let s = 1; s <= 15 - len; s++) for (const rev of [false, true]) {
                add({ s: s, len: len, rev: rev }, (1 / 3) * (1 / (15 - len)) * 0.5);
            }
        }
    })();

    // What the numbers on the screen say about themselves.
    function readNumbers(view) {
        const mac = new Array(23).fill(null);
        view.devices.forEach((dv) => { mac[N_OF[dv.id]] = dv.mac; });
        let best = -1; let seam = 0; let numDir = 1;
        for (let e = 0; e < 16; e++) for (const nd of [1, -1]) {
            let hit = 0;
            for (let p = 0; p < 16; p++) if (mac[p] !== null && mac[p] === ringMac(p, e, nd)) hit++;
            if (hit > best) { best = hit; seam = e; numDir = nd; }
        }
        return { seam: seam, numDir: numDir, uObs: mac[16] < mac[18] ? 1 : -1, mObs: mac[19] < mac[22] ? 1 : -1 };
    }

    function nextNode(room, gU, dU, gM, dM, uF, n) {
        const U = U_RUN[dU]; const M = M_RUN[dM];
        if (n < 16) {
            const g = room.pos[n] + 1;
            if (gU === g && gM === g) return uF ? U[0] : M[0];
            if (gU === g) return U[0];
            if (gM === g) return M[0];
            return g < 16 ? room.R[g] : -1;
        }
        if (n <= 18) {
            const j = U.indexOf(n);
            if (j < 2) return U[j + 1];
            if (gM === gU && uF) return M[0];
            return gU < 16 ? room.R[gU] : -1;
        }
        const j = M.indexOf(n);
        if (j < 3) return M[j + 1];
        if (gM === gU && !uF) return U[0];
        return gM < 16 ? room.R[gM] : -1;
    }
    function prevNode(room, gU, dU, gM, dM, uF, n) {
        const U = U_RUN[dU]; const M = M_RUN[dM];
        if (n < 16) {
            const g = room.pos[n];
            if (gU === g && gM === g) return uF ? M[3] : U[2];
            if (gU === g) return U[2];
            if (gM === g) return M[3];
            return g > 0 ? room.R[g - 1] : -1;
        }
        if (n <= 18) {
            const j = U.indexOf(n);
            if (j > 0) return U[j - 1];
            if (gM === gU && !uF) return M[3];
            return gU > 0 ? room.R[gU - 1] : -1;
        }
        const j = M.indexOf(n);
        if (j > 0) return M[j - 1];
        if (gM === gU && uF) return U[2];
        return gM > 0 ? room.R[gM - 1] : -1;
    }

    function saysHolds(a, room, gU, gM, uF) {
        if (a.type === 'later') return a.value === !!room.later;
        if (a.type === 'bankExit') {
            let to;
            if (gM === gU && !uF) to = 'hall';
            else if (gM < 16) to = SIDE[room.R[gM]];
            else to = 'end';
            return a.to === to;
        }
        if (a.type === 'first') {
            let to;
            if (gU === 0 && (gM !== 0 || uF)) to = 'hall';
            else if (gM === 0) to = 'bank';
            else to = SIDE[room.R[0]];
            return a.to === to;
        }
        return true;
    }
    // A memory worded as one: how well this wire fits it.
    function thinkWeight(a, room, gU, gM, od) {
        if (gU === 0 || gM === 0) return 0;            // the trunk's first box would be a unit: they would have said so
        return SIDE[room.R[0]] === a.to ? od.P_THINK : (1 - od.P_THINK) / 3;
    }

    // Parents and micros live in typed columns that grow as needed, shared
    // by every open() and copied out at its end.
    // pCand: which replaced rooms' splices could take the break on this wire (a bit each).
    // mK: for a micro, how many of those outside the break's stretch are known to be in view (kv) and not yet looked at (ku), as kv * 4 + ku.
    let CAP_P = 1 << 16; let CAP_M = 1 << 16;
    let B = null;
    function alloc() {
        B = { pRoom: new Int16Array(CAP_P), pgU: new Int8Array(CAP_P), pdU: new Int8Array(CAP_P), pgM: new Int8Array(CAP_P), pdM: new Int8Array(CAP_P),
              puF: new Int8Array(CAP_P), pL: new Int8Array(CAP_P), pF: new Int8Array(CAP_P), plo: new Int8Array(CAP_P), phi: new Int8Array(CAP_P), pCand: new Int8Array(CAP_P),
              mPar: new Int32Array(CAP_M), mL: new Int8Array(CAP_M), mF: new Int8Array(CAP_M), mMask: new Int8Array(CAP_M), mK: new Int8Array(CAP_M), w: new Float64Array(CAP_M) };
    }
    function growP() {
        CAP_P *= 2;
        const o = B;
        for (const k of ['pRoom', 'pgU', 'pdU', 'pgM', 'pdM', 'puF', 'pL', 'pF', 'plo', 'phi', 'pCand']) { const a = new o[k].constructor(CAP_P); a.set(o[k]); o[k] = a; }
    }
    function growM() {
        CAP_M *= 2;
        const o = B;
        for (const k of ['mPar', 'mL', 'mF', 'mMask', 'mK', 'w']) { const a = new o[k].constructor(CAP_M); a.set(o[k]); o[k] = a; }
    }
    // The splice rule as two tables. c splices in view in the break's stretch,
    // kv more known in view elsewhere, ku not yet looked at elsewhere (each in
    // view three times in four, as stated); V = c + kv + j is how many in view
    // could take the break.
    //   cab[c][kv][ku]  the chance a cable broke: 1 where V is 0, else two in three (one call in three, a splice came apart)
    //   spl[c][kv][ku]  the chance one given splice in view came apart: one in three, shared evenly among the V
    let HT_TABLES = null;
    const POP = [0, 1, 1, 2, 1, 2, 2, 3];
    function hTables(od) {
        if (HT_TABLES) return HT_TABLES;
        const pv = 1 - od.P_HIDDEN; const ps = od.P_SPLICE;
        const C = [[1], [1, 1], [1, 2, 1], [1, 3, 3, 1]];
        const cab = []; const spl = [];
        for (let c = 0; c <= 3; c++) {
            cab.push([]); spl.push([]);
            for (let kv = 0; kv <= 3; kv++) {
                cab[c].push([]); spl[c].push([]);
                for (let ku = 0; ku <= 3; ku++) {
                    let a = 0; let s = 0;
                    for (let j = 0; j <= ku; j++) {
                        const pj = C[ku][j] * Math.pow(pv, j) * Math.pow(1 - pv, ku - j);
                        const V = c + kv + j;
                        a += pj * (V > 0 ? 1 - ps : 1);
                        if (V > 0) s += pj * ps / V;
                    }
                    cab[c][kv].push(a); spl[c][kv].push(s);
                }
            }
        }
        HT_TABLES = { cab: cab, spl: spl };
        return HT_TABLES;
    }

    // open(view): every wire and break the opening screen allows, weighted.
    function open(view) {
        if (!B) alloc();
        const od = DEFAULTS;
        const st = new Int8Array(23);          // 1 online, 0 offline, 2 replaced (IP)
        view.devices.forEach((dv) => { st[N_OF[dv.id]] = dv.ip ? 2 : (dv.status === 'online' ? 1 : 0); });
        const num = readNumbers(view);
        let nOff = 0;
        for (let p = 0; p < 16; p++) if (st[p] === 0) nOff++;
        const sU = st[16]; const sM = st[19];
        const saysAll = view.says.map((q) => readSays(q.text)).filter((a) => a);
        const says = saysAll.filter((a) => a.type !== 'thinkFirst' && a.type !== 'trade');
        const thinks = saysAll.filter((a) => a.type === 'thinkFirst');
        const trades = saysAll.filter((a) => a.type === 'trade');
        let nP = 0; let nM = 0;
        let nb = 0;
        for (let n = 0; n < 23; n++) if (st[n] !== 2) nb++;
        const MS = od.MIN_SIDE;
        // each replaced room's bit, and the splice rule's two tables
        const ipIdx = new Int8Array(23).fill(-1);
        let nIpAll = 0;
        for (let p = 0; p < 16; p++) if (st[p] === 2) ipIdx[p] = nIpAll++;
        const HT = hTables(od);
        const cntR = new Int8Array(17);
        for (let ri = 0; ri < ROOMS.length; ri++) {
            const room = ROOMS[ri];
            const R = room.R;
            // offline rooms must be the tail of the room order (replaced rooms say nothing)
            let i = 15; let cnt = 0;
            while (i >= 0 && st[R[i]] !== 1) { if (st[R[i]] === 0) cnt++; i--; }
            if (cnt !== nOff) continue;
            const iOn = i;                       // last online trunk room, -1 if none
            let iOff = 16;
            for (let j = iOn + 1; j < 16; j++) if (st[R[j]] === 0) { iOff = j; break; }
            let wR = (1 / 32) * (room.later ? od.P_LATER * room.wLater : 1 - od.P_LATER);
            wR *= (num.seam === room.entryEdge ? od.P_SEAM : 0) + (1 - od.P_SEAM) / 16;
            wR *= num.numDir === room.d ? od.P_NUMDIR : 1 - od.P_NUMDIR;
            // trunk rooms before each gap, for counting where a break may be on this wire
            cntR[0] = 0;
            for (let g = 0; g < 16; g++) cntR[g + 1] = cntR[g] + (st[R[g]] === 2 ? 0 : 1);
            const ipJ = [];                      // where the replaced rooms sit in this room order
            for (let g = 0; g < 16; g++) if (st[R[g]] === 2) ipJ.push(g);
            const uLo = sU === 1 ? 0 : iOn + 1; const uHi = sU === 1 ? iOff : 16;
            const mLo = sM === 1 ? 0 : iOn + 1; const mHi = sM === 1 ? iOff : 16;
            for (let gU = uLo; gU <= uHi; gU++) for (let gM = mLo; gM <= mHi; gM++) {
                for (let uf = 1; uf >= (gU === gM ? 0 : 1); uf--) {
                    const uF = uf === 1;
                    const uBefore = gU < gM || (gU === gM && uF);
                    if (sU === 1 && sM === 0 && !uBefore) continue;
                    if (sU === 0 && sM === 1 && uBefore) continue;
                    if (says.length) { let ok = true; for (let q = 0; q < says.length; q++) if (!saysHolds(says[q], room, gU, gM, uF)) { ok = false; break; } if (!ok) continue; }
                    // how many places the break may be on this wire (the rules: three stay online,
                    // three go offline, never inside the heater run or the bank)
                    const aU = cntR[gU] + (uBefore ? 0 : 4); const aM = cntR[gM] + (uBefore ? 3 : 0);
                    let allowed = nb - 2 * MS + 1;
                    for (let t = aU + 1; t <= aU + 2; t++) if (t >= MS && t <= nb - MS) allowed--;
                    for (let t = aM + 1; t <= aM + 3; t++) if (t >= MS && t <= nb - MS) allowed--;
                    // which splices could take the break on this wire if in view (three boxes online before it,
                    // three offline after), as a bit each (cand) and a count; how many of them ARE in view is
                    // not on the screen, so the chance of a cable or of a splice is read from HT where the micros are made
                    let nS = 0; let cand = 0;
                    for (let q = 0; q < ipJ.length; q++) { const tJ = cntR[ipJ[q]] + (gU <= ipJ[q] ? 3 : 0) + (gM <= ipJ[q] ? 4 : 0); if (tJ >= MS && tJ <= nb - MS) { nS++; cand |= 1 << ipIdx[R[ipJ[q]]]; } }
                    let pGM0 = 1;
                    for (let q = 0; q < thinks.length; q++) pGM0 *= thinkWeight(thinks[q], room, gU, gM, od);
                    if (pGM0 === 0) continue;
                    const pGM = pGM0 * (gM === gU ? (uF ? od.P_PATTERN + (1 - od.P_PATTERN) / 34 : (1 - od.P_PATTERN) / 34) : (1 - od.P_PATTERN) / 17);
                    for (let dU = 1; dU >= -1; dU -= 2) {
                        const firstSide = dU === 1 ? 'W' : 'E';
                        const pGU = (gU >= 1 && SIDE[R[gU - 1]] === firstSide ? od.P_UHSIDE / 3 : 0) + (1 - od.P_UHSIDE) / 17;
                        const wU = pGU * (num.uObs === dU ? od.P_UNITDIR : 1 - od.P_UNITDIR);
                        for (let dM = 1; dM >= -1; dM -= 2) {
                            const w = wR * pGM * wU * 0.25 * (num.mObs === dM ? od.P_UNITDIR : 1 - od.P_UNITDIR);
                            // the last online box and the first offline box of this wire
                            let L; let lo;
                            const uIn = sU === 1 && gU >= iOn + 1; const mIn = sM === 1 && gM >= iOn + 1;
                            if (uIn && (!mIn || !uBefore)) { L = dU === 1 ? 18 : 16; lo = gU; }
                            else if (mIn) { L = dM === 1 ? 22 : 19; lo = gM; }
                            else { L = R[iOn]; lo = iOn + 1; }
                            let F; let hi;
                            const uOff = sU === 0 && gU <= iOff; const mOff = sM === 0 && gM <= iOff;
                            if (uOff && (!mOff || uBefore)) { F = dU === 1 ? 16 : 18; hi = gU; }
                            else if (mOff) { F = dM === 1 ? 19 : 22; hi = gM; }
                            else { F = R[iOff]; hi = iOff; }
                            if (nP >= CAP_P) growP();
                            const pi = nP++;
                            B.pRoom[pi] = ri; B.pgU[pi] = gU; B.pdU[pi] = dU; B.pgM[pi] = gM; B.pdM[pi] = dM; B.puF[pi] = uf;
                            B.pL[pi] = L; B.pF[pi] = F; B.plo[pi] = lo; B.phi[pi] = hi; B.pCand[pi] = cand;
                            const m = hi - lo;
                            // Every replaced room in the break's stretch could take the break, so nOut of the
                            // nS sit outside the stretch; none of those has been looked at yet.
                            if (m <= 0) {
                                if (nM >= CAP_M) growM();
                                B.mPar[nM] = pi; B.mL[nM] = L; B.mF[nM] = F; B.mMask[nM] = 0; B.mK[nM] = nS; B.w[nM] = w * HT.cab[0][0][nS] / allowed; nM++;
                                continue;
                            }
                            if (m > nS) throw new Error('NetworkTrace: a replaced room in the break\'s stretch that could not take the break');
                            const nOut = nS - m;
                            for (let mask = 0; mask < (1 << m); mask++) {
                                let pm = 1; let cnt2 = 0;
                                for (let b = 0; b < m; b++) { if (mask & (1 << b)) { pm *= 1 - od.P_HIDDEN; cnt2++; } else pm *= od.P_HIDDEN; }
                                const wPiece = w * pm * HT.cab[cnt2][0][nOut] / (allowed * (cnt2 + 1));     // this cable broke
                                const wSpl = cnt2 > 0 ? w * pm * HT.spl[cnt2][0][nOut] : 0;                 // this splice in view came apart
                                let prev = L;
                                for (let b = 0; b <= m; b++) {
                                    if (b < m && !(mask & (1 << b))) continue;      // a well-hidden splice: the cable runs past it, and it holds
                                    const cur = b < m ? R[lo + b] : F;
                                    // a piece of cable between two places the trunk shows: the cable broke
                                    if (nM + 1 >= CAP_M) growM();
                                    B.mPar[nM] = pi; B.mL[nM] = prev; B.mF[nM] = cur; B.mMask[nM] = mask; B.mK[nM] = nOut; B.w[nM] = wPiece; nM++;
                                    // the splice in view at `cur` came apart
                                    if (b < m && wSpl > 0) { B.mPar[nM] = pi; B.mL[nM] = cur; B.mF[nM] = cur; B.mMask[nM] = mask; B.mK[nM] = nOut; B.w[nM] = wSpl; nM++; }
                                    prev = cur;
                                }
                            }
                        }
                    }
                }
            }
        }
        // Another trade had the ceiling open along a side: the stated rule. A side
        // with a room, or its hall's heater, offline is "right" if a stop at some
        // room there, or that heater, finds the break (the side of this micro's
        // two finding places), else "wrong". The sentence is said on P_TRADE of
        // the calls that have both, and names a right side P_TRADE_HIT of the
        // time, each right side (or each wrong one) as likely as any other.
        {
            const offSide = { N: false, E: false, S: false, W: false, M: false };
            for (let n = 0; n < 19; n++) if (st[n] === 0) offSide[SIDE[n]] = true;      // rooms and hall heaters; a heater is on its hall's side
            const nOffSides = (offSide.N ? 1 : 0) + (offSide.E ? 1 : 0) + (offSide.S ? 1 : 0) + (offSide.W ? 1 : 0);
            const T = trades.length ? trades[0].to : null;
            for (let i = 0; i < nM; i++) {
                const a = SIDE[B.mL[i]]; const b = SIDE[B.mF[i]];
                let r = 0;
                if (a !== 'M' && offSide[a]) r++;
                if (b !== 'M' && b !== a && offSide[b]) r++;
                const wr = nOffSides - r;
                const both = r > 0 && wr > 0;
                if (T === null) { if (both) B.w[i] *= 1 - od.P_TRADE; continue; }       // it could have been said on this wire, and was not
                if (!both || !offSide[T]) { B.w[i] = 0; continue; }                     // it could not have been said on this wire
                B.w[i] *= (a === T || b === T) ? od.P_TRADE_HIT / r : (1 - od.P_TRADE_HIT) / wr;
            }
        }
        return { pRoom: B.pRoom.slice(0, nP), pgU: B.pgU.slice(0, nP), pdU: B.pdU.slice(0, nP), pgM: B.pgM.slice(0, nP), pdM: B.pdM.slice(0, nP),
                 puF: B.puF.slice(0, nP), pL: B.pL.slice(0, nP), pF: B.pF.slice(0, nP), plo: B.plo.slice(0, nP), phi: B.phi.slice(0, nP), pCand: B.pCand.slice(0, nP),
                 mPar: B.mPar.slice(0, nM), mL: B.mL.slice(0, nM), mF: B.mF.slice(0, nM), mMask: B.mMask.slice(0, nM), mK: B.mK.slice(0, nM), w: B.w.slice(0, nM),
                 st: st, od: od, n: nM, nP: nP, ipIdx: ipIdx, HT: HT, looked: 0 };
    }

    // The place key between two nodes, as a table.
    let KT = null;
    function keyTable() {
        if (KT) return KT;
        const t = [];
        for (let a = 0; a < 23; a++) { t.push([]); for (let b = 0; b < 23; b++) t[a].push(a === b ? null : dirKey(a, b)); }
        KT = t;
        return t;
    }

    // Take one result of a stop into the weights: a miss (live or dead, with
    // its line) or a "nothing". Returns how many micros it ruled out.
    function update(S, entry) {
        const n = N_OF[entry.device];
        const ln = readLine(entry.device, entry.text);     // the words, and only the words
        const code = ln.code;
        const key = ln.key ? ln.key.slice(ln.key.indexOf('|') + 1) : null;
        const T = keyTable()[n];
        const isIp = S.st[n] === 2;
        const online = S.st[n] === 1;
        // this replaced room's bit, and whether its splice has been looked at before (a second look says nothing new)
        const bit = isIp ? 1 << S.ipIdx[n] : 0;
        const first = isIp && !((S.looked || 0) & bit);
        if (isIp) S.looked = (S.looked || 0) | bit;
        const HT = S.HT; const pv = 1 - S.od.P_HIDDEN;
        let out = 0;
        for (let i = 0; i < S.n; i++) {
            if (S.w[i] === 0) continue;
            let l = 1;
            if (n === S.mL[i] || n === S.mF[i]) l = 0;                 // it would have found
            else {
                const pi = S.mPar[i];
                const room = ROOMS[S.pRoom[pi]];
                if (!isIp) {
                    if (code === 'nothing') l = 0;
                    else {
                        // the line's place, and "the trunk ends here" (and its absence at any other dead box)
                        const nb = online ? nextNode(room, S.pgU[pi], S.pdU[pi], S.pgM[pi], S.pdM[pi], S.puF[pi] === 1, n)
                            : prevNode(room, S.pgU[pi], S.pdU[pi], S.pgM[pi], S.pdM[pi], S.puF[pi] === 1, n);
                        if (nb < 0 || T[nb] !== key) l = 0;
                        if (l !== 0 && !online) {
                            const isLast = nextNode(room, S.pgU[pi], S.pdU[pi], S.pgM[pi], S.pdM[pi], S.puF[pi] === 1, n) < 0;
                            if (isLast !== ln.end) l = 0;
                        }
                    }
                } else {
                    const j = room.pos[n];
                    const lo = S.plo[pi]; const hi = S.phi[pi];
                    let live; let factor = 1; let decided = false;
                    if (j >= lo && j < hi) {                           // in the break's gap
                        const shown = (S.mMask[i] >> (j - lo)) & 1;
                        if (!shown) { l = code === 'nothing' ? 1 : 0; decided = true; }
                        else if (code === 'nothing') { l = 0; decided = true; }
                        else live = S.mL[i] === S.pL[pi] ? false : j < room.pos[S.mL[i]];
                    } else if (first && (S.pCand[pi] & bit)) {
                        // A splice outside the break's stretch that could have taken the break. Seeing it, or
                        // seeing nothing, also says how many splices in view there are for the stated one call
                        // in three to be shared among (or whether there is one at all): the micro's chance is
                        // re-read from the table with this splice known.
                        const c = POP[S.mMask[i]]; const kv = S.mK[i] >> 2; const ku = S.mK[i] & 3;
                        const G = S.mL[i] === S.mF[i] ? HT.spl[c] : HT.cab[c];
                        if (code === 'nothing') { l = S.od.P_HIDDEN * G[kv][ku - 1] / G[kv][ku]; S.mK[i] = kv * 4 + ku - 1; decided = true; }
                        else { live = j < lo; factor = pv * G[kv + 1][ku - 1] / G[kv][ku]; S.mK[i] = (kv + 1) * 4 + ku - 1; }
                    } else if (code === 'nothing') { l = S.od.P_HIDDEN; decided = true; }
                    else { live = j < lo; factor = 1 - S.od.P_HIDDEN; }
                    if (!decided) {
                        if ((code === 'live') !== live) l = 0;
                        else {
                            const nb = live ? nextNode(room, S.pgU[pi], S.pdU[pi], S.pgM[pi], S.pdM[pi], S.puF[pi] === 1, n)
                                : prevNode(room, S.pgU[pi], S.pdU[pi], S.pgM[pi], S.pdM[pi], S.puF[pi] === 1, n);
                            l = (nb >= 0 && T[nb] === key) ? factor : 0;
                        }
                        if (l !== 0 && !live) {
                            const isLast = nextNode(room, S.pgU[pi], S.pdU[pi], S.pgM[pi], S.pdM[pi], S.puF[pi] === 1, n) < 0;
                            if (isLast !== ln.end) l = 0;
                        }
                    }
                }
            }
            if (l === 0) out++;
            S.w[i] *= l;
        }
        if (out * 2 > S.n) compact(S);
        return out;
    }
    // Drop the micros a result ruled out (the parent columns stay).
    function compact(S) {
        let k = 0;
        for (let i = 0; i < S.n; i++) if (S.w[i] > 0) k++;
        const mPar = new Int32Array(k); const mL = new Int8Array(k); const mF = new Int8Array(k); const mMask = new Int8Array(k); const mK = new Int8Array(k); const w = new Float64Array(k);
        k = 0;
        for (let i = 0; i < S.n; i++) if (S.w[i] > 0) { mPar[k] = S.mPar[i]; mL[k] = S.mL[i]; mF[k] = S.mF[i]; mMask[k] = S.mMask[i]; mK[k] = S.mK[i]; w[k] = S.w[i]; k++; }
        S.mPar = mPar; S.mL = mL; S.mF = mF; S.mMask = mMask; S.mK = mK; S.w = w; S.n = k;
    }
    function stateOf(view) {
        const S = open(view);
        view.log.forEach((e) => update(S, e));
        return S;
    }

    // Chance each box finds the break.
    function findOdds(S) {
        const f = new Float64Array(23);
        let tot = 0;
        for (let i = 0; i < S.n; i++) {
            const w = S.w[i];
            if (w === 0) continue;
            tot += w; f[S.mL[i]] += w; if (S.mF[i] !== S.mL[i]) f[S.mF[i]] += w;
        }
        if (tot > 0) for (let n = 0; n < 23; n++) f[n] /= tot;
        return f;
    }
    const stoppedSet = (view) => { const s = {}; view.log.forEach((e) => { s[N_OF[e.device]] = true; }); return s; };

    // The box most likely to find, of those not stopped at.
    function exactPick(S, view) {
        const f = findOdds(S);
        const st = stoppedSet(view);
        let best = -1; let bv = -1;
        for (let n = 0; n < 23; n++) if (!st[n] && f[n] > bv + 1e-12) { bv = f[n]; best = n; }
        return { id: NODES[best].id, p: bv };
    }
    // The one sketch: the likeliest wire. Returns its parent index, or -1.
    function sketch(S) {
        const tot = new Float64Array(S.nP);
        for (let i = 0; i < S.n; i++) if (S.w[i] > 0) tot[S.mPar[i]] += S.w[i];
        let best = -1; let bv = 0;
        for (let i = 0; i < S.nP; i++) if (tot[i] > bv * (1 + 1e-9)) { bv = tot[i]; best = i; }
        return best;
    }
    // PERSON's stop: a replaced room in the sketch's gap, else the sketch's
    // last online box, else its first offline box; but when, leaving out
    // the stops that showed nothing, the last two stops both missed on the
    // live side, the sketch's first offline box first. Failing all of
    // those, the box most likely to find.
    function personPick(S, view) {
        const pi = sketch(S);
        const st = stoppedSet(view);
        if (pi >= 0) {
            const R = ROOMS[S.pRoom[pi]].R;
            for (let j = S.plo[pi]; j < S.phi[pi]; j++) if (!st[R[j]]) return NODES[R[j]].id;
            const codes = view.log.filter((e) => e.code !== 'nothing').map((e) => e.code);
            const twoLive = codes.length >= 2 && codes[codes.length - 1] === 'live' && codes[codes.length - 2] === 'live';
            const L = S.pL[pi]; const F = S.pF[pi];
            if (twoLive) { if (!st[F]) return NODES[F].id; if (!st[L]) return NODES[L].id; }
            else { if (!st[L]) return NODES[L].id; if (!st[F]) return NODES[F].id; }
        }
        return exactPick(S, view).id;
    }
    function person(view) { return personPick(stateOf(view), view); }

    // ── The depot, for the page to draw ──────────────────────────────
    const PLAN = deepFreeze({
        boxes: NODES.map((d) => ({ id: d.id, kind: d.kind, side: d.side, x: d.x, y: d.y, label: d.label, short: d.short })),
        ring: NODES.filter((d) => isRoom(d.n)).map((d) => d.id),
        heaterHall: NODES.filter((d) => isUH(d.n)).reduce((o, d) => { o[d.id] = d.side; return o; }, {}),
        mezzanine: NODES.filter((d) => isAH(d.n)).map((d) => d.id),
        panel: { id: ROUTER.id, x: ROUTER.x, y: ROUTER.y, label: ROUTER.label },
        sides: Object.assign({}, SIDEWORD),
    });

    return {
        LEVELS: LEVELS,
        OPENING: OPENING,
        PLAN: PLAN,
        BUILDING: NI.BUILDING,
        newShift: newShift,
        nextShift: nextShift,
        view: view,
        act: act,
        nextCall: nextCall,
        describe: describe,
        name: name,
        againText: NI.againText,
        printText: NI.printText,
        notes: NI.notes,
        truth: truth,
    };
})();

if (typeof window !== 'undefined') { window.NetworkTrace = NetworkTrace; }
