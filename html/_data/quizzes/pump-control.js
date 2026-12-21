// Question bank for the Pump Control quiz, exposed to Nunjucks as
// `quizzes['pump-control']`. Lives in _data/ so two consumers read one
// source: the page's inline JS (mounts the engine in the browser) and
// the FAQPage JSON-LD emitter in head.njk (indexable Q&A for search).
//
// Schema lives in html/scripts/quiz-engine.js's header. `id`s are
// kebab-case and stable across edits — they namespace the
// cf_quiz_pump-control_* localStorage keys. Pairs with the Pump Control
// lesson; learnMore hrefs deep-link its <h2> anchors.
//
// The bank is deliberately larger than the page's defaultCount (10):
// the engine samples an overflowing bank, so each run draws a
// different subset (buildQueue() in quiz-engine.js). Coverage tracks
// the lesson's sections — constant-speed pumps (the head a fixed-speed
// pump climbs as its two-way valves throttle, and the deadhead guard),
// the operating point where the pump and system curves cross, the
// affinity laws (the scaling itself, the cube-law power and half-speed
// head arithmetic, and the open-loop static-head caveat), DP-based
// control (local versus remote sensing, and why a trend held on
// setpoint can't vouch for a transducer that may have drifted), DP
// setpoint reset (why the valves end up wider open, the
// most-open-valve target, and the part-load waste it removes), and
// lead/lag on parallel pumps. The drift gotcha draws on the
// commissioning paragraph under the DP-control diagram, which has no
// anchor of its own, so it deep-links #dp-control.
//
// Order is load-bearing. The page runs in sequential order, which
// keeps a sampled subset in bank order, so a question whose answer an
// earlier reveal would hand over sits AHEAD of that question:
// constant-speed-part-load-climb before constant-speed-deadhead (whose
// explain says flow falls and head climbs as the valves close) and
// before operating-point-crossing (whose explain says closing the
// valves moves the crossing left and up), affinity-open-loop-static
// before affinity-head-squared (whose explain names the missing static
// term), local-dp-hides-starvation and remote-dp-placement before
// dp-sensor-drift-check (whose snippet puts the sensor at the far end,
// and whose explain says the DP sensor at the pump reads the head the
// pump makes), and dp-reset-valves-open-wider before dp-reset-target (whose
// explain says the other valves open wider). Keep them ahead if the
// bank is reordered.

module.exports = [
    // ── Constant-speed pumps ──────────────────────────────
    // constant-speed-part-load-climb stays ahead of
    // constant-speed-deadhead and operating-point-crossing — see the
    // header. Its explain names neither the bypass valve nor deadhead.
    {
        type: 'mcq',
        id: 'constant-speed-part-load-climb',
        prompt: 'A constant-speed pump serves a building with a modulating two-way valve at every load and no bypass anywhere. Through a mild afternoon the valves throttle back. What happens at the pump?',
        choices: [
            { id: 'a', text: 'Flow drops but head climbs, as the operating point walks up and to the left.', correct: true },
            { id: 'b', text: 'Flow and head both drop together, just the way they would if the pump had slowed.' },
            { id: 'c', text: 'Flow holds steady at its design value, and the surplus water goes around the loads.' },
            { id: 'd', text: 'Head holds steady at its design value, while the flow through the pump drops off.' }
        ],
        explain: 'Locked at 60 Hz, the pump has one curve, and on that curve less flow means more head: head is highest at zero flow and falls as flow opens up. As the valves throttle, the same flow takes more head to push through, so the operating point walks up and to the left along that one curve — flow drops, but head climbs hard. That\'s the constant-speed-pump problem: the pump doesn\'t care that the building stopped asking, it just pushes against the new resistance. Flow and head falling together is what a pump does when it <em>slows</em>, a move this one can\'t make. Flow holding steady is what a loop with three-way valves at every load does, constant system flow by design; on two-way valves, system flow rises and falls with the building\'s demand. And on one fixed curve, head can\'t hold steady while flow changes.',
        learnMore: { href: '/education/pump-control.html#operating-point', label: 'Pump Control — The operating point' },
        tags: ['pump', 'constant-speed', 'operating-point']
    },
    {
        type: 'tf',
        id: 'constant-speed-deadhead',
        prompt: 'A constant-speed pump feeding a building of all two-way valves needs a differential-pressure bypass valve so it doesn\'t deadhead when the valves close in.',
        answer: true,
        explain: 'A constant-speed pump can\'t slow down, so when two-way valves throttle closed, flow falls and the pump\'s head climbs. That excess pressure dumps across the valves as noise and wear — and if enough close with no bypass anywhere, the pump <em>deadheads</em>: spinning against a closed loop with no flow path. A DPBV that cracks open on a Δp setpoint is the mechanical guard. Variable-speed control avoids the unwanted pressure by not making it in the first place, but a variable-flow system carries the same deadhead risk and answers it with a minimum-flow bypass.',
        learnMore: { href: '/education/pump-control.html#constant-speed', label: 'Pump Control — Constant-speed pumps' },
        tags: ['pump', 'constant-speed', 'deadhead']
    },

    // ── Operating point ───────────────────────────────────
    {
        type: 'mcq',
        id: 'operating-point-crossing',
        prompt: 'On a pump-curve / system-curve chart, where does the pump actually run?',
        choices: [
            { id: 'a', text: 'Wherever the engineer sets the speed reference.' },
            { id: 'b', text: 'Where the pump curve and the system curve cross.', correct: true },
            { id: 'c', text: 'At the pump\'s shutoff head, its maximum pressure.' },
            { id: 'd', text: 'At the far right of the pump curve (maximum flow).' }
        ],
        explain: 'The operating point is where the two curves intersect — it\'s not a number anyone picks, it\'s where physics settles. Open the valves and the system curve flattens, so the intersection slides right and down (more flow, less head); close them and it climbs left and up. The pump rides its curve as the building demands.',
        learnMore: { href: '/education/pump-control.html#operating-point', label: 'Pump Control — The operating point' },
        tags: ['pump', 'operating-point']
    },
    {
        type: 'mcq',
        id: 'pump-has-a-curve',
        prompt: 'Why is "a 100-GPM pump" a misleading way to describe a centrifugal pump?',
        choices: [
            { id: 'a', text: 'Pumps are rated by the head they make, never by the flow they move.' },
            { id: 'b', text: 'It has a whole curve, and its flow depends on the system in front of it.', correct: true },
            { id: 'c', text: 'Real pumps never reach their rated flow, so the figure always overstates it.' },
            { id: 'd', text: 'The rating only applies at shutoff head, the pump\'s maximum pressure.' }
        ],
        explain: 'A pump produces a curve of head-versus-flow, from shutoff head at zero flow down to runout at the right. It can sit anywhere along that line; what it actually delivers is set by where the system curve crosses it. "100 GPM at this specific curve and this specific system" is the honest statement — change the system resistance and the same pump delivers a different flow.',
        learnMore: { href: '/education/pump-control.html#operating-point', label: 'Pump Control — Pump curve vs system curve' },
        tags: ['pump', 'operating-point']
    },

    // ── Affinity laws ─────────────────────────────────────
    // affinity-open-loop-static stays ahead of affinity-head-squared —
    // see the header. Its own prompt and explain deliberately name no
    // exponent, so it hands nothing to the question after it.
    {
        type: 'tf',
        id: 'affinity-open-loop-static',
        prompt: 'Slowing a cooling-tower pump saves energy along exactly the same affinity-law curve as slowing a closed-loop heating pump — whether the water has to climb makes no difference to the savings.',
        answer: false,
        explain: 'False. On a closed loop the water gives back on the way down whatever it climbs, so the only head left is friction, and slowing the pump walks the operating point neatly down the system curve — the affinity-law savings land. An open loop such as a cooling tower carries a fixed static head the affinity laws don\'t reduce: the pump still has to climb that elevation however slowly it turns, so the savings shape changes. Same pump laws, different system curve.',
        learnMore: { href: '/education/pump-control.html#affinity-laws', label: 'Pump Control — Affinity laws' },
        tags: ['pump', 'affinity-laws', 'energy']
    },
    {
        type: 'mcq',
        id: 'affinity-head-squared',
        prompt: 'By the affinity laws, flow scales directly with pump speed. How do head and power scale?',
        choices: [
            { id: 'a', text: 'Head with speed squared, power with speed cubed.', correct: true },
            { id: 'b', text: 'Head with speed cubed, power with speed squared.' },
            { id: 'c', text: 'Head and power both scale directly with speed.' },
            { id: 'd', text: 'Head and power both scale with speed squared.' }
        ],
        explain: 'Flow ∝ N, head ∝ N², power ∝ N³. The cube law on power is the entire energy case for variable-speed pumping — and it works cleanly on a closed loop because the head is all friction (which itself scales as flow²), with no static elevation term to spoil the math.',
        learnMore: { href: '/education/pump-control.html#affinity-laws', label: 'Pump Control — Affinity laws' },
        tags: ['pump', 'affinity-laws', 'vfd']
    },
    {
        type: 'numeric',
        id: 'affinity-power-70',
        prompt: 'You slow a pump to 70 % of full speed. By the affinity laws, the power it draws falls to roughly what percent of full-speed power?',
        answer: 34,
        tolerance: 3,
        unit: '%',
        explain: 'Power scales with the cube of speed: 0.70³ ≈ 0.343, so about 34 %. Flow only drops to 70 % and head to about 49 % (0.70²), but power collapses — which is why trimming a little speed off a pump saves a lot of energy.',
        learnMore: { href: '/education/pump-control.html#affinity-laws', label: 'Pump Control — Affinity laws' },
        tags: ['pump', 'affinity-laws', 'cube-law']
    },
    {
        type: 'numeric',
        id: 'affinity-head-half-speed',
        prompt: 'A closed-loop pump runs at its design point: 100 GPM (6.3 L/s) against 50 ft (15.2 m) of head at 60 Hz. Leave every valve where it is and slow the drive to 30 Hz — half speed. By the affinity laws, what head does the pump make now? Enter the answer in ft.',
        answer: 12.5,
        tolerance: 0.5,
        unit: 'ft',
        explain: 'Head scales with speed squared: 50 × 0.5² = 50 × 0.25 = 12.5 ft (in SI: 15.2 × 0.25 = 3.8 m). It lands that cleanly because a closed loop\'s head is all friction, so with the valves unchanged the operating point walks down the same system curve — flow halves, head drops to a quarter. 25 ft is the straight-line guess, which is how <em>flow</em> scales; 6.25 ft would be the cube, which is power\'s law.',
        learnMore: { href: '/education/pump-control.html#affinity-laws', label: 'Pump Control — Affinity laws' },
        tags: ['pump', 'affinity-laws']
    },

    // ── DP-based control ──────────────────────────────────
    {
        type: 'gotcha',
        id: 'local-dp-hides-starvation',
        prompt: 'A variable-speed pump holds its DP setpoint perfectly and the pump-mounted gauge reads dead-on — but the offices at the far end of the building can\'t hold temperature. The DP sensor is wired across the pump\'s own discharge and suction. What\'s the problem?',
        snippet: '<pre class="quiz-snippet">DP sensor location:  at the pump (discharge − suction)\nDP setpoint:         held on target ✓\nFar-end loads:        starving ✗</pre>',
        choices: [
            { id: 'a', text: 'The DP setpoint is set too low; raise it at the pump controller.' },
            { id: 'b', text: 'The sensor reads pump head, not what the far loads feel; move it to the far end of the loop.', correct: true },
            { id: 'c', text: 'The pump is undersized for the building and must be replaced with a larger one.' },
            { id: 'd', text: 'The far loads need three-way valves to keep a constant flow through them.' }
        ],
        explain: 'A local DP sensor reads pump discharge minus suction — basically the head the pump is making — and says nothing about the far end of the loop. If loop friction rises (dirty strainer, valves throttling) the worst-case load starves while local DP looks perfect. A <em>remote</em> DP sensor wired across supply and return at the far end of the loop, usually beyond the last big load, measures the pressure the worst-case load actually has, which is the variable that matters.',
        learnMore: { href: '/education/pump-control.html#dp-control', label: 'Pump Control — DP-based control' },
        tags: ['pump', 'dp-control', 'troubleshooting']
    },
    {
        type: 'mcq',
        id: 'remote-dp-placement',
        prompt: 'On anything bigger than a small system, where is the better place to wire the differential-pressure sensor that controls pump speed?',
        choices: [
            { id: 'a', text: 'Across the pump\'s discharge and suction, wired back to the pump panel.' },
            { id: 'b', text: 'At the hydraulically most-remote point, across supply and return.', correct: true },
            { id: 'c', text: 'At the boiler or chiller outlet, where supply water leaves the plant.' },
            { id: 'd', text: 'Anywhere convenient on the loop; placement doesn\'t affect control.' }
        ],
        explain: 'The hydraulically most-remote point is across the supply and return mains at the far end of the loop, usually beyond the last big load. Remote DP makes the pump\'s job "give the worst-case load at least this much pressure," which is what the building actually cares about. Local (at-pump) DP is cheaper — no field wiring beyond the panel — but it can\'t see far-end starvation. Almost always worth the field-mounted remote sensor on anything bigger than a small system.',
        learnMore: { href: '/education/pump-control.html#dp-control', label: 'Pump Control — DP sensor placement' },
        tags: ['pump', 'dp-control']
    },
    // dp-sensor-drift-check stays behind local-dp-hides-starvation and
    // remote-dp-placement — see the header.
    {
        type: 'gotcha',
        id: 'dp-sensor-drift-check',
        prompt: 'Second-year tune-up on a variable-speed system pump. The tech pulls the remote DP sensor\'s trend, sees the loop has held setpoint all season, and wants to skip checking the transducer. What\'s the right call?',
        snippet: '<pre class="quiz-snippet">Sensor:   remote DP, far end\nTrend:    on setpoint\nHunting:  none\nLast cal: commissioning</pre>',
        choices: [
            { id: 'a', text: 'Check it with a hand gauge: the loop holds the sensor\'s own reading on setpoint, drifted or not.', correct: true },
            { id: 'b', text: 'Skip it: a drifted transducer would leave the loop hunting, and this trend shows none of that.' },
            { id: 'c', text: 'Skip it: the transducer was proven at commissioning, and that check holds for its service life.' },
            { id: 'd', text: 'Check it against the DP sensor at the pump: it reads the same loop pressure, right at the pump.' }
        ],
        explain: 'The pump PID holds DP <em>measured</em> equal to setpoint, so it can only hold what the transducer reports. A drifted transducer still sends a steady reading, just a wrong one, so the loop settles on it as calmly as on a true one: no hunting, a dead-on trend, and a pump holding the wrong real pressure — the slow leak in performance nobody notices for a season. Transducers drift, so the hand-gauge check made at commissioning is repeated at the second-year tune-up rather than trusted for life. The DP sensor at the pump is no reference either: it reads discharge minus suction, the head the pump makes, not the pressure at the far end of the loop.',
        learnMore: { href: '/education/pump-control.html#dp-control', label: 'Pump Control — DP-based control' },
        tags: ['pump', 'dp-control', 'troubleshooting']
    },

    // ── DP setpoint reset ─────────────────────────────────
    // dp-reset-valves-open-wider stays ahead of dp-reset-target — see
    // the header.
    {
        type: 'tf',
        id: 'dp-reset-valves-open-wider',
        prompt: 'At the same part load, DP setpoint reset leaves the building\'s modulating valves further closed than fixed-DP control would.',
        answer: false,
        explain: 'False — reset leaves them <em>wider</em> open. With less pressure across them, each valve has to open further to pass the flow its load needs, so the throttling moves off the valves and onto the pump, which simply runs slower.',
        learnMore: { href: '/education/pump-control.html#dp-reset', label: 'Pump Control — DP setpoint reset' },
        tags: ['pump', 'dp-reset', 'energy']
    },
    {
        type: 'mcq',
        id: 'dp-reset-target',
        prompt: 'DP setpoint reset (most-open-valve reset) walks the DP setpoint downward until what condition is met?',
        choices: [
            { id: 'a', text: 'Every valve in the building is at least 50 % open.' },
            { id: 'b', text: 'The most-open valve reaches about 95 % open.', correct: true },
            { id: 'c', text: 'The pump reaches its minimum-speed floor.' },
            { id: 'd', text: 'Every valve in the building has throttled fully closed.' }
        ],
        explain: 'The sequence reads back every modulating valve\'s position and drops the DP setpoint until the most-open valve sits near 95 % — meaning that valve is barely throttling and the pump is making just enough pressure for the worst-case load <em>right now</em>. Every other valve opens wider, the pump slows, and the cube law cuts power again. (Floors apply: the setpoint can\'t go below what pushes design flow through pipe friction, and the BMS holds a small minimum setpoint.)',
        learnMore: { href: '/education/pump-control.html#dp-reset', label: 'Pump Control — DP setpoint reset' },
        tags: ['pump', 'dp-reset']
    },
    {
        type: 'tf',
        id: 'dp-reset-why',
        prompt: 'Fixed-DP control wastes energy at part load because the setpoint is sized for the worst case, so most hours the pump makes more pressure than any load needs and the excess drops across throttled valves.',
        answer: true,
        explain: 'Exactly the gap DP reset closes. A fixed setpoint is sized for peak demand with every valve open enough to pass design flow; the rest of the time the valves are throttled and the surplus pressure is burned across them. Resetting the setpoint down with demand means the pump makes only what\'s needed — slower pump, less head, far less power.',
        learnMore: { href: '/education/pump-control.html#dp-reset', label: 'Pump Control — DP setpoint reset' },
        tags: ['pump', 'dp-reset', 'energy']
    },

    // ── Lead/lag ──────────────────────────────────────────
    {
        type: 'mcq',
        id: 'parallel-pumps-same-speed',
        prompt: 'Two variable-speed pumps run in parallel on a single DP control loop. How are they driven, and when does the second one come on?',
        choices: [
            { id: 'a', text: 'Each runs its own DP loop; the second starts on a time schedule, whatever the load.' },
            { id: 'b', text: 'Same speed reference; the lag stages on when the lead runs near full speed for an extended period.', correct: true },
            { id: 'c', text: 'The lead runs at full speed while the lag modulates on the DP loop to trim the remainder.' },
            { id: 'd', text: 'They alternate every few minutes regardless of load, which keeps their runtime even.' }
        ],
        explain: 'Parallel variable-speed pumps share one DP loop and one speed reference — two motors, same command. A staging sequence brings the lag pump online when the lead has been near full speed long enough that one pump can\'t keep up, and rotates the lead over time for even wear. The staging logic itself is sequencing, covered by the equipment-staging lesson.',
        learnMore: { href: '/education/pump-control.html#lead-lag', label: 'Pump Control — Lead/lag and parallel pumps' },
        tags: ['pump', 'lead-lag', 'staging']
    }
];
