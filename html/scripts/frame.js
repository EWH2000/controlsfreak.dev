// frame.js — the run-time state of the v4 frame. Classic script, loaded
// site-wide from layouts/page.njk after the other site-wide scripts and
// before a page's own {% block scripts %}.
//
// The frame's MARKUP is written at build time by the frame-*.njk partials
// (top strips + phone bar and sheet, tree pane + rail, view strip, status
// strip). Nothing here builds chrome, with one exception named below; this
// file only holds state and wires controls.
//
// ── What a page may tell the frame: window.SiteFrame ─────────────────────
//   SiteFrame.live(text, state)
//       Write the status strip's live cell (#wk-st-live). `state` is
//       'ok' | 'warn' | 'error' (drawn as a mark before the text; an error
//       is a square, so it is not colour alone) or omitted for none. The
//       cell is aria-hidden: it MIRRORS a value the page already shows and
//       announces, it must never be the only place a value appears. Once a
//       page has called live(), frame-tool.js's automatic read-out stands
//       down.
//   SiteFrame.view(kind, facts)
//       Write the view strip: `kind` (a string, or null to leave it) is
//       the word beside the page's name; `facts` (an array of strings, or
//       omitted to leave them) are the cells at the right. Empty strings
//       are skipped.
//   SiteFrame.reveal(row, pane)
//       Scroll `pane` just far enough to show `row`, without moving the
//       page. For a pane of rows the frame did not wire itself (a lesson's
//       outline follows the part you are reading: frame-lesson.js).
// SiteFrame exists as soon as this file has run, so a page's inline script
// may call it straight away; the frame's own wiring waits for
// DOMContentLoaded, by which time every page script has run.
//
// ── What this file does on its own ───────────────────────────────────────
//   status strip   #wk-st-msg says where the link under the pointer or the
//                  focus leads, and returns to its data-idle text;
//                  #wk-st-units follows html[data-units]. The live cell is
//                  written through SiteFrame.live() (by hero-demo.js on the
//                  home page, frame-lesson.js on a lesson, frame-sim.js on
//                  a simulator) or, on a tool page, directly by
//                  frame-tool.js.
//   tree pane      folds (button[aria-expanded] in #wk-nav), the fold-all
//                  key, the pane's own fold to a rail (html[data-tree]),
//                  the rail's keys, the [ key, the pane's scroll position,
//                  and a tree's arrow keys (Up / Down between the rows you
//                  can see, Right opens or steps in, Left shuts or steps
//                  out, Home / End jump; Tab still walks every control).
//                  A lesson's outline (#wk-outline) gets the same arrow
//                  keys, and the rail's key for the lesson's pane unfolds
//                  the tree, which brings that pane back with it.
//   phone          the Menu key (#wk-menu) opens the sheet (#wk-sheet) and
//                  sets body.wk-sheet-open; a section's arrow unfolds its
//                  pages; Escape or a followed link shuts it.
//   tool strip     the Print key; and, on a page with its own fullscreen
//                  button (.tool-card-fullscreen-btn), one more key in the
//                  strip that presses it. That key is the one piece of
//                  chrome built here, because only the page knows it has one.
//   FlowEngine     the one site-wide FlowEngine.init() call. A page with
//                  flow markup and no call of its own depends on this one.
//                  It is the first thing start() does, ahead of the wiring,
//                  and a throw in it is caught, so the wiring still runs.
//
// ── Browser storage (all sessionStorage: each dies with the tab) ─────────
//   cf_tree_folds   JSON array of the ids of the tree lists left open
//   cf_tree_scroll  the tree pane's scroll offset
//   cf_tree         'open' | 'shut': the tree, or its rail
// The before-paint scripts in head.njk and frame-tree.njk READ these three
// so nothing flashes; this file is the only writer. A fourth key,
// cf_lesson_pane, belongs to the lesson's pane: head.njk reads it and
// frame-lesson.js writes it. privacy.html lists all four.
(function () {
    'use strict';

    const root = document.documentElement;
    const byId = (id) => document.getElementById(id);
    const get = (key) => { try { return sessionStorage.getItem(key); } catch (e) { return null; } };
    const set = (key, value) => { try { sessionStorage.setItem(key, value); } catch (e) { /* storage blocked: the choice lasts for this page only */ } };
    // Under the wide-screen scale (frame.css, WIDE SCREENS) a measured box
    // is in the window's px and a CSS length in the page's own; this is the
    // factor between the two. 1 on a page, or at a width, without the scale.
    const zoomOf = () => root.currentCSSZoom || 1;

    const liveCell = byId('wk-st-live');
    let liveText = null;      // the span live() writes into; null until a page calls it

    window.SiteFrame = {
        live(text, state) {
            if (!liveCell) return;
            if (!liveText) {
                liveCell.textContent = '';
                liveText = document.createElement('span');
                liveCell.appendChild(liveText);
            }
            if (liveText.textContent !== text) liveText.textContent = text;
            if (state) {
                if (liveCell.getAttribute('data-state') !== state) liveCell.setAttribute('data-state', state);
            } else {
                liveCell.removeAttribute('data-state');
            }
        },
        view(kind, facts) {
            const kindEl = document.querySelector('.wk-view .wk-view-kind');
            const right = document.querySelector('.wk-view .wk-view-right');
            if (kindEl && kind != null) kindEl.textContent = kind;
            if (right && facts) {
                right.textContent = '';
                facts.forEach((fact) => {
                    if (!fact) return;
                    const cell = document.createElement('span');
                    cell.textContent = fact;
                    right.appendChild(cell);
                });
            }
        },
        reveal(row, pane) {
            if (row && pane) reveal(row, pane);
        },
    };

    /* ── status strip: where a link leads ── */
    function wireLinkReadout() {
        const msg = byId('wk-st-msg');
        if (!msg) return;
        const idle = () => { msg.textContent = msg.getAttribute('data-idle') || ''; };
        // A page of this site reads as the address it is served at (no
        // .html); any other link reads as its host and path.
        const describe = (a) => {
            let url;
            try { url = new URL(a.getAttribute('href'), window.location.href); } catch (e) { return ''; }
            if (url.origin === window.location.origin) return 'controlsfreak.dev' + url.pathname.replace(/\.html$/, '') + url.hash;
            if (url.protocol === 'mailto:') return url.pathname;
            return url.host + url.pathname.replace(/\/$/, '') + url.hash;
        };
        const linkOf = (e) => (e.target && e.target.closest ? e.target.closest('a[href]') : null);
        const show = (e) => {
            const a = linkOf(e);
            const text = a ? describe(a) : '';
            if (text) msg.textContent = text;
        };
        document.addEventListener('mouseover', show);
        document.addEventListener('focusin', show);
        document.addEventListener('mouseout', (e) => { if (linkOf(e)) idle(); });
        document.addEventListener('focusout', idle);
    }

    /* ── status strip: the units in force ── */
    function wireCells() {
        const unitsCell = byId('wk-st-units');
        if (unitsCell) {
            const paintUnits = () => { unitsCell.textContent = root.getAttribute('data-units') === 'metric' ? 'Metric units' : 'US units'; };
            new MutationObserver(paintUnits).observe(root, { attributes: true, attributeFilter: ['data-units'] });
            paintUnits();
        }
    }

    /* ── the tree pane ── */
    function reveal(row, pane) {
        const r = row.getBoundingClientRect();
        const p = pane.getBoundingClientRect();
        const z = zoomOf();
        if (r.top < p.top) pane.scrollTop += (r.top - p.top) / z - 24;
        else if (r.bottom > p.top + pane.clientHeight * z) pane.scrollTop += (r.bottom - p.top) / z - pane.clientHeight + 24;
    }
    function setFold(btn, open) {
        const list = byId(btn.getAttribute('aria-controls'));
        btn.setAttribute('aria-expanded', String(open));
        if (list) list.hidden = !open;
    }
    const isSeen = (el) => el.getClientRects().length > 0;
    const focusOf = (row) => (row.classList.contains('nt-split') ? row.querySelector('.nt-lnk') : row);
    const foldOf = (row) => (row.classList.contains('nt-split') ? row.querySelector('.nt-fold') : (row.matches('button[aria-expanded]') ? row : null));

    // Arrow keys, as a tree has them: Up and Down between the rows you can
    // see, Home and End to the first and last, Right opens a folded row or
    // steps into an open one, Left shuts an open row or steps out to its
    // parent. `folds` is told when a key opened or shut a row (the site
    // tree saves its folds); a pane with no folds, such as a lesson's
    // outline, passes none.
    function wireRowKeys(nav, folds) {
        nav.addEventListener('keydown', (e) => {
            if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
            const row = e.target.closest && e.target.closest('.nt-row');
            if (!row || !nav.contains(row)) return;
            const rows = Array.prototype.filter.call(nav.querySelectorAll('.nt-row'), isSeen);
            const i = rows.indexOf(row);
            const fold = foldOf(row);
            const open = fold && fold.getAttribute('aria-expanded') === 'true';
            let to = null;
            if (e.key === 'ArrowDown') to = rows[Math.min(i + 1, rows.length - 1)];
            else if (e.key === 'ArrowUp') to = rows[Math.max(i - 1, 0)];
            else if (e.key === 'Home') to = rows[0];
            else if (e.key === 'End') to = rows[rows.length - 1];
            else if (e.key === 'ArrowRight') {
                if (fold && !open) { setFold(fold, true); if (folds) folds.opened(fold); to = row; }
                else if (fold && open) to = rows[i + 1] || row;
                else to = row;
            } else if (e.key === 'ArrowLeft') {
                if (fold && open) { setFold(fold, false); if (folds) folds.shut(fold); to = row; }
                else {
                    const up = row.closest('li').parentElement.closest('li');
                    to = up ? up.querySelector(':scope > .nt-row') : row;
                }
            } else return;
            e.preventDefault();
            focusOf(to).focus({ preventScroll: true });
            reveal(to, nav);
        });
    }

    function wireTree(phone) {
        const nav = byId('wk-nav');
        const where = byId('nt-where');
        const side = byId('wk-side');
        const paneFold = byId('wk-pane-fold');
        if (!nav || !paneFold) return;

        // "Tools / Signals" for a fold key: the labels from the top down
        const place = (el) => {
            const parts = [];
            for (let li = el.closest('li'); li; li = li.parentElement.closest('li')) {
                const label = li.querySelector(':scope > .nt-row .nt-lbl');
                if (label) parts.unshift(label.textContent);
            }
            return parts.join(' / ');
        };
        const say = (text) => { if (where) where.textContent = text; };
        const saveFolds = () => {
            const open = [];
            nav.querySelectorAll('button[aria-expanded="true"]').forEach((b) => open.push(b.getAttribute('aria-controls')));
            set('cf_tree_folds', JSON.stringify(open));
        };

        nav.addEventListener('click', (e) => {
            const btn = e.target.closest('button[aria-expanded]');
            if (!btn || !nav.contains(btn)) return;
            const open = btn.getAttribute('aria-expanded') !== 'true';
            setFold(btn, open);
            saveFolds();
            if (open) say('open: ' + place(btn));
        });
        const foldAll = byId('wk-foldall');
        if (foldAll) {
            foldAll.addEventListener('click', () => {
                nav.querySelectorAll('button[aria-expanded="true"]').forEach((b) => setFold(b, false));
                saveFolds();
                say('every branch folded');
            });
        }

        // The pane folds to a rail of its top-level pictures and stays that
        // way from page to page. head.njk has already set html[data-tree]
        // from cf_tree; the key's own state is brought into line here.
        const isShut = () => root.getAttribute('data-tree') === 'shut';
        const syncTree = () => {
            const shut = isShut();
            paneFold.setAttribute('aria-expanded', String(!shut));
            paneFold.title = shut ? 'Unfold the tree ( [ )' : 'Fold the tree to a rail ( [ )';
            paneFold.setAttribute('aria-label', shut ? 'Nav pane: unfold the tree' : 'Nav pane: fold the tree to a rail');
            const active = document.activeElement;
            if (side && side.contains(active) && active !== paneFold && !isSeen(active)) {
                paneFold.focus({ preventScroll: true });
            }
        };
        let hasTreeChoice = get('cf_tree') !== null;
        const setTree = (shut) => {
            hasTreeChoice = true;
            if (shut) root.setAttribute('data-tree', 'shut'); else root.removeAttribute('data-tree');
            set('cf_tree', shut ? 'shut' : 'open');
            syncTree();
            // An open glossary tip is placed against the window, and the
            // fold moves the word it belongs to. Only a page with such a
            // word loads gloss.js.
            if (window.Gloss) window.Gloss.close();
        };
        paneFold.addEventListener('click', () => setTree(!isShut()));
        syncTree();

        // Wider than a phone and up to 1279 px the tree starts folded while
        // the tab holds no choice (head.njk decides the first paint, with
        // this same query). A window that is resized, or a tablet that is
        // turned, crosses that band without a reload, so the rule is applied
        // again here as it happens. A visitor who has folded or unfolded the
        // tree keeps their choice at every width.
        const midBand = window.matchMedia('(min-width:620.02px) and (max-width:1279px)');
        const startShut = root.getAttribute('data-tree-start') === 'shut';
        midBand.addEventListener('change', () => {
            if (hasTreeChoice) return;
            if (startShut || midBand.matches) root.setAttribute('data-tree', 'shut'); else root.removeAttribute('data-tree');
            syncTree();
        });

        // A section's picture in the rail unfolds the tree at that section.
        document.querySelectorAll('.wk-rail-btn[data-rail]').forEach((key) => {
            key.addEventListener('click', () => {
                const fold = nav.querySelector('button[aria-controls="' + key.getAttribute('data-rail') + '"]');
                if (!fold) return;
                if (isShut()) setTree(false);
                if (fold.getAttribute('aria-expanded') !== 'true') { setFold(fold, true); saveFolds(); }
                const row = fold.closest('.nt-row');
                focusOf(row).focus({ preventScroll: true });
                reveal(row, nav);
            });
        });

        // On a lesson the rail ends with a key for the lesson's own pane,
        // which sits under the tree and folds away with it. The key brings
        // both back and puts the focus on that pane's fold.
        const railDock = byId('wk-rail-dock');
        if (railDock) {
            railDock.addEventListener('click', () => {
                setTree(false);
                const dockFold = byId('wk-dock-fold');
                if (dockFold) dockFold.focus({ preventScroll: true });
            });
        }

        // [ folds and unfolds the tree, unless you are typing, a dialog or a
        // fullscreen tool has the page, or this is the phone layout.
        document.addEventListener('keydown', (e) => {
            if (e.key !== '[' || e.altKey || e.ctrlKey || e.metaKey) return;
            const t = e.target;
            if (t && t.closest && t.closest('input, select, textarea, [contenteditable="true"]')) return;
            if (document.body.classList.contains('palette-open') || document.body.classList.contains('has-fullscreen-tool') || phone.matches) return;
            e.preventDefault();
            setTree(!isShut());
        });

        // The scroll position was put back before paint (frame-tree.njk).
        // If the current row is still out of the pane's view, bring it in
        // without moving the page.
        const current = nav.querySelector('[aria-current="page"]');
        if (current && isSeen(current)) {
            const r = current.getBoundingClientRect();
            const p = nav.getBoundingClientRect();
            const z = zoomOf();
            if (r.bottom > p.top + nav.clientHeight * z || r.top < p.top) nav.scrollTop += (r.top - p.top) / z - nav.clientHeight / 3;
        }
        let scrollTimer = null;
        nav.addEventListener('scroll', () => {
            clearTimeout(scrollTimer);
            scrollTimer = setTimeout(() => set('cf_tree_scroll', String(nav.scrollTop)), 120);
        });
        window.addEventListener('pagehide', () => set('cf_tree_scroll', String(nav.scrollTop)));

        wireRowKeys(nav, {
            opened: (fold) => { saveFolds(); say('open: ' + place(fold)); },
            shut: () => saveFolds(),
        });
    }

    /* ── the phone's top bar: the Menu key and its sheet ── */
    function wirePhone(phone) {
        const menuBtn = byId('wk-menu');
        const sheet = byId('wk-sheet');
        if (!menuBtn || !sheet) return;
        const setMenu = (open) => {
            menuBtn.setAttribute('aria-expanded', String(open));
            menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Menu');
            sheet.hidden = !open;
            document.body.classList.toggle('wk-sheet-open', open);
        };
        menuBtn.addEventListener('click', () => setMenu(menuBtn.getAttribute('aria-expanded') !== 'true'));
        sheet.addEventListener('click', (e) => {
            const fold = e.target.closest('.wk-sh-fold');
            if (fold) {
                const open = fold.getAttribute('aria-expanded') !== 'true';
                const list = byId(fold.getAttribute('aria-controls'));
                fold.setAttribute('aria-expanded', String(open));
                if (list) list.hidden = !open;
                return;
            }
            if (e.target.closest('a[href]')) setMenu(false);
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !sheet.hidden) { setMenu(false); menuBtn.focus(); }
        });
        document.addEventListener('click', (e) => {
            if (!sheet.hidden && !e.target.closest('#wk-top')) setMenu(false);
        });
        new MutationObserver(() => {
            if (!sheet.hidden && document.body.classList.contains('palette-open')) setMenu(false);
        }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
        // Remember focus on the menu key or in the sheet, and focus in the
        // parts the phone layout hides (frame.css, THE PHONE), in case the
        // browser drops it before announcing the layout change.
        const wideOnly = '#wk-side, .wk-tool, .wk-title-right';
        let navHeld = false;
        let wideHeld = false;
        document.addEventListener('focusin', (e) => {
            navHeld = e.target === menuBtn || sheet.contains(e.target);
            wideHeld = !!e.target.closest(wideOnly);
        });
        document.addEventListener('pointerdown', (e) => {
            if (!menuBtn.contains(e.target) && !sheet.contains(e.target)) navHeld = false;
            if (!e.target.closest(wideOnly)) wideHeld = false;
        });
        // Leaving the phone layout with the sheet open must not leave the page
        // locked. Either way across, focus in a part that goes away moves to
        // the key that stands for it: the pane's fold key, or the Menu key.
        phone.addEventListener('change', () => {
            const active = document.activeElement;
            const hadFocus = active === menuBtn || sheet.contains(active)
                || (navHeld && (active === document.body || active === null));
            setMenu(false);
            if (!phone.matches && hadFocus) {
                const paneFold = byId('wk-pane-fold');
                if (paneFold && isSeen(paneFold)) paneFold.focus({ preventScroll: true });
            }
            if (!phone.matches) navHeld = false;
            else if (wideHeld && (active === document.body || active === null || active.closest(wideOnly))) {
                menuBtn.focus({ preventScroll: true });
            }
        });
    }

    /* ── the tool strip's keys ── */
    function wireToolStrip() {
        const print = byId('wk-print');
        if (print) print.addEventListener('click', () => window.print());
        // A page with its own fullscreen button gets a key for it in the
        // strip. The page's own button stays where the page put it; this
        // key presses it, so the page's handler stays the only one.
        const own = document.querySelector('.tool-card-fullscreen-btn');
        const keys = document.querySelector('.wk-top .wk-btns');
        if (own && keys) {
            const key = document.createElement('button');
            key.type = 'button';
            key.className = 'wk-btn wk-btn-gap';
            key.id = 'wk-fs';
            key.setAttribute('aria-label', own.getAttribute('aria-label') || 'Fullscreen');
            key.title = own.title || 'Fullscreen';
            key.innerHTML = '<svg class="wk-i" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path class="s1 w" d="M2 6 V2 H6 M10 2 H14 V6 M14 10 V14 H10 M6 14 H2 V10"/></svg>';
            key.addEventListener('click', () => { own.click(); own.focus({ preventScroll: true }); });
            keys.appendChild(key);
        }
    }

    function start() {
        // First, so the diagrams never wait on the frame's wiring: a throw
        // in any wiring below would end start() before a later call. Caught,
        // so the wiring never waits on the diagrams: in a browser without an
        // API the engine needs, init() throws and the diagrams may stay
        // still, but the tree and the Menu key work.
        try {
            if (window.FlowEngine && window.FlowEngine.init) window.FlowEngine.init();
        } catch (e) {
            console.error(e);
        }
        const phone = window.matchMedia('(max-width: 620px)');
        wireLinkReadout();
        wireCells();
        wireTree(phone);
        const outline = byId('wk-outline');
        if (outline) wireRowKeys(outline, null);
        wirePhone(phone);
        wireToolStrip();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
