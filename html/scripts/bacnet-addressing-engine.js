// ──────────────────────────────────────────────────────────────────────
// bacnet-addressing-engine.js — the checks behind
// /tools/bacnet-addressing-planner.html: read a pasted BACnet device list
// (name, device instance, network number, MAC address) and report, in
// words, what these checks find (each finding's `code` in brackets):
//   - a device instance not written as a whole number in plain digits
//     [instance-nan], outside 0 to 4194302 [instance-range], or the
//     reserved 4194303 [instance-reserved];
//   - a network number not written as a whole number in plain digits
//     [network-nan], outside 1 to 65534 [network-range], or 0
//     [network-local] or 65535 [network-broadcast];
//   - a MAC address read as neither MS/TP nor BACnet/IP
//     [mac-unrecognised], the MS/TP broadcast address 255
//     [mac-broadcast], or an MS/TP address from 128 to 254 [mac-slave];
//   - a BACnet/IP MAC address on UDP port 0, or with the IPv4 address
//     0.0.0.0 or 255.255.255.255, one finding for each [mac-ip-special];
//   - a device instance on more than one row, anywhere in the list
//     [instance-duplicate];
//   - a MAC address on more than one row of one network number
//     [mac-duplicate];
//   - a network number carrying both MS/TP and BACnet/IP addresses
//     [network-mixed];
//   - a name on more than one row, spelled exactly the same (names that
//     differ only in case are not matched) [name-duplicate];
//   - a row with an empty cell among the four [missing-cell], or with a
//     non-empty cell past the fourth [extra-cells];
//   - a first line read as a header row and skipped [header-skipped];
//   - per MS/TP network, a summary: the devices with a valid MS/TP
//     address, the lowest and highest address in use, and the unused
//     addresses from 0 up to the highest one in use from 0 to 127
//     [mstp-summary].
//
// Loaded as a *classic* script (no type="module"), same convention as
// /scripts/bus-isolation-engine.js and /scripts/point-arbitration.js: the
// page adds
//
//     <script src="/scripts/bacnet-addressing-engine.js"></script>
//
// inside its {% block scripts %}, BEFORE its own inline IIFE, and reaches
// the API through the window.BacnetAddressing global — the only global
// this file creates. The 11ty build copies it through unchanged.
//
// PURE — no DOM, no storage, no timers, no clock, no Math.random. Every
// result is a function of the text passed in, so the Node spec
// (tests/bacnet-addressing-engine.spec.js) can check any list the page can
// be given. The page owns the textarea, the rendering and the export
// buttons and nothing else: every finding, every row status and every
// line of the CSV is decided here.
//
// ── THE API ──────────────────────────────────────────────────────────
//
//   BacnetAddressing.check(text) → report
//       The one call the page makes, on every input event. `report`:
//         empty       true when the text holds no device rows (blank, or a
//                     header row alone). The page mutes its outputs.
//         delimiter   'tab' | 'comma' | 'semicolon' | null (no delimiter
//                     found: every line is a single cell).
//         header      null, or { line, cell } for a first line skipped as
//                     a header row (`cell` is its instance cell).
//         devices     one entry per device row, in input order:
//                       { line, cells: [name, instance, network, mac],
//                         severity: 'ok' | 'note' | 'warning' | 'error',
//                         status: 'OK' or 'Error: …; Warning: …' }
//                     `cells` are the four cells as entered (trimmed;
//                     a missing cell is ''). `line` is 1-based and counts
//                     the lines as typed, blank ones included; a line the
//                     box wraps on screen is still one line.
//         findings    [{ severity, code, lines: [n…], text }], errors
//                     first, then warnings, then notes; within a
//                     severity, by first line. `code` is one of CODES.
//         counts      { error, warning, note } — findings per severity.
//         verdict     'empty' | 'ok' | 'warn' | 'error'
//         verdictText the sentence the verdict pill shows ('' when empty).
//         networks    per valid network number, ascending:
//                       { number, kind: 'mstp' | 'bip' | 'mixed',
//                         devices, lowest, highest, highestMaster,
//                         unused: [[from, to]…] }
//                     lowest/highest/highestMaster/unused are MS/TP-only
//                     (null on a 'bip' or 'mixed' network).
//
//   BacnetAddressing.parse(text) → { delimiter, header, rows }
//       The reading step on its own. rows: [{ line, cells, extra }] where
//       `cells` always has four entries and `extra` counts the NON-EMPTY
//       cells past the fourth (an empty one, such as the trailing tab of
//       a spreadsheet paste or a trailing comma, is not counted); in this
//       tool's own export, the cells past its Status column (READING
//       RULES).
//   BacnetAddressing.readInstance(cell) / readNetwork(cell) / readMac(cell)
//       Classify one cell: { state, value, … }. See each function.
//   BacnetAddressing.toCsv(report) → string
//       The checked list as RFC 4180 CSV: a UTF-8 byte-order mark, a
//       header row, then one row per device — its line number (the same
//       number the findings and the on-screen table give), the four cells
//       as entered, and the status. CRLF after every record. A field
//       holding a comma, a quote, CR or LF is quoted, with quotes doubled.
//       A cell starting with = + - or @ gets a leading single quote first,
//       so a spreadsheet shows it as text instead of running it as a
//       formula.
//   BacnetAddressing.toTsv(report) → string
//       The same rows, tab-separated, LF line ends, for the clipboard. The
//       same formula guard applies (a paste runs formulas as readily as a
//       CSV import does); a tab, CR or LF inside a cell becomes a space.
//   BacnetAddressing.EXAMPLE
//       A made-up list (synthetic names, private-range addresses) that
//       produces every finding in CODES. The page's "Load example" button.
//
// ── WHAT IS CHECKED, AND WHERE EACH FACT COMES FROM ──────────────────
// Every BACnet fact in a finding below is carried by one of the site's
// own pages, or is a range or a rule ASHRAE 135 itself defines:
//   - device instance 0 to 4194302, unique across the whole internetwork
//     (education/bacnet-networking.html, "Three addresses, one device");
//     4194303 is the unassigned/wildcard instance
//     (tools/bacnet-ip-converter.html, Object ID tab);
//   - network numbers 1 to 65534; 0 is the local network, 65535 the
//     broadcast network (bacnet-networking.html, same list); a network
//     number names one data link — one MS/TP bus or one BACnet/IP UDP
//     broadcast domain (same item);
//   - an MS/TP MAC is one byte; 0 to 127 are the masters that pass the
//     token, and a MAC only has to be unique on its own segment
//     (education/bacnet-mstp.html, "Two addresses…"); 128 to 254 are
//     slave addresses and 255 is the MS/TP broadcast address (the
//     standard's ranges);
//   - a BACnet/IP MAC is the IPv4 address plus the UDP port, default
//     47808 (bacnet-networking.html; tools/bacnet-ip-converter.html), so
//     an address written without a port is read as port 47808, and the
//     same IP on two ports is two different MACs;
//   - the MS/TP note's one "why" sentence draws on the lesson, in this
//     file's words rather than a quotation: a token holder polls the
//     addresses between itself and the next known master, and never
//     polls above its own Max_Master (bacnet-mstp.html, "The token ring");
//   - the Object_Name of a Device object (the device's BACnet name) is
//     unique across the whole internetwork (the standard's rule). The
//     name finding states it as a condition, because the name column
//     may hold some other label.
// The [mac-ip-special] warning states IP facts, not BACnet facts, so no
// site page or BACnet rule stands behind it: UDP port 0 is reserved and
// is not a usable port, 0.0.0.0 is the unspecified address and
// 255.255.255.255 the limited-broadcast address. It says what the
// address is and nothing about what a device does with it.
// Nothing here says how a site should be numbered or what a technician
// should do first: the tool reports what the list shows and stops.
//
// ── READING RULES ────────────────────────────────────────────────────
//   - Lines split on CRLF, CR or LF. A line break always ends a row,
//     even inside quotes (a device list has no multi-line cells; an
//     unclosed quote runs to the end of its line).
//   - The delimiter is chosen once per text (for this tool's own export,
//     see the last rule): tab if any line has a tab outside quotes (a
//     spreadsheet paste); otherwise comma or semicolon, whichever splits
//     more lines into a four-cell row (then whichever appears on more
//     lines; a tie goes to comma). A line is a four-cell row when it has
//     four cells or more and nothing in the cells past the fourth, so a
//     delimiter closing each line does not count against it.
//   - A field that opens with a double quote is a quoted field: the
//     delimiter inside it is text and "" is one quote.
//   - A line whose cells are all blank is skipped (a spreadsheet's empty
//     row pastes as bare tabs).
//   - The first non-blank line is a header row, and skipped, when its
//     instance cell is not blank and is not a number. The report says so
//     in a note, quoting that cell, because a typo in a first device row
//     can look the same.
//   - A list whose first non-blank line is CSV_HEADER, split by tab or
//     by comma, is this tool's own export (toTsv, toCsv) pasted back, and
//     reads as the same devices: that line sets the delimiter and is the
//     header row, the Line and Status columns are not read, and the
//     quote the formula guard put before a leading = + - or @ comes off.
//     Every row of such a list is read in the export's columns. From the
//     copied table, a cell that held a tab, CR or LF (each made a space)
//     or that opens with a double quote does not come back as entered;
//     from either export, nor does one entered with a quote already
//     before a leading = + - or @, which loses it.
// ──────────────────────────────────────────────────────────────────────

'use strict';

const BacnetAddressing = (function () {
    'use strict';

    const INSTANCE_MAX = 4194302;
    const INSTANCE_RESERVED = 4194303;
    const NETWORK_MIN = 1;
    const NETWORK_MAX = 65534;
    const NETWORK_LOCAL = 0;
    const NETWORK_BROADCAST = 65535;
    const MSTP_MASTER_MAX = 127;
    const MSTP_MAX = 254;
    const MSTP_BROADCAST = 255;
    const BIP_DEFAULT_PORT = 47808;
    const PORT_MAX = 65535;

    // Column names, as the CSV header and the missing-cell findings say them.
    const COLUMNS = ['name', 'device instance', 'network number', 'MAC address'];
    const CSV_HEADER = ['Line', 'Name', 'Device instance', 'Network number', 'MAC address', 'Status'];

    const CODES = [
        'instance-nan', 'instance-range', 'instance-reserved', 'instance-duplicate',
        'network-nan', 'network-range', 'network-local', 'network-broadcast',
        'mac-broadcast', 'mac-unrecognised', 'mac-duplicate',
        'mac-slave', 'mac-ip-special', 'missing-cell', 'extra-cells', 'network-mixed',
        'name-duplicate', 'mstp-summary', 'header-skipped',
    ];

    const SEVERITY_RANK = { error: 3, warning: 2, note: 1, ok: 0 };
    const SEVERITY_WORD = { error: 'Error', warning: 'Warning', note: 'Note' };

    // ── Small text helpers ──────────────────────────────────────────

    function plural(n, one, many) {
        return n + ' ' + (n === 1 ? one : (many || one + 's'));
    }

    // 'a' · 'a and b' · 'a, b and c'
    function joinAnd(items) {
        if (items.length <= 1) return items.join('');
        return items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
    }

    function capitalise(s) {
        return s.charAt(0).toUpperCase() + s.slice(1);
    }

    // "line 3 (AHU-1)", or "line 3" when the row has no name.
    function lineRef(dev) {
        const name = dev.cells[0];
        return 'line ' + dev.line + (name ? ' (' + name + ')' : '');
    }

    // Unused-address runs as words: [[0,0],[3,3],[10,22]] → "0, 3 and 10 to 22".
    // A run of two is written as its two numbers.
    function runsText(runs) {
        const parts = [];
        for (const [a, b] of runs) {
            if (a === b) parts.push(String(a));
            else if (b === a + 1) { parts.push(String(a)); parts.push(String(b)); }
            else parts.push(a + ' to ' + b);
        }
        return joinAnd(parts);
    }

    // ── Reading ─────────────────────────────────────────────────────

    const DELIMS = { tab: '\t', comma: ',', semicolon: ';' };

    function splitLines(text) {
        return String(text == null ? '' : text).split(/\r\n|\r|\n/);
    }

    // Quote-aware split of one line. A field is quoted only when its first
    // non-space character is a double quote; inside it the delimiter is
    // text and "" is a literal quote. Characters after the closing quote,
    // up to the next delimiter, are kept (lenient, like a spreadsheet).
    function splitCells(line, delim) {
        const cells = [];
        let cur = '';
        let inQuote = false;
        let quoted = false;
        for (let i = 0; i < line.length; i++) {
            const c = line[i];
            if (inQuote) {
                if (c === '"') {
                    if (line[i + 1] === '"') { cur += '"'; i++; }
                    else inQuote = false;
                } else {
                    cur += c;
                }
            } else if (c === '"' && !quoted && cur.trim() === '') {
                inQuote = true;
                quoted = true;
                cur = '';
            } else if (delim !== null && c === delim) {
                cells.push(cur);
                cur = '';
                quoted = false;
            } else {
                cur += c;
            }
        }
        cells.push(cur);
        return cells.map((s) => s.trim());
    }

    // How many times `ch` occurs outside double-quoted fields.
    function countOutside(line, ch) {
        return splitCells(line, ch).length - 1;
    }

    function detectDelimiter(lines) {
        if (lines.some((l) => countOutside(l, '\t') > 0)) return 'tab';
        let best = null;
        let bestFour = 0;
        let bestAny = 0;
        for (const name of ['comma', 'semicolon']) {
            const ch = DELIMS[name];
            let four = 0;
            let any = 0;
            for (const l of lines) {
                const cells = splitCells(l, ch);
                if (cells.length > 1) any++;
                // Four cells or more, with nothing in the cells past the
                // fourth: the rule parse() uses for extra cells. Counting
                // exactly four cells would score "Fan, roof;1;1;1;" as no
                // row at all by semicolon (it is five cells, the last one
                // empty), and the commas in the names would win.
                if (cells.length >= 4 && cells.slice(4).every((c) => c === '')) four++;
            }
            if (any === 0) continue;
            if (best === null || four > bestFour || (four === bestFour && any > bestAny)) {
                best = name;
                bestFour = four;
                bestAny = any;
            }
        }
        return best;
    }

    // A "number" for header detection: anything a reader would call one
    // (signed, decimal, exponent). Deliberately wider than readInstance's
    // whole-number rule, so "1001.5" in a first row is checked as a device,
    // not skipped as a header.
    const NUMBERISH = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;

    // This tool's own export opens with CSV_HEADER (see READING RULES):
    // the delimiter that splits a line into exactly that, or null.
    function exportDelimiter(raw) {
        for (const name of ['tab', 'comma']) {
            const cells = splitCells(raw, DELIMS[name]);
            if (cells.length === CSV_HEADER.length && cells.every((c, k) => c === CSV_HEADER[k])) return name;
        }
        return null;
    }

    // Undo guardFormula: the quote it put before a leading = + - or @.
    function unguard(cell) {
        return cell.replace(/^'(?=[=+\-@])/, '');
    }

    function parse(text) {
        const lines = splitLines(text);
        const filled = [];
        lines.forEach((raw, i) => {
            if (raw.trim() !== '') filled.push({ line: i + 1, raw });
        });
        const exported = filled.length ? exportDelimiter(filled[0].raw) : null;
        const delimiter = exported || detectDelimiter(filled.map((f) => f.raw));
        const delim = delimiter === null ? null : DELIMS[delimiter];
        // In an export the four cells follow its Line column, and only the
        // cells past its Status column are extra.
        const first = exported ? 1 : 0;
        const past = exported ? CSV_HEADER.length : 4;
        const rows = [];
        let header = null;
        for (const f of filled) {
            const all = splitCells(f.raw, delim);
            if (all.every((c) => c === '')) continue;
            if (rows.length === 0 && header === null) {
                const inst = all.length > first + 1 ? all[first + 1] : '';
                if (inst !== '' && !NUMBERISH.test(inst)) {
                    header = { line: f.line, cell: inst };
                    continue;
                }
            }
            const cells = [0, 1, 2, 3].map((k) => {
                const c = first + k < all.length ? all[first + k] : '';
                return exported ? unguard(c) : c;
            });
            // Only a cell with something in it counts: a trailing delimiter
            // (a spreadsheet's trailing tab, a trailing comma) is not data.
            const extra = all.slice(past).filter((c) => c !== '').length;
            rows.push({ line: f.line, cells, extra });
        }
        return { delimiter, header, rows };
    }

    // ── Classifying one cell ────────────────────────────────────────

    const WHOLE = /^[+-]?\d+$/;

    // state: 'missing' | 'nan' (not plain digits: '1.0', '1e3' and '0x10'
    // are 'nan' too, whatever number they stand for) | 'range' (outside
    // 0..4194302, but not 4194303) | 'reserved' (4194303) | 'ok'.
    function readInstance(cell) {
        const s = String(cell == null ? '' : cell).trim();
        if (s === '') return { state: 'missing', value: null };
        if (!WHOLE.test(s)) return { state: 'nan', value: null };
        const v = Number(s);
        if (v === INSTANCE_RESERVED) return { state: 'reserved', value: v };
        if (v < 0 || v > INSTANCE_MAX) return { state: 'range', value: v };
        return { state: 'ok', value: v };
    }

    // state: 'missing' | 'nan' | 'local' (0) | 'broadcast' (65535) |
    // 'range' (any other value outside 1..65534) | 'ok'.
    function readNetwork(cell) {
        const s = String(cell == null ? '' : cell).trim();
        if (s === '') return { state: 'missing', value: null };
        if (!WHOLE.test(s)) return { state: 'nan', value: null };
        const v = Number(s);
        if (v === NETWORK_LOCAL) return { state: 'local', value: v };
        if (v === NETWORK_BROADCAST) return { state: 'broadcast', value: v };
        if (v < NETWORK_MIN || v > NETWORK_MAX) return { state: 'range', value: v };
        return { state: 'ok', value: v };
    }

    const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?::(\d{1,5}))?$/;

    // state: 'missing' | 'mstp' (0..127) | 'mstp-slave' (128..254) |
    // 'mstp-broadcast' (255) | 'bip' (IPv4, optional :port) |
    // 'unrecognised'. `key` is the comparison form for duplicate checks
    // (null unless the address can be assigned or warned about):
    // 'm<n>' for MS/TP, 'b<a.b.c.d>:<port>' for BACnet/IP with the port
    // defaulted to 47808. `display` is the address as findings print it.
    // A 'bip' result also carries its parts: `ip` ('a.b.c.d') and `port`.
    function readMac(cell) {
        const s = String(cell == null ? '' : cell).trim();
        if (s === '') return { state: 'missing', value: null, key: null, display: '' };
        if (/^\d+$/.test(s)) {
            const n = Number(s);
            const display = String(n);
            if (n <= MSTP_MASTER_MAX) return { state: 'mstp', value: n, key: 'm' + n, display };
            if (n <= MSTP_MAX) return { state: 'mstp-slave', value: n, key: 'm' + n, display };
            if (n === MSTP_BROADCAST) return { state: 'mstp-broadcast', value: n, key: null, display };
            return { state: 'unrecognised', value: null, key: null, display: s };
        }
        const m = IPV4.exec(s);
        if (m) {
            const octets = m.slice(1, 5).map(Number);
            const portGiven = m[5] !== undefined;
            const port = portGiven ? Number(m[5]) : BIP_DEFAULT_PORT;
            if (octets.every((o) => o <= 255) && port <= PORT_MAX) {
                const ip = octets.join('.');
                const addr = ip + ':' + port;
                return { state: 'bip', value: addr, key: 'b' + addr, display: addr, portGiven, ip, port };
            }
        }
        return { state: 'unrecognised', value: null, key: null, display: s };
    }

    // ── Checking ────────────────────────────────────────────────────

    function check(text) {
        const parsed = parse(text);
        const findings = [];
        const devices = parsed.rows.map((r) => ({
            line: r.line,
            cells: r.cells,
            extra: r.extra,
            issues: [],
            inst: readInstance(r.cells[1]),
            net: readNetwork(r.cells[2]),
            mac: readMac(r.cells[3]),
        }));

        const add = (severity, code, devs, text) => {
            findings.push({ severity, code, lines: devs.map((d) => d.line), text });
        };
        const flag = (dev, severity, short) => dev.issues.push({ severity, short });

        // Header row, said out loud.
        if (parsed.header) {
            findings.push({
                severity: 'note',
                code: 'header-skipped',
                lines: [parsed.header.line],
                text: 'Line ' + parsed.header.line + ' was read as a header row and skipped: its device ' +
                    'instance cell, “' + parsed.header.cell + '”, is not written as a whole number in plain digits.',
            });
        }

        // Missing cells, grouped per column.
        COLUMNS.forEach((col, k) => {
            const missing = devices.filter((d) => d.cells[k] === '');
            if (!missing.length) return;
            missing.forEach((d) => flag(d, 'warning', 'missing ' + col));
            const text = missing.length === 1
                ? capitalise(lineRef(missing[0])) + ' has no ' + col + ', so that cell was not checked.'
                : plural(missing.length, 'row') + ' have no ' + col + ', so that cell was not checked on them: ' +
                  joinAnd(missing.map(lineRef)) + '.';
            add('warning', 'missing-cell', missing, text);
        });

        // A non-empty cell past the fourth, grouped.
        const wide = devices.filter((d) => d.extra > 0);
        if (wide.length) {
            wide.forEach((d) => flag(d, 'warning', 'more than four cells'));
            const text = wide.length === 1
                ? capitalise(lineRef(wide[0])) + ' has more than four cells; only the first four were read.'
                : plural(wide.length, 'row') + ' have more than four cells; only the first four were read: ' +
                  joinAnd(wide.map(lineRef)) + '.';
            add('warning', 'extra-cells', wide, text);
        }

        // Per-row value checks.
        for (const d of devices) {
            const ref = capitalise(lineRef(d));
            const ic = d.cells[1];
            switch (d.inst.state) {
                case 'nan':
                    flag(d, 'error', 'device instance not written as a whole number in plain digits');
                    add('error', 'instance-nan', [d], ref + ': the device instance “' + ic +
                        '” is not written as a whole number in plain digits. A device instance is a whole ' +
                        'number from 0 to ' + INSTANCE_MAX + '.');
                    break;
                case 'range':
                    flag(d, 'error', 'device instance outside 0 to ' + INSTANCE_MAX);
                    add('error', 'instance-range', [d], ref + ': device instance ' + ic +
                        ' is outside 0 to ' + INSTANCE_MAX + ', the range a device instance can take.');
                    break;
                case 'reserved':
                    flag(d, 'error', 'device instance ' + INSTANCE_RESERVED + ' is reserved');
                    add('error', 'instance-reserved', [d], ref + ': device instance ' + INSTANCE_RESERVED +
                        ' is reserved (the unassigned or wildcard instance) and cannot be assigned to a device.');
                    break;
                default:
                    break;
            }

            const nc = d.cells[2];
            switch (d.net.state) {
                case 'nan':
                    flag(d, 'error', 'network number not written as a whole number in plain digits');
                    add('error', 'network-nan', [d], ref + ': the network number “' + nc +
                        '” is not written as a whole number in plain digits. A network number is a whole number from ' +
                        NETWORK_MIN + ' to ' + NETWORK_MAX + '.');
                    break;
                case 'local':
                    flag(d, 'error', 'network 0 stands for the local network');
                    add('error', 'network-local', [d], ref + ': network number 0 stands for the local ' +
                        'network (wherever a message originated), so it cannot be assigned to a network.');
                    break;
                case 'broadcast':
                    flag(d, 'error', 'network ' + NETWORK_BROADCAST + ' is the broadcast network');
                    add('error', 'network-broadcast', [d], ref + ': network number ' + NETWORK_BROADCAST +
                        ' is the broadcast network (every network), so it cannot be assigned to a network.');
                    break;
                case 'range':
                    flag(d, 'error', 'network number outside ' + NETWORK_MIN + ' to ' + NETWORK_MAX);
                    add('error', 'network-range', [d], ref + ': network number ' + nc + ' is outside ' +
                        NETWORK_MIN + ' to ' + NETWORK_MAX + ', the network numbers that can be assigned.');
                    break;
                default:
                    break;
            }

            switch (d.mac.state) {
                case 'mstp-broadcast':
                    flag(d, 'error', 'MAC ' + MSTP_BROADCAST + ' is the MS/TP broadcast address');
                    add('error', 'mac-broadcast', [d], ref + ': MAC address ' + MSTP_BROADCAST +
                        ' is the MS/TP broadcast address, so it cannot be assigned to a device.');
                    break;
                case 'mstp-slave':
                    flag(d, 'warning', 'MAC ' + d.mac.display + ' is in the 128 to ' + MSTP_MAX + ' range');
                    add('warning', 'mac-slave', [d], ref + ': MAC address ' + d.mac.display + ' is in the 128 to ' +
                        MSTP_MAX + ' range. On MS/TP those are slave addresses; a device that has to pass ' +
                        'the token needs an address from 0 to ' + MSTP_MASTER_MAX + '.');
                    break;
                case 'bip': {
                    // IP facts only (see the header): what the address is,
                    // never what a device does with it.
                    const special = [];
                    if (d.mac.ip === '0.0.0.0') special.push('the unspecified address');
                    if (d.mac.ip === '255.255.255.255') special.push('the limited-broadcast address');
                    for (const what of special) {
                        flag(d, 'warning', 'IPv4 address ' + d.mac.ip + ' is ' + what);
                        add('warning', 'mac-ip-special', [d], ref + ': MAC address ' + d.mac.display +
                            ' has the IPv4 address ' + d.mac.ip + ', ' + what + '.');
                    }
                    if (d.mac.port === 0) {
                        flag(d, 'warning', 'MAC ' + d.mac.display + ' is on UDP port 0');
                        add('warning', 'mac-ip-special', [d], ref + ': MAC address ' + d.mac.display +
                            ' is on UDP port 0, which is not a usable port.');
                    }
                    break;
                }
                case 'unrecognised':
                    flag(d, 'error', 'MAC address not recognised');
                    add('error', 'mac-unrecognised', [d], ref + ': MAC address “' + d.mac.display +
                        '” is not recognised. This tool reads a whole number from 0 to ' + MSTP_MAX +
                        ' as an MS/TP address, and an IPv4 address with an optional :port as a BACnet/IP address.' +
                        ' It does not read the 12-hex-digit form of a BACnet/IP address.');
                    break;
                default:
                    break;
            }
        }

        // Duplicate device instances — across the whole list, whatever
        // the network numbers say.
        const byInstance = new Map();
        for (const d of devices) {
            if (d.inst.state !== 'ok') continue;
            if (!byInstance.has(d.inst.value)) byInstance.set(d.inst.value, []);
            byInstance.get(d.inst.value).push(d);
        }
        for (const [value, group] of byInstance) {
            if (group.length < 2) continue;
            group.forEach((d) => flag(d, 'error', 'device instance ' + value + ' is on ' + group.length + ' rows'));
            add('error', 'instance-duplicate', group, 'Device instance ' + value + ' is on ' +
                plural(group.length, 'row') + ': ' + joinAnd(group.map(lineRef)) + '. A device instance ' +
                'must be unique across the whole BACnet internetwork, not just within one network.');
        }

        // Duplicate MAC addresses — only within one valid network number.
        const byMac = new Map();
        for (const d of devices) {
            if (d.net.state !== 'ok' || d.mac.key === null) continue;
            const k = d.net.value + '|' + d.mac.key;
            if (!byMac.has(k)) byMac.set(k, []);
            byMac.get(k).push(d);
        }
        for (const group of byMac.values()) {
            if (group.length < 2) continue;
            const net = group[0].net.value;
            const shown = group[0].mac.display;
            group.forEach((d) => flag(d, 'error', 'MAC ' + shown + ' is on ' + group.length + ' rows of network ' + net));
            let text = 'MAC address ' + shown + ' is on ' + plural(group.length, 'row') + ' of network ' + net +
                ': ' + joinAnd(group.map(lineRef)) + '. A MAC address only has to be unique on its own ' +
                'network, and these rows share one.';
            if (group.some((d) => d.mac.state === 'bip' && !d.mac.portGiven)) {
                text += ' An address written without a port is read as port ' + BIP_DEFAULT_PORT +
                    ', the BACnet/IP default.';
            }
            add('error', 'mac-duplicate', group, text);
        }

        // Per network: kind, mixing, and the MS/TP summary.
        const byNetwork = new Map();
        for (const d of devices) {
            if (d.net.state !== 'ok') continue;
            if (!byNetwork.has(d.net.value)) byNetwork.set(d.net.value, []);
            byNetwork.get(d.net.value).push(d);
        }
        const networks = [];
        for (const number of [...byNetwork.keys()].sort((a, b) => a - b)) {
            const group = byNetwork.get(number);
            const mstp = group.filter((d) => d.mac.state === 'mstp' || d.mac.state === 'mstp-slave');
            const bip = group.filter((d) => d.mac.state === 'bip');
            if (!mstp.length && !bip.length) continue;
            if (mstp.length && bip.length) {
                networks.push({ number, kind: 'mixed', devices: mstp.length + bip.length,
                    lowest: null, highest: null, highestMaster: null, unused: null });
                const both = mstp.concat(bip);
                both.forEach((d) => flag(d, 'warning', 'network ' + number + ' mixes MS/TP and BACnet/IP addresses'));
                add('warning', 'network-mixed', both.slice().sort((a, b) => a.line - b.line),
                    'Network ' + number + ' mixes MS/TP addresses, on ' + joinAnd(mstp.map(lineRef)) +
                    ', and BACnet/IP addresses, on ' + joinAnd(bip.map(lineRef)) + '. A network number names ' +
                    'one data link: one MS/TP bus, or one BACnet/IP UDP broadcast domain.');
                continue;
            }
            if (bip.length) {
                networks.push({ number, kind: 'bip', devices: bip.length,
                    lowest: null, highest: null, highestMaster: null, unused: null });
                continue;
            }
            const used = new Set(mstp.map((d) => d.mac.value));
            const values = [...used].sort((a, b) => a - b);
            const lowest = values[0];
            const highest = values[values.length - 1];
            const masters = values.filter((v) => v <= MSTP_MASTER_MAX);
            const highestMaster = masters.length ? masters[masters.length - 1] : null;
            const unused = [];
            if (highestMaster !== null) {
                let start = null;
                for (let a = 0; a <= highestMaster; a++) {
                    if (!used.has(a)) { if (start === null) start = a; }
                    else if (start !== null) { unused.push([start, a - 1]); start = null; }
                }
                if (start !== null) unused.push([start, highestMaster]);
            }
            networks.push({ number, kind: 'mstp', devices: mstp.length, lowest, highest, highestMaster, unused });

            // "Devices" are rows whose MAC is a valid MS/TP address (0 to
            // 254); a row whose MAC is an error or missing is left out of
            // the count, and the wording says so by saying "valid".
            let text = 'Network ' + number + ', MS/TP: ' + plural(mstp.length, 'device') +
                ' with a valid MS/TP address' +
                (values.length === 1
                    ? ', one address in use, ' + lowest + '.'
                    : ', lowest address ' + lowest + ', highest ' + highest + '.');
            const slaves = values.length - masters.length;
            if (slaves > 0) {
                text += ' ' + plural(slaves, 'address', 'addresses') + ' in use ' + (slaves === 1 ? 'is' : 'are') +
                    ' in the 128 to ' + MSTP_MAX + ' range.';
            }
            if (highestMaster !== null) {
                if (slaves > 0) text += ' Highest address from 0 to ' + MSTP_MASTER_MAX + ': ' + highestMaster + '.';
                text += unused.length
                    ? ' Unused addresses from 0 to ' + highestMaster + ': ' + runsText(unused) + '.'
                    : ' No unused addresses from 0 to ' + highestMaster + '.';
                text += ' The BACnet MS/TP lesson explains that a token holder polls the addresses between ' +
                    'itself and the next known master for newcomers, and that it never polls above its own Max_Master.';
            }
            add('note', 'mstp-summary', mstp.slice().sort((a, b) => a.line - b.line), text);
        }

        // Repeated names — a warning, one per name. The rule it states is
        // conditional: the name column may hold the BACnet device name,
        // or only the reader's own label. Names are matched exactly, case
        // included, so the rule the finding states is attached only to a
        // name that repeats exactly.
        const byName = new Map();
        for (const d of devices) {
            const n = d.cells[0];
            if (n === '') continue;
            if (!byName.has(n)) byName.set(n, []);
            byName.get(n).push(d);
        }
        for (const group of byName.values()) {
            if (group.length < 2) continue;
            group.forEach((d) => flag(d, 'warning', 'name used on ' + group.length + ' rows'));
            add('warning', 'name-duplicate', group, 'The name ' + group[0].cells[0] + ' is on ' +
                plural(group.length, 'row') + ': ' + joinAnd(group.map((d) => 'line ' + d.line)) + '. If the ' +
                'name column holds the BACnet device name of each device (the Object_Name of its Device ' +
                'object), BACnet requires that name to be unique across the whole internetwork.');
        }

        // Order: severity, then first line, then the CODES order.
        findings.sort((a, b) =>
            (SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]) ||
            (a.lines[0] - b.lines[0]) ||
            (CODES.indexOf(a.code) - CODES.indexOf(b.code)));

        const counts = { error: 0, warning: 0, note: 0 };
        findings.forEach((f) => { counts[f.severity]++; });

        const out = devices.map((d) => {
            const issues = d.issues.slice().sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);
            const severity = issues.length ? issues[0].severity : 'ok';
            const status = issues.length
                ? issues.map((i) => SEVERITY_WORD[i.severity] + ': ' + i.short).join('; ')
                : 'OK';
            return { line: d.line, cells: d.cells.slice(), severity, status };
        });

        const empty = out.length === 0;
        let verdict;
        let verdictText;
        const tally = plural(counts.error, 'error') + ', ' + plural(counts.warning, 'warning') + ', ' +
            plural(counts.note, 'note');
        if (empty) { verdict = 'empty'; verdictText = ''; }
        else if (counts.error) { verdict = 'error'; verdictText = 'Errors found in this list: ' + tally + '.'; }
        else if (counts.warning) { verdict = 'warn'; verdictText = 'Warnings only, no errors: ' + tally + '.'; }
        else {
            verdict = 'ok';
            verdictText = 'Nothing found in this list: no errors or warnings' +
                (counts.note ? ' (' + plural(counts.note, 'note') + ' below).' : '.');
        }

        return {
            empty,
            delimiter: parsed.delimiter,
            header: parsed.header,
            devices: out,
            findings: empty ? [] : findings,
            counts: empty ? { error: 0, warning: 0, note: 0 } : counts,
            verdict,
            verdictText,
            networks: empty ? [] : networks,
        };
    }

    // ── Export ──────────────────────────────────────────────────────

    // Leading = + - @ would be run as a formula by a spreadsheet.
    function guardFormula(v) {
        const s = String(v == null ? '' : v);
        return /^[=+\-@]/.test(s) ? "'" + s : s;
    }

    function csvField(v) {
        const s = guardFormula(v);
        return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }

    function exportRows(report) {
        // The line number first: the findings say "line 13", so the export
        // carries the same number the on-screen table shows.
        return [CSV_HEADER].concat(report.devices.map((d) => [String(d.line)].concat(d.cells, [d.status])));
    }

    // The byte-order mark, written as an escape so the source holds no
    // invisible character.
    const BOM = '\uFEFF';

    function toCsv(report) {
        return BOM + exportRows(report).map((r) => r.map(csvField).join(',') + '\r\n').join('');
    }

    function toTsv(report) {
        return exportRows(report)
            .map((r) => r.map((v) => guardFormula(v).replace(/[\t\r\n]+/g, ' ')).join('\t'))
            .join('\n') + '\n';
    }

    // ── The example ─────────────────────────────────────────────────
    // Made-up names and private-range addresses. Every line is here for
    // a finding (or to show one that is NOT raised: VAV-3-01 shares MAC 4
    // with VAV-2-03 and VAV-2-04 on a different network, which is fine).
    const EXAMPLE = [
        'Name,Device instance,Network number,MAC address',
        'AHU-1,1001,1,10.0.5.20',
        'AHU-2,1002,1,10.0.5.21',
        'CH-1,1003,1,10.0.5.21:47808',
        'BLR-1,1004,1,10.0.5.21:47809',
        '"EF-1, roof",1005,1,10.0.5.22',
        'VAV-2-01,2001,2,1',
        'VAV-2-02,2002,2,2',
        'VAV-2-03,2003,2,4',
        'VAV-2-04,2004,2,4',
        'VAV-2-05,1001,2,6',
        'VAV-2-06,2006,2,130',
        'VAV-2-07,2007,2,255',
        'VAV-2-07,2008,2,9',
        'VAV-3-01,3001,3,4',
        'VAV-3-02,4194303,3,5',
        'VAV-3-03,4194400,3,6',
        'VAV-3-04,30x5,3,7',
        'VAV-3-05,3005,3,',
        'FCU-0-01,5001,0,1',
        'FCU-X-01,5002,65535,2',
        'FCU-9-01,5003,70000,3',
        'FCU-Y-01,5004,2.5,4',
        'UH-4-01,4001,4,12',
        'UH-4-02,4002,4,10.0.6.30',
        'EF-2,6001,3,B7',
        'EF-3,6002,3,8,roof fan',
        'EF-4,6003,1,10.0.5.23:0',
    ].join('\n');

    return {
        INSTANCE_MAX: INSTANCE_MAX,
        INSTANCE_RESERVED: INSTANCE_RESERVED,
        NETWORK_MIN: NETWORK_MIN,
        NETWORK_MAX: NETWORK_MAX,
        MSTP_MASTER_MAX: MSTP_MASTER_MAX,
        MSTP_MAX: MSTP_MAX,
        MSTP_BROADCAST: MSTP_BROADCAST,
        BIP_DEFAULT_PORT: BIP_DEFAULT_PORT,
        CODES: CODES,
        CSV_HEADER: CSV_HEADER,
        EXAMPLE: EXAMPLE,
        parse: parse,
        splitCells: splitCells,
        readInstance: readInstance,
        readNetwork: readNetwork,
        readMac: readMac,
        check: check,
        toCsv: toCsv,
        toTsv: toTsv,
    };
})();

if (typeof window !== 'undefined') { window.BacnetAddressing = BacnetAddressing; }
