// Question bank for the Surviving Your First Months field drill,
// exposed to Nunjucks as `quizzes['surviving-first-months']`. See the
// sibling modbus-decoding.js header for the data-vs-template rationale.
//
// The bank is deliberately larger than the page's defaultCount (10):
// the engine samples an overflowing bank, so each run draws a
// different subset (buildQueue() in quiz-engine.js), shown in bank
// order under the page's sequential default. Coverage follows the
// first months of the job: lockout and proving a circuit dead, the
// 4-20 mA live zero, the meter, the 24 VAC conventions and the panel
// transformer, the photo before a wire comes off, drives (the carrier
// whine, the order of a first drive start-up, and what a fan left in
// bypass costs), the 10K sanity check, setpoint versus actual, telling
// a chattering call from a wiring fault at the contactor, the two
// senses of deadband, when to call your senior, and what becomes of
// the steps that fail on a functional-test day.
// A question added here has to make the reader do work no lesson
// bank's question already does: choose between causes that live in
// two different lessons, put the steps of a job in order, or carry a
// lesson fact into a situation only the field creates. A lesson fact
// restated in a field setting is left to its lesson's bank.
// The bypass question's arithmetic is the cube law, so it deep-links
// #cube-law; the VFDs lesson's "Bypass Arrangements" heading carries
// no id. The contactor question sits ahead of the deadband-reading
// gotcha, whose explain mentions a call buzzing on its setpoint, so
// that explain can't cue it under the sequential order.
// The functional-test question puts the reader beside a commissioning
// agent on one day of the job. It rests on the Controls Commissioning
// lesson's sentence on a step that fails in front of one (#ccx-turnover):
// a quick issue corrected the same day, other issues a return visit,
// and the issues log for any still open at turnover. One failure sits
// on each side, so the key holds both branches and neither reads as
// the only right answer.

module.exports = [
    // ── Safety: LOTO + verify dead ────────────────────────
    {
        type: 'mcq',
        id: 'loto-verify-dead',
        prompt: 'You need to land a wire inside the disconnect on a packaged RTU. The right sequence is:',
        choices: [
            { id: 'a', text: 'Open the disconnect, verify the conductors are dead with a meter, do the work.' },
            { id: 'b', text: 'Open and lock out the disconnect, verify the meter on a <em>known-live</em> circuit, then verify the conductors dead.', correct: true },
            { id: 'c', text: 'Tell the GC the equipment is off and leave the lockout to them; they\'ll deal with it.' },
            { id: 'd', text: 'Pull the breaker only at the main electrical panel — disconnects are belt-and-suspenders.' }
        ],
        explain: 'The OSHA LOTO sequence is <strong>open → lock → verify the meter on a known-live source → verify the conductors dead</strong>. The known-live step is the one juniors skip and the one that bites: if the meter is broken, a dead reading on dead conductors will lie to you and look identical to a dead reading on live conductors. Verifying the meter against a circuit you know is hot first is what catches a broken meter before it kills somebody.',
        tags: ['safety', 'loto']
    },

    // ── Sensors: 4-20 mA live zero ────────────────────────
    {
        type: 'mcq',
        id: 'live-zero-wire-break',
        prompt: 'An outdoor-air-temperature sensor is wired as a 4-20 mA loop. The controller reads exactly <code>0 mA</code>. Most likely cause:',
        choices: [
            { id: 'a', text: 'The sensor is reading the bottom of its calibrated range.' },
            { id: 'b', text: 'A broken loop wire, lost loop power, or an open terminal.', correct: true },
            { id: 'c', text: 'The sensor needs to be recalibrated.' },
            { id: 'd', text: 'The controller\'s analog input is configured for 0-10V.' }
        ],
        explain: '4-20 mA uses a <em>live zero</em>. A sensor reading 0% of its calibrated range produces <code>4 mA</code>, not <code>0 mA</code>. A wire break, lost loop power, or an open terminal produces <code>0 mA</code> — and the controller can tell the difference. That\'s the whole reason 4-20 mA beats 0-10 V on a field run: a broken wire reads as a fault, not as a plausible-but-wrong measurement.',
        learnMore: { href: '/education/controller-wiring.html#inputs', label: 'Controller Wiring — inputs & loop power' },
        tags: ['sensors', '4-20mA']
    },

    // ── Tools: DMM continuity mode ────────────────────────
    {
        type: 'mcq',
        id: 'dmm-continuity-mode',
        prompt: 'You need to verify that a control wire between two terminal blocks isn\'t broken. The right DMM setting:',
        choices: [
            { id: 'a', text: 'DC voltage.' },
            { id: 'b', text: 'Resistance, low range.' },
            { id: 'c', text: 'Continuity mode.', correct: true },
            { id: 'd', text: 'Capacitance.' }
        ],
        explain: 'Continuity mode (the beeper icon) pushes a small test current through the leads and <em>beeps</em> when resistance is low enough to count as "continuous" (typically under ~50 Ω). You get an audible confirmation without looking at the screen — the right ergonomic for tracing wires in a panel when your eyes are on the conductors and one hand is on a ladder. Resistance mode works too, but you have to glance at the screen. Slower, and you lose the foot-on-ladder advantage.',
        tags: ['tools', 'dmm']
    },

    // ── Electrical: 24VAC convention vs polarity ──────────
    {
        type: 'tf',
        id: '24vac-polarity',
        prompt: 'On a 24VAC control circuit, the <code>R</code> and <code>C</code> terminals on the transformer must be wired with <code>R</code> as positive and <code>C</code> as negative.',
        answer: false,
        explain: '24V<em>AC</em> alternates — the voltage reverses 60 times a second, so there\'s no fixed positive or negative. <code>R</code> (red, hot) and <code>C</code> (black/blue, common) are <em>panel conventions</em>, not polarity. Common is the leg bonded to ground at the transformer; hot is the switched leg. On a single controller with its own transformer, cross-wiring won\'t damage anything — the swap is electrically symmetric — but it breaks the convention every other tech expects and makes future troubleshooting a nightmare. Scope matters, though: the moment that controller shares a transformer or a common wire with a device referenced the other way, the crossed commons bridge the two secondary legs — a dead short. Respect the convention. (24V<em>DC</em> equipment, by contrast, <em>is</em> polarity-sensitive — and there the labels matter literally.)',
        learnMore: { href: '/education/controller-wiring.html#power', label: 'Controller Wiring — power & the shared common' },
        tags: ['electrical', '24vac']
    },

    // ── Panel anatomy: control transformer primary ────────
    {
        type: 'mcq',
        id: 'panel-transformer-primary',
        prompt: 'What\'s the most common power source for a small BAS control panel\'s 24VAC transformer?',
        choices: [
            { id: 'a', text: '480V three-phase, stepped directly to 24VAC.' },
            { id: 'b', text: '120V single-phase, stepped to 24VAC.', correct: true },
            { id: 'c', text: '277V single-phase off the lighting branch.' },
            { id: 'd', text: '12VDC from a wall-wart adapter.' }
        ],
        explain: 'The dominant pattern: a dedicated 120V circuit (often labeled "BMS" or "controls" on the panel schedule) feeds the BAS panel, and a small VA-class transformer inside the panel steps that down to 24VAC for the field side. You\'ll occasionally see direct 480V → 24V transformers on packaged equipment, and 277V → 24V on some commercial setups — but a 120V primary is by far the most common in BAS work.',
        learnMore: { href: '/education/controller-wiring.html#power', label: 'Controller Wiring — power & the shared common' },
        tags: ['panel', 'electrical']
    },

    // ── Workflow: photo before changing ───────────────────
    {
        type: 'tf',
        id: 'photo-before-changing',
        prompt: 'Before disconnecting a wire on a panel that\'s been working for years, you should photograph the existing wiring.',
        answer: true,
        explain: 'Always. Photo of the existing landing, photo of the new landing. It takes ten seconds, costs nothing, and saves the future-you (or the next tech) from staring at a half-changed panel wondering what the original looked like. Memory and notes degrade fast on a busy job; the photo doesn\'t. The phone in your pocket is the cheapest piece of test equipment you own.',
        tags: ['workflow']
    },

    // ── Equipment: VFD whine ──────────────────────────────
    {
        type: 'mcq',
        id: 'vfd-carrier-whine',
        prompt: 'A VFD on a fan motor makes an audible whine whose pitch <em>doesn\'t</em> change with the motor speed. What is it?',
        choices: [
            { id: 'a', text: 'Motor bearings are failing — schedule a replacement.' },
            { id: 'b', text: 'The VFD\'s switching carrier frequency — normal.', correct: true },
            { id: 'c', text: 'Wrong supply voltage to the drive.' },
            { id: 'd', text: 'Static charge buildup in the line filter.' }
        ],
        explain: 'VFDs build their output sine wave by switching DC fast — typically 2-16 kHz. That switching frequency leaks into the motor windings as an audible tone (humans hear up to ~20 kHz). It\'s perfectly normal, and the pitch tracks the carrier-frequency parameter on the drive, NOT the output frequency — that\'s the giveaway. Many drives let you raise the carrier to quiet the motor at the cost of more heat in the drive. A bearing fault sounds rougher, less pure-tone, and tracks motor speed instead.',
        learnMore: { href: '/education/vfds.html#what', label: 'VFDs — What a VFD Is' },
        tags: ['vfd', 'equipment']
    },

    // ── Equipment: a first drive start-up, in order ───────
    {
        type: 'mcq',
        id: 'first-drive-startup-order',
        prompt: 'Your first drive start-up on your own: a new supply-fan drive, landed and powered, that the BMS will run over the network. In what order does the job go?',
        choices: [
            { id: 'a', text: 'Nameplate into motor data → test-run from the keypad → run and speed sources to network → start from the BMS, read run status', correct: true },
            { id: 'b', text: 'Test-run from the keypad → nameplate into motor data → run and speed sources to network → start from the BMS, read run status' },
            { id: 'c', text: 'Nameplate into motor data → run and speed sources to network → start from the BMS, read run status → test-run from the keypad' },
            { id: 'd', text: 'Test-run from the keypad → nameplate into motor data → start from the BMS, read run status → run and speed sources to network' }
        ],
        explain: 'Motor data goes in first, the first thing entered when commissioning a new drive: it is the nameplate copied into the drive, the drive sizes its current limit and builds its model of the motor from it, and wrong motor data either trips on overcurrent at modest loads or quietly cooks the motor. The keypad is for commissioning, so the bench test comes next, with the drive on keypad control. Then the hand-over, which flips the drive over from "keypad bench-tested" to "running from the BMS": the run source and the speed source are separate parameters, and a BMS run command or speed reference is effective only once its own source points at the network. Last, start it from the BMS and read run status back, because that, not the BMS\'s record of what it sent, is what tells you the drive actually started. Start from the BMS before the sources move and the drive ignores it.',
        learnMore: { href: '/education/vfds.html#parameter-groups', label: 'VFDs — The Parameter Groups Every Drive Has' },
        tags: ['vfd', 'equipment', 'workflow']
    },

    // ── Equipment: the fan left in bypass ─────────────────
    {
        type: 'numeric',
        id: 'bypass-left-on-cube-law',
        prompt: 'First visit to a site: an exhaust fan\'s drive panel has its selector in BYPASS, and a note on the door says the drive faulted last month. On the drive, the fan ran at 80 % speed. By the cube law, roughly how many times its old power is the fan drawing now?',
        answer: 1.95,
        tolerance: 0.1,
        unit: 'times',
        explain: 'In BYPASS the drive is out of the path: line power goes straight to the motor, so it runs across the line at a fixed 60 Hz, which is full speed. By the cube law, 80 % speed took 0.8³ = 0.512, about 51 % of full-speed power, so full speed is about 1 ÷ 0.512 ≈ 1.95 times what the fan drew on its drive: roughly double, for every hour the selector stays there. (Real drives lose a few points to inverter and motor inefficiency, so a meter won\'t match the cube law exactly; the shape of the curve is the point.) Bypass keeps a load running while a replacement is on order, and the cube law is what that wait costs.',
        learnMore: { href: '/education/vfds.html#cube-law', label: 'VFDs — the cube law' },
        tags: ['vfd', 'equipment']
    },

    // ── Sensors: 10K thermistor at room temp ──────────────
    {
        type: 'numeric',
        id: 'thermistor-10k-room-temp',
        prompt: 'A 10K Type III thermistor at room temperature (about 77°F / 25°C) reads approximately how many ohms?',
        answer: 10000,
        tolerance: 500,
        unit: 'Ω',
        explain: 'The <strong>10K</strong> in the type name is the resistance at 25°C — that\'s the defining curve point. 10K Type II and Type III both hit exactly <code>10,000 Ω</code> at 25°C; they diverge at higher and lower temperatures. "Sensor at room temp reads ~10 kΩ" is the sanity check that tells you the sensor isn\'t dead before you bother running calibration math against the curve.',
        learnMore: { href: '/tools/thermistor-calculator.html', label: 'Thermistor / RTD Calculator' },
        tags: ['sensors', 'thermistors']
    },

    // ── Controls: setpoint ≠ actual ───────────────────────
    {
        type: 'tf',
        id: 'setpoint-vs-actual',
        prompt: 'A space-temperature setpoint of <code>72°F</code> means the controller will drive the room to <em>exactly</em> <code>72°F</code>.',
        answer: false,
        explain: 'The setpoint is a <em>target</em> the controller tries to maintain, not the value the room will sit at. Real sequences add a deadband so heating and cooling don\'t fight each other, and the PID loop has a steady-state offset proportional to the load. A space-temp reading of <code>73.5°F</code> at a <code>72°F</code> setpoint isn\'t a fault — it\'s a system doing its job. Setpoint chasers (techs trying to drive the actual to within <code>0.1°F</code> of setpoint) are usually fighting deadband and PID behavior, not solving anything.',
        learnMore: { href: '/education/pid-basics.html', label: 'PID Basics' },
        tags: ['controls', 'pid']
    },

    // ── Controls: is it the wiring or the logic? ──────────
    {
        type: 'gotcha',
        id: 'contactor-chatter-read-command',
        prompt: 'Your first solo call: a zone\'s heating contactor clacks in and out every few seconds. The space temperature wobbles a few tenths of a degree around its setpoint, and the last tech wrote "loose wire at the BO?" on the ticket. Watching the contactor against the controller\'s trend of BO1, the output that drives it, you log the lines below. Where does the fault live?',
        snippet: '<pre class="quiz-snippet">time  BO1 cmd  contactor\n0:00  ON       in\n0:04  OFF      out\n0:07  ON       in\n0:11  OFF      out\n0:14  ON       in</pre>',
        choices: [
            { id: 'a', text: 'In the logic: BO1\'s own command flips each time, so the controller is calling for every pull-in.', correct: true },
            { id: 'b', text: 'In the wiring: a loose BO-C feed drops the coil out while the controller\'s command holds steady.' },
            { id: 'c', text: 'In the contactor: a failing coil lets it drop out on its own while BO1 is still commanded on.' },
            { id: 'd', text: 'In the sensor: a healthy one holds a steady value, so a reading that wobbles at setpoint is bad.' }
        ],
        explain: 'Read the command before you chase the wiring. A BO switches only on the controller\'s command, and this log shows BO1\'s command itself flipping in step with every pull-in and drop-out, so the controller is asking for each one and the BO-C feed, the contactor and its coil are just obeying. A loose feed or a failing coil would drop the contactor while the command held ON, and the log never shows that. The wobble is not a fault either: a real analog input jitters a few tenths of a degree scan to scan. A call hung on a single threshold at the setpoint re-answers its question every time that jitter crosses the line, and that is chatter. The fix belongs on the sheet: split the one line into two, with a latch to remember between them, so the call sets and resets at different values.',
        learnMore: { href: '/education/comparators-and-deadband.html#chatter', label: 'Comparators & Deadband — chatter' },
        tags: ['controls', 'workflow']
    },

    // ── Controls: reading a term in context ───────────────
    {
        type: 'gotcha',
        id: 'read-the-term-in-context',
        prompt: 'First week on an unfamiliar job. Three documents describe the same zone, all written by people who knew what they meant. How do you read <em>deadband</em> here?',
        snippet: '<pre class="quiz-snippet">SPEC §3.2\n  "Zone shall hold a 4 °F\n   (2.2 °C) deadband."\nPOINT LIST\n  HTG-SP  70.0 °F (21.1 °C)\n  CLG-SP  74.0 °F (23.3 °C)\nCONTROLLER\n  CLG STAGE 1\n  DEADBAND  2.0 °F (1.1 °C)</pre>',
        choices: [
            { id: 'a', text: 'Take the spec\'s number — a deadband is the separation between the heating and cooling setpoints, so the zone floats from 70 to 74 °F (21.1 to 23.3 °C) with neither mode called.' },
            { id: 'b', text: 'Take the controller\'s number — a deadband is the hysteresis a single switching point carries so it can\'t chatter, so stage 1 makes and breaks 2 °F (1.1 °C) apart.' },
            { id: 'c', text: 'Flag it back to the engineer — 4 °F (2.2 °C) and 2 °F (1.1 °C) can\'t both be the deadband, so one of the two documents has a typo in it.' },
            { id: 'd', text: 'Neither number is wrong — the word carries two meanings here, and only one document shows its edges. Read the values each number sits between, and chase what isn\'t shown.', correct: true }
        ],
        explain: 'Both numbers are correct, and they are not measuring the same thing. The spec is using the word the way a zone sequence uses it — the separation between the heating and cooling setpoints — and the point list shows its work: <code>70.0</code> and <code>74.0 °F</code> (21.1 and 23.3 °C) are the two values that 4 °F (2.2 °C) sits between. The controller is using it the way a single comparator uses it: hysteresis on one switching point, so the stage-1 call makes and breaks at two different values instead of buzzing on the setpoint. Now notice what the controller does <em>not</em> give you. A bare <code>DEADBAND 2.0</code> can mean the whole spread or half of it applied each way — vendors split on that, and the same constant buys you a band twice the size depending on which. The values that call actually switches at are not in front of you, so that is the one you go chase: the block\'s documentation, a trend, or the graphic. That is the habit, and it is bigger than this word — a term on somebody else\'s prints is a label, and the meaning lives in the numbers underneath it. When you write the sequence yourself, say which sense you meant.',
        learnMore: { href: '/education/comparators-and-deadband.html#which-sense', label: 'Comparators & Deadband — reading the convention' },
        tags: ['controls', 'terminology', 'workflow']
    },

    // ── Workflow: stuck — when to escalate ────────────────
    {
        type: 'mcq',
        id: 'stuck-escalation',
        prompt: 'You\'ve been on the same problem for two hours — the sequence reads correct in the controller, but the equipment isn\'t responding the way it should. The best next move:',
        choices: [
            { id: 'a', text: 'Stay solo and keep at it — asking for help this early looks like you can\'t do the job.' },
            { id: 'b', text: 'Write out what you\'ve checked and what you expect, then call your senior.', correct: true },
            { id: 'c', text: 'Tell the customer there\'s nothing you can do and step away.' },
            { id: 'd', text: 'Reboot the controller and retry — sometimes that fixes it.' }
        ],
        explain: 'Two hours on a stuck problem is the budget — past that, the odds of solving it solo without new information drop fast. Writing out what you\'ve checked, and what you expect against what\'s actually happening, is itself a debugging move: rubber-ducking surfaces assumptions you didn\'t realize you were making. Then go get the new information — call your senior, or open the project submittals. Senior techs would <em>much</em> rather hear from you at hour 2 than at hour 8 — that\'s when they have time to help, instead of running damage control on a missed deadline. Reboot-and-retry without new information is the antipattern; you\'ll burn another two hours doing the same wrong thing.',
        tags: ['workflow', 'escalation']
    },

    // ── Workflow: a functional-test day with the agent ────
    {
        type: 'mcq',
        id: 'failed-steps-in-front-of-the-agent',
        prompt: 'Functional-test day on an air handler, with the commissioning agent watching and a second tech from your shop on the job. Two steps fail. The supply-fan status reads failed with the fan running, and your partner finds the input\'s sense set backwards in the controller: a few minutes\' fix. A valve actuator won\'t stroke on any command and has to be replaced; the new one arrives a week after turnover. What happens to each failure?',
        choices: [
            { id: 'a', text: 'The input is corrected today; the actuator takes a return visit and goes on the issues log.', correct: true },
            { id: 'b', text: 'The input is corrected today; the actuator\'s return visit is booked, so it stays off the issues log.' },
            { id: 'c', text: 'Both wait for one return visit, and only the actuator goes on the issues log.' },
            { id: 'd', text: 'Both wait for one return visit, and with it booked, neither one goes on the issues log.' }
        ],
        explain: 'Which way a failed step goes depends on the issue. The input is a quick one, a few minutes\' work with two of you on the job, and a quick issue can be corrected the same day rather than waiting for a return visit. The actuator can\'t be corrected until its replacement arrives, so it takes a return visit, and that visit falls after turnover. Booking it doesn\'t keep the actuator off the issues log, and leaving the input for that visit would put the input on it too: any issue still open at turnover goes on the log, so nothing quietly falls through the seam between "commissioned" and "occupied."',
        learnMore: { href: '/education/controls-commissioning.html#ccx-turnover', label: 'Controls Commissioning — Documentation and turnover' },
        tags: ['workflow', 'commissioning']
    }
];
