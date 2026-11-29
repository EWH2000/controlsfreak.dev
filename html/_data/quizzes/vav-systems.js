// Question bank for the VAV Systems quiz, exposed to Nunjucks as
// `quizzes['vav-systems']`. Lives in _data/ so two consumers read one
// source: the page's inline JS (mounts the engine in the browser) and
// the FAQPage JSON-LD emitter in head.njk.
//
// Schema lives in html/scripts/quiz-engine.js's header. `id`s are
// kebab-case and stable across edits — they namespace the
// cf_quiz_vav-systems_* localStorage keys. Pairs with the VAV Systems
// lesson; learnMore hrefs deep-link its <h2> anchors (the final,
// cliff-hanger question hands off to the Duct Static Control lesson
// that answers it). Sequential order is the lesson walk: the shape →
// box anatomy → pressure independence → the floors → the coil floor
// → the cliff-hanger.
//
// Quiz prose is painted post-load (the units walker doesn't reach it),
// so unit values carry static metric parentheticals per the
// metric-rounding policy — except velocity pressure and CFM-per-ton,
// which stay in their IP field frames (the airflow tool's US-native
// posture: a metric K is a different number on a different label).
//
// The bank is deliberately larger than the page's defaultCount (10):
// the engine samples an overflowing bank, so each run draws a
// different subset (buildQueue() in quiz-engine.js). Coverage follows
// the lesson's own section order — the shape and where the fan earns
// its keep, the box's anatomy and its flow math, pressure independence
// and the commissioning that keeps it honest, the ventilation and
// reheat floors plus the outside-air floor at the unit, and the
// machine's own floor (chilled water against DX, the per-ton
// arithmetic, the starved-coil trend). The uncalibrated-box gotcha
// draws on the "Where min and max come from" callout, which carries
// no anchor of its own, so it deep-links #pressure-independence, the
// section that hosts it.

module.exports = [
    // ── One trunk, thirty claims ───────────────────────────
    {
        type: 'mcq',
        id: 'vav-what-varies',
        prompt: 'Thirty zones, one air handler, one supply temperature. What does each zone\'s VAV box actually vary to keep its zone comfortable?',
        choices: [
            { id: 'a', text: 'Airflow — how much constant-temperature supply air the zone receives.', correct: true },
            { id: 'b', text: 'Supply temperature — the box re-cools or re-warms the air for its zone.' },
            { id: 'c', text: 'Duct static pressure — the box throttles to hold pressure at its inlet.' },
            { id: 'd', text: 'Nothing continuously — it cycles airflow on and off with the thermostat.' }
        ],
        explain: 'A VAV box throttles volume, not temperature: the air handler holds its supply cold and steady — around 55 °F (12.8 °C) — and each box meters how much of it its zone takes. More load, more cold air. (Reheat boxes do warm the air, but only pinned at minimum flow — the exception that proves the rule.) Duct static belongs to the supply fan\'s loop, not to any box.',
        learnMore: { href: '/education/vav-systems.html#one-to-thirty', label: 'VAV Systems — One Trunk, Thirty Claims' },
        tags: ['forced-air', 'vav']
    },
    {
        type: 'tf',
        id: 'vav-colder-air',
        prompt: 'When a VAV zone gets too warm, its box responds by delivering colder air.',
        answer: false,
        explain: 'False. It delivers <em>more</em> of the same air — the trunk temperature barely moves all day. The volume knob is the box\'s only knob, which is the load-piping story with the fluid swapped: two-way valves throttle water, boxes throttle air, and in both systems something upstream has to answer for the throttling.',
        learnMore: { href: '/education/vav-systems.html#one-to-thirty', label: 'VAV Systems — One Trunk, Thirty Claims' },
        tags: ['forced-air', 'vav']
    },
    {
        type: 'mcq',
        id: 'vav-fan-part-load',
        prompt: 'A mild afternoon leaves most of the building\'s boxes idling near their minimums. Where does a VAV system bank the biggest air-side saving from that part-load hour?',
        choices: [
            { id: 'a', text: 'At the boxes — a throttled damper draws less power than an open one.' },
            { id: 'b', text: 'Nowhere on the air side — a VAV supply fan runs full speed all day.' },
            { id: 'c', text: 'At the supply fan — its VFD slows with the building; cube law pays.', correct: true },
            { id: 'd', text: 'At the reheat coils, which all lock out once the boxes reach minimum.' }
        ],
        explain: 'Total supply flow is just the sum of what the boxes are taking, so when they throttle, the fan has less to move — and on a VFD, fan power falls roughly with the cube of speed, so a modest slowdown is a large saving. That is where VAV earns its keep. A box damper saves nothing by itself; it only adds resistance, and reheat runs <em>at</em> minimum, not instead of it. How the fan learns how far to slow is duct static control, the answering half of the mirror.',
        learnMore: { href: '/education/vav-systems.html#one-to-thirty', label: 'VAV Systems — One Trunk, Thirty Claims' },
        tags: ['forced-air', 'vav']
    },

    // ── Inside the box ─────────────────────────────────────
    {
        type: 'mcq',
        id: 'vav-flow-ring',
        prompt: 'The ring or cross of ported tubing across a VAV box\'s inlet — two small lines running back to the controller — measures what?',
        choices: [
            { id: 'a', text: 'Velocity pressure, which the controller turns into airflow.', correct: true },
            { id: 'b', text: 'Duct static pressure, for the supply fan\'s control loop.' },
            { id: 'c', text: 'Discharge air temperature after the reheat coil, for the reheat loop.' },
            { id: 'd', text: 'Filter loading, read as the pressure drop across the box.' }
        ],
        explain: 'The pickup compares upstream-facing ports against downstream-facing ones; the difference is velocity pressure, which rises with the square of air speed — so flow follows the square root: CFM = K × √VP. That one sensor means the box measures its own airflow, which is what makes everything else on the page possible. Duct static is measured out in the trunk for the fan — different sensor, different loop, different page.',
        learnMore: { href: '/education/vav-systems.html#box-anatomy', label: 'VAV Systems — Inside the Box' },
        tags: ['forced-air', 'vav', 'airflow']
    },
    {
        type: 'numeric',
        id: 'vav-k-solve',
        prompt: 'A box\'s controller is configured with K = 1000, and its flow pickup reads a velocity pressure of 0.25 in. w.c. What airflow is the box reporting? Enter the answer in CFM.',
        answer: 500,
        tolerance: 5,
        unit: 'CFM',
        explain: 'CFM = K × √VP = 1000 × √0.25 = 1000 × 0.5 = 500 CFM (about 850 m³/h). K is the manufacturer\'s coefficient for the pickup — literally the CFM it reads at exactly 1.0 in. w.c. — and the whole frame is US-native: a metric K is a different number on a different label. The airflow tool runs this math both directions, including back-solving K from a balancer\'s hood reading, which is how commissioning calibrates a box.',
        learnMore: { href: '/education/vav-systems.html#box-anatomy', label: 'VAV Systems — Inside the Box' },
        tags: ['forced-air', 'vav', 'airflow']
    },

    // ── Pressure independence ──────────────────────────────
    {
        type: 'mcq',
        id: 'vav-neighbors',
        prompt: 'Mid-afternoon, half the building\'s boxes throttle back and the pressure at your box\'s inlet rises. Your zone\'s load hasn\'t changed. What does a pressure-independent box do?',
        choices: [
            { id: 'a', text: 'Holds its airflow — the flow loop closes the damper until measured CFM is back on setpoint.', correct: true },
            { id: 'b', text: 'Delivers more air, since more pressure pushes more air through the same opening.' },
            { id: 'c', text: 'Nothing — the damper holds its commanded position, and that position fixes the zone\'s airflow.' },
            { id: 'd', text: 'Trips its high-pressure safety and shuts until the inlet pressure falls back.' }
        ],
        explain: 'The zone loop asked for a CFM, not a degrees-open. When inlet pressure rises, the ring reads rising flow and the flow loop closes the damper until the reading sits back on setpoint — the disturbance dies at the box, before the zone feels it. Delivering more air and holding the commanded position both describe a pressure-<em>dependent</em> box: position fixed, airflow at the mercy of the neighbors. That machine needs rebalancing every time the building changes its mind.',
        learnMore: { href: '/education/vav-systems.html#pressure-independence', label: 'VAV Systems — Why the Box Chases Flow' },
        tags: ['forced-air', 'vav']
    },
    {
        type: 'tf',
        id: 'vav-damper-cmd',
        prompt: 'In a pressure-independent VAV box, 50 % cooling demand means the controller drives the damper to 50 % open.',
        answer: false,
        explain: 'False. Demand maps to a <em>flow setpoint</em> — 50 % demand is a CFM target halfway between the box\'s minimum and maximum. The damper then lands wherever the flow loop needs it to make the ring read that number: 30 % open on a high-pressure morning, 60 % on a starved branch, nobody cares. Damper position is nobody\'s setpoint; it\'s the leftover after the flow loop wins.',
        learnMore: { href: '/education/vav-systems.html#pressure-independence', label: 'VAV Systems — Why the Box Chases Flow' },
        tags: ['forced-air', 'vav']
    },
    {
        type: 'gotcha',
        id: 'vav-uncalibrated-gotcha',
        prompt: 'Hot call from a corner office. The box controller looks perfect on the graphic — but the balancer\'s flow hood disagrees. What is going on?',
        snippet: '<pre class="quiz-snippet">VAV-214        CORNER OFFICE · COOLING CALL\nZONE TEMP      77.5 °F (25.3 °C) · setpoint 74.0 °F (23.3 °C)\nFLOW SETPOINT  900 CFM (1,530 m³/h) · scheduled maximum\nFLOW (BOX)     900 CFM (1,530 m³/h) · loop on setpoint\nHOOD READING   640 CFM (1,090 m³/h) at the diffusers</pre>',
        choices: [
            { id: 'a', text: 'Duct static is too low — the box is starved and can\'t reach its maximum.' },
            { id: 'b', text: 'The flow reading was never calibrated — the loop chases an unverified K.', correct: true },
            { id: 'c', text: 'The damper actuator is slipping on its shaft, so the blade never opened.' },
            { id: 'd', text: 'The hood is wrong — the box\'s own flow ring is the better instrument here.' }
        ],
        explain: 'A flow loop is only as honest as the number it chases. This box is doing exactly what a pressure-independent box should — holding its <em>measured</em> CFM on setpoint — but the measurement is off, so it delivers 640 while believing 900. Low static or a slipping actuator would show a flow reading stuck <em>below</em> setpoint with the damper driven wide open; here the loop is satisfied. That is why commissioning puts a hood on the diffusers and back-solves K from the hood reading and the velocity pressure the controller sees: a box that was never commissioned obeys its flow loop perfectly, around a number no one ever verified.',
        learnMore: { href: '/education/vav-systems.html#pressure-independence', label: 'VAV Systems — Why the Box Chases Flow' },
        tags: ['forced-air', 'vav', 'airflow']
    },

    // ── The floors ─────────────────────────────────────────
    {
        type: 'mcq',
        id: 'vav-min-why',
        prompt: 'A zone has been satisfied all afternoon, yet its box never closes below 200 CFM (340 m³/h). What is the minimum there for?',
        choices: [
            { id: 'a', text: 'Ventilation — the zone\'s share of code-required fresh air rides the supply air.', correct: true },
            { id: 'b', text: 'Damper protection — closing fully would slam the blade and hammer the duct.' },
            { id: 'c', text: 'Flow measurement — the ring can\'t read velocity pressure below that flow.' },
            { id: 'd', text: 'Fan protection — without that floor, the supply fan would overspeed.' }
        ],
        explain: 'Fresh air arrives riding the supply air, so a box at zero starves the zone of ventilation even while the thermostat reads perfect — and the ventilation floor is not negotiable while the building is occupied. At the box scale, minimum CFM <em>is</em> that floor. It also creates the next problem: minimum air is still 55 °F (12.8 °C) air, arriving wanted or not — which is what reheat is for.',
        learnMore: { href: '/education/vav-systems.html#minimums', label: 'VAV Systems — The Floors' },
        tags: ['forced-air', 'vav', 'ventilation']
    },
    {
        type: 'mcq',
        id: 'vav-reheat-seq',
        prompt: 'An interior conference room sits at minimum flow and keeps drifting colder. What does a proper reheat sequence do?',
        choices: [
            { id: 'a', text: 'Hold airflow at minimum and open the reheat valve, warming the air on its way out.', correct: true },
            { id: 'b', text: 'Close the box below its minimum, so less cold air reaches the room until it recovers.' },
            { id: 'c', text: 'Raise the flow setpoint, since a zone off its setpoint calls for more supply air.' },
            { id: 'd', text: 'Ask the air handler to raise its supply temperature until this zone warms back up.' }
        ],
        explain: 'Flow stays on the ventilation floor; heat rides on top of it. The better sequences run it as a cascade — the zone loop asks for a discharge temperature and the DAT sensor closes that loop on the valve — with discharge capped near 90 °F (32.2 °C) so warm air mixes down into the room instead of pooling at the ceiling. Closing below minimum trades a comfort complaint for a ventilation violation; more 55 °F (12.8 °C) air makes a cold room colder; and the trunk serves twenty-nine other zones that didn\'t ask for warmer supply.',
        learnMore: { href: '/education/vav-systems.html#minimums', label: 'VAV Systems — The Floors' },
        tags: ['forced-air', 'vav', 'reheat']
    },
    {
        type: 'mcq',
        id: 'vav-oa-at-part-flow',
        prompt: 'A VAV unit\'s minimum outside air was set as a damper position during commissioning, with the supply fan at full speed. On a mild afternoon the fan has slowed to half speed. What keeps that unit\'s ventilation floor honest?',
        choices: [
            { id: 'a', text: 'Nothing extra — a damper position is a fixed share of whatever the fan moves, so the ventilation share holds.' },
            { id: 'b', text: 'Measuring the outside airflow, or controlling to a measured value, rather than trusting the damper angle.', correct: true },
            { id: 'c', text: 'Raising the duct static setpoint so the mixing dampers see design pressure again.' },
            { id: 'd', text: 'Holding the supply fan at full speed whenever the outside-air damper sits at minimum.' }
        ],
        explain: 'A damper position fixes a geometry, not a flow — the same lesson the boxes taught, replayed at the unit. As the supply fan slows, less air is pulled through that same opening, so a minimum-OA angle that was honest at design flow is a fiction at half flow. The code dose is a CFM, not a fraction: a fixed share of a shrinking flow is a shrinking dose. The honest floor is a measured one: serious VAV units measure their outside air or actively control to it. Raising duct static only buys some fan speed back at an energy cost and still measures nothing; pinning the fan at full speed throws away the cube-law fan saving that is where VAV earns its keep.',
        learnMore: { href: '/education/vav-systems.html#minimums', label: 'VAV Systems — The Floors' },
        tags: ['forced-air', 'vav', 'ventilation']
    },

    // ── The coil floor ─────────────────────────────────────
    {
        type: 'mcq',
        id: 'vav-chw-vs-dx',
        prompt: 'Two VAV air handlers ride the same mild afternoon down to a quarter of design airflow. One has a chilled-water coil; the other has a DX coil whose lead stage — half the unit\'s tonnage — is still running. Which coil is in trouble?',
        choices: [
            { id: 'a', text: 'The chilled-water coil — water keeps flowing through it, so it ices first.' },
            { id: 'b', text: 'Neither — a VAV coil is sized for part flow, so both just ride it down.' },
            { id: 'c', text: 'Both alike — any cooling coil starved of airflow ices over the same way.' },
            { id: 'd', text: 'The DX coil — the compressor keeps moving refrigerant, air or no air.', correct: true }
        ],
        explain: 'On a chilled-water coil, part flow is graceful: less air picks up less heat, the modulating valve throttles back, and the water side shrugs. A DX coil is the evaporator of a refrigerant circuit, and a running compressor moves refrigerant whether or not there is warm air to boil it. A quarter of the air for half the tonnage is about 200 CFM per ton, half the rule-of-thumb 400 — suction pressure dives, the fins drop below freezing, and the condensate freezes onto them instead of dripping off. Ice chokes the airflow further, which starves the coil further: a runaway with a ratchet.',
        learnMore: { href: '/education/vav-systems.html#the-coil-floor', label: 'VAV Systems — The Machine Has a Minimum Too' },
        tags: ['forced-air', 'vav', 'dx']
    },
    {
        type: 'numeric',
        id: 'vav-tons-per-airflow',
        prompt: 'A mild afternoon: the boxes have throttled a packaged VAV unit\'s total supply down to 6,000 CFM (10,200 m³/h). Using the field rule of thumb of roughly 400 CFM of air per ton of active cooling, about how many tons of running DX does that airflow support at the rule of thumb? Enter the answer in tons.',
        answer: 15,
        tolerance: 0.5,
        unit: 'tons',
        explain: '6,000 CFM ÷ 400 CFM per ton = 15 tons. If the stage still running is far bigger than that — a 25-ton first stage wants about 10,000 CFM (17,000 m³/h) — the coil is starving, and suction is on its way down. That mismatch is why staging interlocked to proven airflow locks a stage out rather than run it starved: the interlock chooses the compressor over the complaint. CFM-per-ton stays in its IP field frame, like the K-factor.',
        learnMore: { href: '/education/vav-systems.html#the-coil-floor', label: 'VAV Systems — The Machine Has a Minimum Too' },
        tags: ['forced-air', 'vav', 'dx']
    },
    {
        type: 'gotcha',
        id: 'vav-starved-gotcha',
        prompt: 'A mild-day service call on a packaged VAV unit: warm complaints from the few zones still calling. The trend tells the story — what is it?',
        snippet: '<pre class="quiz-snippet">MILD AFTERNOON   TREND · PACKAGED VAV UNIT\nTOTAL SUPPLY     7,600 CFM (12,900 m³/h) · design 30,000 (51,000)\nDX STAGE 1       RUNNING · suction pressure falling all hour\nZONES            27 of 30 satisfied · boxes at minimum</pre>',
        choices: [
            { id: 'a', text: 'The boxes have throttled total airflow below the running stage\'s floor — the coil is starving.', correct: true },
            { id: 'b', text: 'The suction transducer is drifting — supply flow that low is impossible on a running unit.' },
            { id: 'c', text: 'The economizer is stuck open, flooding the coil with mild outside air.' },
            { id: 'd', text: 'Loaded filters — change them and the falling suction pressure will recover.' }
        ],
        explain: 'Every box is doing its job — that\'s the trap. Thirty minimums sum to a quarter of design flow, one stage is still running on somebody\'s cooling call, and a compressor moves refrigerant whether or not there\'s warm air to boil it: suction dives, the coil surface drops below freezing, and ice ratchets the airflow lower still. A DX-VAV design needs somewhere for that mismatch to go — generous minimums, staging interlocked to proven airflow, a bypass, or a dump zone. Flow collapsing on a trend while a stage keeps running is the fingerprint.',
        learnMore: { href: '/education/vav-systems.html#the-coil-floor', label: 'VAV Systems — The Machine Has a Minimum Too' },
        tags: ['forced-air', 'vav', 'dx']
    },

    // ── The cliff-hanger ───────────────────────────────────
    {
        type: 'mcq',
        id: 'vav-every-box',
        prompt: 'Six o\'clock: the building empties and all thirty boxes glide toward their minimums within the same half hour. What does the supply duct feel?',
        choices: [
            { id: 'a', text: 'Static pressure climbs — the fan is still pushing into a closing duct.', correct: true },
            { id: 'b', text: 'Static pressure falls — less air is moving, so less pressure builds behind it.' },
            { id: 'c', text: 'Nothing — each box\'s flow loop absorbs the change and holds duct pressure constant.' },
            { id: 'd', text: 'The return duct pressurizes instead, while supply static holds steady.' }
        ],
        explain: 'Thirty throttles closing against a fan still pushing means trunk pressure rises — the loads throttled, and now the mover has to respond. How the fan finds out, and how gracefully it backs off, is duct static control — the next page of this chapter. The boxes are no help: each one holds its own zone\'s <em>flow</em>, and nobody at the box level is minding the trunk.',
        learnMore: { href: '/education/duct-static-control.html#the-signal', label: 'Duct Static Control — The Duct Answers for the Boxes' },
        tags: ['forced-air', 'vav']
    },
];
