// Question bank for the Duct Static Control quiz, exposed to Nunjucks
// as `quizzes['duct-static-control']`. Lives in _data/ so two
// consumers read one source: the page's inline JS (mounts the engine
// in the browser) and the FAQPage JSON-LD emitter in head.njk.
//
// Schema lives in html/scripts/quiz-engine.js's header. `id`s are
// kebab-case and stable across edits — they namespace the
// cf_quiz_duct-static-control_* localStorage keys. Pairs with the
// Duct Static Control lesson; learnMore hrefs deep-link its <h2>
// anchors. Sequential order is the lesson walk: the signal → the
// loop → reset → static-is-not-flow → safeties → the chapter close.
//
// Quiz prose is painted post-load (the units walker doesn't reach
// it), so unit values carry static metric parentheticals per the
// metric-rounding policy — except the transducer's volts-to-inches
// frame and fan Hz, which stay in their IP field frames (the same
// US-native posture the airflow tool takes with K and VP).
//
// The bank is deliberately larger than the page's defaultCount (10):
// the engine samples an overflowing bank, so each run draws a
// different subset (buildQueue() in quiz-engine.js). Coverage tracks
// the lesson's sections — why the fan holds static and which way the
// sign runs, the loop itself (where the sensor sits, how fast the
// loop is and why it is tuned gently, and the pressure profile it
// pivots around the sensor), reset and the cube-law money it goes
// after, static-is-not-flow with its masked restriction and the old
// fix, the safeties (the cutout, a sensing tube stuck reading high,
// a duct breach the loop reads as demand), and the who-decides-what
// synthesis. The sensing-tube and breach questions both anchor
// #safeties, the subhead that hosts those paragraphs.

module.exports = [
    // ── The signal ─────────────────────────────────────────
    {
        type: 'mcq',
        id: 'ds-why-static',
        prompt: 'An air handler serves thirty pressure-independent VAV boxes. Why does its supply fan hold duct static pressure instead of total airflow?',
        choices: [
            { id: 'a', text: 'Because the boxes decide flow — the fan\'s job is enough trunk pressure that any box can take what it wants.', correct: true },
            { id: 'b', text: 'Because airflow can\'t be measured in a duct — static pressure is the only thing a duct sensor can read.' },
            { id: 'c', text: 'Because the static loop is what protects the ductwork — holding the number keeps seams and flex from over-pressure.' },
            { id: 'd', text: 'Because total flow changes too slowly to give a fan loop anything to control.' }
        ],
        explain: 'The zones decide how much air moves — that was the whole point of VAV — so total flow was never the fan\'s promise to keep. Its promise is pressure: enough static that any box can open into it. The duct does the arithmetic for free (thirty throttles, one trunk, one pressure), which is why one sensor beats thirty totalized flow rings. Airflow is perfectly measurable — flow rings do it all day — it\'s just the wrong setpoint. And duct protection isn\'t the loop\'s job; that\'s the high-static cutout\'s.',
        learnMore: { href: '/education/duct-static-control.html#the-signal', label: 'Duct Static Control — The Duct Answers for the Boxes' },
        tags: ['forced-air', 'duct-static']
    },
    {
        type: 'tf',
        id: 'ds-sign',
        prompt: 'As zones satisfy and their boxes throttle toward minimum, duct static falls — so the supply fan speeds up to compensate.',
        answer: false,
        explain: 'False, and the sign is the whole lesson: boxes <em>closing</em> means the fan is pushing the same effort into less opening, so static <em>rises</em> — and the loop slows the fan. Boxes open, static sags, fan speeds up. It\'s the same sign as the hydronic side: valves close, DP rises, the pump slows. Get the sign backwards and every symptom on a trend reads inside out.',
        learnMore: { href: '/education/duct-static-control.html#the-signal', label: 'Duct Static Control — The Duct Answers for the Boxes' },
        tags: ['forced-air', 'duct-static']
    },

    // ── The loop ───────────────────────────────────────────
    {
        type: 'mcq',
        id: 'ds-sensor-placement',
        prompt: 'Where does the duct-static sensor typically live on a VAV supply trunk, and why there?',
        choices: [
            { id: 'a', text: 'About two-thirds down the trunk — far enough out to resemble what the boxes feel, close enough to speak for several branches.', correct: true },
            { id: 'b', text: 'At the fan discharge, where the pressure is strongest and easiest to measure, before friction spends it.' },
            { id: 'c', text: 'Inside the air handler, just upstream of the fan, where all of the unit\'s air passes through a single point.' },
            { id: 'd', text: 'At the inlet of every box, with the BMS averaging all thirty readings into a single static number.' }
        ],
        explain: 'It\'s the air-side cousin of pump control\'s remote DP sensor. At the fan discharge the loop holds pressure where nobody uses it — on a design day most of that number is spent on duct friction before the far boxes see it, so you\'re forced to hold a high setpoint all day to cover a worst case the sensor can\'t see. Two-thirds out is the field compromise: hold a modest number where it matters instead of a big number where it doesn\'t. Upstream of the fan is negative pressure — a different world entirely — and per-box averaging is thirty sensors doing badly what one does well.',
        learnMore: { href: '/education/duct-static-control.html#the-loop', label: 'Duct Static Control — One Sensor, Two-Thirds Down the Duct' },
        tags: ['forced-air', 'duct-static']
    },
    {
        type: 'mcq',
        id: 'ds-loop-speed',
        prompt: 'Compared with the zone temperature loops out at the VAV boxes, how quick is the duct-static loop — and how should it be tuned?',
        choices: [
            { id: 'a', text: 'Slow — duct pressure takes minutes to settle, so it can carry aggressive gain.' },
            { id: 'b', text: 'About as quick as a zone loop, so the same tuning carries straight over.' },
            { id: 'c', text: 'Fast — go gently: a brief dip rarely hurts, and hard gain may fight the box loops.', correct: true },
            { id: 'd', text: 'Fast — so it needs high gain to keep up with thirty boxes moving at once.' }
        ],
        explain: 'Zone loops think in minutes: a room warms slowly and the world catches up. Duct pressure answers the fan in seconds: touch the speed reference and the sensor feels it almost immediately. A static loop should be tuned more gently, for reasons beyond the loop math. The first is what a miss costs: if duct static drops for a second it is not ideal, but it is not generally a problem. The second is the VAV boxes downstream, which may run loops of their own, decoupled from the fan\'s, that a static loop tuned hard can end up fighting. Where the box loops are coupled to the fan\'s, or there are no boxes, the static loop can be tuned as aggressively as the discharge-air valve loop on the same unit.',
        learnMore: { href: '/education/duct-static-control.html#the-loop', label: 'Duct Static Control — One Sensor, Two-Thirds Down the Duct' },
        tags: ['forced-air', 'duct-static']
    },
    {
        type: 'tf',
        id: 'ds-pressure-profile',
        prompt: 'With a fixed static setpoint, the reading out at the sensor stays about the same from a design afternoon to a mild evening — it is the pressure at the fan discharge that moves with the load.',
        answer: true,
        explain: 'True. The sensor\'s point is the one that never moves: the loop pivots the whole pressure profile around the number it holds. On a design afternoon the trunk is a steep hill, high at the fan and spent on friction along the run; on a mild evening it is nearly flat, so discharge pressure falls toward setpoint. That swing is exactly why a sensor at the fan discharge forces a high setpoint all day.',
        learnMore: { href: '/education/duct-static-control.html#the-loop', label: 'Duct Static Control — One Sensor, Two-Thirds Down the Duct' },
        tags: ['forced-air', 'duct-static']
    },
    {
        type: 'numeric',
        id: 'ds-scaling',
        prompt: 'A duct-static transducer spans 0–2.5 in. w.c. over a 0–10 V output. The BMS reads 6.0 V. What static is it reporting? Enter the answer in in. w.c.',
        answer: 1.5,
        tolerance: 0.05,
        unit: 'in. w.c.',
        explain: 'Straight-line scaling: 2.5 × (6.0 ÷ 10) = 1.5 in. w.c. — the setpoint itself, as it happens. The signal-scaling tool runs this both directions, and it\'s worth being fast at, because the arithmetic has a sharp edge: 10.0 V on this sensor does not mean "2.5 in. w.c." — it means "<em>at least</em> 2.5." A signal sitting at full scale is railed, and a railed reading is a ceiling, not a measurement.',
        learnMore: { href: '/education/duct-static-control.html#static-is-not-flow', label: 'Duct Static Control — Static Is Not Flow' },
        tags: ['forced-air', 'duct-static', 'signals']
    },

    // ── Reset ──────────────────────────────────────────────
    {
        type: 'mcq',
        id: 'ds-reset',
        prompt: 'A VAV system runs static-pressure reset (trim & respond). What is the sequence actually doing?',
        choices: [
            { id: 'a', text: 'Walking the static setpoint down until the most-open box damper sits nearly wide open.', correct: true },
            { id: 'b', text: 'Raising the static setpoint as the boxes close, to keep total airflow constant.' },
            { id: 'c', text: 'Slowing the fan directly off the most-open damper\'s position, bypassing the static loop.' },
            { id: 'd', text: 'Dropping the static setpoint to zero whenever the building is unoccupied.' }
        ],
        explain: 'A fixed setpoint is sized for the worst afternoon of the year, and every other hour the boxes throttle the surplus away across their own dampers — pressure the fan paid cube-law money to make. Trim & respond polls the boxes: nobody near wide open, trim the setpoint down; some box driving toward its stops, respond back up. The steady state parks the most-open damper near fully open, doing no throttling, and the fan makes only the pressure someone is actually using. It\'s pump control\'s most-open-valve reset with air in it. The loop stays a static loop throughout — box positions move the <em>setpoint</em>, never the fan directly — and there\'s a floor, not zero, so far boxes can still make their ventilation minimums.',
        learnMore: { href: '/education/duct-static-control.html#reset', label: 'Duct Static Control — Setpoint Reset' },
        tags: ['forced-air', 'duct-static', 'reset']
    },
    {
        type: 'numeric',
        id: 'ds-cube-law',
        prompt: 'Supply-fan power follows the <em>cube</em> of speed. With reset walking the setpoint down far enough that the fan runs at 60 % of its design speed, roughly what percentage of design power does it draw? Enter the answer in %.',
        answer: 21.6,
        // "Roughly": a reader who rounds to 20 is right (content-audit
        // #105). 1.7, not 1.6, because 21.6 − 20 in floating point is a
        // hair more than 1.6. Accepts 20 to 23.3 typed to one decimal.
        tolerance: 1.7,
        unit: '%',
        explain: '0.6 × 0.6 × 0.6 = 0.216, so about 22 % — a little over a fifth of design power, the ideal figure the affinity-laws tool computes; the lesson\'s half-speed example lands at an eighth (≈13 %) by the same cube. That cube is why reset is worth the trouble: every tenth of an inch the setpoint walks down lets the fan run slower for the same delivered air. A fixed setpoint captures some of that money; reset goes back for the rest.',
        learnMore: { href: '/education/duct-static-control.html#reset', label: 'Duct Static Control — Setpoint Reset' },
        tags: ['forced-air', 'duct-static', 'reset']
    },

    // ── Static is not flow ─────────────────────────────────
    {
        type: 'tf',
        id: 'ds-static-means-flow',
        prompt: 'If duct static is sitting exactly on setpoint, total supply airflow must be somewhere near design.',
        answer: false,
        explain: 'False — 1.5 in. w.c. (375 Pa) at 30,000 CFM (51,000 m³/h) and 1.5 in. w.c. at 7,600 CFM (12,900 m³/h) are indistinguishable at the sensor. That\'s not a flaw; it\'s the design: the loop holds pressure precisely so flow is free to collapse when zones stop asking. Duct static is a pressure promise, not a flow promise — which is why anything that needs proof of <em>airflow</em> (a DX stage, for one) must be interlocked on airflow, never on a healthy static.',
        learnMore: { href: '/education/duct-static-control.html#static-is-not-flow', label: 'Duct Static Control — Static Is Not Flow' },
        tags: ['forced-air', 'duct-static']
    },
    {
        type: 'gotcha',
        id: 'ds-masked-restriction',
        prompt: 'A packaged VAV unit, ordinary weather, no complaints. You pull the month\'s trend anyway, and a manometer on the static tap agrees with the transducer — what is the trend telling you?',
        snippet: '<pre class="quiz-snippet">SUPPLY STATIC    1.50 in. w.c. (375 Pa) · ON SETPOINT ALL MONTH\nMANOMETER AT TAP 1.50 in. w.c. (375 Pa) today · agrees with the transducer\nSUPPLY FAN       58 Hz today · 44 Hz same load last month\nTOTAL SUPPLY     18,000 CFM (30,600 m³/h) · normal for the weather\nZONES            quiet · no calls</pre>',
        choices: [
            { id: 'a', text: 'A restriction is growing upstream, and the loop hides it by spending fan speed to hold static.', correct: true },
            { id: 'b', text: 'The static sensor is drifting low, so the loop is driving the fan harder than the duct needs.' },
            { id: 'c', text: 'The VFD is losing calibration and over-speeding the motor beyond the speed the loop commands.' },
            { id: 'd', text: 'Nothing — fan speed normally varies that much with the seasons, and static never left setpoint.' }
        ],
        explain: 'The loop\'s job is to keep static on setpoint, and it\'s doing that job perfectly — by paying 14 extra Hz to drag the same air through something that\'s choking (an icing coil, for one). You will never find this failure on the static trend, because the static trend is the thing the loop is defending. <strong>Hz at a given flow is the honest number</strong>: same load, +14 Hz, something upstream got harder to breathe through. A static sensor drifting low would also push the fan harder, and the static trend can\'t clear it on its own. The manometer does: it agrees with the transducer, so the sensor is honest, and Hz creeping at the same load is a restriction growing somewhere the sensor can\'t see. "Seasonal variation" is killed by the trend\'s own "same load" column. This is the fingerprint that pairs with suction pressure diving on the DX side.',
        learnMore: { href: '/education/duct-static-control.html#static-is-not-flow', label: 'Duct Static Control — Static Is Not Flow' },
        tags: ['forced-air', 'duct-static', 'dx']
    },
    {
        type: 'mcq',
        id: 'ds-old-fix',
        prompt: 'A DX coil is starving for airflow at part load, so someone cranks the supply fan speed to force more air through it. The boxes are pressure-independent. What actually happens?',
        choices: [
            { id: 'a', text: 'Flow barely moves — each box pinches to hold its flow setpoint, and the extra fan becomes pressure.', correct: true },
            { id: 'b', text: 'Airflow rises roughly in proportion to speed, per the affinity laws, and the coil gets its air back.' },
            { id: 'c', text: 'The boxes overflow their setpoints as inlet pressure climbs, and the zones start to overcool.' },
            { id: 'd', text: 'Duct static falls, because the extra fan speed is pushing more air through the same duct.' }
        ],
        explain: 'The affinity laws are the trap here: flow follows speed only against a <em>fixed</em> system, and a duct full of pressure-independent boxes is the opposite of fixed — every box re-throttles to hold its CFM the moment inlet pressure rises. The zones already set the flow; no amount of pressure changes what they asked for. <strong>The fan makes pressure; the boxes make flow.</strong> The extra speed goes into static — climbing toward wherever the fan curve tops out, past setpoint, past the sensor\'s range if nothing stops it. A starving coil needs more flow, and more flow lives at the boxes (minimums, bypass, a dump zone) — never at the fan.',
        learnMore: { href: '/education/duct-static-control.html#static-is-not-flow', label: 'Duct Static Control — Static Is Not Flow' },
        tags: ['forced-air', 'duct-static', 'dx']
    },

    // ── Safeties ───────────────────────────────────────────
    {
        type: 'mcq',
        id: 'ds-cutout',
        prompt: 'The high-static cutout on a VAV air handler is a separate mechanical pressure switch, hard-wired to stop the fan. Why isn\'t it just a compare block on the transducer signal in the BMS?',
        choices: [
            { id: 'a', text: 'Because it exists for the moments that signal is a lie — a railed sensor, a plugged tube, a crashed controller.', correct: true },
            { id: 'b', text: 'Because mechanical switches respond faster than a BMS scan cycle, and speed is the only reason.' },
            { id: 'c', text: 'Because a pressure transducer physically can\'t read any pressure higher than the loop\'s own setpoint.' },
            { id: 'd', text: 'Because a BMS isn\'t allowed to stop equipment, so any shutdown has to come from a hard-wired device.' }
        ],
        explain: 'Trace the failure that pops ductwork: a sensing tube plugs and reads low, the loop sees a starving duct, and it drives the fan toward 100% while the <em>real</em> static runs away high — with the transducer swearing everything\'s low the entire time. Logic on that signal protects nothing, because the signal is the thing that failed. The cutout is a separate device on its own tap, set well above setpoint, usually manual-reset so a human has to come find out why. Speed helps, but it\'s not the reason — independence is. Hardware answers when software\'s number is gone. A unit without one isn\'t aggressive, it\'s uninsured.',
        learnMore: { href: '/education/duct-static-control.html#safeties', label: 'Duct Static Control — When the Loop Can\'t Save You' },
        tags: ['forced-air', 'duct-static', 'safeties']
    },
    {
        type: 'gotcha',
        id: 'ds-tube-stuck-high',
        prompt: 'Hottest afternoon of the month, and the complaint calls are all coming from the end of the longest run. The front end shows this. What\'s the first thing to suspect?',
        snippet: '<pre class="quiz-snippet">SUPPLY STATIC    1.80 in. w.c. (450 Pa) · SP 1.50 in. w.c. (375 Pa)\nSUPPLY FAN       20 Hz · its minimum speed\nFAR-END BOXES    dampers 100 % · flow well short of setpoint\nNEAR BOXES       satisfied</pre>',
        choices: [
            { id: 'a', text: 'The far boxes\' actuators or flow rings have failed — the trunk clearly has pressure to spare.' },
            { id: 'b', text: 'The static reading is the lie — the sensing tube or transducer is stuck reading high, so the fan idles.', correct: true },
            { id: 'c', text: 'The setpoint is too low for the longest run — raise it to 2.0 in. w.c. (500 Pa) and the far end recovers.' },
            { id: 'd', text: 'The far run is out of balance and needs a rebalance — static is above setpoint, so the fan is doing its part.' }
        ],
        explain: 'Read the fan, not the static: on the hottest afternoon of the month the fan is at its minimum, which no real building load explains — the loop is answering a number that says the duct is over-pressurized. A sensing tube pinched, plugged or kinked so it reads high is the quiet twin of the dangerous stuck-low tube: the fan idles and the far zones starve first. The far boxes are behaving exactly right, wide open and asking for more — and raising the setpoint above a reading that won\'t move sends the fan chasing it toward full speed while the real static climbs toward the cutout. Put a manometer on the duct\'s static tap before you touch anything else: the sensing side is the commoner failure and the cheapest to check. If the manometer reads well below the transducer, the tube or transducer is lying. If the two agree, the sensor is honest and the restriction is somewhere downstream of that tap.',
        learnMore: { href: '/education/duct-static-control.html#safeties', label: 'Duct Static Control — When the Loop Can\'t Save You' },
        tags: ['forced-air', 'duct-static', 'safeties']
    },
    {
        type: 'mcq',
        id: 'ds-duct-breach',
        prompt: 'Mid-afternoon the supply fan ramps to full speed and stays there. Duct static sits below setpoint and never reaches it, and every zone past one point in the trunk loses its airflow at once. What is the likeliest cause?',
        choices: [
            { id: 'a', text: 'The sensing tube is plugged and stuck reading low, so the loop chases it.' },
            { id: 'b', text: 'The setpoint is set higher than the fan can make even at full speed.' },
            { id: 'c', text: 'The VFD has been left in hand at full speed after a service call.' },
            { id: 'd', text: 'A blown flex joint or an open access door upstream of the sensor.', correct: true }
        ],
        explain: 'A hole in the duct upstream of the sensor is something the loop cannot tell from demand: static can\'t build, so the fan pegs at full speed holding a setpoint it can never reach, conditioning a ceiling plenum. The tell is fan speed that no longer matches the load plus a block of zones past the breach going quiet together. A tube stuck low pegs the fan too, but then the real static runs away high and the boxes pinch to hold their flow — nobody starves — and a setpoint beyond the fan\'s reach pegs the fan as well, but it does not take out one stretch of trunk at once. A VFD left in hand would drive static <em>up</em>, not leave it short.',
        learnMore: { href: '/education/duct-static-control.html#safeties', label: 'Duct Static Control — When the Loop Can\'t Save You' },
        tags: ['forced-air', 'duct-static', 'safeties']
    },

    // ── The chapter close ──────────────────────────────────
    {
        type: 'mcq',
        id: 'ds-who-decides',
        prompt: 'One synthesis question. In a healthy VAV system, who decides total supply airflow, and who decides duct pressure?',
        choices: [
            { id: 'a', text: 'The boxes decide flow, each for its own zone, and the fan holds pressure so they can.', correct: true },
            { id: 'b', text: 'The fan decides both, since it is the only thing in the system that actually moves air.' },
            { id: 'c', text: 'The fan decides flow by its speed, and each box decides the pressure at its own inlet.' },
            { id: 'd', text: 'The BMS schedules both, taking its flow and pressure targets from the occupancy calendar.' }
        ],
        explain: 'Division of labor is the chapter\'s spine: thirty boxes each chase a CFM for their own room, and the sum of what they take <em>is</em> total flow — nobody upstream commands it. The fan\'s one job is to keep the trunk pressurized enough that every box can take what it wants, which is why its loop watches static and nothing else. It\'s the same division the hydronic arc drew with valves and a pump: loads throttle, the mover responds. The fan-decides-flow, boxes-decide-pressure answer is exactly backwards, and it\'s the misread behind half the bad fixes on VAV systems — including cranking a fan to make flow that only the boxes can grant.',
        learnMore: { href: '/education/duct-static-control.html#the-whole-path', label: 'Duct Static Control — The Whole Path, One More Time' },
        tags: ['forced-air', 'duct-static']
    },
];
