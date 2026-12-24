// frame-tool.js — what the v4 frame adds to a TOOL page at run time.
// Classic script, loaded after frame.js on pages of the `tool` kind only
// (the `script` column of FRAME_KINDS in .eleventy.js). It waits for
// DOMContentLoaded, by which time the page's own inline script has run.
//
// Four things, each of which finds its own markup or does nothing:
//
//   1. Group folds. Each property-sheet group's title strip (the FIRST
//      h2.ps-section-label of a group: a column of .tool-body-2col or
//      .tool-body-3col, or a .tool-body-row) has its text wrapped in a
//      button.wk-grp[aria-expanded] that folds the group (the group's box
//      takes .is-folded; on screen, frame.css hides everything in it but
//      the heading that holds the key, and on paper every group prints
//      open). A group that holds a dense reference table also gets the
//      count of its tables' rows (span.wk-grp-n), less the "nothing
//      matches" row and any row the page has hidden, every tab's tables
//      included, kept up to date as the page fills or filters them. A
//      heading the page writes afresh
//      later has its new text put back in the same key. A heading that
//      holds markup of its own (anything but plain text) is left exactly
//      as the page wrote it, and so is a second title strip inside a
//      group: folding is the group's, and one key is enough to fold it.
//
//   2. Yes / no flags. A .ref-table-dense cell whose whole text is "yes"
//      or "no" has it wrapped in span.wk-flag.yes|no, which frame.css draws
//      with a lamp before the word. The word stays, so the cell reads the
//      same with styles off and to a screen reader.
//
//   3. The live cell. The status strip's live cell (on a phone, the line
//      pinned under the top bar) mirrors the results of the property sheet
//      in front: the one in the active tab pane, or the card's own when the
//      tool has no tabs. Its results group is the first group after the
//      first that holds a read-out row (else simply the second group); each
//      read-out there is written as "label value", the tool's headline
//      result (.ps-row.primary) first, the rest in page order, rows with no
//      result (muted, or a bare dash) and rows the page has hidden left out.
//      A group folded by its key (1. above) is out of sight but not hidden
//      by the page: its read-outs, headline and verdict are still mirrored.
//      A headline the page sets outside any row (a big figure over the
//      rows) is marked data-wk-live-label="<id of its caption>" and goes
//      first of all. With no result in any row, the group's verdict
//      (.status-pill) stands in after any headline.
//      With none of these, the cell is left EMPTY, so the strip shows its
//      idle state, as on a tool that has no live read-out at all: a tab
//      with no single answer (a converter's table, a reference tab), or a
//      sheet nothing has been typed into yet. The one exception is a sheet
//      that has read-outs, all of them showing no result, while something
//      is typed in: an input is missing or out of range, and the cell
//      shows the page's own dash for it, which is then true.
//      A warning or an error verdict, or a result the page marks as an
//      error, sets the cell's data-state (warn | error), which frame.css
//      draws as a mark; a plain result carries none. A tool with no
//      property sheet of two groups or more (a pure reference) is left
//      alone, and tools.css drops the phone's pinned line there.
//      The line is written into a span.wk-st-auto, so frame.css's ellipsis
//      for the cell's span ends a line too long for the strip with "…"
//      rather than cutting it mid-letter. It stands down for good once the
//      page calls SiteFrame.live() itself, which replaces that span with
//      its own.
//
//   4. Read-outs with a line of their own. Each read-out row in sight takes
//      .wk-ro-line, and tools.css holds its value on one line (a number
//      never splits, nor a value from its unit), the row's label giving up
//      its room first; a row in a hidden tab goes without until it is in
//      sight and measured, so it never spills meanwhile. A row where even
//      that leaves the value too little room would spill past its edge, and
//      a row whose label is squeezed onto three lines or more reads as a
//      column of words; either takes .wk-ro-under, and tools.css sets its
//      value on a line of its own under the label. A value longer than that
//      whole line still has to break, between words: there each number and
//      the unit after it are wrapped in a span.wk-keep that tools.css keeps
//      on one line, all of the value's contents inside one span.wk-ro-run
//      (the value is a flex box, which would drop the spaces between
//      separate pieces); the value's text is unchanged. Checked again whenever
//      the page's width changes or the page writes into the sheet (a tab
//      shown included), a frame after the change; the check sets the
//      classes afresh on every row and measures, all before the frame is
//      drawn.
(function () {
    'use strict';

    const ARROW = '<svg class="wk-i" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path class="f1" d="M5 3.5 L10.5 8 L5 12.5 Z"/></svg>';
    const SHEETS = ':is(.tool-body-2col, .tool-body-3col)';

    // the rows a dense table shows: not its "nothing matches" placeholder
    // (tr.ref-empty), and not a row the page has hidden (a filter's miss)
    const TABLE_ROWS = 'table.ref-table-dense tbody tr:not(.ref-empty):not([hidden])';

    function groupFolds() {
        const headings = document.querySelectorAll(
            SHEETS + ' > section > h2.ps-section-label, .tool-body-row > h2.ps-section-label');
        headings.forEach((heading) => {
            if (heading.children.length) return;
            const group = heading.parentElement;
            if (group.querySelector(':scope > h2.ps-section-label') !== heading) return;   // a second strip in the group
            const name = heading.textContent.trim();
            if (!name) return;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'wk-grp';
            btn.setAttribute('aria-expanded', 'true');
            btn.innerHTML = ARROW + '<span></span>';
            btn.lastChild.textContent = name;
            heading.textContent = '';
            heading.appendChild(btn);
            const setOpen = (open) => {
                btn.setAttribute('aria-expanded', String(open));
                group.classList.toggle('is-folded', !open);
            };
            btn.addEventListener('click', () => setOpen(btn.getAttribute('aria-expanded') !== 'true'));

            // The page may write its heading afresh (thermistor-calculator
            // names the sensor type in it), which takes the key out with the
            // old text: the new text goes into the same key. A heading the
            // page rewrites with markup of its own, or empties, is left as
            // the page wrote it, and its group open, as no key is left to
            // open it with.
            const rewrap = () => {
                if (btn.parentNode === heading) return;
                const text = heading.textContent.trim();
                if (heading.children.length || !text) { setOpen(true); return; }
                btn.lastChild.textContent = text;
                heading.textContent = '';
                heading.appendChild(btn);
            };
            // The row count follows the rows the group's tables show, as the
            // page fills, rebuilds or filters them; with none, no count.
            const tables = Boolean(group.querySelector('table.ref-table-dense'));
            const count = document.createElement('span');
            count.className = 'wk-grp-n';
            const recount = () => {
                const rows = group.querySelectorAll(TABLE_ROWS).length;
                if (!rows || btn.parentNode !== heading) {
                    if (count.parentNode) count.remove();
                    return;
                }
                const text = rows === 1 ? '1 row' : rows + ' rows';
                if (count.textContent !== text) count.textContent = text;
                if (count.parentNode !== heading) heading.appendChild(count);
            };
            const watch = new MutationObserver(() => {
                rewrap();
                if (tables) recount();
            });
            watch.observe(heading, { childList: true });
            if (tables) {
                watch.observe(group, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
                recount();
            }
        });
    }

    function flags() {
        document.querySelectorAll('.ref-table-dense td').forEach((cell) => {
            if (cell.children.length) return;
            const text = cell.textContent.trim();
            if (text !== 'yes' && text !== 'no') return;
            const flag = document.createElement('span');
            flag.className = 'wk-flag ' + text;
            flag.textContent = text;
            cell.textContent = '';
            cell.appendChild(flag);
        });
    }

    // a row or verdict the page has hidden (a class, the attribute, or a
    // hidden ancestor) draws no box
    const shown = (el) => el.getClientRects().length > 0;
    // Shown, or out of sight only because its group is folded (the frame's
    // key, not the page): nothing from it up to that group's own children
    // carries the hidden attribute, the .hidden class or an inline
    // display: none, and nothing below those children (frame.css hides
    // the children themselves) has display: none from any style sheet.
    const kept = (el) => {
        if (shown(el)) return true;
        const group = el.closest('.is-folded');
        if (!group || !shown(group)) return false;
        for (let node = el; node !== group; node = node.parentElement) {
            if (node.hidden || node.classList.contains('hidden') || node.style.display === 'none') return false;
            if (node.parentElement !== group && getComputedStyle(node).display === 'none') return false;
        }
        return true;
    };
    const readout = (row) => {
        const label = row.querySelector(':scope > .ps-label');
        const value = row.querySelector(':scope > .ps-value');
        return label && value ? { label, value } : null;
    };

    function liveCell() {
        const cell = document.getElementById('wk-st-live');
        const card = [...document.querySelectorAll('main .tool-card')]
            .find((c) => c.querySelector(SHEETS + ' > section + section'));
        if (!cell || !card) return;

        // the property sheet in front, and its results group: the first group
        // after the first that holds a read-out row, else the second group
        const front = () => {
            const panes = card.querySelectorAll(':scope > .tab-pane');
            const scope = panes.length ? card.querySelector(':scope > .tab-pane.active') : card;
            return (scope && scope.querySelector(panes.length ? SHEETS : ':scope > ' + SHEETS)) || null;
        };
        const results = (sheet) => {
            const groups = [...sheet.querySelectorAll(':scope > section')].slice(1);
            return groups.find((g) => [...g.querySelectorAll('.ps-row')].some(readout)) || groups[0] || null;
        };
        // a value that shows no result: muted, empty, or the page's dash
        const blank = (value) => {
            const text = value.textContent.trim();
            return value.classList.contains('muted') || !text || text === '—';
        };
        // nothing typed into the sheet yet: it has fields to type in, and every one of them is empty
        const untouched = (sheet) => {
            const fields = [...sheet.querySelectorAll('input, textarea')].filter((f) =>
                (f.tagName === 'TEXTAREA' || !/^(checkbox|radio|range|button|submit|reset|hidden|color|file)$/.test(f.type))
                && !f.disabled && !f.readOnly && kept(f));
            return fields.length > 0 && fields.every((f) => !f.value.trim());
        };

        const paint = () => {
            const own = cell.firstElementChild;
            if (own && !own.classList.contains('wk-st-auto')) return;   // the page reports its own line (SiteFrame.live)
            const sheet = front();
            const group = sheet && results(sheet);
            const heads = [];
            const parts = [];
            let state = '';
            let waiting = false;   // a read-out is in front, showing no result
            if (group) {
                group.querySelectorAll('[data-wk-live-label]').forEach((value) => {
                    const label = document.getElementById(value.getAttribute('data-wk-live-label'));
                    if (!label || !kept(value)) return;
                    if (blank(value)) { waiting = true; return; }
                    heads.push(label.textContent.trim() + ' ' + value.textContent.trim());
                });
                const rows = [...group.querySelectorAll('.ps-row')].filter((row) => readout(row) && kept(row));
                rows.sort((a, b) => b.classList.contains('primary') - a.classList.contains('primary'));
                rows.forEach((row) => {
                    const { label, value } = readout(row);
                    if (blank(value)) { waiting = true; return; }
                    if (value.classList.contains('error')) state = 'error';
                    parts.push(label.textContent.trim() + ' ' + value.textContent.trim());
                });
                const pill = [...group.querySelectorAll('.status-pill')].find(kept);
                if (pill) {
                    if (!parts.length) parts.push(pill.textContent.trim().replace(/\s+/g, ' '));
                    if (pill.classList.contains('error')) state = 'error';
                    else if (pill.classList.contains('warn') && state !== 'error') state = 'warn';
                }
            }
            const all = heads.concat(parts);
            let text = all.join('  ·  ');
            if (!all.length && waiting && !untouched(sheet)) text = '—';
            if (!text) {
                // idle: no answer in front; the cell holds nothing, as on a tool without a live read-out
                if (cell.firstChild) cell.textContent = '';
                if (cell.hasAttribute('data-state')) cell.removeAttribute('data-state');
                return;
            }
            let line = own;
            if (!line) {
                line = document.createElement('span');
                line.className = 'wk-st-auto';
                cell.textContent = '';
                cell.appendChild(line);
            }
            if (line.textContent !== text) line.textContent = text;
            if (state) {
                if (cell.getAttribute('data-state') !== state) cell.setAttribute('data-state', state);
            } else if (cell.hasAttribute('data-state')) {
                cell.removeAttribute('data-state');
            }
        };
        new MutationObserver(paint).observe(card, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
        paint();
    }

    function readoutRoom() {
        const main = document.querySelector('main');
        if (!main) return;
        const ROWS = 'main .tool-card ' + SHEETS + ' .ps-row:has(> .ps-value)';
        const LINE = 'wk-ro-line';
        const UNDER = 'wk-ro-under';
        // how many lines an element's text is set on
        const lines = (el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            const tops = [...range.getClientRects()].filter((r) => r.width > 0).map((r) => r.top).sort((a, b) => a - b);
            const size = parseFloat(getComputedStyle(el).fontSize) || 16;
            return tops.filter((top, i) => i === 0 || top - tops[i - 1] > size / 2).length;
        };
        // A number, then its unit: "8,640 MJ", "(25 °C)", "43 min".
        const QTY = /[(~≈±−-]?\d[\d.,:]*\s+[^\s\d·—–→×=][^\s·—–→×=]*/g;
        // a value longer than its whole line breaks between words; each number keeps its unit
        const keepQuantities = (value) => {
            if (value.querySelector('.wk-keep')) return;
            const texts = [...value.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE && node.data.match(QTY));
            if (!texts.length) return;
            // The value is a flex box, where each run of text between two
            // elements is an item of its own with its edge spaces dropped;
            // one inline run keeps the spaces between the pieces.
            const run = document.createElement('span');
            run.className = 'wk-ro-run';
            run.append(...value.childNodes);
            value.appendChild(run);
            texts.forEach((node) => {
                const text = node.data;
                const parts = [...text.matchAll(QTY)];
                const frag = document.createDocumentFragment();
                let at = 0;
                parts.forEach((m) => {
                    if (m.index > at) frag.appendChild(document.createTextNode(text.slice(at, m.index)));
                    const keep = document.createElement('span');
                    keep.className = 'wk-keep';
                    keep.textContent = m[0];
                    frag.appendChild(keep);
                    at = m.index + m[0].length;
                });
                if (at < text.length) frag.appendChild(document.createTextNode(text.slice(at)));
                run.replaceChild(frag, node);
            });
        };
        let queued = false;
        const fit = () => {
            queued = false;
            const rows = [...document.querySelectorAll(ROWS)];
            // A row is held to one line only while it is in sight and
            // measured; one in a hidden tab keeps the page's wrapping, so
            // it cannot spill in the frame before it is measured here.
            const seen = rows.map(shown);
            rows.forEach((row, i) => {
                row.classList.remove(UNDER);
                row.classList.toggle(LINE, seen[i]);
            });
            // under its label: a value that spills past the row, or one that has
            // squeezed its label into a column three lines deep or more
            const under = rows.filter((row, i) => {
                if (!seen[i]) return false;
                if (row.scrollWidth > row.clientWidth + 1) return true;
                const label = row.querySelector(':scope > .ps-label');
                return Boolean(label) && lines(label) > 2;
            });
            under.forEach((row) => row.classList.add(UNDER));
            under.forEach((row) => {
                const value = row.querySelector(':scope > .ps-value');
                if (lines(value) > 1) keepQuantities(value);
            });
        };
        const queue = () => {
            if (queued) return;
            queued = true;
            requestAnimationFrame(fit);
        };
        // fit()'s own class changes come back as mutations; a record whose
        // only change is those classes is not a change to the sheet
        const bare = (cls) => (cls || '').split(/\s+/).filter((c) => c && c !== UNDER && c !== LINE).join(' ');
        const ours = (rec) => rec.type === 'attributes' && rec.attributeName === 'class'
            && bare(rec.oldValue) === bare(rec.target.getAttribute('class'));
        new MutationObserver((records) => {
            if (!records.every(ours)) queue();
        }).observe(main, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'], attributeOldValue: true });
        // only a change of width: a change of height is often fit()'s own doing
        let width = -1;
        new ResizeObserver((entries) => {
            const w = entries[entries.length - 1].contentRect.width;
            if (w === width) return;
            width = w;
            queue();
        }).observe(main);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(queue);
        fit();
    }

    function start() {
        groupFolds();
        flags();
        liveCell();
        readoutRoom();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
