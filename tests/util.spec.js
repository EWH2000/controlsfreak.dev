// Pure Node tests for the classic script. The sandbox supplies the
// window object that receives the public helpers.

const fs   = require('node:fs');
const path = require('node:path');
const vm   = require('node:vm');
const { test, expect } = require('@playwright/test');

function loadUtil() {
    const src = fs.readFileSync(
        path.join(__dirname, '..', 'html', 'scripts', 'util.js'), 'utf8');
    const sandbox = { window: {} };
    vm.runInNewContext(src, sandbox);
    return sandbox.window.Util;
}

const root = path.join(__dirname, '..', 'html');

function* sources(pattern) {
    for (const file of fs.readdirSync(root, { recursive: true })) {
        if (pattern.test(file) && file !== path.join('scripts', 'util.js')) {
            yield [file, fs.readFileSync(path.join(root, file), 'utf8')];
        }
    }
}

test('tidy formats strings, snap rounds numbers and clamp bounds values', () => {
    const { tidy, snap, clamp, f2c, c2f } = loadUtil();

    expect(tidy(1.5, 2)).toBe('1.5');
    expect(tidy(2, 2)).toBe('2');
    expect(tidy(1234.5678, 1)).toBe('1234.6');
    expect(tidy(-3.14159, 3)).toBe('-3.142');
    expect(tidy(0.1 + 0.2, 2)).toBe('0.3');
    expect(tidy(-0.004, 2)).toBe('0');
    expect(tidy(99.995, 2)).toBe('100');
    expect(tidy(12, 0)).toBe('12');

    expect(snap(1234.5678, 1)).toBe(1234.6);
    expect(snap(0.1 + 0.2, 2)).toBe(0.3);
    expect(snap(2, 2)).toBe(2);

    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
    expect(clamp(2, 0, 3)).toBe(2);

    for (const x of [32, 212, -40, 68.3, 37.7]) {
        expect.soft(Object.is(f2c(x), (x - 32) * 5 / 9)).toBe(true);
        expect.soft(Object.is(c2f(x), x * 9 / 5 + 32)).toBe(true);
    }
});

test('no page keeps its own copy of tidy or snap', () => {
    const failures = [];
    for (const [file, src] of sources(/\.(html|njk|js)$/)) {
        src.split(/\r?\n/).forEach((line, index) => {
            if (/\b(?:const|let|var)\s+tidy\s*=(?!\s*Util\.tidy;)/.test(line)
                || /\bfunction\s+tidy(?![\w$])/.test(line)
                || line.includes('parseFloat(tidy(n, dp))')) {
                failures.push(`${file}:${index + 1} ${line.trim()}`);
            }
        });
    }
    expect(failures).toEqual([]);
});

// Files that keep their own clamp, each with the reason.
const ALLOWED_CLAMP = {
    [path.join('index.html')]: 'the home page: one helper is not worth another script request there',
    [path.join('scripts', 'cw-program-host.js')]: 'an engine script: its spec evaluates it in a vm, where Util does not exist',
    [path.join('scripts', 'fbe-editor.js')]: 'a shared script three pages load: taking Util.clamp would make each of them load util.js first',
    [path.join('scripts', 'fbe-engine.js')]: 'an engine script: its spec evaluates it in a vm, where Util does not exist',
    [path.join('scripts', 'hydronic-engine.js')]: 'an engine script: its spec evaluates it in a vm, where Util does not exist',
    [path.join('scripts', 'refrigerant-loop-engine.js')]: 'an engine script: its spec evaluates it in a vm, where Util does not exist',
};

test('no file keeps its own copy of clamp, except the ones listed with a reason', () => {
    const failures = [];
    const found = new Set();
    for (const [file, src] of sources(/\.(html|njk|js)$/)) {
        src.split(/\r?\n/).forEach((line, index) => {
            if (/\b(?:const|let|var)\s+clamp\s*=(?!\s*Util\.clamp;)/.test(line)
                || /\bfunction\s+clamp(?![\w$])/.test(line)) {
                found.add(file);
                if (!Object.hasOwn(ALLOWED_CLAMP, file)) {
                    failures.push(`${file}:${index + 1} ${line.trim()}`);
                }
            }
        });
    }
    for (const [file, reason] of Object.entries(ALLOWED_CLAMP)) {
        if (!found.has(file)) failures.push(`${file}: no clamp copy`);
        if (typeof reason !== 'string' || !reason.trim()) {
            failures.push(`${file}: missing reason`);
        }
    }
    expect(failures).toEqual([]);
});

const ALLOWED_F2C = {
    [path.join('scripts', 'units.js')]: 'the site layout loads units.js before any page loads util.js',
    [path.join('scripts', 'thermistor-data.js')]: 'the data integrity spec evaluates the curves in a vm without Util',
};

test('no file keeps its own °F ↔ °C function, except the ones listed with a reason', () => {
    const failures = [];
    const found = new Set();
    const declaration = /\b(?:function|const|let|var)\s+(?:F2C|C2F|f2c|c2f)(?![\w$])/g;
    for (const [file, src] of sources(/\.(html|njk|js)$/)) {
        src.split(/\r?\n/).forEach((line, index) => {
            for (const match of line.matchAll(declaration)) {
                const body = line.slice(match.index + match[0].length);
                if (/^\s*=\s*Util\.(?:f2c|c2f);/.test(body)) continue;
                if (/^[^;]*\bUtil\.(?:f2c|c2f)\s*\(/.test(body)) continue;
                found.add(file);
                if (!Object.hasOwn(ALLOWED_F2C, file)) {
                    failures.push(`${file}:${index + 1} ${line.trim()}`);
                }
            }
        });
    }
    for (const [file, reason] of Object.entries(ALLOWED_F2C)) {
        if (!found.has(file)) failures.push(`${file}: no °F ↔ °C copy`);
        if (typeof reason !== 'string' || !reason.trim()) {
            failures.push(`${file}: missing reason`);
        }
    }
    expect(failures).toEqual([]);
});

test('pages load util.js before using Util', () => {
    const users = [];
    const tag = '<script src="/scripts/util.js"></script>';
    for (const [file, src] of sources(/\.html$/)) {
        if (src.includes('Util.tidy')) users.push(file);
        const firstUse = src.indexOf('Util.');
        if (firstUse === -1) continue;
        expect(src.slice(0, firstUse).includes(tag), file).toBe(true);
    }
    expect(users).not.toHaveLength(0);
});
