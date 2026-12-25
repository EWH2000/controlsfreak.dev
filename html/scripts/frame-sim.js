// frame-sim.js — what the v4 frame adds to a SIMULATOR page at run time.
// Classic script, loaded after frame.js on pages of the `sim` kind only
// (the `script` column of FRAME_KINDS in .eleventy.js). It waits for
// DOMContentLoaded, by which time the page's own scripts (engines, editor,
// shell, unit, session snapshot) have finished their set-up.
//
// ON ANY SIMULATOR WITH A VERDICT PILL it does one thing:
//
//   The status strip's live cell shows the page's own verdict, with its
//   state. The verdict is one of the pills in VERDICT_IDS below: an
//   element that carries the site's .status-pill states (.warn, .error;
//   anything else reads as ok) and whose text is the verdict. The cell is
//   a copy for the eye only (the frame marks it aria-hidden), so the
//   page's own pill stays the one a screen reader hears.
//
// ON THE DDC WORKBENCH (the two unit pages), recognised by its status bar
// (.ddcw-statusbar), the same test assets/frame/sims.css holds the
// workbench's rules to, it also re-seats a few of the page's own parts
// and tells the frame the page's live facts:
//
//   1. The pane's line. The tab strip, the unit / program pickers
//      (.ddcw-status-right) and the page's fullscreen button are moved,
//      in that order, into one new div.wk-paneline placed where the tab
//      strip was. (Beside the tab strip, not inside it: ui.js makes the
//      strip a tablist, and a tablist holds tabs only.) The elements are
//      MOVED, so their ids, listeners and state travel with them. Where
//      the sheet draws the pickers above the tabs, they also go before the
//      tabs in the document, and back again when the line has room for one
//      row, so there too the tab order follows what you see.
//   2. The wiresheet pane (#tab-wiresheet). The live sheet (.fbe-live),
//      and the desktop-only notice where there is one, are moved above the
//      pane's first reading note, so the tab order follows what you see.
//   3. The view strip. Its kind word becomes the name of the tab in front;
//      its facts are the card's tag, the program picked, the point count
//      and the editor's run state. The program select can change without
//      an event (an edit makes it "Custom"), so the facts are re-read on a
//      slow timer, which skips the work while the tab is hidden, and
//      repainted only when one changed.
//
// On a simulator with neither, this file does nothing at all.
(function () {
    'use strict';

    // The verdict pills this file knows, one per page: the two workbench
    // units' and the refrigerant loop's.
    const VERDICT_IDS = ['ahu-verdict', 'fcu-verdict', 'rl-status'];

    function workbench(frame, card) {
        const tabs = card.querySelector('.tabs.tabs-flush');
        const pick = card.querySelector('.ddcw-status-right');
        const fsBtn = card.querySelector('.tool-card-fullscreen-btn');
        if (tabs && !card.querySelector('.wk-paneline')) {
            const line = document.createElement('div');
            line.className = 'wk-paneline';
            tabs.parentNode.insertBefore(line, tabs);
            line.appendChild(tabs);
            if (pick) line.appendChild(pick);
            if (fsBtn) line.appendChild(fsBtn);
            if (pick) {
                // The sheet decides where the pickers are drawn; its answer
                // is read back from the order it gives them. Moving an
                // element takes the focus off it, so of the two parts the
                // one that does not hold the focus is the one moved.
                const seat = () => {
                    const above = getComputedStyle(pick).order === '-1';
                    if (above === (line.firstElementChild === pick)) return;
                    const held = pick.contains(document.activeElement);
                    if (above) {
                        if (held) pick.after(tabs); else tabs.before(pick);
                    } else if (held) pick.before(tabs); else tabs.after(pick);
                };
                seat();
                // The line and not the window: folding the tree resizes the
                // line too.
                if (window.ResizeObserver) new ResizeObserver(seat).observe(line);
            }
        }

        const sheet = document.getElementById('tab-wiresheet');
        const firstNote = sheet && sheet.querySelector('p.ddcw-sheet-note');
        if (sheet && firstNote) {
            const notice = sheet.querySelector('.desktop-only-sim');
            const liveSheet = sheet.querySelector('.fbe-live');
            if (notice) firstNote.parentNode.insertBefore(notice, firstNote);
            if (liveSheet) firstNote.parentNode.insertBefore(liveSheet, firstNote);
        }

        if (tabs) {
            const tag = card.querySelector('.tool-card-title .tool-tag');
            const program = document.getElementById('ddcw-program');
            const run = document.getElementById('ddcw-fbe-status');
            const io = document.getElementById('ddcw-io');
            let last = '';
            const paintFacts = () => {
                const front = tabs.querySelector('.tab-btn.active');
                const picked = program && program.selectedOptions && program.selectedOptions[0];
                const now = [
                    front ? front.textContent.trim() : '',
                    tag ? tag.textContent.trim() : '',
                    picked ? picked.textContent.trim() : '',
                    (io ? io.querySelectorAll('.ddcw-chip').length : 0) + ' points',
                    run ? run.textContent.trim() : '',
                ];
                if (now.join('|') === last) return;
                last = now.join('|');
                frame.view(now[0] || null, now.slice(1));
            };
            paintFacts();
            // Skipped while the tab is hidden, as the workbench's own tick is.
            setInterval(() => { if (!document.hidden) paintFacts(); }, 400);
            tabs.addEventListener('click', () => setTimeout(paintFacts, 0));
            tabs.addEventListener('keydown', () => setTimeout(paintFacts, 0));
        }
    }

    function start() {
        const frame = window.SiteFrame;
        const card = document.querySelector('main .tool-card');
        if (!frame || !card) return;
        if (document.querySelector('.ddcw-statusbar')) workbench(frame, card);

        const verdict = VERDICT_IDS.map((id) => document.getElementById(id)).find(Boolean);
        if (verdict) {
            const paintVerdict = () => {
                frame.live(verdict.textContent.trim(), verdict.classList.contains('error') ? 'error' : verdict.classList.contains('warn') ? 'warn' : 'ok');
            };
            new MutationObserver(paintVerdict).observe(verdict, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class'] });
            paintVerdict();
        }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
