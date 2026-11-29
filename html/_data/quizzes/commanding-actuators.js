// Question bank for the Commanding Actuators quiz, exposed to Nunjucks
// as `quizzes['commanding-actuators']`. Lives in _data/ so two consumers
// read one source: the page's inline JS (mounts the engine in the
// browser) and the FAQPage JSON-LD emitter in head.njk.
//
// Schema lives in html/scripts/quiz-engine.js's header. `id`s are
// kebab-case and stable across edits — they namespace the
// cf_quiz_commanding-actuators_* localStorage keys. Pairs with the
// Commanding Actuators lesson; learnMore hrefs deep-link its <h2>
// anchors. Sequential order is the lesson walk: command spans →
// direction & fail posture → feedback & floating, gotcha capstone.
//
// Deliberate scope split: the controller-wiring bank owns the
// LANDING side of the same devices — the 3-wire power/signal/common
// trap (`ao-signal-not-power`) and how a floating actuator is wired
// (`floating-actuator-triacs`). This bank stays on BEHAVIOR — what
// the actuator does with a landed, powered signal: span math,
// direction, fail posture, feedback disagreement, floating drift and
// re-sync. Don't drift questions across that line when editing
// either bank.
//
// The bank is deliberately larger than the page's defaultCount (10):
// the engine samples an overflowing bank, so each run draws a
// different subset, and 'sequential' keeps the bank's own order inside
// it (buildQueue() in quiz-engine.js). Coverage tracks the lesson's
// sections — the command spans (span math both ways, the live zero,
// the floor-wide offset, the crossed-span capstone), direction at the
// actuator (the collision with loop action, reverse-acting span math),
// fail posture (the normally-open hot-water valve, the spring as
// hardware rather than software, the non-spring actuator that stops
// where it was), feedback in both directions (agreement that proves
// only the actuator turned, the disagreement fork), the floating
// actuator (its run-time position estimate and the morning re-sync),
// and the lesson's closing boundary that stroke is not flow. That
// closing paragraph has no anchor of its own, so its question
// deep-links the parent section, #feedback-and-floating.
//
// Two questions sit out of lesson order on purpose, so an earlier
// explain never hands a later question its answer in a sequential run:
// the non-spring gotcha follows the hot-water-valve and software
// questions (its explain settles both), and the feedback-agreement
// question comes BEFORE the disagreement fork, whose explain names the
// slipped linkage.

module.exports = [
    // ── Command spans ─────────────────────────────────────
    {
        type: 'numeric',
        id: 'span-math-five-volts',
        prompt: 'A controller AO scaled 0-100% → 0-10 V puts out 5.0 V. The damper actuator on the other end is configured for a 2-10 V input, direct acting. What stroke does the actuator drive to, in percent?',
        answer: 37.5,
        tolerance: 0.5,
        unit: '%',
        explain: 'The actuator only knows <em>its own</em> span: stroke = (5.0 − 2) ÷ (10 − 2) = <strong>37.5%</strong>. The controller\'s 50% never arrives — the 2 V offset at the bottom of the actuator\'s range eats an eighth of the signal, and no amount of clean wiring fixes arithmetic. This is THE span-mismatch number: the graphics say 50, the damper sits at 37.5, and both devices are working perfectly. You can replicate it in the Signal Scaling tool — signal type 2–10 V, signal value 5, engineering range 0 to 100.',
        learnMore: { href: '/education/commanding-actuators.html#command-spans', label: 'Commanding Actuators — the command spans' },
        tags: ['signals', 'commanding-actuators', 'spans']
    },
    {
        type: 'numeric',
        id: 'span-math-fifty-percent',
        prompt: 'Same actuator — 2-10 V input, direct acting. What voltage does the AO have to put on the wire to land the actuator at exactly 50% stroke, in volts?',
        answer: 6,
        tolerance: 0.1,
        unit: 'V',
        explain: 'Run the span forward: signal = 2 + 0.5 × (10 − 2) = <strong>6.0 V</strong>. On an AO scaled 0–10 V that\'s a <em>60%</em> command — the offset never cancels; it just moves to whichever side you solve from. This is the same reverse calculation the Signal Scaling tool\'s Eng. Units → Signal tab does, and the reason a mismatched pair tracks all day while every number on the graphics sits shifted.',
        learnMore: { href: '/education/commanding-actuators.html#command-spans', label: 'Commanding Actuators — the command spans' },
        tags: ['signals', 'commanding-actuators', 'spans']
    },
    {
        type: 'mcq',
        id: 'why-2-10-exists',
        prompt: 'Why would a spec call for 2-10 V actuator inputs instead of plain 0-10 V?',
        choices: [
            { id: 'a', text: 'Live zero — a dead wire (0 V) is distinguishable from an honest fully-closed command, and 4-20 mA across 500 Ω gives exactly 2-10 V.', correct: true },
            { id: 'b', text: 'Lower current — a 2-10 V input draws less than a 0-10 V one, so the signal can share smaller-gauge wire over longer runs.' },
            { id: 'c', text: 'Spring winding — a spring-return actuator needs the constant 2 V floor to keep its spring wound between commands.' },
            { id: 'd', text: 'Finer resolution — the narrower span positions the actuator more precisely than 0-10 V across the same stroke.' }
        ],
        explain: 'Both reasons live at the bottom of the span. A <strong>live zero</strong> means "no signal" and "command 0%" are different voltages, so a broken conductor announces itself instead of quietly closing the damper. And 4 mA × 500 Ω = 2 V, 20 mA × 500 Ω = 10 V — the 2–10 V span is what a 4–20 mA loop looks like across a 500 Ω resistor, which is why so many actuators list both on one input. The distractors invert reality: a voltage signal\'s current draw doesn\'t meaningfully change with the span, springs are wound by the motor (not the signal), and a <em>narrower</em> span spread over the same stroke gives slightly coarser volts-per-percent, not finer.',
        learnMore: { href: '/education/commanding-actuators.html#command-spans', label: 'Commanding Actuators — the command spans' },
        tags: ['signals', 'commanding-actuators', 'spans']
    },
    {
        type: 'mcq',
        id: 'whole-floor-sits-low',
        prompt: 'Every reheat valve on the floor tracks its command — moves when the command moves — but each one sits visibly below where the graphics say, all day. Near-closed commands do nothing at all, then the loops hunt. Most likely cause?',
        choices: [
            { id: 'a', text: 'A span mismatch — AOs scaled 0-10 V driving actuators configured (or factory-defaulted) to 2-10 V.', correct: true },
            { id: 'b', text: 'Undersized actuators — every motor stalls against its valve spring before the valve reaches full stroke.' },
            { id: 'c', text: 'PID gains too hot on every loop — the hunting gives it away, so retune each one with more proportional band.' },
            { id: 'd', text: 'Excess supply water pressure — it forces every valve partly closed against its motor, so each one sits low.' }
        ],
        explain: 'Read the pattern, not the point: <em>one</em> device sitting low is a hardware suspect; a <em>whole floor</em> sitting low the same way is a configuration. A 0–10 V command into a 2–10 V input lands every position at (V − 2)/8 — offset low everywhere — and every command under 2 V says the same thing: nothing. The loop pushes into that silence, the integral winds, and when the signal finally crosses 2 V the valve jumps — hunting near the end of travel, exactly where mismatched spans always hunt. Stalled motors and pressure problems don\'t produce a clean, consistent offset, and retuning loops to compensate for arithmetic just buries the real fault. Check the actuator\'s span DIP against the AO scaling first.',
        learnMore: { href: '/education/commanding-actuators.html#command-spans', label: 'Commanding Actuators — the command spans' },
        tags: ['signals', 'commanding-actuators', 'spans', 'diagnosis']
    },

    // ── Direction & fail posture ──────────────────────────
    {
        type: 'mcq',
        id: 'actuator-direction-vs-loop-action',
        prompt: 'A damper actuator has a direct/reverse (CW/CCW) switch on its body. Your PID loop configuration also has a direct/reverse-acting setting. Same setting in two places?',
        choices: [
            { id: 'a', text: 'No — the actuator switch maps signal to stroke; loop action is which way the output moves as the measurement rises.', correct: true },
            { id: 'b', text: 'Yes — they\'re the same inversion set in two places, so flip whichever one is easier to reach.' },
            { id: 'c', text: 'The loop setting is transmitted down the 0-10 V wire, so the actuator switch is ignored when a controller is attached.' },
            { id: 'd', text: 'The actuator switch only matters on floating actuators, where it swaps the open and close windings.' }
        ],
        explain: 'An analog wire carries a <em>level</em>, not a meaning — nothing about the loop\'s configuration travels down it. The actuator\'s switch answers "which end of my stroke is 10 V?"; the loop\'s action answers "when the temperature rises, should my output rise or fall?" — that one is PID Basics\' ground. Flipping either inverts motion, and flipping <em>both</em> cancels out: the loop appears to control correctly while every position readout is backwards. That\'s why "flip whichever is easier" is the trap answer — fix the mapping at the layer that\'s actually wrong, or the graphics lie forever after.',
        learnMore: { href: '/education/commanding-actuators.html#direction-and-fail', label: 'Commanding Actuators — direction and fail posture' },
        tags: ['signals', 'commanding-actuators', 'direction']
    },
    {
        type: 'numeric',
        id: 'reverse-acting-four-volts',
        prompt: 'A modulating valve actuator is configured for a 2-10 V input, <strong>reverse acting</strong>. The AO puts 4.0 V on the wire. What stroke does the actuator drive to, in percent?',
        answer: 75,
        tolerance: 0.5,
        unit: '%',
        explain: 'Two translations, applied in turn. The span first: 4.0 V sits (4.0 − 2) ÷ (10 − 2) = 25% of the way up a 2–10 V span. Then the direction: a reverse-acting actuator runs that same span backwards — full signal, zero stroke — so 2 V is 100% and 10 V is 0%, and a quarter of the way up the span is 100 − 25 = <strong>75%</strong> stroke. An answer of 25% applied the span and forgot the direction; 60% (a straight 0–10 V reading, reversed) forgot the 2 V offset.',
        learnMore: { href: '/education/commanding-actuators.html#direction-and-fail', label: 'Commanding Actuators — direction and fail posture' },
        tags: ['signals', 'commanding-actuators', 'spans', 'direction']
    },
    {
        type: 'mcq',
        id: 'no-hot-water-valve-power-loss',
        prompt: 'An AHU\'s hot-water heating valve is specified as normally open (NO), spring return. The building loses power on a January night. What does the valve do — and why was it specified that way?',
        choices: [
            { id: 'a', text: 'The spring drives it fully open, flooding the coil with hot water so freezing air in the cabinet can\'t burst the tubes.', correct: true },
            { id: 'b', text: 'The spring drives it closed — with no occupants calling for heat, the design conserves boiler water during an outage.' },
            { id: 'c', text: 'It holds its last position — "normally open" names where the valve usually operates during the day, not a fail position.' },
            { id: 'd', text: 'Nothing until the controller commands it — even a spring-return valve waits for the BMS to restart and send a position.' }
        ],
        explain: '<em>Normally</em> means the position with <strong>no power and no signal</strong> — the spring position — not "the usual position." With power gone the controller is gone too, which is exactly why the answer has to be mechanical: the spring opens the valve, the coil fills with hot water, and the freezing outdoor air that\'s left in the cabinet has nothing it can burst. The outdoor-air damper makes the mirror-image choice — spring <em>closed</em>, stop feeding cold air in. The cost of an NO heating valve is a possibly overheated space during the outage; the cost of the alternative is a burst coil and a flooded mechanical room. Fail posture is a design decision made for the worst five minutes of the year.',
        learnMore: { href: '/education/commanding-actuators.html#direction-and-fail', label: 'Commanding Actuators — direction and fail posture' },
        tags: ['signals', 'commanding-actuators', 'fail-posture']
    },
    {
        type: 'tf',
        id: 'fail-position-set-in-software',
        prompt: 'The fail position of a spring-return actuator is a software setting — change the controller\'s program and you change where the damper lands on power loss.',
        answer: false,
        explain: 'It\'s mechanical. The spring winds one way as the motor strokes, and it unwinds to its end of travel precisely when the electronics — controller, program, and all — are gone. That\'s the entire point: the fail posture is the one behavior that must survive the death of the software, so it can\'t live there. It\'s chosen when the hardware is selected and mounted (and for a valve, by which port the spring closes against). The nearest true version of the claim: some electronic-fail-safe actuators — capacitor-backed, no spring — do have a <em>configurable</em> fail position, but that\'s set on the actuator itself, still not in the controller\'s program.',
        learnMore: { href: '/education/commanding-actuators.html#direction-and-fail', label: 'Commanding Actuators — direction and fail posture' },
        tags: ['signals', 'commanding-actuators', 'fail-posture']
    },
    {
        type: 'gotcha',
        id: 'non-spring-stays-put',
        prompt: 'January, mid-afternoon, and the building has lost power. Walking the mechanical room with a flashlight, the tech finds the air handler\'s outdoor-air damper standing part open — right where it was before the outage — and wants to replace the actuator: "the spring failed." The actuator schedule reads:',
        snippet: '<pre class="quiz-snippet">AHU-1 ACTUATORS\nTAG    SERVICE     TYPE\nOAD-1  OA damper   non-spring\nHWV-1  HW valve    spring, NO\nDURING THE OUTAGE\nOAD-1  part open, unmoved\nHWV-1  full open</pre>',
        choices: [
            { id: 'a', text: 'The actuator has failed — every healthy damper actuator drives itself to a safe end the moment its power drops, and this one never moved at all.' },
            { id: 'b', text: 'The controller lost its program in the outage; once the program is reloaded, the damper\'s power-loss position will start working again.' },
            { id: 'c', text: 'Nothing failed — a non-spring actuator stops where power left it. Closing on power loss takes a fail-closed actuator (spring or capacitor).', correct: true },
            { id: 'd', text: 'Its direction switch is set to reverse acting, and that also reverses where the actuator goes when power drops.' }
        ],
        explain: 'Read the schedule before blaming the spring: OAD-1 <em>has</em> no spring. A non-spring (fail-in-place) actuator just stops wherever it was when the power went — part open going in, part open now — while HWV-1, a spring-return normally-open valve, did exactly what its spring is for and drove full open. Where a device lands on power loss is decided when the hardware is picked, and it happens precisely when the software is gone, so a program reload can\'t reach it — and neither can the direction switch, which maps signal to stroke, and with the power out there is no signal to map. If this damper has to close when control disappears — the posture the freeze-protection convention gives an outdoor-air damper — the remedy is a fail-closed actuator — spring-return, or the capacitor-backed electronic fail-safe kind: a selection, not a repair.',
        learnMore: { href: '/education/commanding-actuators.html#direction-and-fail', label: 'Commanding Actuators — direction and fail posture' },
        tags: ['signals', 'commanding-actuators', 'fail-posture', 'gotcha']
    },

    // ── Feedback & floating ───────────────────────────────
    {
        type: 'mcq',
        id: 'feedback-agrees-nothing-moves',
        prompt: 'A modulating heating-valve actuator was commanded to 100% an hour ago, and its position-feedback AI has read 100% ever since. The discharge air temperature hasn\'t moved. What should that agreement make you suspect?',
        choices: [
            { id: 'a', text: 'Nothing at the valve — command and feedback agreeing proves the stem moved, so skip the valve and go after the hot-water plant.' },
            { id: 'b', text: 'A slipped linkage or a loose hub — the feedback proves the actuator turned, but the valve shaft may not have.', correct: true },
            { id: 'c', text: 'Transit — actuators are slow on purpose, so give it one more full stroke time before trusting any reading.' },
            { id: 'd', text: 'A motor stalled at its torque limit against a seized valve stem, short of where it was sent.' }
        ],
        explain: 'Feedback reports what the <em>actuator</em> did, so agreement proves only that the actuator turned. A slipped linkage or a loose hub lets it sweep its whole stroke while the valve shaft stays put — the lesson\'s inverse tell: command and feedback agreeing beautifully while the temperature never moves. A motor stalled against a seized stem would leave the feedback short of the command, not matching it, and feedback that has read 100% for an hour finished its trip long ago, so this isn\'t transit. Calling the valve proven skips the one link the feedback can\'t see — the coupling between actuator and shaft.',
        learnMore: { href: '/education/commanding-actuators.html#feedback-and-floating', label: 'Commanding Actuators — position feedback' },
        tags: ['signals', 'commanding-actuators', 'feedback', 'diagnosis']
    },
    {
        type: 'mcq',
        id: 'feedback-disagrees-fork',
        prompt: 'You command a damper to 50% and its position-feedback AI reads 34%. What\'s the right order of checks?',
        choices: [
            { id: 'a', text: 'Wait out a full stroke time, then check the feedback span against the AI scaling, and only then go after mechanics.', correct: true },
            { id: 'b', text: 'Condemn the actuator first — any disagreement between command and feedback means the motor is failing, so swap it.' },
            { id: 'c', text: 'Force the AO to 100% and watch — if the feedback moves at all, the actuator is fine and the 34% was a graphics glitch.' },
            { id: 'd', text: 'Ignore it — position feedback is only a reference signal, and it routinely reads 15-20 points off by design.' }
        ],
        explain: 'Work the fork in order of cheapness: <strong>time → configuration → mechanics</strong>. Actuators are slow on purpose — 90 to 150 seconds for full stroke is ordinary — so a fresh command and its feedback disagree for a while by design; if the feedback is still climbing, that\'s transit. Next, the feedback is a scaled signal like any other — a 2–10 V feedback landed on an AI scaled 0–10 V misreports a perfectly healthy actuator, the same span arithmetic as the command side running in reverse. Feedback that stops short and <em>holds</em> while the command climbs is the mechanical tell — a jammed blade, a seized stem, a motor stalled at its torque limit: something physically can\'t get there. And remember the inverse: command and feedback agreeing while the temperature never moves points at a slipped linkage — the actuator turns, the shaft doesn\'t. Healthy feedback doesn\'t read "15–20 points off"; that folklore just hides real faults.',
        learnMore: { href: '/education/commanding-actuators.html#feedback-and-floating', label: 'Commanding Actuators — position feedback' },
        tags: ['signals', 'commanding-actuators', 'feedback', 'diagnosis']
    },
    {
        type: 'numeric',
        id: 'floating-estimate-run-time',
        prompt: 'A floating (tri-state) damper actuator has a 120-second full stroke. The controller\'s estimate says the damper sits at 30% open; the controller then drives the open output for 18 seconds. What position does the controller now show, in percent?',
        answer: 45,
        tolerance: 0.5,
        unit: '%',
        explain: 'The controller integrates its own pulses against the stroke time: 18 s of a 120 s stroke is 18 ÷ 120 = 15% of travel, so the estimate steps from 30% to <strong>45%</strong> — the same arithmetic as the lesson\'s 12 seconds of a 120-second stroke buying 10%. Notice what that number is. A floating actuator carries no position input and, typically, no feedback, so the 45% on the graphics is arithmetic, not measurement: the controller knows what it drove, not where the blades went.',
        learnMore: { href: '/education/commanding-actuators.html#feedback-and-floating', label: 'Commanding Actuators — floating actuators' },
        tags: ['signals', 'commanding-actuators', 'floating']
    },
    {
        type: 'mcq',
        id: 'floating-morning-full-travel',
        prompt: 'A floating-actuator damper drives fully closed every morning at schedule start, then reopens to its normal position. The mechanic wants to replace "the failing actuator." What\'s actually happening?',
        choices: [
            { id: 'a', text: 'Re-synchronization — the run-time position estimate drifts, so the controller overdrives to a hard stop to re-zero it.', correct: true },
            { id: 'b', text: 'Spring return — the spring briefly engages at every schedule transition and drives it closed, so the spring needs replacing.' },
            { id: 'c', text: 'Triac leakage — the close output leaks enough to drive the actuator shut each morning until the outputs warm up.' },
            { id: 'd', text: 'Ventilation purge — the morning sequence requires every damper proven closed before the fan is allowed to start.' }
        ],
        explain: 'A floating actuator is command without position: two outputs inch it open and closed, and the controller\'s "position" is arithmetic — seconds driven versus stroke time. Pulses round off, power blips restart the count, manual cranks never report themselves, so assumed and actual position walk apart. The cure is built in: periodically overdrive toward one end for longer than the full stroke, land on a hard stop the controller can trust as 0%, and start the count clean. Schedule start is the classic moment. Drift is the disease, the morning full-travel drive is the medicine — and neither one is a broken actuator. (How the two triacs are landed is the wiring lesson\'s ground.)',
        learnMore: { href: '/education/commanding-actuators.html#feedback-and-floating', label: 'Commanding Actuators — floating actuators' },
        tags: ['signals', 'commanding-actuators', 'floating']
    },
    {
        type: 'tf',
        id: 'stroke-is-not-flow',
        prompt: 'A modulating valve\'s actuator answers a 50% command with exactly 50% stroke — spans matched, feedback agreeing. That guarantees the coil is now getting about half of the valve\'s full flow.',
        answer: false,
        explain: 'Stroke is position; flow is what that position buys, and the lesson is blunt that fifty percent stroke is rarely fifty percent flow. How much a given stroke passes is valve sizing and authority — how much of the branch\'s pressure drop the valve has to own — and that math lives in the Valve Cv Sizing and Valve Authority tools, deliberately outside this lesson. Matched spans and a sound linkage get you an honest <em>stroke</em>; they can\'t make stroke and flow the same number.',
        learnMore: { href: '/education/commanding-actuators.html#feedback-and-floating', label: 'Commanding Actuators — the closing boundary' },
        tags: ['signals', 'commanding-actuators', 'feedback']
    },

    // ── Gotcha capstone ───────────────────────────────────
    {
        type: 'gotcha',
        id: 'dip-span-sits-high',
        prompt: 'A space overcools all night. The graphics show the outdoor-air damper commanded to 0% — but it\'s visibly cracked open. The config sheet reads:',
        snippet: '<pre class="quiz-snippet">ACTUATOR (OA damper, direct acting)\n  DIP 1  input span   [ 0-10 V ]   &larr; factory default\n  DIP 2  direction    [ CW / direct ]\nCONTROLLER\n  AO1 scaling         2-10 V  (0-100%)\ncommand 0% &rarr; damper sits ~20% open, never closes</pre>',
        choices: [
            { id: 'a', text: 'Crossed spans — the AO\'s "0%" is 2 V, which a 0-10 V actuator reads as 20%. Flip DIP 1 to 2-10 V (or rescale the AO).', correct: true },
            { id: 'b', text: 'Reversed direction — DIP 2 is backwards, so flip the actuator to reverse acting and the damper will close at 0%.' },
            { id: 'c', text: 'Linkage out of adjustment — re-stroke the damper blades to the actuator so a 0% command lands fully closed.' },
            { id: 'd', text: 'A failed actuator — its spring is stuck partially wound and holds the blades open, so replace the actuator.' }
        ],
        explain: 'The lesson\'s worked example, mirrored. There the actuator had the offset span and everything sat <em>low</em>; here the <em>controller</em> speaks 2–10 V into an actuator listening on 0–10 V, so the lowest voltage the AO ever produces — 2 V at "0%" — reads as 20% stroke, and the damper physically cannot close from the signal side. Same arithmetic, opposite side, opposite symptom. Flipping the direction DIP doesn\'t close it at 0% either — a reverse-acting 0–10 V actuator reads that 2 V as 80% open, and only a 100% command would close it; it inverts the whole map instead of removing the offset. The linkage and the spring are innocent: a damper that holds a clean, consistent 20% at "closed" is doing exactly what its input tells it. Fix the agreement, not the hardware.',
        learnMore: { href: '/education/commanding-actuators.html#command-spans', label: 'Commanding Actuators — the command spans' },
        tags: ['signals', 'commanding-actuators', 'spans', 'gotcha']
    }
];
