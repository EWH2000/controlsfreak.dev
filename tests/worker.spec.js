// Worker tests (audit-2026-06 #45): src/worker.js had zero coverage —
// a LEGACY_TOOL_REDIRECTS target drifting to a 404 would ship green
// even though CLAUDE.md instructs growing the map on every page move.
// Node-side like psychro-engine.spec.js: the redirect-target check is
// the PAGES-drift-test pattern against _site/ (built by the webServer
// hook before any test runs), and the behavioral checks import the
// ES-module worker with a stubbed env.ASSETS — un-fixme'ing the spirit
// of the parked honeypot item (codebase-issues #20 bullet 5).

const { test, expect } = require('@playwright/test');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const WORKER_PATH = path.join(__dirname, '..', 'src', 'worker.js');
const REPO_PKG = path.join(__dirname, '..', 'package.json');
const SITE = path.join(__dirname, '..', '_site');
const ORIGIN = 'https://controlsfreak.dev';
// The version the Worker compares a `?v=` against, read from the same
// package.json the build and the Worker read — never typed in here, so a
// version bump can't strand it.
const REAL_VERSION = JSON.parse(fs.readFileSync(REPO_PKG, 'utf8')).version;
// The worker's one package.json import, matched as a whole line.
const PKG_IMPORT_RE = /^import pkg from "\.\.\/package\.json" with \{ type: "json" \};$/gm;

test('every LEGACY_TOOL_REDIRECTS target resolves under _site/ (#45)', () => {
    const src = fs.readFileSync(WORKER_PATH, 'utf8');
    const entries = [...src.matchAll(/"(\/[^"]+\.html)":\s+"(\/[^"]+\.html)"/g)];
    expect(entries.length, 'sanity: the redirect map has entries').toBeGreaterThanOrEqual(3);
    for (const [, from, to] of entries) {
        const built = path.join(__dirname, '..', '_site', to);
        expect(fs.existsSync(built), `${from} → ${to} must exist in _site`).toBe(true);
    }
});

async function loadWorker(pkgPath = REPO_PKG) {
    // package.json declares no "type", so Node reads a .js file as
    // CommonJS. Node 22 still import()s the worker by its .js path, but
    // only by re-parsing it as an ES module once the CommonJS parse
    // fails, and it prints a MODULE_TYPELESS_PACKAGE_JSON warning when it
    // does. A copy with a .mjs extension is an ES module by its name, so
    // the worker is copied to a temp .mjs first.
    // In the OS temp folder the worker's `../package.json` import would
    // not resolve, so that one import is rewritten to the absolute file:
    // URL of `pkgPath` — the repo's package.json unless a test passes a
    // scratch one. The rewrite throws unless it finds exactly one import
    // to change.
    // The dynamic-import cache makes repeat calls within a run cheap.
    // Node caches a module by URL, so the temp file's name carries a hash
    // of `pkgPath`: two package files get two modules, not one.
    // Name the temp file per-process too: fullyParallel runs this spec across
    // several worker processes, and fs.writeFileSync isn't atomic, so a
    // shared fixed path let one process import() a half-written module
    // (undefined .default → "Cannot read properties of undefined") — one
    // mechanism behind the "one random full-suite failure" flake (#151).
    const src = fs.readFileSync(WORKER_PATH, 'utf8');
    const found = [...src.matchAll(PKG_IMPORT_RE)].length;
    if (found !== 1) {
        throw new Error(
            `loadWorker: expected exactly 1 line \`import pkg from "../package.json" ` +
            `with { type: "json" };\` in src/worker.js, found ${found}`);
    }
    const pkgUrl = pathToFileURL(pkgPath).href;
    const rewritten = src.replace(PKG_IMPORT_RE,
        () => `import pkg from ${JSON.stringify(pkgUrl)} with { type: "json" };`);
    const tag = crypto.createHash('sha1').update(pkgPath).digest('hex').slice(0, 10);
    const tmp = path.join(os.tmpdir(), `cf-worker-under-test-${process.pid}-${tag}.mjs`);
    fs.writeFileSync(tmp, rewritten);
    return (await import(pathToFileURL(tmp).href)).default;
}

const stubEnv = () => ({
    ASSETS: { fetch: () => new Response('asset', { status: 200 }) },
    TURNSTILE_SECRET: 'test-secret',
    RESEND_API_KEY: 'test-key',
});

test('legacy tool URLs 301 to their simulator homes', async () => {
    const worker = await loadWorker();
    const res = await worker.fetch(
        new Request(ORIGIN + '/tools/pid-tuner.html'), stubEnv());
    expect(res.status).toBe(301);
    expect(res.headers.get('location')).toBe(ORIGIN + '/simulators/pid-tuner.html');
});

test('legacy redirect preserves the query string (#133)', async () => {
    const worker = await loadWorker();
    const res = await worker.fetch(
        new Request(ORIGIN + '/tools/pid-tuner.html?utm_source=nl&x=1'), stubEnv());
    expect(res.status).toBe(301);
    expect(res.headers.get('location'))
        .toBe(ORIGIN + '/simulators/pid-tuner.html?utm_source=nl&x=1');
});

test('a 304 from ASSETS keeps the immutable header on a fingerprinted path (#132)', async () => {
    const worker = await loadWorker();
    // run_worker_first:true means env.ASSETS.fetch answers a conditional
    // request for a fingerprinted asset with a 304 (Not Modified), whose
    // .ok is false — the worker must still re-apply the long-lived header.
    const env = { ...stubEnv(), ASSETS: { fetch: () => new Response(null, { status: 304 }) } };
    const res = await worker.fetch(new Request(ORIGIN + `/scripts/units.js?v=${REAL_VERSION}`), env);
    expect(res.status).toBe(304);
    expect(res.headers.get('cache-control')).toContain('immutable');
    // A 304 on an UNversioned path stays on the revalidate default (no header
    // the worker adds) — the ?v= opt-in still gates it.
    const res2 = await worker.fetch(new Request(ORIGIN + '/scripts/units.js'), env);
    expect(res2.status).toBe(304);
    expect(res2.headers.get('cache-control')).toBeNull();
});

test('a 304 for a v that is not this build\'s keeps the header ASSETS sent (#373)', async () => {
    const worker = await loadWorker();
    // ASSETS answers with its revalidate default here, so the check can
    // tell "left alone" from "rewritten".
    const DEFAULT_CC = 'public, max-age=0, must-revalidate';
    const env = {
        ...stubEnv(),
        ASSETS: { fetch: () => new Response(null, {
            status: 304,
            headers: { 'cache-control': DEFAULT_CC },
        }) },
    };
    const mine = await worker.fetch(new Request(ORIGIN + `/scripts/units.js?v=${REAL_VERSION}`), env);
    expect(mine.status).toBe(304);
    expect(mine.headers.get('cache-control')).toContain('immutable');
    const other = await worker.fetch(new Request(ORIGIN + '/scripts/units.js?v=0.0.0'), env);
    expect(other.status).toBe(304);
    expect(other.headers.get('cache-control')).toBe(DEFAULT_CC);
});

test('a 307 normalization redirect from ASSETS is upgraded to 301 (Bing dup-title fix)', async () => {
    const worker = await loadWorker();
    // html_handling ("auto-trailing-slash") 307s the non-canonical form of a
    // real asset (/foo.html, /dir no-slash) to the clean URL. A 307 is
    // temporary, so crawlers keep the source URL indexed — Bing indexed both
    // /tools/foo.html and /tools/foo as identical pages. The worker upgrades it
    // to a permanent 301 to consolidate; the Location is forwarded verbatim
    // (the worker never recomputes the target — a relative Location would also
    // make Response.redirect() throw, which is why it builds a plain Response).
    const env = {
        ...stubEnv(),
        ASSETS: { fetch: () => new Response(null, {
            status: 307,
            headers: { location: '/tools/signal-scaling' },
        }) },
    };
    const res = await worker.fetch(
        new Request(ORIGIN + '/tools/signal-scaling.html'), env);
    expect(res.status).toBe(301);
    expect(res.headers.get('location')).toBe('/tools/signal-scaling');
});

test('non-POST /api/contact is 405 with Allow', async () => {
    const worker = await loadWorker();
    const res = await worker.fetch(
        new Request(ORIGIN + '/api/contact'), stubEnv());
    expect(res.status).toBe(405);
    expect(res.headers.get('allow')).toBe('POST');
});

test('cross-origin POST is rejected before parsing', async () => {
    const worker = await loadWorker();
    const res = await worker.fetch(
        new Request(ORIGIN + '/api/contact', {
            method: 'POST',
            headers: { origin: 'https://evil.example' },
            body: new URLSearchParams({ message: 'hi' }),
        }), stubEnv());
    expect(res.status).toBe(403);
});

test('honeypot submissions get a success-shaped response and send nothing', async () => {
    const worker = await loadWorker();
    // The "website" field is invisible to humans; a filled value walks
    // the bot path — success-shaped JSON, no Turnstile or Resend call
    // (this test makes no network requests; reaching either upstream
    // would throw on the stub secrets).
    // Constructed Requests don't get a synthesized Content-Length the
    // way a dispatched browser POST does — set it like the real form.
    const body = new URLSearchParams({
        website: 'http://spam.example',
        email: 'bot@example.com',
        message: 'buy things',
        'cf-turnstile-response': 'tok',
    }).toString();
    const res = await worker.fetch(
        new Request(ORIGIN + '/api/contact', {
            method: 'POST',
            headers: {
                origin: ORIGIN,
                'content-type': 'application/x-www-form-urlencoded',
                'content-length': String(body.length),
            },
            body,
        }), stubEnv());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
});

test('absent Content-Length is rejected (MAX_BODY hardening)', async () => {
    const worker = await loadWorker();
    // A chunked/hand-crafted POST without Content-Length used to skip
    // the size pre-check entirely — formData() has no documented
    // ceiling below the platform cap. The site's own form always sends
    // the header.
    const res = await worker.fetch(
        new Request(ORIGIN + '/api/contact', {
            method: 'POST',
            headers: { origin: ORIGIN },
            body: new ReadableStream({
                start(c) { c.enqueue(new TextEncoder().encode('message=hi')); c.close(); },
            }),
            duplex: 'half',
        }), stubEnv());
    expect(res.status).toBe(411);
});

// codebase-issues #84 and #373: long-lived asset caching. Fonts are
// immutable by name. /scripts/*, /styles.css and /assets/* are immutable
// only when the request's `v` equals the version this Worker was built
// with (package.json's) — no `v`, an empty one or any other version stays
// on the safe revalidate default, and HTML is never touched. The stub
// ASSETS sets no cache-control, so `null` means the worker added none.
// One test per row, so a run reports every row that breaks, not the first.

// A version that looks older than the real one: one numeric part is
// lowered, so it can't equal the real one.
const OLDER_VERSION = (() => {
    const [maj, min, pat] = REAL_VERSION.split('.').map(Number);
    if (pat > 0) return `${maj}.${min}.${pat - 1}`;
    if (min > 0) return `${maj}.${min - 1}.0`;
    return `${maj - 1}.0.0`;
})();
const IMMUTABLE = 'public, max-age=31536000, immutable';
for (const [label, reqPath, want] of [
    ['a font, no v',                   '/assets/fonts/overpass-latin-var.woff2', IMMUTABLE],
    ['a script, this build\'s v',      `/scripts/units.js?v=${REAL_VERSION}`, IMMUTABLE],
    ['styles.css, this build\'s v',    `/styles.css?v=${REAL_VERSION}`, IMMUTABLE],
    ['a script, no v',                 '/scripts/units.js', null],
    ['HTML, this build\'s v',          `/tools/signal-scaling.html?v=${REAL_VERSION}`, null],
    ['the home page',                  '/', null],
    ['styles.css, another version',    '/styles.css?v=0.0.0', null],
    ['a script, another version',      '/scripts/units.js?v=0.0.0', null],
    ['styles.css, an older version',   `/styles.css?v=${OLDER_VERSION}`, null],
    ['styles.css, an empty v',         '/styles.css?v=', null],
    ['a script, an empty v',           '/scripts/units.js?v=', null],
    ['styles.css, another v first',    `/styles.css?v=0.0.0&v=${REAL_VERSION}`, null],
    // The first `v` wins (searchParams.get). Marking this one is
    // harmless: ASSETS matches a file by its path alone, so the bytes
    // are this build's own, whatever the second `v` says.
    ['styles.css, this build\'s v first', `/styles.css?v=${REAL_VERSION}&v=0.0.0`, IMMUTABLE],
]) {
    test(`asset cache-control: ${label} → ${want ? 'immutable' : 'not marked'} (#84, #373)`, async () => {
        const worker = await loadWorker();
        const res = await worker.fetch(new Request(ORIGIN + reqPath), stubEnv());
        expect(res.headers.get('cache-control')).toBe(want);
    });
}

// With no version string to compare against, BUILD_VERSION is null — and
// without that guard `get("v") === null` would hold for every request
// with no `v`, marking every unversioned file under /scripts/, /assets/
// and /styles.css immutable.
test('asset cache-control: a package.json with no version marks only the fonts (#373)', async () => {
    const scratchPkg = path.join(os.tmpdir(), `cf-worker-pkg-no-version-${process.pid}.json`);
    fs.writeFileSync(scratchPkg, '{}');
    const worker = await loadWorker(scratchPkg);
    const get = async (reqPath) => {
        const res = await worker.fetch(new Request(ORIGIN + reqPath), stubEnv());
        return res.headers.get('cache-control');
    };
    expect(await get('/scripts/units.js')).toBeNull();
    expect(await get('/styles.css?v=')).toBeNull();
    expect(await get('/assets/fonts/overpass-latin-var.woff2')).toBe(IMMUTABLE);
    // An empty version string is no version either: BUILD_VERSION is null
    // for it too, so an empty `v` does not match it.
    const emptyPkg = path.join(os.tmpdir(), `cf-worker-pkg-empty-version-${process.pid}.json`);
    fs.writeFileSync(emptyPkg, '{"version":""}');
    const emptyWorker = await loadWorker(emptyPkg);
    const res = await emptyWorker.fetch(new Request(ORIGIN + '/styles.css?v='), stubEnv());
    expect(res.headers.get('cache-control')).toBeNull();
});

// The contract between the build and the Worker: the `?v=` strings the
// built pages actually carry are the ones the Worker marks. Taken LITERALLY
// from _site — never rebuilt here from the version — so if head.njk's
// styles.css link, page.njk's units.js tag or the gloss transform's
// gloss.js tag stamps something else, this test breaks; page.njk's other
// script tags are not read. The gloss page
// is one whose built HTML injects /scripts/gloss.js?v=.
test('the ?v= on two built pages is the one the Worker marks (#373)', async () => {
    const worker = await loadWorker();
    const STALE = '_site/ may be stale — run npm run build';
    const PICKS = [
        ['/index.html', ['styles.css', 'units.js']],
        ['/education/bacnet-basics.html', ['styles.css', 'units.js', 'gloss.js']],
    ];
    const RES = {
        'styles.css': /\bhref="(\/styles\.css\?[^"]*)"/,
        'units.js': /\bsrc="(\/scripts\/units\.js\?[^"]*)"/,
        'gloss.js': /\bsrc="(\/scripts\/gloss\.js\?[^"]*)"/,
    };
    for (const [page, wanted] of PICKS) {
        const file = path.join(SITE, page);
        expect(fs.existsSync(file), `${page} is not built — ${STALE}`).toBe(true);
        const html = fs.readFileSync(file, 'utf8');
        for (const name of wanted) {
            const m = html.match(RES[name]);
            expect(m, `${page}: no ${name} reference with a query — ${STALE}`).not.toBeNull();
            const raw = m[1];
            const res = await worker.fetch(new Request(new URL(raw, ORIGIN)), stubEnv());
            expect(res.headers.get('cache-control'),
                `${page}: ${raw} was not marked immutable; package.json says ` +
                `${REAL_VERSION} — ${STALE}`).toBe(IMMUTABLE);
        }
    }
});

// ── handleContact security paths (#94) ──────────────────────────────
// The honeypot test above is the only one that reaches into the POST
// body, and it short-circuits at worker.js's honeypot return — BEFORE
// the Turnstile gate, the hostname pin, and Resend. Those are the
// worker's only real attack surface, and a fail-OPEN regression there
// (relaxing the gate to `!== false`, dropping the hostname pin) ships
// green because the worker fails soft with no console error. The worker
// calls bare fetch() for both upstreams (= globalThis.fetch, resolved
// at call time), so we drive every branch by swapping globalThis.fetch.

// A well-formed submission that clears every pre-Turnstile gate: no
// honeypot, valid email/message, a token. Per-test tweaks via overrides.
function validBody(overrides = {}) {
    return new URLSearchParams({
        email: 'tech@example.com',
        message: 'A genuine question about BACnet MS/TP wiring.',
        name: 'A. Tech',
        'cf-turnstile-response': 'turnstile-token',
        ...overrides,
    }).toString();
}

// Stubbed fetch that routes by upstream URL. `verify` is the parsed
// siteverify JSON (status defaults 200); `verifyStatus` forces a non-2xx
// siteverify; the *Throws flags simulate a network failure / timeout.
function fetchStub({ verify, verifyStatus = 200, verifyThrows = false,
                    resendStatus = 200, resendThrows = false } = {}) {
    return async (url) => {
        const u = String(url);
        if (u.includes('siteverify')) {
            if (verifyThrows) throw new Error('siteverify unreachable');
            return new Response(JSON.stringify(verify ?? {}), { status: verifyStatus });
        }
        if (u.includes('api.resend.com')) {
            if (resendThrows) throw new Error('resend unreachable');
            return new Response('{"id":"stub"}', { status: resendStatus });
        }
        throw new Error('unexpected upstream fetch: ' + u);
    };
}

// POST a contact form with globalThis.fetch swapped for `stub`, restored
// in finally so one test's stub can't leak into the next.
async function postContact(worker, { body = validBody(), stub, headers = {} } = {}) {
    const realFetch = globalThis.fetch;
    if (stub) globalThis.fetch = stub;
    try {
        return await worker.fetch(new Request(ORIGIN + '/api/contact', {
            method: 'POST',
            headers: {
                origin: ORIGIN,
                'content-type': 'application/x-www-form-urlencoded',
                'content-length': String(Buffer.byteLength(body)),
                ...headers,
            },
            body,
        }), stubEnv());
    } finally {
        globalThis.fetch = realFetch;
    }
}

const GOOD_VERIFY = { success: true, hostname: 'controlsfreak.dev' };

test('valid submission: passing Turnstile + Resend ok → 200', async () => {
    const worker = await loadWorker();
    const res = await postContact(worker, { stub: fetchStub({ verify: GOOD_VERIFY }) });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
});

// Turnstile must fail CLOSED — the gate is success === true, not "not
// false". A degraded siteverify body that merely lacks a real success
// must reject (the exact mistake the worker comment warns against).
for (const [label, verify] of [
    ['empty object',          {}],
    ['success: null',         { success: null }],
    ['success: "true" string', { success: 'true' }],
    ['success: false',        { success: false }],
]) {
    test(`Turnstile fails closed on degraded verify (${label}) → 400`, async () => {
        const worker = await loadWorker();
        // hostname present so ONLY the success check can reject here.
        const res = await postContact(worker, {
            stub: fetchStub({ verify: { hostname: 'controlsfreak.dev', ...verify } }),
        });
        expect(res.status).toBe(400);
    });
}

test('Turnstile non-2xx siteverify fails closed → 400', async () => {
    const worker = await loadWorker();
    const res = await postContact(worker, {
        stub: fetchStub({ verify: GOOD_VERIFY, verifyStatus: 502 }),
    });
    expect(res.status).toBe(400);
});

test('Turnstile siteverify network failure fails closed → 400', async () => {
    const worker = await loadWorker();
    const res = await postContact(worker, { stub: fetchStub({ verifyThrows: true }) });
    expect(res.status).toBe(400);
});

test('hostname pin rejects a token minted on another host → 400 (#34)', async () => {
    const worker = await loadWorker();
    const res = await postContact(worker, {
        stub: fetchStub({ verify: { success: true, hostname: 'localhost' } }),
    });
    expect(res.status).toBe(400);
});

// The two Resend-failure tests exercise the worker's console.error
// handlers, so a fully PASSING run used to print an error line and a
// full stack trace into the reporter output — clean runs looked dirty
// and a real failure was harder to spot (#173). Capture console.error
// for the duration of `fn` and hand the calls back for assertion:
// quieter AND stronger (the tests now prove the worker logged). The
// finally-restore holds even when an expect inside `fn` throws, and
// Playwright runs tests sequentially within a worker process, so no
// other test's output is swallowed. src/worker.js logging untouched.
async function captureConsoleError(fn) {
    const calls = [];
    const realError = console.error;
    console.error = (...args) => { calls.push(args); };
    try {
        return { result: await fn(), calls };
    } finally {
        console.error = realError;
    }
}

test('Resend non-2xx → 502 (and logs it)', async () => {
    const worker = await loadWorker();
    const { result: res, calls } = await captureConsoleError(() =>
        postContact(worker, {
            stub: fetchStub({ verify: GOOD_VERIFY, resendStatus: 500 }),
        }));
    expect(res.status).toBe(502);
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toBe('Resend returned non-2xx');
    expect(calls[0][1]).toBe(500);
});

test('Resend network failure → 502 (and logs it)', async () => {
    const worker = await loadWorker();
    const { result: res, calls } = await captureConsoleError(() =>
        postContact(worker, {
            stub: fetchStub({ verify: GOOD_VERIFY, resendThrows: true }),
        }));
    expect(res.status).toBe(502);
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toBe('Resend request failed');
    expect(calls[0][1]).toBeInstanceOf(Error);
});

test('malformed email is rejected before any upstream → 400', async () => {
    const worker = await loadWorker();
    // The spy records + throws if reached, so the assertion that calls
    // stayed empty proves the 400 is EMAIL_RE (pre-Turnstile), not a
    // Turnstile failure.
    const calls = [];
    const spy = async (url) => { calls.push(String(url)); throw new Error('should not reach ' + url); };
    const res = await postContact(worker, { body: validBody({ email: 'user@.example.com' }), stub: spy });
    expect(res.status).toBe(400);
    expect(calls).toHaveLength(0);
});

test('oversize body is rejected before parsing → 413', async () => {
    const worker = await loadWorker();
    const calls = [];
    const spy = async (url) => { calls.push(String(url)); throw new Error('should not reach ' + url); };
    // Content-Length > MAX_BODY (20 KB) short-circuits before formData()
    // and before any upstream.
    const res = await postContact(worker, { body: validBody({ message: 'x'.repeat(21 * 1024) }), stub: spy });
    expect(res.status).toBe(413);
    expect(calls).toHaveLength(0);
});
