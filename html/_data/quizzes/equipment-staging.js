// Question bank for the Equipment Staging quiz, exposed to Nunjucks as
// `quizzes['equipment-staging']`. Lives in _data/ so two consumers read
// one source: the page's inline JS (mounts the engine in the browser)
// and the FAQPage JSON-LD emitter in head.njk (indexable Q&A for
// search).
//
// Schema lives in html/scripts/quiz-engine.js's header. `id`s are
// kebab-case and stable across edits — they namespace the
// cf_quiz_equipment-staging_* localStorage keys. Pairs with the
// Equipment Staging lesson; learnMore hrefs deep-link its <h2> anchors.
//
// The bank is deliberately larger than the page's defaultCount (10):
// the engine samples an overflowing bank, so each run draws a
// different subset (buildQueue() in quiz-engine.js), restored to bank
// order under the default 'sequential' setting. Coverage tracks the
// lesson's sections — why a plant runs several identical units
// (turndown, N+1), staging up and down (the signal, the deadband, the
// stage delay and minimum stage time, and a design-day jump taken one
// stage at a time), and lead/lag and rotation (the lag order, runtime
// equalization and the arithmetic of catching up, the automatic
// promotion of a standby, the idle standby, and the same pattern on
// boilers and chillers).
//
// Order inside the file is about give-aways: a sequential run reads an
// earlier explain first. es-same-sequence-chillers is tested from the
// rotation section's paragraph on boilers and chillers and deep-links
// #rotation, but it sits in the first block, ahead of
// es-staging-signal, whose explain names the boiler-and-chiller
// pattern outright. es-n-plus-one-on-paper
// sits ahead of es-idle-standby, whose explain names the automatic
// swap. es-equalize-catch-up sits after es-runtime-equalization,
// because its own explain states the lowest-hours rule that question
// asks for. The design-day question's real-plant timer figure comes
// from the ref-note under the staging widget, so it deep-links
// #staging; the closing section has no id and is not tested.

module.exports = [
    // ── Why several units ──────────────────────────────────
    {
        type: 'mcq',
        id: 'es-why-not-one-pump',
        prompt: 'Why can\'t one big variable-speed pump, sized for peak load, just turn down to cover light load too?',
        choices: [
            { id: 'a', text: 'A single pump can\'t be controlled by a BMS; a sequence needs at least two units before it can command anything.' },
            { id: 'b', text: 'Every VFD has a minimum speed; below the flow it produces you\'re back to dumping pressure across throttled valves.', correct: true },
            { id: 'c', text: 'One pump always fails faster than several, so the duty is split across smaller units to stretch the life of each one.' },
            { id: 'd', text: 'Variable-speed pumps can\'t run at full speed, so a pump sized for the peak could never deliver its peak flow.' }
        ],
        explain: 'A variable-speed pump follows the building gracefully — down to a point. Every drive has a minimum speed, and below the flow that produces you\'re back to the problems variable-speed pumping was meant to solve: pressure dumped across throttled valves, and at the extreme the deadhead. One pump can only turn down so far, which is why the duty gets split across several smaller pumps.',
        learnMore: { href: '/education/equipment-staging.html#why-parallel', label: 'Equipment Staging — Why several units' },
        tags: ['staging', 'pumps']
    },
    {
        type: 'mcq',
        id: 'es-n-plus-one',
        prompt: 'A plant is built "N+1." What does that mean?',
        choices: [
            { id: 'a', text: 'One more pump than the peak load needs, so the plant keeps running through a pump failure.', correct: true },
            { id: 'b', text: 'The pumps run one at a time, in sequence, each started only after the one before it stops.' },
            { id: 'c', text: 'There is exactly one pump and one standby valve: N counts the pump and the +1 counts the valve.' },
            { id: 'd', text: 'The lead pump runs at 100 % plus one increment, a margin held above full speed for peak days.' }
        ],
        explain: 'N+1 means one more unit than the peak load actually requires — redundancy. When a pump fails at 2 a.m. or gets pulled for service, the spare picks up the load and the building never notices; a tech deals with it in daylight. Redundancy is the second reason to run several units, alongside the turndown problem.',
        learnMore: { href: '/education/equipment-staging.html#why-parallel', label: 'Equipment Staging — Why several units' },
        tags: ['staging', 'redundancy']
    },
    {
        type: 'numeric',
        id: 'es-online-capacity',
        prompt: 'Three identical pumps share the plant duty equally. The sequence has two of them running. What\'s the online capacity, as a percent of the three-pump nameplate?',
        answer: 67,
        tolerance: 1.5,
        unit: '%',
        explain: 'With N of 3 equal pumps online, nameplate capacity is N/3: 2/3 ≈ 67 %. That fraction is what the staging logic compares demand against — when two pumps near their limit can\'t keep up, the third stages on to bring online capacity to 100 %. (Delivered flow is a separate story: two of three pumps in parallel against a fixed system curve actually push more than two-thirds of the design flow, because the curve steepens as flow rises — but the staging math reasons in nameplate fractions.)',
        learnMore: { href: '/education/equipment-staging.html#staging', label: 'Equipment Staging — Staging up and down' },
        tags: ['staging', 'capacity']
    },
    // Tested from the rotation section; placed here, ahead of
    // es-staging-signal, because that explain gives this one away.
    {
        type: 'tf',
        id: 'es-same-sequence-chillers',
        prompt: 'The staging logic for parallel pumps doesn\'t carry over to a chiller plant; chillers need a different kind of sequence.',
        answer: false,
        explain: 'False. A central plant stages lead/lag boilers and lead/lag chillers on the identical pattern. What changes is the staging signal — plant heating or cooling load stands in for how hard the building is working — and the timers, which are tuned to the equipment. Deciding how many units run, and which ones, is the same sequence; pumps are only the lesson\'s worked example.',
        learnMore: { href: '/education/equipment-staging.html#rotation', label: 'Equipment Staging — Lead/lag and rotation' },
        tags: ['staging']
    },

    // ── Staging up and down ────────────────────────────────
    {
        type: 'mcq',
        id: 'es-staging-signal',
        prompt: 'On a variable-speed pumping plant, what signal does the staging sequence usually watch to decide whether to add or drop a pump?',
        choices: [
            { id: 'a', text: 'The outdoor-air temperature, since the weather is what drives the building\'s load.' },
            { id: 'b', text: 'The speed reference the DP control loop is producing for the running pumps.', correct: true },
            { id: 'c', text: 'The suction pressure alone, read at the common header all the pumps draw from.' },
            { id: 'd', text: 'The number of valves that are open out in the building at that moment.' }
        ],
        explain: 'The speed reference the DP control loop produces already stands in for "how hard is the building working." When the running pumps have been pinned near full speed for a while, they\'re out of room — add a pump. When the speed reference has been sitting low, they\'re loafing — drop one. (A central plant uses heating or cooling load the same way to stage boilers and chillers.)',
        learnMore: { href: '/education/equipment-staging.html#staging', label: 'Equipment Staging — Staging up and down' },
        tags: ['staging']
    },
    {
        type: 'gotcha',
        id: 'es-deadband-hunting',
        prompt: 'A staging sequence uses a single threshold for both adding and dropping a pump. It cycles a pump on and off endlessly at steady load. What\'s wrong, and what\'s the fix?',
        snippet: '<pre class="quiz-snippet">stage-up at:    50%\nstage-down at:  50%   (same line)\nbehavior:       add → load/pump drops →\n                demand falls below 50% →\n                drop → demand climbs → add …</pre>',
        choices: [
            { id: 'a', text: 'The stage delay is too long; shorten it so each change lands before demand can swing back.' },
            { id: 'b', text: 'One threshold can\'t do both jobs; separate stage-up and stage-down with a deadband between them.', correct: true },
            { id: 'c', text: 'The pumps are undersized; the cycling means the plant runs short of capacity at this load.' },
            { id: 'd', text: 'The DP setpoint is wrong; the pressure loop is chasing a bad target and the pumps cycle with it.' }
        ],
        explain: 'With one shared threshold, a demand hovering at the line adds a pump, which drops the per-pump load, which pushes demand back below the line, which drops the pump — the sequence hunts, cycling a pump indefinitely. The fix is a deadband: the stage-down point sits well below the stage-up point, so the conditions that bring a pump on are clearly different from the conditions that take one off, and the plant settles.',
        learnMore: { href: '/education/equipment-staging.html#staging', label: 'Equipment Staging — Staging up and down' },
        tags: ['staging', 'deadband', 'hunting']
    },
    {
        type: 'mcq',
        id: 'es-stage-delay',
        prompt: 'What is the job of the stage delay (sometimes "stage timer")?',
        choices: [
            { id: 'a', text: 'It blocks the next stage change after one has just happened.' },
            { id: 'b', text: 'It requires demand to stay across the threshold for a sustained period before acting.', correct: true },
            { id: 'c', text: 'It sets how long each pump runs as lead before the role rotates to the next pump.' },
            { id: 'd', text: 'It ramps a newly started pump up slowly instead of letting it jump to full speed.' }
        ],
        explain: 'A crossed threshold doesn\'t act immediately. The stage delay makes demand hold across the line for a sustained period first, so a single zone slamming open or a momentary pressure dip doesn\'t add or drop a pump. It\'s distinct from the minimum stage time, which acts after a change rather than before.',
        learnMore: { href: '/education/equipment-staging.html#staging', label: 'Equipment Staging — Staging up and down' },
        tags: ['staging', 'timers']
    },
    {
        type: 'mcq',
        id: 'es-minimum-stage-time',
        prompt: 'After a stage change happens, a minimum stage time blocks the next change for a while. What is it protecting against?',
        choices: [
            { id: 'a', text: 'Deadheading — a pump left running against closed valves, with nowhere for its flow to go.' },
            { id: 'b', text: 'Short-cycling — a pump that just started being asked to stop seconds later.', correct: true },
            { id: 'c', text: 'Running two pumps at once, which the plant should never need outside of a pump failure.' },
            { id: 'd', text: 'The deadband collapsing — the stage-up and stage-down points drifting onto one line.' }
        ],
        explain: 'The minimum stage time locks out the next change for a period after any change, so a pump that just started isn\'t asked to stop sixty seconds later. Short-cycling is hard on motor windings, on the starter, and on the pump itself. The stage delay rides out brief swings before acting; the minimum stage time spaces out the changes that do happen.',
        learnMore: { href: '/education/equipment-staging.html#staging', label: 'Equipment Staging — Staging up and down' },
        tags: ['staging', 'timers']
    },
    {
        type: 'mcq',
        id: 'es-design-day-jump',
        prompt: 'A plant with a stage delay and a minimum stage time has one pump running when demand jumps straight from light load to design day. How does the sequence bring the plant up?',
        choices: [
            { id: 'a', text: 'One pump at a time: each change waits out its stage delay, and the minimum stage time spaces the next one.', correct: true },
            { id: 'b', text: 'All at once: design day is the very load the plant was sized for, so every pump starts in the same moment.' },
            { id: 'c', text: 'Past the timers: a jump this large skips both of them, since they exist only to ride out small, brief swings.' },
            { id: 'd', text: 'As fast as it can: both timers act only on a pump being dropped, never on one being added to the plant.' }
        ],
        explain: 'A big step doesn\'t switch the timers off, and neither one cares which way demand moved: each stage change still waits out its stage delay, and once it lands the minimum stage time holds off the next. So the plant comes up to full capacity deliberately, not all in one lurch. On a real plant both timers run on the order of several minutes each.',
        learnMore: { href: '/education/equipment-staging.html#staging', label: 'Equipment Staging — Staging up and down' },
        tags: ['staging', 'timers']
    },

    // ── Lead/lag and rotation ──────────────────────────────
    {
        type: 'tf',
        id: 'es-first-lag-stages-on',
        prompt: 'In a three-pump lead/lag set, the first lag is the pump the sequence starts once the lead, running alone, has sat pinned near full speed for longer than the stage delay.',
        answer: true,
        explain: 'True. The lead runs first and the lag is the next to come on — with three pumps, the first lag and then the second lag. A lead pinned near full speed is out of room, and once that has held past the stage delay the sequence adds a pump: the first lag. Lead and lag are roles, not fixed pumps, so which physical pump holds each one changes as the lead rotates.',
        learnMore: { href: '/education/equipment-staging.html#rotation', label: 'Equipment Staging — Lead/lag and rotation' },
        tags: ['staging', 'rotation']
    },
    {
        type: 'mcq',
        id: 'es-why-rotate-lead',
        prompt: 'Why does a good sequence rotate the lead pump instead of always starting the same one?',
        choices: [
            { id: 'a', text: 'It makes the BMS programming simpler, since the sequence no longer tracks which pump is lead.' },
            { id: 'b', text: 'A nailed-down lead logs every running hour and wears out; rotation spreads the wear across the set.', correct: true },
            { id: 'c', text: 'Rotation increases the plant\'s capacity, so the set can carry a bigger peak than it could on a fixed lead.' },
            { id: 'd', text: 'It lets each pump run at a lower speed, sharing out the flow a fixed lead would have to make alone.' }
        ],
        explain: 'If the lead is pinned to one physical pump, that pump runs every hour the plant runs and logs thousands of hours while its siblings log almost none — so the lead wears out and the standbys haven\'t shared the load. Rotation hands the lead role around so the whole set wears down together, which is the point of having several units in the first place.',
        learnMore: { href: '/education/equipment-staging.html#rotation', label: 'Equipment Staging — Lead/lag and rotation' },
        tags: ['staging', 'rotation']
    },
    {
        type: 'mcq',
        id: 'es-runtime-equalization',
        prompt: 'Under runtime-equalized rotation, which pump does the BMS hand the lead role to?',
        choices: [
            { id: 'a', text: 'Whichever pump has the most accumulated run-hours.' },
            { id: 'b', text: 'Whichever pump has the fewest accumulated run-hours.', correct: true },
            { id: 'c', text: 'Always Pump 1, so the starting order never changes.' },
            { id: 'd', text: 'A pump picked at random each time the lead changes.' }
        ],
        explain: 'Runtime equalization tracks accumulated run-hours per pump and gives the lead to the one with the fewest, so the bars pull back together over time instead of one pump running away. A fixed weekly swap is the simpler version; equalizing on actual hours is the better one, because real duty isn\'t evenly spread across a fixed schedule.',
        learnMore: { href: '/education/equipment-staging.html#rotation', label: 'Equipment Staging — Lead/lag and rotation' },
        tags: ['staging', 'rotation']
    },
    {
        type: 'numeric',
        id: 'es-equalize-catch-up',
        prompt: 'Three identical pumps. Pump 1 ran as a fixed lead for twelve weeks and has logged 2,016 h; Pumps 2 and 3 have logged none. The sequence is switched to runtime-equalized rotation. Through a light-load stretch where only the lead runs, around the clock (168 h a week), how many weeks after the switch until all three pumps show the same hours?',
        answer: 24,
        tolerance: 0,
        unit: 'weeks',
        inputmode: 'numeric',
        explain: 'Runtime equalization hands the lead each week to the pump with the fewest hours, so Pump 1 sits out while Pumps 2 and 3 take turns. Only one pump logs hours in a week, so the two cold pumps together owe 2 × 2,016 = 4,032 h, and at 168 h a week that is 4,032 ÷ 168 = 24 weeks. Twelve is the tempting answer, but it has both cold pumps catching up at once.',
        learnMore: { href: '/education/equipment-staging.html#rotation', label: 'Equipment Staging — Lead/lag and rotation' },
        tags: ['staging', 'rotation']
    },
    {
        type: 'gotcha',
        id: 'es-n-plus-one-on-paper',
        prompt: 'A three-pump plant is built N+1, so the owner calls it redundant. The log below is the whole record of last night. What does it show?',
        snippet: '<pre class="quiz-snippet">02:07  P1 (lead)   TRIP\n02:07  alarm sent\n02:07  P2, P3      standby\n       (no pump running)\n07:40  tech starts P2</pre>',
        choices: [
            { id: 'a', text: 'Paper redundancy: no standby took over until a tech arrived, and N+1 only counts if the swap is automatic.', correct: true },
            { id: 'b', text: 'Redundancy at work: N+1 means a spare pump is on site, and a tech had that spare pump running by morning.' },
            { id: 'c', text: 'A sound hold: after a lead trip, a standby should stay off until a tech has checked out what caused it.' },
            { id: 'd', text: 'A rotation gap: the next scheduled lead swap would have moved the lead onto a healthy pump within the week.' }
        ],
        explain: 'The plant has its spare pump, but nothing promoted it: from 02:07 to 07:40 no pump ran, the very outage N+1 was built to prevent. When the lead faults — trips, loses its drive, throws a flow alarm — the sequence has to promote a standby immediately and without fuss, because redundancy is only real if the swap is automatic. Waiting for a tech or for the next scheduled rotation leaves the building with no pump in the meantime; the tech\'s job is the failed pump, in daylight.',
        learnMore: { href: '/education/equipment-staging.html#rotation', label: 'Equipment Staging — Lead/lag and rotation' },
        tags: ['staging', 'rotation', 'redundancy']
    },
    {
        type: 'tf',
        id: 'es-idle-standby',
        prompt: 'A standby pump that never runs is being well preserved for the day it\'s needed.',
        answer: false,
        explain: 'False. A pump that never runs deteriorates a different way — bearings take a set, seals dry out — so the day it\'s finally called on is the day you discover it doesn\'t work. That\'s why sequences add a standby exercise (running an idle pump briefly on a schedule to keep it limber) and why rotation keeps the standby honest. Redundancy is only real if the automatic swap to a standby on a lead fault actually works.',
        learnMore: { href: '/education/equipment-staging.html#rotation', label: 'Equipment Staging — Lead/lag and rotation' },
        tags: ['staging', 'rotation', 'redundancy']
    }
];
