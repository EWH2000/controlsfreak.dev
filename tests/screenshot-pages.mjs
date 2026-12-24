// Dev tool — capture every page in the shared manifest so a visual review
// can start from rendered pictures at desktop and phone widths in each theme.
// Reports load and layout problems for review, without a test gate.
//
// Usage: npm run screenshots:pages -- --out=/tmp/page-screenshots --sheet
// Serve the built site first (npm run dev or python3 -m http.server with
// --directory _site). Set CF_BASE_URL to override http://localhost:8000.
// Use --list to preview the page selection without a server.

import { chromium } from '@playwright/test';
import { mkdir, realpath, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const PAGES = require('./pages.js');
const BASE = process.env.CF_BASE_URL || 'http://localhost:8000';
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const USAGE = `Usage: npm run screenshots:pages -- --out=<dir> [options]
    --viewports=<WxH,WxH,...>  default: 1366x768,390x844
    --themes=<dark,light>      default: dark,light
    --only=<text>              filter by page name or URL
    --limit=<N>                keep the first N matching pages
    --full                     also capture full-page pictures
    --sheet                    write an HTML contact sheet
    --list                     list selected pages without capturing (no --out needed)`;

function parseArgs(args) {
    const options = { viewports: '1366x768,390x844', themes: 'dark,light' };
    for (const arg of args) {
        if (['--full', '--sheet', '--list'].includes(arg)) {
            options[arg.slice(2)] = true;
            continue;
        }
        const match = /^--(out|viewports|themes|only|limit)=(.+)$/s.exec(arg);
        if (!match || !match[2].trim()) throw new Error(`Invalid argument: ${arg}`);
        options[match[1]] = match[2];
    }

    if (!options.out && !options.list) throw new Error('--out is required');
    options.viewports = options.viewports.split(',').map((spec) => {
        const match = /^(\d+)x(\d+)$/.exec(spec);
        if (!match) throw new Error(`Invalid viewport: ${spec}`);
        const width = Number(match[1]);
        const height = Number(match[2]);
        if (![width, height].every((n) => Number.isSafeInteger(n) && n > 0 && n <= 2147483647)) {
            throw new Error(`Invalid viewport: ${spec}`);
        }
        return { width, height };
    });
    options.themes = options.themes.split(',');
    if (!options.themes.every((theme) => theme === 'dark' || theme === 'light')) {
        throw new Error(`Invalid themes: ${options.themes.join(',')}`);
    }
    if (options.limit !== undefined) {
        if (!/^\d+$/.test(options.limit) || !Number.isSafeInteger(Number(options.limit))) {
            throw new Error(`Invalid limit: ${options.limit}`);
        }
        options.limit = Number(options.limit);
    }
    return options;
}

// Resolve existing ancestors too, so a symlink cannot hide a destination
// inside site source or build output even when the final directory is new.
async function resolvedPath(path) {
    try {
        return await realpath(path);
    } catch (err) {
        if (err.code !== 'ENOENT' || dirname(path) === path) throw err;
        return join(await resolvedPath(dirname(path)), basename(path));
    }
}

async function outputPath(out) {
    const path = resolve(out);
    const actual = await resolvedPath(path);
    for (const dir of ['html', '_site']) {
        const protectedPath = resolve(ROOT, dir);
        const protectedActual = await resolvedPath(protectedPath);
        if ([protectedPath, protectedActual].some((p) =>
            [path, actual].some((candidate) => candidate === p || candidate.startsWith(p + sep)))) {
            throw new Error('--out must be outside html/ and _site/');
        }
    }
    return actual;
}

async function capture(browser, out, row, viewport, full) {
    let context;
    let saved = 0;
    try {
        context = await browser.newContext({ viewport, colorScheme: row.theme });
        await context.addInitScript((theme) => {
            localStorage.setItem('cf_theme', theme);
        }, row.theme);
        const page = await context.newPage();
        if (row.url === '/contact.html') {
            await page.route('https://challenges.cloudflare.com/**', route =>
                route.fulfill({ contentType: 'application/javascript', body: '' }));
        }
        page.on('console', (message) => {
            if (message.type() === 'error') row.consoleErrors++;
        });
        page.on('pageerror', () => row.pageErrors++);
        const response = await page.goto(BASE + row.url, { waitUntil: 'domcontentloaded' });
        row.status = response?.status() ?? null;
        await page.waitForFunction(async () => {
            await document.fonts.ready;
            return true;
        });
        await page.waitForTimeout(400);
        row.sideways = await page.evaluate(() =>
            document.documentElement.scrollWidth > document.documentElement.clientWidth);

        const name = row.name.replace(/[/\\]/g, '-');
        const file = `${row.theme}/${row.viewport}/${name}.jpg`;
        await page.screenshot({ path: join(out, file), type: 'jpeg', quality: 80 });
        row.file = file;
        saved++;
        if (full) {
            await page.screenshot({
                path: join(out, row.theme, row.viewport, `${name}.full.jpg`),
                type: 'jpeg', quality: 80, fullPage: true,
            });
            saved++;
        }
    } catch (err) {
        row.error = err.message;
    } finally {
        if (context) await context.close();
    }
    return saved;
}

function problems(row) {
    const messages = [];
    if (row.status !== 200) messages.push(`HTTP ${row.status ?? 'unknown'}`);
    if (row.error) messages.push(row.error.replace(/\s+/g, ' '));
    if (row.consoleErrors) messages.push(`console errors: ${row.consoleErrors}`);
    if (row.pageErrors) messages.push(`page errors: ${row.pageErrors}`);
    if (row.sideways) messages.push('sideways scroll');
    return messages;
}

function escapeHtml(value) {
    return value.replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function contactSheet(rows, themes, viewports) {
    const sections = [];
    for (const theme of themes) {
        for (const { width, height } of viewports) {
            const viewport = `${width}x${height}`;
            const groups = new Map();
            for (const row of rows.filter((r) => r.theme === theme && r.viewport === viewport)) {
                const group = row.url.split('/')[1] || 'home';
                if (!groups.has(group)) groups.set(group, []);
                groups.get(group).push(row);
            }
            const content = [];
            for (const [group, entries] of groups) {
                const figures = entries.map((row) => {
                    const issues = problems(row);
                    const link = row.file?.split('/').map(encodeURIComponent).join('/');
                    const picture = link ? `<a href="${link}"><img loading="lazy" src="${link}" alt="${escapeHtml(row.name)}"></a>` : '';
                    const caption = escapeHtml([row.name, ...issues].join(' — '));
                    return `<figure>${picture}<figcaption${issues.length ? ' class="problem"' : ''}>${caption}</figcaption></figure>`;
                });
                content.push(`<h3>${escapeHtml(group)}</h3><div class="grid">${figures.join('\n')}</div>`);
            }
            sections.push(`<section><h2>${theme} ${viewport}</h2>${content.join('\n')}</section>`);
        }
    }
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Page screenshots</title>
    <style>
        body { font: 1rem system-ui, sans-serif; margin: 1rem; }
        .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 1rem; }
        figure { margin: 0; border: 1px solid #999; padding: .5rem; }
        img { display: block; width: 100%; height: 200px; object-fit: contain; }
        figcaption { overflow-wrap: anywhere; }
        .problem { color: #a00; font-weight: bold; }
    </style>
</head>
<body>
    <h1>Page screenshots</h1>
    ${sections.join('\n')}
</body>
</html>\n`;
}

async function main() {
    let options;
    try {
        options = parseArgs(process.argv.slice(2));
        if (options.out) options.out = await outputPath(options.out);
    } catch (err) {
        console.error(err.message);
        console.error(USAGE);
        process.exitCode = 2;
        return;
    }

    const pages = PAGES.filter(({ name, url }) =>
        !options.only || name.includes(options.only) || url.includes(options.only))
        .slice(0, options.limit);
    if (options.list) {
        for (const { name, url } of pages) console.log(`${name}  ${url}`);
        return;
    }

    await mkdir(options.out, { recursive: true });
    const rows = [];
    let saved = 0;
    const browser = await chromium.launch({ args: ['--font-render-hinting=none'] });
    try {
        for (const theme of options.themes) {
            for (const viewport of options.viewports) {
                for (const { name, url } of pages) {
                    const row = {
                        name, url, theme, viewport: `${viewport.width}x${viewport.height}`,
                        status: null, consoleErrors: 0, pageErrors: 0, sideways: null,
                        file: null, error: null,
                    };
                    saved += await capture(browser, options.out, row, viewport, options.full);
                    rows.push(row);
                }
            }
        }
    } finally {
        await browser.close();
    }
    await writeFile(join(options.out, 'report.json'), JSON.stringify(rows, null, 2) + '\n');
    if (options.sheet) {
        await writeFile(join(options.out, 'index.html'), contactSheet(rows, options.themes, options.viewports));
    }
    console.log(`Saved ${saved} pictures from ${rows.length} page visits.`);
    for (const row of rows) {
        const issues = problems(row);
        if (issues.length) console.log(`${row.theme} ${row.viewport} ${row.name}: ${issues.join(', ')}`);
    }
}

main().catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
});
