// Question bank for the Timers & Delays quiz, exposed to Nunjucks as
// `quizzes['timers-and-delays']`. Lives in _data/ so two consumers
// read one source: the page's inline JS (mounts the engine in the
// browser) and the FAQPage JSON-LD emitter in head.njk (indexable
// Q&A for search).
//
// Schema lives in html/scripts/quiz-engine.js's header. `id`s are
// kebab-case and stable across edits — they namespace the
// cf_quiz_timers-and-delays_* localStorage keys. Pairs with the
// Timers & Delays lesson; learnMore hrefs deep-link its <h2>
// anchors. Timer questions teach the semantics of the site's FB
// editor (fbe-engine.js is the ground truth): TON's ET zeroes the
// instant the input drops — no credit across attempts; TOF's Q rises
// instantly and its countdown is cancelled, not paused, when the
// input returns.
//
// The bank is deliberately larger than the page's defaultCount (10):
// the engine samples an overflowing bank, so each run draws a
// different subset (buildQueue() in quiz-engine.js), kept in bank
// order on a sequential run. Coverage tracks the lesson's sections —
// TON and TOF (which edge each delays, what clears ET, and reading a
// climbing ET on a live sheet), the proof window (why a sheet needs
// time at all, sizing the window, the latch, debounce), and minimum
// run and off (the starts budget, each rule as a TON per state, the
// band the timers should rarely have to overrule, and interval time
// versus time of day — that boundary is the section's last paragraph,
// so it deep-links #min-times). The ET-reading numeric sits ahead of
// tdl-tof-instant-rise on purpose: that question's explain says ET
// counts up, which is the very thing the numeric asks.

module.exports = [
    // ── TON / TOF semantics ────────────────────────────────
    {
        type: 'mcq',
        id: 'tdl-ton-short-of-preset',
        prompt: 'A TON on-delay timer has a 10 s preset. Its input goes TRUE, holds for 8 s, then drops. What did the output do?',
        choices: [
            { id: 'a', text: 'Went TRUE at the 8 s mark, when the input dropped.' },
            { id: 'b', text: 'Stayed FALSE the whole time — 8 s never reached the preset.', correct: true },
            { id: 'c', text: 'Went TRUE the instant the input rose and dropped 10 s later.' },
            { id: 'd', text: 'Went TRUE for the final 2 s of the pulse, then dropped with the input.' }
        ],
        explain: 'A TON is the sentence "the input must stay true this long before I believe it." Eight seconds is short of the 10 s preset, so Q never fired — and the moment the input dropped, ET zeroed. As far as anything downstream knows, that 8 s pulse never happened: the TON is a minimum-duration filter that deletes every TRUE shorter than its preset.',
        learnMore: { href: '/education/timers-and-delays.html#ton-tof', label: 'Timers & Delays — TON and TOF' },
        tags: ['timers-and-delays', 'logic', 'ton']
    },
    {
        type: 'mcq',
        id: 'tdl-tof-ride-through',
        prompt: 'A fan status signal feeds a TOF off-delay timer with a 10 s preset. The status drops out for 6 s, then comes back. What did the TOF\'s output do?',
        choices: [
            { id: 'a', text: 'Dropped the instant the status did and came back with it 6 s later.' },
            { id: 'b', text: 'Dropped 10 s after the status dropped, once the countdown ran out.' },
            { id: 'c', text: 'Stayed TRUE throughout — the status came back inside the preset.', correct: true },
            { id: 'd', text: 'Dropped out and stayed dropped until a reset, like a latched trip.' }
        ],
        explain: 'A TOF holds its output TRUE for the preset after the input drops. The input came back at 6 s — inside the window — so the countdown was cancelled, not paused: ET zeroed, the output never blinked, and the next dropout gets a fresh, full-length 10 s delay. The TOF is the mirror of the TON: it deletes every FALSE shorter than its preset.',
        learnMore: { href: '/education/timers-and-delays.html#ton-tof', label: 'Timers & Delays — TON and TOF' },
        tags: ['timers-and-delays', 'logic', 'tof']
    },
    {
        type: 'numeric',
        id: 'tdl-tof-et-remaining',
        prompt: 'You\'re online with a running sheet. A TOF with a 10 s preset shows its ET at 4 s and climbing. If its input doesn\'t change, how many more seconds until the TOF\'s output drops?',
        answer: 6,
        tolerance: 0,
        unit: 's',
        explain: 'ET is <em>elapsed</em> time — it counts up from zero toward the preset, so a readout of 4 s means 4 s spent and 10 − 4 = <strong>6 s</strong> left. On a TOF, ET only climbs while the input is FALSE: the output is living on borrowed time, hanging on until ET reaches the preset. Read the 4 as time remaining and you\'d expect the drop 2 s early — and if the input comes back first, the count is cancelled and the output never drops at all.',
        learnMore: { href: '/education/timers-and-delays.html#ton-tof', label: 'Timers & Delays — TON and TOF' },
        tags: ['timers-and-delays', 'logic', 'tof']
    },
    {
        type: 'tf',
        id: 'tdl-ton-et-no-credit',
        prompt: 'If a TON\'s input drops before the preset is reached, the elapsed time holds where it was and resumes counting from there when the input comes back.',
        answer: false,
        explain: 'False — ET clears to zero the instant the input drops, and the next attempt starts the count from scratch. A standard TON keeps no credit across attempts. Timers that do accumulate across interruptions exist in some palettes — usually called retentive or accumulating timers — but that\'s a different block; don\'t assume you have one.',
        learnMore: { href: '/education/timers-and-delays.html#ton-tof', label: 'Timers & Delays — TON and TOF' },
        tags: ['timers-and-delays', 'logic', 'ton']
    },
    {
        type: 'tf',
        id: 'tdl-tof-instant-rise',
        prompt: 'A TOF\'s output goes TRUE the instant its input does — the preset delays only the turn-off.',
        answer: true,
        explain: 'True — that\'s what off-delay means. There is no delay on the way up: Q rises with the input. The preset only matters on the drop, when Q hangs on while ET counts up toward it. If the input returns before ET gets there, the countdown is cancelled and the output never blinked. A block that delays the way <em>up</em> is the TON.',
        learnMore: { href: '/education/timers-and-delays.html#ton-tof', label: 'Timers & Delays — TON and TOF' },
        tags: ['timers-and-delays', 'logic', 'tof']
    },
    {
        type: 'mcq',
        id: 'tdl-fan-purge-tof',
        prompt: 'Heating just shut off, and the sequence should keep the supply fan running another 90 s to purge heat from the exchanger. Which timer does the job?',
        choices: [
            { id: 'a', text: 'A TON on the heat call — the fan start waits out a 90 s delay.' },
            { id: 'b', text: 'A TOF on the run call — the fan keeps running 90 s after the call drops.', correct: true },
            { id: 'c', text: 'A TON on the fan status, so the proof signal lasts 90 s longer.' },
            { id: 'd', text: 'An SR latch set by the heat call, holding the fan on until a reset.' }
        ],
        explain: 'Say the sentence and the block picks itself: "keep saying run for 90 s after the call drops" — that\'s the TOF\'s sentence exactly. The fan starts with the call (no delay up) and outlives it by the preset, carrying the exchanger\'s residual heat away instead of letting it soak. A TON would do the opposite — delay the start and drop the fan the instant heating stopped, exactly when the purge is needed.',
        learnMore: { href: '/education/timers-and-delays.html#ton-tof', label: 'Timers & Delays — TON and TOF' },
        tags: ['timers-and-delays', 'logic', 'tof']
    },

    // ── The proof window ───────────────────────────────────
    {
        type: 'mcq',
        id: 'tdl-no-timer-healthy-start',
        prompt: 'A fail-to-start alarm is wired straight from <code>command AND NOT proof</code> to the alarm output, with no timer anywhere. What will it do on a fan that is perfectly healthy?',
        choices: [
            { id: 'a', text: 'Stay quiet, since a healthy fan proves on the very first scan.' },
            { id: 'b', text: 'Alarm on every start, in the seconds before airflow proves.', correct: true },
            { id: 'c', text: 'Stay quiet, since the AND waits for its inputs to settle first.' },
            { id: 'd', text: 'Alarm on every stop, while the fan coasts down still proven.' }
        ],
        explain: 'The controller and the machinery live at different speeds: the sheet re-evaluates several times a second — the AND waits for nothing; waiting is a timer\'s job — while a fan typically takes ten or fifteen seconds to spool up and close its proof switch. So for the first seconds of every healthy start, "commanded but not proved" is honestly true, and logic that alarms on it directly cries wolf on every start it supervises. On a stop the command leg is FALSE, so the AND stays FALSE however long the fan coasts. The fix is a window of patience, and that window is a TON.',
        learnMore: { href: '/education/timers-and-delays.html#proof', label: 'Timers & Delays — The proof window' },
        tags: ['timers-and-delays', 'logic', 'proof']
    },
    {
        type: 'mcq',
        id: 'tdl-proof-window-too-short',
        prompt: 'A fail-to-start alarm pages on nearly every start of a big return fan — which always proves within about 20 s. The proof TON\'s preset is 10 s. What\'s the right fix?',
        choices: [
            { id: 'a', text: 'Lengthen the preset past the slowest honest start — about 25 s.', correct: true },
            { id: 'b', text: 'Remove the TON so the alarm reports the instant proof is missing.' },
            { id: 'c', text: 'Set the preset to 5 minutes so it can never nuisance-trip again.' },
            { id: 'd', text: 'Add a NOT to invert the proof signal feeding the alarm logic.' }
        ],
        explain: 'The window is shorter than an honest start, so the alarm cries wolf on every one — and alarms that cry wolf get ignored or disabled. But the 5-minute "fix" just trades nuisance for a blind spot: a start that genuinely failed runs unreported for the whole preset, and everything interlocked on "proven" inherits the blind spot. The rule: as long as the slowest honest start plus a little margin, and no longer.',
        learnMore: { href: '/education/timers-and-delays.html#proof', label: 'Timers & Delays — The proof window' },
        tags: ['timers-and-delays', 'logic', 'proof']
    },
    {
        type: 'mcq',
        id: 'tdl-proof-latch-role',
        prompt: 'In the proof-of-flow alarm sheet (command BI + proof BI → NOT → AND → TON 15 s → SR latch → alarm BO), the TON\'s output already goes TRUE on a confirmed failure. What does the SR latch add?',
        choices: [
            { id: 'a', text: 'It delays the alarm a further 15 s, so a second check confirms it.' },
            { id: 'b', text: 'It holds the alarm once the failure clears, until someone resets it.', correct: true },
            { id: 'c', text: 'It prevents the timer from running when set and reset are both TRUE.' },
            { id: 'd', text: 'It debounces the proof contact so a chattering switch can\'t trip it.' }
        ],
        explain: 'The timer detects; the latch remembers. The TON\'s Q is only TRUE while the failure condition stands — the moment an operator kills the fan command, the AND drops and the TON releases. Without the latch, that natural response would erase the alarm, evidence and all. Latched, the trip stands until a deliberate reset — a person acknowledging — no matter what the inputs do in the meantime.',
        learnMore: { href: '/education/timers-and-delays.html#proof', label: 'Timers & Delays — The proof window' },
        tags: ['timers-and-delays', 'logic', 'proof', 'latch']
    },
    {
        type: 'mcq',
        id: 'tdl-debounce-chatter',
        prompt: 'A DP status point flutters on and off at marginal airflow, spamming alarms. You want the status believed only after it has held made for 3 s. Which block goes between the raw point and the logic?',
        choices: [
            { id: 'a', text: 'A 3 s TON — the status must hold TRUE for the full preset to pass.', correct: true },
            { id: 'b', text: 'A 3 s TOF — hold the status TRUE for 3 s after each flicker.' },
            { id: 'c', text: 'A NOT — invert the fluttering signal before it reaches the logic.' },
            { id: 'd', text: 'A comparator with a wider deadband between its on and off thresholds.' }
        ],
        explain: 'The sentence is "hold made for 3 s before I believe it" — a TON. The flutter never survives the filter, because no single TRUE lasts the preset. A short TOF is the mirror trick — riding <em>through</em> brief dropouts of a signal you already believe. And remember the timer treats the symptom: if the switch flutters because its setpoint has no margin against the operating pressure, the honest fix is the setpoint, not a longer filter.',
        learnMore: { href: '/education/timers-and-delays.html#proof', label: 'Timers & Delays — The proof window' },
        tags: ['timers-and-delays', 'logic', 'debounce']
    },
    {
        type: 'gotcha',
        id: 'tdl-tof-where-ton-needed',
        prompt: 'The sequence narrative says: "alarm only if the filter DP switch stays made for 30 s." A tech wired it as below — and now the alarm fires the <em>instant</em> the switch closes, then lingers for 30 s after it opens. What\'s wrong?',
        snippet: '<pre class="quiz-snippet">FILTER-DP (BI) ──► TOF (PT 30 s) ──► ALARM (BO)\n\nswitch closes → alarm ON immediately\nswitch opens  → alarm holds another 30 s</pre>',
        choices: [
            { id: 'a', text: 'The preset is too long — 30 s should be 3 s so the alarm clears sooner.' },
            { id: 'b', text: 'Wrong block — a TOF delays only the drop; "stays made" calls for a TON.', correct: true },
            { id: 'c', text: 'The switch polarity is backwards — it needs a NOT in front of the TOF.' },
            { id: 'd', text: 'The TOF needs an SR latch after it to hold the alarm until reset.' }
        ],
        explain: 'The symptom is the block\'s signature read back to you: instant rise, delayed fall — that\'s an off-delay doing exactly what it does. The narrative wanted the mirror image: ignore the switch until it has held made for 30 s, which is an on-delay. Same preset, same wiring, opposite sentence. When a timer misbehaves, check which edge the delay is on before touching anything else.',
        learnMore: { href: '/education/timers-and-delays.html#proof', label: 'Timers & Delays — The proof window' },
        tags: ['timers-and-delays', 'logic', 'gotcha']
    },

    // ── Minimum run / minimum off ──────────────────────────
    {
        type: 'numeric',
        id: 'tdl-min-starts-spacing',
        prompt: 'A compressor\'s nameplate allows a maximum of 6 starts per hour. If anti-short-cycle timing spaces the starts evenly, what is the minimum time between one start and the next, in minutes?',
        answer: 10,
        tolerance: 0,
        unit: 'min',
        explain: '60 minutes ÷ 6 starts = <strong>10 minutes</strong> between starts. That whole gap is what the minimum-run and minimum-off timers enforce together: however eagerly the deadband decision flips, the equipment cycles no faster than one start per 10 minutes. Starts are the expensive part — inrush heat in the windings, oil pumped out on short runs, pressures that need the off-time to equalize — which is why the number comes from the manufacturer, not from taste.',
        learnMore: { href: '/education/timers-and-delays.html#min-times', label: 'Timers & Delays — Minimum run, minimum off' },
        tags: ['timers-and-delays', 'logic', 'short-cycle']
    },
    {
        type: 'mcq',
        id: 'tdl-min-times-ton-per-state',
        prompt: 'Production palettes usually bake minimum run and minimum off into the equipment-enable block as parameters. When you meet that logic built out in the open on a sheet instead, what does each rule read as?',
        choices: [
            { id: 'a', text: 'A TON per state, timing how long that state has stood and gating its exit.', correct: true },
            { id: 'b', text: 'A TOF on the call, holding the output on for the preset after each drop.' },
            { id: 'c', text: 'A TON on the call, so every start waits out the preset before it runs.' },
            { id: 'd', text: 'An SR latch set by each start, holding on until someone resets it.' }
        ],
        explain: 'Each rule says "this state must stand at least this long" — an on-delay measuring the current state\'s age and gating the exit: minimum run refuses a stop until the run has lasted the minimum, minimum off makes a start request wait out the off-time. A TON on the call delays every start, even after the compressor has sat off for hours, yet drops it the instant the call does; a TOF on the call stretches every run, long ones included, yet restarts the instant the call returns. And a latch held for a hand reset lets go only for a person, where a minimum time lets go by itself once it has been served.',
        learnMore: { href: '/education/timers-and-delays.html#min-times', label: 'Timers & Delays — Minimum run, minimum off' },
        tags: ['timers-and-delays', 'logic', 'short-cycle', 'ton']
    },
    {
        type: 'gotcha',
        id: 'tdl-min-run-fix-the-band',
        prompt: 'Occupants say the thermostat is being ignored: during cooling, the space sails past the stop threshold while the compressor keeps running. The minimum run is set straight from the compressor\'s documentation, and the live sheet reads as below. What\'s the right fix?',
        snippet: '<pre class="quiz-snippet">BAND ─► MIN-RUN ─► COMP\n\nband:     STOP\nmin-run:  not yet\nCOMP:     still ON\nspace:    past threshold</pre>',
        choices: [
            { id: 'a', text: 'Shorten the minimum run, so the band\'s stop is honored sooner.' },
            { id: 'b', text: 'Widen the band, so it asks for cycles slower than the minimums.', correct: true },
            { id: 'c', text: 'Lengthen the minimum off, so the next start waits a while longer.' },
            { id: 'd', text: 'Remove the min-run timer, so the band alone paces the compressor.' }
        ],
        explain: 'The timing did its job; the decision was wrong. The band — the two thresholds with memory between them that make the on/off decision — decides what the sequence wants, and the timers decide when it\'s allowed; sized together, the timers almost never intervene, because the band alone asks for cycles slower than the minimums. Shortening or removing the minimum run trades the complaint for short-cycling (the minimums come from the equipment\'s documentation, not from taste), and a longer minimum off does nothing for the run that is overshooting. Fix the band: an anti-short-cycle timer is the last line of defense, not a license to draw thresholds carelessly.',
        learnMore: { href: '/education/timers-and-delays.html#min-times', label: 'Timers & Delays — Minimum run, minimum off' },
        tags: ['timers-and-delays', 'logic', 'short-cycle', 'gotcha']
    },
    {
        type: 'tf',
        id: 'tdl-interval-not-calendar',
        prompt: 'An occupancy schedule that puts the building into unoccupied mode at the same time every evening is, on the sheet, just a TON with a very long preset.',
        answer: false,
        explain: 'False. A TON or TOF measures <em>interval</em> time — "how long since" its input changed — and never knows what time it is. Occupancy schedules and optimal start are time-of-<em>day</em> control: calendar time, a different mechanism entirely. No preset, however long, turns "how long since" into "what time is it."',
        learnMore: { href: '/education/timers-and-delays.html#min-times', label: 'Timers & Delays — Minimum run, minimum off' },
        tags: ['timers-and-delays', 'logic']
    }
];
