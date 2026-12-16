// Question bank for the Controller Swap field drill, exposed to Nunjucks
// as `quizzes['controller-swap']`. See the sibling modbus-decoding.js
// header for the data-vs-template rationale.
//
// Field drill (no single paired lesson): broad coverage of replacing a
// DDC controller — the hardware work (wiring, addressing, terminations)
// and the software work (backup, download, graphics, commissioning).
// Explanations are inline; learnMore points at the existing lessons only
// where they genuinely cover the underlying concept.
//
// The bank is deliberately larger than the page's defaultCount (10):
// the engine samples an overflowing bank, so each run draws a
// different subset (buildQueue() in quiz-engine.js). Coverage follows
// the job: documenting the old landing before anything comes out,
// configuring the sensor inputs, and the trunk's termination;
// re-landing power on a shared transformer; carrying over the station
// address and the device instance, and leaving the balancing valves
// where they are; then the software side — the backup, confirming the
// replacement's identity from its I-Am, re-binding graphics, and
// commissioning past "the points read".
//
// Others put the reader beside one person on one day of the job. In
// the last hour of a swap, with the building's operator at the
// graphic, a supply fan reading command ON and status ON is the same
// picture whether the new BO runs it or the HOA's Hand leg does, so
// only commanding it off, watching the status follow and releasing
// that command proves it is back under the controller (Start/Stop
// Commands' HOA section, against Controls Commissioning's rule that a
// swap ends with everything back in Auto). It sits ahead of
// points-read-is-not-commissioned, whose explanation would point at
// its answer. The morning after a VAV box's controller is swapped, the
// air balancer takes a hood reading with the box held at its minimum
// and then its maximum by its override points (Air Balancing's three
// setpoints); the hood agrees with the box while the flow runs against
// the damper command, an actuator stroking backwards, told apart from
// a K that needs trimming (Controls Commissioning's per-point method
// against Air Balancing's flow ring).

module.exports = [
    // ── Hardware: before you pull anything ────────────────
    {
        type: 'tf',
        id: 'photograph-before-pulling',
        prompt: 'Before de-terminating a failed controller, the first move is to photograph and label every wire and terminal — even when you\'re sure you\'ll remember the landings.',
        answer: true,
        explain: 'Always. A controller swap is mostly a re-landing job, and the field wiring is the part nobody documented well. Photos plus tape flags on each conductor turn "which wire went to UI-3?" from an afternoon of buzzing-out into a two-minute reference. Memory is the thing that fails an hour later when half the bundle is out of the panel and they all look the same.',
        learnMore: { href: '/education/controller-wiring.html#putting-together', label: 'Controller Wiring — the whole controller, landed' },
        tags: ['controller-swap', 'hardware', 'field-practice']
    },
    {
        type: 'mcq',
        id: 'sensors-are-dumb',
        prompt: 'You\'ve landed the field sensors (a 10K thermistor, an RTD, a 4-20 mA transmitter) on the new controller. What do they need before they\'ll read right?',
        choices: [
            { id: 'a', text: 'Each sensor must be reprogrammed so its signal matches the new controller\'s inputs.' },
            { id: 'b', text: 'Nothing on the sensor side — configure the controller input for its type and range.', correct: true },
            { id: 'c', text: 'Each needs a new calibration certificate before the new controller will trust it.' },
            { id: 'd', text: 'Each must be matched to the new controller\'s firmware version, or it reads wrong.' }
        ],
        explain: 'Field sensors carry no configuration — a thermistor is a resistor, a 4-20 mA transmitter just pushes current. The intelligence is in the controller\'s input: it has to know "UI-3 is a 10K type-2 thermistor" or "AI-5 is 4-20 mA, 0-250 °F" to turn the raw signal into a value. Land the wire, set the input type/range, confirm loop power and scaling — the sensor itself needs nothing.',
        learnMore: { href: '/education/controller-wiring.html#inputs', label: 'Controller Wiring — inputs & loop power' },
        tags: ['controller-swap', 'hardware', 'sensors']
    },
    {
        type: 'mcq',
        id: 'eol-resistor-placement',
        prompt: 'The new controller sits on an MS/TP (RS-485) trunk. Where do end-of-line termination resistors belong?',
        choices: [
            { id: 'a', text: 'At every device on the trunk, via its EOL switch.' },
            { id: 'b', text: 'Only at the two physical ends of the trunk.', correct: true },
            { id: 'c', text: 'Only at the supervisor or router on the trunk.' },
            { id: 'd', text: 'Nowhere — RS-485 doesn\'t use termination resistors.' }
        ],
        explain: 'RS-485 wants exactly two terminations: one at each physical end of the daisy-chain, matched to the cable impedance to kill reflections. A device in the middle of the run is not terminated. If the controller you removed happened to be an end-of-line device, the new one needs its EOL jumper/resistor set the same way — and if you\'ve mid-spanned a device that used to be the end, you\'ve now got the wrong count and a flaky bus.',
        learnMore: { href: '/education/bacnet-mstp.html', label: 'BACnet MS/TP — termination & trunk wiring' },
        tags: ['controller-swap', 'hardware', 'mstp', 'rs485']
    },

    // ── Hardware: re-landing ──────────────────────────────
    {
        type: 'tf',
        id: 'shared-transformer-flipped-leads',
        prompt: 'The failed controller shares its 24 VAC transformer with a second controller, and a jumper ties the two controllers\' COM terminals together. Land the replacement\'s power with the two secondary leads the other way round from the old landing, and the result can be a blown transformer fuse — even though 24 VAC has no positive leg.',
        answer: true,
        explain: 'True. Neither AC leg is "positive", but whichever leg lands on 24COM becomes that controller\'s 0 V reference, and many controllers half-wave rectify their 24 VAC, which makes them polarity-sensitive. Flip the leads on the replacement and its COM sits on the opposite leg from its neighbour\'s, a full 24 V apart, so the jumper between the two commons bridges the two legs of the one secondary: a dead short, a blown fuse, or a fried input. On a shared transformer every COM lands on the same leg — one more reason to photograph the old landing before it comes apart.',
        learnMore: { href: '/education/controller-wiring.html#power', label: 'Controller Wiring — power & the shared common' },
        tags: ['controller-swap', 'hardware', 'power']
    },

    // ── Hardware: addressing ──────────────────────────────
    {
        type: 'mcq',
        id: 'mstp-station-address-match',
        prompt: 'Swapping an MS/TP controller, what should the new unit\'s MAC (station) address be set to?',
        choices: [
            { id: 'a', text: 'Any free address on the trunk — the supervisor rediscovers it.' },
            { id: 'b', text: 'The same station address the old unit used, set by dip switch or config.', correct: true },
            { id: 'c', text: 'Always 0, the master default, regardless of the old unit\'s address.' },
            { id: 'd', text: 'It doesn\'t matter as long as the device instance is right.' }
        ],
        explain: 'Reuse the old station address. The supervisor\'s polling, the trunk\'s token-passing order, and any hard-coded references all expect the device at its known MAC. Pick a fresh address and you may collide with another master, fall outside Max_Master, or simply not appear where the integration looks for it. Set it on the new unit the same way the old one was set — dip switches or a config parameter.',
        learnMore: { href: '/education/bacnet-networking.html#three-addresses', label: 'BACnet Networking — Three addresses, one device' },
        tags: ['controller-swap', 'hardware', 'mstp', 'addressing']
    },
    {
        type: 'numeric',
        id: 'mstp-master-address-max',
        prompt: 'Valid MS/TP master station addresses run from 0 up to what maximum?',
        answer: 127,
        tolerance: 0,
        unit: '',
        explain: 'An MS/TP MAC is a single byte, and masters live in the range 0–127 (128–254 are reserved for slaves; 255 is the broadcast address). The practical ceiling on how high you should go is the bus\'s Max_Master setting — the token only passes up to Max_Master, so an address above it is invisible no matter how valid it looks.',
        learnMore: { href: '/education/bacnet-networking.html#three-addresses', label: 'BACnet Networking — Three addresses, one device' },
        tags: ['controller-swap', 'hardware', 'mstp', 'addressing']
    },
    {
        type: 'mcq',
        id: 'device-instance-reuse',
        prompt: 'The replacement is a BACnet/IP controller. What should its device-instance number be?',
        choices: [
            { id: 'a', text: 'A brand-new unique number; update the graphics to match afterward.' },
            { id: 'b', text: 'The same device instance number the old controller had.', correct: true },
            { id: 'c', text: 'Its IP address\'s last octet, so the instance follows the address.' },
            { id: 'd', text: 'Left at the factory default; the BMS reassigns it.' }
        ],
        explain: 'The device instance is the controller\'s application-layer identity — what every graphic binding and inter-device reference points at, and what survives a re-IP or a move. Reuse the old instance and the rest of the system keeps working untouched. Pick a new one and you\'re re-binding everything that referenced the old device — and if the old instance is still claimed elsewhere, a duplicate-instance conflict is its own miserable afternoon.',
        learnMore: { href: '/education/bacnet-networking.html#three-addresses', label: 'BACnet Networking — Three addresses, one device' },
        tags: ['controller-swap', 'hardware', 'bacnet-ip', 'addressing']
    },
    {
        type: 'tf',
        id: 'dont-disturb-balancing',
        prompt: 'While you\'re working in the mechanical room on a controller swap, it\'s fine to back off a nearby balancing valve that\'s in your way and set it back "about where it was" after.',
        answer: false,
        explain: 'Leave balancing valves alone. A calibrated balancing valve\'s position is the result of a commissioning procedure, and "about where it was" is not a setting — disturb it and you\'ve silently re-unbalanced that branch, with the complaint showing up weeks later in some occupied space. If a valve genuinely has to move, note its exact position first and restore it precisely, or flag it for re-balancing.',
        learnMore: { href: '/education/balancing.html#cbv', label: 'Hydronic Balancing — Calibrated balancing valves' },
        tags: ['controller-swap', 'hardware', 'balancing']
    },

    // ── Software ──────────────────────────────────────────
    {
        type: 'mcq',
        id: 'backup-before-removal',
        prompt: 'The controller is failing but still communicates. What\'s the highest-value software move before you pull it?',
        choices: [
            { id: 'a', text: 'Factory-reset it so its old program can\'t conflict with the new unit.' },
            { id: 'b', text: 'Pull a full backup of its configuration and application program.', correct: true },
            { id: 'c', text: 'Nothing — the new controller ships with the application program loaded.' },
            { id: 'd', text: 'Acknowledge and clear its alarms so the swap starts quiet.' }
        ],
        explain: 'Get the backup first. A controller that still communicates is the easiest place to recover the as-built program, point list, tuning, schedules, and trims — all the site-specific work that isn\'t in any vendor default. Once the unit is dead or pulled, you\'re rebuilding from drawings and memory. A new controller ships blank; the value is in the configuration you\'re about to lose.',
        tags: ['controller-swap', 'software', 'backup']
    },
    {
        type: 'mcq',
        id: 'i-am-confirms-instance',
        prompt: 'The replacement is on the network and you fire a <code>Who-Is</code>. It answers with an <code>I-Am</code>. What can that answer alone confirm?',
        choices: [
            { id: 'a', text: 'That its <code>Object_Name</code> matches the old controller\'s name.' },
            { id: 'b', text: 'That its firmware version matches the old controller\'s firmware.' },
            { id: 'c', text: 'That its points read the same values the old controller\'s did.' },
            { id: 'd', text: 'That it answers to the old controller\'s device instance number.', correct: true }
        ],
        explain: 'An <code>I-Am</code> carries four things — the device instance number, the maximum APDU length, segmentation support, and the vendor ID — and nothing else is negotiated. That is enough to settle the identity question the swap turns on: did the new unit take the old instance? The device\'s name, model and firmware version are properties of its Device object, and point values are properties of each point\'s object; a discovery tool fetches those with later <code>ReadProperty</code> calls, not from the <code>I-Am</code>.',
        learnMore: { href: '/education/bacnet-basics.html#who-is-i-am', label: 'BACnet Basics — Who-Is / I-Am' },
        tags: ['controller-swap', 'software', 'addressing']
    },
    {
        type: 'mcq',
        id: 'graphics-rebind',
        prompt: 'After you download the application to the new controller, the BMS graphic for it still shows stale values or red ✗ marks. Likely reason?',
        choices: [
            { id: 'a', text: 'The graphic is cached; it always clears itself in a few hours.' },
            { id: 'b', text: 'The graphic\'s bindings point at device/point references that changed.', correct: true },
            { id: 'c', text: 'The new controller updates faster than the graphic\'s refresh can handle.' },
            { id: 'd', text: 'Graphics never survive a controller swap; rebuild them from scratch.' }
        ],
        explain: 'Graphics bind to specific references — device instance plus object/point identifiers. If the swap changed the device instance, or the point IDs/names came out different after the download, every binding that resolved before now dangles. Reusing the old device instance avoids most of this; where IDs still moved, the bindings get re-pointed. Stale values and ✗ marks are the binding layer telling you it can\'t find what it used to.',
        tags: ['controller-swap', 'software', 'graphics']
    },

    // ── Before you walk out: the operator at the graphic ──
    {
        type: 'mcq',
        id: 'prove-auto-before-walking-out',
        prompt: 'The last hour of a controller swap on an air handler in an occupied building, with the building\'s operator beside you at the graphic. The new controller\'s points read, the supply fan shows command ON and status ON, proven, and the operator is ready to call it done. Which check proves the fan is back under the new controller\'s command before you walk out?',
        choices: [
            { id: 'a', text: 'Read the BO\'s priority array, and confirm slot 16 is the slot winning.' },
            { id: 'b', text: 'Command it off, confirm the status follows, then release the command.', correct: true },
            { id: 'c', text: 'Meter the interposing relay\'s coil, and confirm its 24 V is there.' },
            { id: 'd', text: 'Trip the freeze stat, confirm the fan drops, then reset it at the unit.' }
        ],
        explain: 'Command ON with status ON is what Auto looks like on a healthy unit, and also what Hand looks like while the program wants the fan on: Hand wires the starter\'s coil around the BO and the interposing relay, and the status reports the running fan whatever the command says. On that readout, only a change tells them apart: command the fan off and in Auto the status follows it down, while in Hand it stays ON, the split that is Hand\'s signature; then release that command, an override like any other, and watch the sequence bring the fan back. The priority array cannot see a selector switch, 24 V on the relay coil proves the BO is commanding but not that the relay\'s contact runs the fan, and the freeze stat sits downstream of the HOA, so it drops the fan in Hand as surely as in Auto. On a swap the controls contractor makes sure everything is back in Auto before walking out, and for this fan that is the check that proves it.',
        learnMore: { href: '/education/start-stop-commands.html#hoa', label: 'Start/Stop Commands — HOA semantics' },
        tags: ['controller-swap', 'software', 'commissioning']
    },
    {
        type: 'gotcha',
        id: 'points-read-is-not-commissioned',
        prompt: 'New controller in, program downloaded, and the graphic shows every point live with believable numbers. The tech calls the swap done. What did they likely skip?',
        snippet: '<pre class="quiz-snippet">points on graphic:  all reading, values look sane ✓\nsequence verified:  ?\noverrides / priority: ?</pre>',
        choices: [
            { id: 'a', text: 'Nothing — points reading correctly means the swap is complete.' },
            { id: 'b', text: 'Verifying the sequence runs and re-checking commanded outputs.', correct: true },
            { id: 'c', text: 'Re-calibrating every sensor on the new controller against a reference.' },
            { id: 'd', text: 'Replacing the field wiring that was landed on the old controller.' }
        ],
        explain: 'Points reading values only proves the inputs are wired and scaled — it says nothing about whether the control logic does the right thing. You have to exercise the sequence: command outputs, watch the equipment respond, confirm interlocks and setpoints. And commandable outputs come up with their priority arrays reset — any operator override or hand-off that was holding a point before the swap is gone, and any slot you leave written will quietly fight the sequence. "It reads" is the start of commissioning, not the end.',
        learnMore: { href: '/education/bacnet-basics.html#priority-array', label: 'BACnet Basics — The priority array' },
        tags: ['controller-swap', 'software', 'commissioning']
    },

    // ── The morning after: the air balancer re-checks a box ──
    {
        type: 'gotcha',
        id: 'balancer-holds-damper-runs-backwards',
        prompt: 'The morning after a VAV box\'s controller was swapped, the air balancer is on site to re-check the box. You hold it at its minimum with its program\'s minimum-flow override point, then at its maximum by overriding the flow setpoint itself, and the balancer takes a hood reading at each hold. What does the record below say is wrong?',
        snippet: '<pre class="quiz-snippet">VAV-12 · CFM (m³/h)\nMIN HOLD  flow SP 200 (340)\n  damper  0 % command\n  box     1,050 (1,780)\n  hood    1,040 (1,770)\nMAX HOLD  flow SP 900 (1,530)\n  damper  100 % command\n  box     120 (200)\n  hood    120 (200)</pre>',
        choices: [
            { id: 'a', text: 'The new controller\'s K is off: its flow number is misleading the loop.' },
            { id: 'b', text: 'The override points never took: the zone loop is still running the box.' },
            { id: 'c', text: 'The damper is stroking backwards: its 0 % command drives it wide open.', correct: true },
            { id: 'd', text: 'The actuator\'s power was never re-landed: the damper cannot move at all.' }
        ],
        explain: 'Read the box\'s own flow against its command before doubting the measurement. At both holds the hood agrees with the box, so its flow number is honest: a K that needed trimming would leave the box sitting on its setpoint while the hood disagreed. The setpoints did go to 200 and 900 CFM (340 and 1,530 m³/h), so the overrides took, and the flow changed between holds, so the damper moves; it moves the wrong way, standing wide open on the 0 % command the loop sends when it wants less air and nearly shut on the 100 % it sends when it wants more. That is an actuator wired or configured for the wrong sense, the reversed action that commanding 0, 50 and 100 % and watching the damper is there to catch at checkout.',
        learnMore: { href: '/education/controls-commissioning.html#ccx-method', label: 'Controls Commissioning — The method, per point type' },
        tags: ['controller-swap', 'software', 'commissioning', 'balancing']
    }
];
