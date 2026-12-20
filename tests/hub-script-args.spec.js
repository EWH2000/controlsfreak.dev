// The two scripts that publish to the owner's home hub —
// .github/scripts/build-board.mjs (`npm run board`) and
// .github/scripts/publish-preview.mjs (`npm run publish:preview`) — must
// refuse an argument they do not know, with their usage and a non-zero
// exit, before they write anything (codebase-issues #359). Each reads its
// flags with process.argv.includes(), so an unknown one used to be ignored
// and the script published: `build-board.mjs --help` did exactly that.
//
// Pure Node, no browser: the `page` fixture is unused. Each run gets a
// throwaway HOME holding an empty caddy/dashboard, which is the one place
// either script's default destination can resolve to, so even a script
// that ignored the argument would write there and never to the real hub.
// Nothing here runs either script in a way that publishes.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { test, expect } = require('@playwright/test');

const ROOT = path.join(__dirname, '..');
const SCRIPTS = [
    { name: 'build-board.mjs', leaf: 'cfboard', cases: [['--help'], ['--dry-run', '--bogus'], ['--stdout', '-x']] },
    { name: 'publish-preview.mjs', leaf: 'cfdev', cases: [['--help'], ['--dry-run', '--bogus'], ['--biuld']] },
];

function run(script, args) {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-hub-args-'));
    const dashboard = path.join(home, 'caddy', 'dashboard');
    fs.mkdirSync(dashboard, { recursive: true });
    const env = Object.assign({}, process.env, { HOME: home });
    delete env.CF_BOARD_DIR;
    delete env.CF_PREVIEW_DIR;
    try {
        const r = spawnSync(process.execPath, [path.join(ROOT, '.github', 'scripts', script), ...args],
            { cwd: ROOT, env, encoding: 'utf8', timeout: 60000 });
        return { status: r.status, stderr: r.stderr, stdout: r.stdout, written: fs.readdirSync(dashboard) };
    } finally {
        fs.rmSync(home, { recursive: true, force: true });
    }
}

for (const { name, cases } of SCRIPTS) {
    for (const args of cases) {
        const unknown = args.filter((a) => !['--dry-run', '--stdout', '--build'].includes(a));
        test(`${name} ${args.join(' ')}: refused with the usage, nothing written`, () => {
            const r = run(name, args);
            expect(r.status, r.stderr).toBe(1);
            expect(r.stderr).toContain('unknown argument: ' + unknown.join(' '));
            expect(r.stderr).toContain('usage: npm run ');
            expect(r.stdout, 'no HTML and no progress lines').toBe('');
            expect(r.written, 'nothing created in the hub dashboard').toEqual([]);
        });
    }
}
