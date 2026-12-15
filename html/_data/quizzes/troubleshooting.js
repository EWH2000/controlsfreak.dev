// Question bank for the Troubleshooting field drill, exposed to Nunjucks
// as `quizzes['troubleshooting']`. See the sibling modbus-decoding.js
// header for the data-vs-template rationale.
//
// Field drill (no single paired lesson): symptom → most-likely-cause
// reasoning across the trade — BACnet/Modbus comms, hydronics, refrigerant,
// and VFDs. The skill being drilled is reading a symptom for what it rules
// IN and OUT, not memorizing one fix. Explanations are inline; learnMore
// points only at pages that exist and genuinely cover the concept behind
// the symptom.
//
// The bank is deliberately larger than the page's defaultCount (10):
// the engine samples an overflowing bank, so each run draws a
// different subset (buildQueue() in quiz-engine.js). Coverage runs
// symptom by symptom: a device that pings but won't discover from
// another subnet, a Modbus exception, a garbled float, low ΔT, an
// air-bound coil, superheat and subcooling read for direction, drives
// that trip on a start or run at zero hertz, and the change-one-thing
// habit. The questions added later each set two sources against each
// other, two lessons or two sections of one: a superheat point that
// wraps when its signed value is read unsigned (Modbus Decoding's
// signed and scaling sections against the abnormal readings of
// Superheat & Subcooling; its learnMore goes to the scaling section,
// where the signed-and-scaled misread is taught), a drive whose motor
// data still describes a motor that was replaced (the VFDs lesson's
// parameter groups against its fault table), and a pump whose new
// drive stops short of full speed under the balancing table's row for
// a pump at its high-speed limit (the parameter groups again, against
// Hydronic Balancing's diagnosis table).
//
// Others put the reader beside one person on one day of the job. On a
// first callback after turnover, a facility manager with front-end
// access shows you an air handler opening its hot-water valve under a
// running compressor with no alarm: the heating setpoint sits above the
// cooling setpoint and nothing on the machine is broken (the DDC
// Workbench's setpoints fold, the paragraph on two setpoints in a
// customer's hands). That page leaves the remedy a design judgement
// with no house answer, so the explain keys the diagnosis only, and the
// overlap is wide enough that no deadband convention changes it. On day
// 14 of functional testing, a commissioning agent's trend review finds
// every log full and holding only its first days: which end of the
// history survived names a log set to stop when full rather than one
// that overwrites its oldest record (the Trend Capacity Planner's Scope
// note, which carries no id, so its learnMore links the page; it does
// not repeat controls-commissioning's trend-buffer-wrap-hours, which
// assumes an overwriting log and computes how far back it reaches).

module.exports = [
    // ── Comms: BACnet won't discover ──────────────────────
    {
        type: 'mcq',
        id: 'bacnet-wont-discover-across-router',
        prompt: 'A new BACnet/IP controller is online and pingable from your laptop, but it never appears in a Who-Is discovery run from the supervisor on another subnet. Most likely cause?',
        choices: [
            { id: 'a', text: 'The controller\'s own configuration is at fault: its device instance is set wrong.' },
            { id: 'b', text: 'No BBMD or Foreign Device registration, so the Who-Is broadcast stops at the router.', correct: true },
            { id: 'c', text: 'The controller\'s MS/TP MAC address collides with another station\'s on the bus.' },
            { id: 'd', text: 'The Ethernet cable run to the controller is the wrong category.' }
        ],
        explain: 'Ping working proves IP <em>unicast</em> routing is fine — but BACnet discovery (Who-Is) rides on a <strong>broadcast</strong>, and a router won\'t forward a broadcast off its subnet. So a device can be perfectly reachable by ping yet invisible to discovery across the subnet boundary. The fix is a <strong>BBMD</strong> on each subnet (forwarding broadcasts to its peers) or registering the device as a <strong>Foreign Device</strong> to a BBMD. The "pingable but undiscoverable" signature points almost straight at the broadcast/BBMD layer, not at the device\'s own config.',
        learnMore: { href: '/education/bacnet-networking.html#bbmd', label: 'BACnet Networking — BBMDs & Foreign Devices' },
        tags: ['troubleshooting', 'bacnet', 'comms']
    },

    // ── Comms: Modbus exception response ──────────────────
    {
        type: 'mcq',
        id: 'modbus-exception-02',
        prompt: 'Polling a Modbus device, you get a valid response but the function code has its high bit set and the data byte is 0x02. The device is answering — what does that mean?',
        choices: [
            { id: 'a', text: 'The device dropped offline, and the flagged function code marks a poll to retry.' },
            { id: 'b', text: 'It\'s an exception response: 0x02 means "illegal data address".', correct: true },
            { id: 'c', text: 'The baud rate is mismatched, garbling the function code and the byte after it.' },
            { id: 'd', text: 'The CRC failed, and the high bit marks the frame as a line error.' }
        ],
        explain: 'The device <em>is</em> talking — that already rules out wiring, baud, and address-not-responding. A Modbus exception response echoes the function code with the <strong>high bit set</strong> (e.g. FC 03 → 0x83) and adds an exception code. <code>0x02</code> = <strong>illegal data address</strong>: usually an off-by-one (5-digit "40001" vs the zero-based 0x0000 on the wire) or a register simply not implemented in that map. <code>0x01</code> = illegal function, <code>0x03</code> = illegal data value. A getting-an-answer-but-it\'s-an-exception symptom points at your <em>request</em>, not the link.',
        learnMore: { href: '/education/modbus-decoding.html', label: 'Modbus Decoding' },
        tags: ['troubleshooting', 'modbus', 'comms']
    },

    // ── Comms: garbled Modbus / byte order ────────────────
    {
        type: 'mcq',
        id: 'modbus-float-garbled',
        prompt: 'A Modbus 32-bit float reads as a wildly wrong number — sometimes huge, sometimes tiny — but a nearby 16-bit integer on the same device reads correctly. Best first suspect?',
        choices: [
            { id: 'a', text: 'A failing CRC on the float registers only, while the integer\'s register reads clean.' },
            { id: 'b', text: 'A word/byte-order mismatch in assembling the float\'s two registers.', correct: true },
            { id: 'c', text: 'The device needs a firmware update to fix a bug in how it sends 32-bit values.' },
            { id: 'd', text: 'The float register is read-only.' }
        ],
        explain: 'A 16-bit value lives in one register and can\'t have a multi-register ordering problem, so its reading correctly tells you the link, baud, and addressing are fine. A 32-bit float spans <strong>two</strong> registers, and Modbus never standardized how to order them — big-endian, little-endian, and the two "byte-swapped" middle-endian variants all exist in the wild. Assemble the words in the order the device <em>didn\'t</em> use and you get garbage that\'s often plausible-looking magnitude-wise. The tell — multi-register values wrong, single-register values right — points straight at word/byte order, the most common Modbus integration bug.',
        learnMore: { href: '/education/modbus-decoding.html#byte-order', label: 'Modbus Decoding — byte order' },
        tags: ['troubleshooting', 'modbus', 'byte-order']
    },

    // ── Hydronics: chilled water won't hit setpoint ───────
    {
        type: 'mcq',
        id: 'chw-low-deltat-syndrome',
        prompt: 'A chilled-water plant can\'t hold setpoint at peak load even though the chillers aren\'t maxed, the pumps run flat-out, and return water comes back only a couple degrees warmer than supply. The classic name and cause?',
        choices: [
            { id: 'a', text: 'Refrigerant undercharge in the chillers, cutting the capacity each one can deliver.' },
            { id: 'b', text: 'Low-ΔT syndrome: coils pass more flow than design, so pumping runs out before tons do.', correct: true },
            { id: 'c', text: 'The chilled-water setpoint is simply too low for the plant to reach at peak load.' },
            { id: 'd', text: 'The cooling tower fans are undersized and can\'t reject the heat at peak load.' }
        ],
        explain: 'A narrow supply-to-return ΔT at high load is the signature of <strong>low-ΔT syndrome</strong>: the load side is returning water nearly as cold as it left, so the plant has to push enormous flow to deliver each ton, and it hits a pumping/flow limit long before a capacity limit. Usual culprits: three-way valves (or stuck-open two-ways) bypassing chilled water, coils fouled or undersized, and lost balance. The diagnostic is the ΔT itself — chillers not maxed + pumps maxed + tiny ΔT says "move the investigation to the load side and the valves," not "add chiller capacity."',
        learnMore: { href: '/education/balancing.html', label: 'Hydronic Balancing' },
        tags: ['troubleshooting', 'hydronics', 'chilled-water']
    },

    // ── Hydronics: air-bound coil ─────────────────────────
    {
        type: 'mcq',
        id: 'airbound-coil',
        prompt: 'One reheat coil at the top of a building delivers no heat. Its control valve is commanded and proven open, supply water to the branch is hot, but the coil itself stays cold. Most likely?',
        choices: [
            { id: 'a', text: 'The valve actuator has failed, and its feedback reads open while the valve is not.' },
            { id: 'b', text: 'The coil is air-bound: trapped air at a system high point blocks flow through it.', correct: true },
            { id: 'c', text: 'The hot-water setpoint is too low, so the water reaching the coil carries too little heat.' },
            { id: 'd', text: 'The pump is rotating backward.' }
        ],
        explain: 'Hot supply at the branch + a proven-open valve + a cold coil means water isn\'t actually <em>flowing through that coil</em>, and at a building high point the classic reason is <strong>trapped air</strong>. Air collects at system high points; an air pocket in or just upstream of the coil throttles or blocks flow even though the valve is wide open and hot water is available right there. Crack the coil\'s air vent until water comes; the heat usually returns immediately. The location (top of the building) plus "everything upstream is hot and open but the coil is cold" is what fingers air over a setpoint or pump problem.',
        learnMore: { href: '/education/balancing.html', label: 'Hydronic Balancing' },
        tags: ['troubleshooting', 'hydronics', 'air']
    },

    // ── Refrigerant: low superheat / flooding ─────────────
    {
        type: 'mcq',
        id: 'low-superheat-flooding',
        prompt: 'A DX system shows very low (near-zero) suction superheat and the compressor suction line is sweating/frosting hard and cold. What does this point to?',
        choices: [
            { id: 'a', text: 'Refrigerant undercharge, leaving too little liquid in the evaporator to absorb the load.' },
            { id: 'b', text: 'Overfeeding / flooding: too much liquid is reaching the evaporator outlet.', correct: true },
            { id: 'c', text: 'A dirty condenser coil that isn\'t rejecting enough heat.' },
            { id: 'd', text: 'A clogged liquid-line filter-drier restricting the feed to the evaporator.' }
        ],
        explain: 'Superheat is how many degrees the suction gas is above its saturation temperature — it\'s the safety margin proving the refrigerant fully boiled to vapor before reaching the compressor. <strong>Low/near-zero superheat</strong> means liquid is making it to the evaporator outlet (and toward the compressor): the metering device is overfeeding, or the system is overcharged. That\'s a <em>flooding</em> condition, and liquid slugging is how compressors die. Contrast with <em>high</em> superheat (starved evaporator — undercharge or a restriction). The reasoning: superheat reads the evaporator\'s feed, so low = too much liquid, high = too little.',
        learnMore: { href: '/education/superheat-subcooling.html', label: 'Superheat & Subcooling' },
        tags: ['troubleshooting', 'refrigerant', 'superheat']
    },

    // ── Refrigerant: high subcooling / overcharge ─────────
    {
        type: 'mcq',
        id: 'high-subcooling-overcharge',
        prompt: 'A DX system\'s liquid-line subcooling is much HIGHER than spec and head pressure is elevated. Most likely?',
        choices: [
            { id: 'a', text: 'Undercharge — not enough refrigerant, starving the evaporator of liquid.' },
            { id: 'b', text: 'Overcharge (or a liquid-line restriction): excess liquid backs up in the condenser.', correct: true },
            { id: 'c', text: 'A stuck-open metering device feeding too much refrigerant to the evaporator.' },
            { id: 'd', text: 'Low indoor airflow, dropping the evaporator load faster than the metering device can throttle.' }
        ],
        explain: 'Subcooling measures how far the liquid leaving the condenser is below its saturation temperature — it tells you how much of the condenser is backed up with liquid. <strong>High subcooling + high head pressure</strong> says too much liquid is stacking in the condenser. Overcharge is the obvious cause; a restriction in the liquid line downstream is the less obvious one, since it backs liquid up into the condenser and raises head pressure too. <em>Low</em> subcooling points the other way: undercharge, or a condenser not rejecting enough heat. Reading superheat and subcooling together localizes the fault: superheat watches the evaporator feed, subcooling watches the condenser — one undercharge symptom shows on both (high superheat, low subcooling), and the two numbers cross-check each other.',
        learnMore: { href: '/education/superheat-subcooling.html', label: 'Superheat & Subcooling' },
        tags: ['troubleshooting', 'refrigerant', 'subcooling']
    },

    // ── Refrigerant over Modbus: a superheat that wraps (gotcha) ──
    {
        type: 'gotcha',
        id: 'superheat-wraps-over-modbus',
        prompt: 'A packaged unit\'s points reach the BMS over Modbus. Its superheat point, in °F, has shown believable values all morning; now, with the compressor still running, it reads as below. What is the reading most likely telling you?',
        snippet: '<pre class="quiz-snippet">RTU-3 via Modbus\ncompressor:  running\nsuperheat:   6553.2\nread as:     UINT16\nscale:       0.1</pre>',
        choices: [
            { id: 'a', text: 'A garbled poll: no superheat runs that high, so log it for the integrator and move on.' },
            { id: 'b', text: 'The point is typed wrong in the integration: retype it, and the unit itself is fine.' },
            { id: 'c', text: 'Superheat has slipped below zero: on a running unit, that\'s an emergency direction.', correct: true },
            { id: 'd', text: 'Superheat is far above any target: the coil is starved, so go looking for an undercharge.' }
        ],
        explain: '<code>6553.2</code> is a raw <code>65532</code> with the 0.1 scale applied, the near-65535 signature of a negative number read as unsigned: superheat is a signed delta that can go below zero, so the point wants INT16, and read signed it is 65532 − 65536 = −4, a superheat of −0.4 °F (−0.2 °C). Retyping the point is right but not the end of it: on a running system a negative superheat is an emergency direction, because liquid may be getting past the evaporator toward the compressor. A starved coil reads high and believable, not a wrapped number, and filing this as a glitch throws away the one reading that matters.',
        learnMore: { href: '/education/modbus-decoding.html#scaling', label: 'Modbus Decoding — Scaling and engineering units' },
        tags: ['troubleshooting', 'modbus', 'superheat']
    },

    // ── VFD: overcurrent on accel (gotcha) ────────────────
    {
        type: 'gotcha',
        id: 'vfd-overcurrent-accel',
        prompt: 'A VFD on a big supply fan trips on overcurrent every time it starts, but runs fine if you can nurse it up to speed. The motor and load are known good. What\'s the first parameter to look at?',
        snippet: '<pre class="quiz-snippet">fault:       OC / overcurrent\nwhen:        during acceleration only\nat speed:    runs fine, normal amps\naccel time:  3 s  ← for a high-inertia fan\ncurrent limit / accel-time param:  ?</pre>',
        choices: [
            { id: 'a', text: 'The motor is undersized for the fan; replace it with a larger one.' },
            { id: 'b', text: 'The acceleration time is too short for the fan\'s inertia.', correct: true },
            { id: 'c', text: 'The incoming supply voltage is too high, pushing the drive past its trip threshold.' },
            { id: 'd', text: 'The carrier frequency is set too low.' }
        ],
        explain: 'Tripping <em>only on acceleration</em> while running fine at speed points at the ramp, not the motor. A large fan wheel has a lot of <strong>inertia</strong>; forcing it from stop to full speed in too few seconds demands a big torque — and therefore a big current — spike that hits the drive\'s overcurrent limit. Lengthening the <strong>acceleration time</strong> (and confirming the current-limit parameter is sane) lets the drive bring the wheel up gently within its current budget. "Runs fine once it\'s there" is the giveaway that capacity is adequate and the problem is the transient, i.e. a tuning parameter — not a hardware swap.',
        learnMore: { href: '/education/vfds.html', label: 'VFDs' },
        tags: ['troubleshooting', 'vfd', 'drives']
    },

    // ── VFD: overcurrent after a motor swap ───────────────
    {
        type: 'mcq',
        id: 'motor-swap-stale-motor-data',
        prompt: 'A supply fan\'s failed motor was replaced last week with a healthy motor, the closest match the supplier had in stock. Since then its drive has tripped on overcurrent at modest load, long after the fan reached speed. Which is the likeliest cause?',
        choices: [
            { id: 'a', text: 'A drive cooling fan that has quit, letting the drive\'s heatsink run hot.' },
            { id: 'b', text: 'The drive\'s motor data, still describing the motor that came out.', correct: true },
            { id: 'c', text: 'Line voltage that sags each time the new motor picks up its load.' },
            { id: 'd', text: 'An accel ramp too short to bring the new motor\'s rotor up to speed.' }
        ],
        explain: 'The drive sizes its current limit, and the model it builds of the motor, from motor data someone copied in off the nameplate: full-load amps, rated voltage, frequency and speed. That data is entered once at commissioning and rarely touched again, so after a swap to a motor that is only a close match it still describes the one that came out, and wrong motor data is one of the usual causes of an overcurrent trip at modest load (the other way it goes wrong is a drive that quietly cooks the motor). An overheating drive trips its own category, drive overtemp, and a sagging line trips undervoltage. A ramp that is too short trips during acceleration, and these trips come long after the fan is up to speed.',
        learnMore: { href: '/education/vfds.html#parameter-groups', label: 'VFDs — The Parameter Groups Every Drive Has' },
        tags: ['troubleshooting', 'vfd', 'drives']
    },

    // ── VFD: run command vs speed reference ───────────────
    {
        type: 'mcq',
        id: 'vfd-runs-at-zero-speed',
        prompt: 'A VFD shows "Run" and no faults, but the motor doesn\'t turn. Output frequency reads 0.0 Hz. The BAS proof-of-run input is satisfied. What\'s wrong?',
        choices: [
            { id: 'a', text: 'The motor is seized: a locked rotor the drive can\'t turn.' },
            { id: 'b', text: 'The run command is present but the speed reference is 0.', correct: true },
            { id: 'c', text: 'The drive needs a power cycle to reset its start logic.' },
            { id: 'd', text: 'The BAS proof-of-run input is miswired.' }
        ],
        explain: 'A drive takes two independent commands: a <strong>run/enable</strong> (start) and a <strong>speed reference</strong> (how fast). They come from different places — run might be a hardwired contact or a BACnet binary, while the reference is a 0-10 V / 4-20 mA / network analog. A drive can be commanded to run and faithfully run at <em>0 Hz</em> because its speed reference is zero or missing — and a proof-of-run that just watches the run relay will happily report "running." The fix is to check the <em>reference</em> source and value, not the start logic. This run-vs-reference split is the single most common "it says it\'s on but nothing moves" trap on drives.',
        learnMore: { href: '/education/vfds.html#run-vs-speed', label: 'VFDs — run command vs speed reference' },
        tags: ['troubleshooting', 'vfd', 'drives']
    },

    // ── VFD × hydronics: a pump short of full speed (gotcha) ──
    {
        type: 'gotcha',
        id: 'new-drive-short-of-full-speed',
        prompt: 'A heating-water pump\'s drive was replaced last month. Since then the top floors run cold on winter mornings, when the BMS drives the pump\'s speed reference to 100 % and the index-circuit DP still sits below setpoint. What do the readings below point to first?',
        snippet: '<pre class="quiz-snippet">HW PUMP DRIVE (new)\nspeed ref:    100 %\noutput:       45.0 Hz\nindex DP:     below setpoint\nnear floors:  comfortable\nfar floors:   cold</pre>',
        choices: [
            { id: 'a', text: 'Flow distribution: the near floors take more than design and starve the far ones.' },
            { id: 'b', text: 'The new drive\'s setup: at a 100 % command it stops at 45 Hz, short of full speed.', correct: true },
            { id: 'c', text: 'The system curve: the work last month moved it, so the old balance is now void.' },
            { id: 'd', text: 'Air at the high point: the top-floor coils are air-bound and pass little water.' }
        ],
        explain: 'At a 100 % command the BMS is asking for all the pump has, which across the line is 60 Hz in the U.S., and this drive stops at 45. Where a drive tops out is its own setup, not the water\'s: the references-and-sources group holds the maximum frequency, the scaling that maps an analog command to a Hz range, and the speed-reference source. Held short of speed the pump makes less pressure, so the far floors, the loads most vulnerable when system pressure drops, starve first, and that is why it reads like a classic unbalanced loop. The balancing table\'s pump-at-its-high-speed-limit row takes that limit to be the pump\'s real one, its after-maintenance row is about work on what the water flows through, which a drive is not, and air in a coil can\'t cap a pump at 45 Hz: set the drive right before anyone re-walks the riser with a manometer.',
        learnMore: { href: '/education/vfds.html#parameter-groups', label: 'VFDs — The Parameter Groups Every Drive Has' },
        tags: ['troubleshooting', 'vfd', 'hydronics']
    },

    // ── Front end: two setpoints in a customer's hands (gotcha) ──
    {
        type: 'gotcha',
        id: 'crossed-setpoints-after-turnover',
        prompt: 'Your first callback since turnover: you are at an air handler\'s graphic with the facility manager, who has had front-end access since turnover day. The space feels fine and nothing is in alarm, but the readout below has them worried. What is it telling you?',
        snippet: '<pre class="quiz-snippet">AHU-1           no alarms\nSUPPLY FAN      ON, proven\nHW VALVE CMD    open\nCLG STG 1 CMD   ON\nSPACE    71.0 °F (21.7 °C)\nHTG SP   76.0 °F (24.4 °C)\nCLG SP   66.0 °F (18.9 °C)</pre>',
        choices: [
            { id: 'a', text: 'A failed space sensor: the program is answering a temperature that\'s wrong.' },
            { id: 'b', text: 'A hot-water valve leaking through: cooling is fighting heat nobody asked for.' },
            { id: 'c', text: 'Crossed setpoints: heating is set above cooling, so both calls are honest.', correct: true },
            { id: 'd', text: 'A welded compressor relay: the stage stays on against the program\'s call.' }
        ],
        explain: 'Every command on that screen is doing what its own setpoint asks: a 71 °F (21.7 °C) space is well under the 76 °F (24.4 °C) heating setpoint, so the hot-water valve opens, and well over the 66 °F (18.9 °C) cooling setpoint, so the compressor runs. The setpoints are crossed, which happens more often than you would think once both sit on a front end, sometimes on purpose: cooling means cold, the reasoning goes, so its number belongs on the bottom, but a cooling setpoint is the temperature above which cooling starts, not a temperature the cooling makes. Nothing on the machine is broken: the valve and the stage are both <em>commanded</em> on, which rules out a valve leaking past a closed command and a relay stuck past an off one, and the space reading agrees with a room that feels fine. How to set that front end up from here has no house answer; it is a design judgement that turns on who uses it and how well they know it.',
        learnMore: { href: '/simulators/ddc-workbench.html#ddcw-fold-setpoints', label: 'DDC Workbench — Setpoints and the customer\'s hands' },
        tags: ['troubleshooting', 'ahu', 'configuration']
    },

    // ── Commissioning: which end of a full trend log survived (gotcha) ──
    {
        type: 'gotcha',
        id: 'full-trend-log-kept-first-days',
        prompt: 'Day 14 of functional testing. The commissioning agent sits down with you to review the air handler\'s BACnet trend logs and finds every one reads like the readout below. What decided that the logs kept the start of the test rather than its latest days?',
        snippet: '<pre class="quiz-snippet">TODAY         day 14\nEVERY AHU-1 TREND LOG:\n  interval    5 min\n  records     1000 of 1000\n  oldest      day 1  08:00\n  newest      day 4  19:15\nCONTROLLER    no restarts</pre>',
        choices: [
            { id: 'a', text: 'The logs overwrite when full: the early days are the records they kept.' },
            { id: 'b', text: 'The logs are set to stop when full: each recorded from empty, then quit.', correct: true },
            { id: 'c', text: 'The 5-minute interval: it ran every log through its whole buffer by day 4.' },
            { id: 'd', text: 'A controller restart on day 4: it came back with every log disabled.' }
        ],
        explain: 'A full log does one of two things, and its <code>Stop_When_Full</code> property decides which: stop logging, or carry on by overwriting its oldest record. A log that overwrites always holds the newest stretch, so on day 14 it would run up to day 14 and reach back as far as its records go; these hold day 1 to day 4, every one at its full count with nothing since, which is a log that recorded from empty until it filled and then stopped. The interval, with the record count, sets how many days a full log covers in either mode, not which end of the test it keeps, and a controller with no restarts rules a restart out.',
        learnMore: { href: '/tools/trend-capacity-planner.html', label: 'Trend Capacity Planner' },
        tags: ['troubleshooting', 'commissioning', 'trends']
    },

    // ── Method: change-one-thing discipline ───────────────
    {
        type: 'tf',
        id: 'change-one-thing',
        prompt: 'When chasing an intermittent fault, changing several settings at once gets you to a fix faster than changing one variable at a time.',
        answer: false,
        explain: 'Change <strong>one variable at a time</strong>. Flip three settings together and the symptom clears, and you\'ve learned nothing — you don\'t know which change mattered, you can\'t undo just the unnecessary ones, and you may have introduced a second latent problem masked by the first being fixed. Worse on an <em>intermittent</em> fault, where the thing might have not-happened on its own and you\'d credit the wrong change. Single-variable changes with a moment to observe between them are slower per step but far faster to a real root cause — and they leave you able to put back everything that wasn\'t the problem.',
        tags: ['troubleshooting', 'method', 'workflow']
    }
];
