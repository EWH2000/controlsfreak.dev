// Question bank for the Start/Stop Commands quiz, exposed to Nunjucks
// as `quizzes['start-stop-commands']`. Lives in _data/ so two consumers
// read one source: the page's inline JS (mounts the engine in the
// browser) and the FAQPage JSON-LD emitter in head.njk.
//
// Schema lives in html/scripts/quiz-engine.js's header. `id`s are
// kebab-case and stable across edits — they namespace the
// cf_quiz_start-stop-commands_* localStorage keys. Pairs with the
// Start/Stop Commands lesson; learnMore hrefs deep-link its <h2>
// anchors. Sequential order is the lesson walk: the command path →
// HOA semantics → finding the break.
//
// Deliberate scope split: the controller-wiring bank already owns the
// WIRING side of the BO — relay vs triac, feeding BO-C from the hot
// leg, floating-actuator triac pairs. This bank stays on the
// DOWNSTREAM PATH — the interposing relay's reason for existing, HOA
// authority and command-vs-status agreement, safety-string vs software
// interlocks, and Hand-vs-Auto fault localization. Don't drift
// questions across that line when editing either bank.
//
// The bank is deliberately larger than the page's defaultCount (10):
// the engine samples an overflowing bank, so each run draws a
// different subset (buildQueue() in quiz-engine.js), kept in bank
// order under the page's sequential default. Coverage tracks the
// lesson's sections — the command path and the interposing relay's
// reason to exist, HOA authority and what makes Hand a test rather
// than an override, the Hand-vs-Auto split, the manual-reset freeze
// stat and its software twin (the owner's service-call story), copper
// vs code, which trips the front end can and cannot see, and the drive
// that replaces the contactor but keeps the path's shape. The VFD
// paragraph has no id of its own, so its question deep-links the
// parent #finding-the-break. Placement is deliberate: a question sits
// ahead of any whose explanation would give it away (the duct-detector
// statement precedes which-safety-opened; why-hand-first opens the HOA
// group, ahead of hand-command-status-disagree).

module.exports = [
    // ── The command path ──────────────────────────────────
    {
        type: 'mcq',
        id: 'command-path-order',
        prompt: 'A BMS commands a supply fan to start. Put the hardware between that decision and the motor in the order the circuit sees it.',
        choices: [
            { id: 'a', text: 'BO dry contact → interposing relay → HOA switch (Auto leg) → safety string → contactor coil → motor.', correct: true },
            { id: 'b', text: 'BO dry contact → HOA switch (Auto leg) → interposing relay → contactor coil → safety string → motor.' },
            { id: 'c', text: 'BO dry contact → contactor coil → interposing relay → HOA switch → safety string → motor.' },
            { id: 'd', text: 'BO dry contact → safety string → HOA switch → motor → interposing relay → contactor coil.' }
        ],
        explain: 'The chain, left to right: the <strong>BO</strong> is the decision — a small dry contact that closes when the program says run. It drives the <strong>interposing relay</strong>\'s coil; the relay\'s heavier contact enters the starter\'s control circuit on the <strong>HOA\'s Auto leg</strong>. From the HOA the circuit runs through the <strong>safety string</strong> — freeze stat, firestat, overload aux, in series, downstream of the HOA on purpose so Hand can\'t bypass them — and finally to the <strong>contactor coil</strong>, whose line-side contacts put three-phase power to the motor. Every troubleshooting split on this page falls out of holding that order in your head.',
        learnMore: { href: '/education/start-stop-commands.html#command-path', label: 'Start/Stop Commands — the command path' },
        tags: ['signals', 'start-stop-commands', 'command-path']
    },
    {
        type: 'mcq',
        id: 'why-interposing-relay',
        prompt: 'The BO is already a relay contact. Why does the command path put a second, interposing relay between the BO and the starter?',
        choices: [
            { id: 'a', text: 'Contact rating and voltage class — the BO\'s pilot-duty contact is rated for a small 24 VAC load, not a starter circuit commonly at 120 VAC.', correct: true },
            { id: 'b', text: 'Redundancy — two relays in series halve the chance of a welded contact starting the motor, since both would have to stick at once.' },
            { id: 'c', text: 'Timing — the interposing relay adds the anti-short-cycle delay the sequence needs, so the motor can\'t restart the instant the BO recloses.' },
            { id: 'd', text: 'Polarity — the BO switches DC, and the interposing relay converts it to the AC the starter\'s contactor coil needs to pull in.' }
        ],
        explain: 'Both reasons are on the nameplates. <strong>Rating:</strong> a BO contact is pilot duty — built to switch a small relay coil, not a contactor coil\'s inductive inrush. <strong>Voltage class:</strong> the starter\'s control circuit commonly runs at 120 VAC, and you don\'t land line-class conductors on a DDC terminal strip. So the BO switches a small 24 VAC relay it can handle, and that relay\'s heavier contact switches the circuit the BO never could. It isn\'t redundancy (the BO isn\'t in series with the relay\'s contact — it drives the relay\'s coil, so either one welding starts the motor, and the second relay adds a failure point, not safety), it adds no timing (that\'s the program\'s job), and there\'s no DC conversion in the story.',
        learnMore: { href: '/education/start-stop-commands.html#command-path', label: 'Start/Stop Commands — the command path' },
        tags: ['signals', 'start-stop-commands', 'command-path']
    },
    {
        type: 'mcq',
        id: 'coil-in-motor-dead',
        prompt: 'You command the fan, the interposing relay clicks, and the contactor pulls in with an audible clunk — but the motor never turns. Whose territory is the fault in now?',
        choices: [
            { id: 'a', text: 'The line side — power fuses, the overload elements, the motor itself; the controls side ends at the coil, and the coil pulled in.', correct: true },
            { id: 'b', text: 'The BO — it must be commanding intermittently, pulling the coil in long enough to clunk but dropping it before the motor can turn.' },
            { id: 'c', text: 'The safety string — an open freeze stat would let the contactor close but still hold the motor off downstream of it.' },
            { id: 'd', text: 'The HOA — the Auto leg is open, so the contactor is closing on a dead circuit with nothing behind it to run the motor.' }
        ],
        explain: 'Trace what the clunk proves: the BO commanded, the relay closed, the HOA passed it, every safety was closed, and the coil energized — the <em>entire control circuit</em> just testified for itself. What\'s left is the line side: blown power fuses, tripped or failed overload elements, a seized or burned motor — the electrician\'s territory. The safety string and the Auto leg sit <em>in series with the coil</em>; had either been open, the contactor could never have pulled in at all. Nor is it the BO: an intermittent command would chatter the relay and the contactor, not give one click and one clunk, and a contactor that pulls in has already put three-phase power to the motor. This boundary is worth knowing precisely, because it\'s also where your meter stops belonging in the cabinet.',
        learnMore: { href: '/education/start-stop-commands.html#command-path', label: 'Start/Stop Commands — the command path' },
        tags: ['signals', 'start-stop-commands', 'command-path']
    },

    // ── HOA semantics ─────────────────────────────────────
    {
        type: 'mcq',
        id: 'why-hand-first',
        prompt: 'On a "fan won\'t run" call, a good tech flips the HOA to Hand before reaching for a meter. What makes that flip worth doing first?',
        choices: [
            { id: 'a', text: 'Hand overrides the BMS at top priority, which proves the program\'s commands are actually reaching the BO.' },
            { id: 'b', text: 'Hand runs the machine with the program, the network, the controller and the BO all out of the test.', correct: true },
            { id: 'c', text: 'Hand routes around the safety string, so a run in Hand proves the motor with every veto out of the way.' },
            { id: 'd', text: 'Hand clears a latched freeze stat, so an overnight trip resets the moment the selector leaves Auto.' }
        ],
        explain: 'Hand is a bypass, not an override: it connects the coil circuit around the BO and the interposing relay entirely, so no point, priority or command has a say in what the motor does — and it can prove nothing about the BO, which it leaves out of the circuit. That is exactly what makes it an instrument: one flip and the machine either runs or it doesn\'t, with the program, the network, the controller and the BO removed from the experiment. What Hand does <em>not</em> remove is the safety string — Hand enters the chain upstream of it, so the freeze stat, the firestat and the overload aux still stand, and moving a selector resets nothing at a manual-reset safety.',
        learnMore: { href: '/education/start-stop-commands.html#hoa', label: 'Start/Stop Commands — HOA semantics' },
        tags: ['signals', 'start-stop-commands', 'hoa']
    },
    {
        type: 'mcq',
        id: 'hand-command-status-disagree',
        prompt: 'A tech flips an AHU fan to Hand and leaves for lunch. The BMS schedule has the fan commanded OFF. What does the graphic show while the tech eats?',
        choices: [
            { id: 'a', text: 'Command OFF, status ON — the unit runs while the BMS asks it not to, and the status point is telling the truth.', correct: true },
            { id: 'b', text: 'Command ON, status ON — the BMS senses the running fan through its status point and updates its command to match.' },
            { id: 'c', text: 'Command OFF, status OFF — Hand runs the fan physically, but with the BO bypassed the BMS can no longer see it.' },
            { id: 'd', text: 'An error state — on a healthy controller the command and status points always agree, so a split means a fault.' }
        ],
        explain: 'A <em>command</em> point records a request; a <em>status</em> point reports a fact — and Hand makes them split by design, because Hand wires the coil circuit around everything the BO touches. The command stays wherever the program left it (OFF, per the schedule); the status follows the physical machine (ON). Nothing "updates the command to match" — the BMS doesn\'t change its request because reality disagrees — and the disagreement is not an error but a <em>message</em>: it\'s the exact mirror of the broken-belt call, where the BMS commands ON and the proof point reports nothing moving. A command/status split is where troubleshooting starts, not something to explain away.',
        learnMore: { href: '/education/start-stop-commands.html#hoa', label: 'Start/Stop Commands — HOA semantics' },
        tags: ['signals', 'start-stop-commands', 'hoa']
    },
    {
        type: 'tf',
        id: 'off-beats-everyone',
        prompt: 'With the HOA in Off, a BMS operator with sufficient priority can still start the fan through the BO — software authority outranks the switch.',
        answer: false,
        explain: 'Off breaks the control circuit <em>ahead of both legs</em> — it beats the BO, and it beats Hand. No point, no priority, no seat outranks it, and that\'s deliberate: the person standing at the equipment has to be able to make it stop, no matter what any program thinks it knows. Software priority settles arguments <em>between software</em> — it never reaches into copper. One caution rides along: an HOA in Off is <strong>not lockout/tagout</strong>. The starter\'s line side is still hot, and nothing about a selector switch protects anyone working inside the machine.',
        learnMore: { href: '/education/start-stop-commands.html#hoa', label: 'Start/Stop Commands — HOA semantics' },
        tags: ['signals', 'start-stop-commands', 'hoa']
    },

    // ── Finding the break ─────────────────────────────────
    {
        type: 'mcq',
        id: 'hand-works-auto-dead',
        prompt: 'The classic call: the fan runs fine in Hand but is dead in Auto. Where is the fault?',
        choices: [
            { id: 'a', text: 'Upstream of the HOA\'s Auto leg — the BO, the interposing relay, or the wiring between them.', correct: true },
            { id: 'b', text: 'The safety string — a tripped freeze stat opens the Auto leg but leaves the Hand leg free to run.' },
            { id: 'c', text: 'The contactor coil — it still has enough turns left to pull in for Hand, but no longer for Auto.' },
            { id: 'd', text: 'The motor overload — it trips only under automatic control, so its aux contact stays closed in Hand.' }
        ],
        explain: 'This is the whole reason the HOA is a diagnostic instrument and not just an override. Hand enters the chain <em>downstream</em> of everything the controller owns — so a unit that runs in Hand has just testified for the safety string, the contactor coil, control power, the starter, and the motor, all at once. What Hand <em>didn\'t</em> test is the Auto leg: the BO (check the point is actually commanding before touching a wire), the interposing relay (coil voltage, the click, the contact), and the wire between. The distractors all name devices <em>shared</em> by both positions — the safety string sits downstream of the HOA precisely so Hand can\'t bypass it, so an open safety would kill Hand too.',
        learnMore: { href: '/education/start-stop-commands.html#finding-the-break', label: 'Start/Stop Commands — finding the break' },
        tags: ['signals', 'start-stop-commands', 'troubleshooting']
    },
    {
        type: 'mcq',
        id: 'dead-in-hand-and-auto',
        prompt: 'Same fan, worse day: dead in Hand and dead in Auto. Where do you hunt now?',
        choices: [
            { id: 'a', text: 'Downstream of the HOA — walk the safety string contact by contact, then the contactor coil, then control power itself.', correct: true },
            { id: 'b', text: 'The BO — a failed binary output blocks both positions, since Hand and Auto both start from the controller.' },
            { id: 'c', text: 'The interposing relay — its contact carries the Hand leg too, so a dead relay coil kills both positions at once.' },
            { id: 'd', text: 'The BMS schedule — an unoccupied period locks out Hand as well as Auto until the next occupied start.' }
        ],
        explain: 'Dead-in-both flips the localization: Hand bypasses the BO and the interposing relay entirely, so neither can be the reason Hand fails — the upstream half is exonerated without lifting a wire. The suspects are what both positions <em>share</em>: the safety string (walk it — one open contact kills everything, and freeze stats are commonly manual-reset, so an overnight trip stays tripped until someone presses the button), the contactor coil, and control power. No schedule, program, or software lockout reaches the Hand leg — that\'s the entire point of Hand.',
        learnMore: { href: '/education/start-stop-commands.html#finding-the-break', label: 'Start/Stop Commands — finding the break' },
        tags: ['signals', 'start-stop-commands', 'troubleshooting']
    },
    {
        type: 'mcq',
        id: 'freeze-trip-morning-after',
        prompt: 'A freeze stat on an AHU tripped at 38 °F (3.3 °C) overnight. By morning the mixed-air temp is back to normal, but the fan is still down — dead in Hand and Auto — and the BMS command has been sitting at ON for hours. What is going on?',
        choices: [
            { id: 'a', text: 'Freeze stats are commonly manual-reset — the trip holds the hardwired string open until someone presses the reset at the unit.', correct: true },
            { id: 'b', text: 'The BO failed during the night — the freeze event and the dead fan are coincidence, and the ON command never reached the relay.' },
            { id: 'c', text: 'The BMS software interlock is still latched from the freeze event and needs the point released from its seat before the fan runs.' },
            { id: 'd', text: 'The contactor coil burned out when the freeze stat tripped and cut its power mid-run.' }
        ],
        explain: 'A manual-reset safety is a design decision, not an inconvenience: a coil that got close enough to freezing to trip deserves a human standing in front of the unit before it runs again, so the air warming back up does not reset it. The contact opened in <em>copper</em>, so no software action — no release, no override, no command — closes it, and dead-in-Hand-and-Auto is exactly the signature of an open safety string. The command sitting at ON for hours against a status of OFF is the graphic faithfully reporting the disagreement. If the BMS never alarmed, that\'s the follow-up item: a hardwired trip should be <em>reported</em> to the BMS through a status or alarm point, even though the BMS gets no vote in it.',
        learnMore: { href: '/education/start-stop-commands.html#finding-the-break', label: 'Start/Stop Commands — finding the break' },
        tags: ['signals', 'start-stop-commands', 'troubleshooting']
    },
    {
        type: 'gotcha',
        id: 'software-freeze-latch',
        prompt: 'The morning after a very cold night, a supply fan won\'t run. Going by the notes below, what is holding the fan off?',
        snippet: '<pre class="quiz-snippet">AT THE UNIT\n  freeze stat        not tripped\n  HOA in HAND        fan runs\n  HOA in AUTO        fan dead\nFRONT END\n  SF-1 schedule      occupied\n  SF-1 command       OFF\n  SW freeze protect  LATCHED</pre>',
        choices: [
            { id: 'a', text: 'The freeze stat — it trips and clears with the cold, so the string still needs metering contact by contact at the unit.' },
            { id: 'b', text: 'The interposing relay — running in Hand but dead in Auto is its classic signature, so its coil failed overnight.' },
            { id: 'c', text: 'The contactor coil — the cold night weakened it enough that it now drops out whenever the HOA sits in Auto.' },
            { id: 'd', text: 'The program — its freeze-protection latch holds the command OFF until someone resets it on the front end.', correct: true }
        ],
        explain: 'The notes clear the downstream copper before anyone opens a cover: the fan ran in Hand, and Hand enters the chain upstream of the safety string, so the freeze stat, the contactor coil and control power are all proven — metering the string hunts in the half the flip already cleared, and a contactor coil shared by both positions cannot fail in only one of them. Dead in Auto puts the fault on the controller side, where the first check is the point itself: the command reads OFF while the schedule wants the fan on, so the interposing relay is doing exactly what it is told. The last line says who is telling it — some sequences catch a freeze condition in software as a first line, and when that logic latches overnight it holds the fan off until someone resets it on the front end, however healthy the copper is.',
        learnMore: { href: '/education/start-stop-commands.html#finding-the-break', label: 'Start/Stop Commands — finding the break' },
        tags: ['signals', 'start-stop-commands', 'troubleshooting']
    },
    {
        type: 'mcq',
        id: 'copper-vs-code',
        prompt: 'The controller already reads the discharge-air temperature, so a freeze condition could stop the fan in software. Why does the freeze stat still get hardwired into the safety string?',
        choices: [
            { id: 'a', text: 'Because the trip has to work when software can\'t be trusted — controller dead, program mid-download, network dark, point overridden.', correct: true },
            { id: 'b', text: 'Because a hardwired contact reacts faster than a program scan, and on a coil near freezing that speed is the whole reason.' },
            { id: 'c', text: 'Because codes prohibit any software from ever stopping a fan, so the program may log a freeze condition but never act on it.' },
            { id: 'd', text: 'Tradition — modern controllers are reliable enough that the hardwired string is vestigial, kept only because the drawings show it.' }
        ],
        explain: 'A software freeze routine is a fine <em>first</em> line — many sequences have one. But count the moments it silently isn\'t there: the controller powered down, the program half-downloaded, the network offline, the point overridden by someone troubleshooting from another floor. A trip that guards a coil full of water — or people — has to outrank <em>every one of those states</em>, and a contact in series with the contactor coil is the only authority that does. Scan speed is a minor bonus, not the reason; no code bans software stops; and "vestigial" gets a coil replaced the first time a download coincides with a cold snap. The dividing line: life-safety and equipment-destroying trips in copper, polite coordination in code.',
        learnMore: { href: '/education/start-stop-commands.html#finding-the-break', label: 'Start/Stop Commands — finding the break' },
        tags: ['signals', 'start-stop-commands', 'interlocks']
    },
    {
        type: 'tf',
        id: 'duct-detector-unseen',
        prompt: 'When a job wires its safeties back to the controller, the duct smoke detector is the trip the front end can most reliably see — life-safety devices are the first ones landed on an input.',
        answer: false,
        explain: 'More often it runs the other way. Most often it is the freeze stat that has an input, or the whole string shares one; it is more common for the controller <em>not</em> to know the status of the duct smoke detector — and a detector wired to its own shutdown relay, outside the string altogether, may never reach the screen at all. Sometimes there is no input at all. So a unit sitting dead behind a quiet graphic is a reason to walk to it: a quiet screen is a statement about what\'s wired, not about what\'s wrong.',
        learnMore: { href: '/education/start-stop-commands.html#finding-the-break', label: 'Start/Stop Commands — finding the break' },
        tags: ['signals', 'start-stop-commands', 'troubleshooting']
    },
    {
        type: 'mcq',
        id: 'which-safety-opened',
        prompt: 'A fan is down, dead in Hand and Auto alike. The graphic shows the command at ON, the status at OFF, and no alarm naming a cause. What can the front end tell you about which safety opened?',
        choices: [
            { id: 'a', text: 'Nothing, unless somebody paid for it — no point tells a tripped freeze stat from a tripped overload without a binary input per trip.', correct: true },
            { id: 'b', text: 'Which contact opened — the controller watches the string through the same BO it commands, so the open device reports itself.' },
            { id: 'c', text: 'That the freeze stat opened — it is the only device in the string that latches, so an unexplained shutdown is always the freeze stat.' },
            { id: 'd', text: 'Nothing yet, but reading the contactor\'s object properties over BACnet will name the open safety without leaving the office.' }
        ],
        explain: 'Dead in Hand and Auto puts the fault downstream of the HOA, and the string is the first suspect — but "a safety is probably open" is where the front end\'s knowledge ends. A series circuit carries one bit, and the controller is not in that circuit: its BO drives the interposing relay <em>upstream</em>, so it never sees what the string is doing. Naming the veto costs hardware — a conductor and a binary input per trip — and plenty of jobs never bought it. A single input across the whole string is the common middle ground: it says a safety is open, not which one. There are worse cases: a trip wired outside the string altogether — a duct detector on its own shutdown relay, the control-transformer breaker switched off — can leave the graphic looking untroubled while the unit sits dead, which is why so many "no reason it shouldn\'t be running" calls end at the unit rather than at the screen. The freeze stat is not the only latching device either (manual-reset overloads and fire-shutdown contacts latch too), and no BACnet read reaches a dry contact nobody landed on an input.',
        learnMore: { href: '/education/start-stop-commands.html#finding-the-break', label: 'Start/Stop Commands — finding the break' },
        tags: ['signals', 'start-stop-commands', 'troubleshooting']
    },
    {
        type: 'gotcha',
        id: 'ir-coil-hot-wired',
        prompt: 'An exhaust fan in Auto runs constantly — the BMS commands OFF and nothing changes. The tech before you left this landing sheet on the interposing relay:',
        snippet: '<pre class="quiz-snippet">24V~ hot → IR coil (+)       ✓  "powered and verified"\nIR coil (−) → 24COM          ✓\nIR contact → HOA "A" term    ✓\nBO1 → (not landed)\nHOA in AUTO → fan runs · BMS command OFF → still runs</pre>',
        choices: [
            { id: 'a', text: 'The relay coil is fed straight from the 24 VAC hot leg instead of through the BO\'s switched contact, so the relay never drops out.', correct: true },
            { id: 'b', text: 'The HOA is mislabeled — the switch is actually sitting in Hand, which is why the fan ignores the BMS command.' },
            { id: 'c', text: 'The safety string has failed shorted — its closed contacts complete the circuit and force the fan to run against the BMS.' },
            { id: 'd', text: 'The controller\'s BO has welded closed and is latching the relay on, so the coil stays energized whatever the BMS commands.' }
        ],
        explain: 'The sheet\'s own checkmark is the confession: "24V~ hot → IR coil" means the coil is wired to the <em>always-hot</em> leg — "powered and verified," permanently. The relay picked the moment the panel got power and will never drop, so the Auto leg is live around the clock and the BO\'s opinion is irrelevant — <strong>BO1 → (not landed)</strong> says the switched leg never entered the circuit. The coil belongs on the BO\'s <em>switched</em> terminal, so the relay follows the command. A welded BO can\'t latch anything through a wire that was never landed; safeties fail <em>open</em> and can only stop a fan, never run one — they\'re vetoes, not commands; and blaming the HOA label doesn\'t survive the sheet either. (What feeds BO-C and how the switched leg leaves the controller is the wiring lesson\'s story.)',
        learnMore: { href: '/education/start-stop-commands.html#finding-the-break', label: 'Start/Stop Commands — finding the break' },
        tags: ['signals', 'start-stop-commands', 'troubleshooting']
    },
    {
        type: 'mcq',
        id: 'vfd-keeps-the-shape',
        prompt: 'A supply fan\'s starter is replaced with a VFD, and the BMS keeps controlling the fan through hardwired points rather than a network connection. What happens to the command path?',
        choices: [
            { id: 'a', text: 'Nothing changes — the contactor still switches the motor, and the drive only trims the speed once the fan is running.' },
            { id: 'b', text: 'The safety string retires — the drive has its own fault trips, so the freeze stat and firestat have nothing left to do.' },
            { id: 'c', text: 'The contactor goes, as the drive switches the motor; the BO, a relay if ratings need one, and the safeties stay.', correct: true },
            { id: 'd', text: 'The BO retires — a drive starts itself whenever its speed reference rises above zero, so one analog output does both jobs.' }
        ],
        explain: 'Drives replace the contactor; they keep the command path\'s shape. The drive itself switches the motor, so the contactor leaves the picture — but the run command is the same story landed on a drive terminal: a BO, an interposing relay where the ratings call for one, and an enable or safety circuit the drive honors before it will run. A freeze stat guarding a coil full of water has the same reason to live in copper whatever starts the motor, and a drive takes its run command separately from its speed reference, so a speed signal alone is not a start.',
        learnMore: { href: '/education/start-stop-commands.html#finding-the-break', label: 'Start/Stop Commands — finding the break' },
        tags: ['signals', 'start-stop-commands', 'command-path']
    }
];
