// Question bank for the VFDs quiz, exposed to Nunjucks as
// `quizzes['vfds']`. Lives in _data/ so two consumers read one source:
// the page's inline JS (mounts the engine in the browser) and the
// FAQPage JSON-LD emitter in head.njk (indexable Q&A for search).
//
// Schema lives in html/scripts/quiz-engine.js's header. `id`s are
// kebab-case and stable across edits — they namespace the
// cf_quiz_vfds_* localStorage keys. Pairs with the VFDs lesson;
// learnMore hrefs deep-link its <h2> anchors.

module.exports = [
    // ── What a VFD is ──────────────────────────────────────
    {
        type: 'mcq',
        id: 'vfd-three-stages',
        prompt: 'A VFD has three power stages: rectifier, DC bus, inverter. Which stage actually sets the variable output frequency the motor runs on?',
        choices: [
            { id: 'a', text: 'The rectifier — it converts the incoming fixed-frequency line AC into DC.' },
            { id: 'b', text: 'The DC bus — it smooths and stores the DC between the other two stages.' },
            { id: 'c', text: 'The inverter — it switches the DC back into AC at the commanded frequency.', correct: true },
            { id: 'd', text: 'All three together — power passes through every stage on its way to the motor.' }
        ],
        explain: 'Fixed-frequency line AC comes in, the rectifier turns it into DC, the DC bus smooths and stores it, and the inverter switches that DC into AC at the commanded frequency — lower frequency, slower motor. Inside, a wall of IGBTs does the switching thousands of times a second, but from a controls view all that matters is the parameter surface above it.',
        learnMore: { href: '/education/vfds.html#what', label: 'VFDs — What a VFD Is' },
        tags: ['vfd', 'drives']
    },
    {
        type: 'mcq',
        id: 'vfd-why-cube-law',
        prompt: 'Why did variable-speed drives take over from fixed-speed equipment with bypass dampers and three-way valves?',
        choices: [
            { id: 'a', text: 'Comfort: they\'re quieter than the fixed-speed equipment they replaced.' },
            { id: 'b', text: 'Energy: on centrifugal loads, power scales roughly as the cube of speed.', correct: true },
            { id: 'c', text: 'Maintenance: once commissioned, a drive never needs attention again.' },
            { id: 'd', text: 'Simplicity: a drive does away with the controller and the dampers.' }
        ],
        explain: 'For centrifugal equipment — fans, pumps, most compressors — required power scales roughly as the cube of speed. Slowing down a little saves a lot, so a drive pays for itself on the electric bill at part load. Better controllability is a nice side effect, but the cube law is the why.',
        learnMore: { href: '/education/vfds.html#cube-law', label: 'VFDs — The Cube Law' },
        tags: ['vfd', 'drives', 'cube-law']
    },
    {
        type: 'numeric',
        id: 'vfd-cube-law-calc',
        prompt: 'A centrifugal pump on a VFD is slowed to 50 % of rated speed. By the cube law, roughly what percent of rated power does it now draw?',
        answer: 12.5,
        tolerance: 1.5,
        unit: '%',
        explain: 'Power ≈ speed³, so at 50 % speed it\'s 0.5³ = 0.125 ≈ 13 % of rated power. (Real drives lose a few points to inverter and motor inefficiency, so the meter reads a bit higher — but the shape of the curve is what sells the drive.) At 80 % speed it\'s 0.8³ ≈ 51 %.',
        learnMore: { href: '/education/vfds.html#cube-law', label: 'VFDs — The Cube Law' },
        tags: ['vfd', 'drives', 'cube-law']
    },

    // ── Run command vs. speed reference ────────────────────
    {
        type: 'mcq',
        id: 'vfd-two-commands',
        prompt: 'To make a VFD run a motor you actually give it two separate commands, each with its own independently-configured source parameter. What are the two?',
        choices: [
            { id: 'a', text: 'A run command (on/off) and a speed reference (how fast).', correct: true },
            { id: 'b', text: 'A voltage setpoint (volts out) and a current limit (max amps).' },
            { id: 'c', text: 'A forward command (one way) and a reverse command (other way).' },
            { id: 'd', text: 'An accel ramp (start time) and a decel ramp (stop time).' }
        ],
        explain: 'Run command = should it be running right now (on/off); speed reference = how fast (the frequency). Each has its own source parameter — keypad, terminal digital/analog input, or network — set independently. Treating them as one thing is the mistake that catches more techs than anything else about drives.',
        learnMore: { href: '/education/vfds.html#run-vs-speed', label: 'VFDs — Run Command vs. Speed Reference' },
        tags: ['vfd', 'drives', 'run-speed']
    },
    {
        type: 'gotcha',
        id: 'vfd-wont-run-from-bms',
        prompt: 'The BMS is writing 30 Hz to the drive\'s speed-reference object, the device readout confirms 30 Hz — and the drive just sits there, not running. The motor and wiring are fine. What\'s wrong?',
        snippet: '<pre class="quiz-snippet">speed-ref source:  network  (BMS writing 30 Hz ✓)\nrun-source:        terminals  (factory default)\nDI run terminal:   open, nothing wired\nresult:            drive does not run</pre>',
        choices: [
            { id: 'a', text: 'The speed reference is too low; raise it above the drive\'s minimum frequency.' },
            { id: 'b', text: 'The run-source parameter is still "terminals," so there\'s no run command.', correct: true },
            { id: 'c', text: 'BACnet can\'t command a drive; integrate it over Modbus instead.' },
            { id: 'd', text: 'The drive is faulted and won\'t run again until the fault is reset.' }
        ],
        explain: 'Two parameters, and only one was changed. The speed-reference source points at the network (so 30 Hz writes through), but the run-source parameter is still "terminals," waiting for a hardwired digital-input run signal that nobody landed. Point the run-source at the network too. Setting the speed reference is necessary, not sufficient — when a drive "won\'t run from the BMS," the first two parameters to check are both source parameters.',
        learnMore: { href: '/education/vfds.html#run-vs-speed', label: 'VFDs — Run Command vs. Speed Reference' },
        tags: ['vfd', 'drives', 'run-speed', 'troubleshooting']
    },
    {
        type: 'tf',
        id: 'vfd-necessary-not-sufficient',
        prompt: 'Setting a drive\'s speed reference is necessary but not sufficient to make it run — the run command has to be coming from the source you expect, too.',
        answer: true,
        explain: 'True. A clean speed-reference write means nothing if the run-source parameter points somewhere there\'s no run signal. The two source parameters are configured independently, so commissioning a drive "from the BMS" means pointing both of them at the network — not just the speed reference.',
        learnMore: { href: '/education/vfds.html#run-vs-speed', label: 'VFDs — Run Command vs. Speed Reference' },
        tags: ['vfd', 'drives', 'run-speed']
    },

    // ── Network integration ────────────────────────────────
    {
        type: 'mcq',
        id: 'vfd-run-status-feedback',
        prompt: 'Of the three everyday network points on a drive — run command, speed reference, run status — which one should you trust to know the drive actually started?',
        choices: [
            { id: 'a', text: 'Run command — it\'s the value you wrote, and the drive follows it.' },
            { id: 'b', text: 'Speed reference — if it reads non-zero, the drive is running.' },
            { id: 'c', text: 'Run status — the binary the drive reports back to the BMS.', correct: true },
            { id: 'd', text: 'Any of the three — on a working network, they always agree.' }
        ],
        explain: 'Run command and speed reference are setpoints the BMS writes — they say what you asked for, not what happened. Run status is the feedback the drive reports back, and it\'s the only one that tells you the drive actually started. Never trust the BMS\'s own "I just sent the run command" view; read the status back.',
        learnMore: { href: '/education/vfds.html#network', label: 'VFDs — Network Integration' },
        tags: ['vfd', 'drives', 'network']
    },

    // ── Fault codes ────────────────────────────────────────
    {
        type: 'gotcha',
        id: 'vfd-overvoltage-decel',
        prompt: 'A drive on a high-inertia fan trips on DC-bus overvoltage every time it ramps down quickly to a stop. Incoming line voltage is normal. What\'s the cause?',
        snippet: '<pre class="quiz-snippet">fault:        overvoltage (DC bus)\nwhen:         on fast decel to stop\nline voltage: normal\nload:         high-inertia fan</pre>',
        choices: [
            { id: 'a', text: 'The accel ramp is too steep, so the motor draws too much current.' },
            { id: 'b', text: 'The decel ramp is too steep, so the motor regenerates into the DC bus.', correct: true },
            { id: 'c', text: 'The motor data is wrong, so the drive\'s internal model of the motor is off.' },
            { id: 'd', text: 'The cooling fan has failed, so the heatsink is overheating.' }
        ],
        explain: 'When you decelerate a spinning load faster than it wants to coast down, the motor acts as a generator and pushes energy back into the DC bus, driving its voltage above the trip threshold. The fix is a longer decel ramp so the energy bleeds off gently, or a brake resistor / regenerative front end to dump it. Overcurrent and wrong motor data are accel-side / startup causes, not this decel-to-stop signature.',
        learnMore: { href: '/education/vfds.html#fault-codes', label: 'VFDs — Fault Codes' },
        tags: ['vfd', 'drives', 'faults', 'troubleshooting']
    },
    {
        type: 'mcq',
        id: 'vfd-undervoltage-cause',
        prompt: 'A drive trips on DC-bus undervoltage. Which is the typical cause?',
        choices: [
            { id: 'a', text: 'A too-steep decel ramp regenerating into the DC bus.' },
            { id: 'b', text: 'Incoming line voltage running low or dropping out.', correct: true },
            { id: 'c', text: 'A short circuit somewhere in the motor cable run.' },
            { id: 'd', text: 'The heatsink overheating after its cooling fan fails.' }
        ],
        explain: 'Undervoltage is a supply-side story: the DC bus sagged below its trip threshold because the incoming line dropped — brownout, loose connection, or a sag when a big motor starts nearby. (Overvoltage is the opposite: too-steep decel or high incoming line. A short circuit is overcurrent; an overheating heatsink is drive overtemp.) Knowing the six fault categories lets you read any brand\'s codes even when the integer differs.',
        learnMore: { href: '/education/vfds.html#fault-codes', label: 'VFDs — Fault Codes' },
        tags: ['vfd', 'drives', 'faults']
    },
    {
        type: 'tf',
        id: 'vfd-autoreset-fault',
        prompt: 'A drive that auto-resets and trips again on the same fault every few minutes can be safely left alone as long as it keeps restarting.',
        answer: false,
        explain: 'False. A drive cycling through a fault every few minutes is telling you something is still wrong — reading the fault category and fixing the root cause is the difference between solving the problem and burning the motor. Auto-reset clears the alarm; it does not fix what tripped it.',
        learnMore: { href: '/education/vfds.html#fault-codes', label: 'VFDs — Fault Codes' },
        tags: ['vfd', 'drives', 'faults']
    }
];
