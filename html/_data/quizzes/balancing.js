// Question bank for the Hydronic Balancing quiz, exposed to Nunjucks as
// `quizzes['balancing']`. Lives in _data/ so two consumers read one
// source: the page's inline JS (mounts the engine in the browser) and
// the FAQPage JSON-LD emitter in head.njk (indexable Q&A for search).
//
// Schema lives in html/scripts/quiz-engine.js's header. `id`s are
// kebab-case and stable across edits — they namespace the
// cf_quiz_balancing_* localStorage keys. Pairs with the Hydronic
// Balancing lesson; learnMore hrefs deep-link its <h2> anchors.
//
// The bank is deliberately larger than the page's defaultCount (10):
// the engine samples an overflowing bank, so each run draws a
// different subset (buildQueue() in quiz-engine.js). Coverage tracks
// the lesson's sections — CBVs (the square-root law, proportional
// balancing, and how a P/T-port reading becomes a flow number), ABVs
// and their compensation range, PICVs (the DP-reset pairing, how the
// actuator scales the cartridge's design flow, and why a fouled
// cartridge is hard to find), and the diagnostic table
// (a system curve that moved, a collapsed versus a wide coil ΔT, and a
// pump pinned at its speed limit). The PICV numeric borrows the
// side-by-side widget's 30 GPM branch size; that section has no id,
// so the question deep-links #picv, where the rule it tests is stated.
// Flows and pressures stay in the lesson's US units (GPM, psi), as the
// rest of the bank does; no °F figure appears, so there are no metric
// parentheticals to keep.

module.exports = [
    // ── CBVs ──────────────────────────────────────────────
    {
        type: 'mcq',
        id: 'cbv-orifice',
        prompt: 'A calibrated balancing valve (CBV) is, in physics terms, a fancy orifice. Once its handle is set, the flow it passes is proportional to what?',
        choices: [
            { id: 'a', text: 'The differential pressure across it, so double the Δp doubles the flow.' },
            { id: 'b', text: 'The square root of the differential pressure across it.', correct: true },
            { id: 'c', text: 'A fixed flow set by the handle, regardless of pressure.' },
            { id: 'd', text: 'The square of the differential pressure across it.' }
        ],
        explain: 'A set CBV follows the orifice law: flow ∝ √Δp. Double the Δp and you get about 41 % more flow; halve it and you get about 71 % of the flow. There\'s no spring, actuator, or compensation — it passes whatever its fixed orifice and the available Δp allow.',
        learnMore: { href: '/education/balancing.html#cbv', label: 'Hydronic Balancing — Calibrated balancing valves' },
        tags: ['hydronics', 'balancing', 'cbv']
    },
    {
        type: 'tf',
        id: 'cbv-no-compensation',
        prompt: 'If system pressure changes — another zone closes, the pump curve shifts — a CBV\'s flow changes with it, because the valve has no compensation.',
        answer: true,
        explain: 'A CBV doesn\'t know what flow it\'s "supposed" to pass; it just obeys its orifice equation. So any Δp change from elsewhere in the system moves its flow. That\'s exactly why CBVs suit constant-flow (three-way) systems, where the operating point holds still, and why they\'re awkward on variable-flow loops where the Δp moves all day.',
        learnMore: { href: '/education/balancing.html#cbv', label: 'Hydronic Balancing — Calibrated balancing valves' },
        tags: ['hydronics', 'balancing', 'cbv']
    },
    {
        type: 'mcq',
        id: 'cbv-proportional-procedure',
        prompt: 'Why can\'t you balance a system of CBVs by walking the riser once and dialing each valve to its design flow?',
        choices: [
            { id: 'a', text: 'The valves have no flow markings, so there is nothing to dial each one to.' },
            { id: 'b', text: 'The loads interact: throttling one branch shifts pressure to the others.', correct: true },
            { id: 'c', text: 'The pump must be off while each handle is set, then restarted to read the flow.' },
            { id: 'd', text: 'CBVs can only be set in pairs, never one branch at a time.' }
        ],
        explain: 'Because the branches share the loop, restricting the near load pushes pressure to the far loads, which then read differently. Proportional balancing picks a reference branch (often the index circuit — the longest, most-restricted), measures its flow as a fraction of design, and brings the others to the same fraction — then repeats, because each pass moves the reference. Two or three iterations is typical; it\'s a real day-or-more of work.',
        learnMore: { href: '/education/balancing.html#cbv', label: 'Hydronic Balancing — Calibrated balancing valves' },
        tags: ['hydronics', 'balancing', 'cbv', 'commissioning']
    },
    {
        type: 'numeric',
        id: 'cbv-sqrt-flow',
        prompt: 'A CBV is trimmed to pass 10 GPM at 4 psi of differential pressure. With nothing else touched, the Δp across it rises to 16 psi. Roughly what flow does it pass now, in GPM?',
        answer: 20,
        tolerance: 0.5,
        unit: 'GPM',
        explain: 'Flow ∝ √Δp. The Δp went up 4× (4 → 16 psi), and √4 = 2, so flow doubles: 10 × 2 = 20 GPM. This is exactly the lack of compensation that bites on variable-flow systems — the trim that was perfect at the design Δp is wrong the moment system pressure moves.',
        learnMore: { href: '/education/balancing.html#cbv', label: 'Hydronic Balancing — Calibrated balancing valves' },
        tags: ['hydronics', 'balancing', 'cbv']
    },
    {
        type: 'mcq',
        id: 'cbv-reading-to-flow',
        prompt: 'A tech pushes a manometer\'s probes into both P/T ports on a calibrated balancing valve (CBV) and reads the Δp across its trim. What turns that reading into a flow number?',
        choices: [
            { id: 'a', text: 'One fixed factor: every CBV body passes the same flow per psi of Δp.' },
            { id: 'b', text: 'A flow scale on the handle; the Δp reading is only a cross-check.' },
            { id: 'c', text: 'The maker\'s flow-vs-Δp chart for that body at that handle setting.', correct: true },
            { id: 'd', text: 'The branch flow meter\'s trend in the BMS, matched to the reading.' }
        ],
        explain: 'The valve manufacturer publishes a flow-vs-Δp-vs-handle-position chart for the body, and that chart is how a calibrated reading becomes a flow number. There is no one factor for every valve: the curve belongs to that body, and flow goes with the square root of Δp, not in a straight line. The handle setting alone can\'t give a flow either, because the same setting passes more or less water as the Δp moves. And a permanent flow meter on a branch is rarely installed — the P/T ports are there so a manometer can do the job.',
        learnMore: { href: '/education/balancing.html#cbv', label: 'Hydronic Balancing — Calibrated balancing valves' },
        tags: ['hydronics', 'balancing', 'cbv', 'commissioning']
    },

    // ── ABVs ──────────────────────────────────────────────
    {
        type: 'mcq',
        id: 'abv-cartridge',
        prompt: 'How does an automatic balancing valve (ABV) hold design flow without a technician setting it?',
        choices: [
            { id: 'a', text: 'A motor modulates it from the BMS, opening and closing it to hold design flow.' },
            { id: 'b', text: 'A spring-loaded cartridge closes as Δp rises and opens as Δp falls, within its compensation range.', correct: true },
            { id: 'c', text: 'It senses flow directly with an internal meter and repositions itself to match.' },
            { id: 'd', text: 'It uses a fixed orifice exactly like a CBV, picked to pass the design flow.' }
        ],
        explain: 'Inside the ABV is a spring-loaded cartridge in the flow path. Rising Δp pushes it toward closed, falling Δp lets it open, and within the cartridge\'s compensation range (often ~1–22 psi) the through-flow stays approximately constant. You pick the body and cartridge for the design flow, install it, and walk away — no trim, no manometer, no procedure.',
        learnMore: { href: '/education/balancing.html#abv', label: 'Hydronic Balancing — Automatic balancing valves' },
        tags: ['hydronics', 'balancing', 'abv']
    },
    {
        type: 'gotcha',
        id: 'abv-outside-comp-range',
        prompt: 'An ABV that\'s supposed to hold a flat design flow is instead passing a flow that swings with system pressure. The cartridge isn\'t stuck. What\'s going on?',
        snippet: '<pre class="quiz-snippet">expected:  flat flow across the Δp range\nobserved:  flow rising/falling with system Δp\ncartridge: free, not jammed</pre>',
        choices: [
            { id: 'a', text: 'The ABV is installed backwards.' },
            { id: 'b', text: 'The system Δp is outside the cartridge\'s compensation range.', correct: true },
            { id: 'c', text: 'ABVs never hold flat flow; flow that tracks system Δp is normal.' },
            { id: 'd', text: 'The loop\'s pump is oversized for the design flow.' }
        ],
        explain: 'Below the cartridge\'s minimum design Δp the spring can\'t open it any further (fully open); above the maximum it\'s fully compressed (as closed as it gets). At either extreme the flat-flow behaviour disappears and the valve reverts to a √Δp orifice. The fix is sizing: pick a cartridge whose compensation range comfortably brackets the Δp the system actually sees — too narrow and it spends its life outside the band where it works.',
        learnMore: { href: '/education/balancing.html#abv', label: 'Hydronic Balancing — Automatic balancing valves' },
        tags: ['hydronics', 'balancing', 'abv', 'troubleshooting']
    },
    {
        type: 'tf',
        id: 'abv-no-test-ports',
        prompt: 'A stuck ABV cartridge is hard to diagnose because the valve has no P/T test ports — you usually need an external flow meter or added ports on the branch to confirm it.',
        answer: true,
        explain: 'That\'s the ABV\'s blind spot. Scale, debris, or age can leave the cartridge half-closed and unresponsive, and there\'s no way to see it from outside and no P/T ports to read Δp across the trim. Diagnosis means adding the very metering — an external flow meter or P/T ports — that an ABV was bought to avoid needing.',
        learnMore: { href: '/education/balancing.html#abv', label: 'Hydronic Balancing — Automatic balancing valves' },
        tags: ['hydronics', 'balancing', 'abv']
    },

    // ── PICVs ─────────────────────────────────────────────
    {
        type: 'mcq',
        id: 'picv-combination',
        prompt: 'A pressure-independent control valve (PICV) combines which two functions in one body?',
        choices: [
            { id: 'a', text: 'Two fixed orifices in series, one trimmed for control and one for balancing.' },
            { id: 'b', text: 'A modulating control valve plus a pressure-compensating cartridge.', correct: true },
            { id: 'c', text: 'A check valve against backflow and a strainer against debris.' },
            { id: 'd', text: 'A CBV handle for setting flow and a pair of P/T ports for reading it.' }
        ],
        explain: 'A PICV stacks a control actuator (modulates 0–100 % on command) over a pressure-compensating cartridge (holds the design flow maximum regardless of system pressure). The result: the valve tells the pump exactly how much to flow and doesn\'t fight the changing system pressure — control and balancing in one device.',
        learnMore: { href: '/education/balancing.html#picv', label: 'Hydronic Balancing — Pressure-independent control valves' },
        tags: ['hydronics', 'balancing', 'picv']
    },
    {
        type: 'mcq',
        id: 'picv-dp-reset-pairing',
        prompt: 'Why do PICVs pair so well with aggressive DP setpoint reset on a variable-flow system?',
        choices: [
            { id: 'a', text: 'They force the pump to run at constant speed, whatever the load.' },
            { id: 'b', text: 'They hold each load\'s design flow across a wide Δp range.', correct: true },
            { id: 'c', text: 'They eliminate the need for a DP sensor, since each valve compensates on its own.' },
            { id: 'd', text: 'They convert the loads to constant flow, so the pump sees a steady demand.' }
        ],
        explain: 'PICVs are pressure-independent, so each load keeps its design flow even as loop Δp swings widely. That lets the BMS push the DP setpoint down aggressively (most-open-valve reset) without far loads losing flow — which is where the cube-law pump savings live. CBVs can\'t do this; their flow drifts with every Δp change.',
        learnMore: { href: '/education/balancing.html#picv', label: 'Hydronic Balancing — Pressure-independent control valves' },
        tags: ['hydronics', 'balancing', 'picv', 'dp-reset']
    },
    {
        type: 'numeric',
        id: 'picv-half-command-flow',
        prompt: 'A pressure-independent control valve (PICV) is sized for a design flow of 30 GPM. The BMS commands its modulating actuator to 50 %, and meanwhile the system Δp has fallen to half its design value — still inside the cartridge\'s operating window. Roughly what flow does the branch pass, in GPM?',
        answer: 15,
        tolerance: 0.5,
        unit: 'GPM',
        explain: 'On a PICV, "100 % open" means the design flow the cartridge was sized for, and the actuator scales from there: 50 % open is 50 % of design, so 0.5 × 30 = 15 GPM. The halved Δp changes nothing, because holding the flow regardless of system Δp is the cartridge\'s whole job anywhere inside its window. Don\'t stack the square-root law on top — that law describes a fixed orifice with no compensation, which is exactly what a PICV is not. Push the Δp below the cartridge\'s minimum operating Δp, though, and the flow falls off.',
        learnMore: { href: '/education/balancing.html#picv', label: 'Hydronic Balancing — Pressure-independent control valves' },
        tags: ['hydronics', 'balancing', 'picv']
    },
    {
        type: 'tf',
        id: 'picv-fouling-hard-to-find',
        prompt: 'A fouled PICV cartridge is quicker to track down than a fouled ABV cartridge, because the PICV\'s actuator and BMS signal point straight at the fault.',
        answer: false,
        explain: 'False. Cartridge fouling hits a PICV the same as an ABV, and it is harder to diagnose on the PICV: the body looks like a control valve, so the natural assumption is to chase the actuator or the BMS signal. A flow meter on the branch is the diagnostic of last resort, and it is rarely installed for ongoing use.',
        learnMore: { href: '/education/balancing.html#picv', label: 'Hydronic Balancing — Pressure-independent control valves' },
        tags: ['hydronics', 'balancing', 'picv']
    },

    // ── Diagnosing imbalance ──────────────────────────────
    {
        type: 'mcq',
        id: 'diagnose-after-maintenance',
        prompt: 'A loop that was balanced and stable starts starving its far loads right after a boiler swap — but nobody touched a balancing valve. What most likely happened?',
        choices: [
            { id: 'a', text: 'The balancing valves all failed at once during the boiler swap.' },
            { id: 'b', text: 'The system curve moved, so the old balance is invalid.', correct: true },
            { id: 'c', text: 'The far loads\' coils are undersized for the load they carry.' },
            { id: 'd', text: 'Air in the loop, which always clears itself.' }
        ],
        explain: 'A boiler swap, pump-impeller trim, system refill, or a newly tied-in load all shift the system curve. The CBVs never moved, but the operating point did, so the trim set at the old condition no longer delivers the design flows — the loop is "self-unbalanced" again with nobody having touched it. Air in the loop can move a CBV\'s flow too, but clearing it would not undo the swap\'s change to the system curve. The fix is to re-walk the loop with a manometer, not to chase the symptom in the occupied space.',
        learnMore: { href: '/education/balancing.html#diagnose', label: 'Hydronic Balancing — When the loop isn\'t balanced' },
        tags: ['hydronics', 'balancing', 'troubleshooting']
    },
    {
        type: 'gotcha',
        id: 'diagnose-collapsed-dt',
        prompt: 'Two heating coils on the same CBV-balanced loop, read on a cold morning. What do these readings most likely point to?',
        snippet: '<pre class="quiz-snippet">COIL  SUPPLY  RETURN\nnear  hot     almost as hot\nfar   hot     cold\nfar zone: can\'t keep up</pre>',
        choices: [
            { id: 'a', text: 'The near coil is starved and needs its balancing valve opened up.' },
            { id: 'b', text: 'The far coil is over-pumped and needs its balancing valve closed in.' },
            { id: 'c', text: 'Both coils are starved, because the pump is short of head.' },
            { id: 'd', text: 'The near coil is over-pumped, and the far coil is the starved one.', correct: true }
        ],
        explain: 'A collapsed ΔT — supply hot, return almost as hot — usually means the coil is over-pumped: water passes through faster than it can give up its heat, typically at a near load getting more than design. The wide ΔT on a coil whose space still under-performs is usually the starved one: too little water gives up all its heat and then sits there, typically at the far end. So opening the near valve feeds the hog, and a near coil with water to spare is no sign of a pump short of head. Confirm with a flow measurement at each branch, compared to design.',
        learnMore: { href: '/education/balancing.html#diagnose', label: 'Hydronic Balancing — When the loop isn\'t balanced' },
        tags: ['hydronics', 'balancing', 'troubleshooting']
    },
    {
        type: 'mcq',
        id: 'diagnose-pump-at-limit',
        prompt: 'On a CBV-balanced loop, the system pump\'s VFD sits at its high-speed limit, yet the Δp at the index circuit — the longest, most-restricted branch — still reads below setpoint. Some zones are comfortable; others can\'t keep up. What does that pattern point to?',
        choices: [
            { id: 'a', text: 'An undersized pump: fit a bigger pump or a larger impeller.' },
            { id: 'b', text: 'Wrong flow distribution: walk the loop and re-balance its valves.', correct: true },
            { id: 'c', text: 'A DP setpoint set too high: lower it to take the pump off its limit.' },
            { id: 'd', text: 'An oversized pump: trim its impeller to bring it off its limit.' }
        ],
        explain: 'A pump flat out while the index circuit still can\'t make setpoint, with comfort split zone by zone, is the pattern the lesson says usually means wrong flow distribution: the pump can\'t deliver the design Δp everywhere because the water is going to the wrong places. A bigger pump or a larger impeller treats the pump, and the pump is not what is wrong; trimming the impeller goes the other way, taking head from a pump that already can\'t make setpoint. Lowering the DP setpoint is backwards on CBVs, which can\'t hold design flow at low Δp, so the branches already short would lose more. The answer is balancing — start with a manometer at the balancing valves\' P/T ports.',
        learnMore: { href: '/education/balancing.html#diagnose', label: 'Hydronic Balancing — When the loop isn\'t balanced' },
        tags: ['hydronics', 'balancing', 'troubleshooting']
    }
];
