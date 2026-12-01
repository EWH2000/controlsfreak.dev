// Question bank for the Status & Proof quiz, exposed to Nunjucks as
// `quizzes['status-and-proof']`. Lives in _data/ so two consumers read
// one source: the page's inline JS (mounts the engine in the browser)
// and the FAQPage JSON-LD emitter in head.njk.
//
// Schema lives in html/scripts/quiz-engine.js's header. `id`s are
// kebab-case and stable across edits — they namespace the
// cf_quiz_status-and-proof_* localStorage keys. Pairs with the
// Status & Proof lesson; learnMore hrefs deep-link its <h2> anchors.
// Sequential order is the lesson walk: the status-source menu →
// proof logic → binary fault signatures (the polarity-config gotcha
// closes as the capstone).
//
// The bank is deliberately larger than the page's defaultCount (10):
// the engine samples an overflowing bank, so each run draws a
// different subset, presented in bank order (buildQueue() in
// quiz-engine.js). Coverage tracks the lesson's sections — the
// status-source menu (what the aux contact, current switch and DP
// switch each prove, the water-side rung that proves flow, the
// broken-belt bracket, and why the strongest proof is the touchiest
// to set up), proof logic (the proof-window trade-off, latching the
// command off after a fail-to-start, both directions of disagreement,
// and the backwards point that blesses a real failure), and the
// binary fault signatures (inverted polarity, chatter, and where a
// current-switch trip belongs against the unloaded band). Placement
// is deliberate: the pump gotcha sits ahead of heater-interlock-source,
// and the blesses-a-failure item ahead of the signatures block,
// because those later explains spell out the reasoning the earlier
// items test.
//
// Deliberate scope split: controller-wiring owns the LANDINGS (shared
// COM, wetting current, wet vs dry contacts, LOOP+); the
// field-wiring-sensors drill owns sensor curves, scaling math,
// shielding, and sourcing/sinking. This bank stays on WHAT A STATUS
// POINT PROVES and the command-vs-status logic — which source proves
// what, the broken-belt verdicts, trip points, proof windows, and the
// binary fault signatures. Don't drift questions across those lines
// when editing any of the three banks.

module.exports = [
    // ── The status-source menu ────────────────────────────
    {
        type: 'mcq',
        id: 'aux-contact-proves',
        prompt: 'A supply fan\'s status point is wired to the starter\'s auxiliary contact. The graphic shows the fan ON. Which of these has actually been proven?',
        choices: [
            { id: 'a', text: 'That the contactor closed — the aux contact rides the armature, so it proves the poles pulled in, no more.', correct: true },
            { id: 'b', text: 'That the motor is drawing current — the poles have closed, and closed poles mean current is flowing to the motor.' },
            { id: 'c', text: 'That air is moving — the aux contact only closes once the fan has come up to speed and built pressure.' },
            { id: 'd', text: 'Nothing — an aux contact just echoes the software command back into a BI, so it proves no more than the BO.' }
        ],
        explain: 'The aux contact is a spare contact ganged to the contactor\'s armature: coil pulls in, poles close, aux closes with them. It proves a real hardware fact — <strong>the starter answered</strong> — which already catches a dead coil, a blown control fuse, or a switch left OFF, so it\'s one honest step above echoing the command (that\'s why "nothing" is wrong). But its knowledge stops at the contactor: an open motor lead or a failed winding draws nothing behind perfectly closed poles, and a snapped belt moves no air behind a perfectly running motor. Contactor closed ≠ motor drawing amps ≠ air moving — the aux proves only the first claim.',
        learnMore: { href: '/education/status-and-proof.html#sap-sources', label: 'Status & Proof — the status-source menu' },
        tags: ['signals', 'status-and-proof', 'status-sources']
    },
    {
        type: 'gotcha',
        id: 'pump-current-switch-not-flow',
        prompt: 'A heating-water pump shows ON on the graphic, and a tech has closed the work order with the note below. What, if anything, does the note get wrong?',
        snippet: '<pre class="quiz-snippet">HWP-1   heating-water pump\nCMD     ON\nSTS     ON   (current switch)\nnote:   "pump proven ON —\n         water is flowing,\n         closing the call."</pre>',
        choices: [
            { id: 'a', text: 'Nothing — a motor drawing real amps is turning its impeller, and on the water side a turning impeller always means water is moving.' },
            { id: 'b', text: 'It skipped the wait — once the proof window has run out with the current switch still ON, that is proof of flow; before then it is not.' },
            { id: 'c', text: 'It reads amps as water — the current switch proves the motor draws current; proof of flow is a flow switch or a DP switch across the pump.', correct: true },
            { id: 'd', text: 'It cited one source — the starter aux contact and the current switch read together prove flow, and the note leaned on the current switch alone.' }
        ],
        explain: 'The current switch clamps a motor lead, so its proof stops at the motor: <strong>the motor is drawing amps</strong> — real electrical work, but nothing on the far end of the shaft. On the water side, the rung that proves the delivered effect is a flow switch or a DP switch across the pump. Adding the aux contact stacks a weaker proof on a stronger one, and waiting out a proof window changes <em>when</em> the logic judges the status, never what the source can see.',
        learnMore: { href: '/education/status-and-proof.html#sap-sources', label: 'Status & Proof — the status-source menu' },
        tags: ['signals', 'status-and-proof', 'status-sources', 'current-switch']
    },
    {
        type: 'mcq',
        id: 'heater-interlock-source',
        prompt: 'A sequence interlocks an electric duct heater so it can never run without airflow. Which status source actually proves the condition that interlock cares about?',
        choices: [
            { id: 'a', text: 'A DP or paddle switch across the fan — it senses the moving air, the delivered effect the interlock needs.', correct: true },
            { id: 'b', text: 'The starter auxiliary contact — if the contactor has closed, the fan is running and the heater has its air.' },
            { id: 'c', text: 'A current switch on the motor lead — amps mean the motor is turning, and a turning motor means air.' },
            { id: 'd', text: 'The fan\'s own BO command point — the controller commanded the fan ON, and that is proof enough for an interlock.' }
        ],
        explain: 'Each rung of the status ladder proves more than the one below it: a command proves only intent, an aux contact proves the starter answered, a current switch proves electrical work at the motor — and only the air-side switch proves <strong>air</strong>. For an interlock protecting a heater that cooks itself (or trips its high limit) without airflow, every proxy upstream of the air has a failure mode that defeats it: the broken belt leaves a drawing motor and a dead duct, so "amps means air" is exactly the assumption the belt breaks. Prove the thing the interlock actually needs — the moving air.',
        learnMore: { href: '/education/status-and-proof.html#sap-sources', label: 'Status & Proof — the status-source menu' },
        tags: ['signals', 'status-and-proof', 'status-sources']
    },
    {
        type: 'mcq',
        id: 'broken-belt-verdicts',
        prompt: 'A belt-driven supply fan carries all three status sources. Ten minutes after a commanded start: aux contact ON, current switch ON, DP switch OFF. What most likely failed?',
        choices: [
            { id: 'a', text: 'The belt (or coupling) — the motor is drawing amps, but nothing is moving air.', correct: true },
            { id: 'b', text: 'The contactor coil — it never pulled in, so the fan never started and no air is moving.' },
            { id: 'c', text: 'Line power to the starter — it was lost, so the motor has nothing to turn the fan with.' },
            { id: 'd', text: 'The motor windings — they failed open, so the motor stopped turning the fan wheel.' }
        ],
        explain: 'Read the three verdicts as a bracket around the fault. Aux ON clears the control circuit and the contactor — the coil pulled in, so that\'s out. Current switch ON means real amps are flowing, which clears line power and the motor\'s electrical side — an open winding draws nothing. The only territory left is mechanical, between the shaft and the wheel: the belt. One more clue hides in the middle verdict: a <em>correctly set</em> current switch (trip above the unloaded draw) would have gone OFF too — that it still proves is itself a finding about its trip point.',
        learnMore: { href: '/education/status-and-proof.html#sap-sources', label: 'Status & Proof — the status-source menu' },
        tags: ['signals', 'status-and-proof', 'status-sources', 'broken-belt']
    },
    {
        type: 'tf',
        id: 'strongest-proof-touchiest',
        prompt: 'A DP or paddle switch proves the delivered effect itself, so as well as being the strongest status source it is also the most forgiving one to set up.',
        answer: false,
        explain: 'False — on the status menu the strongest proof is also the touchiest. An aux contact simply follows the contactor; a DP or paddle switch makes its call on a <em>live physical quantity</em> — the fan\'s pressure rise, or moving air pushing a sail — and that quantity moves with the system. So a DP switch\'s trip has to be placed against the pressure the fan actually runs at, and a careless setting costs it the honesty that made it worth choosing. Proving air is worth it; it just isn\'t free.',
        learnMore: { href: '/education/status-and-proof.html#sap-sources', label: 'Status & Proof — the status-source menu' },
        tags: ['signals', 'status-and-proof', 'status-sources']
    },

    // ── Proof logic ───────────────────────────────────────
    {
        type: 'mcq',
        id: 'proof-window-tradeoff',
        prompt: 'A fail-to-start alarm runs on a proof window: command the fan, wait, then expect status. What is the real trade-off when choosing the window length?',
        choices: [
            { id: 'a', text: 'Too short alarms on honest starts still spinning up; too long leaves a failed start unreported for the whole delay.', correct: true },
            { id: 'b', text: 'Too short wears out the contactor; too long overheats the motor — the window is there to protect the hardware.' },
            { id: 'c', text: 'Window length is cosmetic — it only changes how the alarm is logged, never whether or when it fires.' },
            { id: 'd', text: 'There is no trade-off — the window should always be as short as the controller\'s scan rate allows.' }
        ],
        explain: 'A real fan takes seconds to pull in, come up to speed, and build enough pressure to close a DP switch — a window shorter than that alarms on every legitimate start, and an operator who sees enough false fail-to-starts stops believing the real ones. But every second of window is also a second of blindness: a start that truly failed runs unalarmed until the timer expires, and any interlock waiting on "proven" waits just as long. The rule: as long as the slowest honest start, and no longer. The window changes <em>whether and when</em> the alarm fires — it isn\'t cosmetic, and neither length stresses the hardware.',
        learnMore: { href: '/education/status-and-proof.html#sap-proof', label: 'Status & Proof — proof logic' },
        tags: ['signals', 'status-and-proof', 'proof-logic']
    },
    {
        type: 'tf',
        id: 'fail-to-start-latches-off',
        prompt: 'When a fan\'s proof window expires with the command ON and the status still OFF, the usual sequence raises the alarm and keeps holding the start command ON, so the fan picks up by itself the moment the fault clears.',
        answer: false,
        explain: 'False. That expiry is a <strong>fail-to-start</strong>, and most sequences answer it twice: they raise the alarm <em>and</em> latch the command back off. There is no point holding a start signal into a fault, and some failures get worse if you keep trying. A latched-off command stays off until the latch is reset, so the fan doesn\'t restart itself into whatever stopped it the first time.',
        learnMore: { href: '/education/status-and-proof.html#sap-proof', label: 'Status & Proof — proof logic' },
        tags: ['signals', 'status-and-proof', 'proof-logic']
    },
    {
        type: 'mcq',
        id: 'commanded-on-status-off',
        prompt: 'A fan is commanded ON, and after the proof window the status still reads OFF. Which family of causes are you in?',
        choices: [
            { id: 'a', text: 'Fail-to-start — starter or mechanical trouble the status can see, or a status setup that can\'t prove an honest start.', correct: true },
            { id: 'b', text: 'The equipment is running without the controller\'s permission — a HAND switch, a welded contactor, or a leftover jumper.' },
            { id: 'c', text: 'Chatter — a loose termination on the BI, bouncing the status point between ON and OFF as the fan runs.' },
            { id: 'd', text: 'Nothing to chase — commanded ON with status OFF is a normal standby condition, not a fault in itself.' }
        ],
        explain: 'Commanded ON / status OFF means the start didn\'t happen — or happened and couldn\'t be proven. Walk the ladder from the starter forward: control fuse, coil, overload, then the mechanical territory (belt, coupling), and keep one eye on the status setup itself, because a too-short window, a trip set above the running draw, or inverted polarity all manufacture this exact picture around a perfectly healthy fan. The HAND-switch / welded-contactor family is the <em>opposite</em> direction — commanded OFF, status ON — and a status that never changes isn\'t chatter, which is rapid flipping.',
        learnMore: { href: '/education/status-and-proof.html#sap-proof', label: 'Status & Proof — proof logic' },
        tags: ['signals', 'status-and-proof', 'proof-logic']
    },
    {
        type: 'mcq',
        id: 'commanded-off-status-on',
        prompt: 'A fan is commanded OFF; an hour later its status still reads ON. The status point checked out fine at commissioning. What kind of problem is this?',
        choices: [
            { id: 'a', text: 'An authority problem, not a proof problem — something outside the program is running the fan.', correct: true },
            { id: 'b', text: 'A proof-window problem — the stop delay is set too long, so the status has not caught up yet.' },
            { id: 'c', text: 'A broken belt — a motor that has lost its load keeps the status proving ON after the stop.' },
            { id: 'd', text: 'Normal behavior — status is only compared to command during starts, so an OFF command goes unchecked.' }
        ],
        explain: 'Commanded OFF with status ON means the machine is running and the controller isn\'t the one running it — which quietly defeats every schedule, interlock, and safety the sequence thinks it\'s enforcing. The suspects are the paths that bypass the program: a hand-off-auto switch in HAND, contactor poles welded closed, a troubleshooting jumper nobody removed. Proof windows are measured in seconds, not hours; a broken belt makes status prove <em>less</em> than commanded, not more; and a good sequence compares both directions precisely because this direction is the more urgent one.',
        learnMore: { href: '/education/status-and-proof.html#sap-proof', label: 'Status & Proof — proof logic' },
        tags: ['signals', 'status-and-proof', 'proof-logic']
    },
    {
        type: 'mcq',
        id: 'inverted-point-blesses-failure',
        prompt: 'A fan\'s status point has inverted polarity — it reads backwards. One morning the fan is commanded ON and genuinely fails to start: the starter never pulls in and the fan never turns. What does the command-versus-status comparison see when the proof window expires?',
        choices: [
            { id: 'a', text: 'A fail-to-start — a start that never happened leaves the status where it was, and an unchanged status always trips the alarm.' },
            { id: 'b', text: 'Command ON, status ON — proof satisfied, no fail-to-start alarm: the backwards point reports the stopped fan as running.', correct: true },
            { id: 'c', text: 'No verdict at all — an inverted point is stuck, so the controller stops comparing it with the command until it is repaired.' },
            { id: 'd', text: 'Chatter — the backwards point flips between ON and OFF while the logic waits, so the alarm fires and clears over and over.' }
        ],
        explain: 'An inverted point doesn\'t only cry wolf on healthy starts — it reads <strong>every</strong> state backwards, so it also blesses every real failure. The stopped fan\'s status device sits at rest, the backwards point reports rest as ON, and the comparison sees exactly the confirmation it was waiting for: proven, no fail-to-start. Nothing about the fan changed, so nothing flips, and the controller has no way to know the value is backwards — it compares exactly as configured and finds no disagreement. That is why a status point is proven against the real contact before anyone trusts the logic built on it.',
        learnMore: { href: '/education/status-and-proof.html#sap-proof', label: 'Status & Proof — proof logic' },
        tags: ['signals', 'status-and-proof', 'proof-logic', 'polarity']
    },

    // ── Binary fault signatures ───────────────────────────
    {
        type: 'tf',
        id: 'inverted-polarity-easy-to-spot',
        prompt: 'A status point with inverted NO/NC polarity is not frozen: it changes state at every real start and stop, and shows the opposite of the truth each time.',
        answer: true,
        explain: 'True. An inverted point isn\'t frozen — it <strong>tracks perfectly, backwards</strong>: every real transition shows up on the graphic, just as the opposite state. It still isn\'t easy to spot from the value, because most equipment holds one state for hours, so the point sits at a plausible-looking (wrong) value — perpetual ON on a unit that\'s off, perpetual OFF on one that runs around the clock. The tell is the alarm pattern at the transitions: fail-to-start on every start of a fan you can hear running, running-unexpectedly the moment it legitimately stops. A genuinely dead point never changes; an inverted one changes at every transition, to the wrong state.',
        learnMore: { href: '/education/status-and-proof.html#sap-signatures', label: 'Status & Proof — binary fault signatures' },
        tags: ['signals', 'status-and-proof', 'fault-signatures', 'polarity']
    },
    {
        type: 'mcq',
        id: 'chattering-dp-status',
        prompt: 'An AHU\'s fan status comes from a DP switch. The point flips ON/OFF several times a minute — worst in the afternoon when the VAV boxes throttle back and the fan slows, gone when the fan runs full out. Most likely cause?',
        choices: [
            { id: 'a', text: 'The trip sits right at the fan\'s low-load operating pressure, so normal swings walk the DP back and forth across it.', correct: true },
            { id: 'b', text: 'A loose termination on the BI — fan vibration is bouncing the wire, making and breaking the contact.' },
            { id: 'c', text: 'The point\'s polarity is inverted, so the status reads backwards each time the fan\'s state changes.' },
            { id: 'd', text: 'The controller\'s BI is scanning too fast, catching every flicker, and needs a slower scan rate.' }
        ],
        explain: 'Chatter has two usual families, and the pattern separates them. Chatter that tracks the <em>system</em> — worse at low load, gone at full speed — points at a marginal setpoint: as the fan slows, its pressure rise falls toward the trip, and the switch is asked to make its call exactly where the system actually lives. Chatter that tracks the <em>machine</em> — a loose lug, a contact bouncing with vibration — doesn\'t care what the VAV boxes are doing. Inverted polarity tracks state changes (backwards) rather than flipping rapidly, and the scan rate isn\'t generating transitions, just reporting them. The fix is margin: put the trip well below the worst-case honest operating point and let the switch\'s built-in <em>differential</em> do its job — its trip-to-reset spread, not the pressure difference it measures.',
        learnMore: { href: '/education/status-and-proof.html#sap-signatures', label: 'Status & Proof — binary fault signatures' },
        tags: ['signals', 'status-and-proof', 'fault-signatures', 'chatter']
    },
    {
        type: 'numeric',
        id: 'unloaded-motor-draw',
        prompt: 'A fan motor\'s nameplate full-load current is 10 A; running loaded it draws 8 A. The belt snaps and the motor spins freely — unloaded, an induction motor draws roughly 30% of nameplate. About how many amps is the motor drawing now?',
        answer: 3,
        tolerance: 0.5,
        unit: 'A',
        explain: 'A motor that loses its load does not stop drawing current — most of an unloaded induction motor\'s draw is magnetizing current, roughly a quarter to a third of nameplate, so a 10 A nameplate leaves about <strong>3 A</strong> humming through a motor doing no useful work. That number is why current-switch trip points matter: a trip set below 3 A still "proves" this dead fan ON forever, and a trip at or above the 8 A running draw never proves (or chatters) on a healthy one. The trip belongs in the window between the unloaded draw (~3 A) and the running draw (8 A) — above the lie, below the truth.',
        learnMore: { href: '/education/status-and-proof.html#sap-signatures', label: 'Status & Proof — binary fault signatures' },
        tags: ['signals', 'status-and-proof', 'current-switch', 'broken-belt']
    },
    {
        type: 'numeric',
        id: 'current-switch-trip-floor',
        prompt: 'A belt-driven fan motor has a nameplate full-load current of 15 A and runs loaded at 13 A. Nobody has measured its unloaded draw — all you have is the rule of thumb that an unloaded fan motor draws a quarter to a third of nameplate. To be sure a snapped belt opens the current switch wherever this motor falls in that band, the trip must sit above how many amps?',
        answer: 5,
        tolerance: 0.2,
        unit: 'A',
        explain: 'A third of 15 A is <strong>5 A</strong> — the top of the band; a quarter would be 3.75 A. A motor that loses its load drops to its unloaded draw, and a trip below that draw "proves" the broken belt forever, so a trip set off the low end of the band (or its middle) still fails on a motor that happens to sit near the top. The ceiling is the 13 A running draw: going by the rule of thumb (it describes what fan motors commonly draw, not this one), a trip above 5 A and below 13 A sits inside the window that is the whole reason to buy a current switch instead of settling for an aux contact.',
        learnMore: { href: '/education/status-and-proof.html#sap-signatures', label: 'Status & Proof — binary fault signatures' },
        tags: ['signals', 'status-and-proof', 'current-switch', 'broken-belt']
    },
    {
        type: 'gotcha',
        id: 'inverted-polarity-config',
        prompt: 'A brand-new fan status point alarms on every single start — while the fan audibly runs — and flags "running unexpectedly" the moment the fan stops. The point config reads:',
        snippet: '<pre class="quiz-snippet">BI3   SF-STATUS\ndevice:  current switch — contact\n         closes on motor run (NO)\nconfig:  polarity = INVERTED\nwindow:  proof delay 30 s</pre>',
        choices: [
            { id: 'a', text: 'The polarity flag is inverting an already-correct contact — a close-on-run NO device needs no inversion.', correct: true },
            { id: 'b', text: 'The proof delay is too short, so the fan is still coming up to speed when the logic checks.' },
            { id: 'c', text: 'The current switch trip is set below the motor\'s unloaded draw, so the point misreads every start and stop.' },
            { id: 'd', text: 'The BI needs an externally powered (wet) contact instead of a dry one to read this switch.' }
        ],
        explain: 'The polarity setting exists for devices that open on run (or NC safety contacts) — it flips what open and closed <em>mean</em>. This current switch already closes on run, so INVERTED turns every honest closure into "OFF" and every honest opening into "ON": fail-to-start on each start, running-unexpectedly on each stop. Alarming on <strong>both transitions</strong> is the inverted-polarity signature. A too-short window nuisances only on starts; a low trip point fails to alarm (it proves a broken belt — it doesn\'t cry wolf); and the point demonstrably changes state, so the landing isn\'t the problem. Flip the polarity to NORMAL and the point tells the truth.',
        learnMore: { href: '/education/status-and-proof.html#sap-signatures', label: 'Status & Proof — binary fault signatures' },
        tags: ['signals', 'status-and-proof', 'fault-signatures', 'polarity']
    }
];
