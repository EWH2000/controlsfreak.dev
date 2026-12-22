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
    const { tidy, snap, clamp } = loadUtil();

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
