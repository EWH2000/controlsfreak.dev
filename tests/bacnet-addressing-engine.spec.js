// Engine-direct tests for /scripts/bacnet-addressing-engine.js — the checks
// behind /tools/bacnet-addressing-planner.html. Lives under
// tests/*.spec.js so the same `npm test` (Playwright) runner picks it up:
// Playwright workers are Node processes, and the `page` fixture is simply
// unused here. Same vm loader as bus-isolation-engine.spec.js — the engine
// ends in `const BacnetAddressing = (function () { … })();` plus a window
// guard, so a trailing `; BacnetAddressing;` makes runInNewContext hand
// the engine back.
//
// WHAT THIS FILE IS FOR. Every sentence the planner prints is a claim a
// technician may act on ("MAC address 4 is on 2 rows of network 2"), and
// every one of them is written by the engine. So the checks here are
// held to an ORACLE written in this file from the rules as the page states
// them — duplicates found by plain nested loops, ranges by plain
// comparisons — not to the engine's own bookkeeping. A sweep of generated
// lists then asserts the invariants that tie the findings, the row
// statuses, the counts and the verdict together.
//
// THE FACTS. The engine's header names the page that carries each BACnet
// fact it states, or says the fact is a range or rule of the standard
// itself. The last block reads those pages and checks the phrases
// are still there, so a lesson edit that drops one turns this file red
// instead of leaving the tool quoting a sentence the site no longer says.

const fs   = require('node:fs');
const path = require('node:path');
const vm   = require('node:vm');
const { test, expect } = require('@playwright/test');

const ENGINE = path.join(__dirname, '..', 'html', 'scripts', 'bacnet-addressing-engine.js');
const HTML = path.join(__dirname, '..', 'html');

function loadEngine() {
    return vm.runInNewContext(fs.readFileSync(ENGINE, 'utf8') + '\n; BacnetAddressing;', {});
}

// Objects made inside the vm carry that realm's prototypes, which
// toEqual's type check would trip on. Everything the engine returns is
// plain data, so a JSON round trip normalises it.
const plain = (v) => JSON.parse(JSON.stringify(v));

const B = loadEngine();
const codesOf = (report) => report.findings.map((f) => f.code);
const find = (report, code) => report.findings.filter((f) => f.code === code);

// ══════════════════════════════════════════════════════════════════════
test.describe('bacnet-addressing-engine: the file itself', () => {

    test('pure: no DOM, storage, timers, clock or randomness in the code', () => {
        const src = fs.readFileSync(ENGINE, 'utf8');
        // Strip comments so the header's own description of what it does
        // not use cannot trip the scan.
        const code = src.replace(/\/\*[\s\S]*?\*\//g, '').split('\n')
            .map((l) => l.replace(/(^|[^:'"\\])\/\/.*$/, '$1')).join('\n');
        for (const banned of ['document', 'localStorage', 'sessionStorage', 'indexedDB', 'cookie',
            'setTimeout', 'setInterval', 'requestAnimationFrame', 'Math.random', 'Date', 'fetch(',
            'XMLHttpRequest', 'navigator']) {
            expect(code.includes(banned), 'the engine must not use ' + banned).toBe(false);
        }
        // `window` appears twice, and both are in the export guard on the
        // last line.
        const windows = code.match(/\bwindow\b/g) || [];
        expect(windows.length).toBe(2);
        const lastLine = code.trim().split('\n').pop();
        expect(lastLine)
            .toBe("if (typeof window !== 'undefined') { window.BacnetAddressing = BacnetAddressing; }");
        expect((lastLine.match(/\bwindow\b/g) || []).length).toBe(2);
    });

    test('the header lists each check by its code, and claims no more', () => {
        const src = fs.readFileSync(ENGINE, 'utf8');
        // The opening block: from the top of the file to the API section.
        const end = src.indexOf('── THE API');
        expect(end, 'sanity: the API section heading is there').toBeGreaterThan(0);
        const head = src.slice(0, end);
        for (const code of B.CODES) expect(head, code).toContain('[' + code + ']');
        // A list of what is checked, not a promise to find every problem
        // (the same IP and port on two network numbers, for one, is not a
        // finding).
        expect(head).not.toMatch(/\bevery\b[^.;]*\bproblem/i);
    });

    test('no invisible characters in the source: the byte-order mark is written as an escape', () => {
        // U+FEFF and the zero-width set read as nothing in an editor and in
        // a diff, so a reviewer cannot see what the line holds.
        const INVISIBLE = /[\u200B-\u200D\u2060\uFEFF]/;
        const files = [ENGINE, __filename,
            path.join(__dirname, 'bacnet-addressing-planner.spec.js'),
            path.join(HTML, 'tools', 'bacnet-addressing-planner.html')];
        for (const file of files) {
            const src = fs.readFileSync(file, 'utf8');
            expect(INVISIBLE.test(src), path.basename(file)).toBe(false);
        }
        expect(fs.readFileSync(ENGINE, 'utf8')).toContain("const BOM = '\\uFEFF';");
        // ...and the CSV still starts with the mark itself.
        expect(B.toCsv(B.check('A,1,1,1')).charCodeAt(0)).toBe(0xFEFF);
    });

    test('loads in a bare context and exposes one global', () => {
        const ctx = {};
        vm.runInNewContext(fs.readFileSync(ENGINE, 'utf8'), ctx);
        // `const` at script top level is a global lexical binding, not a
        // property of the context object; with no window, nothing leaks.
        expect(Object.keys(ctx)).toEqual([]);
        const win = { };
        vm.runInNewContext(fs.readFileSync(ENGINE, 'utf8'), { window: win });
        expect(Object.keys(win)).toEqual(['BacnetAddressing']);
        expect(typeof win.BacnetAddressing.check).toBe('function');
    });

    test('deterministic: the same text gives the same report', () => {
        const a = plain(B.check(B.EXAMPLE));
        const b = plain(loadEngine().check(B.EXAMPLE));
        expect(a).toEqual(b);
    });
});

// ══════════════════════════════════════════════════════════════════════
test.describe('bacnet-addressing-engine: reading a pasted list', () => {

    test('a spreadsheet paste is tab-separated, and a tab anywhere wins', () => {
        const p = B.parse('AHU-1\t1001\t1\t5\nAHU-2\t1002\t1\t6');
        expect(p.delimiter).toBe('tab');
        expect(plain(p.rows)).toEqual([
            { line: 1, cells: ['AHU-1', '1001', '1', '5'], extra: 0 },
            { line: 2, cells: ['AHU-2', '1002', '1', '6'], extra: 0 },
        ]);
        // A comma inside a tab-separated name stays in the name.
        const q = B.parse('Fan, roof\t1001\t1\t5');
        expect(q.delimiter).toBe('tab');
        expect(plain(q.rows[0].cells)).toEqual(['Fan, roof', '1001', '1', '5']);
    });

    test('comma and semicolon: whichever splits more lines into four cells', () => {
        expect(B.parse('A,1,2,3\nB,4,5,6').delimiter).toBe('comma');
        expect(B.parse('A;1;2;3\nB;4;5;6').delimiter).toBe('semicolon');
        // Commas in the names, semicolons between the columns.
        const p = B.parse('Fan, roof; 1001; 1; 5\nPump, east; 1002; 1; 6');
        expect(p.delimiter).toBe('semicolon');
        expect(plain(p.rows[1].cells)).toEqual(['Pump, east', '1002', '1', '6']);
        // The same list with a semicolon closing every line. Each line is
        // then five cells by semicolon, the last one empty, and it must
        // still be read by semicolon: read by the commas in the names, the
        // first row would be skipped as a header and the rest would get
        // device-instance errors.
        const closed = 'Fan, roof;1001;1;5;\nPump, east;1002;1;6;\nAHU, west;1003;1;7;';
        const c = B.parse(closed);
        expect(c.delimiter).toBe('semicolon');
        expect(c.header).toBe(null);
        expect(c.rows.map((r) => plain(r.cells))).toEqual([
            ['Fan, roof', '1001', '1', '5'], ['Pump, east', '1002', '1', '6'], ['AHU, west', '1003', '1', '7'],
        ]);
        const closedReport = B.check(closed);
        expect(closedReport.counts.error).toBe(0);
        expect(closedReport.counts.warning).toBe(0);
        expect(closedReport.devices.length).toBe(3);
        // The same again with every MAC blank: five cells by semicolon,
        // the last two empty.
        expect(B.parse('Fan, roof;1001;1;;\nPump, east;1002;1;;').delimiter).toBe('semicolon');
        // The mirror image: three semicolons in each name (so semicolon
        // splits every line into four cells too, wrongly), and a comma
        // closing every line.
        const mirror = B.parse('A; b; c; d,1001,1,5,\nE; f; g; h,1002,1,6,');
        expect(mirror.delimiter).toBe('comma');
        expect(plain(mirror.rows[1].cells)).toEqual(['E; f; g; h', '1002', '1', '6']);
        // A line of three cells and its delimiter is four cells, the last
        // one empty, and still counts as it did before trailing cells were
        // allowed: without it the commas in these names would win.
        expect(B.parse('Fan, roof;1;2;\nPump, east;3;4;').delimiter).toBe('semicolon');
        // A tie on four-cell lines goes to the one on more lines, then to comma.
        expect(B.parse('A,1,2,3').delimiter).toBe('comma');
        // Nothing to split on: one cell per line.
        const none = B.parse('AHU-1');
        expect(none.delimiter).toBe(null);
        expect(plain(none.rows[0].cells)).toEqual(['AHU-1', '', '', '']);
    });

    test('quoted fields: the delimiter and doubled quotes are text', () => {
        const p = B.parse('"EF-1, roof",1005,1,10.0.5.22\n"Say ""hi""",1006,1,7\n  "spaced" ,1007,1,8');
        expect(plain(p.rows.map((r) => r.cells))).toEqual([
            ['EF-1, roof', '1005', '1', '10.0.5.22'],
            ['Say "hi"', '1006', '1', '7'],
            ['spaced', '1007', '1', '8'],
        ]);
        // A quote in the middle of an unquoted field is just a character.
        expect(plain(B.splitCells('12" duct,1,2,3', ','))).toEqual(['12" duct', '1', '2', '3']);
        // An unclosed quote runs to the end of its line, never past it.
        const u = B.parse('"open,1,2,3\nB,4,5,6');
        expect(u.rows.length).toBe(2);
        expect(u.rows[0].cells[0]).toBe('open,1,2,3');
        expect(plain(u.rows[1].cells)).toEqual(['B', '4', '5', '6']);
    });

    test('CRLF and CR are tolerated; line numbers count every line as typed', () => {
        const crlf = B.parse('A,1,2,3\r\n\r\nB,4,5,6\r\n');
        expect(crlf.rows.map((r) => r.line)).toEqual([1, 3]);
        expect(crlf.rows[1].cells[3]).toBe('6');
        const cr = B.parse('A,1,2,3\rB,4,5,6');
        expect(cr.rows.map((r) => r.line)).toEqual([1, 2]);
    });

    test('blank lines, and lines of empty cells, are skipped', () => {
        const tabs = B.parse('\n   \nA\t1\t2\t3\n\t\t\t\n\t \t\t\nB\t4\t5\t6\n');
        expect(tabs.rows.map((r) => r.line)).toEqual([3, 6]);
        const commas = B.parse('A,1,2,3\n,,,\n , , ,\nB,4,5,6');
        expect(commas.rows.map((r) => r.line)).toEqual([1, 4]);
    });

    test('a first line whose instance cell is not a number is a header row', () => {
        const p = B.parse('Name,Device instance,Network,MAC\nAHU-1,1001,1,5');
        expect(plain(p.header)).toEqual({ line: 1, cell: 'Device instance' });
        expect(p.rows.map((r) => r.line)).toEqual([2]);
        // After leading blank lines, the first NON-blank line is the candidate.
        expect(plain(B.parse('\n\nName;ID;Net;MAC\nA;1;2;3').header)).toEqual({ line: 3, cell: 'ID' });
        // Numbers of any shape keep the first line as a device...
        for (const inst of ['1001', '1001.5', '-4', '+7', '1e3']) {
            const q = B.parse('AHU-1,' + inst + ',1,5');
            expect(q.header, inst).toBe(null);
            expect(q.rows.length, inst).toBe(1);
        }
        // ...and so does a blank instance cell (a device missing one).
        expect(B.parse('AHU-1,,1,5').header).toBe(null);
        // Only the first line is ever a candidate.
        const later = B.parse('AHU-1,1001,1,5\nName,Instance,Net,MAC');
        expect(later.header).toBe(null);
        expect(later.rows.length).toBe(2);
        // The report says so, quoting the cell.
        const r = B.check('Name,Device instance,Network,MAC\nAHU-1,1001,1,5');
        expect(plain(find(r, 'header-skipped'))).toEqual([{
            severity: 'note', code: 'header-skipped', lines: [1],
            text: 'Line 1 was read as a header row and skipped: its device instance cell, \u201cDevice instance\u201d, ' +
                'is not written as a whole number in plain digits.',
        }]);
    });

    test('a row past four cells keeps four and counts the rest', () => {
        const p = B.parse('EF-3,6002,3,8,roof fan,spare');
        expect(plain(p.rows[0])).toEqual({ line: 1, cells: ['EF-3', '6002', '3', '8'], extra: 2 });
    });

    test('trailing empty cells are not extra cells; a non-empty fifth cell is', () => {
        // A trailing comma, a spreadsheet paste's trailing tab, and empty
        // or blank cells after the fourth: nothing there to have ignored.
        for (const text of ['A,1,1,1,', 'A\t1\t1\t1\t', 'A\t1\t1\t1\t\t\t', 'A,1,1,1, ,', 'A;1;1;1;']) {
            const p = B.parse(text);
            expect(p.rows[0].extra, JSON.stringify(text)).toBe(0);
            const r = B.check(text);
            expect(codesOf(r), JSON.stringify(text)).not.toContain('extra-cells');
            expect(r.devices[0].status, JSON.stringify(text)).toBe('OK');
        }
        // Real content past the fourth still warns, even after an empty cell.
        for (const [text, extra] of [['A,1,1,1,x', 1], ['A,1,1,1,,x', 1], ['A\t1\t1\t1\t\tx\t', 1], ['A,1,1,1,x,y,', 2]]) {
            expect(B.parse(text).rows[0].extra, JSON.stringify(text)).toBe(extra);
            const r = B.check(text);
            expect(plain(find(r, 'extra-cells')), JSON.stringify(text)).toEqual([{
                severity: 'warning', code: 'extra-cells', lines: [1],
                text: 'Line 1 (A) has more than four cells; only the first four were read.',
            }]);
        }
    });
});

// ══════════════════════════════════════════════════════════════════════
test.describe('bacnet-addressing-engine: classifying one cell', () => {

    test('device instance: 0 to 4194302, with 4194303 reserved', () => {
        const s = (c) => B.readInstance(c).state;
        expect(s('0')).toBe('ok');
        expect(s('4194302')).toBe('ok');
        expect(s('007')).toBe('ok');
        expect(B.readInstance('007').value).toBe(7);
        expect(s('4194303')).toBe('reserved');
        expect(s('4194304')).toBe('range');
        expect(s('-1')).toBe('range');
        expect(s('99999999999999999999')).toBe('range');
        for (const bad of ['1.5', '0x10', '1,001', '12a', '1 001', 'one']) expect(s(bad), bad).toBe('nan');
        // Whole numbers written another way are not read either.
        for (const other of ['1.0', '1e3', '0x10']) expect(s(other), other).toBe('nan');
        expect(s('')).toBe('missing');
        expect(s('   ')).toBe('missing');
    });

    test('network number: 1 to 65534; 0 is local, 65535 broadcast', () => {
        const s = (c) => B.readNetwork(c).state;
        expect(s('1')).toBe('ok');
        expect(s('65534')).toBe('ok');
        expect(s('0')).toBe('local');
        expect(s('00')).toBe('local');
        expect(s('65535')).toBe('broadcast');
        expect(s('65536')).toBe('range');
        expect(s('-2')).toBe('range');
        for (const bad of ['2.5', 'net1', '0x1']) expect(s(bad), bad).toBe('nan');
        for (const other of ['1.0', '1e3', '0x10']) expect(s(other), other).toBe('nan');
        expect(s('')).toBe('missing');
    });

    test('MAC: MS/TP 0 to 254 (255 broadcast), or IPv4 with an optional port', () => {
        const m = (c) => plain(B.readMac(c));
        expect(m('0').state).toBe('mstp');
        expect(m('127').state).toBe('mstp');
        expect(m('128').state).toBe('mstp-slave');
        expect(m('254').state).toBe('mstp-slave');
        expect(m('255').state).toBe('mstp-broadcast');
        expect(m('256').state).toBe('unrecognised');
        expect(m('007')).toMatchObject({ state: 'mstp', value: 7, key: 'm7', display: '7' });
        for (const bad of ['B7', '0x0B', '-1', '5.0', '1.2.3', '256.0.0.1', '10.0.0.1:70000', '10.0.0.1:', 'fe80::1']) {
            expect(m(bad).state, bad).toBe('unrecognised');
        }
        // An address written without a port is the default port, 47808.
        expect(m('10.0.5.21')).toMatchObject({ state: 'bip', key: 'b10.0.5.21:47808', portGiven: false });
        expect(m('10.0.5.21:47808')).toMatchObject({ state: 'bip', key: 'b10.0.5.21:47808', portGiven: true });
        expect(m('10.0.5.21:47809').key).toBe('b10.0.5.21:47809');
        expect(m('010.000.005.021').key).toBe('b10.0.5.21:47808');
        expect(m('').state).toBe('missing');
    });
});

// ══════════════════════════════════════════════════════════════════════
test.describe('bacnet-addressing-engine: the checks, against hand-worked lists', () => {

    test('a device instance repeated on another NETWORK is still an error', () => {
        const r = B.check('AHU-1,1001,1,10.0.5.20\nVAV-2-05,1001,2,6\nVAV-2-06,1002,2,7');
        expect(plain(find(r, 'instance-duplicate'))).toEqual([{
            severity: 'error', code: 'instance-duplicate', lines: [1, 2],
            text: 'Device instance 1001 is on 2 rows: line 1 (AHU-1) and line 2 (VAV-2-05). A device instance ' +
                'must be unique across the whole BACnet internetwork, not just within one network.',
        }]);
        expect(r.devices.map((d) => d.status)).toEqual([
            'Error: device instance 1001 is on 2 rows', 'Error: device instance 1001 is on 2 rows', 'OK']);
        // Leading zeros do not hide a repeat.
        expect(codesOf(B.check('A,1001,1,1\nB,01001,1,2'))).toContain('instance-duplicate');
    });

    test('the same MAC on two networks is fine; on one network it is an error', () => {
        const apart = B.check('VAV-2-03,2003,2,4\nVAV-3-01,3001,3,4');
        expect(codesOf(apart)).not.toContain('mac-duplicate');
        expect(apart.devices.map((d) => d.status)).toEqual(['OK', 'OK']);

        const together = B.check('VAV-2-03,2003,2,4\nVAV-2-04,2004,2,04\nVAV-3-01,3001,3,4');
        expect(plain(find(together, 'mac-duplicate'))).toEqual([{
            severity: 'error', code: 'mac-duplicate', lines: [1, 2],
            text: 'MAC address 4 is on 2 rows of network 2: line 1 (VAV-2-03) and line 2 (VAV-2-04). A MAC address ' +
                'only has to be unique on its own network, and these rows share one.',
        }]);
        expect(together.devices[2].status).toBe('OK');
    });

    test('BACnet/IP: no port means 47808, and a different port is a different MAC', () => {
        const r = B.check('AHU-2,1002,1,10.0.5.21\nCH-1,1003,1,10.0.5.21:47808\nBLR-1,1004,1,10.0.5.21:47809');
        const dup = find(r, 'mac-duplicate');
        expect(dup.length).toBe(1);
        expect(plain(dup[0].lines)).toEqual([1, 2]);
        expect(dup[0].text).toBe('MAC address 10.0.5.21:47808 is on 2 rows of network 1: line 1 (AHU-2) and line 2 (CH-1). ' +
            'A MAC address only has to be unique on its own network, and these rows share one. An address written ' +
            'without a port is read as port 47808, the BACnet/IP default.');
        expect(r.devices[2].status).toBe('OK');
        // Both ports written: no default-port sentence.
        const both = find(B.check('A,1,1,10.0.0.9:47808\nB,2,1,10.0.0.9:47808'), 'mac-duplicate');
        expect(both[0].text).not.toContain('without a port');
    });

    test('the MAC ranges: 255 is an error, 128 to 254 a careful warning, the rest not recognised', () => {
        const r = B.check('A,1,2,255\nB,2,2,130\nC,3,2,B7\nD,4,2,127');
        expect(plain(find(r, 'mac-broadcast'))[0].text).toBe(
            'Line 1 (A): MAC address 255 is the MS/TP broadcast address, so it cannot be assigned to a device.');
        expect(plain(find(r, 'mac-slave'))[0]).toEqual({
            severity: 'warning', code: 'mac-slave', lines: [2],
            text: 'Line 2 (B): MAC address 130 is in the 128 to 254 range. On MS/TP those are slave addresses; ' +
                'a device that has to pass the token needs an address from 0 to 127.',
        });
        expect(plain(find(r, 'mac-unrecognised'))[0].text).toBe(
            'Line 3 (C): MAC address \u201cB7\u201d is not recognised. This tool reads a whole number from 0 to 254 ' +
            'as an MS/TP address, and an IPv4 address with an optional :port as a BACnet/IP address. ' +
            'It does not read the 12-hex-digit form of a BACnet/IP address.');
        expect(r.devices[3].status).toBe('OK');
    });

    // codebase-issues #350. IP facts only: what the address is, never what
    // a device does with it (the engine header says why).
    test('BACnet/IP: port 0, 0.0.0.0 and 255.255.255.255 each warn; the hex form is named as not read', () => {
        const r = B.check([
            'A,1,1,0.0.0.0',
            'B,2,1,255.255.255.255:47808',
            'C,3,1,10.0.0.1:0',
            'D,4,1,0.0.0.0:0',
            'E,5,1,10.0.0.2:47808',
            'F,6,1,C0A80164BAC0',
        ].join('\n'));
        expect(plain(find(r, 'mac-ip-special'))).toEqual([
            { severity: 'warning', code: 'mac-ip-special', lines: [1],
                text: 'Line 1 (A): MAC address 0.0.0.0:47808 has the IPv4 address 0.0.0.0, the unspecified address.' },
            { severity: 'warning', code: 'mac-ip-special', lines: [2],
                text: 'Line 2 (B): MAC address 255.255.255.255:47808 has the IPv4 address 255.255.255.255, ' +
                    'the limited-broadcast address.' },
            { severity: 'warning', code: 'mac-ip-special', lines: [3],
                text: 'Line 3 (C): MAC address 10.0.0.1:0 is on UDP port 0, which is not a usable port.' },
            { severity: 'warning', code: 'mac-ip-special', lines: [4],
                text: 'Line 4 (D): MAC address 0.0.0.0:0 has the IPv4 address 0.0.0.0, the unspecified address.' },
            { severity: 'warning', code: 'mac-ip-special', lines: [4],
                text: 'Line 4 (D): MAC address 0.0.0.0:0 is on UDP port 0, which is not a usable port.' },
        ]);
        expect(r.devices.map((d) => d.severity)).toEqual(['warning', 'warning', 'warning', 'warning', 'ok', 'error']);
        expect(r.devices[3].status).toBe('Warning: IPv4 address 0.0.0.0 is the unspecified address; ' +
            'Warning: MAC 0.0.0.0:0 is on UDP port 0');
        // The 12-hex-digit form the converter shows is still not read, and
        // the message now says so.
        expect(plain(find(r, 'mac-unrecognised'))[0].text).toMatch(
            /\u201cC0A80164BAC0\u201d is not recognised\. .* It does not read the 12-hex-digit form of a BACnet\/IP address\.$/);
        expect(plain(B.readMac('255.255.255.255:0'))).toMatchObject({ state: 'bip', ip: '255.255.255.255', port: 0 });
    });

    test('instance and network values: one message each, naming the line and the device', () => {
        // The first row is a good one: see the header-rule test below for
        // what a bad instance on line 1 does instead.
        const r = B.check([
            'OK1,1,1,9',
            'I1,30x5,1,1', 'I2,4194400,1,2', 'I3,4194303,1,3',
            'N1,11,0,1', 'N2,12,65535,1', 'N3,13,70000,1', 'N4,14,2.5,1',
        ].join('\n'));
        const text = (code) => find(r, code).map((f) => f.text);
        expect(text('instance-nan')).toEqual(['Line 2 (I1): the device instance \u201c30x5\u201d is not written as a ' +
            'whole number in plain digits. A device instance is a whole number from 0 to 4194302.']);
        expect(text('instance-range')).toEqual(['Line 3 (I2): device instance 4194400 is outside 0 to 4194302, ' +
            'the range a device instance can take.']);
        expect(text('instance-reserved')).toEqual(['Line 4 (I3): device instance 4194303 is reserved (the unassigned ' +
            'or wildcard instance) and cannot be assigned to a device.']);
        expect(text('network-local')).toEqual(['Line 5 (N1): network number 0 stands for the local network ' +
            '(wherever a message originated), so it cannot be assigned to a network.']);
        expect(text('network-broadcast')).toEqual(['Line 6 (N2): network number 65535 is the broadcast network ' +
            '(every network), so it cannot be assigned to a network.']);
        expect(text('network-range')).toEqual(['Line 7 (N3): network number 70000 is outside 1 to 65534, the network ' +
            'numbers that can be assigned.']);
        expect(text('network-nan')).toEqual(['Line 8 (N4): the network number \u201c2.5\u201d is not written as a ' +
            'whole number in plain digits. A network number is a whole number from 1 to 65534.']);
        // A row with a bad network takes no part in the MAC duplicate check:
        // N1..N4 all say MAC 1 but share no valid network.
        expect(codesOf(r)).not.toContain('mac-duplicate');
    });

    test('a number in a form the tool does not read is never called "not a whole number"', () => {
        // '1.0', '1e3' and '0x10' ARE whole numbers, written another way;
        // '30x5' and '2.5' are not. One wording has to be true of all five.
        for (const cell of ['30x5', '2.5', '1.0', '1e3', '0x10']) {
            const r = B.check('OK1,1,1,9\nX,' + cell + ',1,1\nY,2,' + cell + ',2');
            expect(find(r, 'instance-nan').map((f) => f.text), cell).toEqual(['Line 2 (X): the device instance \u201c' +
                cell + '\u201d is not written as a whole number in plain digits. A device instance is a whole number ' +
                'from 0 to 4194302.']);
            expect(find(r, 'network-nan').map((f) => f.text), cell).toEqual(['Line 3 (Y): the network number \u201c' +
                cell + '\u201d is not written as a whole number in plain digits. A network number is a whole number ' +
                'from 1 to 65534.']);
            expect(r.devices.map((d) => d.status), cell).toEqual(['OK',
                'Error: device instance not written as a whole number in plain digits',
                'Error: network number not written as a whole number in plain digits']);
            for (const said of r.findings.map((f) => f.text).concat(r.devices.map((d) => d.status))) {
                expect(said, cell).not.toMatch(/\bis not a whole number\b/);
            }
        }
    });

    test('the header rule\'s known cost: a typo in the FIRST row reads as a header, and the note says so', () => {
        // The rule (a first line whose instance cell is not a number is a
        // header) cannot tell "Instance" from "30x5". The note quoting the
        // cell is what keeps that from being silent.
        const r = B.check('I1,30x5,1,1\nI2,2,1,2');
        expect(r.devices.map((d) => d.line)).toEqual([2]);
        expect(find(r, 'header-skipped')[0].text).toBe('Line 1 was read as a header row and skipped: its device ' +
            'instance cell, \u201c30x5\u201d, is not written as a whole number in plain digits.');
    });

    test('missing and extra cells are warnings, grouped per column', () => {
        const r = B.check('A,1,1,\nB,2,1,\n,3,1,7\nD,4,1,8,spare');
        expect(plain(r.findings.filter((f) => f.severity === 'warning'))).toEqual([
            { severity: 'warning', code: 'missing-cell', lines: [1, 2],
                text: '2 rows have no MAC address, so that cell was not checked on them: line 1 (A) and line 2 (B).' },
            { severity: 'warning', code: 'missing-cell', lines: [3],
                text: 'Line 3 has no name, so that cell was not checked.' },
            { severity: 'warning', code: 'extra-cells', lines: [4],
                text: 'Line 4 (D) has more than four cells; only the first four were read.' },
        ]);
        expect(r.verdict).toBe('warn');
    });

    test('a repeated name is a warning, with the reason, matched exactly', () => {
        const why = ' If the name column holds the BACnet device name of each device (the Object_Name of its ' +
            'Device object), BACnet requires that name to be unique across the whole internetwork.';
        const r = B.check('VAV-2-07,2007,2,8\nVAV-2-07,2008,2,9');
        expect(plain(find(r, 'name-duplicate'))).toEqual([{
            severity: 'warning', code: 'name-duplicate', lines: [1, 2],
            text: 'The name VAV-2-07 is on 2 rows: line 1 and line 2.' + why,
        }]);
        expect(plain(r.counts)).toEqual({ error: 0, warning: 1, note: 1 });
        expect(r.verdict).toBe('warn');
        expect(r.verdictText).toBe('Warnings only, no errors: 0 errors, 1 warning, 1 note.');
        expect(r.devices.map((d) => d.severity)).toEqual(['warning', 'warning']);
        expect(r.devices.map((d) => d.status)).toEqual(['Warning: name used on 2 rows', 'Warning: name used on 2 rows']);

        // One finding per repeated name, each naming its own lines.
        const two = B.check('A,1,1,1\nB,2,1,2\nA,3,1,3\nB,4,1,4\nB,5,1,5\nC,6,1,6');
        expect(plain(find(two, 'name-duplicate'))).toEqual([
            { severity: 'warning', code: 'name-duplicate', lines: [1, 3],
                text: 'The name A is on 2 rows: line 1 and line 3.' + why },
            { severity: 'warning', code: 'name-duplicate', lines: [2, 4, 5],
                text: 'The name B is on 3 rows: line 2, line 4 and line 5.' + why },
        ]);
        expect(two.devices[5].status).toBe('OK');
        // The rule is stated once per finding, as a condition.
        for (const f of find(two, 'name-duplicate')) {
            expect(f.text.split('unique').length - 1).toBe(1);
            expect(f.text).toContain(' If the name column holds ');
        }

        // Names that differ only in case are not matched, so a case-only
        // pair never gets the BACnet rule sentence.
        const cased = B.check('VAV-2-07,2007,2,8\nvav-2-07,2008,2,9\nAhu-1,1,1,1\nAHU-1,2,1,2\nahu-1,3,1,3');
        expect(find(cased, 'name-duplicate')).toEqual([]);
        for (const f of cased.findings) expect(f.text).not.toContain('BACnet requires');
        expect(cased.devices.map((d) => d.status)).toEqual(['OK', 'OK', 'OK', 'OK', 'OK']);
        // A name that repeats exactly beside a case variant: only the exact
        // pair is matched, and the finding quotes that one spelling.
        const mixed = B.check('VAV-2-07,2007,2,8\nvav-2-07,2008,2,9\nVAV-2-07,2009,2,10');
        expect(plain(find(mixed, 'name-duplicate'))).toEqual([
            { severity: 'warning', code: 'name-duplicate', lines: [1, 3],
                text: 'The name VAV-2-07 is on 2 rows: line 1 and line 3.' + why },
        ]);
        expect(mixed.devices[1].status).toBe('OK');
    });

    test('a network mixing MS/TP and BACnet/IP addresses is a warning, and gets no MS/TP note', () => {
        const r = B.check('UH-4-01,4001,4,12\nUH-4-02,4002,4,10.0.6.30');
        expect(codesOf(r)).toEqual(['network-mixed']);
        expect(r.findings[0].text).toBe('Network 4 mixes MS/TP addresses, on line 1 (UH-4-01), and BACnet/IP ' +
            'addresses, on line 2 (UH-4-02). A network number names one data link: one MS/TP bus, or one ' +
            'BACnet/IP UDP broadcast domain.');
        expect(plain(r.networks)).toEqual([{ number: 4, kind: 'mixed', devices: 2,
            lowest: null, highest: null, highestMaster: null, unused: null }]);
    });

    test('the MS/TP note: what the list shows, then the why, drawn from the lesson', () => {
        // Reported speech, not a quotation: the lesson's own sentence is
        // longer (see the FACTS block), and the page says the notes draw on it.
        const why = ' The BACnet MS/TP lesson explains that a token holder polls the addresses between itself and ' +
            'the next known master for newcomers, and that it never polls above its own Max_Master.';
        const r = B.check('a,1,2,1\nb,2,2,2\nc,3,2,4\nd,4,2,4\ne,5,2,6\nf,6,2,130\ng,7,2,255\nh,8,2,9\ni,9,2,');
        const notes = find(r, 'mstp-summary');
        expect(notes.length).toBe(1);
        // 255 and the missing MAC are not counted; the repeat at 4 is two devices, one address.
        expect(notes[0].text).toBe('Network 2, MS/TP: 7 devices with a valid MS/TP address, lowest address 1, ' +
            'highest 130. 1 address in use is in the 128 to 254 range. Highest address from 0 to 127: 9. ' +
            'Unused addresses from 0 to 9: 0, 3, 5, 7 and 8.' + why);
        expect(plain(r.networks)).toEqual([{ number: 2, kind: 'mstp', devices: 7, lowest: 1, highest: 130,
            highestMaster: 9, unused: [[0, 0], [3, 3], [5, 5], [7, 8]] }]);

        // Runs of three or more are written as a range; none unused says so.
        expect(find(B.check('a,1,3,4\nb,2,3,8'), 'mstp-summary')[0].text).toBe(
            'Network 3, MS/TP: 2 devices with a valid MS/TP address, lowest address 4, highest 8. ' +
            'Unused addresses from 0 to 8: 0 to 3 and 5 to 7.' + why);
        expect(find(B.check('a,1,3,0\nb,2,3,1'), 'mstp-summary')[0].text).toBe(
            'Network 3, MS/TP: 2 devices with a valid MS/TP address, lowest address 0, highest 1. ' +
            'No unused addresses from 0 to 1.' + why);
        expect(find(B.check('a,1,3,5'), 'mstp-summary')[0].text).toBe(
            'Network 3, MS/TP: 1 device with a valid MS/TP address, one address in use, 5. ' +
            'Unused addresses from 0 to 5: 0 to 4.' + why);
        // Only slave addresses: no token-ring sentence at all.
        expect(find(B.check('a,1,3,200'), 'mstp-summary')[0].text).toBe(
            'Network 3, MS/TP: 1 device with a valid MS/TP address, one address in use, 200. ' +
            '1 address in use is in the 128 to 254 range.');
        // BACnet/IP networks get no note.
        expect(codesOf(B.check('a,1,1,10.0.0.1\nb,2,1,10.0.0.2'))).toEqual([]);
    });

    test('the verdict: errors, warnings only, nothing found, or empty', () => {
        expect(B.check('A,1,1,1\nB,1,1,2').verdict).toBe('error');
        expect(B.check('A,1,1,1\nB,1,1,2').verdictText).toBe('Errors found in this list: 1 error, 0 warnings, 1 note.');
        expect(B.check('A,1,1,130').verdictText).toBe('Warnings only, no errors: 0 errors, 1 warning, 1 note.');
        expect(B.check('A,1,1,10.0.0.1').verdictText).toBe('Nothing found in this list: no errors or warnings.');
        expect(B.check('A,1,1,1').verdictText).toBe('Nothing found in this list: no errors or warnings (1 note below).');
        for (const empty of ['', '\n\n  \n', 'Name,Instance,Network,MAC', '\t\t\t']) {
            const r = plain(B.check(empty));
            expect(r, JSON.stringify(empty)).toMatchObject({ empty: true, verdict: 'empty', verdictText: '',
                devices: [], findings: [], networks: [], counts: { error: 0, warning: 0, note: 0 } });
        }
    });

    test('the example: every finding the engine can raise, and the ones it must not', () => {
        const r = B.check(B.EXAMPLE);
        expect([...new Set(codesOf(r))].sort()).toEqual([...B.CODES].sort());
        expect(r.delimiter).toBe('comma');
        expect(r.verdict).toBe('error');
        // The verdict's counts, with the repeated name (VAV-2-07) a warning.
        expect(plain(r.counts)).toEqual({ error: 12, warning: 6, note: 3 });
        expect(r.verdictText).toBe('Errors found in this list: 12 errors, 6 warnings, 3 notes.');
        expect(find(r, 'name-duplicate').map((f) => f.severity)).toEqual(['warning']);
        // EF-3's fifth cell has text in it, so the extra-cells warning is real.
        expect(plain(find(r, 'extra-cells').map((f) => f.lines)))
            .toEqual([[r.devices.find((d) => d.cells[0] === 'EF-3').line]]);
        // The pairs the example plants to show a NON-finding.
        const lineOf = (name) => r.devices.find((d) => d.cells[0] === name).line;
        const dupLines = find(r, 'mac-duplicate').flatMap((f) => f.lines);
        expect(dupLines).not.toContain(lineOf('VAV-3-01'));   // MAC 4, but network 3
        expect(dupLines).not.toContain(lineOf('BLR-1'));      // same IP, port 47809
        // Nothing in it looks like a real site: made-up names, private-range IPs.
        for (const d of r.devices) {
            expect(d.cells[0]).toMatch(/^(AHU|CH|BLR|EF|VAV|FCU|UH)-[0-9A-Z-]+(, roof)?$/);
            if (/\./.test(d.cells[3])) expect(d.cells[3]).toMatch(/^10\./);
        }
    });

    test('findings are ordered errors, warnings, notes, then by line', () => {
        const r = B.check(B.EXAMPLE);
        const rank = { error: 0, warning: 1, note: 2 };
        for (let i = 1; i < r.findings.length; i++) {
            const a = r.findings[i - 1], b = r.findings[i];
            const ok = rank[a.severity] < rank[b.severity] ||
                (rank[a.severity] === rank[b.severity] && a.lines[0] <= b.lines[0]);
            expect(ok, a.code + ' then ' + b.code).toBe(true);
        }
    });
});

// ══════════════════════════════════════════════════════════════════════
test.describe('bacnet-addressing-engine: generated lists against an oracle', () => {

    // A small deterministic generator (an LCG), so every run plays the
    // same lists and a failure names a seed that reproduces it.
    function lcg(seed) {
        let s = seed >>> 0;
        return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    }
    const pick = (rnd, arr) => arr[Math.floor(rnd() * arr.length)];

    function makeList(seed) {
        const rnd = lcg(seed);
        const n = 1 + Math.floor(rnd() * 14);
        const lines = [];
        if (rnd() < 0.3) lines.push(pick(rnd, ['Name,Instance,Network,MAC', 'Name\tDevice instance\tNet\tMAC']));
        const tab = lines.length && lines[0].includes('\t');
        for (let i = 0; i < n; i++) {
            const name = pick(rnd, ['AHU-1', 'AHU-2', 'VAV-1', 'vav-1', 'FCU-3', '', 'EF-1']);
            const inst = pick(rnd, ['1001', '1002', '1003', '1001', '4194303', '4194400', '12x', '', '0', '4194302']);
            const net = pick(rnd, ['1', '2', '2', '0', '65535', '70000', '', '3.5', '65534']);
            const mac = pick(rnd, ['1', '2', '4', '4', '127', '130', '255', '256', 'B7', '',
                '10.0.0.1', '10.0.0.1:47808', '10.0.0.1:47809', '10.0.0.2']);
            const cells = [name, inst, net, mac];
            if (rnd() < 0.1) cells.push('extra');
            lines.push(cells.join(tab ? '\t' : ','));
            if (rnd() < 0.1) lines.push('');
        }
        return lines.join(rnd() < 0.5 ? '\n' : '\r\n');
    }

    const SEEDS = Array.from({ length: 400 }, (_, i) => i + 1);

    test('every row is reported once, and the counts and verdict agree with the findings', () => {
        for (const seed of SEEDS) {
            const text = makeList(seed);
            const r = B.check(text);
            const parsed = B.parse(text);
            expect(r.devices.map((d) => d.line), 'seed ' + seed).toEqual(parsed.rows.map((x) => x.line));
            const counts = { error: 0, warning: 0, note: 0 };
            r.findings.forEach((f) => counts[f.severity]++);
            expect(plain(r.counts), 'seed ' + seed).toEqual(counts);
            const verdict = r.empty ? 'empty' : counts.error ? 'error' : counts.warning ? 'warn' : 'ok';
            expect(r.verdict, 'seed ' + seed).toBe(verdict);
            expect(B.CODES).toEqual(expect.arrayContaining(codesOf(r)));
        }
    });

    test('row severity is the worst finding that names the row, and every finding names its rows', () => {
        const rank = { ok: 0, note: 1, warning: 2, error: 3 };
        // A whole-word match: row 1 is not named by "line 12".
        const namesLine = (text, n) => new RegExp('\\bline ' + n + '\\b', 'i').test(text);
        expect(namesLine('Line 12 (A) has no name', 1)).toBe(false);
        expect(namesLine('line 12 and line 13', 1)).toBe(false);
        expect(namesLine('line 12 and line 1.', 1)).toBe(true);
        expect(namesLine('Line 1 (A): MAC address 255', 1)).toBe(true);
        for (const seed of SEEDS) {
            const r = B.check(makeList(seed));
            const worst = new Map(r.devices.map((d) => [d.line, 'ok']));
            for (const f of r.findings) {
                if (f.code === 'mstp-summary' || f.code === 'header-skipped') continue;
                for (const line of f.lines) {
                    if (rank[f.severity] > rank[worst.get(line)]) worst.set(line, f.severity);
                    // The words name each line.
                    expect(namesLine(f.text, line), `seed ${seed}: ${f.code} names line ${line}: ${f.text}`).toBe(true);
                }
            }
            for (const d of r.devices) {
                expect(d.severity, `seed ${seed} line ${d.line}`).toBe(worst.get(d.line));
                expect(d.status === 'OK', `seed ${seed} line ${d.line}`).toBe(d.severity === 'ok');
                if (d.severity !== 'ok') {
                    expect(d.status, `seed ${seed} line ${d.line}`).toMatch(/^(Error|Warning|Note): /);
                }
            }
        }
    });

    test('duplicates match a nested-loop oracle', () => {
        let named = 0;
        let caseOnly = 0;
        for (const seed of SEEDS) {
            const r = B.check(makeList(seed));
            const rows = r.devices;
            const validInst = (s) => /^[+-]?\d+$/.test(s) && Number(s) >= 0 && Number(s) <= 4194302;
            const validNet = (s) => /^[+-]?\d+$/.test(s) && Number(s) >= 1 && Number(s) <= 65534;
            const macKey = (s) => {
                if (/^\d+$/.test(s)) return Number(s) <= 254 ? 'm' + Number(s) : null;
                const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)(?::(\d+))?$/.exec(s);
                if (!m) return null;
                return 'b' + [m[1], m[2], m[3], m[4]].map(Number).join('.') + ':' + (m[5] ? Number(m[5]) : 47808);
            };
            const instDup = new Set();
            const macDup = new Set();
            const nameDup = new Set();
            for (let i = 0; i < rows.length; i++) {
                for (let j = 0; j < rows.length; j++) {
                    if (i === j) continue;
                    const a = rows[i].cells, b = rows[j].cells;
                    if (validInst(a[1]) && validInst(b[1]) && Number(a[1]) === Number(b[1])) instDup.add(rows[i].line);
                    if (validNet(a[2]) && validNet(b[2]) && Number(a[2]) === Number(b[2]) &&
                        macKey(a[3]) && macKey(a[3]) === macKey(b[3])) macDup.add(rows[i].line);
                    // The engine's header: a name on more than one row,
                    // spelled exactly the same; names that differ only in
                    // case are not matched (the generator deals VAV-1 and
                    // vav-1 for that).
                    if (a[0] !== '' && a[0] === b[0]) nameDup.add(rows[i].line);
                }
            }
            const got = (code) => new Set(find(r, code).flatMap((f) => f.lines));
            expect([...got('instance-duplicate')].sort(), 'seed ' + seed).toEqual([...instDup].sort());
            expect([...got('mac-duplicate')].sort(), 'seed ' + seed).toEqual([...macDup].sort());
            expect([...got('name-duplicate')].sort(), 'seed ' + seed).toEqual([...nameDup].sort());
            if (rows.some((x, i) => rows.some((y, j) => i !== j && x.cells[0] !== y.cells[0] &&
                x.cells[0].toLowerCase() === y.cells[0].toLowerCase()))) caseOnly++;
            if (nameDup.size) named++;
        }
        // Anti-vacuity: the sweep deals repeated names, and names that
        // differ only in case.
        expect(named, 'seeds with a repeated name').toBeGreaterThan(0);
        expect(caseOnly, 'seeds with two names that differ only in case').toBeGreaterThan(0);
    });

    // An export pasted back into the box reads as the same devices
    // (codebase-issues #350). The CSV and the copied table open with a
    // Line column and close with a Status column, which the reader leaves
    // out, and the formula guard's quote comes off. Checked on the
    // example, on a list of guarded and quoted cells, and on every
    // generated list, against the cells the first check read.
    test('an exported list pasted back reads as the same devices', () => {
        const guarded = [
            'Name;ID;Net;MAC',
            '"=HYPERLINK(""x"")";1;1;1', '+SUM;+5;1;2', '-3dB;-5;1;3', '@cmd;4;1;4',
            '"Say ""hi""";5;1;5', '"Fan, roof";6;2;10.0.0.9', 'Fan;7;2;10.0.0.9:47809;spare', ';8;2;', '',
            "'kept;9;3;6",
        ].join('\r\n');
        let checked = 0;
        for (const text of [B.EXAMPLE, guarded].concat(SEEDS.map((seed) => makeList(seed)))) {
            const r = B.check(text);
            if (r.empty) continue;
            const cells = plain(r.devices.map((d) => d.cells));
            for (const [kind, out, delimiter] of [['copied table', B.toTsv(r), 'tab'], ['CSV', B.toCsv(r), 'comma']]) {
                const back = B.check(out);
                expect(plain(back.devices.map((d) => d.cells)), kind).toEqual(cells);
                expect(back.delimiter, kind).toBe(delimiter);
                expect(plain(back.header), kind).toEqual({ line: 1, cell: 'Device instance' });
                expect(codesOf(back), kind).not.toContain('extra-cells');
                checked += 1;
            }
        }
        expect(checked, 'sanity: the sweep reached the generated lists').toBeGreaterThan(700);
    });
});

// ══════════════════════════════════════════════════════════════════════
test.describe('bacnet-addressing-engine: CSV and the clipboard', () => {

    // An RFC 4180 reader, written here so the CSV is checked by something
    // other than the code that wrote it.
    function readCsv(s) {
        const rows = [];
        let row = [], cur = '', q = false;
        for (let i = 0; i < s.length; i++) {
            const c = s[i];
            if (q) {
                if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; }
                else cur += c;
            } else if (c === '"') q = true;
            else if (c === ',') { row.push(cur); cur = ''; }
            else if (c === '\r' && s[i + 1] === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; i++; }
            else cur += c;
        }
        if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
        return rows;
    }

    test('BOM, a header row, CRLF after every record, the line number and the cells as entered', () => {
        const r = B.check(B.EXAMPLE);
        const csv = B.toCsv(r);
        expect(csv.charCodeAt(0)).toBe(0xFEFF);
        expect(csv.endsWith('\r\n')).toBe(true);
        expect(/[^\r]\n/.test(csv)).toBe(false);          // no bare LF
        const rows = readCsv(csv.slice(1));
        expect(rows[0]).toEqual(['Line', 'Name', 'Device instance', 'Network number', 'MAC address', 'Status']);
        expect(rows.length).toBe(r.devices.length + 1);
        rows.slice(1).forEach((row, i) => {
            expect(row, 'row ' + i).toEqual([String(r.devices[i].line)].concat(r.devices[i].cells, [r.devices[i].status]));
        });
        // The quoted name in the example survives as one field, after its
        // line number (line 1 is the example's header row).
        expect(csv).toContain('\r\n6,"EF-1, roof",1005,1,10.0.5.22,OK\r\n');
        // The Line column is the number the findings give: a finding that
        // says "line N" points at the CSV row whose first field is N.
        const byLine = new Map(rows.slice(1).map((row) => [row[0], row]));
        for (const f of r.findings) {
            if (f.code === 'mstp-summary' || f.code === 'header-skipped') continue;
            for (const line of f.lines) expect(byLine.has(String(line)), f.code + ' line ' + line).toBe(true);
        }
        // A blank line in the box shifts the numbers, and the export follows.
        const gap = readCsv(B.toCsv(B.check('A,1,1,1\n\n\nB,2,1,2')).slice(1));
        expect(gap.slice(1).map((row) => row[0])).toEqual(['1', '4']);
    });

    test('quotes are doubled, and a formula-looking cell is made text', () => {
        const r = B.check('"=HYPERLINK(""x"")",1,1,1\n+SUM,2,1,2\n-3dB,3,1,3\n@cmd,4,1,4\n"Say ""hi""",5,1,5');
        const rows = readCsv(B.toCsv(r).slice(1)).slice(1).map((row) => row[1]);
        expect(rows).toEqual(["'=HYPERLINK(\"x\")", "'+SUM", "'-3dB", "'@cmd", 'Say "hi"']);
        expect(B.toCsv(r)).toContain('\r\n1,"\'=HYPERLINK(""x"")",1,1,1,');
        // A negative instance is shown guarded too — the guard is on the
        // first character, whatever the column.
        const neg = B.check('A,-5,1,1');
        expect(readCsv(B.toCsv(neg).slice(1))[1][2]).toBe("'-5");
    });

    test('the clipboard copy: the same rows, with the line number, tab-separated, guarded the same way', () => {
        const r = B.check(B.EXAMPLE);
        const tsv = B.toTsv(r);
        const lines = tsv.split('\n');
        expect(lines.pop()).toBe('');
        expect(lines.length).toBe(r.devices.length + 1);
        expect(lines[0]).toBe('Line\tName\tDevice instance\tNetwork number\tMAC address\tStatus');
        lines.slice(1).forEach((l, i) => {
            expect(l.split('\t')).toEqual([String(r.devices[i].line)].concat(r.devices[i].cells, [r.devices[i].status]));
        });
        const odd = B.check('"tab\there",1,1,1\n=1+1,2,1,2');
        expect(B.toTsv(odd).split('\n').slice(1, 3).map((l) => l.split('\t').slice(0, 2)))
            .toEqual([['1', 'tab here'], ['2', "'=1+1"]]);
    });
});

// ══════════════════════════════════════════════════════════════════════
test.describe('bacnet-addressing-engine: the pages its header cites still carry the phrases it rests on', () => {

    // The engine states these facts; each phrase below is the supporting
    // line on the site's own page (the engine header says which). If a
    // lesson is edited and the phrase goes, this fails, and the engine's
    // sentence has to be re-checked against the new wording.
    const read = (p) => fs.readFileSync(path.join(HTML, p), 'utf8').replace(/\s+/g, ' ');
    const FACTS = [
        ['education/bacnet-networking.html', 'integer (range 0 to 4,194,302) that uniquely identifies a controller across the entire BACnet internetwork'],
        ['education/bacnet-networking.html', 'Network number <code>0</code> means "the local network — wherever this message originated"'],
        ['education/bacnet-networking.html', '<code>65535</code> means "broadcast to every network."'],
        ['education/bacnet-networking.html', 'Useful network numbers are 1 to 65534'],
        ['education/bacnet-networking.html', 'share a single data link (one MS/TP bus, or one BACnet/IP UDP broadcast domain)'],
        ['education/bacnet-networking.html', 'the MAC is six bytes: four bytes of IPv4 address plus two bytes of UDP port'],
        ['education/bacnet-mstp.html', 'The <strong>MAC address</strong> (0–127 for masters)'],
        ['education/bacnet-mstp.html', 'it only has to be unique <em>on this segment</em>'],
        ['education/bacnet-mstp.html', 'sends a <em>Poll-For-Master</em> to addresses between itself and the next known master, inviting newcomers into the ring'],
        ['education/bacnet-mstp.html', 'but it never polls above its own <code>Max_Master</code>'],
        ['education/bacnet-mstp.html', 'only the device holding the token may initiate a message'],
        ['tools/bacnet-ip-converter.html', 'instance 4194303 is the unassigned/wildcard value'],
        ['tools/bacnet-ip-converter.html', 'the default is 47808 (0xBAC0)'],
    ];
    for (const [file, phrase] of FACTS) {
        test(`${file} still says: ${phrase.slice(0, 60)}…`, () => {
            expect(read(file)).toContain(phrase);
        });
    }
});
